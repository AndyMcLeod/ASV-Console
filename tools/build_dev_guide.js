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
c.push(P("Development Guide: how to build, verify and extend this project", { size: 24, color: "2e5f8a" }));
c.push(P("For contributors and maintainers. This guide covers the design constraints, the development loop, testing, verification outside the test suites, recurring defect patterns, documentation, and recipes for extending the system.", { italics: true }));
c.push(SP());

c.push(H1("Contents"));
[
  "1  Codebase structure",
  "2  Ground rules",
  "3  The development loop",
  "4  Testing",
  "5  Verification outside the test suites",
  "6  Recurring defect patterns",
  "7  Documentation: standards, rebuilding and checking",
  "8  Case studies",
  "9  Extension recipes",
  "10  House rules",
].forEach(t => c.push(B(t)));

// 1 ---------------------------------------------------------------------------
c.push(H1("1  Codebase structure"));
c.push(P("Three deliberate constraints apply to the whole codebase. Each has a specific benefit."));
c.push(TBL(["Constraint", "Benefit"], [
  ["Python standard library only on the server", "The server runs anywhere Python runs. There are no dependencies to resolve on a field laptop, no supply chain and no version drift."],
  ["No build step for the client", "There is no bundler, transpile step or install. The page and its modules are served as written. A test harness calls the shipping functions directly instead of a copy."],
  ["Every vessel parameter in a data file", "The console studies behavior across vessel types. Adding a vessel is a data change, and no code contains a hull's numbers."],
], [3000, 6360]));
c.push(P("Because of these constraints, the console is deployed to an operating area by copying a directory. A regression harness can also run browser code in plain Node with no toolchain."));
c.push(NOTE("THE COST", "The client page is large and will keep growing. This is the accepted trade for having no build step and shipping code that can be tested directly. Do not add a bundler to solve a problem of code organization."));
c.push(H2("1.1  The client's modules"));
c.push(P("The page began as one file in one global scope. Its lowest layer is now in `static/js/` as ES modules. The page loads them with `<script type=\"module\">`, and a whitelisted route serves them. The route accepts only a basename from one directory with one extension. It has the same guards as the session-log route, because both turn a URL into a file read."));
c.push(TBL(["Module", "Holds", "Depends on"], [
  ["`geodesy.js`", "Azimuth, distance, ENU, Web Mercator. No DOM and no state. The flat model itself belongs to the shared core, in `core_geodesy.js`.", "core_geodesy"],
  ["`geometry.js`", "Clipping, bounding boxes, segments, point-in-polygon, GeoJSON walkers. A ring's edges are held in a grid (`ringGrid`), so a survey area with thousands of corners clips each line against only the edges near it.", "geodesy, core_geometry"],
  ["`units.js`", "Distance display. The only owner of the km/nm preference.", "nothing"],
  ["`state.js`", "Shared mutable state: the vessel parameter block, the keep-out model and the live chart state.", "nothing"],
  ["`chart.js`", "Chart interpretation: hazard extent, corrected depth, clearance tests and the fairway's identity.", "geodesy, geometry, keepouts, routing, state"],
  ["`passage.js`", "Route planning for the vessel. This module connects the console to the router and the keep-right lane in `routing.js`, and passes in the console's own settings (the channel reach, the rock model).\n\nThe planners built on them are: a route to a point (Go-To, RTH); a whole plan's route, channel first (`channelfirst.js`: a passage beside a charted channel is brought into it and judged on the route that ships); local tracks (`localtracks.js`: a hand-drawn way past one feature, spliced in where it is on her way and clear); watch circles (`watchcircles.js`: each floating buoy is a circle of its charted depth, or a point again where the circle would close water she could use); and the re-gate at the standoff (a mark left on the wrong side costs the reach lane only the stretch nearest that mark, `relay`, instead of the whole lane).\n\n`reachCutWhy` words the message for stretches where the lane was left out. `chartHandWhy` words the message for places where the chart's lane gave way to a buoy, and for any buoy left on its wrong hand.", "routing, chart, hold, state, geodesy, watchcircles"],
  ["`routing.js`", "The router and the stages of the keep-right lane. `channelLaneRoute` runs the stages in order: the buoy-pair lane, the narrow-water lane, the marks, the charted channel, then the buoyed reach between single marks and, where asked, the natural channel between two banks (`buoyedReachLane`), kept only where the route is no worse with it. Every lane reads the marks by role (`aids.js`). A lateral or safe-water mark is never a wall. A safe-water mark is kept to port where a channel is about it.\n\nA passage's model draws each floating buoy as its watch circle (`watchcircles.js`), and the marks stage lays each pass from the circle's edge. When the lane's judge finds a fault, only the stretch nearest it is dropped, and the rest of the lane stays (`noReach`, REACH_DROP_ROUNDS).\n\nThe chart's lanes come first: a Fairway, a Dredged Area, or the corridor about a recommended track or a range (`keepouts.js` `trackChans`, `chartRings`). A buoy in the chart's water is checked for its correct hand on the route that ships, and the chart's lane gives way where the hand is wrong (`chartHand`, `giveWayTo`, CHART_GIVE_WAY_M). There is no DOM and no shared state. The inputs are a path, a keep-out model and options, and the output is a route.", "geometry, keepouts, raster, aids"],
], [1700, 5600, 1500]));
c.push(P("The table does not list the whole directory. Other parts of the page are also in `static/js/`. Each module's header states what it holds and why."));
c.push(P("Two rules follow from how ES modules work. First, import functions by name. A function binding is never reassigned, so moving a function needs no call-site changes. Second, reach shared mutable state through an object and never destructure it. An ES module namespace is sealed, so `import * as S` cannot be written to. `const {x} = V` copies a value, and a later vessel switch changes the original with no warning."));
c.push(P("This layer has no side effects, by design. A suite can require these modules directly and run the shipped function. Older harnesses ran an eval of the source text, which made them fragile. They matched their own comments, went out of date after renames, and could not distinguish a missing helper from a broken one."));

