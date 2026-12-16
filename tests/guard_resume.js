// tests/guard_resume.js - the guard stopped the survey, and the operator has to be able to
// say "carry on, slowly".
//
// Andy, 2026-09-09: "after a survey is punched out and uploaded, there can be nogo violation
// event that cause a hold and loiter. This should not happens because punch out should
// correct before the run. However, in the event this situation happens, institute a feature
// wherein on resume, the user should be provided an option to force the ASV survey to
// continue at slow speed."
//
// TWO THINGS WERE MISSING, AND THE SECOND IS THE EXPENSIVE ONE.
//
//   * The bar's only offer was PROCEED, which hands the throttle back to the governor and
//     the boat returns to the SURVEY speed. An operator looking at a charted feature they
//     can see has not decided to go past it at seven knots, so the real choice on offer was
//     "full speed" or "no survey".
//   * And once the HOLD rung has fired it is already too late for either: `hold` uploads a
//     one-waypoint plan over the survey (Engine._run_route), so the vessel's plan IS the
//     hold point and `wp_index` counts that. The rung's own comment said the survey "cannot
//     be resumed ... the console's only way back is to re-run from waypoint one". It was
//     right. The remainder now lives in `guardHeld`, captured in the frame before the hold
//     command goes out.
//
// And once the boat is station-keeping the ladder reads CLEAR by construction - the hold
// rung is only ever reached when the drift-only track is clear, which is the state that
// taking the way off produces - so the bar that named the hazard went out with it. The offer
// outlives the rung that caused it, or there is nothing on screen saying the run is over.
//
//   node tests/guard_resume.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// PROVEN BY MUTATION - 22 mutations against a SIDECAR (ASV_HTML), all 22 killed, 2026-09-09:
//   the survey is never captured at all (the CONTROL)             -> 5,6,8-15
//   the capture happens AFTER the hold, at the hold's own index   -> 5, 6
//   ...or is moved below the command outright                     -> 5, 6, 7, 10-13
//   a Go-To is captured as if it were a survey                    -> 7
//   a plan with nothing unflown is offered anyway                 -> 7
//   the offer outlives the situation it was taken about           -> 8
//   the resume uploads without pausing first                      -> 9, 15
//   ...or uploads the WHOLE survey instead of the remainder       -> 10-13
//   CONTROL: the backtrack is dropped from the resume             -> 10, 11, 12
//   the way back is taken without asking the chart                -> 12, 13
//   the drawn route is not re-pointed at the tail                 -> 13
//   a refused upload leaves her paused and drifting               -> 14
//   the override is recorded after the commands go out            -> 15
//   the LOW override suppresses the SLOWING as well as the stop   -> 16
//   CONTROL: ...or does not suppress the hold at all              -> 16
//   the guard keeps `slowed`, so its release restores survey spd  -> 17
//   the resume never takes the low-speed hold                     -> 12b
//   the governor re-asserts the role speed over the hold          -> 18
//   the resume says nothing about what it did                     -> 19
//   the drop throws the remainder away without asking             -> 20
//   the bar goes out the moment the boat stops                    -> 4
//   the offer is never rendered at all                            -> 3
//
// AND 8 MORE, 2026-09-21, all 8 killed - the hold's retry and the deviation's reply:
//   a hold the vessel HAS taken is re-sent anyway, on the clock    -> 8d
//   the refusal branch is dropped (the shipped defect)             -> 21
//   ...the branch stays, but guardEdgeAt is left ARMED             -> 21
//   ...the splice happens BEFORE the reply is read                 -> 21
//   ...the refusal is silent: no banner for the operator           -> 21
//   ...the budget is spent on a refusal too                        -> 21
//   TIMID: every reply is treated as a refusal                     -> 22
//   TIMID: the commit is dropped altogether                        -> 22
//
// ⚠ 8d IS HERE AND NOT IN clearance_guard.js FOR A REASON WORTH KEEPING. That suite's cmd
// stub only RECORDS - S.behavior never becomes "hold" in it - so the "ignores the vessel's
// answer" mutation SURVIVED there, and only reddened once the case was written in the world
// where the hold is modeled. A mutation that survives in one suite and dies in another is
// the suites telling you which one owns the behavior.
//
// ⚠ THREE OF THOSE SURVIVED THE FIRST SWEEP, AND ALL THREE ARE THE SAME MISTAKE IN THREE
// COSTUMES - a check that looked at the code rather than at what the code DID.
//
//   * 19 and 20 grepped the function bodies for the banner and the confirmation. Wrapping
//     each in `if(false)` left every string in place: the override went through silently
//     and the unflown remainder was thrown away without asking, and both checks stayed
//     green. They drive the functions now and read what was SAID and what was ASKED.
//   * 16 drove the rungs, but not the SAME rung twice. It set `guardLevel = "hold"` for the
//     overridden runs, which makes `escalated` false, so those runs sent nothing for a
//     reason unconnected to the override - and the CONTROL mutation (a LOW override that
//     suppresses the stop it is supposed to allow) walked straight through. Its own detail
//     line had been printing the evidence from the first run.
//
// ⚠ THE RUNGS ARE DRIVEN THROUGH THE REAL `assess`, on the fixture in tests/in_extremis.js -
// a pier 30 m north, the boat standing at it. 6 kn is `hold` there and 1.5 kn is `slow`, and
// both are pinned below so a change in guard.js cannot quietly turn this suite into a test
// of a rung it never reaches.
//
// NOTE: this suite evaluates page code SLOPPY - a direct eval, so the page's function declarations bind into this
// file. The page itself is <script type="module">, which runs STRICT: an assignment to an undeclared name passes
// here and throws in the page. tests/page_strict.js parses the page and its modules as strict modules; that runtime
// difference is not checked anywhere.

// --- crash guard: a throw outside a check() must still REPORT ------------------------
function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

// ⚠⚠ `avoiding` IS DECLARED HERE WITH `var`, AND NOT LIFTED. A `let` inside a direct eval is scoped
// TO THE EVAL, so lifting the page's declaration gives the lifted avoidingRaise/avoidingNow their own binding
// and check 22c cannot see what the guard recorded. Same trap, same answer, as ais_avoid.js's.
var avoiding = null;

const fs = require("fs");
const path = require("path");

// ASV_HTML points this at a SIDECAR copy for a mutation run - every read of the page goes
// through it. Three suites in three commits were found reading a fixed path and scoring
// every mutation as SURVIVED; this one is born with the override.
const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");

// THE REAL MODULES, not source text lifted out of the page.
const { distTo, fromEN, llEN, planeFrame } = require("../static/js/geodesy.js");
const { bbOf } = require("../static/js/geometry.js");
const { legClear } = require("../static/js/chart.js");
const G = require("../static/js/guard.js");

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
  let start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  if (H.slice(start - 6, start) === "async ") start -= 6;
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
function grabDecl(name) {
  const m = H.match(new RegExp("^(?:const|let|var)\\s+" + name + "\\s*=[^;]*;", "m"));
  if (!m) throw new Error("test setup: declaration " + name + " not found (renamed?)");
  return m[0];
}

// ---- the page's world, as the guard and the resume read it -------------------------- //
// MUTABLE STATE AT MODULE SCOPE, deliberately: the eval'd page functions resolve these up
// the scope chain and write to the same bindings the checks read. Anything declared INSIDE
// the eval is invisible out here, which is how a check ends up reading a variable the
// subject never touched.
const V = { SPEED_KN: { low: 4.0, survey: 7.0, high: 14.0 },
            VESSEL: { hull: { loa_m: 7.71 } },
            MAX_TURN_RATE_DEG_S: 20 };
var mission = { lines: [], waypoints: [], speeds: { transit: "high", turn: "low", survey: "survey" },
                approach_radius_m: 2 };
var runLineIdx = -1, curTurn = -1, turnSeg = [], lastRunLine = -1, turnSlowAt = [];
var lineSwing = -1;   // the line she is swinging onto (2026-09-25) - read by currentActivity every frame
// speedGovernor also reads the JUNCTION corner set since 2026-09-19 - see speed_modes.js.
var cornerSlow = new Set();
var cornerSlowFor = -1;
// ⚠ ALL FOUR, because the edge rung drops the set when it deviates and dropCornerSlow
// reads every one of them. With two missing the call threw, and the throw took the rest of
// the rung's statement list with it - the splice landed, the budget never moved, and check 22
// read `edgeSpentM 0 over 0 deviation(s)`. A missing global in a world is a missing
// dependency, and the page declares these beside the other two.
var cornerUnanswered = [];
var cornerPlanKey = "survey";
var S = null, asv = null, runRoute = null, runUnsafe = [], pauseMark = null;
var resumeSlow = false, commandedSpeed = null, guardOverride = null, guardHeld = null;
// ⚠ MODULE SCOPE, NOT THE EVAL BUNDLE. A `let` inside the bundle makes a SECOND
// global that the fixtures below write and the subject never reads - which is how 12g once
// passed while reporting on a set nothing referred to. resumeHeldSurvey owns this record
// across its own pause/upload/speed/start, because a paused boat matches neither arm of
// guardHeldOffer and the record would otherwise be spent halfway through the resume.
var heldResuming = false;
// ... and when it began, for the window the rungs below helm stand by in (heldResumeOwns), and the guard's own moves,
// counted, which the resume asks about before its upload, before its Start and after it (2026-09-28, FRIGGA).
var heldResumingAt = 0, guardMoved = 0, guardMovedHow = null;
// ... and when the hold rung last put a boat PAUSED on its own hold back on station (2026-09-29), paced by it
var holdBackAt = 0;
// Whether the modeled guard ticks between the resume's commands. Off by default so the
// non-resume fixtures are unchanged; resumeFrom turns it on.
var tickGuard = false;
// The helm rung's claim on the throttle. speedGovernor stands down on it exactly as it does
// on `resumeSlow`, so the symbol has to exist here or the governor is a bare ReferenceError -
// which the crash guard reports as ONE failed check rather than as a crash. False in this
// world: no escape is commanded in it, so these checks are the evidence that an ordinary run
// still governs its own speed exactly as it always did.
var escapeThrottle = false;
var clearance = { m: null, kind: null, closing: false, slowed: false, prev: null, info: null };
var guardLevel = "clear", clearAlarmAt = 0, guardActedAt = 0, guardEscapeAt = 0;
// ⚠ OUT HERE, NOT IN THE BUNDLE, AND THAT IS THE WHOLE POINT. The bundle's `let`s live in
// the eval's own scope and nothing outside can touch them - a `holdWant = null` in a fixture
// would have created a SECOND, unread global and the reset would have been a silent no-op.
// Declared beside guardActedAt, the guard's reference resolves here and the fixtures can
// actually clear it between episodes.
var holdWant = null;
var guardEdgeAt = 0, edgeSpentM = 999, edgeCount = 0;   // 999: the deviation budget is spent
var edgeSearchAt = 0;                                   // when the deviation SEARCH last ran (2026-09-26)
var searchCount = 0;                                    // how many times the ladder asked for the search (check 23)
// THE AIS KEEP-OUTS (2026-09-25). clearanceGuard builds the contacts' model every frame and asks the
// return tick above every branch, so the names must exist or the guard is a bare ReferenceError. No
// contacts live in this world - the model is empty and every check here is the charted world it always
// was. `aisPolledAt` is a poll that is always fresh: an EMPTY model, never a STALE one, so the blind
// banner cannot land in a check that counts banners (tests/ais_avoid.js owns the stale case).
var aisVessels = [], aisPolledAt = Infinity, aisShow = false, aisAvoid = null;
// the torn pair (2026-12-07): resumeHeldRun asks the vessels not under way for its way in (wayInKo, the punch's clip),
// which reads it - never torn here, and no vessel in this world, so every way in is the chart's as it always was
var aisTorn = false;
var aisKoDrawn = [], aisKoNote = null, aisKoStale = false, aisKoBlindSaid = false, aisKoWantedAt = 0;
var aisKoUnplaced = [], aisKoUnplacedSaid = new Map();   // NOT PLACED (2026-12-13): the page's own two
const { aisKeepouts, aisAvoidKeepouts, aisRoundKeepout, convexHull, AIS_KO_STALE_S,
        AIS_LOOKAHEAD_M, aisInReach, aisReachM,
        aisMooredKeepouts } = require("../static/js/ais_keepout.js");   // the ladder's reach (2026-09-29); the way in's vessels (2026-12-07)
// the guard's model of slowing down (2026-10-03): the in-gear profile, and the console's command delay
const { slowLaw, slowProfile, speedStep } = require("../static/js/coast.js"), { SPEED_CMD_LATENCY_S, SPEED_RAMP_KN_S } = require("../static/js/turns.js");
const { sogHoldKn } = require("../static/js/sogorder.js");   // a speed ordered over the ground (2026-11-29)
const { clearanceM, blocked } = require("../static/js/keepouts.js");
// The hold rung snapshots its own latches before writing them (2026-09-22), so a refusal
// can put them back. `slowLieu` is one of them and is READ before anything writes it.
var slowLieu = null;
var planIntent = { why: [] }, notes = [], banners = [], logged = [], violations = null;
var nogo = { ready: true, frame: null, ko: null, buffer: 5 };
var confirmAnswer = true, confirmAsked = 0, lastResume = null, lastContinue = null;

// The guard's own imports, REAL - the rungs are only worth driving against the real assess.
// The real assess, counting the frames that asked it to SEARCH for a deviation (check 23 reads the count).
const guardAssess = (p, v, d, ko, buf, o) => { if (o && o.edge) searchCount++; return G.assess(p, v, d, ko, buf, o); },
      groundVel = G.groundVel, restoreVel = G.restoreVel, guardStandoffM = G.guardStandoffM,
      edgeText = G.edgeText, edgeCapM = G.edgeCapM, GUARD_HORIZON_S = G.HORIZON_S, GUARD_HOLD_S = G.HOLD_S,
      projectRoute = G.projectRoute, leaveFloorM = G.leaveFloorM, GUARD_STEP_S = G.STEP_S;
function escapeCourse() { return null; }        // the helm rung is in_extremis's suite

function fmtDist(m) { return Math.round(m) + " m"; }
function flashNote(m) { notes.push(m); }
function showBanner(t) { banners.push(t); }
function setViolations(v) { violations = v; }
function updateMissionCard() {}
function render() {}
function holdClearAt() { return 12.3; }
// (a tail that ends at a WAIT POINT ships the wait's disc - tailHoldClear, tests/survey_wait.js 24; none is aboard here)
function tailHoldClear(r) { return holdClearAt(r[r.length - 1]); }

