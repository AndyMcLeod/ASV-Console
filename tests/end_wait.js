// tests/end_wait.js - the End wait: minutes End of plan RTH holds her at the end of a Go-To, a Transit or a passage's arrival.
//
// THE ASK (the plan of 2026-12-12, from a review of that day's passage). Since 2026-11-12 every end of mission goes home at
// once unless the operator says otherwise - the rule made after an overnight passage held 7.5 h at its arrival. The review
// asked for the other half of it: a wait at a Go-To's end, in minutes, OFF (0) unless set.
//
// THE RULE (static/asv.html endWaitLets, endWaitRec, endWaitShown, endWaitTxt, endWaitFollow, endWaitMinOf, setEndWait;
// asv_console.py _end_wait_min, _end_wait_rec, plan_end_wait, check_plan_body, load_mission, save_mission, Engine.state,
// _end_wait_clause). One plan setting beside End of plan, End wait, 0 to 240 minutes; 0 or blank is none and the chain is
// what it always was. The ends that wait are a Go-To's, a Transit's and a passage's arrival (sent as a transit); a survey or
// a search goes home at once, and a passage's own holds - a section's end, a fuel stop, the end of a Go-To given while she
// sails - wait for their own word as before. On the first frame she holds at such an end with every other term of the
// chain's fire true, the supervising window records {boot, run_seq, start, until} in the plan on the console's clock
// (server_t); the console publishes the minutes and the record on every frame. The clock never restarts: a reload, a
// take-over, the routed re-approach and the guard's own hold and resume leave `until` where it was; a new command voids
// it. Lowering the minutes shortens a wait standing, raising them never lengthens it. A window that does not supervise
// never fires it (nor spends its one-shot); nothing fires before the plan is read; a window whose saves are refused fires
// at once. The low-fuel monitor is not touched, and NEAR its RTH point under the "rth" rule ends a wait early.
//
// DRIVEN: the chain's own `if` and the frame's freshRun and seqMoved, lifted out of onState as text; the page's
// rearmRthChain, rthPending, endAction, chainableRun, heldSplitRun, the endWait functions, setEndWait, the End of plan
// selector's handler, cmd (its reply faked), fuelProjection and clockHMS, lifted out of static/asv.html; a real
// asv_console.py, imported by a spawned python, for the save, the readers, the frame and the run notes.
//
//   node tests/end_wait.js      # exit 0 = pass, 1 = fail   (stdlib Node; spawns python for 11b and 17)
//   ASV_HTML=<copy> ASV_CONSOLE=<copy of asv_console.py> node tests/end_wait.js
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
const ROOT = path.join(__dirname, "..");
const H = fs.readFileSync(process.env.ASV_HTML || path.join(ROOT, "static", "asv.html"), "utf8").split("\r\n").join("\n");
const PY_PATH = process.env.ASV_CONSOLE || path.join(process.env.ASV_APP || ROOT, "asv_console.py");
const PY = fs.readFileSync(PY_PATH, "utf8").split("\r\n").join("\n");
const FUEL_JS = fs.readFileSync(path.join(process.env.ASV_JS_DIR || path.join(ROOT, "static", "js"), "fuel.js"), "utf8");

let fails = 0, ran = 0;
async function check(name, cond, detail) {
  ran++;
  let ok = false, note = "";
  try { ok = !!(typeof cond === "function" ? await cond() : cond); note = typeof detail === "function" ? detail() : (detail || ""); }
  catch (e) { ok = false; note = "THREW " + (e && e.message ? e.message : e); }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + note + "]" : ""));
  if (!ok) fails++;
}
// a function of the page, by name, to its closing brace
function grab(name, src) {
  const S = src || H;
  const m = new RegExp("(async )?function " + name + "\\(").exec(S);
  if (!m) throw new Error("test setup: function " + name + " not found (renamed?)");
  return S.slice(m.index, braceEnd(S, S.indexOf("{", S.indexOf(")", m.index))) + 1);
}
function braceEnd(S, k) {
  let depth = 0;
  for (;;) { const c = S[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) return k; } k++; }
}
// a statement that opens a block, from its first words to the block's close
function stmt(S, start) {
  const i = S.indexOf(start);
  if (i < 0) throw new Error("test setup: statement not found: " + start.slice(0, 60));
  return S.slice(i, braceEnd(S, S.indexOf("{", i)) + 1);
}
function decl(re, src) {
  const m = (src || H).match(re);
  if (!m) throw new Error("test setup: declaration not found: " + re);
  return m[0];
}

// THE FRAME HANDLER'S OWN WORDS, as text: the chain's `if`, and the two reads before it that it gates on
const ONSTATE = grab("onState");
const FIRE = stmt(ONSTATE, 'if(s.run==="running" && st.holding && s.completion==="rth"');
const FRESH = decl(/const freshRun = [^;]*;/, ONSTATE) + "\n" + stmt(ONSTATE, "if(freshRun){");
const SEQ = decl(/const seqMoved = [^;]*;/, ONSTATE);
// the End of plan selector's handler, the page's own (an assignment, not a function)
const COMPLETION = stmt(H, '$("#c_completion").onchange = ()=>{');

// the console's clock, a day of it; the browser's own is put fifty years away, so an answer read off it shows
const T0 = 1797200000;
const hms = (sec) => { const d = new Date(sec * 1000); return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":"); };
class FarDate extends Date {}
FarDate.now = () => 0;

/**
 * A window of the page. `w.console` is what the console holds and publishes: the plan's minutes and record, written by
 * this window's saves (and by another window's, where a check says so). `tick(t, o)` hands the window one frame at the
 * console's time t - by default she is holding at the end of Go-To run 4, End of plan RTH, armed, a home set.
 */
