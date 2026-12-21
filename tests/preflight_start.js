// tests/preflight_start.js - the preflight at Start: what the console asks before the operator's Start sends her.
//
// Item 1 of the corrective plan of 2026-12-21, priority 1: "Preflight at Start. Ask before starting when HOME is open
// water, the plan needs more than one tank, or a ROC sits on land. Name the number of sorties and when the low-fuel return
// will fire, day or night." The T01 Wilkinson Basin run of 19-20 Dec "started needing about 18 to 23 tanks, with an
// open-water HOME and an inland ROC": HOME open water 21 km off the Outer Cape, a staged Mothership ROC at 42.14 N 75.10 W.
// The operator's decision 2: "#2. Home will spawn at Provincetown for the southern portion of the Wilkinson survey."
//
// WHAT IS PINNED, each against something outside the code under test where there is one:
//   1     the sun (preflight.js sunElevationDeg): sunrise and sunset at Boston found from it within a minute of the
//         published times (sunrise-sunset.org at 42.358433 N 71.059776 W, 21-22 Dec 2026, to the second; sunrisesunset.io,
//         21 Jun 2026, to the minute); 1b the day, twilight and night bounds (-0.833 and -6 deg);
//   2     HOME (homePlace) on a synthetic chart - land, its shoreline and a pier 2.5 km long: T01's HOME 21 km off is open
//         water, a launch ramp and the end of the pier are at a shore, 900 m off is and 1100 m off is not (HOME_SHORE_M),
//         inside the land is on land, off the chart is not checked unless a port on the list or the berth is near, a square
//         no chart covers is off the chart;
//   3     the ROCs (rocFindings): a shore ROC's antenna on land is no fault and its arrival point on land is; a ship on land
//         or with its arrival point on land is; T01's staged Mothership in New York State is off the chart, said with its
//         distance; staged ROCs are read; the ROC that is HOME says so;
//   4     the sorties (sortiesOf) on the real fuel.js and the DriX H-8 EM712 file (drix08_em712): a T01-sized plan from an
//         open-water HOME is about 22 tanks; one tank to the low-fuel return is about 190 L, as the finding measured; the
//         count is within one of a sortie-by-sortie walk that refuels at HOME and runs out again; 4b a plan inside one
//         tank asks nothing; 4c her level not known counts whole tanks, a floor; 4d a tank that does not reach the work and
//         back; 4e a battery hull (zboat_1800hs) counted in charges;
//   5     when the low-fuel return fires (lowWhen): the walk's own time to the point (fuel.js projectMission's
//         turn.seconds), day or night at the point then, the alert when home is out of range there, and the states with
//         no return to say;
//   6     the whole question for T01 (preflightFind, preflightSay), word for word, and the record; 6b a plan at a ramp,
//         inside one tank, with no ROC, asks nothing;
//   7     the page, lifted (startRun, preflightAsk, the real guiConfirm on a stand-in dialog): the Start button's press with
//         something found asks the preflight - in the simulator too - and ONE question, not Start's as well; Confirm sends
//         the Start, Cancel sends nothing and says so; nothing found asks Start's own question as before; a confirmed
//         start (Continue, a row's Go-To, Re-fly) is not held; a preflight that throws does not hold Start; the log has
//         what was found and the answer; 7f only startRun asks it; 7g preflightNow hands in the chart, HOME, the ports
//         and the berth, the ROCs, the card's walk and the low-fuel rule at its point;
//   8     the card's walk (fuelProjection, lifted, on the real projectMission) says where its point lies (P.turnLL), and
//         the preflight's copy of Start's question is startRun's own, word for word.
//
//   node tests/preflight_start.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// PROVEN BY MUTATION, each on a sidecar copy of static/, vessels/ and tests/ (never the real files), one change at a time:
// 33 mutants, 33 caught.
//   HOME_SHORE_M 25 km, not the harbor ring's 1 km                     -> 2, 2b, 6, 6a, 7
//   HOME inside the land not read as on land                           -> 2b, 6c
//   the ports on the list and the berth ignored                        -> 2b, 7g
//   the chart's unread squares read as covered                         -> 2b
//   the chart's box not read (everywhere covered)                      -> 2b, 3, 6, 6a, 6c, 7g
//   a ship ROC's own position not read                                 -> 3, 6
//   staged ROCs skipped                                                -> 3, 6, 6a, 6c, 7g
//   a shore ROC's antenna read (on land by design)                     -> 3
//   a ROC said twice (a ship and its arrival point)                    -> 3, 6, 6a, 7g
//   no run out to the work after a refuel                              -> 4, 4d
//   no Infinity where a full tank cannot reach the work and back       -> 4d
//   the level not known counted as one sortie                          -> 4c
//   the way home asked every 100 strides                               -> 4, 4e
//   two sorties not asked                                              -> 4b
//   projectMission's turn without its time                             -> 5, 8
//   the sun's longitude reversed                                       -> 1, 1b, 5
//   day from the horizon (no refraction)                               -> 1b
//   the alert where home is out of range read as a return              -> 5, 7g
//   a ROC alone not asked; HOME off the chart not asked                -> 6c; 6c
//   the low-fuel line only when the fuel asks                          -> 6b
//   the words without Start's own question                             -> 6
//   the page: not asked in the simulator (no always)                   -> 7, 7b
//   the page: two questions (Start's after the preflight's Confirm)    -> 7, 7f
//   the page: Cancel still starts                                      -> 7b, 7f
//   the page: Cancel not recorded; nothing recorded when nothing found -> 7b; 7c
//   the page: a confirmed start held                                   -> 7d, 7f
//   the page: a throw holds Start                                      -> 7e
//   the page: the berth not a place; the rule not asked at the point   -> 7g; 7g
//   the page: the point's place (P.turnLL) not set; P.walk not set     -> 8; 8

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);
let __finished = false;
process.on("beforeExit", () => {
  if (__finished) return;
  console.log("  FAIL 0. the suite stopped before finishing");
  console.log("\n1 CHECK(S) FAILED (stopped before finishing)");
  process.exitCode = 1;
});

