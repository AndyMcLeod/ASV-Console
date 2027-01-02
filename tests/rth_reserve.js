// tests/rth_reserve.js - the RTH reserve: what she is to have left on arrival home, set on the Survey card.
//
// THE ASK (the operator, 2026-12-28): "RTH fuel levels appear to be hard coded at 30%. Add a control on the Survey card so
// the user may adjust this value." The figure in the code was 20% of the tank (static/js/fuel.js); the 28% a tile sortie is
// planned to come home with is that and the tiles' own margin.
//
// THE RULE (static/js/fuel.js RESERVE, reservePctOf, energyModel, reserveFracOf, reservePctSay, reserveChange,
// reserveNewWatch, reserveSay; static/asv.html reservePctNow, fuelModel, fuelTick, reserveAsk, setReserve, reserveShown,
// reserveFollows, passageJudge; asv_console.py _reserve_pct, plan_reserve_pct, check_plan_body, load_mission, save_mission,
// Engine.state). One setting of the plan, whole percent from 5 to 50, 20 where a plan holds none. Every rule that keeps
// fuel back reads it off the energy model, so there is no second figure. The console publishes the stored plan's on every
// frame, and the frame is what a window judges her by: a window that loaded its plan before another window's change
// follows it, and a page just opened does not send her home on the default while its plan is still loading. A change that
// would send her home at once, or take home out of range so that she would only be alerted, is asked about first. And a
// change of the reserve is a new watch: the point has moved, so a crossing answered at the old one does not answer the new.
//
// The tiles' side is tests/survey_tiles.js 5b, 5e2, 5e3, 8b and tests/tile_card.js 12u, 12v; the card's row is
// tests/path_card.js 13c; the words that name the percentage are tests/passage_plan.js 18 and tests/passage_sail.js 2.
//
// DRIVEN: the module itself; the page's own functions named above, with fuelWatchAt, fuelOutOfRangeSay, fuelReserveOf,
// homeHowSay, fuelFmt and fuelProjection, lifted out of static/asv.html over a stubbed world; and a real asv_console.py,
// imported by a spawned python.
//
//   node tests/rth_reserve.js      # exit 0 = pass, 1 = fail   (stdlib Node; spawns python for 12)
//   ASV_APP=<copy of the tree> node tests/rth_reserve.js
//
// PROVEN BY MUTATION: every check was run against a mutant of the code it guards, on a sidecar copy, never the files in place.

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
const cp = require("child_process");
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const H = fs.readFileSync(process.env.ASV_HTML || path.join(APP, "static", "asv.html"), "utf8").split("\r\n").join("\n");
const PY = fs.readFileSync(path.join(APP, "asv_console.py"), "utf8").split("\r\n").join("\n");
const F = require(path.join(APP, "static", "js", "fuel.js"));
const { fmtVol } = require(path.join(APP, "static", "js", "units.js"));

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok = false, note = "";
  try { ok = !!(typeof cond === "function" ? cond() : cond); note = typeof detail === "function" ? detail() : (detail || ""); }
  catch (e) { ok = false; note = "THREW " + (e && e.message ? e.message : e); }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + note + "]" : ""));
  if (!ok) fails++;
}
const J = (x) => JSON.stringify(x), same = (a, b) => J(a) === J(b);
function grab(name) {
  const m = new RegExp("^(async )?function " + name + "\\(", "m").exec(H);
  if (!m) throw new Error("test setup: function " + name + " not found in static/asv.html (renamed?)");
  return H.slice(m.index, braceEnd(H, H.indexOf("{", H.indexOf("){", m.index))) + 1);
}
function braceEnd(S, k) {
  let depth = 0;
  for (;;) { const c = S[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) return k; } k++; }
}
function decl(re) {
  const m = H.match(re);
  if (!m) throw new Error("test setup: declaration not found: " + re);
  return m[0];
}
const vessel = (id) => JSON.parse(fs.readFileSync(path.join(APP, "vessels", id + ".json"), "utf8"));
const DIESEL = vessel("drix08_em712"), PACK = vessel("zboat_1800hs");
const highOf = (v) => v.propulsion.speeds_kn.high;

