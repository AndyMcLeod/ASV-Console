// tests/ntm_alert.js - the NOTICES TO MARINERS card: which notices the page lists, and what it says when one
// comes onto the list during a run (static/asv.html ntm*; the console's side is tests/notices.py).
//
// Andy, 2026-12-02: "In the Alert card add a subsection for relevant Notice to Mariners warnings based on location and
// time of survey." His calls: within 10 nm (first 50, then "ok, 10 nm"), of the surveys AND the transits; "During the
// transit and the survey, the ASV may reach into an area of a new Notice. Make sure that is available"; "In the Alert
// Card create a short summary of the Notice and then an HTML link to the source."
//
// HOLDS:
//   1  the geometry: a notice inside a survey, a route through a notice's area, a survey's point inside it - 0 nm; a
//      point 9.9 nm off listed, 10.1 nm not, north and east;
//   2  the time: a notice listed only when in force while she is at that part - starting after she leaves it, or
//      ending before she reaches it, it is not; a notice with no dates is always in force; the nearest part in force
//      is the one named; NAVCEN's dates are DAYS (every first day 00:00:00 UTC, every last day 23:59:59 or 00:00:00
//      UTC), taken half a day wider each side, and shown as the UTC days they are - never the day before;
//   3  the plan's parts: her position, her plan's track (a survey's own legs left to the survey, home only after a
//      plan), the route she was sent, a passage's sections, each survey over its own window (its start time while
//      planning; NOW while a run is under way), the survey on the card;
//   4  NEW (first seen, or created by NAVCEN, within a day) and the order - NEW first, then the nearest;
//   5  THE ALERT: the first READ answer is the baseline; a notice that enters the list during a run is said once - a
//      note and the session log, by the supervising chart; not when idle, not twice, not before a read;
//   6  the asking: the box and freshness (15 min while running, an hour otherwise), READ NOW, a moved plan, a run
//      starting - and a controls window asks nothing;
//   7  the card: hidden until an answer and while the source is off; each row's summary as TEXT and a link only to
//      navcen.uscg.gov (anything else is the MSI map), in a new tab; the markup inside the mirrored card; a link
//      clicked in the controls window opens there (the relay passes it by).
//
// NOTE: the page's code is lifted into ONE function scope here (its lets assigned by its own functions are the same
// bindings the checks read - an eval'd let would not be: memory "a let in an eval is eval-scoped").

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);
// A zone WEST of UTC, whatever this machine's: there a UTC day read in local time is the day before (check 2d).
process.env.TZ = "America/New_York";

