// tests/command_result.js - A COMMAND THE BOAT NEVER TOOK IS NOT A PLAN.
//
// The three functions that command a MOTION - Return-to-Home, Go-To and a drawn Transit -
// each posted their command and never looked at the answer. They then drew the route on the
// chart, wrote the reasoning onto the Intent card, updated the Mission card and said so in
// a banner, for a boat that was not going anywhere.
//
//   node tests/command_result.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// ⚠ THE REFUSALS ARE REAL, measured against a console started on its own port with its own
// --state-dir: /api/cmd/rth answers HTTP 409 {"error": "...", "state": {...}} for each of
// "ARM before commanding the boat", "not connected" and "no home set (no GPS fix yet)", and
// the vessel's behavior stayed "survey" through every one of them. She does not go home.
//
// ⚠ AND THE BUTTON'S GATE IS NOT THE ANSWER, which is why this is not theoretical. #b_rth is
// disabled unless canCommand(s) && s.home - armed, no E-STOP, supervising - but that is read
// off a state FRAME, and doRTH then spends real time: ensureNogoCovers can wait out the
// whole NOGO_QUEUE_MAX_MS = 8 s extract bound before it plans at all. The arm, the E-STOP
// and the vessel link can all go inside that window. The END-OF-PLAN CHAIN is worse again:
// it fires from applyState with no operator at a button, and it fires in EVERY tab.
//
// ⚠⚠ THE ANSWER HAS THREE STATES AND THIS SUITE EXISTS TO KEEP THEM APART. Collapsing them
// is how a first cut of the repair would have introduced a new false claim:
//
//     not SENT   a VIEW-ONLY tab is refused inside cmd(), before any fetch. Its {ok:false}
//                says nothing whatever about the boat - the supervising tab may be bringing
//                her home at that moment - so it may not retract the end-of-plan promise
//                and may not say she is holding. It takes its own banner down and stops.
//     REFUSED    the console answered in words (409 + a reason). That IS a fact about the
//                vessel, and it is the only answer that may retract the promise.
//     neither    the reply was lost, or the new bound fired. The command may have been
//                carried out. "REFUSED, will hold instead" is not a thing the console has
//                earned the right to say, so the promise is left alone and the banner says
//                exactly what is not known.
//
// ⚠⚠⚠ NOTHING HERE STUBS cmd(). The suite stubs FETCH and runs the page's own cmd() on top
// of it, so the three answers are whatever cmd() actually produces. A stubbed cmd() would be
// a copy of the contract sitting next to the contract, and the two would be free to drift -
// exactly the trap the earlier reproduction of this finding fell into, which kept "passing"
// against hand-written {ok:false} objects after cmd() had grown the fields it was testing.
//
// PROVEN BY MUTATION - fourteen mutations RUN against a sidecar copy of the page (ASV_HTML). These are
// the checks that actually went red, not the ones predicted of them:
//   doRTH: the r.ok gate deleted (the finding restored)            -> 3, 3b, 4, 4b, 5, 6
//   doRTH: gated on `if(r.error)` - doSetHome's named trap         -> 6
//   doRTH: retracts on !ok rather than on a witnessed refusal      -> 4, 5, 6
//   doRTH: retracts on `sent` rather than on `refused`             -> 4
//   doRTH: the view-only tab banners instead of taking it down     -> 5
//   doRTH: the no-fix branch un-awaited again                      -> 8
//   doRTH: the guard episode spent on a refusal (setPlanIntent up) -> 3, 3b, 5, 6
//   doGoTo: the r.ok gate deleted                                  -> 9
//   doTransit: the r.ok gate deleted                               -> 10
//   doTransit: the draw moved BELOW the post (the first proposal)  -> 11
//   cmd(): the view-only path forgets sent:false                   -> 1, 5, 13
//   cmd(): the 409 path forgets refused:true                       -> 1, 3, 4b, 8, 9, 10, 12
//   cmd(): a lost reply claims to be a refusal                     -> 1, 2, 4
//   cmd(): the AbortController dropped (an unbounded POST)         -> the suite HANGS, and
//                                                                     the exit guard catches
//                                                                     it at 2 of 17 run
//   (2026-11-16, the chart read's bound - each RUN on a scratch copy, all killed:)
//   doRTH: the boxed `late` branch removed                         -> 55
//   doRTH: the chain's rthChainRetry() dropped from it             -> 55
//   unchartedTip: the `late` advice gone                           -> 55, 55b
//   planInsideChart: an own point's refusal not marked `late`      -> 55, 55b
//
// ⚠ ALL FOURTEEN WERE KILLED BY THIS SUITE AND BY NOTHING ELSE. hold_point, end_action,
// supervisor_page, action_history, nogo_readout, plan_save and page_strict were run against
// every one of them and stayed green throughout - including on the three r.ok gates, which
// hold_point 9/9b/9d pin by call text with regexes that tolerate a `const r = await `
// prefix. Measured, not assumed, with the control green first.
//
// ⚠ AND CHECK 6 HAD TO BE REWRITTEN BEFORE IT MEANT ANYTHING. It first drove a 409 carrying
// an EMPTY reason, on the theory that an `if(r.error)` gate would fall through it - but
// cmd() fills a blank reason in ("command failed (409)"), so `r.error` was truthy and the
// two spellings agreed. The mutation survived a check written specifically to kill it, and
// the check's own detail line was stating something false. The answer that genuinely has no
// `ok` AND no `error` is a 200 whose body will not parse, which cmd() maps to {}.
//
// PROVEN BY MUTATION, SECOND ROUND (2026-09-22, checks 15-19) - fourteen more mutations against a
// sidecar, CONTROL RUN AND READ FIRST across ten suites:
//   cmd(): the unreadable arm deleted (a bare {} again)             -> 15, 15b
//   cmd(): an unreadable answer reported as a REFUSAL               -> 6, 15, 15b
//   cmd(): the unreadable flag never set                            -> 15, 15b
//   cmd(): the unreadable arm placed BEFORE the status arm          -> 19   (SEE BELOW)
//   took(): the r.error spelling, page-wide                         -> 17, guard_resume 15b
//   took(): the ok===false spelling, page-wide                      -> 17
//   took(): always true (every gate on the page open)               -> 3, 3b, 4, 4b, 5, 6, 8,
//                                                                      9, pause_resume 12c,
//                                                                      guard_resume 14/15b/21
//   notTookSay(): a view-only tab speaks about the boat             -> 5, 18
//   notTookSay(): a lost reply called a refusal                     -> 4, 6, 18
//   resumeRun: the LOW gate open again                              -> pause_resume 12c
//   the guard's deviation amend gated on r.error again              -> 17
//   the held-survey upload gate open                                -> guard_resume 14
//   doSetHome's gate open                                           -> measure_tool 15b3
//   doSpawn's gate open (a refused spawn loses the trail)           -> spawn_trail 10
//
// ⚠⚠ ONE OF THOSE FOURTEEN SURVIVED THE FIRST SWEEP AND CHECK 19 EXISTS BECAUSE OF IT.
// Putting cmd()'s `unreadable` arm BEFORE its status arm turns a refusal whose body also
// failed to parse into a "not acknowledged" - and `refused` is the only answer permitted to
// retract the end-of-plan return, so the promise would stand for a boat the console had
// just been told to leave where she is. Nothing in ten suites went red. A survivor that is
// not INERT is a missing check, not an acceptable result: read the table's other axis.
//
// ⚠ CHECKS 2 AND 15b EACH WAIT THE REAL BOUND, which is why this suite takes about thirty
// seconds. A bound tested by mocking the clock is a bound nobody runs - and 15b exists
// because the bound shipped on 2026-09-22 covered only HALF of what it was for.
//
// PROVEN BY MUTATION, THIRD ROUND (checks 20-25, SHAPE B) - ten mutations against a sidecar, control run
// and READ first across ten suites:
//   b_hold: the gate deleted (clears again on a refusal)           -> 20
//   b_hold: guardHeld cleared before the gate again                -> 20, guard_resume 8
//   b_stop: the gate deleted                                       -> 21
//   b_stop: escapeThrottle released before the gate                -> 21
//   b_stop: the refusal says nothing                               -> 21
//   b_estop: folded into the uniform rule                          -> 22
//   empty upload: clears regardless of the answer again            -> 23
//   commandSpeed: the want kept for a command never sent           -> 24
//   commandSpeed: the want cleared on a REFUSAL too                -> corner_slow
//   b_start: the reply dropped again                               -> 25
//
// ⚠⚠ TWO OF THOSE TEN SURVIVED THE FIRST SWEEP, and both were changes shipped with NO
// EXECUTABLE CHECK AT ALL - commandSpeed and #b_start. Checks 24 and 25 exist because of
// that, not because they were planned. A change whose only witness is its own source text
// has not been tested; the sweep is what says so.
//
// ⚠ AND 24's PAIRING IS THE POINT. The obvious version - "a failed command clears the want" -
// is WRONG: a REFUSAL and a LOST reply must both KEEP it, because re-sending until the
// vessel's own speed_key agrees is exactly what speedReconcile is for. Only `sent === false`
// may clear it, and the mutation that clears on any failure is killed by corner_slow rather
// than by the check written for it.
//
// ⚠⚠ CHECKS 26-29 CAME FROM AN ADVERSARIAL PASS, NOT FROM A SWEEP, and one of them was
// BLOCKING. Mutations say whether the checks are rigorous; they cannot say whether the design
// is right, because a self-consistently wrong design passes its own mutations:
//   26  THE THIRD ANSWER. 20 and 21 drove only a refusal and a success, so narrowing either
//       gate from took() to `r.refused` survived TEN suites - a lost Stop would then wipe the
//       route, the pause mark and the escape's high-speed hold on a reply that says nothing.
//       This suite's own header had already said the three states are the point.
//   27  LAST-WRITER-WINS (the blocking one). Clearing past the reply is the right side of
//       the post, but it is also a WINDOW, and the guard writes these very fields at 4 Hz
//       throughout it. An accepted Stop would erase an escape the guard commanded during its
//       own round trip - the same release the commit refuses to make on a REFUSED Stop.
//       Each field is now cleared only if it is still the one the press found.
//   28  #b_start CLEARS IN FRONT OF ITS POST, alone on this bar, and that is deliberate:
//       Engine.start _push_state()s inside its lock, so the frame for the new run can reach
//       the page BEFORE the reply and be judged by clearanceGuard/speedGovernor. The safety
//       comes from RESTORING on a refusal, not from delaying. (Two refuters disagreed about
//       this; the mechanism settled it.)
//   29  THE RE-SEND PATH. The want-dropping rule was first written on commandSpeed alone,
//       and speedReconcile re-sent with its own call - so a tab that lost the post to a TAKE
//       OVER kept re-sending and kept blaming the vessel. One door now: sendSpeed.
//
// ⚠ AND CHECKS 20/21 WERE VACUOUS AS FIRST WRITTEN. The world starts `runRoute` at null and
// nothing set it, so check 20 asserted `runRoute === null` FOR THE REFUSED CASE - the literal
// opposite of its own headline - and passed. "Left alone" and "never there" are the same
// observation until you put something there. The fixture is seeded now.
//
// PROVEN BY MUTATION, 2026-12-06 (the planner follow-ups; Andy, 2026-12-06: "Fix the planner follow-ups") - 8 mutations
// RUN against this suite, each one change in a scratch clone of the tree with this suite run there as the hook runs it;
// 8 caught here, none by a throw alone:
//   * the transit's held-off branch never taken (the route banner says nothing of the hold) -> 58
//   * the route banner said apart again (replaces the held-off one at once)          -> 58
//   * the detour dropped from the held-off banner                                    -> 58
//   * the held-off banner no longer says why (the ship / the pier)                   -> 58
//   * the transit's detour said as ENC obstacles again                               -> 58, 58b
//   * mooredNote says nothing of a stale read (a quiet sea again)                    -> 58c
//   * a taken no-fix RTH says nothing again                                          -> 8b
//   * a taken no-fix RTH said as driving direct, untested not said                   -> 8b
"use strict";
const fs = require("fs");
const path = require("path");

// ASV_HTML points this at a SIDECAR copy for a mutation run - without it a sweep writes its
// mutants to a file this suite never reads and scores every one as SURVIVED.
const H = fs.readFileSync(process.env.ASV_HTML
                || path.join(__dirname, "..", "static", "asv.html"), "utf8");