// ── 1. the module ───────────────────────────────────────────────────────────────────────────────
{
  const inn = [20, "20", 5, 50, " 35 ", 24.5, "24.4", 4.9, 50.1, 0, -20, "", "  ", "abc", null, undefined, NaN, Infinity, true, {}];
  const out = inn.map(F.reservePctOf);
  check("1. A RESERVE AS TYPED, or as a plan or a frame holds it: whole percent, halves up, from 5 to 50; anything else is none - "
        + "blank, text, 4.9, 50.1, no number at all",
        () => same(out, [20, 20, 5, 50, 35, 25, 24, null, null, null, null, null, null, null, null, null, null, null, null, null])
              && F.RESERVE.DEFAULT_PCT === 20 && F.RESERVE.MIN_PCT === 5 && F.RESERVE.MAX_PCT === 50,
        () => J(out));

  const m = (v, p) => F.energyModel(v, highOf(v), p);
  const d20 = m(DIESEL), d35 = m(DIESEL, 35), dBad = m(DIESEL, 70), b20 = m(PACK), b25 = m(PACK, 25);
  const span = b20.full - b20.floor;
  check("2. THE MODEL CARRIES IT, on both kinds of hull: 35% of a 250 L tank is 87.5 L, 25% of a pack is a quarter of what is above "
        + "its alarm; none given, or one that is not a reserve, is 20%; the words name the model's own",
        () => d20.full === 250 && Math.abs(d20.reserve - 50) < 1e-9 && Math.abs(d35.reserve - 87.5) < 1e-9 && Math.abs(dBad.reserve - 50) < 1e-9
              && Math.abs(b20.reserve - 0.2 * span) < 1e-9 && Math.abs(b25.reserve - 0.25 * span) < 1e-9 && b20.floor > 0
              && Math.abs(F.reserveFracOf(d35) - 0.35) < 1e-9 && Math.abs(F.reserveFracOf(b25) - 0.25) < 1e-9 && Number.isNaN(F.reserveFracOf(null))
              && same([d20, d35, b25].map(F.reservePctSay), ["20%", "35%", "25%"]),
        () => J([d20.reserve, d35.reserve, b20.reserve, b25.reserve]));
  const legs = [{ lengthM: 200 * 1852 }], used = F.passageFuel(d20, legs, 7, 250)[0].used;
  const at = (p, level) => F.passageFuel(m(DIESEL, p), legs, 7, level)[0].ok;
  check("2b. ... AND THE RULES THAT KEEP FUEL BACK FOLLOW IT: the RTH point is the reserve and the way home; home is out of range "
        + "where a full tank does not cover both; a passage's leg arrives with it or is short",
        () => Math.abs(F.rthLevel(d20, 11) - 61) < 1e-9 && Math.abs(F.rthLevel(d35, 11) - 98.5) < 1e-9
              && F.fuelWatch(d20, 180, null).mode === "rth" && F.fuelWatch(d35, 180, null).mode === "alert" && Math.abs(F.fuelWatch(d35, 180, null).level - 87.5) < 1e-9
              && at(20, used + 60) === true && at(35, used + 60) === false && at(35, used + 90) === true,
        () => J([F.rthLevel(d35, 11), F.fuelWatch(d35, 180, null), used]));

  const W = (mode) => ({ mode }), send = { send: true }, quiet = { send: false };
  check("3. WHAT A CHANGE DOES TO HER NOW: sends her home; takes home out of range, where it was in; or neither - home out of range "
        + "already, or brought back in, is not asked about",
        () => same([F.reserveChange(W("rth"), W("rth"), send), F.reserveChange(W("rth"), W("alert"), quiet), F.reserveChange(W("alert"), W("alert"), quiet),
                    F.reserveChange(W("alert"), W("rth"), quiet), F.reserveChange(W("rth"), W("rth"), quiet), F.reserveChange(null, W("alert"), null)],
                   ["send", "alert", "", "", "", ""]),
        () => "");
  check("3b. IS A CHANGE A NEW WATCH: raised, at once; lowered, once she is above the new point, and not with her still below it; "
        + "none to compare with, or the same, is no change",
        () => same([F.reserveNewWatch(50, 87.5, 60, 98.5), F.reserveNewWatch(50, 47.5, 60, 58.5), F.reserveNewWatch(50, 47.5, 58, 58.5), F.reserveNewWatch(50, 47.5, 58.5, 58.5),
                    F.reserveNewWatch(50, 50, 60, 61), F.reserveNewWatch(null, 50, 60, 61), F.reserveNewWatch(50, 47.5, null, 58.5), F.reserveNewWatch(50, 87.5, null, null),
                    F.reserveNewWatch(50, 50, 62, 61)],
                   [true, true, false, false, false, false, false, true, false]),
        () => "");

  // the line under the field, every sentence it can say
  const L = (x) => Math.round(x) + " L", Vf = (x) => x.toFixed(1) + " V";
  const says = [
    F.reserveSay({ model: null }, L),
    F.reserveSay({ model: d20, w: null, level: 200 }, L),
    F.reserveSay({ model: d20, w: { mode: "rth", level: 104 }, need: 54, level: 180, tilePct: 28 }, L),
    F.reserveSay({ model: d35, w: { mode: "rth", level: 142 }, need: 54, level: null, tilePct: 41.5 }, L),
    F.reserveSay({ model: d35, w: { mode: "alert", level: 87.5 }, need: 180, level: 180 }, L),
    F.reserveSay({ model: d35, w: { mode: "alert", level: 87.5 }, need: 180, level: 180, override: true, tilePct: 41.5 }, L),
    F.reserveSay({ model: { kind: "battery", full: 29, floor: 21, reserve: 2 }, w: { mode: "rth", level: 23.5 }, need: 0.5, level: 27 }, Vf),
  ];
  check("4. THE LINE UNDER THE FIELD, word for word: no energy model; no level or no position; the RTH point with what it is made "
        + "of; what a tile comes home with, where there is an area; home out of range and the override, both in the warning color; a pack",
        () => same(says, [
          { say: "This vessel's file carries no energy model, so nothing is kept back.", warn: false },
          { say: "Home with 50 L left.", warn: false },
          { say: "RTH point now 104 L: 54 L to get home, with 50 L left. A tile is sized to come home with about 28%.", warn: false },
          { say: "Home with 88 L left. A tile is sized to come home with about 42%.", warn: false },
          { say: "Home is out of range: she is alerted at 88 L and NOT sent home.", warn: true },
          { say: "NOT MONITORED: the energy override is on. A tile is sized to come home with about 42%.", warn: true },
          { say: "RTH point now 23.5 V: 0.5 V to get home, with 23.0 V (its 21 V alarm and 25% of the pack above it) left.", warn: false }]),
        () => J(says));
}