// 2 ---------------------------------------------------------------------------
c.push(H1("2  Ground rules"));
c.push(H2("2.1  The vessel file is the single source of truth"));
c.push(P("Never hardcode a vessel constant. Speeds, turn rate, hull dimensions, energy model, guidance gains, planning defaults and spawn all belong in one file per vessel. The server validates a profile at load and publishes the values. The client mirrors them, so both use the same numbers. The server does not run with placeholder physics. It reports a clear error with the field's path if a field is missing or mistyped, if a required number is outside its range, or if any number in the file is not finite."));
c.push(P("One rate remains in the core, and it covers only what no file measures. `SPEED_RAMP_KN_S` (1.5 kn/s) is used for a stop, and for the slow-down of a hull with no measured `slowdown`. The rate at which she gains speed is the file's `maneuvering.speedup`. Every file declares it, marked `measured: false` until her own logs or a trial supply the measured value."));
c.push(NOTE("STALE DERIVED VALUES", "A value derived from the vessel at import time becomes stale when the operator switches vessel. Re-derive every derived value when the profile is applied. This defect has occurred repeatedly (see 6.1)."));
c.push(H2("2.2  The console core is vendor-neutral"));
c.push(P("The sibling console's identity never appears in code. Refer to it as \"the sibling console\". A modeled vessel's name is data and belongs in its profile. The core may name a profile identifier, because that is a data key and not branding. The rule applies to code only. The maintainer notes name the sibling and its path on purpose, so that a maintainer can find it."));
c.push(H2("2.3  Do not weaken the safety model"));
c.push(P("Four parts of the safety model must be preserved: arm-gating, the emergency-stop path, the link-loss failsafe, and the rule that every refusal states a reason. Any change that makes one of them more permissive must be deliberate and discussed. It must not be a side effect of a convenience change."));
c.push(H2("2.4  Refuse when a capability is not implemented"));
c.push(P("Where a capability is not implemented, the code reports that and refuses. For example, the real-vessel link opens its transport and then declines to actuate, because no wire format is implemented. It never fabricates a frame. Apply the same rule to new work."));

// 3 ---------------------------------------------------------------------------
c.push(H1("3  The development loop"));
c.push(CODE([
  "1.  Read the maintainer notes: where things stand, then the newest handoff.",
  "2.  Reproduce the behavior. If an operator reported it, reproduce that operator's case.",
  "3.  Find the pattern behind the instance (chapter 6).",
  "4.  Fix it structurally where you can, so the fix covers the whole class.",
  "5.  Write the test. Then mutate the code and confirm the test fails.",
  "6.  Verify what the test cannot reach (chapter 5).",
  "7.  Update the docs in the SAME change: edit the generators, rebuild, check (7.2).",
  "8.  Commit. The pre-commit hook runs every suite.",
]));
c.push(H2("3.1  Running it"));
c.push(CODE([
  "python asv_console.py --sim                              # normal",
  "python asv_console.py --sim --browser none --port 8795   # headless, for testing",
]));
c.push(NOTE("USE A SPARE PORT", "Do not restart a console that someone is using. Start a scratch instance on a different port. On Windows, a stale process can hold the port and serve old code. Before you conclude that a change did not work, check what is listening on the port and end it by process id."));
c.push(H2("3.2  The pre-commit hook"));
c.push(P("Every regression suite runs on commit unless everything staged is Markdown or git metadata. Enable the hook once per clone. It is versioned in the repository, so developers do not have to remember the suites. The hook reports every failure in one pass and does not stop at the first."));
c.push(P("**Skip only what no suite reads.** An earlier hook ran only for a list of paths, and the list became out of date. A commit that touched only the vendored current model, a vessel file or the default ports ran no suites."));
c.push(P("A suite that hangs is stopped after `SUITE_LIMIT_S` (600 s; `ASV_SUITE_LIMIT_S` overrides it). It is reported as TIMED OUT and blocks the commit."));
c.push(P("Any suite can be run on its own from the repository root. The hook can also be run without a commit. Sections 13.1.2 and 13.1.3 of the Technical Manual explain the output:"));
c.push(CODE([
  "node tests/clock_hms.js                                    # one suite: ok / FAIL lines, exit 0 or 1",
  "python tests/lib/limit.py 600 python tests/sanitization.py # one suite under the hook's limit: 124 if it ran over",
  "sh .githooks/pre-commit                                    # every suite, as the hook runs them",
]));
c.push(P("Every suite has one line of failure advice in `advice_for`, which names the code to look at. A new suite needs one, and `tests/precommit_hook.py` fails without it. The line is double-quoted shell text, so put a backslash before any backtick, dollar sign or double quote. Without the backslash, sh runs a backticked word as a command when the advice prints. The same suite fails on a bare one."));
c.push(P("A suite that reads a console's output uses `exception_lines` from `tests/lib/server_log.py`. A traceback, socketserver's handler report, and a route answered with a 500 all count as exceptions. A note that only names an error, such as a geocoder that could not be reached, does not."));
c.push(NOTE("TREAT A CRASHED HARNESS AS A FAILED CHECK", "A suite that cannot run protects nothing. A suite that prints success while it runs dead code is worse than no suite, because it gives a reason to stop looking."));

