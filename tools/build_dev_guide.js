// Build: ASV Simulator - Development Guide (contributors & maintainers)
//
// GENERATED - edit this script and rebuild; never hand-edit the docx.
//   cd tools && npm install && node build_dev_guide.js     (node build_docs.js: all four)
// Writes ../docs/asv-simulator-development-guide.docx (path is script-relative).
// Then, from the repository root: python tests/docs_valid.py, node tests/spelling.js,
// node tests/manual_form.js, python tests/sanitization.py. Section 7.2 below is the whole procedure. build_docs.js
// ends with the PDFs (tools/build_pdfs.py, LibreOffice headless); no Word automation in the loop.
//
// AUDIENCE: whoever works on this codebase next. The Technical Manual describes WHAT
// the system is; this describes HOW IT IS BUILT AND VERIFIED, and why the practices are
// the shape they are. The case studies in chapter 8 are real defects from this repo's
// history, kept because each one is a class of bug rather than an incident.
//
// BRAND-FREE BY RULE - see docx_kit.js.
const { P, H1, H2, H3, B, B2, CODE, TBL, SP, NOTE, TITLE, write } = require("./docx_kit");

const c = [];

c.push(TITLE("ASV Simulator"));
c.push(P("Development Guide: how this project is built, verified and extended", { size: 24, color: "2e5f8a" }));
c.push(P("For contributors and maintainers. Covers the constraints the codebase deliberately accepts, the development loop, the testing philosophy and its failure modes, how to verify things tests cannot reach, the recurring defect shapes worth checking for first, documentation discipline and how the documents are rebuilt, and worked recipes for extending the system.", { italics: true }));
c.push(SP());

c.push(H1("Contents"));
[
  "1  The shape of this codebase",
  "2  Ground rules",
  "3  The development loop",
  "4  Testing — and what makes a test worth having",
  "5  Verification beyond tests",
  "6  Recurring defect shapes",
  "7  Documentation discipline — and how the documents are rebuilt",
  "8  Case studies",
  "9  Extension recipes",
  "10  House rules",
].forEach(t => c.push(B(t)));

// 1 ---------------------------------------------------------------------------
c.push(H1("1  The shape of this codebase"));
c.push(P("Three deliberate constraints shape everything, and each one buys something specific."));
c.push(TBL(["Constraint", "Buys"], [
  ["Python standard library only on the server", "Runs anywhere Python does. No dependency resolution on a field laptop, no supply chain, no version drift."],
  ["No build step for the client", "No bundler, no transpile, no install. The page and its modules are served as written, and a harness can call the real shipping functions, not a copy of them."],
  ["Every vessel parameter in a data file", "The console studies behavior across vessel types. Adding a vessel is a data change; no code knows a hull's numbers."],
], [3000, 6360]));
c.push(P("These constraints are the reason the console can be deployed to an operating area by copying a directory, and the reason a regression harness can exercise browser code in plain Node with no toolchain."));
c.push(NOTE("THE COST, STATED HONESTLY", "The client page is large, and it will keep growing. That is the accepted trade: no build step and directly testable shipping code, at the cost of file size. Do not introduce a bundler to solve a problem that is really about organization."));
c.push(H2("1.1  The client's modules"));
c.push(P("The page began as one file in one global scope. Its lowest layer now lives in `static/js/` as ES modules, loaded by the page with `<script type=\"module\">` and served by a whitelisted route. The route takes a basename from one directory with one extension and is guarded exactly like the session-log route, because both turn a URL into a file read."));
c.push(TBL(["Module", "Holds", "Depends on"], [
  ["`geodesy.js`", "Azimuth, distance, ENU, Web Mercator. No DOM, no state; the flat model itself is the shared core's, in `core_geodesy.js`.", "core_geodesy"],
  ["`geometry.js`", "Clipping, bounding boxes, segments, point-in-polygon, GeoJSON walkers; a ring's edges in a grid (`ringGrid`), so a survey area of thousands of corners clips its lines asking only the edges near each.", "geodesy, core_geometry"],
  ["`units.js`", "The distance display edge. Owns the km/nm preference outright.", "nothing"],
  ["`state.js`", "Shared mutable state: the vessel parameter block, the keep-out model, live chart state.", "nothing"],
  ["`chart.js`", "What the chart says: hazard extent, corrected depth, clearance tests, the fairway's identity.", "geodesy, geometry, keepouts, routing, state"],
  ["`passage.js`", "How the vessel gets there: this console's seam onto the router and the keep-right lane in `routing.js`, which it hands the console's own settings (the channel reach, the rock model).\n\nThe planners built on them: a route to a point (Go-To, RTH); a whole plan's route, channel first (`channelfirst.js`: a passage beside a charted channel brought into it, judged on the route that ships); local tracks (`localtracks.js`: a way past one feature drawn by hand, spliced in where it is her way and clear); watch circles (`watchcircles.js`: each floating buoy a circle of its charted depth, a point again where it would close water she could use); the re-gate at the standoff (a mark it leaves wrong costs the reach lane the stretch nearest that mark, `relay`, not the whole lane).\n\n`reachCutWhy` words the stretches the lane was left out of; `chartHandWhy` where the chart's lane gave way to a buoy, and any buoy it left on its wrong hand.", "routing, chart, hold, state, geodesy, watchcircles"],
  ["`routing.js`", "The router and the keep-right lane's stages, run in order by `channelLaneRoute`: the buoy-pair lane, the narrow-water lane, the marks, the charted channel, then the buoyed reach between single marks and, where asked, the natural channel between two banks (`buoyedReachLane`), kept only where the route is no worse with it. Every lane reads the marks by role (`aids.js`: a lateral or safe-water mark is never a wall; a safe-water mark is kept to port where a channel is about it).\n\nA passage's model draws each floating buoy as its watch circle (`watchcircles.js`), and the marks stage lays each pass from the circle's edge. A fault the lane's judge finds costs the stretch nearest it, not the whole lane (`noReach`, REACH_DROP_ROUNDS).\n\nThe chart's lanes come first: a Fairway, a Dredged Area, or the corridor about a recommended track or a range (`keepouts.js` `trackChans`, `chartRings`); a buoy in the chart's water is asked its hand on the route that ships, and the chart's lane gives way where it is wrong (`chartHand`, `giveWayTo`, CHART_GIVE_WAY_M). No DOM, no shared state: a path, a keep-out model and options in, a route out.", "geometry, keepouts, raster, aids"],
], [1700, 5600, 1500]));
c.push(P("The table does not list the whole directory. More of the page lives in `static/js/`, and each module's header says what it holds and why."));
c.push(P("Two rules make this work, and both are the same rule in different clothes. Functions are imported by name, because a function binding is never reassigned, so moving one costs no call-site change anywhere. Shared mutable state is reached through an object and never destructured. An ES module namespace is sealed, so `import * as S` cannot be written to at all, and `const {x} = V` copies a value that a vessel switch will later change without telling you."));
c.push(P("The layer is pure on purpose. A suite can require these modules directly and exercise the shipped function rather than an eval of its source text. That eval is what made the older harnesses fragile: they matched their own comments, went stale against renames, and could not tell a missing helper from a broken one."));