// ── the page, over a stubbed world ──────────────────────────────────────────────────────────────
const num = (re) => +(re.exec(H) || [])[1];
const AT_HOME_M = num(/^const FUEL_AT_HOME_M = ([\d.]+);/m), RTH_MAX_M = 10 * num(/^const NOGO_RADIUS_M = ([\d.]+);/m);
const FNS = ["reservePctNow", "fuelModel", "fuelWatchAt", "fuelTick", "stoodDownAt", "fuelOutOfRangeSay", "fuelReserveOf", "homeHowSay", "fuelFmt",
             "fuelSay", "fuelPillLine", "reserveAsk", "setReserve", "reserveShown", "reserveFollows", "passageJudge"];
/**
 * A window of the page: the DriX (250 L) with `need` liters to get home, `m` meters away. `frame(level, o)` is one state
 * frame: the monitor, then what follows the reserve, as onState runs them. The console publishes the reserve of the last
 * plan saved to it (`w.console`), as the frame's `reserve_pct`; null is one that has read no plan.
 */
const world = (o) => {
  const w = Object.assign({ v: DIESEL, need: 11, m: 5000, far: null, sup: true, confirm: true, console: 20, plan: 20, level: 200, asv: { lat: 0.01, lon: 0 },
    bounded: false, conflict: false, passage: null, focus: null, saves: 0, sent: [], banners: [], notes: [], logs: [], asked: [], draws: 0, clock: 1e6 }, o || {});
  w.S = Object.assign({ armed: true, estop: false, run: "running", behavior: "survey", home: { lat: 0, lon: 0 }, boot_id: "b1", reserve_pct: w.console,
                        status: { fuel_l: w.level } }, w.S || {});
  const mkEl = () => ({ value: "20", textContent: "", cls: {}, classList: { toggle(c, on) { this.o.cls[c] = !!on; }, o: null } });
  w.els = { "#sv_reserve": mkEl(), "#sv_reserve_note": mkEl() };
  for (const e of Object.values(w.els)) e.classList.o = e;
  const src = [
    "'use strict';",
    "const {energyModel, energyLevel, rthLevel, rthDecision, fuelWatch, passageFuel, RESERVE, reservePctOf, reservePctSay, reserveFracOf, reserveChange, reserveNewWatch, reserveSay} = F;",
    "const S = w.S, V = {VESSEL: w.v, SPEED_KN: {high: w.high}}, mission = {reserve_pct: w.plan}, document = {get activeElement(){ return w.focus; }};",
    "const Date = {now: () => w.clock}, UNITS = 'metric';",
    "let asv = w.asv, passage = w.passage, missionConflict = w.conflict, surveyBounded = w.bounded;",
    "let fuelRth = {acted: false, alerted: false}, fuelNow = null, fuelFlight = 0, fuelBoot, fuelRetryAt = 0, fuelReserveWas = null, guardEscapeAt = 0;",
    decl(/^let fuelModelMemo = [^;]*;/m), decl(/^let reserveSet = [^;]*;/m),
    "const FUEL_AT_HOME_M = " + AT_HOME_M + ", RTH_MAX_M = " + RTH_MAX_M + ", FUEL_FLIGHT_MS = 60000, RTH_BUSY_RETRY_MS = 15000, GUARD_REASSESS_MS = 2500;",
    "const $ = (s) => w.els[s] || null, supervising = () => w.sup, homeFieldTick = () => {}, coarseHomeTick = () => {}, takeDownBanner = () => {}, rthNotCalledOff = () => false;",
    "const fuelHomeNeed = () => ({need: w.need, m: w.m, water: true, twKn: 8}), rthTooFar = () => (w.far == null ? null : {m: w.far}), passageHomeRefusal = () => 'the vessel is a battery hull';",
    "const showBanner = (t) => { w.banners.push(t); }, flashNote = (t) => { w.notes.push(t); }, logClient = (k, d) => { w.logs.push([k, d]); };",
    "const fmtDist = (m) => (m / 1000).toFixed(1) + ' km';",
    "const doRTH = (o) => { w.sent.push(o.why); const p = {catch: () => p, then: (f) => { f(undefined); return p; }, finally: (f) => { f(); return p; }}; return p; };",
    "const guiConfirm = async (title, text, opts) => { w.asked.push([title, text, opts]); return w.confirm; };",
    "const saveMission = () => { w.saves++; if(!w.slow) w.console = mission.reserve_pct; };",
    "const boundaryActive = () => true, tileHomePct = (m) => 100 * (reserveFracOf(m) + (1 - reserveFracOf(m)) * 0.1);",
    "const harborPlanned = () => null, passageAlong = (plan, fl, m) => ({at: Math.round(m)}), updateTransitPanel = () => {}, render = () => { w.draws++; };",
    // (no forecast is read for a plan in this world, so its fuel is still water's: tests/passage_wx.js)
    "const planWind = () => null, passageSog = () => null;",
    ...FNS.map(grab),
    "return {fuelPillLine, setReserve, reservePctNow, reserveAsk, reserveShown, reserveFollows, fuelTick, fuelModel, passageJudge,",
    "  st: () => ({mission, reserveSet, fuelRth, fuelNow, passage}), set: (k, v) => { eval(k + ' = v'); }};",
  ].join("\n");
  w.high = w.v && w.v.propulsion ? highOf(w.v) : 10;
  w.api = new Function("w", "F", "fmtVol", src)(w, F, fmtVol);
  w.frame = (level, x) => {
    Object.assign(w.S, { reserve_pct: w.console }, x || {});
    if (level !== undefined) w.S.status = Object.assign({}, w.S.status, { fuel_l: level });
    w.api.fuelTick(w.S); w.api.reserveFollows(); return w;
  };
  w.type = async (v) => { w.els["#sv_reserve"].value = String(v); await w.api.setReserve(); return w; };
  w.field = () => w.els["#sv_reserve"].value; w.note = () => w.els["#sv_reserve_note"].textContent;
  return w;
};