// 4 ---------------------------------------------------------------------------
c.push(H1("4  Testing"));
c.push(H2("4.1  Prove each test by mutation"));
c.push(P("A check that cannot fail has no value. Every suite here has been verified by mutation: break the behavior under test on purpose, run the suite, and confirm that the specific assertions fail. Each suite's header records the results and names which checks fail for which break. A later reader can then see whether a check is effective without repeating the work."));
c.push(P("Mutation has repeatedly found tests that passed for the wrong reason. At least one suite printed \"all checks passed\" while it ran code that nothing called any more."));
c.push(H2("4.2  Pair every refusal with an acceptance"));
c.push(P("When a test asserts that an input is refused, pair it with a case where the same input is accepted under valid conditions. Without the pair, a function that refused everything would pass. That regression is easy to introduce in a system built on keep-outs and gates."));
c.push(H2("4.3  Test that a setting is preserved and that it is used"));
c.push(P("One test proved that a persistent setting survived a command. It caught every mutation except one: a code path that ignored the setting entirely. The test never reached the point of using the setting. Assert both that a value is preserved and that it changes the behavior."));
c.push(H2("4.4  The browser-code harness"));
c.push(P("Client geometry and logic are tested in plain Node, with no server and no dependencies. The harness extracts the functions from the shipping page by brace matching and runs them in synthetic worlds. The tests therefore run the shipping code and not a copy that can drift."));
c.push(H3("4.4.1  Known faults of this harness"));
c.push(P("The harness lists the functions it extracts, so it breaks with no warning when the code under test gains a new dependency. All of these faults have occurred:"));
c.push(B("A grabber that matched `function NAME(` dropped an `async` prefix with no warning. The truncated body happened to be a syntax error, so the failure was visible."));
c.push(B("A stray top-level process exit after an asynchronous section ended the run with success and skipped five checks. Suites now print how many checks ran."));
c.push(B("Nested backticks inside a template expression, and regular-expression literals that contain a quote, desynchronize the extractor. Client code that harnesses read uses plain concatenation."));
c.push(B("A suite inherited from a port pointed at source files that do not exist in this repository. The source a harness names must be the source it reads."));
c.push(H2("4.5  When not to use a unit test"));
c.push(P("Some failures come from the interaction between a command and persisted state. A unit test of either half alone will miss them. For that reason, one suite starts a real console and drives it over the API. Use this method when the bug is \"these two things disagree\". Use a unit test when the bug is \"this function computes the wrong number\"."));
c.push(H3("4.5.1  Keep a test console's state out of the program folder"));
c.push(P("A console keeps the plan, comms settings, port registry, ROC registry and session logs beside the program. The operator may be using their own console while the suites run. Every suite that starts a console therefore passes a temp folder with --state-dir, through tests/lib/console_state.py. A suite never copies the operator's plan to restore it afterwards, because the restore is itself a write and destroys anything the operator saved in the meantime. tests/state_dir.py reads every suite's source and fails if one starts a console without a state folder."));
c.push(H2("4.6  Source-order assertions"));
c.push(P("Two checks in one suite assert the order of calls in the source instead of a computed value. The property under test is canvas draw order, which cannot be observed without a full render harness. This method is acceptable when the alternative is no coverage. It is brittle, so use it only where the regression is an ordering, and state that in the check's own text."));

// 5 ---------------------------------------------------------------------------
c.push(H1("5  Verification outside the test suites"));
c.push(H2("5.1  Drive a live console"));
c.push(P("Start a headless console on a spare port and drive it over the API. Point --state-dir at a temp folder so that nothing is written to the operator's plan or logs. The state endpoint and the event stream report the server's state, and they are the reference for anything the server owns."));
c.push(NOTE("THE CLIENT DOES THE ROUTING", "Route planning, keep-out avoidance and channel handling are all browser code. The raw command API with no route bypasses all of them. A scripted run will cross keep-outs that the interface would have routed around. Rehearse through the interface, or place raw-API waypoints in open water only."));
c.push(H2("5.2  Read the canvas pixels"));
c.push(P("The chart is an animated canvas, so screenshots time out. Read the canvas directly: sample a small box of image data at a known screen point and count the pixels that match the feature's color. This takes one call, needs no screenshot, and is not affected by the animation."));
c.push(P("This method found a control that worked correctly but was not visible, after a byte-identical diff had shown no problem. There are three traps. The vessel marker is drawn late and covers several handles, so place synthetic geometry away from it unless the covering is what you are testing. Put long waits in a sampler that a later call reads back. A hidden browser pane throttles timers heavily, so rely on the outcome and not on the sample density."));
c.push(H2("5.3  Verify against real chart data"));
c.push(P("Check chart-facing changes against the real cached chart for a real operating area as well as synthetic features. For one clearance fix, this gave specific results: how many charted hazards now have a size, which ones remain passable for this vessel's depth floor, and why that is correct."));
c.push(H2("5.4  What static checks cannot catch"));
c.push(P("A clearance check on a planned path does not detect follow overshoot. An idealized arc can pass the check and still be tighter than the vessel can hold. The vessel then overshoots outboard, into the keep-out that the arc was following. Verify path geometry with a live run that samples the vessel's position against the keep-out. A geometry check alone is not enough."));

