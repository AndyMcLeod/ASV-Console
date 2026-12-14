// tests/end_action.js - what does this run DO when it ends?
//
// Andy's report: with End of Plan = RTH the boat does come home at the end of a Go-To, a
// Transit or a Survey - the chain works - but until it fired, every readout said the run
// would LOITER. The vessel-status card read "goto · loiter" and the Mission card's End mode
// read LOITER, right up to the moment the boat turned for home. The one thing the operator
// wanted to confirm before the run ended was the one thing the console would not say.
//
// The cause is the same shape as the completion-field bug (HANDOFF_ARCHIVE.md, "END-OF-PLAN SETTING vs RUN
// COMPLETION"): `run_completion`
// is the literal completion the LINK was uploaded with, and for a Go-To / Transit / Hold
// that really is "loiter" - the run does station-keep at its endpoint. What happens NEXT is
// the console's end-of-plan RTH chain, which is a separate mechanism the readouts knew
// nothing about. So the readouts were each accurate about their own field and wrong about
// the boat.
//
// endAction() is the third value - what the operator actually asked: where does this run
// LEAVE THE BOAT? It is the only thing the two cards show now.
//
//   node tests/end_action.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// The rules it encodes, each of which is a way to get this wrong:
//   * The link holds at the last waypoint for BOTH "loiter" and "rth". "rth" only becomes
//     a return home because the CONSOLE chains one on seeing that hold. So the field never
//     decides on its own - the chain does.
//   * A run that never holds (repeat laps forever, complete stops) can never chain, so it
//     must not be advertised as an RTH however the setting reads.
//   * The chain needs a home, ARM and no E-STOP. Without them it cannot fire and the card
//     must not promise a return.
//   * Once the chain has been TRIED AND REFUSED (no route home), the boat stays at its
//     endpoint - retract the promise rather than keep displaying it.
//
// PROVEN BY MUTATION (verified by mutation, not assumed): drop the runHolds() guard from rthPending and
// 10 and 11 fail. Drop the `rc === "rth" -> "loiter"` fallback in endAction and 6 and 12
// fail. Read run_completion instead of the live setting in rthPending and 1, 2 and 12 fail.
// Drop the rthChainFailed guard and 9 fails. Drop the armed/estop guards and 7 and 8 fail.
// Drop the `behavior !== "rth"` guard and 5 fails. Re-arm the chain on every running frame
// (drop the !holding test) and 15 fails; re-arm only on idle -> running, the behavior that
// produced the live bug, and 14 fails. (2026-11-16, 16f: re-arm on any motion under way - drop the
// test of the run she held on - and 16f fails; never write the run she holds on, and 16f; key it
// without the link's boot_id, and 16f; without run_seq, and 14; drop the console-without-run_seq
// rule, and 14b; re-arm a stopped boat whose run differs, and 16.)
//
// NOTE: this suite evaluates page code SLOPPY - a direct eval, so the page's function declarations bind into this
// file. The page itself is <script type="module">, which runs STRICT: an assignment to an undeclared name passes
// here and throws in the page. tests/page_strict.js parses the page and its modules as strict modules; that runtime
// difference is not checked anywhere.

// --- crash guard: a throw outside a check() must still REPORT ------------------------
// check() turns a throw inside its own thunk into a failed check. Scenario SETUP is not
// inside one - building a world, eval-ing page code, awaiting a fetch - and a throw there
// would kill the process before a single FAIL line printed. "No FAIL lines" and "the
// process died" are indistinguishable to anything reading stdout, so a mutation that
// crashes this suite would score as SURVIVED. Report it instead, in the normal format.
function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

// the AVOIDING record the guard, the resumes and setPlanIntent now touch (2026-11-02):
// a stub, because this suite owns none of the flag's behavior - tests/ais_avoid.js does.
let avoiding = null; const avoidingRaise = (why, kind, rejoin) => { avoiding = {why, kind, rejoin}; }; const avoidingNow = () => avoiding;


const fs = require("fs");
const path = require("path");

// ASV_HTML points this at a SIDECAR copy for a mutation run - without it a sweep writes
// its mutants to a file this suite never reads and scores every one as SURVIVED (audited
// 2026-09-21: 21 of the 53 suites reading this page had no override).
const H = fs.readFileSync(process.env.ASV_HTML
                || path.join(__dirname, "..", "static", "asv.html"), "utf8");
// the REAL vessel block, so a check leaning on a hull color reads the shipped default
const { V } = require("../static/js/state.js");
// currentActivity now asks linePhase whether the boat is on a line's LEAD or its COVERAGE,
// and linePhase measures with the real geodesy. Given here rather than stubbed - a stub
// would let this suite pass against a page whose phase test had drifted from the one the
// boat is flown by. The fixtures below carry NO lead, so every line here is all coverage
// and the phase branches are never entered; they are driven in tests/survey_lead.js.
const { distTo, llEN } = require("../static/js/geodesy.js");
function fmtDist(m){ return Math.round(m) + " m"; }
// the page reads chart colors from CSS custom properties; there is no stylesheet here, so
// the fallback has to answer with SOMETHING - a boat drawn in "" is an invisible boat.
function getCSS(){ return "#39c0ff"; }

// a module-level `const NAME = ...;` pulled out verbatim - the REAL tuning value
function grabDecl(name) {
  for (const kw of ["const ", "let "]) {
    const i = H.indexOf(kw + name + " =");
    if (i >= 0) return H.slice(i, H.indexOf(";", i) + 1);
  }
  throw new Error("test setup: declaration " + name + " not found (renamed?)");
}
function grab(name) {
  const start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}

var S = null, rthChained = false, rthChainFailed = false, rthChainBusyAt = 0, mission = { completion: "rth" };   // (rthChainBusyAt: a busy far RTH's retry, which re-arming clears - passage_sail 17h)
var rthChainEscapeRun = null;   // (the run whose end has waited once on the guard after an escape, which re-arming clears too - passage_sail 16i)
var rthHeldRun = null;          // (the motion she was last seen holding on: under way on it is no commanded run - 16f)
// eslint-disable-next-line no-eval
// CHAINABLE_BEHAVIORS comes across VERBATIM with its helper - the real list, so a behavior
// added to the page is tested here rather than in a copy of it that can drift.
eval(grabDecl("CHAINABLE_BEHAVIORS") + "\n" + grab("chainableRun") + "\n" +
     grab("runCompletion") + "\n" + grab("runHolds") + "\n" +
     // heldSplitRun (sequenced surveys 3b): the hold before a survey's split is not an end of plan
     "var pendingHold = null;\n" + grab("heldSplitRun") + "\n" + grab("onSplitRun") + "\n" +
     // the passage being sailed (2026-10-12): its holds are not an end of plan - this world sails none
     "var sailOwnsHold = () => false;\n" +
     grab("rthPending") + "\n" + grab("endAction") + "\n" + grab("chainRunKey") + "\n" + grab("rearmRthChain"));

let fails = 0;
function check(name, cond, detail) {
  console.log((cond ? "  ok   " : "  FAIL ") + name + (detail ? "   [" + detail + "]" : ""));
  if (!cond) fails++;
}

// A live /api/state, as the two cards see it. `completion` is the operator's END-OF-PLAN
// SETTING; `run_completion` is what the link was uploaded with for the run in progress.
function state(over) {
  return Object.assign({
    behavior: "goto", completion: "rth", run_completion: "loiter",
    home: { lat: 38.78965, lon: -75.16094 }, armed: true, estop: false, run: "running"
  }, over || {});
}
// endAction() reads the module globals the page sets, so drive it the way the page does.
function endWith(over, failed) {
  S = state(over); rthChainFailed = !!failed;
  return endAction();
}

console.log("End action — the card must name where the run leaves the boat:");

