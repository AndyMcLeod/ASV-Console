// tests/clearance_guard.js - the buffer enforced on the BOAT, and a turn that never
// gives up while a shape remains.
//
// Andy, 2026-08-31, with a screenshot of a recorded track passing through a wharf:
//
//   "This image shows a path line intersecting a pier without any reaction from the
//    system. This is very bad. During this sort of maneuver and when extreme close range
//    is an issue, the turn should be AWAY from the shoreline or dock or other feature
//    rather than through it. Speed MAY be modified temporarily to slow and reduce impact
//    damage if a turn will not resolve. This may be a buffer related situation improperly
//    set by the user in the GUI but the 5m setting in the recent instance seems to have
//    been ignored."
//
// ⚠ THE BUFFER WAS NOT IGNORED - IT WAS NEVER APPLIED TO THE VEHICLE, and the numbers say
// so. Measured off that screenshot (Pago Pago, DriX H-8, z18 = 0.5787 m/px, buffer 5 m):
//
//     the commanded ROUTE cleared the pier by  24.8 px = 14.3 m
//     the recorded TRACK  cleared the pier by   1.0 px =  0.6 m
//
// The planner had done its job. What was missing was everything after it. And the reason
// the boat was there at all is the second measurement from the same image:
//
//     WEST end of the block, turn generated:  26 route waypoints (a teardrop)
//     EAST end, beside the pier:               4 route waypoints (the two line ends)
//
// teardropTurn refused at the pier, and punchOut's fallback for a refused reversal was a
// STRAIGHT leg between the line ends - which legClear passes, because the straight line
// genuinely is clear. What shipped was a 180 in ~26 m the hull cannot track. The boat then
// looped on its own, uncommanded, OUTBOARD - into the very feature that refused the turn.
// Refusing the turn is what put the boat on the pier: it removed the only geometry that
// was steering it away.
//
//   node tests/clearance_guard.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// The rules this suite encodes:
//   * clearanceM is a DISTANCE from the same model `blocked` is a yes/no from. The two may
//     never disagree about what a keep-out is, or the number the operator watches is not
//     the rule the route was cleared against.
//   * A refused turn is retried on the OTHER SIDE before it is given up - that is Andy's
//     "turn away from the dock", and it is the whole fix.
//   * ... and then at the SLOW radius, which is his second lever.
//   * Every rung answers to the SAME keep-out model (also pinned in turn_channel 10b).
//   * A reversal with no turn left on any rung is UNSAFE and is not shipped: it is recorded
//     red, and Add to plan refuses the pattern while it stands (tests/turn_refusal.js).
//   * The console slows, and never steers. It commands nothing unless the boat is under
//     autonomous command.
//
// PROVEN BY MUTATION: FIFTEEN mutations run against a sidecar copy of the page and the two modules;
// the check numbers are the ones that actually went red, not the ones that looked likely.
//   clearanceM: drop the "inside a poly is zero" test        -> 1, 2
//   clearanceM: ignore ko.lines                              -> 1, 3
//   clearanceM: ignore ko.points                             -> 1, 4
//   clearanceM: measure a point hazard from its CENTER       -> 1, 4, 5
//   clearanceM: forget the cap                               -> 6
//   turns: OUTBOARD ONLY - the behavior that hit the pier   -> 8, 10, 11
//   turns: never try the slow radius                         -> 10, 11
//   turns: report the LAST refusal instead of the first      -> 11
//   turns: a later rung gets a LOOSER keep-out model         -> 10, 11
//   page: ship the straight leg again - THE REPORTED DEFECT  -> 12
//   page: the refused reversal not recorded red (2026-09-16) -> 12 (and turn_refusal)
//   page: ... recorded as a hop                              -> 12 (and turn_refusal)
//   page: the red banner drops the refusal                   -> 12b (and turn_refusal 13)
//   page: the hop banner back to "would cross the obstacle"  -> 12b (and turn_refusal 7b)
//   page: slow-down with no autonomy gate                    -> 14
//   page: hand the speed back at the buffer edge             -> 15
//   page: the guard also commands a HEADING                  -> 16
//   page: the guard is never called from the tick            -> 17
//   page: the clearance row never reaches the Intent card    -> 18
//
// PROVEN BY MUTATION, 2026-09-19 - THE HELM RUNG'S DWELL AND ITS BANNER (Andy: *"no dwell... and a cause
// the banner asserts that the code hasn't established"*). Five mutations landing here, run
// against a sidecar page with every guard suite re-run; nothing survived:
//   the dwell unwired from the action                       -> 15r, 15t
//   helmSettled always true                                 -> 15r, 15t
//   the dwell ACCUMULATES instead of restarting             -> 15t
//   the dwell moved so it gags the ALARM as well            -> 15r
//   the banner asserting a set again                        -> 16c
//   firstOfEpisode reverted to `escalated`                  -> 15u
//   firstOfEpisode always true (re-solve throttle gone)     -> 15v
//   the first-action clause dropped (throttle only)         -> 15u
//
// PROVEN BY MUTATION, 2026-09-19 - THE BLIND READOUT (stage 0 of the departure work). Seven mutations,
// all four guard suites plus frame_health, off_track, end_action and page_strict re-run for
// each; nothing survived:
//   blind substituted back to clear (the defect itself)    -> 15w, 15y, 15z
//   blind counted as clear for the release dwell           -> 15e
//   blind ranked as an escalation rather than level        -> 15z
//   the blind bar removed                                  -> 15z2
//   the blind bar stops naming the state                   -> 15z2
//   the blind bar still offers PROCEED                     -> 15z2
//   the 8 s banner un-gated for blind                      -> 15z
//
// ⚠⚠ AND THREE OF THOSE FIRST SCORED AS *SURVIVED* BECAUSE THE MUTATION RUNNER COULD NOT
// READ ITS OWN OUTPUT. Its id pattern was `[0-9]+[a-z]*\.`, which parses "15z2." as "15z"
// followed by junk and matches nothing - so a real FAIL on check 15z2 was reported as a
// surviving mutation, three times, and each looked like a coverage gap in this file. The
// pattern must allow digits AFTER the letters. A runner that misreads a FAIL as a pass is
// a broken instrument, not a weak check, and it fails in the direction that costs you.
//
// ⚠ AND 15z2's FIRST DRAFT BUILT ITS BUTTON TEST AS A CONSTRUCTED RegExp, lost the
// backslashes in the concatenation, and so tested `$("#gb_low")...` with `$` meaning
// end-of-string. It could never match. A literal is compared with indexOf.
// Five more are on guard.js's side of the same change and red in tests/in_extremis.js 5,
// 5c, 6 and 6b.
//
// ⚠ AND THREE LATENT HARNESS BUGS CAME OUT OF WIRING THOSE. `guardEscapeAt` was never
// reset between scenarios, so the SECOND scenario to reach the helm had its escape silently
// throttled - invisible while every fixture escaped on its first frame, which is exactly why
// it survived until a dwell made a second frame necessary. `runRoute` likewise persisted, so
// a frame steaming directly AWAY from the wall was judged along a stale route and read
// `hold`. And 16c's first draft matched the page's own COMMENT recording the old wording and
// reported the defect as still present; it strips comments now.
//
// THE LAST ONE SURVIVED THE FIRST PASS and is why 18 exists: every check here passed with
// the operator-facing half of the feature deleted. A guard acting on a quantity nobody can
// see is most of the way back to the defect it was written for.
//
// NOTE: this suite evaluates page code SLOPPY - a direct eval, so the page's function declarations bind into this
// file. The page itself is <script type="module">, which runs STRICT: an assignment to an undeclared name passes
// here and throws in the page. tests/page_strict.js parses the page and its modules as strict modules; that runtime
// difference is not checked anywhere.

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

// THE REAL MODULES. clearanceM must be the shipped one, and it must sit beside the
// shipped `blocked` - checks 1-2 compare them against each other, which only means
// anything if both come from the file the console loads.
// blockedInfo (2026-11-02): chartedHerPoly asks it for the feature the rung is acting on, and takes the model's
// OWN poly back by ring identity - which is what lets a charted hold be an episode the console can act on.
const { blocked, blockedInfo, clearanceM } = require("../static/js/keepouts.js");
const { planeFrame } = require("../static/js/geodesy.js");
const { bbOf } = require("../static/js/geometry.js");
const { teardropTurn, turnWithRetry, minTurnRadiusM } = require("../static/js/turns.js");

// ASV_HTML points this at a SIDECAR copy for a mutation run. Without it the only way to
// mutate what this suite reads is to edit static/asv.html itself — and a suite that ignores
// the override scores every mutation as SURVIVED, which is a broken instrument rather than
// weak checks. Caught here the same way it was caught in ais_table.js on 2026-09-08: a
// mutation that deletes a counter this suite explicitly greps for came back green. Check
// 12's regex names `nUnsafeTurn++` outright, so the SUITE was never the problem — the
// instrument was reading a file nothing had written to, and reporting that as coverage.
const H = fs.readFileSync(process.env.ASV_HTML ||
                          path.join(__dirname, "..", "static", "asv.html"), "utf8");
const T = fs.readFileSync(path.join(__dirname, "..", "static", "js", "turns.js"), "utf8");

function grab(src, name) {
  const start = src.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = src.indexOf("{", start), depth = 0;
  for (;;) { const c = src[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return src.slice(start, k + 1);
}

// ⚠ SOURCE CHECKS READ CODE, NOT COMMENTS, AND TWO OF THEM LEARNED THAT THE HARD WAY.
// A check that counts `releaseSettled(` call sites, or greps for wording that was REMOVED,
// matches the note in the page that records the very thing it is looking for - so 15e went
// red for a comment that mentioned the call, and 16c reported a defect as still present
// when only its obituary was. Strip first, then match.
const codeOnly = (src) => src.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
// ⚠⚠ AND A COUNT, WHICH THIS SUITE DID NOT HAVE. It printed "all checks passed" with no
// number, so a check that stopped being reached - an early return, a block that threw before
// its checks, a rename that orphaned a whole section - would have been invisible: the suite
// says the same words for 67 checks and for 3. Every other suite in this repo prints its
// count for that reason, and one of them went twenty commits reporting nothing at all because
// it did not compile. The count is not decoration; it is the only thing that can notice a
// check disappearing.
let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok = false, err = "";
  try { ok = (typeof cond === "function") ? !!cond() : !!cond; }
  catch (e) { ok = false; err = " THREW " + (e && e.message ? e.message : e); }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (detail ? "   [" + detail + "]" : "") + err);
  if (!ok) fails++;
}

console.log("Clearance guard - the buffer applied to the boat, and a turn that keeps trying:");

// ---- A WORLD, in meters. A square "pier" 20 m on a side, a shoreline, and a pile. ----
const ORG = { lat: -14.2721, lon: -170.6944 };          // Pago Pago, where this happened
const F = planeFrame(ORG);
const sq = (e, n, half) => [
  { e: e - half, n: n - half }, { e: e + half, n: n - half },
  { e: e + half, n: n + half }, { e: e - half, n: n + half },
];
// ⚠ THE BOUNDING BOX COMES FROM THE REAL `bbOf`, NOT FROM A HAND-WRITTEN LITERAL, and
// this suite's first draft is why that is written down. `bbOf` returns {x0,y0,x1,y1};
// the obvious guess is {w,e,s,n}. With the wrong keys `inBB` rejected every feature, so
// `blocked` AND `clearanceM` both skipped the polys and lines entirely - and check 1,
// which compares the two, PASSED, because they agreed about a world containing nothing.
// A fixture that is easier to write than the real shape will agree with broken code.
const poly = (kind, ring) => ({ kind, ring, bb: bbOf(ring) });
const line = (kind, pts) => ({ kind, pts, bb: bbOf(pts) });
const PIER = poly("a dock / pier", sq(0, 0, 10));
const SHORE = line("the shoreline", [{ e: -200, n: 60 }, { e: 200, n: 60 }]);
const PILE = { kind: "a pile", e: 80, n: 0, r: 4 };
const KO = { polys: [PIER], lines: [SHORE], points: [PILE], marks: [], sys: [], chans: [] };

const near = (v, w, tol) => Math.abs(v - w) <= (tol || 0.05);

// 1-2. THE DISTANCE AND THE YES/NO ARE THE SAME MODEL. If clearanceM and blocked can
// disagree about where a keep-out is, then the number on the card is not the rule the
// route was cleared against, and watching it teaches the operator the wrong thing.
{
  const pts = [];
  for (let e = -40; e <= 120; e += 3) for (let n = -40; n <= 80; n += 3) pts.push({ e, n });
  const BUF = 5;
  const disagree = pts.filter(p => (clearanceM(p, KO) < BUF) !== blocked(p, KO, BUF));
  // ⚠ AND THE SWEEP MUST ACTUALLY HIT SOMETHING. Agreement is worthless if neither
  // function can see the world: the first draft of this fixture had the wrong bounding-box
  // keys, every feature was skipped, and this check passed with 0 disagreements over 2,214
  // points of nothing. The counts below are what makes it a check.
  const inside = pts.filter(p => blocked(p, KO, BUF)).length;
  check("1. clearanceM < buffer agrees with blocked(buffer) at every point tested",
        () => disagree.length === 0 && inside > 20 && inside < pts.length - 20,
        pts.length + " points swept, " + inside + " of them inside the buffer, "
          + disagree.length + " disagreements"
          + (disagree.length ? " e.g. " + JSON.stringify(disagree[0]) : ""));
  check("2. a point INSIDE a keep-out is zero clear, not the distance to its edge",
        () => clearanceM({ e: 0, n: 0 }, KO) === 0 && clearanceM({ e: 9, n: 0 }, KO) === 0,
        "the pier center and a point 1 m inside its edge both read 0");
}

// 3-6. EACH OF THE THREE KINDS COUNTS, and the point hazard is measured from its EDGE.
{
  check("3. a keep-out LINE (a shoreline) is measured, not skipped",
        () => near(clearanceM({ e: 0, n: 45 }, KO), 15, 0.01),
        "15 m south of a shoreline at n=60 -> " + clearanceM({ e: 0, n: 45 }, KO).toFixed(2) + " m");
  check("4. a keep-out POINT (a pile) is measured, not skipped",
        () => near(clearanceM({ e: 100, n: 0 }, KO), 16, 0.01),
        "20 m from a pile of radius 4 -> " + clearanceM({ e: 100, n: 0 }, KO).toFixed(2) + " m");
  check("5. ... from its OWN EDGE, matching blocked's `buf + r` test",
        () => !near(clearanceM({ e: 100, n: 0 }, KO), 20, 0.01),
        "measuring from the center would read 20 m and call a 4 m pile clear water");
  // The CAP is the function's own default (500); CLEAR_CAP_M (400) is what the PAGE
  // chooses to pass. Two different numbers, and asserting the page's against the
  // function's default is how the first draft of this check failed - correctly.
  check("6. open water is capped rather than walked to the horizon",
        () => clearanceM({ e: 5000, n: 5000 }, KO, 50) === 50 &&
              clearanceM({ e: 5000, n: 5000 }, KO, 400) === 400,
        "any cap is honored; the module default is "
          + clearanceM({ e: 5000, n: 5000 }, KO)
          + " and the page passes CLEAR_CAP_M");
  check("6b. ... and the page passes its own constant rather than taking the default",
        // `ko` is nogo.ko plus whatever the caller folds in (the AIS contacts, 2026-09-25) - the same
        // constant, measured against the model the guard acts on
        () => /const CLEAR_CAP_M = 400;/.test(H) && /clearanceM\(p, ko, CLEAR_CAP_M\)/.test(H)
              && /const ko = \(extra && extra\.length\) \? \{\.\.\.nogo\.ko, polys: \[\.\.\.nogo\.ko\.polys, \.\.\.extra\]\} : nogo\.ko;/.test(H),
        "so the cost of the guard is a decision in the page, visible beside the tick");
}

// ---- THE TURN LADDER ---------------------------------------------------------------- //
// A reversal pair at the end of a line, with the pier sitting in the OUTBOARD water - the
// Pago Pago geometry, reduced to its bones. E is the end of the line just run, heading
// east; F is the start of the next line, heading back west, 26 m to the north.
const LL = (e, n) => F.fromEN(e, n);
const CLEAR = { polys: [], lines: [], points: [], marks: [], sys: [], chans: [] };
const E = LL(-30, -13), Fp = LL(-30, 13);        // the two line ends, 26 m apart
const hE = 90, hF = 270;                          // out east on one line, back west on the next
const SPACING = 26, MAXHALF = Math.max(60, SPACING * 1.6);
const BUF = 5;
const minR = 10, minRSlow = 3;

function turn(ko, mR, mRs) {
  return turnWithRetry(E, Fp, hE, hF, F, ko, BUF, mR, MAXHALF, mRs);
}
// ⚠ OBSTACLES ARE PLACED FROM THE MEASURED REACH OF THE TURN, NOT FROM ARITHMETIC ON
// PAPER. The first draft of this suite worked the semicircle's reach out by hand, put the
// pier where it "should" be blocked, and every ladder check passed for the wrong reason:
// the arc stopped 7 m short of the buffer, nothing was ever refused, and the checks were
// measuring an unobstructed turn. `reach` flies the real turn in clear water and reports
// how far east and west it actually goes, so a wall can be put where it will be met.
function reach(mR) {
  const t = teardropTurn(E, Fp, hE, hF, F, CLEAR, BUF, mR, MAXHALF);
  const es = (t.pts || []).map(p => F.toEN(p).e);
  return { east: Math.max(...es), west: Math.min(...es), kind: t.kind, ok: !!t.pts };
}
const R_PLAN = reach(minR), R_SLOW = reach(minRSlow);
// A wall standing across the turn's path at `atE`, tall enough that the loop cannot go
// round the end of it.
const wall = (kind, atE) => poly(kind, [
  { e: atE - 1, n: -80 }, { e: atE + 1, n: -80 }, { e: atE + 1, n: 80 }, { e: atE - 1, n: 80 },
]);
const world = (...polys) => ({ polys, lines: [], points: [], marks: [], sys: [], chans: [] });

// 7. THE CONTROL CASE. In clear water the turn is the ordinary outboard one, on rung 1,
// and nothing here may change that. Without it, "always turn inboard" would pass every
// other check in this file.
{
  const t = turn(CLEAR, minR, minRSlow);
  check("7. in clear water the turn is the ordinary OUTBOARD one, on the first rung",
        () => t.pts && t.side === "outboard" && t.rung === 1 && !t.slow,
        "rung " + t.rung + ", " + t.side + ", " + t.kind + ", reaching "
          + R_PLAN.east.toFixed(1) + " m east of the line end at -30");
}
// 8-9. THE FIX. A pier standing in the OUTBOARD water - the Pago Pago geometry reduced to
// its bones. The old single attempt refuses and the plan ships a 180 the hull cannot fly;
// the ladder turns AWAY instead.
{
  const PIERWALL = wall("a dock / pier", R_PLAN.east - 1);
  const W = world(PIERWALL);
  const t = turn(W, minR, minRSlow);
  const old = teardropTurn(E, Fp, hE, hF, F, W, BUF, minR, MAXHALF);   // one attempt, as before
  // ⚠ THIS CHECK ASSERTED THE MECHANISM AND THE MECHANISM CHANGED (2026-09-01). It read
  // `t.side === "inboard" && t.rung === 2`, i.e. "the answer is the SAME arc swept the
  // other way, on the second rung". Andy then reported what that shape looks like on the
  // chart - *"the turns are implemented as inverted teardrop turns"* - and the ladder grew
  // a rung above it: a RACETRACK, which needs the hull's own radius of outboard water
  // (2.06 m on the small-class boat) instead of half the line spacing, and so still turns AWAY from
  // the pier without sweeping back across the survey.
  //
  // What this check exists to defend is not the side and not the rung number. It is that
  // there IS a turn, and that it does not go through the pier - refusing was what put the
  // boat on the wharf. Asserted as those properties now, so the next better shape does not
  // have to fight the test that guards the incident.
  check("8. THE REPORTED CASE: outboard is blocked by the pier, and a turn is still produced",
        () => t.pts && t.pts.length > 2 && t.rung > 1,
        "pier at " + (R_PLAN.east - 1).toFixed(1) + " m east, in the way of a turn that "
          + "reaches " + R_PLAN.east.toFixed(1) + " -> ladder rung " + t.rung + " "
          + t.side + " " + t.kind);
  // ...and the ladder prefers the DIRECT shape to inverting, which is the change itself.
  check("8b. ... and it is the direct racetrack, NOT the inverted loop back over the survey",
        () => t.kind === "racetrack" && t.side === "outboard",
        "got " + t.kind + "/" + t.side + " on rung " + t.rung
          + " (inverting is still available below it, and check 11 proves it is reached)");
  check("9. ... where the old single attempt produced NO TURN at all",
        () => !old.pts && old.why === "nogo" && t.pts && t.pts.length > 2,
        "old: refused (" + old.why + ") -> punchOut shipped a straight 180. new: "
          + t.pts.length + " waypoints, swept the other way");
  const foul = (t.pts || []).filter(p => clearanceM(F.toEN(p), W) < BUF);
  // ⚠ THE NAME READ "the inboard turn" UNTIL 2026-09-19, AND `t` HAS NOT BEEN INBOARD
  // SINCE 2026-09-01 - it is the racetrack check 8b just pinned. Harmless while an inboard
  // turn was still something the ladder could return; misleading now that turnJoinable
  // refuses every one of them (tests/turn_geometry.js 50-57).
  check("9b. ... and every waypoint of that turn is outside the buffer",
        () => t.pts && foul.length === 0,
        (t.pts || []).length + " waypoints, " + foul.length + " inside the " + BUF + " m buffer");
}
// 10. THE SECOND LEVER: slow for a tighter loop. This only reshapes a TEARDROP -- see
// turnWithRetry's note and check 10b -- so the fixture is a teardrop pair: minR 20 m
// against a 13 m half-offset, the branch a tightly-spaced plan actually takes. ONE wall,
// on the outboard side, placed BETWEEN the two measured spans: outside the tight loop and
// inside the wide one, so the only way through it is to slow down.
//
// One wall and not two, because a teardrop loops OUTBOARD ONLY -- both radii start at the
// line ends and never reach west of them -- so there is no inboard extent to discriminate
// on. Walling both sides (this check's previous draft) puts the west wall exactly on the
// line ends and refuses everything, for a reason that has nothing to do with the lever.
{
  const mR = 20, mRs = 14;                      // both > half (13) => teardrop, two sizes
  const RP = reach(mR), RS = reach(mRs);
  const eWall = (RS.east + RP.east) / 2;
  const W = world(wall("a dock / pier", eWall));
  const tSlow = turnWithRetry(E, Fp, hE, hF, F, W, BUF, mR, MAXHALF, mRs);
  const tNoSlow = turnWithRetry(E, Fp, hE, hF, F, W, BUF, mR, MAXHALF, 0);
  check("10. walled outboard, a TIGHTER (slower) loop is tried before giving up",
        () => RP.kind === "teardrop" && RS.kind === "teardrop" && RS.east < RP.east &&
              tSlow.pts && tSlow.slow === true && tSlow.rung > 2 && !tNoSlow.pts,
        "plan-speed " + RP.kind + " reaches " + RP.east.toFixed(1) + " m, slow reaches "
          + RS.east.toFixed(1) + ", wall at " + eWall.toFixed(1)
          + "; with a slow rung: rung " + tSlow.rung + " slow=" + tSlow.slow
          + ", without one: " + (tNoSlow.why || "a turn"));
  // ... and `side` is INERT on a teardrop: its loop side is fixed by which side the next
  // line is on, so rungs 1 and 2 fly the same shape. Pinned so that a future reader does
  // not conclude the inboard rung is what saved this case - the RADIUS is.
  const r1 = teardropTurn(E, Fp, hE, hF, F, W, BUF, mR, MAXHALF);
  const r2 = teardropTurn(E, Fp, hE, hF, F, W, BUF, mR, MAXHALF, "inboard");
  check("10a. ... and it is the RADIUS that saved it: `side` is inert on a teardrop",
        () => !r1.pts && !r2.pts && r1.why === r2.why,
        "outboard and inboard rungs both '" + r1.why + "' at R=" + mR
          + " - the loop side of a teardrop is fixed by which side the next line is on");
}
// 10b. ... AND IT DOES NOTHING ON A SEMICIRCLE, WHICH IS WRITTEN DOWN RATHER THAN HIDDEN.
// Where half the line offset already clears the hull's radius, the turn is a semicircle of
// radius `half` -- set by the SPACING, not the speed -- so the slow rungs fly the identical
// arc. Asserted so that "slow down and it will fit" is never offered as advice on a plan
// where it is false, and so nobody later deletes the rungs believing they always help.
{
  const RP = reach(minR), RS = reach(minRSlow);
  check("10b. ... but a SEMICIRCLE's radius is the line spacing, so slowing cannot reshape it",
        () => RP.kind === "semicircle" && RS.kind === "semicircle" &&
              Math.abs(RP.east - RS.east) < 1e-9,
        "minR " + minR + " and " + minRSlow + " both reach " + RP.east.toFixed(2)
          + " m: widening the spacing is the lever here, not slowing");
}
// 11. WHEN EVERY RUNG FAILS, the reason the operator reads is RUNG 1's - why the turn they
// expected was refused, not why a tighter inboard loop was. Walls tight enough that even
// the slow radius cannot thread them.
{
  const W = world(wall("a dock / pier", R_SLOW.east - 1),
                  wall("the shoreline", R_SLOW.west + 1));
  const t = turn(W, minR, minRSlow);
  const rung1 = teardropTurn(E, Fp, hE, hF, F, W, BUF, minR, MAXHALF);
  check("11. when every rung fails, the reason reported is the FIRST rung's",
        () => !t.pts && !rung1.pts && t.why === rung1.why &&
              JSON.stringify(t.seg) === JSON.stringify(rung1.seg) && t.rung >= 4,
        // ⚠ NOT AN EXACT RUNG COUNT. It was `=== 4`, and adding the racetrack rungs broke
        // it for a reason that has nothing to do with what it tests. The properties are
        // that the ladder kept going (a truncated ladder is the wharf bug returning) and
        // that what it reports is rung ONE's refusal - the turn the operator expected and
        // the feature that actually took it away. How many shapes it tried on the way is
        // an implementation count, and pinning it just makes the test brittle.
        "reported '" + t.why + "' with rung 1's own blocking chord, after " + t.rung + " rungs");
}