// 6 ---------------------------------------------------------------------------
c.push(H1("6  Recurring defect patterns"));
c.push(P("Nearly every defect found in this system fits one of the patterns below. Check for them first."));
c.push(H2("6.1  One value used for two purposes"));
c.push(P("A single field does two unrelated jobs, so a write for one purpose destroys the other with no warning. A related case is a value used without its provenance: chart data used without its extent or its distance, or a derived constant used after its source has changed."));
c.push(P("**The fix is structural:** use one field per concept, and add a rule about what may write it. Splitting the field is not enough alone. The rule is what prevents the whole class, for example \"no method on this object writes that value\"."));
c.push(H2("6.2  A readout that is correct for its field but misleading about the vessel"));
c.push(P("The code runs and is correct, but the operator still cannot use it. Identify the question the operator reads the row to answer, then check whether any field answers it. Four mechanics lie behind this:"));
c.push(B("The value answers a different question. One field showed what a run was uploaded with, and no field showed where the run would leave the vessel."));
c.push(B("The display is painted before the flag it reads is cleared, so the success path is the one that never repaints."));
c.push(B("A reset is edge-triggered, but the state machine never crosses the edge that the reset watches for."));
c.push(B("A control is painted before something that covers it. It can be dragged but cannot be seen."));
c.push(H2("6.3  A clean diff does not prove that a port works"));
c.push(P("Features are ported between this console and its sibling in both directions. A ported feature can be byte-identical to its source and still be missing for the operator. The two consoles draw in a different order, or the strings that tell the operator about the feature were not ported with the code."));
c.push(P("\"The code is ported\" and \"the operator can use it\" are different claims. Verify a user-facing port in the interface as well as in the diff."));
c.push(H2("6.4  A check that gives the same result for the bug and the fix"));
c.push(P("This pattern has the highest cost, because the check gives a reason to stop looking. Each of these three was found by breaking the code on purpose and seeing that the check still passed:"));
c.push(B("**Comparing output with itself.** A generated document was verified by confirming that it was byte-identical to the previous build. It was identical, but neither version could be opened. A hash shows that output has not changed. It does not show that the output is correct."));
c.push(B("**Testing a filter with no data.** A check on a range parameter compared two responses from a registry that happened to be empty. The filtered and unfiltered responses were the same bytes. The check passed with the fix reverted."));
c.push(B("**Asserting the field name instead of the value.** A check confirmed that a request carried a field named for kilometers. It also passed when the field held nautical miles. The value was wrong by a factor of 1.852, and the number on screen looked plausible."));
c.push(P("All three checks were written against what the code does. None tested what would be different if the code were wrong. The method in chapter 4 catches all three: break the behavior on purpose, confirm that the specific assertion fails, and record which one. Do not rely on a check until it has been seen to fail."));
c.push(H2("6.5  An unguarded branch before the error handler"));
c.push(P("The command dispatcher wraps its main handler chain in a try/except that turns a refusal into a clean HTTP error. Branches added above that try are not covered. An exception there unwinds the dispatcher, drops the client's connection with no response, and ends the handler thread with a traceback. Three routes shipped this way, and a legal request body could trigger each one. The causes included a numeric cast given \"abc\", and a keyword-unpack given a client dict whose keys collided with the receiving function's own parameter names."));
c.push(P("An earlier defect was similar: a handler answered correctly and then raised. This one is worse for the client, because there is no response, only a closed socket. Client-side assertions that inspect only successful answers cannot detect it."));
c.push(NOTE("THE RULE", "A dispatch branch placed before the error handler must carry its own guards. A suite that drives a real process must read that process's output, because a dropped connection and a server traceback are the only evidence of this defect."));
c.push(H2("6.6  A branch hidden by test settings"));
c.push(P("One of those unguarded branches went undetected by twenty-eight suites that all drive a real console. Every harness disabled session logging to keep the run clean. The branch's first line checks whether logging is enabled, so the code under test never ran. A branch that no suite enables is untested, whatever the number of suites."));
c.push(P("The suite that finally covered it runs the console with logging enabled and removes the files this creates. When a harness disables a subsystem for convenience, list what that setting hides, and make sure at least one suite runs with the subsystem enabled."));

c.push(H2("6.7  A check that cannot report the fault it is meant to find"));
c.push(P("**The structural fix** is a crash guard, applied to every suite (thirty-seven when it was made). Each suite registers an uncaught-exception handler (an excepthook on the Python side) before anything that can throw, including its own imports. If the suite dies, it prints a FAIL line with the exception and its location, and exits non-zero. Another check asserts that every suite still has the guard, so it cannot be removed unnoticed."));
c.push(P("The guard also fixed a weakness in the runner. The suites end with five different summary wordings. A runner that reads the summary text to decide whether a suite finished will be wrong for some of them. It was wrong once: it read a normal failure as a crash and reported the wrong thing about the code under test. With the guard, a suite that dies always prints a FAIL line, so the FAIL lines are enough and the wording does not matter. Prefer a signal that the suite emits over one that the runner has to infer."));
c.push(P("Without the guard, a suite that dies part-way prints no failure line. Anything reading its output, including the mutation runner that scores it, cannot distinguish \"no failures printed\" from \"everything passed\". A check that proves a guard exists must still work when that guard is removed."));
c.push(P("It is easy to fix the wrong symptom. In one mutation, a range guard on the home coordinate was removed, and the suite crashed instead of failing. The obvious repair was to assert that the console still answered afterwards. It did, because a non-finite coordinate serializes without error and the state endpoint returns it. That check passed. The suite then used the value as its Return-to-Home target and died four checks later."));
c.push(P("The property that mattered was \"HOME is still a usable coordinate\", because every remaining check steered to it. \"The console survived\" was the wrong property to test. Name the property that the rest of the suite depends on. Then abort through the normal summary path, so that the result is scored as a failure and not as a crash. When a harness dies, find and fix what ended it, and do not stop at the first plausible symptom."));