// 2 ---------------------------------------------------------------------------
c.push(H1("2  Ground rules"));
c.push(H2("2.1  The vessel file is the single source of truth"));
c.push(P("Never hardcode a vessel constant. Speeds, turn rate, hull dimensions, energy model, guidance gains, planning defaults and spawn all live in one per-vessel file. The server validates a profile at load and publishes the values, and the client mirrors them so both agree. A missing or mistyped field, a required number outside its range, or a number anywhere in the file that is not finite produces a clear, path-pointed error rather than running with placeholder physics."));
c.push(P("One rate is left in the core, and only for what no file measures: `SPEED_RAMP_KN_S` (1.5 kn/s) is a stop, and the slow-down of a hull with no measured `slowdown`. How fast she gains speed is the file's `maneuvering.speedup`, declared in every file, `measured: false` until her own logs or a trial give hers."));
c.push(NOTE("THE TRAP THIS CREATES", "A value derived from the vessel at import time goes stale the moment the operator switches vessel. Anything derived must be re-derived when the profile is applied. This has bitten repeatedly (see 6.1)."));
c.push(H2("2.2  The console core is vendor-neutral"));
c.push(P("The sibling console's identity never appears in code. Refer to it as “the sibling console”. A modeled vessel's name is data and belongs in its profile. The core may name a profile identifier, because that is a data key rather than branding. The rule is scoped to code: the maintainer notes deliberately name the sibling and its path, because someone has to be able to find it."));
c.push(H2("2.3  The safety model is not negotiable"));
c.push(P("Arm-gating, the emergency-stop path, the link-loss failsafe and the refusal-with-a-reason contract are load-bearing. A change that makes any of them more permissive needs to be a deliberate, discussed decision, not a side effect of making something else convenient."));
c.push(H2("2.4  Refuse honestly rather than fabricate"));
c.push(P("Where a capability is not implemented, the code says so and refuses. The real-vessel link opens its transport and then declines to actuate, because no wire format is implemented. It refuses, and it never fabricates a frame. Carry that principle into anything new."));

// 3 ---------------------------------------------------------------------------
c.push(H1("3  The development loop"));
c.push(CODE([
  "1.  Read the maintainer notes: where things stand, then the newest handoff.",
  "2.  Reproduce the behavior. If it came from an operator, reproduce THEIR case.",
  "3.  Find the shape, not the instance (chapter 6).",
  "4.  Fix it structurally where you can, so the whole class dies.",
  "5.  Write the test. Then MUTATE the code and confirm the test fails.",
  "6.  Verify what the test cannot reach (chapter 5).",
  "7.  Update the docs in the SAME change: edit the generators, rebuild, check (7.2).",
  "8.  Commit. The pre-commit hook runs every suite.",
]));
c.push(H2("3.1  Running it"));
c.push(CODE([
  "python asv_console.py --sim                              # normal",
  "python asv_console.py --sim --browser none --port 8795   # headless, for testing",
]));
c.push(NOTE("USE A SPARE PORT", "If someone is running the console for real, do not restart it out from under them. Start a scratch instance on a different port. On Windows a stale process holds the port and serves old code. Check what is listening and kill it by process id before concluding a change did not work."));
c.push(H2("3.2  The pre-commit hook"));
c.push(P("Every regression suite runs on commit unless everything staged is Markdown or git metadata. Enable it once per clone. It is versioned in the repository rather than left to each developer to remember. It reports every failure rather than stopping at the first, because two broken invariants are worth knowing about in one pass."));
c.push(P("**Skip only what no suite reads.** The hook once ran only for a list of paths that counted, and the list drifted: a commit touching only the vendored current model, a vessel file or the default ports ran nothing."));
c.push(P("A suite that hangs is stopped after `SUITE_LIMIT_S` (600 s; `ASV_SUITE_LIMIT_S` overrides) and blocks the commit as TIMED OUT."));
c.push(P("Any suite runs on its own from the repository root, and so does the hook, without a commit (the Technical manual's 13.1.2 and 13.1.3 say how to read what they print):"));
c.push(CODE([
  "node tests/clock_hms.js                                    # one suite: ok / FAIL lines, exit 0 or 1",
  "python tests/lib/limit.py 600 python tests/sanitization.py # one suite under the hook's limit: 124 if it ran over",
  "sh .githooks/pre-commit                                    # every suite, as the hook runs them",
]));
c.push(P("Every suite has one line of failure advice in `advice_for`, naming the code to look at. A new suite needs one, and `tests/precommit_hook.py` fails without it. That line is double-quoted shell text, so a backtick, a dollar sign or a double quote in it is written with a backslash in front. When the advice prints, sh runs a backticked word as a command, and the same suite fails on a bare one."));
c.push(P("A suite that reads a console's output uses `exception_lines` from `tests/lib/server_log.py`. A traceback, socketserver's handler report, or a route the console answered with a 500 is an exception. A note that merely names an error, like a geocoder it could not reach, is not."));
c.push(NOTE("TREAT A CRASHED HARNESS AS LOUDLY AS A FAILED CHECK", "A suite that cannot run protects nothing. A suite that prints success while exercising dead code is worse than no suite at all, because it tells you to stop looking."));