function grab(name) {
  let start = H.indexOf("async function " + name + "(");
  if (start < 0) start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
// The command-bar handlers are ASSIGNMENTS, not named functions, so grab() cannot see
// them. Sliced from the arrow's own brace, which is what makes them drivable at all - the
// alternative is a source regex, and a regex cannot tell a gate that runs from one that is
// written above the thing it is supposed to gate.
function grabHandler(id) {
  const at = H.indexOf('$("#' + id + '").onclick');
  if (at < 0) throw new Error("test setup: handler " + id + " not found (renamed?)");
  const eq = H.indexOf("=", at);
  let k = H.indexOf("{", eq), depth = 0;
  // ⚠ BOUNDED. The depth counter is brace-only - blind to strings, comments and regexes -
  // so an unmatched brace inside a string literal would walk off the end and spin. A named
  // setup error beats a ten-minute timeout that reads like a hung suite.
  for (;;) {
    if (k >= H.length) throw new Error("test setup: unbalanced braces in handler " + id
                                       + " (a brace inside a string or comment?)");
    const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++;
  }
  return H.slice(eq + 1, k + 1).trim();
}
function grabDecl(name) {
  for (const kw of ["const ", "let "]) {
    for (const sp of [" =", "="]) {
      const i = H.indexOf(kw + name + sp);
      if (i >= 0) return H.slice(i, H.indexOf(";", i) + 1);
    }
  }
  throw new Error("test setup: declaration " + name + " not found (renamed?)");
}

// --- crash guard: a throw outside a check() must still REPORT --------------------------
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

let fails = 0, ran = 0;
const ids = new Map();               // (how often each check's id was used: 57 - one id names one check)
function check(name, cond, detail) {
  ran++;
  const id = /^([0-9]+[a-z0-9]*)\. /.exec(name); if (id) ids.set(id[1], (ids.get(id[1]) || 0) + 1);
  let ok;
  try { ok = !!(typeof cond === "function" ? cond() : cond); }
  catch (e) { ok = false; detail = (detail ? detail + " — " : "") + "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (detail ? "   [" + detail + "]" : ""));
  if (!ok) fails++;
}
// ⚠ A SUITE THAT STOPS RUNNING ITS CHECKS MUST NOT EXIT 0. Everything below is async, and an
// await that never settles does not crash node - it just ends the process quietly with the
// remaining checks never run, which a mutation sweep scores as SURVIVED. Seen once already
// in this repo, so the floor is asserted rather than assumed.
const EXPECTED = 44;
let finished = false;
process.on("exit", (code) => {
  if (!finished && !code) {
    console.log("\n*** THE SUITE DID NOT FINISH: " + ran + " of " + EXPECTED
                + " checks ran and node exited 0. An unsettled await is a SILENT PASS.");
    process.exitCode = 1;
  }
});

// ── the world ────────────────────────────────────────────────────────────────────────
// The page's OWN cmd() and cmdLabel(), over a FETCH we control. Everything cmd() answers is
// therefore cmd()'s own answer, not a restatement of it.
const PRELUDE = [
  "const out = W.out;",
  // a new mission's history (2026-10-14, newMission - tests/action_history.js 14-16): recorded, so 54 can ask who calls it
  "const newMission = (t0, what) => { out.missions.push({t0, what}); };",
  "let S = W.S, asv = W.asv;",
  "let runRoute = null, runUnsafe = [], planIntent = null, rthChainFailed = false;",
  // THE BOXED RETURN'S FENCE (2026-11-16, 54f-54h): the page's own rthFence and the chain's ask-again (rthChainAgain,
  // rthChainRetry) are lifted, so what they read is here - the two counts setPlanIntent keeps (cmdGen, escapeGen: the
  // stub below counts them as the page does), the chain's one-shot and its retry, and the guard's level since an escape
  // (and cmdKind, the kind counted with each command - what rthFence's withdrawal names: since the merge with 4ea0276)
  // (and sentGen / sentKind, the count and kind of the pictures of something SENT - every one but a blocked plan's, drawn
  // "unsent": what the press's fence asks when her behavior moves - 54m, the merge review's residual 1)
  "let cmdGen = 0, escapeGen = 0, cmdKind = null, cmdUnstamped = 0, cmdPressedMax = 0, sentGen = 0, sentKind = null, rthChained = false, rthChainBusyAt = 0, rthChainEscapeRun = null, guardLevel = 'clear', guardEscapeAt = 0;",
  // what the command-bar handlers touch beyond the three motions
  "let pauseMark = {line:0}, resumeSlow = true;",
  // markPause() is what #b_pause claims BEFORE the console answers: where she stopped.
  "const lineMark = () => ({line: 7, along: 120});",
  "const markPause = () => { pauseMark = lineMark(); };",
  "let escapeThrottle = true, commandedSpeed = 'low', speedWant = {key:'low'};",
  // What THIS page did to the picture, written in the same statement that nulls the route.
  // The card reads it where `runRoute` is null, so the checks below can read it too.
  "let routeGone = null;",
  // the disc counting the contacts round a point: 12 (the plans' own) unless a world says otherwise (10b)
  "const holdClearAt = (ll) => (W.holdClearAt ? W.holdClearAt(ll) : 12);",
  "const mission = {waypoints: []};",
  // #b_start asks before it commands, and hands a paused boat to resumeRun
  "const guiConfirm = async () => true;",
  // ... and the preflight at Start (startRun asks it first) finds nothing in this world: tests/preflight_start.js owns it
  "const preflightAsk = async () => null;",
  "const resumeRun = async () => { out.resumed++; };",
  // the survey break-off doRTH takes at the press and banks once the RTH took (2026-10-11): tests/survey_break.js's;
  // this world has no survey under way, so there is none to take - unless a world hands one in (W.brk, 54b)
  "const surveyBreakNow = () => (W.brk || null), bankBreak = (b) => { out.banked.push(b); };",
  // the fuel monitor's own word on this frame (static/asv.html fuelTick): doRTH asks it whether a LOW-FUEL RTH still
  // stands just before it posts (54b, 2026-11-10) - null in every world that does not say
  "let fuelNow = W.fuelNow || null;",
  // the clearance guard's per-episode record, as it stands mid-episode when RTH is pressed
  "let guardOverride = {said:'proceed'}, edgeSpentM = 40, edgeCount = 2;",
  "let guardActedAt = 12345, holdWant = null, guardHeld = {route:[1,2]};",
  "let transit = W.transit;",
  "const CLIENT_ID = 'test-tab';",
  "const SUPERVISES = true;",
  "const supervising = () => W.supervising;",
  "const fetch = W.fetch;",
  "const recordAction = (k, l, d) => { out.recorded.push([k, l, d]); };",
  "const showNote = (t) => { out.notes.push(t); };",
  "const flashNote = (t) => { out.notes.push(t); };",
  "const $ = (sel) => (sel === '#encbanner' ? out.banner : {style:{}, textContent:''});",
  // W.routing: what changes while she is routed (54c) - handed which read this is (54f-54h count them: out.reads)
  "const ensureNogoCovers = async (pts, pad, ask) => { out.reads++; if (W.routing) W.routing(out.reads);",
  // W.coverLate: the console gave no answer to the read (2026-11-16, 55) - what refreshNogo then leaves: the ask told why and
  // late, and the command's read record (commandReads) marked, so its later reads are answered at once
  "  if (W.coverLate) { if (ask) { ask.failed = 'the console gave no answer it could use to the chart read (' + W.coverLate + ')';",
  "                                ask.late = true; if (ask.read) ask.read.late = W.coverLate; } return false; }",
  // W.coverWait: a read waited on for that many turns, its record asked at each (ask.read.gone() - as corridorAsk asks it,
  // CHART_READ_GONE_MS apart) and let go at once when it is gone: out.letGo, the turn; W.coverTick(turn, read) what happens
  // meanwhile, W.coverGone what happens after it is let go (54l)
  "  if (W.coverWait) { for (let i = 1; i <= W.coverWait; i++) { if (W.coverTick) W.coverTick(i, out.reads);",
  "      if (ask && ask.read && ask.read.gone && ask.read.gone()) { out.letGo = i;",
  "        ask.failed = (ask.read.withdrawn && ask.read.withdrawn.say) || 'withdrawn'; if (W.coverGone) W.coverGone(); return false; }",
  "      await null; } }",
  "  return true; };",
  // (the end-of-plan chain asked again shortly is the page's own rthChainRetry, lifted below: each ask of it is one entry
  // in out.later, its timer held - 55 counts them; bf0145a's stub of it went with the merge, a second declaration)
  "const planNogoRoute = () => W.plan;",
  "const routePlan = () => W.plan;",
  "const holdTarget = (p) => ({to: p, heldOff: null, holdClear: 12});",
  // (a drawn transit's end, in the vessels' model since 2026-12-06: none here - unless the world says where it is held off
  // and why, W.ht: 58-58b)
  "const passageHoldTarget = (p, o) => (W.ht ? {to: p, heldOff: null, holdClear: 12, ...W.ht} : holdTarget(p, o));",
  "const holdOpts = () => ({}); const solveCoastFor = () => null;",
  // ⚠ THE GENERATION LIVES WHERE THE PAGE PUTS IT - inside setPlanIntent, which is called
  // at every site that installs a NEW commanded route and at neither of the two that AMEND
  // one. A stub that bumped it somewhere else would be testing a different rule.
  "let planGen = 0;",
  // (cmdGen and escapeGen as the page counts them: the guard's escape is escapeGen, its own upkeep - `own`, the routed
  // re-approach and its own resume, an escape's included - neither; every other commanded motion is cmdGen, its kind
  // cmdKind. rthFence reads them: 54f)
  // (and a plan drawn "unsent" - blocked here, nothing posted - counts nothing and is no picture of something sent: 54m)
  "const setPlanIntent = (k, p, r, own, at) => { planGen++; if (own !== 'unsent') { sentGen++; sentKind = k; if (!own) { if (k === 'escape') escapeGen++;",
  // (and when each was PRESSED, as the page keeps it: one handed no time counts as a landing - cmdPressedMax, 54i)
  "  else { cmdGen++; cmdKind = k; if (at == null) cmdUnstamped++; else cmdPressedMax = Math.max(cmdPressedMax, at); } } }",
  "  planIntent = {kind:k, route:(r||[]).length};",
  // setPlanIntent's OWN first statement, which is a consequence of calling it at all
  "  guardOverride = null; edgeSpentM = 0; edgeCount = 0; guardActedAt = 0; holdWant = null;",
  "  return planIntent; };",
  "const updateMissionCard = () => { out.card++; };",
  "const buoyageNote = () => '';",   // (heldOffWhy is the page's own since 2026-12-06: the held-off words are 58's subject)
  // (the offshore marks' words, 2026-10-12: none in this world's plans - tests/offshore_marks.js 8 is theirs)
  "const offshoreNote = () => '';",
  // (deep water first's words, 2026-10-12: no margin layer in this world - tests/deep_first.js is theirs)
  "const deepNote = () => '';",
  // (open water first's words, 2026-10-14: tests/open_water.js is theirs)
  "const openWaterNote = () => '', channelNote = () => '';",   // (channel first's words ride the same banners, 2026-12-02)
  "const fmtDist = (m) => Math.round(m) + ' m';",
  // doRTH now asks rthTooFar() before it routes (2026-09-23), and that needs a distance. The
  // page's distTo is an import from geodesy.js, which a new Function cannot reach; this is
  // the same flat-earth meters geodesy uses, so a far fixture here would refuse for real.
  "const distTo = (a, b) => Math.hypot((b.lat - a.lat) * 111320, (b.lon - a.lon) * 111320 * Math.cos(a.lat * Math.PI / 180));",
  "const legReasons = (u) => u.map(() => ({kind:'land'}));",
  "const kindsSummary = () => 'land';",
  "const planShutIn = () => '';",
  // setViolation RECORDS what it was handed (2026-10-03): an uncharted refusal must mark the spot, mode and all (51-52)
  "const setViolation = (r) => { out.violation = r || null; }; const setViolations = () => { out.violations++; };",
  "const clearViolation = () => {}; const render = () => { out.renders++; };",
  "const setMode = () => {};",
].join("\n");

const EPILOGUE = "\nconst bHold = " + grabHandler("b_hold") + ";"
  + "\nconst bStart = " + grabHandler("b_start") + ";"
  + "\nconst bEstop = " + grabHandler("b_estop") + ";"
  + "\nconst bPause = " + grabHandler("b_pause") + ";"
  + "\nconst bStop = " + grabHandler("b_stop") + ";"
  + "\nreturn {cmd, doRTH, doGoTo, doTransit, takeDownBanner, took, notTookSay, routeStopPressed,"
  + " bHold, bStop, bStart, commandSpeed, bEstop,"
  + " seed: (r, i) => { runRoute = r; planIntent = i; runUnsafe = [[1,2]]; },"
  + " sendSpeed, setThrottle: (v) => { escapeThrottle = v; },"
  // A NEW commanded motion during the round trip (bumps the generation), and an AMENDMENT
  // during it (replaces the route array, mutates the intent in place, bumps nothing) - the
  // two cases the per-field guards could not tell apart.
  + " newMotion: () => { runRoute = [{lat:9, lon:9}]; setPlanIntent('goto', null, [1,2]); },"
  + " amend: () => { runRoute = runRoute.slice(); if(planIntent) planIntent.why = ['dev']; },"
  + " gen: () => planGen, setHeld: (v) => { guardHeld = v; },"
  + " ageWant: (ms) => { if(speedWant) speedWant.at -= ms; },"
  + " setWant: (v) => { speedWant = v; }, setMark: (v) => { pauseMark = v; },"
  + " bPause: () => bPause(),"
  + " reconcile: (s, st) => speedReconcile(s, st),"
  + " setViewOnly: (v) => { W.supervising = !v; },"
  + " want: () => speedWant,"
  + " gone: () => routeGone, say: () => routeSayWhy(), card: () => cardRoute(),"
  + " setS: (o) => { Object.assign(S, o); },"
  // (54f-54h: what happens while the boxed return plans - the guard's escape, asked or taken; a motion this console
  // commanded; the guard's own upkeep; a Stop - and what the chain's ask-again left)
  + " escape: (took) => { setPlanIntent('escape', null, [1]); if (took) S.behavior = 'escape'; },"
  + " upkeep: () => { setPlanIntent(S.behavior || 'goto', null, [1, 2], true); },"
  // (54i: a command of a given PRESS time landing - a Go-To pressed before the RTH, or after it; another RTH)
  + " landed: (kind, at) => { runRoute = [{lat:9, lon:9}]; setPlanIntent(kind, null, [1,2], false, at); },"
  // (54i: the console's OWN upkeep of a plan landing - the passage rejoined by itself at a Go-To's end, a guard's resume)
  + " ownLanded: (kind) => { runRoute = [{lat:9, lon:9}]; setPlanIntent(kind, null, [1,2], true); },"
  // (54m: a press's fence, or End of plan's, taken by the check itself - a command pressed after it is then driven whole;
  // every count the fence reads; and a picture of a plan blocked here, drawn and not sent - "unsent")
  + " fence: (chained) => rthFence(chained),"
  + " counts: () => ({planGen, cmdGen, escapeGen, cmdKind, cmdUnstamped, cmdPressedMax, sentGen, sentKind}),"
  + " unsent: (kind) => { runRoute = [{lat:9, lon:9}]; setPlanIntent(kind, null, [1,2], 'unsent'); },"
  + " chainSt: () => ({rthChainFailed, rthChained, rthChainBusyAt, cmdGen, escapeGen}),"
  + " setChained: (v) => { rthChained = v; },"
  + " bar: () => ({runRoute, planIntent, runUnsafe, guardHeld, pauseMark, resumeSlow,"
  + "              escapeThrottle, commandedSpeed, speedWant}),"
  + " after: () => ({runRoute, planIntent, rthChainFailed,"
  + " guard: {guardOverride, edgeSpentM, edgeCount, guardActedAt, holdWant}})};";

// The banner element, with showBanner's own stickiness: it is set and stays set.
function bannerEl() {
  return { style: { display: "none" }, textContent: "" };
}

const IR = require("../static/js/inkreads.js"), PS = require("../static/js/passage.js");
function world(opts) {
  const o = opts || {};
  const out = { notes: [], recorded: [], renders: 0, card: 0, violations: 0, violation: null, missions: [],
                posts: [], bodies: [], heads: [], banner: bannerEl(), aborts: 0, resumed: 0, banked: [], lockEnded: 0,
                logs: [], later: [], searches: 0, reads: 0, owReads: 0, aisReads: 0 };
  // THE FETCH, not the command. `reply` decides what the console answers.
  const fetchStub = (url, init) => {
    out.posts.push(url);
    // what was SENT, beside where (10b reads the disc a hold ships with)
    try { out.bodies.push(init && init.body ? JSON.parse(init.body) : null); } catch (e) { out.bodies.push(null); }
    out.heads.push((init && init.headers) || null);   // ... and the request headers: who gave it (54n)
    if (o.reply === "hang") {
      return new Promise((resolve, reject) => {
        if (init && init.signal) init.signal.addEventListener("abort", () => {
          out.aborts++;
          const e = new Error("aborted"); e.name = "AbortError"; reject(e);
        });
      });
    }
    if (o.reply === "throw") return Promise.reject(new Error("failed to fetch"));
    // Resolves a tick later, so a check can do what the guard does DURING the round trip.
    if (o.slowReply) {
      return new Promise((res) => setTimeout(() => {
        // the guard's rung, firing DURING the round trip: it writes inside the page
        // bundle, so it goes through the bundle rather than this module's scope.
        // `during` picks WHICH rung: a claim on the throttle, or a whole new commanded
        // motion - which is what an escape issued inside this window actually is.
        if (W.api) { if (o.during === "newMotion") W.api.newMotion();
                     else W.api.setThrottle(true); }
        res({ ok: true, status: 200, json: async () => ({ ok: true, state: {} }) });
      }, 5));
    }
    // Headers arrive, the BODY never finishes: the abort is then raised by r.json(), which
    // is inside cmd()'s try and behind its own catch. That is the half the 15 s bound did
    // not cover until check 15b was written.
    if (o.reply === "hangBody") {
      return Promise.resolve({ ok: true, status: 200,
        json: () => new Promise((_res, rej) => {
          if (init && init.signal) init.signal.addEventListener("abort", () => {
            out.aborts++;
            const e = new Error("aborted"); e.name = "AbortError"; rej(e);
          });
        }) });
    }
    // A 200 whose body is not the console's JSON - a captive portal, a proxy error page.
    // cmd() maps it to {} (its json() catch), so there is no `ok` AND no `error`.
    if (o.reply === "junk") {
      return Promise.resolve({ ok: true, status: 200,
        json: async () => { throw new Error("Unexpected token < in JSON"); } });
    }
    // A REFUSAL whose body is also unreadable - a proxy answering 409 with an HTML page, or
    // the console cut off mid-reason. The status still says she refused.
    if (o.reply === "custom") {
      return Promise.resolve({ ok: false, status: o.body.status || 409,
        json: async () => o.body });
    }
    if (o.reply === "refuseJunk") {
      return Promise.resolve({ ok: false, status: 409,
        json: async () => { throw new Error("Unexpected token < in JSON"); } });
    }
    if (o.reply === "refuse") {
      return Promise.resolve({ ok: false, status: 409,
        json: async () => ({ error: o.why || "ARM before commanding the boat",
                             state: { behavior: "survey" } }) });
    }
    return Promise.resolve({ ok: true, status: 200,
      json: async () => ({ ok: true, state: { behavior: "rth", note: "Return-to-Home." } }) });
  };
  const W = { out, supervising: o.viewOnly ? false : true, fetch: fetchStub, holdClearAt: o.holdClearAt || null,
              fuelNow: o.fuelNow || null, brk: o.brk || null, lock: o.lock || null, routing: o.routing || null,
              nogo: o.nogo || null, coverLate: o.coverLate || null, ht: o.ht || null, boxAround: IR.boxAround, beyondChart: PS.beyondChart, beyondChartSay: PS.beyondChartSay,
              transit: o.transit || [{ lat: 43.0, lon: -70.5 }, { lat: 43.01, lon: -70.49 }],
              // (her run RUNNING under End of plan RTH, as the frame the end-of-plan chain fires on reads: the chain's fence
              // asks both - rthFence, 54f. A press that is not the chain's reads neither)
              S: Object.assign({ home: { lat: 43.0, lon: -70.5 }, note: "", run: "running", completion: "rth" }, o.S || {}),
              asv: o.noFix ? null : { lat: 43.02, lon: -70.48 },
              plan: o.plan || { route: [{ lat: 43.0, lon: -70.5 }, { lat: 43.01, lon: -70.49 }],
                                holdClear: 12, routed: true, lane: null, partial: false,
                                heldOff: null, degraded: false, error: null, reason: null,
                                unroutable: [] } };
  // eslint-disable-next-line no-new-func
  const api = new Function("W", "setTimeout", "clearTimeout", "AbortController",
                           PRELUDE + "\n"
                           + grabDecl("SUPERVISOR_ANY") + "\n"
                           // ⚠ THE OPERATOR'S START CARRIES THE STAND-DOWN RELEASE (2026-11-02, HONOLULU):
                           // startRun and resumeRun are presses and send SUP_RELEASE, so the console can tell
                           // a human's Continue from a page's own bookkeeping. Lifted, never stubbed.
                           + grabDecl("SUP_RELEASE") + "\n"
                           + grabDecl("CMD_TIMEOUT_MS") + "\n"
                           + grabDecl("NOGO_RADIUS_M") + "\n" + grabDecl("RTH_MAX_M") + "\n"
                           + grab("rthTooFar") + "\n"
                           // took() and notTookSay() are the page's ONE success test and
                           // its operator wording. They come across verbatim, so a change
                           // to either is a change here rather than a copy that can drift.
                           + grab("took") + "\n" + grab("notTookSay") + "\n"
                           + grab("sendSpeed") + "\n" + grab("commandSpeed") + "\n"
                           // the resume at the slowest speed that makes way (2026-09-26)
                           + grab("slowestMakingWayKey") + "\n" + grab("slowKeyFor") + "\n" + grab("setMsNow") + "\n"
                           + 'const makesWayKey = (k) => k;' + "\n"       // no V in this world: calm water, the key as asked
                           // the standoff RTH / Go-To route at (2026-09-26): the guard's own seam number
                           // (this world has neither require nor nogo: the standoff IS the buffer here, 2026-09-26)
                           + 'const patClipBufM = () => 0;' + "\n"
                           // ... and the TRANSIT standoff Go-To / RTH / Transit hand the router since 2026-10-06 (the
                           // turn radius at the plan speed): this world has no vessel speed either, so it is the buffer too
                           + 'const transitStandoffM = () => 0;' + "\n"
                           // ... and since 2026-10-06 Go-To / RTH / Transit post through routeCmd (the in-flight count the
                           // guard's look-ahead reads) and record where her first leg begins (legStartsHere - the guard is
                           // not in this world, so a stub): the real routeCmd, over this world's own cmd()
                           + 'let routeCmdsInFlight = 0, routeCmdSent = null;' + "\n" + grab("routeCmd") + "\n"
                           + 'function legStartsHere(){}' + "\n"
                           + grabDecl("SPEED_RESEND_MS") + "\n"
                           + grab("speedReconcile") + "\n"
                           + grab("cmdLabel") + "\n" + grab("cmd") + "\n"
                           + grab("showBanner") + "\n" + grab("takeDownBanner") + "\n"
                           // The REAL release, not a stub: doGoTo, doRTH and doTransit end
                           // the escape's claim on the throttle through it, so a change to
                           // that rule is a change HERE rather than a copy that can drift.
                           + grab("releaseEscapeClaim") + "\n"
                           // The one door the drawn picture is given up through, real rather
                           // than stubbed: #b_hold and #b_stop both go through it now.
                           + grab("giveUpRoute") + "\n"
                           // The card's own agreement and its three sentences, real rather
                           // than restated: the WORDS are the product here.
                           + grab("indexedRoute") + "\n" + grab("cardRoute") + "\n"
                           + grab("routeSayWhy") + "\n"
                           // the disc a planned hold ships with - the page's own, reading the holdClearAt above
                           + grab("holdClearWithContacts") + "\n"
                           // GO-TO, RTH AND THE TRANSIT PLAN THROUGH planInsideChart (2026-10-03) - the page's own:
                           // this world's plans never run past the chart, so it hands each straight back, and the
                           // reading-and-replanning it does when one does is tests/chart_box.js's subject.
                           + grabDecl("CHART_WIDEN_ROUNDS") + "\n" + grabDecl("CHART_WIDEN_PAD_M") + "\n"
                           + 'const aisKeepoutsNow = () => [];' + "\n"
                           // the vessels along a passage (2026-10-07): no AIS proxy answers in this world, so the
                           // read takes nothing and each plan is laid in the chart's model; the read itself is
                           // tests/chart_box.js's subject (10). The banner's words for what one names are the page's own.
                           + 'const readPassageAis = async () => { out.aisReads++; }, openWaterRead = async () => { out.owReads++; if (W.owRead) W.owRead(out.owReads); return null; };' + "\n" + grab("mooredNote") + "\n"
                           // (and why a hold point was moved, in the words every held-off banner shares - 58)
                           + grab("heldOffWhy") + "\n"
                           // (the routing measures' words, 2026-12-04: the page's own)
                           + grab("precautionWords") + "\n" + grab("precautionNote") + "\n" + grab("flowNote") + "\n"
                           // THE ROUTE WORKER (2026-10-12) is not here: each search runs on this thread as it always did (tests/route_worker.js);
                           // and the four stop-class presses withdraw a plan in flight - the page's own (tests/route_worker.js 12-13)
                           // (W.searching: what is pressed while the search runs - 54d)
                           // (each search counted - out.searches, 54g - and W.searching handed which it is)
                           + 'const planOffThread = async (job, here) => { out.searches++; if (W.searching) W.searching(out.searches); return here(); }; let routeStopGen = 0, routeStopName = null;' + "\n"
                           + 'const logClient = (k, d) => { out.logs.push([k, d]); };' + "\n"   // planInsideChart's withdrawal records itself (54d)
                           + grab("routeStopPressed") + "\n"
                           // its first question - are the command's own points inside the box the chart was read
                           // over? - needs a model; this one has no box, so nothing is judged (as with no extract)
                           + 'const nogo = W.nogo || {ready: true, bbox: null};' + "\n"
                           // ... and when a plan runs past the box it reads further and words the refusal: the
                           // page's own helpers, the real boxAround / beyondChart / beyondChartSay (handed in W: a
                           // new Function cannot require), so 51-53 drive the refusals rather than pin their text
                           + 'const boxAround = W.boxAround, beyondChart = W.beyondChart, beyondChartSay = W.beyondChartSay;' + "\n"
                           + grabDecl("STALL_TICK_MS") + "\n" + grabDecl("ENC_MAX_SPAN_DEG") + "\n" + grab("encSpanRefusal") + "\n" + grabDecl("bbUnion") + "\n"
                           + grab("sizeWhy") + "\n" + grab("lateKeeps") + "\n" + grab("unchartedTip") + "\n" + grab("planWhy") + "\n"
                           + grab("commandReads") + "\n" + grab("planInsideChart") + "\n"   // (a command's reads as one, 2026-11-16)
                           // doGoTo plans through planGoToLeg since 2026-10-18 (the lock transit's legs); a refused Go-To
                           // offers a lock - none here (tests/lock_transit.js)
                           // ... and a world may be IN a lock transit (W.lock, 54b): lockEnd ends it, as the page's does
                           + grab("planGoToLeg") + "\n" + "const lockOffer = () => {}; let lockTransit = W.lock || null; const lockEnd = () => { lockTransit = null; out.lockEnded++; };" + "\n"
                           // THE PRESS, KEPT (2026-11-16): the far return's fence, the page's own, and the end-of-plan
                           // chain's ask-again after "home moved" / "the guard's escape" - its 15 s wait kept by the
                           // check (out.later: the timer handed back, not run; cmd()'s own 15 s bound keeps the real one)
                           // (55's waiting banner says this wait too: bf0145a declared it a second time, gone with the merge)
                           + grabDecl("RTH_BUSY_RETRY_MS") + "\n" + grabDecl("RTH_WAITING_RE") + "\n" + grab("swapBanner") + "\n" + grab("sayUnlessAlarm") + "\n"
                           + grab("rthFence") + "\n" + grab("rthNotCalledOff") + "\n"
                           + "const rthChainRetry = (() => { const setTimeout = (fn, ms) => { out.later.push({fn, ms}); return 0; };\n"
                           + grab("rthChainRetry") + "\nreturn rthChainRetry; })();\n"
                           // (and the run key rthChainAgain marks an escape's wait by - chainRunKey, since the merge with 4ea0276)
                           + grab("chainRunKey") + "\n" + grab("rthChainAgain") + "\n"
                           + grab("doRTH") + "\n" + grab("doGoTo") + "\n" + grab("doTransit")
                           + EPILOGUE)(W, setTimeout, clearTimeout, AbortController);
  W.api = api;              // so a fetch stub can act INSIDE the bundle mid-round-trip
  return Object.assign(api, { out, W,
    banner: () => (out.banner.style.display === "none" ? "" : out.banner.textContent) });
}

(async () => {

console.log("-- 54: a new mission's history (newMission) --");
// 54. A NEW MISSION STARTS ITS OWN HISTORY (Andy, 2026-10-14: "Delete history and intent after each mission" - when the next
// one starts, his choice). The three motions this world drives: each, TAKEN, starts one, named - and REFUSED starts none; the RTH button's does, the end-of-plan chain's and the low-fuel
// shift's (breakWhy) do not: they are the mission she is on.
{
  const t0 = Date.now();
  const go = world({}); await go.doGoTo({ lat: 43.05, lon: -70.45 });
  const goNo = world({ reply: "refuse" }); await goNo.doGoTo({ lat: 43.05, lon: -70.45 });
  const rth = world({}); await rth.doRTH({});
  const rthNo = world({ reply: "refuse" }); await rthNo.doRTH({});
  const chain = world({}); await chain.doRTH({ chained: true });
  const fuel = world({}); await fuel.doRTH({ why: "LOW FUEL", breakWhy: "fuel" });
  const tr = world({}); await tr.doTransit();
  const trNo = world({ reply: "refuse" }); await trNo.doTransit();
  const m = (w) => w.out.missions;
  const one = (w, what) => m(w).length === 1 && m(w)[0].what === what && m(w)[0].t0 >= t0 && m(w)[0].t0 <= Date.now()
    && w.out.posts.length > 0;
  check("54. A NEW MISSION STARTS ITS OWN HISTORY: a Go-To, the RTH button's RTH and a Transit, each TAKEN, start one, "
        + "named; each REFUSED starts none; the end-of-plan RTH chain and the low-fuel shift start none - they "
        + "are the mission she is on",
        () => one(go, "Go-To") && one(rth, "RTH") && one(tr, "Transit")
              && m(goNo).length === 0 && m(rthNo).length === 0 && m(trNo).length === 0
              && chain.out.posts.length > 0 && m(chain).length === 0 && fuel.out.posts.length > 0 && m(fuel).length === 0,
        JSON.stringify({ go: m(go), rth: m(rth), tr: m(tr), refused: [m(goNo).length, m(rthNo).length, m(trNo).length],
                               chain: [chain.out.posts.length, m(chain).length], fuel: [fuel.out.posts.length, m(fuel).length] }));
  // 54n. WHO GAVE IT, READ AT THE FETCH (2026-12-13, the plan of 2026-12-12): the same scenes through the real door - the
  // end-of-plan chain's RTH says chain, the low-fuel shift's fuel, and an RTH or a Transit handed no source says none at
  // all (the console records it unknown, never the operator); and with no passage sailing neither the RTH's body nor the
  // Transit's carries a `note`, so the console's run note promises the station-keep it always did.
  // PROVEN BY MUTATION (2026-12-13): no source headers, an absent source sent as operator, the chain's and the low-fuel RTH
  // tagged operator, doRTH reading any first argument as the chain's, and doTransit sending a clause, each -> 54n.
  const at54 = (w, p) => { const i = w.out.posts.indexOf(p); return i < 0 ? null : { h: w.out.heads[i] || {}, b: w.out.bodies[i] || {} }; };
  const w54 = { chain: at54(chain, "/api/cmd/rth"), fuel: at54(fuel, "/api/cmd/rth"), rth: at54(rth, "/api/cmd/rth"),
                tr: at54(tr, "/api/cmd/transit") };
  const why54 = (x) => (x && x.h["X-ASV-Why"]) ? decodeURIComponent(x.h["X-ASV-Why"]) : null;
  check("54n. ... and each says WHO GAVE IT at the fetch - the chain's RTH chain, the low-fuel shift's fuel, an RTH and a "
        + "Transit handed no source none at all (never the operator) - and with no passage sailing neither body carries a note",
        () => Object.values(w54).every(Boolean)
              && w54.chain.h["X-ASV-Src"] === "chain" && why54(w54.chain) === "End of plan RTH, at the end of the plan she flew"
              && w54.fuel.h["X-ASV-Src"] === "fuel" && why54(w54.fuel) === "low fuel at the RTH point"
              && !("X-ASV-Src" in w54.rth.h) && !("X-ASV-Why" in w54.rth.h) && !("X-ASV-Src" in w54.tr.h)
              && Object.values(w54).every((x) => !("note" in x.b)),
        JSON.stringify(Object.fromEntries(Object.entries(w54).map(([k, x]) => [k, x && { src: x.h["X-ASV-Src"] || null,
                                                                                          why: why54(x), note: "note" in x.b }]))));
  // 54b (2026-11-10). A LOW-FUEL RTH THE ENERGY OVERRIDE HAS STOOD DOWN IS NOT POSTED. doRTH spends seconds on the chart
  // and the route before it posts (7.3 s in the session that found it), the operator's answer to the monitor's banner is
  // a click on the energy pill, and under the override nothing is monitored. Asked just before the post: nothing sent,
  // no break-off banked, the banner says so. The operator's OWN RTH with the override on is his, and goes.
  // PROVEN BY MUTATION - four mutations RUN on a sidecar page: the withdrawal removed; made for ANY RTH under the override; made
  // whatever the override says; made over a lock transit it had ended - each caught here (the third by 54 as well).
  const B = { id: "B1", why: "fuel" };
  const stood = world({ fuelNow: { override: true }, brk: B }); await stood.doRTH({ why: "LOW FUEL", breakWhy: "fuel" });
  const sent = world({ fuelNow: { override: false }, brk: B }); await sent.doRTH({ why: "LOW FUEL", breakWhy: "fuel" });
  const own = world({ fuelNow: { override: true } }); await own.doRTH({});
  // ... and one that ENDED A LOCK TRANSIT at its press is not withdrawn: the gates are back in the model, so "she
  // carries on as she was" would be untrue - that RTH goes
  const lock = world({ fuelNow: { override: true }, lock: { lock: { id: "L1" }, stage: "enter" } });
  await lock.doRTH({ why: "LOW FUEL", breakWhy: "fuel" });
  check("54b. a LOW-FUEL RTH is WITHDRAWN before its post when the energy override was turned on while it was routed - "
        + "nothing sent, no break-off banked, said in the banner; with the override off it is sent and its break-off "
        + "banked; the operator's own RTH goes whatever the override; and one that ended a lock transit at its press goes "
        + "too",
        () => stood.out.posts.length === 0 && stood.out.banked.length === 0 && /Low-fuel RTH WITHDRAWN/.test(stood.banner())
              && sent.out.posts.length === 1 && sent.out.posts[0] === "/api/cmd/rth" && sent.out.banked.length === 1
              && own.out.posts.length === 1 && m(own).length === 1
              && lock.out.lockEnded === 1 && lock.out.posts.length === 1 && !/WITHDRAWN/.test(lock.banner()),
        JSON.stringify({ stood: [stood.out.posts, stood.out.banked.length, stood.banner().slice(0, 60)],
                         sent: [sent.out.posts, sent.out.banked.length], own: [own.out.posts, m(own).length],
                         lock: [lock.out.lockEnded, lock.out.posts] }));
  // 54c (2026-11-10 review). ... asked AT THE POST, not at the press: the override goes on WHILE she is routed (the
  // chart read the seconds are spent on). A doRTH that read it at the press passed 54b - the page never presses a low-fuel
  // RTH with the override on, so that withdrawal could never fire. And what a not-taken post answers: the refusal,
  // for the monitor to ask (fuelTick), nothing for one taken.
  const fnLate = { override: false };
  const late = world({ fuelNow: fnLate, brk: B, routing: () => { fnLate.override = true; } });
  await late.doRTH({ why: "LOW FUEL", breakWhy: "fuel" });
  const tookOut = await world({}).doRTH({}), refOut = await world({ reply: "refuse" }).doRTH({});
  check("54c. ... the override read AT THE POST: turned on while she is routed, the low-fuel RTH is withdrawn, nothing "
        + "sent or banked; and a post not taken answers `notTaken` (the console's refusal), one taken nothing",
        () => late.out.posts.length === 0 && late.out.banked.length === 0 && /Low-fuel RTH WITHDRAWN/.test(late.banner())
              && tookOut === undefined && !!refOut && !!refOut.notTaken && refOut.notTaken.refused === true,
        JSON.stringify({ late: [late.out.posts, late.out.banked.length], tookOut, refOut }));
  // 54d (2026-11-10 verify round). A PLAN WITHDRAWN BY A STOP PRESSED WHILE IT IS SEARCHED SAYS WHICH: the monitor sends
  // a low-fuel RTH an E-STOP withdrew the frame she is out of it (as one refused in E-STOP), and lets one a Stop withdrew
  // stand - doRTH returned nothing there, so the monitor kept its latch whichever it was.
  const byE = world({}); byE.W.searching = () => byE.routeStopPressed("E-STOP");
  const outE = await byE.doRTH({ why: "LOW FUEL", breakWhy: "fuel" });
  const byS = world({}); byS.W.searching = () => byS.routeStopPressed("STOP");
  const outS = await byS.doRTH({ why: "LOW FUEL", breakWhy: "fuel" });
  check("54d. ... a plan WITHDRAWN while it is searched answers `notTaken` with the stop that withdrew it (E-STOP, STOP), "
        + "and nothing is posted",
        () => byE.out.posts.length === 0 && !!outE && !!outE.notTaken && outE.notTaken.withdrawn === true && outE.notTaken.by === "E-STOP"
              && byS.out.posts.length === 0 && !!outS && !!outS.notTaken && outS.notTaken.by === "STOP",
        JSON.stringify({ outE, outS, posts: [byE.out.posts, byS.out.posts] }));
  // 54e (2026-11-16). THE BOXED RETURN WITHDRAWN BY A STOP: FOR THE END-OF-PLAN CHAIN IT IS FINAL. A Stop-class press is the
  // operator's word, so the chain it withdraws stays recorded, as it always was. (Written when the boxed return's only
  // withdrawal was planInsideChart's four stop-class presses; since 3974bff, merged 2026-11-16, it takes the far return's
  // fence too - 54f-54h, 54l - and is asked again, as the far one is, for home moved and the guard's escape: passage_sail
  // 16h, 17w.)
  const byC = world({}); byC.W.searching = () => byC.routeStopPressed("STOP");
  const outC = await byC.doRTH({ chained: true });
  check("54e. the END-OF-PLAN chain's boxed RTH withdrawn by a STOP pressed while it is searched is recorded (the card stops "
        + "promising a return) and nothing is posted - where one that is taken leaves the chain as it was",
        () => byC.out.posts.length === 0 && byC.after().rthChainFailed === true && !!outC && outC.notTaken.by === "STOP"
              && chain.out.posts.length > 0 && chain.after().rthChainFailed === false,
        JSON.stringify({ stopped: [byC.out.posts, byC.after().rthChainFailed, outC], taken: [chain.out.posts, chain.after().rthChainFailed] }));
}

console.log("-- 54f-54h: the boxed return's press, kept (rthFence) --");
// 54f-54h (2026-11-16). THE BOXED RETURN IS FENCED AS THE FAR ONE IS. Home within RTH_MAX_M, doRTH plans through
// planInsideChart and posts - seconds, more when the chart is read wider - and the only thing that withdrew it was a
// Stop-class press there (routeStopGen) or the energy override: the END-OF-PLAN chain's RTH and the RTH BUTTON'S were POSTED
// after the guard's in-extremis escape began while it planned (S.behavior "escape" - the Eastport defect CHAINABLE_BEHAVIORS
// records, sent by another door), after home moved, after End of plan was switched away, after a Go-To was commanded.
// The far return has had rthFence since the 2026-11-13/14 reviews; the boxed one now takes it at the press and asks it
// before and after each route search and once more before anything is judged or sent, with the far return's outcomes:
// withdrawn, said in words naming what withdrew it, nothing sent, no break-off banked, the monitor told by what
// ({notTaken: {withdrawn, by}} - fuelTick decides per `by`), and for the chain the far returns' decision: asked again
// after "home moved" / "the guard's escape" (rthChainAgain), recorded after every other withdrawal (rthChainFailed).
// Each withdrawal is paired with the same world with nothing happening: sent. The page's own planInsideChart, rthFence,
// rthChainAgain and rthChainRetry; the event fired inside the first route search (W.searching) unless said.
{
  const B = { id: "B2", why: "fuel" };
  // `cs`: the frame the end-of-plan chain fires on (her Go-To at its end, held there; End of plan RTH, run running)
  const cs = (o) => Object.assign({ behavior: "goto", status: { holding: true } }, o || {});
  const BOX = async (o, opts, ev, at) => {
    const w = world(o || {});
    if (o && o.intent) w.seed([{ lat: 9, lon: 9 }], o.intent);   // (this tab's last picture, drawn before the press - 54i)
    // (`at` an object: doRTH's own read WAITED ON, 50 turns, each turn's event at[turn], at.gone after it is let go - 54l)
    if (at && typeof at === "object") {
      w.W.coverWait = 50; w.W.coverTick = (i, n) => { if (n === 1 && at[i]) at[i](w); };
      if (at.gone) w.W.coverGone = () => at.gone(w);
    } else if (ev) {
      if (at == null) w.W.searching = (n) => { if (n === 1) ev(w); };
      else if (at === "ow") w.W.owRead = (n) => { if (n === 1) ev(w); };   // (planInsideChart's open-water read, before its first search)
      else w.W.routing = (n) => { if (n === at) ev(w); };     // (1: doRTH's own chart read; 2: planInsideChart's)
    }
    if (opts && opts.chained) w.setChained(true);              // (onState spends the one-shot as it calls doRTH)
    const ret = await w.doRTH(opts || {});
    const st = w.chainSt();
    return { w, ret, posts: w.out.posts.slice(), failed: st.rthChainFailed, chained: st.rthChained, later: w.out.later.slice(),
             banner: w.banner(), by: (w.out.logs.filter((l) => l[0] === "plan_withdrawn").pop() || [0, {}])[1].by || null,
             banked: w.out.banked.length, missions: w.out.missions.length, searches: w.out.searches, reads: w.out.reads,
             pre: w.out.owReads + w.out.aisReads, notes: w.out.notes.slice(), letGo: w.out.letGo == null ? null : w.out.letGo,
             said: w.out.recorded.filter((r) => r[0] === "banner" && /withdrawn/i.test(r[1])).length };
  };
  const ESC = (w) => w.escape(false), TOOK = (w) => w.escape(true);
  const HOME = (w) => { w.W.S.home = { lat: 43.001, lon: -70.5 }; };
  const GOTO = (w) => w.newMotion(), LOITER = (w) => { w.W.S.completion = "loiter"; };
  const HOLD = (w) => { w.W.S.behavior = "hold"; }, UPKEEP = (w) => w.upkeep();
  const UNLESS = ", unless she is stopped, held or commanded or End of plan is changed meanwhile";
  const WAITING = (by, tail) => new RegExp("^End of plan RTH WAITING: the way home was withdrawn \\(" + by + "\\) while it was being "
    + "planned, and nothing was sent\\. It is asked again in 15 s" + tail + "\\.$");
  const W_HOME = WAITING("home moved", " for the home she has now" + UNLESS);
  const W_ESC = WAITING("the guard's escape", ", once, if the guard has been quiet since and she still holds at the end of her plan"
    + UNLESS + "; from an escape's own hold she waits for your next command");
  const WD = (say) => new RegExp("^RTH withdrawn: " + say + " while the way home was being routed\\. Nothing was sent\\.$");
  const CH = { chained: true }, FUEL = { why: "LOW FUEL", breakWhy: "fuel" };

  // 54f. THE CHAIN
  const cEs = await BOX({ S: cs() }, CH, ESC), cTk = await BOX({ S: cs() }, CH, TOOK), cHm = await BOX({ S: cs() }, CH, HOME);
  const cGo = await BOX({ S: cs() }, CH, GOTO), cLo = await BOX({ S: cs() }, CH, LOITER), cOk = await BOX({ S: cs() }, CH, null);
  const waits = (r, re, by) => r.posts.length === 0 && !r.failed && r.chained === true && r.later.length === 1 && r.later[0].ms === 15000
    && re.test(r.banner) && r.by === by && r.w.out.logs.some((l) => l[0] === "passage_rth" && l[1].state === "waiting" && l[1].by === by);
  // (recorded, the Mission card is redrawn at once: it stops promising a return - nothing else in this world redraws it)
  const ends = (r, re, by) => r.posts.length === 0 && r.failed && r.later.length === 0 && re.test(r.banner) && r.by === by
    && !!r.ret && !!r.ret.notTaken && r.ret.notTaken.withdrawn === true && r.ret.notTaken.by === by && r.w.out.card > 0;
  // (the wait's end, the home moved: nothing called it off meanwhile, so the one-shot is handed back - the chain's own
  // condition fires it again, for the home she has now: passage_sail 16s)
  if (cHm.later[0]) cHm.later[0].fn();
  const f = {
    escapeAsked: waits(cEs, W_ESC, "the guard's escape"), escapeTaken: waits(cTk, W_ESC, "the guard's escape"),
    homeMoved: waits(cHm, W_HOME, "home moved") && cHm.w.chainSt().rthChained === false && !cHm.w.chainSt().rthChainFailed,
    goTo: ends(cGo, WD("this console commanded her elsewhere \\(goto\\)"), "another command"),
    endOfPlan: ends(cLo, WD("End of plan was changed to LOITER"), "End of plan"),
    sent: cOk.posts.length === 1 && cOk.posts[0] === "/api/cmd/rth" && !cOk.failed && cOk.later.length === 0 && cOk.by === null,
  };
  check("54f. ⚠ THE END-OF-PLAN CHAIN'S BOXED RTH IS FENCED: the guard's escape (asked, or taken) and home moved while it is "
        + "planned withdraw it - nothing sent, not recorded, said WAITING and asked again 15 s on (rthChainAgain), the one-shot "
        + "handed back at the wait's end - and a Go-To commanded or End of plan switched to LOITER withdraw it for good: said, "
        + "recorded, nothing sent; the same world with nothing happening: sent",
        () => Object.values(f).every(Boolean),
        JSON.stringify({ bad: Object.entries(f).filter(([, v]) => !v).map(([k]) => k),
          esc: [cEs.posts.length, cEs.failed, cEs.later.length, cEs.by, cEs.banner.slice(0, 90)], took: [cTk.posts.length, cTk.by],
          home: [cHm.posts.length, cHm.failed, cHm.later.length, cHm.banner.slice(0, 90)], goTo: [cGo.posts.length, cGo.failed, cGo.banner.slice(0, 90)],
          loiter: [cLo.posts.length, cLo.failed, cLo.by], sent: [cOk.posts, cOk.failed] }));

  // 54g. THE BUTTON, THE MONITOR, AND WHAT MUST NOT WITHDRAW IT
  const bEs = await BOX({ brk: B }, {}, TOOK), bHm = await BOX({ brk: B }, {}, HOME), bGo = await BOX({ brk: B }, {}, GOTO);
  const bOk = await BOX({ brk: B }, {}, null);
  const press = (r, re, by) => r.posts.length === 0 && re.test(r.banner) && r.by === by && r.later.length === 0 && r.banked === 0
    && r.missions === 0 && !r.failed && !!r.ret && r.ret.notTaken.withdrawn === true && r.ret.notTaken.by === by;
  // the monitor's: what withdrew it handed back - fuelTick drops its latch for home moved and the escape (rthNotCalledOff,
  // fuel_rth 8x), and keeps it for another command, the operator's word
  const mHm = await BOX({ brk: B }, FUEL, HOME), mEs = await BOX({ brk: B }, FUEL, ESC), mGo = await BOX({ brk: B }, FUEL, GOTO);
  const mOk = await BOX({ brk: B }, FUEL, null);
  const told = (r, by) => r.posts.length === 0 && r.banked === 0 && !!r.ret && r.ret.notTaken.withdrawn === true && r.ret.notTaken.by === by;
  // NOT WITHDRAWN: the guard's own upkeep (the routed re-approach, its own resume) - button and chain; a hold, for the
  // button (the guard's hold rung, waited through: the press is about going home, and Stop withdraws it) - where the
  // chain's strict fence ends on it (it never sends her home off a maneuver it did not see her end on); a ROC's own
  // recovery point moving (a ship's, chased by the vessel itself) - where a switch of ROC is home moved
  const bUp = await BOX({ S: { behavior: "survey" } }, {}, UPKEEP), cUp = await BOX({ S: cs() }, CH, UPKEEP);
  const bHd = await BOX({ S: { behavior: "survey" } }, {}, HOLD), cHd = await BOX({ S: cs() }, CH, HOLD);
  const ROC = (o) => ({ S: Object.assign({ home_source: "roc1" }, o || {}) });
  const rMv = await BOX(ROC(), {}, (w) => { w.W.S.home = { lat: 43.0004, lon: -70.4995 }; });
  const rMc = await BOX(ROC(cs()), CH, (w) => { w.W.S.home = { lat: 43.0004, lon: -70.4995 }; });
  const rSw = await BOX(ROC(), {}, (w) => { w.W.S.home_source = "roc2"; });
  // A VIEW-ONLY TAB posts nothing (cmd() refuses it before the wire) and CLAIMS nothing - no banner, no retry, no record
  const vHm = await BOX({ S: cs(), viewOnly: true }, CH, HOME);
  const g = {
    buttonEscape: press(bEs, WD("the guard commanded an escape in extremis"), "the guard's escape"),
    buttonHome: press(bHm, WD("home was moved"), "home moved"),
    buttonGoTo: press(bGo, WD("this console commanded her elsewhere \\(goto\\)"), "another command"),
    buttonSent: bOk.posts.length === 1 && bOk.banked === 1 && bOk.missions === 1 && bOk.ret === undefined,
    monitor: told(mHm, "home moved") && told(mEs, "the guard's escape") && told(mGo, "another command")
             && mOk.posts.length === 1 && mOk.banked === 1 && mOk.ret === undefined,
    upkeep: bUp.posts.length === 1 && cUp.posts.length === 1 && !cUp.failed,
    hold: bHd.posts.length === 1 && cHd.posts.length === 0 && cHd.failed && cHd.by === "a hold" && cHd.later.length === 0,
    roc: rMv.posts.length === 1 && rMc.posts.length === 1 && !rMc.failed && rSw.posts.length === 0 && rSw.by === "home moved",
    viewOnly: vHm.posts.length === 0 && vHm.banner === "" && vHm.later.length === 0 && !vHm.failed && vHm.said === 0
              && vHm.reads === 0 && vHm.searches === 0 && vHm.notes.length === 0,
  };
  check("54g. ... THE RTH BUTTON'S, withdrawn by the guard's escape, home moved or a Go-To: said, nothing sent, no break-off banked, "
        + "no mission started, not asked again; THE LOW-FUEL MONITOR'S answers what withdrew it; and NOT withdrawn by the guard's "
        + "own upkeep, by a hold for the button (the chain's ends on it, recorded), nor by a ROC's own point moving (a switch of "
        + "ROC withdraws it); a VIEW-ONLY tab sends nothing and claims nothing; each the same world with nothing happening: sent",
        () => Object.values(g).every(Boolean),
        JSON.stringify({ bad: Object.entries(g).filter(([, v]) => !v).map(([k]) => k),
          button: [bEs.posts.length, bEs.by, bEs.banner.slice(0, 80), bHm.posts.length, bGo.posts.length, bOk.posts.length, bOk.banked],
          monitor: [mHm.ret, mEs.ret, mGo.ret, mOk.posts.length], upkeep: [bUp.posts.length, cUp.posts.length, cUp.by],
          hold: [bHd.posts.length, bHd.by, cHd.posts.length, cHd.failed, cHd.by], roc: [rMv.posts.length, rMv.by, rMc.posts.length, rMc.by, rSw.posts.length, rSw.by],
          view: [vHm.posts.length, vHm.banner, vHm.later.length, vHm.failed, vHm.said, vHm.reads, vHm.searches, vHm.notes] }));

  // 54h. WHERE IT IS ASKED. Before each search - after the chart read the plan stands on (here doRTH's own, 1): withdrawn
  // with NO search made; after each search - before planInsideChart reads the chart wider for a route that ran past it (a
  // plan past the chart every round): withdrawn with NO wider read; and after the plan, before anything is judged - the
  // command's own point past the chart, refused before any search, home moved at THAT read (2): withdrawn, not refused,
  // and the chain asked again for the home she has now, not recorded REFUSED. A STOP pressed before planInsideChart took its
  // own mark (at doRTH's read) is seen by the fence and said ONCE; one pressed during the search is planInsideChart's, said
  // once by it.
  // (51-53's plan past the chart, every round: here before 51's own is declared)
  const PAST54 = () => ({ route: [{ lat: 43.0, lon: -70.5 }, { lat: 43.01, lon: -70.49 }], holdClear: 12, unroutable: [],
                          routed: true, lane: null, partial: false, heldOff: null,
                          error: "the route runs 429 m beyond the water the chart was read over",
                          reason: { mode: "uncharted", info: { kind: "water the chart was not read over" }, at: { lat: 43.01, lon: -70.49 } },
                          uncharted: { at: { lat: 43.01, lon: -70.49 }, outM: 429, edgeM: 100,
                                       pts: [{ lat: 43.02, lon: -70.48 }, { lat: 43.01, lon: -70.49 }],
                                       route: [{ lat: 43.0, lon: -70.5 }, { lat: 43.01, lon: -70.49 }] } });
  const aRd = await BOX({ S: cs() }, CH, HOME, 1), aOk = await BOX({ S: cs() }, CH, null);
  // (and home moved during planInsideChart's OWN reads, after doRTH's: asked before the first search, none made - since the
  // ask after doRTH's read, aRd no longer reaches the callback's first ask; this does)
  const aPr = await BOX({ S: cs() }, CH, HOME, "ow");
  const aPs = await BOX({ S: cs(), plan: PAST54() }, CH, ESC);
  const NOGO52 = { ready: true, bbox: { W: -70.60, S: 42.90, E: -70.55, N: 42.95 }, note: "ENC offline (no cache for this area)" };
  const aOw = await BOX({ S: cs(), nogo: NOGO52 }, CH, HOME, 2), aOwQ = await BOX({ S: cs(), nogo: NOGO52 }, CH, null);
  const sRd = await BOX({ brk: B }, {}, (w) => w.routeStopPressed("STOP"), 1);
  const sSe = await BOX({ brk: B }, {}, (w) => w.routeStopPressed("STOP"));
  const h = {
    beforeSearch: aRd.searches === 0 && aRd.reads === 1 && aRd.pre === 0 && aRd.posts.length === 0 && aRd.by === "home moved" && !aRd.failed
                  && aRd.later.length === 1 && aOk.pre === 2
                  && aPr.searches === 0 && aPr.pre === 2 && aPr.posts.length === 0 && aPr.by === "home moved" && !aPr.failed && aPr.later.length === 1,
    afterSearch: aPs.searches === 1 && aPs.reads === 1 && aPs.posts.length === 0 && aPs.by === "the guard's escape" && !aPs.failed,
    afterPlan: aOw.posts.length === 0 && !aOw.failed && aOw.later.length === 1 && W_HOME.test(aOw.banner)
               && aOwQ.posts.length === 0 && aOwQ.failed && /^RTH refused: /.test(aOwQ.banner),
    stopOnce: sRd.posts.length === 0 && sRd.said === 1 && WD("STOP was pressed").test(sRd.banner) && sRd.ret.notTaken.by === "STOP"
              && sSe.posts.length === 0 && sSe.said === 1 && /^⚠ RTH withdrawn: STOP was pressed while its route was being planned/.test(sSe.banner),
  };
  check("54h. ... ASKED after doRTH's own chart read (withdrawn there, planInsideChart reads nothing more) and before each search (withdrawn after the chart read with no search made), after it (no wider read for a "
        + "route past the chart), and after the plan before it is judged (a refusal about a home since moved is a withdrawal, "
        + "the chain asked again - where the same refusal, home unmoved, is recorded); a Stop is said once, by whichever saw it",
        () => Object.values(h).every(Boolean),
        JSON.stringify({ bad: Object.entries(h).filter(([, v]) => !v).map(([k]) => k),
          beforeSearch: [aRd.searches, aRd.reads, aRd.pre, aOk.pre, aRd.posts.length, aRd.by, aRd.later.length],
          ownRead: [aPr.searches, aPr.pre, aPr.posts.length, aPr.by, aPr.failed, aPr.later.length], afterSearch: [aPs.searches, aPs.reads, aPs.posts.length, aPs.by, aPs.failed],
          afterPlan: [aOw.posts.length, aOw.failed, aOw.later.length, aOw.banner.slice(0, 80), aOwQ.failed, aOwQ.banner.slice(0, 40)],
          stop: [sRd.posts.length, sRd.said, sRd.banner.slice(0, 70), sSe.posts.length, sSe.said, sSe.banner.slice(0, 60)] }));

  // 54i (2026-11-16, the review of 54f-54h). ANOTHER COMMAND IS ONE PRESSED AFTER THE PRESS - for the button and the
  // monitor. The fence counted a command's LANDING: a Go-To pressed a moment BEFORE the RTH (a lock transit's leg, the first
  // of two RTH presses) that landed while the way home planned withdrew it - the operator's newer word lost, and the
  // low-fuel monitor's latch then kept for "another command": no return home at all, where before the fence the RTH was
  // sent over it and she went home. Each command hands setPlanIntent the time of its own press now (cmdPressedMax); one
  // handed none is a landing, as before (54g's Go-To). The END-OF-PLAN CHAIN is withdrawn by any command that lands,
  // pressed when it may be: it is the console's own, and every command of the operator's outranks it.
  const before = performance.now();                           // (a press made before any RTH below is pressed)
  const PRE = (kind) => (w) => w.landed(kind, before), POST = (kind) => (w) => w.landed(kind, performance.now());
  const iBp = await BOX({ brk: B }, {}, PRE("goto")), iBa = await BOX({ brk: B }, {}, POST("goto"));
  const iMp = await BOX({ brk: B }, FUEL, PRE("goto")), iMa = await BOX({ brk: B }, FUEL, POST("goto"));
  const iCp = await BOX({ S: cs() }, CH, PRE("goto"));
  const iRo = await BOX({ brk: B }, {}, PRE("rth")), iRn = await BOX({ brk: B }, {}, POST("rth"));
  // (AND THE FRAME AFTER IT: the vessel shows her on what landed. An older Go-To's landing let through and her next frame -
  // behavior goto - withdrew the RTH by its behavior clause, the same lost return one frame on. Another window's command
  // is seen ONLY by her behavior: still withdrawn, and so is one of ours landed with her then on something else)
  const FRAME = (kind, beh) => (w) => { w.landed(kind, before); w.W.S.behavior = beh || kind; };
  const iBf = await BOX({ brk: B }, {}, FRAME("goto")), iMf = await BOX({ brk: B }, FUEL, FRAME("goto"));
  const iBw = await BOX({ brk: B }, {}, (w) => { w.W.S.behavior = "goto"; }), iBx = await BOX({ brk: B }, {}, FRAME("goto", "transit"));
  // (and the console's OWN upkeep, landed and shown: the passage rejoined by itself at a Go-To's end is a transit she is
  // put on while the RTH routes - kept out of cmdGen, and then withdrawn one frame on by her behavior, the monitor's latch
  // kept: no return home. The second review, 2026-11-16)
  const OWNF = (w) => { w.ownLanded("transit"); w.W.S.behavior = "transit"; };
  const iBu = await BOX({ brk: B }, {}, OWNF), iMu = await BOX({ brk: B }, FUEL, OWNF);
  // (and ONLY a picture landed since the press: this tab's last one a Go-To, drawn before it, and another window's Go-To
  // while it routes - her behavior matches that old picture, and it is still another window's command. The chain lets
  // no behavior through, its own upkeep's either: a held leg resumed by the guard while it plans is not her plan's end)
  const iBo = await BOX({ brk: B, intent: { kind: "goto", why: [] } }, {}, (w) => { w.W.S.behavior = "goto"; });
  const iCu = await BOX({ S: cs() }, CH, (w) => { w.ownLanded("survey"); w.W.S.behavior = "survey"; });
  const i = {
    buttonPressedBefore: iBp.posts.length === 1 && iBp.posts[0] === "/api/cmd/rth" && iBp.by === null && iBp.ret === undefined && iBp.banked === 1,
    buttonPressedAfter: press(iBa, WD("this console commanded her elsewhere \\(goto\\)"), "another command"),
    monitorPressedBefore: iMp.posts.length === 1 && iMp.by === null && iMp.ret === undefined,
    monitorPressedAfter: told(iMa, "another command"),
    chainAnyLanding: ends(iCp, WD("this console commanded her elsewhere \\(goto\\)"), "another command"),
    olderRth: iRo.posts.length === 1 && iRo.by === null,
    newerRth: press(iRn, WD("a newer Return-to-Home was commanded"), "another command"),
    buttonFrameAfter: iBf.posts.length === 1 && iBf.posts[0] === "/api/cmd/rth" && iBf.by === null && iBf.ret === undefined,
    monitorFrameAfter: iMf.posts.length === 1 && iMf.by === null && iMf.ret === undefined,
    anotherWindow: press(iBw, WD("she was commanded elsewhere \\(goto now\\)"), "another command"),
    oursThenElse: press(iBx, WD("she was commanded elsewhere \\(transit now\\)"), "another command"),
    oldPictureOnly: press(iBo, WD("she was commanded elsewhere \\(goto now\\)"), "another command"),
    chainNoUpkeepFrame: ends(iCu, WD("she was commanded elsewhere \\(survey now\\)"), "another command"),
    ownUpkeepFrame: iBu.posts.length === 1 && iBu.posts[0] === "/api/cmd/rth" && iBu.by === null && iMu.posts.length === 1 && iMu.by === null && iMu.ret === undefined,
  };
  check("54i. ⚠ ANOTHER COMMAND IS ONE PRESSED AFTER THE PRESS: a Go-To pressed BEFORE the RTH button, or before the low-fuel "
        + "monitor's RTH, that lands while it is routed does not withdraw it - sent, as before the fence; one pressed after it "
        + "does; the end-of-plan chain is withdrawn by any that lands; an older RTH's landing withdraws a press of the button "
        + "no more, and a newer one's is said as a newer Return-to-Home; nor does the frame showing her on that older Go-To; "
        + "another window's command (her behavior alone) does, and so does ours with her then on something else; nor does the "
        + "console's own upkeep landed and shown (the passage's rejoin) - only one landed since the press, never this tab's "
        + "older picture; the chain's lets no behavior through",
        () => Object.values(i).every(Boolean),
        JSON.stringify({ bad: Object.entries(i).filter(([, v]) => !v).map(([k]) => k),
          button: [iBp.posts.length, iBp.by, iBp.banked, iBa.posts.length, iBa.by], monitor: [iMp.posts.length, iMp.by, iMa.ret],
          chain: [iCp.posts.length, iCp.failed, iCp.by], rth: [iRo.posts.length, iRo.by, iRn.posts.length, iRn.by, iRn.banner.slice(0, 70)],
          frame: [iBf.posts.length, iBf.by, iMf.posts.length, iMf.by, iBw.posts.length, iBw.by, iBw.banner.slice(0, 80), iBx.posts.length, iBx.banner.slice(0, 80)],
          own: [iBu.posts.length, iBu.by, iBu.banner.slice(0, 80), iMu.posts.length, iMu.by],
          oldPicture: [iBo.posts.length, iBo.by, iBo.banner.slice(0, 80)], chainUpkeep: [iCu.posts.length, iCu.failed, iCu.by, iCu.banner.slice(0, 80)] }));

  // 54j (the same review). NOT OVER THE ALARM. The guard's escape that withdraws a way home raises its own in-extremis alarm
  // at that moment, and the banner slot is ONE: the withdrawal - and End of plan's WAITING - took it down. Said in a note
  // while a "⚠⚠" alarm stands, the alarm left up; in the slot when none does (54f, 54g). And a VIEW-ONLY tab's chain plans
  // nothing at all: a plan it refused said "RTH refused" and recorded the chain failed, in a tab that knows nothing of her.
  const ALARM = "⚠⚠ IN EXTREMIS — the guard is steering her clear.";
  const ALARMED = (w) => { w.out.banner.textContent = ALARM; w.out.banner.style.display = "block"; w.escape(false); };
  const jBt = await BOX({ brk: B }, {}, ALARMED), jCh = await BOX({ S: cs() }, CH, ALARMED);
  // (the alarm is not only the "⚠⚠" one: an escape REFUSED or NOT ACKNOWLEDGED raises "IN EXTREMIS ESCAPE ..." - TAKE MANUAL
  // CONTROL - and the helm rung's own banner is "⚠ HELM — ..."; a lower rung's, "⚠ SLOW —", is replaced as any banner is)
  const UP = (t) => (w) => { w.out.banner.textContent = t; w.out.banner.style.display = "block"; w.escape(false); };
  const REF = "IN EXTREMIS ESCAPE REFUSED: no way out — THE HELM WAS NOT TAKEN: she drifts on. TAKE MANUAL CONTROL.";
  const NAK = "IN EXTREMIS ESCAPE NOT ACKNOWLEDGED: the console did not answer - the console cannot tell whether she received it";
  const HLM = "⚠ HELM — a keep-out ahead", SLW = "⚠ SLOW — a keep-out ahead";
  const jRf = await BOX({ brk: B }, {}, UP(REF)), jNk = await BOX({ brk: B }, {}, UP(NAK)), jHl = await BOX({ brk: B }, {}, UP(HLM));
  const jSl = await BOX({ brk: B }, {}, UP(SLW));
  const jDn = await BOX({ brk: B }, {}, (w) => { w.out.banner.textContent = ALARM; w.out.banner.style.display = "none"; w.escape(false); });
  const jVw = await BOX({ S: cs(), viewOnly: true, nogo: NOGO52 }, CH, null), jSp = await BOX({ S: cs(), nogo: NOGO52 }, CH, null);
  // (and a tab that LOSES supervision while its press is routed - another window took over - asks no fence: what withdrew
  // the return is the supervising tab's to say. Its post is refused before the wire, as any view-only post is; against
  // the same escape in a tab that still supervises, withdrawn and said)
  const jLs = await BOX({ brk: B }, {}, (w) => { w.setViewOnly(true); w.escape(false); }), jKp = await BOX({ brk: B }, {}, ESC);
  const j = {
    buttonUnderAlarm: jBt.posts.length === 0 && jBt.banner === ALARM && jBt.by === "the guard's escape"
                      && jBt.notes.some((n) => WD("the guard commanded an escape in extremis").test(n)),
    chainUnderAlarm: jCh.posts.length === 0 && jCh.banner === ALARM && jCh.later.length === 1 && !jCh.failed
                     && jCh.notes.some((n) => WD("the guard commanded an escape in extremis").test(n)) && jCh.notes.some((n) => W_ESC.test(n)),
    viewOnlyRefusal: jVw.posts.length === 0 && jVw.banner === "" && !jVw.failed && jVw.reads === 0 && jVw.notes.length === 0
                     && jSp.failed && /^RTH refused: /.test(jSp.banner),
    otherAlarms: [[jRf, REF], [jNk, NAK], [jHl, HLM]].every(([r, t]) => r.posts.length === 0 && r.banner === t && r.by === "the guard's escape"
                   && r.notes.some((n) => WD("the guard commanded an escape in extremis").test(n)))
                 && jSl.posts.length === 0 && jSl.by === "the guard's escape" && WD("the guard commanded an escape in extremis").test(jSl.banner)
                 && jDn.posts.length === 0 && WD("the guard commanded an escape in extremis").test(jDn.banner),
    lostSupervision: jLs.posts.length === 0 && jLs.by === null && !/withdrawn/i.test(jLs.banner) && jLs.said === 0
                     && !jLs.notes.some((n) => /withdrawn/i.test(n)) && jLs.notes.some((n) => /VIEW ONLY/.test(n))
                     && jKp.posts.length === 0 && jKp.by === "the guard's escape" && WD("the guard commanded an escape in extremis").test(jKp.banner),
  };
  check("54j. NOT OVER THE ALARM: the RTH button's, and End of plan's WAITING, withdrawn by the guard's escape while its ⚠⚠ "
        + "in-extremis alarm stands, are said in a note and the alarm stays up; a VIEW-ONLY tab's chain plans nothing and "
        + "claims nothing - where the supervising tab's same plan is refused and recorded; and a tab that loses supervision "
        + "while its press is routed says nothing of what withdrew it; the alarm is a refused or unanswered escape's and the helm "
        + "rung's too, where a lower rung's banner is replaced",
        () => Object.values(j).every(Boolean),
        JSON.stringify({ bad: Object.entries(j).filter(([, v]) => !v).map(([k]) => k),
          button: [jBt.posts.length, jBt.banner.slice(0, 40), jBt.notes], chain: [jCh.posts.length, jCh.banner.slice(0, 40), jCh.later.length, jCh.notes],
          view: [jVw.posts.length, jVw.banner, jVw.failed, jVw.reads, jVw.notes], sup: [jSp.failed, jSp.banner.slice(0, 40)],
          lost: [jLs.posts.length, jLs.by, jLs.banner.slice(0, 60), jLs.said, jLs.notes], kept: [jKp.posts.length, jKp.by],
          others: [jRf, jNk, jHl, jSl].map((r) => [r.posts.length, r.by, r.banner.slice(0, 30), r.notes.length]) }));

  // 54k. THE WIRING OF 54i: EVERY COMMAND HANDS ITS PRESS ON. 54i drives the fence with stamps it hands in itself; what it
  // stands on is that every command of the operator's that lands a picture hands setPlanIntent the time it was pressed - one
  // that hands none is a bare landing, and withdraws an RTH pressed after it while it lands (the defect 54i closes). Every
  // call in the page: the escape's (not a command), the guard's own upkeep (guardOwn true), and the rest stamped - the press
  // taken at the function's entry, before anything awaits (Sail passage's after its confirm: the operator's word). A new
  // command without one fails here until it is decided.
  const SPI = H.split("\n").filter((l) => /setPlanIntent\(/.test(l) && !/function setPlanIntent\(/.test(l));
  // (and "unsent": a plan blocked HERE, drawn for its blocked legs and never posted - no command, no press: 54m pins where)
  const bare = SPI.filter((l) => !/setPlanIntent\("escape", /.test(l) && !/setPlanIntent\([^;]*, true\);/.test(l)
                                  && !/setPlanIntent\([^;]*, "unsent"\);/.test(l)
                                  && !/setPlanIntent\([^;]*(pressedAt|fence\.press)\);/.test(l));
  const ENTRY = { doGoTo: 0, doTransit: 0, doUpload: 0, continueSurvey: 0, reflyStrike: 0, resumeHeldLeg: 0, continueSend: 0 };
  const late = Object.keys(ENTRY).filter((f) => {
    const s = grab(f).split(/\r?\n/).map((l) => l.replace(/\/\/.*$/, "")).join("\n");       // (an await in a comment is none)
    const at = s.indexOf("pressedAt = "), aw = s.search(/\bawait\b/);
    return at < 0 || (aw >= 0 && aw < at) || !/pressedAt = (auto \? null : )?performance\.now\(\);/.test(s); });
  const k = {
    callsSeen: SPI.length >= 12,
    noneBare: bare.length === 0,
    takenAtEntry: late.length === 0,
    sailPassage: /const P = sailRecord\(passage\), pressedAt = performance\.now\(\);/.test(grab("sailPassage"))
                 && /sailSend\(P, 0, \{[^}]*\}, null, false, null, false, pressedAt[,)]/.test(grab("sailPassage")),   // (then who sent it: 2026-12-13)
    farRth: /setPlanIntent\(home \? "rth" : "transit", whole, route, append \|\| !!own, pressedAt != null \? pressedAt : fence && fence\.press\);/.test(grab("sailSend"))
            && /f\.press = at;/.test(grab("rthFence")),
    boxedRth: /setPlanIntent\("rth", plan, plan\.route, false, fence\.press\);/.test(grab("doRTH")),
    // (and a command counted OUTSIDE setPlanIntent - doUpload's two not-drawn doors - records its press too: counted by
    // cmdGen alone it withdrew End of plan's chain and no press, the review of the merge of 2026-11-16; pause_resume 1n2)
    directCounts: (() => { const d = H.split("\n").filter((l) => /\bcmdGen\+\+/.test(l) && !/cmdKind = kind;/.test(l));
                           return d.length >= 2 && d.every((l) => /cmdPressedMax = Math\.max\(cmdPressedMax, pressedAt\);/.test(l)); })(),
  };
  check("54k. THE WIRING OF 54i - EVERY COMMAND HANDS ITS PRESS ON: each setPlanIntent in the page is the escape's, the guard's "
        + "own upkeep's, or stamped with the press (taken at its function's entry, before it awaits); the RTH's own landing "
        + "with its fence's press, the far one's through sailSend; and the commands counted outside it (doUpload's not-drawn "
        + "doors) record their press too",
        () => Object.values(k).every(Boolean),
        JSON.stringify({ bad: Object.entries(k).filter(([, v]) => !v).map(([x]) => x), calls: SPI.length,
          bare: bare.map((l) => l.trim().slice(0, 110)), late }));

  // 54l. THE BOXED RETURN'S READ IS LET GO BY ITS OWN FENCE (the review of the merge of 2026-11-16). The merge gave doRTH's
  // boxed branch 3974bff's fence and bf0145a's read record apart (commandReads() bare): a Stop let its read go at once, but
  // home moved, the guard's escape or another command only when the read ended - up to ENC_READ_MIN_MS for a console that
  // never answers - the monitor's latch and the chain held meanwhile. DRIVEN: doRTH's own read waited on (W.coverWait), the
  // event at its third turn: let go AT that turn, and answered as the fence answers it (54f-54g's words and outcomes). And
  // the read record's withdrawal STANDS: with home moved back after the read was let go (the fence quiet again at its next
  // ask), planInsideChart hands it back unsaid, and it is the fence's - the chain asked again for home moved - not a Stop's
  // (recorded failed, by none). THE PAIR: the same world with nothing happening reads its 50 turns and sends.
  // PROVEN BY MUTATION, sidecar ASV_HTML (2026-11-16): the read handed no fence -> 54l (let go at the read's end); the unsaid hand-back
  // read as a Stop's again -> 54l.
  {
    const T3 = (ev) => ({ 3: ev });
    const hB = await BOX({ brk: B }, {}, null, T3(HOME)), hM = await BOX({ brk: B }, FUEL, null, T3(ESC));
    const hC = await BOX({ S: cs() }, CH, null, T3(GOTO)), hOk = await BOX({ brk: B }, {}, null, {});
    const hBk = await BOX({ S: cs() }, CH, null, { 3: (w) => { w.home0 = w.W.S.home; HOME(w); }, gone: (w) => { w.W.S.home = w.home0; } });
    const l = {
      button: hB.letGo === 3 && press(hB, WD("home was moved"), "home moved"),
      monitor: hM.letGo === 3 && told(hM, "the guard's escape"),
      chain: hC.letGo === 3 && ends(hC, WD("this console commanded her elsewhere \\(goto\\)"), "another command"),
      stands: hBk.letGo === 3 && waits(hBk, W_HOME, "home moved"),
      sent: hOk.letGo === null && hOk.posts.length === 1 && hOk.posts[0] === "/api/cmd/rth" && hOk.reads >= 1,
    };
    check("54l. THE BOXED RTH'S CHART READ IS LET GO BY ITS OWN FENCE: home moved (the button's), the guard's escape (the "
          + "monitor's) or a Go-To (the chain's) while doRTH's read is waited on let it go at once, answered as the fence answers "
          + "it; the read's withdrawal stands - home moved back after, the chain is still asked again for home moved, not "
          + "recorded as a Stop's; the same read with nothing happening runs to its end and the RTH is sent",
          () => Object.values(l).every(Boolean),
          JSON.stringify({ bad: Object.entries(l).filter(([, v]) => !v).map(([x]) => x),
            button: [hB.letGo, hB.posts.length, hB.by, hB.banner.slice(0, 80)], monitor: [hM.letGo, hM.ret],
            chain: [hC.letGo, hC.posts.length, hC.failed, hC.by], stands: [hBk.letGo, hBk.posts.length, hBk.failed, hBk.later.length, hBk.by, hBk.banner.slice(0, 80)],
            sent: [hOk.letGo, hOk.posts, hOk.reads] }));
  }

  // 54m (2026-11-16, the merge review's residual 1). A PLAN BLOCKED HERE IS NO COMMAND. A Transit with a leg no detour
  // clears is refused by this console before any post, and DRAWN - the blocked legs' highlight has no other source. Drawn
  // as a command (its count, its press time), it withdrew an RTH planning meanwhile as "another command": the button's
  // lost, End of plan's chain recorded as failed, and the low-fuel monitor's latch kept (fuel_rth 8x: another command's
  // withdrawal stands) - below her RTH point, never sent home, for a transit that was never sent either. DRIVEN: the
  // page's own doTransit on a plan with a blocked leg, a press's fence and End of plan's taken before it (w.fence): both
  // stand, nothing is posted, the legs are drawn, and no count moves but the picture's own. THE PAIR: the same Transit
  // routable - taken, and both are withdrawn by it.
  // AND IT IS NOT A PICTURE OF SOMETHING SENT (sentGen, sentKind): the press's fence lets her behavior move onto a picture of
  // this console's own - and asked the picture drawn LAST. (a) A Go-To pressed before the RTH lands after it, and the frame
  // shows her on it: the RTH stands (54i) - then a Transit is refused here and drawn, and it must stand still: the last
  // picture was the blocked one, so the frame read as another window's command. (b) A plan blocked here is drawn, then
  // Start is pressed and the OLD plan runs: her behavior moves onto the blocked picture's kind, and that IS another command
  // (pause_resume 1n3 drives it through doUpload). THE WIRING: "unsent" is handed in two places only, each a branch that
  // returns having posted nothing - doTransit's and doUpload's blocked legs.
  // PROVEN BY MUTATION, sidecar ASV_HTML (2026-11-16): doTransit's blocked draw handed its press again -> 54m; the fence asking the last
  // picture's kind again -> 54m; a third "unsent" draw, on a path that posts -> 54m.
  {
    const BLOCKED = () => ({ route: [{ lat: 43.0, lon: -70.5 }, { lat: 43.01, lon: -70.49 }], holdClear: 12, routed: true, lane: null,
                             partial: false, heldOff: null, degraded: false, error: null, reason: null,
                             unroutable: [[{ lat: 43.0, lon: -70.5 }, { lat: 43.01, lon: -70.49 }]] });
    // (a Transit pressed after an RTH's press, the way home still planning: what the two fences say once it has answered)
    const T = async (plan) => {
      const w = world(plan ? { plan } : {});
      const fP = w.fence(false), fC = w.fence(true), c0 = w.counts();
      await w.doTransit();
      return { press: fP(), chain: fC(), c0, c1: w.counts(), posts: w.out.posts.slice(), banner: w.banner(), a: w.after() };
    };
    const same = (r, ks) => ks.every((k) => r.c1[k] === r.c0[k]);
    const mBl = await T(BLOCKED()), mOk = await T(null);
    // (a) the older Go-To landed and shown, then the Transit refused here
    const wa = world({ S: { behavior: "survey" } }), fa = wa.fence(false);
    wa.landed("goto", before); wa.setS({ behavior: "goto" });
    const aLanded = fa();
    wa.W.plan = BLOCKED(); await wa.doTransit();
    const aBlocked = fa(), aPosts = wa.out.posts.length;
    // (b) a blocked plan drawn, then her behavior on its kind (Start: the old plan)
    const wb = world({ S: { behavior: "goto" } }), fb = wb.fence(false);
    wb.unsent("survey"); const bDrawn = fb();
    wb.setS({ behavior: "survey" }); const bStarted = fb();
    const UNS = H.split("\n").filter((l) => /setPlanIntent\([^;]*, "unsent"\);/.test(l));
    const branch = (fn) => { const s = grab(fn), i = s.indexOf('"unsent");');
      if (i < 0 || s.indexOf('"unsent");', i + 1) >= 0) return false;
      const j = s.indexOf("return;", i); return j > i && !/\b(routeCmd|cmd)\(/.test(s.slice(i, j)); };
    const m = {
      blockedStands: mBl.posts.length === 0 && /transit leg\(s\) blocked by /.test(mBl.banner) && mBl.press === null && mBl.chain === null,
      blockedDrawn: !!mBl.a.planIntent && mBl.a.planIntent.kind === "transit" && !!mBl.a.runRoute && mBl.a.runRoute.length === 2,
      blockedCountsNothing: mBl.c1.planGen === mBl.c0.planGen + 1
                            && same(mBl, ["cmdGen", "escapeGen", "cmdKind", "cmdUnstamped", "cmdPressedMax", "sentGen", "sentKind"]),
      takenWithdraws: mOk.posts.length === 1 && mOk.posts[0] === "/api/cmd/transit"
                      && !!mOk.press && mOk.press.by === "another command" && mOk.press.say === "this console commanded her elsewhere (transit)"
                      && !!mOk.chain && mOk.chain.by === "another command"
                      && mOk.c1.cmdGen === mOk.c0.cmdGen + 1 && mOk.c1.sentGen === mOk.c0.sentGen + 1 && mOk.c1.sentKind === "transit",
      olderWordStillStands: aLanded === null && aBlocked === null && aPosts === 0,
      notHerOwnPicture: bDrawn === null && !!bStarted && bStarted.by === "another command"
                        && bStarted.say === "she was commanded elsewhere (survey now)",
      onlyWhereNothingIsSent: UNS.length === 2 && branch("doTransit") && branch("doUpload"),
    };
    check("54m. A PLAN BLOCKED HERE IS NO COMMAND: a Transit refused for a leg with no clear detour is drawn and posts nothing, no "
          + "count moves but the picture's own, and a way home planning meanwhile STANDS - a press's fence and End of plan's - "
          + "where the same Transit taken withdraws both; drawn after an older Go-To landed and shown, the RTH still stands; "
          + "her behavior moving onto a blocked picture's kind is another command; and \"unsent\" is handed only in the two "
          + "branches that return having posted nothing",
          () => Object.values(m).every(Boolean),
          JSON.stringify({ bad: Object.entries(m).filter(([, v]) => !v).map(([x]) => x),
            blocked: [mBl.posts.length, mBl.press, mBl.chain, mBl.c0, mBl.c1, mBl.banner.slice(0, 60)],
            taken: [mOk.posts, mOk.press, mOk.chain && mOk.chain.by, mOk.c1],
            older: [aLanded, aBlocked, aPosts], own: [bDrawn, bStarted], unsent: UNS.map((l) => l.trim().slice(0, 90)) }));
  }
}

console.log("-- 1-2: cmd() answers THREE things, and the three are not the same thing --");

// 1. THE SHAPE ITSELF. A caller that acts on a command has to be able to tell a vessel that
// said no from a tab that never asked it - and both used to arrive as a bare {ok:false}.
{
  const refused = await world({ reply: "refuse" }).cmd("/api/cmd/rth", {});
  const viewOnly = await world({ viewOnly: true }).cmd("/api/cmd/rth", {});
  const lost = await world({ reply: "throw" }).cmd("/api/cmd/rth", {});
  const okr = await world({}).cmd("/api/cmd/rth", {});
  check("1. a vessel that REFUSED, a tab that never SENT, and a reply that was LOST are three "
        + "different answers",
        refused.ok === false && refused.sent === true && refused.refused === true
        && viewOnly.ok === false && viewOnly.sent === false && viewOnly.refused === false
        && lost.ok === false && lost.sent === true && lost.refused === false
        && okr.ok === true,
        "409 -> sent " + refused.sent + "/refused " + refused.refused
          + "; view-only -> sent " + viewOnly.sent + "/refused " + viewOnly.refused
          + "; lost -> sent " + lost.sent + "/refused " + lost.refused
          + "; 200 -> ok " + okr.ok);
}

// 1b. AND THE VIEW-ONLY REFUSAL NEVER REACHES THE WIRE, which is the whole reason its answer
// cannot be read as news about the boat.
{
  const w = world({ viewOnly: true });
  await w.cmd("/api/cmd/rth", {});
  check("1b. ... and the view-only refusal is decided BEFORE any fetch",
        w.out.posts.length === 0 && w.out.notes.some((n) => /VIEW ONLY/.test(n)),
        w.out.posts.length + " fetch(es) issued; the reason was flashed to the operator once");
}

// 2. THE BOUND. cmd() had no timeout and no AbortController. That was survivable only while
// every caller fired and forgot; the moment doRTH AWAITS it, a POST that never settles takes
// that command with it for ever, with no banner - and this page has already been here once,
// in refreshNogo, which bounds its own wait for exactly this reason and says so.
{
  const w = world({ reply: "hang" });
  const t0 = Date.now();
  const r = await w.cmd("/api/cmd/rth", {});
  const waited = Date.now() - t0;
  const bound = /const CMD_TIMEOUT_MS = (\d+);/.exec(H);
  check("2. a POST that never settles is BOUNDED, and comes back as not-acknowledged rather "
        + "than as a refusal",
        r && r.ok === false && r.sent === true && r.refused === false && w.out.aborts === 1
        && bound && waited >= +bound[1] - 500 && waited < +bound[1] + 5000,
        "returned after " + waited + " ms against a bound of " + (bound ? bound[1] : "?")
          + " ms, " + w.out.aborts + " abort(s), refused " + (r && r.refused)
          + ". Unbounded, this call never returns and the RTH behind it never finishes");
}

console.log("\n-- 3-8: Return-to-Home --");

// 3. THE FINDING. A refused command must not become a drawn route and a promise.
{
  const w = world({ reply: "refuse" });
  await w.doRTH({});
  const a = w.after();
  check("3. a REFUSED Return-to-Home draws no route home and writes no intent",
        a.runRoute === null && a.planIntent === null
        && /^RTH REFUSED: ARM before commanding the boat/.test(w.banner()),
        "runRoute " + (a.runRoute ? a.runRoute.length + " wpts" : "null") + ", intent "
          + JSON.stringify(a.planIntent) + "; banner: " + w.banner().slice(0, 74));
}

// 3b. AND THE GUARD'S EPISODE IS NOT SPENT ON IT. setPlanIntent's first statement clears
// guardOverride, the deviation budget, guardActedAt and holdWant - "a new commanded motion is
// a new decision". A command the vessel refused is not a new commanded motion: the boat is
// still on the old plan, still in whatever the guard was managing, and the operator's
// per-episode "proceed" and the console's own budget for moving their track would have been
// wiped by a press that did nothing.
{
  const w = world({ reply: "refuse" });
  await w.doRTH({});
  const g = w.after().guard;
  check("3b. ... and the clearance guard's per-episode record survives it",
        g.guardOverride !== null && g.edgeSpentM === 40 && g.edgeCount === 2
        && g.guardActedAt === 12345,
        "override " + (g.guardOverride ? "kept" : "WIPED") + ", edge budget " + g.edgeSpentM
          + " m / " + g.edgeCount + ", guardActedAt " + g.guardActedAt);
}

// 4. A LOST REPLY IS NOT A REFUSAL. The server applies the command and only then serializes
// its answer, so a reply lost on the way back says nothing about whether the vessel took it.
// The card renders rthChainFailed as "REFUSED, will hold instead"; a console that got no
// answer has not earned that word, and the banner says what is actually not known.
{
  const w = world({ reply: "throw" });
  await w.doRTH({ chained: true });
  const a = w.after();
  check("4. a LOST reply leaves the end-of-plan promise alone and says so - it is not a refusal",
        a.rthChainFailed === false && a.runRoute === null
        && /^RTH NOT ACKNOWLEDGED/.test(w.banner()) && /cannot tell/.test(w.banner()),
        "rthChainFailed " + a.rthChainFailed + "; banner: " + w.banner().slice(0, 96));
}

// 4b. ...and a WITNESSED refusal does retract it, which is the pair that makes 4 mean
// something. Without this, "never retract" would pass check 4 and restore the finding.
{
  const w = world({ reply: "refuse" });
  await w.doRTH({ chained: true });
  const a = w.after();
  check("4b. ... and a refusal the console WITNESSED does retract it",
        a.rthChainFailed === true && /HOLDING at her last waypoint/.test(w.banner()),
        "rthChainFailed " + a.rthChainFailed + "; the chained banner names where she is: "
          + w.banner().slice(-64));
}

// 5. THE VIEW-ONLY TAB, which is the case a naive repair gets wrong. The end-of-plan chain
// fires from applyState in EVERY tab - there is no supervising() test on it - so a plain
// "not ok -> the chain failed" would have a view-only tab paint "REFUSED, will hold instead"
// over a boat the supervising tab is at that moment bringing home. It knows nothing. It
// takes its own sticky banner down and says nothing at all; cmd() has already told the
// operator why, once. (2026-11-16, the boxed return's review: it plans nothing at all now - no
// banner put up, no chart read, no post for cmd() to refuse - as the far return's chain never
// did; the supervising tab plans and sends it. Nothing said, nothing claimed: as before.)
{
  const w = world({ viewOnly: true });
  await w.doRTH({ chained: true });
  const a = w.after();
  check("5. a VIEW-ONLY tab claims NOTHING about the boat - no route, no retraction, and its "
        + "own \"Routing home\" banner never left up, and nothing said of a return",
        a.rthChainFailed === false && a.runRoute === null && a.planIntent === null
        && w.banner() === "" && w.out.posts.length === 0
        && !w.out.notes.some((n) => /RTH|refused|withdrawn|HOLDING/.test(n)),
        "chain " + a.rthChainFailed + ", banner " + JSON.stringify(w.banner())
          + ", " + w.out.posts.length + " post(s), notes " + JSON.stringify(w.out.notes) + ". The supervising tab may be bringing her "
          + "home this second - this tab may not say otherwise");
}

// 6. TEST FOR SUCCESS, NOT FOR FAILURE - the rule doSetHome states in its own comment forty
// lines above doRTH. Every REFUSAL cmd() produces carries an `error`, so on those two the
// two spellings agree and a fixture built from refusals alone cannot tell them apart. The
// answer that separates them is the one with no `ok` AND no `error`: a 200 whose body is not
// the console's JSON, which cmd()'s own `r.json().catch(()=>({}))` turns into {}. A captive
// portal or a proxy error page is exactly that, and an `if(r.error)` gate falls straight
// through it and draws a route home for a command the console never saw.
{
  const w = world({ reply: "junk" });
  await w.doRTH({ chained: true });
  const a = w.after();
  check("6. the gate tests for SUCCESS: a 200 that is not the console's answer draws nothing",
        a.runRoute === null && a.planIntent === null && a.rthChainFailed === false
        && /^RTH NOT ACKNOWLEDGED/.test(w.banner()),
        "unparseable 200 -> " + (a.runRoute === null ? "no route drawn" : "ROUTE DRAWN")
          + ", chain left alone " + (a.rthChainFailed === false)
          + "; an `if(r.error)` gate sees no error here and commits the lot");
}

// 7. THE ACCEPTANCE CASE, and it is the point of the pair: a fix that simply stopped drawing
// every RTH would pass every check above.
{
  const w = world({});
  await w.doRTH({ chained: true });
  const a = w.after();
  check("7. an ACCEPTED Return-to-Home still commits exactly as before",
        a.runRoute && a.runRoute.length === 2 && a.planIntent && a.planIntent.kind === "rth"
        && a.rthChainFailed === false && w.out.card > 0
        && /^RTH: routed around nogo zone/.test(w.banner())
        && a.guard.guardOverride === null && a.guard.edgeSpentM === 0,
        "route " + (a.runRoute ? a.runRoute.length : 0) + " wpts, intent "
          + (a.planIntent && a.planIntent.kind) + ", card updated " + w.out.card
          + "x, guard episode reset (as a real new motion must): "
          + (a.guard.guardOverride === null) + "; banner: " + w.banner().slice(0, 48));
}

// 8. THE NO-FIX BRANCH. "no fix: let the server drive direct" still has to find out whether
// the server took it - and it was fire-and-forget, so a chained return with no GPS fix left
// the promise standing for a command that was refused.
{
  const w = world({ reply: "refuse", noFix: true });
  await w.doRTH({ chained: true });
  const a = w.after();
  check("8. the no-position-fix branch is awaited too, and a refusal there retracts the promise",
        w.out.posts.length === 1 && a.rthChainFailed === true
        && /^RTH REFUSED/.test(w.banner()) && /no route to draw/.test(w.banner()),
        w.out.posts.length + " post(s), chain retracted " + a.rthChainFailed
          + "; banner: " + w.banner().slice(0, 88));
}

// 8b. ... AND ONE THAT IS TAKEN IS SAID (2026-12-06). It was silent, where a Go-To or RTH with no chart says "driving
// direct": with no fix nothing was planned or tested, so she goes straight home, and the operator is told so.
{
  const w = world({ noFix: true });
  await w.doRTH({});
  const a = w.after();
  const said = w.out.notes.filter((t) => /^RTH: no position fix/.test(t));
  check("8b. a no-position-fix RTH that is TAKEN says she drives straight home, untested against the chart and the "
        + "vessels - verify the path manually - and draws nothing",
        w.out.posts.length === 1 && said.length === 1 && /driving straight home/.test(said[0])
        && /untested against the chart and the vessels/.test(said[0]) && /Verify the path manually/.test(said[0])
        && a.runRoute === null && w.banner() === "",
        w.out.posts.length + " post(s); notes " + JSON.stringify(w.out.notes) + "; route "
          + (a.runRoute ? "DRAWN" : "none") + "; banner " + JSON.stringify(w.banner().slice(0, 60)));
}

console.log("\n-- 9-11: the same rule at the other two commanded motions --");

// 9. Go-To carries the identical statement with the identical consequence.
{
  const w = world({ reply: "refuse", why: "not connected" });
  await w.doGoTo({ lat: 43.01, lon: -70.49 });
  const a = w.after();
  const ok = world({});
  await ok.doGoTo({ lat: 43.01, lon: -70.49 });
  check("9. a REFUSED Go-To draws nothing, and an accepted one still commits",
        a.runRoute === null && a.planIntent === null && /^GO-TO REFUSED: not connected/.test(w.banner())
        && ok.after().runRoute && ok.after().planIntent.kind === "goto",
        "refused -> " + (a.runRoute ? "ROUTE DRAWN" : "no route") + "; accepted -> "
          + (ok.after().planIntent || {}).kind);
}

// 10. ... and so does a drawn Transit.
{
  const w = world({ reply: "refuse", why: "not connected" });
  await w.doTransit();
  const a = w.after();
  const ok = world({});
  await ok.doTransit();
  check("10. a REFUSED Transit draws nothing, and an accepted one still commits",
        a.runRoute === null && a.planIntent === null
        && /^TRANSIT REFUSED: not connected/.test(w.banner())
        && ok.after().runRoute && ok.after().planIntent.kind === "transit",
        "refused -> " + (a.runRoute ? "ROUTE DRAWN" : "no route") + "; accepted -> "
          + (ok.after().planIntent || {}).kind);
}

// 10b. THE DISC A PLANNED HOLD SHIPS WITH COUNTS THE CONTACTS (2026-09-29). Go-To, RTH and a drawn Transit took
// `hold_clear_m` from the PLAN, which was measured against the charted model alone (plans saw no contact then; since
// 2026-10-07 they count the vessels not under way in the plan's read, and never one under way), so a
// ship moored by the hold point sat inside the water the vessel drives a straight chord back through. Each now ships
// the SMALLER of the plan's disc and the one counting the contacts round the hold point (holdClearWithContacts), and
// writes it back onto the plan, so the Intent card's "clear water round it" and the command are one number. A wider
// contact-aware disc never widens it (one model cannot produce one; this is the guard against a second), and with no
// model at all the plan's own disc ships, as before.
{
  const sent = async (fn, at) => {
    const w = world({ holdClearAt: at });
    await w[fn](fn === "doGoTo" ? { lat: 43.01, lon: -70.49 } : fn === "doRTH" ? {} : undefined);
    const i = w.out.posts.findIndex((p) => /\/api\/cmd\/(goto|rth|transit)$/.test(p));
    return { disc: i >= 0 && w.out.bodies[i] ? w.out.bodies[i].hold_clear_m : undefined, plan: w.W.plan.holdClear };
  };
  const rows = [];
  for (const fn of ["doGoTo", "doRTH", "doTransit"])
    rows.push([fn, await sent(fn, () => 7), await sent(fn, () => 30), await sent(fn, () => null)]);
  check("10b. Go-To, RTH and a drawn Transit each ship the SMALLER of the plan's disc and the one counting the contacts, "
        + "and the plan carries the same number - never wider, and the plan's own where there is no model",
        rows.every(([, near, wide, none]) => near.disc === 7 && near.plan === 7 && wide.disc === 12 && none.disc === 12),
        rows.map(([fn, n, w, z]) => fn + ": a contact near -> " + n.disc + " (plan " + n.plan + "), a wider disc -> "
                                    + w.disc + ", no model -> " + z.disc).join("; "));
}

// 11. ⚠ AND THE BLOCKED-TRANSIT HIGHLIGHT SURVIVED THE FIX. This is the check that exists
// because the FIRST version of this repair would have broken it, and an adversarial review
// caught it before it was written. doTransit drew the route ABOVE the post, and the
// unroutable branch RETURNS above the post - so "gate the draw on the answer" would have
// deleted the drawing that branch's own banner promises: it says the blocked legs are
// "highlighted", and the highlight is drawn from `runUnsafe` and from nothing else. The draw
// was duplicated into that branch rather than moved below the post. Nothing tested this
// branch at all until now.
{
  const blocked = { route: [{ lat: 43.0, lon: -70.5 }, { lat: 43.01, lon: -70.49 }],
                    holdClear: 12, routed: false, heldOff: null, degraded: false,
                    unroutable: [[{ lat: 43.0, lon: -70.5 }, { lat: 43.01, lon: -70.49 }]] };
  const w = world({ reply: "refuse", plan: blocked });   // the post must never happen at all
  await w.doTransit();
  const a = w.after();
  check("11. a transit with NO clear detour still highlights its blocked legs - and is never "
        + "posted",
        a.runRoute && a.runRoute.length === 2 && a.planIntent && a.planIntent.kind === "transit"
        && w.out.violations === 1 && w.out.posts.length === 0
        && /NO clear detour \(highlighted\)/.test(w.banner()),
        w.out.posts.length + " post(s); runRoute " + (a.runRoute ? a.runRoute.length : 0)
          + " wpts and violations set " + w.out.violations
          + " time(s), which is what the word \"highlighted\" in its banner points at");
}

console.log("\n-- 12-14: the three fields are load-bearing, so each is pinned --");

// 12-14. Each field is deletable in one keystroke and each deletion is a different live
// defect. The behavioral checks above cover them in combination; these say which field.
{
  const c = grab("cmd");
  check("12. cmd() marks a console refusal as REFUSED - the only answer that is a fact about "
        + "the vessel",
        /return \{\.\.\.j, ok:false, error:err, sent:true, refused:true\};/.test(c),
        "without it a witnessed refusal is indistinguishable from a dropped reply, and the "
          + "end-of-plan promise can never be retracted");
  check("13. ... marks the view-only short-circuit as NOT SENT",
        /return \{ok:false, error:why, sent:false, refused:false\};/.test(c),
        "without it a tab that commanded nothing asserts that the boat is holding");
  check("14. ... and bounds the fetch it now has callers waiting on",
        /const ac = \(typeof AbortController !== "undefined"\)/.test(c)
        && /signal: ac \? ac\.signal : undefined/.test(c)
        && /clearTimeout\(killer\)/.test(c),
        "an unbounded POST behind an await is the failure this page already fixed once in "
          + "refreshNogo - and it takes the operator's RTH with it");
}

console.log("\n-- 15-18: an unreadable answer is an answer, and there is ONE test for it --");

// 15. A 2xx THE CONSOLE COULD NOT READ. cmd() maps an unparseable body to {} so it does not
// throw - and a bare {} has neither `ok` nor `error`, which made it the one answer that
// satisfied BOTH of the failure-shaped tests this page used to carry. It was filed in the
// action history as a command TAKEN and the operator was told nothing at all.
{
  const w = world({ reply: "junk" });
  const r = await w.cmd("/api/cmd/rth", {});
  const taken = w.out.recorded.filter((x) => x[0] === "cmd").length;
  check("15. a 2xx whose body will not parse comes back as NOT ACKNOWLEDGED, not as a bare {}",
        r && r.ok === false && r.sent === true && r.refused === false && !!r.error
        && taken === 0 && w.out.notes.length === 1,
        "cmd() returned " + JSON.stringify(r).slice(0, 96) + "; history rows filed as taken: "
          + taken + "; operator told " + w.out.notes.length + " time(s). As a bare {} this was "
          + "a silent success at every call site on the page");
}

// 15b. ⚠ AND THE SAME ARM CATCHES THE BOUND FIRING LATE, which is the half the 15 s timeout
// added on 2026-09-22 did NOT cover and is the reason this check exists. When the console
// answers with headers and then stalls mid-body, the AbortError is raised by `r.json()` -
// inside cmd()'s try and behind its catch - so the abort never reached the catch arm that
// reports it. Measured on the shipped page at 15005 ms: {} returned, "cmd | Return home"
// written to the history as taken, and not one word to the operator.
//
// ⚠ THIS WAITS THE REAL BOUND, a second time, which is what takes this suite to ~30 s. A
// bound whose own failure mode is tested with a mocked clock is not tested.
{
  const w = world({ reply: "hangBody" });
  const bound = +(/const CMD_TIMEOUT_MS = (\d+);/.exec(H) || [])[1];
  const t0 = Date.now();
  const r = await w.cmd("/api/cmd/rth", {});
  const waited = Date.now() - t0;
  const taken = w.out.recorded.filter((x) => x[0] === "cmd").length;
  check("15b. ... and so does a console that answers, then stalls mid-body - the bound's own "
        + "timeout is reportable",
        r && r.ok === false && r.sent === true && r.refused === false
        && taken === 0 && w.out.notes.length === 1
        && waited >= bound - 500 && waited < bound + 5000,
        "returned after " + waited + " ms against a bound of " + bound + " ms as "
          + JSON.stringify(r && r.error) + "; filed as taken: " + taken
          + ". Before this arm the same stall returned {} and wrote a 'cmd' row");
}

// 16. AND A SUCCESS IS STILL A SUCCESS. 15/15b would both pass against a cmd() that called
// every answer unreadable, which would refuse every command on the page.
{
  const w = world({});
  const r = await w.cmd("/api/cmd/rth", {});
  check("16. ... while a readable 200 is untouched: it is still the server's own body",
        r && r.ok === true && r.state && r.state.behavior === "rth"
        && w.out.recorded.filter((x) => x[0] === "cmd").length === 1,
        "cmd() returned the console's body with ok " + (r && r.ok)
          + " and filed one 'cmd' row, as it always did");
}

// 17. ONE SPELLING, counted in the page's own source. The page carried FOUR textual forms of
// this single question and two of them were wrong on the answer 15 produces. The count is
// the check: a new call site that invents a fifth is what this is here to catch, and it is
// exactly how the two wrong ones arrived - a new site copies whichever neighbor it can see.
{
  // ⚠ COMMENTS ARE NOT CODE, and this check first went red on its own explanation of
  // itself - and on a note at :3268 describing the very bug it guards. Line comments are
  // stripped before matching. A spelling buried in a TRAILING comment on a line of real
  // code would still be missed; that is the accepted limit and it cannot hide a live call
  // site, because a live call site is code.
  const CODE = H.split("\n").map((l) => (/^\s*\/\//.test(l) ? "" : l)).join("\n");
  const wrong = [
    [/\.ok === false/g, "r.ok === false"],
    [/\.ok !== false/g, "r.ok !== false"],
    [/if\(\s*\w+ && \w+\.error\s*\)/g, "if(r && r.error)"],
    [/if\(!\w+ \|\| !\w+\.ok\)/g, "if(!r || !r.ok)"],
    [/if\(!\(\w+ && \w+\.ok\)\)/g, "if(!(r && r.ok))"],
    // ⚠ THE NEGATED FORMS TOO. A mutation replacing took(r) with `!(r && r.error)` slipped
    // through the list above - every pattern there anchored on `if(` followed directly by the
    // identifier, so `if(!(` was invisible. It is the same wrong question in one more
    // costume. Only the NEGATED form is listed: `(r && r.error)` without a `!` is a read
    // of the reason for a message, which is legitimate and appears ten times.
    [/!\(\w+ && \w+\.error\)/g, "!(r && r.error)"],
  ];
  const found = [];
  for (const [re, name] of wrong) {
    const n = (CODE.match(re) || []).length;
    if (n) found.push(name + " x" + n);
  }
  const tookCalls = (CODE.match(/took\(/g) || []).length;
  check("17. the page asks \"did the command land?\" exactly one way, and it is the named one",
        found.length === 0 && tookCalls >= 14
        && /function took\(r\)\{ return !!\(r && r\.ok\); \}/.test(CODE),
        found.length ? "a hand-written spelling is back in CODE: " + found.join(", ")
                     : tookCalls + " call sites, all through took(). The two forms this "
                       + "replaced both read an unreadable 2xx as a command taken");
}

// 18. THE WORDING IS BOUND TO THE ANSWER, not to the failure. notTookSay is the one place
// that turns cmd()'s three answers into a sentence, and the distinction it carries is the
// one a plain "refused" destroys: a console that got no reply has established nothing, and
// a tab that never posted has established less than nothing.
{
  const lost = { ok: false, error: "network error", sent: true, refused: false };
  const refused = { ok: false, error: "ARM before commanding the boat", sent: true, refused: true };
  const viewOnly = { ok: false, error: "this tab is VIEW ONLY", sent: false, refused: false };
  const W = world({});
  check("18. a REFUSAL, a LOST reply and a tab that never asked produce three different "
        + "sentences - and the third is no sentence at all",
        /^RTH REFUSED: ARM before/.test(W.notTookSay(refused, "RTH"))
        && /^RTH NOT ACKNOWLEDGED/.test(W.notTookSay(lost, "RTH"))
        && /cannot tell whether she received it/.test(W.notTookSay(lost, "RTH"))
        && W.notTookSay(viewOnly, "RTH") === null,
        "refused -> " + JSON.stringify((W.notTookSay(refused, "RTH") || "").slice(0, 34))
          + "; lost -> " + JSON.stringify((W.notTookSay(lost, "RTH") || "").slice(0, 34))
          + "; view-only -> " + JSON.stringify(W.notTookSay(viewOnly, "RTH")));
}

// 19. ⚠ THE ORDER OF cmd()'s TWO FAILURE ARMS IS LOAD-BEARING, and nothing held it: a
// mutation that tests `unreadable` BEFORE the status survived the whole sweep. A refusal
// whose BODY is also unreadable - a proxy answering 409 with an HTML page, the console cut
// off mid-reason - is still a refusal, and the status is what says so. Read the other way
// round it becomes "not acknowledged", which is not a cosmetic difference: `refused` is the
// only answer allowed to retract the end-of-plan return, so the promise would stand for a
// boat the console had just been told to leave where she is.
//
// cmd() synthesizes the reason from the status when the body cannot supply one, which is
// why this stays a refusal WITH something to say rather than a refusal with an empty mouth.
{
  const w = world({ reply: "refuseJunk" });
  const r = await w.cmd("/api/cmd/rth", {});
  const wc = world({ reply: "refuseJunk" });
  await wc.doRTH({ chained: true });
  check("19. a REFUSAL whose body will not parse is still a REFUSAL, and still retracts the "
        + "end-of-plan promise",
        r && r.ok === false && r.refused === true && r.sent === true
        && /409/.test(r.error || "") && wc.after().rthChainFailed === true,
        "409 + unreadable body -> refused " + (r && r.refused) + ", reason "
          + JSON.stringify(r && r.error) + "; chained RTH retracted "
          + wc.after().rthChainFailed + ". Testing `unreadable` first turns this into a "
          + "not-acknowledged and the promise stands");
}

console.log("\n-- 20-23: SHAPE B - nothing is thrown away before the reply --");

// 20-21. THE OPPOSITE REPAIR TO THE GUARD RUNGS', for the opposite shape. These handlers
// nulled the drawn route and the Intent card and THEN posted, so a console answering "not
// connected" or "ARM before commanding the boat" left the operator with a blank chart while
// the boat flew on. Nothing puts it back: `runRoute` is written only by the commanded
// motions and cleared only here, and /api/state carries no route at all.
//
// ⚠ AND IT IS WORSE THAN A BLANK CHART. renderIntent falls back to mission.waypoints when
// runRoute is null and prints "route not held by this page — the vessel is flying one this
// page did not upload" seconds after this page uploaded it. (That readout is its own filed
// defect; this check is about not reaching it.)
//
// The file already held the rule, in doSpawn's own words: "NOTHING IS THROWN AWAY BEFORE THE
// REPLY. This block used to run FIRST, so a spawn the server REFUSED still cost the operator
// their trail and their drawn route."
// ⚠ THE FIXTURE IS SEEDED, AND THAT IS NOT A DETAIL. This check first asserted
// `a.runRoute === null` for the REFUSED case - the literal opposite of its own headline -
// and passed, because the world starts runRoute at null and nothing ever set it. "Left
// alone" and "never there" are the same observation until you put something there. Caught
// by an adversarial pass, which also showed the partial revert it let through: move the
// three route clears back above the post and leave only guardHeld past the gate, and all
// 59 suites stayed green.
const ROUTE = [{lat: 43.0, lon: -70.5}, {lat: 43.01, lon: -70.49}];
{
  const no = world({ reply: "refuse", why: "not connected" });
  no.seed(ROUTE, {kind: "survey"});
  await no.bHold();
  const a = no.bar();
  const ok = world({});
  ok.seed(ROUTE, {kind: "survey"});
  await ok.bHold();
  const b = ok.bar();
  check("20. a REFUSED Hold leaves the plan ON THE CHART - she is still flying it - and an "
        + "accepted one still clears it",
        a.runRoute === ROUTE && a.planIntent !== null && a.runUnsafe.length === 1
        && a.guardHeld !== null && /^HOLD REFUSED: not connected/.test(no.banner())
        && b.runRoute === null && b.planIntent === null && b.runUnsafe.length === 0
        && b.guardHeld === null,
        "refused -> route " + (a.runRoute ? "kept" : "WIPED") + ", intent "
          + (a.planIntent ? "kept" : "WIPED") + ", guardHeld "
          + (a.guardHeld ? "kept" : "WIPED") + ", banner "
          + JSON.stringify(no.banner().slice(0, 52)) + "; accepted -> guardHeld "
          + (b.guardHeld ? "STILL SET" : "cleared") + ". The offer belongs to the hold that "
          + "was taken, and a Hold the vessel refused did not take one");
}

// 21. STOP, and `escapeThrottle` is the one that matters. A refused Stop during an
// in-extremis escape must NOT release the governor's gag: the escape is still running, and
// handing the throttle back to the role speed mid-escape is the opposite of what that rung
// commanded. Every other release of it says so out loud (setRoleSpeed flashes "Speed
// released — the escape's high-speed hold is over"); this one would have been silent.
{
  const no = world({ reply: "refuse", why: "not connected" });
  no.seed(ROUTE, {kind: "survey"});
  await no.bStop();
  const a = no.bar();
  const ok = world({});
  ok.seed(ROUTE, {kind: "survey"});
  await ok.bStop();
  const b = ok.bar();
  check("21. a REFUSED Stop keeps the plan, the escape's high-speed hold and the pause mark; "
        + "an accepted one drops all of them",
        a.runRoute === ROUTE && a.planIntent !== null
        && a.escapeThrottle === true && a.pauseMark !== null && a.resumeSlow === true
        && a.commandedSpeed === "low"
        && b.runRoute === null && b.planIntent === null
        && /SHE IS STILL RUNNING/.test(no.banner())
        && b.escapeThrottle === false && b.pauseMark === null && b.resumeSlow === false
        && b.commandedSpeed === null,
        "refused -> route " + (a.runRoute ? "kept" : "WIPED")
          + ", escapeThrottle " + a.escapeThrottle + ", pauseMark "
          + (a.pauseMark ? "kept" : "WIPED") + ", commanded "
          + JSON.stringify(a.commandedSpeed) + "; accepted -> escapeThrottle "
          + b.escapeThrottle + ", pauseMark " + (b.pauseMark ? "STILL SET" : "cleared"));
}

// 22. ⚠⚠ AND #b_estop IS EXEMPT, WHICH IS THE ONE TO GET RIGHT. Engine.set_estop latches on
// the CONSOLE whatever the link did - it sets estop, disarms, sets run "idle", pushes the
// state, and only THEN re-raises the link's refusal (review #27, in its own words: "a latch
// holds on the console whatever the link did ... and says the vessel did not take it"). So a
// 409 on a LATCH is precisely the case where the console HAS latched: the drawn plan is not
// this console's any more, and keeping it on screen would be the false picture.
//
// This is a SOURCE check on purpose: the handler asks guiConfirm and reads S, so driving it
// would test the stubs. What it pins is that the clear is NOT behind a took() gate - i.e.
// that a later tidy-up folding it into the uniform rule is caught.
// ⚠⚠ THE EXEMPTION ASKS THE ANSWER NOW, AND THAT CORRECTION CAME FROM BEING REFUTED. The
// argument for it - the console latches a command E-STOP whatever the vessel does - holds
// for a refusal the console ANSWERED, and a 409 raised after the latch carries
// `state.estop` true in its body. It does NOT hold for a VIEW-ONLY tab, whose press never
// reached the console, nor for a reply that was lost: both of those used to wipe this tab's
// chart for a console that had latched nothing. Driven all four ways rather than pinned by
// source text, because a source check could not tell those cases apart.
//
// ⚠⚠ AND ONE OF THOSE FOUR CASES TURNED OUT NOT TO EXIST, WHICH IS WHY IT IS STILL DRIVEN.
// The refutation that produced this check assumed a VIEW-ONLY tab's E-STOP is refused inside
// cmd() and so latches nothing. It is not: `/api/cmd/estop` is in SUPERVISOR_ANY
// (asv.html:9800, "never gated, in either direction") along with stop and pause, because a
// control that REDUCES risk is live in every tab. So that press really is sent, really does
// latch, and really should clear - and this check says so, rather than excluding the case.
// The genuinely unreachable-for-estop answer is `sent:false`; the reachable failure is a
// LOST reply, and that one must not clear.
{
  const latched = { ok: false, status: 409, error: "the vessel did not take the command",
                    sent: true, refused: true, state: { estop: true } };
  const runs = {};
  for (const [name, opts] of [["accepted", {}],
                              ["latched-409", { reply: "custom", body: latched }],
                              ["view-only", { viewOnly: true }],   // still SENT: stop-class
                              ["lost", { reply: "throw" }]]) {
    const w = world(opts);
    w.seed(ROUTE, { kind: "survey" });
    w.W.S.estop = false;
    await w.bEstop();
    runs[name] = w.bar();
  }
  check("22. #b_estop clears on a latch the console CONFIRMS - including a 409 that latched, "
        + "and from a view-only tab, because the stop class is live in every one - but NOT on "
        + "a reply that never arrived",
        runs.accepted.runRoute === null && runs["latched-409"].runRoute === null
        && runs["view-only"].runRoute === null && runs.lost.runRoute === ROUTE,
        "accepted -> " + (runs.accepted.runRoute ? "KEPT" : "cleared")
          + "; 409 carrying state.estop -> " + (runs["latched-409"].runRoute ? "KEPT" : "cleared")
          + "; view-only -> " + (runs["view-only"].runRoute ? "KEPT" : "cleared")
          + " (SUPERVISOR_ANY: that press IS sent)"
          + "; lost reply -> " + (runs.lost.runRoute ? "kept" : "WIPED")
          + ". Only the last is a console that may have latched nothing");
}

// Strip comments before matching source: this repo has twice had a source check match the
// COMMENT that records the very thing it was looking for.
function codeOnlyH(){ return H.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " "); }
// 23. THE EMPTY-PLAN UPLOAD. Its clear is now nearly unreachable, because the console refuses
// an empty plan in words - and that is the point rather than dead code: this branch is
// reachable only while mission.waypoints is empty, which a Go-To or RTH does not fill, so
// `runRoute` may hold the motion she is still flying. The acceptance half is what stops a
// later reader deleting the gate.
{
  const src = grab("doUpload");
  check("23. the empty-plan upload clears only past the gate, and says why the clear is not "
        + "dead code",
        /if\(planGen === was\.gen && runRoute === was\.route\)\s*giveUpRoute\("this page uploaded an empty plan"\)/
             .test(src)
        && /const say = notTookSay\(r, "UPLOAD"\)/.test(src)
        && /may hold the Go-To or/.test(src)
        && /function giveUpRoute\(why\)\{\s*runRoute = null; planIntent = null; runUnsafe = \[\];/
             .test(codeOnlyH()),
        "a refusal here must not wipe a commanded motion that is still under way, and the "
          + "reason is recorded beside it. ⚠ It goes through giveUpRoute now, which also "
          + "clears runUnsafe - this was the only one of the seven give-up sites that did "
          + "not, so the red no-clear-detour legs of an abandoned route stayed drawn over a "
          + "chart with no route on it. A behavior change riding inside a rename, said out loud");
}


// 24. ⚠ A WANT FOR A COMMAND THIS TAB NEVER SENT IS NOT A WANT. `commandSpeed` set
// `speedWant` BEFORE posting, and in a view-only tab cmd() refuses before any fetch - so the
// want stood, `speedReconcile` watched the vessel disagree with it for ever, re-sent on every
// window (each refused here too) and then raised "THE VESSEL IS NOT TAKING THE SPEED
// COMMAND", blaming the boat for an instruction that never left the browser. That is one of
// the open MEDIUM findings, and it is also the mechanism that was silently REPLACING the
// in-extremis banner, because banners are sticky and last-write-wins.
//
// ⚠⚠ THE PAIR IS THE WHOLE CHECK. Clearing on every failure would undo the re-send this
// mechanism exists for - a REFUSAL and a LOST reply must both KEEP the want, because the
// vessel may yet take it and the reconcile loop is what makes that happen.
{
  const view = world({ viewOnly: true });
  await view.commandSpeed("low");
  const no = world({ reply: "refuse", why: "not connected" });
  await no.commandSpeed("low");
  const lost = world({ reply: "throw" });
  await lost.commandSpeed("low");
  const ok = world({});
  await ok.commandSpeed("low");
  check("24. a view-only tab leaves NO speed want behind - and a refusal or a lost reply "
        + "still leaves one, because that is what the re-send is for",
        view.want() === null && view.out.posts.length === 0
        && no.want() !== null && lost.want() !== null && ok.want() !== null,
        "view-only -> want " + (view.want() ? "STILL SET" : "null") + " after "
          + view.out.posts.length + " post(s); refused -> "
          + (no.want() ? "kept" : "WIPED") + "; lost -> " + (lost.want() ? "kept" : "WIPED")
          + "; accepted -> " + (ok.want() ? "kept" : "WIPED"));
}

// 25. #b_start was the one of THREE start sites that dropped its reply (resumeRun and
// resumeHeldSurvey have always read theirs), so a refused Start was a button press that
// looked like a departure - the confirm dialog answered, the run state unchanged, and
// nothing said so.
{
  const no = world({ reply: "refuse", why: "upload a run plan first" });
  no.W.S.run = "idle";
  await no.bStart();
  const ok = world({});
  ok.W.S.run = "idle";
  await ok.bStart();
  // ⚠ AND THE LOST REPLY MUST NOT SAY "has NOT begun". Glued on unconditionally that
  // suffix contradicted the sentence it was attached to - "it may or may not have been
  // carried out ... the survey has NOT begun" - and asserted the one thing the console had
  // just said it could not know, in the unsafe direction.
  const lost = world({ reply: "throw" });
  lost.W.S.run = "idle";
  await lost.bStart();
  check("25. a REFUSED Start says the survey has not begun - and a LOST reply says to check "
        + "the run state instead of asserting it",
        /^START REFUSED: upload a run plan first/.test(no.banner())
        && /has NOT begun/.test(no.banner()) && ok.banner() === ""
        && /^START NOT ACKNOWLEDGED/.test(lost.banner())
        && !/has NOT begun/.test(lost.banner())
        && /check the run state/.test(lost.banner()),
        "refused -> " + JSON.stringify(no.banner().slice(0, 56))
          + "; lost -> " + JSON.stringify(lost.banner().slice(-46))
          + "; accepted -> " + JSON.stringify(ok.banner()));
}


// 26. ⚠ THE THIRD ANSWER, ON BOTH GATES. Checks 20 and 21 drove only a refusal and a
// success, and this suite's own header says why that is not enough - "THE ANSWER HAS THREE
// STATES AND THIS SUITE EXISTS TO KEEP THEM APART". Narrowing either gate from took() to
// `r.refused` survived ten suites: a LOST or timed-out Stop would then wipe the route, the
// Intent card, the pause mark AND the escape's high-speed hold, on a reply that says nothing
// about whether she stopped.
{
  const h = world({ reply: "throw" });
  h.seed(ROUTE, { kind: "survey" });
  await h.bHold();
  const s = world({ reply: "throw" });
  s.seed(ROUTE, { kind: "survey" });
  await s.bStop();
  check("26. a LOST reply is not a refusal, and neither gate opens for it",
        h.bar().runRoute === ROUTE && h.bar().guardHeld !== null
        && s.bar().runRoute === ROUTE && s.bar().escapeThrottle === true
        && s.bar().pauseMark !== null
        && /^HOLD NOT ACKNOWLEDGED/.test(h.banner()) && /^STOP NOT ACKNOWLEDGED/.test(s.banner())
        && !/SHE IS STILL RUNNING/.test(s.banner()),
        "Hold lost -> route " + (h.bar().runRoute ? "kept" : "WIPED")
          + "; Stop lost -> route " + (s.bar().runRoute ? "kept" : "WIPED")
          + ", escapeThrottle " + s.bar().escapeThrottle
          + "; and neither says SHE IS STILL RUNNING, which the console cannot know");
}

// 27. ⚠⚠ AND THE CLEAR MAY NOT OVERTAKE A COMMAND GIVEN DURING ITS OWN ROUND TRIP. Past the
// reply is the right side of the post, but it is also a WINDOW: the clearance guard runs at
// 4 Hz throughout it and its rungs write these very fields. An accepted Stop clearing them
// unconditionally would erase an escape the guard commanded while the Stop was in flight -
// `escapeThrottle` included, which is the same release this commit refuses to make on a
// REFUSED Stop. Found by an adversarial pass, not by a check, and it was BLOCKING.
{
  const w = world({ slowReply: true });
  w.seed(ROUTE, { kind: "survey" });
  // ⚠ NOT ESCAPING WHEN THE BUTTON IS PRESSED. If it were already set, "left alone"
  // and "cleared then re-set" would look identical and the check could not tell them
  // apart - the same vacuity that made checks 20/21 pass before they were seeded.
  w.setThrottle(false);
  const inFlight = w.bStop();                   // the guard fires inside this window
  await inFlight;                               // (the fetch stub does it at +5 ms)
  const a = w.bar();
  check("27. an ACCEPTED Stop clears only what it found - state written during its own round "
        + "trip belongs to the command that wrote it",
        a.escapeThrottle === true && a.runRoute === null,
        "the guard set escapeThrottle during the window and it SURVIVED the accepted Stop ("
          + a.escapeThrottle + "), while the route this press did find was cleared ("
          + (a.runRoute === null ? "yes" : "NO") + "). Cleared unconditionally, an accepted "
          + "Stop un-gags the governor in the middle of an escape");
}

// 28. A REFUSED START PUTS THE FRESH-RUN CLEARS BACK. These are the one set on this bar that
// runs IN FRONT of its post, and that is deliberate: Engine.start pushes the new run's state
// inside its own lock, so the telemetry frame can reach this page before the reply and
// onState judges it with clearanceGuard() and speedGovernor(). Cleared past the gate, that
// frame would be read against the PREVIOUS run's holds. The safety therefore comes from
// putting them back, not from delaying them.
{
  const no = world({ reply: "refuse", why: "upload a run plan first" });
  no.W.S.run = "idle";
  await no.bStart();
  const a = no.bar();
  const ok = world({});
  ok.W.S.run = "idle";
  await ok.bStart();
  const b = ok.bar();
  check("28. a REFUSED Start restores the holds it cleared in front of the post; an accepted "
        + "one leaves them cleared",
        a.escapeThrottle === true && a.pauseMark !== null && a.resumeSlow === true
        && b.escapeThrottle === false && b.pauseMark === null,
        "refused -> escapeThrottle " + a.escapeThrottle + ", pauseMark "
          + (a.pauseMark ? "restored" : "STILL WIPED") + "; accepted -> escapeThrottle "
          + b.escapeThrottle + ". Releasing two safety holds on a press that did nothing is "
          + "the fault this commit exists to remove");
}

// 29. ⚠ AND THE RE-SEND GOES THROUGH THE SAME DOOR. The want-dropping rule was first written
// on commandSpeed alone, and speedReconcile re-sends with its own call - so a tab that WAS
// supervising, commanded a speed, and then lost the post to a TAKE OVER kept re-sending and
// kept blaming the vessel. Both senders go through sendSpeed now; this drives the re-send.
{
  const w = world({});
  await w.commandSpeed("low");
  const before = w.want();
  w.setViewOnly(true);                       // another window pressed TAKE OVER
  await w.sendSpeed("low");                  // what speedReconcile does on its next window
  check("29. a tab that loses the post mid-reconcile drops the want rather than re-sending "
        + "for ever and blaming the vessel",
        before !== null && w.want() === null,
        "want after the first send: " + (before ? "set" : "null")
          + "; after the post was taken away: " + (w.want() ? "STILL SET" : "null")
          + ". Left set, speedReconcile re-sends on every window and then raises \"THE VESSEL "
          + "IS NOT TAKING THE SPEED COMMAND\" in a tab that sent nothing");
}


// 30-31. ⚠⚠ THE DRAWN PICTURE IS ONE THING, AND THE FIRST CUT GUARDED ITS FIELDS SEPARATELY.
// The clearance guard's DEVIATION rung REPLACES `runRoute` with a new array while MUTATING
// the same `planIntent` object in place - so per-field identity comparisons disagreed with
// each other during the round trip, and an accepted Hold left the track drawn with its
// reasoning nulled. That is the same false picture this whole seam is about, in the other
// direction, and it was BLOCKING.
//
// ⚠ BOTH HORNS ARE DRIVEN, because the obvious repair has the other one: key the picture on
// the route's identity and an AMENDED plan is never cleared at all - when an amendment is
// the SAME plan and an accepted Hold must still clear it. The generation is bumped inside
// setPlanIntent, which is called at every site that installs a new commanded route and at
// neither that amends one.
{
  const w = world({ slowReply: true });
  w.seed(ROUTE, { kind: "survey" });
  const inFlight = w.bHold();
  await Promise.resolve();
  w.amend();                                   // the guard deviates mid-round-trip
  await inFlight;
  const a = w.bar();
  // ⚠ AND THE SAME FOR STOP, which carries the identical mechanism: driving only one of
  // the pair left "b_stop's picture cleared unconditionally" alive through ten suites.
  const s = world({ slowReply: true });
  s.seed(ROUTE, { kind: "survey" });
  const sFlight = s.bStop();
  await Promise.resolve();
  s.amend();
  await sFlight;
  const sa = s.bar();
  check("30. an AMENDMENT during the round trip is the SAME plan, so an accepted Hold or Stop "
        + "still clears the whole picture",
        a.runRoute === null && a.planIntent === null && a.runUnsafe.length === 0
        && sa.runRoute === null && sa.planIntent === null,
        "route " + (a.runRoute ? "STILL DRAWN" : "cleared") + ", intent "
          + (a.planIntent ? "STILL THERE" : "cleared")
          + ". Guarded field-by-field, the route looked changed and the reasoning looked "
          + "untouched - so the track stayed drawn with its explanation nulled");
}
{
  const w = world({ slowReply: true });
  w.seed(ROUTE, { kind: "survey" });
  const inFlight = w.bHold();
  await Promise.resolve();
  w.newMotion();                               // a NEW commanded motion mid-round-trip
  await inFlight;
  const a = w.bar();
  const s = world({ slowReply: true });
  s.seed(ROUTE, { kind: "survey" });
  const sFlight = s.bStop();
  await Promise.resolve();
  s.newMotion();
  await sFlight;
  const sa = s.bar();
  check("31. ... but a NEW commanded motion during it is a new picture, and the Hold or Stop "
        + "that did not find it may not throw it away",
        a.runRoute !== null && a.runRoute[0].lat === 9 && a.planIntent !== null
        && sa.runRoute !== null && sa.runRoute[0].lat === 9,
        "the later motion's route " + (a.runRoute ? "survived" : "WAS WIPED")
          + " and its reasoning " + (a.planIntent ? "survived" : "WAS WIPED")
          + ". Cleared unconditionally, an accepted Hold erases the plan a command gave "
          + "while it was in flight");
}

// 32. THE SAME RULE ON THE RESTORE, which is where it was missing. #b_start's failure path
// put five fields back with no test at all - and the guard writes two of them during that
// round trip. Restoring `escapeThrottle` unconditionally UN-GAGS THE GOVERNOR IN THE MIDDLE
// OF AN ESCAPE, which is the fault check 27 calls blocking on the sibling handler, mirrored.
{
  const w = world({ reply: "refuse", why: "upload a run plan first" });
  w.W.S.run = "idle";
  // ⚠ NOT ESCAPING WHEN THE BUTTON IS PRESSED, or the mutation is invisible: the world seeds
  // escapeThrottle TRUE, so an unconditional restore would write TRUE back and the check
  // would pass on the defect. A seed that happens to equal what the mutation writes is the
  // same vacuity as asserting a fixture's own default - it cost this suite two survivors.
  w.setThrottle(false);
  const inFlight = w.bStart();
  await Promise.resolve();
  w.setThrottle(true);                         // the helm rung takes her, mid-round-trip
  w.setWant({ key: "high" });                  // ...and commands the escape's speed
  await inFlight;
  const a = w.bar();
  // ⚠⚠ AND THE OTHER HALF, because the first one ALONE is vacuous: this check writes
  // speedWant DURING the window and then asserts it, so deleting the restore leaves the
  // value the check itself put there. A second world where nothing touches speedWant in
  // flight is what makes the restore observable at all. Third time this shape has bitten
  // in one session: ask what the value WAS before the code ran.
  const q = world({ reply: "refuse", why: "upload a run plan first" });
  q.W.S.run = "idle";
  q.setThrottle(false);
  q.setWant({ key: "survey" });                // the operator's own want, before the press
  await q.bStart();                            // nothing writes it during this one
  const qa = q.bar();
  check("32. a refused Start restores only what it still owns - an escape commanded during "
        + "its round trip keeps the governor stood down, and an untouched want comes back",
        a.escapeThrottle === true && a.speedWant !== null && a.speedWant.key === "high"
        && qa.speedWant !== null && qa.speedWant.key === "survey",
        "escapeThrottle after the refused Start: " + a.escapeThrottle
          + ", the escape's want " + JSON.stringify(a.speedWant && a.speedWant.key)
          + "; an UNTOUCHED want came back as "
          + JSON.stringify(qa.speedWant && qa.speedWant.key)
          + ". Restored unconditionally they go back to the pre-press values and the governor "
          + "bids the role speed over the rung's HIGH, beside whatever she was steered off");
}


// 33. ⚠ THE RE-SEND PATH, DRIVEN. Check 29 called sendSpeed directly, which tests the door
// rather than that speedReconcile goes through it - and routing the re-send back around it
// restored the exact half-fix the page's own comment calls the reachable case ("a tab can
// lose the post BETWEEN them ... because TAKE OVER exists"). All 56 suites stayed green on
// that revert.
{
  const w = world({});
  await w.commandSpeed("low");
  w.setViewOnly(true);                         // another window pressed TAKE OVER
  w.ageWant(999999);                           // the re-send window has come round
  w.reconcile({ armed: true, estop: false, run: "running" }, { speed_key: "survey" });
  await Promise.resolve(); await Promise.resolve();
  check("33. speedReconcile's RE-SEND goes through the same door, so a tab that lost the post "
        + "stops re-sending instead of blaming the vessel",
        w.want() === null,
        "want after a reconcile from a tab that no longer holds the post: "
          + (w.want() ? "STILL SET - it re-sends on every window and then raises THE VESSEL "
              + "IS NOT TAKING THE SPEED COMMAND" : "null"));
}

// 34. #b_hold's compare-and-clear had the identical mechanism to #b_stop's and none of its
// coverage: replacing all four guards with unconditional clears survived 56 suites.
{
  const w = world({ slowReply: true });
  w.seed(ROUTE, { kind: "survey" });
  w.setHeld(null);
  const inFlight = w.bHold();
  await Promise.resolve();
  w.setHeld({ route: [1, 2], idx: 3 });        // the guard keeps a survey mid-round-trip
  await inFlight;
  check("34. an accepted Hold leaves a survey record the guard kept during its own round trip",
        w.bar().guardHeld !== null,
        "guardHeld after the accepted Hold: "
          + (w.bar().guardHeld ? "kept" : "WIPED - and the operator's one-click resume with "
              + "it, for a record this press never saw"));
}


// 36. ⚠ THE GENERATION LIVES IN setPlanIntent, AND THIS SUITE MODELS THAT FUNCTION RATHER
// THAN GRABBING IT - it resets five guard-episode variables and would drag the whole guard in
// with it. So the behavioral checks above cannot see the page's own `planGen++` move, and a
// mutation deleting it survived ten suites. Pinned at the source, with the reason recorded:
// it must sit in the ONE function called at every site that installs a new commanded route
// and at neither of the two that amend one.
{
  const spi = grab("setPlanIntent");
  // (since 2026-10-06 each splices at `at`, the index the VESSEL spliced at, read from the reply - spliceAt)
  const amenders = ["runRoute = [...runRoute.slice(0, spliced), ...tail];",
                    "runRoute = [...rr.slice(0, spliced), ...tail];"];
  check("36. the picture's generation is bumped inside setPlanIntent, and the two AMEND sites "
        + "do not call it",
        /^function setPlanIntent\([^)]*\)\{\s*planGen\+\+;/m.test(spi)
        && amenders.every((a) => H.indexOf(a) >= 0)
        && amenders.every((a) => !/setPlanIntent/.test(H.slice(H.indexOf(a), H.indexOf(a) + 400))),
        "planGen++ is setPlanIntent's first statement, and neither amend site calls it within "
          + "400 characters - so an amended plan keeps its generation and is still cleared by "
          + "an accepted Hold, while a newly commanded one is not");
}

// 37. A 409 WHOSE BODY WILL NOT PARSE STILL LATCHED. cmd() builds a non-2xx reply from `j`,
// which is {} when the body could not be read - so `state.estop` is absent exactly when the
// console has latched anyway, and gating on it alone left the plan drawn for a console that
// is idle and disarmed. `refused` survives an unreadable body because it is set from the
// STATUS.
{
  const w = world({ reply: "refuseJunk" });
  w.seed(ROUTE, { kind: "survey" });
  w.W.S.estop = false;
  await w.bEstop();
  check("37. ... and a 409 the console answered still clears, even when its body will not "
        + "parse and carries no state",
        w.bar().runRoute === null,
        "unreadable 409 -> " + (w.bar().runRoute ? "PLAN STILL DRAWN for a console that has "
          + "latched, disarmed and gone idle" : "cleared"));
}

// 38. ⚠ #b_PAUSE IS THE SIXTH SITE OF THE RULE. `markPause()` records WHERE she stopped - the
// mark a Resume backtracks from - and it ran before the console answered. A pause this tab
// was never allowed to send left a mark for a pause that never happened, and the next Resume
// would back up down a line she had not stopped on.
//
// ⚠ KEPT ON A WITNESSED REFUSAL AND ON A LOST REPLY: a 409 means she is still running and the
// operator will press again, and a lost reply may well have paused her. Only `sent === false`
// says nothing happened at all.
{
  // ⚠ THIS CHECK WAS WRITTEN TO PROVE #b_pause WAS A SIXTH SITE AND PROVED THE OPPOSITE,
  // which is why it survives as the record. Driving it showed the view-only mark is
  // ALWAYS left - because `/api/cmd/pause` is in SUPERVISOR_ANY and that press really is
  // sent. The fix was reverted rather than shipped inert; this pins the two facts that
  // make it unnecessary, so the next reader does not re-derive them.
  const view = world({ viewOnly: true });
  view.setMark(null);
  await view.bPause();
  await Promise.resolve(); await Promise.resolve();
  const resume = grab("resumeRun");
  check("38. #b_pause is NOT a site of this rule: its press is in the stop class so it is "
        + "always SENT, and the mark it leaves is read only by a paused run",
        view.out.posts.length === 1 && view.bar().pauseMark !== null
        && /SUPERVISOR_ANY = \[[^\]]*\/api\/cmd\/pause/.test(H)
        && /S && S\.run === "paused"/.test(H),
        "a view-only Pause posted " + view.out.posts.length + " time(s) and left its mark, "
          + "because the stop class is live in every tab; and the mark is consumed only on "
          + "`run === \"paused\"`, which a refused pause does not produce. "
          + (resume ? "resumeRun exists to read it" : ""));
}

// ⚠⚠ 39-41. THE ESCAPE'S CLAIM ON THE THROTTLE ENDS ON A MOTION THE VESSEL TOOK.
// Its life used to be `resumeSlow`'s, deliberately and by analogy - and the analogy is
// backwards, which is the whole defect. `resumeSlow` holds the boat at LOW, so overstaying it
// costs a slow survey; this holds her at HIGH and stands the governor down entirely, so
// overstaying it costs the flagged-corner slow-down and the slow-radius turn rule. Two flags
// with opposite safety polarity cannot have the same lifetime.
//
// ⚠ NOT released on the water reading clear, which is the obvious repair and is worse:
// the rung overwrites `runRoute` with the single escape point, guardTrack projects along
// exactly that, and the ladder reads CLEAR on the next frame BY CONSTRUCTION - clearance_guard
// 15z3 prints `levels helm,helm,clear,clear` with the boat unmoved. The guard's release branch
// nulls `commandedSpeed` on the same line, so releasing there hands the role speed back in the
// middle of the steer.
{
  const ROUTE2 = [{ lat: 43.0, lon: -70.5 }];
  // 39. THE PAIR. An accepted Go-To ends it; a refused one leaves it exactly where it was.
  // ⚠ The refused half CANNOT FAIL ON ITS OWN - `true` is also the value nothing touched
  // (the prelude seeds it true). It is evidence only as the twin of the accepted half, which
  // is identical but for the answer.
  const yes = world({});
  yes.seed(ROUTE2, { kind: "escape" });
  await yes.doGoTo({ lat: 43.05, lon: -70.4 });
  const y = yes.bar();
  const no = world({ reply: "refuse", why: "not connected" });
  no.seed(ROUTE2, { kind: "escape" });
  await no.doGoTo({ lat: 43.05, lon: -70.4 });
  const n = no.bar();
  check("39. an accepted Go-To ends the escape's claim on the throttle and says so; a "
        + "REFUSED one leaves the claim standing, because nothing replaced the escape",
        y.escapeThrottle === false && y.commandedSpeed === null
        && /high-speed hold is over/.test(yes.out.notes.join(" | "))
        && n.escapeThrottle === true
        && !/high-speed hold is over/.test(no.out.notes.join(" | ")),
        "accepted -> claim " + (y.escapeThrottle ? "STILL SET" : "released")
          + ", commanded " + JSON.stringify(y.commandedSpeed)
          + "; refused -> claim " + (n.escapeThrottle ? "kept" : "WRONGLY RELEASED")
          + ". The note is what tells the operator a safety speed has been dropped");

  // 40. ⚠⚠ AND THE RACE THE GENERATION FENCE EXISTS FOR, which nothing else drives. The
  // guard commands at 4 Hz throughout the round trip, so the helm rung can claim the throttle
  // AFTER the operator pressed Go-To and BEFORE the console answered. Releasing then would
  // un-gag the governor in the middle of an escape the operator has not even seen yet.
  const race = world({ slowReply: true, during: "newMotion" });
  race.seed(ROUTE2, { kind: "survey" });
  await race.doGoTo({ lat: 43.05, lon: -70.4 });
  const rc = race.bar();
  check("40. ... and a motion commanded DURING the round trip keeps the throttle: the press "
        + "did not find this claim, so it does not get to end it",
        rc.escapeThrottle === true && race.out.posts.length === 1,
        "an escape claimed mid-flight left the claim " + (rc.escapeThrottle ? "SET" : "released")
          + " after an ACCEPTED Go-To - the generation moved, so the release stood down. "
          + "Compare 39, which is the same world without the mid-flight motion");

  // 41. AND HOLD ENDS IT TOO, with the same fence - a boat the operator has deliberately
  // stopped and station-kept is not escaping, and the rung's own banner promises Hold
  // overrides it. The refused twin is what makes `took()` rigorous here.
  const hy = world({});
  hy.seed(ROUTE2, { kind: "escape" });
  await hy.bHold();
  const hn = world({ reply: "refuse", why: "not connected" });
  hn.seed(ROUTE2, { kind: "escape" });
  await hn.bHold();
  check("41. an accepted Hold ends the claim; a refused Hold leaves her escaping and leaves "
        + "the claim with her",
        hy.bar().escapeThrottle === false && hn.bar().escapeThrottle === true,
        "accepted Hold -> " + (hy.bar().escapeThrottle ? "STILL SET" : "released")
          + "; refused Hold -> " + (hn.bar().escapeThrottle ? "kept" : "WRONGLY RELEASED"));
}

// 42. ⚠ AND THE CLAIM HAS AN OPERATOR-VISIBLE SURFACE AT ALL. `escapeThrottle` is read in
// exactly one place in the page and was rendered NOWHERE - so the Mission card's speed row,
// which flags a disagreement between what the vessel is running to and what the command bar
// selects, cried DISAGREEMENT on every accepted escape: the vessel at `high`, the row
// computing the role speed. That row's own comment says why that is the worst place for a
// false alarm - "flagging that as a disagreement would train the operator to ignore the one
// readout that catches a real one".
//
// ⚠⚠ THIS IS A SOURCE CHECK AND IT IS WEAK, SAID OUT LOUD. No suite builds the Mission
// card, so this can see that the term is THERE and never that it is right; a call site in the
// source is not a call at runtime. It exists to stop the term being silently dropped. The
// behavior that matters - that the claim ends when the operator commands her somewhere - is
// held by 39, 40 and 41, which are driven.
{
  // ⚠ STRIP FIRST, THEN MATCH. This repo has twice had a source check match the
  // COMMENT that records the very thing it was looking for - once reporting a defect as
  // still present when only its obituary was.
  const src = H.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
  const card = src.split("const agrees = ")[1] || "";
  const row = card.slice(0, 400);
  check("42. the Mission card's speed row counts the escape's claim as something the command "
        + "bar selected - SOURCE-anchored, so it proves presence and not correctness",
        /escapeThrottle\s*\?\s*"high"/.test(row)
        && /in-extremis escape's claim/.test(H),
        (/escapeThrottle\s*\?\s*"high"/.test(row)
          ? "the row carries the claim, and the tooltip names it"
          : "the row computes the role speed with no escape term - it warns on every escape")
          + ". Weak by construction: 39-41 are what hold the behavior");
}

// ⚠⚠ 43-46. WHAT THE CARD MAY SAY ABOUT A ROUTE IT DOES NOT HOLD.
// `runRoute === null` was printing two different pieces of news as one - this page NEVER held
// the route, and this page held it and gave it up on purpose two seconds ago - and the sentence
// written for the first told the operator that ANOTHER CONSOLE was flying their boat. After a
// Hold pressed HERE, `wp_total` is 1, the drawn survey is still 40, so the indexed route is
// null and the card said "the vessel is flying one this page did not upload". #b_hold's own
// comment had recorded the shape of this since the refused path was fixed.
{
  const ROUTE3 = [{ lat: 43.0, lon: -70.5 }, { lat: 43.01, lon: -70.49 }];

  // 43. THE PAIR. An accepted Hold records the ACT; a refused Hold records nothing, because
  // nothing happened to the picture.
  // ⚠ The refused half cannot fail alone - `routeGone` starts null, so "recorded nothing"
  // and "never ran" are the same observation. The accepted half is what makes it evidence.
  const hy = world({});
  hy.seed(ROUTE3, { kind: "survey" });
  await hy.bHold();
  const hn = world({ reply: "refuse", why: "not connected" });
  hn.seed(ROUTE3, { kind: "survey" });
  await hn.bHold();
  check("43. an accepted Hold records WHAT THIS PAGE DID to the picture; a refused one "
        + "records nothing, because the picture never changed",
        hy.gone() !== null && /commanded a Hold/.test(hy.gone().why)
        && hy.bar().runRoute === null
        && hn.gone() === null && hn.bar().runRoute === ROUTE3,
        "accepted -> " + JSON.stringify(hy.gone() && hy.gone().why)
          + "; refused -> " + JSON.stringify(hn.gone()));

  // 44. AND THE SENTENCE NAMES THAT ACT, rather than blaming another console.
  hy.setS({ wp_total: 1 });
  const saidGone = hy.say();
  check("44. ... and the sentence names the act this page took - never another console",
        /given up/.test(saidGone) && /commanded a Hold/.test(saidGone)
        && /1 aboard/.test(saidGone)
        && !/did not upload/.test(saidGone),
        JSON.stringify(saidGone));

  // 45. A DISAGREEMENT STATES BOTH COUNTS AND NAMES NO CAUSE. The page cannot tell a refused
  // upload from a staged one from a frozen second tab, so it must not guess at one.
  const dis = world({});
  dis.seed(ROUTE3, { kind: "survey" });
  dis.setS({ wp_total: 40, plan_staged: false });
  const saidDis = dis.say();
  // ... and the STAGED case is named, because the console itself caused it and CAN name it.
  // Without this the card goes quiet for as long as the operator takes to press Start.
  dis.setS({ plan_staged: true });
  const saidStaged = dis.say();
  check("45. a DISAGREEMENT states both counts and names no cause; a STAGED upload is named, "
        + "because that one the console caused and can establish",
        /2 waypoints/.test(saidDis) && /40 aboard/.test(saidDis)
        && !/STAGED/.test(saidDis)
        && /STAGED/.test(saidStaged) && /until you press Start/.test(saidStaged),
        "disagreement: " + JSON.stringify(saidDis) + " | staged: " + JSON.stringify(saidStaged));

  // 46. AND THE CARD REFUSES TO MEASURE WHILE THEY DISAGREE - the half indexedRoute never
  // applied to `runRoute`. ⚠ THE PAIR: equal counts must still MEASURE, or a mutation that
  // returns null unconditionally would pass the first half and take every row off the card.
  const agree = world({});
  agree.seed(ROUTE3, { kind: "survey" });
  agree.setS({ wp_total: 2 });
  const whenAgree = agree.card();
  agree.setS({ wp_total: 40 });
  const whenDisagree = agree.card();
  check("46. cardRoute asks the wp_total question of the DRAWN route too - null while the "
        + "counts disagree, and the route itself when they agree",
        whenAgree === ROUTE3 && whenDisagree === null,
        "2 drawn vs 2 aboard -> " + (whenAgree ? "measured" : "REFUSED")
          + "; 2 drawn vs 40 aboard -> " + (whenDisagree ? "MEASURED ANYWAY" : "refused")
          + ". indexedRoute lets the drawn route past on its early return, which is the "
          + "half that was never applied");
}

console.log("\n-- 51-53: a route past the water the chart was read over is refused, and nothing goes out --");

// 51-53 (2026-10-03, the chart box; the review found these refusals pinned by TEXT only - drop a `return` and an
// uncharted route was drawn and sent with every suite green). The planners refuse a route that runs past the box the
// chart was read over; planInsideChart reads further and plans again; a plan STILL past is refused by its command.
// Here the planner's answer stays past whatever is read (W.plan carries `uncharted` every round), so the loop reads
// its CHART_WIDEN_ROUNDS times and the command must refuse: no post, nothing drawn, the spot marked, the reason said.
const PAST = () => ({ route: [{ lat: 43.0, lon: -70.5 }, { lat: 43.01, lon: -70.49 }], holdClear: 12, unroutable: [],
                      routed: true, lane: null, partial: false, heldOff: null,
                      error: "the route runs 429 m beyond the water the chart was read over",
                      reason: { mode: "uncharted", info: { kind: "water the chart was not read over" }, at: { lat: 43.01, lon: -70.49 } },
                      uncharted: { at: { lat: 43.01, lon: -70.49 }, outM: 429, edgeM: 100,
                                   pts: [{ lat: 43.02, lon: -70.48 }, { lat: 43.01, lon: -70.49 }],
                                   route: [{ lat: 43.0, lon: -70.5 }, { lat: 43.01, lon: -70.49 }] } });
{
  const w = world({ plan: PAST() });
  let threw = null;
  try { await w.doTransit(); } catch (e) { threw = e; }
  const a = w.after();
  check("51. a Transit whose route STILL runs past the chart after the reads is refused: nothing posted, nothing drawn, "
        + "the spot marked as uncharted, and the banner says why and what to do",
        !threw && w.out.posts.length === 0 && a.runRoute === null && a.planIntent === null
        && w.out.violation && w.out.violation.mode === "uncharted" && w.out.violation.near === false
        && /^Transit refused: the route runs 429 m beyond the water the chart was read over - it still did after the chart was read over the route 3 times - plan it in shorter legs — the spot is highlighted on the chart\. Transit to a point part of the way first, or edit the line\.$/.test(w.banner()),
        (threw ? "THREW " + threw.message + "; " : "") + w.out.posts.length + " post(s); violation "
          + JSON.stringify(w.out.violation && { mode: w.out.violation.mode, near: w.out.violation.near })
          + "; banner: " + w.banner());
}
{
  // its OWN points past the box (the read box elsewhere): refused before anything is planned - and the hold point,
  // worked out inside the plan, was never worked out at all (ht stays null), which must not throw
  const w = world({ nogo: { ready: true, bbox: { W: -70.60, S: 42.90, E: -70.55, N: 42.95 }, note: "ENC offline (no cache for this area)" } });
  let threw = null;
  try { await w.doTransit(); } catch (e) { threw = e; }
  check("52. a Transit whose own points lie past the chart, unread, is refused before any planning - no hold point was "
        + "worked out, and that does not throw - with nothing posted",
        !threw && w.out.posts.length === 0 && w.after().runRoute === null
        && /^Transit refused: the transit lies \d+ m beyond the water the chart was read over - the chart could not be read over it \(ENC offline \(no cache for this area\)\) — the spot is highlighted on the chart\. Command it again once the chart can be read there\.$/.test(w.banner()),
        (threw ? "THREW " + threw.message + "; " : "") + w.out.posts.length + " post(s); banner: " + w.banner());
}
{
  const w = world({ plan: PAST() });
  await w.doRTH({ chained: true });
  const a = w.after();
  check("53. the END-OF-PLAN RTH refused because its route runs past the chart retracts the promise of a return home "
        + "(rthChainFailed) and posts nothing",
        w.out.posts.length === 0 && a.rthChainFailed === true && a.runRoute === null
        && w.out.violation && w.out.violation.mode === "uncharted"
        && /^RTH refused: the route runs 429 m beyond the water the chart was read over - it still did after the chart was read over the route 3 times - plan it in shorter legs — highlighted on the chart\. Go-To a point on the way home first, or set Home nearer\.$/.test(w.banner()),
        w.out.posts.length + " post(s), chain retracted " + a.rthChainFailed + "; banner: " + w.banner());
}

{ // 56. (a second "54" until 2026-11-16, beside the new-mission check's above: one id names one check)
  //     A LOCK TRANSIT'S OWN POINT IS TAKEN EXACTLY OR NOT AT ALL (the 2026-10-18 review): holdTarget moves a hold point the water
  //     is too tight for to the nearest clear water - along a lock's axis, through a waived gate. `exact` refuses a moved point:
  //     nothing posted, said; the same plan without `exact` (the operator's own Go-To) is held off as before
  const moved = () => ({ route: [{ lat: 43.0, lon: -70.5 }, { lat: 43.0105, lon: -70.489 }], holdClear: 12, routed: true, lane: null, partial: false,
                         heldOff: { m: 110, kind: "a dock / pier" }, degraded: false, error: null, reason: null, unroutable: [] });
  const ex = world({ plan: moved() });
  const tookEx = await ex.doGoTo({ lat: 43.01, lon: -70.49 }, { exact: true, noLockOffer: true });
  const plain = world({ plan: moved() });
  const tookPlain = await plain.doGoTo({ lat: 43.01, lon: -70.49 });
  check("56. an `exact` Go-To (a lock transit's own point) whose hold point the planner MOVED is refused - nothing posted, the banner "
        + "saying the point is taken exactly or not at all - while the same moved plan as an ordinary Go-To is sent, held off, as before",
        tookEx === false && ex.out.posts.length === 0 && /taken exactly or not at all/.test(ex.banner())
        && tookPlain === true && plain.out.posts.length === 1 && /holding 110 m off it/.test(plain.banner()),
        "exact: took " + tookEx + ", " + ex.out.posts.length + " post(s), banner: " + ex.banner().slice(0, 120) + " | plain: took " + tookPlain + ", " + plain.out.posts.length + " post(s)");
}

console.log("\n-- 55: a chart read the console gave no answer is not a refusal of the way home --");
// 55-55b (2026-11-16, fetchENCBbox's bound). The read over home gave up - none in time, the network, the console's 5xx - so
// planInsideChart refuses home's point past the box as `late`, with the read's cause, and asks nothing more. The end-of-plan
// chain and the low-fuel monitor WAIT (asked again, the chain through rthChainRetry): nothing sent, the chain not failed. The
// operator's own press, and a Go-To, are refused by that cause, with what to do. A read that answered and still did not
// reach home is the ordinary refusal: the chain fails, as before (53).
{
  const NOGO = () => ({ ready: true, bbox: { W: -70.49, S: 43.015, E: -70.47, N: 43.025 }, unread: [], note: "2 nogo zone(s)" });
  const LATE = "unanswered in 30 min";
  const chain = world({ nogo: NOGO(), coverLate: LATE }); const chainOut = await chain.doRTH({ chained: true });
  const fuel = world({ nogo: NOGO(), coverLate: LATE }); const fuelOut = await fuel.doRTH({ why: "LOW FUEL", breakWhy: "fuel" });
  const own = world({ nogo: NOGO(), coverLate: LATE }); const ownOut = await own.doRTH({});
  const late = (w) => /the chart could not be read over it: the console gave no answer it could use to the chart read \(unanswered in 30 min\)/.test(w.banner());
  check("55. a chart read over home GIVEN UP: the end-of-plan RTH waits - asked again (rthChainRetry), the chain NOT failed, "
        + "nothing posted, the spot marked, said with the read's cause and when; the low-fuel RTH waits too (its monitor asks "
        + "again: notTaken late); the operator's own RTH is refused by that cause, told to command it again",
        chainOut && chainOut.notTaken && chainOut.notTaken.late === true && chain.out.later.length === 1 && chain.after().rthChainFailed === false
        && chain.out.posts.length === 0 && chain.out.violation && chain.out.violation.mode === "uncharted" && late(chain)
        && /^End of plan RTH WAITING: home lies .* - nothing was sent; it is asked again in 15 s\.$/.test(chain.banner())
        && fuelOut && fuelOut.notTaken && fuelOut.notTaken.late === true && fuel.out.later.length === 0 && fuel.out.posts.length === 0
        && fuel.out.banked.length === 0 && late(fuel) && /^Low-fuel RTH WAITING: /.test(fuel.banner())
        && !(ownOut && ownOut.notTaken) && own.out.later.length === 0 && own.after().rthChainFailed === false && own.out.posts.length === 0
        && late(own) && /^RTH refused: .* — highlighted on the chart\. Nothing was sent\. Command it again: the chart is asked for again then - the console goes on reading it meanwhile, and keeps what it reads\.$/.test(own.banner()),
        JSON.stringify({ chain: [chainOut, chain.out.later.length, chain.after().rthChainFailed, chain.out.posts.length, chain.banner()],
                         fuel: [fuelOut, fuel.out.later.length, fuel.out.posts.length, fuel.banner().slice(0, 40)],
                         own: [ownOut, own.out.posts.length, own.banner().slice(-140)] }));
  const go = world({ nogo: NOGO(), coverLate: LATE }); const goOut = await go.doGoTo({ lat: 43.0, lon: -70.5 });
  const read = world({ nogo: NOGO() }); await read.doRTH({ chained: true });
  check("55b. ... a Go-To's read given up is refused by that cause, nothing posted, told to command it again; and a read that "
        + "ANSWERED but did not reach home fails the end-of-plan chain as before - not asked again",
        goOut === false && go.out.posts.length === 0 && late(go)
        && /^Go-To refused: .* Nothing was sent\. Command it again: the chart is asked for again then - the console goes on reading it meanwhile, and keeps what it reads\.$/.test(go.banner())
        && read.after().rthChainFailed === true && read.out.later.length === 0 && read.out.posts.length === 0
        && /^RTH refused: .*the chart could not be read over it \(2 nogo zone\(s\)\)/.test(read.banner()),
        JSON.stringify({ go: [goOut, go.out.posts.length, go.banner().slice(-160)],
                         read: [read.after().rthChainFailed, read.out.later.length, read.banner().slice(0, 140)] }));
  // 55c. ... WHEREVER ITS POINTS LIE (the 2026-11-16 review, finding 1): she and the target both inside the water already
  //      read, the command's read given up - it was planned against the kept model and SENT. Refused by that cause now,
  //      nothing posted; the same Go-To whose read answered is planned and sent as before.
  const IN = { lat: 43.018, lon: -70.475 };                      // (NOGO's box; she is at 43.02, -70.48, inside it too)
  const inLate = world({ nogo: NOGO(), coverLate: LATE }); const inLateOut = await inLate.doGoTo(IN);
  const inRead = world({ nogo: NOGO() }); const inReadOut = await inRead.doGoTo(IN);
  check("55c. a Go-To whose read was GIVEN UP is refused by that cause even with every point inside the water already read - "
        + "nothing posted, told to command it again; read, the same Go-To is sent",
        inLateOut === false && inLate.out.posts.length === 0
        && /the console gave no answer it could use to the chart read \(unanswered in 30 min\)/.test(inLate.banner())
        && /Nothing was sent\. Command it again: the chart is asked for again then - the console goes on reading it meanwhile, and keeps what it reads\.$/.test(inLate.banner())
        && inReadOut === true && inRead.out.posts.length === 1,
        JSON.stringify({ late: [inLateOut, inLate.out.posts.length, inLate.banner()], read: [inReadOut, inRead.out.posts.length, inRead.banner().slice(0, 100)] }));
  // 55d. THE ORDER AFTER THE BOXED PLAN (the review of the merge of 2026-11-16). bf0145a's give-up met 3974bff's fence in
  //      that merge, and the FENCE is answered first: a Go-To pressed (the monitor's), or End of plan switched to LOITER (the
  //      chain's), while planInsideChart's read of home was given up withdraws the return - answered "late", the monitor and
  //      the chain asked again 15 s on, an RTH over the operator's word. And the ENERGY OVERRIDE before the give-up, as the
  //      far return asks it (sailHomeFreshRun): below it the monitor's give-up said "Low-fuel RTH WAITING ... asked again in
  //      15 s" under the override, which asks nothing again.
  //      PROVEN BY MUTATION, sidecar ASV_HTML (2026-11-16): the give-up's block moved above the fence's -> 55d; the override asked below
  //      the give-up again -> 55d.
  const pm = world({ nogo: NOGO(), brk: { id: "B2", why: "fuel" } });
  pm.W.routing = (n) => { if (n === 2) { pm.W.coverLate = LATE; pm.landed("goto", performance.now()); } };
  const pmOut = await pm.doRTH({ why: "LOW FUEL", breakWhy: "fuel" });
  const pc = world({ nogo: NOGO(), S: { behavior: "goto", status: { holding: true } } }); pc.setChained(true);
  pc.W.routing = (n) => { if (n === 2) { pc.W.coverLate = LATE; pc.W.S.completion = "loiter"; } };
  const pcOut = await pc.doRTH({ chained: true });
  const ov = world({ nogo: NOGO(), coverLate: LATE, fuelNow: { override: true }, brk: { id: "B2", why: "fuel" } });
  const ovOut = await ov.doRTH({ why: "LOW FUEL", breakWhy: "fuel" });
  check("55d. AFTER THE BOXED PLAN, THE FENCE FIRST, THEN THE OVERRIDE, THEN A READ GIVEN UP: a Go-To pressed while home's read "
        + "was given up withdraws the low-fuel RTH (another command - its latch kept), End of plan switched to LOITER ends the "
        + "chain (recorded, not asked again); under the energy override a low-fuel RTH whose read was given up is withdrawn by "
        + "the override, not said WAITING - nothing posted in each",
        pmOut && pmOut.notTaken && pmOut.notTaken.withdrawn === true && pmOut.notTaken.by === "another command" && pm.out.posts.length === 0
        && pcOut && pcOut.notTaken && pcOut.notTaken.by === "End of plan" && pc.after().rthChainFailed === true
        && pc.out.later.length === 0 && pc.out.posts.length === 0
        && ovOut === undefined && ov.out.posts.length === 0 && ov.out.later.length === 0 && ov.out.banked.length === 0
        && /^Low-fuel RTH WITHDRAWN — the energy override was turned on while it was being routed/.test(ov.banner()),
        JSON.stringify({ monitor: [pmOut, pm.out.posts.length, pm.banner().slice(0, 100)],
                         chain: [pcOut, pc.after().rthChainFailed, pc.out.later.length, pc.banner().slice(0, 100)],
                         override: [ovOut, ov.out.posts.length, ov.out.later.length, ov.banner().slice(0, 100)] }));
}

{ // 58-58c (2026-12-06, the planner follow-ups). A TRANSIT'S LAST POINT HELD OFF - a pier, or the clear water kept round a
  //     ship not under way (passage.js passageHoldTarget) - was said on a banner of its own and replaced AT ONCE by the
  //     route's banner whenever the route had a detour or a note, so it stood only on the Intent card; doGoTo says both in
  //     one. And that route banner said "routed clear of ENC obstacles" of a detour round a ship. And (58c) a plan laid on
  //     a read of the vessels past AIS_KO_STALE_S lays round none of them, and was said as one in a quiet sea - mooredNote
  //     says the read's age now (passage.js passageAisStale; tests/ais_keepout.js M12), on each command's banner.
  const SHIP = "AIS: TESTSHIP (132 x 22 m, stopped)", ST = "the AIS read is 52 s old";
  const R2 = () => [{ lat: 43.0, lon: -70.5 }, { lat: 43.01, lon: -70.49 }];
  const R4 = () => [{ lat: 43.0, lon: -70.5 }, { lat: 43.004, lon: -70.497 }, { lat: 43.007, lon: -70.493 }, { lat: 43.01, lon: -70.49 }];
  const TR = (o) => Object.assign({ route: R4(), holdClear: 12, routed: true, lane: null, partial: false, heldOff: null, degraded: false,
                                    error: null, reason: null, unroutable: [], moored: [SHIP] }, o || {});
  const held = world({ plan: TR(), ht: { heldOff: { m: 72, kind: SHIP } } }); await held.doTransit();
  const pier = world({ plan: TR({ route: R2(), moored: [] }), ht: { heldOff: { m: 110, kind: "a dock / pier" } } }); await pier.doTransit();
  const round = world({ plan: TR() }); await round.doTransit();
  check("58. A TRANSIT'S LAST POINT HELD OFF IS SAID ON THE BANNER THAT STANDS, as a Go-To's is: held off a ship not under way, "
        + "with a detour and the ship named, ONE banner says where she holds, why, the detour and the note; held off a pier with "
        + "nothing else to say, the same words as a Go-To's - and each was sent",
        held.out.posts.length === 1 && pier.out.posts.length === 1
        && held.banner() === "Transit: the last point sits in AIS: TESTSHIP (132 x 22 m, stopped) — holding 72 m off it, at the nearest "
                             + "clear water, routed clear of keep-outs (2 detour waypoint(s) added) · clear of TESTSHIP (132 x 22 m, stopped) (AIS)."
        && pier.banner() === "Transit: the last point sits in a dock / pier — holding 110 m off it, at the nearest clear water.",
        "held off a ship: " + held.banner() + " | off a pier: " + pier.banner());
  check("58b. ... AND ITS DETOUR IS 'routed clear of keep-outs', NOT 'of ENC obstacles': routed round a ship not under way (named "
        + "in the note), and no banner of these names the chart for it",
        round.out.posts.length === 1
        && round.banner() === "Transit: routed clear of keep-outs (2 detour waypoint(s) added) · clear of TESTSHIP (132 x 22 m, stopped) (AIS)."
        && ![held, pier, round].some((w) => /ENC/.test(w.banner())),
        "round her: " + round.banner());
  const go = (o) => world({ plan: TR(Object.assign({ route: R2(), routed: false, moored: [] }, o)) });
  const goS = go({ aisStale: ST }), trS = go({ aisStale: ST }), rthS = go({ aisStale: ST }), goQ = go({ aisStale: null }), trQ = go({});
  await goS.doGoTo({ lat: 43.01, lon: -70.49 }); await trS.doTransit(); await rthS.doRTH({});
  await goQ.doGoTo({ lat: 43.01, lon: -70.49 }); await trQ.doTransit();
  check("58c. A PLAN LAID ON A STALE READ OF THE VESSELS SAYS SO, never as a quiet sea: a Go-To, a Transit and an RTH whose plan "
        + "carries the read's age (`aisStale`) each say on their banner that the vessels not under way were NOT laid round, and "
        + "why; the same plans with a read in time, or none, say nothing of it - each sent",
        [goS, trS, rthS, goQ, trQ].every((w) => w.out.posts.length === 1)
        && goS.banner() === "Go-To: direct · NOT laid round the vessels not under way - the AIS read is 52 s old."
        && trS.banner() === "Transit: clear · NOT laid round the vessels not under way - the AIS read is 52 s old."
        && /^RTH: direct · NOT laid round the vessels not under way - the AIS read is 52 s old\.$/.test(rthS.banner())
        && !/NOT laid round|AIS read/.test(goQ.banner() + " " + trQ.banner()),
        JSON.stringify({ go: goS.banner(), tr: trS.banner(), rth: rthS.banner(), quiet: [goQ.banner(), trQ.banner()] }));
}

{ // 59-59d (2027-01-02, item 4 of the plan of 2027-01-01). INSIDE THE STANDOFF IS SAID BY ITS CAUSE, AND A TRANSIT SAYS IT
  //     TOO. The planners count a route whose own legs do not pass the gate's law (`unclear`, and `unclearM`, the
  //     clearance they do not keep: passage.js planNogoRoute, routePlan) beside one the search found only at the buffer.
  //     The banners had one sentence, "no route at that clearance", which is false of such a route; and a drawn
  //     transit's banner said nothing of either, though routePlan had always counted its legs.
  const R2 = () => [{ lat: 43.0, lon: -70.5 }, { lat: 43.01, lon: -70.49 }];
  const R4 = () => [{ lat: 43.0, lon: -70.5 }, { lat: 43.004, lon: -70.497 }, { lat: 43.007, lon: -70.493 }, { lat: 43.01, lon: -70.49 }];
  const PL = (o) => Object.assign({ route: R2(), holdClear: 12, routed: false, lane: null, partial: false, heldOff: null, degraded: false,
                                    error: null, reason: null, unroutable: [], moored: [] }, o || {});
  const TAIL = " — expect the guard to slow or hold her there.";
  const goTo = async (o) => { const w = world({ plan: PL(o) }); await w.doGoTo({ lat: 43.01, lon: -70.49 }); return w; };
  const rth = async (o) => { const w = world({ plan: PL(o) }); await w.doRTH({}); return w; };
  const tr = async (o, ht) => { const w = world({ plan: PL(o), ht }); await w.doTransit(); return w; };
  // (the plan says the clearances it was laid at: `standoffM`, and `bufferM`, the keep-clear buffer)
  const FOUND = { insideStandoff: true, standoffM: 19.5, bufferM: 3 };
  const LACK_STD = { ...FOUND, unclear: 2, unclearM: 19.5 }, LACK_BUF = { ...FOUND, unclear: 1, unclearM: 3 };
  // ... and where the standoff is no more than the buffer, the gate that gave the route up was the buffer's own
  const CALM = { insideStandoff: true, standoffM: 3, bufferM: 3, unclear: 1, unclearM: 3 };
  const g = [await goTo(FOUND), await goTo(LACK_STD), await goTo(LACK_BUF), await goTo(CALM)];
  const h = [await rth(FOUND), await rth(LACK_STD), await rth(LACK_BUF), await rth(CALM)];
  const IN = " ⚠ inside the 19.5 m transit standoff (", IN3 = " ⚠ inside the 3.0 m transit standoff (";
  const BUF1 = "the planner's own route does not keep it on 1 leg(s), and passes inside your 3.0 m keep-clear buffer)";
  check("59. A GO-TO AND A RETURN SAY WHY SHE IS INSIDE THE STANDOFF: found only at the buffer, 'no route at that clearance', as "
        + "before; a route whose own legs do not keep it, that and on how many legs; and where such a leg does not keep the "
        + "buffer either, that it passes inside the buffer, with its size - also where the standoff is no more than the "
        + "buffer - never 'no route at that clearance' of a route that was found at it. Each is sent",
        [...g, ...h].every((w) => w.out.posts.length === 1)
        && g[0].banner() === "Go-To: direct" + IN + "no route at that clearance)" + TAIL
        && g[1].banner() === "Go-To: direct" + IN + "the planner's own route does not keep it on 2 leg(s))" + TAIL
        && g[2].banner() === "Go-To: direct" + IN + BUF1 + TAIL
        && g[3].banner() === "Go-To: direct" + IN3 + BUF1 + TAIL
        && h[0].banner() === "RTH: direct" + IN + "no route at that clearance)" + TAIL
        && h[1].banner() === "RTH: direct" + IN + "the planner's own route does not keep it on 2 leg(s))" + TAIL
        && h[2].banner() === "RTH: direct" + IN + BUF1 + TAIL
        && h[3].banner() === "RTH: direct" + IN3 + BUF1 + TAIL,
        JSON.stringify({ go: g.map((w) => w.banner()), rth: h.map((w) => w.banner()) }));
  const LEGS = " ⚠ 2 transit leg(s) run inside the 19.5 m transit standoff (", LEG = " ⚠ 1 transit leg(s) run inside the 19.5 m transit standoff (";
  const T19 = { standoffM: 19.5, bufferM: 3 };
  const t = [await tr({ ...T19, insideStandoff: 2 }),
             await tr({ ...T19, insideStandoff: 3, unclear: 3, unclearLegs: 2, unclearM: 3 }),   // (3 route legs, on 2 plan legs)
             await tr({ ...T19, insideStandoff: 1, unclear: 2, unclearLegs: 1, unclearM: 19.5 }),
             await tr({ ...T19, insideStandoff: 1, unclear: 1, unclearLegs: 1, unclearM: 3 }),
             await tr({ standoffM: 3, bufferM: 3, insideStandoff: 1, unclear: 1, unclearLegs: 1, unclearM: 3 })];
  check("59b. ⚠ A DRAWN TRANSIT SAYS ITS LEGS INSIDE THE STANDOFF, which no banner of a transit's did: how many, and why - no "
        + "route at that clearance; on how many of them the planner's own route does not keep it (plan legs, not the legs "
        + "of their routes); and that it passes inside the buffer where it does, also where the standoff is no more than "
        + "the buffer. With no detour it is 'direct', "
        + "never 'clear'. Each is sent",
        t.every((w) => w.out.posts.length === 1)
        && t[0].banner() === "Transit: direct." + LEGS + "no route at that clearance)" + TAIL
        && t[1].banner() === "Transit: direct. ⚠ 3 transit leg(s) run inside the 19.5 m transit standoff (no route at that clearance; "
                             + "on 2 of them the planner's own route does not keep it, "
                             + "and passes inside your 3.0 m keep-clear buffer)" + TAIL
        && t[2].banner() === "Transit: direct." + LEG + "the planner's own route does not keep it)" + TAIL
        && t[3].banner() === "Transit: direct." + LEG + "the planner's own route does not keep it, and passes inside your 3.0 m keep-clear buffer)" + TAIL
        && t[4].banner() === "Transit: direct. ⚠ 1 transit leg(s) run inside the 3.0 m transit standoff (the planner's own route does not keep it, "
                             + "and passes inside your 3.0 m keep-clear buffer)" + TAIL,
        JSON.stringify(t.map((w) => w.banner())));
  // 59d. A TARGET HELD OFF: the way to the point held off it is her route as much, and its banner said nothing of the standoff.
  const OFFP = { heldOff: { m: 110, kind: "a dock / pier" } };
  const go0 = await goTo(OFFP), goIn = await goTo({ ...OFFP, ...LACK_BUF }), goFound = await goTo({ ...OFFP, ...FOUND });
  const rt0 = await rth(OFFP), rtIn = await rth({ ...OFFP, ...LACK_STD });
  const GO_OFF = "Go-To: sits in a dock / pier — holding 110 m off it, at the nearest clear water";
  const RT_OFF = "RTH: Home sits in a dock / pier — holding 110 m off it, at the nearest clear water";
  check("59d. ⚠ A GO-TO AND A RETURN HELD OFF SAY IT TOO, after the words that say where she is held: the cause, the legs, "
        + "the buffer - and one with no leg inside the standoff says what it said before. Each is sent",
        [go0, goIn, goFound, rt0, rtIn].every((w) => w.out.posts.length === 1)
        && go0.banner() === GO_OFF + "." && rt0.banner() === RT_OFF + "."
        && goIn.banner() === GO_OFF + IN + BUF1 + TAIL
        && goFound.banner() === GO_OFF + IN + "no route at that clearance)" + TAIL
        && rtIn.banner() === RT_OFF + IN + "the planner's own route does not keep it on 2 leg(s))" + TAIL,
        JSON.stringify([go0, goIn, goFound, rt0, rtIn].map((w) => w.banner())));
  const INSIDE1 = { insideStandoff: 1, standoffM: 19.5, bufferM: 3, unclear: 1, unclearLegs: 1, unclearM: 3 };
  const detour = await tr({ ...INSIDE1, route: R4(), routed: true }), held = await tr(INSIDE1, { heldOff: { m: 110, kind: "a dock / pier" } });
  const quiet = await tr({}), noted = await tr({ aisStale: "the AIS read is 52 s old" });
  check("59c. ... after the detour's words, and after a last point held off; and a transit with no leg inside the standoff "
        + "says what it said before - nothing at all with no detour and no note, 'clear' with a note",
        [detour, held, quiet, noted].every((w) => w.out.posts.length === 1)
        && detour.banner() === "Transit: routed clear of keep-outs (2 detour waypoint(s) added)." + LEG
                               + "the planner's own route does not keep it, and passes inside your 3.0 m keep-clear buffer)" + TAIL
        && held.banner() === "Transit: the last point sits in a dock / pier — holding 110 m off it, at the nearest clear water." + LEG
                             + "the planner's own route does not keep it, and passes inside your 3.0 m keep-clear buffer)" + TAIL
        && quiet.banner() === "" && noted.banner() === "Transit: clear · NOT laid round the vessels not under way - the AIS read is 52 s old.",
        JSON.stringify({ detour: detour.banner(), held: held.banner(), quiet: quiet.banner(), noted: noted.banner() }));
}

{ // 57. ONE ID NAMES ONE CHECK (2026-11-16, the merge review's residual 6). Two checks here were both "54" - the new
  //     mission's history, and a lock transit's exact point (56 now) - so the manual, the hook's advice and a red line that
  //     cited "54" each named two. Counted as the checks run (check, above), and asked last
  const twice = [...ids].filter(([, n]) => n > 1).map(([id]) => id);
  check("57. every check in this suite has an id of its own: a doc, the hook's advice or a red line citing one names ONE check",
        twice.length === 0 && ids.size >= 60 && ids.size === ran,
        "used twice: " + (twice.join(", ") || "none") + "; " + ids.size + " ids for " + ran + " checks run");
}

finished = true;
console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)"
                  : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
})();