const fs = require("fs");
const path = require("path");
const APP = path.join(__dirname, "..");
const H = fs.readFileSync(process.env.ASV_HTML || path.join(APP, "static", "asv.html"), "utf8").split("\r\n").join("\n");   // a sweep's sidecar, or the page
const PF = require(path.join(APP, "static", "js", "preflight.js"));
const F = require(path.join(APP, "static", "js", "fuel.js"));
const G = require(path.join(APP, "static", "js", "geodesy.js"));
const U = require(path.join(APP, "static", "js", "units.js"));
const vessel = (id) => JSON.parse(fs.readFileSync(path.join(APP, "vessels", id + ".json"), "utf8"));

let fails = 0, ran = 0;
async function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? await cond() : cond);
        note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + note + "]" : ""));
  if (!ok) fails++;
}
function grab(name) {
  let start = H.indexOf("function " + name + "(");
  if (start >= 6 && H.slice(start - 6, start) === "async ") start -= 6;      // an async function keeps its keyword
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const KN = 0.514444;

// ── the synthetic chart: land west of 70.2 W ("the Outer Cape"), its shoreline, and a pier 2.5 km long ─────────────
const SHORE_LON = -70.2;
const LAND = { role: "land", geometry: { type: "Polygon", coordinates: [[[-71, 41.5], [SHORE_LON, 41.5], [SHORE_LON, 42.5], [-71, 42.5], [-71, 41.5]]] } };
const SHORE = { role: "shore_line", geometry: { type: "LineString", coordinates: [[SHORE_LON, 41.5], [SHORE_LON, 42.5]] } };
const PIER = { role: "dock_line", geometry: { type: "LineString", coordinates: [[SHORE_LON, 41.8], [-70.17, 41.8]] } };
const DEPTH = { role: "depth_area", geometry: { type: "Polygon", coordinates: [[[SHORE_LON, 41.5], [-69.5, 41.5], [-69.5, 42.6], [SHORE_LON, 42.6], [SHORE_LON, 41.5]]] } };
const CHART = { features: [LAND, SHORE, PIER, DEPTH], box: { W: -71, S: 41.5, E: -69.5, N: 42.6 },
                unread: [{ W: -69.7, S: 42.4, E: -69.5, N: 42.6, failed: false }] };
const off = (lat, eM, nM) => G.fromEN(eM, nM || 0, { lat, lon: SHORE_LON });   // a point eM east of the shoreline
const T01_HOME = off(42.0, 21000);                                            // 21 km off, as T01's was
const T01_SHIP = { lat: 42.14, lon: -75.10 };                                 // the staged Mothership, New York State

const fmt = { dist: (m) => (m / 1000).toFixed(1) + " km", vol: (x) => Math.round(x) + " L",
              when: (ms) => new Date(ms).toISOString().slice(0, 19).replace("T", " ") + "Z", dur: U.fmtDur };

(async () => {
console.log("The preflight at Start:");

// ── 1. THE SUN ─────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const BOS = { lat: 42.358433, lon: -71.059776 };
  // the time the sun's height crosses `deg` between t0 and t1 (ms), by halving
  const cross = (t0, t1, deg, p) => {
    let a = t0, b = t1;
    const fa = PF.sunElevationDeg(a, p.lat, p.lon) - deg;
    for (let i = 0; i < 60; i++) { const m = (a + b) / 2, fm = PF.sunElevationDeg(m, p.lat, p.lon) - deg;
      if ((fm > 0) === (fa > 0)) a = m; else b = m; }
    return (a + b) / 2;
  };
  const R = PF.PREFLIGHT.SUN_RISE_DEG;
  const D = (y, mo, d, h, mi, s) => Date.UTC(y, mo - 1, d, h, mi, s || 0);
  const cases = [
    ["sunrise 21 Dec 2026", cross(D(2026, 12, 21, 10, 0), D(2026, 12, 21, 15, 0), R, BOS), D(2026, 12, 21, 12, 10, 8), 60],
    ["sunset 21 Dec 2026", cross(D(2026, 12, 21, 19, 0), D(2026, 12, 21, 23, 0), R, BOS), D(2026, 12, 21, 21, 14, 42), 60],
    ["sunrise 22 Dec 2026", cross(D(2026, 12, 22, 10, 0), D(2026, 12, 22, 15, 0), R, BOS), D(2026, 12, 22, 12, 10, 37), 60],
    ["sunset 22 Dec 2026", cross(D(2026, 12, 22, 19, 0), D(2026, 12, 22, 23, 0), R, BOS), D(2026, 12, 22, 21, 15, 13), 60],
    ["sunrise 21 Jun 2026", cross(D(2026, 6, 21, 7, 0), D(2026, 6, 21, 12, 0), R, BOS), D(2026, 6, 21, 9, 7), 120],
    ["sunset 21 Jun 2026", cross(D(2026, 6, 21, 22, 0), D(2026, 6, 22, 3, 0), R, BOS), D(2026, 6, 22, 0, 24), 120],
  ];
  await check("1. THE SUN'S HEIGHT gives Boston's published sunrise and sunset: 21-22 Dec 2026 within a minute of "
              + "sunrise-sunset.org's seconds, 21 Jun 2026 within two of sunrisesunset.io's minutes",
    () => cases.every(([, got, want, tol]) => Math.abs(got - want) <= tol * 1000),
    () => cases.map(([n, got, want]) => n + " " + ((got - want) / 1000).toFixed(0) + " s").join("; "));
  const noon = PF.sunElevationDeg(D(2026, 12, 21, 16, 45), BOS.lat, BOS.lon), mid = PF.sunElevationDeg(D(2026, 12, 22, 4, 45), BOS.lat, BOS.lon);
  await check("1b. DAY, TWILIGHT AND NIGHT: day above -0.833 deg, civil twilight to -6, night below; Boston's winter noon is "
              + "day (about 24 deg) and its midnight night",
    () => PF.sunPhase(-0.8) === "day" && PF.sunPhase(-0.9) === "twilight" && PF.sunPhase(-5.9) === "twilight"
          && PF.sunPhase(-6.1) === "night" && near(noon, 24.2, 0.5) && PF.sunPhase(noon) === "day" && PF.sunPhase(mid) === "night",
    () => "noon " + noon.toFixed(2) + ", midnight " + mid.toFixed(2));
}

// ── 2. HOME ────────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const hp = (p, places) => PF.homePlace(p, CHART, places || []);
  const t01 = hp(T01_HOME), ramp = hp(off(42.0, 20)), pierEnd = hp({ lat: 41.8 + 15 / 111320, lon: -70.18 });
  const in900 = hp(off(42.2, 900)), out1100 = hp(off(42.2, 1100));
  await check("2. HOME: T01's, 21 km off the shore, is OPEN WATER with the distance to the nearest charted shore; a launch "
              + "ramp 20 m off and the end of a pier (15 m from the pier, 1.7 km from land) are at a shore; 900 m off is at a "
              + "shore and 1100 m off is open water - HOME_SHORE_M, the harbor ring's 1000 m",
    () => t01.at === "open" && near(t01.m, 21000, 30) && ramp.at === "shore" && near(ramp.m, 20, 1)
          && pierEnd.at === "shore" && near(pierEnd.m, 15, 1) && in900.at === "shore" && out1100.at === "open"
          && PF.PREFLIGHT.HOME_SHORE_M === 1000,
    () => JSON.stringify({ t01, ramp, pierEnd, in900, out1100 }));
  const land = hp(off(42.0, -30000)), offChart = hp({ lat: 42.0, lon: -69.0 }),
        offPort = hp({ lat: 42.0, lon: -69.0 }, [{ name: "Far Port", ...G.fromEN(0, 500, { lat: 42.0, lon: -69.0 }) }]),
        unread = hp({ lat: 42.5, lon: -69.6 }), onPort = hp(G.fromEN(0, 500, off(42.3, 3000)), [{ name: "Near Port", ...off(42.3, 3000) }]),
        berth = hp({ lat: 42.0, lon: -69.0 }, [{ name: "the berth", lat: 42.0, lon: -69.0 + 300 / 82700 }]), none = hp(null);
  await check("2b. ... inside the chart's land is ON LAND; off the chart that was read, or in a square of it no chart covers, "
              + "it is NOT CHECKED - unless a port on the list or the berth is within 1000 m, and then it is at that port; on "
              + "the chart 3 km off shore but 500 m from a port on the list it is at the port; no HOME is none",
    () => land.at === "land" && offChart.at === "unknown" && offPort.at === "port" && offPort.name === "Far Port"
          && unread.at === "unknown" && onPort.at === "port" && onPort.name === "Near Port" && near(onPort.m, 500, 1)
          && berth.at === "port" && berth.name === "the berth" && none.at === "none",
    () => JSON.stringify({ land, offChart, offPort, unread, onPort, berth, none }));
}

// ── 3. THE ROCs ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const antenna = off(42.1, -40), ramp = off(42.1, 40);
  const R = (o) => Object.assign({ kind: "shore", status: "active" }, o);
  const rocs = [
    R({ id: "S1", name: "Ramp", lat: antenna.lat, lon: antenna.lon, arrival: ramp }),                   // on land by design
    R({ id: "S2", name: "Office", lat: antenna.lat, lon: antenna.lon, arrival: antenna }),              // no offset: arrival on land
    R({ id: "M1", name: "Inland", kind: "ship", status: "staged", ...off(42.0, -20000), arrival: off(42.0, -20046) }),
    R({ id: "M2", name: "Alongside", kind: "ship", ...off(42.0, 10), arrival: off(42.0, -36) }),          // ship afloat, arrival ashore
    R({ id: "M3", name: "Mothership", kind: "ship", status: "staged", ...T01_SHIP, arrival: { lat: 42.14, lon: -75.1006 } }),
    R({ id: "M4", name: "Tender", kind: "ship", ...off(42.0, 5000), arrival: off(42.0, 4954) }),          // afloat, both
  ];
  const got = PF.rocFindings(rocs, CHART, "S2", T01_HOME), by = (id) => got.find((x) => x.id === id);
  const far = G.distTo(T01_HOME, T01_SHIP);
  await check("3. A ROC ON LAND: a shore ROC's antenna on land with its arrival point in the water is no fault; its arrival "
              + "point on land is (and it is HOME, said); a ship on land, staged, is - read first by its own position; a "
              + "ship afloat with its arrival point ashore is; T01's staged Mothership in New York State is OFF THE CHART, "
              + "with its distance from her; a ship afloat with its arrival afloat is not",
    () => !by("S1") && by("S2") && by("S2").at === "land" && by("S2").what === "arrival" && by("S2").home === true
          && by("M1") && by("M1").at === "land" && by("M1").what === "ship" && by("M1").status === "staged"
          && by("M2") && by("M2").at === "land" && by("M2").what === "arrival"
          && by("M3") && by("M3").at === "unread" && by("M3").what === "ship" && near(by("M3").m, far, 1) && by("M3").home === false
          && !by("M4") && got.length === 4,
    () => JSON.stringify(got.map((x) => [x.id, x.what, x.at, x.home, x.m && Math.round(x.m)])));
}

