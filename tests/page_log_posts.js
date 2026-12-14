// tests/page_log_posts.js - the page posts its OWN card data into the session log, on change and never per frame
// (2026-09-25, for playback's cards): the nogo readout, the History rows, the guard bar, the LINES table.
//
// DRIVEN: the page's own logClient, updateNogoUI, recordAction, historyText, logGuardChange, logLinesTick, lineRowsForLog
// and recNum, brace-matched out of static/asv.html and evaluated with a recording `fetch`, a fake element per selector and
// the state each reads. What is asserted is WHEN a post happens and what it carries - a readout repeated is not re-posted
// (nor a chart read's elapsed counter, 1b), a History row that merges into an existing one is not re-posted, the guard
// bar posts its message only when it changes, the LINES tick posts only while a run is under way, with the coverage run.
// The mission record's new streams (client:model, chart_ink, ais_model, guard_level) are tests/page_model_posts.js's.
// THE PAGE'S OWN LOAD (6-6g, 2026-12-13): the page's own perf functions with its clocks, document, PerformanceObserver and
// heap stubbed - one client:perf a minute, its figures as fed, null where the browser offers none, from a chart window
// on the control port and never while quiet.
//
//   node tests/page_log_posts.js      # exit 0 = pass, 1 = fail
// ASV_HTML points this at a SIDECAR copy for a mutation run.
const fs = require("fs");
const path = require("path");

// crash guard: a death outside a check() is REPORTED, not silent (turn_geometry.js 30)
function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? cond() : cond); note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + note + "]" : ""));
  if (!ok) fails++;
}
function grab(name) {
  const start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
function decl(re) { const m = H.match(re); if (!m) throw new Error("test setup: declaration " + re + " not found"); return m[0]; }

function world() {
  const posts = [];
  const els = {};
  const fakeEl = (id) => ({ id, textContent: "", className: "", style: {}, title: "", disabled: false,
                            classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } } });
  const $ = (s) => els[s] || (els[s] = fakeEl(s));
  const fetch = (url, opts) => { posts.push({ url, body: JSON.parse(opts.body) }); return { catch() {} }; };
  const readout = { text: "1300 zones · floor 2.0 m", cls: "" };
  const S = { run: "idle" };
  const mission = { lines: [] };
  const nogo = { ready: true, busy: false };
  // eslint-disable-next-line no-new-func
  const W = new Function("$", "fetch", "readout", "S", "mission", "nogo", `"use strict";
    let nogoShow = true;
    const nogoReadout = () => ({ text: readout.text, cls: readout.cls, title: "" });
    const setTip = () => {};
    const HISTORY_MAX = 20, HISTORY_KEY = "k";
    let actionLog = [];
    const lsSet = () => {}; const renderHistory = () => {};
    const renderAlertRecent = () => {};   // recordAction feeds the ALERTS card's tail (2026-09-28) - the card is ui_split / action_history's subject
    const nogoKeyShow = () => {};         // updateNogoUI shows the NOGO key with the overlay (2026-10-18) - nogo_key.js's subject
    const chartCredit = () => {};         // ... and whose chart it is, in the corner - chart_source.js's
    const buildLineTable = () => [{ len_m: 100, plan_s: 60, actual_s: 30 }]; const buildTurnTable = () => []; const buildHopTable = () => [];
    // the rows the log carries gain the coverage RUN (lineRowsForLog, 2026-11-05); the coverage walk is the page's own
    const lineDoneFrac = (L) => L.frac;
    ${decl(/^let lastNogoLogged = null;/m)}
    ${decl(/^let lastGuardLogged = "";/m)}
    ${["logClient", "updateNogoUI", "recordAction", "historyText", "logGuardChange", "logLinesTick", "lineRowsForLog", "recNum"].map(grab).join("\n")}
    return { updateNogoUI, recordAction, logGuardChange, logLinesTick, log: () => actionLog };`)($, fetch, readout, S, mission, nogo);
  return { W, posts, els, readout, S, mission, nogo, $ };
}

