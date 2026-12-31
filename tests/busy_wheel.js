// tests/busy_wheel.js - the busy wheel: one sign that the console has work in hand, and that it is still turning.
//
// The operator, 2026-12-31: "I need the GUI to display a rotating wheel to let the user know the application is still
// calculating or working on the last user click/request/etc."
//
// The wheel is #busyWheel: a ring that turns and a few words for the work, under the left end of the top bar in the
// chart window and top center in the controls window. It is up while any of the page's own work is in hand (the flags
// the page already keeps, busyFlags), while a press is being carried out, and while one of the functions the page
// counts is running (busyCall). It is down while a question waits for the operator.
//
// DRIVEN: static/js/busy.js directly; then the page's own busyFlags, busyCall, busyAsking, busyControl, busyPressed,
// busyReleased, busyAsk, busyTell, busyBus, busyDraw, busyTick and busyStart in a world of their own. What the world
// stands in for is what those functions only read or call: the page's flags, the wheel's three elements, the top bar,
// the question's overlay, the bridge's channel, the clock and the timers.
//
//   1-1d    the work in hand: its names, their order, and their words; the wheel's own numbers
//   2       what a pressed control is called
//   3-3g    the wheel stepped on: up, never seen, held, a question, a press alone
//   4       what it says, and its count
//   5-7     a press in the chart window, a press in the controls window, and the chart window's word there
//   8-8c    the page: the stylesheet's rules (what makes the browser turn it), and its one element
//   9-9d    the page: its flags read (busyFlags), one at a time
//   10-10c  the page: a function counted from its call to its end (busyCall), and which are
//   11-12   the page: a question on the screen, and what counts as a control
//   13-13d  the chart window: the wheel written, and the controls window told
//   14-14c  the chart window: a press
//   15-15e  the controls window: the chart window's word, a press there, and how often it asks
//   16-16b  both windows: what is watched, a key typed in a field, and that the page starts it
//   17      every flag the page keeps is either read for the wheel or left out by name
//   19-19e  the playback page: the same wheel, up from the call of a read to its end (busyWhile)
//   18      the words, one exact list
// ASV_APP points this at a SIDECAR copy of the tree for a mutation run, ASV_HTML at a sidecar of the page alone, and
// ASV_PLAYBACK at a sidecar of the playback page.
//
// WHAT THIS CANNOT SEE: that the browser goes on turning the wheel while the page's own thread is held. That is the
// browser's doing (it runs an animation of `transform` or `opacity` off the page's thread), and check 8 holds the page
// to the rules that let it. It was watched once in a real browser when the wheel was built: a handler held the chart
// page's thread for five seconds, and in the frames the browser made meanwhile the wheel changed in every one and
// nothing else on the page changed at all.
//
// NOTE: the page's script is <script type="module">, which runs STRICT; the page functions are evaluated strict here.
"use strict";

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 4).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);
let __finished = false;
process.on("beforeExit", () => {
  if (__finished) return;
  console.log("  FAIL 0. the suite stopped before finishing - something waited on an answer it was never given");
  console.log("\n1 CHECK(S) FAILED (stopped before finishing)");
  process.exitCode = 1;
});