// ⚠⚠ THE ROUTER, STUBBED AND STEERABLE. resumeHeldSurvey certifies the run-in with the same
// planner Go-To flies (2026-09-23): after an ESCAPE she is not beside her line any more, and
// the first leg of the remainder runs from wherever the escape left her back toward a waypoint
// chosen before any of it happened. Without this symbol the resume threw inside the handler -
// which 12a caught, because 12a exists for the identical fault one layer down (legClear
// dereferencing a frame that was not there).
//
// ⚠ THE DEFAULT MIRRORS THE REAL CONTRACT and the branches are driven by name, so a check
// that wants a refusal asks for one rather than building a geometry that happens to produce
// it. The real planNogoRoute returns `kr.route.slice(1)` - the start point EXCLUDED, the
// target LAST - and answers {degraded:true} with no model. Get that wrong here and the checks
// below would agree with a resume that prepends the wrong waypoints.
let pinNext = null, pinCalls = [];
function holdOpts() { return {}; }
function planNogoRoute(from, to) {
  pinCalls.push({ from, to });
  if (pinNext) return pinNext;
  if (!nogo.ready || !nogo.ko || !nogo.frame)
    return { route: [{ lat: to.lat, lon: to.lon }], direct: true, degraded: true };
  return { route: [{ lat: to.lat, lon: to.lon }], direct: true, routed: false };
}
function guiConfirm() { confirmAsked++; return Promise.resolve(confirmAnswer); }
globalThis.window = globalThis;
globalThis.fetch = (p, o) => {
  try { logged.push(JSON.parse(o.body)); } catch (e) { /* not a logevent */ }
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }) });
};
// Commands are RECORDED, not stubbed to nothing, so a check can say WHAT was sent and in
// what order rather than only that something was. `refuse` drives the refusal branch.
var sent = [], refuse = null, lost = null;
// ⚠ THE VESSEL'S SIDE OF A COMMAND LANDS AFTER THE REPLY, which is what makes the
// one-at-a-time gate measurable. The page awaits each command; the run state it then reads
// comes from a LATER telemetry frame. Applying it synchronously inside cmd() meant a second
// press could never see the live offer the first press had not yet spent - the harness was
// preventing the very race the gate exists for, and the mutation that removes the gate
// survived because of it. One guard tick per reply models the 4 Hz loop underneath.
function applyReply(p, pr) {
  return pr.then((r) => {
    if (p === "/api/cmd/pause") S.run = "paused";
    if (p === "/api/cmd/start") S.run = "running";
    if (tickGuard) guardHeldOffer();
    return r;
  });
}
function cmd(p, b, iss) {
  // `completion` (3b): an upload's end action, recorded only when asked for - 10b reads its absence, 10c its value
  // `iss` (9b): the source and the reason the order was handed - the page sends them as two request headers - and
  // `release`, the start's supervisor_release, which only an operator's start sends
  sent.push({ p, speed: b && b.speed, route: b && b.route, ...(b && "completion" in b ? { completion: b.completion } : {}),
              iss, release: !!(b && b.supervisor_release) });
  // ⚠ THE HOLD IS MODELED, NOT JUST RECORDED, AND THAT IS WHAT MAKES CHECK 6 REAL. On the
  // vessel `hold` uploads a one-waypoint plan over the survey, so `wp_index` becomes 0 and
  // describes the hold. With a stub that only records, moving markGuardHeld to AFTER the
  // command changes nothing the suite can see - the mutation survives and the check is
  // decoration. Here the index really moves, so a late capture really reads the wrong one.
  if (p === "/api/cmd/hold") window._wpIndex = 0;
  // ⚠⚠ AND THE PAUSE IS MODELED TOO, for exactly the reason the hold is - and its absence
  // made check 15b decoration. On the vessel `pause` sets run to "paused", and
  // resumeHeldSurvey pauses FIRST (review #6). guardHeldOffer matches neither "hold" nor
  // "escape" on a paused boat, so the 4 Hz guard underneath the resume's four round trips
  // spent the very record the resume was handing back - after which its abort banners promise
  // "the remainder is still held" about nothing at all. With a stub that only RECORDED the
  // pause, `run` stayed "running" for the whole sequence and no check could see it.
  // ⚠⚠ AND THE VESSEL REPORTS IT ON A LATER FRAME, NOT ON THE CALL - so these land in
  // the `.then` below rather than here. Written synchronously they closed a window that is
  // open in the real console: between `heldResuming = true` and the pause actually taking
  // effect, `run` still reads "running" and a second press still sees a live offer. With a
  // synchronous model the one-at-a-time gate was UNTESTABLE - its mutation survived because
  // the harness had already made the thing it prevents impossible.
  // ⚠ AND THE GUARD DOES NOT STOP WHILE THE CONSOLE AWAITS. One tick per round trip is the
  // cheapest faithful model of a 4 Hz loop running under four awaited commands: it is what
  // turns "the offer stays up" from a statement about an untouched variable into a statement
  // about a variable something else had a chance to spend.
  // ⚠ THE SUCCESS FIXTURE USED TO BE A BARE {} - the one answer that has neither
  // `ok` nor `error`, and therefore the one this suite could not tell from a failure.
  // That is not a detail: it is WHY the page carried two failure-shaped tests for so
  // long. The fixtures agreed with the bug, so every mutation of it survived here.
  // cmd() answers {ok:true, state:{...}} on success and {ok:false, error, sent, refused}
  // on every failure; a stub that answers anything else is testing a console that does
  // not exist.
  // ⚠⚠ TWO SHAPES OF FAILURE, NOT ONE. Until 2026-09-22 this stub could only answer
  // {refused:true}, so every check in the file reading "a REFUSED command keeps X" was really
  // testing "a FAILED command keeps X" - and the page's asymmetry, which is the whole point
  // (`refused` is the vessel's answer; silence is not an answer), had no case anywhere. The
  // mutation that deletes the lost-reply arm of the edge rung survived a sweep because of it.
  // `lost` names the path whose reply never comes back.
  return applyReply(p, Promise.resolve(lost && lost === p
    ? { ok: false, error: "no answer", sent: true, refused: false }
    : refuse && refuse === p
    ? { ok: false, error: "ARM before uploading a plan", sent: true, refused: true }
    : { ok: true, state: {} }));
}