// ── 4. THE SORTIES ─────────────────────────────────────────────────────────────────────────────────────────────────
const V8 = vessel("drix08_em712"), M8 = F.energyModel(V8, V8.propulsion.speeds_kn.high);
const SV = V8.propulsion.speeds_kn.survey;                       // 7 kn
// T01-sized: 50 km out from HOME, then 740 lines of 20 km 200 m apart - about 15,000 km at 7 kn
function t01Legs(lines, outM, lineM, kn) {
  const W = lineM || 20000, pts = [{ e: 0, n: 0 }, { e: outM, n: 0 }];
  for (let k = 0; k < lines; k++) { const y = k * 200; pts.push(k % 2 ? { e: outM + W, n: y } : { e: outM, n: y });
    pts.push(k % 2 ? { e: outM, n: y } : { e: outM + W, n: y }); }
  return pts.slice(1).map((b, i) => ({ a: pts[i], b, twKn: kn || SV, idx: i }));
}
const needAt = (model, kn) => (q) => { const L = Math.hypot(q.e, q.n); return F.homeEnergy(model, L, kn || SV, { e: 0, n: 0 }, L ? { e: -q.e / L, n: -q.n / L } : null); };
// the card's walk as the page makes it (fuelProjection): projectMission's answer, its leg count and the walk itself
function walked(model, legs, level0, kn) {
  const ask = needAt(model, kn), P = F.projectMission(model, legs, { e: 0, n: 0 }, level0, ask);
  P.legs = legs.length; P.walk = { legs, drift: { e: 0, n: 0 }, needAt: ask };
  return P;
}
const LEGS = t01Legs(740, 50000);
const P8 = walked(M8, LEGS, M8.full);
// a sortie-by-sortie walk: from a full tank at HOME, out to where the last return fired, on until the return fires again
function walkSorties(model, legs, homeNeed) {
  let level = model.full, n = 1;
  for (const g of legs) {
    const L = Math.hypot(g.b.e - g.a.e, g.b.n - g.a.n), k = Math.max(1, Math.ceil(L / F.FUEL_STEP_M)), st = L / k;
    for (let j = 1; j <= k; j++) {
      const p = { e: g.a.e + (g.b.e - g.a.e) * j / k, n: g.a.n + (g.b.n - g.a.n) * j / k };
      level -= F.legEnergy(model, st, g.twKn, g.twKn * KN);
      const need = homeNeed(p);
      if (level <= model.floor + model.reserve + need) { n++; level = model.full - need; }
    }
  }
  return n;
}
{
  const s = PF.sortiesOf(M8, P8, M8.full), byStep = walkSorties(M8, LEGS, needAt(M8));
  const firstTank = M8.full - P8.turn.level;
  await check("4. THE SORTIES, on the real fuel.js and the drix08_em712 file: a T01-sized plan (about 15,000 km at 7 kn from "
              + "an open-water HOME) takes about 22 tanks above the 20% reserve; one tank to the low-fuel return is about "
              + "190 L, as the finding measured; and the count is within one of a sortie-by-sortie walk that refuels at HOME "
              + "and runs out again",
    () => s && s.exact && near(s.usable, 200, 1e-9) && s.tanks > 20 && s.tanks < 24 && near(firstTank, 190, 10)
          && Number.isFinite(s.sorties) && s.sorties > s.tanks && Math.abs(s.sorties - byStep) <= 1 && s.turns === s.sorties - 1,
    () => JSON.stringify({ need: Math.round(s.need), tanks: +s.tanks.toFixed(2), sorties: s.sorties, byStep,
                           firstTank: +firstTank.toFixed(1) }));
  const small = t01Legs(10, 5000), Ps = walked(M8, small, M8.full);
  const ss = PF.sortiesOf(M8, Ps, M8.full);
  const low = walked(M8, small, 60);
  const sl = PF.sortiesOf(M8, low, 60);
  const ask = (P, lv) => PF.preflightFind({ now: 0, here: off(42.0, 300), home: off(42.0, 300), chart: CHART, model: M8, P, level: lv }).fuelAsk;
  await check("4b. A PLAN INSIDE ONE TANK is one sortie and asks nothing; the same plan from 60 L aboard reaches the low-fuel "
              + "return and is two, and two is asked",
    () => ss.sorties === 1 && ss.tanks < 1 && !Ps.turn && low.turn && sl.sorties === 2 && ask(Ps, M8.full) === false && ask(low, 60) === true,
    () => JSON.stringify({ one: ss.sorties, tanks: ss.tanks.toFixed(2), from60: sl.sorties }));
  const Pu = walked(M8, LEGS, null);
  const su = PF.sortiesOf(M8, Pu, null), sNoWalk = PF.sortiesOf(M8, { ...P8, walk: null }, M8.full);
  await check("4c. HER LEVEL NOT KNOWN (the energy override, no reading): counted from a full tank, marked not exact; and "
              + "a walk not handed in is whole tanks, not exact",
    () => !Pu.turn && su.exact === false && su.sorties === s.sorties && near(su.need, s.need, 1e-6)
          && sNoWalk.exact === false && sNoWalk.sorties === Math.ceil(sNoWalk.tanks),
    () => JSON.stringify({ sorties: su.sorties, tanks: su.tanks.toFixed(2), noWalk: sNoWalk.sorties }));
  // a survey 600 km out: a full tank does not run out to it and back with the reserve
  const farLegs = t01Legs(40, 600000), Pf = walked(M8, farLegs, M8.full);
  const sf = PF.sortiesOf(M8, Pf, M8.full);
  await check("4d. A TANK THAT DOES NOT REACH THE WORK AND BACK: no count of sorties (Infinity), asked",
    () => Pf.turn && sf.sorties === Infinity,
    () => JSON.stringify({ sorties: sf.sorties }));
  const VB = vessel("zboat_1800hs"), MB = F.energyModel(VB, VB.propulsion.speeds_kn.high);
  const kb = VB.propulsion.speeds_kn.survey, bl = t01Legs(10, 500, 2000, kb), Pb = walked(MB, bl, MB.full, kb);
  const hb = off(42.0, 20), tb = Pb.turn ? G.planeFrame(hb).fromEN(Pb.turn.at.e, Pb.turn.at.n) : null;
  const fb = PF.preflightFind({ now: 0, here: hb, home: hb, chart: CHART, model: MB, P: Pb, level: MB.full, turnMode: "rth", turnLL: tb });
  const wb = PF.preflightSay(fb, { ...fmt, vol: (x) => x.toFixed(2) + " V" });
  await check("4e. A BATTERY HULL (zboat_1800hs) is counted the same way in CHARGES of its pack above its alarm, and the "
              + "words say charges and the low-battery return",
    () => fb.kind === "battery" && fb.fuelAsk && fb.fuel.sorties > 1 && Number.isFinite(fb.fuel.sorties) && /The plan needs more than one charge: about [\d.]+ V, [\d.]+ charges above the 20% reserve\. About \d+ sorties, each ending in the low-battery return to HOME\./.test(wb)
          && /The low-battery return is expected at /.test(wb),
    () => wb.split("\n").slice(0, 2).join(" | "));
}