// 1-3. THE REPORTED CASE, in all three modes Andy named. Each of these runs is uploaded
// with completion "loiter" or "rth" and each ends with the console chaining a real,
// ENC-routed Return-to-Home. All three must read rth from the moment the run starts.
check("1. a Go-To under End of Plan = RTH ends at HOME, not at its point",
      endWith({ behavior: "goto", run_completion: "loiter" }) === "rth",
      "goto + setting rth -> rth (was loiter)");
check("2. a Transit under End of Plan = RTH ends at HOME",
      endWith({ behavior: "transit", run_completion: "loiter" }) === "rth",
      "transit + setting rth -> rth (was loiter)");
check("3. a Survey under End of Plan = RTH ends at HOME",
      endWith({ behavior: "survey", run_completion: "rth" }) === "rth");

// 4. The other settings are untouched - this must not turn every run into an RTH.
check("4. End of Plan = Loiter still loiters",
      endWith({ behavior: "goto", completion: "loiter", run_completion: "loiter" }) === "loiter");

// 5. The chained RTH is itself a run, and IT station-keeps at home. Without the
// behavior guard the card would read "rth · rth" and the chain would look un-fired.
check("5. the RTH run itself station-keeps at home — it does not chain another",
      endWith({ behavior: "rth", run_completion: "loiter" }) === "loiter" &&
      (S = state({ behavior: "rth" }), rthPending() === false),
      "behavior rth -> 'rth · loiter'");

// 5b. THE IN-EXTREMIS ESCAPE, the same guard extended to a second behavior. Andy watched
// this live at Eastport, 2026-09-03: the clearance guard steered clear of a pier (behavior
// "escape"), held there, and - because the operator's STANDING setting was still End of
// Plan = RTH, which an emergency does not touch - the chain read that hold as "the plan is
// over" and sent the boat straight back toward the pier it had just been steered clear of.
// Nine seconds later. A second escape fired three seconds after THAT. The safety
// intervention was undoing itself, on repeat, entirely on its own telemetry.
check("5b. an escape hold likewise station-keeps at the escape point — it never chains a " +
      "return, however the standing setting reads",
      endWith({ behavior: "escape", run_completion: "loiter" }) === "loiter" &&
      (S = state({ behavior: "escape" }), rthPending() === false),
      "behavior escape -> 'loiter', not 'rth' — a Go-To-shaped escape used to promise " +
      "(and then fire) exactly the return it had just steered clear of");

// 5c. THE GUARD'S OTHER RUNG, and the one that actually put a boat on a pier. `escape` was
// excluded when the helm rung was found chaining; `hold` was not, and it is the SAME shape -
// the guard says "stop, you are standing into it", the boat holds, and the chain reads that
// hold as a finished plan. Measured at Eastport, 2026-09-03 (session 20260903-170505): NINE
// hold -> RTH chains in three minutes, every one of them answered within a second, every one
// of them aimed at a HOME with 1.47 m of clear water round it. The boat reached 1.74 m from
// that point at 6.07 kn.
//
// ⚠ SO THE QUESTION IS ASKED THE OTHER WAY ROUND NOW. A blacklist of behaviors that must
// not chain was one short twice; the whitelist names what a chain may fire FROM - a plan that
// ran to its end - and a new safety behavior is excluded by default rather than by having
// been remembered.
check("5c. a guard HOLD is not a finished plan — the rung that says 'stop, you are standing "
      + "into it' must never be answered by a return to the thing it stopped for",
      endWith({ behavior: "hold", run_completion: "loiter" }) === "loiter" &&
      (S = state({ behavior: "hold" }), rthPending() === false),
      "nine of these in three minutes drove a boat at a pier with 1.47 m of clear water");
check("5d. ... and the whitelist still lets a real plan end at home: survey, search, goto "
      + "and transit all chain, and nothing else does",
      ["survey", "search", "goto", "transit"].every(
        (b) => (S = state({ behavior: b }), rthPending() === true)) &&
      ["hold", "escape", "rth"].every(
        (b) => (S = state({ behavior: b }), rthPending() === false)),
      "a blacklist was one short twice; this is the same question asked the other way round");

// 5e. THE HOLD BEFORE A SURVEY (sequenced surveys 3b, 2026-10-02). Its split is a SURVEY run ending in a LOITER the
// setting does not ask for - and with End of plan RTH the chain sent her home from the point she was told to wait at
// (found only live). A pending hold is what says so: the same frame WITHOUT one is a plan uploaded under Loiter and
// switched to RTH while it ran, which has always chained home and still must.
pendingHold = { sv: "S2", at: 1 };
const atHold = (S = state({ behavior: "survey", run_completion: "loiter" }), rthPending());
pendingHold = null;
const switched = (S = state({ behavior: "survey", run_completion: "loiter" }), rthPending());
check("5e. a hold's split does not chain home at the held survey's start - and the same run with no hold pending (a "
      + "plan switched to RTH while it ran) still does",
      atHold === false && switched === true, "at a hold: " + atHold + ", switched mid-run: " + switched);

// 6-9. THE CHAIN'S PRECONDITIONS. Each of these makes the chain unable to fire, so the
// promise has to be retracted - a card that says "rth" when the boat is going to sit at
// its last waypoint is worse than one that said loiter all along.
check("6. no home set — nothing to return to, so it is a loiter",
      endWith({ home: null, run_completion: "rth", behavior: "survey" }) === "loiter" &&
      endWith({ home: null }) === "loiter");
check("7. disarmed — the chain cannot command the boat",
      endWith({ armed: false }) === "loiter");
check("8. E-STOP — likewise",
      endWith({ estop: true }) === "loiter");
check("9. the chain was tried and REFUSED (no route home) — retract the promise",
      endWith({}, true) === "loiter",
      "rthChainFailed -> the boat stays at its endpoint, and the card says so");

// 10-11. A run that never HOLDS can never chain, whatever the setting says. The link stops
// at the last waypoint only for loiter/rth; repeat laps forever and complete shuts down.
// This is the guard most likely to be dropped as redundant - it is not.
check("10. a REPEAT run never reaches an end, so no RTH can chain",
      endWith({ behavior: "survey", run_completion: "repeat" }) === "repeat");
check("11. a COMPLETE run stops rather than holding, so no RTH can chain",
      endWith({ behavior: "survey", run_completion: "complete" }) === "complete");

// 12. The setting is LIVE and the run's field is frozen at upload. Change the selector to
// Loiter during a survey started under RTH and the chain (which reads the live setting)
// stops - so the run's own "rth" is now just a hold. Reading run_completion here would
// keep showing an RTH that is no longer going to happen: the exact drift that made the
// completion field two fields in the first place.
check("12. setting changed to Loiter mid-run — a run-field 'rth' is only a hold",
      endWith({ behavior: "survey", completion: "loiter", run_completion: "rth" }) === "loiter",
      "live setting decides, not the uploaded field");

// 13. And the whole thing with nothing in the way.
check("13. survey, setting rth, everything armed and homed — rth",
      endWith({ behavior: "survey", run_completion: "rth" }) === "rth" &&
      (S = state({ behavior: "survey", run_completion: "rth" }), rthPending() === true));

// 14-16. RE-ARMING THE ONE-SHOT. Found live: the chain fired for a Go-To, and a SECOND
// Go-To was then commanded while the boat was still running. `run` never left "running",
// so the idle -> running edge that used to re-arm the chain never fired, and the second
// run held at its endpoint indefinitely - with the card promising a return home the whole
// time. Being under way is the signal, not a run starting.
// (The frames as onState reads them, the console's own run identity on each - link b1: first her HOLD at the end of run
// 4, where the chain was spent (every frame of a hold writes the run she holds on; the chain fires only on one), then
// `over`. A new commanded motion moves run_seq - measured on a throwaway console: a Go-To given while one runs, the
// escape - and the routed re-approach to her hold does not: 16f.)
// heldSeq null = a console that publishes no run_seq at all: the key is left out of both frames (NOT undefined, which the
// default parameter turns back into 4 - the first draft's 14b passed nothing that way).
function rearm(over, chained, heldSeq = 4) {
  const seq = heldSeq === null ? {} : { run_seq: heldSeq };
  rthHeldRun = null;
  rearmRthChain(state(Object.assign({ boot_id: "b1", status: { holding: true } }, seq)), { holding: true });
  const s = state(Object.assign({ boot_id: "b1" }, seq, over)); rthChained = !!chained; rthChainFailed = !!chained;
  rearmRthChain(s, s.status || {});
  return rthChained;
}
check("14. THE LIVE BUG: a new run commanded while under way re-arms the chain",
      rearm({ behavior: "goto", run_seq: 5, status: { holding: false } }, true) === false,
      "run never left 'running', so nothing else would have re-armed it");