// A minimal DOM, only as wide as the guard bar. renderGuardBar writes text and display, and
// the checks read them back - which is the only way to tell "the offer is up" from "the code
// that would put it up exists".
const EL = {};
function $(sel) {
  if (sel === "#guardBar" || /^#gb_/.test(sel))
    return EL[sel] || (EL[sel] = { textContent: "", className: "", style: { display: "" } });
  return null;
}

// eslint-disable-next-line no-eval
eval([
  // ⚠ THE STAND-DOWN RELEASE AND THE GOVERNOR'S OWN ANSWER (2026-11-02, HONOLULU) - see ais_avoid.js's own
  // note. Both LIFTED, never stubbed, and check 12a is why: with SUP_RELEASE missing the resume RAISED
  // inside the suite's own no-model scenario and was reported as the console assuming water it cannot chart.
  grabDecl("SUP_RELEASE"),
  grab("govHeldBy"),
  grab("chartedHerPoly"),
  // ⚠ WHAT THOSE TWO CALL, LIFTED EVEN THOUGH NO SCENE HERE REACHES IT YET (2026-11-03). chartedHerPoly's
  // ambiguity test asks koWithoutFeature on the frames its entry reach finds nothing, and a CHARTED try's
  // signature asks aisReportSig; a bundle without them is a bare ReferenceError the moment a scene does reach
  // one - and clearanceGuard's own tryIt SWALLOWS that, which is how a missing constant reddened ten charted
  // checks in ais_avoid today with no stack to say why.
  // ⚠ AND THE WHOLE SHARED SET, not only the two this comment began with (2026-11-03, the third review). Its
  // blast-radius lens reported that this suite and clearance_guard.js lift a changed function without the new
  // names that function calls - today unreached, so green, and a swallowed ReferenceError on the next scene
  // that does reach one. aroundMarginSay and herOnlyModel are the two it named; the rest arrived with this
  // round's fixes, and the same argument covers them.
  grabDecl("_koLessKey"), grab("koWithoutFeature"), grab("aisReportSig"),
  grab("aroundOthers"), grab("aroundLine"), grab("aroundStd"), grab("aroundTail"), grab("aroundTailIsSame"),
  grab("aroundNoOpWhy"),
  // THE FORWARD-STRIKE (2026-11-04): lifted, never stubbed - same as ais_avoid's bundle
  grab("strikePastOccupied"), grab("strikeSay"), grabDecl("STRIKES_MAX"), grab("bankStrike"),
  "function saveMission(){}",
  // THE UNDERWAY SPLICE IS NOT THIS SUITE'S (2026-11-04): a no-op stand-in, so every held scene still reaches
  // the rung it tests - the hold machinery is real here and remains the live fallback; tests/ais_avoid.js
  // drives the real aisAroundUnderwayTick and the real splice.
  "function aisAroundUnderwayTick(){}",
  grab("aroundTrySig"), grab("aroundTriedSame"), grab("aroundMarginSay"), grab("herOnlyModel"),
  // THE AVOIDING FLAG'S OWN RECORD AND READER (2026-11-02, "Create a flag that attaches to the ASV an
  // reads AVOIDING until it's back on line or natural transit"). LIFTED, not stubbed: this suite is where
  // the flag's behavior is asserted, and a stubbed raiser would make its checks about the stub.
  grab("avoidingRaise"), grab("avoidingNow"), grab("rejoinIdxIn"),
  grab("avoidingShown"), grab("avoidingSay"), grab("avoidingForS"), grab("avoidingDur"), grabDecl("AVOID_TIP"),      // everything except the one thing she is getting past (2026-11-02)   // HER when "she" is charted - the model's own poly (2026-11-02)
  grab("govRaiseHeld"),   // the governor's refusal-to-raise, which the speed-zone release banner asks too (2026-11-02)
  grabDecl("RESUME_BACK_LENGTHS"),
  grabDecl("OVERRIDE_GIVE_M"),
  grabDecl("EDGE_REASSESS_MS"),
  grabDecl("GUARD_REASSESS_MS"),
  // ⚠ updateClearance IS THE ONE STUB IN THE BUNDLE, and it is in the bundle rather than at
  // module scope so it assigns to the SAME `clearance` the guard reads. A stub outside would
  // have written a different binding and every rung would have run on a null clearance.
  "function updateClearance(){ clearance = {...clearance, ...__clr}; return clearance; }",
  // review #14: the guard and the governor act only in the SUPERVISING tab. This world is that tab - a view-only
  // one is tests/supervisor_page.js's subject, and it holds that they assess and alarm without commanding.
  "const supervising = () => true;",
  grab("indexedRoute"), grab("lineMark"), grab("markGuardHeld"), grabDecl("HELD_GRACE_MS"), grab("guardHeldOffer"),
  grabDecl("HELD_RESUME_OWNS_MS"), grab("heldResumeOwns"), grab("guardMove"),   // a held resume in flight has her (2026-09-28)
  // the DRAWN-LINE numbering every "line N" now goes through (review #18) - the page's own, not a stub
  grab("lineSetKey"),
  grabDecl("LINE_PART_OFFSET_M"), grabDecl("_drawnLines"), grab("linePartContinues"), grab("drawnLines"),
  grab("lineNo"), grab("lineCount"), grab("linePartTxt"),
  grabDecl("RELEASE_HOLD_MS"),
  "let clearHoldAt = 0;",
  grab("releaseSettled"),
  // ⚠ THE IN-EXTREMIS DWELL (2026-09-19). clearanceGuard calls helmSettled on EVERY
  // frame, above every branch, so a bundle without it is a bare ReferenceError on the first
  // frame of every scenario - which is how this suite failed when the dwell landed.
  grabDecl("HELM_DWELL_MS"),
  "let helmHoldAt = 0;",
  grab("helmSettled"),
  // ⚠ THE HOLD'S OWN RECORD (2026-09-21), and BOTH lines are needed. `holdWant` is READ
  // (`!!holdWant`) before anything assigns it, so without it the hold rung is a bare
  // ReferenceError - the same failure HELM_DWELL_MS caused above. SLOW_ANSWER_MS is the
  // subtler one: `!!holdWant` short-circuits on the FIRST frame of every scenario, so
  // omitting it leaves checks 5-7 green and reddens only the later ones, for a reason that
  // has nothing to do with what they test. (`slowLieu` above it is still an implicit global
  // here: the rung only ever ASSIGNS it in this world, never reads it.)
  grabDecl("SLOW_ANSWER_MS"),
  // ⚠ THE LAUNCH GRANT (2026-09-19): clearanceGuard calls grantNow() every frame, above
  // every branch. No berth is latched in this world, so it returns null and every check here
  // exercises the OPEN regime - which is exactly what this suite should be testing.
  "let grant = null, grantMemo = null, grantEndSay = null;",
  "let startSwing = null;",   // the swing onto her first leg from rest (2026-12-13): currentActivity reads its latch - none in this world
  "let grantStop = null, grantLast = null, grantTrueAt = 0, grantTrueLevel = null;",
  "const logGrantEvent = () => {};",
  "const { berthClearM, berthNeedM, grantFilter, grantProved, grantedFeatures, inCorridor,"
  + " recessionGiveM } = require('../static/js/berth.js');",
  "const GRANT_STANDDOWN_MS = 20000, GUARD_HELM_S = 20;",   // OVERRIDE_GIVE_M is already grabbed above
  "let grantProofAt = 0, grantStallAt = 0;",
  grab("berthAt"), grab("grantMembers"), grab("grantNow"),
  // grantTick is asked every frame, above every branch - the symbol must exist even where no
  // berth is ever latched and it returns at its first line. Both ENDS are needed and they
  // are different functions: stopAtBerth keeps the grant (stall/clock), standDownEnd drops
  // it and holds the helm, and helmStoodDown is what clearanceGuard asks before an escape.
  grab("grantTick"), grab("stopAtBerth"), grab("standDownEnd"),
  grab("helmStoodDown"), grab("endGrant"),
  grabDecl("SPEED_RESEND_MS"), grabDecl("speedWant"), grab("commandSpeed"),
  grab("slowestMakingWayKey"), grab("slowKeyFor"), grab("setMsNow"), grab("makesWayKey"),   // the slow-down that makes way (2026-09-26)
  grab("sogHull"), grab("isSogKey"), grab("sogLimitsKn"), grab("keyTwKn"), grab("keyTwMaxKn"), grab("keyFaster"), grab("restoreSpeed"),   // which keys are over the ground, and their speed through the water (2026-11-29)
  // ... and "already slow" judged by what she is doing, and the slow-down flown as she flies it (2026-10-03)
  H.match(/const IN_CUT_MS = [^;]*;/)[0], grab("cutAge"), grab("cutUnderWay"), grab("slowingOpts"), grab("twNowMs"),
  grab("patClipBufM"),                                                     // the standoff the resume's run-in is routed at (2026-09-26)
  grab("guardOverrideOk"), grabDecl("OVERRIDE_STALE_MS"), grab("guardHazardKey"), grab("aisNearestPoly"), grabDecl("guardKeyLast"),   // the override keyed on the hazard (2026-09-28)
  "const { blockedInfo, legCrossesEN } = require('../static/js/keepouts.js');",
  // the look-ahead's two facts beside the route, and the amend splice at the vessel's index (2026-10-06)
  "let routeCmdsInFlight = 0, legStart = null, lastWpIndex = null;", grab("spliceAt"), "function legStartsHere(){}",
  // which plan a frame says is aboard, and the way out of the buffer she lies in (2026-12-16)
  "let routeCmdSent = null, leaving = null;", grab("routeAboard"), grab("wayOutWalk"), grab("wayOutOf"), grab("leavingBuffer"),
  grab("guardTrack"), grab("guardOnStation"), grab("onStationWhy"), grab("clearanceGuard"),   // on station: the drift (2026-09-30)
  // the AIS keep-outs and the return (2026-09-25) - asked every frame, above every branch
  grab("aisGuardWanted"), grab("aisKeepoutsNow"), grab("aisNearestKind"), grab("aisAvoidOpen"),
  grab("aisReturnTick"), grab("logClient"),
  // the way round a contact that stays (2026-09-27) - asked every frame beside the return; no episode ever
  // opens in this world, so it returns at its first line, and these are the names it would reach
  grabDecl("AIS_AROUND_STEP_M"), grabDecl("AIS_AROUND_NOOP_M"),   // the walk's step, and what "the same place" means (2026-11-03)
  grab("koWithAis"), grab("aisAroundPlan"), grab("aisWalkPast"), grab("aisAroundTick"),
  grab("sameContact"), grab("aisHerPoly"), grab("koRoundHer"), grab("tautRoundHer"),   // the tighter way round (2026-09-28)
  grabDecl("LINE_MATCH_M"), grab("onLineM"), grab("legOfLine"), grab("lineOfLeg"),
  grabDecl("AIS_RETURN_BACK_M"), grabDecl("AIS_RETURN_DWELL_MS"),
  grab("renderGuardBar"), grab("renderHeldBar"), grab("lowLatched"),
  // took() is the page's ONE test for "did the command land?", carried across verbatim.
  // sendSpeed is the one door a speed command reaches the wire by (2026-09-22).
  grab("took"), grab("sendSpeed"), grab("continueAtLow"), grab("resumeHeldSurvey"),
  grab("resumeHeldRun"),
  // the way in's model where none is handed - the chart's and the vessels not under way - and its words (2026-12-07):
  // lifted real beside the caller that reaches them on every press (tests/ais_avoid.js 34 drives them)
  grab("aisMooredClipKeepouts"), grab("wayInKo"), grab("wayInMooredSay"),
  // (2026-11-07) the held bar's way-round words, and the operator's RESUME AT LOW SPEED refused where the way on runs
  // into the chart (resumeRunsInto - the real keepouts.js walk, at the water `sea` says)
  grab("noteAroundRefused"), grab("aroundBarSay"), grab("fmtLevel"), "const sea = { waterOffset: 0 };",
  grabDecl("RESUME_INTO_M"), grabDecl("RESUME_INTO_REACH_M"), grabDecl("RESUME_ESCAPE_STEP_M"), grab("resumeIntoWalk"), grab("resumeEscape"), grab("resumeRunsInto"), grab("refuseResumeInto"),
  "const { firstBlockAlong } = require('../static/js/keepouts.js');",
  // a refusal the planner made is said in the operator's units (planWhy, 2026-10-03) - the page's own
  "const { beyondChartSay } = require('../static/js/passage.js');",
  grab("planWhy"),
  // the hold before a survey (3b): no split is aboard in this world, so every remainder takes the plan's own end
  "let pendingHold = null, __svStart = -1; const surveyStartIdx = () => __svStart;", grab("tailEndsAtHold"),
  "function __setHold(p, i){ pendingHold = p; __svStart = i; }",
  grab("dropHeldSurvey"),
  grab("logGuardLow"),
  grab("resumeBackM"), grab("resumePointOn"), grab("backtrackClear"), grab("alongLineM"),
  // the speed in words (2026-10-09, whole knots): dropCornerSlow and the release note say a key through these
  grab("isStepKey"), grab("spdTxt"), grab("slowestSelectableKey"),
  grab("roleSpeed"), grab("roleSpeedMS"), grab("linePhase"), grab("currentActivity"),
  grab("speedRole"), grab("speedGovernor"),
  // THE LEAD (2026-10-03): speedGovernor asks leadSpeedKey every frame; with no slowdown block on V.VESSEL it answers null at once
  "let govLead = null;", grab("leadSpeedKey"), grab("leadFor"),
  "let zoneHeld = null, zoneRestore = null; const zoneCap = () => null, zoneTrack = () => {}, zoneOnlyGovern = () => null;",   // speed zones (2026-10-16): none in this world - tests/speed_zones.js drives them
  // The one door the escape gives its claim back through (2026-09-22), carried across
  // verbatim so a change to that rule is a change HERE and not in a copy that drifts.
  grab("releaseEscapeClaim"),
  // ⚠ AND THE ONE DOOR THE CORNER SET LEAVES BY (2026-09-22). The edge rung calls it on both
  // arms - a lost reply and an accepted deviation - so a bundle without it is a bare
  // ReferenceError INSIDE the rung's `.then`, where the rung's own
  // `.catch(() => { guardEdgeAt = 0; })` swallows it whole. That is what check 22 was
  // reading: the amend went out, the throw ate the rest of the statement list, and the
  // budget, the arming and the saying all silently did not happen. A swallowed
  // ReferenceError reports as a wrong ANSWER, never as a crash.
  grab("dropCornerSlow"),
  "function __backLengths(){ return RESUME_BACK_LENGTHS; }",
].join("\n"));
var __clr = {};

// EVERY CALL INTO THE SUBJECT IS WRAPPED. A mutation that removes a guard makes the real
// function THROW, and an unguarded call would kill the run before a single FAIL line printed
// - which the mutation runner scores as SURVIVED, strictly worse than the check not existing.
function tryIt(fn) { try { return { v: fn() }; } catch (e) { return { raised: e.message }; } }

// ---- the water: tests/in_extremis.js's pier, 30 m north of the boat ------------------ //
const ref = planeFrame({ lat: 43.07, lon: -70.76 });
const ll = (e, n) => fromEN(e, n, ref);
function wall(n0) {
  const r = [{ e: -400, n: n0 }, { e: 400, n: n0 },
             { e: 400, n: n0 + 300 }, { e: -400, n: n0 + 300 }];
  return { polys: [{ ring: r, bb: bbOf(r), kind: "a dock / pier" }],
           lines: [], points: [], marks: [], sys: [], chans: [] };
}
const PIER = wall(30);
// A 400 m survey line running due EAST, 0 m north - the boat runs along it at the pier's foot.
const LINE_E = { a: ll(-200, 0), b: ll(200, 0) };

// The boat standing INTO the pier at a given speed, on a survey, with a route left to fly.
// ⚠ NO HEADING IS PUBLISHED, WHICH IS WHY THE STRAIGHT-LINE PROJECTION IS THE MODEL HERE -
// guardTrack answers null without one, and that is the regime in_extremis pinned its levels
// in. A route-following projection is a different question and has its own suite.
function standingIn(sogKn) {
  mission = { lines: [LINE_E], waypoints: [LINE_E.a, LINE_E.b],
              speeds: { transit: "high", turn: "low", survey: "survey" }, approach_radius_m: 2 };
  S = { armed: true, estop: false, run: "running", behavior: "survey",
        status: { cog_deg: 0, sog_kn: sogKn, heading_deg: null,
                  env_set_deg: 0, env_set_kn: 0, holding: false, drifting: false } };
  asv = ll(0, 0);
  runLineIdx = 0;
  // ⚠ THE NEXT LINE 120 m SOUTH, CLEAR OF THE PIER AND OF 15f's WALL (2026-11-07). It was 60 m NORTH - inside the pier, which runs from
  // 30 m to 330 m north - so the remainder's hop to it ran INTO the pier: a plan no punch could have made, and the very
  // case the operator's RESUME AT LOW SPEED now refuses (resumeRunsInto; checks 15j-15n drive it, that geometry
  // included). The checks of the resume itself want a remainder the chart lets her fly.
  runRoute = [ll(-200, 0), LINE_E.b, ll(200, -120), ll(-200, -120)];
  window._wpIndex = 1;                                    // one leg flown, three to go
  nogo = { ready: true, frame: ref, ko: PIER, buffer: 5 };
  __clr = { m: 25, kind: "a dock / pier", info: { kind: "a dock / pier" } };
  clearance = { m: 25, kind: "a dock / pier", closing: true, slowed: false, prev: null,
                info: { kind: "a dock / pier" } };
  guardLevel = "clear"; guardOverride = null; guardHeld = null;
  // ⚠ THE HOLD RUNG'S PER-EPISODE RECORD GOES BACK TOO. The page clears both where it clears
  // guardOverride; a fixture that did not would start its episode with the hold already
  // "acted" and the rung would command nothing - the harness leaking, not the subject.
  guardActedAt = 0; holdWant = null;
  resumeSlow = false; commandedSpeed = null; edgeSpentM = 999;
  guardEdgeAt = 0; edgeCount = 0; refuse = null; edgeSearchAt = 0;
  sent = []; notes = []; banners = []; logged = []; planIntent = { why: [] };
}

// ── THE OTHER WATER: a pier east of e = 0, and a route with a corner that fouls it ────
// ⚠ A SECOND FIXTURE, BECAUSE standingIn CANNOT REACH THE EDGE RUNG AT ALL. It publishes no
// heading (guardTrack answers null) and it spends the whole deviation budget on purpose
// (edgeSpentM = 999), which is how the rung stayed undriven by every suite that had the
// bundle to drive it: tests/track_edge.js owns the deviation but only greps the page's text.
// The geometry is track_edge check 27's - four waypoints, and the corner that must move is
// the THIRD, not the leg the boat is on.
const PIER_E = (() => {
  const r = [{ e: 0, n: -20 }, { e: 60, n: -20 }, { e: 60, n: 20 }, { e: 0, n: 20 }];
  return { polys: [{ ring: r, bb: bbOf(r), kind: "a dock / pier" }],
           lines: [], points: [], marks: [], sys: [], chans: [] };
})();
const FOUR = [{ e: -105, n: 0 }, { e: -105, n: 15 }, { e: -7, n: 15 }, { e: -7, n: 80 }];
function deviating() {
  mission = { lines: [], waypoints: [], speeds: { transit: "high", turn: "low", survey: "survey" },
              approach_radius_m: 2 };
  S = { armed: true, estop: false, run: "running", behavior: "survey",
        status: { cog_deg: 90, sog_kn: 7.0, heading_deg: 90,
                  env_set_deg: 0, env_set_kn: 0, holding: false, drifting: false } };
  asv = ll(-120, 0);
  runLineIdx = -1;
  runRoute = FOUR.map(w => ll(w.e, w.n));
  window._wpIndex = 0;
  nogo = { ready: true, frame: ref, ko: PIER_E, buffer: 5 };
  __clr = { m: 30, kind: "a dock / pier", info: { kind: "a dock / pier" } };
  clearance = { m: 30, kind: "a dock / pier", closing: true, slowed: false, prev: null,
                info: { kind: "a dock / pier" } };
  guardLevel = "clear"; guardOverride = null; guardHeld = null;
  guardActedAt = 0; holdWant = null;
  resumeSlow = false; commandedSpeed = null;
  edgeSpentM = 0; edgeCount = 0; guardEdgeAt = 0; refuse = null;   // the budget is UNSPENT here
  edgeSearchAt = 0;                                                 // ... and the search is due (2026-09-26)
  sent = []; notes = []; banners = []; logged = []; planIntent = { why: [] };
}

console.log("The guard stopped the survey, and the operator has to be able to carry on slowly:");

// ── 1-2. THE OFFER EXISTS, AND IT IS THE FIRST ONE ─────────────────────────────────
// The cautious answer goes before the full-speed one. An operator reaching for the only
// button on a bar is not choosing between them.
{
  const low = H.indexOf('id="gb_low"'), pro = H.indexOf('id="gb_proceed"');
  check("1. the guard bar carries a LOW-SPEED offer, ahead of the full-speed PROCEED",
        () => low > 0 && pro > low,
        () => "gb_low at " + low + ", gb_proceed at " + pro + " - PROCEED restores the "
            + "SURVEY speed, and past a feature the operator can see that is not what "
            + "\"keep going\" means");
  const title = (H.slice(low, H.indexOf("</button>", low)).match(/title="([^"]*)"/) || [])[1] || "";
  check("2. ... and it says what it stops doing, and what it does not stop doing",
        () => /stops STOPPING/.test(title) && /LOW speed/.test(title)
              && /watching/.test(title) && /helm in extremis/.test(title),
        () => "\"" + title.slice(0, 90) + "...\" - an override whose label does not bound "
            + "itself is read as switching the guard off");
}

// ── 3-4. THE BAR, DRIVEN ───────────────────────────────────────────────────────────
{
  standingIn(6);
  const shown = (lvl) => { renderGuardBar({ level: lvl, why: "x" }, clearance);
                           return { bar: EL["#guardBar"].style.display,
                                    low: EL["#gb_low"].style.display,
                                    text: EL["#gb_low"].textContent }; };
  const atSlow = shown("slow"), atHold = shown("hold"), atEdge = shown("edge");
  S.armed = false; const unarmed = shown("hold"); S.armed = true;
  check("3. the offer stands at the two rungs that impede the boat, and nowhere else",
        () => atSlow.low === "" && atHold.low === "" && atEdge.low === "none"
              && unarmed.low === "none",
        () => "slow " + (atSlow.low || "shown") + " / hold " + (atHold.low || "shown")
            + " / edge " + atEdge.low + " / unarmed " + unarmed.low + " - a deviation IS "
            + "forward progress, so offering it there teaches the operator to press it out "
            + "of habit before the one that matters");

  // ⚠ THE STATE THE BAR USED TO MISS ENTIRELY. Once she is station-keeping the ladder reads
  // CLEAR - the hold rung is only reached when the drift-only track is clear, which is what
  // stopping produces - so the bar went out and nothing said the survey was over.
  guardHeld = { route: runRoute.slice(), idx: 1, mark: { line: 0 }, at: null,
                kind: "a dock / pier", clearM: 25.0, t: Date.now() };
  S.behavior = "hold"; S.status.holding = true;
  renderGuardBar(null, clearance);
  const held = { bar: EL["#guardBar"].style.display, low: EL["#gb_low"].textContent,
                 rung: EL["#gb_rung"].textContent, why: EL["#gb_why"].textContent,
                 drop: EL["#gb_drop"].style.display };
  check("4. a survey the guard has already stopped keeps the bar up, and says how much is left",
        () => held.bar === "block" && /RESUME SURVEY AT LOW/.test(held.low)
              && /SURVEY HELD/.test(held.rung) && /3 waypoints unflown/.test(held.why)
              && /a dock \/ pier/.test(held.why) && held.drop === "",
        () => "\"" + held.rung + " - " + held.why + "\" - a bar that only said \"holding\" "
            + "would be asking the operator to choose between re-running the lot and "
            + "abandoning it without telling them which");
  guardHeld = null;
}

// ── 5-7. THE CAPTURE, DRIVEN THROUGH THE REAL RUNG ─────────────────────────────────
// ⚠ DRIVEN, BECAUSE READING THE RUNG'S TEXT PROVES NOTHING ABOUT ORDER. The whole value of
// the capture is that it happens in the frame BEFORE the hold command, while `_wpIndex`
// still counts the survey; a check that greps for `markGuardHeld(c)` passes just as happily
// with the call after the command.
{
  standingIn(6);
  const r = tryIt(() => clearanceGuard());
  const paths = sent.map(x => x.p);
  check("5. the HOLD rung fires on this fixture, and keeps the survey before it stops it",
        () => !r.raised && paths.includes("/api/cmd/hold") && !!guardHeld
              && guardHeld.route.length === 4 && guardHeld.idx === 1,
        () => (r.raised ? "RAISED " + r.raised + " - " : "")
            + "sent " + JSON.stringify(paths) + "; kept " + (guardHeld ? guardHeld.route.length
            + " waypoints from index " + guardHeld.idx : "NOTHING") + ". The hold uploads a "
            + "one-waypoint plan over the survey, so what is not kept here is gone");

  // The index is the fact that matters: after the hold, `wp_index` is 0 of 1 and describes
  // the hold point. A capture taken a moment later says the survey had nothing flown.
  check("6. ... at the index the SURVEY was at, not the one the hold leaves behind",
        () => guardHeld.idx === 1 && guardHeld.route[0] !== undefined
              && distTo(guardHeld.route[1], LINE_E.b) < 0.5
              && !!guardHeld.mark && guardHeld.mark.line === 0,
        () => "index " + guardHeld.idx + " of " + guardHeld.route.length + ", on line "
            + (guardHeld.mark ? guardHeld.mark.line + 1 : "--") + " - captured after the "
            + "command, the same code reads index 0 of the hold and offers to re-run the "
            + "whole survey");

  standingIn(6); S.behavior = "goto";
  tryIt(() => clearanceGuard());
  const afterGoto = guardHeld;
  standingIn(6); window._wpIndex = 4;             // the last waypoint is flown
  tryIt(() => clearanceGuard());
  const afterDone = guardHeld;
  // ⚠⚠ THIS CHECK WAS SPLIT, NOT DELETED (2026-11-02). It asserted two things in one sentence and only one of
  // them is still true. "Nothing unflown" stands, and its reason stands with it: offering to resume a survey
  // with no remainder would upload an empty plan. "Not a survey" does NOT - Andy: "yes, any contact including
  // charted on legs too", so a Go-To, an RTH or a transit held for a CHARTED feature is now banked exactly as
  // one held for a contact is, and handed back by its own command (resumeHeldLeg). A leg being re-commandable
  // in one click was the old argument for banking nothing; it is not an argument for making the operator do it.
  check("7. nothing is kept for a run with nothing unflown - offering to \"resume\" a survey with no remainder "
        + "would upload an empty plan",
        () => afterDone === null,
        "the last waypoint is flown, so there is no remainder to bank");
  check("7b. ... but a LEG held for a charted feature IS kept now, as one held for a contact always was: the "
        + "record is the leg's, so the console can route round the feature and hand the leg back by its own "
        + "command instead of waiting for the operator (2026-11-02)",
        () => !!afterGoto && !!afterGoto.leg && afterGoto.leg.behavior === "goto",
        () => "record " + JSON.stringify(afterGoto && {leg: afterGoto.leg, idx: afterGoto.idx,
              wpts: afterGoto.route && afterGoto.route.length}));
}

// ── 8. THE OFFER IS ABOUT THE BOAT IN FRONT OF THE OPERATOR ────────────────────────
{
  standingIn(6); tryIt(() => clearanceGuard());
  const kept = guardHeld;
  S.behavior = "hold"; S.status.holding = true;
  const live = guardHeldOffer();
  // 8f (2026-09-27): a mismatching frame INSIDE the record's own command round trip is withheld, not spent -
  // the frame before the command took effect is not the situation changing (KLEOS: the survey banked at the
  // escape was gone by the next frame). Aged past HELD_GRACE_MS, a Stop spends it exactly as it always did.
  S.run = "running"; S.behavior = "survey";
  const insideGrace = guardHeldOffer(), keptInGrace = guardHeld;
  S.behavior = "hold";
  check("8f. a frame that reads 'survey' within HELD_GRACE_MS of the record being banked WITHHOLDS the offer and does not spend it",
        !!kept && insideGrace === null && keptInGrace === kept,
        "a survey frame 0 s after the bank -> " + (insideGrace ? "OFFERED" : "withheld") + ", record " + (keptInGrace === kept ? "kept" : "SPENT"));
  guardHeld.t -= 10000;                            // the record is ten seconds old now: the grace is over
  S.run = "stopped";
  const stopped = guardHeldOffer();
  const cleared = guardHeld;
  // and a behavior change is the other way the situation stops being this one: an RTH or a
  // Go-To is a different command, and the survey it captured is not what the boat is doing
  // any more.
  // ⚠⚠ THE ESCAPE USED TO BE IN THAT LIST AND IS NOT ANY MORE (2026-09-23). It was the one
  // member of it that had taken the survey away WITHOUT the operator asking for anything, so
  // "a different command" was never true of it - nobody commanded it. Clearing the record
  // there is what left a live survey with no way back; see 8d0-8d1 below, and the escape rung
  // in the page. RTH and Go-To are still exactly as they were, which is what 8b0 pins.
  standingIn(6); tryIt(() => clearanceGuard());
  S.behavior = "hold"; S.status.holding = true;
  const held2 = guardHeldOffer();
  guardHeld.t -= 10000;                            // past the grace (8f)
  S.behavior = "rth";                       // still running, but a different command
  const onRth = guardHeldOffer();
  // ...and the console has to be able to COMMAND before it offers to
  standingIn(6); tryIt(() => clearanceGuard());
  S.behavior = "hold"; S.status.holding = true;
  S.armed = false;  const unarmed = guardHeldOffer(), survivesUnarmed = guardHeld;
  S.armed = true; S.estop = true;  const stopped2 = guardHeldOffer();
  S.estop = false;
  check("8b0. an RTH or Go-To is a different command, and clears the offer with it",
        !!held2 && onRth === null,
        "behavior 'hold' -> offer stands; behavior 'rth' -> " + (onRth ? "STILL THERE" : "cleared")
        + ". Only the guard's own hold is the situation this offer is about");
  check("8b1. ... and a disarmed or e-stopped console is not offered a resume it cannot send",
        unarmed === null && stopped2 === null && !!survivesUnarmed,
        "disarmed -> " + (unarmed ? "OFFERED" : "withheld") + ", e-stopped -> "
        + (stopped2 ? "OFFERED" : "withheld") + "; the capture itself survives ("
        + (survivesUnarmed ? "yes" : "NO") + ") because disarming is not the situation changing");

  // The #b_hold handler, sliced from its own line to the end of its arrow body, so the
  // check below can ask WHERE its statements sit relative to the gate.
  const BHOLD = H.slice(H.indexOf('$("#b_hold").onclick'),
                        H.indexOf("// (Go-To and Set Home are rows"));
  check("8. the offer stands only while she is still holding under the guard's hold",
        () => !!kept && live === kept && stopped === null && cleared === null
              // ⚠ ANCHORED ON THE PROPERTY, NOT THE ORDER. This matched
              // `guardHeld=null; cmd("/api/cmd/hold"` - the clear immediately BEFORE the
              // post - which stopped being true on 2026-09-22 when the handler moved its
              // clears PAST the reply (a refused Hold must not wipe the plan she is still
              // flying). What this check is about is that the operator's OWN Hold clears
              // the offer BY NAME, because the state cannot tell it from the guard's.
              // ⚠ The clear is CONDITIONAL now - `if(guardHeld === was.held) guardHeld = null;`
              // - so that an accepted Hold cannot erase an offer a command made during its
              // own round trip. The property is unchanged: this button clears the offer BY
              // NAME, past the gate.
              // ⚠⚠ THE GATE MUST EXIST BEFORE ITS POSITION MEANS ANYTHING. Written as
              // `... > BHOLD.indexOf("took(r)")` this passed for the very revert it exists to
              // catch: delete the gate and the token goes with it, indexOf answers -1, and
              // every real offset beats -1. A check whose failure mode is "the thing I am
              // looking for is absent" must say so, not treat absence as a free pass.
              && /guardHeld\s*=\s*null/.test(BHOLD) && /cmd\("\/api\/cmd\/hold"/.test(BHOLD)
              && BHOLD.indexOf("took(r)") >= 0
              && BHOLD.search(/guardHeld\s*=\s*null/) > BHOLD.indexOf("took(r)"),
        "Stop, Start, Upload, RTH, Go-To and a spawn all change run/behavior/holding, so "
        + "each clears this by not matching rather than by remembering to. The operator's "
        + "OWN Hold looks identical from here, so that button clears it by name");
}

// ── 8b-8c. THE TWO WAYS THE CAPTURE WAS BEING THROWN AWAY (both live, 2026-09-10) ──────
{
  standingIn(6); tryIt(() => clearanceGuard());
  const kept = guardHeld;

  // ⚠ THE ARRIVAL GAP. A hold command uploads a one-waypoint plan and STARTS it; the vessel
  // reports `holding` only once it has ARRIVED. Andy's log: commanded 12:39:00, station-
  // keeping at 12:39:05 - five seconds in which behavior is "hold" and holding is false. The
  // offer used to demand `holding`, so the very next telemetry frame spent the record.
  S.behavior = "hold"; S.status.holding = false; S.run = "running";
  const inGap = guardHeldOffer();
  const stillThere = guardHeld;
  S.status.holding = true;
  const arrived = guardHeldOffer();
  check("8b. the offer survives the ARRIVAL GAP, where behavior is hold and holding is not yet",
        !!kept && inGap === kept && stillThere === kept && arrived === kept,
        "commanded -> " + (inGap ? "offer stands" : "OFFER GONE") + "; arrived -> "
        + (arrived ? "offer stands" : "OFFER GONE") + ". Five seconds of `holding === false` "
        + "is the state the offer is most needed in, not a state to discard it in");
  // ⚠ A PAUSED HOLD IS STILL THE HOLD (2026-09-27): Andy paused a boat the guard was holding for a
  // contact, and the pause spent the banked survey - nothing left to resume from. The automatic returns
  // wait while she is paused (ais_avoid 13).
  S.run = "paused"; S.behavior = "hold";
  const pausedHold = guardHeldOffer();
  S.run = "running";
  check("8e. ... and a PAUSED hold keeps it too - the operator's pause on a station-keeping boat is not the situation changing",
        !!kept && pausedHold === kept && guardHeld === kept,
        "paused on the hold -> " + (pausedHold ? "offer stands" : "OFFER GONE"));

  // ⚠ AND THE SECOND FIRING. The hold rung fired three times in five seconds as the
  // clearance closed (25.4 -> 24.0 -> 21.3 m). By the third, behavior was already "hold", so
  // markGuardHeld returned early - after the `guardHeld = null` on its own first line had
  // already spent what the FIRST call captured.
  const before = guardHeld;
  tryIt(() => markGuardHeld({m: 21.3, kind: "a dock / pier"}));
  check("8c. ... and a second hold firing does not spend what the first one captured",
        guardHeld === before && !!guardHeld && guardHeld.route.length === 4,
        "markGuardHeld called again with behavior already 'hold' -> "
        + (guardHeld ? guardHeld.route.length + " waypoints still held" : "NOTHING HELD")
        + ". A function that gives up has to leave what it found alone");

  // ⚠ 8d IS THE ACCEPTANCE HALF OF THE HOLD RETRY (2026-09-21), and it belongs HERE rather
  // than beside its sibling in clearance_guard.js because that world's cmd stub only RECORDS
  // - S.behavior never becomes "hold" there, so every frame in it is the refused case and a
  // retry that ignored the vessel's answer would survive its mutation run untouched. It did.
  // Here the hold is MODELED, so this is the only place the console can be caught re-uploading
  // a hold over the boat's own hold plan, once a second, for as long as she lies there.
  {
    standingIn(6);
    const first = tryIt(() => clearanceGuard());
    const sentFirst = sent.map(x => x.p).filter(p => p === "/api/cmd/hold").length;
    // the vessel takes it, and says so - the same predicate the offer above trusts
    S = { ...S, behavior: "hold" };
    sent = [];
    // far past SLOW_ANSWER_MS: if the retry were judged on the clock alone it would fire here
    const realNow = Date.now;
    Date.now = () => realNow() + 60000;
    tryIt(() => clearanceGuard());
    tryIt(() => clearanceGuard());
    Date.now = realNow;
    const after = sent.map(x => x.p).filter(p => p === "/api/cmd/hold").length;
    check("8d. ... and a hold the vessel HAS taken is not re-sent - the retry reads her answer, "
          + "not the clock",
          () => !first.raised && sentFirst === 1 && after === 0,
          () => "first frame sent " + sentFirst + " hold(s); two further frames a minute later, "
              + "with behavior already 'hold', sent " + after
              + ". A retry gated on the deadline alone would upload a fresh one-waypoint plan "
              + "over the boat's own hold plan for as long as she lay there");
  }
}

// ── 8d. THE ESCAPE KEEPS THE SURVEY TOO ──
// Andy, 2026-09-23, mid-incident: *"the asv ran away from shore without an option for user to
// refuse the change or return to survey. there is no provided option to correct this issue."*
//
// ⚠⚠ THE HOLD RUNG BANKED THE REMAINDER AND THE ESCAPE RUNG BANKED NOTHING, and the offer
// then SPENT what was banked: its gate nulled the record on any state that did not read
// `behavior === "hold"`, and an escape is such a state. So the one rung that both takes the
// survey away AND drives her a long way from it was the one rung with no way back.
{
  standingIn(6); tryIt(() => clearanceGuard());
  const kept = guardHeld;
  // She is being STEERED. The bar tests this offer above every rung, so an offer standing
  // here would paint "SURVEY HELD" over the red IN EXTREMIS bar on the frames that matter.
  S.behavior = "escape"; S.status.holding = false;
  const midEscape = guardHeldOffer();
  const survived = guardHeld;
  // ... and once the vessel says she has arrived, it stands.
  S.status.holding = true;
  const onStation = guardHeldOffer();
  check("8d0. an escape no longer spends the survey it has just taken away",
        () => !!kept && onStation === kept,
        "the capture survives the escape and is offered once she is on station"
          + (onStation === kept ? "" : " - IT WAS SPENT")
          + ". Before this the gate read `behavior === \"hold\"` alone, so an escape cleared "
          + "it on the very next frame and the remainder existed nowhere at all");
  check("8d1. ... and 'not yet' is not 'never': withheld while she steers, NOT destroyed",
        () => midEscape === null && survived === kept,
        "mid-escape the offer is " + (midEscape ? "UP - over the top of IN EXTREMIS" : "withheld")
          + " and the record is " + (survived === kept ? "intact" : "GONE")
          + ". Two questions - is this still the boat in front of the operator, and should it "
          + "be offered on THIS frame - that used to be one statement");
  // THE CONTROL, and it is what stops 8d0 reading as "nothing clears the offer any more":
  // a commanded motion still spends it, exactly as 8b0 pins for RTH.
  standingIn(6); tryIt(() => clearanceGuard());
  guardHeld.t -= 10000;                            // past the grace (8f): the record is not inside its own round trip
  S.behavior = "goto"; S.status.holding = true;
  const onGoto = guardHeldOffer();
  check("8d2. ... and a COMMANDED motion still spends it - the escape is the exception, not the rule",
        () => onGoto === null && guardHeld === null,
        "behavior 'goto' -> " + (onGoto ? "STILL OFFERED" : "cleared")
          + ". The escape is the one motion nobody asked for, which is why it alone keeps the "
          + "record; a Go-To is the operator commanding her somewhere else");
  // ⚠⚠ AND IT MUST NOT OUTRANK A LIVE INTERVENTION, which is the one thing this bar's
  // position makes easy to get wrong. It is tested FIRST in renderGuardBar - above the R15
  // stand-down, above a standing grant, above every rung - so while she sits at the escape
  // point it drew over the top of the red one. That window is not hypothetical: `guardTrack`
  // bails on `st.holding`, so the phantom one-waypoint projection stops the moment she
  // arrives, the honest drift-only projection returns, the level rates `helm` AGAIN, and the
  // rung's own comment puts the SECOND escape of an episode one HELM_DWELL later. The
  // operator would have been reading "SURVEY HELD — LOITERING" on the exact frames the
  // console was deciding to drive her off at high speed again.
  standingIn(6); tryIt(() => clearanceGuard());
  S.behavior = "escape"; S.status.holding = true; asv = ll(0, -90);
  tryIt(() => renderGuardBar({ level: "helm", why: "the drift alone enters" }, clearance));
  const atHelm = EL["#gb_rung"].textContent;
  const keptThrough = guardHeld;
  // ... and the moment the ladder comes off helm it is offered again, from the same record.
  tryIt(() => renderGuardBar({ level: "slow", why: "x" }, clearance));
  const offHelm = EL["#gb_rung"].textContent;
  check("8d4. ... and it never outranks a live HELM rung — the red bar owns those frames",
        () => /HELM/.test(atHelm) && !/SURVEY HELD/.test(atHelm)
              && /SURVEY HELD/.test(offHelm)
              // ⚠ DEFERRED, NOT SPENT: the survey has to survive the frames it is not drawn on
              && !!keptThrough && guardHeld === keptThrough,
        "at helm the bar reads \"" + atHelm + "\" and one rung down \"" + offHelm
          + "\", with the record " + (guardHeld ? "intact" : "SPENT")
          + " throughout — an intervention in progress owns this bar, and the way back waits");

  // And the bar has to say which rung it was, because the two situations do not look alike.
  standingIn(6); tryIt(() => clearanceGuard());
  S.behavior = "escape"; S.status.holding = true; asv = ll(0, -90);
  tryIt(() => renderGuardBar(null, clearance));
  const rung = EL["#gb_rung"].textContent, why = EL["#gb_why"].textContent;
  check("8d3. ... and the bar says she was STEERED clear, not stopped where she stood",
        () => /STEERED CLEAR/.test(rung) && /took the helm/.test(why)
              && !/is station-keeping/.test(why) && /from where she left the line/.test(why),
        "the bar reads \"" + rung + " — " + why + "\" - after an escape "
          + "\"the console stopped the survey and is station-keeping\" would describe a boat "
          + "that is not the one in front of the operator, and the distance she was driven is "
          + "what decides whether resuming is a short run back or a long one");
}

// ── 9-15. THE RESUME, DRIVEN ───────────────────────────────────────────────────────
async function resumeFrom(opts) {
  opts = opts || {};
  standingIn(6);
  // the route aboard when the guard holds her (2026-11-07: 15j drives the fixture's old north line, inside the pier)
  if (opts.route) { runRoute = opts.route.slice(); S.wp_total = runRoute.length; }
  if (opts.lines) mission = { ...mission, lines: opts.lines.slice() };   // the survey's lines, for the line beyond (15j3)
  // THE HOLD BEFORE A SURVEY (3b): the plan aboard was split at a held survey whose start is `holdAt` - the plan gets
  // that start as a waypoint and the pending hold points at it, as the split's own upload leaves them.
  if (opts.holdAt) { mission.waypoints = [...mission.waypoints, opts.holdAt]; __setHold({ sv: "S2", at: 1 }, mission.waypoints.length - 1); }
  else __setHold(null, -1);
  tryIt(() => clearanceGuard());                  // the real rung makes the real capture
  // ⚠ AFTER AN ESCAPE SHE IS NOT WHERE SHE STOPPED. The hold leaves her a few meters off
  // her own line; the escape DRIVES her clear at the vessel's high speed and leaves her
  // station-keeping somewhere she has never surveyed - so the run-in to the remainder is a
  // different leg entirely, and `escapeThrottle` is standing when it starts.
  S.behavior = opts.escape ? "escape" : "hold";
  S.status.holding = true; S.run = "running";
  asv = opts.escape ? ll(0, -90) : ll(0, 0);
  escapeThrottle = !!opts.escape;
  pinNext = opts.pin || null; pinCalls = [];
  tickGuard = false;
  if (opts.ko) nogo = { ...nogo, ko: opts.ko };
  if (opts.noModel) nogo = { ...nogo, ready: false, frame: null, ko: null };
  refuse = opts.refuse || null;
  sent = []; notes = []; banners = []; logged = []; planIntent = { why: [] };
  const ov = [];
  const before = sent.length;
  // ⚠ WRAPPED, BECAUSE THE FAULT 12a TESTS FOR IS A THROW. legClear dereferences the frame,
  // so the no-model mutation raises inside the subject - and an unwrapped await here kills
  // the run before a single FAIL line prints, which a runner reading stdout scores as
  // SURVIVED. A harness that cannot survive the fault it tests for cannot report it.
  let raised = null;
  // ⚠ ARMED ONLY ACROSS THE SUBJECT, not across the fixture's own setup. standingIn()
  // drives the real hold rung, which posts /api/cmd/hold - and a guard tick on THAT command
  // would run before the capture exists.
  if (opts.before) opts.before();                 // the scene's last word before the press (15j2: a contact's hold)
  tickGuard = true;
  try { await resumeHeldSurvey(); } catch(e) { raised = e.message; }
  finally { tickGuard = false; }
  refuse = null;
  const up = sent.find(x => x.p === "/api/cmd/upload");
  return { paths: sent.map(x => x.p), sent, up, notes, banners, logged, ov, before, raised };
}
(async () => {
  const back = 12 * 7.71;                                     // 92.5 m on this hull
  const r = await resumeFrom();

  // ⚠ THE PAUSE IS THE SAFETY HALF. `upload_plan` clears `_holding` and sets the speed to
  // the TRANSIT role while `_running` is still true from the hold - so an upload to a
  // station-keeping boat releases her, at the fastest role, before the Start that was
  // meant to release her is ever sent.
  check("9. she is PAUSED before the remainder is uploaded, and started after it",
        () => r.paths.indexOf("/api/cmd/pause") === 0
              && r.paths.indexOf("/api/cmd/pause") < r.paths.indexOf("/api/cmd/upload")
              && r.paths.indexOf("/api/cmd/upload") < r.paths.indexOf("/api/cmd/speed")
              && r.paths.indexOf("/api/cmd/speed") < r.paths.indexOf("/api/cmd/start")
              && r.sent.find(x => x.p === "/api/cmd/speed").speed === "low",
        () => JSON.stringify(r.paths) + ", the speed being '"
            + (r.sent.find(x => x.p === "/api/cmd/speed") || {}).speed + "'. Without the "
            + "pause she takes off at the transit speed the moment the upload lands"
            + (r.raised ? "; THREW " + r.raised : "") + (r.banners.length ? "; banners " + JSON.stringify(r.banners) : ""));

  // 9b. WHO GAVE IT (2026-12-13, the plan of 2026-12-12): the RESUME on the guard bar is the operator's press - every one
  // of its four orders says so, and names the button - and its Start, the operator's, releases a stand-down (the
  // console's own return carries "resume" and releases none: tests/ais_avoid.js 3g). Two facts, both true here.
  const who9 = ["/api/cmd/pause", "/api/cmd/upload", "/api/cmd/speed", "/api/cmd/start"].map((q) => r.sent.find((x) => x.p === q));
  check("9b. ... and each of the four says the operator gave it - RESUME the held survey on the guard bar - its Start "
        + "releasing a stand-down, as only an operator's start does",
        () => who9.every((x) => x && x.iss && x.iss.src === "operator" && x.iss.why === "RESUME the held survey on the guard bar")
              && who9[3].release === true && who9.slice(0, 3).every((x) => x.release === false),
        () => JSON.stringify(who9.map((x) => x && [x.p, x.iss, x.release])));

  const rte = (r.up && r.up.route) || [];
  check("10. it uploads the REMAINDER, not the survey",
        () => rte.length === 4 && distTo(rte[1], LINE_E.b) < 0.5,
        () => "uploaded " + rte.length + " waypoints - the 3 she had left plus the rejoin "
            + "point. Uploading all 4 of the original would re-run the flown part; "
            + "uploading nothing at all is the state this feature exists to end");

  // 10b-10c. THE HOLD BEFORE A SURVEY (sequenced surveys 3b, 2026-10-02). A plan split at a held survey ends at that
  // survey's start in a LOITER; a guard-held resume of the way there re-uploads the remainder, and without the
  // loiter it would take the End of plan setting - RTH - and chain home from the point she was told to wait at.
  check("10b. with no hold pending the remainder asks for no end action of its own - the plan's setting applies",
        () => !!r.up && !("completion" in r.up), () => JSON.stringify(r.up && r.up.completion));
  const HELD_AT = ll(-200, -120);                            // the route aboard ends there: the held survey's start
  const rh = await resumeFrom({ holdAt: HELD_AT });
  __setHold(null, -1);
  check("10c. a remainder that ENDS at the start of the survey the plan was split for keeps the LOITER there",
        () => !!rh.up && rh.up.completion === "loiter" && distTo(rh.up.route[rh.up.route.length - 1], HELD_AT) < 0.5,
        () => JSON.stringify(rh.up && { completion: rh.up.completion, n: rh.up.route.length }));

  check("11. ... with the rejoin point first, twelve boat lengths back down her line",
        () => rte.length === 4 && Math.abs(alongLineM(LINE_E, rte[0]) - (200 - back)) < 0.5
              && __backLengths() === 12,
        () => "she was 200.0 m along a 400 m line and rejoins at "
            + alongLineM(LINE_E, rte[0]).toFixed(1) + " m - " + back.toFixed(1)
            + " m back over water she has already surveyed, so the new coverage overlaps "
            + "the old before it reaches the hole the hold left");

  // A wall right across the water she would back through. Real keep-outs, real legClear.
  const foulKo = { polys: [PIER.polys[0],
                   // WEST of her, because west is the way back: she is at e=0, 200 m along
                   // a line that starts at e=-200, and rejoins at e=-92.5.
                   (() => { const q = [{ e: -130, n: -30 }, { e: -80, n: -30 },
                                       { e: -80, n: 30 }, { e: -130, n: 30 }];
                            return { ring: q, bb: bbOf(q), kind: "land" }; })()],
                   lines: [], points: [], marks: [], sys: [], chans: [] };
  const foul = await resumeFrom({ ko: foulKo });
  const foulRte = (foul.up && foul.up.route) || [];
  check("12. a foul way back gives up the BACKTRACK, and never the resume",
        () => foul.paths.includes("/api/cmd/start") && foulRte.length === 3
              && foul.notes.join(" ").includes("WITHOUT the backtrack"),
        () => "with a keep-out across the way back she uploaded " + foulRte.length
            + " waypoints (the remainder, no rejoin point) and said \""
            + (foul.notes[0] || "") + "\" - the survey resumes either way; it is the "
            + "backtrack that is given up");

  // ⚠ AND "NO CHART" IS NOT "CLEAR". legClear dereferences the frame in its first line, so
  // a resume pressed while the model is being rebuilt - a port change, a fresh extract -
  // used to throw inside the handler and the button did nothing at all, silently, on a
  // safety path. The answer where there is no model is the same as where the water is foul.
  const blind = await resumeFrom({ noModel: true });
  check("12a. no keep-out model is not a clear way back either — and never a throw",
        () => !blind.raised && blind.paths.includes("/api/cmd/start")
              && ((blind.up && blind.up.route) || []).length === 3
              && blind.notes.join(" ").includes("could not be certified"),
        () => (blind.raised ? "RAISED \"" + blind.raised + "\" - " : "")
            + "with the model unloaded she sent " + JSON.stringify(blind.paths) + " and said \""
            + (blind.notes[0] || "") + "\" - the console cannot certify water it has no chart "
            + "for, and a resume is not the moment to start assuming");

  check("12b. ... and she is held at LOW either way, backtrack or no",
        () => resumeSlow === true
              && foul.sent.some(x => x.p === "/api/cmd/speed" && x.speed === "low")
              && r.sent.some(x => x.p === "/api/cmd/speed" && x.speed === "low"),
        "a resume past a hazard the console wanted to stop for is cautious whether or not "
        + "there was a line to back down");

  check("13. the drawn route is re-pointed at what was actually uploaded",
        () => runRoute.length === 3 && runUnsafe.length === 0,
        () => "runRoute is " + runRoute.length + " waypoints - the upload restarted "
            + "`wp_index` at zero, so a drawn route still holding the whole survey would "
            + "index every card and every derived figure into the wrong leg");

  const bad = await resumeFrom({ refuse: "/api/cmd/upload" });
  check("14. a refused upload puts her back on station rather than leaving her drifting",
        () => bad.paths.includes("/api/cmd/hold")
              && bad.paths.indexOf("/api/cmd/hold") > bad.paths.indexOf("/api/cmd/upload")
              && !bad.paths.includes("/api/cmd/start")
              && guardOverride === null && resumeSlow === false && !!guardHeld
              && bad.banners.join(" ").includes("COULD NOT RESUME"),
        () => "sent " + JSON.stringify(bad.paths) + " - she is paused beside the very "
            + "feature the console stopped her off, and a paused boat does not "
            + "station-keep, it drifts. The offer stays up: " + (guardHeld ? "yes" : "NO"));
  // 14w. WHO GAVE THE HOLD-BACK (2026-12-13): the hold that puts her back on station after a refused upload is part of the
  // operator's press - the same source - and says why: the remainder was not taken.
  // (and 15b's, below: a resume whose LOW was refused does not start - its hold says so)
  const holdBack = bad.sent.filter((x) => x.p === "/api/cmd/hold").pop();
  check("14w. ... and that hold says the operator's press gave it, and why - back on station: the remainder was not taken",
        () => !!holdBack && !!holdBack.iss && holdBack.iss.src === "operator" && holdBack.iss.why === "back on station: the remainder was not taken",
        () => JSON.stringify(holdBack && holdBack.iss));

  // ⚠ BEFORE THE FIRST COMMAND, or the guard re-holds her inside a frame and the button
  // reads as broken rather than as refused.
  const ok = await resumeFrom();
  lastResume = ok;
  check("15. the override is recorded before anything is commanded",
        () => !!guardOverride && guardOverride.slow === true
              && H.indexOf("guardOverride = {t: Date.now(), level: \"hold\"")
                 < H.indexOf('await cmd("/api/cmd/pause"'),   // (its source follows since 2026-12-13)
        () => "override " + JSON.stringify(guardOverride) + " - the hazard has not moved, "
            + "and the guard runs on every telemetry frame");

  // 15b. EACH STEP HAS TO LAND BEFORE THE NEXT GOES (review #6). The resume sent Start after a
  // LOW it never checked: refused, she resumed beside the feature at whatever speed the upload
  // left, the banner said LOW, and the override stopped the guard from holding her.
  // PROVEN BY MUTATION, sidecar ASV_HTML: resumeHeldSurvey ignores a refused LOW -> 15b (killed).
  const noLow = await resumeFrom({ refuse: "/api/cmd/speed" });
  check("15b. a resume whose LOW is refused does NOT start - she is put back on station, the offer stays",
        () => !noLow.paths.includes("/api/cmd/start")
              && noLow.paths.lastIndexOf("/api/cmd/hold") > noLow.paths.indexOf("/api/cmd/speed")
              && noLow.banners.some(b => /COULD NOT RESUME/.test(b)) && !!guardHeld,
        () => JSON.stringify(noLow.paths) + "; offer still up: " + !!guardHeld);
  const holdBack15 = noLow.sent.filter((x) => x.p === "/api/cmd/hold").pop();
  check("15b2. ... and that hold says the operator's press gave it, and why - back on station: the resume did not start",
        () => !!holdBack15 && !!holdBack15.iss && holdBack15.iss.src === "operator"
              && holdBack15.iss.why === "back on station: the resume did not start",
        () => JSON.stringify(holdBack15 && holdBack15.iss));
  // ── 15e-15h. RESUMING FROM AN ESCAPE ──
  // ⚠⚠ THE ESCAPE'S CLAIM ON THE THROTTLE OUTLIVED ITS EPISODE. escapeThrottle is released
  // by "a manual speed change, a fresh run or a Stop, and a commanded motion the vessel TOOK -
  // and by nothing else", and this resume was none of those. The Mission card says in its own
  // words that the claim "holds until you command her somewhere"; re-uploading the survey and
  // starting it IS commanding her somewhere, so leaving it set made that sentence false.
  const esc = await resumeFrom({ escape: true });
  check("15e. resuming the survey ends the escape's claim on the throttle",
        () => esc.paths.includes("/api/cmd/start") && escapeThrottle === false,
        () => "escapeThrottle " + escapeThrottle + " after a resume that reached "
            + JSON.stringify(esc.paths.slice(-2)) + " - and it was TRUE going in, which is "
            + "what makes this an observation rather than a default");

  // ⚠⚠ THE WAY BACK IS NOT THE WAY SHE CAME. The backtrack test covers the few meters down
  // her own line. After an escape the first leg of the remainder runs from wherever the escape
  // left her - here 90 m off - back toward a waypoint chosen before any of it happened, which
  // is back toward the thing she was steered off. Nothing certified that leg.
  const wallKo = { polys: [PIER.polys[0],
                   (() => { const q = [{ e: -60, n: -70 }, { e: 60, n: -70 },
                                       { e: 60, n: -50 }, { e: -60, n: -50 }];
                            return { ring: q, bb: bbOf(q), kind: "land" }; })()],
                   lines: [], points: [], marks: [], sys: [], chans: [] };
  const via = ll(-150, -60);
  const routed = await resumeFrom({ escape: true, ko: wallKo,
                                    pin: { route: [via, ll(-92.5, 0)], routed: true } });
  const rRte = (routed.up && routed.up.route) || [];
  check("15f. ... so the run-in is routed with the same planner Go-To flies",
        () => pinCalls.length === 1 && rRte.length > 0
              && Math.abs(rRte[0].lat - via.lat) < 1e-9 && Math.abs(rRte[0].lon - via.lon) < 1e-9,
        () => "the router was asked " + pinCalls.length + " time(s) and its detour waypoint is "
            + "first in the uploaded route of " + rRte.length + " - before this the remainder "
            + "went up untouched and she drove the direct line back through " + "the wall");

  // ⚠ AND WHERE THERE IS NO WAY IN, IT SAYS SO AND KEEPS THE REMAINDER. A refusal that also
  // threw the survey away would be the original defect again, one step further on.
  const noWay = await resumeFrom({ escape: true, ko: wallKo,
                                   pin: { error: "no clear route to the target — every path "
                                                 + "crosses land" } });
  check("15g. ... and where it cannot find one, the resume REFUSES and the remainder stands",
        () => !noWay.paths.includes("/api/cmd/upload")
              && noWay.banners.some(b => /CANNOT RESUME FROM HERE/.test(b)) && !!guardHeld,
        () => "sent " + JSON.stringify(noWay.paths) + "; offer still up: " + !!guardHeld
            + " - she stays station-keeping with the survey still held, which is the whole "
            + "point of having kept it");

  // ⚠ AND A CLEAR LEG IS NOT ROUTED AT ALL - the pairing that stops 15b passing for a
  // resume that routes everything, including the hold case it must leave alone.
  const plain = await resumeFrom();
  check("15h. ... and a hold resume, still beside her own line, asks no router at all",
        () => pinCalls.length === 0 && plain.paths.includes("/api/cmd/start"),
        () => "the router was asked " + pinCalls.length + " time(s) on a hold resume - the "
            + "run-in certification is for the leg an ESCAPE creates, and a boat that never "
            + "moved does not need one");

  // ⚠⚠ ONE AT A TIME, AND THE WINDOW IS FOUR AWAITED ROUND TRIPS WIDE. A second press
  // - or the guard's own helm rung firing again, which the escape rung puts 1.5 s after the
  // first - would pause an already-paused boat and upload a SECOND copy of the remainder over
  // the first, with two interleaved sequences racing to set runRoute. The flag that stops the
  // resume spending its own record does double duty here.
  //
  // ⚠ THIS CHECK EXISTS BECAUSE THE MUTATION SURVIVED. The re-entrancy guard was written
  // with the rest of the fix and nothing tested it, so removing it changed no result - which
  // by this repo's own rule means the guard was either wrong or unmeasured. It was unmeasured.
  standingIn(6); tryIt(() => clearanceGuard());
  S.behavior = "hold"; S.status.holding = true; S.run = "running";
  asv = ll(0, 0); sent = []; notes = []; banners = []; pinCalls = [];
  tickGuard = true;
  const firstPress = resumeHeldSurvey();          // not awaited: it is mid-flight
  const secondPress = resumeHeldSurvey();         // ... and this lands on top of it
  await firstPress; await secondPress;
  tickGuard = false;
  const uploads = sent.filter(x => x.p === "/api/cmd/upload").length;
  const pauses = sent.filter(x => x.p === "/api/cmd/pause").length;
  check("15i. two presses run ONE resume, not two racing sequences",
        () => uploads === 1 && pauses === 1,
        "the pair sent " + pauses + " pause(s) and " + uploads + " upload(s) - without the "
          + "one-at-a-time gate the second press pauses an already-paused boat and uploads a "
          + "second copy of the remainder over the first, both races writing runRoute");

  // ── 15j-15n. RESUME AT LOW SPEED INTO THE CHART (2026-11-07, D) ──
  // ⚠⚠ Andy's S1 at Castine, 12:56-13:00: held at line 9's west-end turn for a shoal the falling tide had raised into
  // it, he pressed RESUME AT LOW SPEED three times, and each press backed her up 92 m and handed her the same remainder
  // with the override and LOW - down the same line into the same turn, where the guard held her again. The override
  // lets the same hazard pass at LOW; it does not make a shoal deep. The press is refused now where the remainder
  // itself runs INTO a charted keep-out at the water now (resumeRunsInto), and says what to do instead.
  // The fixture's OLD plan (before 2026-11-07) is the refusal case: its next line lay 60 m north, inside the pier.
  const NORTH = [ll(-200, 0), LINE_E.b, ll(200, 60), ll(-200, 60)];
  const into = await resumeFrom({ route: NORTH });
  const lr = into.logged.filter(e => e && e.kind === "resume_low_refused").map(e => e.data);
  const bInto = into.banners.join(" | ");
  check("15j. the operator's RESUME AT LOW SPEED is REFUSED where the remainder she would be handed back runs INTO a "
        + "charted keep-out (the hop to the next line, into the pier): nothing commanded, no override recorded, no LOW "
        + "latched, the remainder still held - and the banner says what, how far, at what water, and what to do",
        () => into.paths.length === 0 && guardOverride === null && resumeSlow === false && !!guardHeld
              && /^⚠ NOT RESUMED AT LOW SPEED — the survey she would be handed back runs INTO a dock \/ pier 20\d m from her \(4\d\d m along the way on\), at the water now \(\+0\.00 m\): at LOW she would be driven into it, or held again at it\. /.test(bInto)
              // ⚠ NO LINE IS OFFERED THAT THE WALK DID NOT FIND (review 2026-11-07), and in the console's own words:
              // the button is ROUTE ROUND HER NOW, offered here because the hold is a CHARTED one
              && /No later line of the survey runs clear of the chart at the water now, so none is offered to resume beyond it; ROUTE ROUND HER NOW on this bar tries the way round it; or Stop and punch the survey again at the water it will be flown in\. She is still station-keeping and the remainder is still held\.$/.test(bInto)
              && !/Right-click/.test(bInto) && !!(aisAvoid && aisAvoid.chart),
        () => "sent " + JSON.stringify(into.paths) + ", override " + JSON.stringify(guardOverride) + ", LOW " + resumeSlow
            + ", held " + !!guardHeld + ", charted hold " + !!(aisAvoid && aisAvoid.chart) + "; banners " + bInto.slice(0, 520));
  // HOW FAR FROM HER as well as along the way on (review 2026-11-07): the walk runs from her through the backtrack, so
  // "414 m on" was the distance she would be driven, not where the pier is - which is 202 m from her, here
  const offJ = Math.hypot(200, 29);
  check("15k. ... and it is in the session log: what it runs into, how far along the way on AND how far from her, at "
        + "what water, and where",
        () => lr.length === 1 && lr[0].kind === "a dock / pier" && lr[0].dist_m > 300 && lr[0].dist_m < 420
              && Math.abs(lr[0].off_m - offJ) <= 2 && lr[0].off_m < lr[0].dist_m
              && lr[0].water_m === 0 && lr[0].at && Number.isFinite(lr[0].at.lat) && lr[0].beyond === null,
        () => JSON.stringify(lr) + " (from her expected ~" + offJ.toFixed(0) + " m; logged kinds "
            + JSON.stringify(into.logged.map(e => e && e.kind)) + ")");
  // 15j2 (review 2026-11-07, D8). ... and a hold for a CONTACT is not offered ROUTE ROUND HER NOW for the chart: its way
  // round walks past her, which is not what the remainder runs into
  const intoC = await resumeFrom({ route: NORTH, before: () => { if (aisAvoid) aisAvoid.chart = null; } });
  const bC = intoC.banners.join(" | ");
  check("15j2. ... and on a hold that is not a charted one, ROUTE ROUND HER NOW is not offered - the refusal stands "
        + "and says the rest",
        () => intoC.paths.length === 0 && /^⚠ NOT RESUMED AT LOW SPEED — /.test(bC)
              && !/ROUTE ROUND/.test(bC) && /so none is offered to resume beyond it; or Stop and punch the survey again/.test(bC),
        () => "sent " + JSON.stringify(intoC.paths) + "; banners " + bC.slice(0, 520));
  // 15j3 (review 2026-11-07, D6). ... and where the walk DOES find a line beyond, it names it, with the menu row's own
  // words: the hop north runs into the pier, the line after it (120 m south, back west) is clear
  const LINE_S = { a: ll(200, -60), b: ll(-200, -60) };
  const intoB = await resumeFrom({ route: [ll(-200, 0), LINE_E.b, ll(200, 60), LINE_S.a, LINE_S.b], lines: [LINE_E, LINE_S] });
  const bB = intoB.banners.join(" | ");
  const lrB = intoB.logged.filter(e => e && e.kind === "resume_low_refused").map(e => e.data);
  check("15j3. ... and where a later line runs clear it is named - 'Right-click line " + lineNo(1) + ", beyond it, and "
        + "Resume from here' (the menu row's own words), then ROUTE ROUND HER NOW - and logged as the line beyond",
        () => intoB.paths.length === 0
              && new RegExp("Right-click line " + lineNo(1) + ", beyond it, and Resume from here - the way in is routed round it; or ROUTE ROUND HER NOW on this bar; or Stop and punch the survey again at the water it will be flown in\\.").test(bB)
              && !/Resume survey here/.test(bB) && lrB.length === 1 && lrB[0].beyond === lineNo(1),
        () => "sent " + JSON.stringify(intoB.paths) + "; logged " + JSON.stringify(lrB) + "; banners " + bB.slice(0, 520));
  // the pair is check 9 (the same press, the fixture's plan clear of the pier, resumes), named here so a reader of 15j
  // sees it was not the press switched off - and asked again on this very fixture, now
  const clear = await resumeFrom();
  check("15k2. ... while the same press on a remainder CLEAR of the chart resumes as it always did (9-14)",
        () => clear.paths.includes("/api/cmd/start") && !clear.banners.some(b => /NOT RESUMED AT LOW SPEED/.test(b))
              && !clear.logged.some(e => e && e.kind === "resume_low_refused"),
        () => "sent " + JSON.stringify(clear.paths) + "; banners " + JSON.stringify(clear.banners.map(b => b.slice(0, 70))));
  // A BOAT ALREADY INSIDE ONE is not being driven into it: getting her out is the way in's to answer, and it does
  const rockRing = [{ e: -3, n: -3 }, { e: 3, n: -3 }, { e: 3, n: 3 }, { e: -3, n: 3 }];
  const inRock = { polys: [PIER.polys[0], { ring: rockRing, bb: bbOf(rockRing), kind: "a charted rock" }],
                   lines: [], points: [], marks: [], sys: [], chans: [] };
  const inside = await resumeFrom({ ko: inRock, pin: { route: [LINE_E.b], routed: true } });
  check("15l. ... and a boat already INSIDE a keep-out (standing in a rock) is not refused by it - the press resumes, "
        + "the way in being what gets her out",
        () => inside.paths.includes("/api/cmd/start") && !inside.banners.some(b => /NOT RESUMED AT LOW SPEED/.test(b)),
        () => "sent " + JSON.stringify(inside.paths) + "; banners " + JSON.stringify(inside.banners.map(b => b.slice(0, 90))));
  // ⚠ IT WALKS THE ROUTE THE PRESS WOULD UPLOAD, the way in's detour included - not the straight run in it replaces.
  // After an escape (15f's scene) the straight line from where she is to the rejoin point crosses the wall; the router
  // routes round it, and the press must go - the way on beyond the rejoin point is clear.
  const viaD = ll(-150, -60);
  const wallKoD = { polys: [PIER.polys[0],
                    (() => { const q = [{ e: -60, n: -70 }, { e: 60, n: -70 }, { e: 60, n: -50 }, { e: -60, n: -50 }];
                             return { ring: q, bb: bbOf(q), kind: "land" }; })()],
                    lines: [], points: [], marks: [], sys: [], chans: [] };
  const routedD = await resumeFrom({ escape: true, ko: wallKoD, pin: { route: [viaD, ll(-92.5, 0)], routed: true } });
  check("15m. ... and it judges the route the press would UPLOAD - the way in's detour, not the straight run in it "
        + "replaces: after an escape, a straight line back that crosses land is routed round and the press goes",
        () => routedD.paths.includes("/api/cmd/start") && !routedD.banners.some(b => /NOT RESUMED AT LOW SPEED/.test(b))
              && routedD.up && distTo(routedD.up.route[0], viaD) < 0.5,
        () => "sent " + JSON.stringify(routedD.paths) + "; first wpt " + JSON.stringify(routedD.up && routedD.up.route[0])
            + "; banners " + JSON.stringify(routedD.banners.map(b => b.slice(0, 90))));
  // AND THE CONSOLE'S OWN RESUMES ARE NOT REFUSED BY IT: the AIS return and a way round carry no override and no LOW,
  // and a way round's way in is routed round what stopped her (resumeRunsInto is asked of the operator's press alone)
  check("15n. ... and only the operator's press asks it: the console's own return and way round (auto / at) do not",
        () => /if\(!auto && !at\)\{\s*const into = resumeRunsInto\(backFrom, tail, g\.mark \? g\.mark\.line : null\);/.test(grab("resumeHeldRun"))
              && /if\(!auto && !at\)\{\s*const into = resumeRunsInto\(from, tail, null\);/.test(grab("resumeHeldLeg")),
        "the gate's text in both resumes");
  // 15o. THE WALK ITSELF, on his S1's shape: line 1 runs east to e = 200, the turn swings out through a shoal to line 2
  // running west at n = -60. Found in the turn, past the line's end; and the line offered beyond it is line 2, the
  // first coverage line after it whose own run is clear - while the same remainder with the turn clear of the shoal
  // is not refused at all.
  {
    standingIn(6);
    const SR = [{ e: 222, n: -45 }, { e: 262, n: -45 }, { e: 262, n: -15 }, { e: 222, n: -15 }];
    nogo = { ...nogo, ko: { polys: [{ ring: SR, bb: bbOf(SR), kind: "a charted shoal" }],
                            lines: [], points: [], marks: [], sys: [], chans: [] } };
    const LINE_2 = { a: ll(200, -60), b: ll(-200, -60) };
    mission = { ...mission, lines: [LINE_E, LINE_2] };
    const rO = resumeRunsInto(ll(100, 0), [LINE_E.b, ll(240, -30), LINE_2.a, LINE_2.b], 0);
    const clearO = resumeRunsInto(ll(100, 0), [LINE_E.b, LINE_2.a, LINE_2.b], 0);
    // THE REACH: a shoal on line 3, past the end of the first coverage line after hers, is the way on's to meet when she
    // gets there (the guard holds her for it then) - a press refused for it would refuse every resume of a long survey
    // whose far lines a low tide fouls somewhere
    const LINE_3 = { a: ll(-200, -120), b: ll(200, -120) };
    const S3 = [{ e: -20, n: -130 }, { e: 20, n: -130 }, { e: 20, n: -110 }, { e: -20, n: -110 }];
    nogo = { ...nogo, ko: { polys: [{ ring: S3, bb: bbOf(S3), kind: "a charted shoal" }],
                            lines: [], points: [], marks: [], sys: [], chans: [] } };
    mission = { ...mission, lines: [LINE_E, LINE_2, LINE_3] };
    const farO = resumeRunsInto(ll(100, 0), [LINE_E.b, LINE_2.a, LINE_2.b, LINE_3.a, LINE_3.b], 0);
    // ... and the line OFFERED beyond is one that does not itself run in: the turn's shoal AND one across line 2, so the
    // line offered is line 3 (offering line 2 would offer a resume this very refusal would refuse)
    const S2 = [{ e: -20, n: -70 }, { e: 20, n: -70 }, { e: 20, n: -50 }, { e: -20, n: -50 }];
    nogo = { ...nogo, ko: { polys: [{ ring: SR, bb: bbOf(SR), kind: "a charted shoal" }, { ring: S2, bb: bbOf(S2), kind: "a charted shoal" }],
                            lines: [], points: [], marks: [], sys: [], chans: [] } };
    const rO2 = resumeRunsInto(ll(100, 0), [LINE_E.b, ll(240, -30), LINE_2.a, LINE_2.b, LINE_3.a, LINE_3.b], 0);
    check("15o. resumeRunsInto finds a shoal in the TURN past the held line's end, how far on, and offers line 2 beyond "
          + "it (the first coverage line after it whose own run is clear) - line 3 when line 2 runs into a shoal too; "
          + "the same remainder with the turn clear of the shoal is not refused - nor one whose only shoal lies on "
          + "line 3, past the end of the next line",
          () => !!rO && rO.info && rO.info.kind === "a charted shoal" && rO.distM > 110 && rO.distM < 140
                && rO.beyond === lineNo(1) && clearO === null && farO === null
                && !!rO2 && rO2.beyond === lineNo(2) && Math.abs(rO2.distM - rO.distM) < 0.5,
          () => JSON.stringify(rO && { kind: rO.info && rO.info.kind, distM: Math.round(rO.distM), beyond: rO.beyond })
              + " (line 2 is " + lineNo(1) + "); clear turn -> " + JSON.stringify(clearO)
              + "; a shoal on line 3 -> " + JSON.stringify(farO && { distM: Math.round(farO.distM) })
              + "; line 2 fouled too -> beyond " + JSON.stringify(rO2 && rO2.beyond) + " (line 3 is " + lineNo(2) + ")");
    // 15o2 (review 2026-11-07, D5). THE LINE OFFERED IS ONE WHOSE WHOLE RUN IS CLEAR - the line, the turn out of it and
    // the line after - not its own leg alone: line 2 is clear, but the turn from it to line 3 swings through a shoal, so
    // a resume there would be refused by this very test; the line offered is line 3
    const ST = [{ e: -250, n: -105 }, { e: -210, n: -105 }, { e: -210, n: -75 }, { e: -250, n: -75 }];
    nogo = { ...nogo, ko: { polys: [{ ring: SR, bb: bbOf(SR), kind: "a charted shoal" }, { ring: ST, bb: bbOf(ST), kind: "a charted shoal" }],
                            lines: [], points: [], marks: [], sys: [], chans: [] } };
    mission = { ...mission, lines: [LINE_E, LINE_2, LINE_3] };
    const rT = resumeRunsInto(ll(100, 0), [LINE_E.b, ll(240, -30), LINE_2.a, LINE_2.b, ll(-230, -90), LINE_3.a, LINE_3.b], 0);
    const rT0 = resumeRunsInto(ll(100, 0), [LINE_E.b, ll(240, -30), LINE_2.a, LINE_2.b, LINE_3.a, LINE_3.b], 0);
    check("15o2. ... and the line offered beyond is one whose WHOLE run is clear - the turn out of line 2 running into a "
          + "shoal, line 3 is offered, not line 2 (whose own leg alone is clear); with that turn clear, line 2",
          () => !!rT && rT.beyond === lineNo(2) && !!rT0 && rT0.beyond === lineNo(1),
          () => "turn out of line 2 fouled -> beyond " + JSON.stringify(rT && rT.beyond) + " (line 3 is " + lineNo(2)
              + "); clear -> " + JSON.stringify(rT0 && rT0.beyond) + " (line 2 is " + lineNo(1) + ")");
    // 15l2 (review 2026-11-07, D4). A BOAT ALREADY INSIDE ONE IS WALKED FROM WHERE SHE LEAVES IT - not excused the whole way
    // on: standing in a 3 m rock, the remainder whose hop runs into the pier is refused for the PIER (the way out of
    // the rock is not asked), how far on counted from her; the same remainder clear of the pier is not refused; and a
    // way on that never leaves the rock within the reach is the way in's to answer
    // 3.5 m, OFF the 2 m sample grid: an escape judged at no buffer stops 0.5 m outside it, which the walk's own 1 m
    // buffer then reads as the rock - so the escape and the walk must ask the same buffer, or she is refused for what she leaves
    const RK = [{ e: -3.5, n: -3.5 }, { e: 3.5, n: -3.5 }, { e: 3.5, n: 3.5 }, { e: -3.5, n: 3.5 }];
    const rockKo = (extra) => ({ polys: [{ ring: RK, bb: bbOf(RK), kind: "a charted rock" }, ...(extra || [])],
                                 lines: [], points: [], marks: [], sys: [], chans: [] });
    mission = { ...mission, lines: [LINE_E] };
    nogo = { ...nogo, ko: rockKo([PIER.polys[0]]) };
    const rR = resumeRunsInto(ll(0, 0), [LINE_E.b, ll(200, 60)], 0);
    const rR0 = resumeRunsInto(ll(0, 0), [LINE_E.b, ll(200, -60)], 0);
    const BIG = [{ e: -500, n: -500 }, { e: 500, n: -500 }, { e: 500, n: 500 }, { e: -500, n: 500 }];
    nogo = { ...nogo, ko: { polys: [{ ring: BIG, bb: bbOf(BIG), kind: "a charted shoal" }], lines: [], points: [], marks: [], sys: [], chans: [] } };
    const rIn = resumeRunsInto(ll(0, 0), [LINE_E.b, ll(200, 60)], 0);
    check("15l2. ... a boat INSIDE a rock is walked from where she leaves it: the hop into the pier beyond is refused, "
          + "for the pier, its distance counted from her - a way on clear past the rock is not, and one that never "
          + "leaves the keep-out is not judged here",
          () => !!rR && rR.info && rR.info.kind === "a dock / pier" && rR.distM > 220 && rR.distM < 235
                && rR0 === null && rIn === null,
          () => "in the rock, the hop north -> " + JSON.stringify(rR && { kind: rR.info && rR.info.kind, distM: Math.round(rR.distM) })
              + "; the hop south -> " + JSON.stringify(rR0) + "; never out -> " + JSON.stringify(rIn));
    // 15l3 (the third review, 2026-11-07). THE WAY OUT IS NOT A WAY THROUGH: 0.5 m beside a pier drawn as a LINE, she is
    // "inside" its 1 m, and the escape stepped 2 m at a time asking only whether each step's END was clear - so a way on
    // straight across the pier stepped over it, landed clear on the far side, and the walk from there found nothing. Each
    // step is now asked whether it CROSSES the keep-out: the way across is refused for the pier; the way away from it is not
    const PL = [{ e: -50, n: 0 }, { e: 50, n: 0 }];
    nogo = { ...nogo, ko: { polys: [], lines: [{ pts: PL, bb: bbOf(PL), kind: "a dock / pier" }], points: [], marks: [], sys: [], chans: [] } };
    mission = { ...mission, lines: [] };
    const rX = resumeRunsInto(ll(0, 0.5), [ll(0, -200)], null);
    const rX0 = resumeRunsInto(ll(0, 0.5), [ll(0, 200)], null);
    check("15l3. ... and a boat 0.5 m beside a pier drawn as a line, the way on straight ACROSS it, is refused for the pier "
          + "- the way out of its 1 m does not step over it - while the way on away from it is not refused",
          () => !!rX && rX.info && rX.info.kind === "a dock / pier" && rX.distM >= 0 && rX.distM < 3 && rX0 === null,
          () => "across -> " + JSON.stringify(rX && { kind: rX.info && rX.info.kind, distM: Math.round(rX.distM * 10) / 10 })
              + "; away -> " + JSON.stringify(rX0));
  }

  finish();
})();

// ⚠ EVERYTHING BELOW RUNS AFTER THE DRIVEN BLOCK, WHICH IS ASYNC. A hoisted declaration,
// called from that block's tail - because a suite that prints its verdict while its driven
// checks are still pending has not reached one.
function finish() {

// ── 16-17. WHAT THE FORCE ACTUALLY SUPPRESSES ──────────────────────────────────────
// Two overrides, one record. A full PROCEED suppresses both rungs that impede the boat; a
// CONTINUE AT LOW suppresses only the one that STOPS it - "keep surveying, slowly" is not
// "keep surveying at survey speed", and the console must not read it as such.
{
  // ⚠ guardLevel STAYS "clear" IN ALL SIX RUNS, AND THE FIRST CUT DID NOT. Setting it to
  // "hold" for the overridden runs made `escalated` false, so those runs sent nothing for a
  // reason that had nothing to do with the override - and the CONTROL mutation (a LOW
  // override that suppresses the hold as well) walked straight through a green check. The
  // detail line had been printing the evidence all along: `none` acted, `low` and `full`
  // were both empty, and they were not the same experiment.
  const drive = (over, sogKn) => {
    standingIn(sogKn);
    guardOverride = over ? { t: Date.now(), level: "hold", clearM: 25, slow: over === "low" }
                         : null;
    guardLevel = "clear";
    tryIt(() => clearanceGuard());
    return sent.map(x => x.p + (x.speed ? ":" + x.speed : ""));
  };
  const holdNone = drive(null, 6),  holdLow = drive("low", 6),  holdFull = drive("full", 6);
  const slowNone = drive(null, 1.5), slowLow = drive("low", 1.5), slowFull = drive("full", 1.5);
  check("16. a LOW override stops the STOPPING, and a full PROCEED stops the slowing too",
        () => holdNone.includes("/api/cmd/hold")
              && !holdLow.includes("/api/cmd/hold") && !holdFull.includes("/api/cmd/hold")
              && slowNone.includes("/api/cmd/speed:low")
              && slowLow.includes("/api/cmd/speed:low")
              && !slowFull.includes("/api/cmd/speed:low"),
        () => "hold rung: none " + JSON.stringify(holdNone) + " / low "
            + JSON.stringify(holdLow) + " / full " + JSON.stringify(holdFull)
            + "  |  slow rung: none " + JSON.stringify(slowNone) + " / low "
            + JSON.stringify(slowLow) + " / full " + JSON.stringify(slowFull));

  // ⚠ THE LOW IS THE OPERATOR'S, NOT THE GUARD'S. Left as `clearance.slowed`, the guard's
  // own release restores the SURVEY speed the moment the water reads clear - undoing the
  // instruction without the operator touching anything.
  standingIn(6);
  clearance.slowed = true; guardLevel = "slow";
  tryIt(() => continueAtLow());
  lastContinue = { banners: banners.slice(), logged: logged.slice(), why: planIntent.why.slice() };
  check("17. the throttle passes from the safety ladder to the operator, not back to the role",
        () => clearance.slowed === false && resumeSlow === true
              && !!guardOverride && guardOverride.slow === true
              && sent.some(x => x.p === "/api/cmd/speed" && x.speed === "low"),
        () => "slowed=" + clearance.slowed + ", resumeSlow=" + resumeSlow
            + " - two flags meaning \"low\", and only one of them survives the guard "
            + "reading clear. It has to be the operator's");
}

// ── 18. LOW UNTIL THE OPERATOR SAYS OTHERWISE ──────────────────────────────────────
{
  standingIn(6);
  S.status.holding = false; S.behavior = "survey"; runLineIdx = 0; curTurn = -1;
  clearance.slowed = false; commandedSpeed = null; resumeSlow = false; sent = [];
  const governed = speedGovernor();
  const freeSent = sent.filter(x => x.p === "/api/cmd/speed").length;
  resumeSlow = true; commandedSpeed = null; sent = [];
  const held = speedGovernor();
  const heldSent = sent.filter(x => x.p === "/api/cmd/speed").length;
  check("18. the governor stands down while the low-speed hold is set",
        () => governed !== null && freeSent === 1 && held === null && heldSent === 0,
        () => "ordinary frame -> commands '" + governed + "' (" + freeSent + " sent); with "
            + "the hold set -> " + held + " (" + heldSent + " sent). It is the same flag the "
            + "pause resume takes, released the same one way - a manual role-speed change "
            + "(tests/pause_resume.js 14)");
  resumeSlow = false;

  // ⚠⚠ 18a. AND IT STANDS DOWN WHEN THE PAGE CANNOT SAY WHICH LINE SHE IS ON. `indexedRoute()`
  // answers null on a page loaded mid-run - it never held `runRoute` and cannot get it back.
  // Every READOUT prints that as "--" or as a row saying so; the SPEED path must not print
  // it as a number, and left alone it would, by the quietest route on the page:
  // currentLegLine answers -1, so `runLineIdx` and `curTurn` stay -1, and currentActivity
  // falls through to "between coverage regions", whose role is TRANSIT. The governor would
  // command 6.0 kn on coverage lines being surveyed at 3.0, and through reversals the
  // planner fitted at the 1.5 kn turn radius - with `turnSlowAt` unreachable because the
  // role never equals "turn". "Cannot say" must never resolve as the fastest speed.
  {
    S.status.holding = false; S.behavior = "survey"; runLineIdx = 0; curTurn = -1;
    clearance.slowed = false; resumeSlow = false; escapeThrottle = false;
    const drawn = runRoute.slice();
    commandedSpeed = null; sent = [];
    const held = speedGovernor();                       // the page that DID upload
    const heldSent = sent.filter(x => x.p === "/api/cmd/speed").length;
    runRoute = null;                                    // ...and the same frame after a reload
    mission.waypoints = drawn.slice(0, 2);              // a shorter drawn plan
    S = { ...S, wp_total: drawn.length + 12 };          // ...against a route she is flying
    commandedSpeed = null; sent = [];
    const lost = speedGovernor();
    const lostSent = sent.filter(x => x.p === "/api/cmd/speed").length;
    runRoute = drawn;
    check("18a. the governor stands down on a page that does not hold the route the vessel's "
          + "index counts into - it does not fall through to the TRANSIT speed",
          () => held !== null && heldSent === 1 && lost === null && lostSent === 0,
          () => "the uploading page commands '" + held + "' (" + heldSent + " sent); the "
              + "same frame on a reloaded page -> " + lost + " (" + lostSent + " sent). "
              + "Without the stand-down it commands the TRANSIT role, because currentLegLine "
              + "answers -1 and currentActivity reads that as 'between coverage regions'");
  }

  // ⚠⚠ 18b. AND IT STANDS DOWN FOR THE ESCAPE TOO, WHICH IS THE SAME CLAIM POINTING UP.
  // The helm rung commands HIGH for steerage authority to beat the set, then sets
  // `clearance.slowed = false` and nulls `commandedSpeed` - and onState runs
  // `clearanceGuard(); accumLineTime(); speedGovernor();` in that order, so on the SAME frame
  // every one of the governor's stand-downs passed and it commanded the ROLE speed
  // microseconds later. With the shipped defaults that is 6.0 kn followed by 3.0 kn; and
  // because `speedWant` was overwritten, speedReconcile then RE-SENT the wrong speed every
  // second for the whole escape. On the next frame `behavior` is "escape", whose activity
  // role is "transit", so it never recovered - the escape was flown at half the speed the
  // rung exists to provide, against exactly the set the rung exists to beat.
  //
  // ⚠ SETTING `commandedSpeed = "high"` INSTEAD WOULD NOT FIX IT, and that is why the fix is
  // a stand-down rather than a value: the governor's test is `want !== commandedSpeed`, and
  // `want` is the role speed - still different, so it would still fire.
  clearance.slowed = false; commandedSpeed = null; resumeSlow = false;
  escapeThrottle = true; sent = [];
  const duringEscape = speedGovernor();
  const escSent = sent.filter(x => x.p === "/api/cmd/speed");
  escapeThrottle = false;
  check("18b. ... and it stands down during an ESCAPE, so the helm rung's HIGH is not taken "
        + "back by the role speed on the very frame that commanded it",
        () => duringEscape === null && escSent.length === 0,
        () => "with the escape's claim set -> " + duringEscape + " (" + escSent.length
            + " speed command(s) sent: " + JSON.stringify(escSent.map(x => x.speed))
            + "). Ungated it commands the role speed here, which on the shipped defaults is "
            + "3.0 kn over the top of a 6.0 kn escape");

  // ⚠⚠ 18c. AND THE STAND-DOWN HAS TO END, WHICH IS THE HALF 18b CANNOT SEE. 18b passes
  // just as happily if the claim is never handed back at all - and until 2026-09-22 it never
  // was. `escapeThrottle` outlived its EPISODE and lasted the rest of the RUN: its only
  // clearers were a Stop, a fresh Start and a speed set by hand, so an operator recovering
  // from an escape by Go-To or RTH got no governor at all.
  //
  // ⚠ AND IT IS NOT ONLY THE ROLE SPEED THAT STOPS. `if(escapeThrottle) return null;` sits
  // above EVERY decision this function makes, so the flagged-corner slow-down and the
  // slow-radius turn rule stop firing with it - the two rules that exist precisely because
  // the hull cannot track those geometries at speed. Measured against this governor: with a
  // flagged corner ahead, the control commands `low` and the claim commands nothing.
  //
  // ⚠ THE PAIR IS THE CHECK. `escSent.length === 0` in 18b is also what an empty fixture
  // looks like; the send below is what makes it evidence that the GATE was the reason.
  clearance.slowed = false; commandedSpeed = null; resumeSlow = false;
  escapeThrottle = true; sent = [];
  const stillGagged = speedGovernor();
  const relSaid = releaseEscapeClaim("Go-To replaced it");
  const afterRelease = speedGovernor();
  const relSent = sent.filter(x => x.p === "/api/cmd/speed");
  check("18c. ... and the claim ENDS when the operator commands her somewhere: the governor "
        + "bids again on the next frame, and the speed actually goes out",
        () => stillGagged === null && relSaid === true && escapeThrottle === false
              && afterRelease !== null && relSent.length === 1,
        () => "gagged -> " + stillGagged + "; released -> " + afterRelease + " with "
            + relSent.length + " speed command(s) " + JSON.stringify(relSent.map(x => x.speed))
            + ". Both halves are needed: the gag alone is indistinguishable from a fixture "
            + "that never sends anything");

  // ⚠ 18d. AND THE HELPER IS SILENT WHEN THERE IS NOTHING TO RELEASE - asserted on the
  // NOTE, because the flag half of this CANNOT FAIL: `escapeThrottle` is already false, so
  // "correctly refused" and "nothing happened" are the same observation on it. The note is
  // the only thing that changes. Without the guard line the console flashes "the escape's
  // high-speed hold is over" at an operator who never had one, on every speed change.
  const n0 = notes.length;
  const noClaim = releaseEscapeClaim("there was no claim");
  check("18d. ... and releasing a claim that was never made says NOTHING - the flag half of "
        + "this check cannot fail, so it is the note that is asserted",
        () => noClaim === false && notes.length === n0,
        () => "returned " + noClaim + " and flashed " + (notes.length - n0) + " note(s); a "
            + "helper without its guard would announce a hand-back that never happened");
}

// ── 18e-18f. LEAVING REST: ONE SPEED ORDER, NOT TWO (2026-12-13, the plan of 2026-12-12) ──────────────────────
// The guard and the governor in one world, frame by frame in onState's order (`clearanceGuard(); ...
// speedGovernor();`). At rest she has no course over the ground and the ladder reads BLIND; on the first frames of the
// commanded motion it reads clear, and the guard took that for the END of a slow-down - after its 4 s dwell it said
// "Clear ahead again ..." and nulled `commandedSpeed`, and the governor sent the role speed AGAIN: two /api/cmd/speed
// for one departure, the second an order nobody gave. tests/clearance_guard.js 15y2 pins the cause (that world runs no
// governor); this counts the ORDERS, with this world's keys (transit flies "high"). 18f is the control on the same
// frames: a boat the guard had SLOWED, then blind, then clear - there the release is real, the governor's order comes
// at the end of the dwell, and it is the only one, so this world can see a re-assertion when one is due.
// PROVEN BY MUTATION (2026-12-13, a sidecar page): the idle test removed, the idle path nulling commandedSpeed and the idle
// path saying the note, each -> 18e; the clearance.slowed term dropped and blind no longer stored, each -> 18f.
{
  const RELEASE_MS = +(H.match(/const RELEASE_HOLD_MS = (\d+)/) || [])[1];
  const realNow = Date.now; let clock = realNow() + 3600000;
  const depart = (slowedFirst) => {
    const t0 = clock;
    mission = { lines: [], waypoints: [], speeds: { transit: "high", turn: "low", survey: "survey" },
                approach_radius_m: 2 };
    asv = ll(0, 0); runLineIdx = -1; curTurn = -1;
    runRoute = [ll(0, 500), ll(0, 1000)]; window._wpIndex = 0;          // a transit due north, open water to 2 km
    nogo = { ready: true, frame: ref, ko: wall(2000), buffer: 5 };
    __clr = { m: 1995, kind: "a dock / pier", info: null };
    clearance = { m: 1995, kind: "a dock / pier", closing: false, slowed: !!slowedFirst, prev: null, info: null };
    guardLevel = "clear"; guardOverride = null; guardHeld = null; guardActedAt = 0; holdWant = null;
    resumeSlow = false; escapeThrottle = false; commandedSpeed = slowedFirst ? "low" : null;
    edgeSpentM = 999; edgeCount = 0; guardEdgeAt = 0; edgeSearchAt = 0; refuse = null; lost = null;
    notes = []; banners = []; planIntent = { why: [] };
    const orders = [];
    const frame = (t, sog, cog) => {
      clock = t0 + t;
      S = { armed: true, estop: false, run: "running", behavior: "transit", wp_total: 2, wp_index: 0,
            status: { cog_deg: cog, sog_kn: sog, heading_deg: 0, env_set_deg: 0, env_set_kn: 0,
                      holding: false, drifting: false } };
      sent = [];
      tryIt(() => clearanceGuard()); tryIt(() => speedGovernor());
      for (const x of sent) if (x.p === "/api/cmd/speed") orders.push({ t, speed: x.speed });
    };
    frame(0, 0, null);                                                       // at rest: no course, BLIND
    for (let t = 250; t <= 250 + RELEASE_MS + 1000; t += 250) frame(t, 14.0, 0);   // under way, clear water
    clock = t0 + 3600000;
    return { orders, said: notes.filter((n) => /Clear ahead again/.test(n)).length };
  };
  try {
    Date.now = () => clock;
    const plain = depart(false), held = depart(true);
    check("18e. LEAVING REST SENDS ONE SPEED ORDER, NOT TWO: the governor's role speed on the first frame, and nothing "
          + "after it for RELEASE_HOLD_MS + 1 s under way - no 'Clear ahead again' re-assertion",
          () => plain.orders.length === 1 && plain.orders[0].t === 0 && plain.orders[0].speed === "high"
                && plain.said === 0,
          () => "speed orders " + JSON.stringify(plain.orders) + " (t in ms from the frame at rest), the release note "
              + plain.said + " time(s). Before the fix: a second 'high' at the end of the 4 s dwell, after 'Clear ahead "
              + "again' nulled the governor's record of having sent it");
    check("18f. ... CONTROL, the same frames for a boat the guard had SLOWED: the release is real, the note is said once, "
          + "and the governor's order comes at the end of the dwell - the one order of the run",
          () => held.orders.length === 1 && held.orders[0].t >= RELEASE_MS && held.orders[0].speed === "high"
                && held.said === 1,
          () => "speed orders " + JSON.stringify(held.orders) + ", the release note " + held.said + " time(s)");
  } finally { Date.now = realNow; }
  guardLevel = "clear"; clearance.slowed = false; commandedSpeed = null; sent = []; notes = [];
}

// ── 19-20. SAID OUT LOUD, BOTH WAYS ROUND ──────────────────────────────────────────
// ⚠ DRIVEN, AND THE FIRST CUT WAS NOT. Both of these grepped the function bodies, and a
// mutation that made the branch dead - `if(false) showBanner(...)`, `if(false && !await
// guiConfirm(...))` - left every string they looked for exactly in place and both went
// green: the override was silent and the remainder was thrown away unasked, and the suite
// said it was fine. So: read what was actually SAID, and what was actually ASKED.
{
  const ev = (r, how) => (r.logged || []).some(
    e => e.kind === "guard_low" && e.data && e.data.how === how);
  check("19. an operator overriding a safety intervention is announced and recorded, both ways",
        () => /CONTINUING AT LOW SPEED/.test(lastContinue.banners.join(" "))
              && ev(lastContinue, "slow_continue")
              && lastContinue.why.some(w => /CONTINUING AT LOW SPEED/.test(w.s))
              && /SURVEY RESUMED AT LOW SPEED/.test(lastResume.banners.join(" "))
              && ev(lastResume, "held_resume")
              && lastResume.notes.some(n => /resumed at LOW/.test(n)),
        () => "carrying on: " + lastContinue.banners.length + " banner(s), "
            + lastContinue.logged.length + " event(s); resuming: "
            + lastResume.banners.length + " banner(s), " + lastResume.logged.length
            + " event(s). A recording that does not say the guard was overridden cannot be "
            + "read afterwards");

  const drop = async (answer) => {
    standingIn(6); tryIt(() => clearanceGuard());
    S.behavior = "hold"; S.status.holding = true;
    confirmAnswer = answer; confirmAsked = 0; notes = [];
    await dropHeldSurvey();
    return { asked: confirmAsked, kept: !!guardHeld, notes };
  };
  (async () => {
    const said = H.slice(H.indexOf("async function dropHeldSurvey"), H.indexOf("async function dropHeldSurvey") + 800);
    const no = await drop(false), yes = await drop(true);
    check("20. dropping the remainder asks first, and says what it costs",
          () => no.asked === 1 && no.kept === true
                && yes.asked === 1 && yes.kept === false
                && /run again from/.test(said),
          () => "declined -> asked " + no.asked + " time(s), remainder "
              + (no.kept ? "kept" : "GONE") + "; accepted -> asked " + yes.asked
              + " time(s), remainder " + (yes.kept ? "STILL THERE" : "gone") + ". The plan "
              + "is already gone from the vessel, so this is not a dismiss - it is the "
              + "survey having to be re-planned and run from waypoint one");

    // ── 21-22. A DEVIATION THE VESSEL REFUSED CLAIMS NOTHING ───────────────────────────
    //
    // Review #7, 2026-09-21. The edge rung commanded /api/cmd/amend and then spliced runRoute,
    // spent the budget, wrote "DEVIATED" to the Intent card and flashed the operator - without
    // reading the reply. `amend` is refused by six gates (not armed, e-stopped, not running a
    // plan, station-keeping, an empty amendment, a plan with no unflown remainder) and answers
    // {ok:false, error} on a dropped link, so an operator Pause or flaky Wi-Fi all land there.
    // Accepted, refused and LOST produced byte-identical console state. Two consequences, and
    // the second is the dangerous one: guardTrack projects along runRoute, so from then on the
    // whole ladder assessed a track the boat was not flying (driven at the pier face: console
    // CLEAR at 11 m off while the plan she was actually holding read hold); and `guardEdgeAt`
    // stood the slow and hold rungs down under an amendment that never arrived.
    //
    // ⚠ THE COMMIT NOW LANDS ON A MICROTASK, so both cases await before reading runRoute. Any
    // future driven check of this rung must do the same.
    const deviate = async (refusal, lostPath) => {
      deviating();
      const before = runRoute.slice();
      refuse = refusal || null;
      lost = lostPath || null;
      tryIt(() => clearanceGuard());
      await Promise.resolve(); await Promise.resolve();
      refuse = null; lost = null;
      return { before, paths: sent.map(x => x.p), route: runRoute.slice(),
               spent: edgeSpentM, count: edgeCount, edgeAt: guardEdgeAt,
               why: planIntent.why.map(w => w.s), notes: notes.slice() };
    };
    const no2 = await deviate("/api/cmd/amend");
    // ...and the gate really is gone: spend the budget so the rung below is the one that acts,
    // and the very next frame must stop her rather than returning on a stale `settling`.
    edgeSpentM = 999; guardLevel = "clear"; sent = []; notes = [];
    asv = ll(-18, 15); window._wpIndex = 2;
    tryIt(() => clearanceGuard());
    const after = sent.map(x => x.p);
    check("21. a REFUSED deviation claims NOTHING - the drawn route is not spliced, the budget "
          + "is not spent, and the rung it stood down runs on the very next frame",
          () => no2.paths.includes("/api/cmd/amend")
                && no2.route.length === no2.before.length
                && no2.route.every((w, i) => w === no2.before[i])
                && no2.spent === 0 && no2.count === 0 && no2.edgeAt === 0
                && !no2.why.some(s => /DEVIATED/.test(s))
                && /REFUSED/.test(no2.notes.join(" "))
                && after.includes("/api/cmd/hold"),
          () => "tried " + JSON.stringify(no2.paths) + "; runRoute " + no2.route.length
              + " wpts (was " + no2.before.length + "), edgeSpentM " + no2.spent
              + ", guardEdgeAt " + no2.edgeAt + ", Intent " + JSON.stringify(no2.why)
              + ", said \"" + (no2.notes[0] || "") + "\"; next frame sent "
              + JSON.stringify(after) + ". A deviation the vessel refused must not move the "
              + "chart, must not spend the budget, and must not stand the slow and hold rungs "
              + "down - the console read CLEAR at 11 m off a pier face doing exactly that");
    // -- 14b-14c. THE HELD RESUME IS AN UPLOAD, AND THE CORNER SET CANNOT SURVIVE ONE --------
  // `hold` already uploaded a one-waypoint plan over the survey; this uploads the REMAINDER
  // over that. The vessel's waypoint numbering restarts at one both times, so every index in
  // the set names a corner of a plan that no longer exists - and `cornerSlowFor`, keyed on a
  // length, goes quiet by ITSELF here because a remainder is shorter than the survey it came
  // from. That silence is why this was invisible: the promise made at upload lapses with
  // nothing on screen, and the next Upload re-arms the whole mechanism as though it never had.
  {
    const armCorners = () => { cornerSlow = new Set([2, 3]); cornerUnanswered = [5];
                               cornerSlowFor = 99; cornerPlanKey = "survey"; };
    armCorners();
    const okR = await resumeFrom();
    const okSet = { slow: cornerSlow.size, un: cornerUnanswered.length, key: cornerSlowFor };
    check("14b. resuming the held remainder drops the corner set, and TELLS the operator it "
          + "has lapsed",
          () => okSet.slow === 0 && okSet.un === 0 && okSet.key === -1
                && /CORNER SLOWING HAS LAPSED/.test(okR.banners.join(" ")),
          () => "2 slowing + 1 unanswered before -> " + okSet.slow + " + " + okSet.un
              + ", key " + okSet.key + "; "
              + okR.banners.filter(b => /CORNER/.test(b)).length + " lapse banner(s). The "
              + "length key would fall silent here on its own - a remainder is shorter - so "
              + "without this the promise lapses with nothing said and the next Upload arms "
              + "it again as though it never had");

    // ⚠ AND THE PAIR. A REFUSED upload leaves her holding the plan the set was measured on,
    // so dropping it there throws a live measurement away for nothing - and an unconditional
    // drop at the top of resumeHeldSurvey passes 14b exactly as the right one does.
    armCorners();
    const noR = await resumeFrom({ refuse: "/api/cmd/upload" });
    const noSet = { slow: cornerSlow.size, un: cornerUnanswered.length, key: cornerSlowFor };
    check("14c. ... and a REFUSED upload keeps it - she never left the plan it measured",
          () => noSet.slow === 2 && noSet.un === 1 && noSet.key === 99
                && !/CORNER SLOWING HAS LAPSED/.test(noR.banners.join(" ")),
          () => "after a refusal: " + noSet.slow + " slowing + " + noSet.un + " unanswered, "
              + "key " + noSet.key + ", "
              + noR.banners.filter(b => /CORNER/.test(b)).length + " lapse banner(s). She is "
              + "put back on station on the very plan those corners index");
    cornerSlow = new Set(); cornerUnanswered = []; cornerSlowFor = -1;
  }

  // -- 22b-22c. AND THE RUNG'S OWN CORNER SET, WHICH THE SWEEP FOUND UNCOVERED -------------
  // ⚠⚠ 21 AND 22 BOTH RAN WITH AN EMPTY SET. They drive this rung harder than anything
  // else in the suite, and neither could see the drop, so the mutation that simply deletes it
  // - the exact defect the batch was written to fix - SURVIVED a sweep that reported seven
  // kills. A check cannot observe a state its fixture never enters.
  //
  // ⚠ AND THE LENGTH KEY WOULD NOT HAVE SAVED IT. A deviation that BENDS adds a waypoint,
  // so the key falls silent; one that MOVES a corner replaces a waypoint and the length does
  // not change, so the key stays TRUE and the set stays ARMED against a corner that has
  // physically moved by up to edgeCapM(buf). Both of those are driven here - the accepted
  // deviation below is a MOVE, which is the case "do nothing" gets wrong.
  {
    const armCorners = () => { cornerSlow = new Set([2, 3]); cornerUnanswered = [5];
                               cornerSlowFor = 99; cornerPlanKey = "survey"; };
    armCorners();
    const okD = await deviate(null);
    const okSet = { slow: cornerSlow.size, un: cornerUnanswered.length, key: cornerSlowFor };
    check("22b. an accepted deviation drops the corner set with the route it re-shaped, and "
          + "says the promise has lapsed",
          () => okSet.slow === 0 && okSet.un === 0 && okSet.key === -1
                && /CORNER SLOWING HAS LAPSED/.test(okD.notes.concat(banners).join(" ")),
          () => "2 slowing + 1 unanswered before -> " + okSet.slow + " + " + okSet.un
              + ", key " + okSet.key + ". The via point is a corner cornerSlowPlan never "
              + "walked and the corners either side of it have new geometry - a mapped flag "
              + "stale in VALUE where it is right in position");

    armCorners();
    const noD = await deviate("/api/cmd/amend");
    const noSet = { slow: cornerSlow.size, un: cornerUnanswered.length, key: cornerSlowFor };
    check("22c. ... and a REFUSED one keeps it - the plan the corners index is the plan she "
          + "is still flying",
          () => noSet.slow === 2 && noSet.un === 1 && noSet.key === 99
                && !/CORNER SLOWING HAS LAPSED/.test(noD.notes.concat(banners).join(" ")),
          () => "after a refusal: " + noSet.slow + " slowing + " + noSet.un + " unanswered, "
              + "key " + noSet.key + ". Check 21 already holds that a refusal claims nothing "
              + "else either - this is the same rule for the one piece of state it was "
              + "silently still claiming");

    // ⚠ AND THE THIRD ANSWER, WHICH IS THE ONE THE ASYMMETRY EXISTS FOR. `amend` answers
    // {ok:false, refused:false} when the reply never comes back, and she MAY have taken it.
    // 21 and 22c both drive a refusal, so between them they say "a failure keeps the set" -
    // which is the wrong rule stated in a form that looks right. On a MOVE amendment the
    // length key does not change either, so nothing downstream would catch it.
    armCorners();
    const lostD = await deviate(null, "/api/cmd/amend");
    const lostSet = { slow: cornerSlow.size, un: cornerUnanswered.length, key: cornerSlowFor };
    check("22d. ... and a LOST reply drops it, because she may have taken the deviation",
          () => lostSet.slow === 0 && lostSet.un === 0 && lostSet.key === -1
                && /NOT ACKNOWLEDGED/.test(lostD.notes.join(" ")),
          () => "after a lost reply: " + lostSet.slow + " slowing + " + lostSet.un
              + " unanswered, key " + lostSet.key + "; said \""
              + (lostD.notes[0] || "") + "\". A refusal is the vessel's answer and silence "
              + "is not one - the console cannot say which route she is flying");

    cornerSlow = new Set(); cornerUnanswered = []; cornerSlowFor = -1;
  }

  const yes2 = await deviate(null);
    check("22. ... and an ACCEPTED one still does its whole job - the corner moves, the budget "
          + "is spent, and both the operator and the Intent card are told",
          () => yes2.paths.includes("/api/cmd/amend")
                && yes2.route.length === yes2.before.length
                && yes2.route.some((w, i) => w !== yes2.before[i])
                && yes2.spent > 0 && yes2.count === 1 && yes2.edgeAt > 0
                && yes2.why.some(s => /^DEVIATED/.test(s))
                && /DEVIATED/.test(yes2.notes.join(" "))
                && !/REFUSED/.test(yes2.notes.join(" ")),
          () => "sent " + JSON.stringify(yes2.paths) + ", edgeSpentM " + yes2.spent
              + " over " + yes2.count + " deviation(s), guardEdgeAt "
              + (yes2.edgeAt ? "armed" : "NOT ARMED") + ", said \"" + (yes2.notes[0] || "")
              + "\". Andy asked for this rung on 2026-09-04 - \"forcing slight deviations to "
              + "prevent holds when there is still plenty of available water\" - and a console "
              + "made timid about a deviation the vessel ACCEPTED is the wrong fix");

  // ⚠⚠ 22b. AND THE AVOIDING FLAG GOES UP ON IT (Andy, 2026-11-02: "Create a flag that attaches to the
  // ASV an reads AVOIDING until it's back on line or natural transit"). The edge rung is one of the four
  // places the console moves her off her planned track on its own authority, and the raise sits in the SAME
  // statement list as the budget it spends - so a deviation the vessel REFUSED cannot flag one, which check 22
  // above drives. Verified by mutation: delete the raise and this is the check that reddens.
  // ⚠⚠ ASKED THROUGH avoidingNow(), AND IT PINS THE REJOIN INDEX, WHICH IS WHAT REVIEW CAUGHT (2026-11-02).
  // This asserted the raw `avoiding` record, and the record was always right - the READER was broken two ways.
  // It lowered on `runLineIdx >= 0 && lineSwing < 0`, exactly the state a surveying boat on a line is in when
  // this rung fires, and the rung calls updateMissionCard() seven lines after its own raise, so the badge was
  // erased inside the rung's own statement list and NEVER APPEARED for a deviation. On a leg the opposite: the
  // raise passed `rejoin: null`, runLineIdx is -1 on a Go-To by construction, and the badge latched up for the
  // whole remaining leg. So the scene is set on-a-line on purpose, and the index is asserted to be the
  // DOG-LEG'S OWN - the one waypoint the amendment changed, which check 22 above identifies by diffing the route.
  const devIdx = yes2.route.findIndex((w, i) => w !== yes2.before[i]);
  runLineIdx = 0; lineSwing = -1;        // on her line, making way: the state the edge rung fires in
  const seen22 = avoidingNow();
  check("22e. ... and the AVOIDING flag goes up with it, through avoidingNow and in the on-a-line state the "
        + "rung fires in, carrying the DOG-LEG'S own index as the waypoint she is back on her plan past - a "
        + "lowering keyed on where she is rather than on what the console did reddens this",
        () => !!seen22 && seen22.why === "deviated" && !!seen22.kind
              && devIdx >= 0 && seen22.rejoin === devIdx,
        () => "reader " + JSON.stringify(seen22) + "; the amendment changed waypoint " + devIdx
            + " of " + yes2.route.length + ", rejoin " + (seen22 && seen22.rejoin));

  // ── 23. THE DEVIATION SEARCH IS ON THE CLOCK, NOT ONLY ITS ANSWER (2026-09-26) ─────────────────────
  // Andy: "The current instance of ASV Console has frozen. This has happened the last few times." A search that
  // found nothing was never clocked, so the next frame ran it again - at 4.6 s a search on his chart, that was
  // the page frozen for as long as the level read slow or hold. Here: the deviating() route into a block 60 m
  // deep, which no deviation inside the 15 m cap can answer. Three frames in one instant must ask for the
  // search ONCE; a frame EDGE_REASSESS_MS later may ask again.
  {
    deviating();
    const r = [{ e: -60, n: -15 }, { e: 60, n: -15 }, { e: 60, n: 45 }, { e: -60, n: 45 }];
    nogo = { ready: true, frame: ref, ko: { polys: [{ ring: r, bb: bbOf(r), kind: "a dock / pier" }],
                                             lines: [], points: [], marks: [], sys: [], chans: [] }, buffer: 5 };
    edgeSearchAt = 0; searchCount = 0; sent = [];
    const realNow = Date.now; let clock = realNow(); Date.now = () => clock;
    let f1, l1, s1, s3, s4;
    try {
      f1 = tryIt(() => clearanceGuard()); s1 = searchCount; l1 = clearance.level;
      tryIt(() => clearanceGuard()); tryIt(() => clearanceGuard()); s3 = searchCount;
      clock += 2100; tryIt(() => clearanceGuard()); s4 = searchCount;
    } finally { Date.now = realNow; }
    check("23. a deviation search that finds nothing is not run again on the next frame: one search, none for "
          + "EDGE_REASSESS_MS, then one more - and the ladder still answers between them",
          () => !f1.raised && l1 !== "edge" && l1 !== "clear" && l1 !== "blind" && s1 === 1 && s3 === 1 && s4 === 2
                && !sent.map(x => x.p).includes("/api/cmd/amend"),
          () => (f1.raised ? "RAISED " + f1.raised + "; " : "") + "level " + l1 + "; searches after frame 1: " + s1
              + ", after three frames in one instant: " + s3 + ", after a frame 2.1 s later: " + s4 + "; sent "
              + JSON.stringify(sent.map(x => x.p)));
  }

    console.log(fails ? "\n" + fails + " CHECK(S) FAILED"
                      : "\nall checks passed (" + ran + ")");
    process.exit(fails ? 1 : 0);
  })();
}
}