// ── 5. WHEN THE LOW-FUEL RETURN FIRES ──────────────────────────────────────────────────────────────────────────────
{
  const fr = G.planeFrame(T01_HOME), turnLL = fr.fromEN(P8.turn.at.e, P8.turn.at.n);
  const walk = P8.turn.alongM / (SV * KN);
  // a start at 15:00 UTC (10:00 EST) on 19 Dec puts the point where it falls on this plan
  const now = Date.UTC(2026, 11, 19, 15, 0, 0);
  const L = PF.lowWhen({ now, model: M8, P: P8, level: M8.full, override: false, hasHome: true, turnMode: "rth", turnLL });
  const want = PF.sunPhase(PF.sunElevationDeg(now + walk * 1000, turnLL.lat, turnLL.lon));
  // and a start chosen so the point falls at 03:00 local there (08:00 UTC): night
  const now2 = Date.UTC(2026, 11, 21, 8, 0, 0) - walk * 1000;
  const L2 = PF.lowWhen({ now: now2, model: M8, P: P8, level: M8.full, override: false, hasHome: true, turnMode: "rth", turnLL });
  const now3 = Date.UTC(2026, 11, 21, 17, 0, 0) - walk * 1000;
  const L3 = PF.lowWhen({ now: now3, model: M8, P: P8, level: M8.full, override: false, hasHome: true, turnMode: "alert", turnLL });
  await check("5. WHEN IT FIRES: the walk's own time to the point (projectMission's turn.seconds, its length at 7 kn), the "
              + "clock time from the start, the point's place, and day or night there and then - 03:00 there is night, noon "
              + "is day; with home out of range there it is the alert",
    () => L.state === "fires" && near(P8.turn.seconds, walk, 1) && near(L.t - now, walk * 1000, 1000) && L.phase === want
          && near(L.lat, turnLL.lat, 1e-9) && L.mode === "rth" && L2.phase === "night" && L3.phase === "day" && L3.mode === "alert",
    () => JSON.stringify({ s: Math.round(P8.turn.seconds), walk: Math.round(walk), phase: L.phase, night: L2.phase, day: L3.phase }));
  const none = PF.lowWhen({ now, model: M8, P: { legs: 3, used: 10, levelEnd: 200, home: { need: 5 }, turn: null }, level: 210, hasHome: true });
  await check("5b. THE STATES WITH NO RETURN TO SAY: none on the plan (what she ends it with, at HOME), the energy override, "
              + "her level not reported, no HOME, no energy model, no plan",
    () => none.state === "none" && none.levelEnd === 195 && none.home === true
          && PF.lowWhen({ model: M8, override: true }).state === "override"
          && PF.lowWhen({ model: M8, level: null }).state === "unknown"
          && PF.lowWhen({ model: M8, level: 100, hasHome: false }).state === "nohome"
          && PF.lowWhen({ model: null }).state === "nomodel"
          && PF.lowWhen({ model: M8, level: 100, hasHome: true, P: null }).state === "noplan",
    () => JSON.stringify(none));
}