check("14b. ... and from a console that publishes no run_seq at all - on her hold, and under way - under way re-arms it as "
      + "it always did",
      rearm({ behavior: "goto", status: { holding: false } }, true, null) === false,
      "nothing on such a frame tells one motion from another: the 2026-08-01 rule stands");
// (holding on the run she held on: a hold on ANOTHER run is that motion seen first at its hold, and re-arms - 16g)
check("15. ... but HOLDING does not — including the seconds doRTH spends routing",
      rearm({ behavior: "goto", run_seq: 4, status: { holding: true } }, true) === true
      && rearm({ behavior: "goto", status: { holding: true } }, true, null) === true,
      "the one-shot still stops the chain re-firing every telemetry frame");
check("16. ... and a stopped boat does not re-arm anything either",
      rearm({ run: "idle", status: { holding: false } }, true) === true
      && rearm({ run: "idle", run_seq: 5, status: { holding: false } }, true) === true
      && rearm({ run: "idle", status: { holding: false } }, true, null) === true);

// 16f. THE GUARD'S OWN UPKEEP IS NOT A COMMANDED RUN (2026-11-16, the reviews of the chain's re-arm). The console's routed
// re-approach - she was set beyond the water certified clear round her hold, and is routed back (reapproachIfSetOff ->
// Engine.reapproach) - puts her under way for the leg back onto station with her run, her behavior and her run_seq as
// they were (measured on a throwaway console). Read as a commanded run, its frames cleared a chain that had been
// RECORDED - refused, or withdrawn by the operator's word, or ended in its retry's wait - and it fired again on her
// return. Recorded at run 4's end: every one of the chain's four marks survives the re-approach's frames; a NEW motion
// under way - run 5, the escape on run 5, the same run number on a new link - clears all four, as before.
function after(over) {
  rthHeldRun = null;
  rearmRthChain(state({ boot_id: "b1", run_seq: 4, status: { holding: true } }), { holding: true });   // her hold, run 4
  rthChained = true; rthChainFailed = true; rthChainBusyAt = 12345; rthChainEscapeRun = "b1/4";   // the chain spent there
  const s = state(Object.assign({ boot_id: "b1", run_seq: 4, status: { holding: false } }, over));
  rearmRthChain(s, s.status);
  return JSON.stringify([rthChained, rthChainFailed, rthChainBusyAt, rthChainEscapeRun]);
}
const KEPT = JSON.stringify([true, true, 12345, "b1/4"]), CLEARED = JSON.stringify([false, false, 0, null]);
const f16 = { reapproach: after({}), newRun: after({ run_seq: 5 }), escape: after({ run_seq: 5, behavior: "escape" }),
              newLink: after({ boot_id: "b2" }) };
check("16f. ⚠ THE ROUTED RE-APPROACH TO HER HOLD - under way on the run she held on - leaves a RECORDED chain recorded (its "
      + "one-shot, its refusal, its retry's wait and its escape mark all kept); a new motion under way - another run, the "
      + "guard's escape, the same run number on a new link - re-arms all of it, as before",
      f16.reapproach === KEPT && f16.newRun === CLEARED && f16.escape === CLEARED && f16.newLink === CLEARED,
      JSON.stringify(f16));

// 16g. A NEW MOTION SEEN FIRST AT ITS HOLD (the review of 16f, the same day; pre-existing). A tab that saw no frame of a
// new motion under way - a Go-To whose target lies inside her arrival radius, a dropped push, a hidden tab polling once a
// minute - left the new run on the spent chain: her end of mission sent nothing. A hold frame on a motion other than the
// one she was last seen holding on is that motion's, and re-arms as under way would have. KEPT: a hold on her own run
// (every frame of it), a console with no run_seq, and a tab's FIRST hold (nothing seen before it: a reload is freshRun's).
function heldOn(over, first) {
  rthHeldRun = null;
  if (!first) rearmRthChain(state({ boot_id: "b1", run_seq: 4, status: { holding: true } }), { holding: true });
  rthChained = true; rthChainFailed = true; rthChainBusyAt = 12345; rthChainEscapeRun = "b1/4";
  const s = state(Object.assign({ boot_id: "b1", run_seq: 4, status: { holding: true } }, over));
  rearmRthChain(s, s.status);
  return JSON.stringify([rthChained, rthChainFailed, rthChainBusyAt, rthChainEscapeRun]);
}
const g16 = { newRun: heldOn({ run_seq: 5 }), newLink: heldOn({ boot_id: "b2" }), escape: heldOn({ run_seq: 5, behavior: "escape" }),
              sameRun: heldOn({}), firstHold: heldOn({ run_seq: 5 }, true), noSeq: heldOn({ run_seq: undefined }),
              held: (heldOn({ run_seq: 5 }), String(rthHeldRun)) };
// (noSeq: a console that publishes none is read as before - a hold never re-arms there: its key reads "b1/undefined")
rthHeldRun = null;
rearmRthChain(state({ boot_id: "b1", status: { holding: true } }), { holding: true });
rthChained = true; rthChainFailed = true;
rearmRthChain(state({ boot_id: "b1", status: { holding: true } }), { holding: true });
g16.noSeqKept = rthChained && rthChainFailed;
check("16g. ⚠ A NEW MOTION SEEN FIRST AT ITS HOLD - another run, a new link, the guard's escape - re-arms the chain, all four "
      + "marks, as a frame of it under way would have; and the run she holds on is the one written. KEPT: a hold on her own "
      + "run, a tab's first hold, a console that publishes no run_seq",
      g16.newRun === CLEARED && g16.newLink === CLEARED && g16.escape === CLEARED && g16.held === "b1/5"
      && g16.sameRun === KEPT && g16.firstHold === KEPT && g16.noSeq === KEPT && g16.noSeqKept === true,
      JSON.stringify(g16));

