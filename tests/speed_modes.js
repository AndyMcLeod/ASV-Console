// tests/speed_modes.js - one speed became three, and the console governs which one.
//
// Andy, 2026-08-31: "Vessel speed should be selectable for various modes. Allow separate
// speed selection for transits, turns, and survey. These values may be temporarily
// over-ridden for safety of vessel situations. Remove the old speed selection function
// from the chart bar and implement in the survey card."
//
// A survey run is THREE JOBS and they do not want one speed. The coverage lines want the
// speed the sensor is specified at; the reversals want a speed whose radius the hull can
// hold - and a slower turn reaches LESS FAR outboard, which is what the wharf incident
// earlier the same day was short of; the transits out and home want whatever wastes least
// time. So the console now commands the speed the CURRENT JOB wants, as the run moves
// between them.
//
//   node tests/speed_modes.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// The rules this suite encodes, each of which is a way to get it wrong:
//   * THE ROLE IS NOT RE-DERIVED - speedRole() ASKS currentActivity(), the classifier that
//     already decides what the boat is doing and that bills the line time. A second reading
//     of runLineIdx / curTurn would be free to disagree with it, and then the speed the boat
//     runs and the activity the recorder logs would describe different moments. It is not
//     hypothetical: `curTurn` survives a run stopped mid-reversal, so the direct reading
//     flies the Return-to-Home home at the TURN speed (check 16).
//   * `speeds` is the OPERATOR'S SETTING; `speed` beside it is WHAT THE BOAT IS COMMANDED
//     NOW. Two fields on purpose: the governor changes the commanded value several times a
//     minute, and folding that back into the setting would eat the operator's choice. That
//     is the completion-field lesson, one field over.
//   * SAFETY OUTRANKS THE ROLE. While the clearance guard holds the boat slow, the
//     governor does nothing at all.
//   * IT SENDS ONLY ON CHANGE, and only under autonomous command.
//   * MIGRATION IS A NO-OP. A mission that predates this starts all three roles at the
//     legacy single value, so nobody's boat changes speed because they pulled a build.
//   * THE TURN RADIUS BELONGS TO THE TURN SPEED. This is the one that is a safety change
//     rather than a convenience: a hull holds v/omega, so the radius a reversal is BUILT at
//     must be the speed it is FLOWN at.
//
// PROVEN BY MUTATION: TWENTY-ONE mutations run against a sidecar copy of the page; the check numbers
// are the ones that actually went red, not the ones that looked likely.
//   speedRole: hard-code survey, ignoring the classifier      -> 2, 2b, 5, 6, 15, 15b, 16
//   speedRole: RE-DERIVE the role instead of asking it        -> 16
//   currentActivity: a chained RTH keeps a stale turn role    -> 16
//   currentActivity: a Go-To takes the survey speed           -> 15, 15b, 16
//   currentActivity: the approach out takes the survey speed  -> 2b, 15
//   governor: send every frame instead of only on change      -> 6
//   governor: ignore the clearance override                   -> 7
//   governor: drop the autonomous-command gate                -> 8, 8b
//   governor: ignore the committed line's slow-turn flag      -> 5
//   governor: command a heading as well as a speed            -> 5, 6, 9
//   governor: write the operator's setting back               -> 14
//   roleSpeed: fall back to "survey" not the legacy key       -> 4
//   page: the turn radius reads the SURVEY speed again        -> 10
//   page: the line-table times read the TURN speed            -> 11
//   page: an approach estimate reads the survey speed         -> 11b
//   page: the chart bar keeps its own speed selector          -> 12
//   page: the survey card loses its speed selects             -> 13
//   card: drops the commanded speed / the role row /          -> 17 / 17b /
//         the safety-override wording / the three settings       17c / 17d
//
// PROVEN BY MUTATION, 2026-12-06 (the fixes of the b664da5 review's findings A-M, and of their own review; Andy,
// 2026-12-06: "Yes, fix them") - 1 mutation RUN against this suite, each one change in a scratch clone of the tree
// with this suite run there as the hook runs it; 1 caught here, none by a throw alone:
//   * the radius from the SURVEY speed -> 10
//
// ⚠ "RE-DERIVE THE ROLE" IS CAUGHT BY CHECK 16 AND BY NOTHING ELSE, which is the point of
// having it: reading runLineIdx and curTurn directly gives the SAME answer everywhere
// except a run stopped mid-reversal, where `curTurn` is stale and the Return-to-Home that
// follows would be flown at the turn speed the whole way home.
//
// FOUR SURVIVED EARLIER PASSES, AND EVERY ONE WAS THE CHECK'S FAULT, NOT THE MUTATION'S:
//   * check 5 drove a world whose TURN speed already was "low", so a governor that ignored
//     the slow-turn flag still produced "low". The flag has to be the only thing that can.
//   * check 11b asserted ONE approach estimate where there are two (drawn and committed),
//     so a mutation changing the first left the second matching. It counts them now.
//   * check 17b matched the label "for", which the SAFETY OVERRIDE row one line up also
//     carries - so renaming only the role row left it green. It pins the whole statement.
//   * check 17d matched `row("speeds"`, which is still in the source when the statement is
//     disabled behind `if(false)`. It pins that the line STARTS with the emit. That is the
//     same "a fragment can be present while the code is dead" trap, twice in one card.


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
const { V } = require("../static/js/state.js");
// currentActivity now asks linePhase which PART of a line the boat is on. Real geodesy,
// not a stub, for the same reason currentActivity itself is grabbed rather than stubbed.
// The fixtures here carry no lead, so the phase branches are never entered — but the ROLE
// they return is "survey" either way, which is the property this suite is about, and
// tests/survey_lead.js drives it.
const { distTo, llEN } = require("../static/js/geodesy.js");
function fmtDist(m){ return Math.round(m) + " m"; }

// ASV_HTML points this at a SIDECAR copy for a mutation run. Without it the only way to
// mutate what this suite reads is to edit static/asv.html itself - and a runner killed
// mid-flight then leaves the operator's real source mutated, which has happened twice in
// this estate. The header below claims mutation results; this is what makes them safe to
// reproduce.
const H = fs.readFileSync(process.env.ASV_HTML ||
                          path.join(__dirname, "..", "static", "asv.html"), "utf8");