// 7 ---------------------------------------------------------------------------
c.push(H1("7  Documentation: standards, rebuilding and checking"));
c.push(H2("7.1  Update documents in the same change"));
c.push(P("When a change alters user-facing behavior, update the relevant documents in the same change. Readers stop trusting documentation that is out of date, and it is then ignored instead of corrected."));
c.push(H2("7.2  Rebuilding and checking the generated documents"));
c.push(P("Every Word document in `docs/` is generated from a build script in `tools/`. The scripts share one formatting module, `tools/docx_kit.js`. Never hand-edit a generated document, because the next rebuild destroys the edit. Edit the script and rebuild. If a document has been hand-edited in a word processor, diff its text against the generated version, add the edits to the script marked as the author's, and rebuild."));
c.push(P("In a script's text, words between backticks are set as code, and words between two asterisks on each side are set in bold. Bold carries across a code span and is never read inside one. A paragraph states its subject in a bold lead-in in sentence case. Do not use capitals unless the screen shows those words in capitals. A manual does not give the date when a feature or a fix was added. `tests/manual_form.js` checks all three rules."));
c.push(TBL(["Generator, in tools/", "Writes, in docs/"], [
  ["`build_quickstart.js`", "`asv-simulator-quick-start.docx`"],
  ["`build_quickstart_page.js`", "`asv-simulator-quick-start-one-page.docx`, the Quick Start on one page. The chart's ? button opens its PDF. It must fit one page (tests/doc_buttons.js 7b)"],
  ["`build_ops_manual.js`", "`asv-simulator-operations-manual.docx`"],
  ["`build_tech_manual.js`", "`asv-simulator-technical-manual.docx`. Its suite table is read from `tests/` during the build, so it changes when a suite does. A new suite needs a line in the script's GUARDS_SHORT table (one sentence, no more than 20 words, for the table in 13.1). It also needs an entry in the GUARDS table, which 13.1.4 prints in full."],
  ["`build_dev_guide.js`", "`asv-simulator-development-guide.docx`, this guide"],
], [2600, 6760]));
c.push(P("The procedure is one command to build and four to check. None of them opens Word. The command bar's buttons open each document's PDF, so the build ends by converting every document whose content changed, using LibreOffice headless. Install LibreOffice once per machine (`winget install --id TheDocumentFoundation.LibreOffice -e` on Windows, or set `ASV_SOFFICE` to its `soffice`). Build from `tools/`:"));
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
c.push(TBL(["Check", "What it checks"], [
  ["`docs_valid.py`", "Each document will open. The file is a readable ZIP. Every part is well-formed XML and declared in `[Content_Types].xml`. Every relationship target is present and every r:id resolves. A reader applies these package rules before it opens a file. The documents in 8.6 were refused because they were not well-formed.\n\nEach document has its content: the code lines the generators ask for (parsed out of them), a full body of text, and no note addressed to a maintainer. Such notes include a generator's to-do or fix-me marker, and the technical manual's placeholder for a suite with no GUARDS entry or no GUARDS_SHORT line. (A marker of that kind therefore cannot be written into a document, even to describe it.)\n\nEach PDF is current: a whole PDF with pages, converted from the present `.docx`. The content hash recorded for it in `docs/pdf_sources.json` must equal the document's own hash. If not, the PDF is STALE."],
  ["`spelling.js`", "American spelling in the generators, the page and the server. A spelling fix survives the next rebuild only if it is made in the generators."],
  ["`manual_form.js`", "The form of the manuals in the generators. Every bold is closed. No paragraph opens in capitals unless the screen shows those words that way. No date is given for when a feature was added. Each suite has a line in 13.1 of the technical manual and an entry in 13.1.4. Every banner in Operations 16.5 is found in the page. The map of subsections in 6.4 is checked. The counts, formats and words that the manuals state about the program are read from the program."],
  ["`sanitization.py`", "No vendor identity in any source file, including the generators, or in any generated document."],
], [2600, 6760]));
c.push(B("**Count the **`written:`** lines.** Each generator prints `written: <file> <N> bytes` once its document is on disk, so a full rebuild prints five. If a document was not written, the old one remains. It is still valid, and the checks above can all pass on it. For the PDFs, the build prints `written <name>.pdf` for each one converted and `same` for each one whose document did not change. It prints `PDFs NOT REBUILT`, with a failed run, when LibreOffice is missing or a conversion fails."));
c.push(B("**Close the documents in Word first.** Windows does not allow a file to be replaced while a program such as Word holds it open against writing. In a measured run with one document held open, its write failed with EBUSY and the run stopped. The remaining documents were not written. `build_docs.js` still printed \"Document set rebuilt (5 documents), but the PDFs were NOT\", which names only the PDFs, and exited with status 1. Rely on the `written:` lines and the exit status, and not on the summary."));
c.push(B("**Read the text out of the file.** The checks confirm that a document opens and holds its content. They do not confirm that the text is right. To confirm a change, read the rebuilt text from the `.docx`. python-docx does this in one line (`docx.Document(path).paragraphs`, each with its `.text`; the tables are under `.tables`, read by their `.rows` and each row's `.cells`). It is a reading aid only, and nothing in the project depends on it."));
c.push(B("**A rebuild rewrites every document it builds**, changed or not. Measured on this guide, a rebuild with no text change differs from the last build only in `docProps/core.xml`, which holds the build time. Compare `word/document.xml` to see which documents changed. Do not commit a document for a new timestamp alone."));
c.push(NOTE("USE LIBREOFFICE FOR PDFs, NEVER WORD", "LibreOffice headless alone makes the PDFs (`tools/build_pdfs.py`: its own profile folder, a time limit, and the whole process tree ended if it runs over). Never drive Word from a script to open, render or export a document, for a PDF or as a check. This has hung the session and left a hidden Word process that only Task Manager could end. `docs_valid.py` checks the package rules that a reader enforces, and the text can be read directly from the `.docx`."));
c.push(P("**Adding a document:** write `tools/build_<name>.js` against `docx_kit.js` and add it to the list in `build_docs.js`. Add it also to the builders that `tests/spelling.js` names in its first check (it reads no others), to `BUILDERS` in `tests/manual_form.js`, and to the document-set tables in the technical manual and the README. Then raise the count in `docs_valid.py`'s first check, which expects five. If the command bar is to open the document, add it to `NAMES` in `tools/build_pdfs.py`, to `DOC_FILES` in `asv_console.py` and to the bar's buttons. `docs/` also holds a presentation, `ASV-Console-Programming-by-Conversation.pptx`, which is not part of this set. `node build_deck.js` rebuilds it separately. `docs_valid.py` does not read it, but `sanitization.py` does."));
c.push(H2("7.3  Maintainer notes"));
c.push(P("The maintainer notes are the authoritative log. They are two files. `CLAUDE.md` is a short guide that loads at the start of every session. It states what the project is, its present status, how work is done, and the long-term design notes. `HANDOFF_ARCHIVE.md` is the log, newest entry first. Each handoff adds an entry at the top with the commit, what changed, the hook's run and the open threads. The \"Where things stand\" section of the guide is updated at the same time. Search the log for a topic instead of reading it whole. Cite code by content and not by line number, because line numbers change. Record any divergence from the sibling console explicitly, or a future port will undo it with no warning."));
c.push(H2("7.4  Record the boundary of each rule"));
c.push(P("One flag stayed open for weeks because the boundary of its rule had never been written down. Nobody could tell what would satisfy it. When a rule keeps needing judgment calls, record its boundary and, where possible, a command that checks it."));