console.log("The page posts its own card data into the session log, on change:");
{
  const { W, posts, readout } = world();
  W.updateNogoUI(); W.updateNogoUI(); W.updateNogoUI();
  const one = posts.length;
  readout.text = "1310 zones · floor 2.0 m · +10 chart"; readout.cls = "warn";
  W.updateNogoUI(); W.updateNogoUI();
  check("1. the nogo readout is posted when it CHANGES - three identical updates make one post, a changed readout one more, "
        + "each to /api/logevent as {kind:'nogo', data:{text, cls, ready}}",
        () => one === 1 && posts.length === 2 && posts.every((p) => p.url === "/api/logevent" && p.body.kind === "nogo")
              && posts[0].body.data.text === "1300 zones · floor 2.0 m" && posts[1].body.data.text === "1310 zones · floor 2.0 m · +10 chart"
              && posts[1].body.data.cls === "warn" && posts[1].body.data.ready === true,
        () => posts.length + " post(s): " + JSON.stringify(posts.map((p) => p.body.data.text)));
}
{
  // THE ELAPSED COUNTER (2026-11-05): while a read runs, tickClock repaints the row every second - "reading chart… N s" was
  // 263 of about 314 nogo records in one log. While busy the change key masks the digits.
  const { W, posts, readout, nogo } = world();
  nogo.busy = true;
  for (const s of [0, 1, 2, 3, 14]) { readout.text = "reading chart… " + s + " s"; readout.cls = "warn"; W.updateNogoUI(); }
  const reading = posts.length;
  nogo.busy = false; readout.text = "1310 zones · floor 2.0 m"; readout.cls = ""; W.updateNogoUI();
  readout.text = "1311 zones · floor 2.0 m"; W.updateNogoUI();      // not busy: a digit that moves IS a change
  check("1b. while a chart read runs, its elapsed counter is not a change - five repaints of 'reading chart… N s' post "
        + "once, as the first of them - and the readout it lands on is posted, as is a count that moves after it",
        () => reading === 1 && posts[0].body.data.text === "reading chart… 0 s" && posts.length === 3
              && posts[1].body.data.text === "1310 zones · floor 2.0 m" && posts[2].body.data.text === "1311 zones · floor 2.0 m",
        () => posts.length + " post(s): " + JSON.stringify(posts.map((p) => p.body.data.text)));
}
{
  const { W, posts } = world();
  W.recordAction("banner", "Nogo established (1300 nogo zone(s))");
  W.recordAction("banner", "Nogo established (1300 nogo zone(s))");     // merges into the row above: not a new row
  W.recordAction("cmd", "Arm", "ARMED");
  W.recordAction("cmd", "Arm", "ARMED");                                 // a repeat on top: merged
  check("2. a History row is posted when it is NEW - a repeat that merges into an existing row is not re-posted - with "
        + "the row's text as the card shows it",
        () => posts.length === 2 && posts.every((p) => p.body.kind === "history")
              && posts[0].body.data.text === "Nogo established (1300 nogo zone(s))" && posts[0].body.data.what === "banner"
              && posts[1].body.data.text === "Arm — ARMED" && W.log().length === 2,
        () => posts.length + " post(s): " + JSON.stringify(posts.map((p) => p.body.data.text)) + "; rows " + W.log().length);
}
{
  // THE MESSAGE, NOT THE BUTTONS (2026-11-05): the bar's whole textContent carries every button's label, shown or not -
  // the census found all 156 records it measured reading "... CANCEL OVERRIDE RELEASE LOW ...". What is posted is the
  // rung (#gb_rung) and the reason (#gb_why), as the operator read them.
  const { W, posts, $ } = world();
  const BUTTONS = " ROUTE ROUND HER NOW CONTINUE AT LOW SPEED PROCEED — I have assessed it CANCEL OVERRIDE "
                + "RELEASE LOW — BACK TO THE PLAN'S SPEED LEAVE IT HOLDING";
  const bar = $("#guardBar"), rung = $("#gb_rung"), why = $("#gb_why");
  const say = (r, w) => { rung.textContent = r; why.textContent = w; bar.textContent = r + w + BUTTONS; };
  // ⚠ AT PAGE START THE BAR HAS NO INLINE STYLE (2026-12-13): it is hidden by its stylesheet rule (.guardbar) and holds
  // the placeholder SLOW, so `display` is "" - and `display !== "none"` read that as a SHOWN SLOW: the session's first
  // client:guard record said so of a bar nobody could see. The page shows the bar with "block", never "", so that is
  // what a shown bar is here (this check used to model one as "", the defect's own premise).
  // PROVEN BY MUTATION (2026-12-13): the shown test put back as it was, and cut down to `!!text`, each -> 3.
  bar.style.display = ""; say("SLOW", "");
  W.logGuardChange(); W.logGuardChange();
  const atStart = posts.length;
  bar.style.display = "none";
  W.logGuardChange();
  const hidden = posts.length;
  bar.style.display = "block"; bar.className = "guardbar blind"; say("  GUARD BLIND\n", " 96.8 m off a keep-out ");
  W.logGuardChange(); W.logGuardChange();
  const shownOnce = posts.length;
  bar.className = "guardbar helm"; say("⚠ HELM", "the console would steer now");
  W.logGuardChange();
  bar.style.display = "none";
  W.logGuardChange();
  check("3. the guard bar is posted on CHANGE: nothing at page start (no inline style, the placeholder SLOW) or while "
        + "hidden, once when it shows (\"block\"), once when its rung changes, and once more when it hides again - its "
        + "MESSAGE, the rung and the reason with whitespace folded, and none of the buttons' labels the bar also holds",
        () => atStart === 0 && hidden === 0 && shownOnce === 1 && posts.length === 3 && posts.every((p) => p.body.kind === "guard")
              && posts[0].body.data.shown === true && posts[0].body.data.text === "GUARD BLIND 96.8 m off a keep-out"
              && posts[0].body.data.cls === "guardbar blind" && posts[1].body.data.cls === "guardbar helm"
              && posts[1].body.data.text === "⚠ HELM the console would steer now"
              && posts.every((p) => !/CANCEL OVERRIDE|PROCEED|RELEASE LOW|LEAVE IT HOLDING/.test(p.body.data.text))
              && posts[2].body.data.shown === false && posts[2].body.data.text === "",
        () => "at page start " + atStart + " post(s); " + posts.length + " in all: "
              + JSON.stringify(posts.map((p) => [p.body.data.shown, p.body.data.cls, p.body.data.text])));
}
{
  const { W, posts, S, mission, $ } = world();
  W.logLinesTick();                                    // idle: nothing
  S.run = "running"; W.logLinesTick();                 // running with no lines: nothing
  mission.lines = [{}];
  $("#v_runtime").textContent = " 1:00 · 2:00 left · 33% "; $("#v_surveydur").textContent = "5m @ survey";
  $("#v_approach").textContent = "1m @ high"; $("#v_wpt").textContent = "3 / 40"; $("#v_mission").textContent = "Run\n running";
  S.run = "idle"; W.logLinesTick();                    // lines drawn but nothing running: still nothing
  const before = posts.length;
  mission.lines = [{ a: { lat: 43, lon: -70 }, b: { lat: 43.001, lon: -70 }, frac: 0.6666 }];
  S.run = "running"; W.logLinesTick();
  check("4. the LINES tick posts only while a run is under way with lines - a plan drawn and idle posts nothing - carrying "
        + "the table (each row with the share of its coverage RUN, `done`, 2 dp - 2026-11-05) and the run-time readouts as "
        + "the cards show them (whitespace folded)",
        () => before === 0 && posts.length === 1 && posts[0].body.kind === "lines"
              && posts[0].body.data.lines.length === 1 && posts[0].body.data.lines[0].done === 0.67
              && posts[0].body.data.lines[0].len_m === 100 && posts[0].body.data.runtime === "1:00 · 2:00 left · 33%"
              && posts[0].body.data.survey === "5m @ survey" && posts[0].body.data.approach === "1m @ high"
              && posts[0].body.data.wpt === "3 / 40" && posts[0].body.data.mission === "Run running",
        () => posts.length + " post(s): " + JSON.stringify(posts[0] && posts[0].body.data).slice(0, 200));
}
check("5. the tickers are installed beside consoleHealth's: the guard bar every 2 s, the LINES table every 30 s",
      () => /setInterval\(logGuardChange, 2000\)/.test(H) && /setInterval\(logLinesTick, 30000\)/.test(H),
      "setInterval(logGuardChange, 2000) / setInterval(logLinesTick, 30000)");