// 16b. THE ACTUAL FIX, PINNED AT ITS OWN SITE. Every check above tests rthPending() and
// rearmRthChain() in isolation - the PREDICTORS. The chain that actually COMMANDS doRTH()
// is a separate, literal `if` inline in onState, deliberately duplicating the same
// conditions rather than calling rthPending() (it also gates on the one-shot `rthChained`,
// which is a firing-only concern rthPending() has no reason to know about). A predictor
// can be fixed and its subject left untouched - which is exactly the shape of bug this
// pins: the fire site needed its OWN "escape" exclusion, not just its predictive cousin's.
{
  const start = H.indexOf("function onState(");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  const onStateSrc = H.slice(start, k + 1);
  const fireBlock = onStateSrc.slice(onStateSrc.indexOf("End-of-Plan RTH"),
                                      onStateSrc.indexOf("reapproachIfSetOff"));
  // ⚠ NO THUNK: this file's check() reads `cond` directly rather than calling it (unlike
  // clearance_guard.js / in_extremis.js), so an `() => ...` wrapper here is a function
  // OBJECT - always truthy - and the check would be permanently green. Evaluated eagerly,
  // matching every other check in this file.
  // (the End wait, 2026-12-13: the order carries why it fires when a wait held her - tests/end_wait.js)
  const fires = /chainableRun\(s\.behavior\)/.test(fireBlock) && /doRTH\(\{chained:true, waited:endWaitWhy\}\)/.test(fireBlock);
  check("16b. the LITERAL chain-fire condition in onState asks the WHITELIST, not just " +
        "rthPending() and not a blacklist of its own",
        fires,
        /chainableRun\(s\.behavior\)/.test(fireBlock)
          ? "chainableRun() - the same question rthPending() asks"
          : "MISSING — a guard hold or escape would still chain doRTH() here");
  // 16d. A FRAME THAT STARTS A MOTION CANNOT ALSO END IT (2026-09-27). The Start of a staged plan is
  // pushed with the new run's name; before the server fix it carried the OLD plan's telemetry too - a
  // hold's 1/1, holding - and the chain read a survey at its last waypoint: Andy's held resume was
  // answered 7 ms later by a Return-to-Home. The fire site asks `seqMoved`, read where run_seq moves.
  // (and the End wait's gate after it, LAST, 2026-12-13 - its record is written only where every term before it holds)
  const waits = /&& !rthChained && !seqMoved && endWaitLets\(s\)\)\{/.test(fireBlock)
             && /const seqMoved = s\.run_seq!=null && s\.run_seq!==runSeq;/.test(onStateSrc);
  check("16d. ... and never fires on the frame that moved run_seq - the frame that started the run is not evidence it ended",
        waits,
        waits ? "`&& !seqMoved` on the fire condition, `seqMoved` read where run_seq moves"
              : "MISSING — the Start of a staged plan can chain a Return-to-Home off the previous plan's telemetry");
  // 16e. THE HOLD BEFORE A SURVEY (3b, 2026-10-02), at the FIRE SITE: the first live run of the hold was answered by
  // "End of plan — chaining Return-to-Home" at the held survey's start. 5e pins the predictor; this pins the subject.
  const holdOff = /chainableRun\(s\.behavior\) && !heldSplitRun\(s\)/.test(fireBlock);
  check("16e. ... and the literal fire condition skips a hold's split - she waits for Continue, she is not sent home",
        holdOff, holdOff ? "`&& !heldSplitRun(s)` on the fire condition" : "MISSING — the chain sends her home from the hold");
  // 16c. And the whitelist is a whitelist: naming the behaviors that MAY chain is what
  // makes a new safety behavior excluded by default. A blacklist was one short twice.
  check("16c. the chainable set names plans that ended, and admits no guard command",
        ["survey", "search", "goto", "transit"].every((b) => chainableRun(b)) &&
        !chainableRun("hold") && !chainableRun("escape") && !chainableRun("rth") &&
        !chainableRun("") && !chainableRun(undefined),
        "an unknown or future behavior is excluded until someone decides otherwise");
}