// 8 ---------------------------------------------------------------------------
c.push(H1("8  Case studies"));
c.push(P("These are real defects from this repository. Each one represents a class of defect."));
c.push(H2("8.1  The setting that a command overwrote"));
c.push(P("**Symptom:** the operator selected return-home as the end-of-plan behavior, and the console acted on a loiter. This was confirmed live. The stored mission held one value and the reported state held another."));
c.push(P("**Cause:** one field did two jobs. It held the operator's persistent end-of-plan setting and also the completion of the run in progress. Direct behaviors correctly station-keep at their own endpoint, so commanding one set the field to \"loiter\" and overwrote the setting."));
c.push(P("**Fix:** one field per concept, and a rule that no method on the engine writes the setting. The rule is what prevents the class of defect. Without it, every future behavior that holds at an endpoint would have to avoid writing that field."));
c.push(P("**Lesson:** when a user action and a system action both write the same value, split it into two values."));
c.push(H2("8.2  The hazard with no size"));
c.push(P("**Symptom:** a planned route ran straight over a charted wreck."));
c.push(P("**Cause:** the chart handling was correct. The wreck was fetched, classified and enforced. But every point keep-out had a radius equal to the clearance buffer, so a wrecked ship, a mooring pile and a channel buoy were the same object to the router. With a small buffer, a wreck was a small obstacle. The buffer is a clearance margin and cannot also represent the object's extent."));
c.push(P("**Fix:** hazards whose extent the chart does not give now carry an intrinsic radius, and the buffer is added on top as a margin. A charted sounding over the hazard, corrected for tide, reduces it to a point again. With no sounding, the depth is unknown and the hazard gets the full berth."));
c.push(P("**Lesson:** both clearance paths needed the fix. If only the exact check had changed, the search would have planned through the hazard and the leg would then have failed validation. The result would have been a refusal instead of a detour."));
c.push(H2("8.3  The tide from a distant station"));
c.push(P("**Symptom:** a water level from hundreds of kilometers away was displayed the same way as a local one."));
c.push(P("**Cause:** no component had failed. The reading was correctly labeled, and the position logic did force a refetch. But the tide service polls on its own schedule, so the previous station's value remains until the next poll and looks normal."));
c.push(P("**Fix:** the reading is banded by distance to the nearest contributing station, and the band is shown graphically. Translucency indicates low confidence, so the operator does not have to check a station name on a number that is usually correct. Beyond a threshold, the reading is shown but NOT APPLIED to charted depths."));
c.push(P("**Lesson:** use the distance to the nearest station and not the average. With an average, one distant contributor would discredit a good local reading. Two distant stations on either side could also average to a position that appears local."));
c.push(H2("8.4  The readout that was correct but misleading"));
c.push(P("**Symptom:** an end-of-plan return home worked, but every readout showed that the run would loiter until the vessel turned for home."));
c.push(P("**Cause:** the field showed what the run was uploaded with, which was accurate. A separate mechanism controlled what happened next, and the readouts did not include it."));
c.push(P("**Fix:** a third value now answers the operator's question: where does this run leave the vessel? It is the only one the cards show. It reports the return only when the return can be carried out."));
c.push(P("**Lesson:** verifying the display also found a behavior bug, which was the more useful result. The return mechanism was a one-shot guard, re-armed on a state edge. A second command issued mid-run never crosses that edge. That run therefore inherited a spent guard and held at its endpoint indefinitely. The bug was not visible until a readout stated where the run would end."));
c.push(H2("8.5  The working control that could not be seen"));
c.push(P("**Symptom:** an operator reported a control as missing and asked for it to be ported from the sibling console."));
c.push(P("**Cause:** the control had already been ported, byte-identically, and it worked. The hit test answered and a drag had the correct effect. But it was drawn early, and the vessel marker is drawn late and covers that position in the most common case. On the running page, there were zero control-colored pixels when the control coincided with the vessel and seventy when it did not."));
c.push(P("**Fix:** draw the control last, with a halo. The port was also missing the hint text. The sibling's string names the control and this one's did not, so nothing on screen told the operator that it existed."));
c.push(P("**Lesson:** a control that the operator cannot see is missing for practical purposes, even when the diff is clean and the logic is correct."));