function world(o) {
  const w = Object.assign({ sup: true, loaded: true, conflict: false, owns: false, fuel: null, saves: 0, banners: [], slot: "",
    downs: 0, notes: [], rth: [], posts: [], acts: [], console: { end_wait_min: 10, end_wait: null }, conflictSave: false }, o || {});
  w.mission = Object.assign({ completion: "rth", end_wait_min: w.console.end_wait_min, end_wait: w.console.end_wait }, w.mission || {});
  const src = [
    "let S = {note: '', run_seq: null}, mission = w.mission;",
    "let missionLoaded = w.loaded, missionConflict = w.conflict, fuelNow = w.fuel, completionAsked = null;",
    "let rthChained = false, rthChainFailed = false, rthChainBusyAt = 0, rthChainEscapeRun = null, rthHeldRun = null;",
    "let pendingHold = null, lockTransit = null, prevRun = w.prevRun || null, runSeq = w.runSeq == null ? null : w.runSeq;",
    "const supervising = () => w.sup, sailOwnsHold = () => w.owns;",
    // (a save reaches the console unless the world refuses it: then the window's copy is all there is - or, `slow`, until
    // the check says it has arrived: w.echo())
    "const saveMission = () => { w.saves++; if (!w.conflictSave && !w.slow) { w.console.end_wait = mission.end_wait ? JSON.parse(JSON.stringify(mission.end_wait)) : null;"
      + " w.console.end_wait_min = mission.end_wait_min; } };",
    "const flashNote = (t) => w.notes.push(t), showNote = (t) => w.notes.push(t), doRTH = (opts) => { w.rth.push(opts); };",
    "const resetLineStats = () => {}, resetRunTimer = () => {}, updateMissionCard = () => {}, renderLineTable = () => {};",
    "const logLinesIfRun = () => false;                // (the lines record: tests/coverage_record.js 14)",
    // (the banner slot is the page's ONE element, its showBanner, takeDownBanner and sayUnlessAlarm the page's own)
    "const els = {'#c_completion': {value: 'rth'}, '#c_endwait': {value: ''}, '#encbanner': {textContent: '', style: {display: 'none'}}}, $ = (q) => els[q];",
    grab("showBanner"), grab("takeDownBanner"), grab("sayUnlessAlarm"),
    // cmd's world (10): its reply the world's, its record of the order kept
    "const SUPERVISES = true, VIEW_PORT_SAY = '', CLIENT_ID = 'tab-end-wait';", decl(/^const SUPERVISOR_ANY = [^;]*;/m),
    decl(/^const CMD_TIMEOUT_MS = [^;]*;/m),
    "const recordAction = (k, l, said) => { w.acts.push([k, l]); if (k === 'banner') w.banners.push(l); };",
    "const fetch = async (p, opt) => { w.posts.push({path: p, headers: opt.headers}); return {ok: true, status: 200, json: async () => ({ok: true, state: w.reply(p)})}; };",
    grab("clockHMS"), decl(/^const CHAINABLE_BEHAVIORS = [^;]*;/m), grab("chainableRun"), grab("heldSplitRun"), grab("onSplitRun"),
    grab("runCompletion"), grab("runHolds"), grab("rthPending"), grab("endAction"), grab("chainRunKey"), grab("rearmRthChain"),
    decl(/^const END_WAIT_MAX_MIN = [^;]*;/m), decl(/^const END_WAIT_BEHAVIORS = [^;]*;/m), decl(/^const END_WAIT_KEEPS = [^;]*;/m),
    decl(/^let endWaitWhy = [^;]*;/m),
    grab("endWaitMinOf"), grab("endWaitRec"), grab("endWaitLets"), grab("endWaitShown"), grab("endWaitTxt"), grab("endWaitFollow"),
    grab("setEndWait"), grab("cmdLabel"), grab("cmd"),
    // ONE FRAME, as onState reads it up to the chain (its other business is not this suite's)
    "function frame(s){ S = s;\n" + FRESH + "\n" + SEQ + "\nif(seqMoved) runSeq = s.run_seq;\nconst st = s.status || {};\n"
      + "rearmRthChain(s, st);\n" + FIRE + "\nprevRun = s.run; }",
    "function completion(v){ els['#c_completion'].value = v;\n" + COMPLETION + ";\n$('#c_completion').onchange(); }",
    "return {frame, completion, rthPending, endAction, endWaitShown, endWaitTxt, endWaitMinOf, setEndWait, cmd, els,",
    "  get: () => ({mission, rthChained, endWaitWhy, S}), set: (k, v) => { eval(k + ' = v'); }};",
  ].join("\n");
  w.api = new Function("w", "Date", src)(w, FarDate);
  w.reply = w.reply || (() => ({}));
  Object.defineProperty(w, "slot", { get: () => { const b = w.api.els["#encbanner"]; return b.style.display === "block" ? b.textContent : ""; } });
  // a frame at the console's time t; o overrides (status merged)
  w.tick = (t, o2) => {
    const o3 = o2 || {};
    const s = Object.assign({ armed: true, estop: false, run: "running", behavior: "goto", completion: "rth", run_completion: "loiter",
      home: { lat: 43, lon: -70 }, boot_id: "b1", run_seq: 4, server_t: t, note: "",
      end_wait_min: w.console.end_wait_min, end_wait: w.console.end_wait ? JSON.parse(JSON.stringify(w.console.end_wait)) : null }, o3);
    s.status = Object.assign({ holding: true }, o3.status || {});
    w.api.frame(s);
    return w;
  };
  // a slow save arriving at the console: what the window's plan holds is what the console now publishes
  w.echo = () => { const m = w.api.get().mission; w.console.end_wait = m.end_wait ? JSON.parse(JSON.stringify(m.end_wait)) : null;
    w.console.end_wait_min = m.end_wait_min; return w; };
  // under way on run `seq` (a fresh motion's first frames), so the window has seen it begin
  w.under = (t, seq, o2) => w.tick(t, Object.assign({ run_seq: seq, status: { holding: false } }, o2 || {}));
  return w;
}
const recOf = (w) => w.api.get().mission.end_wait;
const keys = (r) => (r ? Object.keys(r).sort().join(",") : "none");