// --- INTENT: the reasoning travels WITH the plan it describes -------------------------
// Andy, running in Pago Pago: "Path planning seems odd but workable. is it possible to
// generate a path planning tool that continuously updates status and reasoning for current
// and immediate future intentions". The reasoning already existed - routed vs direct, the
// detour count, the Rule 9 lane and whether it was partial, legs with no clear detour - and
// was spent on ONE banner at commit time, so a track that looked odd could not be
// interrogated afterwards.
//
// THE INVARIANT THESE CHECKS EXIST FOR: the rationale is CAPTURED AT COMMIT and never
// re-derived. A re-derivation would describe whatever the console holds NOW rather than the
// route being flown - the fault the lane flag had before it traveled with its own route.
{
  // setPlanIntent counts the drawn picture's GENERATION (2026-09-22), so a command-bar
  // handler can tell "the plan I found" from "a plan commanded while I was in flight".
  // (setPlanIntent asks offshoreWhy for the Intent card's offshore lines, 2026-10-12 - tests/offshore_marks.js 8; and
  // passage.js deepWhy for deep water first's, which says nothing of a plan without a margin layer - tests/deep_first.js)
  // (and openwater.js openWaterWhy for open water first's, 2026-10-14 - tests/open_water.js)
  // (and channelfirst.js channelWhy for channel first's, 2026-12-02 - tests/channel_first.js; localtracks.js trackWhy
  //  for a local track's, 2026-12-03 - tests/local_tracks.js)
  var deepWhy = () => [], openWaterWhy = () => [], channelWhy = () => [], trackWhy = () => [], reachCutWhy = () => [], chartHandWhy = () => [], fmtDist = (m) => Math.round(m) + " m";
  // (cmdGen, escapeGen and cmdKind are eval-scoped lets: read through the var below, never re-declared out here - 18b)
  eval(grabDecl("planGen") + "\n" + grabDecl("cmdGen") + "\n" + grab("offshoreWhy") + "\n" + grab("setPlanIntent") + "\n" + grab("wptRole")
       // (and sentGen / sentKind, the pictures of something SENT, and planGen, every picture's own count: 18c)
       + "\nvar gensNow = () => [cmdGen, escapeGen, cmdUnstamped, cmdPressedMax, cmdKind, sentGen, sentKind, planGen];");
  var planIntent = null;
  // (HOW SHE ARRIVES is arrivalSay's line, 2026-10-08 - it reads the vessel's speeds and laws, none of which this
  // world has; these checks are about the routing lines, and say nothing of the arrival)
  var arrivalSay = () => null;
  const R = (n) => Array.from({length: n}, (_, i) => ({lat: 38.7 + i * 1e-3, lon: -75.1}));

  // 17. A ROUTED plan says so, and quotes the count the operator can check on the chart.
  let pi = setPlanIntent("goto", {routed: true, lane: false}, R(212));
  check("17. a routed plan records THAT it was routed, and via how many waypoints",
        pi.kind === "goto" && pi.why.some(w => /routed clear/.test(w.s) && /212/.test(w.s)),
        pi.why.map(w => w.s.slice(0, 40)).join(" | "));

  // 18. ... and its ACCEPTANCE PAIR: a direct plan must not claim to have been routed.
  // Without this, 17 would pass for a console that said "routed" every single time.
  pi = setPlanIntent("goto", {routed: false, lane: false}, R(2));
  check("18. a DIRECT plan says the straight line was already clear - it claims no detour",
        pi.why.some(w => /direct/.test(w.s)) && !pi.why.some(w => /routed clear/.test(w.s)),
        pi.why.map(w => w.s.slice(0, 44)).join(" | "));

  // 18b (2026-11-14 review). THE FAR RTH'S TWO COUNTS (rthFence, tests/passage_sail.js 17q): a motion this console commands
  // counts cmdGen, the guard's escape escapeGen, and the guard's own upkeep of the plan she is on - the routed re-approach to
  // her hold, its own resume of a leg it held - neither (a way home planned for minutes is not withdrawn by those)
  const gn0 = gensNow(); setPlanIntent("goto", {routed: false}, R(2)); const gn1 = gensNow();
  setPlanIntent("escape", null, R(1)); const gn2 = gensNow();
  setPlanIntent("transit", {routed: false}, R(2), true); const gn3 = gensNow();
  // (and the command's NAME is counted with it - cmdKind, what a withdrawal says - by a command only: the escape and the
  // guard's upkeep, under another kind, leave the Go-To's - the third review of 2026-11-16)
  // (and the upkeep of an ESCAPE she is holding on - the re-approach draws under the run's own kind, "escape" at an escape's
  // hold - counts neither: it counted escapeGen, so a far RTH asked from an escape's hold was withdrawn "by the guard's
  // escape" every time she was set off and routed back, nothing sent - the second review of 2026-11-16, measured)
  setPlanIntent("escape", null, R(1), true); const gn3e = gensNow();
  // (2026-11-16, the boxed return's review: and WHEN each was pressed - a command handed its press time keeps the latest
  // (cmdPressedMax), one handed none counts as a bare landing (cmdUnstamped), the guard's upkeep and the escape neither:
  // a press made before an RTH's is not "another command" to it - command_result 54i, 54k)
  setPlanIntent("goto", {routed: false}, R(2), false, 5000); const gn4 = gensNow();
  setPlanIntent("transit", {routed: false}, R(2), false, 4000); const gn5 = gensNow();
  setPlanIntent("goto", {routed: false}, R(2), true, 9000); setPlanIntent("escape", null, R(1), false, 9500); const gn6 = gensNow();
  const ownSites = [/setPlanIntent\(kind, plan, plan\.route, true\);/.test(grab("reapproachIfSetOff")),
                    /setPlanIntent\(beh, plan, tail, !!auto, pressedAt\);/.test(grab("resumeHeldLeg"))];
  check("18b. a commanded motion counts cmdGen, the guard's escape escapeGen (not cmdGen), the guard's own upkeep neither - an "
        + "escape's upkeep included; the command's name is counted with it, by a command only - and the re-approach and the "
        + "guard's own resume of a held leg say they are its upkeep; and each command's press time kept, the latest, one with "
        + "none a bare landing - the upkeep's and the escape's neither",
        gn1[0] === gn0[0] + 1 && gn1[1] === gn0[1] && gn2[0] === gn1[0] && gn2[1] === gn1[1] + 1 && gn3[0] === gn2[0] && gn3[1] === gn2[1]
        && gn1[2] === gn0[2] + 1 && gn2[2] === gn1[2] && gn3[2] === gn2[2] && gn3[3] === gn0[3]
        && gn3e[0] === gn3[0] && gn3e[1] === gn3[1] && gn3e[2] === gn3[2] && gn3e[3] === gn3[3]
        && gn4[0] === gn3e[0] + 1 && gn4[2] === gn3e[2] && gn4[3] === Math.max(gn3e[3], 5000)
        && gn5[0] === gn4[0] + 1 && gn5[2] === gn4[2] && gn5[3] === gn4[3]
        && gn6[0] === gn5[0] && gn6[2] === gn5[2] && gn6[3] === gn5[3]
        && [gn1, gn2, gn3, gn3e].every((g) => g[4] === "goto") && gn4[4] === "goto" && gn5[4] === "transit" && gn6[4] === "transit"
        && ownSites.every(Boolean),
        JSON.stringify({gn0, gn1, gn2, gn3, gn3e, gn4, gn5, gn6, ownSites}));

  // 18c (2026-11-16, the merge review's residual 1). A PICTURE OF A PLAN THAT WAS NOT SENT COUNTS NOTHING. A Transit or an
  // Upload with a leg no detour clears is refused by this console before any post, and drawn for its blocked legs
  // (doTransit, doUpload): handed as "unsent", it is a new picture (planGen) and no more - no command (cmdGen, its name,
  // its press time), so an RTH planning meanwhile is not withdrawn by a plan that went nowhere; and no picture of something
  // SENT (sentGen, sentKind), which is what the press's fence asks when her behavior moves (rthFence). Every other picture
  // is one of something sent: a command's, the guard's own upkeep, its escape. The page's own setPlanIntent; the legs still
  // drawn as blocked (the Intent card's count, its red line). command_result 54m and pause_resume 1n3 drive the two doors.
  const gu0 = gensNow();
  const blk = setPlanIntent("transit", {routed: false, unroutable: [[1, 2]]}, R(2), "unsent"); const gu1 = gensNow();
  setPlanIntent("survey", {routed: false}, R(2), true); const gu2 = gensNow();
  setPlanIntent("escape", null, R(1)); const gu3 = gensNow();
  setPlanIntent("goto", {routed: false}, R(2), false, 9900); const gu4 = gensNow();
  check("18c. a plan drawn \"unsent\" - blocked here, never posted - is a new picture and nothing else: no command counted, "
        + "named or timed, and no picture of something sent; the guard's own upkeep, its escape and a command each are one - "
        + "and the blocked legs are still drawn as blocked",
        gu1[7] === gu0[7] + 1 && JSON.stringify(gu1.slice(0, 7)) === JSON.stringify(gu0.slice(0, 7))
        && blk.kind === "transit" && blk.unsafe === 1 && blk.why.some(w => w.t === "bad" && /NO clear detour/.test(w.s))
        && gu2[5] === gu1[5] + 1 && gu2[6] === "survey" && gu2[0] === gu1[0] && gu2[4] === gu1[4]
        && gu3[5] === gu2[5] + 1 && gu3[6] === "escape" && gu3[1] === gu2[1] + 1
        && gu4[5] === gu3[5] + 1 && gu4[6] === "goto" && gu4[0] === gu3[0] + 1 && gu4[4] === "goto",
        JSON.stringify({gu0, gu1, gu2, gu3, gu4, blocked: [blk.kind, blk.unsafe]}));

  // 19. A PARTIAL lane must read differently from a full one - the distinction that matters
  // on the water: a route that rode the lane over part of itself and sat on a channel
  // centerline, the head-on position, for the rest.
  const full = setPlanIntent("transit", {routed: true, lane: true, partial: false}, R(9));
  const part = setPlanIntent("transit", {routed: true, lane: true, partial: true}, R(9));
  check("19. a PARTIAL keep-right lane reads as partial, and a full one does not",
        full.why.some(w => /keeping right in the channel lane/.test(w.s)) &&
        !full.why.some(w => /PARTIAL/.test(w.s)) &&
        part.why.some(w => /PARTIAL/.test(w.s)),
        "full: " + full.why[1].s.slice(0, 30) + " | partial: " + part.why[1].s.slice(0, 30));

  // 19b-19d. WHICH KEEP-RIGHT IT WAS (2026-10-03). There are three now - the chart's own channel, the lane off buoy
  // pairs or a narrow cut's banks, and lateral marks left one by one on their proper hand - and `plan.how` says
  // which. Each gets its own row; a mark on the WRONG hand is a warning in its own words; and "PARTIAL" is said only
  // of a route with a stretch that is not laned, never of one whose only fault is such a mark.
  const mk = (kept, wrong, stbd, port) => ({kept, wrong, stbd, port});
  const rows = (how, partial) => setPlanIntent("goto", {routed: true, lane: true, partial: !!partial, how}, R(9)).why;
  const chartedOnly = rows({charted: true, pairs: false, narrow: false, marks: mk(0, 0, 0, 0), gaps: false});
  check("19b. a route in a CHARTED channel says so, and does not also claim the buoy lane it did not ride",
        chartedOnly.some(w => w.t === "lane" && /CHARTED channel/.test(w.s)) &&
        !chartedOnly.some(w => /channel lane - a quarter width/.test(w.s)) &&
        !chartedOnly.some(w => /lateral marks on their proper hand/.test(w.s)) && !chartedOnly.some(w => w.t === "warn"),
        chartedOnly.map(w => w.t + ":" + w.s.slice(0, 44)).join(" | "));
  const marksOnly = rows({charted: false, pairs: false, narrow: false, marks: mk(5, 0, 3, 2), gaps: false});
  check("19c. a route shaped by lateral marks counts them by hand: 3 left to starboard, 2 left to port",
        marksOnly.some(w => w.t === "lane" && /keeping the lateral marks on their proper hand - 3 left to starboard, 2 left to port/.test(w.s)) &&
        !marksOnly.some(w => /CHARTED channel/.test(w.s)) && !marksOnly.some(w => /channel lane - a quarter width/.test(w.s)),
        marksOnly.map(w => w.t + ":" + w.s.slice(0, 60)).join(" | "));
  const wrongOnly = rows({charted: true, pairs: false, narrow: false, marks: mk(2, 1, 2, 0), gaps: false}, true);
  const gapsToo = rows({charted: true, pairs: true, narrow: false, marks: mk(2, 1, 2, 0), gaps: true}, true);
  check("19d. a mark on the WRONG hand is a warning in its own words, and PARTIAL is said only of a stretch not laned",
        wrongOnly.some(w => w.t === "warn" && /1 lateral mark NOT left on the proper hand/.test(w.s)) &&
        !wrongOnly.some(w => /PARTIAL/.test(w.s)) &&
        gapsToo.some(w => w.t === "warn" && /PARTIAL/.test(w.s)) &&
        gapsToo.some(w => /NOT left on the proper hand/.test(w.s)) &&
        gapsToo.some(w => /channel lane - a quarter width/.test(w.s)),
        "wrong only: " + wrongOnly.filter(w => w.t === "warn").map(w => w.s.slice(0, 40)).join(" | ")
          + " || gaps too: " + gapsToo.filter(w => w.t === "warn").map(w => w.s.slice(0, 24)).join(" | "));

  // 20. UNROUTABLE LEGS ARE THE LOUD CASE - not safe to run, and the count must reach the
  // card rather than living only as a red line on the chart.
  pi = setPlanIntent("survey", {routed: true, unroutable: [[{}, {}], [{}, {}]]}, R(40));
  check("20. legs with no clear detour are counted and flagged unsafe",
        pi.unsafe === 2 && pi.why.some(w => w.t === "bad" && /NO clear detour/.test(w.s)),
        "unsafe=" + pi.unsafe);

  // 21. NO CHART IS NOT A CLEAN ROUTE. A degraded plan drove direct because the keep-out
  // model was not loaded; that must never read as "the straight line was clear".
  pi = setPlanIntent("goto", {degraded: true, routed: false}, R(2));
  check("21. a plan built with no nogo model WARNS rather than reporting a clear direct run",
        pi.why.some(w => w.t === "warn" && /not loaded/.test(w.s)) &&
        !pi.why.some(w => /already clear/.test(w.s)),
        pi.why[0].s.slice(0, 58));

  // 22. WAYPOINT ROLES ARE LABELED ONLY FROM WHAT IS KNOWN. A confident label that is
  // wrong on the one occasion it matters is worse than a vague one that is always true.
  const route = R(4);
  mission = { completion: "rth", waypoints: [route[1]] };
  check("22. a waypoint matching the committed plan is named as one",
        wptRole(1, route) === "a plan waypoint", wptRole(1, route));
  check("22b. the final waypoint is the target",
        wptRole(route.length - 1, route) === "the target", wptRole(route.length - 1, route));
  check("22c. anything else is honestly 'generated', not guessed at",
        /generated/.test(wptRole(2, route)), wptRole(2, route));

  // 23. THE RATIONALE IS DROPPED WITH THE ROUTE IT DESCRIBES. Stale reasoning explaining a
  // plan that is no longer being flown is worse than none at all.
  // the DECLARATION is not a clear site - excluded, or this counts the page's own
  // `let runRoute = null;` and the check could never be satisfied
  // ⚠ WITHIN A WINDOW, NOT ADJACENT. This required `planIntent = null;` to follow
  // IMMEDIATELY, which stopped being true on 2026-09-22 when the command-bar handlers
  // made each clear conditional - `if(runRoute === was.route) runRoute = null;` - so
  // that an accepted Stop cannot erase a route a command gave during its own round
  // trip. The PROPERTY is that the reasoning goes with the route, not that the two
  // statements touch.
  const CLEAR = /(?<!let |var |const )runRoute\s*=\s*null;/g;
  const sites = [...H.matchAll(CLEAR)];
  const clears = sites.length;
  const paired = sites.filter((m) =>
    /planIntent\s*=\s*null;/.test(H.slice(m.index, m.index + 260))).length;
  check("23. every place the route is cleared drops its reasoning too",
        clears > 0 && clears === paired,
        paired + " of " + clears + " clear sites also clear planIntent");

  // 23b. ... and every committed route captures it, so no behavior can ship a route the
  // card is unable to explain.
  const commits = (H.match(/runRoute\s*=\s*plan\.route/g) || []).length;
  const tagged = (H.match(/setPlanIntent\(/g) || []).length - 1;   // less the definition
  check("23b. every committed route captures its reasoning",
        commits > 0 && tagged >= commits,
        tagged + " setPlanIntent call(s) for " + commits + " route commits");
}


// --- ACTIVITY: surveying is not the same thing as being on a survey ------------------
// Andy, 2026-08-28: "When transiting between home and survey and also between lines, the
// ASV is not surveying. It is transiting. This may be confusing later on as we add sonar
// data that is collected continuously. But its a paradigm to follow."
//
// The console reported `behavior` - the MODE the run is in - which stays "survey" for the
// whole run, so the card said SURVEY while the boat was still an hour from the first line.
// SURVEYING now means ON A COVERAGE LINE and nothing else does. These checks pin that,
// because the distinction is what any continuously-collected data must be segmented by:
// sonar cannot tell coverage from transit by looking at itself.
{
  // R8: currentActivity() returns role "depart" while a launch grant stands, so the symbol
  // must exist in this world too. Null here - no berth is latched - so the classifier answers
  // exactly as it always did, which is what makes these checks evidence that the OPEN regime
  // is unchanged (DEPARTURE_PARADIGM.md R8; tests/berth_grant.js is where a grant stands).
  // the swing onto her first leg from rest (2026-12-13): currentActivity reads its latch - none in this world
  eval("let grant = null, startSwing = null;" + grab("alongLineM") + "\n" + grab("linePhase") + "\n" + grab("currentActivity") + "\n" +
       // the DRAWN-LINE numbering "line N of M" now goes through (review #18) - the page's own, not a stub
       [grabDecl("LINE_PART_OFFSET_M"), grabDecl("_drawnLines"), grab("lineSetKey"), grab("linePartContinues"),
        grab("drawnLines"), grab("lineNo"), grab("lineCount"), grab("linePartTxt")].join("\n"));
  var runLineIdx = -1, curTurn = -1, turnSeg = [], lastRunLine = -1;
  var lineSwing = -1;   // the line she is swinging onto (2026-09-25) - read by currentActivity every frame
  // A real position rather than null: currentActivity asks linePhase where on the line the
  // boat is, and a null boat would answer "coverage" for the trivial reason that it cannot
  // measure. These lines carry no lead, so the answer is coverage on the real reason.
  var asv = { lat: 43.0718, lon: -70.7626 };
  // Four real lines, 50 m apart and alternating end for end: "line N of M" is the DRAWN line now (review #18),
  // which is read off the geometry, so a placeholder line with no ends is no longer a plan the page could hold.
  const __ln = (k) => { const lat = 43.0718 + k * 0.00045, w = { lat, lon: -70.7650 }, e = { lat, lon: -70.7600 };
                        return k % 2 ? { a: e, b: w } : { a: w, b: e }; };
  mission = { completion: "rth", lines: [__ln(0), __ln(1), __ln(2), __ln(3)] };
  const act = (over, set) => {
    Object.assign({runLineIdx:-1, curTurn:-1, lastRunLine:-1}, set || {});
    runLineIdx = (set && set.runLineIdx !== undefined) ? set.runLineIdx : -1;
    curTurn    = (set && set.curTurn    !== undefined) ? set.curTurn    : -1;
    lastRunLine= (set && set.lastRunLine!== undefined) ? set.lastRunLine: -1;
    turnSeg    = (set && set.turnSeg) || [];
    S = Object.assign({behavior:"survey", run:"running", status:{}}, over || {});
    return currentActivity();
  };

  // 24. ON A COVERAGE LINE is the ONLY thing that counts as surveying.
  let a = act({}, {runLineIdx: 2});
  check("24. on a coverage line, the activity is SURVEYING and it says which line",
        a.activity === "surveying" && a.surveying === true && /line 3 of 4/.test(a.detail),
        a.activity + " - " + a.detail);

  // 25. THE REPORTED CASE. Same run, same behavior "survey", boat on its way to line 1:
  // this used to read SURVEY and must now read TRANSITING.
  a = act({}, {});
  check("25. the approach to the survey area is TRANSITING, not surveying",
        a.activity === "transiting" && a.surveying === false && /approach/.test(a.detail),
        a.activity + " - " + a.detail);

  // 26. ... and the other half he named: between lines.
  a = act({}, {curTurn: 0, turnSeg: [{from: 1, to: -1, sec: 4}], lastRunLine: 1});
  check("26. the reversal between two lines is TRANSITING, not surveying",
        a.activity === "transiting" && a.surveying === false && /turning between lines/.test(a.detail),
        a.activity + " - " + a.detail);

  // 27. A hop between separated coverage regions is transiting too, and reads differently
  // from the initial approach - the operator can tell "not started yet" from "moving on".
  a = act({}, {lastRunLine: 2});
  check("27. a hop between coverage regions is TRANSITING, and distinguishable from the approach",
        a.activity === "transiting" && /between coverage regions/.test(a.detail),
        a.detail);

  // 28. The other behaviors are transits by definition - an RTH is never coverage.
  a = act({behavior: "rth"}, {});
  const g = act({behavior: "goto"}, {});
  check("28. Go-To and Return-to-Home are TRANSITING - never surveying",
        a.activity === "transiting" && !a.surveying &&
        g.activity === "transiting" && !g.surveying,
        "rth: " + a.detail + " | goto: " + g.detail);

  // 29. Holding and idle are neither - a station-keeping boat is not acquiring coverage,
  // and neither is a stopped one. Without this the binary would quietly call them transits.
  const h = act({status: {holding: true}}, {runLineIdx: 2});
  const i2 = act({run: "stopped"}, {});
  check("29. holding and stopped are their own states, and neither is surveying",
        h.activity === "holding" && !h.surveying &&
        i2.activity === "idle" && !i2.surveying,
        "holding: " + h.detail + " | stopped: " + i2.detail);

  // 29b. HOLDING WINS OVER AN ON-LINE INDEX. A boat that stopped on a line is not
  // surveying it - the check above sets runLineIdx while holding to prove the order.
  check("29b. holding on a line is still holding, not surveying",
        h.activity === "holding",
        "runLineIdx was 2 and it still reported " + h.activity);

  // 30. THE PARADIGM IS ONE ANSWER, NOT TWO. Everything downstream - the cards today, the
  // sonar segmentation later - must key off this single function, or two parts of the
  // system will disagree about which pings are coverage.
  const usesIt = (H.match(/currentActivity\(\)/g) || []).length;
  check("30. the cards and the log all read the ONE classifier rather than re-deriving it",
        usesIt >= 3 && !/behavior\s*===\s*"survey"\s*\?\s*"surveying"/.test(H),
        usesIt + " call sites of currentActivity()");

  // 30b. ... and a change of activity reaches the SESSION LOG, so a recorded run can be
  // segmented later without re-deriving the classification from the track.
  check("30b. activity transitions are logged, change-only, for later segmentation",
        /kind:"activity"/.test(H) && /if\(key === lastActivity\) return;/.test(H),
        "logged as an aux stream, only when it changes");
}


// --- THE VESSEL GLYPH: an isosceles triangle down the line of travel -----------------
// Andy, 2026-08-28: "it will be an isosceles triangle with the sharp end pointed toward
// the line of travel. Color will be the common color of the given ASV."
{
  // ONE eval: a const inside a direct eval is lexical to it, so the function must be
  // compiled in the same call as the constants it closes over.
  // glyphOutline is a DEPENDENCY of drawVesselGlyph (it picks the edge from the fill's
  // luminance), so it has to be compiled in the same call or the glyph throws.
  eval([grabDecl("GLYPH_FWD"), grab("glyphOutline"), grab("drawVesselGlyph"),
        grab("hullColor"), grab("hullColor2")].join(String.fromCharCode(10)));
  // the consts live inside that eval, so parse their values for the checks here
  const _g = grabDecl("GLYPH_FWD").match(/[\d.]+/g).map(Number);  const GLYPH_FWD=_g[0], GLYPH_AFT=_g[1], GLYPH_HALF=_g[2];
  // a canvas that records what was asked of it, so the SHAPE can be asserted
  function recorder(){
    const ops = [], pts = [];
    let tx = 0, ty = 0, rot = 0;
    return {ops, pts, fills: [],
      save(){}, restore(){}, beginPath(){ ops.push("begin"); }, closePath(){},
      translate(x,y){ tx = x; ty = y; }, rotate(r){ rot = r; },
      moveTo(x,y){ pts.push([x,y]); }, lineTo(x,y){ pts.push([x,y]); },
      fill(){ this.fills.push(this.fillStyle); }, stroke(){ ops.push("stroke"); },
      get _rot(){ return rot; }, get _t(){ return [tx,ty]; }};
  }
  // 31. ISOSCELES, and pointed: the apex is further from the center than the base corners,
  // and the two base corners are the same distance from the centerline (that IS isosceles).
  {
    const g = recorder(); drawVesselGlyph(g, 100, 200, 0, "#ffd400", null);
    const tri = g.pts.slice(0, 3);
    const [apex, r1, r2] = tri;
    const legA = Math.hypot(apex[0]-r1[0], apex[1]-r1[1]);
    const legB = Math.hypot(apex[0]-r2[0], apex[1]-r2[1]);
    const base = Math.hypot(r1[0]-r2[0], r1[1]-r2[1]);
    check("31. the glyph is an ISOSCELES triangle - two equal sides, a different base",
          Math.abs(legA - legB) < 1e-9 && Math.abs(legA - base) > 1e-6,
          "legs " + legA.toFixed(2) + "/" + legB.toFixed(2) + ", base " + base.toFixed(2));
    check("31b. ... and it is POINTED, not squat: the apex reaches further than it is wide",
          GLYPH_FWD + GLYPH_AFT > 2 * GLYPH_HALF,
          "length " + (GLYPH_FWD+GLYPH_AFT) + " vs width " + (2*GLYPH_HALF));
    // the apex must be the FORWARD vertex - at rotation 0 that is -y (north, up)
    check("31c. the sharp end leads: the apex is the forward vertex, the base is astern",
          apex[1] < 0 && r1[1] > 0 && r2[1] > 0,
          "apex y=" + apex[1] + ", base y=" + r1[1]);
  }
  // 32. IT POINTS DOWN THE LINE OF TRAVEL. The canvas is rotated by the course in radians;
  // 90 deg true must be a quarter turn, not a degree value handed to rotate() raw.
  {
    const g = recorder(); drawVesselGlyph(g, 0, 0, 90, "#fff", null);
    check("32. the glyph is rotated by the COURSE, in radians",
          Math.abs(g._rot - Math.PI/2) < 1e-9,
          "course 90 deg -> " + g._rot.toFixed(4) + " rad (want " + (Math.PI/2).toFixed(4) + ")");
  }
  // 33. THE LIVERY: one color fills once, two colors fill twice - the second is the aft
  // band. Its acceptance pair is the single-color case, or "always two fills" would pass.
  {
    const one = recorder(); drawVesselGlyph(one, 0, 0, 0, "#ffd400", null);
    const two = recorder(); drawVesselGlyph(two, 0, 0, 0, "#ffd400", "#101010");
    check("33. a plain hull fills once; a two-tone livery fills twice, second color aft",
          one.fills.length === 1 && one.fills[0] === "#ffd400" &&
          two.fills.length === 2 && two.fills[1] === "#101010",
          "plain " + JSON.stringify(one.fills) + " | livery " + JSON.stringify(two.fills));
    // the aft band's vertices must all lie behind the apex, or the "livery" would cover
    // the pointed end and destroy the one thing the shape exists to show
    const band = two.pts.slice(3, 7);
    check("33b. the aft band stays ASTERN - it never reaches the pointed end",
          band.every(p => p[1] > -GLYPH_FWD / 2),
          "band ys: " + band.map(p => p[1].toFixed(1)).join(","));
  }
  // 34. THE COLOR IS THE VESSEL'S, NOT THE PAGE'S. A table of ids here would be exactly
  // the hardcoded-vessel-constant this console spent a refactor removing.
  {
    // THE SHIPPED DEFAULT, read before anything here touches it: null, so a profile
    // written before hull colors existed is drawn exactly as it was.
    const shipped = [V.HULL_COLOR, V.HULL_COLOR2];
    check("34. the V default is null - an older vessel profile is unchanged",
          shipped[0] === null && shipped[1] === null,
          "state.js ships " + JSON.stringify(shipped));
    // A SENTINEL, NOT A REAL HULL COLOR. Asserting that V="#d0342c" yields "#d0342c"
    // passes just as well for a function that returns "#d0342c" unconditionally - which
    // is exactly the mutation that survived the first version of this check. A color no
    // vessel file contains can only come from V.
    V.HULL_COLOR = "#123456"; V.HULL_COLOR2 = "#654321";
    check("34b. the hull color FOLLOWS the vessel block - it is not baked into the page",
          hullColor() === "#123456" && hullColor2() === "#654321",
          hullColor() + " / " + hullColor2());
    V.HULL_COLOR = null; V.HULL_COLOR2 = null;
    check("34c. ... and with none named it falls back to the chart color, not to a hull's",
          hullColor() === getCSS("--asv") && hullColor2() === null,
          "fallback = " + hullColor() + " (chart --asv), livery " + hullColor2());
    V.HULL_COLOR = shipped[0]; V.HULL_COLOR2 = shipped[1];
    check("34d. the page holds no per-vessel color table",
          !/zboat_1800hs\s*:\s*["'#]/.test(H) && !/drix08\s*:\s*["'#]/.test(H),
          "colors belong to vessels/<id>.json");
  }
  // 35. The shipped hulls carry the colors Andy named: yellow for the small launch, red
  // for the DriX. Read from the FILES, so a color changed there is a failure here.
  {
    const vess = f => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "vessels", f), "utf8"));
    const zb = (vess("zboat_1800hs.json").display || {}).hull_color || "";
    const dx = (vess("drix08.json").display || {}).hull_color || "";
    const yellowish = /^#f{0,1}f?d|^#ff[cd]/i.test(zb) || zb.toLowerCase() === "#ffd400";
    check("35. the shipped hulls carry their own colors (small launch yellow, DriX red)",
          yellowish && /^#d0342c$/i.test(dx),
          // ⚠ THE PROFILE ID, which is how a check names the thing exactly without naming
          // the brand - and which the sanitization grep permits for that reason.
          "zboat_1800hs=" + zb + " drix08=" + dx);
  }
}


