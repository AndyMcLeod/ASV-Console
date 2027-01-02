// tests/passage_sail.js - the passage, sailed: its sections, each sent ahead of her, the hold, the port, Divert, Continue.
//
// Andy, 2026-10-12: "Step 5" of the long-transit plan - sail the planned passage; and, asked what she does at the end
// of the last section sent with no window open to send the next: "she should hold". Here:
//   1-1c  THE SECTIONS (coarse.js cutSections): cut at every port and about every SECTION_M, each end at water clear
//         all round to hold in - never beside a danger, never in a port's circle; a stretch with no such water makes a
//         longer section; each section from where the last ended, its turning points between;
//   2     THE RECORD the passage is sailed from (sailRecord), and what is refused before it is (sailRefusal);
//   3     THE REST OF A SECTION from where she left it (sectionRest);
//   4-4b  SAIL PASSAGE: section 1 planned from her position through its turning points to its held end, sent as a
//         Transit with its hold disc and coast, the record kept on the plan; a section that cannot be planned - nothing
//         sent, nothing kept;
//   5-5d  AHEAD OF HER (passageTick): ONE WHOLE SECTION AHEAD (2026-10-15) - the next section planned and sent as soon as
//         she is on the last one sent (right after Sail; as she enters each), AFTER what she has left - read when it is
//         sent, not when it was planned; not while a whole section is still queued, not while the guard has something in hand,
//         not past a port, not twice inside a minute, not from a window that does not supervise; a route changed while
//         it planned, or a boat that reached her hold meanwhile - nothing sent; (5x, 2026-12-13) a section sent ahead
//         reads its chart image with no budget, only the cap, and the operator's first section within it (2 page
//         mutants, the flag never or always set: both caught);
//   6     SHE HOLDS at the end of the last section sent: the hold said - a fuel stop, the arrival, the end she waits at;
//   7     LEFT FOR ANOTHER COMMAND: a Go-To, an RTH, a Stop - where she left it kept; a guard escape is waited out;
//   8-8b  CONTINUE PASSAGE: from a hold, the next section from where she is; left mid-section, back to where she left it
//         and the rest of it; at a port, refused while what is aboard does not reach the next port with 20%; under way,
//         refused;
//   9     DIVERT: a Go-To, the leaving kept with the port; a Go-To that was not taken leaves the passage as it was;
//   10    the x drops it; the command bar's Continue passage shown only while she waits, gated in words;
//   10b   the drawing: each section's line, a mark at each end, an X where she left it;
//   11    THE WIRING: the end-of-plan RTH chain (and the card's prediction) stands down at a passage's hold; the tick on
//         every frame after the read-ahead; the buttons, the chart's row, the plan's loader, the coarse plan's sections.
// STEP 6 (Andy's plan: "RTH back along the corridor, the water-level offset per section"):
//   12-12e THE SECTIONS HOME (coarse.js homeSections): back the way it came when home is where it left from, on when
//         home is where it arrives, the shorter way round a passage that comes back to its start; rejoined where she
//         is, at a section's end the whole next section home; turning points reversed; the last ending at home; none
//         when home is at neither end or she is far off it;
//   13-13e THE WAY HOME, SAILED (homeRecord, sailHome, doRTH past RTH_MAX_M): the operator's RTH sent home along the
//         passage as an RTH, the passage on the plan becoming the way home; never the low-fuel monitor's, or to a
//         ROC's home; refused on too little fuel for the first port; each next section sent ahead of her as an RTH;
//         HOME at the end; a second RTH along the same passage; left and continued;
//   14-14e THE WATER A SECTION IS PLANNED AT (sectionLevel, sectionWater, atWaterLevel, chart.js buildKeepouts'
//         waterOffsetM): the lowest trusted level along it, chart datum otherwise, a manual level lowering it only;
//         read along its own points over the hours she is expected in it; planned on the chart built at that level,
//         the guard's own put back; the wiring.
// THE ARRIVAL IS THE END OF THE MISSION (Andy, 2026-11-12: "all end of mission should RTH unless over-ridden by user"):
//   16-16g an overnight passage from Pago Pago held at its arrival 7.5 h: sailOwnsHold owned the arrival, so the chain
//         stood down, and a chained RTH past RTH_MAX_M was refused rather than sailed home along the passage. Now the
//         chain's own condition (read out of onState) fires there and the card predicts it, from a reloaded tab too;
//         home far, she goes home along the passage as the RTH button sends her; in range, a routed RTH; End of plan
//         LOITER (the operator's word) holds her; a section's end, a fuel stop and the way home's own end stay holds;
//         a chained RTH refused - no passage, too little fuel - is recorded, so the cards stop promising one. And (the
//         review): along the passage from the ARRIVAL only - a far chain from a hold no record names is refused as
//         before; in a view-only tab nothing is planned, sent or claimed; a lost reply is not a refusal.
// THE CHART READ STOPPED UNDER THE WAY HOME (2026-11-15, a SAFETY defect an adversarial review found):
//   17x   the page's own coarse field home canceled the read it shared with the way home (the same tiles are the same
//         job: tests/passage_plan.js 16s drives the two against the console's own job code), and the planner answered
//         "canceled" as a plain error - final for the end-of-plan chain and the monitor. The field sends no cancel now
//         (the page's one, 2026-12-11: a Plan passage withdrawn for the way home takes back its own ask - 17z),
//         and the planner ITSELF (passagePlanFor lifted, the console's read answering "canceled") answers a read
//         stopped from elsewhere late, not kept, naming the cause; handed that, the chain is asked again and not
//         recorded refused, the monitor told late, the operator told to press again.
//         PROVEN BY MUTATION (scratchpad mut_cc.py, the page on scratch copies through ASV_HTML), each caught by 17x (and by
//         passage_plan 16t): the stopped-read branch dead; answered without late; said kept; not logged; said in the
//         old words. (The Passage tab's line left "reading" is passage_plan 16t's alone: this suite stubs the line.)
//
// PROVEN BY MUTATION, 2026-12-06 (the planner follow-ups; Andy, 2026-12-06: "Fix the planner follow-ups") - 5 mutations
// RUN against this suite, each one change in a scratch clone of the tree with this suite run there as the hook runs it;
// 5 caught here, none by a throw alone:
//   * a refused section end back to the fixed phrase                         -> 18
//   * Sail passage's banner drops the held-off end                           -> 18b
//   * the next section sent ahead says a held-off end in a passing note only -> 18b
//   * Continue passage's banner drops the held-off end                       -> 18b
//   * the way home's banner drops the held-off end                           -> 18b
//
//   node tests/passage_sail.js   # exit 0 = pass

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
const H = fs.readFileSync(process.env.ASV_HTML || path.join(APP, "static", "asv.html"), "utf8");
const C = require(path.join(APP, "static", "js", "coarse.js"));
const F = require(path.join(APP, "static", "js", "fuel.js"));
const PY = fs.readFileSync(path.join(__dirname, "..", "asv_console.py"), "utf8");   // the mission store (15c)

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
  const start = H.search(new RegExp("(async )?function " + name + "\\("));
  if (start < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  let k = H.indexOf("{", H.indexOf(")", start)), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
const decl = (name) => { const m = new RegExp("const " + name + " = [^;]+;").exec(H); if (!m) throw new Error(name + " gone"); return m[0]; };
// THE END-OF-PLAN CHAIN'S OWN CONDITION, read out of onState (16): an `if` in the frame handler, not a function, so the
// world evaluates its text - the gates the page fires on, not a copy of them
const CHAIN = /if\((s\.run==="running" && st\.holding && s\.completion==="rth"[\s\S]*?)\)\{\s*rthChained=true;/.exec(H);
if (!CHAIN) throw new Error("test setup: the end-of-plan chain's condition not found in onState (reworded?)");
const M = 111320;
const distTo = (a, b) => Math.hypot((b.lat - a.lat) * M, (b.lon - a.lon) * M * Math.cos((a.lat + b.lat) / 2 * Math.PI / 180));
const east = (p, m) => ({ lat: p.lat, lon: p.lon + m / (M * Math.cos(p.lat * Math.PI / 180)) });
console.log("The passage, sailed:");

(async () => {
  // ── 1. the sections ─────────────────────────────────────────────────────────────────────────────────────────────
  const N = C.GRID_N, N2 = N * N, CD = C.CELL_DEG;
  const grid = (tx, ty) => { const W = tx * C.TILE_DEG - 180, S = ty * C.TILE_DEG - 90;
    return { head: { tile: [W, S, W + C.TILE_DEG, S + C.TILE_DEG] }, C: new Int16Array(N2).fill(300), T: new Int16Array(N2).fill(300),
             A: new Int16Array(N2).fill(32767), tx, ty }; };
  const TX = Math.round((-70.75 + 180) / C.TILE_DEG), TY = Math.round((43.0 + 90) / C.TILE_DEG);
  const tiles = [0, 1, 2, 3].map((i) => grid(TX + i, TY));
  const ll = (g, c, r) => ({ lat: (g.ty * N + r + 0.5) * CD - 90, lon: (g.tx * N + c + 0.5) * CD - 180 });
  const A0 = ll(tiles[0], 10, 128), Z0 = ll(tiles[3], 245, 128);           // ~80 km east along one row of open water
  const p1 = C.planPassage({ grids: tiles, floorDm: 30, points: [{ ...A0, port: true }, { ...Z0, port: true }], sectionM: 20000 });
  const s1 = p1.sections || [];
  const f1 = C.buildField(tiles, 30);
  const ports1 = [A0, Z0].map((p) => C.cellOf(p));
  const allSafe = s1.slice(0, -1).every((c) => C.holdSafe(f1, c.to, ports1));
  const chained = s1.every((c, k) => k === 0 || distTo(c.from, s1[k - 1].to) < 1);
  const lens = s1.map((c) => c.lengthM);
  check("1. THE SECTIONS over ~80 km of open water: cut about every 20 km, each end water clear all round to hold in and "
        + "outside the ports' circles, each section from where the last ended, the last ending at the arrival (a port)",
        () => s1.length === 4 && lens.slice(0, -1).every((m) => Math.abs(m - 20000) < 2000) && allSafe && chained
              && s1[s1.length - 1].end === "port" && s1[s1.length - 1].port === 1 && s1.slice(0, -1).every((c) => c.end === "hold"),
        () => s1.length + " sections: " + lens.map((m) => (m / 1000).toFixed(1)).join(", ") + " km; safe " + allSafe + ", chained " + chained);

  // a fuel stop half way, and a CANAL where the 20 km mark falls: land across the whole tile but rows 127-129, 81 cells
  // along - the only way, so the route runs beside danger there whatever it prefers. (A shoal beside the line until
  // 2026-10-14: open water first now keeps the route off it, and the mark no longer fell beside anything.)
  const t1b = [0, 1, 2, 3].map((i) => grid(TX + i, TY));
  const mid = ll(t1b[1], 250, 128);
  const at20 = C.cellOf(east(A0, 20000)), g20 = t1b.find((g) => g.tx === Math.floor(at20.gx / N));
  for (let r = 0; r < N; r++) for (let c = -40; c <= 40; c++) {
    if (r >= 127 && r <= 129) continue;
    const gx = at20.gx + c - g20.tx * N; if (gx >= 0 && gx < N) { g20.C[r * N + gx] = 0; g20.T[r * N + gx] = 0; }   // land
  }
  const p1b = C.planPassage({ grids: t1b, floorDm: 30, points: [{ ...A0, port: true }, { ...mid, port: true }, { ...Z0, port: true }], sectionM: 20000 });
  const s1b = p1b.sections || [];
  const f1b = C.buildField(t1b, 30);
  const k20 = s1b.findIndex((c) => c.end === "hold");
  const cutOff = k20 >= 0 ? Math.abs(s1b[k20].lengthM - 20000) : -1;
  check("1b. A FUEL STOP is always a section's end (a port); where the 20 km mark falls beside a danger, the end moves to "
        + "clear water - never beside it",
        () => s1b.some((c) => c.end === "port" && c.port === 1 && distTo(c.to, mid) < 1) && k20 >= 0
              && C.holdSafe(f1b, s1b[k20].to, [A0, mid, Z0].map((p) => C.cellOf(p))) && cutOff > 300,
        () => s1b.map((c) => c.end + " " + (c.lengthM / 1000).toFixed(1)).join(" | ") + "; the cut moved " + cutOff.toFixed(0) + " m");

  // a long stretch with no water clear all round: a canal the whole way, dangers touching both its sides and land past
  // them - one longer section. (Two rows of shoal across open water until 2026-10-14: open water first now leaves them
  // for the clear water beside them, where she can hold.)
  const t1c = [0, 1].map((i) => grid(TX + i, TY));
  for (const g of t1c) for (let c = 0; c < N; c++) {
    g.T[127 * N + c] = 10; g.T[129 * N + c] = 10;
    for (let r = 0; r < N; r++) if (r < 127 || r > 129) { g.C[r * N + c] = 0; g.T[r * N + c] = 0; }
  }
  const B1 = ll(t1c[1], 240, 128);
  const p1c = C.planPassage({ grids: t1c, floorDm: 30, points: [{ ...A0, port: true }, { ...B1, port: true }], sectionM: 15000 });
  check("1c. A STRETCH WITH NO WATER TO HOLD IN makes one longer section, not a hold beside a danger",
        () => p1c.sections && p1c.sections.length === 1 && p1c.sections[0].end === "port",
        () => JSON.stringify((p1c.sections || []).map((c) => [c.end, (c.lengthM / 1000).toFixed(1)])));

  // short sections and ports close together: no hold end within a port's circle
  const t1d = [0, 1].map((i) => grid(TX + i, TY));
  const D1 = east(A0, 15000), D2 = east(A0, 30000);
  const p1d = C.planPassage({ grids: t1d, floorDm: 30, points: [{ ...A0, port: true }, { ...D1, port: true }, { ...D2, port: true }], sectionM: 6000 });
  const holds1d = (p1d.sections || []).filter((c) => c.end === "hold");
  const nearest1d = Math.min(...holds1d.map((c) => Math.min(...[A0, D1, D2].map((p) => distTo(c.to, p)))));
  check("1d. NO HOLD IN A PORT'S CIRCLE: sections of ~6 km between ports 15 km apart - every end that is not a port at "
        + "least " + C.PORT_R_M / 1000 + " km from every port",
        () => holds1d.length >= 2 && nearest1d >= C.PORT_R_M - 150,
        () => holds1d.length + " hold ends, the nearest " + nearest1d.toFixed(0) + " m from a port");

  // ── the page's block, lifted ────────────────────────────────────────────────────────────────────────────────────
  const vessel = JSON.parse(fs.readFileSync(path.join(APP, "vessels", "drix08_em712.json"), "utf8"));
  const model = F.energyModel(vessel, 10);
  const HERE = { lat: 43.07, lon: -70.71 };
  const sec = (from, to, via, end, port) => ({ from, to, via: via || [], end: end || "hold", port: port == null ? null : port, lengthM: distTo(from, to) });
  const P0 = east(HERE, 0), P1 = east(HERE, 20000), P2 = east(HERE, 40000), P3 = east(HERE, 60000);
  // (its fuel judged with a reserve of 30%, which is what a refusal names: the plan's own model, not a figure of the page's)
  const model30 = F.energyModel(vessel, 10, 30);
  const PLAN = () => ({ model: model30, points: [{ ...HERE, port: true, t: 0 }, { ...P2, port: true, t: 1 }, { ...P3, port: true, t: 2 }],
    legs: [{ lengthM: 40000 }, { lengthM: 20000 }], twKn: 7, floorM: 3.15,
    sections: [sec(P0, P1, [east(HERE, 10000)]), sec(P1, P2, [east(HERE, 30000)], "port", 1), sec(P2, P3, [], "port", 2)],
    fuelLegs: [{ from: { t: 0 }, to: { t: 1 } }, { from: { t: 1 }, to: { t: 2 } }], fuel: [{ ok: true }, { ok: true }] });
  // (the world's setPlanIntent is a copy of the page's counting: a change to the page's line is a change to make there too -
  // and that line is the only place in it that counts: a second count anywhere else in the function is a change too)
  {
    const spi = grab("setPlanIntent");
    // (the press time counted beside the name since the merge of 2026-11-16: cmdUnstamped, cmdPressedMax - 16t)
    // (and since the merge review's residual 1, the same day: a plan drawn "unsent" counts nothing, and every other picture
    // is one of something sent - sentGen, sentKind, what the press's fence asks when her behavior moves: command_result 54m)
    if (!/\n  if\(guardOwn !== "unsent"\)\{\r?\n    sentGen\+\+; sentKind = kind;\r?\n    if\(!guardOwn\)\{\r?\n      if\(kind === "escape"\) escapeGen\+\+;\r?\n      else \{\r?\n        cmdGen\+\+; cmdKind = kind;\r?\n        if\(pressedAt == null\) cmdUnstamped\+\+; else cmdPressedMax = Math\.max\(cmdPressedMax, pressedAt\);[^\n]*\r?\n      \}\r?\n    \}\r?\n  \}/.test(spi)
        || (spi.replace(/^\s*\/\/.*$/gm, "").match(/escapeGen|cmdGen|cmdKind|cmdUnstamped|cmdPressedMax|sentGen|sentKind/g) || []).length !== 8)
      throw new Error("test setup: setPlanIntent's counting line changed - this world's copy of it must follow");
  }
  const world = (o) => {
    const w = Object.assign({ S: { armed: true, estop: false, run: "idle", status: { fuel_l: 200, holding: false }, wp_total: 0 },
      asv: { ...HERE }, wpIndex: 0, mission: { passage: null }, passage: PLAN(), runRoute: null, cmds: [], banners: [], notes: [],
      logs: [], missions: [], saves: 0, canCommand: true, sup: true, planned: [], quiet: true, refuse: null, unroutable: 0, ownsKind: null,
      gotoTakes: true, planIntent: null, planGen: 0, waterAsked: [], levels: [], banked: [],
      level: { m: 0.35, say: "+0.35 m, the lowest predicted along it over the next 4.0 h (Test Harbor, 3 km off)" } }, o || {});
    const src = [
      "let S = w.S, asv = w.asv, mission = w.mission, passage = w.passage, runRoute = w.runRoute, runUnsafe = [], planIntent = w.planIntent, planGen = w.planGen, cmdGen = 0, escapeGen = 0, cmdUnstamped = 0, cmdPressedMax = 0, cmdKind = null, sentGen = 0, sentKind = null;",
      "const window = {get _wpIndex(){ return w.wpIndex; }};",
      "let routeCmdsInFlight = 0, escapeThrottle = !w.quiet, guardActedAt = 0, guardEdgeAt = 0, aisAroundBusy = false, heldResuming = false;",
      // (the survey window phase 4: no Continue from a wait is in flight here - tests/survey_wait.js)
      "let continueHoldBusy = false; const continueStartPending = () => false;",
      // (the guard's level and when it last commanded an escape - rthChainRetry asks them after an escape's withdrawal, 16i)
      "let guardLevel = 'clear', guardEscapeAt = 0;",
      "let lockTransit = null; const lockEnd = () => {};",     // a passage ends a lock transit before its sections plan (2026-10-18): none here
      "const clearance = {slowed: false}, EDGE_REASSESS_MS = 2000, M_PER_DEG_LAT = 111320;",
      "const distTo = w.distTo, reservePctSay = w.F.reservePctSay, passageFuel = w.F.passageFuel, energyLevel = w.F.energyLevel;",
      "const harborPlanned = () => null;",     // the plan's harbor speed off (2026-12-13): tests/harbor_speed.js 9b and 10 drive it
      // THE FORECAST ALONG A PASSAGE (2026-12-28) is not in this world: Sail passage's look at it goes ahead, none is held
      // for the passage sailed, and nothing is charged for one - tests/passage_wx.js drives the page's own
      "const sailWxCheck = async () => true, sailWxCarry = () => {}, passageWxSailed = () => {}, sailWind = () => null, sailWxAhead = () => '', passageSog = () => null;",
      "const fuelModel = () => w.model, V = {SPEED_KN: {transit: 7}}, roleSpeed = () => 'transit';",
      "const fuelFmt = (m, x) => x.toFixed(1) + ' L', fmtDist = (m) => (m / 1000).toFixed(1) + ' km';",
      "const passageRefusal = () => w.refuse, passageName = (p) => p && p.t ? 'P' + p.t : 'her position';",
      "const canCommand = () => w.canCommand, supervising = () => w.sup;",
      "const saveMission = () => { w.saves++; }, logClient = (k, d) => w.logs.push([k, d]);",
      // a new mission's history (2026-10-14, newMission): Sail passage starts one (4, 4b)
      "const newMission = (t0, what) => w.missions.push({t0, what});",
      // (a banner is kept in the world's list AND stands in the world's one slot - the element the page's own takeDownBanner
      // and swapBanner read, lifted below; the Mission card's redraws are counted: 16i)
      "const showBanner = (t) => { w.banners.push(t); const b = $('#encbanner'); b.textContent = t; b.style.display = 'block'; }, flashNote = (t) => w.notes.push(t),"
        + " render = () => {}, applyCmdState = () => {}, updateTransitPanel = () => {}, updateMissionCard = () => { w.cards = (w.cards || 0) + 1; };",
      // (asked counted, and refused when the world says so: the rejoin at a Go-To's end asks nothing, 7d)
      // (`duringCover`: run while a section's chart is read - a Stop pressed there, 17l)
      // (`duringCover` is handed the read's `opts` - the command's read record, `opts.read` (commandReads, 2026-11-16) - and
      //  may answer: false, or a promise of it, is a read that did not land; 17y gives one up and hangs one)
      "const guiConfirm = async () => { w.confirms = (w.confirms || 0) + 1; return w.confirm !== false; }, ensureNogoCovers = async (pts, pad, opts) => { if (w.duringCover){ const r = w.duringCover(w, api, opts); if (r && typeof r.then === 'function'){ if ((await r) === false) return false; } else if (r === false) return false; } return true; }, holdOpts = () => ({}), transitStandoffM = () => 20;",
      "const planInsideChart = async (pts, opts, plan) => { if (w.duringPlan) w.duringPlan(w, api, opts); return plan(); };",
      decl("CHART_READ_GONE_MS"),
      "const holdTarget = (to) => ({to, heldOff: null, holdClear: 40});",
      // (a section's end, in the vessels' model since 2026-12-06: none here - unless the world says where it is held off, or
      // why it is refused, `w.ht`: 18-18b)
      "const passageHoldTarget = (to, o) => (w.ht ? {to, heldOff: null, holdClear: 40, ...w.ht} : holdTarget(to, o));",
      "const holdClearWithContacts = (p, m) => m, routeTooLong = () => false, solveCoastFor = () => ({groundM: 55});",
      "const routePlan = (from, line, kr, std, ta, ro) => { w.planned.push({from, line, ow: ro && ro.openWater}); return {route: line.map((p) => ({lat: p.lat, lon: p.lon})), unroutable: Array(w.unroutable).fill(0), ...(w.tight || {})}; };",   // (`tight`: legs inside the standoff, 18c)
      // (the command's answer is the world's `post` when it sets one - refused, lost, never sent (16g) - and taken otherwise;
      // took and notTookSay are the page's own, which keep those three apart)
      // (`defer(path)`: that command's answer is held until the check calls `w.release(reply)` - a slow link's, 16k)
      // (and WHO SENT IT, the third argument - kept as each command's third element: 19, 2026-12-13)
      "const routeCmd = async (p, b, iss) => { w.cmds.push([p, b, iss]); if (w.defer && w.defer(p)) return new Promise((res) => { w.release = res; });"
        + " return w.post || {ok: true, state: {status: {}}}; };",
      grab("took"), grab("notTookSay"), "const releaseEscapeClaim = () => {};",
      // (cmdGen and escapeGen as the page counts them - rthFence's, the 2026-11-14 review; the guard's own upkeep counts
      // neither, an escape's included - the second review of 2026-11-16. A COPY, so the page's own line is pinned below.)
      // (and a plan drawn "unsent" counts nothing; every other picture is one of something sent - sentGen, sentKind)
      "const setPlanIntent = (k, p, r, own, at) => { planGen++; if (own !== 'unsent') { sentGen++; sentKind = k; if (!own) { if (k === 'escape') escapeGen++;",
      // (and when each was PRESSED, as the page keeps it: one handed no time counts as a landing - cmdPressedMax, 16t)
      "  else { cmdGen++; cmdKind = k; if (at == null) cmdUnstamped++; else cmdPressedMax = Math.max(cmdPressedMax, at); } } }",
      "  planIntent = {kind: k, why: [], route: r.length}; };",
      "const legStartsHere = () => {}, setTip = (el, t) => { el.tip = t; };",
      // step 6: the water a section is planned at (stubbed here; 14 drives the real ones), and doRTH's way home
      "const sectionWater = async (P, from, pts, append) => { w.waterAsked.push({from, pts, append}); return w.level; };",
      "const atWaterLevel = (m, fn) => { w.levels.push(m); return fn(); };",
      // THE ROUTE WORKER (2026-10-12) is not here: each search runs on this thread as it always did (tests/route_worker.js) - the
      // section's model at its water handed to it (koAtLevel) and the search run here, in atWaterLevel, as it was
      "const koAtLevel = (m) => ({atLevel: m}), planOffThread = async (job, here) => here();",
      // (RTH_MAX_M is 10 x this: 50 km, or what the world sets - 16f's 15 km, so a fuel stop 40 km out is past it)
      "let rthChainFailed = false; const NOGO_RADIUS_M = w.nogoR || 5000, homeSections = w.C.homeSections;",
      // the end of the mission (16): the card's prediction and the chain's condition, both the page's own, and what an
      // RTH in range plans through (its route straight home here: the planner is not what is judged)
      decl("CHAINABLE_BEHAVIORS"), grab("chainableRun"), "let pendingHold = null;", grab("heldSplitRun"), grab("onSplitRun"),
      grab("runCompletion"), grab("runHolds"), grab("rthPending"),
      // (the End wait, 2026-12-13: the chain's last term and the arrival banner's word on it, the page's own - a plan with
      // none, as here unless a check sets the frame's minutes, is the rule as it was; 16w sets them - tests/end_wait.js)
      decl("END_WAIT_MAX_MIN"), decl("END_WAIT_BEHAVIORS"), decl("END_WAIT_KEEPS"),
      "let endWaitWhy = null, missionLoaded = true, missionConflict = false;",
      grab("endWaitMinOf"), grab("endWaitRec"), grab("endWaitLets"), grab("endWaitShown"), grab("endWaitTxt"), grab("clockHMS"),
      "const chainFires = (s, st, seqMoved, rthChained) => (" + CHAIN[1] + ");",
      "const planNogoRoute = (from, to) => { w.nogoAsked = (w.nogoAsked || 0) + 1; return {route: [from, to], holdClear: 30}; };",
      "const setViolation = () => {}, clearViolation = () => {}, unchartedTip = () => '', CHART_FAILED_TIP = '';",
      // (the page's own: a banner lifted by its text, and one said in place of another only while that one stands - 16i)
      grab("takeDownBanner"), grab("swapBanner"), grab("sayUnlessAlarm"), decl("RTH_WAITING_RE"),
      "const openWaterNote = () => '', channelNote = () => '', buoyageNote = () => '', offshoreNote = () => '', deepNote = () => '', mooredNote = () => '', precautionNote = () => '', flowNote = () => '';",
      grab("heldOffWhy"),                            // (the page's own: a section's end held off is said in its words, 18b)
      "let fuelNow = null;",
      "let passagePreRead = w.preRead || null;",   // section 1's chart read, begun at planning (4c)
      "const surveyBreakNow = () => w.brk || null, bankBreak = (b) => w.banked.push(b);",
      decl("RTH_MAX_M"),
      "const ctx = new Proxy({}, {get: (t, k) => (k in t ? t[k] : (...a) => { w.ops.push([k, ...a]); }), set: (t, k, v) => { t[k] = v; return true; }});",
      "const doGoTo = async (ll) => { w.cmds.push(['goto', ll]); if (w.gotoTakes) { planGen++; sentGen++; sentKind = 'goto'; cmdGen++; cmdUnstamped++; cmdKind = 'goto'; planIntent = {kind: 'goto', why: []}; if (w.gotoRoute) runRoute = w.gotoRoute; } };",
      "const $ = (id) => w.dom[id] || (w.dom[id] = {style: {}, classList: {toggle(c, on){ this[c] = on; }}, disabled: false});",
      decl("PASSAGE_CASING"), grab("strokeCased"), grab("fillHaloed"),
      "const PASSAGE_PORT_R_M = w.C.PORT_R_M;", grab("sectionPorts"), grab("sectionAtPort"), grab("portSectionLine"),
      // (the join point: the page's model when it is ready, passage.js passageJoinVia - here what the world says, 8e)
      "const nogo = w.nogo || {ready: false};",
      "const passageJoinVia = (line, ends, frame, ko, std) => { w.joins = (w.joins || []).concat([{line, ends, frame, ko, std}]); return w.joinVia === undefined ? null : w.joinVia; };",
      decl("PASSAGE_RETRY_MS"), decl("PASSAGE_END_M"), decl("PASSAGE_HOLD_NEAR_M"), decl("PASSAGE_ONGOING"),
      "let sailBusy = false, sailTriedAt = 0, sailSaid = null;",
      // THE PASSAGE'S PROGRESS (20, 2026-12-13): its latch and period, the card's fuel memo the world's (`fuelProj`, `ir`
      // the route it was walked for), recNum the page's; and logWakeTick's own latches, for the reset at a wake (20j)
      decl("PASSAGE_LOG_MS"), decl("FUEL_PROJECT_MS"), "let passageLogged = null;",
      "let fuelProj = w.fuelProj || {at: 0, route: null, idx: -1, level: null, val: null}; const indexedRoute = () => w.ir || null;",
      grab("recNum"),
      "let lastNogoLogged = '', lastGuardLogged = '', lastActivity = null, modelLogged = '', inkLogged = '', aisHeadLogged = '',"
        + " guardLevelLogged = '', guardLevelPrev = null, logQuietWas = null, logLostWas = null, logBootWas = null; const updateNogoUI = () => {};",
      // THE PASSAGE HOME FROM HERE (17, 2026-11-13): Plan passage's planner is the world's - `homePlan(points)` its answer
      // (none: refused, as no chart in this world), `duringHomePlan` run while it plans (a Stop pressed, 17d) - and a Stop
      // is the page's routeStopGen; the Passage tab's busy flag and its status line are the page's own names
      "let passageBusy = !!w.passageBusy, passageStatus = '', routeStopGen = 0, routeStopName = null;",
      // THE OPERATOR'S OWN PLAN PASSAGE (17z, 2026-12-11): the page's planPassageNow and its handle, run in the world - its
      // line the world's `ownPoints`, its plan the world's `ownPlan` (the planner stub below), its read's ask taken back
      // through the world's postCorridor (`corridorPosts`)
      "let passageOwnRun = null, passageWps = w.passageWps || [], passageGen = 0;", decl("PASSAGE_YIELD_MAX_MS"),
      "const passagePoints = () => w.ownPoints || [], passageSummary = () => 'PASSAGE PLANNED.', preReadFirstSection = () => null;",
      "const postCorridor = async (b) => { w.corridorPosts = (w.corridorPosts || []).concat([b]); return {}; };",
      // (the review, 2026-11-13: one way home planned at a time and joined; the chain asked again after "busy" - its timer the
      // world's `later`, run by the check; the monitor's rule at the send; the press kept)
      // (`rthChainEscapeRun`: the run whose end the chain has been asked again at once after an escape - rthChainAgain, 16i)
      // (`rthHeldRun`: the motion she was last seen holding on - under way on it is the guard's re-approach, no new run, 16j)
      "let homeFlight = null, rthChainBusyAt = 0, rthChained = !!w.rthChained, rthChainEscapeRun = null, rthHeldRun = null;", decl("RTH_BUSY_RETRY_MS"),
      // THE ROUTED RE-APPROACH (16j): the page's own reapproachIfSetOff, its route the world's planNogoRoute (straight back)
      "let reapproachAt = 0, reapproachBusy = false;", decl("REAPPROACH_MIN_MS"),
      "const patClipBufM = () => 3, koWithAis = () => null, planWhy = (p) => String((p && p.error) || '');",
      // (the wait for the operator's plan to make way, PASSAGE_YIELD_MAX_MS, is the world's too: kept in `yieldTimers` for the
      //  check to fire - 17z - and never run by itself)
      "const setTimeout = (fn, ms) => { if (ms === PASSAGE_YIELD_MAX_MS){ const t = {fn, ms}; w.yieldTimers = (w.yieldTimers || []).concat([t]); return t; }"
        + " if (ms !== RTH_BUSY_RETRY_MS) return globalThis.setTimeout(fn, ms); w.later = (w.later || []).concat([{fn, ms}]); };",
      // (17z: the FIRST plan asked is the operator's own when the world has `ownPlan` - in flight until its caller withdraws it
      //  (answered {gone, readId}, its `onGone` run first), or until the check sets `ownPlan.done` (then its plan, or {gone,
      //  readId} if withdrawn meanwhile); `ignoresGone`: one that does not make way until `done`. Every later plan is the way home.)
      "const passagePlanFor = async (points, say, gone) => {"
        + " if (w.ownPlan && !w.ownPlan.ran){ const o = w.ownPlan; o.ran = true; o.points = points; say('reading chart');"
        + "   for (let k = 0; k < 3000 && !o.done; k++){ if (!o.ignoresGone && gone()){ if (o.onGone) o.onGone(w, api); return {gone: true, readId: 'op-read'}; }"
        + "     await new Promise((r) => globalThis.setTimeout(r, 1)); }"
        + "   return gone() ? {gone: true, readId: 'op-read'} : {plan: o.plan}; }"
        + " w.homeAsked = (w.homeAsked || []).concat([{points, busy: passageBusy}]); say('reading');"
        + " if (w.duringHomePlan) w.duringHomePlan(w, api); if (gone()) return {gone: true};"
        + " return w.homePlan ? (typeof w.homePlan === 'function' ? w.homePlan(points) : {plan: w.homePlan}) : {error: 'no chart in this world'}; };",
      decl("SECTION_INSIDE_TAIL"),
      ["sectionInside", "sectionInsideSay", "passageEndsInsideSay", "passageEndsSay", "sailRecord", "sailPortName", "sailRefusal", "sailSegM", "sectionRest", "sailOwns", "sailGuardQuiet", "sailLeftM", "sailSend",
       "sailPassage", "sailAppend", "sailEndKind", "sailEndSay", "sailEndNoteFor", "sailAtEnd", "sailBreakOff", "sailRejoinHere", "sailRejoinTick", "passageTick", "sailRestM",
       "sailPortWalk", "sailPortSay", "sailFuelAt", "passageProgress", "passageProgressTick", "passageProgressWake", "logWakeTick",
       "sailFuelShort", "continueRefusal", "continuePassage", "continueSend", "divertPassage", "dropPassage", "renderPassageControls", "sailLine", "sailOwnsHold", "sailArrival", "sailArrived", "drawSail",
       "rthTooFar", "doRTH", "passageHome", "homeRecord", "sailHome",
       "passageHomeRefusal", "homePassageRecord", "homePassageRefusal", "sailHomeFresh", "sailHomeFreshRun", "rthFence", "rthChainRetry",
       "rthNotCalledOff", "rthChainAgain", "chainRunKey", "rearmRthChain", "reapproachIfSetOff", "commandReads", "lateKeeps",
       "passageOwnYield", "planPassageNow"].map(grab).join("\n"),
      "const api = {sailRecord, sailRefusal, sectionRest, sailPassage, passageTick, sailAtEnd, sailEndKind, sailEndSay, sailEndNoteFor, continuePassage, continueRefusal, divertPassage,",
      "  dropPassage, renderPassageControls, sailOwnsHold, sailLine, drawSail, doRTH, homeRecord, rthPending, chainFires, setPlanIntent, rearmRthChain,",
      "  reapproachIfSetOff, rthFence, planPassageNow, ownRun: () => passageOwnRun,",
      "  passageProgress, passageProgressTick, passageProgressWake, logWakeTick, sailFuelShort, logged: () => passageLogged,",
      "  passageHomeRefusal, homePassageRecord, stop: (name) => { routeStopGen++; routeStopName = name; },",
      "  showBanner, takeDownBanner, swapBanner, RTH_WAITING_RE,",
      "  st: () => ({mission, runRoute, planIntent, planGen, cmdGen, escapeGen, cmdUnstamped, cmdPressedMax, sentGen, sentKind, passage, sailBusy, passageBusy, rthChainFailed, rthChained, rthChainBusyAt, homeFlight, passagePreRead}), set: (k, v) => { eval(k + ' = v'); }};",
      "return api;",
    ].join("\n");
    w.dom = {}; w.F = F; w.C = C; w.model = model; w.distTo = distTo;
    w.api = new Function("w", src)(w);
    return w;
  };
  const settle = () => new Promise((r) => setTimeout(r, 0));
// the page's own withdrawal poll while a read is waited on (4c2) - read from the page
const CHART_READ_GONE_MS = +(/const CHART_READ_GONE_MS = (\d+);/.exec(H) || [])[1];

  // ── 2. the record, and what is refused ──────────────────────────────────────────────────────────────────────────
  const W2 = world();
  const R2 = W2.api.sailRecord(PLAN());
  const ref = (o, plan) => world(o).api.sailRefusal(plan === undefined ? PLAN() : plan);
  const bad = PLAN(); bad.legs[1].error = "blocked";
  const shortF = PLAN(); shortF.fuel[1] = { ok: false };
  const endsBad = PLAN(); endsBad.ends = { dep: { ok: true, km: 2, wpts: 9 }, arr: { ok: false, why: "no route clear of the chart's keep-outs on 1 leg(s)" } };
  const r2 = { none: ref({}, null), leg: ref({}, bad), fuel: ref({}, shortF), moved: ref({ asv: east(HERE, 5000) }),
               arm: ref({ canCommand: false, S: { armed: false, estop: false, run: "idle", status: {}, wp_total: 0 } }), busy: ref({ mission: { passage: { state: "running" } } }), hull: ref({ refuse: "long passages are for the diesel hulls" }),
               ends: ref({}, endsBad), ok: ref({}) };
  check("2. THE RECORD: the plan's points and sections, ready, nothing sent - and refused first, in words: no plan, a leg "
        + "not planned, a fuel leg short of the reserve (30% here), planned from where she no longer is, not armed, a passage already sailed, a "
        + "battery hull; and (ENDS FIRST, 2026-10-14) a plan whose arrival could not be planned in detail",
        () => R2.state === "ready" && R2.sent === -1 && R2.sections.length === 3 && R2.points.length === 3 && !R2.breakoff
              && /Plan passage/.test(r2.none) && /could not be planned/.test(r2.leg) && /P1 to P2 does not arrive with 30% of the tank/.test(r2.fuel)
              && /no longer is/.test(r2.moved) && /arm her first/.test(r2.arm) && /drop it first/.test(r2.busy)
              && /diesel/.test(r2.hull) && r2.ok === null
              && r2.ends === "its ends could not be planned in detail - arriving: no route clear of the chart's keep-outs on 1 leg(s)",
        () => JSON.stringify(r2).slice(0, 400));

  // ── 3. the rest of a section ────────────────────────────────────────────────────────────────────────────────────
  const V1 = east(HERE, 5000), V2 = east(HERE, 10000), V3 = east(HERE, 15000);
  const S3 = sec(P0, P1, [V1, V2, V3]);
  const rest = (m) => W2.api.sectionRest(S3, { lat: HERE.lat + 0.0005, lon: east(HERE, m).lon }).map((p) => Math.round(distTo(HERE, p) / 1000));
  check("3. THE REST OF A SECTION from where she left it: the turning points after the stretch she was nearest - all of "
        + "them near its start, the last two between the first and second, none on its last stretch",
        () => JSON.stringify(rest(1000)) === "[5,10,15]" && JSON.stringify(rest(7000)) === "[10,15]" && JSON.stringify(rest(18000)) === "[]",
        () => JSON.stringify([rest(1000), rest(7000), rest(18000)]));

  // ── 4. Sail passage ─────────────────────────────────────────────────────────────────────────────────────────────
  const W4 = world();
  await W4.api.sailPassage();
  const st4 = W4.api.st(), P4 = st4.mission.passage, c4 = W4.cmds[0];
  check("4. SAIL PASSAGE: section 1 - it leaves a port - planned from her position to its held end AS A GO-TO IS, none "
        + "of the coarse route's turning points (its water still judged along them), sent as a Transit with its hold disc "
        + "and coast; the record kept on the plan - running, section 1 sent, its end and route; the coarse plan handed "
        + "over; said and logged",
        () => W4.planned.length === 1 && distTo(W4.planned[0].from, HERE) < 1 && W4.planned[0].line.length === 1
              && distTo(W4.planned[0].line[0], P1) < 1
              && W4.waterAsked.length === 1 && W4.waterAsked[0].pts.length === 2 && distTo(W4.waterAsked[0].pts[0], east(HERE, 10000)) < 1
              && c4 && c4[0] === "/api/cmd/transit" && c4[1].hold_clear_m === 40 && c4[1].coast_from_m === 55 && c4[1].route.length === 1
              && P4 && P4.state === "running" && P4.sent === 0 && P4.base === 0 && distTo(P4.end, P1) < 1 && P4.route.length === 1
              && W4.saves > 0 && st4.passage === null
              && /PASSAGE UNDER WAY: section 1 of 3 sent \(1 waypoints, planned at \+0\.35 m, the lowest predicted/.test(W4.banners.pop() || "")
              && W4.logs.some((l) => l[0] === "passage_sail" && l[1].ok)
              && W4.missions.length === 1 && W4.missions[0].what === "Sail passage",   // a new mission's history (2026-10-14)
        () => JSON.stringify({ planned: W4.planned.length, cmd: c4 && [c4[0], c4[1].route.length, c4[1].hold_clear_m], P: P4 && [P4.state, P4.sent] }));
  const W4b = world({ unroutable: 1 });
  await W4b.api.sailPassage();
  check("4b. A FIRST SECTION THAT CANNOT BE PLANNED: nothing sent, nothing kept, said",
        () => W4b.cmds.length === 0 && W4b.api.st().mission.passage === null && /NOT sailed: its first section could not be sent - no route clear/.test(W4b.banners[0] || "")
              && W4b.missions.length === 0,
        () => JSON.stringify(W4b.banners));

  // ── 4c. SAIL WAITS FOR SECTION 1'S CHART IMAGE IF IT IS STILL BEING READ (2026-10-15) ────────────────────────────
  // The read begun when the passage was planned (passage_plan 16h): a second asker's read returns at once while one is in
  // hand (chartInk.busy), so Sail pressed during it would plan section 1 without the chart image - it waits. A read that
  // is over, or one begun for another plan, is not waited on.
  let release4c = null;
  const PL4c = PLAN(), W4c = world({ passage: PL4c, preRead: { plan: PL4c, over: false, done: new Promise((r) => { release4c = r; }) } });
  const sail4c = W4c.api.sailPassage();
  await settle(); await settle();
  const waited = W4c.planned.length === 0 && W4c.cmds.length === 0 && W4c.notes.some((n) => /still being read - sailing as soon as it is in/.test(n));
  release4c(); await sail4c;
  const PL4d = PLAN(), W4d = world({ passage: PL4d, preRead: { plan: PL4d, over: true, done: new Promise(() => {}) } });
  W4d.api.sailPassage(); await settle(); await settle();   // (not awaited: a wrong wait would hang, not fail)
  const W4e = world({ preRead: { plan: PLAN(), over: false, done: new Promise(() => {}) } });   // another plan's read
  W4e.api.sailPassage(); await settle(); await settle();
  check("4c. SAIL WAITS FOR SECTION 1'S CHART IMAGE while it is still being read (said), then sails; a read that is over, or "
        + "one begun for another plan, is not waited on",
        () => waited && W4c.cmds.length === 1 && W4c.planned.length === 1 && W4d.cmds.length === 1 && W4e.cmds.length === 1,
        () => JSON.stringify({ waited, after: W4c.cmds.length, over: W4d.cmds.length, other: W4e.cmds.length }));
  // 4c2 (2026-11-16, the chart read's bound). ... AND THE WAIT ENDS: a Stop pressed while it waits withdraws the Sail within
  // CHART_READ_GONE_MS (the read never answering - capped here), sailBusy released; a read GIVEN UP for no answer refuses the
  // Sail by that cause - nothing planned or sent, the pre-read dropped so the next Sail reads again.
  const PL4f = PLAN(), W4f = world({ passage: PL4f, preRead: { plan: PL4f, over: false, done: new Promise(() => {}), read: { late: null } } });
  const sail4f = W4f.api.sailPassage(); await settle();
  const t4f = Date.now(); W4f.api.stop("STOP");
  const out4f = await Promise.race([sail4f.then(() => "returned"), new Promise((r) => setTimeout(() => r("STILL WAITING"), CHART_READ_GONE_MS * 4))]);
  const ms4f = Date.now() - t4f;
  let release4g = null; const read4g = { late: null };
  const PL4g = PLAN(), W4g = world({ passage: PL4g, preRead: { plan: PL4g, over: false, done: new Promise((r) => { release4g = r; }), read: read4g } });
  const sail4g = W4g.api.sailPassage(); await settle();
  read4g.late = "unanswered in 30 min"; release4g(); await sail4g;
  check("4c2. ... AND THE WAIT ENDS: a Stop pressed while it waits withdraws the Sail at once (said, nothing sent, sailBusy "
        + "released); a pre-read GIVEN UP for no answer refuses the Sail by that cause - nothing planned or sent - and is dropped",
        () => out4f === "returned" && ms4f < CHART_READ_GONE_MS * 2 && W4f.cmds.length === 0 && W4f.planned.length === 0
              && W4f.api.st().sailBusy === false
              && /^Passage NOT sailed: STOP was pressed while section 1's chart was being read\. Nothing was sent\.$/.test(W4f.banners.slice(-1)[0] || "")
              && W4g.cmds.length === 0 && W4g.planned.length === 0 && W4g.api.st().sailBusy === false
              && W4g.api.st().passagePreRead === null && W4f.api.st().passagePreRead !== null   // (a Stop drops nothing: the read goes on)
              && /^Passage NOT sailed: the console gave no answer it could use to section 1's chart read \(unanswered in 30 min\)\. Nothing was sent: Sail passage again/.test(W4g.banners.slice(-1)[0] || ""),
        () => JSON.stringify({ stop: [out4f, ms4f, W4f.cmds.length, W4f.api.st().sailBusy, W4f.banners.slice(-1)[0]],
                               late: [W4g.cmds.length, W4g.planned.length, W4g.banners.slice(-1)[0]] }));

  // ── 5. ahead of her ─────────────────────────────────────────────────────────────────────────────────────────────
  const running = (o) => {
    const route = [east(HERE, 5000), east(HERE, 10000), east(HERE, 15000), { ...P1 }];
    const P = { ...world().api.sailRecord(PLAN()), state: "running", sent: 0, base: 0, end: { ...P1 }, route };
    return world(Object.assign({ mission: { passage: P }, runRoute: route, S: { armed: true, estop: false, run: "running",
      status: { holding: false, fuel_l: 200 }, wp_total: 4 }, wpIndex: 3, asv: east(HERE, 12000) }, o || {}));
  };
  const W5 = running();
  W5.duringPlan = (w) => { w.wpIndex = 3; };                // she moved on while it planned: the prefix is read when sent
  W5.api.passageTick(W5.S);
  await settle(); await settle();
  const c5 = W5.cmds[0], P5 = W5.api.st().mission.passage;
  check("5. AHEAD OF HER: on the last section sent, section 2 planned FROM the "
        + "end of the route she flies and sent after what she has LEFT of it - read when sent - its end the section's port "
        + "(a port's section: to its end as a Go-To is)",
        () => W5.planned.length === 1 && distTo(W5.planned[0].from, P1) < 1 && c5 && c5[1].route.length === 1 + 1
              && distTo(c5[1].route[0], P1) < 1 && distTo(c5[1].route[c5[1].route.length - 1], P2) < 1
              && P5.sent === 1 && P5.base === 1 && distTo(P5.end, P2) < 1
              && W5.logs.some((l) => l[0] === "passage_section" && l[1].ok && l[1].water_m === 0.35)
              && W5.notes.some((n) => /^Passage: section 2 of 3 planned at \+0\.35 m, .*and sent ahead of her\.$/.test(n)),
        () => JSON.stringify({ planned: W5.planned.length, route: c5 && c5[1].route.map((p) => Math.round(distTo(HERE, p) / 1000)), P: [P5.sent, P5.base] }));
  // 5w. A STOP PRESSED WHILE THE NEXT SECTION'S CHART IS READ withdraws it (the 2026-11-16 review, finding 5): she was stopped,
  //     and the Stop says so - it is not a section that "could NOT be planned", no note held on the passage; logged withdrawn
  const W5w = running();
  W5w.duringCover = (w, api) => { api.stop("STOP"); };
  W5w.api.passageTick(W5w.S);
  await settle(); await settle();
  const P5w = W5w.api.st().mission.passage, log5w = W5w.logs.filter((l) => l[0] === "passage_section");
  check("5w. a Stop pressed while the next section's chart is read withdraws it QUIETLY - nothing sent, no 'could NOT be planned' "
        + "banner or note, logged as withdrawn by the Stop; sailBusy free",
        () => W5w.cmds.length === 0 && W5w.planned.length === 0 && !W5w.banners.some((b) => /could NOT be planned/.test(b))
              && !/could not be planned/.test(P5w.note || "") && log5w.length === 1 && log5w[0][1].ok === false
              && log5w[0][1].withdrawn === "STOP" && P5w.sent === 0 && W5w.api.st().sailBusy === false,
        () => JSON.stringify({ cmds: W5w.cmds.length, banners: W5w.banners, note: P5w.note, log: log5w, sent: P5w.sent }));
  // 5x (2026-12-13, the plan of 2026-12-12). A SECTION SENT AHEAD READS ITS CHART IMAGE WITH NO BUDGET - nobody waits on
  //     it - only the cap (tests/ink_reads.js 18); Sail passage's first section is the operator's command and has the 30 s
  //     budget. The flag rides the command's reads (`rd.inkNoBudget`), set by sailSend from its own `append`.
  const seen5x = [];
  const W5x = running();
  W5x.duringCover = (w, api, opts) => { seen5x.push(["ahead", !!(opts && opts.read && opts.read.inkNoBudget)]); };
  W5x.api.passageTick(W5x.S);
  await settle(); await settle();
  const W5y = world();
  W5y.duringCover = (w, api, opts) => { seen5x.push(["first", !!(opts && opts.read && opts.read.inkNoBudget)]); };
  await W5y.api.sailPassage();
  const of5x = (k) => seen5x.filter((s) => s[0] === k).map((s) => s[1]);
  check("5x. a section SENT AHEAD reads its chart image with no budget (only the cap) - its reads carry inkNoBudget - while "
        + "Sail passage's first section, the operator's command, reads within the budget",
        () => of5x("ahead").length >= 1 && of5x("ahead").every((b) => b) && of5x("first").length >= 1 && of5x("first").every((b) => !b)
              && W5x.cmds.length === 1 && W5y.cmds.length === 1,
        () => JSON.stringify({ seen5x, cmds: [W5x.cmds.length, W5y.cmds.length] }));
  const quietOf =(o, pre) => { const w = running(o); if (pre) pre(w); w.api.passageTick(w.S); return w; };
  // a whole section still queued beyond hers: section 1 with section 2 behind it in the route she flies (sent 1, its
  // waypoints from 4 on), and she on section 1's third waypoint
  const QROUTE = [east(HERE, 5000), east(HERE, 10000), east(HERE, 15000), { ...P1 }, east(HERE, 30000), { ...P2 }];
  const queuedOf = (wp) => quietOf({ runRoute: QROUTE, wpIndex: wp, S: { armed: true, estop: false, run: "running", status: { holding: false, fuel_l: 200 }, wp_total: 6 } },
    (w) => { const P = w.mission.passage; P.sent = 1; P.base = 4; P.end = { ...P2 }; P.route = QROUTE; P.sections[1].end = "hold"; });
  const far = queuedOf(2);
  const guard = quietOf({ quiet: false });
  const port = quietOf({}, (w) => { w.mission.passage.sections[0].end = "port"; });
  const notSup = quietOf({ sup: false });
  // a section that could not be planned, ticked again at once: not planned again inside PASSAGE_RETRY_MS
  const W5c = running({ unroutable: 1 }); W5c.api.passageTick(W5c.S); await settle(); await settle();
  W5c.api.passageTick(W5c.S); await settle(); await settle();
  check("5b. NOT YET, OR NOT AT ALL: a whole section still queued beyond hers; the guard with something in hand; past a port (she stops there); "
        + "a window that does not supervise; and a section that could not be planned is not tried again inside "
        + "PASSAGE_RETRY_MS (said once)",
        () => [far, guard, port, notSup].every((w) => w.cmds.length === 0 && w.planned.length === 0)
              && W5c.planned.length === 1 && W5c.cmds.length === 0 && /could NOT be planned/.test(W5c.banners.join(" ")),
        () => JSON.stringify([far, guard, port, notSup].map((w) => w.cmds.length)) + "; retried " + W5c.planned.length + "x");
  const W5d = running();
  // the guard moved the route meanwhile - a way round in its middle: the same length, the same end, still the passage's
  W5d.duringPlan = (w, api) => { api.set("runRoute", w.runRoute.map((p, i) => i === 1 ? { lat: p.lat + 0.001, lon: p.lon } : { ...p })); };
  W5d.api.passageTick(W5d.S); await settle(); await settle();
  const W5e = running();
  W5e.duringPlan = (w) => { w.S.status.holding = true; };                         // she reached her hold meanwhile
  W5e.api.passageTick(W5e.S); await settle(); await settle();
  check("5c. ONLY TO THE ROUTE IT WAS PLANNED AFTER, NEVER TO A HOLD: the route changed while it planned, or she reached "
        + "the end and holds - nothing sent (she waits for Continue)",
        () => W5d.planned.length === 1 && W5d.cmds.length === 0 && W5e.planned.length === 1 && W5e.cmds.length === 0,
        () => JSON.stringify([W5d.cmds.length, W5e.cmds.length]));

  // ── 5d. ONE WHOLE SECTION AHEAD (2026-10-15) ──────────────────────────────────────────────────────────────────────
  // Andy: "between passage segments there should be no pause"; his boat HELD 25 minutes at the end of section 1 - the chart
  // tab, where the next section is planned, asleep 70 minutes - and the next section went out only with 10 km left. Now it
  // goes out as soon as she is on the last one sent: right after Sail (section 1 just sent, she at its start, 20 km of it
  // ahead - the 10 km rule planned nothing here), and as she enters each; never while a whole section is still queued.
  const W5f = running({ asv: { ...HERE }, wpIndex: 0 });           // Sail has just sent section 1: she is at its start
  W5f.api.passageTick(W5f.S); await settle(); await settle();
  const W5g = queuedOf(4);                                          // she has entered section 2 (its first waypoint is 4)
  await settle(); await settle();
  const P5g = W5g.api.st().mission.passage, c5g = W5g.cmds[0];
  check("5d. ONE WHOLE SECTION AHEAD: right after Sail - she at the start of section 1, all 20 km of it ahead - section 2 is "
        + "planned and sent at once; with section 2 queued nothing is (5b); as she enters section 2, section 3 goes out after "
        + "what she has left of it",
        () => W5f.planned.length === 1 && distTo(W5f.planned[0].from, P1) < 1 && W5f.cmds.length === 1 && W5f.api.st().mission.passage.sent === 1
              && far.planned.length === 0
              && W5g.planned.length === 1 && distTo(W5g.planned[0].from, P2) < 1 && c5g && P5g.sent === 2 && distTo(P5g.end, P3) < 1,
        () => JSON.stringify({ atSail: [W5f.planned.length, W5f.cmds.length], queued: far.planned.length,
                               entered: [W5g.planned.length, W5g.cmds.length, P5g.sent] }));

  // ── 6. she holds at the end ─────────────────────────────────────────────────────────────────────────────────────
  const atEnd = (k, end) => { const w = running(); w.mission.passage.sent = k; if (end) w.mission.passage.sections[k].end = end;
    w.S.status.holding = true; w.api.passageTick(w.S); return w; };
  const h6 = atEnd(0), port6 = atEnd(1), done6 = atEnd(2);
  check("6. SHE HOLDS at the end of the last section sent - said: HOLDING (Continue sends the next), AT FUEL STOP T1 "
        + "(refuel, then Continue), ARRIVED (the last section)",
        () => h6.mission.passage.state === "holding" && /PASSAGE HOLDING at the end of section 1 of 3/.test(h6.banners[0] || "")
              && port6.mission.passage.state === "at_port" && /AT FUEL STOP P1/.test(port6.banners[0] || "")
              && done6.mission.passage.state === "done" && /PASSAGE ARRIVED at P2/.test(done6.banners[0] || "")
              && h6.logs.some((l) => l[0] === "passage_holding"),
        () => JSON.stringify([h6, port6, done6].map((w) => [w.mission.passage.state, (w.banners[0] || "").slice(0, 50)])));

  // ── 7. left for another command ─────────────────────────────────────────────────────────────────────────────────
  const left = (kind, run) => { const w = running({ planIntent: { kind } }); w.api.set("runRoute", [{ ...east(HERE, 99999) }]);
    if (run) w.S.run = run; w.api.passageTick(w.S); return w; };
  const g7 = left("goto"), r7 = left("rth"), s7 = left("transit", "stopped"), e7 = left("escape");
  check("7. LEFT FOR ANOTHER COMMAND - a Go-To, an RTH, a Stop: where she left it (her position) and the section kept, "
        + "said; a GUARD ESCAPE is waited out - the passage still running, nothing kept",
        () => g7.mission.passage.state === "stopped" && distTo(g7.mission.passage.breakoff.at, east(HERE, 12000)) < 1
              && g7.mission.passage.breakoff.sec === 0 && /a Go-To/.test(g7.mission.passage.breakoff.why)
              && r7.mission.passage.state === "stopped" && /Return-to-Home/.test(r7.mission.passage.breakoff.why)
              && s7.mission.passage.state === "stopped" && s7.mission.passage.breakoff.why === "a Stop"
              && e7.mission.passage.state === "running" && !e7.mission.passage.breakoff
              && /PASSAGE LEFT in section 1 of 3/.test(g7.banners[0] || ""),
        () => JSON.stringify([g7, r7, s7, e7].map((w) => [w.mission.passage.state, w.mission.passage.breakoff && w.mission.passage.breakoff.why])));

  // ── 7b-7g. A GO-TO GIVEN WHILE SHE SAILS ENDS BACK ON THE PASSAGE (2026-10-16) ─────────────────────────────────────
  // Andy, asked whether End of plan RTH should take her home at the end of a Go-To given mid-passage (seen live on
  // 2026-10-15: it did, and Continue was refused while she went): "Follow the plan without adding another layer of
  // confirmation". The point the Go-To holds her at is kept with the leaving; there the chain stands down and she rejoins
  // the passage where she left it, as Continue does - asking nothing.
  const GT = { lat: HERE.lat + 0.01, lon: east(HERE, 12000).lon }, GT2 = { lat: HERE.lat + 0.02, lon: east(HERE, 12000).lon };
  const away = (o) => { const w = running(Object.assign({ planIntent: { kind: "goto" } }, o || {}));
    w.api.set("runRoute", [{ ...GT }]); Object.assign(w.S, { behavior: "goto", wp_total: 1 }); w.api.passageTick(w.S); return w; };
  const atGoToEnd = (w, at) => { Object.assign(w.S.status, { holding: true, hold: at === undefined ? { ...GT } : at }); w.asv.lat = GT.lat; w.asv.lon = GT.lon; return w; };
  const g7b = away(), bo7b = g7b.mission.passage.breakoff;
  const was7b = [r7, s7].map((w) => [w.banners.length, w.mission.passage.breakoff.why]);
  r7.api.passageTick(r7.S); s7.api.passageTick(s7.S);                              // ticked on: still waiting for Continue, nothing said
  check("7b. LEFT FOR A GO-TO: the leaving kept as for any command, and with it the point the Go-To holds her at, to rejoin "
        + "there - said; an RTH or a Stop keeps no such point, and ticked on is left alone",
        () => g7b.mission.passage.state === "stopped" && bo7b.rejoin === true && distTo(bo7b.to, GT) < 1 && /a Go-To/.test(bo7b.why)
              && /At the Go-To's end she rejoins the passage where she left it, and sails on\./.test(g7b.banners[0] || "")
              && !r7.mission.passage.breakoff.rejoin && !s7.mission.passage.breakoff.rejoin && !g7.banners.some((b) => /CONTINUE PASSAGE/.test(b))
              && JSON.stringify([r7, s7].map((w) => [w.banners.length, w.mission.passage.breakoff.why])) === JSON.stringify(was7b),
        () => JSON.stringify({ bo: bo7b, banner: g7b.banners[0], was7b, now: [r7, s7].map((w) => [w.banners.length, w.mission.passage.breakoff.why]) }));

  const W7c = away(); W7c.api.passageTick(W7c.S); await settle(); await settle();
  const ref7c = W7c.api.continueRefusal(W7c.mission.passage), line7c = W7c.api.sailLine(W7c.mission.passage);
  check("7c. UNDER WAY ON THE GO-TO: nothing sent; Continue passage says she rejoins it on her own at the Go-To's end, and so "
        + "does the passage's line",
        () => W7c.cmds.length === 0 && W7c.planned.length === 0 && ref7c === "she rejoins it on her own at the end of the Go-To"
              && /left in section 1 for a Go-To - she rejoins it at the Go-To's end/.test(line7c),
        () => JSON.stringify({ cmds: W7c.cmds.length, ref7c, line7c }));

  const W7d = atGoToEnd(away({ confirm: false }));
  const owns7d = W7d.api.sailOwnsHold();
  W7d.api.passageTick(W7d.S); await settle(); await settle();
  const P7d = W7d.mission.passage, c7d = W7d.cmds[0];
  const W7m = running({ asv: east(HERE, 3000), confirm: false });                 // a Continue passage pressed, and refused
  Object.assign(W7m.mission.passage, { state: "stopped", breakoff: { sec: 0, at: east(HERE, 7000), why: "a Go-To" } }); W7m.S.status.holding = true;
  await W7m.api.continuePassage();
  check("7d. AT THE GO-TO'S END SHE REJOINS THE PASSAGE, ASKING NOTHING: the end-of-plan RTH chain stands down there "
        + "(sailOwnsHold); section 1 planned from where she holds back to where she left it and on to its end, sent; running "
        + "again, the leaving spent; said and logged - with every confirmation refused, which Continue passage still asks",
        () => owns7d === true && W7d.confirms === undefined && W7d.planned.length === 1 && distTo(W7d.planned[0].from, GT) < 1
              && W7d.planned[0].line.length === 2 && distTo(W7d.planned[0].line[0], east(HERE, 12000)) < 1 && distTo(W7d.planned[0].line[1], P1) < 1
              && c7d && c7d[0] === "/api/cmd/transit" && P7d.state === "running" && P7d.breakoff === null && P7d.sent === 0
              && /^PASSAGE REJOINED at the end of the Go-To: section 1 of 3 sent, rejoining where she left it, planned at \+0\.35 m/.test(W7d.banners.pop() || "")
              && W7d.logs.some((l) => l[0] === "passage_rejoin" && l[1].ok && l[1].rejoin)
              && W7m.confirms === 1 && W7m.cmds.length === 0 && W7m.mission.passage.state === "stopped",
        () => JSON.stringify({ owns7d, confirms: W7d.confirms, planned: W7d.planned.map((p) => p.line.length), state: P7d.state, manual: [W7m.confirms, W7m.cmds.length] }));

  // where the chain stands down: the point she holds at is the vessel's word, else the end of the route she was sent
  const own = (fn) => { const w = away(); fn(w); return w.api.sailOwnsHold(); };
  const o7e = {
    here: own((w) => atGoToEnd(w)),
    noWord: own((w) => atGoToEnd(w, null)),                                          // a link that does not say: the route's end
    reload: own((w) => { atGoToEnd(w); w.api.set("runRoute", null); }),             // a reload: the vessel's word alone
    elsewhere: own((w) => { atGoToEnd(w, { ...GT2 }); w.api.set("runRoute", [{ ...GT2 }]); }),
    guardHold: own((w) => { atGoToEnd(w); w.S.behavior = "hold"; }),                // the guard's hold rung: not the Go-To's end
    underWay: own(() => {}),
    left: own((w) => { atGoToEnd(w); w.mission.passage.breakoff.rejoin = false; }),
  };
  check("7e. THE CHAIN STANDS DOWN AT THE GO-TO'S END ONLY: holding on the Go-To at the point kept - the vessel's word, or "
        + "the end of the route she was sent when it does not say, or after a reload the vessel's word alone - and not "
        + "holding anywhere else, not in the guard's hold, not under way, not once the rejoin is given up",
        () => o7e.here && o7e.noWord && o7e.reload && !o7e.elsewhere && !o7e.guardHold && !o7e.underWay && !o7e.left,
        () => JSON.stringify(o7e));

  // a newer Go-To before she gets there: followed to ITS end
  const W7f = away();
  W7f.api.set("runRoute", [{ ...GT2 }]); W7f.api.set("planIntent", { kind: "goto" }); W7f.api.passageTick(W7f.S);
  const to7f = W7f.mission.passage.breakoff.to;
  const old7f = atGoToEnd(W7f).api.sailOwnsHold();                                   // holding at the FIRST Go-To's point: not it
  W7f.api.passageTick(W7f.S); await settle(); await settle();
  const sentOld = W7f.cmds.length;
  W7f.S.status.hold = { ...GT2 }; W7f.api.passageTick(W7f.S); await settle(); await settle();
  // anything else commanded meanwhile: the passage left for Continue, said
  const offBy = (fn) => { const w = away(); fn(w); w.api.passageTick(w.S); return w; };
  const rth7f = offBy((w) => w.api.set("planIntent", { kind: "rth" }));
  const stop7f = offBy((w) => { w.S.run = "stopped"; });
  const hold7f = offBy((w) => { w.api.set("planIntent", null); w.api.set("runRoute", null); w.S.behavior = "hold"; });   // the Hold button drops the plan
  const esc7f = offBy((w) => { w.api.set("planIntent", { kind: "escape" }); w.S.behavior = "escape"; });
  // (the guard's hold rung on a page with no plan of its own - after a reload: the vessel says hold, the guard acted)
  const grd7f = offBy((w) => { w.api.set("planIntent", null); w.api.set("guardActedAt", 1); w.S.behavior = "hold"; w.S.status.holding = true; });
  const reload7f = offBy((w) => { w.api.set("planIntent", null); w.api.set("runRoute", null); });   // a reload: the vessel still on the Go-To
  const mute7f = offBy((w) => { w.api.set("planIntent", null); delete w.S.behavior; });           // ... on a link that names none
  atGoToEnd(rth7f); rth7f.api.passageTick(rth7f.S); await settle(); await settle();
  const bo7f = (w) => w.mission.passage.breakoff;
  check("7f. A NEWER GO-TO before she gets there is followed to ITS end (not rejoined at the first one's point); an RTH, a "
        + "Stop or a Hold commanded meanwhile leaves the passage for Continue, said - and then nothing is rejoined at the "
        + "Go-To's end; the guard's escape or hold, or a reload, leaves the rejoin as it was",
        () => distTo(to7f, GT2) < 1 && !old7f && sentOld === 0 && W7f.cmds.length === 1 && W7f.mission.passage.state === "running"
              && [rth7f, stop7f, hold7f].every((w) => bo7f(w).rejoin === false && w.mission.passage.state === "stopped"
                   && w.banners.some((b) => /will not rejoin it on her own now/.test(b) && /CONTINUE PASSAGE/.test(b)))
              && /a Go-To, then a Return-to-Home/.test(bo7f(rth7f).why) && /then a Stop/.test(bo7f(stop7f).why) && /then a Hold/.test(bo7f(hold7f).why)
              && rth7f.cmds.length === 0 && !rth7f.api.sailOwnsHold()
              && [esc7f, grd7f, reload7f, mute7f].every((w) => bo7f(w).rejoin === true && w.mission.passage.state === "stopped"),
        () => JSON.stringify({ to: Math.round(distTo(to7f, GT2)), old7f, sentOld, sent: W7f.cmds.length,
                               off: [rth7f, stop7f, hold7f, esc7f, grd7f, reload7f, mute7f].map((w) => bo7f(w).rejoin + " " + bo7f(w).why) }));

  // not sent: said once, she holds there (the chain still down), tried again each minute; refused (Continue's own reasons): the same
  const W7g = atGoToEnd(away({ unroutable: 1 }));
  W7g.api.passageTick(W7g.S); await settle(); await settle();
  const said7g = W7g.banners.filter((b) => /PASSAGE NOT REJOINED at the end of the Go-To: section 1 could not be sent - no route clear/.test(b)).length;
  W7g.api.passageTick(W7g.S); await settle(); await settle();
  const again7g = W7g.planned.length;
  W7g.api.set("sailTriedAt", 0); W7g.api.passageTick(W7g.S); await settle(); await settle();
  const W7h = atGoToEnd(away({ canCommand: false }));
  W7h.api.passageTick(W7h.S); await settle(); await settle();
  const W7q = atGoToEnd(away({ quiet: false }));                                    // the guard has something in hand
  W7q.api.passageTick(W7q.S); await settle(); await settle();
  check("7g. NOT REJOINED: a section that cannot be planned - said once, nothing sent, she holds where the Go-To left her with "
        + "the chain still down, not tried again inside PASSAGE_RETRY_MS, tried again after it; refused for Continue's own "
        + "reasons (this window cannot command) - said, nothing planned; not while the guard has something in hand",
        () => said7g === 1 && again7g === 1 && W7g.planned.length === 2 && W7g.cmds.length === 0
              && W7g.banners.filter((b) => /NOT REJOINED/.test(b)).length === 1 && W7g.mission.passage.state === "stopped"
              && W7g.mission.passage.breakoff.rejoin === true && W7g.api.sailOwnsHold()
              && W7h.planned.length === 0 && W7h.cmds.length === 0 && /NOT REJOINED at the end of the Go-To: this window is not supervising/.test(W7h.banners.join(" "))
              && W7q.planned.length === 0 && W7q.cmds.length === 0 && W7q.api.sailOwnsHold(),
        () => JSON.stringify({ said7g, again7g, planned: W7g.planned.length, h: W7h.banners.slice(-1), guard: W7q.planned.length }));

  // ── 8. Continue passage ─────────────────────────────────────────────────────────────────────────────────────────
  const waiting = (state, o) => { const w = running(Object.assign({ asv: { ...P1 } }, o || {})); const P = w.mission.passage;
    P.state = state; w.S.status.holding = true; return w; };
  const W8 = waiting("holding");
  await W8.api.continuePassage();
  const W8b = waiting("stopped", { asv: east(HERE, 3000) });
  W8b.mission.passage.breakoff = { sec: 0, at: { lat: HERE.lat + 0.0005, lon: east(HERE, 7000).lon }, why: "a Go-To" };
  await W8b.api.continuePassage();
  check("8. CONTINUE PASSAGE: from a hold, the next section from where she is (it makes a port: to its end as a Go-To "
        + "is); left mid-section - a section leaving a port - back to where she left it, then its end - running again, the "
        + "leaving spent",
        () => W8.planned.length === 1 && distTo(W8.planned[0].from, P1) < 1 && W8.planned[0].line.length === 1
              && W8.mission.passage.state === "running" && W8.mission.passage.sent === 1
              && W8b.planned.length === 1 && W8b.planned[0].line.length === 2
              && distTo(W8b.planned[0].line[0], { lat: HERE.lat + 0.0005, lon: east(HERE, 7000).lon }) < 1 && distTo(W8b.planned[0].line[1], P1) < 1
              && W8b.mission.passage.sent === 0 && W8b.mission.passage.breakoff === null && W8b.mission.passage.state === "running",
        () => JSON.stringify({ h: W8.planned.map((p) => p.line.length), b: W8b.planned.map((p) => p.line.map((q) => Math.round(distTo(HERE, q) / 1000))) }));
  // ── 8c. A SECTION AT A PORT IS PLANNED AS A GO-TO IS; ONE OUT AT SEA THROUGH THE COARSE ROUTE'S POINTS (2026-10-14) ──
  // Andy: "ASV exit from port through channel looks like the ASV is drunk ... should all harbor entrance/exit be goto?"
  // His Portland departure was sent through 15 of the coarse plan's points, 8 inside the port's circle, a sharp turn at
  // each. A passage of four sections, a port at each end, the two between ending at holds: the middle one (hold to hold)
  // goes through its turning points - and from where she left it, through the rest of them - and the last (making the
  // port) goes to its end with none of its own, though the first of them is 10 km out, far past the port's circle: the
  // whole section is the Go-To's.
  const P4x = east(HERE, 80000);
  const PLAN_M = () => ({ points: [{ ...HERE, port: true, t: 0 }, { ...P4x, port: true, t: 1 }], legs: [{ lengthM: 80000 }], twKn: 7, floorM: 3.15,
    sections: [sec(P0, P1, [east(HERE, 10000)]), sec(P1, P2, [east(HERE, 25000), east(HERE, 30000), east(HERE, 35000)]),
               sec(P2, P3, [east(HERE, 50000)]), sec(P3, P4x, [east(HERE, 70000)], "port", 1)],
    fuelLegs: [{ from: { t: 0 }, to: { t: 1 } }], fuel: [{ ok: true }] });
  const atHold = (sent, at, bo) => {
    const route = [{ ...at }];
    const P = { ...world().api.sailRecord(PLAN_M()), state: bo ? "stopped" : "holding", sent, base: 0, end: { ...at }, route, breakoff: bo || null };
    return world({ mission: { passage: P }, runRoute: route, asv: { ...at }, wpIndex: 1,
                   S: { armed: true, estop: false, run: "running", status: { holding: true, fuel_l: 200 }, wp_total: 1 } });
  };
  const W8c = atHold(0, P1);
  await W8c.api.continuePassage();
  const BO8 = { lat: HERE.lat + 0.0005, lon: east(HERE, 27000).lon };
  const W8d = atHold(1, east(HERE, 23000), { sec: 1, at: BO8, why: "a Go-To" });
  await W8d.api.continuePassage();
  const W8e = atHold(2, P3);
  await W8e.api.continuePassage();
  const kmL = (w) => (w.planned[0] ? w.planned[0].line.map((p) => Math.round(distTo(HERE, p) / 1000)) : null);
  check("8c. A SECTION AT A PORT IS PLANNED AS A GO-TO IS: a middle section (hold to hold) goes through the coarse route's "
        + "turning points, and left part way, from where she left it through the rest of them; the last (it makes the port) "
        + "to its end with none of its own - its point 10 km out too - its water still judged along them",
        () => JSON.stringify(kmL(W8c)) === "[25,30,35,40]" && JSON.stringify(kmL(W8d)) === "[27,30,35,40]"
              && JSON.stringify(kmL(W8e)) === "[80]" && W8e.waterAsked.length === 1 && W8e.waterAsked[0].pts.length === 2,
        () => JSON.stringify({ middle: kmL(W8c), rest: kmL(W8d), port: kmL(W8e), portWater: W8e.waterAsked.map((x) => x.pts.length) }));
  // ── 8d. WHICH SECTIONS ARE A PORT'S (sectionAtPort): an end within the port's circle of a port - or of home, on the way
  // home, home being where it left from or arrives but not itself one of its points - and only those
  const SAP = new Function("distTo", "PASSAGE_PORT_R_M", grab("sectionPorts") + grab("sectionAtPort") + "; return sectionAtPort;")(distTo, C.PORT_R_M);
  const portAt = { points: [{ ...HERE, port: true }, { ...P4x, port: false }] };
  const sap = {
    inCircle: SAP(portAt, sec(east(HERE, 3500), east(HERE, 20000))),
    outside: SAP(portAt, sec(east(HERE, 4500), east(HERE, 20000))),
    arrives: SAP(portAt, sec(east(HERE, 20000), east(HERE, -100))),
    notPort: SAP({ points: [{ ...HERE, port: false }] }, sec(P0, P1)),
    home: SAP({ points: [{ ...P4x, port: false }], home: east(HERE, -3000) }, sec(east(HERE, 25000), { ...HERE })),
    homeFar: SAP({ points: [{ ...P4x, port: false }], home: east(HERE, -3000) }, sec(east(HERE, 25000), east(HERE, 1500))),
  };
  check("8d. WHICH SECTIONS ARE A PORT'S: an end within the port's circle (" + C.PORT_R_M / 1000 + " km) of one of the "
        + "passage's ports, at its start or its end - or of home on the way home - and not one 4.5 km out, nor a point that "
        + "is not a port",
        () => sap.inCircle && !sap.outside && sap.arrives && !sap.notPort && sap.home && !sap.homeFar,
        () => JSON.stringify(sap));
  // ── 8e. A PORT'S SECTION JOINS THE PASSAGE LINE AT ITS JOIN POINT (2026-10-15) ───────────────────────────────────────
  // Andy: "The GOTO should not need to parallel the passage line for such a great distance ... should meld into the passage
  // path just outside the harbor marker buoy 2KR and meld into the passage line at the near bend to the long straight
  // passage northeast ... generalize this". One Go-To to the section's end ran 15.2 km of his 22 km New Castle departure
  // more than 300 m off the passage line. The page asks passage.js passageJoinVia (8f-8i drive it) on the chart just read,
  // and plans the line from the join - open water only ROUND what blocks it (with it on every leg, the stretch after the
  // join bulged off the line again, 9.6 km). No join point, or no chart yet: the section's end alone, as before.
  const MODEL = { ready: true, frame: "FRAME", ko: "KO" };
  const atHoldW = (sent, at, bo, extra) => {
    const route = [{ ...at }];
    const P = { ...world().api.sailRecord(PLAN_M()), state: bo ? "stopped" : "holding", sent, base: 0, end: { ...at }, route, breakoff: bo || null };
    return world(Object.assign({ mission: { passage: P }, runRoute: route, asv: { ...at }, wpIndex: 1,
                                 S: { armed: true, estop: false, run: "running", status: { holding: true, fuel_l: 200 }, wp_total: 1 } }, extra || {}));
  };
  const W8j = atHoldW(2, P3, null, { nogo: MODEL, joinVia: [east(HERE, 70000)] });     // the last section, making the port
  await W8j.api.continuePassage();
  const W8k = atHoldW(2, P3, null, { nogo: MODEL, joinVia: null });                     // ... no join point
  await W8k.api.continuePassage();
  const W8l = atHoldW(2, P3, null, { nogo: { ready: false }, joinVia: [east(HERE, 70000)] });   // ... no chart yet
  await W8l.api.continuePassage();
  const W8m = atHoldW(0, P1, null, { nogo: MODEL, joinVia: [east(HERE, 99000)] });     // a middle section: not asked
  await W8m.api.continuePassage();
  const BOa = { lat: HERE.lat + 0.0005, lon: east(HERE, 7000).lon }, BOb = { lat: HERE.lat + 0.0005, lon: east(HERE, 12000).lon };
  const W8n = atHoldW(0, east(HERE, 3000), { sec: 0, at: BOa, why: "a Go-To" }, { nogo: MODEL, joinVia: [east(HERE, 10000)] });
  await W8n.api.continuePassage();
  const W8o = atHoldW(0, east(HERE, 3000), { sec: 0, at: BOb, why: "a Go-To" }, { nogo: MODEL, joinVia: [east(HERE, 10000)] });
  await W8o.api.continuePassage();
  const ow = (w) => (w.planned[0] ? w.planned[0].ow : null), ask = W8j.joins && W8j.joins[0];
  check("8e. A PORT'S SECTION JOINS THE PASSAGE LINE: through the join point's line (asked on the chart just read, at the "
        + "transit standoff, for the end that is a port) with open water only round what blocks it; no join point or no chart "
        + "- its end alone, open water on it; a middle section not asked; left part way, from where she left it through the "
        + "join's points still ahead of her",
        () => JSON.stringify(kmL(W8j)) === "[70,80]" && ow(W8j) === "detours"
              && ask && ask.frame === "FRAME" && ask.ko === "KO" && ask.std === 20 && !ask.ends.from && ask.ends.to && distTo(ask.ends.to, P4x) < 1
              && JSON.stringify(kmL(W8k)) === "[80]" && ow(W8k) === "all"
              && JSON.stringify(kmL(W8l)) === "[80]" && ow(W8l) === "all" && !W8l.joins
              && JSON.stringify(kmL(W8m)) === "[25,30,35,40]" && ow(W8m) === "all" && !W8m.joins
              && JSON.stringify(kmL(W8n)) === "[7,10,20]" && ow(W8n) === "detours" && JSON.stringify(kmL(W8o)) === "[12,20]",
        () => JSON.stringify({ join: [kmL(W8j), ow(W8j)], none: [kmL(W8k), ow(W8k)], noChart: [kmL(W8l), ow(W8l)], middle: [kmL(W8m), ow(W8m)],
                               left7: kmL(W8n), left12: kmL(W8o) }));

  // ── 8f-8i. THE JOIN POINT ITSELF (passage.js passageJoinVia), DRIVEN on a harbor of its own ──────────────────────────
  // A channel 600 m wide running 3 km south from the port to its mouth, land both sides; the coarse line down it in cell
  // steps (60 m apart, under the simplification's 150 m), out of the mouth, a short leg east-southeast, a shorter one east,
  // then the long straight northeast - 13 km. The join is THE BEND ONTO THE LONG STRAIGHT: the mouth (3.2 km out) begins a
  // 1.2 km run, the next point a 1.5 km run - neither the long straight.
  {
    const PS = require(path.join(APP, "static", "js", "passage.js"));
    const { planeFrame } = require(path.join(APP, "static", "js", "geodesy.js"));
    const { buildKeepouts } = require(path.join(APP, "static", "js", "chart.js"));
    const ST = require(path.join(APP, "static", "js", "state.js"));
    const GF = planeFrame({ lat: 43.0, lon: -70.6 });
    const LLc = (e, n) => { const q = GF.fromEN(e, n); return [q.lon, q.lat]; };
    const gll = (e, n) => { const q = GF.fromEN(e, n); return { lat: q.lat, lon: q.lon }; };
    const rect = (e0, n0, e1, n1) => [[LLc(e0, n0), LLc(e1, n0), LLc(e1, n1), LLc(e0, n1), LLc(e0, n0)]];
    const depth = (d1, d2, e0, n0, e1, n1) => ({ role: "depth_area", cls: "Depth_Area", props: { DRVAL1: d1, DRVAL2: d2 }, geometry: { type: "Polygon", coordinates: rect(e0, n0, e1, n1) } });
    const land = (e0, n0, e1, n1) => ({ role: "land", cls: "Land_Area", props: {}, geometry: { type: "Polygon", coordinates: rect(e0, n0, e1, n1) } });
    const ENF = { land: true, depth: true, haz: true, area: false, wreck: true, chan: true };
    const harbor = (extra) => {
      const was = { off: ST.sea.waterOffset, v: { ...ST.V } };
      ST.sea.waterOffset = 0; Object.assign(ST.V, { NOGO_MIN_DEPTH_M: 3.15, OPER_MIN_DEPTH_M: 4.0, NOGO_BUFFER_M: 5, AIR_DRAFT_M: 2.85, OVERHEAD_CLEARANCE_M: 1.0 });
      try { return buildKeepouts(GF, ENF, { min: 4.0, max: 0 }, [depth(10, 30, -20000, -20000, 20000, 20000), land(-3000, -2600, -300, 2000), land(300, -2600, 1500, 2000), ...(extra || [])]); }
      finally { ST.sea.waterOffset = was.off; Object.assign(ST.V, was.v); }
    };
    const KO = harbor();
    const PORT = gll(0, 500), MOUTH = gll(0, -2700), ESE = gll(1000, -3300), BEND = gll(2500, -3400), FAR = gll(12000, 6000);
    const STAIR = []; for (let n = -500, k = 0; n > -2650; n -= 130, k++) STAIR.push(gll(k % 2 ? 60 : 0, n));
    const LINE = [PORT, ...STAIR, MOUTH, ESE, BEND, FAR];
    const near = (a, b) => a && b && distTo(a, b) < 1;
    const simp = PS.simplifyLine(LINE, PS.JOIN_SIMPLIFY_M);
    const out = PS.passageJoinVia(LINE, { from: PORT, to: null }, GF, KO, 20);
    check("8f. DRIVEN: leaving a port, the join is THE BEND ONTO THE LONG STRAIGHT - not the mouth (3.2 km out, a 1.2 km run "
          + "from it) nor the point after it (a 1.5 km run) - and the section's points are the passage line from there; the "
          + "coarse line's cell steps folded away",
          () => simp.length === 5 && near(simp[1], MOUTH) && near(simp[2], ESE) && near(simp[3], BEND)
                && out && out.length === 1 && near(out[0], BEND),
          () => "simplified " + LINE.length + " -> " + simp.length + "; points " + JSON.stringify(out && out.map((p) => [Math.round(GF.toEN(p).e), Math.round(GF.toEN(p).n)])));
    // the three tests a join point must pass, each failed alone: a port 2.1 km from the bend (the harbor), an islet 170 m
    // from it (clear water), and its pair 500 m off (kept)
    const tooNear = PS.passageJoinVia(LINE, { from: gll(1800, -1400), to: null }, GF, KO, 20);
    const islet = PS.passageJoinVia(LINE, { from: PORT, to: null }, GF, harbor([land(2300, -3580, 2370, -3510)]), 20);
    const isletOff = PS.passageJoinVia(LINE, { from: PORT, to: null }, GF, harbor([land(2050, -3800, 2120, -3730)]), 20);
    // ... and the stretch beyond it CLEAR: an islet ON the long straight 900 m past the bend (the bend itself 900 m clear of it)
    const onLine = PS.passageJoinVia(LINE, { from: PORT, to: null }, GF, harbor([land(3150, -2780, 3300, -2620)]), 20);
    // ... and a BUOY is not a danger here (open water's rule: passed close by design) - one 150 m off the bend leaves it
    const buoyNear = PS.passageJoinVia(LINE, { from: PORT, to: null }, GF, harbor([{ role: "chan_mark", cls: "Buoy_Lateral_point",
      props: { CATLAM: 2, OBJNAM: "Test Ledge Buoy 2" }, geometry: { type: "Point", coordinates: LLc(2600, -3510) } }]), 20);
    check("8g. DRIVEN: a join point is OUTSIDE THE HARBOR (" + PS.JOIN_HARBOR_M / 1000 + " km from the port) and IN CLEAR WATER ("
          + PS.JOIN_CLEAR_M + " m from every danger) with the stretch beyond it clear - with none, the whole section is one "
          + "Go-To (null); an islet 500 m off leaves the join where it was",
          () => tooNear === null && islet === null && onLine === null && isletOff && isletOff.length === 1 && near(isletOff[0], BEND)
                && buoyNear && buoyNear.length === 1 && near(buoyNear[0], BEND),
          () => JSON.stringify({ tooNear, islet, onLine, isletOff: isletOff && isletOff.length, buoyNear: buoyNear && buoyNear.length }));
    // making a port: the same line sailed the other way - she follows it IN to the join, the harbor the Go-To's
    const back = LINE.slice().reverse();
    const inward = PS.passageJoinVia(back, { from: null, to: PORT }, GF, KO, 20);
    const inwardNone = PS.passageJoinVia(back, { from: null, to: PORT }, GF, harbor([land(2300, -3580, 2370, -3510)]), 20);   // (8g's islet)
    check("8h. DRIVEN: making a port, the line is followed in TO the join point (the bend off the long straight), the harbor "
          + "the Go-To's; with no join point there, one Go-To",
          () => inward && inward.length === 1 && near(inward[0], BEND) && inwardNone === null,
          () => JSON.stringify(inward && inward.map((p) => [Math.round(GF.toEN(p).e), Math.round(GF.toEN(p).n)])));
    // a section from one port to another whose joins CROSS: leaving, the bend (4.6 km along); arriving at FAR, the mouth
    // (the 3.2 km run in to PORT is the long straight from that end) - nothing of the line between them: one Go-To
    const crossed = PS.passageJoinVia(LINE, { from: PORT, to: FAR }, GF, KO, 20);
    check("8i. DRIVEN: a section between two ports whose join points cross is ONE Go-To (null)",
          () => crossed === null, () => JSON.stringify(crossed));
  }
  const lowFuel = waiting("at_port", { asv: { ...P2 }, S: { armed: true, estop: false, run: "running", status: { holding: true, fuel_l: 55 }, wp_total: 4 } });
  lowFuel.mission.passage.sent = 1;
  const why8 = lowFuel.api.continueRefusal(lowFuel.mission.passage);
  await lowFuel.api.continuePassage();
  const full8 = waiting("at_port", { asv: { ...P2 }, S: { armed: true, estop: false, run: "running", status: { holding: true, fuel_l: 240 }, wp_total: 4 } });
  full8.mission.passage.sent = 1;
  const under = waiting("holding"); under.S.status.holding = false;
  check("8b. AT A PORT, REFUSED UNTIL WHAT IS ABOARD REACHES THE NEXT WITH 20% (said with the numbers), sent when it does; "
        + "under way, refused",
        () => /refuel first: 55.0 L aboard, and P2 is 20.0 km on - she needs/.test(why8 || "") && lowFuel.cmds.length === 0
              && full8.api.continueRefusal(full8.mission.passage) === null && /under way/.test(under.api.continueRefusal(under.mission.passage) || ""),
        () => why8);
  // 8b2 (2026-11-10 review). UNDER THE ENERGY OVERRIDE the leg is judged from a FULL tank - what Plan passage assumes -
  // whatever the gauge says: the forced-full gauge had kept this refusal, and reading no level under the override had
  // dropped it (the tank rule held at Sail and not at Continue). A vessel reporting no level is still not held.
  const ovrOf = (fuel) => { const x = waiting("at_port", { asv: { ...P2 }, S: { armed: true, estop: false, run: "running",
      status: { holding: true, fuel_l: fuel, unlimited_energy: true }, wp_total: 4 } }); x.mission.passage.sent = 1; return x; };
  const ovrIn = ovrOf(55), ovrShort = ovrOf(55);
  ovrShort.model = Object.assign({}, ovrShort.model, { full: 55 });     // a tank that, full, does not reach P2 with 20%
  const whyOvrIn = ovrIn.api.continueRefusal(ovrIn.mission.passage), whyOvrShort = ovrShort.api.continueRefusal(ovrShort.mission.passage);
  const noLv = waiting("at_port", { asv: { ...P2 }, S: { armed: true, estop: false, run: "running", status: { holding: true }, wp_total: 4 } });
  noLv.mission.passage.sent = 1;
  check("8b2. ... UNDER THE ENERGY OVERRIDE judged from a FULL tank, whatever the gauge: sent where a full tank reaches, "
        + "refused - and the words say it is the full tank that is short - where it does not; no level reported: not held",
        () => whyOvrIn === null
              && /^too far for even a full tank \(55\.0 L - the energy override is on, so her level is not read\): P2 is 20\.0 km on - she needs/.test(whyOvrShort || "")
              && noLv.api.continueRefusal(noLv.mission.passage) === null,
        () => JSON.stringify({ whyOvrIn, whyOvrShort }));

  // ── 9. Divert ───────────────────────────────────────────────────────────────────────────────────────────────────
  const PORT = { lat: 43.2, lon: -70.6 };
  const W9 = running(); await W9.api.divertPassage(PORT);
  const W9b = running({ gotoTakes: false }); await W9b.api.divertPassage(PORT);
  check("9. DIVERT THE PASSAGE TO HERE: a Go-To to the point; taken, the leaving kept - where she was, her section, the "
        + "port - and the passage diverted; a Go-To NOT taken leaves the passage as it was",
        () => W9.cmds.some((c) => c[0] === "goto") && W9.mission.passage.state === "diverted"
              && distTo(W9.mission.passage.breakoff.at, east(HERE, 12000)) < 1 && distTo(W9.mission.passage.breakoff.port, PORT) < 1
              && W9.mission.passage.breakoff.sec === 0 && W9b.mission.passage.state === "running" && !W9b.mission.passage.breakoff,
        () => JSON.stringify([W9.mission.passage.state, W9b.mission.passage.state]));
  // FOUND LIVE: at the divert point End of plan RTH chained her home from the port she was sent to refuel in
  const HP = { lat: 43.2003, lon: -70.6004 };                         // where the Go-To holds her (clear water by the port)
  const W9c = running({ gotoRoute: [east(HERE, 13000), HP] }); await W9c.api.divertPassage(PORT);
  const ownsDivert = W9c.api.sailOwnsHold();
  W9c.mission.passage.state = "stopped";
  const ownsStopped = W9c.api.sailOwnsHold();
  check("9b. AT THE PORT IT WAS DIVERTED TO SHE WAITS: the point the Go-To holds her at is kept, and the end-of-plan RTH "
        + "chain stands down there (sailOwnsHold) - while diverted only",
        () => W9c.mission.passage.breakoff && distTo(W9c.mission.passage.breakoff.to, HP) < 1 && ownsDivert === true && ownsStopped === false,
        () => JSON.stringify({ to: W9c.mission.passage.breakoff && W9c.mission.passage.breakoff.to, ownsDivert, ownsStopped }));

  // ── 10. the x, and the command bar ──────────────────────────────────────────────────────────────────────────────
  const W10 = waiting("holding"); W10.api.renderPassageControls(true, false, false);
  const b10 = W10.dom["#b_passage"], x10 = W10.dom["#b_passDrop"];
  const W10b = running(); W10b.api.renderPassageControls(true, false, true);
  const W10c = waiting("holding", { canCommand: false, S: { armed: false, estop: false, run: "running", status: { holding: true }, wp_total: 4 } });
  W10c.api.renderPassageControls(false, false, false);
  await W10.api.dropPassage();
  check("10. THE COMMAND BAR: Continue passage shown while she waits, live; hidden while she sails (the x still there); "
        + "grayed with the reason when she is not armed; the x drops the passage (she is not stopped)",
        () => b10.style.display === "" && !b10.disabled && x10.style.display === "" && W10b.dom["#b_passage"].style.display === "none"
              && W10b.dom["#b_passDrop"].style.display === "" && W10c.dom["#b_passage"].disabled && /arm her first/.test(W10c.dom["#b_passage"].tip)
              && W10.mission.passage === null && W10.cmds.length === 0 && W10.logs.some((l) => l[0] === "passage_drop"),
        () => JSON.stringify([b10.style.display, b10.disabled, W10b.dom["#b_passage"].style.display, W10c.dom["#b_passage"].disabled]));

  // ── 10b. the drawing ────────────────────────────────────────────────────────────────────────────────────────────
  const W10d = waiting("stopped");
  W10d.mission.passage.breakoff = { sec: 0, at: east(HERE, 7000), why: "a Go-To" };
  W10d.ops = [];
  W10d.api.drawSail((lat, lon) => ({ x: lon * 1000, y: -lat * 1000 }));
  const P10d = W10d.mission.passage;
  const lines10 = W10d.ops.filter((o) => o[0] === "lineTo").length, ends10 = W10d.ops.filter((o) => o[0] === "fillRect").length;
  const want10 = P10d.sections.reduce((s, c) => s + 1 + c.via.length, 0) + 2;        // each section's line, and the X's two strokes
  check("10b. THE DRAWING: every section's line through its turning points, a mark at each section's end, and an X where "
        + "she left it",
        () => lines10 === want10 && ends10 === P10d.sections.length && W10d.ops.some((o) => o[0] === "moveTo"),
        () => "lineTo " + lines10 + " (want " + want10 + "), end marks " + ends10);

  // ── 11. the wiring ──────────────────────────────────────────────────────────────────────────────────────────────
  const W11 = running();
  const owns = W11.api.sailOwnsHold();
  W11.api.set("runRoute", [{ ...P3 }]);
  const notOwn = W11.api.sailOwnsHold();
  const wiring = {
    chain: /chainableRun\(s\.behavior\) && !heldSplitRun\(s\) && !sailOwnsHold\(\)/.test(H),
    card: /runHolds\(\) && !sailOwnsHold\(\)\);/.test(H),
    tick: /try\{ corridorAheadTick\(s\); \}catch\(e\)\{ console\.error\(e\); \}\s*\n\s*try\{ passageTick\(s\); \}catch\(e\)\{ console\.error\(e\); \}/.test(H),
    buttons: /id="b_passage"[^>]*>Continue passage</.test(H) && /\$\("#b_passage"\)\.onclick = \(\) => continuePassage\(\);/.test(H)
             && /\$\("#b_passDrop"\)\.onclick = \(\) => dropPassage\(\);/.test(H) && /\$\("#tr_sail"\)\.onclick = \(\) => sailPassage\(\);/.test(H),
    bar: /renderPassageControls\(armed, estop, underWay\);/.test(H),
    menu: /id="cmDivert"/.test(H) && /cmRow\("#cmDivert", ll => divertPassage\(ll\)\);/.test(H),
    loader: /passage:\(m\.passage && typeof m\.passage === "object" && !Array\.isArray\(m\.passage\)\) \? m\.passage : null\}/.test(H),
    sections: /gen, sections: res\.sections \|\| null\}/.test(H),
    drawn: /drawPassage\(toScreen\);\s*\n\s*drawSail\(toScreen\);/.test(H),
  };
  check("11. THE WIRING: the end-of-plan RTH chain and the card's prediction stand down at a passage's hold (sailOwnsHold: "
        + "the route ends at the passage's end); the tick on every frame after the read-ahead; the buttons, the bar, the "
        + "chart's row, the plan's loader, the coarse plan's sections, the drawing",
        () => owns && !notOwn && Object.values(wiring).every(Boolean),
        () => "owns " + owns + "/" + notOwn + "; " + (Object.entries(wiring).filter(([, v]) => !v).map(([k]) => k).join(", ") || "all wired"));

  // ── 15. THE HOLD SURVIVES A RELOAD, A TAKE-OVER AND A DROP (the 2026-10-16 review, finding 4) ───────────────────
  // sailOwnsHold answered from this tab's runRoute, which a reload leaves null: a tab reloaded while she held at a
  // section's end saw no passage hold, and the end-of-plan chain sent her home from it on its second frame.
  const reload = (state, o) => { const w = waiting(state, o); w.api.set("runRoute", null); return w.api.sailOwnsHold(); };
  // (the arrival is no hold: the end of the mission, 16)
  const own15 = { holding: reload("holding"), port: reload("at_port"), diverting: reload("diverting"),
                  running: reload("running"), stopped: reload("stopped"),
                  // a later plan over the record: another route aboard, or her away from the hold - no stand-down
                  other: reload("holding", { S: { armed: true, estop: false, run: "running", status: { holding: true }, wp_total: 9 } }),
                  away: reload("holding", { asv: east(HERE, 2000) }) };
  check("15. ⚠ THE PASSAGE'S HOLD IS THE RECORD'S, NOT THIS TAB'S MEMORY: with no route in memory (a reloaded or a taking-over "
        + "tab) she holds for Continue at a section's end, a fuel stop and while diverting from one; a section under "
        + "way, or a passage left for another command, stands the chain down nowhere - nor does a record whose route is not "
        + "the one aboard, or one she is 2 km from",
        () => own15.holding && own15.port && own15.diverting && !own15.running && !own15.stopped && !own15.other && !own15.away,
        () => JSON.stringify(own15));
  const W15 = waiting("holding"); W15.S.run_seq = 7;
  await W15.api.dropPassage();
  const hk15 = W15.mission.passage_hold, kept15 = W15.api.sailOwnsHold();
  W15.S.run_seq = 8; const gone15 = W15.api.sailOwnsHold();
  const W15b = waiting("holding"); W15b.S.run_seq = 7; W15b.api.set("runRoute", null);   // dropped from a reloaded tab, the same
  await W15b.api.dropPassage(); const keptReload = W15b.api.sailOwnsHold();
  const W15c = running(); W15c.S.run_seq = 7; await W15c.api.dropPassage();            // dropped under way: nothing kept
  check("15b. DROP PASSAGE WHILE SHE HOLDS keeps the hold for this run: the record gone, the hold kept with the run's sequence "
        + "and her position (saved with the plan), the chain stood down - from a reloaded tab too - and not for the next motion; "
        + "dropped under way, nothing is kept",
        () => W15.mission.passage === null && hk15 && hk15.run_seq === 7 && distTo(hk15, P1) < 1 && kept15 && !gone15
              && keptReload && W15c.mission.passage === null && W15c.mission.passage_hold === null,
        () => JSON.stringify({ hk15, kept15, gone15, keptReload, under: W15c.mission.passage_hold }));
  check("15c. THE WIRING: a tab that takes over re-reads the plan (the passage record with it), after the hull; the loader "
        + "carries the kept hold; the drop's confirm says she keeps holding; the server carries the hold in both of its mission dicts",
        () => /const j = await supervisorBeat\(true\);[\s\S]{0,1200}?if\(j && j\.you\)\{ await loadVessel\(\); await loadMission\(\);[^}]*\}/.test(H)
              && /passage_hold:\(m\.passage_hold && typeof m\.passage_hold === "object"\) \? m\.passage_hold : null,/.test(H)
              && /She keeps holding here: End of plan does not send her home/.test(H)
              && (PY.match(/"passage_hold": m\.get\("passage_hold"\) if isinstance\(m\.get\("passage_hold"\), dict\) else None,/g) || []).length === 2
              && /"passage": None, "passage_hold": None,/.test(PY),
        () => "wiring");

  // ── 12. the sections home (step 6) ──────────────────────────────────────────────────────────────────────────────
  // the passage of 2-11: P0 (her start, home) -> P1 (turning at 10 km) -> P2, the fuel stop T1 (turning at 30 km) -> P3, T2
  const OUT = PLAN().sections;
  const kmOf = (p) => Math.round(distTo(HERE, p) / 1000);
  const north = (p, m) => ({ lat: p.lat + m / M, lon: p.lon });
  const shape = (h) => (h.sections || []).map((c) => [kmOf(c.from), ...c.via.map(kmOf), kmOf(c.to)].join(">") + " " + c.end + (c.port != null ? c.port : ""));
  const h12 = C.homeSections(OUT, north(east(HERE, 35000), 100), HERE);
  const len12 = (h12.sections || []).reduce((a, c) => a + c.lengthM, 0);
  check("12. THE SECTIONS HOME (coarse.js homeSections), home where the passage left from: from her, back along the "
        + "section she is in to its start through its turning points, then each section before it the other way round, "
        + "each still ending where the passage's did, the last ending at HOME; their lengths the way home",
        () => h12.homeEnd === "start" && h12.rejoin.sec === 1
              && JSON.stringify(shape(h12)) === JSON.stringify(["35>35>30>20 hold", "20>10>0 home"]) && Math.abs(len12 - 35100) < 50,
        () => JSON.stringify(shape(h12)) + ", " + len12 + " m");
  const atT1 = north(P2, 150);
  const h12b = C.homeSections(OUT, atT1, HERE), h12c = C.homeSections(OUT, atT1, east(P3, 500));
  check("12b. AT A SECTION'S END - waiting at the fuel stop T1 - the first section home is the WHOLE section before it, "
        + "and going on to a home at the far end the WHOLE section after it: never a few meters to the port she is at",
        () => JSON.stringify(shape(h12b)) === JSON.stringify(["40>40>30>20 hold", "20>10>0 home"])
              && h12c.homeEnd === "end" && JSON.stringify(shape(h12c)) === JSON.stringify(["40>40>61 home"]),
        () => JSON.stringify([shape(h12b), shape(h12c)]));
  const h12d = C.homeSections(OUT, north(east(HERE, 12000), 50), P3);
  check("12c. HOME WHERE THE PASSAGE ARRIVES (she left from a visiting harbor): the rest of her section, then the ones "
        + "after it as they are - the fuel stop T1 still a port end - the last ending at home",
        () => h12d.homeEnd === "end" && JSON.stringify(shape(h12d)) === JSON.stringify(["12>12>20 hold", "20>30>40 port1", "40>60 home"]),
        () => JSON.stringify(shape(h12d)));
  const loop = [sec(HERE, east(HERE, 20000)), sec(east(HERE, 20000), north(east(HERE, 20000), 5000)),
                sec(north(east(HERE, 20000), 5000), north(HERE, 5000)), sec(north(HERE, 5000), HERE, [], "port", 0)];
  const lA = C.homeSections(loop, north(east(HERE, 5000), 5000), HERE), lB = C.homeSections(loop, east(HERE, 5000), HERE);
  const nowhere = C.homeSections(OUT, east(HERE, 35000), north(HERE, 9000));
  const offIt = C.homeSections(OUT, north(east(HERE, 35000), 25000), HERE);
  check("12d. A PASSAGE THAT COMES BACK where it left from goes home whichever way is shorter from her; home at neither "
        + "end, or she more than REJOIN_MAX_M off it - no way home along it, and why",
        () => lA.homeEnd === "end" && lA.sections.length === 2 && lB.homeEnd === "start" && lB.sections.length === 1
              && nowhere.why === "ends" && offIt.why === "far" && Math.abs(offIt.offM - 25000) < 1,
        () => JSON.stringify([lA.homeEnd, lA.sections && lA.sections.length, lB.homeEnd, lB.sections && lB.sections.length, nowhere, offIt.why]));

  // a U: 30 km east, 10 km north, 30 km back west - she on the way back, 5 km short of its end; home where it left from
  const U = [sec(HERE, east(HERE, 30000), [east(HERE, 10000), east(HERE, 20000)]),
             sec(east(HERE, 30000), north(east(HERE, 30000), 10000)),
             sec(north(east(HERE, 30000), 10000), north(HERE, 10000), [north(east(HERE, 20000), 10000), north(east(HERE, 10000), 10000)], "port", 1)];
  const hU = C.homeSections(U, north(east(HERE, 5000), 10000), HERE);
  const hUlen = (hU.sections || []).reduce((a, c) => a + c.lengthM, 0);
  const xKm = (p) => Math.round((p.lon - HERE.lon) * M * Math.cos(HERE.lat * Math.PI / 180) / 1000);     // km east of HERE
  const hUvia = JSON.stringify((hU.sections || []).map((c) => c.via.map(xKm)));
  check("12e. SHE REJOINS IT WHERE SHE IS, never at a stretch of it farther off that is nearer home along it (on a U, the "
        + "outward leg 10 km across what the passage went round); each section's turning points in reverse order",
        () => hU.rejoin.sec === 2 && hU.rejoin.offM < 1 && Math.abs(hUlen - 65000) < 50 && hUvia === JSON.stringify([[10, 20], [], [20, 10]]),
        () => "rejoined section " + (hU.rejoin && hU.rejoin.sec) + " " + (hU.rejoin && hU.rejoin.offM.toFixed(0)) + " m off; " + hUlen + " m; " + hUvia);

  // ── 13. the way home, sailed (homeRecord, sailHome, doRTH beyond RTH_MAX_M) ─────────────────────────────────────
  const outbound = (o) => {
    const route = [east(HERE, 50000), { ...P3 }];
    const P = { ...world().api.sailRecord(PLAN()), id: "Pout", state: "running", sent: 2, sec: 2, base: 0, end: { ...P3 }, route };
    return world(Object.assign({ mission: { passage: P }, runRoute: route, wpIndex: 0, asv: east(HERE, 55000),
      // (End of plan RTH: the chain fires under no other - rthFence asks it again before the send, the 2026-11-14 review)
      S: { armed: true, estop: false, run: "running", status: { holding: false, fuel_l: 200 }, wp_total: 2, home: { ...HERE }, home_source: null,
           completion: "rth" } }, o || {}));
  };
  const W13 = outbound();
  await W13.api.doRTH({});
  const H13 = W13.api.st().mission.passage, c13 = W13.cmds[0];
  check("13. RTH WITH HOME BEYOND RTH_MAX_M, ON A PASSAGE WITH HOME WHERE IT LEFT FROM: the way home along it - its first "
        + "section planned from her position (at its own water) and SENT AS AN RTH with its hold disc and coast; the "
        + "passage on the plan is now the way home (kind rth: its sections, the passage it runs along, home, where it "
        + "left it) - running; she is said to be going home along the passage, and it is logged",
        () => c13 && c13[0] === "/api/cmd/rth" && c13[1].hold_clear_m === 40 && c13[1].coast_from_m === 55
              && distTo(c13[1].route[c13[1].route.length - 1], P2) < 1 && W13.planned.length === 1 && distTo(W13.planned[0].from, east(HERE, 55000)) < 1
              && W13.levels[0] === 0.35 && H13.kind === "rth" && H13.state === "running" && H13.sent === 0 && H13.homeEnd === "start"
              && H13.from.id === "Pout" && H13.from.sec === 2 && H13.path.length === 3 && distTo(H13.home, HERE) < 1
              && JSON.stringify(H13.sections.map((c) => c.end + (c.port != null ? c.port : ""))) === JSON.stringify(["port1", "hold", "home"])
              && W13.api.st().planIntent.kind === "rth" && /RTH ALONG THE PASSAGE: home is 55\.0 km away/.test(W13.banners.pop() || "")
              && W13.logs.some((l) => l[0] === "passage_rth" && l[1].ok && l[1].water_m === 0.35),
        () => JSON.stringify({ cmd: c13 && c13[0], H: H13 && [H13.kind, H13.state, H13.from], banners: W13.banners.slice(-1) }));
  const refusedHome = async (o, opts) => { const w = outbound(o); await w.api.doRTH(opts || {}); return w; };
  const r13 = {
    chainedNone: await refusedHome({ mission: { passage: null } }, { chained: true }), fuelSent: await refusedHome({}, { why: "LOW FUEL" }),
    none: await refusedHome({ mission: { passage: null } }), off: await refusedHome({ asv: north(east(HERE, 55000), 25000) }),
    ends: outbound(), roc: outbound(),
  };
  r13.ends.S.home = north(HERE, 9000); await r13.ends.api.doRTH({});
  r13.roc.S.home_source = "roc-1"; await r13.roc.api.doRTH({});
  const refusal = (w) => w.banners.find((b) => /^RTH refused: home is/.test(b)) || "";
  const asked13 = (w) => (w.homeAsked || []).length;
  const sailed13 = /a passage is being sailed - it goes home along itself, or not at all/;
  check("13b. NOT ALONG THE PASSAGE, refused - in words where it is the reason: the LOW-FUEL monitor, and a ROC's home, home "
        + "at neither end of it or she far off it while the passage is being sailed (no passage home is planned from there: "
        + "it goes home along itself or not at all); with NO PASSAGE on the plan the way home is planned as a passage from "
        + "her position (17) - here with no chart to plan it on, refused in those words, the END-OF-PLAN chain's recorded",
        () => Object.values(r13).every((w) => w.cmds.length === 0 && w.api.st().mission.passage === w.mission.passage)
              && r13.chainedNone.api.st().rthChainFailed && /could not be planned as a passage - no chart in this world\./.test(refusal(r13.chainedNone))
              && !r13.none.api.st().rthChainFailed && /could not be planned as a passage - no chart in this world\./.test(refusal(r13.none))
              && asked13(r13.none) === 1 && asked13(r13.chainedNone) === 1
              && distTo(r13.none.homeAsked[0].points[0], east(HERE, 55000)) < 1 && distTo(r13.none.homeAsked[0].points[1], HERE) < 1
              && r13.none.homeAsked[0].points.every((p) => p.port) && r13.none.homeAsked[0].busy === true && !r13.none.api.st().passageBusy
              && !/along the passage/.test(refusal(r13.fuelSent)) && sailed13.test(refusal(r13.fuelSent)) && !r13.fuelSent.api.st().rthChainFailed
              && /home is at neither end of it/.test(refusal(r13.ends)) && sailed13.test(refusal(r13.ends))
              && /home is the ROC's/.test(refusal(r13.roc)) && /she is 25\.0 km off it/.test(refusal(r13.off)) && sailed13.test(refusal(r13.off))
              && [r13.fuelSent, r13.ends, r13.roc, r13.off].every((w) => asked13(w) === 0),
        () => JSON.stringify(Object.fromEntries(Object.entries(r13).map(([k, w]) => [k, [asked13(w), refusal(w).slice(30, 200)]]))));
  const W13c = outbound({ S: { armed: true, estop: false, run: "running", status: { holding: false, fuel_l: 52 }, wp_total: 2, home: { ...HERE }, home_source: null } });
  await W13c.api.doRTH({});
  check("13c. REFUSED, AS CONTINUE IS, WHILE WHAT IS ABOARD DOES NOT REACH THE FIRST PORT ON THE WAY HOME WITH 20% - said "
        + "with the numbers; nothing sent, the passage as it was",
        () => W13c.cmds.length === 0 && W13c.api.st().mission.passage.id === "Pout" && !W13c.api.st().rthChainFailed
              && /RTH refused: home is 55\.0 km away, along the passage - refuel first: 52\.0 L aboard, and P1 is 15\.0 km on/.test(W13c.banners.join(" ")),
        () => JSON.stringify(W13c.banners));
  // on the way home: the next section sent ahead of her as an RTH; at home, done; a second RTH goes home along the same passage
  const homeWorld = (o) => {
    const w0 = outbound({ asv: north(east(HERE, 35000), 100) }), H = w0.api.homeRecord();
    const route = [east(HERE, 25000), { ...H.sections[0].to }];
    Object.assign(H, { state: "running", sent: 0, sec: 0, base: 0, end: { ...H.sections[0].to }, route });
    return world(Object.assign({ mission: { passage: H }, runRoute: route, wpIndex: 1, asv: east(HERE, 27000),
      S: { armed: true, estop: false, run: "running", status: { holding: false, fuel_l: 200 }, wp_total: 2, home: { ...HERE }, home_source: null } }, o || {}));
  };
  const W13d = homeWorld();
  W13d.api.passageTick(W13d.S); await settle(); await settle();
  const c13d = W13d.cmds[0], H13d = W13d.api.st().mission.passage;
  const W13e = homeWorld(); W13e.mission.passage.sent = 1; W13e.S.status.holding = true; W13e.api.passageTick(W13e.S);
  const W13f = homeWorld({ asv: east(HERE, 58000) }); await W13f.api.doRTH({});
  const H13f = W13f.api.st().mission.passage;
  check("13d. ON THE WAY HOME: the next section planned and sent ahead of her AS AN RTH, after what she has left, ending "
        + "at home; at home she is HOME (said: done, she holds); a second RTH from further out goes home along the same "
        + "PASSAGE (not back out along the way home's own sections)",
        () => c13d && c13d[0] === "/api/cmd/rth" && distTo(c13d[1].route[c13d[1].route.length - 1], HERE) < 1 && H13d.sent === 1
              && W13d.api.st().planIntent.kind === "rth"
              && W13e.mission.passage.state === "done" && /HOME ALONG THE PASSAGE: she is home, all 2 sections sailed/.test(W13e.banners[0] || "")
              && /^home along the passage: she is home/.test(W13e.api.sailLine(W13e.mission.passage))
              && H13f.kind === "rth" && H13f.from.id === "Pout" && H13f.sections[H13f.sections.length - 1].end === "home"
              && distTo(H13f.sections[H13f.sections.length - 1].to, HERE) < 1 && W13f.cmds[0][0] === "/api/cmd/rth",
        () => JSON.stringify({ d: c13d && [c13d[0], H13d.sent], e: [W13e.mission.passage.state, W13e.banners[0]], f: H13f && [H13f.from, shape(H13f)] }));
  const W13g = homeWorld({ planIntent: { kind: "goto" } });
  W13g.api.set("runRoute", [{ ...east(HERE, 99999) }]); W13g.api.passageTick(W13g.S);
  W13g.S.run = "running"; W13g.S.status.holding = true;
  await W13g.api.continuePassage();
  check("13e. LEFT FOR A GO-TO on the way home, where she left it is kept - and Continue rejoins it there, sent as an RTH",
        () => W13g.mission.passage.kind === "rth" && W13g.cmds.some((c) => c[0] === "/api/cmd/rth") && W13g.mission.passage.state === "running"
              && /^home along the passage: sailing section 1 of 2 · planned at \+0\.35 m/.test(W13g.api.sailLine(W13g.mission.passage)),
        () => JSON.stringify({ cmds: W13g.cmds.map((c) => c[0]), state: W13g.mission.passage.state, line: W13g.api.sailLine(W13g.mission.passage) }));

  // ── 16. THE ARRIVAL IS THE END OF THE MISSION (Andy, 2026-11-12) ────────────────────────────────────────────────
  // "all end of mission should RTH unless over-ridden by user": an overnight passage from Pago Pago arrived and held 7.5 h -
  // sailOwnsHold owned the arrival, so the chain stood down; and a chained RTH past RTH_MAX_M was refused, not sailed home.
  // `endS`: End of plan RTH (the default) on a transit run that holds - all the chain asks but the passage's word
  const endS = (o) => Object.assign({ armed: true, estop: false, run: "running", behavior: "transit", completion: "rth",
    run_completion: "loiter", status: { holding: true, fuel_l: 200 }, wp_total: 2, home: { ...HERE }, home_source: null }, o || {});
  const arrived = (o, so) => { const w = outbound(Object.assign({ asv: { ...P3 }, S: endS(so) }, o || {})); w.api.passageTick(w.S); return w; };
  const fires = (w) => w.api.chainFires(w.S, w.S.status, false, false);
  const W16 = arrived();
  const at16 = { state: W16.mission.passage.state, owned: W16.api.sailOwnsHold(), fires: fires(W16), card: W16.api.rthPending(),
                 said: W16.banners[0] || "" };
  await W16.api.doRTH({ chained: true });
  const H16 = W16.api.st().mission.passage, c16 = W16.cmds[0];
  const W16u = outbound({ S: endS({ status: { holding: false, fuel_l: 200 } }) });   // under way on the last section
  const under16 = W16u.api.rthPending();
  check("16. ⚠ THE ARRIVAL IS THE END OF THE MISSION: arrived, End of plan RTH - the chain's own condition fires there "
        + "(the passage does not own the hold) and the card says so, under way on the last section too; she is said to be "
        + "going home; HOME 60 km OFF, BEYOND RTH_MAX_M, she goes home ALONG THE PASSAGE as the RTH button sends her - its "
        + "first section sent as an RTH, the way home on the plan - the same mission, the chain not marked refused",
        () => at16.state === "done" && !at16.owned && at16.fires && at16.card && under16
              && /PASSAGE ARRIVED at P2: all 3 sections sailed\. End of plan RTH sends her home from here\./.test(at16.said)
              && c16 && c16[0] === "/api/cmd/rth" && W16.cmds.length === 1 && H16.kind === "rth" && H16.from.id === "Pout"
              && H16.state === "running" && H16.sections[H16.sections.length - 1].end === "home"
              && distTo(H16.sections[H16.sections.length - 1].to, HERE) < 1
              && /RTH ALONG THE PASSAGE: home is 60\.0 km away/.test(W16.banners.join(" "))
              && W16.missions.length === 0 && !W16.api.st().rthChainFailed,
        () => JSON.stringify({ at16, under16, cmd: c16 && c16[0], H: H16 && [H16.kind, H16.state, H16.from],
                               failed: W16.api.st().rthChainFailed, missions: W16.missions.length, last: W16.banners.slice(-1) }));
  const W16b = arrived({}, { home: east(HERE, 30000) });
  const fires16b = fires(W16b);
  await W16b.api.doRTH({ chained: true });
  const c16b = W16b.cmds[0], P16b = W16b.api.st().mission.passage;
  check("16b. HOME IN RANGE: the arrival chains the routed RTH a plan's end always has - planned to home and sent; the "
        + "passage left on the plan as it arrived",
        () => fires16b && c16b && c16b[0] === "/api/cmd/rth" && W16b.nogoAsked === 1
              && distTo(c16b[1].route[c16b[1].route.length - 1], east(HERE, 30000)) < 1
              && P16b.state === "done" && P16b.kind !== "rth" && W16b.api.st().planIntent.kind === "rth" && !W16b.api.st().rthChainFailed,
        () => JSON.stringify({ fires16b, cmd: c16b && c16b[0], nogo: W16b.nogoAsked, P: P16b && P16b.state }));
  const W16c = arrived({}, { completion: "loiter" });           // End of plan LOITER: the operator's word
  const loiter16 = { fires: fires(W16c), card: W16c.api.rthPending(), said: W16c.banners[0] || "" };
  const holdAt = (k) => { const w = running({ S: endS({ wp_total: 4 }) }); w.mission.passage.sent = k; w.api.passageTick(w.S);
    return { state: w.mission.passage.state, fires: fires(w) }; };
  const hold16 = holdAt(0), port16 = holdAt(1);
  const toPort16 = (() => {                                     // under way on section 2, to the fuel stop: no promise
    const w = running({ S: endS({ wp_total: 2, status: { holding: false, fuel_l: 200 } }), runRoute: [east(HERE, 25000), { ...P2 }] });
    Object.assign(w.mission.passage, { sent: 1, sec: 1, end: { ...P2 }, route: [east(HERE, 25000), { ...P2 }] });
    return w.api.rthPending();
  })();
  const W16h = homeWorld();                                     // the way home, at home: its own end
  const Hh = W16h.mission.passage, lastH = Hh.sections.length - 1;
  Object.assign(Hh, { sent: lastH, sec: lastH, state: "done", end: { ...HERE }, route: [east(HERE, 5000), { ...HERE }] });
  W16h.api.set("runRoute", null); W16h.api.set("asv", { ...HERE }); Object.assign(W16h.S, endS({ behavior: "rth" }));
  const home16 = W16h.api.sailOwnsHold();
  check("16c. NOT AT THE OPERATOR'S WORD, NOR AT A HOLD THE MISSION GOES ON FROM: End of plan LOITER holds her at the "
        + "arrival (said); a section's end and a fuel stop stay the passage's holds (she waits for Continue), and under "
        + "way to the fuel stop the card promises no return; the way home's own end is home, and holds",
        () => !loiter16.fires && !loiter16.card && /PASSAGE ARRIVED at P2: all 3 sections sailed\. She holds there\./.test(loiter16.said)
              && hold16.state === "holding" && !hold16.fires && port16.state === "at_port" && !port16.fires && !toPort16 && home16,
        () => JSON.stringify({ loiter16, hold16, port16, toPort16, home16 }));
  const W16d = arrived(); W16d.api.set("runRoute", null);
  const d16 = { owned: W16d.api.sailOwnsHold(), fires: fires(W16d), card: W16d.api.rthPending() };
  check("16d. FROM A RELOADED TAB TOO (no route in memory): the arrival's record is no hold - the chain fires, the card says so",
        () => !d16.owned && d16.fires && d16.card, () => JSON.stringify(d16));
  // ── 16w. THE END WAIT (2026-12-13, the plan of 2026-12-12): the arrival is the passage's end and waits the plan's End wait
  // before the chain sends her home - said in its banner; a section's end, a fuel stop and the end of a Go-To given while she
  // sails are the passage's holds, and no wait is begun there (the record written only where every other term holds).
  // The wait itself, its clock and its fences are tests/end_wait.js's; this is the passage's own word on where it applies.
  const waitS = { end_wait_min: 10, server_t: 1000, boot_id: "b16w", run_seq: 5 };
  const W16w = arrived({}, waitS);
  const w16 = { said: W16w.banners[0] || "", first: fires(W16w), rec: W16w.mission.end_wait, saves: W16w.saves };
  W16w.S.server_t = 1599; const early16w = fires(W16w);
  W16w.S.server_t = 1600; const due16w = fires(W16w);
  const holdW = (k) => { const w = running({ S: endS(Object.assign({ wp_total: 4 }, waitS)) }); w.mission.passage.sent = k;
    w.api.passageTick(w.S); return { state: w.mission.passage.state, fires: fires(w), rec: w.mission.end_wait || null }; };
  const hold16w = holdW(0), port16w = holdW(1);
  const G16w = atGoToEnd(away({ unroutable: 1 }));
  Object.assign(G16w.S, endS(Object.assign({ behavior: "goto", wp_total: 1, status: G16w.S.status }, waitS)));
  const goto16w = { owned: G16w.api.sailOwnsHold(), fires: fires(G16w), rec: G16w.mission.end_wait || null };
  check("16w. THE ARRIVAL WAITS THE END WAIT, SAID - 'End of plan RTH sends her home from here after a 10 min wait.'; the "
        + "chain holds on her first holding frame there and records the wait (until = start + 10 min, on the console's clock), "
        + "and fires at its end; a section's end, a fuel stop and a Go-To given while she sails begin none",
        () => /PASSAGE ARRIVED at P2: all 3 sections sailed\. End of plan RTH sends her home from here after a 10 min wait\./.test(w16.said)
              && !w16.first && w16.rec && w16.rec.boot === "b16w" && w16.rec.run_seq === 5 && w16.rec.start === 1000
              && w16.rec.until === 1600 && !early16w && due16w
              && hold16w.state === "holding" && !hold16w.fires && !hold16w.rec
              && port16w.state === "at_port" && !port16w.fires && !port16w.rec
              && goto16w.owned && !goto16w.fires && !goto16w.rec,
        () => JSON.stringify({ w16, early16w, due16w, hold16w, port16w, goto16w }));
  const W16e = arrived({}, { status: { holding: true, fuel_l: 52 } });
  await W16e.api.doRTH({ chained: true });
  check("16e. A CHAINED RTH HOME ALONG THE PASSAGE THAT IS REFUSED - too little aboard for the first port with 20% - is "
        + "said and RECORDED (the cards stop promising a return); nothing sent",
        () => W16e.cmds.length === 0 && W16e.api.st().rthChainFailed && !W16e.api.rthPending()
              && /RTH refused: home is 60\.0 km away, along the passage - refuel first/.test(W16e.banners.join(" ")),
        () => JSON.stringify({ failed: W16e.api.st().rthChainFailed, banners: W16e.banners.slice(-2) }));
  // ── 16f. FROM THE ARRIVAL ONLY (the 2026-11-12 review). The far refusal is the net under every hold sailOwnsHold does not
  // know: a Go-To from a fuel stop or from a section's hold ends at a hold no passage record names (passageTick records a
  // leaving only from a section under way), and the chain fires there. With home past RTH_MAX_M (15 km in these worlds)
  // the first build sailed her home from the middle of the passage, the passage lost; it is REFUSED there, as before.
  const midway = (state, sent, at, o) => {
    const w = outbound(Object.assign({ nogoR: 1500, asv: north(at, 300), runRoute: [north(at, 300)], S: endS({ behavior: "goto", wp_total: 1 }) }, o || {}));
    Object.assign(w.mission.passage, { state, sent, sec: sent, end: { ...at }, route: [east(HERE, 5000), { ...at }] });
    return w;
  };
  const M16 = { port: midway("at_port", 1, P2), hold: midway("holding", 0, P1), last: midway("running", 2, P2) };
  Object.assign(M16.last.mission.passage, { end: { ...P3 }, route: [east(HERE, 50000), { ...P3 }] });   // the arrival's record, she not at it
  for (const w of Object.values(M16)) await w.api.doRTH({ chained: true });
  const op16 = midway("at_port", 1, P2); await op16.api.doRTH({});                 // the RTH button there: home along the passage
  const end16 = outbound({ nogoR: 1500, asv: { ...P3 }, S: endS() }); await end16.api.doRTH({ chained: true });   // at the arrival, not yet marked
  // arrived (done), then a Go-To to a berth 300 m off, End of plan RTH: the mission is over, so that plan's end goes home too
  const after16 = midway("done", 2, P3); await after16.api.doRTH({ chained: true });
  check("16f. FROM THE ARRIVAL ONLY: a chained RTH past RTH_MAX_M from a hold no record names - a Go-To's end from a fuel "
        + "stop, from a section's hold, or on the arrival's record with her not at its end - is REFUSED as before (nothing "
        + "sent, the passage kept, the chain's refusal recorded); the RTH button there still goes home along the passage, "
        + "and at the arrival's end, not yet marked done, the chain does - as at the end of a Go-To given after she arrived",
        () => Object.values(M16).every((w) => w.cmds.length === 0 && w.api.st().mission.passage.kind !== "rth"
                && w.api.st().rthChainFailed && /^RTH refused: home is/.test(w.banners[w.banners.length - 1] || ""))
              && op16.cmds.length === 1 && op16.cmds[0][0] === "/api/cmd/rth" && op16.api.st().mission.passage.kind === "rth"
              && end16.cmds.length === 1 && end16.api.st().mission.passage.kind === "rth" && !end16.api.st().rthChainFailed
              && after16.cmds.length === 1 && after16.api.st().mission.passage.kind === "rth" && !after16.api.st().rthChainFailed,
        () => JSON.stringify({ mid: Object.fromEntries(Object.entries(M16).map(([k, w]) => [k, [w.cmds.length, w.api.st().mission.passage.kind || "out",
                                 w.api.st().rthChainFailed]])), op: [op16.cmds.length, op16.api.st().mission.passage.kind], end: [end16.cmds.length, end16.api.st().mission.passage.kind] }));
  // ── 16g. THE THREE ANSWERS (the 2026-11-12 review). The chain fires in every tab: a VIEW-ONLY one plans nothing, sends
  // nothing and claims nothing (the supervising tab is sending her); a reply LOST is said as that - the console cannot tell
  // whether she took it - and not recorded as a refusal; a REFUSAL is said and recorded; a post never sent claims nothing.
  const lostAns = { ok: false, error: "no answer from the console after 15 s - it may or may not have been carried out", sent: true, refused: false };
  const V16 = arrived({ sup: false }), L16 = arrived({ post: lostAns });
  const R16 = arrived({ post: { ok: false, error: "ARM before commanding the boat", sent: true, refused: true } });
  const U16 = arrived({ post: { ok: false, error: "this tab is VIEW ONLY", sent: false, refused: false } });
  for (const w of [V16, L16, R16, U16]) await w.api.doRTH({ chained: true });
  const saidRefused = (w) => w.banners.some((t) => /RTH refused/.test(t));
  check("16g. THE THREE ANSWERS: in a VIEW-ONLY tab the chain plans nothing, sends nothing and claims nothing (the card still "
        + "promises the return); a reply LOST is said as NOT ACKNOWLEDGED, never as refused, and not recorded - and asked "
        + "again 15 s on (2026-11-16: it neither retried nor failed; 17y); a REFUSAL is said and recorded; a post never sent "
        + "claims nothing",
        () => V16.cmds.length === 0 && V16.planned.length === 0 && V16.waterAsked.length === 0 && !V16.api.st().rthChainFailed
              && V16.api.rthPending() && !saidRefused(V16) && V16.api.st().mission.passage.kind !== "rth"
              && L16.cmds.length === 1 && !L16.api.st().rthChainFailed && !saidRefused(L16) && (L16.later || []).length === 1
              && (R16.later || []).length === 0 && (U16.later || []).length === 0
              && /RTH NOT ACKNOWLEDGED: no answer from the console after 15 s.* - the way home along the passage, 60\.0 km\./.test(L16.banners.join("\n"))
              && L16.logs.some((l) => l[0] === "passage_rth" && l[1].why === "unanswered")
              && R16.api.st().rthChainFailed && /RTH refused: home is 60\.0 km away, and the first section .*RTH REFUSED: ARM before/.test(R16.banners.join("\n"))
              && !U16.api.st().rthChainFailed && !U16.banners.some((t) => /RTH refused|NOT ACKNOWLEDGED|did not take it|the way home along the passage, 60/.test(t)),
        () => JSON.stringify({ view: [V16.cmds.length, V16.planned.length, V16.api.st().rthChainFailed], lost: [L16.api.st().rthChainFailed, L16.banners.slice(-1)],
                               ref: R16.api.st().rthChainFailed, unsent: [U16.api.st().rthChainFailed, saidRefused(U16)] }));

  // ── 16h. WITHDRAWN, BUT NOT CALLED OFF (2026-11-16; the 2026-11-14 review's residual 4, against Andy's 2026-11-12 "all end
  // of mission should RTH unless over-ridden by user"). The chain's way home along the passage is fenced (rthFence) and
  // withdrawn while its first section is read and planned - and EVERY withdrawal was recorded as the chain's refusal: home
  // moved (the operator set a nearer port: the way home is to a new place, not called off) ended the end-of-mission
  // return for good, the card saying REFUSED, and so did an escape the guard commanded and she did not take. The low-fuel
  // monitor asks again in exactly those two (fuelTick; fuel_rth 8x). Now the chain does: its one-shot re-armed
  // RTH_BUSY_RETRY_MS on (rthChainRetry), said, and its own condition fires it again - for the home she has now; never off
  // the escape's own hold (CHAINABLE_BEHAVIORS), from the end of the plan she is next on. A Stop, End of plan switched
  // away - the operator's word - still end it.
  // (`chain16`: the chain's RTH asked of a world, and what it left; `wait16`: what happens in the retry's wait - `during` -
  // then the wait's end (its timer), and what THAT left; `fire16`: the world moved on by `before`, then the chain's own
  // condition asked as onState asks it, and the chain fired when it holds; `underWay`: the frames of a run she is commanded
  // on - a NEW motion, so the console's run_seq moves (measured: a Go-To given while one runs, the escape; 16j) - under
  // way, where the page's own rearmRthChain re-arms the chain, then holding at its end, a frame it reads too; `up`: the banner
  // standing in the one slot - the world's element, written by its showBanner and the page's own takeDownBanner / swapBanner)
  const up = (w) => { const b = w.dom["#encbanner"]; return b && b.style.display === "block" ? b.textContent : ""; };
  const chain16 = async (w, first) => {
    if (first) { first(w); await settle(); }
    w.api.set("rthChained", true);
    await w.api.doRTH({ chained: true });
    const st = w.api.st();
    return { w, sent: w.cmds.length, failed: !!st.rthChainFailed, chained: st.rthChained, later: (w.later || []).slice(), card: w.api.rthPending(),
             asked: (w.homeAsked || []).length, at: st.rthChainBusyAt,
             logged: w.logs.filter((l) => l[0] === "passage_rth" && l[1].state === "waiting").map((l) => l[1].by + (l[1].chained ? "" : " (not chained)")).join(","),
             by: (w.logs.filter((l) => l[0] === "plan_withdrawn").pop() || [0, {}])[1].by || null, said: w.banners[w.banners.length - 1] || "" };
  };
  const wait16 = (r, during, timers) => {
    const w = r.w, n0 = w.notes.length, c0 = w.cards || 0;
    if (during) during(w, w.api);
    // (a fault in the timer is DATA, said in the note's place, so the checks that follow still run and fail by name)
    try { (timers || r.later).forEach((t) => t.fn()); } catch (e) { w.notes.push("THE TIMER THREW: " + e.message); }
    const st = w.api.st();
    return { rearmed: st.rthChained === false, failed: !!st.rthChainFailed, note: w.notes.slice(n0).join(" | "), up: up(w), cards: (w.cards || 0) - c0,
             card: w.api.rthPending(), off: (w.logs.filter((l) => l[0] === "plan_withdrawn" && l[1].waiting).pop() || [0, {}])[1].by || null };
  };
  const fire16 = async (w, before) => {
    if (before) before(w, w.api);
    const fires = w.api.chainFires(w.S, w.S.status, false, w.api.st().rthChained);
    if (fires) { w.api.set("rthChained", true); await w.api.doRTH({ chained: true }); }
    return { fires, sent: w.cmds.length, failed: !!w.api.st().rthChainFailed, asked: (w.homeAsked || []).length, P: w.api.st().mission.passage,
             timers: (w.later || []).length, said: w.banners[w.banners.length - 1] || "" };
  };
  const underWay = (w, beh) => { w.S.behavior = beh; w.S.run_seq = (w.S.run_seq || 0) + 1; w.S.status.holding = false;
    w.api.rearmRthChain(w.S, w.S.status); w.S.status.holding = true; w.api.rearmRthChain(w.S, w.S.status); };
  // (an escape she TOOK - under way on it - and one the guard only ASKED: escapeGen moves at the ask, she holds as she was)
  const tookEscape = (w, api) => { api.setPlanIntent("escape", null, []); w.S.behavior = "escape"; w.S.status.holding = false; };
  const askedEscape = (w, api) => { api.setPlanIntent("escape", null, []); };
  const NEWHOME16 = east(HERE, 2000);
  const movedHome = (w) => { w.S.home = { ...NEWHOME16 }; };
  const UNLESS = ", unless she is stopped, held or commanded or End of plan is changed meanwhile";
  const WAIT16 = (by, tail) => new RegExp("^End of plan RTH WAITING: the way home was withdrawn \\(" + by + "\\) while it was being planned, and "
    + "nothing was sent\\. It is asked again in 15 s" + tail + "\\.$");
  const WAIT_HOME = WAIT16("home moved", " for the home she has now" + UNLESS);
  const WAIT_ESC = WAIT16("the guard's escape", ", once, if the guard has been quiet since and she still holds at the end of her plan" + UNLESS
    + "; from an escape's own hold she waits for your next command");
  const hm16 = await chain16(arrived({ duringCover: movedHome }));                // home moved while its chart was read
  const hm16w = wait16(hm16), hm16f = await fire16(hm16.w);
  const es16 = await chain16(arrived({ duringPlan: tookEscape }));                 // an escape she took, while its route planned
  const es16w = wait16(es16, (w) => { w.S.status.holding = true; });               // (she holds clear at the escape's point when the wait ends)
  const es16f = await fire16(es16.w);                                              // nothing chains off the escape's hold
  const es16g = await fire16(es16.w, (w) => { w.duringPlan = null; underWay(w, "goto"); });   // the plan she is next commanded on, flown to its end
  // (... and with the wait's timer NOT yet run: getting under way re-arms the chain by itself, and takes the wait with it -
  // its timer then does nothing, and leaves an ESCAPE's waiting banner up: its last clause is what is true of her now)
  const ex16 = await chain16(arrived({ duringPlan: tookEscape }));
  const ex16up = up(ex16.w);
  underWay(ex16.w, "goto");
  const ex16w = wait16(ex16), ex16g = await fire16(ex16.w, (w) => { w.duringPlan = null; });
  const nt16 = await chain16(arrived({ duringPlan: askedEscape }));                // an escape she never took, the guard quiet after it
  const nt16w = wait16(nt16), nt16f = await fire16(nt16.w, (w) => { w.duringPlan = null; });
  const st16 = await chain16(arrived({ duringCover: (w, api) => api.stop("STOP") }));
  const st16w = wait16(st16), st16f = await fire16(st16.w);
  const ep16 = await chain16(arrived({ duringCover: (w) => { w.S.completion = "loiter"; } }));
  const pw16 = await chain16(arrived({ duringCover: (w) => { w.S.run = "paused"; } }));       // a Pause from ANOTHER window, while it planned
  // (the operator's OWN RTH along the passage, withdrawn the same way: said withdrawn - the retry and its words are the chain's)
  const op16h = outbound({ duringCover: movedHome });
  await op16h.api.doRTH({});
  const h16 = {
    press: op16h.cmds.length === 0 && (op16h.later || []).length === 0 && !op16h.api.st().rthChainFailed
           && /^RTH withdrawn: home was moved while the way home was being routed\. Nothing was sent\.$/.test(op16h.banners[op16h.banners.length - 1] || ""),
    homeMoved: hm16.by === "home moved" && hm16.sent === 0 && !hm16.failed && hm16.chained === true && hm16.card
               && hm16.later.length === 1 && hm16.later[0].ms === 15000 && WAIT_HOME.test(hm16.said) && hm16.logged === "home moved",
    homeAgain: hm16w.rearmed && !hm16w.failed && hm16w.note === "" && hm16w.up === hm16.said && hm16w.cards === 0 && hm16f.fires && hm16f.sent === 1
               && !hm16f.failed && hm16f.P.kind === "rth" && distTo(hm16f.P.home, NEWHOME16) < 1,
    escape: es16.by === "the guard's escape" && es16.sent === 0 && !es16.failed && es16.chained === true && es16.later.length === 1 && !es16.card
            && WAIT_ESC.test(es16.said) && es16.logged === "the guard's escape",
    escapeHold: es16w.rearmed && !es16w.failed && es16w.note === "" && es16w.up === es16.said && !es16f.fires && es16f.sent === 0,
    escapeNext: es16g.fires && es16g.sent === 1 && !es16g.failed && es16g.P.kind === "rth"
                && ex16.chained === true && ex16up === ex16.said && ex16w.rearmed && ex16w.up === ex16.said && ex16w.note === "" && !ex16w.failed
                && ex16g.fires && ex16g.sent === 1,
    notTaken: nt16.by === "the guard's escape" && !nt16.failed && nt16.chained === true && nt16.later.length === 1 && nt16.card
              && nt16w.rearmed && !nt16w.failed && nt16w.note === "" && nt16f.fires && nt16f.sent === 1 && nt16f.P.kind === "rth",
    stop: st16.by === "STOP" && st16.sent === 0 && st16.failed && st16.later.length === 0 && !st16.card
          && /^RTH withdrawn: STOP was pressed while the way home was being routed\. Nothing was sent\.$/.test(st16.said)
          && st16.logged === "" && !st16w.rearmed && !st16f.fires && st16f.sent === 0,
    endPlan: ep16.by === "End of plan" && ep16.sent === 0 && ep16.failed && ep16.later.length === 0 && !ep16.card,
    pausedElsewhere: pw16.by === "her run stopped" && pw16.sent === 0 && pw16.failed && pw16.later.length === 0
                     && /^RTH withdrawn: her run was paused while the way home was being routed\. Nothing was sent\.$/.test(pw16.said),
  };
  check("16h. ⚠ WITHDRAWN, BUT NOT CALLED OFF: the chain's way home ALONG THE PASSAGE withdrawn because HOME MOVED or by the "
        + "GUARD'S ESCAPE is not the chain's refusal - nothing sent, the one-shot NOT re-armed at once, the card still "
        + "promising the return (not during an escape), said WAITING with when and on what it is asked again, re-armed 15 s "
        + "on with its banner left standing: for a moved home the chain fires and she is sent home along the passage to the "
        + "home she has now; from an escape she took nothing chains off its hold, and the plan she is next commanded on - "
        + "under way, then at its end - goes home (with the wait run or not: under way takes the wait, the escape's banner left); "
        + "an escape she never took, the guard quiet since, she is sent the same way. A STOP, End of plan switched to LOITER, "
        + "and her run PAUSED from another window still end it: recorded, not asked again; and the operator's own RTH withdrawn by "
        + "a moved home is said withdrawn, no retry armed",
        () => Object.values(h16).every(Boolean),
        () => JSON.stringify({ bad: Object.entries(h16).filter(([, v]) => !v).map(([k]) => k),
                               home: [hm16.by, hm16.sent, hm16.failed, hm16.later.map((t) => t.ms), hm16.card, hm16.said.slice(0, 110), [hm16w.rearmed, hm16f.fires, hm16f.sent]],
                               escape: [es16.by, es16.failed, es16.chained, es16.later.length, es16.card, [es16w.rearmed, es16f.fires], [es16g.fires, es16g.sent], [ex16w.rearmed, ex16w.up, ex16g.fires, ex16g.sent]],
                               notTaken: [nt16.by, nt16.failed, nt16.later.length, [nt16w.rearmed, nt16f.fires, nt16f.sent]],
                               stop: [st16.by, st16.failed, st16.later.length, st16.said.slice(0, 80)], endPlan: [ep16.by, ep16.failed, ep16.later.length],
                               pausedElsewhere: [pw16.by, pw16.failed, pw16.said.slice(0, 70)] }));

  // ── 16i. THE WAIT IS FENCED AS THE PLANNING IS, AND AFTER AN ESCAPE ONLY A QUIET GUARD, ONCE (the two 2026-11-16 reviews
  // of 16h). The withdrawn way home's fence ends with it and the next is taken when the chain fires again: for the 15 s
  // between nothing was asking. A new plan UPLOADED in the wait (staged while she holds: run, behavior and hold as they
  // were) was answered by an RTH sent over it; a PAUSE in the wait, then Start, by one the frame she resumed her hold -
  // the same press while it planned ends the chain. And an escape she did not take, re-armed blindly, planned a way home
  // on every lap of the guard's re-solve, over the in-extremis alarm. So the retry carries the chain's own fence through
  // the wait (rthChainRetry): the operator's word - from this window or, a Pause or Stop, from another - a new link, a
  // hold END it there, recorded and SAID IN THE BANNER SLOT where the waiting banner stood (a note instead when something
  // else has been raised since: the alarm stands); home moved again is asked for the newest home; after an escape it is
  // re-armed only with the guard CLEAR and not in extremis again since the wait began, and ONCE per run - a second escape
  // while the way home it was asked again for plans ends it. And the fence asks the operator's word FIRST: two things can
  // have happened by one ask, and home moved or the escape was named ahead of another command.
  const waitHome = () => chain16(arrived({ duringCover: movedHome }));
  const waitEsc = () => chain16(arrived({ duringPlan: askedEscape }));
  const LATER = (w, api) => api.set("guardEscapeAt", Date.now() + 60000);         // (the guard in extremis again after the wait began)
  const up16 = await waitHome(), up16w = wait16(up16, (w, api) => api.setPlanIntent("survey", null, [])), up16f = await fire16(up16.w);
  const pa16 = await waitHome(), pa16w = wait16(pa16, (w, api) => api.stop("PAUSE")), pa16f = await fire16(pa16.w);   // (then Start: she holds as she was)
  const po16 = await waitHome(), po16w = wait16(po16, (w) => { w.S.run = "paused"; }), po16f = await fire16(po16.w, (w) => { w.S.run = "running"; });
  const sw16 = await waitHome(), sw16w = wait16(sw16, (w) => { w.S.completion = "loiter"; }), sw16f = await fire16(sw16.w, (w) => { w.S.completion = "rth"; });
  const lk16 = await waitHome(), lk16w = wait16(lk16, (w) => { w.S.boot_id = "b2"; });
  const hd16 = await waitHome(), hd16w = wait16(hd16, (w) => { w.S.behavior = "hold"; });
  const AGAIN16 = east(HERE, 2500);
  const mv16 = await waitHome(), mv16w = wait16(mv16, (w) => { w.S.home = { ...AGAIN16 }; }), mv16f = await fire16(mv16.w, (w) => { w.duringCover = null; });
  // a tab that no longer supervises when the wait ends: its banner down, nothing said - and a word in the wait kept, recorded
  // without a sentence (should the post come back to it)
  const vo16 = await waitHome(), vo16w = wait16(vo16, (w) => { w.sup = false; }), vo16f = await fire16(vo16.w);
  const vw16 = await waitHome(), vw16w = wait16(vw16, (w, api) => { api.setPlanIntent("survey", null, []); w.sup = false; });
  // the end said over something raised since (the guard's alarm): a note, and the alarm stands
  const ALARM16 = "⚠⚠ IN EXTREMIS and BOXED IN — every heading enters a keep-out within 30 s. The console cannot find a way out; TAKE MANUAL CONTROL.";
  const al16 = await waitEsc(), al16w = wait16(al16, (w, api) => { api.set("guardLevel", "helm"); w.dom["#encbanner"].textContent = ALARM16; });
  const nq16 = await waitEsc(), nq16w = wait16(nq16, LATER), nq16f = await fire16(nq16.w, (w) => { w.duringPlan = null; });
  const bx16 = await waitEsc(), bx16w = wait16(bx16, (w, api) => api.set("guardLevel", "helm"));     // (boxed in at the wait's end: the level)
  const bl16 = await waitEsc(), bl16w = wait16(bl16, (w, api) => api.set("guardLevel", "blind"));    // (it cannot see: not clear either)
  const eq16 = await waitEsc(), eq16w = wait16(eq16, (w, api) => api.set("guardEscapeAt", eq16.at));  // (the escape that withdrew it, at the wait's own start)
  const eb16 = await waitEsc(), eb16w = wait16(eb16, (w, api) => { api.set("guardEscapeAt", eb16.at); api.set("guardLevel", "helm"); });   // (... and not clear: the level's words)
  // ONCE PER RUN: quiet at the wait's end, she is asked again - and the guard commands another escape while THAT plans
  // (`lap16`: a world taken that far - run 7 of link b1 - the chain ended at the second escape)
  const lap16 = async () => { const w = arrived({ duringPlan: askedEscape }); w.S.run_seq = 7; w.S.boot_id = "b1";
    const r = await chain16(w), ww = wait16(r), f = await fire16(w); return { w, r, ww, f }; };
  const lp16 = await lap16(), lp16w = lp16.ww, lp16f = lp16.f;
  const lp16log = (lp16.w.logs.filter((l) => l[0] === "plan_withdrawn").pop() || [0, {}])[1].by;
  // ... and a NEW end asks again: she has been under way on a new run since (the mark is dropped where the chain is
  // re-armed - and NOT by the routed re-approach to this hold, the same run carrying on: 16j); her next run's end with no
  // frame under way between (run_seq); the same run number on a new link (boot_id)
  const again16i = (w, api) => { api.set("rthChained", false); api.set("rthChainFailed", false); };
  const lu16 = await lap16(), lu16n = await fire16(lu16.w, (w) => { underWay(w, "goto"); });
  const ls16 = await lap16(), ls16n = await fire16(ls16.w, (w, api) => { w.S.run_seq = 8; again16i(w, api); });
  const lb16 = await lap16(), lb16n = await fire16(lb16.w, (w, api) => { w.S.boot_id = "b2"; again16i(w, api); });
  // an escape commanded IN a moved home's wait: not taken (the guard is not quiet), and taken (she is on its hold - the
  // one-shot handed back whatever the guard reads there, since nothing chains off that hold)
  const he16 = await waitHome(), he16w = wait16(he16, (w, api) => { askedEscape(w, api); LATER(w, api); });
  const ht16 = await waitHome(), ht16w = wait16(ht16, (w, api) => { tookEscape(w, api); w.S.status.holding = true; LATER(w, api); api.set("guardLevel", "helm"); });
  const ht16f = await fire16(ht16.w);
  // a run commanded in the wait takes it: the timer then only takes the waiting banner down
  const sr16 = await waitHome();
  underWay(sr16.w, "goto");
  const sr16w = wait16(sr16);
  // a LATER wait is the wait now (home moved again while the way home it was asked again for... was asked early): the first
  // timer leaves that one's banner and its one-shot alone, and the second re-arms
  const tw16 = await waitHome();
  await new Promise((r) => setTimeout(r, 5));                 // (the second wait's stamp is its own: a later millisecond)
  tw16.w.duringCover = (w) => { w.S.home = { ...AGAIN16 }; };
  await tw16.w.api.doRTH({ chained: true });
  const tw16said = tw16.w.banners[tw16.w.banners.length - 1] || "", tw16timers = (tw16.w.later || []).slice();
  const tw16a = wait16(tw16, null, tw16timers.slice(0, 1)), tw16b = wait16(tw16, null, tw16timers.slice(1));
  // the monitor's own waiting banner is not the chain's to replace: the end goes to a note
  const LOWFUEL16 = "Low-fuel RTH WAITING: home is 60.0 km away, and a passage is being planned on the Passage tab - the way home is planned as a passage, one at a time; it is asked again in 15 s.";
  const lf16 = await waitHome(), lf16w = wait16(lf16, (w, api) => { api.setPlanIntent("survey", null, []); w.dom["#encbanner"].textContent = LOWFUEL16; });
  // two things by ONE ask of the fence
  const pc16 = await chain16(arrived({ duringCover: (w, api) => { movedHome(w); api.setPlanIntent("survey", null, []); } }));
  const pe16 = await chain16(arrived({ duringCover: (w) => { movedHome(w); w.S.completion = "loiter"; } }));
  const pu16 = await chain16(arrived({ duringCover: (w, api) => { askedEscape(w, api); api.setPlanIntent("survey", null, []); } }));
  const pg16 = await chain16(arrived({ duringCover: (w, api) => { api.setPlanIntent("goto", null, []); askedEscape(w, api); } }));   // a Go-To, then the escape
  const pl16 = await chain16(arrived({ duringCover: (w, api) => { askedEscape(w, api); w.S.completion = "loiter"; } }));
  const px16 = await chain16(arrived({ duringCover: (w, api) => { movedHome(w); tookEscape(w, api); } }));
  const pr16 = await chain16(arrived({ duringCover: (w, api) => { w.S.run = "paused"; api.setPlanIntent("survey", null, []); } }));   // her run paused, and an Upload
  // THE ONE SLOT (the page's own swapBanner): said in place of the banner named only while that banner stands
  const slot16 = (() => { const w = world(), R = w.api.RTH_WAITING_RE, W0 = "End of plan RTH WAITING: x";
    w.api.showBanner(W0); const a = [w.api.swapBanner(R, "y"), up(w)];
    w.api.showBanner(W0); w.api.takeDownBanner(R); const b = [w.api.swapBanner(R, "y"), up(w)];
    w.api.showBanner("ALARM"); const c = [w.api.swapBanner(R, "y"), up(w)];
    return JSON.stringify([a, b, c]); })();
  const NOT_AGAIN = (why) => "End of plan RTH is not asked again: " + why;
  const WORD = (say) => NOT_AGAIN(say + " while it waited to be asked again. Nothing was sent.");
  const GUARD = (say) => NOT_AGAIN(say + ". Nothing was sent - command her when it is safe.");
  const EXTREMIS = GUARD("the guard was in extremis again while it waited");
  const ended = (x, by, text) => !x.rearmed && x.failed && x.off === by && x.up === text && x.note === "" && !x.card && x.cards === 1;
  // (how the page writes what the wait reads: guardEscapeAt once, where the helm rung acts and BEFORE it finds her boxed in
  // or commands the escape; guardLevel from the ladder's own answer)
  const iAt = H.indexOf("guardEscapeAt = Date.now();"), iEsc = H.indexOf("const esc = escapeCourse("), iBox = H.indexOf("IN EXTREMIS and BOXED IN"),
        iSet = H.indexOf('setPlanIntent("escape", null, runRoute);');
  const i16 = {
    upload: ended(up16w, "another command", WORD("this console commanded her elsewhere (survey)")) && !up16f.fires && up16f.sent === 0,
    pauseStart: ended(pa16w, "PAUSE", WORD("PAUSE was pressed")) && !pa16f.fires && pa16f.sent === 0,
    pauseElsewhere: ended(po16w, "her run stopped", WORD("her run was paused")) && !po16f.fires && po16f.sent === 0,
    endPlan: ended(sw16w, "End of plan", WORD("End of plan was changed to LOITER")) && !sw16f.fires && sw16f.sent === 0,
    link: ended(lk16w, "a new link", WORD("a new link came up (a Spawn, a vessel or port switch, a reconnect)")),
    hold: ended(hd16w, "a hold", WORD("she was put on station-keeping")),
    movedAgain: mv16w.rearmed && !mv16w.failed && mv16w.note === "" && mv16w.up === mv16.said && mv16f.fires && mv16f.sent === 1 && distTo(mv16f.P.home, AGAIN16) < 1,
    viewOnly: vo16w.rearmed && !vo16w.failed && vo16w.note === "" && vo16w.up === "" && vo16w.cards === 0 && vo16f.fires && vo16f.sent === 0 && !vo16f.failed
              && !vw16w.rearmed && vw16w.failed && vw16w.note === "" && vw16w.up === "" && vw16w.off === null && vw16w.cards === 0,
    overAlarm: !al16w.rearmed && al16w.failed && al16w.up === ALARM16 && al16w.note === GUARD("after its escape the guard reads HELM, not clear") && al16w.cards === 1,
    notQuiet: ended(nq16w, "the guard not quiet", EXTREMIS) && !nq16f.fires && nq16f.sent === 0,
    notClear: ended(bx16w, "the guard not quiet", GUARD("after its escape the guard reads HELM, not clear"))
              && ended(bl16w, "the guard not quiet", GUARD("after its escape the guard reads BLIND, not clear")),
    atTheStart: eq16w.rearmed && !eq16w.failed && eq16w.note === "" && eq16.at > 0
                && ended(eb16w, "the guard not quiet", GUARD("after its escape the guard reads HELM, not clear")),
    oncePerRun: lp16w.rearmed && lp16f.fires && lp16f.sent === 0 && lp16f.failed && lp16f.timers === 1 && lp16log === "a second escape"
                && lp16f.said === "End of plan RTH withdrawn: the guard commanded an escape again while the way home was being planned. It has waited "
                                  + "once on the guard since she held here, and is not asked again. Nothing was sent - command her when it is safe."
                && [lu16n, ls16n, lb16n].every((x) => x.fires && x.sent === 0 && !x.failed && x.timers === 2 && WAIT_ESC.test(x.said)),
    escapeInWait: ended(he16w, "the guard not quiet", EXTREMIS),
    tookInWait: ht16w.rearmed && !ht16w.failed && ht16w.note === "" && !ht16f.fires && ht16f.sent === 0,
    runTookIt: sr16w.rearmed && !sr16w.failed && sr16w.up === "" && sr16w.note === "" && sr16w.off === null,
    laterWait: tw16timers.length === 2 && WAIT_HOME.test(tw16said) && !tw16a.rearmed && !tw16a.failed && tw16a.up === tw16said && tw16a.note === ""
               && tw16b.rearmed && !tw16b.failed && tw16b.up === tw16said,
    notTheMonitors: !lf16w.rearmed && lf16w.failed && lf16w.up === LOWFUEL16
                    && lf16w.note === WORD("this console commanded her elsewhere (survey)"),
    both: pc16.by === "another command" && pc16.failed && pc16.later.length === 0 && pc16.sent === 0
          && pe16.by === "End of plan" && pe16.failed && pe16.later.length === 0 && pe16.sent === 0
          && pu16.by === "another command" && pu16.failed && pu16.later.length === 0
          // (the Go-To is named, not the escape drawn after it - cmdKind, the third review of 2026-11-16: it was "a new plan")
          && pg16.by === "another command" && pg16.failed && /this console commanded her elsewhere \(goto\) while/.test(pg16.said)
          && pl16.by === "End of plan" && pl16.failed && pl16.later.length === 0
          && px16.by === "the guard's escape" && !px16.failed && px16.later.length === 1 && WAIT_ESC.test(px16.said)
          && pr16.by === "her run stopped" && pr16.failed && pr16.later.length === 0,
    slot: slot16 === JSON.stringify([[true, "y"], [false, ""], [false, "ALARM"]]),
    wiring: iAt > 0 && iAt < iEsc && iEsc < iBox && iBox < iSet && H.split("guardEscapeAt = ").length === 3 && /\n\s*guardLevel = a\.level;/.test(H),
  };
  check("16i. ⚠ THE WAIT IS FENCED AS THE PLANNING IS: in the 15 s before the chain is asked again a plan UPLOADED, a PAUSE (then "
        + "Start) from this window or another, End of plan switched away (then back), a new link, a hold each END it - recorded, "
        + "the card no longer promising, nothing fired or sent, and SAID in the banner slot in place of the waiting banner (a "
        + "note, the alarm left standing, when something was raised since); home moved AGAIN is asked for the newest home; a "
        + "run commanded takes the wait and its banner; a tab that no longer supervises takes its banner down and claims "
        + "nothing. AFTER AN ESCAPE, ONLY A QUIET GUARD, ONCE: in extremis again since the wait began, or reading HELM or "
        + "BLIND at its end, ends it (the escape that withdrew it, at the wait's start, does not); quiet, she is asked again "
        + "- and when the guard commands another while THAT plans it ends there, said, until her next run's end; an escape "
        + "taken in a moved home's wait hands the one-shot back and nothing fires off its hold. And BY ONE ASK of the fence "
        + "the operator's word is named first: home moved with an Upload or with End of plan switched away, an escape with "
        + "an Upload, a Go-To or End of plan, ends it (the command named, never the escape); home moved with an escape is "
        + "the escape's. And the page writes guardEscapeAt once, before it finds her boxed in or commands the escape",
        () => Object.values(i16).every(Boolean),
        () => JSON.stringify({ bad: Object.entries(i16).filter(([, v]) => !v).map(([k]) => k),
                               upload: [up16w.failed, up16w.off, up16w.up.slice(0, 120), up16w.note, up16w.cards, up16f.fires], pause: [pa16w.off, pa16f.fires, po16w.off, po16w.up.slice(-80), po16f.fires],
                               endPlan: [sw16w.off, sw16f.fires], link: lk16w.off, hold: hd16w.off, movedAgain: [mv16w.rearmed, mv16f.fires, mv16f.sent],
                               viewOnly: [vo16w.rearmed, vo16w.up, vo16f.fires, vo16f.sent, vw16w.failed, vw16w.note], overAlarm: [al16w.failed, al16w.up.slice(0, 30), al16w.note.slice(-70)],
                               notQuiet: [nq16w.failed, nq16w.off, nq16w.up.slice(-90)], notClear: [bx16w.up.slice(-70), bl16w.up.slice(-70)], atTheStart: [eq16w.rearmed, eq16.at > 0],
                               once: [lp16w.rearmed, lp16f.fires, lp16f.sent, lp16f.failed, lp16f.timers, lp16log, [lu16n, ls16n, lb16n].map((x) => [x.fires, x.failed, x.timers])],
                               inWait: [he16w.off, ht16w.rearmed, ht16f.fires], runTookIt: [sr16w.rearmed, sr16w.up],
                               laterWait: [tw16timers.length, tw16a.rearmed, tw16a.up === tw16said, tw16b.rearmed], notTheMonitors: [lf16w.failed, lf16w.up.slice(0, 22), lf16w.note.slice(0, 50)],
                               both: [pc16.by, pe16.by, pu16.by, pg16.by, pg16.said.slice(0, 80), pl16.by, px16.by, px16.failed, pr16.by], slot: slot16, wiring: [iAt > 0, iAt < iEsc, iEsc < iBox, iBox < iSet] }));

  // ── 16j. THE GUARD'S OWN RE-APPROACH IS NOT A COMMANDED RUN, AND IT RUNS WHILE THE WAY HOME PLANS (2026-11-16; found by the
  // reviews of 16h-16i, pre-existing). The console's routed re-approach (reapproachIfSetOff -> Engine.reapproach: she was
  // set beyond the water certified clear round her hold, and is routed back) puts her under way for the leg back with her
  // run, her behavior and her run_seq as they were - measured on a throwaway console, and no field names the leg - and
  // rearmRthChain read every such frame as a commanded run: a chain RECORDED at that end (withdrawn by an Upload while its
  // way home planned, ended by one in its wait, refused, ended at a second escape) was cleared, and fired again when she
  // was back on station - an RTH sent over the plan the operator had uploaded; and a wait still standing was taken, the
  // chain firing on her return with no fence asked. Now under way re-arms only on a motion other than the one she was
  // last seen holding on. And the re-approach stood down while rthPending(): through the minutes a far way home plans,
  // and each 15 s wait, she sat set off her station, beyond the certified water, with the way off. It runs now, moving
  // neither fence (the guard's own upkeep counts no command) nor the chain; and a view-only tab sends none.
  // (`j16`: arrived at the end of run 4 of link b1, the chart model up, a frame of her hold read as onState reads it;
  // `setOff`: 45 m off, beyond the 30 m certified round her hold - the vessel takes the way off and asks for a route;
  // `leg`: the frames as the console sends them - her hold, the re-approach under way on the run she held on, her hold
  // again; `back`: set off, the page's own reapproachIfSetOff asked - what it posted, and what it said; `rth`: RTHs posted)
  const j16 = (o, so) => { const w = arrived(Object.assign({ nogo: { ready: true } }, o || {}), so); w.S.run_seq = 4; w.S.boot_id = "b1";
    w.api.rearmRthChain(w.S, w.S.status); return w; };
  const setOff = (w) => Object.assign(w.S.status, { holding: true, hold_wants_route: true, hold: { ...P3 }, off_station_m: 45, hold_clear_m: 30 });
  const leg = (w) => { w.S.status.holding = true; w.api.rearmRthChain(w.S, w.S.status);
    Object.assign(w.S.status, { holding: false, hold_wants_route: false }); w.api.rearmRthChain(w.S, w.S.status); w.api.rearmRthChain(w.S, w.S.status);
    Object.assign(w.S.status, { holding: true, off_station_m: 1 }); w.api.rearmRthChain(w.S, w.S.status); };
  const back = async (w) => { const n = w.cmds.length, said = w.notes.length + w.banners.length, g0 = w.api.st().cmdGen; setOff(w);
    await w.api.reapproachIfSetOff(w.S, w.S.status);
    return { sent: w.cmds.slice(n).map((c) => c[0]).join(","), said: w.notes.length + w.banners.length - said, moved: w.api.st().cmdGen - g0,
             who: w.cmds.slice(n).filter((c) => c[0] === "/api/cmd/reapproach").map((c) => c[2]) }; };   // (16j2)
  const rth = (w) => w.cmds.filter((c) => c[0] === "/api/cmd/rth").length;
  const upload = (w, api) => api.setPlanIntent("survey", null, []);
  // the chain RECORDED at her end, then she is set off and routed back onto station
  const rA = await chain16(j16({ duringCover: upload }));                                     // an Upload while its way home planned
  rA.w.duringCover = null;
  const rAb = await back(rA.w); leg(rA.w); const rAst = rA.w.api.st(), rAf = await fire16(rA.w);
  const rB = await chain16(j16({ duringCover: movedHome })), rBw = wait16(rB, upload);        // ... ended by an Upload in its wait
  rB.w.duringCover = null;
  const rBb = await back(rB.w); leg(rB.w); const rBf = await fire16(rB.w);
  const rC = await chain16(j16({ post: { ok: false, error: "ARM before commanding the boat", sent: true, refused: true } }));   // refused
  rC.w.post = null;
  const rCn = rth(rC.w), rCb = await back(rC.w); leg(rC.w); const rCf = await fire16(rC.w);
  const rD = await lap16(); leg(rD.w); const rDf = await fire16(rD.w, (w) => { w.duringPlan = null; });   // ended at a second escape
  // the WAIT, not taken by the re-approach: back on station inside the 15 s, the fence is still asked at its end
  const wA = await chain16(j16({ duringCover: movedHome })); wA.w.duringCover = null;
  const wAb = await back(wA.w); leg(wA.w);
  const wAearly = await fire16(wA.w), wAw = wait16(wA, upload);                              // (an Upload in the wait)
  const wB = await chain16(j16({ duringCover: movedHome })); wB.w.duringCover = null;
  const wBb = await back(wB.w); leg(wB.w); const wBw = wait16(wB), wBf = await fire16(wB.w);  // (nothing in the wait)
  // routed back WHILE the way home plans: one return sent when it is ready
  const pH = await chain16(j16({ duringCover: (w) => { w.backed = back(w); } }));
  const pHb = await pH.w.backed; leg(pH.w); const pHf = await fire16(pH.w);
  // a view-only tab routes nothing and says nothing; the supervising one does (End of plan LOITER: no chain at all)
  const vL = j16({ sup: false }, { completion: "loiter" }), sL = j16({}, { completion: "loiter" });
  const vLb = await back(vL), sLb = await back(sL);
  // KEPT: a run commanded over a recorded chain, and the guard's escape - each a new motion - re-arm it, and take its wait
  const kN = await chain16(j16({ duringCover: upload })); kN.w.duringCover = null;
  underWay(kN.w, "goto"); const kNf = await fire16(kN.w);
  const escUnder = (w) => { tookEscape(w, w.api); w.S.run_seq += 1; w.api.rearmRthChain(w.S, w.S.status); return w.api.st(); };
  const kE = await chain16(j16({ duringCover: upload })); kE.w.duringCover = null;
  const kEst = escUnder(kE.w); kE.w.S.status.holding = true; kE.w.api.rearmRthChain(kE.w.S, kE.w.S.status); const kEf = await fire16(kE.w);
  const kW = await chain16(j16({ duringCover: movedHome })); kW.w.duringCover = null;
  const kWst = escUnder(kW.w);
  const j16r = {
    recordedUpload: rA.failed && rA.by === "another command" && rAb.sent === "/api/cmd/reapproach" && rAst.rthChainFailed && rAst.rthChained
                    && !rAf.fires && rth(rA.w) === 0 && !rA.w.api.rthPending(),
    recordedInWait: !rBw.rearmed && rBw.failed && rBw.off === "another command" && rBb.sent === "/api/cmd/reapproach" && !rBf.fires && rth(rB.w) === 0,
    recordedRefused: rC.failed && rCn === 1 && rCb.sent === "/api/cmd/reapproach" && !rCf.fires && rth(rC.w) === 1,
    secondEscape: rD.f.failed && !rDf.fires && rD.w.api.st().rthChainFailed,
    waitStands: wAb.sent === "/api/cmd/reapproach" && !wAearly.fires && rth(wA.w) === 0 && !wAw.rearmed && wAw.failed && wAw.off === "another command",
    waitAsked: wBb.sent === "/api/cmd/reapproach" && wBw.rearmed && !wBw.failed && wBf.fires && rth(wB.w) === 1 && distTo(wBf.P.home, NEWHOME16) < 1,
    whilePlanning: pHb.sent === "/api/cmd/reapproach" && pH.w.cmds.map((c) => c[0]).join(",") === "/api/cmd/reapproach,/api/cmd/rth"
                   && !pH.failed && pH.by === null && pH.chained === true && !pHf.fires && rth(pH.w) === 1,
    ownUpkeep: [rAb, rBb, rCb, wAb, wBb, pHb, sLb].every((b) => b.moved === 0),
    viewOnly: vLb.sent === "" && vLb.said === 0 && sLb.sent === "/api/cmd/reapproach",
    newRun: kNf.fires && !kNf.failed && rth(kN.w) === 1,
    escape: kEst.rthChained === false && !kEst.rthChainFailed && !kEf.fires && rth(kE.w) === 0 && kW.at > 0 && kWst.rthChainBusyAt === 0,
  };
  check("16j. ⚠ THE GUARD'S OWN RE-APPROACH IS NOT A COMMANDED RUN: a chain RECORDED at her end - withdrawn by an Upload while "
        + "its way home planned, ended by an Upload in its wait, refused, ended at a second escape - stays recorded when she is "
        + "set off station and routed back (under way on the run she held on): it does not fire on her return, nothing sent; a "
        + "WAIT still standing is not taken by it - back on station before the 15 s are up nothing fires, and the wait's own "
        + "fence ends it on an Upload, or asks it again and sends her home; and she IS routed back while her far way home "
        + "plans (it was stood down for minutes, set off with the way off) - the re-approach moving no fence, the way home "
        + "sent once. A view-only tab routes nothing. KEPT: a run commanded over the recorded chain, and the guard's escape - "
        + "each a new motion - re-arm it and take its wait",
        () => Object.values(j16r).every(Boolean),
        () => JSON.stringify({ bad: Object.entries(j16r).filter(([, v]) => !v).map(([k]) => k),
                               upload: [rA.failed, rA.by, rAb, rAst.rthChainFailed, rAf.fires, rth(rA.w)], inWait: [rBw.rearmed, rBw.off, rBb.sent, rBf.fires],
                               refused: [rC.failed, rCn, rCb.sent, rCf.fires, rth(rC.w)], second: [rD.f.failed, rDf.fires],
                               waitStands: [wAb.sent, wAearly.fires, wAw.rearmed, wAw.off], waitAsked: [wBb.sent, wBw.rearmed, wBf.fires, rth(wB.w)],
                               planning: [pHb, pH.w.cmds.map((c) => c[0]), pH.failed, pH.by, pHf.fires], viewOnly: [vLb, sLb.sent],
                               newRun: [kNf.fires, kNf.failed, rth(kN.w)], escape: [kEst.rthChained, kEst.rthChainFailed, kEf.fires, kW.at, kWst.rthChainBusyAt] }));

  // 16j2. WHO GAVE IT (2026-12-13, the plan of 2026-12-12): the routed re-approach is the console's own upkeep of her hold -
  // "hold" - and its reason says how far she was set off; every one sent here says so, the one sent while her way home
  // planned included.
  const reWho = [rAb, rBb, rCb, wAb, wBb, pHb, sLb].flatMap((b) => b.who || []);
  check("16j2. ... and every re-approach says the console gave it as the upkeep of her hold, and how far she was set off",
        () => reWho.length === 7 && reWho.every((x) => x && x.src === "hold" && x.why === "set 45 m off station: routed back to her hold point")
              && (vLb.who || []).length === 0,
        () => JSON.stringify(reWho));

  // ── 16k. THE RE-APPROACH NEVER OVER A COMMAND IN FLIGHT (the adversarial review of 16j, the same day). With the stand-down
  // gone a re-approach can meet the chained RTH. Measured on a throwaway console, its link's upload slowed as a real one's
  // is: a re-approach that reached the console while the RTH held it ran AFTER it, the leg back over the way home (the far
  // return lost); and the review's replay of this suite's world, the re-approach's reply released after the RTH's, drew
  // the leg back over the passage home, which passageTick then broke off. Three answers: not sent while a route command
  // is between send and reply; the run it was planned on rides it (run_seq - the console refuses it once she is on
  // another: tests/run_link_control.py 15i-15k, escape_chain.py 12); and its reply draws nothing once another plan's
  // picture is up, or she is on another run by the frame or by the reply's own state. KEPT: its reply with nothing
  // between draws the leg back, as before.
  // (`k16`: her hold at the end of run 4 of link b1, End of plan LOITER - no chain - and the re-approach's answer held by
  // the world until `late` releases it: `between` runs while it is held)
  const k16 = (o) => j16(o, { completion: "loiter" });
  const kA = k16(); await back(kA); const kAbody = (kA.cmds[kA.cmds.length - 1] || [])[1] || {};
  const kB = k16(); kB.api.set("routeCmdsInFlight", 1); const kBb = await back(kB);
  kB.api.set("routeCmdsInFlight", 0); const kBb2 = await back(kB);
  const late = async (between, reply) => {
    const w = k16({ defer: (p) => p === "/api/cmd/reapproach" }); setOff(w);
    const before = w.api.st().runRoute, rthRoute = [{ ...P0 }];
    const p = w.api.reapproachIfSetOff(w.S, w.S.status); await settle();
    if (between) between(w, rthRoute);
    w.release(reply || { ok: true, state: { status: {}, boot_id: "b1", run_seq: 4 } }); await p;
    const st = w.api.st();
    return { sent: w.cmds.map((c) => c[0]).join(","), kind: st.planIntent && st.planIntent.kind,
             drew: st.runRoute === rthRoute ? "the RTH's" : st.runRoute === before ? "as it was" : "the leg back" };
  };
  const kRth = await late((w, r) => { w.api.setPlanIntent("rth", null, r); w.api.set("runRoute", r); });   // the RTH answered first
  const kFrame = await late((w) => { w.S.run_seq = 5; });                                                   // a frame on another run
  const kReply = await late(null, { ok: true, state: { status: {}, boot_id: "b1", run_seq: 5 } });         // her state as it answered
  const kCtl = await late(null);                                                                            // nothing between
  const k16r = {
    runSeq: kAbody.run_seq === 4 && kA.cmds.some((c) => c[0] === "/api/cmd/reapproach"),
    inFlight: kBb.sent === "" && kBb.said === 0 && kBb2.sent === "/api/cmd/reapproach",
    laterPicture: kRth.sent === "/api/cmd/reapproach" && kRth.drew === "the RTH's" && kRth.kind === "rth",
    frameMoved: kFrame.drew === "as it was", replyMoved: kReply.drew === "as it was",
    control: kCtl.drew === "the leg back",
  };
  check("16k. ⚠ THE RE-APPROACH NEVER OVER A COMMAND IN FLIGHT: it carries the run it was planned on; it is not sent while a "
        + "route command is between send and reply, and is once that is answered; and an answer that comes after another "
        + "plan's picture is up - the RTH's - or with her on another run, by the frame or by its own state, draws nothing over "
        + "it. KEPT: an answer with nothing between draws the leg back",
        () => Object.values(k16r).every(Boolean),
        () => JSON.stringify({ bad: Object.entries(k16r).filter(([, v]) => !v).map(([k]) => k), body: kAbody.run_seq,
                               inFlight: [kBb, kBb2], rth: kRth, frame: kFrame, reply: kReply, control: kCtl }));

  // ── 16s. THE BOXED RETURN, FENCED (2026-11-16; the 813932e reviews' residual (a), pre-existing). Home within RTH_MAX_M the
  // chain's RTH and the button's are planned through planInsideChart and posted - and between the two nothing asked whether
  // the press still stood: they were POSTED after the guard's in-extremis escape began while they planned, after home
  // moved, after End of plan was switched away, after a Go-To was commanded. The far return's fence (rthFence) is taken
  // at the boxed press now and asked before the post, with the far returns' outcomes: for the chain asked again after
  // home moved and the guard's escape (rthChainAgain - and so its wait, fenced, and its once per run after an escape),
  // recorded after the operator's word; for the button said withdrawn. The arrival at P3 with home 30 km off (16b's world).
  // (command_result 54f-54h drive the same through the page's own planInsideChart.)
  const BOXHOME = east(HERE, 30000), BOXNEW = east(HERE, 32000);
  const boxed = (o) => arrived(o, { home: { ...BOXHOME } });
  const jEs = await chain16(boxed({ duringPlan: askedEscape })), jEsW = wait16(jEs), jEsF = await fire16(jEs.w, (w) => { w.duringPlan = null; });
  const jTk = await chain16(boxed({ duringPlan: tookEscape })), jTkW = wait16(jTk, (w) => { w.S.status.holding = true; }), jTkF = await fire16(jTk.w);
  const jHm = await chain16(boxed({ duringPlan: (w) => { w.S.home = { ...BOXNEW }; } })), jHmW = wait16(jHm), jHmF = await fire16(jHm.w, (w) => { w.duringPlan = null; });
  const jRd = await chain16(boxed({ duringCover: (w) => { w.S.home = { ...BOXNEW }; } }));     // (at doRTH's own chart read: before any search)
  const jGo = await chain16(boxed({ duringPlan: (w, api) => api.setPlanIntent("goto", null, []) }));
  const jLo = await chain16(boxed({ duringPlan: (w) => { w.S.completion = "loiter"; } }));
  const jPw = await chain16(boxed({ duringPlan: (w) => { w.S.run = "paused"; } }));
  const jOk = await chain16(boxed());
  const jBt = boxed({ duringPlan: tookEscape }); await jBt.api.doRTH({});
  const jBo = boxed(); await jBo.api.doRTH({});
  const last = (w) => w.banners[w.banners.length - 1] || "";
  const s16 = {
    asked: jEs.by === "the guard's escape" && jEs.sent === 0 && !jEs.failed && jEs.later.length === 1 && WAIT_ESC.test(jEs.said)
           && jEsW.rearmed && jEsF.fires && jEsF.sent === 1 && distTo(jEs.w.cmds[0][1].route.slice(-1)[0], BOXHOME) < 1,
    taken: jTk.by === "the guard's escape" && jTk.sent === 0 && !jTk.failed && jTk.later.length === 1 && jTkW.rearmed && !jTkF.fires && jTkF.sent === 0,
    home: jHm.by === "home moved" && jHm.sent === 0 && !jHm.failed && WAIT_HOME.test(jHm.said) && jHmW.rearmed && jHmF.fires && jHmF.sent === 1
          && distTo(jHm.w.cmds[0][1].route.slice(-1)[0], BOXNEW) < 1 && !jHmF.failed,
    beforeSearch: jRd.by === "home moved" && jRd.sent === 0 && !jRd.failed && !jRd.w.nogoAsked,
    goTo: jGo.by === "another command" && jGo.sent === 0 && jGo.failed && jGo.later.length === 0 && !jGo.card
          && /^RTH withdrawn: this console commanded her elsewhere \(goto\) while the way home was being routed\. Nothing was sent\.$/.test(jGo.said),
    endOfPlan: jLo.by === "End of plan" && jLo.sent === 0 && jLo.failed && jLo.later.length === 0,
    pausedElsewhere: jPw.by === "her run stopped" && jPw.sent === 0 && jPw.failed && /^RTH withdrawn: her run was paused while/.test(jPw.said),
    sent: jOk.sent === 1 && jOk.w.cmds[0][0] === "/api/cmd/rth" && !jOk.failed && jOk.later.length === 0 && jOk.by === null,
    button: jBt.cmds.length === 0 && (jBt.later || []).length === 0 && !jBt.api.st().rthChainFailed
            && /^RTH withdrawn: the guard commanded an escape in extremis while the way home was being routed\. Nothing was sent\.$/.test(last(jBt))
            && jBo.cmds.length === 1 && jBo.cmds[0][0] === "/api/cmd/rth",
  };
  check("16s. ⚠ THE BOXED RETURN IS FENCED (home within RTH_MAX_M, planned through planInsideChart): the end-of-plan chain's RTH "
        + "withdrawn by the guard's escape or home moved while it planned - nothing sent, not recorded, said WAITING, asked "
        + "again 15 s on: after an escape she never took, the guard quiet, she is sent home; from one she took nothing chains "
        + "off its hold; for a moved home she is sent to the home she has now (and a home moved at doRTH's own chart read "
        + "withdraws it before any search); a Go-To commanded, End of plan switched to LOITER, her run paused from another "
        + "window end it - recorded, said, nothing sent; the RTH button's withdrawn by the escape is said withdrawn, no retry; "
        + "each the same world with nothing happening: sent",
        () => Object.values(s16).every(Boolean),
        () => JSON.stringify({ bad: Object.entries(s16).filter(([, v]) => !v).map(([k]) => k),
                               asked: [jEs.by, jEs.sent, jEs.failed, jEs.later.length, jEs.said.slice(0, 60), jEsW.rearmed, jEsF.fires, jEsF.sent],
                               taken: [jTk.by, jTk.sent, jTk.later.length, jTkW.rearmed, jTkF.fires], home: [jHm.by, jHm.sent, jHm.said.slice(0, 60), jHmF.fires, jHmF.sent],
                               read: [jRd.by, jRd.sent, jRd.w.nogoAsked], goTo: [jGo.by, jGo.sent, jGo.failed, jGo.said.slice(0, 70)], loiter: [jLo.by, jLo.sent, jLo.failed],
                               paused: [jPw.by, jPw.sent, jPw.failed], sent: [jOk.sent, jOk.by], button: [jBt.cmds.length, last(jBt).slice(0, 80), jBo.cmds.length] }));
  // ── 16t. THE PASSAGE'S OWN UPKEEP IS NOT ANOTHER COMMAND (2026-11-16, with 16s). The fence counts the motions this console
  // commands (cmdGen) and leaves out the guard's own upkeep of the plan she is on (the routed re-approach, its own resume).
  // A passage's next section, appended AHEAD of her to the route she flies (sailAppend), is the same kind of thing - and
  // every boxed RTH pressed while a passage is sailed near home (the button, the low-fuel monitor) was withdrawn as "another
  // command" by the append that landed while it planned: the monitor's latch then kept, a low-fuel return lost. The far
  // return never met it (it holds sailBusy, which stands the appends down). A fresh send - Sail passage, Continue - IS one.
  // So is the rejoin at a Go-To's end NOT one (the review): sent on its own, asking nothing, it is the passage's own upkeep
  // of the leaving the Go-To made - and a Continue pressed by hand is. And each one pressed hands its PRESS time on
  // (cmdPressedMax), not a bare landing (cmdUnstamped): a press made BEFORE an RTH's is not "another command" to it.
  const kAp = homeWorld(), kAp0 = kAp.api.st();
  kAp.api.passageTick(kAp.S); await settle(); await settle();
  const kAp1 = kAp.api.st();
  const kF = world(), kF0 = kF.api.st(); await kF.api.sailPassage(); const kF1 = kF.api.st();
  const kR = atGoToEnd(away({ confirm: false })), kR0 = kR.api.st();
  kR.api.passageTick(kR.S); await settle(); await settle(); const kR1 = kR.api.st();
  const kC = running({ asv: east(HERE, 3000) }), kCp = performance.now();
  Object.assign(kC.mission.passage, { state: "stopped", breakoff: { sec: 0, at: east(HERE, 7000), why: "a Go-To" } }); kC.S.status.holding = true;
  const kC0 = kC.api.st(); await kC.api.continuePassage(); const kC1 = kC.api.st();
  check("16t. A PASSAGE'S NEXT SECTION, APPENDED AHEAD OF HER, IS ITS OWN UPKEEP: a new picture (planGen) but not another "
        + "command (cmdGen, the fence's - a boxed RTH planning as it lands is not withdrawn by it); nor is the rejoin at a Go-To's "
        + "end; Sail passage and Continue passage, pressed, are - each stamped with its press, not a bare landing",
        () => kAp.cmds.length === 1 && kAp1.planGen === kAp0.planGen + 1 && kAp1.cmdGen === kAp0.cmdGen
              && kF.cmds.length === 1 && kF1.planGen === kF0.planGen + 1 && kF1.cmdGen === kF0.cmdGen + 1
              && kF1.cmdUnstamped === kF0.cmdUnstamped && kF1.cmdPressedMax > 0
              && kR.cmds.length === 1 && kR.cmds[0][0] === "/api/cmd/transit" && kR1.planGen === kR0.planGen + 1 && kR1.cmdGen === kR0.cmdGen
              // (its picture a transit, which her next frame shows: rthFence lets that frame through - command_result 54i)
              && !!kR1.planIntent && kR1.planIntent.kind === "transit"
              && kC.cmds.length === 1 && kC1.cmdGen === kC0.cmdGen + 1 && kC1.cmdUnstamped === kC0.cmdUnstamped && kC1.cmdPressedMax >= kCp,
        () => JSON.stringify({ append: [kAp.cmds.length, kAp0.planGen, kAp1.planGen, kAp0.cmdGen, kAp1.cmdGen],
          fresh: [kF.cmds.length, kF0.cmdGen, kF1.cmdGen, kF0.cmdUnstamped, kF1.cmdUnstamped, kF1.cmdPressedMax],
          rejoin: [kR.cmds.length, kR.cmds[0] && kR.cmds[0][0], kR0.planGen, kR1.planGen, kR0.cmdGen, kR1.cmdGen],
          cont: [kC.cmds.length, kC0.cmdGen, kC1.cmdGen, kC0.cmdUnstamped, kC1.cmdUnstamped, kC1.cmdPressedMax >= kCp] }));

  // ── 16u. THE RE-APPROACH DRAWS UNDER HER RUN'S OWN KIND (the review of the merge of 2026-11-16). The press fence (rthFence,
  // 3974bff) does not count her behavior moving onto what a picture of this console's own put her on since the press (the
  // older word landing, the console's own upkeep); the guard's routed re-approach drew under the LAST PICTURE's kind - a plan
  // staged meanwhile (an Upload while she holds, her run and behavior as they were) - so a Start of that plan after the RTH
  // was pressed read as the re-approach's own, and the RTH was sent over the survey she had just started. DRIVEN: the page's
  // own reapproachIfSetOff and rthFence; an Upload staged before the RTH press, she set off and routed back, then Start (her
  // behavior: the survey) - withdrawn, "she was commanded elsewhere (survey now)"; THE PAIR, no re-approach: the same.
  // PROVEN BY MUTATION, sidecar ASV_HTML (2026-11-16): the re-approach drawn under the last picture's kind again -> 16u.
  const u16 = async (reapproach) => {
    const w = j16(); w.api.setPlanIntent("survey", null, [], false, performance.now());   // (an Upload staged while she holds)
    const fence = w.api.rthFence(false);                                                  // (the RTH button, pressed after it)
    const b = reapproach ? await back(w) : null;
    const drawn = w.api.st().planIntent ? w.api.st().planIntent.kind : null, beh = w.S.behavior;
    w.S.behavior = "survey";                                                              // (Start: she runs the staged plan)
    const f = fence();
    return { sent: b ? b.sent : "", drawn, beh, by: f ? f.by : null, say: f ? f.say : null };
  };
  const uR16 = await u16(true), uN16 = await u16(false);
  check("16u. THE GUARD'S RE-APPROACH DRAWS UNDER HER RUN'S KIND, not a staged plan's: an Upload staged before an RTH press, she "
        + "set off and routed back, then Start - the RTH is withdrawn (she was commanded elsewhere), as it is with no re-approach",
        () => uR16.sent === "/api/cmd/reapproach" && uR16.drawn === uR16.beh && uR16.beh !== "survey"
              && uR16.by === "another command" && uR16.say === "she was commanded elsewhere (survey now)"
              && uN16.by === "another command" && uN16.say === uR16.say,
        () => JSON.stringify({ reapproached: uR16, none: uN16 }));

  // ── 14. the water a section is planned at ───────────────────────────────────────────────────────────────────────
  const lv = (() => {
    const src = ["const WATER_REMOTE_KM = 75;", "const fmtDist = (m, dp) => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(dp == null ? 2 : dp) + ' km';",
                 grab("sectionLevel"), "return sectionLevel;"].join("\n");
    return new Function(src)();
  })();
  const pt = (low_m, km, o) => Object.assign({ low_m, km, kind: "predicted", name: "Stn " + km, stations: ["s" + km] }, o || {});
  const L14 = {
    lowest: lv({ points: [pt(0.8, 10), pt(-0.21, 20), pt(0.4, 5)] }, {}, 4),
    remote: lv({ points: [pt(0.8, 10), pt(0.6, 90)] }, {}, 4),
    remoteLow: lv({ points: [pt(-0.3, 10), pt(0.6, 90)] }, {}, 4),
    none: lv({ points: [], note: "the read failed: down" }, {}, 4),
    unread: lv({ points: [pt(null, 12)] }, {}, 4),
    manLow: lv({ points: [pt(0.8, 10)] }, { source: "manual", offset_m: 0.1 }, 4),
    manHigh: lv({ points: [pt(0.8, 10)] }, { source: "manual", offset_m: 2.5 }, 4),
    lake: lv({ points: [pt(0.42, 30, { kind: "observed" })] }, {}, 2),
  };
  check("14. THE LEVEL A SECTION IS PLANNED AT (sectionLevel): the LOWEST along it - a point with no station within "
        + "WATER_REMOTE_KM counts at chart datum, as the boat's own level is not applied past it; nothing read, chart "
        + "datum with why; a manual level lowers it, never raises it; below datum it is applied; each said",
        () => L14.lowest.m === -0.21 && /^-0\.21 m, the lowest predicted along it over the next 4\.0 h \(Stn 20, 20 km off\)/.test(L14.lowest.say)
              && L14.remote.m === 0 && /^chart datum - 1 of its 2 points have no station within 75 km/.test(L14.remote.say)
              && L14.remoteLow.m === -0.3 && L14.none.m === 0 && /chart datum - no level could be read along it \(the read failed: down\)/.test(L14.none.say)
              && L14.unread.m === 0 && /^chart datum - no station gave a level at 1 of its 1 points$/.test(L14.unread.say) && L14.manLow.m === 0.1 && /^\+0\.10 m, the manual water level/.test(L14.manLow.say)
              && L14.manHigh.m === 0.8 && L14.lake.m === 0.42 && /lowest observed/.test(L14.lake.say),
        () => JSON.stringify(Object.fromEntries(Object.entries(L14).map(([k, v]) => [k, v.m + " " + v.say.slice(0, 50)]))));
  // 14f (2026-10-13, Andy: "approve 1, 1b, 2 and 6"): where NOAA's surge forecast (STOFS) set a point's lowest water, the
  // server marks it src "stofs" with the tide prediction's own low beside it (asv_console.py fetch_water_along)
  const L14f = {
    stofs: lv({ points: [pt(-0.12, 3, { src: "stofs", tide_low_m: 0.16 })] }, {}, 4),
    tide: lv({ points: [pt(0.16, 3)] }, {}, 4),
  };
  check("14f. WHERE NOAA'S SURGE FORECAST SET THE LOWEST WATER, it is said - the level, 'the lowest forecast', and how far "
        + "STOFS puts it under the tide prediction; a point it did not lower reads exactly as before",
        () => L14f.stofs.m === -0.12
              && /^-0\.12 m, the lowest forecast along it over the next 4\.0 h \(Stn 3, 3 km off\) - NOAA's surge forecast \(STOFS\) puts it 0\.28 m under the tide prediction$/.test(L14f.stofs.say)
              && L14f.tide.m === 0.16 && /^\+0\.16 m, the lowest predicted along it over the next 4\.0 h \(Stn 3, 3 km off\)$/.test(L14f.tide.say),
        () => L14f.stofs.say + " | " + L14f.tide.say);
  // the read: along the section's own points, over the hours she is expected in it
  const readOf = async (from, pts, append, left) => {
    const w = { urls: [], reply: { ok: true, low_m: 0.5, points: [pt(0.5, 4)] } };
    const src = [
      "const distTo = w.distTo, V = {SPEED_KN: {transit: 7}}, roleSpeed = () => 'transit', WATER_REMOTE_KM = 75, water = {};",
      "const sailLeftM = () => w.left, harborPlanned = () => null, harborCenters = () => [];",
      "const fetch = async (u) => { w.urls.push(u); return {ok: true, json: async () => w.reply}; };",
      decl("WATER_SAMPLE_M"), decl("WATER_ALONG_MAX_PTS"), decl("WATER_ETA_SLACK"), decl("WATER_WINDOW_PAD_S"), decl("WATER_ALONG_TIMEOUT_MS"),
      "const fmtDist = (m, dp) => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(dp == null ? 2 : dp) + ' km';",
      grab("samplePts"), grab("sectionLevel"), grab("waterAlongRead"), grab("sectionWater"), "return sectionWater;"].join("\n");
    w.distTo = distTo; w.left = left;
    const t = Date.now() / 1000;
    const r = await new Function("w", src)(w)({ kn: 7 }, from, pts, append);
    const u = new URL("http://x" + w.urls[0]), q = u.searchParams;
    const pts2 = q.get("pts").split(";").map((s) => s.split(",").map(Number));
    return { r, n: pts2.length, first: { lat: pts2[0][0], lon: pts2[0][1] }, last: { lat: pts2[pts2.length - 1][0], lon: pts2[pts2.length - 1][1] },
             dt0: +q.get("t0") - t, hours: (+q.get("t1") - +q.get("t0")) / 3600, path: u.pathname };
  };
  const ms7 = 7 * 1852 / 3600;
  const rd = await readOf(HERE, [east(HERE, 10000), east(HERE, 20000)], false, 0);
  const rdA = await readOf(P1, [P2], true, 8000);
  const rdLong = await readOf(HERE, [east(HERE, 1000000)], false, 0);
  check("14b. THE READ ALONG IT (sectionWater): /api/water/along at the section's own points - every " + 5 + " km and both "
        + "ends (at most 60) - from now over her time to its end at its speed, stretched by 1.5, and an hour after; sent "
        + "ahead of her, what she has left of the route first",
        () => rd.path === "/api/water/along" && rd.n === 5 && distTo(rd.first, HERE) < 2 && distTo(rd.last, east(HERE, 20000)) < 2
              && Math.abs(rd.dt0) < 5 && Math.abs(rd.hours - (20000 / ms7 * 1.5 + 3600) / 3600) < 0.01
              && Math.abs(rdA.hours - (28000 / ms7 * 1.5 + 3600) / 3600) < 0.01 && rdLong.n >= 58 && rdLong.n <= 60 && rd.r.m === 0.5,
        () => JSON.stringify({ n: [rd.n, rdLong.n], hours: [rd.hours.toFixed(2), rdA.hours.toFixed(2)], dt0: rd.dt0.toFixed(1) }));
  // the chart it is planned on: built at the section's level, and the guard's put back
  const atW = (o) => {
    const w = Object.assign({ builds: [], inked: 0 }, o);
    const src = [
      "const nogo = w.nogo, sea = {enc: {features: []}}, TIDE_REBUILD_M = 0.1, nogoDR = () => ({min: 3, max: 0});",
      "const buildKeepouts = (frame, enf, dr, feats, m) => { w.builds.push(m); return {builtAt: m, polys: [], lines: [], points: []}; };",
      // (deep water first's margin layer at the same water, 2026-10-12: its level is what is asked here)
      "const buildMargin = (frame, enf, dr, feats, m) => { w.margins = (w.margins || []).concat([m]); return {at: m, polys: [], lines: [], points: []}; };",
      "const foldChartInk = (ko) => { w.inked++; ko.inked = true; };",
      // nogoModelAt builds from modelFeatures since 2026-10-18 (less a waived lock's gates): the real one, none waived
      "let lockWaiver = null; const lockFeatureKey = (f) => String(f);", grab("modelFeatures"),
      // (a level's model is kept while the chart is the same, 2026-11-08: koAtLevel's own cache)
      decl("KO_LEVEL_KEEP"), /^const koLevelKept = [^;]*;/m.exec(H)[0],
      grab("nogoModelAt"), grab("koAtLevel"), grab("atWaterLevel"), "return atWaterLevel;"].join("\n");
    return { w, at: new Function("w", src)(w) };
  };
  const LIVE = { live: true };
  const A14 = atW({ nogo: { ready: true, frame: {}, ko: LIVE, builtOffset: 1.2, features: [] } });
  const seen = A14.at(0.2, () => A14.w.nogo.ko);
  const after = A14.w.nogo.ko;
  let threw = false; try { A14.at(0.2, () => { throw new Error("x"); }); } catch (e) { threw = true; }
  const A14b = atW({ nogo: { ready: true, frame: {}, ko: LIVE, builtOffset: 1.2, features: [] } });
  const same = A14b.at(1.25, () => A14b.w.nogo.ko);
  check("14c. PLANNED ON THE CHART AT THAT LEVEL (atWaterLevel): the planning runs on the guard's chart built at the "
        + "section's level, the chart-image structures folded in, and the guard's own chart is put back after - even when "
        + "the planning throws; within TIDE_REBUILD_M of the level it was built at, on the chart itself (nothing built)",
        () => seen.builtAt === 0.2 && seen.inked && after === LIVE && threw && A14.w.nogo.ko === LIVE
              && same === LIVE && A14b.w.builds.length === 0,
        () => JSON.stringify({ seen, back: after === LIVE, threw, same: same === LIVE, builds: A14b.w.builds }));
  // the real builder: a 2.5 m depth area at a 3 m floor, the live level +1.0 - open; built at +0.2 - a keep-out
  const ST = require(path.join(APP, "static", "js", "state.js")), CH = require(path.join(APP, "static", "js", "chart.js"));
  const GE = require(path.join(APP, "static", "js", "geodesy.js")), K = require(path.join(APP, "static", "js", "keepouts.js"));
  const FR = GE.planeFrame(HERE), Pq = (e, n) => { const q = FR.fromEN(e, n); return [q.lon, q.lat]; };
  const flat = [{ role: "depth_area", props: { DRVAL1: 1, DRVAL2: 2.5 },
                  geometry: { type: "Polygon", coordinates: [[Pq(-50, -50), Pq(50, -50), Pq(50, 50), Pq(-50, 50), Pq(-50, -50)]] } }];
  const keepLevel = ST.sea.waterOffset;
  ST.sea.waterOffset = 1.0;
  const enf = { ...ST.NOGO_ENF };
  const kLive = CH.buildKeepouts(FR, enf, { min: 3, max: 0 }, flat), kLow = CH.buildKeepouts(FR, enf, { min: 3, max: 0 }, flat, 0.2);
  const liveAfter = ST.sea.waterOffset;
  ST.sea.waterOffset = keepLevel;
  check("14d. THE REAL BUILDER at another level (chart.js buildKeepouts' waterOffsetM): a 2.5 m depth area at a 3 m floor "
        + "is open water at the live +1.0 m and a keep-out built at a section's +0.2 m - and the live level is not written",
        () => !K.blocked({ e: 0, n: 0 }, kLive, 0) && K.blocked({ e: 0, n: 0 }, kLow, 0) && liveAfter === 1.0,
        () => "live " + K.blocked({ e: 0, n: 0 }, kLive, 0) + ", at +0.2 " + K.blocked({ e: 0, n: 0 }, kLow, 0) + ", level after " + liveAfter);
  const W14 = world();
  await W14.api.sailPassage();
  const P14 = W14.api.st().mission.passage;
  const wiring14 = {
    asked: W14.waterAsked.length === 1 && distTo(W14.waterAsked[0].from, HERE) < 1 && W14.waterAsked[0].append === false,
    plannedAt: W14.levels.length === 1 && W14.levels[0] === 0.35,
    kept: P14 && P14.sections[0].water_m === 0.35 && /^\+0\.35 m, the lowest predicted/.test(P14.sections[0].water),
    said: P14 && /planned at \+0\.35 m/.test(W14.api.sailLine(P14)),
    // (since 2026-10-12 in the route worker, on the chart at that level - koAtLevel - and on this thread, in atWaterLevel
    // at it, if the worker cannot answer: tests/route_worker.js 6)
    wrapped: /const o = holdOpts\(\), via = line\.slice\(0, -1\), std = transitStandoffM\(\), koLv = koAtLevel\(lv\.m\);/.test(grab("sailSend"))
             // (and open water first on every leg of it, 2026-10-14 - tests/open_water.js)
             && /planOffThread\(\{op: "holdRoute", ko: koLv, args: \{target: c\.to, holdOpts: o, start: from, via, keepRightAll: true, standoffM: std,\s*\n\s*ropts: \{openWater: ow\}\}\},[^\n]*\n\s*\(\) => atWaterLevel\(lv\.m, \(\) => \{\s*\n\s*ht = passageHoldTarget\(c\.to, o\);/.test(grab("sailSend")),
    // its chart read along it as a ROUTE, where the read can find something - and any wider read the planning makes
    // (with the section's reads as one since 2026-11-16 - `read: rd`, commandReads - and the read given up answered at once)
    routeInk: /await ensureNogoCovers\(\[from, \.\.\.pts\], null, \{route: true, read: rd\}\);/.test(grab("sailSend")),
    oneWriter: (H.match(/sea\.waterOffset\s*=(?!=)/g) || []).length === 1,
    // (the read is waterAlongRead since 2026-11-07 - one read for a section and a survey's punch, sectionWater asks it)
    endpoint: /"\/api\/water\/along\?pts="/.test(grab("waterAlongRead")) && /await waterAlongRead\(line, t0, t1\)/.test(grab("sectionWater")),
  };
  check("14e. THE WIRING: each section's water read before it is planned, the hold point (passageHoldTarget) and the route both planned "
        + "inside atWaterLevel at it, the level kept on the section and said on the passage's line; the live level keeps "
        + "its one writer",
        () => Object.values(wiring14).every(Boolean),
        () => Object.entries(wiring14).filter(([, v]) => !v).map(([k]) => k).join(", ") || "all wired");

  // ── 17. A PASSAGE HOME, PLANNED FROM WHERE SHE IS (Andy, 2026-11-13: "Plan a passage home") ───────────────────────
  // His Castine survey ran 87 lines of 45 km offshore with End of plan RTH; its low-fuel RTH point lay 50.5 km from home and
  // its end 71.5 km - past RTH_MAX_M with no passage on the plan, so the monitor only alerted and End of plan was refused.
  // Past RTH_MAX_M with no way home along a passage, and none being sailed, the RTH is planned as a passage from her position
  // (Plan passage's planner - the world's here) and sailed home as the way home along a passage is.
  const HER17 = east(HERE, 55000), HOME17A = east(HERE, 37000), HOME17B = east(HERE, 18000);
  const homePlanFor17 = (o) => (points) => {
    const sections = [sec({ ...points[0] }, HOME17A), sec(HOME17A, HOME17B, [east(HERE, 27000)]), sec(HOME17B, { ...HERE }, [], "port", 1)];
    const len = sections.reduce((a, c) => a + c.lengthM, 0);
    const legs = [{ lengthM: len, ...(o && o.legErr ? { error: "blocked" } : {}) }];
    return { plan: { points: points.map((p) => ({ ...p })), legs, lengthM: len, sections, model, twKn: 7, floorM: 3.15,
                     fuelLegs: [{ from: { t: 0 }, to: { t: 1 }, lengthM: len, whole: true }],
                     fuel: [(o && o.fuel) || { ok: true, start: 200, used: 20, arrive: 180 }],
                     ends: (o && o.ends) || { dep: { ok: true, km: 3, wpts: 20 }, arr: { ok: true, km: 4, wpts: 30 } } } };
  };
  const farWorld17 = (o) => world(Object.assign({ mission: { passage: null }, asv: { ...HER17 }, homePlan: homePlanFor17(),
    S: { armed: true, estop: false, run: "running", status: { holding: false, fuel_l: 200 }, wp_total: 9, home: { ...HERE }, home_source: null,
         completion: "rth" } }, o || {}));      // (End of plan RTH, as 13's)
  const tabPlan17 = PLAN();
  const W17 = farWorld17({ passage: tabPlan17 });
  const out17 = await W17.api.doRTH({});
  const H17 = W17.api.st().mission.passage, c17 = W17.cmds[0], last17 = H17 && H17.sections[H17.sections.length - 1];
  check("17. RTH, NO PASSAGE ON THE PLAN, HOME 55 km OFF: the way home PLANNED AS A PASSAGE from her position (her position "
        + "and home, both ports), the Passage tab busy while it plans and its own plan left alone; its first section planned "
        + "from her and SENT AS AN RTH; the plan's passage is the way home - kind rth, from here, its last section ending at "
        + "HOME (not a port), the passage it runs along its own - running; a new mission at the press; said and logged",
        () => out17 === undefined && W17.homeAsked && W17.homeAsked.length === 1 && W17.homeAsked[0].busy === true
              && distTo(W17.homeAsked[0].points[0], HER17) < 1 && distTo(W17.homeAsked[0].points[1], HERE) < 1
              && W17.homeAsked[0].points.map((p) => (p.port ? "p" : "") + p.t).join(" ") === "p0 p1"
              && c17 && c17[0] === "/api/cmd/rth" && c17[1].hold_clear_m === 40 && distTo(W17.planned[0].from, HER17) < 1
              && distTo(c17[1].route[c17[1].route.length - 1], HOME17A) < 1
              && H17.kind === "rth" && H17.fromHere === true && H17.state === "running" && H17.sent === 0 && H17.homeEnd === "end"
              && last17.end === "home" && last17.port === null && distTo(last17.to, HERE) < 1 && H17.path.length === 3
              && H17.path[2].end === "port" && distTo(H17.home, HERE) < 1 && W17.api.st().passage === tabPlan17 && !W17.api.st().passageBusy
              && W17.missions.length === 1 && W17.missions[0].what === "RTH as a passage home"
              && W17.api.st().planIntent.kind === "rth" && W17.banners.some((t) => /^Planning the way home as a PASSAGE… home is 55\.0 km away/.test(t))
              && /^RTH AS A PASSAGE HOME: home is 55\.0 km away, past the 50\.0 km a boxed return is planned for/.test(W17.banners[W17.banners.length - 1] || "")
              && W17.logs.some((l) => l[0] === "passage_rth" && l[1].ok && l[1].from_here === true),
        () => JSON.stringify({ asked: W17.homeAsked && W17.homeAsked.length, cmd: c17 && c17[0], H: H17 && [H17.kind, H17.state, last17 && last17.end],
                               missions: W17.missions, banner: (W17.banners[W17.banners.length - 1] || "").slice(0, 120) }));

  // 17s. THE SERVER TAKES IT: the record as the page saves it, through asv_console.py's own _check_passage (the plan's save
  // runs it). The first build's path ended at "home" and its `from.id` was null - the server refused both, and every save of
  // the plan while she sailed it would have been refused; the stubbed saveMission here could not see that.
  const srvCheck = (rec) => {
    const py = ["import importlib.util as u, json, sys", "app = sys.argv[1]; sys.path.insert(0, app)",
      "spec = u.spec_from_file_location('asv_console_under_test', app + '/asv_console.py'); C = u.module_from_spec(spec); spec.loader.exec_module(C)",
      "try:", "    C._check_passage({'passage': json.loads(sys.argv[2])}); print('ok')",
      "except Exception as e:", "    print('REFUSED: ' + str(e))"].join("\n");
    const r = require("child_process").spawnSync(process.env.PYTHON || "python", ["-c", py, APP.replace(/\\/g, "/"), JSON.stringify(rec)], { encoding: "utf8" });
    return ((r.stdout || "").trim().split("\n").pop() || "") || ("no answer: " + (r.stderr || r.error || "").toString().slice(-200));
  };
  const saved17 = srvCheck(H17), oldPath = srvCheck({ ...H17, path: H17.sections }), oldFrom = srvCheck({ ...H17, from: { id: null, sec: 0 } });
  check("17s. THE SERVER TAKES THE RECORD (asv_console.py's own _check_passage, which every save of the plan runs): the way "
        + "home planned from here is saved as it is - and the first build's two faults are refused, so the check is rigorous: a "
        + "path ending at home, a `from` with no passage named",
        () => saved17 === "ok" && /^REFUSED: .*passage section 3 must end at a hold or a port/.test(oldPath) && /^REFUSED: .*its from must name/.test(oldFrom),
        () => JSON.stringify({ saved: saved17, oldPath, oldFrom }));

  // 17b. the END-OF-PLAN chain (his plan's end, 71.5 km out): sent home the same way; in a tab that does not supervise -
  // nothing planned, sent or claimed (the supervising one plans it)
  const W17b = farWorld17({ asv: east(HERE, 71500), S: { armed: true, estop: false, run: "running", status: { holding: true, fuel_l: 200 }, wp_total: 9, home: { ...HERE }, home_source: null,
                                                         completion: "rth" } });
  await W17b.api.doRTH({ chained: true });
  const V17b = farWorld17({ sup: false });
  await V17b.api.doRTH({ chained: true });
  check("17b. THE END-OF-PLAN CHAIN, home 71.5 km off and no passage on the plan: the way home planned as a passage and its "
        + "first section sent as an RTH, the chain NOT marked refused, no new mission (it is the one she is on); a view-only "
        + "tab plans, sends and claims nothing",
        () => W17b.cmds.length === 1 && W17b.cmds[0][0] === "/api/cmd/rth" && W17b.api.st().mission.passage.kind === "rth"
              && !W17b.api.st().rthChainFailed && W17b.missions.length === 0
              && !(V17b.homeAsked || []).length && V17b.cmds.length === 0 && !V17b.api.st().rthChainFailed && V17b.banners.length === 0,
        () => JSON.stringify({ sent: W17b.cmds.map((c) => c[0]), failed: W17b.api.st().rthChainFailed, viewOnly: [(V17b.homeAsked || []).length, V17b.cmds.length, V17b.banners] }));

  // 17c. THE LOW-FUEL RTH (his intent: "let the fuel low trigger a RTH. It will refuel in Castine and then resume the survey"):
  // planned the same way and sent if what is aboard gets her home at all - the 20% she is turned at is what the point is
  // for - with the survey's break-off banked for Continue; the operator's RTH on the same fuel refused below 20%, said with
  // the numbers; one that would run dry refused for the monitor too
  const res17 = model.floor + model.reserve;
  const under17 = { ok: false, start: 60, used: 60 - (model.floor + 5), arrive: model.floor + 5 };
  const dry17 = { ok: false, start: 30, used: 40, arrive: -10 };
  const brk17 = { id: "B1", why: "fuel", sv: "S1", route: [{ lat: 1, lon: 1 }] };
  const W17c = farWorld17({ homePlan: homePlanFor17({ fuel: under17 }), brk: brk17, S: { armed: true, estop: false, run: "running", status: { holding: false, fuel_l: 60 }, wp_total: 9, home: { ...HERE }, home_source: null } });
  const out17c = await W17c.api.doRTH({ why: "⚠ LOW FUEL, at the RTH point (60 L aboard)", breakWhy: "fuel" });
  const B17c = farWorld17({ homePlan: homePlanFor17({ fuel: under17 }), S: { armed: true, estop: false, run: "running", status: { holding: false, fuel_l: 60 }, wp_total: 9, home: { ...HERE }, home_source: null } });
  const outB17c = await B17c.api.doRTH({});
  const D17c = farWorld17({ homePlan: homePlanFor17({ fuel: dry17 }), brk: brk17 });
  const outD17c = await D17c.api.doRTH({ why: "⚠ LOW FUEL", breakWhy: "fuel" });
  check("17c. THE LOW-FUEL RTH, past RTH_MAX_M with no passage on the plan: planned as a passage home and SENT on fuel that "
        + "gets her home under the 20% (not the operator's: refused, with the numbers), the survey's break-off banked for "
        + "Continue; one that would run dry refused for the monitor too - nothing sent, the break-off not banked, the refusal "
        + "handed back for the monitor (fuelTick)",
        () => out17c === undefined && W17c.cmds.length === 1 && W17c.cmds[0][0] === "/api/cmd/rth" && W17c.banked.length === 1 && W17c.banked[0].id === "B1"
              && W17c.missions.length === 0 && W17c.api.st().mission.passage.kind === "rth"
              && B17c.cmds.length === 0 && outB17c && outB17c.notTaken && outB17c.notTaken.refused
              && /could not be planned as a passage - the way home is 55\.0 km and needs [\d.]+ L to arrive with 20% of the tank; she has 60\.0 L aboard\./.test(B17c.banners.join(" "))
              && D17c.cmds.length === 0 && D17c.banked.length === 0 && outD17c && outD17c.notTaken && outD17c.notTaken.refused === true
              && /needs [\d.]+ L just to get there; she has 30\.0 L aboard - find a port to refuel\./.test(D17c.banners.join(" ")),
        () => JSON.stringify({ fuel: [W17c.cmds.length, W17c.banked.length], button: [B17c.cmds.length, B17c.banners.slice(-1)], dry: [D17c.cmds.length, D17c.banners.slice(-1)] }));
  // 17c2 (2027-01-02). ... SENT FROM A STAND-DOWN, the banner of a way home sailed as a passage says it too: that banner takes
  // the low-fuel alert's place, and carries no `why` (tests/fuel_rth.js 8z: the alert, and what it hands doRTH).
  const Z17c = farWorld17({ homePlan: homePlanFor17({ fuel: under17 }), S: { armed: true, estop: false, run: "paused", status: { holding: false, fuel_l: 60 }, wp_total: 9, home: { ...HERE }, home_source: null } });
  await Z17c.api.doRTH({ why: "⚠ LOW FUEL", breakWhy: "fuel", stood: " at 01:02:03" });
  const STOOD17 = "⚠ She was stood down at 01:02:03 when her fuel came to the RTH point: look at the water. Each next is planned";
  check("17c2. ... and SENT FROM A STAND-DOWN, its banner says she had been stood down, when, and to look at the water; one "
        + "sent from no stand-down says nothing of it",
        () => Z17c.cmds.length === 1 && (Z17c.banners.slice(-1)[0] || "").startsWith("RTH AS A PASSAGE HOME: ")
              && Z17c.banners.slice(-1)[0].includes(STOOD17) && !/stood down/.test(W17c.banners.join(" ")) && /Each next is planned/.test(W17c.banners.slice(-1)[0]),
        () => JSON.stringify([Z17c.cmds.length, Z17c.banners.slice(-1), W17c.banners.slice(-1)]));

  // 17d. REFUSED, SAID, NOTHING SENT: its ends not planned in detail; part of it not planned; a Stop pressed while it was
  // planned (withdrawn, and the stop named back for the monitor); a passage being planned on the Passage tab (the worker
  // answers one plan at a time - not asked); a battery hull (long passages are the diesel hulls')
  const E17 = farWorld17({ homePlan: homePlanFor17({ ends: { dep: { ok: true, km: 3, wpts: 20 }, arr: { ok: false, why: "no route clear of the chart's keep-outs on 1 leg(s)" } } }) });
  await E17.api.doRTH({});
  const L17 = farWorld17({ homePlan: homePlanFor17({ legErr: true }) }); await L17.api.doRTH({});
  const S17 = farWorld17({ duringHomePlan: (w, api) => api.stop("Stop") });
  const outS17 = await S17.api.doRTH({});
  const T17 = farWorld17({ passageBusy: true }); await T17.api.doRTH({});
  const Bt17 = farWorld17({ refuse: "long passages are for the diesel hulls - this one runs on a battery" }); await Bt17.api.doRTH({});
  const Rc17 = farWorld17(); Rc17.S.home_source = "roc-1"; await Rc17.api.doRTH({});     // a ROC's home, no passage on the plan
  const said17s = (w) => w.banners.join(" ");
  check("17d. REFUSED, SAID, NOTHING SENT: its ends not planned in detail; part of it not planned; a Stop pressed while it "
        + "planned (withdrawn, the stop handed back); a passage being planned on the Passage tab (not asked); a battery hull "
        + "and a ROC's home, which moves (not asked) - and the plan's passage left as it was each time",
        () => [E17, L17, S17, T17, Bt17, Rc17].every((w) => w.cmds.length === 0 && w.api.st().mission.passage === null)
              && /cannot be planned as a passage: home is the ROC's, and it moves/.test(said17s(Rc17)) && !(Rc17.homeAsked || []).length
              && [E17, L17, S17, Bt17].every((w) => !w.api.st().passageBusy) && T17.api.st().passageBusy   // (the tab's own plan still holds it)
              && /its ends could not be planned in detail - arriving: no route clear/.test(said17s(E17))
              && /part of it could not be planned/.test(said17s(L17))
              && /RTH withdrawn: Stop was pressed while the way home was being planned\. Nothing was sent\./.test(said17s(S17))
              && outS17 && outS17.notTaken && outS17.notTaken.withdrawn === true && outS17.notTaken.by === "Stop"
              && /a passage is being planned on the Passage tab - press RTH again in a moment/.test(said17s(T17)) && !(T17.homeAsked || []).length
              && /cannot be planned as a passage: long passages are for the diesel hulls/.test(said17s(Bt17)) && !(Bt17.homeAsked || []).length,
        () => JSON.stringify([E17, L17, S17, T17, Bt17, Rc17].map((w) => [(w.homeAsked || []).length, w.cmds.length, said17s(w).slice(-140)])));

  // 17e. A PASSAGE THAT HAS ARRIVED, she far off it (home not along it from there): the chain plans a passage home from her
  // - the arrival is the end of the mission, not a passage being sailed; one still being sailed is 13b's (refused)
  const arrived17 = { ...world().api.sailRecord(PLAN()), id: "Pdone", state: "done", sent: 2, sec: 2, end: { ...P3 }, route: [east(HERE, 50000), { ...P3 }] };
  const W17e = farWorld17({ mission: { passage: arrived17 }, asv: north(east(HERE, 55000), 25000) });
  await W17e.api.doRTH({ chained: true });
  check("17e. FROM A PASSAGE THAT HAS ARRIVED, she 25 km off it: the end-of-plan chain plans a passage home from her position "
        + "and sails it (no passage is being sailed), the arrived passage replaced by the way home",
        () => (W17e.homeAsked || []).length === 1 && W17e.cmds.length === 1 && W17e.cmds[0][0] === "/api/cmd/rth"
              && W17e.api.st().mission.passage.kind === "rth" && W17e.api.st().mission.passage.fromHere && !W17e.api.st().rthChainFailed,
        () => JSON.stringify({ asked: (W17e.homeAsked || []).length, cmds: W17e.cmds.map((c) => c[0]), banners: W17e.banners.slice(-1) }));

  // 17f. HOME: the last section sailed, she holds at home - the record done, said "she is home"; not an arrival (End of plan
  // does not send her home from home) and the hold the passage's own (the chain stands down there); no passage being sailed
  // now, so the next far RTH - a Continued survey's End of plan - plans a passage home afresh
  const H17f = W17.api.st().mission.passage, route17f = [HOME17B, { ...HERE }];
  Object.assign(H17f, { sent: 2, sec: 2, state: "running", end: { ...HERE }, route: route17f });
  const W17f = world({ mission: { passage: H17f }, runRoute: route17f, asv: { ...HERE },
    S: { armed: true, estop: false, run: "running", status: { holding: true, fuel_l: 150 }, wp_total: 2, home: { ...HERE }, home_source: null } });
  W17f.api.sailAtEnd(H17f);
  check("17f. HOME: the last section sailed, the record done and 'she is home' said; NOT an arrival (End of plan does not "
        + "send her home from home) and her hold the passage's own (the chain stands down); with nothing being sailed, a "
        + "passage home from far can be planned again",
        () => H17f.state === "done" && /^HOME ALONG THE PASSAGE: she is home, all 3 sections sailed\. She holds there\./.test(W17f.banners[W17f.banners.length - 1] || "")
              && W17f.api.sailOwnsHold() === true && W17f.api.passageHomeRefusal() === null,
        () => JSON.stringify({ state: H17f.state, owns: W17f.api.sailOwnsHold(), no: W17f.api.passageHomeRefusal(), banner: W17f.banners.slice(-1) }));

  // 17g. THE WIRING: one answer to "can a passage home be planned from far" for doRTH, the monitor's range and its water
  // distance home; one planner for Plan passage and the way home; Plan passage's own wording kept
  const wiring17 = {
    rth: /const no = passageHomeRefusal\(\);/.test(grab("doRTH")) && /await sailHomeFresh\(brk, far, missionAt, how\)/.test(grab("doRTH")),
    watch: /passageHomeRefusal\(\)/.test(grab("fuelWatchAt")),
    coarse: /distTo\(here, S\.home\) > RTH_MAX_M && passageHomeRefusal\(\)/.test(grab("coarseHomeTick")),
    projection: /passageHomeRefusal\(\) \? rthTooFar\(end, S\.home\)/.test(grab("fuelProjection")),
    planner: /await passagePlanFor\(points,/.test(grab("planPassageNow")) && /await passagePlanFor\(points,/.test(grab("sailHomeFreshRun")),
    busy: /passageBusy = true;/.test(grab("sailHomeFreshRun")) && /finally\{ passageBusy = false;/.test(grab("sailHomeFreshRun")),
    sailed: /PASSAGE_ONGOING\.includes\(P\.state\) && !sailArrived\(P\)/.test(grab("passageHomeRefusal")),
  };
  check("17g. THE WIRING: doRTH, the monitor's range, its coarse water distance home and the card's charge from the plan's end "
        + "all ask passageHomeRefusal; Plan passage and the way home plan through passagePlanFor, the Passage tab busy meanwhile; "
        + "a passage being sailed (and not arrived) is the reason",
        () => Object.values(wiring17).every(Boolean),
        () => Object.entries(wiring17).filter(([, v]) => !v).map(([k]) => k).join(", ") || "all wired");

  // ── THE REVIEW OF 17 (2026-11-13): each of these was wrong in the first build ───────────────────────────────────────
  const LOWF = "⚠ LOW FUEL, at the RTH point (60 L aboard)";
  const lowWorld17 = (o) => farWorld17(Object.assign({ homePlan: homePlanFor17({ fuel: under17 }),
    S: { armed: true, estop: false, run: "running", behavior: "survey", boot_id: "b1", status: { holding: false, fuel_l: 60 }, wp_total: 9, home: { ...HERE }, home_source: null,
         completion: "rth" } }, o || {}));
  const said = (w) => w.banners.join(" | ");

  // 17h. BUSY IS ASKED AGAIN, NOT REFUSED: the Passage tab planning a passage (the planner answers one at a time). The first
  // build said "refused" - the chain marked refused for good (she held, the card said so), the monitor's latch kept
  // (End of plan RTH on the world's state, as the chain fires under no other: the retry's wait asks the chain's own fence
  // when it is over - rthChainRetry, 2026-11-16 - and a world without it reads as End of plan switched away)
  const ch17h = farWorld17({ passageBusy: true, rthChained: true,
    S: { armed: true, estop: false, run: "running", status: { holding: true, fuel_l: 200 }, wp_total: 9, home: { ...HERE }, home_source: null,
         completion: "rth" } });
  const outCh17h = await ch17h.api.doRTH({ chained: true });
  const later17h = (ch17h.later || []).slice(), st17h0 = ch17h.api.st();
  later17h.forEach((t) => t.fn());
  const re17h = ch17h.api.st().rthChained;
  const sup17h = farWorld17({ passageBusy: true, rthChained: true, S: ch17h.S });        // a run commanded meanwhile: its retry superseded
  await sup17h.api.doRTH({ chained: true });
  sup17h.api.set("rthChainBusyAt", 0); (sup17h.later || []).forEach((t) => t.fn());
  // (the monitor's and the operator's busy: the planner held by nothing they may withdraw - no Plan passage of this page's
  //  own in flight (passageOwnRun null), as after a yield that waited its minute out or while a section is sent; with one
  //  in flight they withdraw it and plan the way home - 17z)
  const mon17h = lowWorld17({ passageBusy: true }), outMon17h = await mon17h.api.doRTH({ why: LOWF, breakWhy: "fuel" });
  const op17h = farWorld17({ passageBusy: true }), outOp17h = await op17h.api.doRTH({});
  check("17h. BUSY - THE PASSAGE TAB PLANNING ONE - IS ASKED AGAIN, NOT REFUSED: the end-of-plan chain NOT marked refused, its "
        + "one-shot re-armed RTH_BUSY_RETRY_MS on (and not when a run commanded meanwhile has taken the retry); the low-fuel "
        + "monitor told BUSY (fuelTick asks again) and the operator told to press again where the planner is held by nothing they may withdraw (17z); nothing planned or sent, each said",
        () => outCh17h === undefined && ch17h.cmds.length === 0 && !st17h0.rthChainFailed && st17h0.rthChained === true
              && later17h.length === 1 && later17h[0].ms === 15000 && re17h === false
              && /^End of plan RTH WAITING: home is 55\.0 km away, and a passage is being planned on the Passage tab .* asked again in 15 s\./.test(said(ch17h))
              && sup17h.api.st().rthChained === true
              && outMon17h && outMon17h.notTaken && outMon17h.notTaken.busy === true && !outMon17h.notTaken.refused && mon17h.cmds.length === 0
              && /^Low-fuel RTH WAITING/.test(said(mon17h))
              && outOp17h && outOp17h.notTaken && outOp17h.notTaken.busy === true && /^RTH not started: .* press RTH again in a moment\./.test(said(op17h))
              && [ch17h, mon17h, op17h].every((w) => !(w.homeAsked || []).length),
        () => JSON.stringify({ chain: [outCh17h, st17h0.rthChainFailed, later17h.map((t) => t.ms), re17h, sup17h.api.st().rthChained],
                               mon: outMon17h, op: outOp17h, said: [said(ch17h), said(mon17h), said(op17h)].map((t) => t.slice(0, 90)) }));

  // 17i. ONE WAY HOME AT A TIME, JOINED: the operator's RTH planning (55 km, too little fuel for 20% on arrival) and the low-
  // fuel monitor's asked meanwhile - the first build refused the second ("a passage is being planned on the Passage tab")
  // and the first was refused by the 20% rule: nothing sent, the monitor latched. Now ONE plan, judged by the monitor's rule
  let open17i; const gate17i = new Promise((r) => { open17i = r; });
  const J17 = lowWorld17({ homePlan: (pts) => gate17i.then(() => homePlanFor17({ fuel: under17 })(pts)) });
  const first17i = J17.api.doRTH({});
  await settle();
  const busy17i = !!J17.api.st().homeFlight;
  const second17i = J17.api.doRTH({ why: LOWF, breakWhy: "fuel" });
  await settle();
  open17i();
  const [o1_17i, o2_17i] = await Promise.all([first17i, second17i]);
  const R17i = J17.api.st().mission.passage;
  check("17i. ONE WAY HOME AT A TIME, JOINED: a far RTH asked while one is being planned takes ITS answer - one plan, one "
        + "section sent - and the low-fuel monitor's rule goes with it (home at all, not with 20%), the record keeping it",
        () => busy17i && (J17.homeAsked || []).length === 1 && J17.cmds.length === 1 && J17.cmds[0][0] === "/api/cmd/rth"
              && o1_17i === undefined && o2_17i === undefined && R17i && R17i.kind === "rth" && R17i.lowFuel === true
              && J17.notes.some((t) => /already being planned as a passage/.test(t)) && !J17.api.st().homeFlight,
        () => JSON.stringify({ busy: busy17i, asked: (J17.homeAsked || []).length, cmds: J17.cmds.map((c) => c[0]), o1_17i, o2_17i,
                               low: R17i && R17i.lowFuel, said: said(J17).slice(-200) }));

  // 17j. THE LOW-FUEL WAY HOME KEEPS ITS RULE: Continue after a Stop, and the RTH button along it, were held to 20% and
  // refused on the fuel the monitor sent her home on; and the operator's own way home keeps the 20% rule
  const rec17j = W17c.api.st().mission.passage;
  const stopped = (rec, fuel) => world({ mission: { passage: { ...rec, state: "stopped" } }, asv: { ...HER17 },
    S: { armed: true, estop: false, run: "idle", status: { holding: true, fuel_l: fuel }, wp_total: 0, home: { ...HERE }, home_source: null } });
  const cont17j = stopped(rec17j, 60).api.continueRefusal(stopped(rec17j, 60).api.st().mission.passage);
  const cont20 = (() => { const w = stopped({ ...rec17j, lowFuel: undefined }, 60); return w.api.continueRefusal(w.api.st().mission.passage); })();
  const dry17j = (() => { const w = stopped(rec17j, 8); return w.api.continueRefusal(w.api.st().mission.passage); })();
  const btn17j = world({ mission: { passage: { ...rec17j, state: "stopped" } }, asv: { ...HER17 },
    S: { armed: true, estop: false, run: "idle", status: { holding: true, fuel_l: 60 }, wp_total: 0, home: { ...HERE }, home_source: null } });
  const hr17j = btn17j.api.homeRecord();
  await btn17j.api.doRTH({});
  check("17j. THE LOW-FUEL WAY HOME KEEPS ITS RULE (the record's lowFuel): Continue after a Stop goes on 60 L (held to 20% it is "
        + "refused - the operator's own way home), the RTH button's way home along it carries the rule and is SENT; on too little "
        + "to get there at all Continue is refused, said 'just to get there'",
        () => rec17j.lowFuel === true && cont17j === null && /^refuel first: 60\.0 L aboard, and home is .* to arrive with 20% of the tank$/.test(cont20 || "")
              && /just to get there$/.test(dry17j || "") && hr17j && hr17j.lowFuel === true
              && btn17j.cmds.length === 1 && btn17j.cmds[0][0] === "/api/cmd/rth" && btn17j.api.st().mission.passage.lowFuel === true,
        () => JSON.stringify({ low: rec17j.lowFuel, cont17j, cont20, dry17j, hr: hr17j && hr17j.lowFuel, btn: btn17j.cmds.map((c) => c[0]), said: said(btn17j).slice(-160) }));

  // 17k. THE ENERGY OVERRIDE TURNED ON WHILE IT PLANNED: the boxed RTH withdraws the monitor's then (2026-11-10); this one sent it
  const ov17k = lowWorld17({ duringHomePlan: (w, api) => api.set("fuelNow", { override: true }) });
  const outOv17k = await ov17k.api.doRTH({ why: LOWF, breakWhy: "fuel" });
  const opOv17k = farWorld17({ duringHomePlan: (w, api) => api.set("fuelNow", { override: true }) });
  await opOv17k.api.doRTH({});
  check("17k. THE ENERGY OVERRIDE TURNED ON WHILE THE MONITOR'S WAY HOME PLANNED: withdrawn - nothing sent, said, an answer (the "
        + "monitor does not ask again: under the override nothing is monitored); the operator's own RTH is sent",
        () => ov17k.cmds.length === 0 && outOv17k === undefined && /Low-fuel RTH WITHDRAWN — the energy override was turned on while the way home was being planned/.test(said(ov17k))
              && !ov17k.api.st().mission.passage && opOv17k.cmds.length === 1,
        () => JSON.stringify({ cmds: ov17k.cmds.length, out: outOv17k, said: said(ov17k).slice(-160), op: opOv17k.cmds.length }));

  // 17l. THE PRESS, KEPT: home moved, a new link, another command - while it planned; a Stop while the first section's chart
  // was read (before the route's own planning took its mark); the guard's hold waited through - but not by the chain
  const fence17 = (o, during, opts) => { const w = lowWorld17(Object.assign({ duringHomePlan: during }, o)); return w.api.doRTH(opts || {}).then((out) => ({ w, out })); };
  const hm = await fence17({ homePlan: homePlanFor17() }, (w) => { w.S.home = east(HERE, 800); }, { why: LOWF, breakWhy: "fuel" });
  const bt = await fence17({ homePlan: homePlanFor17() }, (w) => { w.S.boot_id = "b2"; }, { why: LOWF, breakWhy: "fuel" });
  const cm = await fence17({ homePlan: homePlanFor17() }, (w) => { w.S.behavior = "goto"; }, { why: LOWF, breakWhy: "fuel" });
  const gd = await fence17({}, (w) => { w.S.behavior = "hold"; }, { why: LOWF, breakWhy: "fuel" });
  const cg = await fence17({ homePlan: homePlanFor17(), S: { armed: true, estop: false, run: "running", behavior: "survey", boot_id: "b1",
    status: { holding: true, fuel_l: 200 }, wp_total: 9, home: { ...HERE }, home_source: null } }, (w) => { w.S.behavior = "hold"; }, { chained: true });
  const sc = (() => { const w = lowWorld17({ duringCover: (w2, api) => api.stop("Stop") }); return w.api.doRTH({ why: LOWF, breakWhy: "fuel" }).then((out) => ({ w, out })); })();
  const sc17 = await sc;
  // (and one pressed while the route itself planned - after the chart read: only the check at the post sees it here)
  const sp17 = await (() => { const w = lowWorld17({ duringPlan: (w2, api) => api.stop("Stop") }); return w.api.doRTH({ why: LOWF, breakWhy: "fuel" }).then((out) => ({ w, out })); })();
  const recEnd = (() => { const w = farWorld17(); const p = homePlanFor17()([{ ...HER17, port: true, t: 0 }, { ...east(HERE, -500), port: true, t: 1 }]).plan;
    return w.api.homePassageRecord(p).home; })();
  check("17l. THE PRESS, KEPT: home moved, a new link, she commanded elsewhere while it planned - WITHDRAWN, said, nothing sent, "
        + "named back (the monitor stands on another command, as on a Stop); a Stop pressed while the first section's chart "
        + "was read - withdrawn before its route is planned, and one pressed while that route planned - withdrawn at the send; the guard's hold waited through (sent) but the chain never sends her home off it; the record's "
        + "home the one it was planned to",
        () => [hm, bt, cm, cg].every((x) => x.w.cmds.length === 0 && /RTH withdrawn: /.test(said(x.w)))
              && /RTH withdrawn: home was moved while the way home was being planned\. Nothing was sent\./.test(said(hm.w))
              && hm.out.notTaken.withdrawn && hm.out.notTaken.by === "home moved"
              && /a new link came up/.test(said(bt.w)) && bt.out.notTaken.by === "a new link"
              && /she was commanded elsewhere \(goto now\)/.test(said(cm.w)) && cm.out.notTaken.by === "another command"
              && gd.w.cmds.length === 1 && cg.w.api.st().rthChainFailed === true
              && sc17.w.cmds.length === 0 && sc17.out.notTaken.withdrawn && sc17.out.notTaken.by === "Stop"
              && sc17.w.planned.length === 0 && sp17.w.planned.length === 1     // withdrawn before its route was planned
              && sp17.w.cmds.length === 0 && sp17.out && sp17.out.notTaken && sp17.out.notTaken.by === "Stop"
              && /RTH withdrawn: Stop was pressed while the way home was being routed/.test(said(sc17.w))
              && distTo(recEnd, east(HERE, -500)) < 1,
        () => JSON.stringify({ hm: [hm.w.cmds.length, hm.out], bt: bt.out, cm: cm.out, gd: gd.w.cmds.length, cg: [cg.w.cmds.length, cg.w.api.st().rthChainFailed],
                               sc: [sc17.w.cmds.length, sc17.out], recEnd, said: said(sc17.w).slice(-160) }));

  // 17m. THE CONSOLE'S OWN ANSWER for the monitor: refused because she was disarmed as the console saw it - the first build
  // handed back the page's frame-old state (armed), so the monitor kept its latch; and a chained withdrawal is recorded
  const cs17 = lowWorld17({ post: { ok: false, refused: true, status: 409, error: "ARM before commanding the boat", state: { armed: false, estop: false } } });
  const outCs17 = await cs17.api.doRTH({ why: LOWF, breakWhy: "fuel" });
  const cw17 = farWorld17({ duringHomePlan: (w, api) => api.stop("Stop"),
    S: { armed: true, estop: false, run: "running", status: { holding: true, fuel_l: 200 }, wp_total: 9, home: { ...HERE }, home_source: null } });
  await cw17.api.doRTH({ chained: true });
  check("17m. THE CONSOLE'S OWN ANSWER handed back to the monitor (its state: disarmed - fuelTick asks again the frame she can be "
        + "sent); and the end-of-plan chain's way home withdrawn by a Stop is recorded, as the boxed RTH's is",
        () => cs17.cmds.length === 1 && outCs17 && outCs17.notTaken && outCs17.notTaken.refused && outCs17.notTaken.state && outCs17.notTaken.state.armed === false
              && cw17.cmds.length === 0 && cw17.api.st().rthChainFailed === true,
        () => JSON.stringify({ out: outCs17, chain: cw17.api.st().rthChainFailed }));

  // 17n. THE SURVEY'S BREAK-OFF TAKEN AGAIN AT THE SEND: she surveyed on while it planned; the first build banked where she was
  // at the press, so Continue would fly those minutes again. Where none can be taken at the send (she holds), the press's
  const bk1 = lowWorld17({ brk: brk17, duringHomePlan: (w) => { w.brk = { ...brk17, id: "B2" }; } });
  await bk1.api.doRTH({ why: LOWF, breakWhy: "fuel" });
  const bk2 = lowWorld17({ brk: brk17, duringHomePlan: (w) => { w.brk = null; } });
  await bk2.api.doRTH({ why: LOWF, breakWhy: "fuel" });
  check("17n. THE SURVEY'S BREAK-OFF, TAKEN AGAIN AT THE SEND (she surveyed on while it planned) - the press's where none can be "
        + "taken then",
        () => bk1.cmds.length === 1 && bk1.banked.length === 1 && bk1.banked[0].id === "B2" && bk2.banked.length === 1 && bk2.banked[0].id === "B1",
        () => JSON.stringify({ b1: bk1.banked.map((b) => b.id), b2: bk2.banked.map((b) => b.id) }));

  // 17o. THE WIRING of the review: the monitor's busy answer (fuelTick); the chain's busy retry cleared by a run commanded;
  // Plan passage says why it does nothing; the planner asks `gone` while the chart is read, not only after it
  // (since 2026-11-14 the wait itself is corridorWait's, with its end: `gone` asked there after each wait, before the clock
  // is read and the poll asked, the clock judged on that poll's answer; and after the ask itself, before its late - passage_plan
  // 16m and 16o drive the order)
  const ft = grab("fuelTick"), pf = grab("passagePlanFor"), cw = grab("corridorWait");
  const wiring17o = {
    // (and a far RTH's lost post reply, "unknown", since 2026-11-16 - 17y)
    monitor: /if\(nt && \(nt\.busy \|\| nt\.late \|\| nt\.unknown\) && fuelBoot === bootAt\)\{ fuelRth\.acted = false; fuelRetryAt = Date\.now\(\) \+ RTH_BUSY_RETRY_MS; \}/.test(ft)
             && /\|\| Date\.now\(\) < fuelRetryAt \|\| waitGuard;/.test(ft),   // (and, 2026-11-16, after an escape withdrew it: once the guard is quiet - fuel_rth 8x2)
    // (2026-11-16: and the escape's once-per-run mark with them, at both - rthChainAgain, 16i)
    rearm: /rthChained=false; rthChainFailed=false; rthChainBusyAt=0; rthChainEscapeRun=null; \}/.test(grab("rearmRthChain"))
           && /if\(s\.behavior!=="rth"\)\{ rthChained=false; rthChainFailed=false; rthChainBusyAt=0; rthChainEscapeRun=null; \}/.test(H),
    planNow: /if\(passageBusy\)\{ flashNote\("Plan passage: "/.test(grab("planPassageNow")),
    corridor: [cw.indexOf("if(gone && gone()) return {gone: true};"), cw.indexOf("const over = Date.now() >= until"),
               cw.indexOf("await corridorAsk((signal) => getCorridor(id, signal), note);"),
               // (the give-up at the clock says how many times the console LOST the read too, since 2026-11-15: its 4th argument)
               cw.indexOf("if(over && st && !st.error && st.state === \"running\") return corridorLate(st, null, null, lost);")].every((k, i, a) => k > 0 && (i === 0 || k > a[i - 1]))
              // (the withdrawal hands back the read it asked for, while it may still run - `readId`, 2026-12-11: 17z)
              && /st = await corridorStart\(\{[\s\S]*?\}, until, gone\);\s*(?:\/\/[^\n]*\s*)*if\(\(st && st\.gone\) \|\| gone\(\)\) return \{gone: true, readId: st && !st\.gone && !st\.error && st\.id \? st\.id : null\};\s*if\(st && st\.late\) return late\(st\);/.test(pf)
              && /st = await corridorWait\(st, until, \(s\) => \{[\s\S]*?\}, gone\);\s*\/\/[^\n]*\s*if\(\(st && st\.gone\) \|\| gone\(\)\)\{ corridorGivenUp\(readId\); return \{gone: true, readId\}; \}\s*if\(st && st\.late\) return late\(st\);/.test(pf),
  };
  check("17o. THE WIRING of the review: the monitor asks a busy RTH again after RTH_BUSY_RETRY_MS (fuelTick); a run commanded "
        + "takes the chain's busy retry with it; Plan passage says why it does nothing; the planner asks `gone` while the chart "
        + "is read",
        () => Object.values(wiring17o).every(Boolean),
        () => Object.entries(wiring17o).filter(([, v]) => !v).map(([k]) => k).join(", ") || "all wired");

  // ── THE SECOND REVIEW OF 17 (2026-11-14): the joiner's answer, the fence's new clauses, a stale low-fuel record, the
  // break-off at the survey's end, a section being sent. Each was wrong in 027481b. ──────────────────────────────────────
  // (`gated17`: the planner answers only when the check opens it, so a second press can join and the world move meanwhile)
  const gated17 = (planFn) => { let open; const g = new Promise((r) => { open = r; }); return { open: () => open(), plan: (pts) => g.then(() => planFn(pts)) }; };
  const nt17 = (o) => (o && o.notTaken) || {};
  const asked17 = (w) => (w.homeAsked || []).length;

  // 17p. A JOINER'S ANSWER IS ITS OWN. (a) The END-OF-PLAN CHAIN joined the low-fuel monitor's way home and took its
  // "overridden" when the energy override came on - no branch for it: the chain lost, the card still promising RTH.
  const gA = gated17(homePlanFor17()), jA = lowWorld17({ homePlan: gA.plan }); jA.S.status.fuel_l = 200;
  const mA = jA.api.doRTH({ why: LOWF, breakWhy: "fuel" }); await settle();
  jA.S.status.holding = true; jA.api.set("rthChained", true);
  const cA = jA.api.doRTH({ chained: true }); await settle();
  const joinedA = !!jA.api.st().homeFlight && asked17(jA) === 1;
  jA.api.set("fuelNow", { override: true }); gA.open();
  const [moA, coA] = await Promise.all([mA, cA]);
  // (b) the OPERATOR'S RTH joined it, the same: dropped with the monitor's
  const gB = gated17(homePlanFor17()), jB = lowWorld17({ homePlan: gB.plan }); jB.S.status.fuel_l = 200;
  const mB = jB.api.doRTH({ why: LOWF, breakWhy: "fuel" }); await settle();
  const oB = jB.api.doRTH({}); await settle();
  jB.api.set("fuelNow", { override: true }); gB.open();
  const [moB, ooB] = await Promise.all([mB, oB]);
  // (c) HOME MOVED (a nearer port), then RTH pressed for it: withdrawn by the move that came before it
  const gC = gated17(homePlanFor17()), jC = lowWorld17({ homePlan: gC.plan }); jC.S.status.fuel_l = 200;
  const mC = jC.api.doRTH({ why: LOWF, breakWhy: "fuel" }); await settle();
  jC.S.home = east(HERE, 3000);
  const oC = jC.api.doRTH({}); await settle(); gC.open();
  const [moC, ooC] = await Promise.all([mC, oC]);
  // (d) a STOP, then RTH pressed again at once: withdrawn by the Stop before it
  const gD = gated17(homePlanFor17()), jD = farWorld17({ homePlan: gD.plan });
  const d1 = jD.api.doRTH({}); await settle();
  jD.api.stop("STOP");
  const d2 = jD.api.doRTH({}); await settle(); gD.open();
  const [od1, od2] = await Promise.all([d1, d2]);
  // (e) the MONITOR joined the CHAIN's, and the guard's hold rung fired while it planned: the chain's strict fence withdrew
  // both - the monitor's own press waits a hold through
  const gE = gated17(homePlanFor17()), jE = lowWorld17({ homePlan: gE.plan });
  jE.S.status.fuel_l = 200; jE.S.status.holding = true; jE.api.set("rthChained", true);
  const cE = jE.api.doRTH({ chained: true }); await settle();
  const mE = jE.api.doRTH({ why: LOWF, breakWhy: "fuel" }); await settle();
  jE.S.behavior = "hold"; gE.open();
  const [ocE, omE] = await Promise.all([cE, mE]);
  // (f) ... and a joiner whose own press no longer stands is withdrawn by what it names, said once; (g) a low-fuel joiner
  // takes the override itself - not planned again
  const gF = gated17(homePlanFor17()), jF = farWorld17({ homePlan: gF.plan });
  const pf1 = jF.api.doRTH({}); await settle();
  const pf2 = jF.api.doRTH({}); await settle();
  jF.api.stop("STOP"); gF.open();
  const [of1, of2] = await Promise.all([pf1, pf2]);
  const gG = gated17(homePlanFor17()), jG = lowWorld17({ homePlan: gG.plan });
  const g1 = jG.api.doRTH({ why: LOWF, breakWhy: "fuel" }); await settle();
  const g2 = jG.api.doRTH({ why: LOWF, breakWhy: "fuel" }); await settle();
  jG.api.set("fuelNow", { override: true }); gG.open();
  const [og1, og2] = await Promise.all([g1, g2]);
  const p17 = {
    chain: joinedA && moA === undefined && coA === undefined && asked17(jA) === 2 && jA.cmds.length === 1 && jA.cmds[0][0] === "/api/cmd/rth"
           && !jA.api.st().rthChainFailed && jA.api.st().mission.passage.lowFuel !== true,
    operator: moB === undefined && ooB === undefined && asked17(jB) === 2 && jB.cmds.length === 1 && jB.api.st().mission.passage.lowFuel !== true,
    homeMoved: nt17(moC).withdrawn && nt17(moC).by === "home moved" && ooC === undefined && asked17(jC) === 2 && jC.cmds.length === 1
               && distTo(jC.homeAsked[1].points[1], east(HERE, 3000)) < 1 && /RTH withdrawn: home was moved/.test(said(jC)),
    stopFirst: nt17(od1).by === "STOP" && od2 === undefined && asked17(jD) === 2 && jD.cmds.length === 1,
    chainHold: nt17(ocE).withdrawn && nt17(ocE).by === "a hold" && jE.api.st().rthChainFailed && omE === undefined && asked17(jE) === 2
               && jE.cmds.length === 1 && jE.api.st().mission.passage.lowFuel === true && /she was put on station-keeping/.test(said(jE)),
    bothStopped: nt17(of1).by === "STOP" && nt17(of2).by === "STOP" && asked17(jF) === 1 && jF.cmds.length === 0
                 && jF.banners.filter((b) => /^RTH withdrawn/.test(b)).length === 1,
    lowOverride: og1 === undefined && og2 === undefined && asked17(jG) === 1 && jG.cmds.length === 0,
  };
  check("17p. A JOINER'S ANSWER IS ITS OWN: the end-of-plan chain and the operator's RTH that joined the monitor's way home are "
        + "planned again and sent when the energy override withdraws the monitor's (the chain's not lost, its record not the "
        + "monitor's); an RTH pressed after home moved, or after a Stop, is planned again and sent, the first withdrawn; the "
        + "monitor that joined the chain's is sent when a guard hold withdraws the chain's (recorded); a joiner whose own press "
        + "no longer stands is withdrawn by it, said once, nothing planned again; a low-fuel joiner takes the override",
        () => Object.values(p17).every(Boolean),
        () => JSON.stringify({ bad: Object.entries(p17).filter(([, v]) => !v).map(([k]) => k),
                               A: [moA, coA, asked17(jA), jA.cmds.length], B: [moB, ooB, asked17(jB), jB.cmds.length],
                               C: [nt17(moC), ooC, asked17(jC), jC.cmds.length], D: [nt17(od1), od2, asked17(jD), jD.cmds.length],
                               E: [nt17(ocE), omE, asked17(jE), jE.cmds.length], F: [nt17(of1), nt17(of2), asked17(jF)],
                               G: [og1, og2, asked17(jG), jG.cmds.length], said: [said(jC), said(jE)].map((t) => t.slice(-160)) }));

  // 17q. THE FENCE'S NEW CLAUSES (rthFence): the guard's ESCAPE is not waited through (the monitor never sends her home in
  // one - fuel.js rthDecision - and the press's fence let the far RTH go out off it); a motion THIS console commands of the
  // same behavior withdraws it (cmdGen), the guard's own upkeep of the plan does not; a HOLD is waited through at either
  // end; the CHAIN is withdrawn when End of plan is no longer RTH (the operator's over-ride), and by a hold
  const S17q = (o) => Object.assign({ armed: true, estop: false, run: "running", behavior: "survey", boot_id: "b1",
    status: { holding: false, fuel_l: 200 }, wp_total: 9, home: { ...HERE }, home_source: null, completion: "rth" }, o || {});
  const fenced17 = async (s, during, opts) => {
    const w = farWorld17({ S: S17q(s), duringHomePlan: during });
    if (opts && opts.chained) w.api.set("rthChained", true);
    const out = await w.api.doRTH(opts || {});
    return { by: nt17(out).by || null, sent: w.cmds.length, failed: !!w.api.st().rthChainFailed, said: said(w) };
  };
  const HOLDING = { status: { holding: true, fuel_l: 200 } };
  const q17 = {
    escape: await fenced17({}, (w, api) => { api.setPlanIntent("escape", null, []); w.S.behavior = "escape"; }, { why: LOWF, breakWhy: "fuel" }),
    escapeOver: await fenced17({}, (w, api) => { api.setPlanIntent("escape", null, []); w.S.behavior = "hold"; }),
    escapeElsewhere: await fenced17({}, (w) => { w.S.behavior = "escape"; }),
    upload: await fenced17({}, (w, api) => api.setPlanIntent("survey", null, [])),
    upkeep: await fenced17({}, (w, api) => api.setPlanIntent("survey", null, [], true)),
    // (and the upkeep of an ESCAPE she holds on - the re-approach draws under the run's kind, "escape" there - is upkeep
    // too: it counted escapeGen, and a way home pressed at an escape's hold was withdrawn "by the guard's escape" each
    // time she was set off and routed back - the second review of 2026-11-16; the world's copy of the count is pinned)
    upkeepEscape: await fenced17({ behavior: "escape", status: { holding: true, fuel_l: 200 } },
                                 (w, api) => { w.api.set("planIntent", {kind: "escape", why: []}); api.setPlanIntent("escape", null, [], true); }),
    holdAtPress: await fenced17({ behavior: "hold" }, (w) => { w.S.behavior = "survey"; }),
    holdWhile: await fenced17({}, (w) => { w.S.behavior = "hold"; }),
    gotoElsewhere: await fenced17({}, (w) => { w.S.behavior = "goto"; }),
    endPlan: await fenced17(HOLDING, (w) => { w.S.completion = "loiter"; }, { chained: true }),
    endPlanPress: await fenced17({}, (w) => { w.S.completion = "loiter"; }),
    chainHold: await fenced17(HOLDING, (w) => { w.S.behavior = "hold"; }, { chained: true }),
    chainSent: await fenced17(HOLDING, () => {}, { chained: true }),
  };
  const wq17 = {
    escape: ["escape", "escapeOver", "escapeElsewhere"].every((k) => q17[k].by === "the guard's escape" && q17[k].sent === 0)
            // (said as COMMANDED, 2026-11-16: it counts from the guard's ask, whether or not she took the helm)
            && /RTH withdrawn: the guard commanded an escape in extremis while the way home was being planned\./.test(q17.escape.said),
    upload: q17.upload.by === "another command" && q17.upload.sent === 0 && /this console commanded her elsewhere \(survey\)/.test(q17.upload.said),
    sent: ["upkeep", "upkeepEscape", "holdAtPress", "holdWhile", "endPlanPress", "chainSent"].every((k) => q17[k].by === null && q17[k].sent === 1)
          && !q17.chainSent.failed,
    goto: q17.gotoElsewhere.by === "another command" && q17.gotoElsewhere.sent === 0,
    endPlan: q17.endPlan.by === "End of plan" && q17.endPlan.sent === 0 && q17.endPlan.failed && /End of plan was changed to LOITER/.test(q17.endPlan.said),
    chainHold: q17.chainHold.by === "a hold" && q17.chainHold.sent === 0 && q17.chainHold.failed,
  };
  check("17q. THE FENCE: withdrawn by the guard's ESCAPE (this console's, one that came and went, another window's) and by a motion "
        + "THIS console commanded of the same behavior (a survey uploaded over the survey); NOT by the guard's own upkeep (an "
        + "escape's too: the re-approach at an escape's hold), or a hold "
        + "at the press or while it plans; the end-of-plan chain withdrawn and recorded when End of plan is switched to LOITER (the "
        + "operator's press goes on) and by a hold",
        () => Object.values(wq17).every(Boolean),
        () => JSON.stringify({ bad: Object.entries(wq17).filter(([, v]) => !v).map(([k]) => k),
                               got: Object.fromEntries(Object.entries(q17).map(([k, v]) => [k, [v.by, v.sent, v.failed]])) }));

  // 17r. A STALE LOW-FUEL RECORD: the monitor's way home sailed and DONE (she came home, refueled, went out again) passed its
  // rule - home on what is aboard, not with 20% - to the operator's next RTH along it, which was sent with under 20%
  const done17r = { ...rec17j, state: "done", sent: rec17j.sections.length - 1, sec: rec17j.sections.length - 1, end: { ...HERE }, route: [{ ...HERE }] };
  const at17r = (rec) => world({ mission: { passage: rec }, asv: north(east(HERE, 54000), 3000),
    S: { armed: true, estop: false, run: "running", behavior: "survey", boot_id: "b9", status: { holding: false, fuel_l: 60 }, wp_total: 9,
         home: { ...HERE }, home_source: null, completion: "rth" } });
  const wr17 = at17r(done17r), hr17 = wr17.api.homeRecord();
  await wr17.api.doRTH({});
  check("17r. A LOW-FUEL WAY HOME SAILED AND DONE passes no rule on: the operator's next RTH along it is held to 20% of the tank "
        + "(refused on 60 L, said), where a stopped one's keeps the monitor's rule (17j)",
        () => rec17j.lowFuel === true && hr17 && !hr17.why && hr17.lowFuel !== true && wr17.cmds.length === 0
              && /RTH refused: home is .* along the passage - refuel first: 60\.0 L aboard, .* to arrive with 20% of the tank/.test(said(wr17))
              && hr17j && hr17j.lowFuel === true,
        () => JSON.stringify({ rec: rec17j.lowFuel, hr: hr17 && [hr17.why, hr17.lowFuel], cmds: wr17.cmds.length, said: said(wr17).slice(-200) }));

  // 17u. THE BREAK-OFF AT THE SURVEY'S END: the survey ran to its last waypoint while the way home planned (she holds there,
  // a survey) - none can be taken at the send, and the press's would have Continue fly all of it again. Held by the guard
  // (a hold), the press's is kept (17n)
  const bk3 = lowWorld17({ brk: brk17, duringHomePlan: (w) => { w.brk = null; w.S.status.holding = true; } });
  await bk3.api.doRTH({ why: LOWF, breakWhy: "fuel" });
  const bk4 = lowWorld17({ brk: brk17, duringHomePlan: (w) => { w.brk = null; w.S.behavior = "hold"; w.S.status.holding = true; } });
  await bk4.api.doRTH({ why: LOWF, breakWhy: "fuel" });
  check("17u. A SURVEY THAT RAN TO ITS END WHILE THE WAY HOME PLANNED banks no break-off (nothing is left to fly); one held by the "
        + "guard keeps the press's",
        () => bk3.cmds.length === 1 && bk3.banked.length === 0 && bk4.cmds.length === 1 && bk4.banked.length === 1 && bk4.banked[0].id === "B1",
        () => JSON.stringify({ ended: [bk3.cmds.length, bk3.banked.map((b) => b.id)], held: [bk4.cmds.length, bk4.banked.map((b) => b.id)] }));

  // 17t. A SECTION BEING SENT AT THE SEND (sailHome's sailBusy): "refused" - final for the chain and the monitor, under a note
  // telling the operator to press again. BUSY now: the chain asked again (from here and along an arrived passage), the
  // monitor told busy, the operator to press again; nothing sent
  const busy17 = (mk, opts) => { const w = mk(); const p = w.api.doRTH(opts); return p.then((out) => ({ w, out })); };
  const tb1 = await busy17(() => { const w = farWorld17({ S: S17q(HOLDING), duringHomePlan: (x, api) => api.set("sailBusy", true) }); w.api.set("rthChained", true); return w; }, { chained: true });
  const tb2 = await busy17(() => lowWorld17({ duringHomePlan: (x, api) => api.set("sailBusy", true) }), { why: LOWF, breakWhy: "fuel" });
  const tb3 = await busy17(() => farWorld17({ duringHomePlan: (x, api) => api.set("sailBusy", true) }), {});
  const tb4 = await busy17(() => { const w = arrived(); w.api.set("sailBusy", true); w.api.set("rthChained", true); return w; }, { chained: true });
  const t17 = {
    chain: tb1.out === undefined && tb1.w.cmds.length === 0 && !tb1.w.api.st().rthChainFailed && (tb1.w.later || []).length === 1
           && /it is asked again in 15 s/.test(tb1.w.notes.join(" ")),
    monitor: nt17(tb2.out).busy === true && tb2.w.cmds.length === 0,
    operator: nt17(tb3.out).busy === true && tb3.w.cmds.length === 0 && /press RTH again in a moment/.test(tb3.w.notes.join(" ")),
    along: tb4.w.cmds.length === 0 && !tb4.w.api.st().rthChainFailed && (tb4.w.later || []).length === 1,
  };
  check("17t. A SECTION BEING SENT WHEN THE WAY HOME IS READY: BUSY, not refused - the end-of-plan chain asked again "
        + "15 s on (from here, and along an arrived passage), not recorded refused; the monitor told busy; the "
        + "operator told to press again; nothing sent",
        () => Object.values(t17).every(Boolean),
        () => JSON.stringify({ bad: Object.entries(t17).filter(([, v]) => !v).map(([k]) => k),
                               chain: [tb1.out, tb1.w.cmds.length, tb1.w.api.st().rthChainFailed, (tb1.w.later || []).length, tb1.w.notes],
                               mon: tb2.out, op: [tb3.out, tb3.w.notes], along: [tb4.out, tb4.w.cmds.length, tb4.w.api.st().rthChainFailed, (tb4.w.later || []).length] }));

  // 17v. THE CHART READ ALONG THE WAY HOME DID NOT FINISH (2026-11-14): passagePlanFor gives the read up at
  // CORRIDOR_WAIT_MAX_MS (passage_plan 16j-16m) - it waited for good before, and held the ONE flight home that every later
  // RTH joins. Its answer {error, late} is a refusal SAID naming the cause, but not final: the operator told to press
  // again - and a press after it plans and sends; the chain asked again 15 s on, not recorded refused; the monitor told
  // late (fuelTick asks again: fuel_rth 8y); a chain that JOINED the button's flight takes "late" and is asked again, said
  // so; and a corridor ERROR, not late, still ends the chain, recorded - the pair. And (the 2026-11-14 review) when the
  // console never answered the ask (`kept` false) nothing is said kept: the operator told to press again, the chain told
  // it is asked again. And (the second 2026-11-14 review) it is said WAITING, not refused, where it IS asked again - the
  // chain's, the monitor's, a flight a chain joined; and a press that no longer stands when the read is given up is
  // WITHDRAWN by what it names, not asked again: a Stop pressed while it planned (the fence asked before the late answer),
  // and a chain that joined the button's flight with End of plan switched away meanwhile (its own fence, on "late" too)
  const LATE17 = "the chart read along it did not finish in 30 min (2 of 9 tile(s) read)";
  const late17 = () => ({ error: LATE17, late: true, kept: true });
  const NOANS17 = "the chart read along it had no answer it could use from the console for 2 min (the last ask: the console could not be reached)";
  const noAns17 = () => ({ error: NOANS17, late: true, kept: false });
  const BODY17 = "home is 55.0 km away, past the 50.0 km a boxed return is planned for, and the way home could not be "
    + "planned as a passage - ";
  const REF17 = "RTH refused: " + BODY17 + LATE17, WAIT17 = "RTH WAITING: " + BODY17 + LATE17;
  const vOp = farWorld17({ homePlan: late17 });
  const oOp = await vOp.api.doRTH({});
  const opSaid = vOp.banners[vOp.banners.length - 1] || "", opSt = vOp.api.st(), opCmds = vOp.cmds.length;
  vOp.homePlan = homePlanFor17();
  const oOp2 = await vOp.api.doRTH({});
  const vCh = farWorld17({ S: S17q(HOLDING), homePlan: late17 }); vCh.api.set("rthChained", true);
  const oCh = await vCh.api.doRTH({ chained: true });
  const chSt = vCh.api.st(), chLater = (vCh.later || []).slice(), chSaid = vCh.banners[vCh.banners.length - 1] || "";
  chLater.forEach((t) => t.fn());
  const chRe = vCh.api.st().rthChained;
  const vMon = lowWorld17({ homePlan: late17 });
  const oMon = await vMon.api.doRTH({ why: LOWF, breakWhy: "fuel" });
  let openV; const gateV = new Promise((r) => { openV = r; });
  const vJ = farWorld17({ S: S17q(HOLDING), homePlan: () => gateV.then(late17) });
  const jFirst = vJ.api.doRTH({});
  await settle();
  vJ.api.set("rthChained", true);
  const jSecond = vJ.api.doRTH({ chained: true });
  await settle();
  openV();
  const [jo1, jo2] = await Promise.all([jFirst, jSecond]);
  const vErr = farWorld17({ S: S17q(HOLDING), homePlan: () => ({ error: "the chart read along it failed: no answer" }) });
  vErr.api.set("rthChained", true);
  await vErr.api.doRTH({ chained: true });
  const vNo = farWorld17({ homePlan: noAns17 });
  const oNo = await vNo.api.doRTH({});
  const vNoC = farWorld17({ S: S17q(HOLDING), homePlan: noAns17 }); vNoC.api.set("rthChained", true);
  await vNoC.api.doRTH({ chained: true });
  const vFL = farWorld17({ homePlan: () => { vFL.api.stop("STOP"); return late17(); } });
  const oFL = await vFL.api.doRTH({});
  let openJF; const gateJF = new Promise((r) => { openJF = r; });
  const vJF = farWorld17({ S: S17q(HOLDING), homePlan: () => gateJF.then(late17) });
  const jfFirst = vJF.api.doRTH({});
  await settle();
  vJF.api.set("rthChained", true);
  const jfSecond = vJF.api.doRTH({ chained: true });
  await settle();
  vJF.S.completion = "loiter";
  openJF();
  const [jf1, jf2] = await Promise.all([jfFirst, jfSecond]);
  const said17 = (w) => w.banners[w.banners.length - 1] || "";
  const v17 = {
    notKept: nt17(oNo).late === true && said17(vNo) === "RTH refused: " + BODY17 + NOANS17 + ". Press RTH again to ask again."
             && said17(vNoC) === "RTH WAITING: " + BODY17 + NOANS17 + "; the way home is asked again in 15 s."
             && !vNoC.api.st().rthChainFailed && (vNoC.later || []).length === 1,
    fenceFirst: nt17(oFL).withdrawn === true && nt17(oFL).by === "STOP" && !nt17(oFL).late && vFL.cmds.length === 0
                && /^RTH withdrawn: STOP was pressed while the way home was being planned\. Nothing was sent\.$/.test(said17(vFL))
                && !vFL.logs.some((l) => l[0] === "passage_rth" && l[1].late === true),
    joinedFence: nt17(jf1).late === true && nt17(jf2).withdrawn === true && nt17(jf2).by === "End of plan" && vJF.api.st().rthChainFailed === true && (vJF.later || []).length === 0
                 && vJF.cmds.length === 0 && (vJF.homeAsked || []).length === 1
                 && /^RTH withdrawn: End of plan was changed to LOITER while the way home was being planned\. Nothing was sent\.$/.test(said17(vJF)),
    operator: nt17(oOp).late === true && !nt17(oOp).refused && opCmds === 0 && opSt.homeFlight === null && !opSt.passageBusy
              && opSaid === REF17 + ". The tiles read are kept: press RTH again to go on from them."
              && vOp.logs.some((l) => l[0] === "passage_rth" && l[1].late === true && l[1].ok === false),
    again: oOp2 === undefined && vOp.cmds.length === 1 && vOp.cmds[0][0] === "/api/cmd/rth" && (vOp.homeAsked || []).length === 2,
    chain: oCh === undefined && vCh.cmds.length === 0 && !chSt.rthChainFailed && chSt.rthChained === true
           && chLater.length === 1 && chLater[0].ms === 15000 && chRe === false
           && chSaid === WAIT17 + "; the tiles read are kept, and the way home is asked again in 15 s.",
    monitor: nt17(oMon).late === true && !nt17(oMon).refused && vMon.cmds.length === 0
             && said17(vMon).indexOf("RTH WAITING: ") === 0
             && /; the tiles read are kept, and the way home is asked again in 15 s\.$/.test(said17(vMon)),
    joined: nt17(jo1).late === true && jo2 === undefined && (vJ.homeAsked || []).length === 1 && vJ.cmds.length === 0
            && !vJ.api.st().rthChainFailed && (vJ.later || []).length === 1 && vJ.api.st().homeFlight === null
            && said17(vJ).indexOf("RTH WAITING: ") === 0 && /asked again in 15 s\.$/.test(said17(vJ)),
    errorEnds: vErr.api.st().rthChainFailed === true && (vErr.later || []).length === 0 && vErr.cmds.length === 0,
  };
  check("17v. THE CHART READ ALONG THE WAY HOME NOT FINISHED IN 30 min (passagePlanFor's {error, late}): refused IN WORDS naming "
        + "the cause, nothing sent, the flight home and the Passage tab free - and NOT final: the operator told to press again "
        + "(a press after it plans and sends), the end-of-plan chain asked again 15 s on and not recorded refused, the "
        + "low-fuel monitor told late, a chain that joined the button's flight asked again and said so - each said WAITING, "
        + "the operator's refused; a Stop pressed while it planned, and a joined chain's End of plan switched away, withdrawn "
        + "by what they name, not asked again; a corridor error that is not late still ends the chain, recorded",
        () => Object.values(v17).every(Boolean),
        () => JSON.stringify({ bad: Object.entries(v17).filter(([, v]) => !v).map(([k]) => k), op: [oOp, opCmds, opSaid.slice(-140)],
                               again: [oOp2, vOp.cmds.length, (vOp.homeAsked || []).length], chain: [oCh, chSt.rthChainFailed, chLater.map((t) => t.ms), chRe, chSaid.slice(-90)],
                               mon: oMon, joined: [jo1, jo2, (vJ.homeAsked || []).length, (vJ.later || []).length, (vJ.banners[vJ.banners.length - 1] || "").slice(-60)],
                               err: [vErr.api.st().rthChainFailed, (vErr.later || []).length],
                               fenceFirst: [oFL, said17(vFL).slice(0, 90)], joinedFence: [jf1, jf2, vJF.api.st().rthChainFailed, (vJF.later || []).length, said17(vJF).slice(0, 90)] }));

  // 17w. WITHDRAWN, BUT NOT CALLED OFF - THE WAY HOME PLANNED FROM HERE (2026-11-16; 16h and 16i are the way home along a
  // passage, and the wait). The chain's far RTH plans for minutes behind its fence, and every withdrawal was the chain's
  // refusal: with HOME MOVED (a nearer port set while it planned), or an escape the guard commanded and she did not take,
  // she held at the end of her plan for good, the card saying REFUSED - where the low-fuel monitor asks again (fuel_rth
  // 8x). Asked again now, RTH_BUSY_RETRY_MS on: for the home she has now - past RTH_MAX_M planned as a passage again,
  // within it the boxed return; never off the escape's own hold. And a chain that JOINED the button's flight, withdrawn
  // with it. The operator's word still ends it, each recorded - STOP, PAUSE, HOLD, E-STOP (the names the page's own
  // presses give), a Pause from another window, another command, End of plan switched away - and a new link, and a hold
  // (the chain's strict fence). And busy's and late's waits are fenced as these are (rthChainRetry is one function): a
  // plan uploaded in one ends it. And the fence's order is every caller's: the operator's own press and the monitor's,
  // home moved with a plan uploaded by one ask, are answered "another command" (the monitor's latch then stands).
  // (`far17`: each world its own status object - S17q's HOLDING is ONE object, and an escape's frames write to it)
  const far17 = (during) => farWorld17({ S: S17q({ status: { holding: true, fuel_l: 200 } }), duringHomePlan: during });
  const NEAR17 = east(HERE, 30000), FAR17 = east(HERE, 800);
  const hf = await chain16(far17((w) => { w.S.home = { ...FAR17 }; })), hfW = wait16(hf), hfF = await fire16(hf.w);
  const hn = await chain16(far17((w) => { w.S.home = { ...NEAR17 }; })), hnW = wait16(hn), hnF = await fire16(hn.w);
  const ec = await chain16(far17(tookEscape)), ecW = wait16(ec, (w) => { w.S.status.holding = true; }), ecF = await fire16(ec.w);
  const ecG = await fire16(ec.w, (w) => { w.duringHomePlan = null; underWay(w, "goto"); });
  const ex = await chain16(far17(tookEscape));
  underWay(ex.w, "goto");                         // (the wait's timer not yet run: under way alone re-arms the chain and takes the wait)
  const exW = wait16(ex), exG = await fire16(ex.w, (w) => { w.duringHomePlan = null; });      // (the escape's banner left up: 16h)
  const en = await chain16(far17(askedEscape)), enW = wait16(en), enF = await fire16(en.w, (w) => { w.duringHomePlan = null; });
  const gJ = gated17(homePlanFor17()), wJ = farWorld17({ S: S17q({ status: { holding: true, fuel_l: 200 } }), homePlan: gJ.plan });
  let btnJ;
  const jn = await chain16(wJ, (w) => { btnJ = w.api.doRTH({}); setTimeout(() => { w.S.home = { ...FAR17 }; gJ.open(); }, 5); });
  const outBtnJ = await btnJ, jnW = wait16(jn), jnF = await fire16(jn.w);
  const press17 = (name) => (w, api) => api.stop(name);
  const no17 = {
    stop: await chain16(far17(press17("STOP"))), pause: await chain16(far17(press17("PAUSE"))), holdPress: await chain16(far17(press17("HOLD"))),
    estop: await chain16(far17(press17("E-STOP"))), elsewhere: await chain16(far17((w) => { w.S.run = "idle"; })),
    command: await chain16(far17((w, api) => api.setPlanIntent("goto", null, []))), link: await chain16(far17((w) => { w.S.boot_id = "b2"; })),
    endPlan: await chain16(far17((w) => { w.S.completion = "loiter"; })), hold: await chain16(far17((w) => { w.S.behavior = "hold"; })),
  };
  const noBy = { stop: "STOP", pause: "PAUSE", holdPress: "HOLD", estop: "E-STOP", elsewhere: "her run stopped", command: "another command", link: "a new link",
                 endPlan: "End of plan", hold: "a hold" };
  const noWait = {}, noFire = {};
  for (const k of Object.keys(no17)) { noWait[k] = wait16(no17[k]); noFire[k] = await fire16(no17[k].w, (w) => { w.S.run = "running"; }); }
  // (the operator's own press and the low-fuel monitor's, withdrawn because home moved: answered withdrawn, said so - the
  // chain's retry and its words are not theirs; the monitor asks again itself, fuel_rth 8x. And with a plan UPLOADED by
  // the same ask: "another command" - the operator's word named first for every caller of the fence)
  const moved17 = (w) => { w.S.home = { ...FAR17 }; };
  const movedAndUpload17 = (w, api) => { moved17(w); api.setPlanIntent("survey", null, []); };
  const prOp = farWorld17({ S: S17q(), duringHomePlan: moved17 }), outPrOp = await prOp.api.doRTH({});
  const prMon = lowWorld17({ homePlan: homePlanFor17(), duringHomePlan: moved17 });
  const outPrMon = await prMon.api.doRTH({ why: LOWF, breakWhy: "fuel" });
  const p2Op = farWorld17({ S: S17q(), duringHomePlan: movedAndUpload17 }), outP2Op = await p2Op.api.doRTH({});
  const p2Mon = lowWorld17({ homePlan: homePlanFor17(), duringHomePlan: movedAndUpload17 });
  const outP2Mon = await p2Mon.api.doRTH({ why: LOWF, breakWhy: "fuel" });
  // BUSY'S WAIT (the Passage tab planning one): nothing in it - re-armed, its banner standing (17h); a plan uploaded in it
  // - the chain ends there, said in its banner's place; and a chain recorded meanwhile is left recorded by its timer
  const busy17w = () => chain16(farWorld17({ passageBusy: true, S: S17q({ status: { holding: true, fuel_l: 200 } }) }));
  const bzA = await busy17w(), bzAw = wait16(bzA);
  const bzU = await busy17w(), bzUw = wait16(bzU, (w, api) => api.setPlanIntent("survey", null, []));
  const bzF = await busy17w(), bzFw = wait16(bzF, (w, api) => api.set("rthChainFailed", true));
  // LATE'S WAIT (the chart read along the way home given up, 17v): a plan uploaded in it ends the chain, said in its banner's place
  const lt = await chain16(farWorld17({ S: S17q({ status: { holding: true, fuel_l: 200 } }), homePlan: late17 }));
  const ltW = wait16(lt, (w, api) => api.setPlanIntent("survey", null, []));
  const w17 = {
    press: [[prOp, outPrOp], [prMon, outPrMon]].every(([w, out]) => nt17(out).withdrawn === true && nt17(out).by === "home moved" && w.cmds.length === 0
             && (w.later || []).length === 0 && !w.api.st().rthChainFailed
             && said17(w) === "RTH withdrawn: home was moved while the way home was being planned. Nothing was sent."),
    pressBoth: [[p2Op, outP2Op], [p2Mon, outP2Mon]].every(([w, out]) => nt17(out).withdrawn === true && nt17(out).by === "another command" && w.cmds.length === 0
                 && said17(w) === "RTH withdrawn: this console commanded her elsewhere (survey) while the way home was being planned. Nothing was sent."),
    homeFar: hf.by === "home moved" && hf.sent === 0 && !hf.failed && hf.chained === true && hf.card && hf.later.length === 1 && hf.later[0].ms === 15000
             && WAIT_HOME.test(hf.said) && hf.logged === "home moved",
    homeFarAgain: hfW.rearmed && !hfW.failed && hfW.note === "" && hfW.up === hf.said && hfF.fires && hfF.asked === 2 && hfF.sent === 1 && !hfF.failed && hfF.P
                  && hfF.P.kind === "rth" && hfF.P.fromHere === true && distTo(hf.w.homeAsked[1].points[1], FAR17) < 1 && distTo(hfF.P.home, FAR17) < 1,
    homeNear: hn.by === "home moved" && hn.sent === 0 && !hn.failed && hn.chained === true && hn.later.length === 1 && WAIT_HOME.test(hn.said),
    homeNearAgain: hnW.rearmed && hnF.fires && hnF.asked === 1 && hnF.sent === 1 && !hnF.failed && hn.w.nogoAsked === 1 && hn.w.cmds[0][0] === "/api/cmd/rth"
                   && distTo(hn.w.cmds[0][1].route[hn.w.cmds[0][1].route.length - 1], NEAR17) < 1 && !hnF.P,
    escape: ec.by === "the guard's escape" && ec.sent === 0 && !ec.failed && ec.chained === true && ec.later.length === 1 && !ec.card && WAIT_ESC.test(ec.said)
            && ec.logged === "the guard's escape",
    escapeHold: ecW.rearmed && !ecW.failed && ecW.note === "" && !ecF.fires && ecF.sent === 0 && ecF.asked === 1,
    escapeNext: ecG.fires && ecG.asked === 2 && ecG.sent === 1 && !ecG.failed
                && ex.chained === true && exW.rearmed && exW.up === ex.said && exW.note === "" && !exW.failed && exG.fires && exG.asked === 2 && exG.sent === 1,
    notTaken: en.by === "the guard's escape" && !en.failed && en.chained === true && en.later.length === 1 && en.card
              && enW.rearmed && !enW.failed && enF.fires && enF.asked === 2 && enF.sent === 1,
    joined: nt17(outBtnJ).withdrawn === true && nt17(outBtnJ).by === "home moved" && jn.sent === 0 && !jn.failed && jn.later.length === 1
            && jn.asked === 1 && WAIT_HOME.test(jn.said) && jnW.rearmed && jnF.fires && jnF.asked === 2 && jnF.sent === 1,
    final: Object.keys(no17).every((k) => no17[k].by === noBy[k] && no17[k].sent === 0 && no17[k].failed && no17[k].later.length === 0 && !no17[k].card
                                          && /^RTH withdrawn: /.test(no17[k].said) && no17[k].logged === ""
                                          && !noWait[k].rearmed && noWait[k].note === "" && !noFire[k].fires && noFire[k].sent === 0)
           && no17.elsewhere.said === "RTH withdrawn: her run was stopped while the way home was being planned. Nothing was sent.",
    busyWait: bzA.later.length === 1 && !bzA.failed && bzAw.rearmed && !bzAw.failed && bzAw.note === "" && bzAw.up === bzA.said
              && /^End of plan RTH WAITING: home is 55\.0 km away, and a passage is being planned on the Passage tab/.test(bzA.said)
              && !bzUw.rearmed && bzUw.failed && bzUw.off === "another command" && bzUw.note === "" && bzUw.cards === 1
              && bzUw.up === "End of plan RTH is not asked again: this console commanded her elsewhere (survey) while it waited to be asked again. Nothing was sent."
              && !bzFw.rearmed && bzFw.failed && bzFw.note === "" && bzFw.off === null && bzFw.up === "" && bzFw.cards === 0
              && lt.later.length === 1 && !lt.failed && /^RTH WAITING: home is 55\.0 km away/.test(lt.said) && !ltW.rearmed && ltW.failed && ltW.note === ""
              && ltW.up === "End of plan RTH is not asked again: this console commanded her elsewhere (survey) while it waited to be asked again. Nothing was sent.",
  };
  check("17w. ⚠ WITHDRAWN, BUT NOT CALLED OFF: the chain's way home PLANNED FROM HERE withdrawn because HOME MOVED or by the "
        + "GUARD'S ESCAPE is asked again 15 s on, not recorded refused and not re-armed at once - said WAITING, the card still "
        + "promising it (not during an escape): a home moved and still past 50 km is planned as a passage again, to it, and "
        + "sent; one moved within 50 km is the boxed return; from an escape she took nothing chains off its hold and the plan "
        + "she is next commanded on goes home at its end; an escape she never took, the guard quiet since, she is sent; a chain "
        + "that JOINED the button's flight the same. STOP, PAUSE, HOLD, E-STOP, her run stopped from elsewhere, another command, "
        + "End of plan switched away, a new link and a hold still END it - recorded, not asked again, the card no longer "
        + "promising; the operator's press and the low-fuel monitor's are answered withdrawn, the chain's retry and words not "
        + "theirs - and by another command when a plan was uploaded by the same ask. And BUSY'S WAIT is fenced the same: a "
        + "plan uploaded in it ends the chain, said in its banner's place (LATE'S the same); one recorded meanwhile stays recorded, "
        + "its promise taken down",
        () => Object.values(w17).every(Boolean),
        () => JSON.stringify({ bad: Object.entries(w17).filter(([, v]) => !v).map(([k]) => k),
                               far: [hf.by, hf.failed, hf.later.map((t) => t.ms), hf.card, hf.said.slice(0, 100), [hfW.rearmed, hfF.fires, hfF.asked, hfF.sent]],
                               near: [hn.by, hn.failed, hn.later.length, [hnF.fires, hnF.asked, hnF.sent, hn.w.nogoAsked]],
                               escape: [ec.by, ec.failed, ec.chained, ec.later.length, ec.card, [ecW.rearmed, ecF.fires], [ecG.fires, ecG.asked, ecG.sent], [exW.rearmed, exW.up, exG.fires, exG.sent]],
                               notTaken: [en.by, en.failed, [enW.rearmed, enF.fires, enF.asked, enF.sent]],
                               joined: [nt17(outBtnJ), jn.failed, jn.later.length, jn.said.slice(0, 60), [jnF.fires, jnF.asked, jnF.sent]],
                               final: Object.fromEntries(Object.keys(no17).map((k) => [k, [no17[k].by, no17[k].failed, no17[k].later.length, noFire[k].fires]])),
                               both: [nt17(outP2Op).by, nt17(outP2Mon).by],
                               busy: [bzAw.rearmed, bzUw.failed, bzUw.off, bzUw.up.slice(-80), bzFw.rearmed, bzFw.note] }));

  // 17x. THE CHART READ STOPPED UNDER THE WAY HOME (2026-11-15, a SAFETY defect an adversarial review found): the page's
  // own coarse field home posted the console {cancel: id} for a read past its 60 tiles - and that read was this way
  // home's (the same line the other way: the same tiles, the same job - tests/passage_plan.js 16s drives the two against
  // the console's own job code). passagePlanFor answered "canceled" as a plain error, so past 60 tiles of way home (a
  // few hundred km) the end-of-plan chain was recorded REFUSED (rthChainFailed) and the monitor's latch kept: no way
  // home asked again. The
  // field sends no cancel now (the page's one takes back a withdrawn Plan passage's own ask - 17z); the console's door stays (a window on an older page, a request of the operator's own), so
  // the planner's answer to a read stopped under it is {late}. Here the planner ITSELF answers (passagePlanFor lifted,
  // the console's read answering "canceled" - every tile counted done, as corridor_status says a stopped read), and its
  // answer is handed to the far RTH: asked again by the chain and the monitor, the operator told to press again
  const logs17w = [];
  const planFor17w = new Function("fuelModel", "V", "roleSpeed", "nogoDR", "corridorGivenUp", "logClient", "corridorStart", "corridorWait",
    "passageHalfKm", "corridorSummary", "toCorridor", "updateTransitPanel", "render", "fmtMS",
    "let passageGen = 0, corridorRead = null;\n" + decl("CORRIDOR_WAIT_MAX_MS") + "\n" + grab("passagePlanFor") + "\nreturn passagePlanFor;")(
    () => ({ kind: "fuel" }), { SPEED_KN: { transit: 7 } }, () => "transit", () => ({ min: 3 }), () => {}, (k, dd) => logs17w.push([k, dd]),
    async () => ({ id: "h", state: "running", total: 70, done: 0, failed: [] }),
    async () => ({ id: "h", state: "canceled", total: 70, done: 70, failed: [] }),
    () => 25, () => "SUMMARY", (st) => st, () => {}, () => {}, (s) => s + "s");
  const stop17 = await planFor17w([{ ...HER17, port: true, t: 0 }, { ...HERE, port: true, t: 1 }], () => {}, () => false);
  const STOP17 = "the chart read along it was stopped by a cancel from elsewhere";
  const wCh = farWorld17({ S: S17q(HOLDING), homePlan: () => stop17 }); wCh.api.set("rthChained", true);
  const oChW = await wCh.api.doRTH({ chained: true });
  const wMon = lowWorld17({ homePlan: () => stop17 });
  const oMonW = await wMon.api.doRTH({ why: LOWF, breakWhy: "fuel" });
  const wOp = farWorld17({ homePlan: () => stop17 });
  const oOpW = await wOp.api.doRTH({});
  const opSaidW = said17(wOp), opCmdsW = wOp.cmds.length;
  wOp.homePlan = homePlanFor17();
  const oOpW2 = await wOp.api.doRTH({});
  const w17x = {
    planner: stop17 && stop17.late === true && stop17.kept === false && stop17.error === STOP17 && !stop17.plan
             && logs17w.some((l) => l[0] === "passage_plan" && l[1].state === "stopped" && l[1].id === "h"),
    chain: oChW === undefined && wCh.cmds.length === 0 && !wCh.api.st().rthChainFailed && (wCh.later || []).length === 1 && wCh.later[0].ms === 15000
           && said17(wCh) === "RTH WAITING: " + BODY17 + STOP17 + "; the way home is asked again in 15 s.",
    monitor: nt17(oMonW).late === true && !nt17(oMonW).refused && wMon.cmds.length === 0 && said17(wMon).indexOf("RTH WAITING: ") === 0
             && /stopped by a cancel from elsewhere; the way home is asked again in 15 s\.$/.test(said17(wMon)),
    operator: nt17(oOpW).late === true && !nt17(oOpW).refused && opCmdsW === 0
              && opSaidW === "RTH refused: " + BODY17 + STOP17 + ". Press RTH again to ask again.",
    again: oOpW2 === undefined && wOp.cmds.length === 1 && wOp.cmds[0][0] === "/api/cmd/rth",
  };
  check("17x. THE CHART READ STOPPED UNDER THE WAY HOME (a cancel put to the console from elsewhere): the planner itself "
        + "answers {error, late, kept: false} naming the cause, logged - and the far RTH is NOT refused for good: the "
        + "end-of-plan chain asked again 15 s on and not recorded refused, the low-fuel monitor told late (WAITING), the "
        + "operator told to press again - and a press after it plans and sends; nothing said kept",
        () => Object.values(w17x).every(Boolean),
        () => JSON.stringify({ bad: Object.entries(w17x).filter(([, v]) => !v).map(([k]) => k), planner: stop17,
                               chain: [oChW, wCh.api.st().rthChainFailed, (wCh.later || []).map((t) => t.ms), said17(wCh).slice(-110)],
                               mon: oMonW, op: [oOpW, opSaidW.slice(-110)], again: [oOpW2, wOp.cmds.length] }));

  // 17y. THE FIRST SECTION'S CHART READ, BOUNDED (2026-11-16). With the way home in, its send reads the chart along section 1
  // (sailSend -> ensureNogoCovers -> fetchENCBbox), and that read was a bare `fetch`: a console that never answered held
  // the send - sailBusy and the one flight home every later far RTH joins - for good, the chain neither failed nor asked
  // again, and a Stop released nothing (the fence was asked only after the awaits). Now the read is bounded
  // (tests/unread_water.js 7b) and handed the command's read record (commandReads): GIVEN UP, the send answers late -
  // the chain asked again 15 s on, not recorded refused, the monitor told late, the operator told to press again, each
  // said by that cause; a network failure of it was "refused", final for the chain. WAITED ON, a Stop or a fence that no
  // longer stands ends it at once: withdrawn, nothing sent, the flight and sailBusy free. And (the brief's second
  // neighbor) the post's reply LOST: "unknown" - the chain neither retried nor failed; asked again now, said so.
  // Every "never answers" world here is capped: a page that waits for good fails the check.
  const LATE17Y = "unanswered in 30 min";
  const giveUp17y = (w, api, opts) => { if (opts && opts.read) opts.read.late = LATE17Y; return false; };
  // a read that never answers - but ends when the command's read record says its press is gone (as corridorAsk's abort does)
  const hang17y = (w, api, opts) => new Promise((res) => {
    w.hung = (w.hung || 0) + 1;
    if (!opts || !opts.read || typeof opts.read.gone !== "function") return;      // (the old page: nothing ends it)
    const t = setInterval(() => { if (opts.read.gone()) { clearInterval(t); w.letGo = (w.letGo || 0) + 1; res(false); } }, 5);
  });
  const CAP17Y = 4000;
  const capped17y = (p) => { let t; return Promise.race([p, new Promise((r) => { t = setTimeout(() => r("CAPPED"), CAP17Y); })]).finally(() => clearTimeout(t)); };
  const SEC1 = "the first section of the way home as a passage could not be sent - the console gave no answer it could use to "
    + "the chart read along it (" + LATE17Y + ")";
  const gCh = farWorld17({ S: S17q(HOLDING), duringCover: giveUp17y }); gCh.api.set("rthChained", true);
  const ogCh = await capped17y(gCh.api.doRTH({ chained: true }));
  const gOp = farWorld17({ duringCover: giveUp17y });
  const ogOp = await capped17y(gOp.api.doRTH({}));
  const gMon = lowWorld17({ duringCover: giveUp17y });
  const ogMon = await capped17y(gMon.api.doRTH({ why: LOWF, breakWhy: "fuel" }));
  const gAl = arrived({ duringCover: giveUp17y }); gAl.api.set("rthChained", true);
  const ogAl = await capped17y(gAl.api.doRTH({ chained: true }));
  // ... hung, and a Stop pressed while it is waited on; and the fence (home moved) falling meanwhile
  const hSt = lowWorld17({ duringCover: hang17y });
  const phSt = capped17y(hSt.api.doRTH({ why: LOWF, breakWhy: "fuel" }));
  for (let i = 0; i < 30 && !hSt.hung; i++) await settle();
  hSt.api.stop("STOP");
  const ohSt = await phSt;
  const hHm = lowWorld17({ duringCover: hang17y });
  const phHm = capped17y(hHm.api.doRTH({ why: LOWF, breakWhy: "fuel" }));
  for (let i = 0; i < 30 && !hHm.hung; i++) await settle();
  hHm.S.home = east(HERE, 800);
  const ohHm = await phHm;
  // ... and the post's reply lost: the chain asked again, the monitor told so
  const lost17y = { ok: false, error: "no answer from the console after 15 s - it may or may not have been carried out", sent: true, refused: false };
  const uCh = farWorld17({ S: S17q(HOLDING), post: lost17y }); uCh.api.set("rthChained", true);
  const ouCh = await capped17y(uCh.api.doRTH({ chained: true }));
  const uMon = lowWorld17({ post: lost17y });
  const ouMon = await capped17y(uMon.api.doRTH({ why: LOWF, breakWhy: "fuel" }));
  // ... and that wait ENDED where its promise stood (the review of the merge of 2026-11-16: "unknown" waits in 813932e's
  // fenced retry since that merge, whose RTH_WAITING_RE did not match the lost reply's promise - the end was a 4 s note under
  // "it is asked again in 15 s"): End of plan switched to LOITER in the wait, the timer run - the chain recorded, the
  // promise replaced by its end. PROVEN BY MUTATION, sidecar ASV_HTML (2026-11-16): the promise unmatched again -> 17y (lostEnds).
  const uLo = farWorld17({ S: S17q(HOLDING), post: lost17y }); uLo.api.set("rthChained", true);
  const ouLo = await capped17y(uLo.api.doRTH({ chained: true }));
  const uLoWait = said17(uLo);
  uLo.S.completion = "loiter";
  if ((uLo.later || [])[0]) await uLo.later[0].fn();
  const free17y = (w) => w.api.st().homeFlight === null && w.api.st().sailBusy === false && !w.api.st().passageBusy;
  const w17y = {
    chain: ogCh === undefined && gCh.cmds.length === 0 && !gCh.api.st().rthChainFailed && (gCh.later || []).length === 1
           && (gCh.later || [])[0].ms === 15000 && free17y(gCh)
           && said17(gCh) === "RTH WAITING: home is 55.0 km away, and " + SEC1 + "; nothing was sent, and it is asked again in 15 s."
           && gCh.logs.some((l) => l[0] === "passage_rth" && l[1].late === true && l[1].ok === false),
    operator: nt17(ogOp).late === true && !nt17(ogOp).refused && gOp.cmds.length === 0 && free17y(gOp)
              && said17(gOp) === "RTH refused: home is 55.0 km away, and " + SEC1 + ". Nothing was sent: press RTH again - the console goes on reading the chart meanwhile, and keeps what it reads.",
    monitor: nt17(ogMon).late === true && gMon.cmds.length === 0 && free17y(gMon) && said17(gMon).indexOf("RTH WAITING: ") === 0,
    along: ogAl === undefined && gAl.cmds.length === 0 && !gAl.api.st().rthChainFailed && (gAl.later || []).length === 1
           && /^RTH WAITING: home is 60\.0 km away, and the first section of the way home along the passage could not be sent - the console gave no answer/.test(said17(gAl)),
    stop: ohSt !== "CAPPED" && nt17(ohSt).withdrawn === true && nt17(ohSt).by === "STOP" && hSt.cmds.length === 0 && hSt.letGo === 1
          && free17y(hSt) && /RTH withdrawn: STOP was pressed while the way home was being routed\. Nothing was sent\./.test(said(hSt)),
    fence: ohHm !== "CAPPED" && nt17(ohHm).withdrawn === true && nt17(ohHm).by === "home moved" && hHm.cmds.length === 0 && hHm.letGo === 1
           && free17y(hHm) && /RTH withdrawn: home was moved while the way home was being routed\. Nothing was sent\./.test(said(hHm)),
    lostChain: ouCh === undefined && uCh.cmds.length === 1 && !uCh.api.st().rthChainFailed && (uCh.later || []).length === 1
               && /RTH NOT ACKNOWLEDGED: .* - the way home as a passage, 55\.0 km\. If she did not take it, it is asked again in 15 s\.$/.test(said17(uCh)),
    lostMonitor: nt17(ouMon).unknown === true && uMon.cmds.length === 1,
    lostEnds: ouLo === undefined && /If she did not take it, it is asked again in 15 s\.$/.test(uLoWait) && (uLo.later || []).length === 1
              && uLo.api.st().rthChainFailed === true
              && /^End of plan RTH is not asked again: End of plan was changed to LOITER/.test(said17(uLo)),
  };
  check("17y. THE FIRST SECTION'S CHART READ HAS AN END: given up for no answer, the send answers LATE - the end-of-plan chain "
        + "(from here and along an arrived passage) asked again 15 s on and not recorded refused, the monitor told late, the "
        + "operator told to press again, each said by that cause, nothing sent, the flight home and sailBusy free; WAITED ON, "
        + "a Stop or a fence that no longer stands (home moved) ends it at once - withdrawn by what it names, nothing sent; "
        + "and the post's reply LOST is asked again by the chain and the monitor, said so",
        () => Object.values(w17y).every(Boolean),
        () => JSON.stringify({ bad: Object.entries(w17y).filter(([, v]) => !v).map(([k]) => k),
                               chain: [ogCh, gCh.cmds.length, gCh.api.st().rthChainFailed, (gCh.later || []).length, said17(gCh).slice(0, 200)],
                               op: [ogOp, said17(gOp).slice(-120)], mon: [ogMon, said17(gMon).slice(0, 60)],
                               along: [ogAl, gAl.cmds.length, gAl.api.st().rthChainFailed, (gAl.later || []).length, said17(gAl).slice(0, 160)],
                               stop: [ohSt, hSt.cmds.length, hSt.letGo, said(hSt).slice(-160)], fence: [ohHm, hHm.letGo, said(hHm).slice(-160)],
                               lost: [ouCh, uCh.cmds.length, (uCh.later || []).length, said17(uCh).slice(-120)], lostMon: ouMon,
                               lostEnds: [ouLo, uLoWait.slice(-60), (uLo.later || []).length, uLo.api.st().rthChainFailed, said17(uLo).slice(0, 120), (uLo.notes || []).slice(-1)] }));

  // 17z. THE OPERATOR'S PLAN MAKES WAY FOR THE WAY HOME (2026-12-11; open since the 2026-11-13 review). Plan passage holds the
  // one planner for as long as its chart read takes - up to 30 min - and the low-fuel monitor's far RTH waited "busy" behind
  // it the whole time, asked again every 15 s, while she surveyed on. The page's own planPassageNow runs here, its plan in
  // flight in the world's planner until it is withdrawn. The low-fuel RTH and the operator's press WITHDRAW it - said, its
  // read's ask taken back (by id: the console counts the asks on a read and stops it only when none is left) - and plan the
  // way home as soon as it has let the planner go; the end-of-plan chain waits for it as it did, the plan untouched. A Stop
  // pressed while it makes way withdraws the RTH, nothing planned; a plan that does not make way in PASSAGE_YIELD_MAX_MS
  // leaves the RTH "busy", once - and is still withdrawn when it ends.
  const own17 = (o) => Object.assign({ passageWps: [{ ...P2 }], ownPoints: [{ ...HER17, port: true, t: 0 }, { ...P2, port: true, t: 1 }],
                                        ownPlan: { plan: PLAN() } }, o || {});
  // (a deadline of the check's own: a page that never lets the planner go, or waits on it for good, is a FAIL, not a hang)
  const within17z = (p, ms) => Promise.race([p, new Promise((r) => globalThis.setTimeout(() => r("HUNG"), ms || 8000))]);
  const inFlight17z = async (w) => { const p = w.api.planPassageNow(); await settle(); await settle(); return { p, busy: w.api.st().passageBusy, run: !!w.api.ownRun() }; };
  const at17z = (w, re) => w.banners.findIndex((t) => re.test(t));
  const RE_PLANNING = /^Planning the way home as a PASSAGE/;
  // (a) the low-fuel RTH
  const zMon = lowWorld17(own17()), zMonF = await inFlight17z(zMon);
  const ozMon = await within17z(zMon.api.doRTH({ why: LOWF, breakWhy: "fuel" })); const ozMonP = await within17z(zMonF.p, 3000);
  // (b) the operator's press
  const zOp = farWorld17(own17()), zOpF = await inFlight17z(zOp);
  const ozOp = await within17z(zOp.api.doRTH({})); await within17z(zOpF.p, 3000);
  // (c) the end-of-plan chain: it waits, the plan untouched, and the plan then comes in as asked
  const zCh = farWorld17(own17({ rthChained: true,
    S: { armed: true, estop: false, run: "running", status: { holding: true, fuel_l: 200 }, wp_total: 9, home: { ...HERE }, home_source: null, completion: "rth" } }));
  const zChF = await inFlight17z(zCh);
  const ozCh = await within17z(zCh.api.doRTH({ chained: true }));
  const zChMid = { run: zCh.api.ownRun(), by: zCh.api.ownRun() && zCh.api.ownRun().by, busy: zCh.api.st().passageBusy, later: (zCh.later || []).map((t) => t.ms) };
  zCh.ownPlan.done = true; const ozChP = await within17z(zChF.p, 3000);
  // (d) a Stop pressed while the plan makes way
  const zSt = farWorld17(own17({ ownPlan: { plan: PLAN(), onGone: (w, api) => api.stop("STOP") } })), zStF = await inFlight17z(zSt);
  const ozSt = await within17z(zSt.api.doRTH({})); await within17z(zStF.p, 3000);
  // (e) a plan that does not make way in PASSAGE_YIELD_MAX_MS: the RTH busy, once; the plan withdrawn when it ends
  const zTo = farWorld17(own17({ ownPlan: { plan: PLAN(), ignoresGone: true } })), zToF = await inFlight17z(zTo);
  const pTo = zTo.api.doRTH({});
  for (let k = 0; k < 200 && !(zTo.yieldTimers || []).length; k++) await settle();
  const toTimers = (zTo.yieldTimers || []).map((t) => t.ms); if (zTo.yieldTimers && zTo.yieldTimers[0]) zTo.yieldTimers[0].fn();
  const ozTo = await within17z(pTo);
  const zToMid = { by: zTo.api.ownRun() && zTo.api.ownRun().by, busy: zTo.api.st().passageBusy, cancels: (zTo.corridorPosts || []).length };
  zTo.ownPlan.done = true; await within17z(zToF.p, 3000);
  const YIELD_MS = +(/const PASSAGE_YIELD_MAX_MS = (\d+);/.exec(H) || [])[1];
  const sentRth = (w) => w.cmds.filter((c) => c[0] === "/api/cmd/rth").length;
  const cancelOnly = (w) => JSON.stringify(w.corridorPosts || []) === JSON.stringify([{ cancel: "op-read" }]);
  const w17z = {
    inFlight: [zMonF, zOpF, zChF, zStF, zToF].every((f) => f.busy === true && f.run === true),
    monYields: ozMon === undefined && sentRth(zMon) === 1 && cancelOnly(zMon) && ozMonP !== "HUNG"
               && at17z(zMon, /^Passage NOT planned: withdrawn for the low-fuel RTH, which plans the way home as a passage - the planner takes one plan at a time\. The chart tiles already read are kept: press Plan passage again to plan it again\.$/) >= 0
               && at17z(zMon, /^Passage NOT planned: withdrawn/) < at17z(zMon, RE_PLANNING)
               && (zMon.homeAsked || []).length === 1 && zMon.homeAsked[0].busy === true && !/RTH WAITING|RTH not started/.test(said(zMon))
               && zMon.logs.some(([k, d]) => k === "plan_withdrawn" && d.what === "Plan passage" && d.by === "the low-fuel RTH" && d.read === "op-read")
               && zMon.logs.some(([k, d]) => k === "passage_rth" && d.state === "yield" && d.low_fuel === true)
               && zMon.api.ownRun() === null && zMon.api.st().passage === null,
    opYields: ozOp === undefined && sentRth(zOp) === 1 && cancelOnly(zOp) && (zOp.homeAsked || []).length === 1
              && at17z(zOp, /^Passage NOT planned: withdrawn for the RTH pressed, which plans the way home/) >= 0 && !/RTH not started/.test(said(zOp)),
    chainWaits: ozCh === undefined && zCh.cmds.length === 0 && !(zCh.homeAsked || []).length && !(zCh.corridorPosts || []).length
                && zChMid.run && zChMid.by === null && zChMid.busy === true && JSON.stringify(zChMid.later) === "[15000]"
                && /^End of plan RTH WAITING: home is 55\.0 km away, and a passage is being planned on the Passage tab/.test(said(zCh))
                && ozChP !== "HUNG" && zCh.api.st().passage === zCh.ownPlan.plan && at17z(zCh, /^PASSAGE PLANNED\./) >= 0
                && !/withdrawn/.test(said(zCh)) && !zCh.api.st().rthChainFailed,
    stopWithdraws: ozSt && ozSt.notTaken && ozSt.notTaken.withdrawn === true && zSt.cmds.length === 0 && !(zSt.homeAsked || []).length
                   && /RTH withdrawn: .* while the passage being planned made way for it\. Nothing was sent\./.test(said(zSt)) && cancelOnly(zSt),
    slowIsBusyOnce: toTimers.length === 1 && toTimers[0] === YIELD_MS && YIELD_MS > 0 && ozTo && ozTo.notTaken && ozTo.notTaken.busy === true
                    && zTo.cmds.length === 0 && !(zTo.homeAsked || []).length && /RTH not started: .* press RTH again in a moment\./.test(said(zTo))
                    && zToMid.by === "the RTH pressed" && zToMid.busy === true && zToMid.cancels === 0
                    && cancelOnly(zTo) && at17z(zTo, /^Passage NOT planned: withdrawn for the RTH pressed/) >= 0 && zTo.api.st().passage === null
                    && !zTo.api.st().passageBusy && zTo.api.ownRun() === null,
  };
  check("17z. THE OPERATOR'S PLAN MAKES WAY FOR THE WAY HOME: with Plan passage in flight, the LOW-FUEL RTH and the operator's "
        + "RTH press withdraw it - said, its read's ask taken back by id, logged - and the way home is planned and sent once it "
        + "has let the planner go, nothing said busy; the END-OF-PLAN CHAIN waits for it as before (WAITING, asked again 15 s "
        + "on, the plan untouched and kept when it comes in); a Stop pressed while it makes way withdraws the RTH, nothing "
        + "planned; a plan that has not made way in PASSAGE_YIELD_MAX_MS leaves the RTH BUSY, once, and is withdrawn when it ends",
        () => Object.values(w17z).every(Boolean),
        () => JSON.stringify({ bad: Object.entries(w17z).filter(([, v]) => !v).map(([k]) => k),
                               mon: [ozMon, sentRth(zMon), zMon.corridorPosts, said(zMon).slice(0, 260)], op: [ozOp, said(zOp).slice(0, 160)],
                               ch: [ozCh, zChMid, said(zCh).slice(0, 160)], st: [ozSt, said(zSt).slice(-200)],
                               to: [ozTo, toTimers, zToMid, said(zTo).slice(0, 240)] }));

  // ── 18. THE END OF A SECTION, SAID (2026-12-06, the planner follow-ups) ────────────────────────────────────────────
  // A section's end is a hold point (passageHoldTarget: the chart's model and the vessels not under way in the plan's read).
  // REFUSED, it was said in one fixed phrase - "the end of section N is not clear water to hold at" - that named no ship,
  // land or depth, where a Go-To's own refusal names its cause; now holdTarget's own words, of "the end of section N". HELD
  // OFF - moved to the nearest clear water, off a pier or a ship moored there - it was on no banner (the Intent card
  // alone); each send says it now on its banner: Sail's, the next section's sent ahead of her (a banner, then, not a
  // passing note), Continue's and the way home's.
  const SHIP18 = "AIS: TESTSHIP (132 x 22 m, stopped)", LV18 = world().level.say;
  const NO18 = { error: "the target sits in " + SHIP18 + " and nowhere within 150 m of it holds a boat clear", reason: { mode: "target" } };
  const W18 = world({ ht: NO18 }); await W18.api.sailPassage();
  const W18a = running({ ht: NO18 }); W18a.api.passageTick(W18a.S); await settle(); await settle();
  check("18. A SECTION'S END WITH NO CLEAR WATER TO HOLD AT IS REFUSED BY ITS CAUSE - the ship, in holdTarget's own words, of "
        + "'the end of section N' - on Sail's banner and on the next section's; nothing sent",
        () => W18.cmds.length === 0 && W18a.cmds.length === 0
              && W18.banners.slice(-1)[0] === "Passage NOT sailed: its first section could not be sent - the end of section 1 sits in "
                                              + SHIP18 + " and nowhere within 150 m of it holds a boat clear."
              && W18a.banners.some((b) => b.startsWith("PASSAGE: section 2 of 3 could NOT be planned - the end of section 2 sits in "
                                                       + SHIP18 + " and nowhere within 150 m of it holds a boat clear. ")),
        () => JSON.stringify({ sail: W18.banners.slice(-1), ahead: W18a.banners }));
  const HELD18 = { heldOff: { m: 300, kind: SHIP18 } };
  const SAY18 = (k) => "The end of section " + k + " sits in " + SHIP18 + " — held 0.3 km off it, at the nearest clear water.";
  const W18b = world({ ht: HELD18 }); await W18b.api.sailPassage();
  const W18c = running({ ht: HELD18 }); W18c.api.passageTick(W18c.S); await settle(); await settle();
  const W18d = waiting("holding", { ht: HELD18 }); await W18d.api.continuePassage();
  const W18e = outbound({ ht: HELD18 }); await W18e.api.doRTH({});
  const last18 = (w) => w.banners.slice(-1)[0] || "";
  check("18b. A SECTION'S END HELD OFF IS SAID ON A BANNER - where she holds, how far off and why: Sail's, the next section's "
        + "sent ahead of her (a banner, not the passing note it is with none held off - 5), Continue's and the way home's; each sent",
        () => [W18b, W18c, W18d, W18e].every((w) => w.cmds.length === 1)
              && last18(W18b).startsWith("PASSAGE UNDER WAY: section 1 of 3 sent (1 waypoints, planned at " + LV18 + "). " + SAY18(1) + " Each next ")
              && W18c.banners.includes("Passage: section 2 of 3 planned at " + LV18 + ", and sent ahead of her. " + SAY18(2))
              && !W18c.notes.some((n) => /section 2 of 3 planned/.test(n))
              && last18(W18d) === "PASSAGE CONTINUED: section 2 of 3 sent, planned at " + LV18 + ". " + SAY18(2)
              && last18(W18e).startsWith("RTH ALONG THE PASSAGE: home is 55.0 km away, ")
              && / the first sent \(\d+ waypoints, planned at /.test(last18(W18e))
              && last18(W18e).includes(", planned at " + LV18 + "). " + SAY18(1) + " Each next "),
        () => JSON.stringify({ sail: last18(W18b), ahead: [W18c.banners, W18c.notes], cont: last18(W18d), home: last18(W18e) }));
  // 18c (2027-01-02). A SECTION WITH LEGS INSIDE THE STANDOFF IS SAID, KEPT AND RECORDED. The planner counts them for every
  // route; a Go-To, an RTH, a Transit and an Upload say it, and a passage's sections dropped the count.
  const TIGHT18 = { tight: { insideStandoff: 2, unclearLegs: 1, unclearM: 3, standoffM: 12, bufferM: 3 } };
  const IN18 = { legs: 2, standoff_m: 12, unclear: 1, buffer_m: 3 };
  const SAYIN18 = (k) => "⚠ Section " + k + " has 2 leg(s) inside the 12.0 m transit standoff (no route at that clearance; on 1 of them the "
    + "planner's own route does not keep it, and passes inside your 3.0 m keep-clear buffer) — expect the guard to slow or hold her there.";
  const X18b = world({ ...TIGHT18 }); await X18b.api.sailPassage();
  const X18c = running({ ...TIGHT18, ht: HELD18 }); X18c.api.passageTick(X18c.S); await settle(); await settle();
  const X18d = waiting("holding", { ...TIGHT18 }); await X18d.api.continuePassage();
  const X18e = outbound({ ...TIGHT18 }); await X18e.api.doRTH({});
  const kept18 = (w, k) => { const P = w.api.st().mission.passage; return P && P.sections[k] && JSON.stringify(P.sections[k].inside); };
  const rec18 = (w, name) => w.logs.filter(([n, d]) => n === name && d.ok === true).map(([, d]) => JSON.stringify(d.inside));
  const same18 = JSON.stringify(IN18), line18 = X18b.api.sailLine(X18b.api.st().mission.passage);
  check("18c. A SECTION WITH LEGS INSIDE THE TRANSIT STANDOFF says so on the banner of each send - Sail's, the next section's "
        + "sent ahead of her (a banner, after where its end is held), Continue's and the way home's - on the Passage tab's "
        + "line while she sails it, on the plan's section and in each record; a section with none says and keeps nothing",
        () => [X18b, X18c, X18d, X18e].every((w) => w.cmds.length === 1)
              && last18(X18b).includes(", planned at " + LV18 + "). " + SAYIN18(1) + " Each next ")
              && X18c.banners.includes("Passage: section 2 of 3 planned at " + LV18 + ", and sent ahead of her. " + SAY18(2) + " " + SAYIN18(2))
              && last18(X18d) === "PASSAGE CONTINUED: section 2 of 3 sent, planned at " + LV18 + ". " + SAYIN18(2)
              && last18(X18e).includes(", planned at " + LV18 + "). " + SAYIN18(1) + " Each next ")
              && kept18(X18b, 0) === same18 && kept18(X18c, 1) === same18 && kept18(X18d, 1) === same18 && kept18(X18e, 0) === same18
              && rec18(X18b, "passage_sail").join() === same18 && rec18(X18c, "passage_section").join() === same18
              && rec18(X18d, "passage_continue").join() === same18 && rec18(X18e, "passage_rth").join() === same18
              && line18 === "sailing section 1 of 3 · planned at " + LV18 + " · ⚠ 2 leg(s) inside the standoff"
              && kept18(W18b, 0) === "null" && rec18(W18b, "passage_sail").join() === "null" && !/inside the/.test(last18(W18b))
              && !/standoff/.test(W18b.api.sailLine(W18b.api.st().mission.passage)),
        () => JSON.stringify({ sail: last18(X18b), ahead: X18c.banners, cont: last18(X18d), home: last18(X18e), line18,
                               kept: [kept18(X18b, 0), kept18(X18c, 1), kept18(X18d, 1), kept18(X18e, 0), kept18(W18b, 0)],
                               rec: [rec18(X18b, "passage_sail"), rec18(X18c, "passage_section"), rec18(X18d, "passage_continue"), rec18(X18e, "passage_rth")] }));

  // ── 19. WHO SENT EACH SECTION, AND WHAT HAPPENS AT THE END OF THE ROUTE IT SENT (2026-12-13, the plan of 2026-12-12) ──
  // TWO THINGS EVERY SECTION'S POST NOW CARRIES. (1) WHO SENT IT - routeCmd's third argument, the request headers the console
  // records (cmd, asv_console.py _order_source): the operator's press for Sail passage and Continue passage; the passage
  // itself for the next section sent ahead of her and for the rejoin at a Go-To's end; the way home's first section whoever
  // pressed or fired its RTH - the end-of-plan chain's "chain", the RTH button's "operator", and a doRTH handed no named
  // source (a click Event, a site nobody tagged) NONE AT ALL, which the console records as "unknown" - never the operator.
  // (2) WHAT HAPPENS AT ITS END - the body's `note`, which the console puts in place of "will station-keep at the end": a
  // passage's middle section does not end in a hold (the next is sent before she reaches it). Read from ONE case split,
  // sailEndKind, beside sailAtEnd's banners. ⚠ THE NUMBER IS THE SECTION THE ROUTE ENDS IN: appended, the route is what she
  // had left of the one before AND the next, so it is k + 1 for the section sent (P.sent after the post) - not sailLine's
  // "sailing section", which names the one she is on (19b holds the two apart). The way home's sections end at a fuel stop
  // too (homeSections keeps each section's end): its own clause, not the middle one (19d).
  // PROVEN BY MUTATION (2026-12-13, a sidecar page, one change at a time): sailSend sending no note -> 19a-19f; a fuel stop
  // given the middle clause -> 6, 16c, 19b, 19d, 19h; the last section not seen as the last -> 6, 13d, 16-16g; the number
  // off by one -> 19a-19c, 19f, 19g; the number taken from P.sec -> 19b, 19c, 19e; the way home not detected -> 19d, 19e;
  // its port-ended section given the middle clause -> 19d; resumeHeldLeg's re-post with no clause, and sailEndNoteFor's
  // clause for a route ending anywhere or after she left -> 19g; sailSend's source derived from `append` -> 19b-19f; the
  // passage's next section tagged operator -> 19b, 19e.
  {
    const MID = "ends at the end of passage section 1 of 3: the next section is sent before she reaches it; she holds there if it is not";
    const FUEL = "ends at the end of passage section 2 of 3, fuel stop P1: she holds there for Continue passage";
    const LAST = "ends at the end of passage section 3 of 3, the last: End of plan answers at the arrival";
    const H_FUEL = "ends at the end of section 1 of 3 home along the passage, fuel stop P1: she holds there for Continue passage";
    const H_MID = "ends at the end of section 1 of 2 home along the passage: the next section is sent before she reaches it; she holds there if it is not";
    const H_HOME = "ends at the end of section 2 of 2 home along the passage: she holds at home";
    const who = (c) => (c && c[2]) ? c[2].src + " | " + c[2].why : "none";

    // 19a. Sail passage: section 1 (a hold at its end), the operator's press
    const W19a = world(); await W19a.api.sailPassage();
    const c19a = W19a.cmds[0];
    check("19a. SAIL PASSAGE's section 1 says its end - the next section sent before she reaches it, she holds there if it "
          + "is not - and is the OPERATOR's: Sail passage",
          () => c19a && c19a[0] === "/api/cmd/transit" && c19a[1].note === MID && who(c19a) === "operator | Sail passage",
          () => JSON.stringify({ note: c19a && c19a[1].note, who: who(c19a) }));

    // 19b. the next section, appended ahead of her: the fuel stop at its end, the passage's own send - numbered k + 1 for
    //      the section sent, where sailLine at the post still names the section she is on
    const W19b = running();
    W19b.api.passageTick(W19b.S); await settle(); await settle();
    const c19b = W19b.cmds[0], P19b = W19b.api.st().mission.passage, line19b = W19b.api.sailLine(P19b);
    check("19b. THE NEXT SECTION, sent ahead of her, says the FUEL STOP at its end (she holds there for Continue passage) - "
          + "section 2, the one the route ends in (P.sent + 1), while sailLine still names section 1, the one she is on - and "
          + "is the PASSAGE's own send, naming it",
          () => c19b && c19b[1].note === FUEL && P19b.sent === 1 && /^sailing section 1 of 3 \(the next one sent\)/.test(line19b)
                && who(c19b) === "passage | the passage: section 2 of 3, sent before she reaches the end of section 1",
          () => JSON.stringify({ note: c19b && c19b[1].note, sent: P19b.sent, line: line19b, who: who(c19b) }));

    // 19c. Continue passage from the fuel stop: the last section, the operator's press - and End of plan named, never
    //      a return or a loiter it may no longer be (End of plan can be changed while she sails)
    const W19c = waiting("at_port", { asv: { ...P2 } });
    Object.assign(W19c.mission.passage, { sent: 1, sec: 1, end: { ...P2 } });
    await W19c.api.continuePassage();
    const c19c = W19c.cmds[0];
    check("19c. CONTINUE PASSAGE from the fuel stop sends the LAST section, which says End of plan answers at the arrival - "
          + "promising neither a return nor a loiter - and is the OPERATOR's: Continue passage",
          () => c19c && c19c[1].note === LAST && !/RTH|return|loiter/i.test(c19c[1].note)
                && who(c19c) === "operator | Continue passage, section 3 of 3",
          () => JSON.stringify({ note: c19c && c19c[1].note, who: who(c19c), banners: W19c.banners.slice(-1) }));

    // 19d. the way home: its first section ends at a fuel stop (its own clause), sent by whoever gave the RTH
    const W19d = outbound(); await W19d.api.doRTH({});
    const W19d2 = outbound(); await W19d2.api.doRTH({ issuer: { src: "operator", why: "RTH" } });
    const W19d3 = arrived(); await W19d3.api.doRTH({ chained: true });
    const c19d = W19d.cmds[0], c19d2 = W19d2.cmds[0], c19d3 = W19d3.cmds[0];
    check("19d. THE WAY HOME's first section, ending at a FUEL STOP, says so in the way home's words (not the middle "
          + "section's) - and carries the source of the RTH that sent it: the button's operator, the end-of-plan chain's "
          + "chain, and NONE for a doRTH handed no named source (recorded unknown - never the operator)",
          () => [c19d, c19d2, c19d3].every((c) => c && c[0] === "/api/cmd/rth" && c[1].note === H_FUEL)
                && who(c19d) === "none" && who(c19d2) === "operator | RTH"
                && who(c19d3) === "chain | End of plan RTH, at the end of the plan she flew",
          () => JSON.stringify([c19d, c19d2, c19d3].map((c) => c && [c[1].note, who(c)])));

    // 19e. on the way home: the last section, sent ahead of her - she holds at home; and its middle section's clause
    const W19e = homeWorld();
    W19e.api.passageTick(W19e.S); await settle(); await settle();
    const c19e = W19e.cmds[0], Hmid = homeWorld().mission.passage;
    check("19e. ON THE WAY HOME the last section, sent ahead of her, says she holds at home - the passage's own send - and "
          + "a middle section of it says the next is sent before she reaches its end",
          () => c19e && c19e[0] === "/api/cmd/rth" && c19e[1].note === H_HOME
                && who(c19e) === "passage | home along the passage: section 2 of 2, sent before she reaches the end of section 1"
                && Hmid.sections[0].end === "hold" && W19e.api.sailEndSay(Hmid, 0) === H_MID,
          () => JSON.stringify({ note: c19e && c19e[1].note, who: who(c19e), mid: W19e.api.sailEndSay(Hmid, 0) }));

    // 19f. the rejoin at a Go-To's end is the passage's own; a Continue after leaving it is the operator's
    const W19f = atGoToEnd(away({ confirm: false }));
    W19f.api.passageTick(W19f.S); await settle(); await settle();
    const c19f = W19f.cmds[0];
    const W19f2 = running({ asv: east(HERE, 3000) });
    Object.assign(W19f2.mission.passage, { state: "stopped", breakoff: { sec: 0, at: east(HERE, 7000), why: "a Go-To" } });
    W19f2.S.status.holding = true;
    await W19f2.api.continuePassage();
    const c19f2 = W19f2.cmds[0];
    check("19f. REJOINED at a Go-To's end by itself, the section is the PASSAGE's (in section 1 of 3); continued by the "
          + "operator after leaving it, the OPERATOR's - both saying the end of section 1",
          () => c19f && c19f2 && c19f[1].note === MID && c19f2[1].note === MID
                && who(c19f) === "passage | the passage rejoined in section 1 of 3, at the end of the Go-To given while she sailed"
                && who(c19f2) === "operator | Continue passage, section 1 of 3",
          () => JSON.stringify({ rejoin: c19f && [c19f[1].note, who(c19f)], cont: c19f2 && [c19f2[1].note, who(c19f2)] }));

    // 19g. a held section's remainder, handed back (resumeHeldLeg): the clause for a route ending where the passage's last
    //      send ended, nothing for any other - and resumeHeldLeg posts it on a held RTH or transit's remainder alone
    const W19g = running();
    const P19g = W19g.mission.passage, rest19 = [east(HERE, 16000), { ...P1 }];
    const g19 = { ends: W19g.api.sailEndNoteFor(rest19), elsewhere: W19g.api.sailEndNoteFor([east(HERE, 16000), east(HERE, 30000)]),
                  none: W19g.api.sailEndNoteFor([]) };
    P19g.state = "stopped"; g19.left = W19g.api.sailEndNoteFor(rest19);
    W19g.mission.passage = null; g19.noPassage = W19g.api.sailEndNoteFor(rest19);
    const leg19 = grab("resumeHeldLeg");
    check("19g. A HELD SECTION'S REMAINDER, HANDED BACK, says the end the section's own send said - for a route ending where "
          + "the passage's last send ended (within PASSAGE_END_M), and nothing for a route ending elsewhere, an empty one, a "
          + "passage she has left, or none sailed; and resumeHeldLeg asks it for a held RTH or transit and sends it as the note",
          () => g19.ends === MID && g19.elsewhere === null && g19.none === null && g19.left === null && g19.noPassage === null
                && /const pNote = \(beh === "rth" \|\| beh === "transit"\) \? sailEndNoteFor\(tail\) : null;/.test(leg19)
                && /\(beh === "rth" \|\| beh === "transit"\) \? \{route: tail, hold_clear_m: hc, coast_from_m: coast \? coast\.groundM : null,\s*\.\.\.\(pNote \? \{note: pNote\} : \{\}\)\}/.test(leg19)
                && /const r = await cmd\("\/api\/cmd\/" \+ beh, body, issuer\);/.test(leg19),
          () => JSON.stringify(g19));

    // 19h. the banners as she REACHES each end come from the same case split (sailEndKind): one change is made in one place
    const kinds19 = (() => { const w = world(), P = w.api.sailRecord(PLAN()), H = homeWorld().mission.passage;
      return [0, 1, 2].map((k) => w.api.sailEndKind(P, k)).concat([0, 1].map((k) => w.api.sailEndKind(H, k))); })();
    const at19 = grab("sailAtEnd"), say19 = grab("sailEndSay");
    check("19h. ONE CASE SPLIT: sailEndKind reads hold-ended / fuel stop / the last (a port: the arrival; home: home), and both "
          + "sailAtEnd's banners and the clause are keyed on it - neither asks a section's end for itself",
          () => JSON.stringify(kinds19) === '["next","fuel","arrival","next","home"]'
                && /const c = P\.sections\[P\.sent\], end = sailEndKind\(P, P\.sent\);/.test(at19)
                && /P\.state = end === "next" \? "holding" : end === "fuel" \? "at_port" : "done";/.test(at19)
                // (the arrival of a passage sailed for a plan says the plan is uploaded and started: 2026-12-24, tests/far_survey.js)
                && /showBanner\(then \? outboundArrivedSay\(then\.what, P\.sections\.length\) : end === "home" \?/.test(at19) && /: end === "arrival" \?/.test(at19) && /: end === "fuel" \?/.test(at19)
                && !/\.end === "/.test(at19.replace(/end === "(home|arrival|fuel|next)"/g, ""))
                && /end = sailEndKind\(P, k\)/.test(say19) && !/c\.end/.test(say19),
          () => JSON.stringify({ kinds19 }));
  }

  // ── 20. THE PASSAGE'S PROGRESS IN THE RECORD (2026-12-13) ──────────────────────────────────────────────────────────
  // client:passage_progress every PASSAGE_LOG_MS and at each new section, from a 60 s timer - the supervising window only,
  // while she sails a section of it under way and the passage owns the route, never while quiet. A FIVE-SECTION PASSAGE
  // of 10 km sections due east: a fuel stop (P1) at the end of the third, the arrival (P2) at the fifth. Section 2 sent;
  // she is 3 km into section 1 at 9.7 kn with 200 L aboard. The clock is the check's: passageProgress(P, now).
  {
    const E = (km) => east(HERE, km * 1000);
    const PLAN20 = () => ({ points: [{ ...HERE, port: true, t: 0 }, { ...E(30), port: true, t: 1 }, { ...E(50), port: true, t: 2 }],
      legs: [{ lengthM: 30000 }, { lengthM: 20000 }], twKn: 7, floorM: 3.15,
      sections: [sec(E(0), E(10)), sec(E(10), E(20)), sec(E(20), E(30), [], "port", 1), sec(E(30), E(40)), sec(E(40), E(50), [], "port", 2)],
      fuelLegs: [{ from: { t: 0 }, to: { t: 1 } }, { from: { t: 1 }, to: { t: 2 } }], fuel: [{ ok: true }, { ok: true }] });
    const ROUTE20 = [E(5), E(10), E(15), E(20)];                 // section 1's rest and section 2, in detail: the route aboard
    const sail20 = (o, pOver) => {
      const P = { ...world().api.sailRecord(PLAN20()), state: "running", sent: 1, sec: 0, base: 2, end: { ...E(20) }, route: ROUTE20.slice(), ...(pOver || {}) };
      return world(Object.assign({ mission: { passage: P }, runRoute: ROUTE20.slice(), wpIndex: 0, asv: E(3),
        S: { armed: true, estop: false, run: "running", status: { holding: false, fuel_l: 200, sog_kn: 9.7 }, wp_total: 4 } }, o || {}));
    };
    const progress = (w) => w.logs.filter((l) => l[0] === "passage_progress").map((l) => l[1]);
    const T0 = 1.8e12, MIN = 60000;
    const W = sail20();
    const P = W.mission.passage;
    // by hand: the route aboard - 2 km to her waypoint, then 5 + 5 + 5 km - and the three sections not yet sent, 30 km
    const lens = PLAN20().sections.map((c) => c.lengthM);
    const aboard = distTo(E(3), E(5)) + distTo(E(5), E(10)) + distTo(E(10), E(15)) + distTo(E(15), E(20));
    const left = aboard + lens[2] + lens[3] + lens[4], total = lens.reduce((a, b) => a + b, 0);
    const portM = aboard + lens[2];                              // to the fuel stop at the end of the third section
    const fuelPort = F.passageFuel(model, [{ lengthM: portM }], 7, 200)[0];
    const r1 = W.api.passageProgress(P, T0);
    const quiet1 = [1, 2, 3, 4].map((m) => W.api.passageProgress(P, T0 + m * MIN));          // the ticks inside five minutes
    W.asv = E(4.5); W.api.set("asv", W.asv);
    const r2 = W.api.passageProgress(P, T0 + 5 * MIN);                                        // five minutes: one more
    check("20. THE FIRST TICK POSTS ONE passage_progress, every figure as worked by hand - section 1 of five (sec 0, the "
          + "page's 0-based k), section 2 sent; the route aboard plus the three sections not sent; the fuel stop P1 and the "
          + "fuel she reaches it with by the passage's own rule at the plan's 7 kn; made_kn null on the first. Ticks inside "
          + "five minutes post nothing; at five minutes one more, made_kn the distance made over the time",
          () => r1 && r1.id === P.id && r1.way === "passage" && r1.state === "running" && r1.sec === 0 && r1.sent === 1 && r1.n === 5
                && r1.total_m === Math.round(total) && r1.left_m === Math.round(left) && r1.made_m === Math.round(total - left)
                && Math.abs(r1.made_m - 3000) <= 2 && r1.port_m === Math.round(portM) && r1.port === "P1"
                && r1.sog_kn === 9.7 && r1.made_kn === null && r1.plan_kn === 7 && r1.eta_made_s === null
                && r1.eta_plan_s === Math.round(left / (7 * 0.514444)) && r1.fuel === 200
                && r1.fuel_port === +fuelPort.arrive.toFixed(1) && r1.fuel_ok === true && r1.override === false
                && quiet1.every((x) => x === null) && progress(W).length === 2
                && r2 && r2.made_kn === +((r2.made_m - r1.made_m) / 300 / 0.514444).toFixed(2) && Math.abs(r2.made_kn - 9.72) < 0.02
                && Math.abs(r2.eta_made_s - r2.left_m / (r2.made_kn * 0.514444)) <= 3,   // (made_kn here is rounded)
          () => JSON.stringify({ r1, quiet1, r2: r2 && [r2.made_m, r2.made_kn, r2.eta_made_s], want: [Math.round(left), Math.round(portM), +fuelPort.arrive.toFixed(1)] }));

    // 20b. a new section posts at the next tick, whatever the time; and a record across an append has no made_kn
    P.sec = 1; W.wpIndex = 2;
    const r3 = W.api.passageProgress(P, T0 + 6 * MIN);
    const r3b = W.api.passageProgress(P, T0 + 7 * MIN);
    P.sent = 2;                                                  // the next section appended (the route aboard is longer now)
    const r4 = W.api.passageProgress(P, T0 + 11 * MIN + 1);
    check("20b. SHE ENTERS SECTION 2: posted at the next tick though five minutes have not passed (sec 1), and not again a "
          + "minute later; a record whose last one was of another send (an append between them) has made_kn null",
          () => r3 && r3.sec === 1 && r3b === null && r4 && r4.sent === 2 && r4.made_kn === null && r4.eta_made_s === null
                && r3.made_kn !== null,
          () => JSON.stringify({ r3: r3 && [r3.sec, r3.made_kn], r3b, r4: r4 && [r4.sent, r4.made_kn] }));

    // 20c. what posts nothing - each from a fresh world, its first tick
    const none = {
      notSupervising: sail20({ sup: false }),
      holding: sail20({ S: { armed: true, estop: false, run: "running", status: { holding: true, fuel_l: 200 }, wp_total: 4 } }),
      paused: sail20({ S: { armed: true, estop: false, run: "paused", status: { holding: false, fuel_l: 200 }, wp_total: 4 } }),
      quiet: sail20({ S: { armed: true, estop: false, run: "running", log_quiet: true, status: { holding: false, fuel_l: 200 }, wp_total: 4 } }),
      atPort: sail20({}, { state: "at_port" }), done: sail20({}, { state: "done" }), holdingState: sail20({}, { state: "holding" }),
      stopped: sail20({}, { state: "stopped", breakoff: { sec: 0, at: E(3), why: "a Go-To", rejoin: true } }),
      diverted: sail20({}, { state: "diverted", breakoff: { sec: 0, at: E(3), why: "a diversion" } }),
      // THE GUARD OWNS THE ROUTE: she flies its hold, two points, not the passage's four
      guardOwns: sail20({ runRoute: [E(3.1), E(3.2)], S: { armed: true, estop: false, run: "running", status: { holding: false, fuel_l: 200 }, wp_total: 2 } }),
      busy: sail20(),
    };
    none.busy.api.set("sailBusy", true);
    const noneOut = Object.fromEntries(Object.entries(none).map(([k, w]) => [k, [w.api.passageProgress(w.mission.passage, T0), progress(w).length]]));
    check("20c. NOTHING IS POSTED from a window that does not supervise, while she holds (at a section's end, or the record "
          + "says holding), while her run is paused, while the recording is quiet, at a fuel stop, after the arrival, left "
          + "for a Go-To or diverted, while a section is being sent - or while THE GUARD OWNS THE ROUTE (she flies its hold: "
          + "sailLeftM would measure that)",
          () => Object.values(noneOut).every(([r, n]) => r === null && n === 0),
          () => JSON.stringify(noneOut));

    // 20d. no fuel reading; the energy override; no fix of her own
    const noLevel = sail20({ S: { armed: true, estop: false, run: "running", status: { holding: false, sog_kn: 9.7 }, wp_total: 4 } });
    const rN = noLevel.api.passageProgress(noLevel.mission.passage, T0);
    const ovr = sail20({ S: { armed: true, estop: false, run: "running", status: { holding: false, fuel_l: 200, unlimited_energy: true, sog_kn: 9.7 }, wp_total: 4 } });
    const rO = ovr.api.passageProgress(ovr.mission.passage, T0);
    const ovrPort = F.passageFuel(model, [{ lengthM: portM }], 7, model.full)[0];
    const noFix = sail20({ asv: null });
    const rF = noFix.api.passageProgress(noFix.mission.passage, T0);
    const nan = (r) => Object.values(r || {}).some((v) => typeof v === "number" && !Number.isFinite(v));
    check("20d. NO FUEL READING: the three fuel fields null and the rest stand; THE ENERGY OVERRIDE: judged as Continue's "
          + "refusal judges it, from a full tank, and said (override); NO FIX OF HER OWN: left_m, made_m, port_m and both "
          + "ETAs null - never the 0 sailLeftM answers there, which would claim the section sailed - and no field NaN",
          () => rN && rN.fuel === null && rN.fuel_port === null && rN.fuel_ok === null && rN.left_m === Math.round(left)
                && rO && rO.override === true && rO.fuel === model.full && rO.fuel_port === +ovrPort.arrive.toFixed(1) && rO.fuel_ok === true
                && rF && rF.left_m === null && rF.made_m === null && rF.port_m === null && rF.eta_plan_s === null
                && rF.eta_made_s === null && rF.fuel === null && rF.total_m === Math.round(total) && rF.port === "P1"
                && !nan(rN) && !nan(rO) && !nan(rF),
          () => JSON.stringify({ rN: rN && [rN.fuel, rN.fuel_port, rN.fuel_ok], rO: rO && [rO.override, rO.fuel, rO.fuel_port], rF }));

    // 20e. a way home the low-fuel monitor sent: the floor rule, as Continue's refusal; the same tank without it: 20%
    const lowLv = 30;                                            // reaches P1 above the floor, under the 20% reserve
    const low = sail20({ S: { armed: true, estop: false, run: "running", status: { holding: false, fuel_l: lowLv }, wp_total: 4 } }, { lowFuel: true, kind: "rth" });
    const rL = low.api.passageProgress(low.mission.passage, T0);
    const plain = sail20({ S: { armed: true, estop: false, run: "running", status: { holding: false, fuel_l: lowLv }, wp_total: 4 } });
    const rP = plain.api.passageProgress(plain.mission.passage, T0);
    const arr20 = F.passageFuel(model, [{ lengthM: portM }], 7, lowLv)[0].arrive;
    check("20e. A WAY HOME THE LOW-FUEL MONITOR SENT is judged by the floor rule, as Continue's refusal judges it - it "
          + "reaches P1 above the floor - and says it is the way home; the same tank on an ordinary passage is short of 20%",
          () => arr20 > model.floor && arr20 < model.floor + model.reserve
                && rL && rL.way === "home" && rL.fuel_ok === true && rP && rP.way === "passage" && rP.fuel_ok === false,
          () => JSON.stringify({ arrive: arr20, floor: model.floor, reserve: model.reserve, low: rL && rL.fuel_ok, plain: rP && rP.fuel_ok }));

    // 20k. AT THE START the route aboard (the detailed plan) is a little longer than the coarse lengths: made_m clamped at 0
    const W20k = sail20({ asv: E(-0.5) });
    const r20k = W20k.api.passageProgress(W20k.mission.passage, T0);
    check("20k. AT THE START the detailed route aboard reads a little longer than the coarse plan's lengths it replaces - "
          + "made_m is 0, never below it, and left_m is what is left",
          () => r20k && r20k.made_m === 0 && r20k.left_m > r20k.total_m,
          () => JSON.stringify(r20k && [r20k.made_m, r20k.left_m, r20k.total_m]));

    // 20f. the card's figure for the route aboard: from its memo only - fresh and for this route
    const memoOf = (fp, ir) => { const w = sail20({ fuelProj: fp, ir }); return w.api.passageProgress(w.mission.passage, T0); };
    const IR = [{ lat: 1, lon: 1 }];
    const m1 = memoOf({ at: T0 - 5000, route: IR, val: { levelEnd: 150.2 } }, IR);
    const m2 = memoOf({ at: T0 - 40000, route: IR, val: { levelEnd: 150.2 } }, IR);
    const m3 = memoOf({ at: T0 - 5000, route: [{ lat: 2, lon: 2 }], val: { levelEnd: 150.2 } }, IR);
    check("20f. THE CARD'S FIGURE for the route aboard comes from its memo (fuelProj) when that is fresh and was walked for "
          + "this route - never walked again here; a stale memo or another route's gives null",
          () => m1 && m1.fuel_route_end === 150.2 && m2 && m2.fuel_route_end === null && m3 && m3.fuel_route_end === null,
          () => JSON.stringify([m1 && m1.fuel_route_end, m2 && m2.fuel_route_end, m3 && m3.fuel_route_end]));

    // 20g. THE WORDS AND THE FIELDS, one fixed list: the record's keys exactly, and its text
    const WT20 = sail20();
    WT20.dom["#mi_toend"] = { textContent: "  47.0 km\n · ~1h 21m " };
    WT20.dom["#mi_fuel"] = { textContent: "~12.3 L · 180.0 L (72%) left" };
    const rT = WT20.api.passageProgress(WT20.mission.passage, T0);
    const KEYS20 = ["id", "way", "state", "sec", "sent", "n", "total_m", "left_m", "made_m", "port_m", "port", "sog_kn", "made_kn",
                    "plan_kn", "eta_made_s", "eta_plan_s", "fuel", "fuel_port", "fuel_ok", "override", "fuel_wind", "fuel_route_end", "text"];
    check("20g. THE FIELDS AND THE WORDS, one fixed list: the record's keys exactly these (no `kind`, which the server renames; "
          + "no t or iso, the record's own stamp), and its text the passage's line with the card's to-end and fuel",
          () => rT && JSON.stringify(Object.keys(rT)) === JSON.stringify(KEYS20)
                && rT.text === "sailing section 1 of 5 (the next one sent) · route aboard to its end 47.0 km · ~1h 21m · fuel ~12.3 L · 180.0 L (72%) left"
                && r1.text === "sailing section 1 of 5 (the next one sent)",
          () => JSON.stringify({ keys: rT && Object.keys(rT), text: rT && rT.text }));

    // 20h-20j. the timer, the tick, and the latch at a wake
    const WK = sail20();
    const k1 = WK.api.passageProgress(WK.mission.passage, T0);
    const k2 = WK.api.passageProgress(WK.mission.passage, T0 + MIN);           // nothing: inside five minutes
    WK.api.logWakeTick({ log_quiet: true }); WK.api.logWakeTick({ log_quiet: false });
    const k3 = WK.api.passageProgress(WK.mission.passage, T0 + 2 * MIN);       // the wake: at the next tick
    WK.api.logWakeTick({ boot_id: "one" }); WK.api.passageProgress(WK.mission.passage, T0 + 3 * MIN);
    const n3 = progress(WK).length;
    WK.api.logWakeTick({ boot_id: "two" });                                     // a console started again
    const k4 = WK.api.passageProgress(WK.mission.passage, T0 + 4 * MIN);
    check("20h. THE LATCH AT A WAKE: after the recording wakes from quiet - and after a new console boot id - the record "
          + "follows at the next tick, not five minutes later (logWakeTick resets it with the others)",
          () => k1 && k2 === null && k3 && n3 === 2 && k4 && progress(WK).length === 3,
          () => JSON.stringify({ k1: !!k1, k2, k3: !!k3, n3, k4: !!k4 }));
    const conn20 = grab("connect"), tick20 = grab("passageProgressTick"), wake20 = grab("logWakeTick");
    check("20i. WIRED: a 60 s timer in connect() asks the passage on the plan (passageProgressTick) - nothing on the frame - "
          + "and logWakeTick resets the latch behind a typeof (two suites lift it without it), after `if(!woke) return;`",
          () => /\n\s*setInterval\(passageProgressTick, 60000\);/.test(conn20)
                && /passageProgress\(mission && mission\.passage\)/.test(tick20)
                && /if\(!woke\) return;[\s\S]*if\(typeof passageProgressWake === "function"\) passageProgressWake\(\);/.test(wake20)
                && !/passageProgress\(/.test(grab("passageTick")) && !/passageProgress\(/.test(grab("onState")),
          () => "");
  }

  console.log("\n" + (fails ? fails + " CHECK(S) FAILED (" + ran + " ran)" : "all checks passed (" + ran + ")"));
  process.exit(fails ? 1 : 0);
})();