// 4 ---------------------------------------------------------------------------
c.push(H1("4  Testing — and what makes a test worth having"));
c.push(H2("4.1  Tests proven by mutation"));
c.push(P("A check that cannot fail is not a check. Every suite here has been verified by mutation: deliberately break the behavior under test, run the suite, and confirm the specific assertions fail. Each suite's header records the mutation results, naming which checks die for which break, so a future reader can tell whether a check is doing work without re-deriving it."));
c.push(P("Mutation has repeatedly caught tests that passed for the wrong reason, and at least one suite that printed “all checks passed” while exercising code nothing called any more."));
c.push(H2("4.2  Pair every refusal with an acceptance"));
c.push(P("Where a test asserts that something is refused, it must be paired with a case proving the same input is accepted under valid conditions. Otherwise a function that refused everything would pass, and “refuses everything” is a real and easy regression in a system built around keep-outs and gates."));
c.push(H2("4.3  Preserving a setting and honoring it are two assertions"));
c.push(P("A test once proved a persistent setting survived a command, and passed every mutation but one: the code path that ignored the setting entirely survived, because the test never got as far as using it. Assert both that a value is preserved and that it changes what happens."));
c.push(H2("4.4  The browser-code harness"));
c.push(P("Client geometry and logic are tested in plain Node with no server and no dependencies. The harness extracts the real functions out of the shipping page by brace matching and runs them against synthetic worlds, so the tests exercise shipping code rather than a copy that can drift."));
c.push(H3("4.4.1  How this harness breaks"));
c.push(P("It enumerates the functions it pulls, so it breaks silently when the code under test gains a new dependency. These known traps have all happened:"));
c.push(B("A grabber matching `function NAME(` silently drops an `async` prefix. The torn body was a syntax error, so the failure was loud, but only by luck."));
c.push(B("A stray top-level process exit after an asynchronous section ended the run with success, having skipped five checks. Suites print how many checks ran."));
c.push(B("Nested backticks inside a template expression, and regular-expression literals containing a quote, desynchronize the extractor. Client code that harnesses read uses plain concatenation."));
c.push(B("A suite was left pointing at source files that do not exist in this repository, inherited from a port. The source a harness names must be the source it reads."));
c.push(H2("4.5  When a unit test is the wrong tool"));
c.push(P("Some failures live in the interaction between a command and persisted state, and a unit test of either half alone will miss them. One suite starts a real console and drives it over the API for that reason. Reach for this when the bug is “these two things disagree”, not when it is “this function computes the wrong number”."));
c.push(H3("4.5.1  A test console never keeps its state beside the program"));
c.push(P("A console keeps the plan, comms settings, port registry, ROC registry and session logs beside the program, and the operator may be working in their own console while the suites run. So every suite that starts one passes a temp folder with --state-dir, through tests/lib/console_state.py. It never takes a copy of the operator's plan to put back afterwards, because putting it back is a write of its own, and it destroys whatever the operator saved meanwhile. tests/state_dir.py reads every suite's source and fails the day one starts a console without a state folder."));
c.push(H2("4.6  Source-order assertions, used sparingly"));
c.push(P("Two checks in one suite assert the order of calls in the source rather than a computed value, because the property under test is canvas draw order and it is not observable without standing up a full render harness. This is a legitimate tool when the alternative is no coverage at all. It is brittle, though, so it is used only where the regression is precisely an ordering, and the check says so in its own text."));

// 5 ---------------------------------------------------------------------------
c.push(H1("5  Verification beyond tests"));
c.push(H2("5.1  Drive the real thing"));
c.push(P("Start a headless console on a spare port, with --state-dir pointing at a temp folder so none of it lands in the operator's plan or logs, and drive it over the API. The state endpoint and the event stream tell you what the server believes, which is the ground truth for anything the server owns."));
c.push(NOTE("THE CLIENT DOES THE ROUTING", "Route planning, keep-out avoidance and channel handling are all browser code. Driving the raw command API with no route bypasses every one of them, and a scripted run will cross keep-outs that the interface would have routed around. Rehearse through the interface, or place raw-API waypoints in open water only."));
c.push(H2("5.2  Look at the pixels"));
c.push(P("The chart is an animating canvas, so screenshots time out. Read the canvas directly instead: sample a small box of image data at a known screen point and count pixels matching the feature's own color. It takes one call and no screenshot, and it is immune to the animation."));
c.push(P("This is how a control that was live, correct and completely invisible was found, after a byte-identical diff had said there was nothing wrong. Watch for three traps. The vessel marker is drawn late and lands on top of several handles, so put synthetic geometry away from it unless burial is the thing under test. Long waits belong in a sampler read back by a later call. And a hidden browser pane throttles timers heavily, so trust the outcome rather than the sample density."));
c.push(H2("5.3  Verify against real data, not only fixtures"));
c.push(P("Chart-facing changes are checked against the real cached chart for a real operating area, not only synthetic features. That is what turned an abstract clearance fix into a concrete statement: this many charted hazards are now sized, these ones remain passable for this vessel's floor, and here is why that is correct."));
c.push(H2("5.4  What static checks cannot catch"));
c.push(P("A clearance check on a planned path does not catch follow overshoot. An idealized arc can validate perfectly clear and still be tighter than the vessel can hold, in which case the vessel overshoots outboard, into the very keep-out the arc was hugging. Path geometry has to be verified with a live run that samples the vessel against the keep-out, not with geometry alone."));