c.push(H2("8.6  The documents that could not be opened"));
c.push(P("**Symptom:** an operator tried to open the generated Word documents. None of the four would open, and none of them ever had."));
c.push(P("**Cause:** the formatting module's code-block helper returns an array of paragraphs, one per line. Every other helper returns a single object. Every generator wrote `c.push(CODE([...]))`, which pushed the array itself as one child. The document serializer emitted it as the literal element `<0/>`. An element name cannot begin with a digit, so the main document part was not well-formed XML and Word refused the file. The array's contents were also lost, so every code block in every document was missing. This included the commands in the Quick Start that a new operator has to type."));
c.push(P("The defect was present from the day the first document was generated. It was found eighteen commits and four documents later, when an operator tried to read one."));
c.push(P("**Why it was not found sooner:** three separate signals indicated that the documents were correct."));
c.push(B("The build printed \"written: <name> N bytes\" for every document. A file appeared, and its size was plausible."));
c.push(B("The set was rebuilt many times with no error, because a malformed child element is still a valid ZIP entry."));
c.push(B("A refactor of the shared module was checked by confirming that the main document part was byte-identical before and after. This was reported as evidence that the refactor was safe. Both versions had the same defect."));
c.push(NOTE("THE LESSON", "A hash shows that output has not changed. It does not show that the output was ever correct. Test the output with a reader, which has to consume the file and can refuse it."));
c.push(P("**Fix:** the array is flattened in the writer and not at each of the six call sites. This repairs all six at once and covers the next helper that returns a list. A new suite then checks that a reader will accept each document: every part well-formed, every part declared, every relationship target present, and every internal reference resolvable."));
c.push(P("The suite also checks content, because validity alone is not enough. Filtering the arrays out instead of flattening them gives four valid documents with every code block still missing. The content check compares against the code lines parsed out of the generators, so a block added later is covered automatically."));
c.push(P("The fix was confirmed in Word before and after. The committed documents were refused with \"Word experienced an error trying to open the file\". The rebuilt ones open at 15, 14, 8 and 3 pages. The suite replaces that test in the commit hook, where Word cannot run."));
c.push(H2("8.7  The coverage campaign: auditing by consequence"));
c.push(P("**Symptom:** none. The campaign started from a question: does anything prove that the emergency stop actually stops the vessel? The answer was no. Twenty of the console's thirty-three API routes had no behavioral test. Every earlier suite had been written in response to a failure, so the suites covered only code that had already failed. The most safety-critical control in the console was not among it."));
c.push(P("The campaign covered the remaining routes in eight suites. They were ordered by consequence, with the safety chain first and data plumbing last. Each suite drives one real console through one sequence in mission order. Before each suite was written, the handler and its interfaces were read and the contract was written down. This step found five live defects before any assertion existed for them, including a stale-telemetry home capture and all of the defects in section 6.5."));
c.push(P("The campaign added four rules to the mutation method. Each came from a run with an unexpected result:"));
c.push(B("A mutation of shared code must be caught from both of its consumers. A deduplication has to demonstrate that two suites now watch the shared code."));
c.push(B("A predicted survival counts only when removing the whole layered pair is caught. A correct prediction before the run shows that the method is working. An unexpected survival means a weak check has been found."));
c.push(B("If a mutation survives the suite that owns the endpoint and is caught only by an unrelated suite, record a weak check. A refactor of the unrelated suite would remove the protection."));
c.push(B("Choose an observable that only the mechanism under test can produce. In one check, an energy gauge that changed on a vessel switch proved a parameter reload. It did not prove the respawn that the check claimed. The correct observable was the boat's position at the new vessel's own spawn point."));
c.push(P("The campaign ended with eight suites and five defects fixed. Every route's failure mode is now watched by a suite that runs in the commit hook."));