function grab(name) {
  const start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
function grabDecl(name) {
  for (const kw of ["const ", "let "]) {
    const i = H.indexOf(kw + name + " =");
    if (i >= 0) return H.slice(i, H.indexOf(";", i) + 1);
  }
  throw new Error("test setup: declaration " + name + " not found (renamed?)");
}

let fails = 0;
function check(name, cond, detail) {
  let ok = false, err = "";
  try { ok = (typeof cond === "function") ? !!cond() : !!cond; }
  catch (e) { ok = false; err = " THREW " + (e && e.message ? e.message : e); }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (detail ? "   [" + detail + "]" : "") + err);
  if (!ok) fails++;
}

// ---- the page's world, as the governor reads it ------------------------------------- //
V.SPEED_KN = { low: 4.0, survey: 7.0, high: 14.0 };
var mission, runLineIdx = -1, curTurn = -1, turnSeg = [], turnSlowAt = {}, lastRunLine = -1;
var lineSwing = -1;   // the line she is swinging onto (2026-09-25) - read by currentActivity every frame
// speedGovernor also reads the JUNCTION corner set since 2026-09-19 (tests/corner_slow.js).
// Declared here for the same reason turnSlowAt is: this suite evals the function's source
// into its own scope, so every global it names has to exist in that scope.
var cornerSlow = new Set();
var cornerSlowFor = -1;
// The post-pause low-speed hold (2026-09-09). The governor stands down while it is set, the
// same way it does for the safety override — declared here so the checks below run against
// the ordinary case, and driven on purpose in the resume checks further down.
var resumeSlow = false;
// The helm rung's claim on the throttle: speedGovernor stands down on `escapeThrottle`
// exactly as it does on `resumeSlow`, so the symbol must exist in this world or the governor
// is a bare ReferenceError. False here - no escape is commanded - so these checks are the
// evidence that an ordinary run still governs its own speed as it always did.
var escapeThrottle = false;
// ⚠ AND THE DEVIATION'S SETTLE WINDOW (2026-09-22). The governor now refuses to RAISE the
// speed for EDGE_REASSESS_MS after the clearance guard deviated the plan, so both symbols are
// read inside speedGovernor. Neither was in this world: the guard `commandedSpeed && ...`
// short-circuits on every case written before the floor landed, so the whole suite stayed
// green over a bare ReferenceError waiting for the first check to drive a raise. Check 20 is
// that check, and it would have failed for the wrong reason without these two lines.
var guardEdgeAt = 0;
const EDGE_REASSESS_MS = 2000;
var S = null, clearance = { slowed: false }, asv = { lat: 0, lon: 0 };
// ⚠ indexedRoute READS `runRoute` AND `S.wp_total`. This world drives the governor from
// `mission` alone and its S carries no wp_total, so there is nothing for the drawn plan to
// disagree with and indexedRoute answers it - which makes every check below the ORDINARY
// case rather than the reloaded-page one. tests/guard_resume.js 18a owns that one.
var runRoute = null;
var sent = [];
// commandSpeed reads what its command answered (2026-09-22): a want for a command this tab never sent is not a want. A stub returning undefined makes it throw.
// ... and keeps the source and the reason each order was handed (5c, 6b): the page sends them as two request headers.
function cmd(path, body, iss) { sent.push({ path, body, iss });
                           return Promise.resolve({ ok: true, state: {} }); }
var banners = [];
function showBanner(m) { banners.push(m); }

// currentActivity IS the role classifier - speedRole just asks it. Grabbed rather than
// stubbed for that reason: a stub would let this suite pass against a page whose speed and
// whose recorded activity had drifted apart, which is the exact failure the single
// classifier exists to prevent.
// eslint-disable-next-line no-eval
// R8: currentActivity() returns role "depart" while a launch grant stands, so the symbol
// must exist in this world too. Null here - no berth is latched - so the classifier answers
// exactly as it always did, which is what makes these checks evidence that the OPEN regime
// is unchanged (DEPARTURE_PARADIGM.md R8; tests/berth_grant.js is where a grant stands).
// the swing onto her first leg from rest (2026-12-13): currentActivity reads its latch - none in this world
eval("let grant = null, startSwing = null;" + grabDecl("SPEED_ROLES") + "\n" + grab("alongLineM") + "\n" + grab("linePhase") + "\n" +
     // ⚠ THE GOVERNOR'S OWN ANSWER (2026-11-02, HONOLULU): the clearance guard's release note asks govHeldBy
     // whether the governor will really put the plan's speed back, instead of announcing it as a fact. Lifted
     // beside speedGovernor itself, because the two must answer the same question - see tests/governor_says.js.
     grab("govHeldBy") + "\n" + grab("govRaiseHeld") + "\n" +
     grab("currentActivity") + "\n" + grab("speedRole") + "\n" +
     // the DRAWN-LINE numbering "line N of M" now goes through (review #18) - the page's own, not a stub
     grab("lineSetKey") + "\n" + grabDecl("LINE_PART_OFFSET_M") + "\n" + grabDecl("_drawnLines") + "\n" + grab("linePartContinues") + "\n" +
     grab("drawnLines") + "\n" + grab("lineNo") + "\n" + grab("lineCount") + "\n" + grab("linePartTxt") + "\n" +
     grab("roleSpeed") + "\n" + grab("roleSpeedMS") + "\n" +
     // the speed in words (2026-10-09, whole knots): commandSpeed and speedReconcile say a key through these
     grab("isStepKey") + "\n" + grab("spdTxt") + "\n" +
     grabDecl("SPEED_RESEND_MS") + "\n" + grabDecl("speedWant") + "\n" +
     // the floor under every command (2026-09-26): the slowest speed that makes way in the set
     grab("slowestMakingWayKey") + "\n" + grab("setMsNow") + "\n" + grab("makesWayKey") + "\n" +
     grab("sogHull") + "\n" + grab("isSogKey") + "\n" +
     // ... and what the governor's lead and its raise rule ask of a key (2026-11-29, the review)
     grab("sogLimitsKn") + "\n" + grab("keyTwKn") + "\n" + grab("keyTwMaxKn") + "\n" + grab("keyFaster") + "\n" +
     grab("sendSpeed") + "\n" + grab("commandSpeed") + "\n"
     + grab("speedReconcile") + "\n" +
     "function __want(){ return speedWant; }\n" +
     // review #14: the governor acts only in the SUPERVISING tab, and this world is that tab. A view-only one is
     // tests/supervisor_page.js's subject - it holds that the governor assesses and commands nothing.
     "const supervising = () => true;\n" +
     // ⚠ indexedRoute IS A GOVERNOR STAND-DOWN NOW (2026-09-22): a page that does not hold
     // the route the vessel's index counts into governs nothing, rather than falling through
     // to the TRANSIT role. Missing from this bundle it is a bare ReferenceError inside
     // speedGovernor, which the crash guard reports as ONE failed check rather than as a crash.
     grab("indexedRoute") + "\n" +
     grabDecl("commandedSpeed") + "\n" + grab("speedGovernor") + "\n" +
     // THE LEAD (2026-10-03): speedGovernor asks leadSpeedKey every frame; null at once with no slowdown block
     "let govLead = null;\n" + grab("leadSpeedKey") + "\n" + grab("leadFor") + "\n" +
     "let zoneHeld = null, zoneRestore = null; const zoneCap = () => null, zoneTrack = () => {}, zoneOnlyGovern = () => null;\n" +   // speed zones (2026-10-16): none in this world - tests/speed_zones.js drives them
     "function __setCommanded(v){ commandedSpeed = v; }\n" +
     "function __commanded(){ return commandedSpeed; }\n" +
     // A `const` declared inside a direct eval stays in the EVAL's scope - only the
     // function declarations bind out here - so this is how the checks below read the
     // page's OWN SPEED_ROLES rather than a copy restated in this file, which would be a
     // reference reading its subject's numbers back to it.
     "function __roles(){ return SPEED_ROLES; }");