// 6 ---------------------------------------------------------------------------
c.push(H1("6  Recurring defect shapes"));
c.push(P("Nearly every defect found in this system has fallen into one of four shapes. Check for them before doing anything cleverer."));
c.push(H2("6.1  One value serving two masters"));
c.push(P("A single field does two unrelated jobs, so writing it for one purpose silently destroys the other. Or a value is trusted without its provenance: chart data used without its extent or its distance, or a derived constant used after the thing it was derived from changed."));
c.push(P("**The fix is structural:** one field per concept, plus an invariant about who may write it. Splitting the field is not enough on its own. The durable part is the rule that kills the whole class, such as “no method on this object writes that value”."));
c.push(H2("6.2  A readout accurate about its own field and wrong about the vessel"));
c.push(P("The code is live and correct, and the operator still cannot use it. Ask what question the row is being read for, then check whether any field answers it. Four mechanics lie behind this, each worth checking directly:"));
c.push(B("A value that answers a different question from the one being asked: one existed for what a run was uploaded with, and none existed for where the run would leave the vessel."));
c.push(B("A paint taken before the flag it reads was cleared, so the success path is the one that never repaints."));
c.push(B("An edge-triggered reset for a condition that is not edge-shaped: a state machine that never crosses the edge the reset watches for."));
c.push(B("A control painted before something that covers it, so it is live and draggable but invisible."));
c.push(H2("6.3  A clean diff is not evidence a port works"));
c.push(P("Feature work flows between this console and its sibling in both directions. A ported feature can be byte-identical to its source and still be missing from the operator's point of view, because the two consoles draw in a different order, or because the strings that make it discoverable did not come across with the code."));
c.push(P("“The code is ported” and “the operator can use it” are different claims. Verify a user-facing port by looking at the interface, not the diff."));
c.push(H2("6.4  A check that cannot tell the bug from the fix"));
c.push(P("This is the most expensive shape, because such a check tells you to stop looking. Each of these three was found by deliberately breaking the code and watching the check stay green:"));
c.push(B("**Comparing output against itself.** A generated document was verified by confirming it came out byte-identical to the previous build. It did, and it had also never been openable. A hash proves stability, not correctness."));
c.push(B("**Testing a filter with nothing to filter.** A check that a range parameter was honored compared two responses from a registry that happened to be empty, so “filtered” and “unfiltered” were the same bytes. It passed with the fix reverted."));
c.push(B("**Asserting the shape instead of the value.** A check that a request carried a field named for kilometers passed just as happily when the field held nautical miles: a factor of 1.852 wrong, with a plausible number on screen."));
c.push(P("The three share a root: each check was written against what the code does rather than against what would be different if it were wrong. The discipline that catches all three is the one described in chapter 4. Break the behavior on purpose, confirm the specific assertion fails, and record which. A check that has never been seen to fail is not yet evidence of anything."));
c.push(H2("6.5  The unguarded branch before the safety net"));
c.push(P("The command dispatcher wraps its main handler chain in a try/except that turns a refusal into a clean HTTP error. But branches added above that try get no net at all. An exception there unwinds the dispatcher, drops the client’s connection with no response, and kills the handler thread with a traceback. Three routes shipped this way, each reachable by a perfectly legal request body: a numeric cast fed “abc”, and a keyword-unpack fed a client dict whose keys collided with the receiving function’s own parameter names."));
c.push(P("The family resembles the earlier defect in which a handler answered correctly and then raised, but is worse for the client: there is no response at all, just a closed socket. And it is invisible to every client-side assertion that inspects only successful answers."));
c.push(NOTE("THE RULE", "A dispatch branch that sits before the safety net must carry its guards locally. A suite that drives a real process must read that process’s own output, because a dropped connection plus a server traceback is the only evidence this shape leaves."));
c.push(H2("6.6  The masked branch"));
c.push(P("One of those unguarded branches survived past twenty-eight suites that all drive a real console. Every harness disables session logging for cleanliness, and the branch’s first line checks whether logging is enabled, so the code under test was never once executed. A masked branch is an untested branch no matter how many suites run past it."));
c.push(P("The suite that finally covered it runs the console with the feature enabled and cleans up the artifacts that creates. In general, when a harness disables a subsystem for convenience, list what that mask hides, and make sure at least one suite runs with the mask off."));