// ── 6. THE PAGE'S OWN LOAD, ONCE A MINUTE (client:perf, 2026-12-13) ──────────────────────────────────────────────────
// The world's clocks: Date.now (the span, the lag, the time hidden) and performance.now (a frame's and a redraw's time).
function perfWorld(o) {
  o = o || {};
  const posts = [], warns = [], listeners = {}, observers = [];
  const env = { D: 1.8e12, P: 5000, vis: "visible", S: o.S || { run: "running" }, SUPERVISES: o.SUPERVISES !== false,
                sup: o.sup !== false, track: new Array(900) };
  const fetch = (url, opts) => { posts.push({ url, body: JSON.parse(opts.body) }); return { catch() {} }; };
  const Date = { now: () => env.D };
  const performance = { now: () => env.P };
  if (o.memory !== false) performance.memory = { usedJSHeapSize: 92.5 * 1048576 };
  const document = { get visibilityState() { return env.vis; }, addEventListener: (k, f) => { listeners[k] = f; } };
  let PerformanceObserver;
  if (o.observer === "throws") {
    PerformanceObserver = function () { throw new Error("not here"); };
    PerformanceObserver.supportedEntryTypes = ["longtask"];
  } else if (o.observer !== false) {
    PerformanceObserver = function (cb) { this.cb = cb; this.observe = (opts) => observers.push({ cb, opts }); };
    PerformanceObserver.supportedEntryTypes = ["mark", "longtask"];
  }
  const console = { warn: (...a) => warns.push(a.join(" ")), error: () => {} };
  // eslint-disable-next-line no-new-func
  const W = new Function("fetch", "Date", "performance", "document", "PerformanceObserver", "console", "env", `"use strict";
    const UIROLE = "main", CLIENT_ID = "tabPERF0001";
    const supervising = () => env.sup;
    ${decl(/^const PERF_LOG_MS = [^;]+;/m)}
    ${decl(/^let perfAcc = null;/m)}
    ${decl(/^let perfLongOk = false;/m)}
    ${["logClient", "recNum", "perfNow", "perfHidden", "perfReset", "perfFrameIn", "perfFrameOut", "perfRender", "perfGap",
       "perfVisibility", "perfLong", "perfStart"].map(grab).join("\n")}
    ${grab("perfTick").replace("function perfTick(now){", "function perfTick(now){ const S = env.S, SUPERVISES = env.SUPERVISES, track = env.track;")}
    return { perfStart, perfTick, perfFrameIn, perfFrameOut, perfRender, perfGap, perfVisibility, perfLong,
             longOk: () => perfLongOk, acc: () => perfAcc, PERF_LOG_MS };`)(fetch, Date, performance, document,
                                                                         PerformanceObserver, console, env);
  const frame = (ms, lag) => { const t0 = W.perfFrameIn({ type: "state", server_t: (env.D - lag) / 1000 }); env.P += ms; W.perfFrameOut(t0); };
  const redraw = (ms) => { const t0 = env.P; env.P += ms; W.perfRender(t0); };
  const flip = (vis) => { env.vis = vis; listeners.visibilitychange && listeners.visibilitychange(); };
  return { W, env, posts, warns, listeners, observers, frame, redraw, flip, perf: () => posts.filter((x) => x.body.kind === "perf").map((x) => x.body.data) };
}
const MIN = 60000;
const PERF_KEYS = ["span_s", "frames", "frame_ms_mean", "frame_ms_worst", "render_n", "render_ms_mean", "render_ms_worst", "long_n",
                   "long_ms", "long_worst_ms", "heap_mb", "lag_ms_min", "lag_ms_max", "timer_gap_ms_worst", "hidden_s", "role", "sup", "track"];
{
  const P = perfWorld();
  P.W.perfStart();
  const D0 = P.env.D;
  for (let i = 0; i < 240; i++) P.frame(i === 7 || i === 100 ? 40 : 4, 5 + (i % 26));       // two slow frames; lag 5..30 ms
  for (let i = 0; i < 260; i++) P.redraw(i === 50 ? 9 : 2);
  for (let i = 0; i < 100; i++) P.W.perfGap(i === 60 ? 2400 : 500);
  P.observers[0].cb({ getEntries: () => [{ duration: 60 }, { duration: 120 }, { duration: 1460 }] });
  const quietFrames = P.posts.length;
  P.env.D = D0 + 10000; P.flip("hidden");
  P.env.D = D0 + 30000; P.flip("visible");                                  // 20 s off the screen
  P.env.D = D0 + MIN;
  const r6 = P.W.perfTick();
  const want6 = { span_s: 60, frames: 240, frame_ms_mean: 4.3, frame_ms_worst: 40, render_n: 260, render_ms_mean: 2, render_ms_worst: 9,
                  long_n: 3, long_ms: 1640, long_worst_ms: 1460, heap_mb: 92.5, lag_ms_min: 5, lag_ms_max: 30,
                  timer_gap_ms_worst: 2400, hidden_s: 20, role: "main", sup: true, track: 900 };
  check("6. 240 frames, 260 redraws and the stall timer's ticks post NOTHING; the 60 s tick posts ONE client:perf - the "
        + "frames' mean and worst (two slow ones), the redraws', the long tasks fed to the observer, the heap, the stream's "
        + "least and greatest lag, the worst timer gap, 20 s hidden across two flips, the role, that it supervises, the "
        + "trail's length - its fields exactly these, in this order",
        () => quietFrames === 0 && P.perf().length === 1 && JSON.stringify(r6) === JSON.stringify(want6)
              && JSON.stringify(Object.keys(P.perf()[0])) === JSON.stringify(PERF_KEYS),
        () => "posts before the tick " + quietFrames + "; " + JSON.stringify(r6));

  P.env.D = D0 + 2 * MIN;
  const r6b = P.W.perfTick();
  check("6b. the next tick starts from ZERO - no frames or redraws (their mean and worst null, never 0), no long task (0: the "
        + "observer runs and saw none), no lag, no timer gap, nothing hidden",
        () => r6b && r6b.frames === 0 && r6b.frame_ms_mean === null && r6b.frame_ms_worst === null && r6b.render_n === 0
              && r6b.render_ms_mean === null && r6b.render_ms_worst === null && r6b.long_n === 0 && r6b.long_ms === 0
              && r6b.long_worst_ms === 0 && r6b.lag_ms_min === null && r6b.lag_ms_max === null
              && r6b.timer_gap_ms_worst === null && r6b.hidden_s === 0 && r6b.span_s === 60 && P.perf().length === 2,
        () => JSON.stringify(r6b));

  // late and hidden: a hidden tab's timer fires about once a minute, and late
  P.env.D = D0 + 2 * MIN + 150000;
  const r6d = P.W.perfTick();                                               // 150 s since the last
  P.env.D += 10000; P.flip("hidden");
  P.env.D += 50000;
  const r6d2 = P.W.perfTick();                                              // hidden 50 s of its 60, and still hidden
  P.env.D += MIN;
  const r6d3 = P.W.perfTick();                                              // hidden the whole minute
  P.env.D += 30000; P.flip("visible"); P.env.D += 30000;
  const r6d4 = P.W.perfTick();
  check("6c. a tick that fires late says the span it really covers (150 s); the time hidden is counted only while hidden, "
        + "across a tick - 50 s of a minute, then the whole of the next, then 30 s - and never while on screen",
        () => r6d && r6d.span_s === 150 && r6d.hidden_s === 0 && r6d2 && r6d2.hidden_s === 50 && r6d3 && r6d3.hidden_s === 60
              && r6d4 && r6d4.hidden_s === 30,
        () => JSON.stringify([r6d && r6d.span_s, r6d && r6d.hidden_s, r6d2 && r6d2.hidden_s, r6d3 && r6d3.hidden_s, r6d4 && r6d4.hidden_s]));

  // a second caller inside the minute
  P.env.D += 20000;
  const r6e = P.W.perfTick();
  check("6d. a second call inside the minute adds no record (the tick is gated on its span: half a minute)",
        () => r6e === null && P.perf().length === 6, () => "second call " + JSON.stringify(r6e) + "; records " + P.perf().length);
}
{
  const P = perfWorld({ observer: false, memory: false });
  P.W.perfStart();
  P.frame(4, 10);
  P.env.D += MIN;
  const r = P.W.perfTick();
  const T = perfWorld({ observer: "throws" });
  T.W.perfStart();
  T.env.D += MIN;
  const rt = T.W.perfTick();
  check("6e. a browser that offers no long-task observer and no heap figure: long_n, long_ms, long_worst_ms and heap_mb are "
        + "null, NEVER 0 (a null is not 'no load'); one whose observer throws is the same, said as a warning, nothing thrown; "
        + "one that offers it observes the long tasks",
        () => r && r.long_n === null && r.long_ms === null && r.long_worst_ms === null && r.heap_mb === null && r.frames === 1
              && P.W.longOk() === false && rt && rt.long_n === null && T.W.longOk() === false && T.warns.length === 1
              && (() => { const O = perfWorld(); O.W.perfStart(); return O.W.longOk() === true && O.observers.length === 1
                                                                  && O.observers[0].opts.type === "longtask" && typeof O.listeners.visibilitychange === "function"; })(),
        () => JSON.stringify([r, rt, T.warns]));
}
{
  const Q = perfWorld({ S: { run: "running", log_quiet: true } });
  Q.W.perfStart();
  Q.frame(4, 10);
  Q.env.D += MIN;
  const rq = Q.W.perfTick();
  Q.env.S = { run: "running", log_quiet: false };
  Q.frame(4, 10); Q.frame(4, 10);
  Q.env.D += MIN;
  const rq2 = Q.W.perfTick();
  const V = perfWorld({ SUPERVISES: false });                               // the controls window, or the read-only port
  V.W.perfStart();
  V.env.D += MIN;
  const rv = V.W.perfTick();
  const U = perfWorld({ sup: false });                                       // a chart window on the control port, not holding the post
  U.W.perfStart();
  U.env.D += MIN;
  const ru = U.W.perfTick();
  check("6f. nothing while the recording is quiet - the minute starts again all the same, so the next covers its own "
        + "frames - nothing from a window that cannot supervise (the controls window, the read-only port: SUPERVISES), "
        + "and a chart window on the control port that does not hold the post posts, saying so",
        () => rq === null && Q.perf().length === 1 && rq2 && rq2.frames === 2 && rq2.span_s === 60
              && rv === null && V.posts.length === 0 && ru && ru.sup === false && U.perf().length === 1,
        () => JSON.stringify({ quiet: rq, next: rq2 && rq2.frames, controls: rv, notHolding: ru && ru.sup }));
}
{
  const conn = grab("connect"), onf = grab("onFrame"), rnd = grab("render"), stall = grab("stallWatch");
  check("6g. WIRED: connect() starts it and sets ONE 60 s timer (perfStart, setInterval(perfTick, PERF_LOG_MS)) with no "
        + "catch of its own; onFrame times onState inside its try; render() times itself from its first line to its last; "
        + "stallWatch hands the gap of every tick; each behind a typeof, for the suites that lift them",
        () => /\n\s*perfStart\(\);/.test(conn) && (conn.match(/setInterval\(perfTick, PERF_LOG_MS\);/g) || []).length === 1
              && !/catch/.test(conn) && /PERF_LOG_MS = 60 \* 1000;/.test(H)
              && /try\{\s*const perfT0 = typeof perfFrameIn === "function" \? perfFrameIn\(m\) : null;[^\n]*\n\s*onState\(m\);\s*if\(perfT0 != null\) perfFrameOut\(perfT0\);/.test(onf)
              && /^function render\(\)\{\s*const perfT0 = typeof perfRender === "function" \? perfNow\(\) : null;/.test(rnd)
              && /if\(perfT0 != null\) perfRender\(perfT0\);\s*\}$/.test(rnd)
              && /stallLast = now;\s*if\(gap && typeof perfGap === "function"\) perfGap\(gap\);/.test(stall),
        () => "");
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