(async () => {
  // ── 5. which reserve is in force ──────────────────────────────────────────────────────────────
  {
    const now = (o) => world(o).api.reservePctNow();
    const w = world({ console: 30, plan: 20 }); w.api.set("reserveSet", 40);
    check("5. THE RESERVE IN FORCE: the one set in this window until a frame carries it; else the console's frame, before the plan "
          + "this page loaded; else this page's plan's, where the console has read none or is older than the page; else 20%",
          () => w.api.reservePctNow() === 40 && now({ console: 30, plan: 20 }) === 30 && now({ console: null, plan: 25 }) === 25
                && now({ console: undefined, plan: 25 }) === 25 && now({ console: null, plan: undefined }) === 20 && now({ console: 90, plan: 25 }) === 25,
          () => J([now({ console: 30, plan: 20 }), now({ console: null, plan: 25 }), now({ console: null, plan: undefined })]));
    // a page just opened: its own mission still the default, the stored plan's reserve 10, her level between the two points
    const p = world({ console: 10, plan: 20, level: 50 }); p.frame(50);
    check("5b. ... so a page just opened, its plan not loaded yet, does not send her home on the default: with 10% stored the point is "
          + "36 L, and at 50 L nothing is sent (on 20% it would be 61 L)",
          () => p.sent.length === 0 && Math.abs(p.api.st().fuelNow.rth - 36) < 1e-9 && p.field() === "10",
          () => J([p.sent, p.api.st().fuelNow.rth, p.field()]));
    const m1 = w.api.fuelModel(), m2 = w.api.fuelModel(); w.api.set("reserveSet", 41); const m3 = w.api.fuelModel();
    check("5c. THE PAGE'S MODEL IS MADE AGAIN when the reserve changes and at no other time",
          () => m1 === m2 && m3 !== m1 && Math.abs(m1.reserve - 100) < 1e-9 && Math.abs(m3.reserve - 102.5) < 1e-9, () => J([m1.reserve, m3.reserve]));
  }

  // ── 6. the field ──────────────────────────────────────────────────────────────────────────────
  {
    const bad = [];
    for (const v of ["", "4", "51", "abc", "-20"]) { const w = world(); w.frame(); await w.type(v); bad.push([w.field(), w.saves, w.api.reservePctNow(), w.asked.length, w.notes.join()]); }
    const refused = "RTH reserve refused: it is a percentage from 5 to 50. It stays at 20%.";
    const same0 = world(); same0.frame(); await same0.type("20.4");
    check("6. THE FIELD REFUSES what is not a percentage from 5 to 50 - blank, 4, 51, text, a negative - said, put back, nothing "
          + "saved; the value it already has is written back whole, and saves nothing",
          () => bad.every((b) => same(b, ["20", 0, 20, 0, refused])) && same0.field() === "20" && same0.saves === 0 && same0.notes.length === 0,
          () => J([bad, same0.field(), same0.saves]));
    const w = world({ slow: true }); w.frame(200); const before = w.note();
    await w.type("34.6");
    const st = w.api.st();
    check("6b. A RESERVE SET is kept with the plan, saved, logged with what it was, said, written back whole, and in force AT ONCE - "
          + "the note names the new point before any frame has carried it; no question where nothing happens to her",
          () => st.mission.reserve_pct === 35 && w.saves === 1 && w.api.reservePctNow() === 35 && w.field() === "35" && w.asked.length === 0
                && before === "RTH point now 61 L: 11 L to get home, with 50 L left."
                && same(w.notes, ["RTH reserve: 35% (it was 20%)."])
                && same(w.logs, [["rth_reserve", { from: 20, to: 35, asked: false, run: "running", behavior: "survey" }]])
                && w.note() === "Home with 88 L left.",
          () => J([st.mission, w.saves, w.field(), before, w.note(), w.logs]));
    w.frame(200); const held = w.api.st().reserveSet, noteF = w.note(); w.console = 35; w.frame(200);
    check("6c. ... the frames that still carry the old one do not take it back, and once a frame carries it the frame's is the one "
          + "read again; the note then has the point, 98.5 L",
          () => held === 35 && /^RTH point now 9[89] L: 11 L to get home, with 88 L left\.$/.test(noteF) && w.api.st().reserveSet === null && w.api.reservePctNow() === 35,
          () => J([held, noteF, w.api.st().reserveSet]));
    // another window's change, and a plan this window no longer holds
    w.console = 15; w.frame(200);
    const cf = world({ slow: true }); cf.frame(200); await cf.type(35); cf.api.set("missionConflict", true); cf.frame(200);
    check("6d. A RESERVE SET IN ANOTHER WINDOW is followed off the frame, the field and the note with it; and where the console took "
          + "another window's plan over this one's, this window goes by the console's",
          () => w.api.reservePctNow() === 15 && w.field() === "15" && /with 38 L left/.test(w.note()) && cf.api.reservePctNow() === 20 && cf.field() === "20",
          () => J([w.api.reservePctNow(), w.field(), w.note(), cf.api.reservePctNow()]));
    const ty = world(); ty.frame(200); ty.els["#sv_reserve"].value = "3"; ty.focus = ty.els["#sv_reserve"]; ty.frame(200); const kept = ty.field(); ty.focus = null; ty.frame(200);
    check("6e. A VALUE BEING TYPED is left alone by the frames meanwhile, and put right once the field is left",
          () => kept === "3" && ty.field() === "20", () => J([kept, ty.field()]));
    const nv = world({ v: null }); nv.frame(200); const noFile = nv.note(), noFieldYet = nv.field();
    const nm = world({ v: { power: { type: "sail" } } }); nm.frame(200);
    check("6e2. A PAGE JUST OPENED says nothing of her tank until her file is loaded; a file with no energy model is said",
          () => noFile === "" && noFieldYet === "20" && nm.note() === "This vessel's file carries no energy model, so nothing is kept back.",
          () => J([noFile, nm.note()]));
    const area = world({ bounded: true }); area.frame(200);
    const out = world({ far: 900000 }); out.frame(200);
    check("6f. THE NOTE names what a tile comes home with while a bounded area is on the card, and is in the warning color with home "
          + "out of range",
          () => /A tile is sized to come home with about 28%\.$/.test(area.note()) && !/tile/.test(ty.note()) && !area.els["#sv_reserve_note"].cls.warn
                && out.els["#sv_reserve_note"].cls.warn === true && /^Home is out of range/.test(out.note()),
          () => J([area.note(), out.note()]));
  }

  // ── 7. asked first ────────────────────────────────────────────────────────────────────────────
  {
    const no = world({ confirm: false }); no.frame(90); await no.type(35); const put = no.field(); no.frame(90);
    check("7. ASKED FIRST WHERE IT WOULD SEND HER HOME AT ONCE: at 90 L, 35% puts the point at 98.5 L. Canceled, nothing is changed, "
          + "saved or sent, and the field is put back",
          () => no.asked.length === 1 && no.asked[0][0] === "RTH reserve 35%" && same(no.asked[0][2], { always: true })
                && no.asked[0][1] === "With 35% kept on arrival home the RTH point is 99 L, and she has 90 L. THE CONSOLE WOULD SEND HER HOME AT ONCE."
                                      + "\n\nConfirm sets it. Cancel leaves it at 20%."
                && no.api.reservePctNow() === 20 && no.api.st().mission.reserve_pct === 20 && put === "20" && no.saves === 0 && no.sent.length === 0
                && no.logs.length === 0 && same(no.notes, ["RTH reserve: canceled. It stays at 20%."]),
          () => J([no.asked, put, no.saves, no.sent]));
    const yes = world(); yes.frame(90); await yes.type(35); yes.frame(90); yes.frame(89.9);
    check("7b. ... confirmed, it is set, and the monitor sends her home on the next frame, once",
          () => yes.asked.length === 1 && yes.api.reservePctNow() === 35 && yes.sent.length === 1 && /^⚠ LOW FUEL — THE RTH POINT/.test(yes.banners[0])
                && yes.logs[0][0] === "rth_reserve" && yes.logs[0][1].asked === true,
          () => J([yes.asked.length, yes.sent, yes.banners]));
    const askOf = async (o, level, pct) => { const w = world(o); w.frame(level); await w.type(pct); return w; };
    const quiet = { dis: await askOf({ S: { armed: false } }, 90, 35), disOut: await askOf({ need: 180, S: { armed: false } }, 240, 35), est: await askOf({ S: { estop: true } }, 90, 35), rth: await askOf({ S: { behavior: "rth" } }, 90, 35),
                    home: await askOf({ m: 0 }, 90, 35), above: await askOf({}, 110, 35), lower: await askOf({}, 90, 10),
                    ovr: await askOf({ S: { status: { fuel_l: 90, unlimited_energy: true } } }, 90, 35),
                    ovrOut: await askOf({ need: 180, S: { status: { fuel_l: 240, unlimited_energy: true } } }, 240, 35) };
    check("7c. ... and not asked where nothing is commanded by it: disarmed, in E-STOP, going home already, lying at HOME, above the new "
          + "point, lowered, or with the energy override on - it is set",
          () => Object.values(quiet).every((w) => w.asked.length === 0 && w.saves === 1),
          () => J(Object.fromEntries(Object.entries(quiet).map(([k, w]) => [k, [w.asked.length, w.saves]]))));
    // 180 L home: with 20% kept a full tank covers it (230 of 250), with 35% it does not
    const al = await askOf({ need: 180 }, 240, 35), al2 = await askOf({ need: 180, console: 35, plan: 35 }, 240, 40);
    check("7d. ASKED FIRST WHERE IT WOULD TAKE HOME OUT OF RANGE, so that she would be alerted and no longer sent home; not asked again "
          + "with home out of range already",
          () => al.asked.length === 1 && al.asked[0][1] === "With 35% kept on arrival home, home is 5.0 km by water and takes 180 L, so even a full tank does not get her there "
                  + "with the 35% reserve. The console would then only ALERT, at 88 L, and WOULD NOT SEND HER HOME.\n\nConfirm sets it. Cancel leaves it at 20%."
                && al2.asked.length === 0 && al2.saves === 1,
          () => J([al.asked, al2.asked]));
  }

  // ── 8. a change is a new watch ────────────────────────────────────────────────────────────────
  {
    // sent at 60 L (the point 61); the operator then commands her elsewhere, which stands
    const taken = async (o) => { const w = world(o); w.frame(60); w.frame(59.9, { behavior: "goto" }); return w; };
    const lo = await taken(); await lo.type(19); lo.frame(59.8); const quietAt = lo.sent.length; lo.frame(58.4);
    const lo2 = await taken(); lo2.frame(58); await lo2.type(19); lo2.frame(57.9); lo2.frame(57);
    const up = await taken(); await up.type(22); up.frame(59.8);
    const none = await taken(); none.frame(59); none.frame(61.5); none.frame(60.9); none.frame(50);
    check("8. THE POINT MOVED IS WATCHED AFRESH: sent home once and commanded elsewhere, she is sent again at the point of a reserve "
          + "lowered by 1% (58.5 L), which is too near the old point to re-arm by her level; lowered with her below it already, "
          + "that crossing is the one answered; raised, she is sent again; and with no change the operator's command stands",
          () => quietAt === 1 && lo.sent.length === 2 && lo2.sent.length === 1 && up.sent.length === 2 && up.asked.length === 1 && none.sent.length === 1,
          () => J([quietAt, lo.sent.length, lo2.sent.length, up.sent.length, up.asked.length, none.sent.length]));
    const ow = await taken(); ow.console = 22; ow.frame(59.8);
    const boot = await taken(); boot.console = 22; boot.frame(200, { boot_id: "b2" }); const b1 = boot.sent.length;
    check("8b. ... from another window too; and a console started again is a watch of its own, whatever its reserve",
          () => ow.sent.length === 2 && b1 === 1, () => J([ow.sent.length, b1]));
  }

  // ── 8c. the words that name it ───────────────────────────────────────────────────────────────
  {
    const o35 = { console: 35, plan: 35 };
    const inn = world(o35); inn.frame(120); const pill = inn.api.fuelPillLine(); inn.frame(98);
    const sh = world({ ...o35, S: { armed: false } }); sh.frame(80);
    const al = world({ ...o35, need: 180 }); al.frame(120); const pillA = al.api.fuelPillLine(); al.frame(87);
    const code = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!--[\s\S]*?-->/g, "").split("\n").map((l) => l.replace(/(^|\s)\/\/.*$/, "")).join("\n");
    const JSD = path.join(APP, "static", "js");
    const fixed = [["asv.html", H], ...fs.readdirSync(JSD).filter((f) => f.endsWith(".js")).map((f) => [f, fs.readFileSync(path.join(JSD, f), "utf8").split("\r\n").join("\n")])]
      .filter(([, t]) => /\b20 ?%|\b20 percent/.test(code(t))).map(([f]) => f);
    check("8c. EVERY SENTENCE NAMES THE RESERVE IN FORCE: the send home, a point reached short of it, the alert out of range, and the "
          + "energy pill's line in and out of range - and no sentence of the page or its modules has the figure 20% written into it",
          () => /home is 5\.0 km by water and takes 11 L at 8 kn, which leaves the 88 L reserve \(35% of the tank\) on arrival\. Returning home now\.$/.test(inn.banners[0])
                && /SHORT of the 87\.5 L reserve \(35% of the tank\)\./.test(sh.banners[0])
                && pill === "\nRTH point: 99 L (22 L above it) - home 5.0 km by water, arriving with the 35% reserve."
                && /^⚠ LOW FUEL — AT THE 35% RESERVE: 87\.0 L aboard \(35% of the tank is 87\.5 L\)\. Home is 5\.0 km by water and takes 180 L, so even a full tank does not get her there with the 35% reserve, so she is NOT/.test(al.banners[0])
                && /^\nLow-fuel alert: 88 L \(33 L above it\), 35% of the tank - /.test(pillA) && al.sent.length === 0
                && fixed.length === 0,
          () => J([inn.banners, sh.banners, pill, al.banners, pillA, fixed]));
  }

  // ── 9. a passage planned ──────────────────────────────────────────────────────────────────────
  {
    const model20 = F.energyModel(DIESEL, highOf(DIESEL), 20), nm = 1852;
    const used = F.passageFuel(model20, [{ lengthM: 200 * nm }], 7, 250)[0].used;
    const plan = () => ({ fuelLegs: [{ lengthM: 200 * nm, whole: true }, { lengthM: 50 * nm, whole: false }], twKn: 7, level0: used + 60 });
    const p = plan(), w = world({ passage: p }); w.api.passageJudge(p, model20); w.frame(200);
    const at20 = [p.fuel[0].ok, p.reserveAt[0], p.fuel[1]], d0 = w.draws;
    await w.type(35); const d1 = w.draws, at35 = [p.fuel[0].ok, p.reserveAt[0] && p.reserveAt[0].at > 0, p.fuel[1], F.reservePctSay(p.model)];
    w.frame(200); w.frame(200); const d2 = w.draws;
    w.console = 20; w.frame(200);
    check("9. THE PASSAGE PLANNED IS JUDGED AGAIN when the reserve changes, here or in another window: a leg that arrived with 20% is "
          + "short of 35%, with the place she is down to it, and the panel and the chart are drawn again; once a change, not each "
          + "frame; a leg part of which was not planned stays unchecked",
          () => same(at20, [true, null, null]) && same(at35, [false, true, null, "35%"]) && d1 === d0 + 1 && d2 === d1 && p.fuel[0].ok === true && w.draws === d2 + 1,
          () => J([at20, at35, d0, d1, d2, w.draws]));
    const other = plan(), o = world({ passage: other }); o.api.passageJudge(other, { ...model20, full: 100 }); o.frame(200); await o.type(35);
    check("9b. ... and one planned for another hull's tank is not judged by this one's", () => other.model.full === 100 && o.draws === 0, () => J([other.model.full, o.draws]));
  }

  // ── 10. the Fuel row's walk ───────────────────────────────────────────────────────────────────
  {
    const mk = new Function("Date", "fuelModel", "asv", "indexedRoute", "window", "S", "energyLevel", "planeFrame", "groundVel",
      "runLegKeys", "V", "roleSpeed", "speedRole", "projectMission", "fuelWatchAt", "endAction", "fuelHomeNeed", "passageHomeRefusal", "rthTooFar", "distTo", "NOGO_RADIUS_M",
      decl(/^const FUEL_PROJECT_MS = [^;]*;/m) + "\n" + decl(/^const FUEL_PROJECT_JUMP = [^;]*;/m) + "\n" + decl(/^let fuelProj = [^;]*;/m) + "\n"
      + grab("sogHull") + "\n" + grab("isSogKey") + "\n" + grab("fuelProjection") + "\nreturn fuelProjection;");
    let walks = 0, model = { kind: "fuel", full: 250, floor: 0, reserve: 50 };
    const route = [{ lat: 43, lon: -70 }];
    const proj = mk({ now: () => 0 }, () => model, { lat: 43, lon: -70 }, () => route, { _wpIndex: 1 }, { status: {} }, () => 200,
      () => ({ toEN: () => ({ e: 0, n: 0 }), fromEN: () => ({ lat: 43, lon: -70 }) }), () => null, () => () => null, { SPEED_KN: {} },
      () => "7", () => "transit", () => { walks++; return { used: 0, seconds: 0 }; }, () => null, () => "hold", () => null, () => null, () => null, () => 0, 5000);
    proj(); proj(); const once = walks; model = { ...model, reserve: 87.5 }; proj(); proj();
    check("10. THE FUEL ROW'S WALK OF THE MISSION is made again at once when the reserve changes, not at its next ten seconds",
          () => once === 1 && walks === 2, () => J([once, walks]));
  }

  // ── 11. the wiring ────────────────────────────────────────────────────────────────────────────
  {
    const load = grab("loadMission"), onState = grab("onState");
    const sites = {
      load: /reserve_pct:reservePctOf\(m\.reserve_pct\) \?\? RESERVE\.DEFAULT_PCT,/.test(load),
      loadShown: /reserveSet = null; reserveShown\(\);/.test(load),
      defaults: (H.match(/reserve_pct: RESERVE\.DEFAULT_PCT,/g) || []).length === 2,
      writer: /\$\("#sv_reserve"\)\.onchange = setReserve;/.test(H),
      oneWriter: (H.match(/reserveSet = pct;/g) || []).length === 1,
      frames: /try\{ fuelTick\(s\);[^\n]*\n(?:[^\n]*\n){0,4}?\s*try\{ reserveFollows\(\); \}catch\(e\)/.test(onState),
      need: /reservePctNow\(\)\]\.join\("\|"\)/.test(grab("tileNeedInputs")),
      tile: /reserve_pct: Math\.round\(100 \* reserveFracOf\(inp\.model\)\),/.test(grab("tilesToList")),
      field: /<input type="number" id="sv_reserve" value="20" min="5" max="50" step="1"/.test(H),
      gone: !/FUEL_RESERVE_FRAC/.test(H) && !fs.readdirSync(path.join(APP, "static", "js")).some((f) => /FUEL_RESERVE_FRAC/.test(fs.readFileSync(path.join(APP, "static", "js", f), "utf8"))),
      bounds: /^RESERVE_DEFAULT_PCT = 20$/m.test(PY) && /^RESERVE_MIN_PCT = 5$/m.test(PY) && /^RESERVE_MAX_PCT = 50$/m.test(PY),
    };
    check("11. THE WIRING: the plan's load, both new-plan defaults, the field's one writer and its bounds (the page's, the console's), every "
          + "frame after the monitor, the tiles that carry it, the card's reckoning of whether an area needs tiling; and no "
          + "module or page function holds a fixed reserve any more",
          () => Object.values(sites).every(Boolean), () => J(sites));
  }

  // ── 12. a real console ────────────────────────────────────────────────────────────────────────
  {
    const code = [
      "import json, sys, tempfile, shutil, io, contextlib",
      "sys.path.insert(0, sys.argv[1])",
      "with contextlib.redirect_stdout(io.StringIO()):",
      "    import asv_console as a",
      "out = {'before': [a.plan_reserve_pct(), 'reserve_pct' in a.Engine().state()]}",
      "vals = [4, 4.9, 51, -20, '20', True, float('nan'), 0, 5, 50, 24.5, None]",
      "body = {}",
      "for v in vals:",
      "    try:",
      "        a.check_plan_body({'waypoints': [], 'reserve_pct': v}); body[repr(v)] = 'ok'",
      "    except a.PlanRefused as e:",
      "        body[repr(v)] = str(e)",
      "out['body'] = body",
      "out['read'] = [a._reserve_pct(x) for x in (None, 35, 24.5, 24.4, 4, 51, True, float('nan'), '35', 5, 50)]",
      "d = tempfile.mkdtemp(prefix='rth_reserve_')",
      "def fresh():",
      "    with contextlib.redirect_stdout(io.StringIO()):",
      "        a.use_state_dir(d)",
      "try:",
      "    fresh(); out['unread'] = a.plan_reserve_pct(); out['empty'] = a.load_mission().get('reserve_pct')",
      "    a.save_mission({'waypoints': [], 'reserve_pct': 35}); out['saved'] = a.plan_reserve_pct()",
      "    fresh(); out['loaded'] = a.load_mission().get('reserve_pct')",
      "    out['frame'] = a.Engine().state().get('reserve_pct')",
      "    before = open(a.MISSION_PATH, 'rb').read()",
      "    try:",
      "        a.save_mission({'waypoints': [], 'reserve_pct': 60}); out['bad'] = 'saved'",
      "    except a.PlanRefused:",
      "        out['bad'] = 'refused' if open(a.MISSION_PATH, 'rb').read() == before else 'refused, file changed'",
      "    doc = json.load(open(a.MISSION_PATH, encoding='utf-8')); doc['reserve_pct'] = 90",
      "    open(a.MISSION_PATH, 'w', encoding='utf-8').write(json.dumps(doc))",
      "    fresh(); out['badfile'] = a.load_mission().get('reserve_pct')",
      "    a.save_mission({'waypoints': []}); out['none'] = a.plan_reserve_pct()",
      "finally:",
      "    shutil.rmtree(d, ignore_errors=True)",
      "print(json.dumps(out))",
    ].join("\n");
    const r = cp.spawnSync("python", ["-c", code, APP], { encoding: "utf8", timeout: 120000, env: { ...process.env, PYTHONIOENCODING: "utf-8" } });
    let got = null;
    try { got = JSON.parse((r.stdout || "").trim().split("\n").pop()); } catch (e) { got = { error: (r.stderr || r.stdout || "").slice(-600) }; }
    check("12. THE CONSOLE refuses a save whose reserve is not a percentage from 5 to 50, in words, nothing written, and takes one that is, "
          + "or none; a file holding a bad one or none reads as 20%, and it rounds as the page does",
          () => got.body && ["4", "4.9", "51", "-20", "'20'", "True", "nan", "0"].every((k) => /^reserve_pct must be a percentage from 5 to 50 \(got .+\) - nothing was saved$/.test(got.body[k]))
                && ["5", "50", "24.5", "None"].every((k) => got.body[k] === "ok") && got.bad === "refused" && got.badfile === 20 && got.none === 20 && got.empty === 20
                && same(got.read, [20, 35, 25, 24, 20, 20, 20, 20, 20, 5, 50])
                && same(got.read.slice(1, 6), [35, 24.5, 24.4, 4, 51].map((v) => F.reservePctOf(v) ?? 20)),
          () => J(got));
    check("12b. ... keeps it with the plan and PUBLISHES IT ON EVERY FRAME, from the plan last read or saved; and none before it has read "
          + "one, never a default said as if it were the plan's",
          () => same(got.before, [null, true]) && got.unread === null && got.saved === 35 && got.loaded === 35 && got.frame === 35,
          () => J([got.before, got.unread, got.saved, got.loaded, got.frame]));
  }

  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();