c.push(H2("6.7  A check that cannot report the fault it exists for"));
c.push(P("**The structural fix**, applied to every suite (thirty-seven when it was made), is a crash guard. Each one registers an uncaught-exception handler (an excepthook on the Python side) before anything that can throw, including its own imports. A death then prints a FAIL line naming the exception and its location, and exits non-zero, so it is reported rather than silent. A check asserts every suite still carries one, because a guard that can be quietly deleted is not a guarantee."));
c.push(P("The guard removed a fragility in the runner as well, which is the more general lesson. The suites end with five different summary wordings, so a runner that sniffs summary text to decide whether a suite finished gets it wrong somewhere. It did, reading a perfectly healthy failure as a crash and reporting the wrong thing about the code under test. With the guard, a death always prints a FAIL line, so FAIL lines alone are a sufficient signal and the wording stops mattering. Prefer a signal the subject emits over one the observer has to infer."));
c.push(P("A suite that dies part-way prints no failure line at all, and \"no failures printed\" is indistinguishable from \"everything passed\" to anything reading its output, including the mutation runner grading it. So a check that proves a guard exists has to survive that guard being gone."));
c.push(P("The instructive part is how easily the wrong symptom gets fixed. A range guard on the home coordinate was removed as a mutation, and the suite crashed rather than failing. The obvious repair was to assert the console was still answering afterwards, and it was: a non-finite coordinate serializes perfectly happily and the state endpoint hands it straight back. That check passed, the suite took the value as its Return-to-Home target, and died four checks later."));
c.push(P("The invariant that mattered was never \"the console survived\". It was \"HOME is still a usable coordinate\", because every remaining check steered to it. Name the property the rest of the suite depends on, then abort through the normal summary path so the failure is scored as a failure rather than as a crash. When a harness dies, fix what killed it, not the first plausible symptom visible from where you are standing."));

// 7 ---------------------------------------------------------------------------
c.push(H1("7  Documentation discipline — and how the documents are rebuilt"));
c.push(H2("7.1  Same change, not later"));
c.push(P("When a change alters user-facing behavior, the relevant documents are updated in the same change. Documentation that lags is documentation nobody trusts, and untrusted documentation gets ignored rather than fixed."));
c.push(H2("7.2  The generated set: rebuilding and checking it"));
c.push(P("Every Word document in `docs/` is generated from a build script in `tools/`, and the scripts share one formatting module, `tools/docx_kit.js`. Never hand-edit a generated document, because the next rebuild destroys the edit. Edit the script and rebuild. If one is hand-edited in a word processor anyway, diff the text against the generated version, fold the edits back into the script marked as the author's, and rebuild."));
c.push(P("In a script's text, words between backticks are set as code, and words between two asterisks on each side are set in bold. The bold carries across a code span and is never read inside one. A paragraph says what it is about in a bold lead-in in sentence case (never in capitals, unless the screen writes those words in capitals), and a manual carries no date of when a feature or a fix went in. `tests/manual_form.js` holds all three."));
c.push(TBL(["Generator, in tools/", "Writes, in docs/"], [
  ["`build_quickstart.js`", "`asv-simulator-quick-start.docx`"],
  ["`build_quickstart_page.js`", "`asv-simulator-quick-start-one-page.docx`, the Quick Start on one page: the chart's ? button opens its PDF, and one page is the point (tests/doc_buttons.js 7b)"],
  ["`build_ops_manual.js`", "`asv-simulator-operations-manual.docx`"],
  ["`build_tech_manual.js`", "`asv-simulator-technical-manual.docx`. Its suite table is read from `tests/` as it builds, so it changes when a suite does. A new suite needs a line in its GUARDS_SHORT table (one sentence, no more than 20 words, for the table in 13.1) and an entry in its GUARDS table, which 13.1.4 prints in full."],
  ["`build_dev_guide.js`", "`asv-simulator-development-guide.docx`, this guide"],
], [2600, 6760]));
c.push(P("The procedure is one command to build and four to check, and nothing in it opens Word. The command bar's buttons open each document's PDF, so the build ends by converting every document whose content changed, with LibreOffice headless. Install it once per machine (`winget install --id TheDocumentFoundation.LibreOffice -e` on Windows, or set `ASV_SOFFICE` to its `soffice`). Build from `tools/`:"));
c.push(CODE([
  "cd tools",
  "npm install               # once per clone: the docx library",
  "node build_docs.js        # all five documents, then their PDFs",
  "node build_dev_guide.js   # or any one generator on its own ...",
  "python build_pdfs.py      # ... and then its PDF",
]));
c.push(P("Then check from the repository root:"));
c.push(CODE([
  "python tests/docs_valid.py",
  "node tests/spelling.js",
  "node tests/manual_form.js",
  "python tests/sanitization.py",
]));
c.push(TBL(["Check", "Asks"], [
  ["`docs_valid.py`", "Will each document open: a readable ZIP, every part well-formed XML and declared in `[Content_Types].xml`, every relationship target present and every r:id resolving. These are the package rules a reader applies before it will open a file. The documents in 8.6 were refused for not being well-formed.\n\nAnd is its content in it: the code lines the generators ask for (parsed out of them), a full body of text, and no note addressed to a maintainer, such as a generator's to-do or fix-me marker, or the technical manual's placeholder for a suite with no GUARDS entry or no GUARDS_SHORT line. (So a marker of that kind cannot be written into a document even to describe it.)\n\nAnd is each PDF current: a whole PDF with pages, converted from the `.docx` as it stands. The content hash `docs/pdf_sources.json` recorded for it must equal the document's own, or the PDF is STALE."],
  ["`spelling.js`", "American spelling in the generators, the only place a spelling fix survives the next rebuild, and in the page and the server."],
  ["`manual_form.js`", "The manuals' form in the generators: every bold closed, no paragraph opening in capitals unless the screen writes those words so, no date of when a feature went in, a line for each suite in the technical manual's 13.1 and its entry in 13.1.4, every banner in Operations 16.5 found in the page, 6.4's map of its subsections, and the counts, formats and words the manuals state of the program read from the program."],
  ["`sanitization.py`", "No vendor identity in any source file, the generators included, nor in any generated document."],
], [2600, 6760]));
c.push(B("**Count the `written:` lines.** Each generator prints `written: <file> <N> bytes` once its document is on disk, so a full rebuild prints five. A document that was not written is the old one, still valid, and the checks above can all pass on it. For the PDFs, the build prints `written <name>.pdf` for each one converted, `same` for each whose document's content did not change, and `PDFs NOT REBUILT`, with a failed run, when LibreOffice is missing or a conversion fails."));
c.push(B("**Close the documents in Word first.** Windows will not let a file be replaced while a program such as Word holds it open against writing. In a measured run with one document held open that way, its write failed with EBUSY and the run stopped there. The documents still to finish were not written either, and `build_docs.js` still printed “Document set rebuilt (5 documents), but the PDFs were NOT”, naming only the PDFs, while exiting with status 1. Trust the `written:` lines and the exit status, not the summary."));
c.push(B("**Read the text out of the file.** The checks ask whether a document opens and holds its content, never whether the text is right. To confirm a change, read the rebuilt text straight out of the `.docx`: python-docx does it in a line (`docx.Document(path).paragraphs`, each with its `.text`; the tables are under `.tables`, read by their `.rows` and each row's `.cells`). It is a reading aid only, and nothing in the project depends on it."));
c.push(B("**A rebuild rewrites what it builds**, changed or not. Measured on this guide, a rebuild with no change to its text differs from the last build only in `docProps/core.xml`, which carries the time it was built. Compare `word/document.xml` to tell which documents really moved. One that did not need not be committed for a new timestamp."));
c.push(NOTE("PDFs BY LIBREOFFICE, NEVER BY WORD", "The PDFs come from LibreOffice headless alone (`tools/build_pdfs.py`: its own profile folder, a time limit, and the whole process tree ended if it runs over). Never drive Word to open, render or export a document, for a PDF or as a check. Word driven from a script has hung the session driving it, leaving a hidden Word process that only Task Manager could end. The package rules a reader enforces are what `docs_valid.py` checks, and the text reads straight out of the `.docx`."));
c.push(P("**Adding a document:** write `tools/build_<name>.js` against `docx_kit.js` and add it to the list in `build_docs.js`. Add it also to the builders `tests/spelling.js` names in its first check (it reads no other), to `BUILDERS` in `tests/manual_form.js`, and to the document-set tables in the technical manual and the README. Then raise the count in `docs_valid.py`'s first check, which expects five. If the command bar is to open it, add it to `NAMES` in `tools/build_pdfs.py`, to `DOC_FILES` in `asv_console.py` and to the bar's buttons. `docs/` also holds a presentation, `ASV-Console-Programming-by-Conversation.pptx`, which is not part of this set. `node build_deck.js` rebuilds it on its own, and `docs_valid.py` does not read it, though `sanitization.py` does."));
c.push(H2("7.3  The maintainer notes are the authoritative log"));
c.push(P("The maintainer notes are two files. `CLAUDE.md` is a short guide that loads at the start of every session: what the project is, where things stand, how work is done here, and the design notes that last. `HANDOFF_ARCHIVE.md` is the log, the newest first. Each handoff is an entry at its top, carrying the commit, what changed, the hook's run and the open threads, and the guide's \"Where things stand\" is brought up to date with it. Search the log for a topic rather than reading it whole. Two habits earn their keep. Cite code by content rather than line number, because line numbers rot. And record a divergence from the sibling console explicitly, because a future port will otherwise undo it silently."));
c.push(H2("7.4  Write down where a rule's line falls"));
c.push(P("A flag sat open for weeks because the rule it referenced had never had its boundary written down, so nobody could tell what would satisfy it. When a rule generates recurring judgment calls, record the boundary and, where possible, a command that checks it."));