// ── 6. THE WHOLE QUESTION, FOR T01 ─────────────────────────────────────────────────────────────────────────────────
const NOW = Date.UTC(2026, 11, 19, 15, 0, 0);
const T01_ROCS = [{ id: "M3", name: "Mothership", kind: "ship", status: "staged", ...T01_SHIP, arrival: { lat: 42.14, lon: -75.1006 } }];
const fr8 = G.planeFrame(T01_HOME), TURN_LL = fr8.fromEN(P8.turn.at.e, P8.turn.at.n);
const T01_IN = { now: NOW, here: T01_HOME, home: T01_HOME, chart: CHART, places: [], rocs: T01_ROCS, homeId: null,
                 model: M8, P: P8, level: M8.full, override: false, turnMode: "rth", turnLL: TURN_LL };
{
  const f = PF.preflightFind(T01_IN), say = PF.preflightSay(f, fmt), L = f.low;
  const sun = L.phase === "day" ? "in daylight" : (L.phase === "night" ? "at night" : "in twilight") + " (the sun " + Math.round(-L.elev) + " degrees below the horizon)";
  const ll = (a, b) => a.toFixed(2) + " N " + Math.abs(b).toFixed(2) + " W";
  const want = [
    "HOME is open water: no charted shore or dock within 1.0 km of it (the nearest on the chart that was read is " + fmt.dist(f.home.m) + " off). The low-fuel return and End of plan's RTH both go to HOME.",
    "The plan needs more than one tank: about " + fmt.vol(f.fuel.need) + ", " + f.fuel.tanks.toFixed(1) + " tanks above the 20% reserve. About " + f.fuel.sorties + " sorties, each ending in the low-fuel return to HOME.",
    "ROC Mothership (ship, staged) is off the chart that was read, " + (f.rocs[0] ? fmt.dist(f.rocs[0].m) : "(no ROC found)") + " from her, at 42.14 N 75.10 W, so it is not checked for land. Made HOME, the low-fuel return would go there.",
    "The low-fuel return is expected at " + fmt.when(L.t) + ", in " + U.fmtDur(L.s) + ", " + sun + ", at " + ll(L.lat, L.lon) + ".",
    "",
    PF.START_WORDS,
    "Confirm starts her. Cancel sends nothing.",
  ].join("\n");
  await check("6. T01, WORD FOR WORD: HOME open water 21 km off, the plan's tanks and sorties, the staged Mothership off the "
              + "chart in New York State, and when the low-fuel return fires and whether it is day or night there - then "
              + "Start's own question, and what Confirm and Cancel do",
    () => f.ask && f.homeAsk && f.fuelAsk && f.rocs.length === 1 && say === want,
    () => say === want ? say.split("\n")[1] : "GOT:\n" + say + "\nWANT:\n" + want);
  const rec = PF.preflightRecord(f, "cancel");
  await check("6a. THE RECORD (client:preflight): asked, the answer, HOME's place and distance, the fuel's tanks and sorties, "
              + "each ROC found, and the low-fuel return's time, day or night and place",
    () => rec.asked === true && rec.answer === "cancel" && rec.home.at === "open" && near(rec.home.m, 21000, 30) && rec.home.ask
          && rec.fuel.unit === "L" && rec.fuel.sorties === f.fuel.sorties && rec.fuel.ask && rec.rocs.length === 1
          && rec.rocs[0].at === "unread" && rec.rocs[0].status === "staged" && rec.low.state === "fires"
          && rec.low.t === Math.round(L.t / 1000) && rec.low.phase === L.phase && JSON.parse(JSON.stringify(rec)).low.lat === +L.lat.toFixed(4),
    () => JSON.stringify(rec));
  // the operator's decision 2: HOME at Provincetown - a harbor at a shore - and a plan inside one tank, no ROC on land
  const small = t01Legs(10, 5000), Ps = walked(M8, small, M8.full);
  const g = PF.preflightFind({ ...T01_IN, home: off(42.0, 300), here: off(42.0, 300), rocs: [], P: Ps, turnLL: null });
  const sayG = PF.preflightSay(g, fmt);
  await check("6b. A HOME AT A HARBOR 300 m OFF THE SHORE, a plan inside one tank and no ROC asks NOTHING (and were it asked, "
              + "the low-fuel return's line says none is expected, with what she ends it with)",
    () => !g.ask && !g.homeAsk && !g.fuelAsk && g.rocs.length === 0 && g.home.at === "shore"
          && /^No low-fuel return is expected on this plan: she ends it with \d+ L \(\d+%\)\.$/m.test(sayG),
    () => JSON.stringify({ ask: g.ask, home: g.home.at, sorties: g.fuel.sorties }) + " " + sayG.split("\n")[0]);
}