// ⚠⚠ AND THE INTENT CARD'S OWN ROW READS IT. `endAction()` is not advice: the comment
// above runCompletion() says it is "the honest answer, and the ONLY thing the readouts show",
// and the Mission card's End mode row reads it. The Intent card's "at the end" row did not -
// it read `S.run_completion || S.completion`, which is the RUN's own field with the standing
// setting behind an `||` that can never reach it while the first is truthy. Those are two
// different facts the console keeps apart on purpose, and the chain fires off the standing
// one. Filed THREE times in the requirements pass as three separate gaps; it is one line.
{
  // The world where they disagree, which is the ordinary one: a Go-To under End of Plan = RTH.
  // The run station-keeps at its own endpoint, so `run_completion` is "loiter" - but the
  // console will chain a Return-to-Home the moment it holds, so the boat's end state is HOME.
  S = state({ behavior: "goto", run_completion: "loiter", completion: "rth" });
  rthChainFailed = false;
  const honest = endAction();
  const raw = (S && (S.run_completion || S.completion)) || null;
  // ⚠ BOUNDED BY THE FUNCTION, NOT BY A GUESSED LENGTH. renderIntent is about 16,500
  // characters and this row is the LAST thing it builds, so a 12,000-character window missed
  // it - and the absence clause below then passed for the wrong reason, because the
  // expression it forbids was outside the window too. Same shape as an indexOf returning -1.
  const _ri0 = H.indexOf("function renderIntent");
  // ⚠⚠ STRIPPED, AND THIS CHECK LEARNED IT THE HARD WAY LIKE THE OTHERS. The comment on
  // the repaired row QUOTES the expression the row no longer uses, to record what it used to
  // read - so an absence clause that matches raw source matches the obituary and reports the
  // defect as still present. clearance_guard's header records two checks that did exactly
  // this, and its check 14 was repaired for it in this same session.
  const RI = H.slice(_ri0, H.indexOf("el.innerHTML = html;", _ri0))
              .replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
  check("36. the Intent card's \"at the end\" row reads endAction(), in a world where the "
        + "honest answer and the raw fields DISAGREE",
        honest === "rth" && raw === "loiter"
        && /const comp = endAction\(\);/.test(RI)
        && !/S\.run_completion \|\| S\.completion/.test(RI),
        "a Go-To under End of Plan = RTH: endAction says " + JSON.stringify(honest)
          + " and the raw fields say " + JSON.stringify(raw)
          + " - the row showed the second, while the Mission card's End mode row showed the "
          + "first, on the same card. ⚠ The disagreement is DRIVEN; only which one the row "
          + "reads is source-anchored");
}