const SPEED_ROLES = __roles();

const THREE = { transit: "high", turn: "low", survey: "survey" };
function world(over) {
  mission = { speed: "survey", speeds: { ...THREE }, lines: [], ...(over || {}) };
  runLineIdx = -1; curTurn = -1; turnSeg = []; turnSlowAt = {}; lastRunLine = -1;
  clearance = { slowed: false };
  S = { run: "running", armed: true, estop: false, behavior: "survey", status: { holding: false } };
  sent = []; __setCommanded(null);
}
const onLine = () => { runLineIdx = 3; curTurn = -1; };
const inTurn = (from) => { runLineIdx = -1; curTurn = 0; turnSeg = [{ from: from == null ? 2 : from, to: -1, sec: 0 }]; };
const onTransit = () => { runLineIdx = -1; curTurn = -1; };

console.log("Speed by mode - three settings, and the console governs which one is live:");

// 1-2. THE ROLE, off the two variables that already answer this question. Not a second
// classifier: accumLineTime maintains these every tick and currentActivity reads the same
// pair, so the speed the boat runs and the activity the recorder logs cannot describe
// different moments.
{
  world(); onLine();
  check("1. on a coverage line the role is SURVEY", () => speedRole() === "survey", speedRole());
  inTurn();
  check("2. in a reversal between lines the role is TURN", () => speedRole() === "turn", speedRole());
  onTransit();
  // ⚠ THIS CHECK NAMED A CASE IT DOES NOT REACH, AND THE CONSOLE WAS WRONG ABOUT IT FOR AS
  // LONG AS THE CHECK EXISTED. It used to read "approach, REGION HOP, Go-To, RTH", and it
  // passed throughout - because onTransit() sets `runLineIdx = -1, curTurn = -1` BY HAND and
  // asks currentActivity() what that state means. currentActivity() was never wrong. What
  // was wrong is that accumLineTime could not PRODUCE that state on a region hop: `curTurn`
  // was cleared only when a line was entered, so the whole 618 m hop came through as a turn
  // and was flown at 4.0 kn instead of 14.0. A check that hand-builds its subject's input
  // tests the half downstream of it and nothing else. The hop is now driven end to end
  // through the real accumLineTime in tests/survey_transit_roles.js; what THIS one still
  // says - and all it says - is that the classifier maps that state to `transit`.
  check("2b. off a line and out of a turn - approach, Go-To, RTH - the role is TRANSIT",
        () => speedRole() === "transit",
        speedRole() + " (the REGION HOP is survey_transit_roles.js 7/7b: this check cannot "
        + "reach it, because it sets the state rather than flying to it)");
}
// 3. ... and each role resolves to ITS OWN key, which is the whole point of the feature.
{
  world(); onLine();
  const s = roleSpeed("survey"); inTurn(); const t = roleSpeed("turn");
  onTransit(); const x = roleSpeed("transit");
  check("3. the three roles resolve to three different speeds",
        () => s === "survey" && t === "low" && x === "high" &&
              roleSpeedMS("transit") > roleSpeedMS("survey") &&
              roleSpeedMS("survey") > roleSpeedMS("turn"),
        `survey ${s} ${roleSpeedMS("survey").toFixed(2)} m/s · turn ${t} `
          + `${roleSpeedMS("turn").toFixed(2)} · transit ${x} ${roleSpeedMS("transit").toFixed(2)}`);
}
// 4. MIGRATION IS A NO-OP. A mission that predates this has no `speeds`, and every role
// must answer with the legacy single value - not with a default, which would silently
// change what somebody's boat does the day they pull a new build.
{
  world({ speed: "high", speeds: undefined });
  check("4. a mission with only the legacy `speed` answers every role with it",
        () => SPEED_ROLES.every(r => roleSpeed(r) === "high"),
        SPEED_ROLES.map(r => r + "=" + roleSpeed(r)).join(" "));
  // ... and an unknown key (a vessel that has no such speed) falls back rather than being
  // commanded: /api/cmd/speed REFUSES a key the vessel lacks, so sending it is a dead end.
  world({ speed: "survey", speeds: { transit: "warp", turn: "low", survey: "survey" } });
  check("4b. ... and a key this vessel does not have falls back instead of being commanded",
        () => roleSpeed("transit") === "survey" && roleSpeed("turn") === "low",
        "transit 'warp' -> " + roleSpeed("transit"));
}
// 5. A TURN THE PLANNER COULD ONLY FIT AT THE SLOW RADIUS IS FLOWN AT THE SLOW SPEED.
// The radius that made it fit is the radius the hull holds at that speed; running it any
// faster flies a turn the boat cannot track, which is the failure the whole day was about.
{
  // ⚠ THE OPERATOR'S TURN SPEED IS DELIBERATELY NOT "low" HERE. The first draft of this
  // check used the default fixture, whose turn speed already IS low - so ignoring the flag
  // entirely produced "low" anyway and the check could not tell the two apart. It passed
  // against a governor that had never heard of the flag. The flag has to be the ONLY thing
  // that can produce "low", or this proves nothing.
  //
  // ⚠ AND THE FLAG LIVES ON THE COMMITTED LINE SINCE 2026-09-22, not in `turnSlowAt`. It was
  // written by PUNCH-GAP index and read by MISSION-LINE index; the two agree only for one
  // pattern committed onto an empty plan, never re-punched, never reloaded, with no line
  // struck off. `turnSeg.from` IS a mission.lines index, so the flag rides on the line the
  // reversal leaves - the same direction `lead_out_m` already means.
  const HIGHTURN = { transit: "high", turn: "survey", survey: "survey" };
  // three real committed lines, so `mission.lines[2]` is a line and not a hole in a sparse
  // array - drawnLines maps over them and a hole is a TypeError, reported as a crash
  const LN = (k) => ({ a: { lat: 43.0 + k * 0.001, lon: -70.5 },
                       b: { lat: 43.0 + k * 0.001, lon: -70.4 } });
  world({ speeds: { ...HIGHTURN }, lines: [LN(0), LN(1), LN(2)] }); inTurn(2);
  mission.lines[2].slow_turn_out = true;
  const got = speedGovernor();
  check("5. a turn that only fitted at the slow radius is FLOWN slow",
        () => got === "low" && sent.length === 1 && sent[0].body.speed === "low",
        "operator's turn speed is '" + HIGHTURN.turn + "'; gap 2 flagged -> commanded " + got);
  // 5c. WHO GAVE IT, AND WHY (2026-12-13, the plan of 2026-12-12): the governor, naming the role and why the speed is not
  // the role's own - this turn only fitted at the slow radius - and, its first order of the run, that it had none standing.
  // PROVEN BY MUTATION (2026-12-13): the governor's order tagged operator, and sendSpeed or commandSpeed not handing the
  // source on, each -> 5c and 6b.
  check("5c. ... and the order says the governor gave it, for the turn's role at the slow radius, with none of its own "
        + "standing before it",
        () => got === "low" && sent.length === 1 && sent[0].iss && sent[0].iss.src === "governor"
              && sent[0].iss.why === "role turn, a slow-radius turn; none of its own standing",
        JSON.stringify(sent.map((x) => x.iss)));
  world({ speeds: { ...HIGHTURN }, lines: [LN(0), LN(1), LN(2)] }); inTurn(2);   // NOT flagged
  check("5b. ... and one that did not is flown at the operator's turn speed",
        () => speedGovernor() === "survey",
        "unflagged gap -> " + roleSpeed("turn") + ", the operator's own choice");
}
// 6. IT SENDS ONLY ON CHANGE. /api/cmd/speed is a real command the server persists and the
// session log records; four a second would fill the recording with noise for nothing.
{
  world(); onLine();
  speedGovernor(); speedGovernor(); speedGovernor();
  const after = sent.length;
  inTurn();
  speedGovernor(); speedGovernor();
  check("6. the governor commands only when the wanted speed CHANGES",
        () => after === 1 && sent.length === 2 &&
              sent[0].body.speed === "survey" && sent[1].body.speed === "low",
        "three frames on line -> " + after + " command(s); then two in a turn -> "
          + sent.length + " total: " + sent.map(s => s.body.speed).join(","));
  // 6b. ... each order says the governor gave it, and for which role: the first that it had none of its own standing (the
  // History's record beside it says what cleared it), the second not - the governor's own order stood before it.
  check("6b. ... and each says the governor gave it and for which role - the first with none of its own standing, the "
        + "second over its own",
        () => sent.length === 2 && sent.every((x) => x.iss && x.iss.src === "governor")
              && sent[0].iss.why === "role survey; none of its own standing" && sent[1].iss.why === "role turn",
        JSON.stringify(sent.map((x) => x.iss)));
}
// 7. SAFETY OUTRANKS THE ROLE. While the clearance guard holds the boat slow the governor
// does nothing at all - it does not re-assert the role speed underneath it, which would be
// the guard and the governor fighting over the throttle at 4 Hz.
{
  world(); onLine(); clearance.slowed = true;
  const got = speedGovernor();
  check("7. while the clearance guard holds the boat slow, the governor stands off",
        () => got === null && sent.length === 0,
        "commanded " + JSON.stringify(sent.map(s => s.body.speed)));
}
// 8. AND IT COMMANDS NOTHING UNLESS THE BOAT IS UNDER AUTONOMOUS COMMAND - the same gate
// the clearance guard uses. A speed sent while the operator is driving on RC is the console
// taking a control it was never given.
{
  // (A HOLDING boat was a fourth case until 2026-09-29: she is governed now, at the hold role's speed - 8c.)
  const cases = [["not running", { run: "stopped" }], ["disarmed", { armed: false }],
                 ["E-STOP", { estop: true }]];
  const bad = [];
  for (const [why, over] of cases) {
    world(); onLine(); S = { ...S, ...over };
    if (speedGovernor() !== null || sent.length) bad.push(why);
  }
  check("8. it commands nothing unless running, armed and not E-STOPped",
        () => bad.length === 0, bad.length ? "commanded while " + bad.join(", ") : "silent in all three");
  // 8c. A STATION-KEEPING BOAT IS GOVERNED (2026-09-29). Standing down on `holding` left a boat at a Go-To point, at
  //     home or at the end of a plan at the TRANSIT speed her last leg ran at, for the whole hold. She takes the hold
  //     role now - the slowest speed that makes way against the set - once, not every frame; and on an ESCAPE's hold
  //     the throttle is still the escape's, so there the governor still commands nothing.
  world(); onLine(); S = { ...S, behavior: "goto", status: { holding: true } };
  const kCalm = speedGovernor(), sCalm = sent.map(s => s.body.speed);
  speedGovernor(); const again = sent.length;
  world(); onLine(); S = { ...S, behavior: "rth", status: { holding: true, env_set_kn: 4.0, env_set_deg: 90 } };
  const kSet = speedGovernor();
  world(); onLine(); S = { ...S, behavior: "escape", status: { holding: true } };
  const kEsc = speedGovernor(), sEsc = sent.length;
  check("8c. a HOLDING boat is governed at the hold role's speed - the slowest that makes way: LOW in calm water, the next up in a set LOW cannot beat - once, not every frame, and never the transit speed; on an ESCAPE's hold it still commands nothing",
        () => kCalm === "low" && JSON.stringify(sCalm) === '["low"]' && again === 1 && kSet === "survey" && kEsc === null && sEsc === 0,
        "Go-To hold, calm: " + kCalm + " " + JSON.stringify(sCalm) + " (then " + again + " sent in all); RTH hold in a 4 kn set: "
          + kSet + "; escape hold: " + kEsc + ", " + sEsc + " sent");
  // ... and a stopped boat forgets what it commanded, so a fresh run re-asserts from zero
  // rather than assuming the boat still holds a speed from the last run.
  world(); onLine(); speedGovernor(); S.run = "stopped"; speedGovernor();
  check("8b. ... and a stopped boat is re-governed from scratch on the next start",
        () => __commanded() === null, "commandedSpeed after stop: " + __commanded());
}
// 9. THE CONSOLE NEVER STEERS. The whole intervention is a speed; anything commanding a
// heading, a waypoint or a behavior from here is out of scope by design.
{
  // ⚠ AND SINCE 2026-09-22 THERE IS EXACTLY ONE DOOR: sendSpeed. commandSpeed STARTS a
  // want and speedReconcile RE-SENDS one, and both go through it, so the "a want for a
  // command this tab never sent is not a want" rule cannot be half-applied. Following
  // the call one hop further is what keeps this check from passing vacuously on a
  // governor with no cmd( left in it - the same reason the hop into commandSpeed exists.
  const G = grab("speedGovernor");
  const CS = grab("sendSpeed") + grab("commandSpeed") + grab("speedReconcile");
  // Since review #6 the governor commands through commandSpeed(), which the page's speed
  // reconciliation needs to see - so the check follows the call into it rather than passing
  // vacuously on a governor with no cmd( left in it.
  check("9. the governor's only command is a SPEED - it never steers",
        () => !/\bcmd\(/.test(G) && /commandSpeed\(want[,)]/.test(G)   // (`, {src: "governor", ...}` since 2026-12-13)
              && (CS.match(/cmd\("[^"]+"/g) || []).length >= 1
              // ...and exactly ONE of the three actually reaches the wire: sendSpeed.
              && !/cmd\(/.test(grab("commandSpeed"))
              && !/cmd\(/.test(grab("speedReconcile"))
              && (CS.match(/cmd\("[^"]+"/g) || []).every(c => c === 'cmd("/api/cmd/speed"'),
        "commands issued: " + JSON.stringify([...new Set(CS.match(/cmd\("[^"]+"/g) || [])]));
}
// 10. THE TURN RADIUS BELONGS TO THE TURN SPEED, and this is the one that is a safety
// change rather than a convenience. A hull holds v/omega, so the radius every generated
// reversal is BUILT at has to be the speed it is FLOWN at - and a slower turn is tighter
// and reaches less far outboard, which is exactly the clearance the wharf incident lacked.
{
  const PO = grab("punchOut"), RC = grab("recalcCommittedForSpeed");
  check("10. every turn radius is derived from the TURN speed, not the survey speed",
        // ... as FLOWN: makesWayKey floors the turn key at the slowest speed that makes way (2026-09-26)
        () => /const minTurnR = minTurnRadiusM\(makesWayKey\(roleSpeed\("turn"\)\)\)/.test(PO) &&
              /minTurnRadiusM\(makesWayKey\(roleSpeed\("turn"\)\)\)/.test(RC) &&
              !/minTurnRadiusM\(mission\.speed/.test(H),
        "punchOut builds them and recalcCommittedForSpeed re-checks them; both read the turn role");
}
// 11. AND EACH ESTIMATE IS QUOTED AT THE SPEED THAT GOVERNS IT. A per-line plan time is
// coverage; an approach is a transit. Quoting one speed for both was right only while
// there was one speed.
{
  check("11. the per-line plan times are computed at the SURVEY speed",
        () => /function buildLineTable\(\)\{ const spd=roleSpeedMS\("survey"\)/.test(H),
        "a LINE is coverage, by construction");
  // BOTH of them: punchOut computes the approach for a pattern still being drawn, and
  // recalcCommittedForSpeed for one already committed. Asserting a single occurrence let a
  // mutation change one and leave the other matching - found by exactly that mutation.
  const approaches = (H.match(/fmtDur\(approachLen\s*\/\s*\w+\)/g) || []);
  check("11b. ... and EVERY approach estimate at the TRANSIT speed",
        () => /const spd=roleSpeedMS\("survey"\), spdT=roleSpeedMS\("transit"\)/.test(H) &&
              approaches.length === 2 && approaches.every(a => /spdT\)$/.test(a)),
        approaches.length + " approach estimate(s): " + approaches.join(", ")
          + " - drawn and committed, both timed as the transit they are");
  // ⚠ "EVERY" WAS TWO OF FOUR. The Lines card carries two more transit rows - the approach
  // to L1 and the RTH home, the exact pair Andy names - and they do not go through
  // `approachLen` at all, so this check never looked at them. They were being divided by
  // the SURVEY speed while the row said "transit": on a DriX, 7.0 kn where the boat runs
  // 14.0, so both figures read double. Now named here so the count is the whole set.
  check("11c. ... INCLUDING the Lines card's own two transit rows",
        () => /const trSpd=roleSpeedMS\("transit"\)/.test(H) &&
              (H.match(/transitRowHtml\((?!label)[^)]*\)/g) || []).every(r => /trSpd/.test(r)),
        "transit → L1 and RTH → home are transits, and the table they sit in is headed "
        + "with the SURVEY speed - see survey_transit_roles.js 14");
}
// 12-13. THE UI MOVED, WHICH IS HALF OF WHAT WAS ASKED FOR. One selector on the command bar
// became three, and three selects on a bar that has to stay readable at a glance is the
// wrong home; they belong with the rest of the plan's parameters.
{
  check("12. the old speed selector is GONE from the chart command bar",
        () => !/id="c_speed"/.test(H) && !/\$\("#c_speed"\)/.test(H),
        "no markup and no handler left behind");
  // The three selectors are the ENGINEERING CARD's since 2026-12-24 (the operator: "Put them onto a new Engineering
  // card"); they were the Path planning card's - survey and turn on its Survey tab, transit under Route rules.
  const ENG = H.slice(H.indexOf('id="engCard"'), H.indexOf('<!-- MISSION STATUS'));
  const PATH = H.slice(H.indexOf('<div class="panel" id="pathPanel">'), H.indexOf('<!-- ROC / HOME card'));
  check("13. ... and the Engineering card carries one select per role - survey, turn and transit - each in the page "
        + "once, and none on the Path planning card",
        () => ENG.length > 0 && PATH.length > 0
              && SPEED_ROLES.every(r => new RegExp('id="sp_spd_' + r + '"').test(ENG) && !new RegExp('id="sp_spd_' + r + '"').test(PATH)
                                        && H.split('id="sp_spd_' + r + '"').length === 2),
        "sp_spd_survey / sp_spd_turn / sp_spd_transit on the Engineering card");
  // The card is BRIDGED to the controls window, so the split layout gets them too - a
  // control only reachable in one of the two windows is how the split grows a hole.
  check("13b. ... and the card (#engCard) is bridged, so the controls window has them as well",
        () => /UI_BRIDGED = \[[^\]]*"#engCard"/.test(H),
        "otherwise the speeds are unreachable whenever the operator splits the windows");
}
// 14. THE OPERATOR'S SETTING AND THE COMMANDED VALUE ARE TWO FIELDS. The governor writes
// the second several times a minute; if that fed back into the first it would eat the
// operator's choice. Same shape as the completion field, one over.
{
  const gov = grab("speedGovernor"), guard = grab("clearanceGuard");
  check("14. neither the governor nor the safety override writes the operator's setting",
        () => !/mission\.speeds\s*=/.test(gov) && !/mission\.speeds\s*=/.test(guard) &&
              !/saveMission\(\)/.test(gov) && !/saveMission\(\)/.test(guard),
        "mission.speeds is written by the survey card's handler and by nothing else");
}
// 15. ANDY'S FOUR TRANSIT CASES, NAMED AND PINNED. He specified them outright: "Transit
// speed applies to goto, rth, and transits to the beginning of a survey and after the
// survey to home." Each is a different route into the same answer, and each is a place a
// future change could take a wrong turn - so each gets its own line rather than one check
// that happens to cover them all.
{
  const cases = [
    ["a Go-To", () => { world(); S.behavior = "goto"; onTransit(); }],
    ["an RTH", () => { world(); S.behavior = "rth"; onTransit(); }],
    ["the approach OUT to the survey", () => { world(); S.behavior = "survey"; onTransit(); }],
    ["a hop BETWEEN coverage regions", () => { world(); S.behavior = "survey"; onTransit(); lastRunLine = 4; }],
    ["a drawn transit line", () => { world(); S.behavior = "transit"; onTransit(); }],
  ];
  const wrong = cases.filter(([, set]) => { set(); return speedRole() !== "transit"; })
                     .map(([n]) => n + "=" + speedRole());
  check("15. every case Andy named takes the TRANSIT speed",
        () => wrong.length === 0,
        wrong.length ? wrong.join(", ") : cases.map(c => c[0]).join(" · ") + " — all transit");
  // ... and the RTH that chains at the end of a survey is the SAME branch as a commanded
  // one, which is what makes "after the survey to home" true without a special case.
  world(); S.behavior = "rth"; runLineIdx = -1; curTurn = -1;
  check("15b. ... including the RTH that CHAINS at the end of a survey",
        () => speedRole() === "transit" && roleSpeed("transit") === "high",
        "it arrives as behavior 'rth', so it is the same branch as a commanded RTH");
}
// 16. ⚠ AND A STALE TURN DOES NOT LEAK INTO IT. `curTurn` is cleared only when a line is
// ENTERED or a fresh run resets the stats, so a survey STOPPED MID-REVERSAL leaves it set.
// A speedRole() that read curTurn directly - which the first cut of this feature did -
// would then fly the whole way home at the TURN speed. The classifier asks what the
// BEHAVIOR is before it looks at either variable, and this check is that claim.
{
  world(); inTurn(2);                       // a reversal is under way ...
  const during = speedRole();
  S.behavior = "rth";                       // ... the run stops and an RTH chains
  check("16. a run stopped MID-TURN does not fly the RTH home at the turn speed",
        () => during === "turn" && speedRole() === "transit",
        "in the reversal: " + during + "; then behavior 'rth' with curTurn still "
          + curTurn + " -> " + speedRole());
}
// 17. THE INTENT CARD CARRIES THE VALUES. Andy: "Add speed values to the intent card."
// Three layers, because a single number answers none of the questions once there are three
// speeds: what the boat is MAKING GOOD, what it was TOLD and for which role, and the
// operator's three settings - so a value can be checked without opening the survey card.
{
  const RI = grab("renderIntent");
  check("17. the Intent card shows the commanded speed beside the actual one",
        () => /row\("speed"/.test(RI) && /st\.sog_kn\.toFixed\(1\)/.test(RI) &&
              /told " \+ st\.speed_key/.test(RI),
        "actual + 'told <key> (<kn>)' - two different quantities, and both matter");
  // ⚠ PINNED TO THE ROW THAT CARRIES THE ROLE, not to the label "for" - which also appears
  // on the SAFETY OVERRIDE row one line up, so a mutation that renamed only the role row
  // left this green. A fragment can be present while the code that uses it is dead.
  check("17b. ... names the ROLE it is running, and why",
        // ⚠ THE PLAIN ROW, BY ITS COLOR ARGUMENT (2026-10-03): the lead's row ("SLOWING to ...") begins with the same
        // text, so the bare prefix matched while the role row itself was gone - the trap this check was pinned against.
        () => /html \+= row\("for", spRole\.toUpperCase\(\) \+ " — " \+ act\.detail,\s*spRole === "survey"/.test(RI),
        "so 14 kn in the middle of a survey reads as TRANSIT — approach to the survey area");
  check("17c. ... and says SAFETY OVERRIDE instead when the clearance guard has the throttle",
        () => /row\("for", "SAFETY OVERRIDE/.test(RI) && /if\(clearance\.slowed\)/.test(RI),
        "because then the role is not why the boat is slow, and naming it would mislead");
  // ⚠ AND IT IS EMITTED UNCONDITIONALLY. `row("speeds"` was still in the source with the
  // statement disabled behind `if(false)`, and this check passed - the same trap as 17b.
  // The assertion is that the line STARTS with the emit, so a guard in front of it fails.
  const speedsRow = (RI.split(/\r?\n/).find(l => /row\("speeds"/.test(l)) || "");
  check("17d. ... and lists all three settings, marking the live one",
        () => /^\s*html \+= row\("speeds",\s*SPEED_ROLES\.map/.test(speedsRow) &&
              /r === spRole && !clearance\.slowed/.test(RI),
        "emitted unconditionally: " + JSON.stringify(speedsRow.trim().slice(0, 52)));
}
// 18. ⚠ THE SETTING SURVIVES A LOAD - a real bug found in a running console, not a
// hypothetical. loadMission() rebuilds `mission` from an EXPLICIT WHITELIST of fields, so
// anything missing from that list is silently dropped, and `speeds` was. The migration
// below it then refilled all three roles from `mission.speed` - which is NOT the operator's
// setting but the last value the GOVERNOR commanded. A mission holding
// {transit:high, turn:low, survey:survey} came back as {high, high, high} the moment the
// boat had been told "high" once, and the next save wrote that over the real setting.
//
// EVERY CHECK ABOVE PASSED THROUGHOUT. They drive `mission` directly and none of them goes
// through the rebuild - which is exactly why it took reading the Intent card's own speeds
// row in a live console to see it.
{
  const LM = grab("loadMission");
  check("18. loadMission carries `speeds` through its field whitelist",
        () => /speeds:\s*m\.speeds/.test(LM),
        "a field absent from that rebuild is DROPPED, and the migration then refills it "
          + "from mission.speed — the COMMANDED value, not the setting");
  // ... and the migration fills only what is MISSING, so a role that arrived from the
  // server is never overwritten by the commanded value.
  check("18b. ... and the migration fills only the roles that are absent",
        () => /if\(!mission\.speeds\[r\]\) mission\.speeds\[r\] = mission\.speed/.test(LM),
        "`if (!...)` — a role that arrived from the server keeps what it arrived with");
}

// 19. THE SPEED THE CONSOLE WANTS IS CHECKED AGAINST THE SPEED THE VESSEL REPORTS (review #6,
// 2026-09-14). Every sender used to assume its POST had worked - the governor recorded
// commandedSpeed before the answer and the guard set `slowed` before it - so one lost or
// refused command left a segment, or a slow-down beside a pier, at the wrong speed for good.
//
// PROVEN BY MUTATION, sidecar ASV_HTML, 6 mutations, 6 killed:
//   the reconcile never re-sends                    -> 9, 19a, 19d
//   it re-sends before SPEED_RESEND_MS              -> 19a, 19d
//   it re-sends a speed the vessel already has      -> 19b
//   it keeps a want when not under command          -> 19c
//   the operator is never told                      -> 19d
//   onState stops asking                            -> 19f
{
  const realNow = Date.now;
  let clock = 5e9;
  Date.now = () => clock;
  const run = { armed: true, estop: false, run: "running" };
  const speedsSent = () => sent.filter((x) => x.path === "/api/cmd/speed").map((x) => x.body.speed);
  try {
    sent = []; banners = [];
    commandSpeed("low");
    clock += 500;  const r1 = speedReconcile(run, { speed_key: "survey" });
    clock += 700;  const r2 = speedReconcile(run, { speed_key: "survey" });
    check("19a. a speed the vessel has not taken is RE-SENT after SPEED_RESEND_MS - and not before",
          () => r1 === null && r2 === "resent" && JSON.stringify(speedsSent()) === '["low","low"]',
          "at 500 ms " + r1 + ", at 1200 ms " + r2 + ", sent " + JSON.stringify(speedsSent()));
    sent = [];
    clock += 1500; const r3 = speedReconcile(run, { speed_key: "low" });
    check("19b. ... and once the vessel reports it, nothing more is sent",
          () => r3 === null && speedsSent().length === 0, "sent " + JSON.stringify(speedsSent()));
    sent = [];
    commandSpeed("high"); clock += 5000;
    const r4 = speedReconcile({ armed: false, estop: false, run: "running" }, { speed_key: "survey" });
    check("19c. not under autonomous command, the want is dropped and nothing more is sent",
          () => r4 === null && __want() === null && speedsSent().length === 1,
          "want=" + JSON.stringify(__want()) + " sent " + JSON.stringify(speedsSent()));
    sent = []; banners = [];
    commandSpeed("low");
    for (let i = 0; i < 6; i++) { clock += 1100; speedReconcile(run, { speed_key: "survey" }); }
    check("19d. a vessel that will not take it is TOLD to the operator once, and the console keeps trying, slower",
          () => banners.length === 1 && /NOT TAKING THE SPEED COMMAND/.test(banners[0] || "")
                && speedsSent().length === 4,
          speedsSent().length + " sends over 6.6 s, " + banners.length + " banner(s): "
                + (banners[0] || "").slice(0, 60));
    sent = [];
    commandSpeed("low"); clock += 5000;
    const r5 = speedReconcile(run, {});
    check("19e. a vessel that reports no speed_key is left alone - there is nothing to check against",
          () => r5 === null && speedsSent().length === 1, "sent " + JSON.stringify(speedsSent()));
  } finally { Date.now = realNow; }
  check("19f. every frame asks, right after the governor",
        () => /speedGovernor\(\); speedReconcile\(s, st\);/.test(H),
        "onState: the governor states the want, the reconcile checks the vessel has it");
}

// ⚠⚠ 20. THE GOVERNOR STANDS ITS SPEED DOWN WHILE A DEVIATION SETTLES.
//
// The clearance guard's edge rung answers a hazard by moving a waypoint, and then stands the
// slow and hold rungs down for EDGE_REASSESS_MS - both of them begin `if(settling) return c;`
// - because the deviation is supposed to BE the answer. Nothing stood the GOVERNOR down, so
// anything moving `want` upward inside that window (a turn ending, a line starting, the role
// changing under the splice) accelerated the boat during the two seconds the safety ladder is
// deliberately silent, on water the guard had just called foul. And the deviation was
// certified at the speed she was DOING - guardTrack projects at the measured `twMs`, and turn
// radius scales with speed - so raising it invalidates the verification of the very track she
// is now flying.
//
// ⚠ COMPUTED FROM `guardEdgeAt`, NOT LATCHED. It expires by itself and cannot stick if the
// guard stops running, which a latch set by the rung and cleared by another would not.
{
  const realNow = Date.now;
  try {
    let clock = 1000000;
    Date.now = () => clock;

    // A raise, with the deviation one second old: HELD at what is already commanded.
    world(); onTransit(); __setCommanded("survey"); guardEdgeAt = clock - 1000;
    const held = speedGovernor();

    // ⚠ THE PAIR, AND IT IS NOT OPTIONAL. Without the next two arms a governor that simply
    // never raised - or one frozen outright while settling - passes the first arm exactly as
    // the right one does. LOWERING past a hazard is always allowed; that is the direction the
    // whole ladder moves.
    // ⚠ AND onLine(), NOT onTransit(). With the transit role the governor WANTS 'high'
    // too, so `want === commandedSpeed` returns above the floor and the arm reports 'high'
    // for a reason that has nothing to do with lowering - it passes identically against a
    // governor frozen solid. On a line the role wants 'survey' (7.0 kn) against a commanded
    // 'high' (14.0), which is a genuine reduction inside the window.
    world(); onLine(); __setCommanded("high"); guardEdgeAt = clock - 1000;
    const lowered = speedGovernor();

    // The same raise with the window expired: it goes.
    world(); onTransit(); __setCommanded("survey"); guardEdgeAt = clock - (EDGE_REASSESS_MS + 1);
    const after = speedGovernor();

    check("20. the governor may not RAISE the speed while a deviation is settling - and may "
          + "still lower it, and raises again the moment the window is out",
          () => held === "survey" && lowered === "survey" && after === "high",
          "raise 1 s after the deviation -> " + JSON.stringify(held)
            + " (the transit role wants 'high'); a LOWER in the same window -> "
            + JSON.stringify(lowered) + "; the same raise " + (EDGE_REASSESS_MS + 1)
            + " ms after -> " + JSON.stringify(after) + ". The slow and hold rungs are BOTH "
            + "standing down here on purpose; a governor that accelerates into that silence "
            + "is the one part of the ladder still moving, and it is moving the wrong way");
  } finally { Date.now = realNow; guardEdgeAt = 0; }
}

// ── 20. THE FLOOR UNDER EVERY COMMAND (2026-09-26, the third live run) ────────────────────────
// The approach at the standoff went through, and she stood at the first line's end with this
// governor commanding low / survey once a second: the TURN role is LOW, and a turn at 1.5 kn
// in a 1.75 kn set does not turn. commandSpeed now floors whatever it is asked at the slowest
// speed that makes way (makesWayKey), remembers what was asked, and says so once per asked key.
var __floorNotes = [];
function flashNote(m) { __floorNotes.push(m); }
{
  S = { armed: true, estop: false, run: "running", behavior: "survey",
        status: { speed_key: "high", env_set_kn: 5.0, env_set_deg: 0, sog_kn: 6.0, cog_deg: 0, heading_deg: 0 } };   // this world's low is 4 kn
  sent = []; __floorNotes = [];
  commandSpeed("low");
  const f1 = { sent: sent.map(x => x.body && x.body.speed), notes: __floorNotes.slice(), want: __want() };
  commandSpeed("low");                                      // the same asked key again: no second note
  const f2 = { notes: __floorNotes.slice() };
  S = { ...S, status: { ...S.status, env_set_kn: 0 } };
  sent = []; __floorNotes = [];
  commandSpeed("low");                                      // calm water: low, to the letter
  const f3 = { sent: sent.map(x => x.body && x.body.speed), want: __want() };
  check("21. commandSpeed floors a key below the set - the governor's turn low, the corner slow, a resume - at the "
        + "slowest speed that makes way, remembers what was asked, says so once, and leaves calm water alone",
        () => f1.sent.includes("survey") && !f1.sent.includes("low")
              && f1.want && f1.want.key === "survey" && f1.want.asked === "low"
              && /cannot make way/.test(f1.notes.join(" ")) && /commanding survey/.test(f1.notes.join(" "))
              && f2.notes.length === 1
              && f3.sent.includes("low") && f3.want && f3.want.key === "low",
        "asked low (4 kn here) in a 5 kn set: sent " + JSON.stringify(f1.sent) + ", want " + JSON.stringify(f1.want && { key: f1.want.key, asked: f1.want.asked })
          + ", said " + JSON.stringify(f1.notes) + "; asked again: notes " + f2.notes.length
          + "; calm: sent " + JSON.stringify(f3.sent));
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED" : "\nall checks passed");
process.exit(fails ? 1 : 0);