{
  const small = t01Legs(10, 5000), Ps = walked(M8, small, M8.full), base = { ...T01_IN, home: off(42.0, 300), here: off(42.0, 300), P: Ps, turnLL: null };
  const rocOnly = PF.preflightFind(base), noRoc = PF.preflightFind({ ...base, rocs: [] });
  const offHome = PF.preflightFind({ ...base, rocs: [], home: { lat: 42.0, lon: -69.0 } });
  const landHome = PF.preflightFind({ ...base, rocs: [], home: off(42.0, -5000) });
  await check("6c. EACH CHECK ASKS ON ITS OWN: a ROC off the chart alone asks; HOME off the chart alone, or on land alone, asks; "
              + "with none of the three nothing is asked",
    () => rocOnly.ask && !rocOnly.homeAsk && !rocOnly.fuelAsk && offHome.ask && offHome.home.at === "unknown"
          && landHome.ask && landHome.home.at === "land" && !noRoc.ask,
    () => JSON.stringify({ roc: rocOnly.ask, off: offHome.ask, land: landHome.ask, none: noRoc.ask }));
}

// ── 7. THE PAGE ────────────────────────────────────────────────────────────────────────────────────────────────────
function pageWorld(o) {
  const W = { asked: [], posts: [], logs: [], notes: [], banners: [], answers: (o.answers || []).slice() };
  const els = {};
  W.$ = (sel) => els[sel] || (els[sel] = { style: {}, textContent: "", onclick: null });
  W.S = { mode: o.mode || "sim", run: "idle", status: {} };
  const names = ["S", "$", "cmd", "took", "notTookSay", "showBanner", "flashNote", "logClient", "resumeRun", "SUP_RELEASE",
                 "preflightNow", "preflightSay", "preflightRecord", "PREFLIGHT_TITLE", "fmtDist", "fuelFmt", "fuelModel", "fmtDur"];
  const body = "let pauseMark = null, resumeSlow = false, escapeThrottle = false, commandedSpeed = null, speedWant = null;\n"
    + grab("clockHMS") + "\n" + grab("dateHMS") + "\n" + grab("guiConfirm") + "\n" + grab("preflightAsk") + "\n" + grab("startRun")
    + "\nreturn { startRun, preflightAsk, dateHMS };";
  // eslint-disable-next-line no-new-func
  const api = new Function(...names, body)(W.S, W.$,
    async (p, b, iss) => { W.posts.push({ p, b, iss }); return { ok: true }; }, (r) => !!(r && r.ok), () => "refused",
    (t) => W.banners.push(t), (t) => W.notes.push(t), (k, d) => W.logs.push({ k, d }), async () => "resumed", { supervisor_release: true },
    o.preflightNow, PF.preflightSay, PF.preflightRecord, PF.PREFLIGHT_TITLE, fmt.dist, (m, x) => Math.round(x) + " L", () => M8, U.fmtDur);
  W.api = api;
  // press, and answer each dialog the page shows from `answers` (true = Confirm)
  W.press = async (opts) => {
    let done = false, out;
    api.startRun(opts).then((v) => { done = true; out = v; });
    for (let i = 0; i < 200 && !done; i++) {
      await new Promise((r) => setImmediate(r));
      if (W.$("#confirm").style.display === "flex") {
        W.asked.push({ title: W.$("#confirmTtl").textContent, msg: W.$("#confirmMsg").textContent });
        (W.answers.shift() ? W.$("#confirmYes") : W.$("#confirmNo")).onclick();
      }
    }
    return out;
  };
  return W;
}
{
  const found = () => PF.preflightFind(T01_IN);
  const clear = () => PF.preflightFind({ ...T01_IN, home: off(42.0, 300), rocs: [], P: { legs: 0 }, turnLL: null });
  const starts = (W) => W.posts.filter((x) => x.p === "/api/cmd/start");
  const recs = (W) => W.logs.filter((x) => x.k === "preflight").map((x) => x.d);
  const sim = pageWorld({ mode: "sim", preflightNow: found, answers: [true] }), simOut = await sim.press();
  const real = pageWorld({ mode: "real", preflightNow: found, answers: [true] }), realOut = await real.press();
  await check("7. THE START BUTTON, SOMETHING FOUND: the preflight is asked - in the simulator too, where Start's own question "
              + "is not - under its title, in preflightSay's words; ONE question, not Start's as well; Confirm sends the "
              + "Start, the operator's, and the log has what was found and \"start\"",
    () => [sim, real].every((W) => W.asked.length === 1 && W.asked[0].title === "Preflight at Start"
            && W.asked[0].msg === PF.preflightSay(found(), { ...fmt, when: W.api.dateHMS, vol: (x) => Math.round(x) + " L" })
            && /^HOME is open water: /.test(W.asked[0].msg) && starts(W).length === 1
            && starts(W)[0].iss.src === "operator" && recs(W).length === 1 && recs(W)[0].asked === true && recs(W)[0].answer === "start")
          && simOut === true && realOut === true,
    () => JSON.stringify([sim, real].map((W) => ({ asked: W.asked.map((a) => a.title), starts: starts(W).length, rec: recs(W).map((r) => r.answer) }))));
  const no = pageWorld({ mode: "sim", preflightNow: found, answers: [false] }), noOut = await no.press();
  await check("7b. CANCEL SENDS NOTHING: no Start posted, the press answers not taken, the note says nothing was sent, and the "
              + "log has what was found and \"cancel\"",
    () => no.asked.length === 1 && starts(no).length === 0 && no.posts.length === 0 && noOut === false
          && no.notes.some((t) => /^Start: nothing was sent - canceled at the preflight\.$/.test(t))
          && recs(no).length === 1 && recs(no)[0].answer === "cancel" && recs(no)[0].fuel.sorties === found().fuel.sorties,
    () => JSON.stringify({ asked: no.asked.length, posts: no.posts.length, notes: no.notes, rec: recs(no) }));
  const quietSim = pageWorld({ mode: "sim", preflightNow: clear, answers: [] }); await quietSim.press();
  const quietReal = pageWorld({ mode: "real", preflightNow: clear, answers: [true] }); await quietReal.press();
  await check("7c. NOTHING FOUND: Start's own question, as before - skipped in the simulator, asked on a real boat - the Start "
              + "sent, and the log says the preflight found nothing and asked nothing",
    () => quietSim.asked.length === 0 && starts(quietSim).length === 1 && quietReal.asked.length === 1
          && quietReal.asked[0].title === "Start the autonomous survey" && starts(quietReal).length === 1
          && recs(quietSim).length === 1 && recs(quietSim)[0].asked === false && recs(quietSim)[0].answer === null,
    () => JSON.stringify({ sim: quietSim.asked, real: quietReal.asked.map((a) => a.title), rec: recs(quietSim) }));
  let called = 0;
  const conf = pageWorld({ mode: "sim", preflightNow: () => { called++; return found(); }, answers: [] });
  await conf.press({ confirmed: true });
  const confReal = pageWorld({ mode: "real", preflightNow: () => { called++; return found(); }, answers: [] });
  await confReal.press({ confirmed: true });
  await check("7d. A CONFIRMED START (a survey row's Go-To, Continue, Re-fly: each asked its own question before its upload) "
              + "is not held: no preflight, no question, the Start sent",
    () => called === 0 && conf.asked.length === 0 && confReal.asked.length === 0 && starts(conf).length === 1
          && starts(confReal).length === 1 && recs(conf).length === 0,
    () => JSON.stringify({ called, asked: conf.asked.length + confReal.asked.length }));
  const thr = pageWorld({ mode: "real", preflightNow: () => { throw new Error("no chart"); }, answers: [true] }); await thr.press();
  await check("7e. A PREFLIGHT THAT THROWS DOES NOT HOLD START: said on the note, logged with its error, and Start's own "
              + "question asked and the Start sent",
    () => thr.asked.length === 1 && thr.asked[0].title === "Start the autonomous survey" && starts(thr).length === 1
          && thr.notes.some((t) => /^The preflight at Start could not run \(no chart\): Start asks its own question\.$/.test(t))
          && recs(thr).length === 1 && recs(thr)[0].error === "no chart",
    () => JSON.stringify({ asked: thr.asked, notes: thr.notes, rec: recs(thr) }));
  const sr = grab("startRun"), uses = H.match(/preflightAsk\(/g) || [];
  await check("7f. ONLY THE OPERATOR'S START ASKS IT: preflightAsk is called once in the page, in startRun, behind \"not "
              + "confirmed\"; no other start - the guard's, a resume, the chain's - calls it or preflightNow",
    () => uses.length === 2 && /if\(!confirmed\)\{\s*const pf = await preflightAsk\(\);\s*if\(pf === false\) return false;\s*if\(pf === true\) confirmed = true;\s*\}/.test(sr)
          && (H.match(/preflightNow\(/g) || []).length === 2 && /f = preflightNow\(\);/.test(grab("preflightAsk")),
    () => "preflightAsk( x" + uses.length + ", preflightNow( x" + (H.match(/preflightNow\(/g) || []).length);
  // 7g. preflightNow, lifted: what the page hands in
  {
    const berth = { lat: 42.0, lon: -69.0 + 200 / 82700 };
    const S = { home: { lat: 42.0, lon: -69.0 }, status: { fuel_l: 250 }, roc: { rocs: T01_ROCS, home_id: "M3" } };
    let fwArgs = null;
    // eslint-disable-next-line no-new-func
    const now = new Function("fuelModel", "S", "asv", "fuelProjection", "fuelWatchAt", "portList", "berthAt", "preflightFind", "sea", "energyLevel",
      grab("preflightNow") + "\nreturn preflightNow;")(() => M8, S, { lat: 42.0, lon: -69.0 }, () => ({ ...P8, turnLL: TURN_LL }),
      (m, ll) => { fwArgs = ll; return { mode: "alert" }; }, [{ id: "p1", name: "Port One", lat: 10, lon: 10 }], () => berth, PF.preflightFind,
      { enc: { features: CHART.features, box: CHART.box, unread: CHART.unread } }, F.energyLevel);
    const f = now();
    await check("7g. preflightNow HANDS IN what the page holds: HOME off the chart at the berth reads as at the berth (the ports "
                + "on the list and the berth are places), the ROCs and which is HOME, her level, and the low-fuel rule asked at "
                + "the walk's own point (alert there)",
      () => f.home.at === "port" && f.home.name === "the berth" && f.rocs.length === 1 && f.rocs[0].home === true
            && f.fuel && f.fuel.sorties > 1 && fwArgs === TURN_LL && f.low.state === "fires" && f.low.mode === "alert",
      () => JSON.stringify({ home: f.home, rocs: f.rocs.map((r) => r.id + "/" + r.home), low: f.low && f.low.mode }));
  }
}

// ── 8. THE CARD'S WALK, AND START'S WORDS ──────────────────────────────────────────────────────────────────────────
{
  const decl = (re) => { const m = H.match(re); if (!m) throw new Error("test setup: " + re + " not found"); return m[0]; };
  const here = T01_HOME, fr = G.planeFrame(here), end = fr.fromEN(200000, 0);
  const V = { SPEED_KN: { survey: SV, transit: SV, high: V8.propulsion.speeds_kn.high }, VESSEL: V8 };
  // eslint-disable-next-line no-new-func
  const mk = new Function("Date", "fuelModel", "asv", "indexedRoute", "window", "S", "energyLevel", "planeFrame", "groundVel",
    "runLegKeys", "V", "roleSpeed", "speedRole", "projectMission", "fuelWatchAt", "endAction", "fuelHomeNeed", "sogHull", "isSogKey",
    "sogLimitsKn", "passageHomeRefusal", "rthTooFar",
    decl(/^const FUEL_PROJECT_MS = [^;]*;/m) + "\n" + decl(/^const FUEL_PROJECT_JUMP = [^;]*;/m) + "\n" + decl(/^let fuelProj = [^;]*;/m) + "\n"
    + grab("fuelProjection") + "\nreturn fuelProjection;");
  const P = mk({ now: () => 0 }, () => M8, here, () => [end], { _wpIndex: 0 }, { status: { fuel_l: 100 } }, () => 100, G.planeFrame,
    () => null, () => () => "survey", V, () => "survey", () => "survey", F.projectMission, () => ({ mode: "rth", h: { need: 10 } }),
    () => "loiter", () => null, () => false, () => false, () => null, () => null, () => null)();
  // 100 L aboard, the point at floor + reserve + 10 L: 40 L of the run east at 7 kn
  const wantM = 40 / M8.rateAt(SV) * SV * 1852;
  const atLL = P.turn ? fr.fromEN(P.turn.at.e, P.turn.at.n) : null;
  await check("8. THE CARD'S WALK SAYS WHERE ITS POINT LIES (fuelProjection, lifted, on the real projectMission): P.turnLL is "
              + "the point's place, 40 L along a run east from 100 L aboard; and P.walk hands on its legs, the set and its own ask "
              + "of the way home",
    () => P.turn && P.turnLL && near(P.turnLL.lat, atLL.lat, 1e-9) && near(P.turnLL.lon, atLL.lon, 1e-9)
          && near(G.distTo(here, P.turnLL), wantM, F.FUEL_STEP_M + 1) && near(P.turn.seconds, P.turn.alongM / (SV * KN), 1)
          && P.walk && P.walk.legs.length === P.legs && P.walk.needAt({ e: 0, n: 0 }) === 10 && P.walk.drift && P.walk.drift.e === 0,
    () => JSON.stringify({ turnLL: P.turnLL, m: P.turnLL && Math.round(G.distTo(here, P.turnLL)), want: Math.round(wantM) }));
  const sq = (src) => { const m = src.match(/guiConfirm\("Start the autonomous survey",\s*"([^"]+)"\)/); return m ? m[1] : null; };
  await check("8b. THE PREFLIGHT'S COPY OF START'S QUESTION is startRun's own, word for word (the preflight's Confirm stands "
              + "for Start's)",
    () => sq(grab("startRun")) === PF.START_WORDS,
    () => sq(grab("startRun")));
}

__finished = true;
console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exitCode = fails ? 1 : 0;
})();