// ⚠⚠ A HOME 500 km AWAY (2026-09-23). Andy at Erie: "end of goto RTH setting and the RT
// button still do not work." The server never received an RTH. His home was a Mothership ROC
// off Delaware, planted at every boot, and doRTH asked for a 420 x 375 km ENC extraction
// before it would post - and sat on it, silently, for good. The chain fired once and never
// again; the chart page stopped responding on the result. Two checks: the KERNEL, driven,
// and its PLACEMENT - because a refusal written below ensureNogoCovers is no refusal at all.
{
  // distTo is an IMPORT in the page (geodesy.js). This suite already binds it at module
  // scope from the same module, and a sloppy-mode eval hoists `function rthTooFar` to that
  // scope - so the kernel sees the real distTo with nothing injected. (A `var` injected
  // here collided with that binding: "Identifier distTo has already been declared".)
  // `const` inside a direct eval is scoped to the eval; the detail strings below read these
  // two, so they are re-declared as var, which a sloppy eval hoists to this scope.
  const asVar = (s) => s.replace(/^const /, "var ");
  eval(asVar(grabDecl("NOGO_RADIUS_M")) + "\n" + asVar(grabDecl("RTH_MAX_M")) + "\n" + grab("rthTooFar"));
  const erie = { lat: 42.1394, lon: -80.0892 };
  const near = { lat: 42.1373, lon: -80.0874 };          // his spawn point, ~270 m off
  const lewes = { lat: 38.8112, lon: -75.1000 };         // his actual home that evening
  const nearAns = rthTooFar(erie, near), farAns = rthTooFar(erie, lewes);
  check("37. a home within range is not refused, and one 500 km away is - with the distance said",
        nearAns === null && !!farAns && farAns.m > 400000 && farAns.m < 600000,
        "near -> " + (nearAns ? "REFUSED" : "allowed") + "; Lewes -> "
          + (farAns ? "refused at " + Math.round(farAns.m / 1000) + " km" : "ALLOWED")
          + " (RTH_MAX_M " + RTH_MAX_M + " = 10 x NOGO_RADIUS_M " + NOGO_RADIUS_M + ")");
  // ⚠ AND IT MUST BE ASKED BEFORE THE EXTRACTION. The source order is the whole defect:
  // a call below ensureNogoCovers would still hang on the 160,000 km2 box first.
  const src = grab("doRTH");
  const iFar = src.indexOf("rthTooFar("), iCov = src.indexOf("ensureNogoCovers(");
  check("37b. ... and doRTH asks it BEFORE ensureNogoCovers - a refusal below the await hangs first",
        iFar >= 0 && iCov >= 0 && iFar < iCov,
        "rthTooFar at " + iFar + ", ensureNogoCovers at " + iCov
          + (iFar < 0 ? " - the call is MISSING" : iFar < iCov ? " - asked first" : " - asked TOO LATE"));
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED" : "\nall checks passed");
process.exit(fails ? 1 : 0);