// 8 ---------------------------------------------------------------------------
c.push(H1("8  Case studies"));
c.push(P("These are real defects from this repository. Each is kept because it stands for a whole class of defect."));
c.push(H2("8.1  The setting that a command overwrote"));
c.push(P("**Symptom:** the operator selected a return-home end-of-plan behavior, and the console acted on a loiter. This was confirmed live: the stored mission said one thing and the reported state another."));
c.push(P("**Cause:** one field doing two jobs. It was both the operator's persistent end-of-plan setting and the completion of the run currently in progress. Direct behaviors legitimately station-keep at their own endpoint, so commanding one set the field to “loiter” and thereby overwrote the setting."));
c.push(P("FIX: one field per concept, plus the invariant that no method on the engine writes the setting. That invariant, not the split, is what kills the class. Every future endpoint-holding behavior would otherwise have to remember not to touch a field it has every reason to touch."));
c.push(P("**Lesson:** when the same value is written by both a user action and a system action, it is two values."));
c.push(H2("8.2  The hazard with no size"));
c.push(P("**Symptom:** a planned route ran straight over a charted wreck."));
c.push(P("**Cause:** the chart handling was fine. The wreck was fetched, classified and enforced. But every point keep-out was given a radius of exactly the clearance buffer, so a wrecked ship, a mooring pile and a channel buoy were the same object to the router. At a small buffer, a wreck was a small obstacle. The buffer is a clearance margin, and it was being asked to double as the object's extent. It cannot do both."));
c.push(P("FIX: hazards whose extent the chart does not give carry an intrinsic radius, with the buffer added on top as the margin it always was. A charted sounding over the hazard, tide-corrected, collapses it back to a point. No sounding means unknown, which takes the full berth rather than the benefit of the doubt."));
c.push(P("**Lesson:** both clearance paths had to learn it. Fixing only the exact check would have made the search plan through the hazard and the leg then fail validation: a refusal instead of a detour."));
c.push(H2("8.3  The tide from another coast"));
c.push(P("**Symptom:** a water level from hundreds of kilometers away, displayed exactly as authoritatively as a local one."));
c.push(P("**Cause:** not a fault. The reading was correctly labeled and the position logic did force a refetch, but the tide service polls on its own cadence, so the previous station's value stands in the gap and looks entirely normal."));
c.push(P("FIX: band the reading by distance to the nearest contributing station, and show that graphically. Translucency reads as low confidence at a glance, so the operator never has to inspect a station name on a number that is usually fine. Beyond a threshold the reading is shown but NOT APPLIED to charted depths."));
c.push(P("**Lesson:** the nearest station decides, not the average. Averaging would discredit a good local reading with one distant contributor, and would let two distant stations either side average into a falsely local one."));
c.push(H2("8.4  The readout that was right about itself"));
c.push(P("**Symptom:** an end-of-plan return home worked, but every readout said the run would loiter, right up until the moment the vessel turned for home."));
c.push(P("**Cause:** the field said what the run was uploaded with, which was accurate. What happened next was a separate mechanism the readouts knew nothing about. Each field was accurate about itself and wrong about the vessel."));
c.push(P("FIX: a third value that answers the question being asked (where does this run leave the vessel?), and it is the only one the cards show. It reports the return only when the return can really happen."));
c.push(P("**Lesson, and the more valuable half:** verifying the display found a real behavioral bug. The mechanism was a one-shot guard re-armed on a state edge that a second command issued mid-run never crosses, so that run inherited a spent guard and held at its endpoint indefinitely. It was invisible until a readout started making a promise about it."));
c.push(H2("8.5  The control that was drawn, live, and invisible"));
c.push(P("**Symptom:** an operator reported a control as missing and asked for it to be ported from the sibling console."));
c.push(P("**Cause:** it had already been ported, completely and byte-identically, and it worked: the hit test answered and a drag did the right thing. It was drawn early, and the vessel marker is drawn late and lands exactly where that control sits in the commonest case there is. Measured on the running page, there were zero control-colored pixels when it coincided with the vessel and seventy when it did not."));
c.push(P("FIX: draw it last, with a halo. The real gap in the port was the hint text. The sibling's string names the control and this one's did not, so nothing on screen ever said it existed."));
c.push(P("**Lesson:** a control the operator cannot see is a control they do not have. The diff was clean and the logic was right, but the feature was missing."));