// ---- THE CALLER, AND THE RUNTIME GUARD ---------------------------------------------- //
const PO = grab(H, "punchOut");
// 12. THE STRAIGHT LEG IS NO LONGER SHIPPED. This is the line that put the boat on the
// pier: a refused reversal fell through to `legSafe(Ap,Bp)` and pushed an empty transit,
// with a comment admitting it was "a 180 the boat cannot track". It must be UNSAFE now -
// flagged red - because the console has just established that the water for that loop is
// foul on every side and at every radius it can fly.
// ⚠ AND THIS COMMENT USED TO SAY "blocking Upload", which was never true: the red was only
// drawn, commitPattern cleared it, and Upload found the straight leg clear (found 2026-09-16).
// The pair is recorded in patRed now, and Add to plan refuses while it stands - driven end to
// end in tests/turn_refusal.js; this check pins the statement that records it.
check("12. a reversal with no turn on ANY rung is flagged unsafe, not shipped straight",
      () => /if\(reversalRefused\)\{ patTransits\.push\(\[\]\); patUnsafe\.push\(\[Ap,Bp\]\); nUnsafeTurn\+\+;\s*patRed\.push\(\{run:k\+1, turn:true, why:refusedWhy, by:refusedBy, a:Ap, b:Bp\}\); continue; \}/.test(PO) &&
            PO.indexOf("reversalRefused") < PO.indexOf("if(legSafe(Ap,Bp))"),
      "recorded as a red REVERSAL, and the guard sits BEFORE the legSafe straight-leg fallback, or it would never run");