const fs = require("fs");
const path = require("path");
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const ASV_HTML = process.env.ASV_HTML || path.join(APP, "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const ASV_PLAYBACK = process.env.ASV_PLAYBACK || path.join(APP, "static", "playback.html");
const P = fs.readFileSync(ASV_PLAYBACK, "utf8").split("\r\n").join("\n");
const M = require(path.join(APP, "static", "js", "busy.js"));

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? cond() : cond);
        note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + String(note).slice(0, 900) + "]" : ""));
  if (!ok) fails++;
}
const GRABBED = new Map();
function grab(name, page) {
  const S = page || H, key = (S === H ? "page:" : "playback:") + name;
  if (!GRABBED.has(key)) GRABBED.set(key, grabNow(name, S));
  return GRABBED.get(key);
}
function grabNow(name, S) {
  const start = S.search(new RegExp("(async )?function " + name + "\\("));
  if (start < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  let k = S.indexOf("{", S.indexOf(")", start)), depth = 0;
  for (;;) { const c = S[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return S.slice(start, k + 1);
}
const J = JSON.stringify;
const B = M.BUSY;

// ── the module ────────────────────────────────────────────────────────────────────────────────────────────────────
const NAMES = M.BUSY_JOBS.map((j) => j[0]);
check("1. THE WORK IN HAND is the names whose flag is up, in the module's own order whatever order they were handed in; "
      + "a name the wheel does not know is left out, and nothing handed in is nothing in hand",
      () => J(M.busyJobs({ cmd: true, chart: true, upload: true })) === J(["upload", "chart", "cmd"])
         && J(M.busyJobs({ chart: 1, upload: 0, route: "", punch: null, tide: {} })) === J(["tide", "chart"])
         && J(M.busyJobs({ unknown: true, chart: true })) === J(["chart"])
         && J(M.busyJobs({})) === "[]" && J(M.busyJobs(null)) === "[]" && J(M.busyJobs(undefined)) === "[]"
         && J(M.busyJobs(Object.fromEntries(NAMES.map((n) => [n, true])))) === J(NAMES),
      () => J(M.busyJobs({ cmd: true, chart: true, upload: true })));
// What the operator asked for is named before the steps the console takes to do it: each pair is [asked, step].
const BEFORE = [["upload", "route"], ["upload", "ink"], ["upload", "chart"], ["upload", "cmd"], ["start", "sail"], ["start", "cmd"],
  ["run", "route"], ["goto", "passage"], ["goto", "route"], ["goto", "chart"], ["rth", "passage"], ["rth", "sail"], ["rth", "route"],
  ["transit", "route"], ["sethome", "chart"], ["sethome", "cmd"], ["spawn", "chart"], ["vessel", "chart"], ["port", "chart"],
  ["tileplan", "punch"], ["tileplan", "chart"], ["tiles", "cmd"], ["passage", "corridor"], ["passage", "route"], ["sail", "weather"],
  ["punch", "tide"], ["punch", "route"], ["punch", "chart"], ["direction", "chart"], ["spacing", "chart"], ["route", "cmd"],
  ["ink", "cmd"], ["chart", "cmd"]];
check("1b. WHAT THE OPERATOR ASKED FOR IS NAMED BEFORE THE STEPS INSIDE IT: an Upload reads as an upload through its chart "
      + "reads, its route search and its post, a way home as a way home through its passage, and the wait for the "
      + "console's answer is named last of all",
      () => BEFORE.every(([asked, step]) => M.busyJobs({ [asked]: true, [step]: true })[0] === asked)
         && NAMES[NAMES.length - 1] === "cmd" && new Set(NAMES).size === NAMES.length,
      () => BEFORE.filter(([asked, step]) => M.busyJobs({ [asked]: true, [step]: true })[0] !== asked).map((p) => p.join(">")).join(" ") || NAMES.join(","));
check("1c. each name has words of its own, and a name the wheel does not know has none",
      () => NAMES.every((n) => typeof M.busyWords(n) === "string" && M.busyWords(n).length > 5)
         && new Set(NAMES.map(M.busyWords)).size === NAMES.length
         && M.busyWords("chart") === "reading the chart" && M.busyWords("nothing") === "" && M.busyWords(undefined) === "");
check("1d. THE WHEEL'S OWN NUMBERS, one exact list: unseen for 0.4 s, held 0.6 s after work that was seen, a count from "
      + "3 s, a press over in 2 s, the controls window's minute without a word, its 3 s for a chart window that is "
      + "there, its question every 0.3 s and every second, and a label of 28 characters at most",
      () => J(B) === J({ SHOW_MS: 400, HOLD_MS: 600, COUNT_FROM_S: 3, PRESS_MAX_MS: 2000, ARM_MAX_MS: 60000, LIVE_MS: 3000,
                         ASK_MS: 300, IDLE_ASK_MS: 1000, LABEL_MAX: 28 }),
      () => J(B));

check("2. WHAT A PRESSED CONTROL IS CALLED: its own words on one line, without a symbol it leads or ends with; nothing for "
      + "a symbol alone, a number alone, one letter, or more words than a label holds",
      () => M.busyLabel("PUNCH OUT") === "PUNCH OUT" && M.busyLabel("  Punch\n    Out  ") === "Punch Out"
         && M.busyLabel("\u21c4 Cards here") === "Cards here" && M.busyLabel("\u25b6 Playback") === "Playback"
         && M.busyLabel("Read chart\u2026") === "Read chart" && M.busyLabel("Speed (7 kn)") === "Speed (7 kn)"
         && M.busyLabel("OK") === "OK" && M.busyLabel("\u25b2") === "" && M.busyLabel("\u00d7") === "" && M.busyLabel("7") === ""
         && M.busyLabel("A") === "" && M.busyLabel("") === "" && M.busyLabel(null) === "" && M.busyLabel(undefined) === ""
         && M.busyLabel("x".repeat(B.LABEL_MAX)) === "x".repeat(B.LABEL_MAX) && M.busyLabel("x".repeat(B.LABEL_MAX + 1)) === "",
      () => J([M.busyLabel("\u21c4 Cards here"), M.busyLabel("Read chart\u2026"), M.busyLabel("x".repeat(B.LABEL_MAX + 1))]));

// The wheel stepped through a list of [ms, {jobs, press, asking}]: its answer after each.
const run = (steps) => { let st = { on: false }; return steps.map(([at, now]) => (st = M.busyStep(st, now, at))); };
const idle = { jobs: [], press: null }, chart = { jobs: ["chart"], press: null };
check("3. THE WHEEL IS UP WHILE WORK IS IN HAND: down with nothing, up from the moment work begins with that moment kept "
      + "for its count, and the words are the first of the work in hand",
      () => { const s = run([[1000, idle], [1200, chart], [5000, { jobs: ["upload", "chart"], press: null }]]);
              return s[0].on === false && s[0].what === "" && s[1].on === true && s[1].since === 1200 && s[1].what === "reading the chart"
                  && s[2].on === true && s[2].since === 1200 && s[2].what === "uploading the plan" && s[2].idleAt === null
                  && M.busyStep(undefined, idle, 5).on === false && M.busyStep(null, chart, 7).since === 7; },
      () => J(run([[1000, idle], [1200, chart], [5000, { jobs: ["upload", "chart"], press: null }]])));
check("3b. A PRESS IS WORK IN HAND, named by its label only while no work has a name of its own; a press with no name "
      + "still turns the wheel",
      () => { const s = run([[0, { jobs: [], press: "Tile" }], [100, { jobs: ["tiles"], press: "Tile" }], [200, { jobs: [], press: "" }]]);
              return s[0].on && s[0].what === "Tile" && s[0].since === 0 && s[1].what === "cutting the tiles" && s[1].since === 0
                  && s[2].on && s[2].what === "" && s[2].since === 0; });
check("3c. A WHEEL THAT WAS NEVER SEEN GOES DOWN THE MOMENT ITS WORK ENDS: work shorter than the wait before it shows "
      + "(the press that starts nothing, the command answered at once) holds nothing up",
      () => { const quick = run([[0, chart], [B.SHOW_MS - 1, idle]]), seen = run([[0, chart], [B.SHOW_MS, idle]]);
              return quick[1].on === false && quick[1].since === null && quick[1].what === ""
                  && seen[1].on === true && seen[1].idleAt === B.SHOW_MS; },
      () => J([run([[0, chart], [B.SHOW_MS - 1, idle]])[1], run([[0, chart], [B.SHOW_MS, idle]])[1]]));
check("3d. A WHEEL THAT WAS SEEN IS HELD after its work ends, with its words, and goes down when the hold is over: "
      + "measured from when the work ended, not from each pass",
      () => { const s = run([[0, chart], [2000, idle], [2000 + B.HOLD_MS - 1, idle], [2000 + B.HOLD_MS, idle], [9000, idle]]);
              return s[1].on && s[1].idleAt === 2000 && s[1].what === "reading the chart" && s[1].since === 0
                  && s[2].on && s[2].idleAt === 2000 && s[3].on === false && s[3].since === null && s[4].on === false; },
      () => J(run([[0, chart], [2000, idle], [2000 + B.HOLD_MS - 1, idle], [2000 + B.HOLD_MS, idle]])));
check("3e. WORK THAT BEGINS INSIDE THE HOLD CARRIES ON THE SAME COUNT, so one job after another does not blink the wheel; "
      + "work that begins after it starts a count of its own",
      () => { const on = run([[0, chart], [2000, idle], [2300, { jobs: ["route"], press: null }]]),
                    after = run([[0, chart], [2000, idle], [2000 + B.HOLD_MS, idle], [4000, { jobs: ["route"], press: null }]]);
              return on[2].on && on[2].since === 0 && on[2].idleAt === null && on[2].what === "planning the route"
                  && after[3].on && after[3].since === 4000; });
check("3f. A QUESTION TO THE OPERATOR TAKES THE WHEEL DOWN whatever is in hand behind it, at once and with no hold; when "
      + "it is answered the wheel counts afresh",
      () => { const s = run([[0, chart], [5000, { jobs: ["chart"], press: "Start", asking: true }], [5100, { jobs: [], press: null, asking: true }],
                             [8000, chart]]);
              return s[0].on && s[1].on === false && s[1].since === null && s[1].what === "" && s[2].on === false
                  && s[3].on && s[3].since === 8000; });
check("3g. A PRESS ALONE IS NEVER HELD: where no work with a name was in hand while the wheel was up, it goes down at the "
      + "release, however long the button was held down. A press that named work followed is held as that work is, "
      + "whether the work ended before the release or after it",
      () => { const held = { jobs: [], press: "Arm" }, tiles = { jobs: ["tiles"], press: "Tile" };
              const alone = run([[0, held], [1500, held], [1501, idle]]);
              const workFirst = run([[0, { jobs: [], press: "Tile" }], [100, tiles], [900, { jobs: [], press: "Tile" }], [1000, idle], [1000 + B.HOLD_MS, idle]]);
              const pressFirst = run([[0, { jobs: [], press: "Tile" }], [100, { jobs: ["tiles"], press: null }], [900, idle]]);
              return alone[1].on && alone[1].named === false && alone[2].on === false
                  && workFirst[2].on && workFirst[2].what === "Tile" && workFirst[3].on && workFirst[3].idleAt === 1000 && workFirst[4].on === false
                  && pressFirst[1].named === true && pressFirst[2].on && pressFirst[2].what === "cutting the tiles" && pressFirst[2].idleAt === 900; },
      () => J(run([[0, { jobs: [], press: "Arm" }], [1500, { jobs: [], press: "Arm" }], [1501, idle]])));

check("4. WHAT IT SAYS: \"Working\" and what the work is, and from three seconds a count of the seconds it has run; "
      + "nothing for a wheel that is down",
      () => { const up = { on: true, since: 1000, what: "reading the chart" }, bare = { on: true, since: 1000, what: "" };
              return J(M.busySay(up, 1000)) === J({ words: "Working: reading the chart", seconds: "" })
                  && M.busySay(up, 1000 + B.COUNT_FROM_S * 1000 - 1).seconds === "" && M.busySay(up, 1000 + B.COUNT_FROM_S * 1000).seconds === "3 s"
                  && M.busySay(up, 62999).seconds === "61 s" && M.busySay(up, 500).seconds === ""
                  && J(M.busySay(bare, 9000)) === J({ words: "Working", seconds: "8 s" })
                  && J(M.busySay({ on: false }, 9000)) === J({ words: "", seconds: "" }) && J(M.busySay(null, 9000)) === J({ words: "", seconds: "" }); },
      () => J(M.busySay({ on: true, since: 1000, what: "reading the chart" }, 13500)));

check("5. A PRESS IN THE CHART WINDOW whose release never came is over after two seconds, and stands until then",
      () => { const p = { label: "Tile", at: 1000 };
              return M.busyPressKeep(p, 1000) === p && M.busyPressKeep(p, 1000 + B.PRESS_MAX_MS) === p
                  && M.busyPressKeep(p, 1001 + B.PRESS_MAX_MS) === null && M.busyPressKeep(null, 5) === null; });
check("6. A PRESS IN THE CONTROLS WINDOW: a chart window heard in the last three seconds is there to carry it out. Until "
      + "its release it stands as one in the chart window does; after it, only with a chart window there, and then for "
      + "as long as that window may be at work without a word",
      () => { const live = M.busyArmNew("Tile", 4000, 4000 + B.LIVE_MS), none = M.busyArmNew("Tile", 0, 4000 + B.LIVE_MS + 1);
              const sent = (a, at) => Object.assign({}, a, { sent: at });
              return J(live) === J({ label: "Tile", at: 4000 + B.LIVE_MS, sent: 0, live: true }) && none.live === false && none.sent === 0
                  && M.busyArmKeep(live, live.at + B.PRESS_MAX_MS) === live && M.busyArmKeep(live, live.at + B.PRESS_MAX_MS + 1) === null
                  && M.busyArmKeep(none, none.at + 10) === none
                  && J(M.busyArmKeep(sent(live, 9), live.at + B.ARM_MAX_MS)) === J(sent(live, 9))
                  && M.busyArmKeep(sent(live, 9), live.at + B.ARM_MAX_MS + 1) === null
                  && M.busyArmKeep(sent(none, 9), none.at + 10) === null && M.busyArmKeep(null, 5) === null; },
      () => J([M.busyArmNew("Tile", 4000, 4000 + B.LIVE_MS), M.busyArmNew("Tile", 0, 4000 + B.LIVE_MS + 1)]));
check("7. THE CHART WINDOW'S WORD, in the controls window: the work it named, in the module's order and without a name "
      + "this build does not know; nothing once the word is a minute old, and nothing for a word that is no list",
      () => J(M.busyHeard({ jobs: ["cmd", "later-build", "upload"], at: 1000 }, 1000 + B.ARM_MAX_MS)) === J(["upload", "cmd"])
         && J(M.busyHeard({ jobs: ["chart"], at: 1000 }, 1001 + B.ARM_MAX_MS)) === "[]"
         && J(M.busyHeard({ jobs: "chart", at: 1000 }, 1000)) === "[]" && J(M.busyHeard(null, 1000)) === "[]"
         && J(M.busyHeard({ jobs: [], at: 0 }, 0)) === "[]",
      () => J(M.busyHeard({ jobs: ["cmd", "later-build", "upload"], at: 1000 }, 2000)));

// ── the page: its rules and its element ───────────────────────────────────────────────────────────────────────────
const styleOf = (page) => page.slice(page.indexOf("<style>"), page.indexOf("</style>")).replace(/\/\*[\s\S]*?\*\//g, "");
const STYLE = styleOf(H), PSTYLE = styleOf(P);
const ruleOf = (sel, style) => { const S = style || STYLE, at = S.indexOf("\n  " + sel + "{"); return at < 0 ? "" : S.slice(at, S.indexOf("}", at) + 1); };
const frames = (name, style) => ((style || STYLE).match(new RegExp("@keyframes " + name + "\\{((?:[^{}]*\\{[^{}]*\\})*)\\}")) || [])[1] || "";
const propsOf = (text) => [...text.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
const zOf = (rule) => +((rule.match(/[;{]z-index:(\d+)/) || [])[1]);
const WHEEL = ruleOf(".busywheel"), WHEEL_ON = ruleOf(".busywheel.on"), RING = ruleOf(".busywheel i");
const delayMs = Math.round(1000 * +((WHEEL_ON.match(/animation:busyIn [\d.]+s linear ([\d.]+)s both/) || [])[1]));
check("8. THE BROWSER TURNS THE WHEEL, NOT THE PAGE: its two animations move `transform` and `opacity` alone, which the "
      + "browser runs off the page's thread, so the wheel still turns while that thread is held by the work; and the "
      + "wait before it is seen is the stylesheet's own, the same 0.4 s the page counts by",
      () => J(propsOf(frames("busySpin"))) === J(["transform"]) && J(propsOf(frames("busyIn"))) === J(["opacity", "opacity"])
         && /[;{]\s*animation:busySpin \.9s linear infinite;/.test(RING) && /[;{]\s*will-change:transform;/.test(RING)
         && delayMs === B.SHOW_MS && /[;{]display:flex;/.test(WHEEL_ON)
         && !/transition/.test(WHEEL + WHEEL_ON + RING),
      () => J({ spin: propsOf(frames("busySpin")), in: propsOf(frames("busyIn")), delay_ms: delayMs, show_ms: B.SHOW_MS }));
const POPOUT_Z = ["lineTablePanel", "tilesPanel", "aisTablePanel", "chartPanel", "askCard"]
  .map((id) => +((H.match(new RegExp('<div id="' + id + '" style="[^"]*z-index:(\\d+)')) || [])[1]));
const STACK_TOP = +((H.match(/UICARD_FRONT_Z = (\d+);/) || [])[1])
  + (((H.match(/const UI_CARD_TITLES = \{([\s\S]*?)\};/) || [])[1] || "").match(/"#\w+":/g) || []).length - 1;
check("8b. IT IS DOWN UNTIL PUT UP, IT TAKES NO CLICK, AND IT LIES OVER EVERY CARD: the pop-outs and the highest the "
      + "controls window stacks its own, and under the MOVING BASE notice and a question. With the system's animations "
      + "turned down it still turns",
      () => /[;{]display:none;/.test(WHEEL) && /[;{]pointer-events:none;/.test(WHEEL) && /[;{]position:fixed;/.test(WHEEL)
         && POPOUT_Z.every((z) => Number.isFinite(z) && z < zOf(WHEEL)) && STACK_TOP < zOf(WHEEL)
         && zOf(WHEEL) < zOf(ruleOf(".portmove")) && zOf(WHEEL) < zOf(ruleOf(".cfmwrap"))
         && /@media \(prefers-reduced-motion: reduce\)\{ \.busywheel i\{animation:busySpin [\d.]+s steps\(\d+,end\) infinite;\} \}/.test(STYLE)
         && /[;{]left:50%;/.test(ruleOf("body.ui-controls .busywheel")),
      () => J({ wheel: zOf(WHEEL), popouts: POPOUT_Z, stack_top: STACK_TOP, notice: zOf(ruleOf(".portmove")), question: zOf(ruleOf(".cfmwrap")) }));
const BODY = H.slice(H.indexOf("<body>"), H.indexOf('<script type="module">'));
const BRIDGED = ((H.match(/const UI_BRIDGED = \[([\s\S]*?)\];/) || [])[1] || "").match(/"[^"]+"/g) || [];
check("8c. ONE ELEMENT FOR BOTH WINDOWS, in no mirrored panel: the ring, the words (the part a screen reader is told) "
      + "and the count, standing in the page before the top bar and every card",
      () => (BODY.match(/id="busyWheel"/g) || []).length === 1
         && /<div id="busyWheel" class="busywheel"><i aria-hidden="true"><\/i><span id="busyWords" role="status"><\/span><span id="busySecs" aria-hidden="true"><\/span><\/div>/.test(BODY)
         && BODY.indexOf('id="busyWheel"') < BODY.indexOf('<div class="topbar">') && BODY.indexOf('id="busyWheel"') > BODY.indexOf('<div id="map">')
         && BRIDGED.length >= 12 && !BRIDGED.some((s) => /busy/i.test(s)),
      () => BRIDGED.length + " mirrored panels");

// ── the page's functions, in a world of their own ─────────────────────────────────────────────────────────────────
// Every flag busyFlags reads, as the page has it when nothing is in hand.
const STATE = {
  tilePlanRun: "null", tileBusy: "false", uploadBusy: "false", tileUploadBusy: "false", goToSurveyBusy: "false",
  continueHoldBusy: "false", continueBusy: "false", reflyBusy: "false", heldResuming: "false", portMoving: "false",
  passageBusy: "false", homeFlight: "null", sailBusy: "false", outboundBusy: "false", sailWxBusy: "false", corridorBusy: "false",
  punchBusy: "false", punchAllBusy: "false", patRepunchT: "null", clr: '{gen: 0, phase: "idle"}', dirFind: "null",
  pat: "{A: null, B: null, C: null, align: 0}", dirShortestOn: "false", depthSp: "null", depthSpSeq: "0", tideStripBusy: "null",
  routeLanes: "{cmd: {jobs: new Map()}, est: {jobs: new Map()}}", chartInk: "{busy: false}", nogo: "{busy: false}", nogoPending: "null",
};
const PAGE_FNS = ["busyCall", "busyFlags", "busyAsking", "busyControl", "busyPressed", "busyReleased", "busyAsk", "busyTell", "busyBus",
                  "busyDraw", "busyTick", "busyStart"];
const fakeEl = (extra) => {
  const el = Object.assign({ writes: 0, _text: "", _on: false, style: {}, nodeType: 1 }, extra || {});
  Object.defineProperty(el, "textContent", { get() { return el._text; }, set(v) { el._text = String(v); el.writes++; } });
  el.classList = { contains: (c) => c === "on" && el._on, toggle: (c, v) => { if (c === "on") { el._on = !!v; el.writes++; } } };
  return el;
};
/** A page for the wheel: `role` is "main" or "controls". Answers the page's functions and what the world holds. */
function world(role, opts) {
  const o = opts || {};
  const els = { "#busyWheel": fakeEl(), "#busyWords": fakeEl(), "#busySecs": fakeEl(),
                ".topbar": { getBoundingClientRect: () => ({ bottom: o.barBottom == null ? 40 : o.barBottom }) },
                "#confirm": { style: { display: "none" } } };
  const W = { now: 100000, posted: [], timers: [], listeners: [], busListeners: [], intervals: [], els, supervising: o.supervising !== false,
              cursor: {} };
  const body = '"use strict";\n'
    + "let " + Object.entries(STATE).map(([k, v]) => k + " = " + v).join(", ") + ";\n"
    + "const busyCalls = new Map();\n" + ((H.match(/^const BUSY_TICK_MS = \d+;/m) || ["const BUSY_TICK_MS = NaN;"])[0]) + "\n"
    + "let busyWas = {on: false}, busyPress = null, busyArm = null, busyWord = {jobs: [], at: 0}, busyToldKey = null, busyAskedAt = 0;\n"
    + "let uiYielded = false;\n"
    + PAGE_FNS.map((name) => grab(name)).join("\n") + "\n"
    + "return {" + PAGE_FNS.join(", ") + ", busyCalls,\n"
    + "  set: (__n, __v) => { eval(__n + ' = __v'); }, get: (__n) => eval(__n) };";
  const params = ["W", "$", "UIROLE", "uiBus", "CLIENT_ID", "supervising", "Date", "setTimeout", "setInterval", "document", "window",
                  "getComputedStyle", "BUSY", "busyJobs", "busyLabel", "busyPressKeep", "busyArmNew", "busyArmKeep", "busyHeard",
                  "busyStep", "busySay"];
  const api = new Function(...params, body)(
    W, (sel) => els[sel] || null, role,
    o.noBus ? null : { postMessage: (m) => W.posted.push(m), addEventListener: (type, fn) => W.busListeners.push([type, fn]) },
    "chart-1", () => W.supervising, { now: () => W.now },
    (fn, ms) => { W.timers.push({ fn, ms }); return W.timers.length; },
    (fn, ms) => { W.intervals.push({ fn, ms }); return W.intervals.length; },
    { addEventListener: (type, fn, capture) => W.listeners.push({ on: "document", type, fn, capture }) },
    { addEventListener: (type, fn, capture) => W.listeners.push({ on: "window", type, fn, capture }) },
    (el) => ({ cursor: (el && el.cursor) || "auto" }),
    M.BUSY, M.busyJobs, M.busyLabel, M.busyPressKeep, M.busyArmNew, M.busyArmKeep, M.busyHeard, M.busyStep, M.busySay);
  W.turn = () => { const due = W.timers.splice(0); due.forEach((t) => t.fn()); return due.length; };   // one turn of the loop on
  W.wheel = () => ({ on: els["#busyWheel"]._on, words: els["#busyWords"]._text, seconds: els["#busySecs"]._text, top: els["#busyWheel"].style.top });
  return Object.assign(W, api);
}
/** A control as busyControl meets it: `closest` answers the nearest of `inside`, a map of selector to element. */
const node = (o) => { const n = Object.assign({ nodeType: 1, textContent: "", inside: {} }, o); n.closest = (sel) => n.inside[sel] || null; return n; };
const BUTTON_SEL = "button, summary, [role=button], a[href], input[type=checkbox], input[type=radio], input[type=button]";
const FIELD_SEL = "#map, input, select, textarea";
const button = (text) => { const b = node({ textContent: text }); b.inside[BUTTON_SEL] = b; return b; };

// 9. the flags, one at a time
const only = (set) => { const w = world("main"); set(w); return J(M.busyJobs(w.busyFlags())); };
const ONE = [
  ["tilePlanRun", { at: 1 }, "tileplan"], ["tileBusy", true, "tiles"], ["uploadBusy", true, "upload"], ["tileUploadBusy", true, "upload"],
  ["goToSurveyBusy", true, "run"], ["continueHoldBusy", true, "run"], ["continueBusy", true, "run"], ["reflyBusy", true, "run"],
  ["heldResuming", true, "run"], ["portMoving", true, "port"], ["passageBusy", true, "passage"], ["homeFlight", { p: 1 }, "passage"],
  ["sailBusy", true, "sail"], ["outboundBusy", true, "sail"], ["sailWxBusy", true, "weather"], ["corridorBusy", true, "corridor"],
  ["punchBusy", true, "punch"], ["punchAllBusy", true, "punch"], ["patRepunchT", 17, "punch"], ["tideStripBusy", { then() {} }, "tide"],
  ["chartInk", { busy: { done: 0 } }, "ink"], ["nogo", { busy: true }, "chart"], ["nogoPending", { p: 1 }, "chart"],
];
check("9. THE PAGE'S FLAGS, ONE AT A TIME: with nothing in hand the wheel has nothing, and each flag alone is exactly the "
      + "one kind of work it stands for",
      () => only(() => {}) === "[]" && ONE.every(([name, value, job]) => only((w) => w.set(name, value)) === J([job])),
      () => ONE.filter(([name, value, job]) => only((w) => w.set(name, value)) !== J([job])).map((x) => x[0]).join(" ") || ONE.length + " flags");
check("9b. PUNCH OUT'S CLEARING is in hand while it punches, strikes or checks, and not once it is ready, stopped, at its "
      + "cap or idle; a route search in hand for a command is planning the route, and one for the ETA rows is not shown",
      () => ["punching", "running", "checking"].every((phase) => only((w) => w.set("clr", { gen: 1, phase })) === J(["punch"]))
         && ["ready", "stopped", "capped", "idle", undefined].every((phase) => only((w) => w.set("clr", { gen: 1, phase })) === "[]")
         && only((w) => w.set("clr", null)) === "[]"
         && only((w) => w.get("routeLanes").cmd.jobs.set(1, {})) === J(["route"])
         && only((w) => w.get("routeLanes").est.jobs.set(1, {})) === "[]");
const searching = (change) => only((w) => { const pat = { A: 1, B: 1 }; w.set("pat", pat); w.set("dirShortestOn", true);
  w.set("dirFind", { state: "searching", of: pat, done: 0, total: 0 }); if (change) change(w, pat); });
check("9c. THE DIRECTION SEARCH is in hand only while it is the one the card waits on: not one left behind by a new "
      + "pattern, by Manual, by Shortest turned off, or one that has ended",
      () => searching() === J(["direction"])
         && searching((w) => w.set("pat", { A: 1, B: 1 })) === "[]"
         && searching((w, pat) => { pat.dirManual = true; }) === "[]"
         && searching((w) => w.set("dirShortestOn", false)) === "[]"
         && searching((w, pat) => w.set("dirFind", { state: "found", of: pat })) === "[]"
         && searching((w) => w.set("dirFind", null)) === "[]");
check("9d. THE SPACING'S DEPTH READ is in hand only while it is the latest one asked: not one a newer read has replaced, "
      + "and not one that has ended",
      () => only((w) => { w.set("depthSpSeq", 4); w.set("depthSp", { state: "reading", seq: 4 }); }) === J(["spacing"])
         && only((w) => { w.set("depthSpSeq", 5); w.set("depthSp", { state: "reading", seq: 4 }); }) === "[]"
         && only((w) => { w.set("depthSpSeq", 4); w.set("depthSp", { state: "found", seq: 4 }); }) === "[]");

(async () => {
  // 10. a function counted from its call to its end
  {
    const w = world("main");
    let open = null; const seen = [];
    const slow = w.busyCall("goto", async function (a, b) { seen.push([this && this.tag, a, b, J(M.busyJobs(w.busyFlags()))]);
      await new Promise((r) => { open = r; }); return a + b; });
    const during = () => J(M.busyJobs(w.busyFlags()));
    const before = during(), p = slow.call({ tag: "me" }, 2, 3), mid = during(), wheelMid = w.wheel().on;
    await Promise.resolve(); open();
    const answer = await p, after = during(), wheelAfter = w.wheel().on;
    check("10. A FUNCTION THE PAGE COUNTS is work in hand from its call to its end: it is handed its arguments and its "
          + "`this`, the wheel is up before its first line runs, its answer comes back as it was, and nothing is in "
          + "hand after. The wheel is written at both ends, without waiting for the next timed pass",
          () => before === "[]" && mid === J(["goto"]) && wheelMid === true && answer === 5 && after === "[]" && wheelAfter === false
             && J(seen) === J([["me", 2, 3, J(["goto"])]]),
          () => J({ before, mid, wheelMid, answer, after, wheelAfter, seen }));
    const bad = w.busyCall("rth", async () => { throw new Error("no way home"); });
    let threw = null; try { await bad(); } catch (e) { threw = e.message; }
    const sync = w.busyCall("start", () => { throw new Error("at once"); });
    let threw2 = null; try { await sync(); } catch (e) { threw2 = e.message; }
    check("10b. ... and one that throws is no longer in hand: what it threw is handed on, whether it threw at once or later",
          () => threw === "no way home" && threw2 === "at once" && during() === "[]" && w.busyCalls.get("rth") === 0 && w.busyCalls.get("start") === 0,
          () => J({ threw, threw2, calls: [...w.busyCalls] }));
    let openA = null, openB = null;
    const twice = w.busyCall("cmd", (which) => new Promise((r) => { if (which === "a") openA = r; else openB = r; }));
    const a = twice("a"), b = twice("b"); const both = w.busyCalls.get("cmd");
    openA(); await a; const one = during(); openB(); await b; const none = during();
    // (the wheel's own pass must never cost the call: one that throws is passed over)
    const w2 = world("main"); w2.els["#busyWheel"] = null; w2.els[".topbar"] = null; w2.set("routeLanes", null);
    let safe; try { safe = await w2.busyCall("spawn", async (x) => x * 2)(21); } catch (e) { safe = "THREW: " + e.message; }
    check("10c. two calls of one function are in hand until both have ended, and a wheel that cannot be written costs "
          + "the call nothing: its answer still comes",
          () => both === 2 && one === J(["cmd"]) && none === "[]" && safe === 42 && w2.busyCalls.get("spawn") === 0,
          () => J({ both, one, none, safe }));
  }
  // which functions are counted: each `name = busyCall("job", name);` line of the page
  const WRAPPED = [...H.matchAll(/^(\w+) = busyCall\("(\w+)", (\w+)\);$/gm)].map((m) => [m[1], m[2], m[3]]);
  const WANT_WRAPPED = [["doGoTo", "goto"], ["doRTH", "rth"], ["doTransit", "transit"], ["doSetHome", "sethome"], ["startRun", "start"],
                        ["doSpawn", "spawn"], ["switchVessel", "vessel"], ["resetMission", "reset"], ["cmd", "cmd"]];
  check("10d. THE FUNCTIONS THE PAGE COUNTS: Go-To, RTH, Transit, Set Home, Start, the simulator's Spawn, a change of "
        + "vessel, Reset and every command to the console. Each is replaced under its own name, each is one of the "
        + "page's own async functions, and each is wrapped before the page hands any of them to a button",
        () => J(WRAPPED.map((x) => [x[0], x[1]])) === J(WANT_WRAPPED) && WRAPPED.every((x) => x[0] === x[2])
           && WRAPPED.every((x) => new RegExp("^async function " + x[0] + "\\(", "m").test(H) && NAMES.includes(x[1]))
           && H.indexOf('cmd = busyCall("cmd", cmd);') < H.indexOf('$("#b_reset").onclick = resetMission;')
           && H.indexOf('$("#b_reset").onclick = resetMission;') > 0,
        () => J(WRAPPED));

  // 11-12. a question, and what counts as a control
  {
    const w = world("main");
    const shown = (display) => { w.els["#confirm"].style.display = display; return w.busyAsking(); };
    const gone = world("main"); gone.els["#confirm"] = null;
    check("11. A QUESTION IS ON THE SCREEN while the page's own question box is shown, and not otherwise",
          () => shown("flex") === true && shown("none") === false && shown("") === false && gone.busyAsking() === false);
    const b = button("PUNCH OUT"), inner = node({ inside: { [BUTTON_SEL]: b } });
    const text = { nodeType: 3, parentElement: inner };
    const chartCanvas = node({ cursor: "pointer", inside: { [FIELD_SEL]: {} } });
    const field = node({ cursor: "pointer", inside: { [FIELD_SEL]: {} } });
    const label = node({ textContent: "Inverted" }), labelWords = node({ inside: { label } });
    const fieldInLabel = node({ cursor: "pointer", inside: { [FIELD_SEL]: {}, label } });
    const boxInLabel = node({ inside: { label } }); boxInLabel.inside[BUTTON_SEL] = boxInLabel;
    const pill = node({ cursor: "pointer", textContent: "Tide" }), plain = node({ cursor: "auto" }), grip = node({ cursor: "move" });
    check("12. WHAT COUNTS AS A CONTROL: a button, or anything inside one (its text too); a label's own words, and the box "
          + "it labels; otherwise what the page shows a pointer over. Never the chart, where a press held is a pan, nor "
          + "a field or a list, inside a label or not and whatever the pointer over them; never a card's own surface "
          + "or its grip",
          () => w.busyControl(b) === b && w.busyControl(inner) === b && w.busyControl(text) === b
             && w.busyControl(chartCanvas) === null && w.busyControl(field) === null
             && w.busyControl(labelWords) === label && w.busyControl(fieldInLabel) === null && w.busyControl(boxInLabel) === boxInLabel
             && w.busyControl(pill) === pill && w.busyControl(plain) === null && w.busyControl(grip) === null
             && w.busyControl(null) === null && w.busyControl({ nodeType: 3, parentElement: null }) === null
             && new RegExp('el\\.closest\\("' + BUTTON_SEL.replace(/[[\]]/g, "\\$&") + '"\\)').test(grab("busyControl"))
             && new RegExp('el\\.closest\\("' + FIELD_SEL + '"\\)').test(grab("busyControl")));
  }

  // 13. the chart window: the wheel written, and the controls window told
  {
    const w = world("main", { barBottom: 65 });
    w.busyTick(); const down = w.wheel(), told0 = w.posted.splice(0);
    w.set("nogo", { busy: true }); w.now += 200; w.busyTick(); const up = w.wheel(), told1 = w.posted.splice(0);
    const writes = () => w.els["#busyWheel"].writes + w.els["#busyWords"].writes + w.els["#busySecs"].writes;
    const before = writes(); w.now += 200; w.busyTick(); w.now += 200; w.busyTick(); const quiet = writes() - before, told2 = w.posted.splice(0);
    w.now += 3000; w.busyTick(); const counted = w.wheel();
    w.set("uploadBusy", true); w.now += 200; w.busyTick(); const renamed = w.wheel(), told3 = w.posted.splice(0);
    check("13. THE CHART WINDOW'S WHEEL: down with nothing in hand; up the pass a flag is, with its words, placed 6 px under "
          + "the top bar whatever its height; counted from three seconds; and named for what the operator asked for when "
          + "that comes into hand",
          () => J(down) === J({ on: false, words: "", seconds: "", top: undefined })
             && J(up) === J({ on: true, words: "Working: reading the chart", seconds: "", top: "71px" })
             && counted.seconds === "3 s" && renamed.words === "Working: uploading the plan" && renamed.seconds === "3 s" && renamed.top === "71px",
          () => J({ down, up, counted, renamed }));
    check("13b. ... IS WRITTEN ONLY WHERE IT CHANGED, and the controls window is told only when the work in hand changes: "
          + "its names, from this chart, with no answer number",
          () => quiet === 0 && J(told0) === J([{ t: "busy", from: "chart-1", jobs: [], ack: 0 }])
             && J(told1) === J([{ t: "busy", from: "chart-1", jobs: ["chart"], ack: 0 }]) && told2.length === 0
             && J(told3) === J([{ t: "busy", from: "chart-1", jobs: ["upload", "chart"], ack: 0 }]),
          () => J({ quiet, told0, told1, told2, told3 }));
    w.els["#confirm"].style.display = "flex"; w.now += 200; w.busyTick(); const asked = w.wheel(), told4 = w.posted.splice(0);
    w.els["#confirm"].style.display = "none"; w.now += 200; w.busyTick(); const answered = w.wheel();
    check("13c. A QUESTION ON THE SCREEN TAKES THE WHEEL DOWN in both windows: the controls window is told nothing is in "
          + "hand, and when the question is answered the wheel is up again on a new count",
          () => asked.on === false && asked.words === "" && J(told4) === J([{ t: "busy", from: "chart-1", jobs: [], ack: 0 }])
             && answered.on === true && answered.seconds === "",
          () => J({ asked, told4, answered }));
    // an answer is always sent, with the question's number; and only the supervising chart speaks
    const a = world("main"); a.busyTick(); a.posted.splice(0);
    a.busyBus({ data: { t: "busy?", n: 77 } }); const ans = a.posted.splice(0);
    a.busyBus({ data: { t: "busy?" } }); const ans0 = a.posted.splice(0);
    a.busyBus({ data: { t: "ping" } }); a.busyBus({ data: { t: "busy", jobs: ["chart"], ack: 0 } }); a.busyBus({}); a.busyBus(null);
    const other = a.posted.splice(0), wordKept = J(a.get("busyWord"));
    const view = world("main", { supervising: false }); view.set("nogo", { busy: true }); view.busyTick();
    view.busyBus({ data: { t: "busy?", n: 5 } });
    const lone = world("main", { noBus: true }); lone.set("nogo", { busy: true }); lone.busyTick();
    check("13d. THE CHART WINDOW ANSWERS A QUESTION every time, with its number, though nothing has changed; it hears "
          + "nothing else on the channel; a chart that does not supervise shows its own wheel and tells the controls "
          + "window nothing; and with no channel at all the wheel still works",
          () => J(ans) === J([{ t: "busy", from: "chart-1", jobs: [], ack: 77 }]) && J(ans0) === J([{ t: "busy", from: "chart-1", jobs: [], ack: 0 }])
             && other.length === 0 && wordKept === J({ jobs: [], at: 0 })
             && view.posted.length === 0 && view.wheel().on === true && lone.wheel().on === true,
          () => J({ ans, ans0, other, view: view.posted, lone: lone.wheel() }));
  }

  // 14. the chart window: a press
  {
    const w = world("main");
    w.busyPressed(button("TILE")); const pressed = w.wheel(), press = w.get("busyPress");
    w.now += 150; w.busyReleased(); const stillHeld = w.get("busyPress") !== null, queued = w.timers.length, delay = w.timers[0] && w.timers[0].ms;
    w.turn(); const released = w.wheel();
    check("14. A PRESS ON A CONTROL PUTS THE WHEEL UP AT ONCE, named for the control - while the page can still draw, before "
          + "the control's own handler runs - and it is over one turn after the release, when that handler has "
          + "returned: a press that started nothing was never seen",
          () => J(pressed) === J({ on: true, words: "Working: TILE", seconds: "", top: "46px" }) && J(press) === J({ label: "TILE", at: 100000 })
             && stillHeld && queued === 1 && delay === 0 && released.on === false && w.get("busyPress") === null,
          () => J({ pressed, press, stillHeld, queued, delay, released }));
    // the handler started work: the wheel stays up, on the press's own count, under the work's words
    const s = world("main"); s.busyPressed(button("TILE")); s.now += 100; s.busyReleased(); s.set("tileBusy", true); s.turn();
    const working = s.wheel(), since = s.get("busyWas").since;
    check("14b. ... and where the handler started work, the wheel goes on from the press's own moment under the work's words",
          () => working.on && working.words === "Working: cutting the tiles" && since === 100000,
          () => J({ working, since }));
    const n = world("main"); n.busyPressed(node({ cursor: "auto" })); const nothing = n.wheel().on, noPress = n.get("busyPress");
    n.busyReleased(); const noTimer = n.timers.length;
    const late = world("main"); late.busyPressed(button("HOLD")); late.now += B.PRESS_MAX_MS + 1; late.busyTick(); const dropped = late.get("busyPress");
    // a release's turn ends only the press it was the release of
    const two = world("main"); two.busyPressed(button("ONE")); two.busyReleased(); two.busyPressed(button("TWO")); two.turn();
    check("14c. a press that is on no control is no press, and its release sets nothing going; a press whose release "
          + "never came is dropped after two seconds, and the wheel with it; and a release ends only its own press",
          () => nothing === false && noPress === null && noTimer === 0 && dropped === null && late.wheel().on === false
             && J(two.get("busyPress")) === J({ label: "TWO", at: 100000 }),
          () => J({ nothing, noPress, noTimer, dropped, two: two.get("busyPress") }));
  }

  // 15. the controls window
  {
    const c = world("controls");
    c.busyTick(); const first = c.posted.splice(0), down = c.wheel();
    c.now += 500; c.busyBus({ data: { t: "busy", from: "chart-1", jobs: ["cmd", "upload"], ack: 0 } }); const up = c.wheel();
    c.now += B.ARM_MAX_MS; c.busyTick(); const fresh = c.get("busyWas").idleAt === null && c.wheel().on;
    c.now += 1; c.busyTick(); const stale = c.get("busyWas").idleAt === c.now;
    c.now += B.HOLD_MS; c.busyTick(); const gone = c.wheel().on === false;
    check("15. THE CONTROLS WINDOW'S WHEEL SHOWS THE CHART WINDOW'S WORK: it asks, and the word it hears puts the wheel up "
          + "under the same words the chart window shows, with no place written (the stylesheet's top center). The word "
          + "stands for a minute; after that it is no word, and the wheel goes down as it does after any work",
          () => J(first) === J([{ t: "busy?", n: 0 }]) && down.on === false
             && J(up) === J({ on: true, words: "Working: uploading the plan", seconds: "", top: undefined })
             && fresh === true && stale === true && gone === true,
          () => J({ first, down, up, fresh, stale, gone }));
    // malformed words, and a window that has stepped aside
    const q = world("controls"); q.busyBus({ data: { t: "busy", jobs: "chart" } }); q.busyBus({ data: { t: "sync" } }); q.busyBus({ data: null });
    q.busyBus({ data: { t: "sync", jobs: ["chart"] } }); q.busyBus({ data: { t: "busy?", jobs: ["chart"], n: 4 } });
    const unheard = J(q.get("busyWord")); q.set("uiYielded", true); q.busyBus({ data: { t: "busy", jobs: ["chart"], ack: 0 } });
    q.posted.splice(0); q.busyAsk(0);
    check("15b. it hears only the chart window's word, and a word that is no list is not one; a controls window that has "
          + "stepped aside for an older one hears nothing and asks nothing",
          () => unheard === J({ jobs: [], at: 0 }) && J(q.get("busyWord")) === J({ jobs: [], at: 0 }) && q.posted.length === 0
             && q.get("busyAskedAt") === q.now);

    // a press, with a chart window there
    const p = world("controls");
    p.busyBus({ data: { t: "busy", jobs: [], ack: 0 } }); p.posted.splice(0);
    p.now += 900; p.busyAsk(0); p.posted.splice(0);            // it has just asked: the next timed question is a second off
    p.now += 100; p.busyPressed(button("TILE")); const armed = J(p.get("busyArm")), asked = p.posted.splice(0), shown = p.wheel();
    p.now += 120; p.busyReleased(); p.turn(); const sent = (p.get("busyArm") || {}).sent, asked2 = p.posted.splice(0);
    p.now += 8000; p.busyTick(); const held = p.wheel();
    p.busyBus({ data: { t: "busy", jobs: [], ack: 0 } }); const early = p.get("busyArm") !== null;
    p.busyBus({ data: { t: "busy", jobs: [], ack: sent - 1 } }); const older = p.get("busyArm") !== null;
    p.busyBus({ data: { t: "busy", jobs: ["tiles"], ack: sent } }); const ended = p.get("busyArm"), afterAck = p.wheel();
    check("15c. A PRESS IN THE CONTROLS WINDOW PUTS ITS WHEEL UP AT ONCE and asks the chart window whether it is there, "
          + "then and there, though it asked a moment before. At "
          + "the release it asks again, numbered by the time: the bridge has handed the press over by then, so the answer "
          + "to that number comes only when the chart window has carried the press out. Until it comes the wheel stands, "
          + "through eight seconds of silence and through answers to earlier questions; when it comes the press is over "
          + "and the wheel shows what the chart window says",
          () => armed === J({ label: "TILE", at: 101000, sent: 0, live: true }) && J(asked) === J([{ t: "busy?", n: 0 }])
             && J(shown) === J({ on: true, words: "Working: TILE", seconds: "", top: undefined })
             && sent === 101120 && J(asked2[0]) === J({ t: "busy?", n: 101120 })
             && held.on === true && held.words === "Working: TILE" && held.seconds === "8 s" && early && older
             && ended === null && afterAck.on === true && afterAck.words === "Working: cutting the tiles",
          () => J({ armed, asked, shown, sent, asked2, held, early, older, ended, afterAck }));

    // a press with no chart window behind it
    const lone = world("controls");
    lone.now += 60000; lone.busyPressed(button("TILE")); const loneArmed = (lone.get("busyArm") || {}).live;
    lone.now += 120; lone.busyReleased(); lone.turn(); const loneAfter = lone.get("busyArm"), loneWheel = lone.wheel();
    // ... and one whose chart window answers the press's own question before the release
    const woke = world("controls");
    woke.now += 60000; woke.busyPressed(button("TILE")); woke.busyBus({ data: { t: "busy", jobs: [], ack: 0 } });
    woke.now += 120; woke.busyReleased(); woke.turn(); const wokeArm = woke.get("busyArm");
    // a press on nothing
    const none = world("controls"); none.busyPressed(node({ cursor: "auto" })); none.busyReleased();
    check("15d. WITH NO CHART WINDOW BEHIND IT a press shows no wheel for work nobody is doing: unheard, it is dropped the "
          + "turn after its release, before the wheel is seen. A chart window that answers the press's own question "
          + "is there, and the press stands",
          () => loneArmed === false && loneAfter === null && loneWheel.on === false
             && wokeArm !== null && wokeArm.live === true && wokeArm.sent === 160120
             && none.get("busyArm") === null && none.timers.length === 0 && none.posted.length === 0,
          () => J({ loneArmed, loneAfter, loneWheel, wokeArm }));

    // how often it asks
    const t = world("controls"); t.busyTick(); t.posted.splice(0);
    const asksIn = (ms, step) => { let n = 0; for (let i = 0; i < ms; i += step) { t.now += step; t.busyTick(); n += t.posted.splice(0).length; } return n; };
    const idleAsks = asksIn(3000, 200);
    t.busyBus({ data: { t: "busy", jobs: ["chart"], ack: 0 } }); t.posted.splice(0);
    const keepUp = () => { t.set("busyWord", { jobs: ["chart"], at: t.now }); };
    let upAsks = 0; for (let i = 0; i < 3000; i += 100) { t.now += 100; keepUp(); t.busyTick(); upAsks += t.posted.splice(0).length; }
    check("15e. IT ASKS ABOUT ONCE A SECOND while its wheel is down and every 0.3 s while it is up: a chart window behind "
          + "another has its timers slowed by the browser, and its answer to a question is not",
          () => idleAsks === 3 && upAsks === 10 && B.IDLE_ASK_MS === 1000 && B.ASK_MS === 300,
          () => J({ idleAsks, upAsks }));
  }

  // 16. what is watched
  {
    const w = world("main"); w.busyStart();
    const doc = (type) => w.listeners.filter((l) => l.on === "document" && l.type === type && l.capture === true);
    const down = doc("pointerdown")[0], key = doc("keydown")[0];
    const pressedBy = (fn, e) => { w.set("busyPress", null); fn(e); return w.get("busyPress") !== null; };
    const b = button("GO");
    check("16. WHAT IS WATCHED, in both windows: a press of the main button on a control, or Enter or the space bar on "
          + "one, each as the event goes down the page so that no handler can keep it from the wheel; its release, a "
          + "press the browser took away, and the window losing the pointer; the bridge's channel; and a pass every 0.2 s",
          () => doc("pointerdown").length === 1 && doc("keydown").length === 1
             && ["pointerup", "pointercancel", "keyup"].every((type) => doc(type).length === 1)
             && w.listeners.filter((l) => l.on === "window" && l.type === "blur").length === 1
             && J(w.busListeners.map((l) => l[0])) === J(["message"]) && w.busListeners[0][1] === w.busyBus
             && w.intervals.length === 1 && w.intervals[0].ms === 200
             && pressedBy(down.fn, { isTrusted: true, button: 0, target: b }) && !pressedBy(down.fn, { isTrusted: false, button: 0, target: b })
             && !pressedBy(down.fn, { isTrusted: true, button: 2, target: b })
             && pressedBy(key.fn, { isTrusted: true, key: "Enter", target: b }) && pressedBy(key.fn, { isTrusted: true, key: " ", target: b })
             && !pressedBy(key.fn, { isTrusted: true, key: "a", target: b }) && !pressedBy(key.fn, { isTrusted: true, key: "Enter", repeat: true, target: b })
             && !pressedBy(key.fn, { isTrusted: false, key: "Enter", target: b }),
          () => J(w.listeners.map((l) => l.on + ":" + l.type)));
    // a control by busyControl's rule that is also a field by its tag: only the key listener's own guard keeps it out
    const typedIn = (extra) => ({ isTrusted: true, key: "Enter", target: Object.assign(button("GO"), extra) });
    check("16a. A KEY TYPED IN A FIELD IS NEVER A PRESS: the key listener stands aside for an input, a list, a text box "
          + "and anything edited in place before it looks at the key, so Enter or a space in the Ask card's question, "
          + "or in any field, puts no wheel up; the same key on a button still does",
          () => !pressedBy(key.fn, typedIn({ tagName: "TEXTAREA" })) && !pressedBy(key.fn, typedIn({ tagName: "INPUT" }))
             && !pressedBy(key.fn, typedIn({ tagName: "SELECT" })) && !pressedBy(key.fn, typedIn({ tagName: "DIV", isContentEditable: true }))
             && !pressedBy(key.fn, { isTrusted: true, key: " ", target: Object.assign(button("GO"), { tagName: "TEXTAREA" }) })
             && pressedBy(key.fn, typedIn({ tagName: "BUTTON" })) && pressedBy(key.fn, typedIn({ tagName: "DIV", isContentEditable: false }))
             && pressedBy(down.fn, { isTrusted: true, button: 0, target: Object.assign(button("GO"), { tagName: "INPUT" }) }),
          () => J(w.listeners.map((l) => l.on + ":" + l.type)));
    // the interval's own pass is one with no answer number (a timer hands its callback nothing it should take for one)
    w.posted.splice(0); w.intervals[0].fn(12345); const passed = w.posted.splice(0);
    const lone = world("main", { noBus: true }); lone.busyStart();
    check("16b. THE PAGE STARTS IT ONCE, after the two-window bridge is wired, in the chart window and the controls window "
          + "alike; the timed pass answers no question; and a browser with no channel still gets its wheel",
          () => /\nsetupUISplit\(\);\nbusyStart\(\);/.test(H) && (H.match(/\bbusyStart\(\)/g) || []).length === 2
             && passed.every((m) => m.ack === 0) && lone.intervals.length === 1 && lone.busListeners.length === 0,
          () => J(passed));
  }

  // 17. every flag the page keeps is read for the wheel, or left out by name with the reason
  {
    // Work the page starts by itself on a timer or on every frame, a wait rather than work, or work with a sign of
    // its own that a flag here already covers. Each is left out on purpose; a new flag must be put in one list or the other.
    const NOT_SHOWN = {
      routeCmdsInFlight: "a route command's post: every command is counted (cmd)",
      aisAroundBusy: "the way round a contact: its route search and its post are counted",
      punchInFlight: "the last punch's promise, never cleared: punchBusy says when one runs",
      aisBusy: "the AIS poll, every five seconds",
      vesselBusy: "the vessel read on every frame: a change of vessel is counted (switchVessel)",
      roseTideBusy: "the tide under the compass rose, read by itself",
      adoptBusy: "the route read again after a reload, by itself",
      fuelFlight: "when the low-fuel return was sent: a time, not work",
      simBuoysBusy: "the simulator's buoys, read by itself",
      reapproachBusy: "the hold's own upkeep, every few seconds",
      holdDiscBusy: "the hold's own upkeep, every few seconds",
      chartBusy: "the chart-source card's read, which the card shows",
      energyBusy: "one command: every command is counted (cmd)",
      ntmBusy: "the Notices read, every few minutes",
    };
    const declared = [...new Set([...H.matchAll(/^let [^\n]*$/gm)].flatMap((m) => [...m[0].matchAll(/\b([A-Za-z_]\w*(?:Busy|InFlight|Flight))\b(?=\s*(?:=|,|;))/g)].map((x) => x[1])))];
    const read = grab("busyFlags");
    const unplaced = declared.filter((n) => !new RegExp("\\b" + n + "\\b").test(read) && !(n in NOT_SHOWN));
    const both = declared.filter((n) => new RegExp("\\b" + n + "\\b").test(read) && n in NOT_SHOWN);
    const gone = Object.keys(NOT_SHOWN).filter((n) => !declared.includes(n));
    check("17. EVERY FLAG THE PAGE KEEPS FOR WORK IN HAND IS PLACED: read for the wheel (busyFlags), or left out by name "
          + "here with the reason. A new one that is neither fails this, so that work the operator waits on is never "
          + "left without the wheel by oversight",
          () => declared.length >= 25 && unplaced.length === 0 && both.length === 0 && gone.length === 0
             && ["uploadBusy", "punchBusy", "tileBusy", "sailBusy", "passageBusy", "homeFlight"].every((n) => declared.includes(n)),
          () => J({ declared: declared.length, unplaced, both, gone }));
  }

  // 19. the playback page: the same wheel, up while a recording or the list of them is read
  const PLAY_FNS = ["busyBegin", "busyEnd", "busyShow", "busyWhile"];
  const PLAY_WRAPS = [...P.matchAll(/^(\w+) = busyWhile\("([^"]+)", (\w+)\);$/gm)].map((m) => [m[1], m[2], m[3]]);
  /** The playback page's wheel in a world of its own: its four functions, its elements, the top bar and the clock. */
  function playWorld(opts) {
    const o = opts || {};
    const els = { "#busyWheel": fakeEl(), "#busyWords": fakeEl(), "#busySecs": fakeEl(),
                  ".topbar": { getBoundingClientRect: () => ({ bottom: o.barBottom == null ? 52 : o.barBottom }) } };
    (o.without || []).forEach((sel) => { els[sel] = null; });
    const W = { now: 500000, els };
    const countFrom = (P.match(/^const BUSY_COUNT_FROM_S = \d+;/m) || [""])[0];
    const find = (sel) => { if (o.broken) throw new Error("no page"); return els[sel] || null; };
    const api = new Function("$", "Date", countFrom + "\nlet busyWork = [];\n" + PLAY_FNS.map((name) => grab(name, P)).join("\n")
      + "\nreturn {" + PLAY_FNS.join(", ") + ", work: () => busyWork};")(find, { now: () => W.now });
    W.wheel = () => ({ on: els["#busyWheel"]._on, words: els["#busyWords"]._text, seconds: els["#busySecs"]._text, top: els["#busyWheel"].style.top });
    W.writes = () => els["#busyWheel"].writes + els["#busyWords"].writes + els["#busySecs"].writes;
    return Object.assign(W, api);
  }
  {
    const SHARED = [".busywheel", ".busywheel.on", ".busywheel i", ".busywheel #busySecs", ".busywheel #busySecs:empty"];
    const placeless = (rule) => rule.replace(/top:\d+px;/, "top:;");
    const reduced = (style) => (style.match(/@media \(prefers-reduced-motion: reduce\)\{ \.busywheel i\{[^}]*\} \}/) || [""])[0];
    const ELEMENT = '<div id="busyWheel" class="busywheel"><i aria-hidden="true"></i><span id="busyWords" role="status"></span><span id="busySecs" aria-hidden="true"></span></div>';
    const otherLevels = [...PSTYLE.matchAll(/\n  ([^\n{]+)\{[^}]*?z-index:(\d+)/g)].filter((m) => m[1] !== ".busywheel").map((m) => +m[2]);
    check("19. THE PLAYBACK PAGE HAS THE SAME WHEEL: every rule the chart page's has, word for word but for where it "
          + "stands, the two animations and the turned-down one with them; the same one element, standing once in the "
          + "page; and it lies over everything else that page draws",
          () => SHARED.every((sel) => ruleOf(sel, PSTYLE) !== "" && placeless(ruleOf(sel, PSTYLE)) === placeless(ruleOf(sel)))
             && frames("busySpin", PSTYLE) === frames("busySpin") && frames("busyIn", PSTYLE) === frames("busyIn") && frames("busyIn") !== ""
             && reduced(PSTYLE) !== "" && reduced(PSTYLE) === reduced(STYLE)
             && P.split(ELEMENT).length === 2 && (P.match(/id="busyWheel"/g) || []).length === 1 && H.split(ELEMENT).length === 2
             && otherLevels.length >= 5 && otherLevels.every((z) => z < zOf(ruleOf(".busywheel", PSTYLE))),
          () => J({ differ: SHARED.filter((sel) => placeless(ruleOf(sel, PSTYLE)) !== placeless(ruleOf(sel))), levels: otherLevels }));

    const w = playWorld();
    let open = null; const seen = [];
    const read = w.busyWhile("reading the recording", async function (name, at) { seen.push([this && this.tag, name, at, w.wheel().on]);
      await new Promise((r) => { open = r; }); return name + "@" + at; });
    const before = w.wheel(), p = read.call({ tag: "me" }, "asv_1.jsonl", 7), mid = w.wheel();
    await Promise.resolve(); open();
    const answer = await p, after = w.wheel(), left = w.work().length;
    const bad = w.busyWhile("reading the recording", async () => { throw new Error("no such file"); });
    let threw = null; try { await bad(); } catch (e) { threw = e.message; }
    const early = await w.busyWhile("reading the recording", () => undefined)();
    check("19b. A READ ON THE PLAYBACK PAGE HAS THE WHEEL UP FROM ITS CALL TO ITS END: up before its first line runs, "
          + "under its words, placed 6 px under the top bar; handed its arguments and its `this`, its answer comes back "
          + "as it was; and the wheel is down after one that answered, one that returned early and one that threw, "
          + "which is handed on",
          () => J(before) === J({ on: false, words: "", seconds: "", top: undefined })
             && J(mid) === J({ on: true, words: "Working: reading the recording", seconds: "", top: "58px" })
             && J(seen) === J([["me", "asv_1.jsonl", 7, true]]) && answer === "asv_1.jsonl@7"
             && after.on === false && after.words === "" && left === 0
             && threw === "no such file" && early === undefined && w.wheel().on === false && w.work().length === 0,
          () => J({ before, mid, seen, answer, after, left, threw }));

    // one read inside another, as the list's read holds the first recording's
    const n = playWorld({ barBottom: 78 });
    const list = n.busyBegin("the list"); n.now += 2000; const one = n.wheel();
    const log = n.busyBegin("the recording"); const two = n.wheel();
    n.now += 1000; n.busyShow(); const counted = n.wheel();
    const quietBefore = n.writes(); n.busyShow(); n.busyShow(); const quiet = n.writes() - quietBefore;
    n.busyEnd(log); const back = n.wheel(); n.busyEnd(list); const done = n.wheel();
    const m = playWorld(); const a = m.busyBegin("first"), b = m.busyBegin("second"); m.busyEnd(a); const outOfOrder = m.wheel(); m.busyEnd(b);
    check("19c. ONE READ INSIDE ANOTHER: the words are the latest read begun, the count is the seconds since the first one "
          + "still in hand began and is written from three seconds, and the wheel stays up until both are over, in "
          + "whichever order they end. A pass that changes nothing writes nothing",
          () => J(one) === J({ on: true, words: "Working: the list", seconds: "", top: "84px" })
             && two.words === "Working: the recording" && two.seconds === "" && counted.seconds === "3 s" && quiet === 0
             && back.on && back.words === "Working: the list" && back.seconds === "3 s" && done.on === false && done.seconds === ""
             && outOfOrder.on && outOfOrder.words === "Working: second" && m.wheel().on === false,
          () => J({ one, two, counted, quiet, back, done, outOfOrder }));

    const bare = playWorld({ without: ["#busyWheel"] }), noBar = playWorld({ without: [".topbar"] }), broken = playWorld({ broken: true });
    const answered = async (w2) => { try { return await w2.busyWhile("reading", async (x) => x * 2)(21); } catch (e) { return "THREW: " + e.message; } };
    const safe = await answered(bare), safeBroken = await answered(broken);
    noBar.busyBegin("reading");
    check("19d. A WHEEL THAT CANNOT BE WRITTEN COSTS THE READ NOTHING: on a page without its element, and on one whose "
          + "every look for an element throws, the read's answer still comes; and with no top bar to stand under, the "
          + "wheel is up where the stylesheet puts it",
          () => safe === 42 && bare.work().length === 0 && safeBroken === 42
             && noBar.wheel().on === true && noBar.wheel().top === undefined,
          () => J({ safe, safeBroken, left: bare.work().length }));
    const tick = +((P.match(/^const BUSY_TICK_MS = (\d+);/m) || [])[1]);
    check("19e. BOTH OF THE PLAYBACK PAGE'S READS ARE WRAPPED, each under its own name, before the page's first call: the "
          + "list of recordings and a recording, so the picker's handler and the list's own call of the second find "
          + "the wrapped ones; and the count is brought up to date twice a second",
          () => J(PLAY_WRAPS.map((x) => [x[0], x[2]])) === J([["loadList", "loadList"], ["loadLog", "loadLog"]])
             && PLAY_WRAPS.every((x) => new RegExp("^async function " + x[0] + "\\(", "m").test(P))
             && (P.match(/^loadList\(\);$/gm) || []).length === 1
             && P.indexOf("\nloadLog = busyWhile(") > 0 && P.indexOf("\nloadLog = busyWhile(") < P.search(/^loadList\(\);$/m)
             && P.indexOf("\nloadList = busyWhile(") < P.search(/^loadList\(\);$/m)
             && /^setInterval\(busyShow, BUSY_TICK_MS\);$/m.test(P) && tick === 500
             && /^\$\("#logpick"\)\.onchange=e=>loadLog\(e\.target\.value\);$/m.test(P),
          () => J({ wraps: PLAY_WRAPS, tick }));
  }

  // 18. the words
  const WANT = [
    "tileplan: planning the tiles",
    "tiles: cutting the tiles",
    "upload: uploading the plan",
    "start: starting the run",
    "run: preparing the run",
    "goto: planning the Go-To",
    "rth: planning the way home",
    "transit: planning the transit",
    "sethome: setting Home",
    "spawn: placing the vessel",
    "vessel: changing the vessel",
    "reset: resetting",
    "port: moving the base",
    "passage: planning the passage",
    "sail: sending the passage",
    "weather: reading the weather along the passage",
    "corridor: reading the chart along the passage",
    "punch: punching out the lines",
    "direction: finding the shortest line direction",
    "spacing: reading the depths for the line spacing",
    "tide: reading the tide for the survey window",
    "route: planning the route",
    "ink: reading the chart image",
    "chart: reading the chart",
    "cmd: waiting for the console's answer",
    "playback loadList: reading the list of recordings",
    "playback loadLog: reading the recording",
  ];
  const WORDS = M.BUSY_JOBS.map((j) => j[0] + ": " + j[1]).concat(PLAY_WRAPS.map((x) => "playback " + x[0] + ": " + x[1]));
  check("18. THE WORDS, one exact list: every kind of work the wheel names, in the order of preference, each name one "
        + "the page's flags answer to; and the playback page's two reads",
        () => J(WORDS) === J(WANT) && J(Object.keys(world("main").busyFlags()).sort()) === J(NAMES.slice().sort()),
        () => WORDS.filter((x, i) => x !== WANT[i]).join(" | ") || "as listed");

  console.log(fails ? "\n" + fails + " CHECK(S) FAILED of " + ran : "\nall " + ran + " checks passed");
  __finished = true;
  process.exit(fails ? 1 : 0);
})();