(async () => {
  console.log("The End wait - minutes End of plan RTH holds her at the end of a Go-To, a Transit or a passage's arrival:");

  // 1. THE FIRST HOLDING FRAME AT A GO-TO'S END: nothing sent, the wait recorded on the console's clock, said
  const W1 = world({ prevRun: "running", runSeq: 4 });
  W1.under(T0 - 60, 4).tick(T0);
  const r1 = recOf(W1), shown1 = W1.api.endWaitShown();
  await check("1. AT A GO-TO'S END with End wait 10: nothing sent; the wait recorded once - {boot, run_seq, start, until}, start "
        + "the console's time (not the browser's, fifty years off) and until 10 min on - and saved; the cards still answer "
        + "'rth' (the wait is the chain's, not a new end) and say the wait",
        () => W1.rth.length === 0 && keys(r1) === "boot,run_seq,start,until" && r1.boot === "b1" && r1.run_seq === 4
              && r1.start === T0 && r1.until === T0 + 600 && W1.saves === 1 && W1.console.end_wait && W1.console.end_wait.until === T0 + 600
              && W1.api.rthPending() && W1.api.endAction() === "rth"
              && shown1 && shown1.min === 10 && shown1.left === 10 && shown1.until === T0 + 600,
        () => JSON.stringify({ sent: W1.rth.length, r1, saves: W1.saves, shown1 }));

  // 2. THROUGH THE WAIT nothing; AT ITS END the chain fires ONCE, as it always has, its order saying why; a retry's word fires again
  W1.tick(T0 + 1).tick(T0 + 300).tick(T0 + 599);
  const during2 = { sent: W1.rth.length, saves: W1.saves };
  W1.tick(T0 + 600);
  const at2 = { sent: W1.rth.length, opts: W1.rth[0], slot: W1.slot, note: W1.notes.slice(-1)[0] };
  W1.tick(T0 + 601).tick(T0 + 900);
  const after2 = W1.rth.length;
  W1.api.set("rthChained", false);                       // rthChainRetry / rthChainAgain: a busy, late or unknown answer
  W1.tick(T0 + 905);
  await check("2. THROUGH THE WAIT nothing is sent and nothing re-recorded; at `until` End of plan RTH fires ONCE - "
        + "doRTH({chained: true}) with why 'after its End wait of 10 min', the wait's banner taken down - never again on "
        + "later frames; and a retry's word (the one-shot handed back) fires at once, the record not spent",
        () => during2.sent === 0 && during2.saves === 1 && at2.sent === 1 && at2.opts.chained === true
              && at2.opts.waited === "after its End wait of 10 min" && at2.slot === ""
              && at2.note === "End of plan — chaining Return-to-Home." && after2 === 1 && W1.rth.length === 2,
        () => JSON.stringify({ during2, at2, after2, again: W1.rth.length }));

  // 3. NO WAIT: the rule as it was - 0, none from a console before it, no console clock, no motion number
  const none3 = {};
  for (const [k, o] of Object.entries({ zero: { end_wait_min: 0 }, absent: { end_wait_min: undefined },
                                        noClock: { server_t: undefined }, noSeq: { run_seq: null } })) {
    const w = world({ prevRun: "running", runSeq: 4 }); w.tick(T0, o);
    none3[k] = { sent: w.rth.length, waited: w.rth[0] && w.rth[0].waited, rec: recOf(w) || null, saves: w.saves };
  }
  await check("3. NO WAIT - End wait 0, none on the frame (a console before it), no console clock, no motion number: End of "
        + "plan RTH fires on the first holding frame, as it always has, and nothing is recorded",
        () => Object.values(none3).every((v) => v.sent === 1 && v.waited === null && v.rec === null && v.saves === 0),
        () => JSON.stringify(none3));

  // 4. FUEL: the monitor is not touched; NEAR its RTH point under the "rth" rule ends the wait early - a convenience
  const fw = (state, mode) => { const w = world({ prevRun: "running", runSeq: 4 }); w.tick(T0);
    w.api.set("fuelNow", { state, w: { mode } }); w.tick(T0 + 120); return w; };
  const near4 = fw("near", "rth"), alert4 = fw("near", "alert"), ok4 = fw("ok", "rth");
  const untouched4 = [/endWait|end_wait/.test(grab("fuelTick")), /endWait|end_wait/.test(FUEL_JS)];
  await check("4. FUEL NEAR THE RTH POINT under the monitor's 'rth' rule ends the wait early - sent, its why 'cut short', said; "
        + "NEAR under the 'alert' rule, or fuel OK, waits on; and the low-fuel monitor itself (fuelTick, fuel.js) knows "
        + "nothing of the wait",
        () => near4.rth.length === 1 && near4.rth[0].waited === "its End wait cut short: fuel near the RTH point"
              && /^END WAIT CUT SHORT/.test(near4.slot) && alert4.rth.length === 0 && ok4.rth.length === 0
              && untouched4.every((x) => !x),
        () => JSON.stringify({ near: near4.rth.length, alert: alert4.rth.length, ok: ok4.rth.length, untouched4 }));

  // 5. LOITER keeps her and ends the wait; back to RTH, a new one
  const W5 = world({ prevRun: "running", runSeq: 4 }); W5.tick(T0);
  W5.api.completion("loiter");
  const loiter5 = { rec: recOf(W5), con: W5.console.end_wait, saves: W5.saves };
  W5.tick(T0 + 700, { completion: "loiter" });
  const sent5 = W5.rth.length;
  W5.api.completion("rth"); W5.tick(T0 + 800);
  const back5 = recOf(W5);
  await check("5. END OF PLAN SET TO LOITER during the wait: the wait ends with it (cleared, saved), nothing is ever sent - she "
        + "stays; set back to RTH, a NEW wait begins then, not the old one's end",
        () => loiter5.rec === null && loiter5.con === null && loiter5.saves === 2 && sent5 === 0 && W5.rth.length === 0
              && back5 && back5.start === T0 + 800 && back5.until === T0 + 1400,
        () => JSON.stringify({ loiter5, sent5, back5, sentAfter: W5.rth.length }));

  // 6. A NEW COMMAND VOIDS IT: RTH pressed goes now; a new Go-To's end is a new end
  const W6 = world({ prevRun: "running", runSeq: 4 }); W6.tick(T0);
  W6.under(T0 + 100, 5, { behavior: "rth" }).tick(T0 + 200, { behavior: "rth", run_seq: 5 });
  const rth6 = { sent: W6.rth.length, rec: recOf(W6) };
  W6.under(T0 + 700, 6).tick(T0 + 800, { run_seq: 6 });
  const goto6 = { sent: W6.rth.length, rec: recOf(W6) };
  W6.tick(T0 + 1399, { run_seq: 6 }); const early6 = W6.rth.length;
  W6.tick(T0 + 1400, { run_seq: 6 });
  // ... and a console restarted (a new link, boot b2) numbers her motions from the start again: its run 4 is not the old run 4
  const W6b = world({ prevRun: "running", runSeq: 4 }); W6b.tick(T0);
  W6b.under(T0 + 700, 4, { boot_id: "b2" }).tick(T0 + 800, { boot_id: "b2" });
  const boot6 = { sent: W6b.rth.length, rec: recOf(W6b) };
  await check("6. A NEW COMMAND VOIDS IT: RTH pressed in the wait is her return (no chain off it, the record left on the "
        + "motion it named); a new Go-To after the old wait's end is a NEW end - a new wait, recorded on run 6, fired at "
        + "its own end, never at once off the old record; nor off the same run number on a new link",
        () => rth6.sent === 0 && rth6.rec.run_seq === 4 && goto6.sent === 0 && goto6.rec.run_seq === 6
              && goto6.rec.start === T0 + 800 && early6 === 0 && W6.rth.length === 1
              && boot6.sent === 0 && boot6.rec.boot === "b2" && boot6.rec.start === T0 + 800,
        () => JSON.stringify({ rth6, goto6, early6, last: W6.rth.length, boot6 }));

  // 7a. A RELOAD: the record read with the plan and on the frame - the clock carries on, recorded once
  const rec7 = { boot: "b1", run_seq: 4, start: T0, until: T0 + 600 };
  const W7 = world({ console: { end_wait_min: 10, end_wait: rec7 } });
  W7.tick(T0 + 300).tick(T0 + 599); const held7 = W7.rth.length;
  W7.tick(T0 + 600);
  const V7 = world({ sup: false, console: { end_wait_min: 10, end_wait: rec7 } });
  V7.tick(T0 + 300).tick(T0 + 600).tick(T0 + 700);
  await check("7a. RELOADED in the wait (the record on the plan and the frame): she holds to the recorded end - not 10 min "
        + "from the reload - and goes then, nothing re-recorded; a window that does not supervise sends nothing, ever, and "
        + "keeps its one-shot",
        () => held7 === 0 && W7.rth.length === 1 && W7.saves === 0 && V7.rth.length === 0 && V7.saves === 0
              && V7.api.get().rthChained === false,
        () => JSON.stringify({ held7, sent: W7.rth.length, saves: W7.saves, view: V7.rth.length, viewChained: V7.api.get().rthChained }));

  // 7b. VIEW ONLY at her end, then the supervising window: the wait another window recorded, fired once at its time
  const W7b = world({ sup: false, prevRun: "running", runSeq: 4 });
  W7b.under(T0 - 60, 4).tick(T0);
  const first7b = { sent: W7b.rth.length, rec: recOf(W7b) || null, saves: W7b.saves, chained: W7b.api.get().rthChained };
  W7b.console.end_wait = { ...rec7 };                    // the supervising window's record, published
  W7b.tick(T0 + 200);
  W7b.sup = true;                                        // TAKE OVER
  W7b.tick(T0 + 300).tick(T0 + 599); const held7b = W7b.rth.length;
  W7b.tick(T0 + 600).tick(T0 + 601);
  await check("7b. VIEW ONLY at her end: nothing recorded, nothing sent, the one-shot NOT spent; taking over with another "
        + "window's wait standing, she holds to ITS end and goes once, then",
        () => first7b.sent === 0 && first7b.rec === null && first7b.saves === 0 && first7b.chained === false
              && held7b === 0 && W7b.rth.length === 1 && W7b.saves === 0,
        () => JSON.stringify({ first7b, held7b, sent: W7b.rth.length }));

  // 7c. BEFORE THE PLAN IS READ: nothing, wherever a wait could stand; once read, at its time
  const W7c = world({ loaded: false, console: { end_wait_min: 10, end_wait: rec7 } });
  W7c.tick(T0 + 300).tick(T0 + 700);
  const before7c = { sent: W7c.rth.length, saves: W7c.saves };
  W7c.api.set("missionLoaded", true); W7c.tick(T0 + 701);
  const W7d = world({ loaded: false, prevRun: "running", runSeq: 4 });
  W7d.under(T0 - 60, 4).tick(T0);
  const before7d = { sent: W7d.rth.length, rec: recOf(W7d) || null };
  W7d.api.set("missionLoaded", true); W7d.tick(T0 + 30);
  const rec7d = recOf(W7d);
  await check("7c. BEFORE THIS WINDOW HAS READ THE PLAN its frames send nothing and record nothing - past a recorded end too; "
        + "once read, the chain goes at that end (at once, it being past), and a wait not yet begun begins then",
        () => before7c.sent === 0 && before7c.saves === 0 && W7c.rth.length === 1
              && before7d.sent === 0 && before7d.rec === null && W7d.rth.length === 0 && rec7d && rec7d.start === T0 + 30,
        () => JSON.stringify({ before7c, after: W7c.rth.length, before7d, rec7d }));

  // 8. A SURVEY OR A SEARCH GOES HOME AT ONCE
  const at8 = {};
  for (const b of ["survey", "search", "transit"]) { const w = world({ prevRun: "running", runSeq: 4 }); w.tick(T0, { behavior: b });
    at8[b] = { sent: w.rth.length, rec: !!recOf(w) }; }
  await check("8. A FINISHED SURVEY or SEARCH goes home at once with End wait set, nothing recorded; a Transit's end waits",
        () => at8.survey.sent === 1 && !at8.survey.rec && at8.search.sent === 1 && !at8.search.rec
              && at8.transit.sent === 0 && at8.transit.rec,
        () => JSON.stringify(at8));

  // 9. THE PASSAGE'S OWN HOLDS begin no wait (sailOwnsHold: a section's end, a fuel stop, a Go-To given while she sails)
  const W9 = world({ owns: true, prevRun: "running", runSeq: 4 });
  W9.tick(T0, { behavior: "transit" }).tick(T0 + 900, { behavior: "transit" });
  const G9 = world({ owns: true, prevRun: "running", runSeq: 4 }); G9.tick(T0).tick(T0 + 900);
  const A9 = world({ owns: false, prevRun: "running", runSeq: 4 }); A9.tick(T0, { behavior: "transit" });
  await check("9. A PASSAGE'S OWN HOLD - its section's end, a fuel stop (transit), the end of a Go-To given while she sails - "
        + "records no wait and sends nothing (they wait for their own word); its arrival, not owned, waits (tests/passage_sail.js 16w)",
        () => W9.rth.length === 0 && !recOf(W9) && W9.saves === 0 && G9.rth.length === 0 && !recOf(G9)
              && A9.rth.length === 0 && recOf(A9) && recOf(A9).until === T0 + 600,
        () => JSON.stringify({ sec: [W9.rth.length, recOf(W9) || null], go: [G9.rth.length, recOf(G9) || null], arr: recOf(A9) }));

  // 10. THE CLOCK CARRIES ON through her own upkeep; an operator's command is a new end
  const W10 = world({ prevRun: "running", runSeq: 4 }); W10.tick(T0);
  W10.tick(T0 + 100, { status: { holding: false } }).tick(T0 + 250);     // set off, routed back: run 4 still
  const re10 = { sent: W10.rth.length, rec: recOf(W10) };
  // the guard's hold (run 5) and its resume of the Go-To (run 6), each through cmd, each reply naming her new motion
  let seq = 4;
  W10.reply = () => ({ boot_id: "b1", run_seq: ++seq, note: "" });
  await W10.api.cmd("/api/cmd/hold", {}, { src: "guard", why: "hold: test" });
  W10.tick(T0 + 260, { run_seq: 5, behavior: "hold" });
  await W10.api.cmd("/api/cmd/goto", {}, { src: "resume", why: "the held goto handed back: its way read clear again" });
  W10.under(T0 + 270, 6).tick(T0 + 400, { run_seq: 6 });
  const resumed10 = { sent: W10.rth.length, rec: recOf(W10) };
  W10.tick(T0 + 600, { run_seq: 6 });
  const W10o = world({ prevRun: "running", runSeq: 4 }); W10o.tick(T0);
  W10o.reply = () => ({ boot_id: "b1", run_seq: 5, note: "" });
  await W10o.api.cmd("/api/cmd/goto", {}, { src: "operator", why: "Go-To" });
  const op10 = recOf(W10o);
  await check("10. THE CLOCK NEVER RESTARTS: the routed re-approach (her run kept) leaves the wait as it was; the guard's own "
        + "hold and its resume, each through cmd, carry it to her new motion (run 6) with start and until untouched, and she "
        + "goes at the ORIGINAL end; an operator's Go-To is not carried - it is a new end",
        () => re10.sent === 0 && re10.rec.until === T0 + 600 && re10.rec.run_seq === 4
              && resumed10.sent === 0 && resumed10.rec.run_seq === 6 && resumed10.rec.start === T0 && resumed10.rec.until === T0 + 600
              && W10.rth.length === 1 && W10.rth[0].waited === "after its End wait of 10 min" && op10.run_seq === 4,
        () => JSON.stringify({ re10, resumed10, sent: W10.rth.length, op10 }));

  // 10b. BEFORE THE CONSOLE SENDS IT BACK (the save is debounced, then a round trip): the window's own record holds - no
  // frame re-records it - and two of the guard's hops inside that time carry it on
  const W10s = world({ slow: true, prevRun: "running", runSeq: 4 });
  W10s.tick(T0).tick(T0 + 1).tick(T0 + 2);
  const pend10 = { saves: W10s.saves, rec: recOf(W10s) };
  W10s.echo().tick(T0 + 3);
  let seq10 = 4;
  W10s.reply = () => ({ boot_id: "b1", run_seq: ++seq10, note: "" });
  await W10s.api.cmd("/api/cmd/hold", {}, { src: "guard", why: "hold: test" });
  W10s.tick(T0 + 260, { run_seq: 5, behavior: "hold" });                // its frame still carries run 4's record
  await W10s.api.cmd("/api/cmd/goto", {}, { src: "resume", why: "the held goto handed back: its way read clear again" });
  const hop10 = recOf(W10s);
  W10s.echo().under(T0 + 270, 6).tick(T0 + 599, { run_seq: 6 });
  const held10s = W10s.rth.length;
  W10s.tick(T0 + 600, { run_seq: 6 });
  await check("10b. BEFORE THE CONSOLE SENDS THE RECORD BACK: frames without it do not record the wait again (one save, its "
        + "start kept); the guard's hold and resume inside that time carry it on from this window's own copy, and she goes at "
        + "the original end",
        () => pend10.saves === 1 && pend10.rec.start === T0 && hop10.run_seq === 6 && hop10.start === T0 && hop10.until === T0 + 600
              && held10s === 0 && W10s.rth.length === 1,
        () => JSON.stringify({ pend10, hop10, held10s, sent: W10s.rth.length }));

  // 11. THE PLAN CARRIES BOTH (S2's pattern): page and console, read and save
  const ld = grab("loadMission");
  const sites = {
    pageLoadMin: /end_wait_min:Number\.isFinite\(m\.end_wait_min\) \? m\.end_wait_min : 0,/.test(ld),
    pageLoadRec: /end_wait:\(m\.end_wait && typeof m\.end_wait === "object" && !Array\.isArray\(m\.end_wait\)\) \? m\.end_wait : null,/.test(ld),
    pageFill: /if\(\$\("#c_endwait"\)\) \$\("#c_endwait"\)\.value = mission\.end_wait_min \|\| "";/.test(H),
    pageWrite: /mission\.end_wait_min = v;[^\n]*\n\s*saveMission\(\);/.test(grab("setEndWait")) && /\$\("#c_endwait"\)\.onchange = setEndWait;/.test(H),
    pageInit: (H.match(/harbor_kn: null, harbor_m: null, end_wait_min: 0,/g) || []).length === 2,
    pageField: /<input type="number" id="c_endwait" min="0" max="240" step="1"/.test(H),
    pyRead: (PY.match(/"end_wait_min": _end_wait_min\(m\.get\("end_wait_min"\)\), "end_wait": _end_wait_rec\(m\.get\("end_wait"\)\),/g) || []).length === 2,
    pyEmpty: /"end_wait_min": 0, "end_wait": None,/.test(PY),
    pyFrame: /"end_wait_min": ew\[0\], "end_wait": ew\[1\],/.test(PY) && /ew = plan_end_wait\(\)/.test(PY),
    bounds: /^END_WAIT_MAX_MIN = 240$/m.test(PY) && /^const END_WAIT_MAX_MIN = 240;/m.test(H),
  };
  await check("11. THE PLAN CARRIES BOTH: the page's load (the minutes and, on its own line, the record), the card's fill, its "
        + "one writer (saved), both new-plan defaults (none), the field's bounds; the console's read and save whitelists, its "
        + "empty plan and its frame - and the console's bound is the page's",
        () => Object.values(sites).every(Boolean), () => JSON.stringify(sites));

  // 11b / 17. A REAL CONSOLE, imported: the save's refusals, the readers, a save read back, the frame, the run notes
  const code = [
    "import json, sys, tempfile, shutil, io, contextlib, os",
    "sys.path.insert(0, sys.argv[1])",
    "with contextlib.redirect_stdout(io.StringIO()):",
    "    import asv_console as a",
    "out = {'before': list(a.plan_end_wait())}",
    "body = {}",
    "for v in [-1, 241, '5', True, float('nan'), 0, 240, 10.5, None]:",
    "    try:",
    "        a.check_plan_body({'waypoints': [], 'end_wait_min': v}); body[repr(v)] = 'ok'",
    "    except a.PlanRefused as e:",
    "        body[repr(v)] = str(e)",
    "out['body'] = body",
    "out['min'] = [a._end_wait_min(x) for x in (None, 10, 10.5, 10.4, -1, 241, True, float('nan'), '5', 240)]",
    "good = {'boot': 'b1', 'run_seq': 4, 'start': 1000, 'until': 1600}",
    "out['rec'] = [a._end_wait_rec(x) for x in (good, dict(good, run_seq=True), dict(good, until=900), dict(good, boot=5),",
    "              dict(good, start=float('nan')), [1], None, {'boot': 'b1', 'run_seq': 4, 'until': 1600})]",
    "d = tempfile.mkdtemp(prefix='end_wait_')",
    "try:",
    "    with contextlib.redirect_stdout(io.StringIO()):",
    "        a.use_state_dir(d)",
    "    m0 = a.load_mission(); out['empty'] = [m0.get('end_wait_min'), m0.get('end_wait')]",
    "    rec = {'boot': 'b1', 'run_seq': 4, 'start': 1797200000.5, 'until': 1797200600.5}",
    "    a.save_mission({'waypoints': [], 'completion': 'rth', 'end_wait_min': 10, 'end_wait': rec})",
    "    with contextlib.redirect_stdout(io.StringIO()):",
    "        a.use_state_dir(d)",
    "    m1 = a.load_mission(); out['loaded'] = [m1.get('end_wait_min'), m1.get('end_wait')]",
    "    out['cached'] = list(a.plan_end_wait())",
    "    e = a.Engine(); st = e.state()",
    "    out['frame'] = [st.get('end_wait_min'), st.get('end_wait'), isinstance(st.get('server_t'), float)]",
    "    notes = []",
    "    e._run_route = lambda r, b, note, *x, **k: notes.append(note)",
    "    def three():",
    "        e.go_to(44.9, -67.0); e.go_to(44.9, -67.0, route=[{'lat': 44.89, 'lon': -67.0}, {'lat': 44.9, 'lon': -67.0}])",
    "        e.transit([{'lat': 44.9, 'lon': -67.0}, {'lat': 44.91, 'lon': -67.0}])",
    "    three()",
    "    a.save_mission({'waypoints': [], 'completion': 'loiter', 'end_wait_min': 10}); three()",
    "    a.save_mission({'waypoints': [], 'completion': 'rth', 'end_wait_min': 0}); three()",
    "    out['notes'] = notes",
    "    before = open(a.MISSION_PATH, 'rb').read()",
    "    try:",
    "        a.save_mission({'waypoints': [], 'end_wait_min': 241}); out['bad'] = 'saved'",
    "    except a.PlanRefused:",
    "        out['bad'] = 'refused' if open(a.MISSION_PATH, 'rb').read() == before else 'refused, file changed'",
    "    doc = json.load(open(a.MISSION_PATH, encoding='utf-8')); doc['end_wait_min'] = 500; doc['end_wait'] = {'boot': 'b1'}",
    "    open(a.MISSION_PATH, 'w', encoding='utf-8').write(json.dumps(doc))",
    "    with contextlib.redirect_stdout(io.StringIO()):",
    "        a.use_state_dir(d)",
    "    m2 = a.load_mission(); out['badfile'] = [m2.get('end_wait_min'), m2.get('end_wait')]",
    "finally:",
    "    shutil.rmtree(d, ignore_errors=True)",
    "print(json.dumps(out))",
  ].join("\n");
  const r = cp.spawnSync("python", ["-c", code, path.dirname(PY_PATH)], { encoding: "utf8", timeout: 120000,
                                                                          env: { ...process.env, PYTHONIOENCODING: "utf-8" } });
  let got = null;
  try { got = JSON.parse((r.stdout || "").trim().split("\n").pop()); } catch (e) { got = { error: (r.stderr || r.stdout || "").slice(-600) }; }
  const RQ = { boot: "b1", run_seq: 4, start: 1797200000.5, until: 1797200600.5 };
  await check("11b. THE CONSOLE'S SAVE refuses an End wait that is not minutes from 0 to 240 (-1, 241, text, true, NaN), nothing "
        + "written, and takes 0, 240, 10.5 or none; its readers make a bad one 0 (halves up, as the page rounds) and a record "
        + "that is not one none; a save read back from the file carries both, the frame publishes both (with server_t), and "
        + "before any plan it publishes none",
        () => got && got.body && ["-1", "241", "'5'", "True", "nan"].every((k) => /^end_wait_min must be/.test(got.body[k]))
              && ["0", "240", "10.5", "None"].every((k) => got.body[k] === "ok")
              && JSON.stringify(got.min) === JSON.stringify([0, 10, 11, 10, 0, 0, 0, 0, 0, 240])
              && JSON.stringify(got.min.slice(0, 5)) === JSON.stringify([null, 10, 10.5, 10.4, -1].map((v) => { const n = W1.api.endWaitMinOf(v); return n == null ? 0 : n; }))
              && JSON.stringify(got.rec) === JSON.stringify([{ boot: "b1", run_seq: 4, start: 1000, until: 1600 }, null, null, null, null, null, null, null])
              && JSON.stringify(got.before) === JSON.stringify([0, null]) && JSON.stringify(got.empty) === JSON.stringify([0, null])
              && JSON.stringify(got.loaded) === JSON.stringify([10, RQ]) && JSON.stringify(got.cached) === JSON.stringify([10, RQ])
              && JSON.stringify(got.frame) === JSON.stringify([10, RQ, true])
              && got.bad === "refused" && JSON.stringify(got.badfile) === JSON.stringify([0, null]),
        () => JSON.stringify(got));

  // 12. THE FUEL PROJECTION charges the way home through the wait (endAction says "rth" - the page's own fuelProjection)
  {
    const flat = (a, b) => Math.hypot((b.lat - a.lat) * 111320, (b.lon - a.lon) * 111320 * Math.cos((a.lat + b.lat) / 2 * Math.PI / 180));
    const mk = new Function("Date", "fuelModel", "asv", "indexedRoute", "window", "S", "energyLevel", "planeFrame", "groundVel",
      "runLegKeys", "V", "roleSpeed", "speedRole", "projectMission", "fuelWatchAt", "endAction", "fuelHomeNeed", "distTo", "NOGO_RADIUS_M",
      "passageHomeRefusal",
      decl(/^const FUEL_PROJECT_MS = [^;]*;/m) + "\n" + decl(/^const FUEL_PROJECT_JUMP = [^;]*;/m) + "\n"
      + decl(/^let fuelProj = [^;]*;/m) + "\n" + decl(/^const RTH_MAX_M = [^;]*;/m) + "\n" + grab("rthTooFar") + "\n"
      + grab("sogHull") + "\n" + grab("isSogKey") + "\n" + grab("fuelProjection") + "\nreturn fuelProjection;");
    const home = { lat: 43.05, lon: -70 };
    const proj = (endAction) => mk({ now: () => 0 }, () => ({ kind: "fuel", full: 250, floor: 0 }), { lat: 43, lon: -70 },
      () => [{ lat: 43, lon: -70 }], { _wpIndex: 1 }, { status: {}, home }, () => 200,
      () => ({ toEN: () => ({ e: 0, n: 0 }), fromEN: () => ({ lat: 43, lon: -70 }) }), () => null, () => () => null, { SPEED_KN: {} },
      () => "7", () => "transit", () => ({ used: 0, seconds: 0 }), () => null, endAction,
      (m, ll) => ({ need: 30, m: flat(ll, home), water: true, twKn: 7 }), flat, 5000, () => null)();
    const W12 = world({ prevRun: "running", runSeq: 4 }); W12.tick(T0).tick(T0 + 300);
    const p12 = proj(() => W12.api.endAction());
    await check("12. IN THE WAIT the fuel projection still charges the way home - the chain's return is still to come",
          () => W12.rth.length === 0 && recOf(W12) && p12 && p12.home && p12.home.need === 30,
          () => JSON.stringify({ sent: W12.rth.length, home: p12 && p12.home }));
  }

  // 13. A WINDOW WHOSE SAVES ARE REFUSED cannot record a wait on the console: it fires at once, and says so
  const W13 = world({ conflict: true, conflictSave: true, prevRun: "running", runSeq: 4 }); W13.tick(T0);
  const W13r = world({ conflict: true, conflictSave: true, prevRun: "running", runSeq: 4, console: { end_wait_min: 10, end_wait: rec7 } });
  W13r.tick(T0 + 300); const held13 = W13r.rth.length; W13r.tick(T0 + 600);
  await check("13. A PLAN CONFLICT (this window's saves refused): with no wait on the console End of plan RTH goes at once, "
        + "its why 'not kept', said; with one already recorded on the console, it is kept to its end",
        () => W13.rth.length === 1 && W13.rth[0].waited === "its End wait not kept: this window cannot save the plan"
              && /^END WAIT NOT KEPT/.test(W13.slot) && held13 === 0 && W13r.rth.length === 1,
        () => JSON.stringify({ at: W13.rth.length, why: W13.rth[0] && W13.rth[0].waited, held13, r: W13r.rth.length }));

  // 14. THE MINUTES CHANGED IN THE WAIT: lower shortens it, higher never lengthens it, 0 ends it
  const mins = (m, t) => { const w = world({ prevRun: "running", runSeq: 4 }); w.tick(T0); w.console.end_wait_min = m;
    w.tick(t - 1); const before = w.rth.length, shown = w.api.endWaitShown(); w.tick(t);
    return [before, w.rth.length, shown ? shown.until - T0 : null]; };
  const lower14 = mins(5, T0 + 300), raise14 = mins(20, T0 + 600), zero14 = mins(0, T0 + 10);
  await check("14. THE MINUTES CHANGED during the wait: lowered to 5, she goes 5 min from its start; raised to 20, still at the "
        + "10 recorded; set to 0, at once - and the cards say the end she will go at",
        () => lower14.join() === "0,1,300" && raise14.join() === "0,1,600" && zero14[1] === 1 && zero14[2] === null,
        () => JSON.stringify({ lower14, raise14, zero14 }));

  // 15. PAUSED: nothing fires; resumed (her run kept), at once past the end
  const W15 = world({ prevRun: "running", runSeq: 4 }); W15.tick(T0);
  W15.tick(T0 + 300, { run: "paused" }).tick(T0 + 900, { run: "paused" });
  const paused15 = W15.rth.length;
  W15.tick(T0 + 950);
  await check("15. PAUSED in the wait (the console pauses her with no window in charge): nothing sent past its end; resumed - "
        + "her run kept - End of plan RTH goes at once",
        () => paused15 === 0 && W15.rth.length === 1, () => JSON.stringify({ paused15, sent: W15.rth.length }));

  // 16. THE FIELD: minutes from 0 to 240, blank for none; anything else refused and put back, nothing saved
  const W16 = world({ mission: { end_wait_min: 10 } });
  const typed = (v) => { W16.api.els["#c_endwait"].value = v; const n = W16.saves; W16.api.setEndWait();
    return [W16.api.get().mission.end_wait_min, W16.api.els["#c_endwait"].value, W16.saves - n]; };
  const f16 = { "12.4": typed("12.4"), "": typed(""), "240": typed("240"), "241": typed("241"), "-1": typed("-1"), abc: typed("abc"), "0": typed("0") };
  await check("16. THE FIELD takes whole minutes from 0 to 240 (12.4 is 12; blank or 0 is none, shown blank), each saved; 241, "
        + "-1 or text is refused - the field put back, nothing saved, said",
        () => JSON.stringify(f16) === JSON.stringify({ "12.4": [12, 12, 1], "": [0, "", 1], "240": [240, 240, 1], "241": [240, 240, 0],
                                                       "-1": [240, 240, 0], abc: [240, 240, 0], "0": [0, "", 1] })
              && W16.notes.filter((n) => /^End wait refused/.test(n)).length === 3,
        () => JSON.stringify({ f16, notes: W16.notes }));

  // 17. EVERY WORD AN OPERATOR READS OF IT, exactly
  const until1 = T0 + 600;
  const W17 = world({ prevRun: "running", runSeq: 4 }); W17.tick(T0); W17.tick(T0 + 181);
  const shown17 = W17.api.endWaitShown();
  const W17n = world({ prevRun: "running", runSeq: 4, console: { end_wait_min: 15, end_wait: null } });
  W17n.tick(T0 - 30, { status: { holding: false } });
  const ahead17 = W17n.api.endWaitShown();
  const tip = (id) => { const m = new RegExp('id="' + id + '"[^>]*?title="([^"]*)"').exec(H); return m ? m[1] : null; };
  const GOT = {
    startBanner: W1.banners[0],
    cutBanner: near4.slot,
    notKeptBanner: W13.slot,
    fieldRefused: W16.notes.find((n) => /^End wait refused/.test(n)),
    whyAfter: W1.rth[0] && W1.rth[0].waited,
    whyCut: near4.rth[0] && near4.rth[0].waited,
    whyNotKept: W13.rth[0] && W13.rth[0].waited,
    standing: shown17 ? W17.api.endWaitTxt(shown17) : null,
    ahead: ahead17 ? W17n.api.endWaitTxt(ahead17) : null,
    recordFields: keys(r1),
    chainWhy: /why: "End of plan RTH, at the end of the plan she flew"\s*\+ \(typeof opts\.waited === "string" && opts\.waited \? ", " \+ opts\.waited : ""\)/.test(grab("doRTH")),
    statusLine: /: rthPending\(\) \? "END OF PLAN — " \+ \(endWait \? endWaitTxt\(endWait\) : "returning home"\) \+ " \(RTH\)"/.test(grab("updateMissionCard")),
    endMode: /\$\("#mi_endmode"\)\.textContent = endWait \? endWaitTxt\(endWait\) : endAction\(\);/.test(grab("updateMissionCard")),
    intentRow: /\? \(endWait \? endWaitTxt\(endWait\) : "return to home"\) \+ \(rthChainFailed \?/.test(grab("renderIntent")),
    arrival: /"End of plan RTH sends her home from here" \+ \(endWait \? " after a " \+ endWait\.min \+ " min wait" : ""\) \+ "\."/.test(grab("sailAtEnd")),
    pathSummary: /\+ \(end && end\.value === "rth" && \+v\("#c_endwait"\) > 0 \? " after " \+ v\("#c_endwait"\) \+ " min" : ""\)/.test(H),
    tipEndWait: tip("c_endwait"),
    tipEndOfPlan: tip("c_completion"),
    pyRefusal: got && got.body && got.body["241"],
    pyNotes: got && got.notes,
  };
  const WANT = {
    startBanner: "END OF PLAN: holding 10 min (End wait), then home at " + hms(until1) + ". Press RTH to send her now, or set End "
      + "of plan to Loiter to keep her here. With no window in charge the console pauses her, and nothing sends her home until "
      + "she is resumed.",
    cutBanner: "END WAIT CUT SHORT: her fuel is near the RTH point, so End of plan RTH sends her home now. (The low-fuel monitor "
      + "still sends her itself at the RTH point.)",
    notKeptBanner: "END WAIT NOT KEPT: this window cannot save the plan, so the wait cannot be recorded on the console - End of "
      + "plan RTH sends her home now.",
    fieldRefused: "End wait refused: it is minutes from 0 to 240 (blank or 0 is no wait) - nothing was changed.",
    whyAfter: "after its End wait of 10 min",
    whyCut: "its End wait cut short: fuel near the RTH point",
    whyNotKept: "its End wait not kept: this window cannot save the plan",
    standing: "holding 7 min, then home at " + hms(until1),
    ahead: "home after a 15 min wait",
    recordFields: "boot,run_seq,start,until",
    chainWhy: true, statusLine: true, endMode: true, intentRow: true, arrival: true, pathSummary: true,
    tipEndWait: "Minutes End of plan RTH holds her at the end of a Go-To, a Transit or a passage's arrival before it sends her "
      + "home - blank or 0 is none. A survey or search goes home at once; RTH sends her sooner.&#10;More: Operations manual "
      + "11.5 End of plan — where the run leaves the vessel",
    tipEndOfPlan: "What she does when a plan, Go-To or Transit ends: RTH goes home and station-keeps (default; End wait can hold "
      + "her first), Complete stops, Loiter holds at the last waypoint, Repeat loops until Stop.&#10;More: Operations manual "
      + "11.5 End of plan — where the run leaves the vessel",
    pyRefusal: "end_wait_min must be a number of minutes from 0 to 240, or none (got 241) - nothing was saved",
    pyNotes: [
      "Go-To: driving to point, will station-keep on arrival; End of plan RTH waits 10 min there (End wait) before it sends her home.",
      "Go-To: following the ENC-aware route to the point (2 wpts), will station-keep on arrival; End of plan RTH waits 10 min there (End wait) before it sends her home.",
      "Transit: following the route (2 wpts), will station-keep at the end; End of plan RTH waits 10 min there (End wait) before it sends her home.",
      "Go-To: driving to point, will station-keep on arrival.",
      "Go-To: following the ENC-aware route to the point (2 wpts), will station-keep on arrival.",
      "Transit: following the route (2 wpts), will station-keep at the end.",
      "Go-To: driving to point, will station-keep on arrival.",
      "Go-To: following the ENC-aware route to the point (2 wpts), will station-keep on arrival.",
      "Transit: following the route (2 wpts), will station-keep at the end.",
    ],
  };
  const bad17 = Object.keys(WANT).filter((k) => JSON.stringify(GOT[k]) !== JSON.stringify(WANT[k]));
  await check("17. EVERY WORD OF IT, EXACTLY: the wait's banners (begun, cut short, not kept), the field's refusal, the chain's "
        + "order's why (after, cut short, not kept), the cards' words (standing, ahead), the record's fields, the Mission card's "
        + "End mode and status line, the Intent card's row, the arrival banner, the Path card's summary, both tips, the "
        + "console's refusal and its run notes (with the wait under RTH, and without it under Loiter or with none)",
        () => bad17.length === 0,
        () => bad17.length ? JSON.stringify(bad17.map((k) => ({ [k]: GOT[k] }))) : Object.keys(WANT).length + " held");

  // 18. WHERE IT IS ASKED: the chain's LAST term, the order carries its why, and cmd asks endWaitFollow after a command is taken
  const cmdSrc = grab("cmd");
  const at18 = {
    last: /&& !rthChained && !seqMoved && endWaitLets\(s\)\)\{\s*rthChained=true;\s*flashNote\("End of plan — chaining Return-to-Home\."\);\s*doRTH\(\{chained:true, waited:endWaitWhy\}\);\s*\}$/.test(FIRE),
    follow: /recordAction\("cmd", cmdLabel\(path, body\), said !== noteBefore \? said : ""\);\s*if\(typeof endWaitFollow === "function"\) try\{ endWaitFollow\(issuer, seqBefore, j\); \}catch\(e\)\{ console\.error\(e\); \}\s*return j;/.test(cmdSrc)
            && /const seqBefore = S\.run_seq;/.test(cmdSrc),
  };
  await check("18. WHERE IT IS ASKED: the End wait is the chain's LAST term (its record written only where all the rest hold) and "
        + "its why rides on the order; cmd hands every command taken to endWaitFollow, with her motion before it",
        () => at18.last && at18.follow, () => JSON.stringify(at18));

  // 19. NEVER OVER AN ALARM: the slot is one, and the wait's words go in a note while a ⚠⚠ alarm stands
  const W19 = world({ prevRun: "running", runSeq: 4 });
  Object.assign(W19.api.els["#encbanner"], { textContent: "⚠⚠ IN EXTREMIS: a test alarm", style: { display: "block" } });
  W19.tick(T0);
  const W19n = world({ prevRun: "running", runSeq: 4 }); W19n.tick(T0);
  Object.assign(W19n.api.els["#encbanner"], { textContent: "⚠⚠ IN EXTREMIS: a test alarm", style: { display: "block" } });
  W19n.api.set("fuelNow", { state: "near", w: { mode: "rth" } }); W19n.tick(T0 + 60);
  await check("19. NEVER OVER AN ALARM: with the guard's ⚠⚠ alarm standing, the wait begun and the wait cut short are said in "
        + "a note and the alarm stays; the wait itself is recorded and kept, and cut short it goes, as anywhere",
        () => W19.slot === "⚠⚠ IN EXTREMIS: a test alarm" && W19.notes.some((n) => /^END OF PLAN: holding 10 min/.test(n))
              && recOf(W19) && W19.rth.length === 0
              && W19n.slot === "⚠⚠ IN EXTREMIS: a test alarm" && W19n.notes.some((n) => /^END WAIT CUT SHORT/.test(n)) && W19n.rth.length === 1,
        () => JSON.stringify({ slot: W19.slot, notes: W19.notes, sent: W19.rth.length, slotN: W19n.slot, notesN: W19n.notes }));

  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();