const fs = require("fs");
const path = require("path");
const H = fs.readFileSync(process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html"), "utf8")
  .split("\r\n").join("\n");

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
function grab(name) {
  let start = H.indexOf("\nfunction " + name + "(");
  let asy = false;
  if (start < 0) { start = H.indexOf("\nasync function " + name + "("); asy = true; }
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  start += 1;
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
function decl(re) {
  const m = H.match(re);
  if (!m) throw new Error("test setup: declaration " + re + " not found (renamed?)");
  return m[0];
}
// the block of the feature's constants and state, as the page declares them
function block(from, toLine) {
  const a = H.indexOf(from), b = H.indexOf(toLine, a);
  if (a < 0 || b < 0) throw new Error("test setup: block " + from + " not found");
  return H.slice(a, H.indexOf("\n", b));
}

// ── a DOM small enough to read ────────────────────────────────────────────────────────────────────────────────────
const W = { markup: 0 };
function textNode(v) { return { nodeType: 3, nodeValue: String(v), get textContent() { return this.nodeValue; } }; }
function makeEl(tag, id) {
  const el = { nodeType: 1, tagName: String(tag).toUpperCase(), id: id || "", className: "", title: "", style: {},
               childNodes: [], href: "", target: "", rel: "", onclick: null };
  // the classes a script toggles (the NTM chip's): kept apart from className, which the page writes whole elsewhere
  el.classList = { set: new Set(), toggle(name, on) { if (on) this.set.add(name); else this.set.delete(name); },
                   contains(name) { return this.set.has(name); } };
  Object.defineProperty(el, "textContent", {
    get: () => el.childNodes.map((n) => n.textContent).join(""),
    set: (v) => { el.childNodes = String(v) === "" ? [] : [textNode(v)]; },
  });
  Object.defineProperty(el, "innerHTML", { get: () => "", set: () => { W.markup++; } });
  el.appendChild = (c) => { el.childNodes.push(c); return c; };
  el.all = () => el.childNodes.flatMap((c) => c.nodeType === 1 ? [c, ...c.all()] : []);
  return el;
}
const IDS = ["ntmCard", "ntmReopen", "ntmClose", "ntmBox", "ntmSum", "ntmRead", "ntmList", "ntmFoot", "ntmFootTxt", "ntmAll",
             "ntmBtn"];

// ── the page's code in one scope ──────────────────────────────────────────────────────────────────────────────────
const NTM_FNS = ["ntmRunning", "ntmHull", "ntmInRing", "ntmPtSeg", "ntmSegSeg", "ntmSegs", "ntmSegsOf", "ntmDistNm", "ntmInForce",
                 "ntmIsNew", "ntmPlanParts", "ntmParts", "ntmBox", "ntmCovers", "ntmMatch", "ntmWhere", "ntmWhat",
                 "ntmDates", "ntmLink", "ntmAlert", "ntmFill", "ntmAsk", "ntmTick", "ntmClosed", "ntmSetClosed", "ntmBtnPressed",
                 "renderNtm", "ntmStart"];
const PAGE_FNS = ["flightWindow", "flightOwnM", "turnTimeFactor", "surveyStartT", "surveyDurH", "clockHMS", "dateHMS",
                  "fmtAge", "surgeWhen"];
const SRC = [
  decl(/^const WATER_ETA_SLACK = [^;]*;/m), decl(/^const WATER_WINDOW_PAD_S = [^;]*;/m),
  decl(/^const WATER_WINDOW_MAX_H = [^;]*;/m), decl(/^const PASSAGE_ONGOING = [^;]*;/m),
  block("const NTM_RADIUS_NM", "let ntmShown"), decl(/^const ntmSegMemo = [^;]*;/m),
  ...PAGE_FNS.map(grab), ...NTM_FNS.map(grab),
].join("\n");
const RealDate = Date;
function makePage(ls) {
  const env = { now: 1800000000000, sup: true, notes: [], logs: [], asks: [], answers: [], cardLines: [],
                timers: [], els: {}, shows: [], ls: ls || {} };
  for (const id of IDS) env.els[id] = makeEl(id === "ntmRead" || id === "ntmAll" ? "button" : "div", id);
  env.els.ntmCard.style.display = "none";                  // as the markup has it (7d)
  const $ = (s) => env.els[s.replace(/^#/, "")] || null;
  const document = { createElement: (t) => makeEl(t), createTextNode: (v) => textNode(v) };
  class FakeDate extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(env.now); }
    static now() { return env.now; }
  }
  const fetch = async (url) => {
    env.asks.push(url);
    const a = env.answers.shift();
    if (!a) throw new TypeError("Failed to fetch");
    return { ok: a.status < 400, status: a.status, json: async () => a.body };
  };
  const R = 6371008.8, rad = (d) => d * Math.PI / 180;
  const distTo = (a, b) => { const p = rad(b.lat - a.lat), q = rad(b.lon - a.lon);
    const h = Math.sin(p / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(q / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h)); };
  const lib = {
    $, document, fetch, Date: FakeDate, distTo,
    roleSpeedMS: (r) => ({ survey: 2.5, transit: 4, turn: 1.5 })[r] || 2.5,
    lineOfLeg: () => null,
    surveyLabel: (s) => "S" + s.n + " " + s.name,
    fmtDist: (m, dp) => (m / 1852).toFixed(dp == null ? 2 : dp) + " nm",
    patSourceLines: () => env.cardLines,
    punchPreM: () => 0, punchOwnM: (l) => l.length * 1000,
    supervising: () => env.sup,
    flashNote: (t) => env.notes.push(t),
    lsGet: (k, d) => (k in env.ls ? JSON.parse(env.ls[k]) : d),
    lsSet: (k, v) => { env.ls[k] = JSON.stringify(v); },
    showPanel: (el, show) => { env.shows.push(show); el.style.display = show ? "block" : "none"; },
    logClient: (k, d) => env.logs.push({ k, d }),
    setInterval: (f, ms) => env.timers.push({ f, ms, every: true }),
    setTimeout: (f, ms) => env.timers.push({ f, ms }),
  };
  const names = Object.keys(lib);
  const body = "let mission = {waypoints: [], lines: [], surveys: []}, asv = null, S = {}, runRoute = null, editingSv = null, "
    + "patStartT = null, patDurH = null, UIROLE = 'main';\n" + SRC + "\nreturn {"
    + [...NTM_FNS, "flightWindow"].join(", ")
    + ", set(o){ if('mission' in o) mission = o.mission; if('asv' in o) asv = o.asv; if('S' in o) S = o.S;"
    + " if('runRoute' in o) runRoute = o.runRoute; if('editingSv' in o) editingSv = o.editingSv;"
    + " if('patStartT' in o) patStartT = o.patStartT; if('patDurH' in o) patDurH = o.patDurH; if('UIROLE' in o) UIROLE = o.UIROLE;"
    + " if('ntmAns' in o){ ntmAns = o.ntmAns; ntmAnsAt = Date.now(); } if('ntmShowAll' in o) ntmShowAll = o.ntmShowAll; },"
    + " get st(){ return {ntmAns, ntmAsked, ntmBusy, ntmErr, ntmPlanErr, ntmList, ntmKnown, ntmShowAll}; },"
    + " K: {NTM_RADIUS_NM, NTM_POLL_MS, NTM_BUSY_MS, NTM_FRESH_RUN_S, NTM_FRESH_IDLE_S, NTM_NEW_S, NTM_SHOW_N, NTM_TICK_MS, NTM_DAY_PAD_S, NTM_CLOSED_KEY} };";
  const page = new Function(...names, body)(...names.map((n) => lib[n]));
  page.env = env;
  return page;
}
const flush = () => new Promise((r) => setImmediate(r));

// ── the world ─────────────────────────────────────────────────────────────────────────────────────────────────────
const NOW = 1800000000;                     // epoch s (env.now / 1000)
const LAT0 = 43.0, LON0 = -70.0, KX = 60 * Math.cos(LAT0 * Math.PI / 180);
const at = (e, n) => [+(LON0 + e / KX).toFixed(5), +(LAT0 + n / 60).toFixed(5)];         // nm east, nm north of her
const ptN = (id, e, n, x) => ({ id, layer: "hazNav", cat: "Hazard to navigation", kind: "Obstructions", waterway: "W",
  district: 1, begin: null, end: null, created: null, first_seen: null, summary: "s " + id,
  link: "https://navcen.uscg.gov/local-notices-to-mariners?district=1+0&subdistrict=n",
  geom: { t: "pt", parts: [[at(e, n)]] }, bbox: [...at(e, n), ...at(e, n)], ...x });
const pgN = (id, e0, n0, e1, n1, x) => { const r = [at(e0, n0), at(e1, n0), at(e1, n1), at(e0, n1)];
  return { ...ptN(id, 0, 0, x), geom: { t: "pg", parts: [r] }, bbox: [...at(e0, n0), ...at(e1, n1)] }; };
const HERE = { name: "her position", geo: { t: "pt", parts: [[at(0, 0)]] }, t0: NOW, t1: NOW + 3600 };
const p = makePage();
const R = p.K.NTM_RADIUS_NM;

console.log("The NOTICES TO MARINERS card:");

// 1. geometry
const d = (it, part) => p.ntmDistNm(it, part, R);
const north = [d(ptN("a", 0, 9.9), HERE), d(ptN("b", 0, 10.1), HERE)];
const east = [d(ptN("c", 9.9, 0), HERE), d(ptN("d", 10.1, 0), HERE)];
check("1. A POINT 9.9 nm OFF IS WITHIN, 10.1 nm IS NOT - north and east, in nm on the plane about the notice",
  () => R === 10 && Math.abs(north[0] - 9.9) < 0.01 && Math.abs(east[0] - 9.9) < 0.02 && north[1] > R && east[1] > R
        && p.ntmMatch([ptN("a", 0, 9.9), ptN("b", 0, 10.1), ptN("c", 9.9, 0), ptN("d", 10.1, 0)], [HERE], NOW)
             .map((x) => x.it.id).join() === "a,c",
  () => "north " + north.map((v) => v.toFixed(3)) + ", east " + east.map((v) => v.toFixed(3)));
const SURV = { name: "S1 Bay", geo: { t: "pg", parts: [[at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)]] }, t0: NOW, t1: NOW + 7200 };
const ROUTE = { name: "her route", geo: { t: "ln", parts: [[at(-30, 5), at(30, 5)]] }, t0: NOW, t1: NOW + 7200 };
const inside = [d(ptN("in", 0.2, 0.3), SURV), d(pgN("over", -2, 4, 2, 6), ROUTE), d(pgN("big", -40, -40, 40, 40), SURV),
                d(pgN("across", -0.5, -5, 0.5, 5), SURV)];
check("1b. 0 nm: a notice inside a survey, a route through a notice's area, a survey inside a notice's area, an area "
      + "across a survey's edge",
  () => inside.every((v) => v === 0), () => inside.join(", "));
const lineD = d(ptN("l", 3, 7), ROUTE), gapD = d(pgN("g", 3, 7, 4, 8), ROUTE);
check("1c. off a line, the distance to the nearest point ALONG it, not to its ends; an area by its nearest edge",
  () => Math.abs(lineD - 2) < 0.01 && Math.abs(gapD - 2) < 0.01, () => lineD.toFixed(3) + ", " + gapD.toFixed(3));
const hull = p.ntmHull([[0, 0], [2, 0], [1, 1], [2, 2], [0, 2], [1, 0.5]]);
check("1d. a survey's outline is the convex hull of its waypoints",
  () => hull.length === 4 && hull.every((q) => (q[0] === 0 || q[0] === 2) && (q[1] === 0 || q[1] === 2)),
  () => JSON.stringify(hull));

// 2. time - NAVCEN's dates are DAYS: a first day at 00:00:00 UTC, a last day at 23:59:59 (or 00:00:00) UTC
const DAY = 86400, D0 = Math.floor(NOW / DAY) * DAY;          // NOW's UTC day (NOW is 08:00 UTC on it)
const first = (k) => D0 + k * DAY, last = (k) => D0 + (k + 1) * DAY - 1;   // day k's BEGIN_DATE / END_DATE as NAVCEN writes them
const later = { ...SURV, name: "S2 Later", t0: NOW + 3 * DAY, t1: NOW + 3 * DAY + 3600 };   // 08:00-09:00 UTC, day 3
const T = (id, b, e) => ptN(id, 0, 0, { begin: b, end: e });
const m2 = p.ntmMatch([T("ends-before", first(-30), last(1)), T("starts-after", first(5), last(9)),
                       T("during", first(3), last(3)), T("undated", null, null), T("open-end", first(-30), null),
                       T("open-start", null, last(3))], [later], NOW).map((x) => x.it.id).sort();
check("2. LISTED ONLY WHEN IN FORCE WHILE SHE IS THERE: one whose last day is before she reaches the part, or whose first "
      + "day is after she leaves it, is not; one with no dates always is",
  () => m2.join() === "during,open-end,open-start,undated", () => m2.join());
const both = p.ntmMatch([T("later-only", first(3), last(3))],
  [{ ...HERE, t1: NOW + 600 }, { ...later, geo: { t: "pt", parts: [[at(0, 4)]] } }], NOW)[0];
check("2b. THE PART NAMED is the nearest one IN FORCE: a notice beside her now but in force only when she is at a "
      + "survey 4 nm off is named for that survey, at 4 nm",
  () => both && both.part.name === "S2 Later" && Math.abs(both.d - 4) < 0.01 && /4\.0 nm from S2 Later/.test(p.ntmWhere(both)),
  () => both && (both.part.name + " " + p.ntmWhere(both)));
// a part at a given UTC time on day k (h hours after its midnight), an hour long
const at_ = (k, h) => ({ ...HERE, t0: D0 + k * DAY + h * 3600, t1: D0 + k * DAY + h * 3600 + 3600 });
const inF = (it, part) => p.ntmMatch([it], [part], NOW).length === 1;
const lastToday = T("last-today", first(-30), last(0)), lastToday0 = T("last-today-0", first(-30), first(0));
const fromTomorrow = T("from-tomorrow", first(1), last(9));
const days = [inF(lastToday, at_(1, 3)), !inF(lastToday, at_(1, 13)), inF(lastToday0, at_(0, 20)),
              inF(fromTomorrow, at_(0, 18)), !inF(fromTomorrow, at_(0, 10))];
check("2c. NAVCEN'S DATES ARE DAYS where the notice is: one whose last day is today (23:59:59 UTC, or 00:00:00) is still "
      + "listed at 03:00 UTC tomorrow - 10 pm Eastern, its day not over - and gone by 13:00 UTC; one whose first day is "
      + "tomorrow is listed from noon UTC today (half a day each side, NTM_DAY_PAD_S), not at 10:00",
  () => days.every(Boolean) && p.K.NTM_DAY_PAD_S === 43200, () => JSON.stringify(days));
const dLander = p.ntmDates({ begin: Date.UTC(2026, 9, 19) / 1000, end: Date.UTC(2027, 3, 20, 23, 59, 59) / 1000 });
const dOne = p.ntmDates({ begin: first(2), end: last(2) }), dOpen = p.ntmDates({ begin: first(2), end: null });
const dBad = p.ntmDates({ begin: 1e17, end: null });
check("2d. THE DAYS SHOWN are NAVCEN's as it gives them - UTC days, never this computer's zone (this suite runs at "
      + process.env.TZ + ", where a first day read in local time is the day before); no clock; one day 'on'; a time out "
      + "of range no crash",
  () => dLander === "from 2026-10-19 to 2027-04-20" && dOne === "on " + new Date(first(2) * 1000).toISOString().slice(0, 10)
        && /^from \d{4}-\d\d-\d\d, no end given$/.test(dOpen) && dBad === "from ?, no end given",
  () => [dLander, dOne, dOpen, dBad].join(" | "));

// 3. the plan's parts
const sv = (lat, lon, id) => ({ lat, lon, sv: id });
const wp = (e, n, id) => { const q = at(e, n); return id ? sv(q[1], q[0], id) : { lat: q[1], lon: q[0] }; };
const MISSION = {
  waypoints: [wp(2, 0), wp(5, 0, "A"), wp(5, 2, "A"), wp(6, 2, "A"), wp(6, 0, "A"), wp(9, 0)],
  lines: [], surveys: [{ id: "A", n: 1, name: "Bay", settings: { start_t: NOW + 6 * 3600, duration_h: 2 } }],
  passage: { state: "running", sections: [{ from: wp(0, 0), via: [wp(0, 20)], to: wp(0, 40) }] },
};
const HOME = { lat: at(-3, 0)[1], lon: at(-3, 0)[0] };
p.set({ mission: MISSION, asv: { lat: LAT0, lon: LON0 }, S: { home: HOME, run: "stopped" },
        runRoute: [wp(0, 0), wp(1, 1)] });
p.env.cardLines = [[wp(20, 20), wp(22, 20)], [wp(20, 21), wp(22, 21)]];
const parts = p.ntmPlanParts(), byName = Object.fromEntries(parts.map((x) => [x.name, x]));
const track = byName["her plan"];
check("3. THE PLAN'S PARTS: her position, her plan's track, the route she was sent, the passage's section, the survey in "
      + "the plan by its label, and the survey on the card",
  () => ["her position", "her plan", "her route", "the passage's section 1", "S1 Bay", "the survey on the card"]
        .every((n) => byName[n]) && byName["S1 Bay"].geo.t === "pg" && byName["the survey on the card"].geo.t === "pg",
  () => parts.map((x) => x.name).join(" | "));
check("3b. HER PLAN'S TRACK runs from her through the waypoints and HOME, its survey's own legs left to the survey",
  () => track.geo.parts.length === 2 && track.geo.parts[0].length === 3 && track.geo.parts[1].length === 3
        && track.geo.parts[0][0][1] === LAT0 && track.geo.parts[1][2][0] === HOME.lon && track.geo.parts[1][2][1] === HOME.lat,
  () => JSON.stringify(track.geo.parts));
const svPart = byName["S1 Bay"];
check("3c. A SURVEY'S WINDOW while planning is its own: from its start time (6 h off) for its duration and flight",
  () => Math.abs(svPart.t0 - (NOW + 6 * 3600)) < 1 && svPart.t1 >= NOW + 8 * 3600 && svPart.t1 < Infinity,
  () => ((svPart.t0 - NOW) / 3600).toFixed(2) + " h to " + ((svPart.t1 - NOW) / 3600).toFixed(2) + " h");
p.set({ S: { home: HOME, run: "running" } });
const runParts = p.ntmPlanParts(), svRun = runParts.find((x) => x.name === "S1 Bay");
check("3d. ... and WHILE A RUN IS UNDER WAY every window begins NOW (the plan's waypoints are flown and unflown alike), "
      + "so a notice ending before her counted arrival is not dropped from a survey she may be in",
  () => svRun.t0 === NOW && svRun.t1 === svPart.t1
        && p.ntmMatch([ptN("ends-soon", 5.5, 1, { begin: first(-30), end: last(-1) })], [svRun], NOW).length === 1
        && p.ntmMatch([ptN("ends-soon", 5.5, 1, { begin: first(-30), end: last(-1) })], [svPart], NOW).length === 0,
  () => "t0 " + (svRun.t0 - NOW));
p.set({ mission: { waypoints: [], lines: [], surveys: [] }, runRoute: null, S: { home: HOME, run: "stopped" } });
p.env.cardLines = [];
const bare = p.ntmPlanParts();
p.set({ editingSv: "A", mission: MISSION });
p.env.cardLines = [[wp(5, 0), wp(5, 2)]];
const editing = p.ntmPlanParts();
check("3e. HOME only after a plan (no plan, no way home on the list); the card's survey only while it is not in the "
      + "plan already (✎ editing one: its own label names it)",
  () => bare.length === 1 && bare[0].name === "her position" && !editing.some((x) => x.name === "the survey on the card"),
  () => bare.map((x) => x.name).join() + " / " + editing.map((x) => x.name).join());
p.set({ editingSv: null, mission: { waypoints: [], lines: [], surveys: [] }, asv: null, runRoute: null });
p.env.cardLines = [];

// 4. NEW and the order
const newer = p.ntmMatch([ptN("old-near", 0, 1), ptN("new-far", 0, 8, { first_seen: NOW - 3600 }),
                          ptN("created-mid", 0, 5, { created: NOW - 7200 }), ptN("stale", 0, 2, { first_seen: NOW - 90000, created: NOW - 9e5 })],
                         [HERE], NOW);
check("4. NEW: first seen by this console, or created by NAVCEN, within a day - listed FIRST, then the nearest",
  () => newer.map((x) => x.it.id + (x.isNew ? "*" : "")).join() === "created-mid*,new-far*,old-near,stale",
  () => newer.map((x) => x.it.id + (x.isNew ? "*" : "")).join());

// 5. the alert
const q = makePage();
const ANS = (items, fetched) => ({ source: "navcen", map: "https://navcen.uscg.gov/msi", fetched_t: fetched ? NOW : null,
  age_s: 0, reading: !fetched, error: null, partial: 0, items });
q.set({ asv: { lat: LAT0, lon: LON0 }, S: { run: "running" } });
q.set({ ntmAns: ANS([], false) }); q.ntmFill(null);
const knownBefore = q.st.ntmKnown;
q.set({ ntmAns: ANS([ptN("A", 0, 1)], true) }); q.ntmFill(null);
const n0 = q.env.notes.length;
q.set({ ntmAns: ANS([ptN("A", 0, 1), ptN("B", 0, 3, { first_seen: NOW - 60 })], true) }); q.ntmFill(null);
const said = q.env.notes.slice(n0), logged = q.env.logs.filter((l) => l.k === "ntm_alert");
check("5. THE FIRST READ IS THE BASELINE (an answer with no read is not one); then A NOTICE ENTERING THE LIST DURING A RUN "
      + "is said - a note naming it NEW, where it is and its summary - and logged",
  () => knownBefore === null && n0 === 0 && said.length === 1 && /^NOTICE TO MARINERS \(NEW\) now on her plan: Hazard to navigation: Obstructions, 3\.0 nm from her position\. s B/.test(said[0])
        && logged.length === 1 && logged[0].d.ids.join() === "B" && logged[0].d.isNew === true,
  () => JSON.stringify(said) + " " + JSON.stringify(logged));
q.set({ ntmAns: ANS([ptN("A", 0, 1)], true) }); q.ntmFill(null);
q.set({ ntmAns: ANS([ptN("A", 0, 1), ptN("B", 0, 3)], true) }); q.ntmFill(null);
q.set({ ntmAns: ANS([ptN("A", 0, 1), ptN("B", 0, 3), ptN("C", 0, 4), ptN("D", 0, 5)], true) }); q.ntmFill(null);
const after = q.env.notes.slice(n0 + 1);
check("5b. SAID ONCE: one that leaves and comes back is not said again; two entering together are one note",
  () => after.length === 1 && /Hazard to navigation: Obstructions, 4\.0 nm from her position\. s C And 1 more - the Notices to Mariners card lists them/.test(after[0])
        && q.env.logs.filter((l) => l.k === "ntm_alert").pop().d.n === 2,
  () => JSON.stringify(after));
const before5c = q.env.notes.length;
q.set({ S: { run: "stopped" } });
q.set({ ntmAns: ANS([ptN("A", 0, 1), ptN("E", 0, 6)], true) }); q.ntmFill(null);
q.set({ S: { run: "running" } });
q.ntmFill(null);
q.env.sup = false;
q.set({ ntmAns: ANS([ptN("A", 0, 1), ptN("E", 0, 6), ptN("F", 0, 7)], true) }); q.ntmFill(null);
q.env.sup = true;
q.set({ S: { run: "paused" } });
q.set({ ntmAns: ANS([ptN("A", 0, 1), ptN("G", 0, 8)], true) }); q.ntmFill(null);
const tail = q.env.notes.slice(before5c);
check("5c. NOT WHEN IDLE (a notice that came on before the run is no news in it), NOT FROM A CHART THAT DOES NOT "
      + "SUPERVISE; and a PAUSED run is under way",
  () => tail.length === 1 && /s G/.test(tail[0]), () => JSON.stringify(tail));

// 6. the asking
const r = makePage();
r.set({ asv: { lat: LAT0, lon: LON0 }, S: { run: "stopped" } });
r.env.answers.push({ status: 200, body: ANS([ptN("A", 0, 1)], true) });
r.ntmTick();
(async () => {
  await flush();
  const a1 = r.env.asks.slice();
  r.ntmTick(); await flush();
  const a2 = r.env.asks.length;
  r.set({ S: { run: "running" } });
  r.env.answers.push({ status: 200, body: ANS([ptN("A", 0, 1)], true) });
  r.ntmTick(); await flush();
  const a3 = r.env.asks.slice(a2);
  r.env.answers.push({ status: 200, body: ANS([ptN("A", 0, 1)], true) });
  r.ntmTick(true); await flush();
  const a4 = r.env.asks.slice(a2 + a3.length);
  r.env.now += r.K.NTM_POLL_MS;
  r.env.answers.push({ status: 200, body: ANS([], true) });
  r.ntmTick(); await flush();
  const a5 = r.env.asks.length;
  r.set({ asv: { lat: LAT0 + 1, lon: LON0 } });
  r.env.answers.push({ status: 200, body: ANS([], true) });
  r.ntmTick(); await flush();
  const a6 = r.env.asks.length;
  const box = (u) => (/bbox=([^&]+)/.exec(u) || [])[1].split(",").map(Number);
  const b1 = box(a1[0]);
  check("6. IT ASKS for the box round the plan grown by twice the radius (a boat moving inside it is no new ask) and a "
        + "read no older than an hour while idle; not again at once",
    () => a1.length === 1 && /^\/api\/notices\?bbox=/.test(a1[0]) && /&fresh=3600$/.test(a1[0])
          && Math.abs((b1[3] - LAT0) * 60 - 2 * R) < 0.05 && Math.abs((LAT0 - b1[1]) * 60 - 2 * R) < 0.05 && a2 === 1,
    () => a1.join() + " then " + a2);
  check("6b. A RUN STARTING asks at once for a read no older than 15 minutes; READ NOW asks for one now; the poll's "
        + "interval asks again; a plan moved outside the box asks at once",
    () => a3.length === 1 && /&fresh=900$/.test(a3[0]) && a4.length === 1 && /&fresh=900&now=1$/.test(a4[0])
          && a5 === 4 && a6 === 5,
    () => JSON.stringify({ a3, a4, a5, a6 }));
  r.ntmTick(true); await flush();                          // no answer queued: the console "does not answer"
  const failedErr = r.st.ntmErr, a7 = r.env.asks.length;
  r.env.now += r.K.NTM_BUSY_MS - 1000;
  r.ntmTick(); await flush();
  const a8 = r.env.asks.length;
  r.env.now += 1000;
  r.env.answers.push({ status: 200, body: ANS([], true) });
  r.ntmTick(); await flush();
  const a9 = r.env.asks.length;
  check("6c. A CONSOLE THAT DOES NOT ANSWER is said, and asked again after NTM_BUSY_MS, not before",
    () => /did not answer/.test(failedErr || "") && a8 === a7 && a9 === a7 + 1 && r.st.ntmErr === null,
    () => JSON.stringify({ failedErr, a7, a8, a9 }));
  const c = makePage();
  c.set({ UIROLE: "controls", asv: { lat: LAT0, lon: LON0 } });
  c.env.answers.push({ status: 200, body: ANS([], true) });
  c.ntmTick(true); await flush();
  check("6d. A CONTROLS WINDOW ASKS NOTHING (it shows the chart's card, mirrored)", () => c.env.asks.length === 0);

  // 7. the card
  const v = makePage();
  v.renderNtm(true);
  const hidden0 = v.env.els.ntmCard.style.display;
  v.set({ ntmAns: { ...ANS([], true), source: "off" } }); v.ntmFill(null);
  const hiddenOff = v.env.els.ntmCard.style.display;
  v.set({ asv: { lat: LAT0, lon: LON0 } });
  const items = [ptN("ok", 0, 1, { summary: "<img src=x onerror=alert(1)> Mooring", first_seen: NOW - 10 }),
                 ptN("js", 0, 2, { link: "javascript:alert(1)" }), ptN("ev", 0, 3, { link: "https://evil.example/x" }),
                 ...[4, 5, 6, 7, 8].map((k) => ptN("n" + k, 0, k))];
  v.set({ ntmAns: ANS(items, true) }); v.ntmFill(null);
  const box7 = v.env.els.ntmCard, rows = v.env.els.ntmList.childNodes, links = v.env.els.ntmList.all().filter((e) => e.tagName === "A");
  check("7. THE CARD: hidden until the console answers and while its source is off; then the list, " + v.K.NTM_SHOW_N
        + " rows, NEW first with its mark, and a sum of how many and how many NEW",
    () => hidden0 === "none" && hiddenOff === "none" && box7.style.display === "block" && rows.length === 6
          && rows[0].className === "ntm-row new" && /NEW/.test(rows[0].textContent)
          && v.env.els.ntmSum.textContent === "8 within 10 nm, 1 NEW" && v.env.els.ntmAll.style.display === ""
          && v.env.els.ntmAll.textContent === "SHOW ALL 8",
    () => JSON.stringify({ hidden0, hiddenOff, n: rows.length, sum: v.env.els.ntmSum.textContent, all: v.env.els.ntmAll.textContent }));
  check("7b. EACH ROW: the summary as TEXT (no markup is ever written), then the waterway, the dates and a link to the "
        + "source in a new tab - only ever on navcen.uscg.gov: anything else is the MSI map",
    () => W.markup === 0 && rows[0].textContent.includes("<img src=x onerror=alert(1)> Mooring")
          && links.length === 6 && links.every((a) => /^https:\/\/navcen\.uscg\.gov\//.test(a.href) && a.target === "_blank"
                                                       && /noopener/.test(a.rel))
          && links[0].href.includes("local-notices-to-mariners?district=1") && links[0].textContent === "District 1 Local Notice to Mariners"
          && links[1].href === "https://navcen.uscg.gov/msi" && links[2].href === "https://navcen.uscg.gov/msi"
          && links[1].textContent === "NAVCEN MSI map",
    () => links.map((a) => a.href).join(" | "));
  v.set({ ntmShowAll: true }); v.ntmFill(null);
  check("7c. SHOW ALL lists every one", () => v.env.els.ntmList.childNodes.length === 8 && v.env.els.ntmAll.textContent === "SHOW FEWER");
  v.ntmFill(null); v.ntmFill(null);
  check("7c2. THE CARD IS SHOWN ONCE, not at every fill: it is placed on the chart when it comes up, and left where "
        + "the operator puts it after",
    () => JSON.stringify(v.env.shows) === "[true]", () => JSON.stringify(v.env.shows));
  const aStart = H.indexOf('<div class="vcard alertcard" id="alertCard">'), aEnd = H.indexOf("\n  </div>", aStart);
  const nStart = H.indexOf('<div class="vcard ntmcard" id="ntmCard" style="display:none">'), nEnd = H.indexOf("\n  </div>", nStart);
  const alertHtml = H.slice(aStart, aEnd), ntmHtml = H.slice(nStart, nEnd);
  const cssAt = H.indexOf('const s = document.createElement("style"); s.textContent =');
  const CSS = H.slice(cssAt, H.indexOf("document.head.appendChild(s);", cssAt));
  const relay = (/document\.addEventListener\("click", e=>\{ if\(!e\.isTrusted\) return;[\s\S]*?uiBus\.postMessage\(\{t:"ev", kind:"click", id:el\.id\}\);/.exec(H) || [""])[0];
  check("7d. A CARD OF ITS OWN, not a part of the Alert card: hidden in the markup until an answer, its list, READ NOW, "
        + "SHOW ALL and the MSI map inside it and nothing of it left in the Alert card",
    () => aStart > 0 && nStart > aEnd && IDS.every((id) => (H.match(new RegExp('id="' + id + '"', "g")) || []).length === 1)
          && IDS.filter((id) => id !== "ntmCard" && id !== "ntmReopen" && id !== "ntmBtn").every((id) => ntmHtml.includes('id="' + id + '"'))
          && ntmHtml.includes('id="ntmHead"')
          && ntmHtml.includes('<span>NOTICES TO MARINERS</span>') && ntmHtml.includes('href="https://navcen.uscg.gov/msi"')
          && !/ntm/i.test(alertHtml) && !/NOTICES? TO MARINERS/i.test(alertHtml),
    () => JSON.stringify({ aStart, aEnd, nStart, nEnd }));
  check("7d2. ... A CARD LIKE THE OTHERS: mirrored to the controls window and wrapped there, hidden on the chart while "
        + "that window holds the cards, resized and dragged by its head on the chart; a link clicked in the controls "
        + "window opens THERE - the relay passes it by",
    () => /"#ntmCard"/.test(decl(/const UI_BRIDGED = \[[^\]]*\]/))
          && /"#ntmCard":"Notices to Mariners"/.test(decl(/const UI_CARD_TITLES = \{[^}]*\}/))
          && /body\.ui-split #ntmCard\b/.test(CSS)
          && /\{sel:"#ntmCard",\s+body:"#ntmBody"\}/.test(H.slice(H.indexOf("const RESIZABLE_CARDS"), H.indexOf("function loadCardSizes")))
          && /makeDraggablePanel\(\$\("#ntmCard"\), \$\("#ntmHead"\), \{key: NTMCARD_KEY, ignore: "#ntmClose"\}\)/.test(H)
          && /if\(e\.target\.closest\("a\[href\]"\)\) return;/.test(relay),
    () => JSON.stringify({ relay: relay.length }));
  // 8. closed, and brought back
  const store = {};
  const k = makePage(store);
  k.set({ asv: { lat: LAT0, lon: LON0 }, ntmAns: ANS(items, true) });
  k.ntmStart(); k.ntmFill(null);
  const K = k.env.els, key = k.K.NTM_CLOSED_KEY;
  const open0 = [K.ntmCard.style.display, K.ntmReopen.style.display];
  K.ntmClose.onclick();
  const shut = [K.ntmCard.style.display, K.ntmReopen.style.display, K.ntmReopen.textContent, K.ntmReopen.className, store[key]];
  check("8. THE CLOSE BUTTON puts the card away and stands the NOTICES pill in its place, with how many notices are "
        + "listed and how many are NEW; the choice is kept",
    () => JSON.stringify(open0) === '["block","none"]'
          && JSON.stringify(shut) === '["none","block","NOTICES 8 · 1 NEW","vminipill new","true"]',
    () => JSON.stringify({ open0, shut }));
  k.set({ S: { run: "running" } });
  const notes8 = k.env.notes.length, asks8 = k.env.asks.length;
  k.set({ ntmAns: ANS([...items, ptN("late", 0, 9)], true) }); k.ntmFill(null);
  k.env.answers.push({ status: 200, body: ANS([...items, ptN("late", 0, 9)], true) });
  k.ntmTick(true); await flush();
  check("8b. A CLOSED CARD STAYS CLOSED and nothing else stops: a notice entering the list during a run is still said, "
        + "the console is still asked, and the pill counts it",
    () => K.ntmCard.style.display === "none" && K.ntmReopen.style.display === "block"
          && k.env.notes.length === notes8 + 1 && /^NOTICE TO MARINERS now on her plan/.test(k.env.notes[notes8])
          && k.env.asks.length === asks8 + 1 && K.ntmReopen.textContent === "NOTICES 9 · 1 NEW",
    () => JSON.stringify({ card: K.ntmCard.style.display, notes: k.env.notes.slice(notes8), asks: k.env.asks.length - asks8,
                           pill: K.ntmReopen.textContent }));
  const k2 = makePage(store);                               // the page loaded again: the same storage
  k2.set({ asv: { lat: LAT0, lon: LON0 }, ntmAns: ANS([ptN("old", 0, 2)], true) }); k2.ntmFill(null);
  const again = [k2.env.els.ntmCard.style.display, k2.env.els.ntmReopen.style.display, k2.env.els.ntmReopen.textContent,
                 k2.env.els.ntmReopen.className];
  k2.set({ ntmAns: { ...ANS([], true), source: "off" } }); k2.ntmFill(null);
  const offPill = k2.env.els.ntmReopen.style.display;
  const k3 = makePage(store); k3.renderNtm(true);
  check("8c. ... OVER A RELOAD TOO, the pill without a mark when none is NEW; and no pill while there is nothing to "
        + "show - the source off, or no answer yet",
    () => JSON.stringify(again) === '["none","block","NOTICES 1","vminipill"]' && offPill === "none"
          && k3.env.els.ntmReopen.style.display === "none" && k3.env.els.ntmCard.style.display === "none",
    () => JSON.stringify({ again, offPill, none: k3.env.els.ntmReopen.style.display }));
  K.ntmReopen.onclick();
  check("8d. THE PILL BRINGS IT BACK: the card with its list, the pill gone, and the choice kept",
    () => K.ntmCard.style.display === "block" && K.ntmReopen.style.display === "none" && store[key] === "false"
          && K.ntmList.childNodes.length === 6 && makePage(store).ntmClosed() === false,
    () => JSON.stringify({ card: K.ntmCard.style.display, pill: K.ntmReopen.style.display, kept: store[key] }));
  const pillAt = H.indexOf('<div class="vminipill" id="ntmReopen"');
  const splitCss = (CSS.match(/body\.ui-split [^"]*/g) || []).join(" ");
  check("8e. IN THE PAGE: the close button is in the card's head and is no drag grip; the pill is outside the card, "
        + "hidden in the markup, mirrored to the controls window with a place of its own there, and hidden on the chart "
        + "while that window holds the cards",
    () => /<div class="vhead" id="ntmHead"><span>NOTICES TO MARINERS<\/span><span class="vclose" id="ntmClose" title="[^"]+">&times;<\/span><\/div>/.test(ntmHtml)
          && pillAt > nEnd && /^<div class="vminipill" id="ntmReopen" title="[^"]+" style="display:none;left:658px;top:96px;">NOTICES<\/div>/.test(H.slice(pillAt))
          && /"#ntmReopen"/.test(decl(/const UI_BRIDGED = \[[^\]]*\]/))
          && /body\.ui-controls #ntmReopen\{position:fixed!important;left:60px!important;top:12px!important;/.test(CSS)
          && /body\.ui-controls\.ui-away #ntmReopen\{display:none!important;\}/.test(CSS)
          && /body\.ui-split #ntmReopen\b/.test(splitCss),
    () => JSON.stringify({ pillAt, nEnd }));

  check("8f. A CLICK ON THE PILL IN THE CONTROLS WINDOW REACHES THE CHART: the pill is bridged on its own, and the relay "
        + "passes a bridged container by - but not one named a button",
    () => /const UI_BUTTON_ROOTS = \[[^\]]*"#ntmReopen"[^\]]*\];/.test(H)
          && /if\(\(UI_BRIDGED\.includes\("#"\+el\.id\) && !UI_BUTTON_ROOTS\.includes\("#"\+el\.id\)\)\s+\|\| el\.classList\.contains\("controls"\)\) return;/.test(relay)
          && /if\(m\.kind==="click"\)\{ el\.click\(\); \}/.test(H),
    () => JSON.stringify({ relay: relay.length }));

  const s = makePage();
  s.ntmStart();

  // 9. THE NTM CHIP (the operator, 2026-12-25: "Notice to Mariners has disappeared. Add a chip and card for it.").
  // The card had not gone: in the controls window the Navigation and Engineering cards, sent there, lay over it, and
  // the NOTICES pill stands only while the card is CLOSED, so nothing on the screen brought it back. The chip is a
  // button of the control column, there whatever lies over the card or the pill.
  const cs = {};
  const c9 = makePage(cs);
  const chip = c9.env.els.ntmBtn, cls = () => [...chip.classList.set].sort().join(" ");
  c9.ntmStart();
  c9.renderNtm(true);
  const before = cls();                                    // no answer yet
  c9.set({ ntmAns: { ...ANS([], true), source: "off" } }); c9.ntmFill(null);
  const off = cls();
  c9.set({ asv: { lat: LAT0, lon: LON0 }, ntmAns: ANS([ptN("old", 0, 2)], true) }); c9.ntmFill(null);
  const up = cls();
  c9.set({ ntmAns: ANS(items, true) }); c9.ntmFill(null);   // one of these is NEW
  const upNew = cls();
  c9.env.els.ntmClose.onclick();
  const shutNew = cls();
  check("9. THE NTM CHIP SAYS HOW THE CARD STANDS: lit while the card is up and not while it is closed; amber while a "
        + "listed notice is NEW, card up or closed; dim while there is nothing to show - no answer yet, or the source off",
    () => before === "none" && off === "none" && up === "on" && upNew === "new on" && shutNew === "new",
    () => JSON.stringify({ before, off, up, upNew, shutNew }));

  const ckey = c9.K.NTM_CLOSED_KEY, E9 = c9.env.els;
  // a press on a chip the page never bound is no press: said in the check, not a throw of the suite's
  const press = (el) => { if (typeof el.onclick !== "function") return false; el.onclick(); return true; };
  const wired = press(chip);                               // closed -> up
  const pressed1 = [E9.ntmCard.style.display, E9.ntmReopen.style.display, cs[ckey], cls()];
  press(chip);                                             // up -> closed
  const pressed2 = [E9.ntmCard.style.display, E9.ntmReopen.style.display, cs[ckey], cls()];
  check("9b. PRESSED, IT SHOWS THE CARD OR PUTS IT AWAY, as the close button and the NOTICES pill do: the card and the "
        + "pill change places, the choice is kept, and nothing is said",
    () => wired && JSON.stringify(pressed1) === '["block","none","false","new on"]'
          && JSON.stringify(pressed2) === '["none","block","true","new"]' && c9.env.notes.length === 0,
    () => JSON.stringify({ wired, pressed1, pressed2, notes: c9.env.notes }));

  const os = {};
  const o9 = makePage(os); o9.ntmStart();
  press(o9.env.els.ntmBtn);                                // no answer yet
  const said0 = o9.env.notes.slice(), kept0 = os[o9.K.NTM_CLOSED_KEY];
  o9.set({ ntmAns: { ...ANS([], true), source: "off" } }); o9.ntmFill(null);
  press(o9.env.els.ntmBtn);                                // the source off
  const said1 = o9.env.notes.slice(1), kept1 = os[o9.K.NTM_CLOSED_KEY];
  check("9c. WITH NOTHING TO SHOW THE PRESS SAYS WHY AND CHANGES NOTHING: before the console has answered, and with "
        + "its notices source off - each in its own words, the card still hidden and no choice stored",
    () => JSON.stringify(said0) === '["Notices to Mariners: the console has not answered yet."]'
          && JSON.stringify(said1) === '["Notices to Mariners: the notices source is off on this console."]'
          && kept0 === undefined && kept1 === undefined && o9.env.els.ntmCard.style.display === "none",
    () => JSON.stringify({ said0, said1, kept0, kept1 }));

  // a console that does not answer is something to show: the card is up, saying so, and the chip works it
  const es = {};
  const e9 = makePage(es); e9.ntmStart();
  e9.set({ asv: { lat: LAT0, lon: LON0 } });
  e9.ntmTick(true); await flush(); await flush();          // no answer queued: the ask fails
  const E = e9.env.els, eCls = () => [...E.ntmBtn.classList.set].sort().join(" ");
  const errUp = [/did not answer/.test(e9.st.ntmErr || ""), E.ntmCard.style.display, eCls()];
  press(E.ntmBtn);
  const errShut = [E.ntmCard.style.display, E.ntmReopen.style.display, es[e9.K.NTM_CLOSED_KEY], eCls(), e9.env.notes.length];
  check("9c2. A CONSOLE THAT DID NOT ANSWER IS SOMETHING TO SHOW - the card is up saying so and the chip lit - and the "
        + "press puts that card away like any, saying nothing",
    () => JSON.stringify(errUp) === '[true,"block","on"]' && JSON.stringify(errShut) === '["none","block","true","",0]',
    () => JSON.stringify({ errUp, errShut, notes: e9.env.notes }));

  const column = H.slice(H.indexOf('<div class="controls">'), H.indexOf("</div>", H.indexOf('<div class="controls">')));
  const colIds = [...column.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  check("9d. IN THE PAGE: the chip is a button of the control column, between SRC and NAV, with a tooltip - the column "
        + "is mirrored, so it is in the controls window and its press is relayed like any button's - and its two states "
        + "have a style",
    () => colIds.indexOf("ntmBtn") === colIds.indexOf("srcBtn") + 1 && colIds.indexOf("navBtn") === colIds.indexOf("ntmBtn") + 1
          && /<button class="ctl small" id="ntmBtn" title="Show or hide the Notices to Mariners card: the notices in force near her and her plan\. Its edge is amber while a listed notice is new\.&#10;More: Operations manual 4\.7 Notices to Mariners">NTM<\/button>/.test(column)
          && /#ntmBtn\.new\{border-color:var\(--warn\);\}/.test(H) && /#ntmBtn\.none\{opacity:\.5;\}/.test(H),
    () => JSON.stringify(colIds));

  check("7e. A CHART PAGE STARTS IT from connect() - the tick every " + s.K.NTM_TICK_MS / 1000 + " s, and a first one once "
        + "the plan has loaded",
    () => /\n  ntmStart\(\);[^\n]*\n\}/.test(H.slice(H.indexOf("\nfunction connect("), H.indexOf("\nfunction connect(") + 2500))
          && s.env.timers.some((t) => t.every && t.ms === s.K.NTM_TICK_MS) && s.env.timers.some((t) => !t.every),
    () => JSON.stringify(s.env.timers.map((t) => [t.ms, !!t.every])));

  console.log("\n" + (fails ? fails + " CHECK(S) FAILED" : "all checks passed") + " (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();