c.push(H2("8.6  The deliverable nobody opened"));
c.push(P("**Symptom:** an operator tried to open the generated Word documents. None of the four would open, and none of them ever had."));
c.push(P("**Cause:** the formatting module's code-block helper returns an array of paragraphs, one per line, while every other helper returns a single object. Every generator wrote `c.push(CODE([...]))`, pushing the array itself as one child. The document serializer emitted it as the literal element `<0/>`. An element name cannot begin with a digit, so the main document part was not well-formed XML, and Word refused the file outright. The array's contents went with it, so every code block in every document was missing. The Quick Start, whose whole job is to tell a new operator which commands to type, did not contain them."));
c.push(P("It shipped that way from the day the first document was generated until an operator tried to read one, eighteen commits and four documents later."));
c.push(P("**Why it survived** is the part worth keeping. Three separate signals all said “fine”:"));
c.push(B("The build printed “written: <name> N bytes” for every document. A file appeared, and its size was plausible."));
c.push(B("The set was rebuilt many times and the process never errored, because a malformed child element is still a perfectly valid ZIP entry."));
c.push(B("A refactor of the shared module was checked by confirming the main document part came out byte-identical before and after, and that was reported as evidence the refactor was safe. It was byte-identical, and it was also identically broken."));
c.push(NOTE("THE LESSON", "A hash proves stability, never correctness. Comparing output against previous output can only tell you that nothing changed. It cannot tell you the output was ever right. Compare against a reader instead: something that has to consume the artifact and is entitled to refuse it."));
c.push(P("FIX: flatten in the writer rather than spreading at each of the six call sites, which repairs them all at once and makes the next list-returning helper safe by construction. Then came a suite that does what nothing did before. It checks that each document is a package a reader will accept, with every part well-formed, every part declared, every relationship target present and every internal reference resolvable."));
c.push(P("A content check sits beside the validity ones, because validity alone is not enough here. Filtering the arrays away instead of flattening them yields four perfectly valid documents with every code block still missing: the same silent loss, now with a clean bill of health. That check compares against the code lines parsed out of the generators, so a block added tomorrow is covered without anyone remembering to list it."));
c.push(P("This was confirmed against real Word at both ends. The committed documents were refused with “Word experienced an error trying to open the file”, and the rebuilt ones open at 15, 14, 8 and 3 pages. The suite is the cheap stand-in, since Word cannot run in a commit hook."));
c.push(H2("8.7  The coverage campaign — auditing by consequence"));
c.push(P("**Symptom:** none, and that is the point. The question that started it was “does anything prove the emergency stop actually stops the vessel?”, and the answer was no. Twenty of the console’s thirty-three API routes had no behavioral test, because every suite before then had been written reactively, the day something broke. A net shaped by history guards the code that has already failed, and the most safety-critical control in the console had never been on that list."));
c.push(P("The campaign covered the remainder in eight suites, picked by consequence (the safety chain first, data plumbing last), each driving one real console through one arc in mission order. Grounding came before every suite: read the handler and its seams, write down what the contract is, and only then write checks. That order found five live defects before a single assertion existed for them, including a stale-telemetry home capture and the whole family of section 6.5."));
c.push(P("The mutation discipline grew four rules along the way, each earned by a run that surprised its author:"));
c.push(B("A mutation of shared code must be caught from both its consumers. Being watched from two suites is the payoff a deduplication has to demonstrate, not assume."));
c.push(B("A predicted survival is only earned when removing the whole layered pair is caught. Predicting one correctly before the run is the discipline working, and a surprise survival is a weak check found."));
c.push(B("A mutation that survives the suite that owns the endpoint and is caught only by a bystander is a weak-check finding, because the guard would not survive the bystander’s refactor."));
c.push(B("Pick the observable only the mechanism under test can produce. An energy gauge that flips on a vessel switch proved a parameter reload, not the respawn the check claimed. The boat coming up at the new vessel’s own spawn point was the observable that could not lie."));
c.push(P("The campaign ended with eight suites, five defects fixed, and no route whose failure mode is unwatched. The stability guarantee it set out to earn is now a property of the commit hook."));