// 12b. ...AND THE BANNER SAYS WHICH OF THE TWO FAULTS IT IS. A red leg means either a
// transit blocked by a keep-out or a reversal with no flyable turn, and until 2026-09-08
// the banner called every one of them the first: "the ASV would cross the obstacle on
// those legs". For a refused reversal both halves of that are false — check 12 above
// exists precisely because the straight line between those ends IS clear — and the
// remedies differ: a blocked transit wants the line moved, a refused reversal wants
// spacing, turn speed, or lead. It went unnoticed while refused reversals were rare;
// building the turn from the two poses made the console honest about the water a turn
// really needs, and they are not rare any more.
{
  // ⚠ SCOPED TO THE BRANCH, NOT THE FILE. The comment ABOVE that branch quotes the old
  // sentence in order to explain why it was wrong, so a whole-function indexOf finds the
  // explanation rather than the code and orders them backwards. First cut of this check
  // failed for exactly that reason.
  // ⚠ AND BOTH OLD SENTENCES ARE GONE (2026-09-16). "Would cross the obstacle" is false for a
  // red hop too - Upload routes every hop again, or refuses the upload - and "the straight
  // line between those line ends is clear" was not always true: on Andy's Honolulu plan one
  // of the 18 straight legs got a detour at Upload. The refused reversal is said in
  // punchRefusal's words (tests/turn_refusal.js), the hop in its own sentence.
  const iBranch = PO.indexOf("const hopBlocks = patRed.filter(r=>!r.turn && r.block)");
  const body = iBranch < 0 ? "" : PO.slice(iBranch, PO.indexOf("else if(nNoTurn)", iBranch));
  check("12b. ... and named as its own fault, counted apart from a red hop - and neither sentence says the boat "
        + "would cross anything",
        () => /let nUnsafeTurn=0;/.test(PO) && /const nUnsafeLeg = nU - nUnsafeTurn;/.test(PO)
              && /\(nUnsafeTurn && refusal\?`\$\{refusal\.text\} `:``\)/.test(body)
              && /\(nUnsafeLeg\?`\$\{nUnsafeLeg\} hop\(s\) between runs are blocked by \$\{kindsSummary\(hopBlocks\)\}/.test(body)
              && !/would cross/.test(body) && !/straight line between those line ends is clear/.test(body),
        // A STRING: this suite's check() prints a function detail as its source rather than calling it.
        "two counts, two sentences: the refusal's text for the reversals, the hop sentence for the rest ("
        + body.length + " chars of branch read)");
}
check("13. punchOut climbs the ladder rather than making one attempt",
      () => /turnWithRetry\(Ap, Bp, hE, hF, ref, koTurn, clipBuf, minTurnR, turnMaxHalf, minTurnRSlow, easeLs, fly\)/.test(PO) &&
            /const minTurnRSlow = minTurnRadiusM\(makesWayKey\("low"\)\)/.test(PO) &&   // at the speed she can fly it (2026-09-26)
            /const easeLs = easeLsM\(\);/.test(PO) &&
            /const fly = \{spdKey: makesWayKey\(roleSpeed\("turn"\)\), approachM: Math\.max\(0\.5, \+\(mission\.approach_radius_m\) \|\| 1\)\};/.test(PO),
      "the slow radius, the eased spiral length AND the hull that has to fly the shape are "
      + "all derived from the vessel model beside the plan radius — easeLs is 0 unless the "
      + "operator asked and the hull can, and `fly` carries the APPROACH RADIUS, which has to "
      + "be the identical expression guardTrack uses or the punch and the runtime guard are "
      + "judging different boats (2026-09-10)");

const G = grab(H, "clearanceGuard");
// 14. IT COMMANDS NOTHING UNLESS THE BOAT IS UNDER AUTONOMOUS COMMAND. A slow-down sent
// while the operator is driving on RC is the console taking a control it was never given -
// and on this vessel the RC transmitter is master and is the true failsafe.
// ⚠⚠ 14-16 ASSERTED THE PRE-2026-09-02 CONTRACT AND ALL THREE ARE DELIBERATELY DIFFERENT
// NOW. Andy, having watched a DriX trace a station-keeping loop through a pier at Eastport:
// *"A vessel must consider what is ahead of it and modify trajectory or speed or final
// target to ENSURE nogo areas are never entered"*, and then, asked directly, *"console
// should take the helm in extremis."*
//
// What changed, and why each was not merely a rename:
//
//   14  THE GATE WAS THE BUG. `run === "running" && !holding` refuses to act on a boat
//       STATION-KEEPING at the end of a run - which is exactly the boat in the photograph.
//       The gate is now the console's actual authority: armed, not e-stopped.
//   15  The release margin was a DISTANCE (1.5x the buffer). It is now the counterfactual:
//       would the speed we are about to restore put the keep-out back inside the horizon?
//       Same predicate, asked of the state being proposed. See the note in the guard.
//   16  "IT NEVER STEERS" IS NO LONGER TRUE, ON INSTRUCTION - but only at the last rung,
//       and only when stopping provably would not answer. 16b is the guard that keeps that
//       narrow.
// ⚠⚠ STRIPPED, AND THIS CHECK IS THE THIRD IN THIS FILE TO NEED IT. The two absence
// clauses below are satisfied by the CODE and broken by any COMMENT that merely names the
// old gate - which is what a comment explaining WHY guardTrack bails on `st.holding` does.
// The header records the other two: 15e went red for a comment that mentioned the call, and
// 16c reported a defect as still present when only its obituary was. An absence check that
// reads comments cannot tell a fix from its own explanation.
const G14 = codeOnly(G);
check("14. the guard acts whenever the console HAS authority — armed and not e-stopped — " +
      "and not only while a plan is running",
      () => /const act = !!\(S && S\.armed && !S\.estop\)/.test(G14)
            && !/run === "running"/.test(G14) && !/st\.holding/.test(G14),
      "the old gate excluded a station-keeping boat, which is the case that was reported; "
      + "asserted on the code with comments stripped, so an explanation of the old gate "
      + "cannot fail it");
check("15. the release is the COUNTERFACTUAL, not a distance margin — it asks whether the " +
      "speed being restored would trigger it again",
      // ⚠ THE RULE ITSELF LIVES IN guard.js AND IS TESTED THERE (in_extremis 11b/11c). This
      // half only pins the WIRING, because a source check cannot see reachability: the first
      // version matched `guardAssess(p, velBack, drift` and a mutation that made the branch
      // dead with `if(false)` left that text in place and survived.
      () => /restoreVel\(vel, drift, back\)/.test(G) && /guardAssess\(p, velBack/.test(G)
            && !/c\.m > buf \* 1\.5/.test(G),
      "slowing changes the very quantity being tested, so releasing on it oscillates");
// ── 15b-15d. THE RELEASE IS DAMPED, AND THE DAMPING IS DRIVEN ─────────────────────────
// Andy's log, 2026-09-10, in the 35 s before a survey was stopped: 36 speed commands,
// alternating low / survey about once a second. The counterfactual above is the correctness
// test - "would the speed I am about to restore trigger it again?" - and it was not enough,
// because on that plan the question ITSELF was unstable: the route had waypoints 0.20 m
// apart, far finer than the approach radius projectRoute advances on, so 2.80 kn read `slow`
// and 2.99 kn read `clear` from the same position. The root is fixed upstream (turns.js
// thinTrack); this is the damping that should have been here anyway.
{
  const decl = H.slice(H.indexOf("const RELEASE_HOLD_MS"), H.indexOf("const RELEASE_HOLD_MS") + 120);
  const HOLD = +(decl.match(/RELEASE_HOLD_MS = (\d+)/) || [])[1];
  // eslint-disable-next-line no-eval
  const NL = String.fromCharCode(10);
  const drive = eval("(function(){ let clearHoldAt = 0; const RELEASE_HOLD_MS = " + HOLD + ";" + NL
                     + grab(H, "releaseSettled") + NL + " return releaseSettled; })()");
  let t = 1000;
  const steps = [];
  for (let i = 0; i < 12; i++) { t += 500; steps.push(drive(true, t)); }
  const firstTrue = steps.indexOf(true);
  check("15b. one frame of clear water does not hand the throttle back",
        HOLD >= 2000 && firstTrue > 0 && (firstTrue + 1) * 500 >= HOLD,
        "clear water every 500 ms: the release comes on frame " + (firstTrue + 1) + " at "
        + ((firstTrue + 1) * 500) + " ms, against a " + HOLD + " ms dwell. The ladder still "
        + "SLOWS on the frame it sees the trouble - fast to protect, slow to release");

  // The oscillation itself: clear, not clear, clear, ... must never release.
  let t2 = 1000, released = 0;
  for (let i = 0; i < 40; i++) { t2 += 1000; if (drive(i % 2 === 0, t2)) released++; }
  check("15c. ... and an alternating reading never releases at all",
        released === 0,
        "40 s of clear/not-clear at 1 Hz - the exact cadence recorded in his log - released "
        + released + " time(s). A single frame's opinion is what put 36 throttle commands "
        + "into 35 seconds");

  // And it is a DWELL, not a deadline: the clock restarts every time the water goes bad.
  let t3 = 1000;
  drive(true, t3); t3 += 3000; drive(true, t3);          // 3 s of clear, nearly there
  drive(false, t3);                                       // one bad frame
  t3 += 3000;
  check("15d. ... and one bad frame restarts the dwell rather than shortening it",
        drive(true, t3) === false,
        "3 s clear, one frame not clear, 3 s clear again -> still held. A dwell that only "
        + "counted total clear frames would be released by exactly the pattern it exists for");
}

// 15e. AND THE DWELL IS EVALUATED ONCE, UNCONDITIONALLY, ABOVE THE BRANCH. Written as a
// reset on the not-clear path it is a line anybody can delete with no check reddening -
// which it was, and a mutation sweep proved it: removing the reset let a dwell banked
// before a slow episode release the throttle on the first clear frame after it. Placed
// here the property holds by construction: the only way the dwell advances is for THIS
// frame to have read clear.
check("15e. the dwell is asked once a frame, above the branch, so no path can skip it",
      () => { const Gs = codeOnly(G);
        return (Gs.match(/releaseSettled\(/g) || []).length === 1
            && Gs.indexOf("releaseSettled(") < Gs.indexOf('if(a.level === "clear")')
            && /const clearRun = releaseSettled\(a\.level === "clear", Date\.now\(\)\);/.test(Gs)
            && /release = release && clearRun;/.test(Gs); },
      (codeOnly(G).match(/releaseSettled\(/g) || []).length + " call site(s) in CODE, "
      + ((codeOnly(G).indexOf("releaseSettled(") < codeOnly(G).indexOf('if(a.level === "clear")')) ? "above" : "BELOW")
      + " the clear branch. Two call sites, or one inside a branch, and the reset is "
      + "something a path has to remember rather than something it cannot avoid");

// ── 15f-15h. A DEVIATION CANNOT ANSWER A TURN, SO THE LADDER ASKS THE RUNG THAT CAN ────
//
// Andy, 2026-09-10: *"The deviation rung can't answer a turn. Re-generating the reversal
// tighter or further inboard is a real amendment; moving one arc vertex is not."* His log
// proves the diagnosis - not one /api/cmd/amend all session, with the whole deviation budget
// unspent, because edgeAround may move a CORNER and a reversal is a run of vertices a meter
// apart. But the answer to a turn was never a deviation: a turn's trouble is TRACKING, and
// the lever on tracking is SPEED. On his own plan, from where the guard stopped her:
//
//     3.0 kn (survey):  hold    "entry in 14 s under way"
//     1.5 kn (low):     clear   "nothing within 45 s on the route ahead"
//
// So before the ladder takes the way off it asks whether going slower answers it - the same
// shape as the release counterfactual, asked of the state being proposed.
//
// ⚠ DRIVEN, on tests/in_extremis.js's pier. A source check could not tell a rung that fires
// from one that is unreachable, and this rung's whole value is that it fires INSTEAD of the
// hold.
{
  const G4 = require("../static/js/guard.js");
  const V = { SPEED_KN: { low: 1.5, survey: 6.0, high: 12.0 }, MAX_TURN_RATE_DEG_S: 60 };
  let clearance = { m: 25, kind: "a dock / pier", slowed: false, prev: null, info: null };
  let guardLevel = "clear", clearAlarmAt = 0, guardActedAt = 0, guardEscapeAt = 0;
  let guardEdgeAt = 0, edgeSpentM = 1e9, edgeCount = 0, guardOverride = null, guardHeld = null;
  let edgeSearchAt = 0;                                  // when the deviation SEARCH last ran (2026-09-26)
  let clearHoldAt = 0, commandedSpeed = null, resumeSlow = false, slowLieu = null;
  let helmHoldAt = 0;
  // THE HOLD'S OWN RECORD (2026-09-21). It is READ before anything writes it, so a bundle
  // without it is a bare ReferenceError on the very first frame - the same way this suite
  // broke when HELM_DWELL_MS landed.
  let holdWant = null;
  // The escape rung's own flag: it gags the speed governor for the episode. Declared here so
  // the rung writes a BINDING rather than creating a global, and so a check can read it.
  let escapeThrottle = false;
  // setPlanIntent as the PAGE has it - it records the intent AND clears the guard's
  // per-episode record ("a new commanded motion is a new decision"). Both halves matter:
  // the retraction of a refused escape has to put that record back, and a stub that only
  // recorded the intent would make that half of the check unfalsifiable.
  // The picture's generation lives where the page puts it: inside setPlanIntent, which
  // is called at every site that installs a NEW commanded route and at neither of the
  // two that AMEND one.
  let planGen = 0;
  const setPlanIntent = (k, p, r) => {
    planGen++;
    planIntent = {kind: k, why: [], route: (r || []).length};
    guardOverride = null; edgeSpentM = 0; edgeCount = 0; guardActedAt = 0; holdWant = null;
    return planIntent;
  };
  let grant = null, grantMemo = null, grantEndSay = null;
  // The rest of the grant's state. `grantStop` latches the stall/clock STOP so it is
  // commanded once; `grantLast` is what HOLD THE GRANT restores; `grantTrueLevel` is the
  // TRUE model's verdict for the bar. All null in this world - no berth is ever latched
  // here - but the SYMBOLS have to exist or clearanceGuard is a ReferenceError on frame one.
  let grantStop = null, grantLast = null, grantTrueAt = 0, grantTrueLevel = null;
  const logGrantEvent = () => {};
  const { berthClearM, berthNeedM, grantFilter, grantProved, grantedFeatures,
          inCorridor, recessionGiveM } = require("../static/js/berth.js");
  const GRANT_STANDDOWN_MS = 20000, OVERRIDE_GIVE_M = 5, GUARD_HELM_S = G4.HELM_S;
  let grantProofAt = 0, grantStallAt = 0;
  const RELEASE_HOLD_MS = +(H.match(/RELEASE_HOLD_MS = (\d+)/) || [])[1];
  const SLOW_ANSWER_MS = +(H.match(/const SLOW_ANSWER_MS = (\d+)/) || [])[1];
  // READ FROM THE PAGE, NOT RETYPED — a dwell this suite believes is 1.5 s while the page
  // uses some other number is a suite testing a console that does not exist.
  const HELM_DWELL_MS = +(H.match(/const HELM_DWELL_MS = (\d+)/) || [])[1];
  let planIntent = { why: [] }, sent = [], notes = [];
  const guardAssess = G4.assess, groundVel = G4.groundVel, restoreVel = G4.restoreVel;
  const edgeCapM = G4.edgeCapM, edgeText = G4.edgeText, GUARD_HORIZON_S = G4.HORIZON_S;
  // THE AIS KEEP-OUTS (2026-09-25): clearanceGuard builds the contacts' model every frame and asks the
  // return tick above every branch, so the names must exist. No contacts live here, and the poll is
  // always fresh - an EMPTY model, never a STALE one - so every check in this file is the charted
  // world it always was (tests/ais_avoid.js is where a contact stands).
  const { aisKeepouts, aisAvoidKeepouts, aisRoundKeepout, convexHull, AIS_KO_STALE_S,
          AIS_LOOKAHEAD_M, aisInReach, aisReachM } = require("../static/js/ais_keepout.js");   // the ladder's reach (2026-09-29)
  // the guard's model of slowing down (2026-10-03): the in-gear profile, and the console's command delay
  const { slowLaw, slowProfile, speedStep } = require("../static/js/coast.js"), { SPEED_CMD_LATENCY_S, SPEED_RAMP_KN_S } = require("../static/js/turns.js");
  // a speed ordered over the ground (2026-11-29): what the slow rung, the cuts and the look-ahead ask of a key and of the
  // hull (isSogKey, keyTwKn, sogLimitsKn - lifted below). This world's hulls say no speed_order, so every key here is
  // through the water, as it was; tests/sog_order.js is where a hull ordered over the ground is driven.
  const { sogHoldKn } = require("../static/js/sogorder.js");
  const GUARD_HOLD_S = G4.HOLD_S;                    // the way round's run-out (2026-09-28)
  let aisVessels = [], aisPolledAt = Infinity, aisShow = false, aisAvoid = null;
  let aisKoDrawn = [], aisKoNote = null, aisKoStale = false, aisKoBlindSaid = false, aisKoWantedAt = 0;
  let aisKoUnplaced = []; const aisKoUnplacedSaid = new Map();   // NOT PLACED (2026-12-13): the page's own two
  // (AIS_AROUND_RETRY_MS was read from the page here, because it had once been retyped as 30000 while the page
  //  moved to 10 s. The page has no retry timing at all since 2026-11-02 - a re-try is gated on the MODEL, not
  //  on a clock - so there is nothing left to read, and the stale regex that answered NaN goes with it.)
  const AIS_RETURN_BACK_M = 100, AIS_RETURN_DWELL_MS = 4000, AIS_AROUND_STEP_M = 5;
  const logClient = () => {}, heldResuming = false;
  // ⚠ SWAPPABLE, because the escape rung's own behavior was untestable while this was a
  // constant null: every helm frame took the BOXED IN branch and no /api/cmd/escape could
  // ever be posted, so nothing in this repo had ever executed the rung that steers the boat.
  // null still means boxed in, which is what 15q-15t are about.
  let escCourse = null;
  const escapeCourse = () => escCourse;
  // ⚠ A STUB THAT RETURNS undefined IS NOT AN ANSWER. The guard's rungs read what their
  // command answered (2026-09-22) - a claim on this ladder may not outlive a refusal - so a
  // stub that hands back nothing makes the whole ladder throw. It answers what the real
  // cmd() answers: {ok:true, state:{}} normally, and the three-state failure when a test
  // asks for one by setting `refuseCmd` to a path.
  let refuseCmd = null, refuseAs = "refused";
  // WHO EACH ORDER SAYS GAVE IT (15v2, 2026-12-13): every post this world makes, with the source and the reason it was
  // handed (the page sends them as two request headers - see cmd). NEVER CLEARED, so 15v2 reads the whole run.
  const whoLog = [];
  const cmd = (p2, b2, i2) => { sent.push(p2 + (b2 && b2.speed ? ":" + b2.speed : ""));
    whoLog.push({ p: p2 + (b2 && b2.speed ? ":" + b2.speed : ""), src: i2 ? i2.src : null, why: i2 ? i2.why : null });
    if (refuseCmd && refuseCmd === p2) {
      return Promise.resolve(refuseAs === "lost"
        ? { ok: false, error: "network error", sent: true, refused: false }
        : { ok: false, error: "ARM before commanding the boat", sent: true, refused: true });
    }
    return Promise.resolve({ ok: true, state: {} }); };
  const flashNote = (m) => notes.push(m);
  const setRefuse = (p2, how) => { refuseCmd = p2 || null; refuseAs = how || "refused"; };
  let banners = [];
  // WHAT THE BAR WAS LAST DRAWN WITH (15y2, 2026-12-13): the level it was handed, or null for the bar taken down. A spy,
  // because leaving rest used to redraw it as GUARD BLIND for the whole dwell over a boat that had a course again.
  let barLast;
  const showBanner = (m) => banners.push(m), setViolations = () => {},
        renderGuardBar = (a2) => { barLast = a2 ? a2.level : null; };
  // THE RELEASE NOTE'S TWO HELPERS (15y2, 2026-12-13). A release with neither an escape's claim nor an operator's LOW
  // standing asks govHeldBy and names the speed it gives back - and no scene in this world had ever driven one (15z4b's
  // runs under an escape's claim, which the note's ternary answers first). Stubs: the note's wording and govHeldBy's
  // answers are tests/governor_says.js's.
  const govHeldBy = () => null, spdTxt = (k) => String(k);
  const updateMissionCard = () => {}, render = () => {}, holdClearAt = () => 12;
  // ⚠⚠ A SPY, NOT A NO-OP, SINCE 2026-09-23. The escape rung now banks the survey's unflown
  // remainder before it overwrites the plan - the thing the hold rung has done since
  // 2026-09-10 and the escape rung never did, which is what left a live survey with no way
  // back. What matters here is not WHAT it captured (guard_resume drives the real function
  // against the real record) but WHEN: one line later `runRoute` is the single escape
  // waypoint, and a capture taken then banks the escape instead of the survey. So the spy
  // records the route it SAW, and 15z12 asserts that was still the survey.
  const markSaw = [];
  const markGuardHeld = () => { markSaw.push(runRoute ? runRoute.length : 0);
                                guardHeld = { spy: true }; };
  const guardHeldOffer = () => null, guardOverrideOk = () => false;
  const guardHazardKey = () => null, aisNearestPoly = () => null;   // the override's key and the closing test (2026-09-28) - no override stands in this world
  const lowLatched = () => false;                                     // no operator's low latch in this world either
  let roleKey = "survey", speedWant = null;          // 15p switches the CONFIGURED role speed
  const roleSpeed = () => roleKey, speedRole = () => "survey";
  const ref = planeFrame({ lat: 43.07, lon: -70.76 });
  const wall = (n0) => { const r = [{ e: -400, n: n0 }, { e: 400, n: n0 },
                                    { e: 400, n: n0 + 300 }, { e: -400, n: n0 + 300 }];
    return { polys: [{ ring: r, bb: bbOf(r), kind: "a dock / pier" }],
             lines: [], points: [], marks: [], sys: [], chans: [] }; };
  let nogo = { ready: true, frame: ref, ko: wall(30), buffer: 5 };
  let asv = null, S = null, runRoute = null, runUnsafe = [];
  const mission = { approach_radius_m: 2 };
  const EDGE_REASSESS_MS = 2000, GUARD_REASSESS_MS = 6000;
  const edgeCapM2 = edgeCapM;
  const updateClearance = () => clearance;
  // review #14: the ladder ACTS only in the supervising tab, and this world is that tab. A view-only one is
  // tests/supervisor_page.js's subject: it assesses, draws and alarms, and commands nothing.
  const supervising = () => true;
  // eslint-disable-next-line no-eval
  const NL2 = String.fromCharCode(10);
  // ⚠ EVERY PAGE FUNCTION clearanceGuard CALLS HAS TO BE PULLED IN HERE, and a new one is
  // easy to forget: `helmSettled` (the in-extremis dwell, 2026-09-19) crashed this whole
  // suite with a bare ReferenceError until it was added, which the crash guard above reports
  // as one failed check rather than as silence.
  // took() and notTookSay() are the page's ONE success test and its operator wording.
  // Without them the rungs' retraction throws ReferenceError INSIDE a .then - an
  // unhandled rejection that the summary can beat to process.exit, so the retraction
  // silently does nothing and the checks go red for a reason that looks like the page.
  const guard = eval("(function(){ " + grab(H, "took") + NL2 + grab(H, "notTookSay") + NL2
                     // the look-ahead's two facts beside the route, and the amend splice at the vessel's index (2026-10-06)
                     + "let routeCmdsInFlight = 0, legStart = null, lastWpIndex = null;" + NL2 + grab(H, "spliceAt") + NL2
                     // which plan a frame says is aboard, and the way out of a buffer (2026-12-16)
                     + "let routeCmdSent = null, leaving = null;" + NL2 + grab(H, "routeAboard") + NL2 + grab(H, "leavingBuffer") + NL2
                     + "function legStartsHere(){}" + NL2
                     + grab(H, "guardTrack") + NL2 + grab(H, "releaseSettled") + NL2
                     // HER when "she" is charted - the model's own poly, so the episode can be about a pier
                     // and not only a contact (2026-11-02, "or any other contact")
                     + grab(H, "chartedHerPoly") + NL2
                     // ⚠ AND WHAT chartedHerPoly CALLS (2026-11-03, the third review's blast-radius lens). Its
                     // ambiguity test asks koWithoutFeature on every frame whose entry reach finds nothing, and
                     // this bundle did not hold it: today unreached, so green, and a bare ReferenceError on the
                     // first scene that does reach it - swallowed by the tryIt every scene here wraps the ladder
                     // in, so the suite would report a wrong NUMBER rather than a stack. herOnlyModel is the
                     // same case one layer down.
                     + "let _koLessKey = null, _koLess = null;" + NL2 + grab(H, "koWithoutFeature") + NL2
                     + grab(H, "herOnlyModel") + NL2
                     + grab(H, "aroundOthers") + NL2
                     // ON STATION the ladder judges the drift and says so in its own words (2026-09-30)
                     + grab(H, "guardOnStation") + NL2 + grab(H, "onStationWhy") + NL2
                     + grab(H, "helmSettled") + NL2
                     + grab(H, "sendSpeed") + NL2 + grab(H, "commandSpeed") + NL2
                     // the slow-down that MAKES WAY (2026-09-26): asked by rung 2 and the hold's lieu
                     + grab(H, "slowestMakingWayKey") + NL2 + grab(H, "slowKeyFor") + NL2
                     // "already slow" by what she is doing, the slow-down flown as she flies it (2026-10-03)
                     + H.match(/const IN_CUT_MS = [^;]*;/)[0] + NL2 + grab(H, "cutAge") + NL2 + grab(H, "cutUnderWay") + NL2
                     + grab(H, "slowingOpts") + NL2 + grab(H, "twNowMs") + NL2
                     + grab(H, "setMsNow") + NL2 + grab(H, "makesWayKey") + NL2
                     // which keys are ordered over the ground, and the speed through the water one is run at (2026-11-29)
                     + grab(H, "sogHull") + NL2 + grab(H, "isSogKey") + NL2 + grab(H, "sogLimitsKn") + NL2 + grab(H, "keyTwKn") + NL2
                     // ... the most a key can have her through the water, the faster of two keys, the speed a release restores
                     + grab(H, "keyTwMaxKn") + NL2 + grab(H, "keyFaster") + NL2 + grab(H, "restoreSpeed") + NL2
                     // ⚠ THE LAUNCH GRANT (2026-09-19). clearanceGuard asks grantNow() on EVERY
                     // frame, above every branch, so a bundle without it is a bare ReferenceError on
                     // the first frame. In THIS world no berth is ever latched, so grantNow returns
                     // null and every check in this file exercises the OPEN regime - which is the
                     // point: that these suites pass UNMODIFIED is the evidence that OPEN is today's
                     // console. tests/berth_grant.js is where a grant actually stands.
                     + grab(H, "berthAt") + NL2 + grab(H, "grantMembers") + NL2
                     + grab(H, "grantNow") + NL2
                     // grantTick is the grant's LIFECYCLE and clearanceGuard asks it every frame,
                     // above every branch. No berth is latched in this world so it returns at its
                     // first line, but the SYMBOL has to exist or the first frame is a
                     // ReferenceError - which the crash guard reports as one failed check.
                     // ⚠ THE TWO ENDS ARE DIFFERENT FUNCTIONS AND BOTH ARE NEEDED.
                     // stopAtBerth() is the stall/clock end, which STOPS her and KEEPS the
                     // grant; standDownEnd() is the end that restores the ladder and
                     // therefore holds the helm. helmStoodDown() is what READS grantEndSay,
                     // and clearanceGuard asks it in front of the escape.
                     + grab(H, "grantTick") + NL2 + grab(H, "stopAtBerth") + NL2
                     + grab(H, "standDownEnd") + NL2 + grab(H, "helmStoodDown") + NL2
                     + grab(H, "endGrant") + NL2
                     + grab(H, "commandSpeed") + NL2
                     // the AIS keep-outs and the return (2026-09-25) - asked every frame, above every branch
                     + grab(H, "aisGuardWanted") + NL2 + grab(H, "aisKeepoutsNow") + NL2
                     + grab(H, "aisNearestKind") + NL2 + grab(H, "aisAvoidOpen") + NL2
                     + grab(H, "aisReturnTick") + NL2
                     // the way round a contact that stays (2026-09-27): returns at its first line here (no episode)
                     + grab(H, "koWithAis") + NL2 + grab(H, "aisAroundPlan") + NL2 + grab(H, "aisAroundTick") + NL2
                     // the tighter way round (2026-09-28): unreached here (no episode), declared so a later check cannot trip on it
                     + grab(H, "sameContact") + NL2 + grab(H, "aisHerPoly") + NL2 + grab(H, "koRoundHer") + NL2 + grab(H, "tautRoundHer") + NL2
                     // a held resume in flight has her (2026-09-28): never in flight in this world, so the rungs always act
                     + H.match(/const HELD_RESUME_OWNS_MS = [^;]*;/)[0] + " let heldResumingAt = 0, guardMoved = 0, guardMovedHow = null, holdBackAt = 0;" + NL2
                     + grab(H, "heldResumeOwns") + NL2 + grab(H, "guardMove") + NL2
                     + "let heldResuming = false; const patClipBufM = () => nogo.buffer || 0; async function resumeHeldSurvey(){}"
                     + " const LINE_MATCH_M = 5; const onLineM = () => false; const legOfLine = () => null;" + NL2
                     // the underway splice is not this suite's (2026-11-04): no contact ever stands in this world,
                     // so the tick would gate itself out on frame one - stubbed like resumeHeldSurvey above; the
                     // real one is driven by tests/ais_avoid.js
                     + "function aisAroundUnderwayTick(){}" + NL2
                     + grab(H, "clearanceGuard").replace(/^function /, "return function ")
                     .replace("return function clearanceGuard", "const clearanceGuard = function")
                     + "; return clearanceGuard; })()");
  const runFrame = (sogKn, slowed) => {
    const NM = 111320;
    asv = { lat: ref.lat, lon: ref.lon };
    runRoute = [{ lat: ref.lat + 60 / NM, lon: ref.lon }, { lat: ref.lat + 120 / NM, lon: ref.lon }];
    S = { armed: true, estop: false, run: "running", behavior: "survey",
          status: { cog_deg: 0, sog_kn: sogKn, heading_deg: 0, env_set_deg: 0, env_set_kn: 0,
                    holding: false, drifting: false } };
    globalThis.window = globalThis; window._wpIndex = 0;
    clearance = { m: 25, kind: "a dock / pier", slowed, prev: null, info: null };
    // A FRESH EPISODE, so the hold rung's own record goes back too - the page clears both
    // where it clears guardOverride, and a fixture that did not would find the latch already
    // set by an earlier scenario and be told nothing was commanded.
    guardLevel = "clear"; clearHoldAt = 0; guardActedAt = 0; holdWant = null;
    sent = []; notes = []; planIntent = { why: [] };
    guard();
    return { sent: sent.slice(), notes: notes.slice(), why: planIntent.why.slice(), level: clearance.level };
  };
  const fast = runFrame(6.0, false);
  const already = runFrame(6.0, true);
  check("15f. standing at the pier, the ladder SLOWS instead of stopping when low would clear",
        fast.level === "hold" && fast.sent.includes("/api/cmd/speed:low")
        && !fast.sent.includes("/api/cmd/hold"),
        "the rung reads " + fast.level + " at 6 kn and the guard sent " + JSON.stringify(fast.sent)
        + ". A hold destroys the run and hands a stopped hull to the tide; slowing costs a few "
        + "meters of way, and 15k-15n hold her if it is not taken or stops answering");
  check("15g. ... and says WHY, on the note and on the Intent card",
        /SLOWED to low rather than stopping/.test(fast.notes.join(" "))
        && fast.why.some((w) => /SLOWED instead of holding/.test(w.s)),
        "\"" + (fast.notes[0] || "") + "\"");
  // ⚠ AND THE ANSWER HAS TO BE ONE SLOWING ACTUALLY GIVES. Two ways it does not, and both
  // must still stop the boat: the pier close enough that low speed is inside the hold time
  // as well, and a set carrying her on regardless - where stopping is not the answer either
  // and the helm rung is the one that is.
  const runAt = (n0, sogKn, setKn) => {
    nogo = { ready: true, frame: ref, ko: wall(n0), buffer: 5 };
    const NM = 111320;
    asv = { lat: ref.lat, lon: ref.lon };
    runRoute = [{ lat: ref.lat + 60 / NM, lon: ref.lon }, { lat: ref.lat + 120 / NM, lon: ref.lon }];
    S = { armed: true, estop: false, run: "running", behavior: "survey",
          status: { cog_deg: 0, sog_kn: sogKn, heading_deg: 0, env_set_deg: 0,
                    env_set_kn: setKn, holding: false, drifting: false } };
    globalThis.window = globalThis; window._wpIndex = 0;
    clearance = { m: n0 - 5, kind: "a dock / pier", slowed: false, prev: null, info: null };
    // A FRESH EPISODE, so the hold rung's own record goes back too - the page clears both
    // where it clears guardOverride, and a fixture that did not would find the latch already
    // set by an earlier scenario and be told nothing was commanded.
    guardLevel = "clear"; clearHoldAt = 0; guardActedAt = 0; holdWant = null;
    sent = []; notes = []; planIntent = { why: [] };
    guard();
    return { sent: sent.slice(), level: clearance.level };
  };
  const tooClose = runAt(18, 6.0, 0);
  // ⚠ 18 m, NOT 30 (2026-09-19). At 30 m a 2 kn set is no longer in extremis: stopping
  // postpones contact by 27 s, which is longer than a decision needs, so the ladder holds and
  // escalates instead. The rung this check is about starts at 18 m on the same set - see
  // tests/in_extremis.js 5 and 5b, which pin both sides of that boundary.
  const beingSet = runAt(18, 6.0, 2.0);
  check("15i. ... and never when slowing would NOT answer it - then it still stops",
        tooClose.sent.includes("/api/cmd/hold") && !tooClose.sent.includes("/api/cmd/speed:low"),
        "pier 18 m off: at 1.5 kn the entry is still inside the hold time, so low is not an "
        + "answer and the guard sent " + JSON.stringify(tooClose.sent) + ". A rung that slowed "
        + "here would leave the boat standing on, more slowly, into the same feature");
  check("15j. ... nor in extremis, where stopping is not the answer either",
        beingSet.level === "helm" && !beingSet.sent.includes("/api/cmd/speed:low"),
        "with a 2 kn set onto the pier the rung reads " + beingSet.level + " and the guard sent "
        + JSON.stringify(beingSet.sent) + ". The drift-only track enters too, so taking way off "
        + "- fast or slow - hands her to the tide; that is the helm's case, not this one");
  nogo = { ready: true, frame: ref, ko: wall(30), buffer: 5 };

  check("15h. ... but NOT when she is already slow - then low IS the state being assessed",
        already.sent.includes("/api/cmd/hold") && !already.sent.includes("/api/cmd/speed:low"),
        "already slowed -> " + JSON.stringify(already.sent) + ". Offering the answer that has "
        + "already been tried would leave the boat standing on at low speed with the ladder "
        + "believing it had acted");

  // ── 15k-15n. ...AND THE SLOW-DOWN HAS TO BE TAKEN, AND KEEP ANSWERING, OR SHE IS HELD ─────
  //
  // Review #2, 2026-09-14. Every check above runs ONE frame from a fresh guard, and the defect
  // was on the SECOND: the rung spends the escalation, so a boat that did not actually slow - a
  // speed command refused or lost - read `hold` on every later frame, never escalated, and was
  // never held ("low" at 30 m, then NOTHING from 30 m to 10 m at 6 kn). Driven here over
  // CONSECUTIVE frames with guardLevel and `slowed` carried and the clock stepped - the
  // transient a single-statement fixture never contains.
  //
  // PROVEN BY MUTATION, sidecar ASV_HTML, 8 mutations, 8 killed (numbers are the checks that went red):
  //   the in-lieu check removed                           -> 15k, 15m, 15n
  //   the slow-down always counted as taken               -> 15k, 15n
  //   the vessel's speed_key ignored, SOG only            -> 15o (SURVIVED until 15o was added:
  //                                                          in every other fixture key and SOG agree)
  //   slowing always counted as still answering           -> 15m
  //   slowLieu never recorded when the rung fires         -> 15k, 15m, 15n
  //   no deadline: hold on the first untaken frame        -> 15k
  //   the deadline fires whether or not it was taken      -> 15l, 15n
  //   the speed-over-ground fallback loses its 0.2 kn     -> 15n
  //
  // AND THE SAME TWO FAULTS IN THE HOLD RUNG ITSELF, 2026-09-21 - see 15n2 and 15n3:
  //   the hold is never re-sent when it is not taken      -> 15n2
  //   ...re-sent on EVERY frame, with no throttle         -> 15n2
  //   ...the record is never written, so nothing re-sends -> 15n2
  //   the latch is never set: the hold fires every frame  -> 15n2
  //   the rising edge is the act test again               -> 15n3
  //   the retry ignores the vessel's ANSWER               -> SURVIVES HERE, and is killed by
  //                                                         guard_resume.js 8d. The cmd stub
  //                                                         in this world only records, so
  //                                                         S.behavior never becomes "hold"
  //                                                         and there is no taken hold here
  //                                                         to get wrong. Recorded rather
  //                                                         than claimed as covered.
  const realNow = Date.now;
  const T0 = 5e9;             // far from zero, or `settling` (now - guardEdgeAt < 2 s) gates the rung
  let clock = T0;
  Date.now = () => clock;
  const step = (ms, n0, sogKn, key, cogArg, setKn, beh) => {
    clock = T0 + ms;
    nogo = { ready: true, frame: ref, ko: wall(n0), buffer: 5 };
    const NM = 111320;
    asv = { lat: ref.lat, lon: ref.lon };
    runRoute = [{ lat: ref.lat + 60 / NM, lon: ref.lon }, { lat: ref.lat + 120 / NM, lon: ref.lon }];
    // ⚠ `cog` NULL IS THE BLIND CASE, and it is what a STOPPED vessel reports. Passing
    // null here is how 15w-15y drive it; every existing caller omits the argument and gets 0.
    // ⚠ `setKn` IS THE IN-EXTREMIS KNOB, and it defaults to the still water every caller
    // before 15u assumed. A set ONTO the feature is what rates a frame `helm` rather than
    // `hold` - see 15j - and 15u needs one frame of it and then none.
    const status = { cog_deg: (cogArg === undefined ? 0 : cogArg), sog_kn: sogKn,
                     heading_deg: 0, env_set_deg: 0, env_set_kn: (setKn === undefined ? 0 : setKn),
                     holding: false, drifting: false };
    if (key !== undefined) status.speed_key = key;
    // `beh`: the run's behavior, "survey" unless a check says otherwise - 15y5 needs the guard's own hold (2026-12-13)
    S = { armed: true, estop: false, run: "running", behavior: beh || "survey", status };
    globalThis.window = globalThis; window._wpIndex = 0;
    clearance = { m: n0 - 5, kind: "a dock / pier", slowed: clearance.slowed, prev: null, info: null,
                  slowKey: clearance.slowKey, slowRefusedAt: clearance.slowRefusedAt };   // carried as updateClearance carries them
    sent = []; notes = [];
    guard();
    return { sent: sent.slice(), notes: notes.slice(), level: clearance.level };
  };
  const fresh = () => { guardLevel = "clear"; clearance = { ...clearance, slowed: false, slowKey: null, slowRefusedAt: 0 };
    slowLieu = null; clearHoldAt = 0; clearAlarmAt = 0; planIntent = { why: [] };
    // ⚠ THE HELM DWELL RESETS WITH EVERYTHING ELSE (2026-09-19). Left armed, one
    // scenario's in-extremis frame would let the NEXT scenario's first frame steer the boat,
    // and the check that noticed would be an unrelated one three fixtures later.
    // ⚠ AND SO DOES guardEscapeAt, WHICH WAS ALREADY A LATENT BUG IN THIS HARNESS. It
    // throttles the escape to one per GUARD_REASSESS_MS; carried between scenarios it
    // silently suppressed the SECOND scenario's escape entirely. Invisible while every
    // fixture escaped on its first frame, which is exactly how it survived until the dwell
    // made a second frame necessary.
    // ⚠ AND SO DOES THE HOLD RUNG'S OWN RECORD (2026-09-21). `guardActedAt` is now the
    // rung's first-action test and `holdWant` is its "was it taken" record; carried between
    // scenarios, the next fixture starts with the hold already spent and is told the guard
    // commanded nothing. The page clears both where it clears guardOverride.
    helmHoldAt = 0; guardEscapeAt = 0; guardActedAt = 0; holdWant = null; };
  const held = (r) => r.sent.includes("/api/cmd/hold");
  try {
    // A. the speed command never lands: the vessel keeps reporting survey, and keeps making 6 kn
    fresh();
    const a1 = step(0, 30, 6.0, "survey"), a2 = step(250, 29.5, 6.0, "survey");
    const a3 = step(2500, 25.5, 6.0, "survey");
    // 15w-15y. BLIND IS NOT CLEAR (2026-09-19, stage 0 of the departure work). `groundVel`
    // returns null for a null course, which is exactly what a STOPPED vessel reports, and
    // clearanceGuard substituted `{level:"clear"}` for it. The bar keys on `level === "clear"`,
    // so it went out, and the console showed the same nothing it shows in genuinely clear
    // water - at the one moment it could not see. A boat alongside a pier is in that state.
    fresh();
    const blind1 = step(0, 30, 0, "survey", null);
    check("15w. a frame with no course over the ground reads BLIND, not clear",
          blind1.level === "blind",
          "cog_deg null -> level '" + blind1.level + "'. `clear` there is the console telling "
          + "the operator the water ahead is clear on a frame where it projected nothing");
    check("15x. ... and it commands nothing, because nothing was measured",
          blind1.sent.length === 0,
          "sent " + JSON.stringify(blind1.sent) + " - there is no rung to act on and no "
          + "measurement to act from");
    // ⚠ 15y IS THE ONE THAT MATTERED MORE THAN THE READOUT. `releaseSettled` counted those
    // substituted `clear` frames, so a boat the guard had SLOWED and which then lost her
    // course had the throttle handed back after RELEASE_HOLD_MS of blindness, on the strength
    // of frames that had measured nothing at all.
    fresh();
    const s1 = step(0, 30, 6.0, "survey");                       // slowed by the guard
    const b1 = step(500, 30, 0, "low", null);                    // ...then blind
    const b2 = step(RELEASE_HOLD_MS + 1500, 30, 0, "low", null); // ...still blind, past the dwell
    check("15y. ... and a blind frame does not advance the release dwell: the throttle stays where it was",
          s1.sent.includes("/api/cmd/speed:low")
          && b1.level === "blind" && b2.level === "blind"
          && !b2.notes.join(" ").includes("Clear ahead again"),
          "slowed (" + JSON.stringify(s1.sent) + "), then blind for "
          + (RELEASE_HOLD_MS + 1500) + " ms: hand-back said "
          + (b2.notes.join(" ").includes("Clear ahead again") ? "YES - on frames that measured nothing"
                                                             : "nothing") );
    // 15z. BLIND IS A STATE, NOT AN EVENT, AND THE BAR IS WHERE IT BELONGS. A boat lying
    // stopped reports no course for as long as she lies there, so an 8-second banner would
    // repeat for the whole time she is alongside and teach the operator to ignore the banner
    // that matters. It must also never read as an ESCALATION - it is the absence of a
    // judgment, not a rung above one.
    fresh(); banners = [];
    const bz = step(0, 30, 0, "survey", null);
    const bz2 = step(9000, 30, 0, "survey", null);          // well past the 8 s re-say
    check("15z. blind never raises the 8 s banner, and never ranks as an escalation",
          bz.level === "blind" && bz2.level === "blind"
          && banners.filter((b) => /BLIND/i.test(b)).length === 0
          && /const RUNG = \{blind:0, clear:0,/.test(codeOnly(G)),
          "two blind frames " + (9000) + " ms apart raised "
          + banners.filter((b) => /BLIND/i.test(b)).length + " banner(s); RUNG ranks blind "
          + ((/const RUNG = \{blind:0,/.test(codeOnly(G))) ? "level with clear" : "ELSEWHERE")
          + ". The bar carries it instead - persistent, in view and silent");
    // 15z2. ...AND THE BAR ACTUALLY CARRIES IT. renderGuardBar is stubbed in this world, so
    // this is a source check: without it, deleting the blind branch puts the console back to
    // showing nothing at all and every behavioral check here stays green.
    check("15z2. ... and renderGuardBar has a BLIND state that is shown, not hidden",
          () => {
            const R = codeOnly(grab(H, "renderGuardBar"));
            const i = R.indexOf('a.level === "blind"');
            if (i < 0) return false;
            const branch = R.slice(i, i + 1400);
            // shown, named, and offering NOTHING: there is no rung to proceed past and
            // nothing to hand back, so PROCEED against a measurement that was never taken
            // is the worst button on the page.
            // ⚠ indexOf, NOT a constructed RegExp: the first cut built one by string
            // concatenation and lost its backslashes, so it tested `$("#gb_low")...` as a
            // REGEX - `$` as end-of-string - and could never match. A literal is a literal.
            const hides = (id) => branch.indexOf('$("#' + id + '").style.display = "none"') >= 0;
            return /bar\.style\.display = "block"/.test(branch)
                   && /GUARD BLIND/.test(branch)
                   && !/bar\.style\.display = "none"/.test(branch)
                   && hides("gb_low") && hides("gb_proceed")
                   && hides("gb_cancel") && hides("gb_drop");
          },
          "the blind branch shows the bar, names the state, and hides all four buttons. "
          + "Before stage 0 the bar keyed "
          + "on `level === \"clear\"` and simply went out, which is the same nothing it shows "
          + "in genuinely clear water");

    // ── 15y2-15y8. LEAVING REST IS NOT A RELEASE (2026-12-13, the plan of 2026-12-12) ──────────────────────────
    // At rest she has no course over the ground, so the ladder reads BLIND and stores it; the first frame of a
    // commanded motion reads clear, and the clear branch took that for the END of a slow-down: the counterfactual, the
    // 4 s dwell with the bar saying GUARD BLIND over a boat that had a course again, then "Clear ahead again ... -
    // speed back to ..." and `commandedSpeed = null` - after which the governor sent the role speed a second time, an
    // order nobody gave, on every departure from rest whose first 4 s read clear. This world runs no governor, so what
    // 15y2 asserts is the CAUSE: on the first frame under way the stored level is clear and the bar down, and across
    // RELEASE_HOLD_MS + 1 s of clear frames there is no note, no speed order, and `commandedSpeed` is untouched. The
    // second ORDER itself is counted end to end in tests/guard_resume.js 18e-18f, whose world runs speedGovernor.
    // THE CONTROLS are the same frames with one thing of the guard's in hand each, so the idle test cannot pass by
    // never releasing anything:
    //   15y3  slowed, then blind, then clear: the release waits the whole dwell, says the note once, clears
    //         `clearance.slowed` and nulls `commandedSpeed`
    //   15y4  a PROCEED override standing: released at the dwell, and the override cleared there and not before
    //   15y5  on the guard's own hold (guardActedAt and holdWant, as the hold rung writes them): nothing released and
    //         the level left as it was - the own-hold return, which the idle test sits ABOVE
    //   15y6  guardActedAt, holdWant and edgeCount each ALONE keep her off the idle path (the page writes the first two
    //         on the same lines everywhere, so 15y5 alone cannot tell one term from the other)
    //   15y7  a slow-down in lieu of a hold, RELEASED, leaves `slowLieu` standing (only the hold rung clears it) - and
    //         the next departure is idle all the same: the term the design proposed, which the code does not support
    //   15y8  an escape's claim and an operator's LOW survive leaving rest untouched: no note, no order, the claim kept
    // PROVEN BY MUTATION (2026-12-13, a sidecar page, one change at a time): the idle test removed -> 15y2, 15y7, 15y8;
    // the clearance.slowed term dropped -> 15y3; guardOverride -> 15y4; guardActedAt, edgeCount and holdWant, each
    // alone -> 15y6; the idle path nulling commandedSpeed -> 15y2, 15y7; saying the note -> 15y2, 15y7, 15y8; waiting
    // out the dwell -> 15y2, 15y7; drawing the bar from the stored level -> 15y2; blind no longer stored -> 15y2-15y6.
    // The idle path writing `clearance.slowed = false` changes nothing a world can see - idle means it is false already -
    // and tests/governor_says.js 7 holds that line.
    {
      const OPEN_M = 2000;                     // the wall 2 km off: open water ahead of her on every frame under way
      const W0 = { edgeSpentM, edgeCount, guardOverride, escapeThrottle, resumeSlow, commandedSpeed, slowLieu };
      const put = (w) => { ({ edgeSpentM, edgeCount, guardOverride, escapeThrottle, resumeSlow, commandedSpeed,
                              slowLieu } = w); };
      // ONE DEPARTURE from `t0`: a frame at rest (no course: blind), then a frame under way every 250 ms for
      // RELEASE_HOLD_MS + 1 s. Each frame keeps what was STORED (guardLevel), how the bar was drawn, and whether a
      // PROCEED still stood.
      const depart = (t0, beh) => {
        const frames = [];
        const one = (t, sog, cog) => {
          const r = step(t, OPEN_M, sog, "survey", cog, 0, beh);
          frames.push({ ...r, t, stored: guardLevel, bar: barLast, override: !!guardOverride });
        };
        one(t0, 0, null);
        for (let t = t0 + 250; t <= t0 + 250 + RELEASE_HOLD_MS + 1000; t += 250) one(t, 6.0, 0);
        return frames;
      };
      // A SCENE: the latches `setup` puts in hand, a departure, and what was in hand after - with the world put back,
      // because the release resets edgeSpentM to 0 and this world keeps it at 1e9 so the edge rung never searches.
      const leave = (setup, beh, t0) => {
        fresh(); put(W0); commandedSpeed = "survey"; barLast = undefined;
        if (setup) setup();
        const frames = depart(t0 || 0, beh);
        const after = { slowed: clearance.slowed, commanded: commandedSpeed, override: guardOverride,
                        acted: guardActedAt, want: holdWant, edges: edgeCount, lieu: slowLieu,
                        throttle: escapeThrottle, low: resumeSlow };
        put(W0); guardActedAt = 0; holdWant = null;
        const under = frames.slice(1);
        const notes = frames.flatMap((f) => f.notes), sent = frames.flatMap((f) => f.sent);
        const said = (re) => under.map((f, i) => f.notes.some((n) => re.test(n)) ? i : -1).filter((i) => i >= 0);
        return { frames, under, notes, sent, after, said };
      };
      // the release note said ONCE, on the first frame the dwell allows and not before (frames are 250 ms apart)
      const atDwell = (r) => { const at = r.said(/Clear ahead again/);
        return at.length === 1 && at[0] * 250 >= RELEASE_HOLD_MS && (at[0] - 1) * 250 < RELEASE_HOLD_MS; };
      const told = (r) => JSON.stringify(r.notes.map((n) => n.slice(0, 70)));

      const rest = leave(null, "survey");
      const first = rest.under[0];
      check("15y2. LEAVING REST IS NOT A RELEASE: out of blind with nothing of the guard's in hand, the first frame under "
            + "way stores CLEAR and takes the bar down - no dwell, no 'Clear ahead again', no speed order, and "
            + "commandedSpeed untouched for RELEASE_HOLD_MS + 1 s",
            rest.frames[0].level === "blind" && rest.frames[0].stored === "blind"
            && first.level === "clear" && first.stored === "clear" && first.bar === null
            && !rest.notes.some((n) => /Clear ahead again|speed back to/.test(n))
            && !rest.sent.some((s) => /cmd\/speed/.test(s)) && rest.after.commanded === "survey",
            "at rest stored " + rest.frames[0].stored + "; the first frame under way read " + first.level + ", stored "
            + first.stored + ", bar " + first.bar + "; notes " + told(rest) + "; sent " + JSON.stringify(rest.sent)
            + "; commandedSpeed after " + rest.after.commanded + ". Before the fix: stored blind, bar GUARD BLIND, the "
            + "note at 4 s and commandedSpeed null - the governor's second order");

      // the slow-down itself, on a frame BEFORE the one at rest: 70 m off at 6 kn reads SLOW (15p)
      fresh(); put(W0); commandedSpeed = "survey";
      const s0 = step(0, 70, 6.0, "survey");
      const slowedAt = clearance.slowed;
      const sFrames = depart(500, "survey");
      const sAfter = { slowed: clearance.slowed, commanded: commandedSpeed };
      put(W0);
      const sNotes = { said: (re) => sFrames.slice(1).map((f, i) => f.notes.some((n) => re.test(n)) ? i : -1)
                                         .filter((i) => i >= 0),
                       notes: sFrames.flatMap((f) => f.notes) };
      check("15y3. ... CONTROL: a boat the guard SLOWED and which then went blind still takes the release road - the "
            + "whole dwell (GUARD BLIND stored until it), the note once, clearance.slowed cleared, commandedSpeed nulled",
            s0.sent.includes("/api/cmd/speed:low") && slowedAt === true
            && atDwell(sNotes) && sFrames.slice(1, 1 + RELEASE_HOLD_MS / 250).every((f) => f.stored === "blind")
            && sAfter.slowed === false && sAfter.commanded === null,
            "slowed first (" + JSON.stringify(s0.sent) + ", slowed " + slowedAt + "), then blind, then clear: the note on "
            + "under-way frame(s) " + JSON.stringify(sNotes.said(/Clear ahead again/)) + " (250 ms apart); stored "
            + sFrames.slice(1, 4).map((f) => f.stored).join(",") + "...; after: slowed " + sAfter.slowed
            + ", commandedSpeed " + sAfter.commanded);

      const ovr = leave(() => { guardOverride = { t: T0, level: "slow", clearM: 25, slow: false }; }, "survey");
      const ovrAt = ovr.said(/Clear ahead again/);
      check("15y4. ... CONTROL: a PROCEED standing, then blind, then clear - released at the dwell, and the override "
            + "cleared there, not before",
            atDwell(ovr) && ovr.under.slice(0, ovrAt[0]).every((f) => f.override) && ovr.after.override === null,
            "the note on frame(s) " + JSON.stringify(ovrAt) + "; the override stood on frames before it: "
            + ovr.under.slice(0, ovrAt[0] || 0).every((f) => f.override) + "; after: " + JSON.stringify(ovr.after.override));

      const own = leave(() => { guardActedAt = T0; holdWant = { at: T0, sends: 1 }; }, "hold");
      check("15y5. ... CONTROL: on the guard's OWN hold, blind then clear releases nothing - the level stays as it was, "
            + "no note, the hold rung's record and commandedSpeed kept (the own-hold return, which the idle test sits above)",
            own.under.every((f) => f.stored === "blind" && f.bar === null) && own.notes.length === 0
            && own.after.acted === T0 && own.after.want !== null && own.after.commanded === "survey",
            "stored " + [...new Set(own.under.map((f) => f.stored))].join("/") + ", notes " + told(own)
            + "; guardActedAt " + (own.after.acted === T0 ? "kept" : own.after.acted) + ", holdWant "
            + (own.after.want ? "kept" : "null") + ", commandedSpeed " + own.after.commanded);

      const acted = leave(() => { guardActedAt = T0; }, "survey");
      const want = leave(() => { holdWant = { at: T0, sends: 1 }; }, "survey");
      const edged = leave(() => { edgeCount = 1; }, "survey");
      check("15y6. ... CONTROL: each of guardActedAt, holdWant and edgeCount ALONE keeps her off the idle path - the "
            + "release waits out the dwell, says the note once and resets the latch it found",
            atDwell(acted) && acted.after.acted === 0 && atDwell(want) && want.after.want === null
            && atDwell(edged) && edged.after.edges === 0,
            "guardActedAt alone: note on " + JSON.stringify(acted.said(/Clear ahead again/)) + ", after " + acted.after.acted
            + "; holdWant alone: " + JSON.stringify(want.said(/Clear ahead again/)) + ", after "
            + JSON.stringify(want.after.want) + "; edgeCount alone: " + JSON.stringify(edged.said(/Clear ahead again/))
            + ", after " + edged.after.edges);

      // 15y7: the slow-down IN LIEU of a hold (15s7's frame: 100 m off at 12 kn in a 2 kn set), released in open water,
      // then a departure from rest - all in one scene, so the stale `slowLieu` is the page's own, not one planted here
      fresh(); put(W0); commandedSpeed = "survey";
      const l0 = step(0, 100, 12.0, "high", 0, 2.0);
      const lClear = [];
      for (let t = 250; t <= 250 + RELEASE_HOLD_MS + 500; t += 250) lClear.push(step(t, OPEN_M, 6.0, "survey", 0, 0));
      const lieuLeft = slowLieu, slowedLeft = clearance.slowed;
      commandedSpeed = "survey";                         // the governor's re-assertion after that release
      const lFrames = depart(6000, "survey");
      const lAfter = commandedSpeed;
      put(W0);
      const lNotes = lFrames.flatMap((f) => f.notes);
      check("15y7. ... a slow-down in lieu of a hold that was RELEASED leaves slowLieu standing (only the hold rung clears "
            + "it), and the next departure from rest is idle all the same - no note, commandedSpeed untouched",
            /rather than stopping/.test(l0.notes.join(" ")) && lClear.some((f) => f.notes.some((n) => /Clear ahead again/.test(n)))
            && lieuLeft !== null && slowedLeft === false && lFrames[1].stored === "clear"
            && !lNotes.some((n) => /Clear ahead again/.test(n)) && lAfter === "survey",
            "the lieu " + (/rather than stopping/.test(l0.notes.join(" ")) ? "offered" : "NOT offered") + ", released "
            + lClear.some((f) => f.notes.some((n) => /Clear ahead again/.test(n))) + ", slowLieu after it "
            + (lieuLeft ? "STANDING" : "null") + "; the departure stored " + (lFrames[1] && lFrames[1].stored)
            + ", notes " + JSON.stringify(lNotes.map((n) => n.slice(0, 60))) + ", commandedSpeed " + lAfter);

      const esc = leave(() => { escapeThrottle = true; commandedSpeed = null; }, "survey");
      const low = leave(() => { resumeSlow = true; commandedSpeed = null; }, "survey");
      check("15y8. ... and an escape's claim and an operator's LOW survive leaving rest untouched: no note (neither "
            + "'the escape still has the throttle' nor 'still at LOW'), no speed order, the claim kept",
            esc.notes.length === 0 && !esc.sent.some((s) => /cmd\/speed/.test(s)) && esc.after.throttle === true
            && esc.after.commanded === null
            && low.notes.length === 0 && !low.sent.some((s) => /cmd\/speed/.test(s)) && low.after.low === true
            && low.after.commanded === null,
            "escape: notes " + told(esc) + ", throttle " + esc.after.throttle + "; LOW: notes " + told(low)
            + ", resumeSlow " + low.after.low);
      put(W0); guardActedAt = 0; holdWant = null; barLast = undefined;
    }

    fresh();
    fresh();
    check("15k. THE REPORTED DEFECT: a slow-down that is never TAKEN is followed by the hold",
          a1.sent.includes("/api/cmd/speed:low") && !held(a1) && !held(a2) && held(a3)
          && /was not taken within/.test(a3.notes.join(" ")),
          "30 m " + JSON.stringify(a1.sent) + " -> 29.5 m at 250 ms " + JSON.stringify(a2.sent)
          + " -> 25.5 m at 2.5 s, still 6 kn and speed_key survey: " + JSON.stringify(a3.sent)
          + ". Before the fix every frame after the first sent nothing, down to 10 m");

    // B. it lands, and she comes down at the engine's 1.5 kn/s - the rung must still win
    fresh();
    const b = [step(0, 30, 6.0, "survey"), step(1000, 28.5, 4.5, "low"), step(2000, 27.2, 3.0, "low"),
               step(2500, 26.8, 2.25, "low"), step(3000, 26.3, 1.5, "low"), step(4000, 25.6, 1.5, "low")];
    check("15l. ... but a boat that really is coming down is left to do it - slowed, never stopped",
          b[0].sent.includes("/api/cmd/speed:low") && !b.some(held),
          "levels " + b.map((r) => r.level).join(" > ") + ", holds sent: " + b.filter(held).length
          + ". A deadline that fired on a hull still decelerating would undo the rung it guards");

    // C. it lands, but she closes faster than slowing can answer from where she now is
    fresh();
    const c1 = step(0, 30, 6.0, "survey"), c2 = step(500, 18, 5.0, "low");
    check("15m. ... and the moment slowing stops answering it from where she now is, she is held",
          c1.sent.includes("/api/cmd/speed:low") && held(c2) && /no longer answers/.test(c2.notes.join(" ")),
          "18 m at 5 kn, speed_key low: " + JSON.stringify(c2.sent)
          + " - low was an answer at 30 m and is not at 18 m");

    // D. a link that reports no speed_key: the speed over ground is the evidence
    fresh();
    const d1 = step(0, 30, 6.0), d2 = step(2500, 25.5, 5.95);
    fresh();
    const e1 = step(0, 30, 6.0), e2 = step(2500, 26.5, 4.0);
    check("15n. ... and on a link with no speed_key, the speed over ground decides whether it was taken",
          d1.sent.includes("/api/cmd/speed:low") && held(d2) && /was not taken within/.test(d2.notes.join(" "))
          && e1.sent.includes("/api/cmd/speed:low") && !held(e2),
          "6.0 -> 5.95 kn after 2.5 s: " + JSON.stringify(d2.sent) + "; 6.0 -> 4.0 kn: " + JSON.stringify(e2.sent));

    // E. where the vessel DOES report its key, the key is the evidence: a heavy hull that has
    // taken "low" but is still carrying its way is coming down, and holding it is a false hold
    fresh();
    const f1 = step(0, 30, 6.0, "survey"), f2 = step(2500, 25.5, 5.9, "low");
    check("15o. ... and where the vessel reports speed_key, the key decides: taken but still carrying way is not held",
          f1.sent.includes("/api/cmd/speed:low") && !held(f2),
          "speed_key low, still 5.9 kn after 2.5 s: " + JSON.stringify(f2.sent)
          + " - judged on speed over ground alone this would be held while it slows");

    // ── 15n2. ...AND THE HOLD ITSELF HAS TO BE TAKEN, for the same reason the slow-down does ──
    //
    // Review #7, 2026-09-21. The rung above was fixed for a slow-down that never landed; the
    // HOLD was still a sender that assumed its own POST had worked. cmd() answers a refusal or
    // a dropped link as {ok:false}, and the rung had spent its escalation, so one refused hold
    // left the boat running the survey with the console's banner saying HOLDING - driven at a
    // pier, /api/cmd/hold once at 25 m and then nothing at all down to 6 m.
    //
    // ⚠ THE cmd STUB IN THIS WORLD ONLY RECORDS - it never moves S.behavior - so every frame
    // here IS the refused case, which is what makes this fixture honest rather than contrived.
    // The boat that TAKES her hold is guard_resume's 8d, where the hold is modeled.
    //
    // 18 m, not 30: low is not an answer there (15i), so the rung holds on the first frame
    // instead of offering a slow-down, and this is the hold's own retry rather than the
    // slow-in-lieu monitor's.
    fresh();
    const g1 = step(0, 18, 6.0, "survey");
    const g2 = step(250, 17.6, 6.0, "survey");      // 250 ms: inside SLOW_ANSWER_MS
    const g3 = step(2500, 15.0, 6.0, "survey");     // 2.5 s: past it, and still not taken
    check("15n2. ... and the HOLD itself has to be TAKEN: one the vessel never took is re-issued, "
          + "not left with the console saying HOLDING",
          held(g1) && !held(g2) && held(g3) && /NOT TAKEN/.test(g3.notes.join(" ")),
          "18 m " + JSON.stringify(g1.sent) + " -> 17.6 m at 250 ms " + JSON.stringify(g2.sent)
          + " -> 15.0 m at 2.5 s, behavior still 'survey': " + JSON.stringify(g3.sent)
          + ". Before the fix the hold went out once and the console commanded nothing again "
          + "for the whole episode. g2 is the other half: a retry every frame would hammer the "
          + "link and is not what SLOW_ANSWER_MS is for");

    // ── 15s1-15s4. THE SLOW-DOWN HAS TO MAKE WAY ────────────────────────────────────────
    //
    // Andy, 2026-09-26, "what's holding up?" - the live check of the mission review. The rung
    // read "a keep-out ahead in 43 s" on the approach and commanded LOW; the small-class boat's LOW is
    // 1.5 kn and the set was 1.75 kn, so she was set backward at 0.39 kn over the ground for
    // 24 minutes at waypoint 0. His 09:38 record has the same thing seven times at 10:05: every
    // PROCEED on that approach was pressed with the SOG reading 0.25 kn. A slow-down below the
    // set is a stall, so the rung takes the slowest speed that still exceeds it by
    // SLOW_MAKES_WAY_KN, and says so when there is nothing to take off.
    //
    // 100 m off at 6 kn: entry in ~31 s under way, past the hold time -> the SLOW rung. The
    // set in this world runs ONTO the wall (env_set_deg 0), and at 2 kn it reaches the buffer
    // in 92 s - outside the 45 s look-ahead - so the drift-only track reads clear and the
    // level is `slow`, not helm. This world's table: low 1.5, survey 6, high 12.
    fresh();
    const mw1 = step(0, 100, 6.0, "high", 0, 2.0);          // running high, a 2 kn set: low cannot make way
    check("15s1. in a set the LOW speed cannot make way against, the SLOW rung commands the slowest "
          + "speed that does (survey here), and says why",
          mw1.level === "slow" && mw1.sent.includes("/api/cmd/speed:survey")
          && !mw1.sent.includes("/api/cmd/speed:low")
          && /SLOWED to survey/.test(mw1.notes.join(" ")) && /low would not make way/.test(mw1.notes.join(" ")),
          "100 m off at 6 kn in a 2 kn set, running high: level " + mw1.level + ", sent "
          + JSON.stringify(mw1.sent) + " - low (1.5 kn) is below the 2 kn set plus the 0.5 kn "
          + "she must keep over the ground, survey (6 kn) is the slowest that clears it");
    fresh();
    const mw2 = step(0, 100, 6.0, "high", 0, 0);            // calm water: low, as it always was
    check("15s2. ... and in calm water it is still LOW, to the letter",
          mw2.level === "slow" && mw2.sent.includes("/api/cmd/speed:low") && !mw2.sent.includes("/api/cmd/speed:survey"),
          "the same frame with no set: " + JSON.stringify(mw2.sent));
    fresh();
    const mw3 = step(0, 100, 6.0, "survey", 0, 2.0);        // already at the slowest that makes way
    check("15s3. ... and a boat already AT the slowest speed that makes way is commanded nothing",
          mw3.level === "slow" && !mw3.sent.some(x => /cmd\/speed/.test(x)),
          "running survey in the 2 kn set: " + JSON.stringify(mw3.sent) + " - there is nothing slower to take off that would still make way");
    fresh();
    const mw4 = step(0, 100, 6.0, "low", 0, 2.0);           // already BELOW it: not slowed, and told
    const mw4b = step(500, 99, 6.0, "low", 0, 2.0);         // ... and told ONCE, not every frame
    check("15s4. ... and one already BELOW it is NOT slowed further and is told, once, that nothing is being taken off",
          mw4.level === "slow" && !mw4.sent.some(x => /cmd\/speed/.test(x))
          && /NOT slowed/.test(mw4.notes.join(" ")) && /makes way/.test(mw4.notes.join(" "))
          && !mw4b.notes.some(n => /NOT slowed/.test(n)),
          "running low in the 2 kn set: sent " + JSON.stringify(mw4.sent) + ", notes " + JSON.stringify(mw4.notes)
          + "; the next frame's notes " + JSON.stringify(mw4b.notes) + ". Before this the rung commanded low, "
          + "which is exactly the stall");

    // ── 15s6-15s7. THE MARGIN, AND THE HOLD RUNG'S OWN SLOW-DOWN ──────────────────────────────
    // Two mutations survived 15s1-15s4: the half-knot margin dropped (a speed EQUAL to the set
    // read as making way), and the hold rung's slow-in-lieu still asking for low regardless.
    fresh();
    const m1 = step(0, 100, 6.0, "high", 0, 1.2);          // a 1.2 kn set: low (1.5 kn) exceeds it by 0.3, not by the half knot
    check("15s6. ... and the half knot is a MARGIN over the set, not a tie: a set just under the low speed still floors the slow-down at survey",
          m1.level === "slow" && m1.sent.includes("/api/cmd/speed:survey") && !m1.sent.includes("/api/cmd/speed:low"),
          "a 1.2 kn set against a 1.5 kn low: " + JSON.stringify(m1.sent) + " - at 0.3 kn over the set she would make "
            + "0.3 kn over the ground with the set dead ahead, and that is not making way");
    fresh();
    const m2 = step(0, 100, 12.0, "high", 0, 2.0);         // 12 kn: entry in ~15 s -> HOLD; at survey it is ~23 s -> the lieu answers
    check("15s7. ... and the hold rung's slow-in-lieu is offered at the speed that makes way, never at a low the set would stand still",
          m2.level === "hold" && m2.sent.includes("/api/cmd/speed:survey") && !m2.sent.includes("/api/cmd/speed:low")
          && !held(m2) && /SLOWED to survey rather than stopping/.test(m2.notes.join(" ")),
          "100 m off at 12 kn in a 2 kn set: " + JSON.stringify(m2.sent) + ", " + JSON.stringify(m2.notes.slice(0, 1))
            + " - the drift-only track is clear so the lieu applies, and it asks for survey (6 kn here), the slowest that makes way");

    fresh();
    const m3 = step(0, 45, 12.0, "high", 0, 2.0);          // 12 kn, 45 m: entry ~10 s -> HOLD; at survey still ~10 s: the lieu does NOT answer
    check("15s8. ... and the lieu's counterfactual is asked at THAT speed too: where survey does not answer it, the boat is held, not slowed to a low she cannot fly",
          m3.level === "hold" && held(m3) && !m3.sent.some(x => /cmd\/speed/.test(x)),
          "45 m off at 12 kn in a 2 kn set: " + JSON.stringify(m3.sent) + " - asked at low's speed the counterfactual would read 22 s and offer a "
            + "slow-down the set stands still; asked at survey's it reads 10 s, so the hold is the honest rung");

    // ── 15u. THE RUNG ACTS ON THE LEVEL, NOT ON A RISING EDGE ────────────────────────────
    //
    // Review #7, 2026-09-21. `escalated` is RUNG[a.level] > RUNG[guardLevel], and the in-extremis
    // dwell moved the action off the escalating frame down here too: ONE frame of set jitter
    // rates `helm`, the dwell commands nothing, and guardLevel is left reading "helm" - after
    // which every frame at `hold` asks 3 > 4 and falls through. The helm rung had already
    // replaced `escalated` with an episode test for exactly this reason; the hold rung had not.
    // Driven on a wall: the control held her at 30 m off, and with one jitter frame first the
    // ladder commanded NOTHING for seventeen seconds and she was 3.8 m off, level still "hold".
    fresh();
    const j1 = step(0, 18, 6.0, "survey", 0, 2.0);   // one frame set ONTO the wall -> helm
    const j2 = step(1000, 17.0, 6.0, "survey", 0, 0); // the set falls away -> back to hold
    check("15n3. a single IN-EXTREMIS frame that drops back to hold still stops the boat - the "
          + "rung acts on the LEVEL, not on a rising edge",
          j1.level === "helm" && j1.sent.length === 0 && j2.level === "hold" && held(j2),
          "frame 1 (2 kn set onto the pier) read " + j1.level + " and sent "
          + JSON.stringify(j1.sent) + " - the dwell, correctly; frame 2 (set gone) read "
          + j2.level + " and sent " + JSON.stringify(j2.sent)
          + ". On the rising-edge test that second frame sent nothing at all, and nor did any "
          + "frame after it, because hold(3) never out-ranks helm(4)");

    // 15p. THE SLOW RUNG READS THE BOAT'S SPEED, NOT THE SETTING (review #6). PROVEN BY MUTATION: the gate reading the setting again -> 15p (killed). Its gate asked
    // whether the role was CONFIGURED low - so a boat whose role is set low but is actually
    // running faster (a lost command, a resume, a transit) was never slowed. At 70 m and 6 kn
    // this guard reads `slow`.
    fresh(); roleKey = "low";
    const p1 = step(0, 70, 6.0, "survey");
    fresh(); roleKey = "survey";
    const p2 = step(0, 70, 6.0, "low");
    check("15p. the slow rung reads the speed the vessel REPORTS: set low but running survey is slowed, and "
          + "already low is left alone",
          p1.level === "slow" && p1.sent.includes("/api/cmd/speed:low")
          && p2.level === "slow" && !p2.sent.includes("/api/cmd/speed:low"),
          "role low / vessel survey " + p1.level + " " + JSON.stringify(p1.sent)
          + "; role survey / vessel low " + p2.level + " " + JSON.stringify(p2.sent));

    // 15q. A REFUSED ESCAPE SAYS WHICH REFUSAL IT WAS (review #7). From inside the buffer every
    // heading "enters" at zero seconds by definition, so "every heading enters a keep-out"
    // explained nothing there - what escapeCourse refuses from inside is a way OUT. Driven
    // through the helm rung with the escape refused, from 30 m off and from 3 m off (inside).
    // PROVEN BY MUTATION, sidecar ASV_HTML, 2 mutations, 2 killed: the inside wording dropped -> 15q; the
    // inside test inverted -> 15q.
    const boxedIn = (n0) => {
      fresh(); banners = []; clock = T0 + 60000;
      nogo = { ready: true, frame: ref, ko: wall(n0), buffer: 5 };
      asv = { lat: ref.lat, lon: ref.lon };
      S = { armed: true, estop: false, run: "running", behavior: "survey",
            status: { cog_deg: 0, sog_kn: 6.0, heading_deg: 0, env_set_deg: 0, env_set_kn: 2.0,
                      holding: false, drifting: false } };
      clearance = { m: n0, kind: "a dock / pier", slowed: false, prev: null, info: null };
      sent = []; notes = [];
      // ⚠ TWO FRAMES, BECAUSE THE HELM RUNG NOW HAS A DWELL (2026-09-19). The first frame
      // arms HELM_DWELL_MS and alarms; the escape - and so the BOXED IN banner this check
      // reads - comes on a later frame. Driving one frame here tested a console that had just
      // started paying attention, and got an empty banner list for its trouble.
      guard();
      clock += HELM_DWELL_MS + 250;
      guard();
      return { level: clearance.level, said: banners.filter((b) => /BOXED IN/.test(b)).join(" | ") };
    };
    // 18 m rather than 30, for the same reason as 15j: at 30 m a 2 kn set is a hold now.
    const off30 = boxedIn(18), in3 = boxedIn(3);
    check("15q. a refused escape says WHICH refusal: from inside the buffer, no way OUT - not 'every heading enters'",
          off30.level === "helm" && /every heading enters a keep-out within 45 s/.test(off30.said)
          && in3.level === "helm" && /no heading gets out of the 5 m buffer and stays out for 45 s/.test(in3.said)
          && !/every heading enters/.test(in3.said),
          "30 m off (" + off30.level + "): \"" + off30.said + "\"; 3 m off, inside (" + in3.level + "): \""
          + in3.said + "\"");

    // 15r-15t. THE IN-EXTREMIS DWELL (2026-09-19). Andy: *"no dwell"*. Every gentler rung on
    // this ladder is damped and the one that TAKES THE BOAT was not: it steered on the first
    // frame it read. What follows pins the three properties that matter, and the third is the
    // one a reader would not think to write.
    const helmRun = (frames) => {          // frames = [ms offset from the first, ...]
      fresh(); banners = []; sent = []; notes = [];
      // ⚠ runRoute IS NOT RESET BY fresh(), and a stale one from an earlier scenario makes
      // guardTrack hand `assess` a ROUTE projection instead of the straight one - which read
      // `hold` on a frame steaming directly away from the wall. Cleared by name here rather
      // than in fresh(), because other scenarios in this block rely on theirs persisting.
      runRoute = null;
      nogo = { ready: true, frame: ref, ko: wall(18), buffer: 5 };
      asv = { lat: ref.lat, lon: ref.lon };
      clearance = { m: 13, kind: "a dock / pier", slowed: false, prev: null, info: null };
      const seen = [];
      for (const f of frames) {
        clock = T0 + 60000 + Math.abs(f);
        // a NEGATIVE offset means "this frame reads clear" - the water goes good for a beat
        S = { armed: true, estop: false, run: "running", behavior: "survey",
              status: { cog_deg: f < 0 ? 180 : 0, sog_kn: 6.0, heading_deg: f < 0 ? 180 : 0,
                        env_set_deg: f < 0 ? 180 : 0, env_set_kn: f < 0 ? 0 : 2.0,
                        holding: false, drifting: false } };
        guard();
        seen.push(clearance.level);
      }
      return { sent: sent.slice(), seen, said: banners.join(" | ") };
    };
    // ⚠ WHAT IS OBSERVABLE HERE IS THE BANNER, NOT THE COMMAND. `escapeCourse` is stubbed
    // to null for this whole block (it is what 15q is about), so no /api/cmd/escape can ever
    // be sent in it. The BOXED IN banner is emitted ONLY from inside the gated branch, which
    // makes it an exact witness for "the console got as far as taking the helm" - and using
    // the command instead would have made 15s unfalsifiable rather than passing.
    const one = helmRun([0]);
    check("15r. ONE frame of in extremis alarms but does not steer — the dwell is on the ACTION",
          one.seen[0] === "helm" && /HELM/.test(one.said) && !/BOXED IN/.test(one.said),
          "level " + one.seen[0] + "; the frame alarm fired ("
          + (/HELM/.test(one.said) ? "yes" : "NO") + ") and the helm branch did not ("
          + (/BOXED IN/.test(one.said) ? "IT DID" : "correct")
          + "). The operator is told on the frame the console knew; the helm waits a beat");
    const two = helmRun([0, HELM_DWELL_MS + 250]);
    check("15s. ... and a SECOND frame that still reads it does take the helm",
          /BOXED IN/.test(two.said),
          "after " + (HELM_DWELL_MS + 250) + " ms of continuous in extremis the helm branch "
          + (/BOXED IN/.test(two.said) ? "ran" : "DID NOT RUN"));
    // ⚠ 15t IS THE RIGOROUS ONE. The dwell must RESTART when the water reads good, not
    // merely accumulate: a clock that only counted up would let two in-extremis frames half a
    // minute apart, with clear water between them, steer the boat on the second.
    const broken = helmRun([0, -(HELM_DWELL_MS - 200), HELM_DWELL_MS + 250]);
    check("15t. ... but a frame that reads CLEAR in between restarts it, it does not accumulate",
          !/BOXED IN/.test(broken.said) && broken.seen[1] !== "helm",
          "in extremis, one clear frame (" + broken.seen[1] + "), then in extremis again "
          + (HELM_DWELL_MS + 250) + " ms from the FIRST: the helm branch "
          + (/BOXED IN/.test(broken.said) ? "RAN ANYWAY" : "did not run")
          + " — the clock restarted at the third frame");
    // 15u. ⚠ THE ESCAPE IS NOT THROTTLED OUT OF A *NEW* EPISODE. `escalated` used to be the
    // "first action" test, and the dwell moved the action off the escalating frame - so by the
    // time the dwell is satisfied, guardLevel already reads helm and `escalated` is false. On
    // its own that leaves the 6 s re-solve throttle deciding, which is wrong straight after a
    // previous escape: the boat would sit in extremis, alarm up, commanding nothing, for the
    // remainder of GUARD_REASSESS_MS. Driven here as two episodes 3 s apart - well inside the
    // 6 s throttle - with clear water between them.
  // The retraction checks run ASYNC (see the block header). The promise is parked on
  // globalThis so the summary at the bottom of this file can WAIT for it - a suite that
  // prints "all checks passed" before its checks have run is a silent pass, and this
  // repo has already shipped one of those.
  globalThis.__guardRetract = (async () => {
    // ⚠ YIELD FIRST. This block is written here for readability but its world edits
    // (escCourse above all) must not be visible to the SYNCHRONOUS checks that follow it
    // in source order - 15u and 15v count BOXED IN banners, which only appear while
    // escapeCourse answers null. Yielding once lets every sync check finish first.
    await Promise.resolve();
    // ⚠⚠ THIS BLOCK OWNS THE CLOCK FOR ITS OWN LIFETIME. The enclosing try restores the
    // real Date.now in a `finally`, and an async block resumes AFTER that - so without this
    // every frame past the first await ran on the wall clock, the helm dwell was satisfied by
    // a 1.7e12 ms gap instead of by the fixture, and these checks measured nothing. Caught by
    // the accepted and refused runs disagreeing about how many escapes were posted.
    Date.now = () => clock;
    // Counted here rather than by a shared `ran` (this file has none), and RETURNED, so the
    // tail can tell "five checks ran" from "the block died after two".
    let retractRan = 0;
    const rcheck = (...a) => { retractRan++; check(...a); };
  // ── 15z3-15z7. A CLAIM ON THIS LADDER MAY NOT OUTLIVE A REFUSAL ───────────────────────
  //
  // Both commanding rungs posted and never read the answer. The amend rung two hundred lines
  // above them had already been fixed and states the rule in its own words - "while the POST
  // is genuinely outstanding the gate is right; the fix is only that it must not outlive a
  // refusal" - and these two had not.
  //
  // ⚠⚠ THE ESCAPE RUNG'S REFUSAL SILENCES ITS OWN ALARM, which is why it is the worst of the
  // set and why this block exists. It OVERWRITES `runRoute` with the single escape point
  // before posting, and guardTrack slices `runRoute` at `window._wpIndex`. At wp_index 0 -
  // a real state, not a corner case: a one-waypoint Go-To reports 0 for its whole run - that
  // one-point phantom route points AWAY from the feature, so `assess` reads CLEAR on the very
  // next frame. Measured on the shipped page: helm -> clear at +250 ms and "Clear ahead
  // again (13.0 m)" four seconds later, with the boat unmoved and 2 kn of set onto the pier.
  // The 6 s retry that would have saved her fires ONCE instead of five times.
  //
  // ⚠ NOTHING IN THIS REPO HAD EVER EXECUTED THIS RUNG. `escapeCourse` was a constant null
  // for the whole file, so every helm frame took the BOXED IN branch - 15q-15t are about
  // that branch. The checks below are the first to drive the one that steers.
  //
  // ⚠ AND THESE ARE ASYNC because the retraction lands in a `.then`. The rung may NOT await
  // (clearanceGuard is synchronous and hands its verdict back to a 4 Hz caller), so the
  // check yields between frames instead - which is also what the page does.
  //
  // PROVEN BY MUTATION - twelve mutations against a sidecar, control run and READ first across eight
  // suites. Measured, not predicted:
  //   escape: the whole retraction deleted (the finding restored)   -> 15z5, 15z6
  //   escape: the ROUTE is not put back (the false CLEAR returns)   -> 15z5
  //   escape: the route is NULLED rather than restored              -> end_action 23
  //   escape: escapeThrottle left set (the governor stays gagged)   -> 15z5
  //   escape: the per-episode record is NOT put back                -> 15z8
  //   escape: the snapshot taken AFTER the claims, not before       -> 15z8
  //   escape: the retraction says nothing at all                    -> 15z6
  //   escape: took(r) replaced by a hand-written !(r && r.error)    -> command_result 17
  //   hold:   the whole retraction deleted                          -> 15z7
  //   hold:   the latches are not put back (the rung stays spent)   -> 15z7
  //   hold:   the snapshot taken AFTER the writes                   -> 15z7
  //
  // ⚠ ONE SURVIVED AND IT IS INERT, with a reason rather than a shrug: making the retraction
  // ALSO return early on a view-only answer (`sent === false`) changes nothing, because that
  // answer cannot reach these rungs. Every rung sits behind `if(!act) return c;` at :2022,
  // `act` includes `supervising()`, and `supHolder` cannot change inside one synchronous
  // frame - so cmd() re-reading it microseconds later must agree. A check for it would be a
  // check of an unreachable branch.
  //
  // ⚠⚠ AND 15z8 EXISTS BECAUSE TWO OF THOSE TWELVE SURVIVED THE FIRST SWEEP. Both were about
  // the guard's per-episode record, and both were invisible while the fixture left it at its
  // defaults: "restored" and "never touched" look identical until you seed it.
  // A record that was standing BEFORE the rung ran, so "restored" and "never touched" are
  // distinguishable - the same reason the episode fields below are seeded with odd values.
  const HELD_BEFORE = { route: [{ lat: 9, lon: 9 }], idx: 0, spy: "before" };
  const escRun = async (frames, refuse, standing, survey) => {
    escCourse = { to: { e: 0, n: -60 }, hdg: 180 };
    setRefuse(refuse ? "/api/cmd/escape" : null, refuse);
    // ⚠ `standing` SEEDS A CLAIM THAT IS ALREADY THERE, which is the only way to tell a
    // retraction that restores its OWN snapshot from one that writes `false` over whatever
    // it finds. With the default false the two are the same observation.
    // ⚠ A SURVEY FOR THE RUNG TO TAKE AWAY. With `runRoute` null there is nothing to
    // capture and markGuardHeld's own guard returns early, so every escape driven here used
    // to exercise the capture not at all. `held` seeds a record that was ALREADY standing,
    // which is the only way to tell a refusal that RESTORES from one that writes null.
    // Straight north, THROUGH the wall - the same geometry the straight-line projection
    // has, because `guardTrack` follows the route when there is one and a survey pointing
    // anywhere else would stop the rung rating `helm` at all. The first draft seeded
    // lat/lon 1,1 and the escape never fired: the check reported the capture was never
    // called, which was true, and for a reason that had nothing to do with the capture.
    runRoute = survey ? [ref.fromEN(0, 10), ref.fromEN(0, 20), ref.fromEN(0, 30)] : null;
    window._wpIndex = survey ? 1 : 0;
    guardHeld = survey ? HELD_BEFORE : null;
    markSaw.length = 0;
    escapeThrottle = !!standing;
    // ⚠ SEEDED WITH DISTINCTIVE VALUES so the RESTORE is observable at all. These are what
    // setPlanIntent clears on the way in ("a new commanded motion is a new decision"), and a
    // refused motion is not a new commanded motion - but left at their defaults, "restored"
    // and "never touched" look identical and the check cannot tell them apart.
    guardOverride = { said: "proceed" }; edgeSpentM = 42; edgeCount = 3;
    commandedSpeed = "low";
    // ⚠ AND THE AVOIDING BADGE IS SEEDED FOR THE SAME REASON (2026-11-02, review): the escape's raise runs
    // synchronously 40 lines above its POST, and the refusal retraction put back twelve records and not this
    // one - so a REFUSED escape left "AVOIDING - STEERED CLEAR OF <x>" on the chart over a boat nothing was
    // steering, beneath a banner correctly saying THE HELM WAS NOT TAKEN. Seeded with a DISTINCTIVE record
    // rather than null, because null cannot tell "restored what was standing" from "written to null".
    avoiding = { why: "deviated", kind: "SEEDED BEFORE THE ESCAPE", rejoin: 9 };
    guardLevel = "clear"; clearHoldAt = 0; guardActedAt = 0; holdWant = null;
    helmHoldAt = 0; guardEscapeAt = 0; clearance.slowed = false;
    nogo = { ready: true, frame: ref, ko: wall(18), buffer: 5 };
    asv = { lat: ref.lat, lon: ref.lon };
    clearance = { m: 13, kind: "a dock / pier", slowed: false, prev: null, info: null };
    sent = []; notes = []; banners = []; planIntent = { why: [] };
    const seen = [];
    for (const f of frames) {
      clock = T0 + 60000 + f;
      S = { armed: true, estop: false, run: "running", behavior: "survey",
            status: { cog_deg: 0, sog_kn: 6.0, heading_deg: 0, env_set_deg: 0,
                      env_set_kn: 2.0, holding: false, drifting: false } };
      // ⚠ RE-INSTALLED EVERY FRAME, not once. The enclosing try restores the real
      // Date.now in a `finally`, and that runs while this block is parked on an await - so
      // a single install at the top leaves every later frame on the wall clock, where the
      // helm dwell is satisfied by a 1.7e12 ms gap or never at all. The tell was a latch
      // dump reporting helmHoldAt = 1785086974375 on the second run's first frame.
      Date.now = () => clock;
      guard();
      seen.push(clearance.level);                 // the level THIS frame read
      await Promise.resolve(); await Promise.resolve();   // let the .then retract
    }
    return { sent: sent.slice(), seen, said: banners.join(" | "), markSaw: markSaw.slice(),
             held: guardHeld,
             // The NOTES as well as the banners: the release branch speaks through flashNote,
             // and what it promises about the throttle is a different claim from the alarm.
             noted: notes.join(" | "),
             route: runRoute, throttle: escapeThrottle, avoid: avoiding,
             episode: { override: guardOverride, spentM: edgeSpentM, count: edgeCount,
                        commanded: commandedSpeed } };
  };

  const F = [0, HELM_DWELL_MS + 250, HELM_DWELL_MS + 500, HELM_DWELL_MS + 6500];
  const okEsc = await escRun(F, null);
  rcheck("15z3. the helm rung POSTS an escape when it has a course - the first check in this "
        + "repo to execute the rung that steers",
        okEsc.sent.filter((s) => s === "/api/cmd/escape").length >= 1
        && /IN EXTREMIS/.test(okEsc.said) && !/BOXED IN/.test(okEsc.said),
        okEsc.sent.filter((s) => s === "/api/cmd/escape").length + " escape(s) posted; "
          + "levels " + okEsc.seen.join(",") + ". `escapeCourse` was a constant null for this "
          + "whole file until now, so every earlier helm test took the BOXED IN branch");

  rcheck("15z4. ... and an ACCEPTED escape keeps its claim: the route IS the escape point and "
        + "the governor stays stood down",
        okEsc.route && okEsc.route.length === 1 && okEsc.throttle === true,
        "runRoute " + (okEsc.route ? okEsc.route.length + " wpt" : "null") + ", escapeThrottle "
          + okEsc.throttle + " - she has the helm, so every one of those claims is true");

  // ⚠⚠ 15z4b. AND THE LADDER LETTING GO IS NOT THE THROTTLE LETTING GO. `levels` above
  // reads helm,helm,clear,clear on an ACCEPTED escape - the rung overwrote `runRoute` with the
  // single escape point and guardTrack projects along exactly that, so the release branch fires
  // a few frames into the steer, with the boat unmoved 13 m off the pier. It used to flash
  // "speed back to survey" there. It cannot be: the escape holds the throttle until the
  // operator commands her somewhere, and a console that says the episode is over while it is
  // running is the same defect as a banner naming a cause it has not established.
  //
  // ⚠ THE CONTROL IS 15y, and it is what stops this passing for the wrong reason: a blind
  // boat never reaches this branch and 15y asserts the note is ABSENT there, so "the sentence
  // changed" and "the branch stopped firing" are distinguishable observations.
  rcheck("15z4b. ... and the release branch stops promising a hand-back the claim makes "
        + "impossible: the ladder let go, the throttle did not",
        /Clear ahead again/.test(okEsc.noted)
        && /escape still has the throttle/.test(okEsc.noted)
        && !/speed back to/.test(okEsc.noted),
        "what the operator read: "
          + (/Clear ahead again/.test(okEsc.noted)
             ? (/speed back to/.test(okEsc.noted)
                ? "\"speed back to <role>\" - promised DURING the escape"
                : "the throttle is still the escape's")
             : "the release branch did not fire at all, so this check measured nothing"));

  const noEsc = await escRun(F, "refused");
  // ⚠ THE POST IS ASSERTED FIRST, and that is not a formality: `runRoute === null` and
  // `escapeThrottle === false` are ALSO the untouched values, so without this clause the
  // check would go green on a run where the rung never fired at all - which is the shape of
  // "passing for the wrong reason" this repo keeps re-learning.
  const noEscPosts = noEsc.sent.filter((s) => s === "/api/cmd/escape").length;
  rcheck("15z5. ⚠ a REFUSED escape puts the route back, so the ladder does not go CLEAR on a "
        + "boat nobody is steering",
        noEscPosts >= 1
        && noEsc.seen[noEsc.seen.length - 1] === "helm" && noEsc.route === null
        && noEsc.throttle === false,
        noEscPosts + " escape(s) posted and refused; levels across the frames: "
          + noEsc.seen.join(",") + "; runRoute "
          + (noEsc.route ? "STILL THE PHANTOM ESCAPE POINT" : "restored") + ", escapeThrottle "
          + noEsc.throttle + ". Left overwritten, the projection follows a route pointing away "
          + "from the pier and the level reads clear with the boat unmoved");

  rcheck("15z6. ... and it says the helm was NOT taken, quoting the drift rather than asserting "
        + "a set",
        /THE HELM WAS NOT TAKEN/.test(noEsc.said)
        && /the drift alone reaches within/.test(noEsc.said)
        && !/being set onto/.test(noEsc.said),
        "banners raised: " + JSON.stringify(noEsc.said.slice(0, 260)));

  // 15z8. AND THE GUARD'S PER-EPISODE RECORD COMES BACK WITH IT. setPlanIntent clears
  // guardOverride, the deviation budget and the hold rung's own latch on the way in, because
  // "a new commanded motion is a new decision" - the operator's permission was about THIS
  // situation. A motion the vessel REFUSED is not a new commanded motion, and the episode it
  // was clearing is still running: the boat is still standing into the same feature, and the
  // operator's own "proceed" should not have been spent by a command that did not happen.
  //
  // ⚠ THIS ALSO PINS THE SNAPSHOT'S POSITION. Taken after the claims instead of before it,
  // `commanded` would capture the null the rung had just written and the restore would put
  // that back instead of the operator's speed - a restore that restores nothing. Both
  // mutations survived the first sweep with every other check green.
  rcheck("15z8. ... and the guard's per-episode record survives it: the override, the "
        + "deviation budget and the commanded speed all come back",
        noEsc.episode.override !== null && noEsc.episode.spentM === 42
        && noEsc.episode.count === 3 && noEsc.episode.commanded === "low"
        && okEsc.episode.override === null && okEsc.episode.spentM === 0,
        "refused -> override " + (noEsc.episode.override ? "kept" : "WIPED")
          + ", budget " + noEsc.episode.spentM + " m / " + noEsc.episode.count
          + ", commanded " + JSON.stringify(noEsc.episode.commanded)
          + "; accepted -> override " + (okEsc.episode.override ? "KEPT" : "cleared")
          + ", budget " + okEsc.episode.spentM
          + " m (an escape the vessel TOOK is a new decision, and does clear them)");

  // 15z9. ⚠⚠ AND THE STAND-DOWN FENCES THE PICTURE ONLY - NOT THE ALARM. The retraction
  // must not put the survey route back over a command the operator gave while the escape was
  // in flight, so it stands down when `runRoute` has moved. Written above the WHOLE
  // retraction, that stand-down also skipped the throttle release, the guard's per-episode
  // record and the banner - so a refused in-extremis escape went SILENT again the moment
  // anything else had been pressed, which is the exact defect the commit before it removed.
  //
  // A one-line guard placed one level too high, introduced while fixing a DIFFERENT review
  // objection. Driven here with the route moved out from under the retraction.
  {
    escCourse = { to: { e: 0, n: -60 }, hdg: 180 };
    setRefuse("/api/cmd/escape", "refused");
    runRoute = null; escapeThrottle = false; guardLevel = "clear"; clearHoldAt = 0;
    guardActedAt = 0; holdWant = null; helmHoldAt = 0; guardEscapeAt = 0;
    nogo = { ready: true, frame: ref, ko: wall(18), buffer: 5 };
    asv = { lat: ref.lat, lon: ref.lon };
    clearance = { m: 13, kind: "a dock / pier", slowed: false, prev: null, info: null };
    sent = []; notes = []; banners = []; planIntent = { why: [] };
    let lastPut = null;
    for (const f of [0, HELM_DWELL_MS + 250]) {
      Date.now = () => clock;
      clock = T0 + 60000 + f;
      S = { armed: true, estop: false, run: "running", behavior: "survey",
            status: { cog_deg: 0, sog_kn: 6.0, heading_deg: 0, env_set_deg: 0,
                      env_set_kn: 2.0, holding: false, drifting: false } };
      guard();
      // ⚠⚠ AND IT MUST DIFFER FROM WHAT THE ESCAPE CAPTURED, not merely from the origin.
      // Setting the same coordinates on every frame meant the rung captured a route with
      // the SAME values it was later compared against, so a retraction that never stood
      // down restored something indistinguishable and the check passed on the defect.
      // The frame number is in the longitude for exactly that reason.
      runRoute = [{ lat: ref.lat + 0.01, lon: ref.lon + 0.05 + (f / 1e6) }];
      lastPut = runRoute;
      await Promise.resolve(); await Promise.resolve();
    }
    const said = banners.join(" | ");
    rcheck("15z9. ... and a refused escape still ALARMS when the route has moved under it - "
          + "only the drawing may be overtaken",
          /THE HELM WAS NOT TAKEN/.test(said) && escapeThrottle === false
          && runRoute === lastPut,
          "banner " + (/THE HELM WAS NOT TAKEN/.test(said) ? "raised" : "SILENT")
            + "; escapeThrottle " + escapeThrottle + " (released, because nobody is escaping)"
            + "; the operator's later route " + (runRoute === lastPut
              ? "left alone" : "OVERWRITTEN by the retraction"));

    // ⚠⚠ 15z10. A LOST REPLY IS NOT A REFUSAL, AND THE CLAIM STANDS. `took(r)` is
    // `r && r.ok`, so refused, lost, timed-out and unreadable all fell through the same gate
    // into one retraction - and `escapeThrottle = false` ran for all of them. Releasing on a
    // lost reply is the ONE thing that takes the escape's speed back off her: the guard's
    // clear branch fires a few frames into every accepted escape (15z4b) and nulls
    // `commandedSpeed`, so with the gag gone the governor commands the transit role over the
    // top of the rung's HIGH - silently, because this line goes round releaseEscapeClaim.
    // ⚠ THE PAIR IS 15z9 ABOVE: the same fixture, the same frames, REFUSED, asserts the
    // claim is released. Without that twin "kept" here is indistinguishable from "the rung
    // never ran". The fixture has supported a lost answer since it was written and NO CHECK
    // HAD EVER CALLED IT - the commonest not-took there is had never reached this rung.
    const lostEsc = await escRun(F, "lost");
    rcheck("15z10. a LOST escape KEEPS the throttle claim and says the console cannot tell - "
          + "only a REFUSAL is a fact about the vessel",
          lostEsc.throttle === true
          && /NOT ACKNOWLEDGED/.test(lostEsc.said)
          && /cannot say whether the helm was taken/.test(lostEsc.said)
          && !/THE HELM WAS NOT TAKEN/.test(lostEsc.said),
          "claim after a lost reply: " + (lostEsc.throttle ? "STANDS" : "RELEASED")
            + "; the banner "
            + (/THE HELM WAS NOT TAKEN/.test(lostEsc.said)
               ? "still asserts the helm was not taken, one clause after saying it cannot tell"
               : "asserts nothing about the vessel after the ignorance clause"));

    // ⚠⚠ 15z10b. AND THE AVOIDING BADGE FOLLOWS THE SAME ASYMMETRY (2026-11-02, found by adversarial review
    // before the badge shipped). It is the one surface that tells the operator the console has her off her
    // planned track, and the escape raises it SYNCHRONOUSLY, 40 lines above the POST - correctly, because
    // making a safety annunciator wait a network round-trip on every real escape is the wrong trade. What was
    // missing is that the refusal retraction restored runRoute, runUnsafe, planIntent, planGen,
    // clearance.slowed, commandedSpeed, escapeThrottle, guardOverride, edgeSpentM, edgeCount, guardActedAt,
    // holdWant and guardHeld - thirteen records - and not this one. So a refused escape left "AVOIDING -
    // STEERED CLEAR OF a dock / pier" on the chart, and the Doing row said it too, over a boat nothing was
    // steering, directly beneath a banner correctly reading THE HELM WAS NOT TAKEN. TAKE MANUAL CONTROL.
    // The three replies are checked together because the asymmetry IS the rule: only a refusal is a fact
    // about the vessel, and a boat that never answered may HAVE the escape.
    rcheck("15z10b. the AVOIDING badge is the escape's claim too: an ACCEPTED escape raises it, a REFUSED one "
          + "puts back the record that was standing before the rung ran, and a LOST one KEEPS it - she may "
          + "have the helm, and a badge retracted on silence would say the console had her on her track",
          okEsc.avoid && okEsc.avoid.why === "steered clear"
          && noEsc.avoid && noEsc.avoid.kind === "SEEDED BEFORE THE ESCAPE" && noEsc.avoid.rejoin === 9
          && lostEsc.avoid && lostEsc.avoid.why === "steered clear",
          "accepted " + JSON.stringify(okEsc.avoid && okEsc.avoid.why)
            + ", refused " + JSON.stringify(noEsc.avoid && noEsc.avoid.kind)
            + ", lost " + JSON.stringify(lostEsc.avoid && lostEsc.avoid.why)
            + (noEsc.avoid && noEsc.avoid.why === "steered clear"
               ? " — A REFUSED ESCAPE IS STILL FLAGGING ONE" : ""));

    // ⚠⚠ 15z11. AND A RETRACTION RETRACTS ITS OWN CLAIM, NOT WHATEVER IT FINDS. The door
    // is HOLDING: once she station-keeps at the escape point guardTrack bails on
    // `st.holding`, the phantom stops being projected, the honest drift projection returns,
    // the level reads helm again and `firstOfEpisode` posts a SECOND escape HELM_DWELL_MS
    // later - 1.5 s, not 6. A refused or lost #2 then wrote `false` over the claim #1 had
    // TAKEN. The restore reads the snapshot now.
    // ⚠ THE PAIR IS 15z9 AGAIN: identical but for the seed, so this cannot pass because
    // nothing was released - 15z9 proves a release still happens when the claim was nobody's.
    const overEsc = await escRun(F, "refused", true);
    rcheck("15z11. ... and a refused escape does not end a claim an EARLIER accepted one made "
          + "- the retraction restores what it held, it does not write false",
          overEsc.throttle === true,
          "a claim standing before the refused post: "
            + (overEsc.throttle ? "survived" : "DESTROYED by a post that never made it")
            + " (15z9 is the same run with no claim standing, and there the release fires)");
  }

  // 15z7. THE HOLD RUNG, same rule, less state. What a refusal costs here is not mainly the
  // wrong sentence: `slowLieu = null` kills the slow-in-lieu escalation (its branch is gated
  // on `slowLieu && clearance.slowed`) while `clearance.slowed` stays TRUE, and the re-offer
  // is gated on `!clearance.slowed` - so both are dead and the governor is gagged. The guard
  // would own the throttle without having taken the way off. Putting the latches back is what
  // lets the ladder act again on the next frame instead of sitting behind one it set on a
  // command that never landed.
  const holdRun = async (refuse) => {
    escCourse = null;
    // the escape scenarios above leave the escape clock set, and an escape in flight stands the hold rung
    // down (KLEOS, 2026-09-27): this run is a hold with no escape before it
    guardEscapeAt = 0; helmHoldAt = 0;
    setRefuse(refuse ? "/api/cmd/hold" : null, refuse);
    Date.now = () => clock;
    const r = runFrame(6.0, true);
    await Promise.resolve(); await Promise.resolve();
    return { ...r, actedAt: guardActedAt, want: holdWant };
  };
  const okHold = await holdRun(null);
  const noHold = await holdRun("refused");
  // ⚠⚠ THE ESCAPE KEEPS THE SURVEY TOO (2026-09-23). Andy, mid-incident: *"the asv ran
  // away from shore without an option for user to refuse the change or return to survey.
  // there is no provided option to correct this issue."* The hold rung has banked the unflown
  // remainder since 2026-09-10 - its own comment says the command "uploads a one-waypoint
  // plan over theirs" and that afterwards the survey exists nowhere but the console. All of
  // that is just as true of the escape, which overwrites `runRoute` on the very next line,
  // and the escape is also the rung that drives her a long way off - so it was the rung where
  // re-flying from waypoint one cost most, and the only one with no way back at all.
  const keptEsc = await escRun(F, null, false, true);
  rcheck("15z12. an ACCEPTED escape banks the survey before it overwrites the plan",
         keptEsc.markSaw.length >= 1 && keptEsc.markSaw[0] === 3
         && keptEsc.held && keptEsc.held.spy === true,
         "the capture saw a route of " + (keptEsc.markSaw[0] === undefined ? "NOTHING - it was "
           + "never called" : keptEsc.markSaw[0] + " waypoints") + " - the SURVEY. One line "
           + "later `runRoute` is the single escape waypoint, and a capture taken then banks "
           + "the escape instead of the survey");

  const refEsc = await escRun(F, "refused", false, true);
  rcheck("15z13. ... and a REFUSED escape gives back the record it found, rather than nulling it",
         refEsc.held === HELD_BEFORE,
         "after the refusal the record is "
           + (refEsc.held === HELD_BEFORE ? "the one that was standing before the rung ran"
              : refEsc.held ? "the rung's OWN capture - about a plan the vessel never took"
              : "NULL - an earlier rung's capture in this same episode was spent by a command "
                + "that did not land")
           + ". A refused escape did not replace her plan, so there is no remainder to hand "
           + "back; 15z8 is the same argument for the episode record");

  // ⚠⚠ AND A LOST REPLY IS NOT A REFUSAL, which is the rule this whole retraction is built
  // on. Six lines above the restore, `escapeThrottle` is put back only `if(... r && r.refused)`
  // - a boat that never answered may HAVE the escape, so its claims must stand. The survey
  // record was restored unconditionally, which said the opposite about the same unknown: for
  // the one boat that DID escape and could not say so, the remainder was handed back to what
  // stood before the rung ran, and the offer never appeared. Two halves of one retraction
  // disagreeing about the same silence, and this half guessed the way that loses the survey.
  const lostKept = await escRun(F, "lost", false, true);
  rcheck("15z14. ... and a LOST escape KEEPS the capture — she may have it, so the survey stands",
         lostKept.held && lostKept.held.spy === true,
         "after a lost reply the record is "
           + (lostKept.held && lostKept.held.spy === true
              ? "the rung's own capture - she may be flying the escape, and the remainder is "
                + "the only copy of the survey that exists"
              : lostKept.held === HELD_BEFORE
                ? "what stood BEFORE the rung ran - restored as though the escape had been "
                  + "refused, which a silence does not say"
                : "NULL")
           + ". 15z13 is the same fixture REFUSED, where restoring is right; 15z10 is this "
           + "same silence keeping the throttle claim for the identical reason");

  rcheck("15z7. a REFUSED hold frees the rung to act again next frame, and an accepted one does "
        + "not",
        okHold.sent.includes("/api/cmd/hold") && okHold.actedAt !== 0
        && noHold.sent.includes("/api/cmd/hold") && noHold.actedAt === 0
        && noHold.want === null,
        "accepted -> guardActedAt " + (okHold.actedAt ? "set" : "0")
          + "; refused -> guardActedAt " + (noHold.actedAt ? "STILL SET" : "0")
          + ", holdWant " + (noHold.want ? "STILL SET" : "null")
          + ". Left latched, the rung waits out holdUntaken before it can try again");
    // 15v2. WHO GAVE EACH ORDER (2026-12-13, the plan of 2026-12-12). Every post this world made over the whole run - the
    // slow rung's, the hold's, the slow-down in lieu of it, the escape's, the high speed for steerage - says the guard gave
    // it, and its reason is the rung's own word and then the guard's own sentence (times, meters, a deviation's offset and
    // side): never the feature's kind, which this world names "a dock / pier", "a pile", "land", "a charted hazard" - a
    // reason is recorded beside every order, and a feature's name is the chart's, not the order's. Read HERE, at the end
    // of the last block to drive the ladder, so that the escapes are in it.
    // PROVEN BY MUTATION (2026-12-13): the hold rung tagged operator, and sendSpeed or commandSpeed not handing the
    // source on, each -> 15v2.
    const RUNGS = ["deviate: ", "slow: ", "slow, again over a faster order not yet taken: ",
                   "slow rather than hold, the track clear at that speed: ", "back on station: her own hold, paused, resumed - ",
                   "hold, made a stop inside the launch corridor: ", "hold: ", "in extremis: "];
    const rungOf = (w) => RUNGS.find((r) => typeof w === "string" && w.startsWith(r) && w.length > r.length + 8) || null;
    const seenRungs = [...new Set(whoLog.map((o) => rungOf(o.why)))];
    const badWho = whoLog.filter((o) => o.src !== "guard" || !rungOf(o.why)
                                        || /dock|pier|pile|land\b|charted hazard/i.test(o.why));
    rcheck("15v2. EVERY ORDER THE LADDER GAVE SAYS THE GUARD GAVE IT - the slow-down, the hold, the slow-down in its lieu, "
          + "the escape and the high speed for steerage - each with its rung's word and the guard's own sentence, never "
          + "the feature's kind (the deviation's is tests/ais_avoid.js 7c, where the edge rung is driven)",
          whoLog.length >= 20 && badWho.length === 0
          && ["slow: ", "hold: ", "slow rather than hold, the track clear at that speed: ", "in extremis: "]
               .every((r) => seenRungs.includes(r))
          && whoLog.some((o) => o.p === "/api/cmd/escape") && whoLog.some((o) => o.p === "/api/cmd/speed:high"),
          whoLog.length + " posts; rungs " + JSON.stringify(seenRungs.map((r) => r && r.trim()))
          + "; off the rule: " + JSON.stringify(badWho.slice(0, 3)));
    Date.now = realNow;
    return retractRan;
  })();
    const twoEpisodes = helmRun([0, HELM_DWELL_MS + 250,          // episode 1: takes the helm
                                 -(HELM_DWELL_MS + 900),          // clear for a frame
                                 HELM_DWELL_MS + 1400, HELM_DWELL_MS + 2950]);
    check("15u. ... and a NEW episode inside the re-solve window is not throttled out of its escape",
          (twoEpisodes.said.match(/BOXED IN/g) || []).length >= 2,
          "two in-extremis episodes 3 s apart with clear water between: the helm branch ran "
          + (twoEpisodes.said.match(/BOXED IN/g) || []).length + " time(s). Judged on `escalated` "
          + "alone the second would have been suppressed by GUARD_REASSESS_MS");
    // 15v. ... AND THE OTHER EDGE: within ONE episode the escape is re-solved at most every
    // GUARD_REASSESS_MS. Without this, "first of episode" could simply be made always-true
    // and the console would re-command the escape on every telemetry frame - which is the
    // command-spam the governor's send-on-change rule exists to prevent, at the one rung that
    // can least afford it. MEASURED: that mutation SURVIVED until this check existed.
    const oneEpisode = helmRun([0, HELM_DWELL_MS + 250,          // takes the helm
                                HELM_DWELL_MS + 1250,            // 1 s later - must NOT re-solve
                                HELM_DWELL_MS + 2250,            // 2 s later - still not
                                HELM_DWELL_MS + 250 + 6500]);    // past GUARD_REASSESS_MS - does
    check("15v. ... but WITHIN one episode it re-solves on the throttle, not on every frame",
          (oneEpisode.said.match(/BOXED IN/g) || []).length === 2
          && oneEpisode.seen.slice(1).every((l) => l === "helm"),
          "five continuous in-extremis frames spanning "
          + (HELM_DWELL_MS + 250 + 6500) + " ms: the helm branch ran "
          + (oneEpisode.said.match(/BOXED IN/g) || []).length
          + " time(s) - once on the dwell and once past the " + GUARD_REASSESS_MS
          + " ms re-solve, not on all five");
  } finally { Date.now = realNow; roleKey = "survey"; }
}

check("16. it steers ONLY at the helm rung, and NOT as a Go-To",
      () => /a\.level === "helm"/.test(G) && /cmd\("\/api\/cmd\/escape"/.test(G)
            && !/cmd\("\/api\/cmd\/goto"/.test(G)
            && G.indexOf('cmd("/api/cmd/escape"') > G.indexOf('a.level === "helm"'),
      "a Go-To-shaped escape used to arrive, hold, and re-chain the end-of-plan RTH " +
      "straight back toward the hazard it had just been steered clear of - see " +
      "tests/end_action.js 5b/16b");
// ⚠ 16b IS THE ONE THAT KEEPS THE REVERSAL NARROW. Steering is authorized in extremis, not
// generally. The helm rung is unreachable unless the DRIFT-ONLY track also enters, which is
// the test that says stopping would not answer - and that test lives in guard.js, so this
// check pins that the guard does not reach for the helm on its own account.
check("16b. ... and the helm rung is unreachable unless STOPPING would not answer",
      () => {
        const A = require("../static/js/guard.js");
        const wall = (n0) => { const r = [{e:-400,n:n0},{e:400,n:n0},{e:400,n:n0+300},{e:-400,n:n0+300}];
          return {polys:[{ring:r, bb:bbOf(r), kind:"a dock / pier"}], lines:[], points:[],
                  marks:[], sys:[], chans:[]}; };
        // 18 m, not 30: at 30 m a 2 kn set is a HOLD since 2026-09-19 (the rung asks
        // whether stopping buys a decision's worth of time, not whether the drift reaches at
        // all). The discrimination this check exists for - set off vs set on vs stopped - is
        // unchanged, and is now made where the rung actually lives.
        const W = wall(18), P = {e:0,n:0};
        const inShore = A.groundVel(0, 6);
        const setOff  = {e:0, n:-1.03};        // the stream carries us AWAY
        const setOn   = {e:0, n:+1.03};        // the stream carries us ON
        return A.assess(P, inShore, setOff, W, 5).level === "hold"
            && A.assess(P, inShore, setOn,  W, 5).level === "helm"
            && A.assess(P, {e:0,n:1.03}, setOn, W, 5).level === "helm";
      },
      "same approach, same speed: the tide decides whether stopping is an answer — and a " +
      "STOPPED boat being set on is the case that proves it");
// 17. And it is actually WIRED - a guard nothing calls is worse than none, because the
// card would still show a clearance while nothing acted on it.
// 16c. AND THE BANNER SAYS WHAT WAS MEASURED (2026-09-19). Andy: *"a cause the banner
// asserts that the code hasn't established."* Both the operator banner and the Intent card
// read "IN EXTREMIS — being set onto <kind>", and the console had established no such
// thing: the rung measures that the DRIFT-ONLY projection reaches within half the buffer
// inside HELM_S, and never how much of the set closes the feature. MEASURED on the old rung
// with a synthetic wall: a set 98.9% PARALLEL to a pier, closing it at 0.02 kn, produced
// "being set onto a dock / pier". A SOURCE check because escapeCourse is stubbed to null in
// the driven block above, so the escape banner cannot be produced there - the behavioral
// half of this property is tests/in_extremis.js 6b, on assess's own reason string.
const Gc = codeOnly(G);   // see codeOnly at the top of this file
check("16c. the escape banner and the Intent card quote the drift, not an asserted set",
      () => !/being set onto/.test(Gc)
            && /const driftSay =/.test(Gc)
            && /the drift alone reaches within/.test(Gc)
            && (Gc.match(/driftSay/g) || []).length >= 3,   // declared + banner + intent card
      "\"being set onto\" in the guard's CODE: " + (/being set onto/.test(Gc) ? "STILL THERE" : "gone")
      + "; driftSay used " + ((Gc.match(/driftSay/g) || []).length - 1) + " place(s) after its "
      + "declaration (the banner and the Intent card must both read it, or one of them goes "
      + "on asserting a cause while the other reports one)");
check("17. the guard runs on every telemetry frame, before the readouts are drawn",
      // \r? because this file is CRLF: a literal \n here can never follow the \r that
      // actually sits between the two statements on disk.
      // updateActiveLine() used to sit between these two and was removed on 2026-09-07 with
      // the nearest-line highlight; accumLineTime is what the ordering was ever about, since
      // it is what maintains runLineIdx for everything drawn after it.
      () => /clearanceGuard\(\);\r?\n\s*accumLineTime\(\)/.test(H),
      "in onState, ahead of renderIntent so the card describes the frame it acted on");

// 18. AND THE NUMBER REACHES THE OPERATOR. Found by mutation: every check above passed
// with the Intent card's clearance row deleted, which would have shipped a guard acting on
// a quantity nobody can see. The row must be fed by the guard's OWN value - one that
// recomputed it could disagree with the thing that commanded the slow-down - and it must
// be drawn whenever the model is loaded, not only when it is tight: a number watched in
// open water is how an operator learns what normal looks like there.
{
  const RI = grab(H, "renderIntent");
  check("18. the Intent card shows the clearance, fed by the guard's own value",
        () => /row\("clearance"/.test(RI) && /clearance\.m != null/.test(RI) &&
              /clearance\.m\.toFixed\(1\)/.test(RI) && !/clearanceM\(/.test(RI),
        "gated on the model being loaded, not on the clearance being tight - and it reads "
          + "`clearance`, it does not call clearanceM a second time");
  check("18b. ... and it names the feature, and says when it is closing or has slowed",
        () => /clearance\.kind/.test(RI) && /clearance\.closing/.test(RI) &&
              /clearance\.slowed/.test(RI),
        "\"4.2 m to a dock / pier · CLOSING · SLOWED\" - the state, not just the number");
}

// ── 19. THE INDEX MUST COUNT INTO THIS ROUTE, AND THE FIRST TARGET IS JUDGED AS THE VESSEL JUDGES IT (2026-10-06) ──
// Andy's two holds at Little Bay, both on Go-To routes that were clear of the rock they stopped for, both the guard's
// projection chasing a waypoint astern. 10:25:04: 13.6 kn, 0.6 m PAST waypoint 130, the vessel's index still on it (it
// advances by its own two tests once a tick and every 4 Hz frame carries it, so a frame can show her up to 1.8 m past
// the waypoint it still names) - the walk swung back toward it and looped into the rock's 50 m disc, 30 m abeam, in 5 s,
// on a route that passed that disc 26 m off. 10:32:45: the automatic re-plan after a chart read sent a new 103-point
// route while she ran the old 106-point one; the reply's state frame carried the NEW plan's index 0, `guardTrack`
// sliced the OLD route at 0 - a waypoint 80 m astern - and the loop again, into a second rock's disc that route passed
// 5.9 m off; the hold then replaced the plan the vessel had just taken. So guardTrack hands projectRoute the point she
// was steered FROM (`prev`), projects no route the state frame's `wp_total` says the index does not count into, and -
// the review of that fix, the same day (findings LT-2, SR-1, SR-2, T1, T2) - projects no route while a route-replacing
// command is in flight, and takes the leg's start from `legStart` where the vessel began it at her own position (a
// start, an amend). The geometry below is the first hold's, in the model's frame.
{
  const Gx = require("../static/js/guard.js");
  const ref = planeFrame({ lat: 43.07, lon: -70.76 });
  const NM = 111320, NE = NM * Math.cos(43.07 * Math.PI / 180);
  const ll = (e, n) => ({ lat: ref.lat + n / NM, lon: ref.lon + e / NE });
  // five legs of 65 m north; the rock abeam of waypoint 2 (n 130), its disc's edge 30 m off her bow to starboard
  const rockAt = (n) => ({ polys: [], lines: [], points: [{ e: 74, n, r: 50, kind: "a charted hazard" }], marks: [], sys: [], chans: [] });
  const ko = rockAt(161);
  let nogo = { ready: true, frame: ref, ko, buffer: 5 };
  let S = null, runRoute = [0, 65, 130, 195, 260].map((n) => ll(0.1, n)), asv = null;
  let routeCmdsInFlight = 0, legStart = null, lastWpIndex = null;       // the page's two facts beside the route
  let routeCmdSent = null;                                             // ... and the command in flight (2026-12-16)
  const V = { MAX_TURN_RATE_DEG_S: 20 }, mission = { approach_radius_m: 1 };
  globalThis.window = globalThis;
  // eslint-disable-next-line no-eval
  const routeAboard = eval("(" + grab(H, "routeAboard") + ")"), guardTrack = eval("(" + grab(H, "guardTrack") + ")");
  // eslint-disable-next-line no-eval
  const legStartsHere = eval("(" + grab(H, "legStartsHere") + ")"), trackLegStart = eval("(" + grab(H, "trackLegStart") + ")");
  // a frame: her at (o.e, n), the index, the frame's plan count; `o` also carries the world (ko), her speed and heading
  const frameAt = (n, idx, total, o = {}) => {
    asv = ll(o.e || 0, n);
    const kn = o.kn || 13.6, hdg = o.hdg || 0;
    S = { run: "running", behavior: "goto", wp_total: total,
          status: { heading_deg: hdg, cog_deg: hdg, sog_kn: kn, env_set_kn: 0, env_set_deg: 0, holding: false } };
    window._wpIndex = idx;
    const p = ref.toEN(asv), vel = Gx.groundVel(hdg, kn), drift = { e: 0, n: 0 };
    const trk = guardTrack(p, vel, drift);
    const opts = trk ? { ...trk, edge: false, ...(o.stripPrev ? { prev: null } : {}) } : {};
    return { trk, a: Gx.assess(p, vel, drift, o.ko || ko, 5, opts) };
  };
  const near = (a, b) => !!a && !!b && Math.hypot(a.e - b.e, a.n - b.n) < 0.01;
  const late = frameAt(130.6, 2, 5), past4 = frameAt(134, 2, 5), past4NoPrev = frameAt(134, 2, 5, { stripPrev: true });
  const prevOk = !!late.trk && late.trk.idx === 2 && near(late.trk.prev, ref.toEN(runRoute[1]));
  // ... and on the SECOND leg (index 1, prev = runRoute[0]): the one line that tells index 0 from index >= 1 had no check
  // on its near side, and `idx > 1` passed every suite (the review's T2). The rock abeam waypoint 1 for this one.
  const idx1 = frameAt(69, 1, 5, { ko: rockAt(96) }), idx1NoPrev = frameAt(69, 1, 5, { ko: rockAt(96), stripPrev: true });
  const prev1Ok = !!idx1.trk && idx1.trk.idx === 1 && near(idx1.trk.prev, ref.toEN(runRoute[0]));
  check("19. the index a frame late - on the waypoint she is at, or 4 m past - reads CLEAR down the route: guardTrack " +
        "hands projectRoute the waypoint she was steered from, on the second leg as on the third, and without it the 4 m " +
        "case loops astern into the rock",
        () => prevOk && late.a.level === "clear" && past4.a.level === "clear" && past4NoPrev.a.level === "hold"
              && prev1Ok && idx1.a.level === "clear" && idx1NoPrev.a.level === "hold",
        "prev is wp1 " + prevOk + "; 0.6 m past wp2 -> " + late.a.level + "; 4 m past -> " + past4.a.level
            + "; 4 m past with prev stripped -> " + past4NoPrev.a.level + " (the shipped reading: hold, entry in 5 s)"
            + "; index 1: prev is wp0 " + prev1Ok + ", 4 m past wp1 -> " + idx1.a.level + ", prev stripped -> " + idx1NoPrev.a.level);
  // THE LENGTH GATE, BOTH WAYS. The live race was the frame's plan SHORTER than the drawn route (103 on 106); this check
  // first pinned only the longer direction, and a gate firing only on a longer plan passed every suite while reproducing
  // the hold (the review's T1).
  const race = frameAt(134, 0, 8), shorter = frameAt(134, 0, 3), same = frameAt(134, 0, 5), noTotal = frameAt(130.6, 2, null);
  check("19b. a state frame whose wp_total is not this route's length is another plan's index, SHORTER or longer: no " +
        "track, the straight projection (CLEAR here) stands in - the 10:32:45 race was 103 on 106; the same index 0 read " +
        "as THIS route's is the loop, which is why the length is asked; a frame with no wp_total projects as before",
        () => race.trk === null && race.a.level === "clear" && !race.a.onPlan
              && shorter.trk === null && shorter.a.level === "clear" && !shorter.a.onPlan
              && !!same.trk && same.a.level === "hold" && !!noTotal.trk && noTotal.a.level === "clear",
        "wp_total 8 on a 5-point route -> track " + (race.trk ? "yes" : "none") + ", " + race.a.level
            + "; wp_total 3 -> track " + (shorter.trk ? "yes" : "none") + ", " + shorter.a.level
            + "; wp_total 5 at index 0 (80 m astern) -> " + same.a.level + "; no wp_total -> track "
            + (noTotal.trk ? "yes" : "none") + ", " + noTotal.a.level);
  // THE SAME LENGTH IN THE SWAP WINDOW. Two plans of equal length pass the length gate, and the frame answering a Go-To
  // is the new plan's index 0 on the OLD drawn route until the handler swaps it - the loop the gate above cannot see
  // (the review's LT-2). routeCmd counts the POST in flight and guardTrack projects nothing while one is; the counter
  // comes back down when the reply lands, taken, refused or lost - a stuck counter would stand the route-aware guard
  // down for the rest of the session (19f, read once both round trips below have settled).
  routeCmdsInFlight = 1;
  const inFlight = frameAt(134, 0, 5);
  routeCmdsInFlight = 0;
  check("19c. while a Go-To / RTH / transit / re-approach is in flight no route is projected - the frame answering it " +
        "is the new plan's whatever its length - and the same frame with nothing in flight is the loop 19b pins",
        () => inFlight.trk === null && inFlight.a.level === "clear" && !!same.trk && same.a.level === "hold",
        "in flight: track " + (inFlight.trk ? "yes" : "none") + ", " + inFlight.a.level
            + "; nothing in flight: track " + (same.trk ? "yes" : "none") + ", " + same.a.level);
  // THE LEG'S START IS THE VESSEL'S. (a) The first leg: the vessel measures it from where she was at Start (SimVcu.start),
  // and route[0] is a real waypoint passed at speed - a frame can show her 0.8 m past it with the index still 0, a late
  // tick more (the review's SR-1); 1.2 m past and 0.7 m abeam is outside the approach radius, and only the along-track
  // half of the rule - which needs the leg's start - reads it as passed. (b) After a Pause/Resume the backtrack target lies ASTERN, between
  // runRoute[idx-1] and her: measured from that waypoint it reads as passed and the walk runs UP the line while she turns
  // to run down it (the review's SR-2) - a false hold on anything beyond the pause mark, and a miss on the water she
  // will turn through. The vessel measures that leg from her position at the amend (SimVcu.amend_plan).
  legStart = { idx: 0, ...ll(0, -65) };                                // Start was 65 m back down the first leg
  const start0 = frameAt(1.2, 0, 5, { ko: rockAt(31), e: -0.6 });      // the stale target to starboard: the swing is toward the rock
  const staleRec = frameAt(134, 2, 5);                                 // a record for index 0 says nothing about index 2
  const staleOk = near(staleRec.trk && staleRec.trk.prev, ref.toEN(runRoute[1]));
  legStart = null;
  const start0None = frameAt(1.2, 0, 5, { ko: rockAt(31), e: -0.6 });
  // the resume: paused at n 120 on leg 1 -> 2, the backtrack point 48 m back down the line (n 72) spliced in at index 2
  const rrLine = runRoute;
  runRoute = [...rrLine.slice(0, 2), ll(0.1, 72), ...rrLine.slice(2)];
  const beyond = { polys: [], lines: [], points: [{ e: 4, n: 135, r: 1, kind: "a pile" }], marks: [], sys: [], chans: [] };
  legStart = { idx: 2, ...ll(0, 120) };
  const resumed = frameAt(120, 2, 6, { ko: beyond, kn: 4 });
  const resumedPrev = near(resumed.trk && resumed.trk.prev, ref.toEN(ll(0, 120)));
  legStart = null;
  const resumedNone = frameAt(120, 2, 6, { ko: beyond, kn: 4 });
  runRoute = rrLine;
  check("19d. the leg's start is the vessel's: at index 0 her position at Start reads a first waypoint 1.2 m astern and " +
        "0.7 m abeam as passed (without it the loop into the rock); after a Resume the walk is measured from where she lies, " +
        "turns down the line to the backtrack point, and a pile 15 m beyond the pause mark is NOT a hold (measured from " +
        "the waypoint before, the backtrack point reads as passed and the walk runs up the line into the pile)",
        () => start0.a.level === "clear" && start0None.a.level === "hold" && staleOk && staleRec.a.level === "clear"
              && resumedPrev && resumed.a.level === "clear" && resumedNone.a.level === "hold",
        "index 0, 1.2 m past and 0.7 m abeam of wp0: from the start -> " + start0.a.level + ", from her position -> "
            + start0None.a.level + "; that record read at a frame on index 2: prev is wp1 " + staleOk
            + "; the resume backtrack at 4 kn: prev is her position " + resumedPrev
            + ", the pile beyond the mark -> " + resumed.a.level + ", measured from wp1 -> " + resumedNone.a.level);
  // THE RECORD ITSELF: set by a command's reply at its index, kept while the index stands, dropped when it moves on,
  // and set again - at her position - when the index returns to 0 (a new motion, a repeat's lap).
  const fr = (idx, lat, lon, seqMoved) => trackLegStart({ wp_index: idx, status: { lat_deg: lat, lon_deg: lon } }, !!seqMoved);
  legStart = null; lastWpIndex = null;
  fr(0, 43.1, -70.8);                 const t1 = !!legStart && legStart.idx === 0 && legStart.lat === 43.1;
  fr(0, 43.2, -70.8);                 const t2 = !!legStart && legStart.lat === 43.1;          // the same index: kept
  fr(1, 43.3, -70.8);                 const t3 = legStart === null;                          // moved on: the waypoint before
  legStartsHere(2, { state: { status: { lat_deg: 43.4, lon_deg: -70.9 } } });               // an amend the vessel spliced at 2: she had advanced
  fr(2, 43.5, -70.8);                 const t4 = !!legStart && legStart.idx === 2 && legStart.lat === 43.4;   // its record stands on the next frame
  fr(3, 43.6, -70.8);                 const t5 = legStart === null;
  fr(3, 43.7, -70.8, true);           const t6 = legStart === null;                          // a new motion at index 3 (a re-approach): no record
  fr(0, 43.8, -70.8);                 const t7 = !!legStart && legStart.idx === 0 && legStart.lat === 43.8;   // back to 0: a new lap
  fr(0, 43.9, -70.8, true);           const t8 = !!legStart && legStart.lat === 43.9;        // a new motion from index 0 to index 0: where she is NOW
  check("19e. the leg-start record: a frame at index 0 sets it at her position, the same index keeps it, a later index " +
        "drops it, a command's reply sets it at its own index (one the frames have not reached yet) and the next frame at " +
        "that index keeps it, the index returning to 0 sets it again, and a new motion at the same index sets it afresh",
        () => t1 && t2 && t3 && t4 && t5 && t6 && t7 && t8,
        [t1, t2, t3, t4, t5, t6, t7, t8].map((x, i) => "t" + (i + 1) + ":" + (x ? "ok" : "NO")).join(" "));
  legStart = null; lastWpIndex = null;
  // THE SPLICE INDEX FROM THE REPLY, AND THE SITES. spliceAt reads the plan's new count from the amend reply (Engine.amend
  // sets it from the index the link spliced at): the count less the tail is where the vessel spliced - the page's own
  // index when she did not advance between the frame and the amend landing, one later when she did; a reply without a
  // usable count falls back to the page's index. The four route-replacing POSTs go through routeCmd and record her first
  // leg's start, onState asks trackLegStart of every frame, and the four amend sites splice at `spliced` - pinned at the
  // sites, since no world here drives those round trips.
  // eslint-disable-next-line no-eval
  const spliceAt = eval("(" + grab(H, "spliceAt") + ")");
  const sA = spliceAt({ state: { wp_total: 7 } }, 2, 4) === 3, sB = spliceAt({ state: { wp_total: 6 } }, 2, 4) === 2,
        sC = spliceAt({}, 2, 4) === 2, sD = spliceAt({ state: { wp_total: 2 } }, 2, 4) === 2, sE = spliceAt(null, 5, 1) === 5;
  // (and since 2026-10-12, step 5 of the long-transit plan, a passage's section - posted as a Transit, or as an RTH on
  // the way home along it - which records her first leg's start the same way: the fifth `legStartsHere(0, r)`)
  const posts = ["goto", "rth", "transit", "reapproach"].map((c) => new RegExp('await routeCmd\\("/api/cmd/' + c + '"').test(H))
    .concat([/const r = await routeCmd\(home \? "\/api\/cmd\/rth" : "\/api\/cmd\/transit", /.test(grab(H, "sailSend"))
             && /legStartsHere\(0, r\);/.test(grab(H, "sailSend"))]);
  const starts = (H.match(/legStartsHere\(0, r\);/g) || []).length;
  const asked = /window\._wpIndex = s\.wp_index \|\| 0;\s*\n\s*trackLegStart\(s, seqMoved\);/.test(H);
  const splices = ["runRoute.slice(0, spliced), ...tail", "rr.slice(0, spliced), ...tail",
                   "rr0.slice(0, spliced), ...route", "rr.slice(0, spliced), ...route"]
    .map((s) => H.indexOf("runRoute = [..." + s + "];") >= 0);
  check("19g. spliceAt: the reply's count less the tail (7 - 4 at index 2 -> 3, the vessel had advanced; 6 - 4 -> 2), the " +
        "page's index without a usable count; Go-To, RTH, transit, re-approach and a passage's section post through routeCmd " +
        "and record her first leg's start; onState asks trackLegStart of every frame; the four amend sites splice at `spliced`",
        () => sA && sB && sC && sD && sE && posts.every(Boolean) && starts === 5 && asked && splices.every(Boolean),
        "spliceAt " + [sA, sB, sC, sD, sE].map((x) => x ? "ok" : "NO").join("/") + "; routeCmd at " + posts.filter(Boolean).length
            + " of 5 posts; legStartsHere(0, r) x" + starts + "; trackLegStart from onState " + asked + "; splice sites "
            + splices.filter(Boolean).length + " of 4");
  // ── WHICH PLAN A FRAME SAYS IS ABOARD (2026-12-16, an Eastport mission) ─────────────────────────────────────────────
  // 19c's "no route" while a command is in flight was her course of that instant run straight on, and the vessel pushes the
  // new plan's first frame BEFORE the reply is read - so the first frame of every Go-To, return and re-approach was judged
  // that way. A frame that says which plan it counts into is judged along that plan; one that does not is 19c's still.
  const rrOld = runRoute, sentR = [ll(40, 40), ll(80, 80), ll(80, 160)];
  const aboard = (f, cmdSent, n = 1) => { S = { run: "running", behavior: "goto", run_seq: 7, wp_total: 5, status: {}, ...f };
    routeCmdsInFlight = n; routeCmdSent = cmdSent; const r = routeAboard(); routeCmdsInFlight = 0; routeCmdSent = null;
    return r === rrOld ? "before" : r === sentR ? "sent" : r === null ? "none" : "?"; };
  const G0 = { route: sentR, behavior: "rth", seq: 7, total: 5 }, RA = { ...G0, behavior: "reapproach" };
  const tab = [
    ["the RTH's own frame", aboard({ run_seq: 8, behavior: "rth", wp_total: 3 }, G0), "sent"],
    ["the plan before it, not yet replaced", aboard({}, G0), "before"],
    ["run_seq moved, another behavior", aboard({ run_seq: 8, behavior: "hold", wp_total: 3 }, G0), "none"],
    ["run_seq moved, another count", aboard({ run_seq: 8, behavior: "rth", wp_total: 4 }, G0), "none"],
    ["run_seq not moved, the new count", aboard({ wp_total: 3 }, G0), "none"],
    ["no run_seq on the frame", aboard({ run_seq: undefined, behavior: "rth", wp_total: 3 }, G0), "none"],
    ["no count on the frame", aboard({ run_seq: 8, behavior: "rth", wp_total: null }, G0), "none"],
    ["no count on the frame, nor on the one before it", aboard({ wp_total: null }, { ...G0, total: null }), "none"],
    ["two commands in flight", aboard({ run_seq: 8, behavior: "rth", wp_total: 3 }, G0, 2), "none"],
    ["in flight, none named", aboard({ run_seq: 8, behavior: "rth", wp_total: 3 }, null), "none"],
    ["a re-approach's own frame", aboard({ behavior: "goto", wp_total: 3 }, RA), "sent"],
    ["the plan before a re-approach", aboard({}, RA), "before"],
    ["a re-approach of the same count", aboard({ wp_total: 3 }, { ...RA, total: 3 }), "none"],
    ["run_seq moved under a re-approach", aboard({ run_seq: 8, wp_total: 3 }, RA), "none"],
    ["nothing in flight", aboard({}, null, 0), "before"],
    ["nothing in flight, another count", aboard({ wp_total: 4 }, null, 0), "none"],
  ];
  check("19h. the plan a frame says is aboard: a Go-To's, return's or transit's own route from the frame run_seq, behavior " +
        "and count all say it, the route before it until then, a re-approach by its count alone - and NONE wherever the " +
        "frame cannot say (the same count twice, two commands, no run_seq), where the straight projection stands in as in 19c",
        () => tab.every(([, got, want]) => got === want),
        tab.filter(([, got, want]) => got !== want).map(([n, got, want]) => n + ": " + got + ", not " + want).join("; ") || tab.length + " cases");
  // ... and guardTrack reads its index and its first leg off that route: the sent one's, its first leg begun where she is
  // now (the leg-start record is still the leg's before it), where the same frame with no run_seq has no track at all.
  legStart = { idx: 0, ...ll(0, -65) };
  const sentFrame = (f) => { asv = ll(0, 20); globalThis._wpIndex = 0;
    S = { run: "running", behavior: "rth", run_seq: 8, wp_total: 3, wp_index: 0, ...f,
          status: { lat_deg: asv.lat, lon_deg: asv.lon, heading_deg: 0, cog_deg: 0, sog_kn: 7 } };
    routeCmdsInFlight = 1; routeCmdSent = G0; const t = guardTrack(ref.toEN(asv), { e: 0, n: 3.6 }, { e: 0, n: 0 });
    routeCmdsInFlight = 0; routeCmdSent = null; return t; };
  const tSent = sentFrame({}), tNone = sentFrame({ run_seq: undefined });
  legStart = null;
  const rest = () => { S = { run: "running", behavior: "goto", run_seq: 7, wp_total: 5, status: { heading_deg: 0 } }; globalThis._wpIndex = 2; };
  rest(); const stopped = guardTrack({ e: 0, n: 0 }, { e: 0, n: 0 }, { e: 0, n: 0 });
  rest(); const stoppedAsked = guardTrack({ e: 0, n: 0 }, { e: 0, n: 0 }, { e: 0, n: 0 }, true);
  check("19i. ... and guardTrack walks that route from its first waypoint, its first leg begun where she is; a boat with no " +
        "way on has a track only where it is asked for (the way out of a buffer, from rest)",
        () => !!tSent && tSent.route.length === 3 && near(tSent.route[0], ref.toEN(sentR[0])) && tSent.prev === null && tNone === null
              && stopped === null && !!stoppedAsked && stoppedAsked.route.length === 3,
        "sent: " + (tSent ? tSent.route.length + " waypoints, prev " + JSON.stringify(tSent.prev) : "no track") + "; no run_seq: "
            + (tNone ? "a track" : "none") + "; at rest: " + (stopped ? "a track" : "none") + ", asked: " + (stoppedAsked ? "a track" : "none"));
  // ── THE WAY OUT OF A BUFFER SHE IS ALREADY IN: projectRoute's `leave` ──────────────────────────────────────────────
  // a straight shore along n = 0, the buffer 5 m: her clearance is her n
  const ringSh = [{ e: -900, n: -900 }, { e: 900, n: -900 }, { e: 900, n: 0 }, { e: -900, n: 0 }];
  const shore = { polys: [{ ring: ringSh, bb: { minx: -900, maxx: 900, miny: -900, maxy: 0 }, kind: "shallow water" }],
                  lines: [], points: [], marks: [], sys: [], chans: [] };
  shore.polys[0].bb = require("../static/js/geometry.js").bbOf(ringSh);
  const walk = (n0, hdg, route, leave, o = {}) => Gx.projectRoute({ e: 0, n: n0 }, hdg, 2, o.drift || { e: 0, n: 0 }, route.map(([e, n]) => ({ e, n })),
    shore, 5, { turnRateDegS: 20, approachM: 4, ...(leave ? { leave } : {}), ...o });
  const L = (floorM, withinS = 20) => ({ floorM, withinS }), outN = [[0, 40], [0, 200]];
  const w = {
    plain: walk(4, 0, outN, null), out: walk(4, 0, outN, L(3.75)), outside: walk(8, 0, outN, L(3.75)), outsidePlain: walk(8, 0, outN, null),
    swing: walk(4, 180, outN, L(3.75)), along: walk(4, 90, [[200, 4], [400, 4]], L(3.75)), slow: walk(4, 90, [[200, 12], [400, 60]], L(3.75, 5)),
    again: walk(4, 0, [[0, 12], [20, 4.2], [60, 200]], L(3.75), { approachM: 2 }), ends: walk(4, 0, [[0, 4.4]], L(3.75)), endsLater: walk(4, 90, [[8, 4.2]], L(3.75)),
    never: walk(4, 90, [[400, 4]], L(3.75, 60)), back: walk(4, 0, [[0, 30], [60, 2]], L(3.75, 20), { approachM: 2 }),
    early: walk(2, 0, outN, L(3.75)), nan: walk(4, 0, outN, { floorM: NaN, withinS: 20 }) };
  check("19j. the way OUT: from 4 m off in a 5 m buffer the plain walk enters at 0 s as it always did, and with `leave` a track " +
        "straight out is clear - but not one whose swing takes her under the floor, one that runs along inside, one not out in " +
        "time, one that ENDS inside (reached already, or in a few seconds), one still inside when the look-ahead ends, one that comes back in (a moment after or long after), or one begun well inside the floor; from outside nothing changes",
        () => w.plain && w.plain.t === 0 && w.out === null && w.outside === null && w.outsidePlain === null && !!w.swing && w.swing.t > 0
              && !!w.along && w.along.t > 20 && !!w.slow && w.slow.t > 5 && w.slow.t < 6 && !!w.ends && !!w.endsLater && !!w.never && !!w.again && w.again.t > 5 && w.again.t < 20 && !!w.back && w.back.t > 20
              && !!w.early && !!w.nan && w.nan.t === 0,
        JSON.stringify(Object.fromEntries(Object.entries(w).map(([k, x]) => [k, x && +x.t.toFixed(1)]))));
  const fl = [[4.8, 4.55], [4, 3.75], [3, 2.75], [2.6, 2.5], [2, 1.9], [1.5, 1.4], [1.05, 1], [0.4, 1]].map(([c, want]) => [c, Gx.leaveFloorM(c, 5), want]);
  check("19k. the floor it is walked at: a quarter of a meter nearer than she lies and no more, never inside half the buffer, " +
        "next to nothing where she is inside half of it already, and never within a meter of the feature",
        () => fl.every(([, got, want]) => Math.abs(got - want) < 1e-9), JSON.stringify(fl));
  // THE COUNTER ITSELF, through the real routeCmd over a cmd() this block controls - LAST in the block, because the
  // decrement lands on a microtask and every frame above would otherwise read a command still in flight.
  let release = null, cmd = () => new Promise((res) => { release = res; });   // routeCmd awaits the page's cmd()
  // eslint-disable-next-line no-eval
  const routeCmd = eval("(async " + grab(H, "routeCmd") + ")");
  S = { run: "running", behavior: "goto", run_seq: 7, wp_total: 5, status: {} };
  const namedR = [ll(1, 1)];
  const taken = routeCmd("/api/cmd/goto", { route: namedR });              // the increment runs before its first await
  const during = routeCmdsInFlight, named = routeCmdSent;
  release({ ok: true });
  cmd = () => Promise.reject(new Error("lost"));
  const lost = routeCmd("/api/cmd/goto", { route: namedR }).catch(() => "lost");
  const both = routeCmdsInFlight, second = routeCmdSent;                   // two at once: neither is named
  globalThis.__routeCmdSettled = Promise.allSettled([taken, lost]).then(() => {
    check("19f. routeCmd counts the POST in flight from before its first await, and the counter comes back to zero once " +
          "the reply has landed, taken or lost; and the command is named - its route, behavior, and the run_seq and count it " +
          "was sent at - while it is the only one, and not while there are two",
          () => during === 1 && both === 2 && routeCmdsInFlight === 0 && named.route === namedR && named.behavior === "goto"
                && named.seq === 7 && named.total === 5 && second === null && routeCmdSent === null,
          "during the first: " + during + "; with the second sent: " + both + "; after both settled: " + routeCmdsInFlight);
  });
}

// ⚠ WAIT FOR THE ASYNC SECTION. Five of the checks above resolve on a microtask (the
// guard's rungs retract a refused command in a `.then`), and a summary printed before they
// have run would report a pass for checks that never executed.
const RAN_FLOOR = 15;                // the retraction block's own, 15z4b/15z10-14, 15z10b and 15v2 included
// ... and 19f reads routeCmd's counter once its two round trips have settled (2026-10-06)
Promise.all([Promise.resolve(globalThis.__guardRetract), Promise.resolve(globalThis.__routeCmdSettled)]).then(([n]) => {
  if (n !== RAN_FLOOR) {
    console.log("  FAIL 0. the async retraction block did not finish - " + n
                + " of " + RAN_FLOOR + " checks ran");
    fails++;
  }
  // ── UNKNOWN READS AS BLOCKED (the 2026-10-16 review, finding 7) ──────────────────────────────────────────────────
  // A NaN position read as CLEAR water: blocked false, clearanceM its 500 m cap, a leg with an undefined buffer clear
  // through land, the guard "clear" at a position that is not a number. The wire refuses non-finite numbers; this is the
  // backstop, and it fails the safe way.
  {
    const K7 = require("../static/js/keepouts.js"), G7 = require("../static/js/guard.js");
    const F7 = planeFrame({ lat: 43.07, lon: -70.71 });
    const sq7 = [{ e: -50, n: -50 }, { e: 50, n: -50 }, { e: 50, n: 50 }, { e: -50, n: 50 }];
    const ko7 = { polys: [{ ring: sq7, bb: bbOf(sq7), kind: "land" }], lines: [], points: [], marks: [] };
    const LL7 = (e, n) => F7.fromEN(e, n);
    const nanP = { e: NaN, n: 0 }, vel = { e: 3, n: 0 }, still = { e: 0, n: 0 };
    const u = {
      blockedNaN: K7.blocked(nanP, ko7, 3), blockedOk: K7.blocked({ e: -100, n: 0 }, ko7, 3), blockedBufNaN: K7.blocked({ e: -100, n: 0 }, ko7, NaN),
      clrNaN: K7.clearanceM(nanP, ko7), clrOk: K7.clearanceM({ e: -100, n: 0 }, ko7),
      clrInf: K7.clearanceM({ e: -100, n: 0 }, ko7, Infinity), clrCapNaN: K7.clearanceM({ e: -100, n: 0 }, ko7, NaN),
      legNaN: K7.legClear(LL7(-100, 0), { lat: NaN, lon: NaN }, F7, ko7, 3), legBufUndef: K7.legClear(LL7(-100, 0), LL7(100, 0), F7, ko7, undefined),
      legBufNaN: K7.legClear(LL7(-100, 0), LL7(100, 0), F7, ko7, NaN), legOk: K7.legClear(LL7(-100, 60), LL7(100, 60), F7, ko7, 3),
      firstNaN: K7.firstBlockAlong(LL7(-100, 0), { lat: NaN, lon: NaN }, F7, ko7, 3), infoNaN: K7.blockedInfo(nanP, ko7, 3),
      assessNaN: G7.assess(nanP, vel, still, ko7, 3).level, assessVelNaN: G7.assess({ e: -100, n: 0 }, { e: NaN, n: NaN }, still, ko7, 3).level,
      assessOk: G7.assess({ e: -100, n: 0 }, vel, still, ko7, 3).level,
    };
    check("UNKNOWN READS AS BLOCKED: a NaN position is blocked, 0 m clear, its block named; a leg to NaN, or asked with an "
          + "undefined or NaN buffer, is not clear (a clear leg still is); the guard at a NaN position or velocity does not "
          + "read clear (and reads hold 100 m off, heading at the land - the control); an INFINITE cap is no cap (the nearest "
          + "contact is found with one), a NaN cap 0 m",
          () => u.blockedNaN === true && u.blockedOk === false && u.blockedBufNaN === true && u.clrNaN === 0 && Math.abs(u.clrOk - 50) < 0.01
                && Math.abs(u.clrInf - 50) < 0.01 && u.clrCapNaN === 0
                && u.legNaN === false && u.legBufUndef === false && u.legBufNaN === false && u.legOk === true
                && u.firstNaN && u.firstNaN.info && u.firstNaN.info.type === "unknown" && u.infoNaN && u.infoNaN.type === "unknown"
                && u.assessNaN !== "clear" && u.assessVelNaN !== "clear" && u.assessOk !== "clear",
          JSON.stringify(u, (k, v) => (Number.isNaN(v) ? "NaN" : v)));
  }
  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)"
                    : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
});