c.push(H2("8.8  The mutation tool that altered the source"));
c.push(P("Mutation testing here uses a short script and no framework. The script rewrites a real source file in the working tree, runs a suite against the altered file, and restores the original. The method is safe only if the restore happens, and it does not always happen. A timeout, a canceled command or a closed session kills the runner, and a killed process does not run its cleanup."));
c.push(P("This has left the console's main source file altered on disk twice. Once the file was emptied. The other case was more serious: one mutation remained in the file, and one branch of a command did nothing. Everything still parsed, and most checks still passed. The altered file was one commit away from shipping. No test caught it. It was found because an insert count was off by one in a routine diff."));
c.push(P("A cleanup step that runs only when the process exits normally is not a safeguard, because the case it must cover is an abnormal exit. The recovery has to be durable and visible:"));
c.push(B("Write the original to a sidecar file before the first mutation. On start, restore from the sidecar if one exists. The next run then repairs the source after a killed run. If a sidecar is present when nothing is running, treat the source as suspect."));
c.push(B("Write each mutation atomically (to a temporary file, then rename it over the target), so a process killed mid-write cannot leave a half-written source."));
c.push(B("Run the set as a background job instead of under a foreground timeout. The timeout is the most likely cause of a killed run."));
c.push(B("After any mutation run, diff the source before you rely on a passing suite. A restored file and a partly restored one both compile."));
c.push(P("The same run showed two smaller traps, which cost as much. First, a multi-line anchor written with one line ending does not match a file stored with the other. The repository's blob may be LF while the working copy that a script opens is CRLF, and every mutation then matches nothing, with no warning. Score a missing anchor as SKIPPED and not as caught, or a run that changed nothing will appear to pass completely. Second, when a mutation kills the harness instead of failing a check, fix the harness and not the report (see 6.7)."));

// 9 ---------------------------------------------------------------------------
c.push(H1("9  Extension recipes"));
c.push(H2("9.1  Add a vessel"));
c.push(B("Copy an existing profile. It must be complete, because validation requires every field. If a file lacks a field, it is left out of the vessel picker, and the console's window shows which file and why."));
c.push(B("Fill in hull, propulsion, energy, guidance, planning defaults and spawn."));
c.push(B("Record provenance in the notes: which figures are official, which are derived and which are estimated. A later reader cannot distinguish them otherwise."));
c.push(B("Start the console on the new vessel and confirm that the derived values (depth floor, turn radius, buffer floor) are what you expect."));
c.push(H2("9.2  Add a vessel-dependent value"));
c.push(B("Put it in the profile, never in code."));
c.push(B("Publish it where the profile is applied, so that a live switch re-derives it. Missing this step is the most repeated bug in this system."));
c.push(B("If the client needs the value, mirror it through the vessel endpoint so that both sides agree."));
c.push(B("Add a test that switches vessel and asserts that the value changed."));
c.push(H2("9.3  Add a behavior"));
c.push(B("Gate it behind arming and the emergency stop, like every other behavior."));
c.push(B("Route it clear of the keep-out model. Where it cannot be routed clear, refuse and name the reason."));
c.push(B("Define what it does at its own endpoint, and make sure it does not write the operator's persistent setting (8.1)."));
c.push(B("Give it a banner that reports what it did, including any degradation."));
c.push(B("Make sure the mission readout covers it. The same readout is used for every commanded run."));
c.push(H2("9.4  Add a display element"));
c.push(B("Identify the question it answers, then check that a field answers it (6.2)."));
c.push(B("Name the state instead of printing a bare value where several states look alike."));
c.push(B("If it is a control, check the draw order. Later layers cover earlier ones."));
c.push(B("Register it wherever the multi-window bridge needs it."));
c.push(B("Confirm it on the running page, by pixels if it is drawn (5.2)."));
c.push(H2("9.5  Port something from the sibling console"));
c.push(B("Port the strings as well as the code, because they tell the operator that the feature exists."));
c.push(B("Check draw order and layout separately. The two consoles differ."));
c.push(B("Re-derive anything that the sibling hardcodes but this console takes from the vessel profile."));
c.push(B("Record any deliberate divergence in the maintainer notes, or a future port will undo it."));
c.push(B("Verify through the interface as well as the diff (6.3)."));

// 10 --------------------------------------------------------------------------
c.push(H1("10  House rules"));
c.push(B("Never hardcode a vessel constant. The vessel file is the single source of truth."));
c.push(B("Keep the console core vendor-neutral. Vessel files may name real vessels, but the console may not."));
c.push(B("Never weaken the safety model: arm-gating, emergency stop, link-loss failsafe, and refusal with a stated reason."));
c.push(B("Verify every new suite by mutation before you rely on it, and record its mutations in its own header."));
c.push(B("Pair every refusal test with an acceptance test."));
c.push(B("Update the relevant documents in the same change: edit their scripts, rebuild the generated set, and check it (7.2)."));
c.push(B("Cite code by content and not by line number."));
c.push(B("Record divergences from the sibling console explicitly."));
c.push(B("Treat a crashed harness as a failed check."));

write("asv-simulator-development-guide.docx", c);