c.push(H2("8.8  The tool that damaged the thing it was testing"));
c.push(P("Mutation testing here is a short script, not a framework. It rewrites a real source file in the working tree, runs a suite against the damage, and puts the original back. That last step is the whole safety of the method, and it is the step that does not always happen. A runner stopped by a timeout, a canceled command or a closed session is killed outright, and a killed process does not run its cleanup."));
c.push(P("Twice that has left the console's main source file altered on disk. Once it was emptied. The other time was far worse: it was left silently mutated, with one branch of a command doing nothing. Everything still parsed, and most checks still passed. It was one commit away from shipping, and what caught it was not a test but an insert count being off by one in a routine diff."));
c.push(P("The lesson is not \"be careful\". A cleanup step that only runs when the process exits normally is not a safeguard, because the case it must cover is the process not exiting normally. The recovery has to be durable and it has to be visible:"));
c.push(B("Write the pristine copy to a sidecar file before the first mutation, and restore from that sidecar on start if one is already there. A killed run then heals itself on the next run instead of persisting unnoticed, and the sidecar's presence at rest is a standing signal that the source is suspect."));
c.push(B("Write each mutation atomically (to a temporary file, then rename over the target), so a process killed mid-write cannot leave a half-written source."));
c.push(B("Run the set as a background job rather than under a foreground timeout, so the thing most likely to kill it is removed."));
c.push(B("After any mutation run, diff the source before trusting a green suite. A restored file and a subtly unrestored one both compile and both look calm."));
c.push(P("Two smaller traps come from the same run and cost as much. A multi-line anchor written with one line ending will not match a file stored with the other. The repository's blob may be LF while the working copy a script opens is CRLF, and every mutation then silently matches nothing. Score a missing anchor as SKIPPED rather than as caught, or a whole run of no-ops reads as a clean sweep. And when a mutation kills the harness instead of failing a check, the fix belongs in the harness, not the report (see 6.7)."));

// 9 ---------------------------------------------------------------------------
c.push(H1("9  Extension recipes"));
c.push(H2("9.1  Add a vessel"));
c.push(B("Copy an existing profile. It must be complete, because validation requires every field. A file that lacks one is left out of the vessel picker, and the console's window says which file and why."));
c.push(B("Fill in hull, propulsion, energy, guidance, planning defaults and spawn."));
c.push(B("Record provenance in the notes: which figures are official, which are derived, which are estimated. A future reader cannot tell them apart otherwise."));
c.push(B("Start on it and confirm the derived values (depth floor, turn radius, buffer floor) are what you expect."));
c.push(H2("9.2  Add a vessel-dependent value"));
c.push(B("Put it in the profile. Never in code."));
c.push(B("Publish it where the profile is applied, so a live switch re-derives it. This is the single most repeated bug in this system."));
c.push(B("If the client needs it, mirror it through the vessel endpoint so both sides agree."));
c.push(B("Add a test that switches vessel and asserts the value moved."));
c.push(H2("9.3  Add a behavior"));
c.push(B("Gate it behind arming and the emergency stop, like every other."));
c.push(B("Route it clear of the keep-out model, and refuse with a named reason where it cannot be."));
c.push(B("Decide what it does at its own end, and make sure it does not write the operator's persistent setting (8.1)."));
c.push(B("Give it a banner that says what it actually did, including any degradation."));
c.push(B("Make sure the mission readout covers it, since the readout is one paradigm for every commanded run."));
c.push(H2("9.4  Add a display element"));
c.push(B("Ask what question it answers, then check that a field really answers it (6.2)."));
c.push(B("Name the state rather than printing a bare value where several states look alike."));
c.push(B("Check the draw order if it is a control. Later layers cover earlier ones."));
c.push(B("Register it wherever the multi-window bridge needs to know about it."));
c.push(B("Confirm it on the running page, by pixels if it is drawn (5.2)."));
c.push(H2("9.5  Port something from the sibling console"));
c.push(B("Port the strings as well as the code, because discoverability lives in them."));
c.push(B("Check draw order and layout independently. The two consoles differ."));
c.push(B("Re-derive anything the sibling hardcodes but this console takes from the vessel profile."));
c.push(B("Record any deliberate divergence in the maintainer notes, or a future port will undo it."));
c.push(B("Verify through the interface, not the diff (6.3)."));

// 10 --------------------------------------------------------------------------
c.push(H1("10  House rules"));
c.push(B("Never hardcode a vessel constant. The vessel file is the single source of truth."));
c.push(B("Keep the console core vendor-neutral. Vessel files may name real vessels; the console may not."));
c.push(B("Never weaken the safety model: arm-gating, emergency stop, link-loss failsafe, and refusal-with-a-reason."));
c.push(B("Every new suite is mutation-verified before it is trusted, and records its mutations in its own header."));
c.push(B("A refusal test is paired with an acceptance test."));
c.push(B("Update the relevant documents in the same change: edit their scripts, rebuild the generated set, and check it (7.2)."));
c.push(B("Cite code by content, not line number."));
c.push(B("Record divergences from the sibling console explicitly."));
c.push(B("Treat a crashed harness as loudly as a failed check."));

write("asv-simulator-development-guide.docx", c);
