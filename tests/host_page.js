// tests/host_page.js - the page says what the console's watch of this PC says: not kept awake, on battery, a sleep.
//
// The passage of 2026-12-12 lost half its record to the PC sleeping under the console, and nothing on the page said so.
// The console now holds its PC awake while she is armed or a run is in progress, and watches it (asv_console.py
// HostWatch; the console's half is tests/host_watch.py). Every frame carries its account, S.host - {awake, display, power,
// sleeps_on, asleep, gaps}, or null - and the page says it (hostCheck, at the end of onFrame):
//   * WHILE SHE IS ARMED, a red NOT KEPT AWAKE bar for `refused` and `dead`, an amber ON BATTERY bar for `power.ac`
//     false (null is not false) - in the ALERTS card, never a new pill on the top bar - each in the history once;
//   * ONCE PER ARM, in the history, what keep-awake does not stop: the lid, the power button, the hibernate at critical
//     battery - or that it is off, or not available here;
//   * AT A WAKE (`asleep` new, known by its `from`), ONE banner: in place of the page's own stall or tab-asleep banner for
//     the same event, whichever is heard of first, and a history note under an alarm - the stand-down's SUPERVISION LOST,
//     whose words now name the sleep themselves;
//   * AT THE STAND-DOWN'S END (7d-7g, 2027-01-01), when the frame stops carrying it, the alert comes down and ONE note
//     says how: released when the run that was held is running again, ended with the run it held otherwise;
//   * and the supervising chart page holds a Screen Wake Lock while a run is in progress: asked again when the page is
//     shown again, let go when the run ends, never on the read-only port, silent where the browser has none.
// DRIVEN: the page's own hostCheck and its helpers, the wake-lock tick, supHeldSay, stallWatch, supervisorSlept, the
// banner slot's functions, flashNote and alertCardTidy - with the card's surfaces, the history, the note line, the
// browser's navigator and document, and the clock stubbed. Nothing here starts a console, and nothing asks the PC for
// anything.
//
//   node tests/host_page.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//   ASV_HTML=<a copy of the page> ASV_APP=<a copy of the tree> node tests/host_page.js   # a mutation run
//
// PROVEN BY MUTATION (2026-12-13): 152 mutants, one a condition, a state or a word, each on a sidecar copy of the page
// (ASV_HTML, ASV_PLAYBACK) and never the page in place - 152 killed, none only by a crash, none survived. The 98 of the
// chart page, and the checks that caught them:
//   * a string or an array taken as a block (2)                                                  -> 1
//   * "this PC": the loopback range, [::1], the end anchor, a .localhost name, every page (5)   -> 8, 7b
//   * how long: tenths, a half to even (2 ways), the minute, the hour, below zero, NaN (7)      -> 5c, and the words
//   * the clock times: an end that is not a number given one, the wall clock's tail (2)         -> 5b, 8
//   * the wake's words: a stall or a wall-clock sleep said as a sleep, the stall's words, the
//     other PC's two, armed / running / paused not under way, what did not watch her (9)         -> 5, 5b, 8
//   * NOT KEPT AWAKE: the refused and dead branches and their words (4)                         -> 2, 2b
//   * ON BATTERY: `ac` null as a battery, no power block, an unknown level, the hibernate (4)   -> 3, 3b
//   * the arm lines: the lid, the button, OFF and its controls, not available, neither,
//     unread, the not-list, the hibernate clause in two lines (10)                              -> 4, 4b, 4c
//   * the bars: display '', rewritten every frame, 'Nothing standing' left up (3)                -> 2, 2b, 3
//   * covered: half the gap, a gap of no length, a start that is not a number (3)               -> 6b, 6c, 6d
//   * hostCheck: the two armed gates, the two once-flags and their resets, the arm line's once,
//     reset and block, the baseline and its block, the console's count for the time, the seen
//     update, the alarm, a fault said once, the wake lock outside the try (16)                  -> 1-5, 7, 9e, 10, 10c
//   * the wake lock: running, paused, supervising, visible, asked, unanswered, held, the
//     release, the next run, granted late, the browser's release, both answers clearing the
//     request, shown again, the listener, the try (16)                                          -> 9-9f, 10
//   * the card: alertCardTidy's two names, the two bars' CSS, the order (5)                      -> 2, 3, 10b, rec_pill 8b,
//                                                                                                   lock_transit 7
//   * the stand-down's cause: none, the two causes the pattern reads, the three it rewrites,
//     the other PC, "so no browser tab ...", the old words (9)                                   -> 7, 7b
//   * one event, one banner: the stall watch's and the tab-sleep watch's guards, onFrame (3)    -> 6b, 6c, 10, rec_pill 8
// The 54 of playback are caught by tests/playback_mission.js 8b-8g and tests/playback_cards.js 6 (the list is theirs).
//
// THE STAND-DOWN'S END, PROVEN BY MUTATION (2027-01-01): 10 mutants of supHeldSay and supHeldOver on a sidecar copy
// of the page, 10 killed by a named check, none only by a crash:
//   * every ending said as released (the page's one sentence before this)                       -> 7e
//   * every ending said as ended with its run                                                   -> 7d
//   * the run's number not asked (a new route reads as a Resume), its state not asked (2)     -> 7e
//   * the held run's number never kept                                                          -> 7d
//   * the banner left up, no note, a note on every frame after (3)                              -> 7d, 7e
//   * a page that never saw the stand-down saying its end                                       -> 7, 7d, 7e, 7f
//   * the not-paused words dropped, so Resume is named for a boat that is not paused          -> 7g
//
// NOTE: the page's script is <script type="module">, which runs STRICT; the functions are evaluated strict here.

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

const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const PY = fs.readFileSync(path.join(process.env.ASV_APP || path.join(__dirname, ".."), "asv_console.py"), "utf8").split("\r\n").join("\n");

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
  const start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
function decl(re) {
  const m = H.match(re);
  if (!m) throw new Error("test setup: declaration " + re + " not found (renamed?)");
  return m[0];
}
const flush = () => new Promise((r) => setImmediate(r));

// ── one chart page ────────────────────────────────────────────────────────────────────────────────────────────────────
const FUNCS = ["hostBlock", "hostPc", "hostDur", "hostSpan", "hostWakeWords", "hostAwakeWords", "hostBatteryWords",
  "hostArmWords", "hostBar", "hostSleepCovers", "hostCheck", "wakeLockWanted", "wakeLockTick", "wakeLockShown",
  "supHeldCause", "supHeldSay", "supHeldOver", "supervising", "showBanner", "takeDownBanner", "swapBanner", "sayUnlessAlarm", "flashNote",
  "alertCardTidy", "clockHMS", "stallWatch", "supervisorSlept"];
const SURFACES = ["guardBar", "trafficBar", "guardOffBar", "lockBar", "awakeBar", "batteryBar", "recBar", "encbanner", "note"];
const T = 1790300000;                          // when the PC went to sleep (epoch seconds)

// opts: hostname (the address the page was reached at), view (the read-only port), role ("controls"), navigator:
// "none" (no navigator at all) | "bare" (a navigator with no wakeLock) | "throws" (reading navigator.wakeLock throws) |
// undefined (a wake lock that grants)
function page(opts) {
  opts = opts || {};
  const mk = (display) => {
    const p = { style: { display }, writes: 0, _t: "" };
    Object.defineProperty(p, "textContent", { get() { return p._t; }, set(v) { p.writes++; p._t = String(v); } });
    return p;
  };
  const el = {};
  SURFACES.forEach((id) => { el["#" + id] = mk("none"); });
  el["#alertNone"] = mk("");
  const out = { history: [], notes: [], posts: [], errors: [] };
  const env = { clock: (T - 600) * 1000, visible: "visible" };
  const wl = { requests: 0, releases: 0, live: [], refuse: false, throws: false, type: null };
  const nav = opts.navigator === "none" ? undefined : opts.navigator === "bare" ? {}
    : opts.navigator === "throws" ? { get wakeLock() { throw new Error("the wake lock is blocked here"); } } : { wakeLock: { request(type) {
    wl.requests++; wl.type = type;
    if (wl.throws) throw new Error("the request threw");
    if (wl.refuse) return Promise.reject(new Error("NotAllowedError"));
    const ls = [];
    const s = { released: false,
                release() { if (!s.released) { s.released = true; wl.releases++; ls.forEach((f) => f()); } return Promise.resolve(); },
                addEventListener(ev, f) { if (ev === "release") ls.push(f); },
                drop() { if (!s.released) { s.released = true; ls.forEach((f) => f()); } } };   // the browser lets it go
    wl.live.push(s);
    return Promise.resolve(s);
  } } };
  const src = ['"use strict";',
    "const $ = (s) => el[s] || null;",
    "const Date = (() => { const R = globalThis.Date; return class extends R { static now() { return env.clock; } }; })();",
    "const document = { get visibilityState() { return env.visible; } };",
    "const location = { hostname: " + JSON.stringify(opts.hostname !== undefined ? opts.hostname : "localhost") + " };",
    "const console = { error: (...a) => { out.errors.push(a.map(String).join(' ')); }, warn: () => {} };",
    "const fetch = (url, o) => { out.posts.push(JSON.parse(o.body)); return Promise.resolve({ ok: true }); };",
    "const recordAction = (kind, label) => { out.history.push([kind, label]); };",
    "const showNote = (msg) => { out.notes.push(msg); };",
    "const stallContext = (gap) => ({ gap_ms: Math.round(gap) });",
    "const UIROLE = " + JSON.stringify(opts.role || "main") + ", CLIENT_ID = 'me';",
    "let supHolder = null, supPlanEnd = 0, mode = 'survey', S = {};",
    decl(/^const VIEW_PORT = [^;]*;/m).replace('"__ASV_LISTENER__"', JSON.stringify(opts.view ? "view" : "__ASV_LISTENER__")),
    decl(/^const SUPERVISES = [^;]*;/m),
    decl(/^const STALL_TICK_MS = [^;]*;/m), decl(/^let stallLast = [^;]*;/m),
    decl(/^const SUP_HELD_BANNER = [^;]*;/m), decl(/^let supHeldSaid = [^;]*;/m),
    decl(/^let hostArmSaid = [^;]*;/m), decl(/^let wakeLock = [^;]*;/m)]
    .concat(FUNCS.map(grab))
    .concat(["return { " + FUNCS.join(", ") + ", set: (s) => { S = s; }, holder: (h) => { supHolder = h; }, lock: () => wakeLock };"])
    .join("\n");
  // eslint-disable-next-line no-new-func
  const api = new Function("el", "env", "out", "navigator", src)(el, env, out, nav);
  const P = Object.assign({}, api, out, { el, env, wl,
    bar: (id) => el["#" + id], banner: () => (el["#encbanner"].style.display === "block" ? el["#encbanner"].textContent : ""),
    none: () => el["#alertNone"].style.display,
    frames(s, n) { api.set(s); for (let i = 0; i < (n || 1); i++) api.hostCheck(); return P; },
    // what the page's onFrame does for this, in its order: supHeldSay inside the frame's try, hostCheck in its tail
    frame(s) { api.set(s); api.supHeldSay(); api.hostCheck(); return P; } });
  return P;
}
const POWER = { ac: true, battery_pct: 87, charging: true, saver: false, left_s: null, no_battery: false };
const blk = (over) => Object.assign({ awake: "held", display: false, power: Object.assign({}, POWER), sleeps_on: ["lid", "power button"],
                                      asleep: null, gaps: 0 }, over || {});
const fr = (armed, host, over) => Object.assign({ type: "state", armed: !!armed, run: "idle", behavior: null, host }, over || {});
const battery = (pct) => Object.assign({}, POWER, { ac: false, battery_pct: pct, charging: false });
const slept = (from, to, how) => ({ from, to, s: Math.round((to - from) * 10) / 10, how: how || "suspend" });

// the words, for a page served from this PC
const REFUSED = "NOT KEPT AWAKE — Windows refused the console's request to keep this PC awake: it may sleep on its idle "
  + "timer while she is armed. Keep it in use, or set its sleep to Never.";
const DEAD = "NOT KEPT AWAKE — the console's watch of this PC has stopped: it may sleep on its idle timer while she is "
  + "armed, and a sleep would not be recorded.";
const BATT = (pct) => "ON BATTERY " + pct + " — this PC is not on mains power, and keep-awake does not stop Windows "
  + "hibernating it at critical battery. Put it on mains power while she is armed.";
const ARM = {
  both: "Closing the lid or pressing the power button puts this PC to sleep or off even while she is armed: keep-awake "
    + "can stop only its idle timer - not the lid or the power button, and not Windows hibernating it at critical battery.",
  lid: "Closing the lid puts this PC to sleep or off even while she is armed: keep-awake can stop only its idle timer - not "
    + "the lid, and not Windows hibernating it at critical battery.",
  button: "Pressing the power button puts this PC to sleep or off even while she is armed: keep-awake can stop only its idle "
    + "timer - not the power button, and not Windows hibernating it at critical battery.",
  neither: "Keep-awake can stop only the idle timer of this PC: even while she is armed, Windows hibernates it at critical battery.",
  unread: "What the lid and the power button do on this PC could not be read. Keep-awake can stop only its idle timer - not "
    + "the lid, not the power button, and not Windows hibernating it at critical battery.",
  off: "Keep-awake is OFF (--no-keep-awake): this PC may sleep on its idle timer while she is armed, and closing the lid or "
    + "pressing the power button puts it to sleep or off.",
  offNeither: "Keep-awake is OFF (--no-keep-awake): this PC may sleep on its idle timer while she is armed.",
  unavailable: "Keep-awake is not available on this PC: its own sleep settings apply while she is armed.",
};
const UNWATCHED = ", and no clearance guard or speed governor watched her meanwhile. Read the chart and the Mission Status "
  + "card before relying on the console again.";

(async () => {
  console.log("The page says what the console's watch of this PC says:");
  const P0 = page();
  const hms = (s) => P0.clockHMS(s * 1000);

  // ── 1. NO BLOCK ─────────────────────────────────────────────────────────────────────────────────────────────────────
  const N = page();
  N.frames({ type: "state", armed: true, run: "running" }, 3);
  N.frames(fr(true, null, { run: "running" }), 3);
  N.frames(fr(true, "10.0.0.5", { run: "running" }), 3);              // an older console's `host`: the link's address
  N.frames(fr(true, [], { run: "running" }), 3);
  check("1. a frame with no `host`, a null one, a string one (the link's address, as an older console sent it) and an "
        + "array: nothing is shown, nothing said, nothing thrown - even while she is armed and running",
        () => N.history.length === 0 && N.notes.length === 0 && N.banner() === "" && N.errors.length === 0
              && N.bar("awakeBar").style.display === "none" && N.bar("batteryBar").style.display === "none" && N.none() === ""
              && N.hostBlock({ host: "10.0.0.5" }) === null && N.hostBlock({ host: [] }) === null && N.hostBlock(null) === null,
        () => N.history.length + " in the history, " + N.notes.length + " notes, banner '" + N.banner() + "', "
              + N.errors.length + " errors");

  // ── 2. EVERY STATE OF `awake`, ARMED AND DISARMED ────────────────────────────────────────────────────────────────────
  const STATES = ["held", "idle", "off", "unavailable", "refused", "dead"];
  const grid = [];
  for (const awake of STATES) for (const armed of [true, false]) {
    const W = page();
    W.frames(fr(armed, blk({ awake })), 12);
    const want = armed && awake === "refused" ? REFUSED : armed && awake === "dead" ? DEAD : "";
    const bar = W.bar("awakeBar");
    const said = W.history.filter(([k, l]) => k === "banner" && /^NOT KEPT AWAKE/.test(l)).length;
    grid.push({ awake, armed, ok: bar.textContent === want && bar.style.display === (want ? "block" : "none")
                                  && said === (want ? 1 : 0) && W.none() === (want ? "none" : ""), shown: bar.style.display, said });
  }
  check("2. each state of `awake`, armed and disarmed: the red NOT KEPT AWAKE bar only for `refused` and `dead`, only while "
        + "she is armed, in the words of each, display 'block' (never ''), 'Nothing standing' hidden while it is up - and "
        + "in the history ONCE in twelve frames",
        () => grid.every((g) => g.ok),
        () => grid.filter((g) => !g.ok).map((g) => g.awake + (g.armed ? " armed" : " disarmed") + ": '" + g.shown + "', said "
                                                   + g.said).join("; ") || "12 of 12");

  const R = page();
  R.frames(fr(true, blk({ awake: "refused" })), 5);
  const r1 = R.bar("awakeBar").writes;
  R.frames(fr(true, blk({ awake: "refused" })), 20);
  const rWrites = R.bar("awakeBar").writes - r1;
  R.frames(fr(true, blk({ awake: "dead" })), 3);
  const deadText = R.bar("awakeBar").textContent;
  R.frames(fr(false, blk({ awake: "dead" })), 2);
  const downShown = R.bar("awakeBar").style.display, downNone = R.none();
  R.frames(fr(true, blk({ awake: "dead" })), 2);
  const kept = R.history.filter(([k, l]) => /^NOT KEPT AWAKE/.test(l)).map(([k, l]) => k + ":" + (l === REFUSED ? "refused" : l === DEAD ? "dead" : "?"));
  check("2b. the bar is written when its words change, not on every frame; refused then dead is said again in the history; "
        + "disarming takes it down and 'Nothing standing' comes back; the next arm that finds it so says it again, though it "
        + "is what was said before the disarm",
        () => rWrites === 0 && deadText === DEAD && downShown === "none" && downNone === ""
              && kept.join(",") === "banner:refused,banner:dead,banner:dead",
        () => "rewritten " + rWrites + " time(s) in 20 frames; after the arm: '" + downShown + "'; history " + kept.join(","));

  // ── 3. ON BATTERY ─────────────────────────────────────────────────────────────────────────────────────────────────────
  const B = page();
  B.frames(fr(true, blk({ power: battery(34) })), 6);
  const b1 = { text: B.bar("batteryBar").textContent, shown: B.bar("batteryBar").style.display, none: B.none() };
  B.frames(fr(true, blk({ power: battery(33) })), 6);
  const b2 = B.bar("batteryBar").textContent;
  const bSaid = B.history.filter(([k, l]) => /^ON BATTERY/.test(l));
  B.frames(fr(true, blk({ power: Object.assign({}, POWER) })), 2);
  const bMains = B.bar("batteryBar").style.display;
  B.frames(fr(true, blk({ power: battery(30) })), 2);
  const bAgain = B.history.filter(([k, l]) => /^ON BATTERY/.test(l)).length;
  check("3. off mains power while she is armed: the amber ON BATTERY bar with the level, saying that keep-awake does not stop "
        + "the hibernate at critical battery; the level follows the battery, but the history has it once a spell; back on "
        + "mains it comes down; off mains again it is said again",
        () => b1.text === BATT("34%") && b1.shown === "block" && b1.none === "none" && b2 === BATT("33%")
              && bSaid.length === 1 && bSaid[0][0] === "banner" && bSaid[0][1] === BATT("34%") && bMains === "none" && bAgain === 2,
        () => JSON.stringify(b1).slice(0, 90) + "; said " + bSaid.length + " then " + bAgain);

  const battCase = (armed, power) => { const W = page(); W.frames(fr(armed, blk({ power })), 3);
    return { shown: W.bar("batteryBar").style.display, text: W.bar("batteryBar").textContent, said: W.history.filter(([k, l]) => /^ON BATTERY/.test(l)).length,
             errors: W.errors.length }; };
  const bNull = battCase(true, Object.assign({}, POWER, { ac: null, battery_pct: null })), bTrue = battCase(true, Object.assign({}, POWER));
  const bNone = battCase(true, null), bDisarmed = battCase(false, battery(20)), bUnknown = battCase(true, battery(null));
  check("3b. `ac` null is a source that cannot be read, not a battery: no bar; nor on mains, nor with no power reading at all, "
        + "nor while she is disarmed - and none of them a fault; a battery whose level is unknown says so",
        () => [bNull, bTrue, bNone, bDisarmed].every((c) => c.shown === "none" && c.said === 0)
              && [bNull, bTrue, bNone, bDisarmed, bUnknown].every((c) => c.errors === 0)
              && bUnknown.shown === "block" && bUnknown.text === BATT("(level unknown)"),
        () => JSON.stringify({ null: bNull.shown, mains: bTrue.shown, none: bNone.shown, disarmed: bDisarmed.shown, unknown: bUnknown.text.slice(0, 30) }));

  // ── 4. ONCE PER ARM ───────────────────────────────────────────────────────────────────────────────────────────────────
  const A = page();
  A.frames(fr(false, blk()), 4);
  const aDisarmed = A.history.length;
  A.frames(fr(true, blk({ awake: "idle" })), 1);          // the first armed frame, before the watch's next pass
  A.frames(fr(true, blk()), 20);
  const aOnce = A.history.slice();
  A.frames(fr(false, blk()), 3);
  A.frames(fr(true, blk()), 5);
  check("4. once per arm, in the history: what keep-awake does not stop - here the lid and the power button, and the "
        + "hibernate at critical battery - said on the first armed frame (whether or not it reads `held` yet), not again in "
        + "twenty frames, and again at the next arm",
        () => aDisarmed === 0 && aOnce.length === 1 && aOnce[0][0] === "banner" && aOnce[0][1] === ARM.both
              && A.history.length === 2 && A.history[1][1] === ARM.both,
        () => aDisarmed + " while disarmed; " + aOnce.length + " in the first arm; " + A.history.length + " after the second: "
              + (aOnce[0] ? aOnce[0][1].slice(0, 60) : "nothing"));

  const armWords = (host) => { const W = page(); W.frames(fr(true, host), 3); return W.history.map(([k, l]) => l); };
  const words4b = {
    lid: armWords(blk({ sleeps_on: ["lid"] })), button: armWords(blk({ sleeps_on: ["power button"] })),
    neither: armWords(blk({ sleeps_on: [] })), unread: armWords(blk({ sleeps_on: null })),
    off: armWords(blk({ awake: "off" })), offNeither: armWords(blk({ awake: "off", sleeps_on: [] })),
    unavailable: armWords(blk({ awake: "unavailable", sleeps_on: null, power: null })),
  };
  check("4b. the line follows what the console read: the lid alone, the power button alone, neither (the battery still), "
        + "settings that could not be read (all three named), keep-awake OFF (and the controls), and not available here",
        () => Object.keys(words4b).every((k) => words4b[k].length === 1 && words4b[k][0] === ARM[k]),
        () => Object.keys(words4b).filter((k) => !(words4b[k].length === 1 && words4b[k][0] === ARM[k]))
                .map((k) => k + ": " + JSON.stringify(words4b[k]).slice(0, 80)).join(" | ") || "7 of 7");

  const L = page();
  L.frames(fr(true, null), 4);
  const lNull = L.history.length;
  L.frames(fr(true, blk()), 3);
  check("4c. armed with no block, nothing is said; the first frame that carries one while she is still armed says it - as a "
        + "page loaded in the middle of a run does",
        () => lNull === 0 && L.history.length === 1 && L.history[0][1] === ARM.both,
        () => lNull + " then " + L.history.length);

  // ── 5. A WAKE ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  const old = slept(T - 7200, T - 7100);
  const nap = slept(T, T + 60);
  const K = page();
  K.frames(fr(true, blk({ asleep: old, gaps: 1 }), { run: "running" }), 3);
  const kBase = K.banner();
  K.frames(fr(true, blk({ asleep: nap, gaps: 2 }), { run: "running" }), 1);
  const kSaid = K.banner(), kHist = K.history.filter(([k, l]) => /WAS ASLEEP/.test(l)).length;
  K.frames(fr(true, blk({ asleep: nap, gaps: 2 }), { run: "running" }), 12);
  const kAfter = K.history.filter(([k, l]) => /WAS ASLEEP/.test(l)).length;
  K.el["#encbanner"].style.display = "none";                // the operator's next command, say, took the slot
  K.frames(fr(true, blk({ asleep: nap, gaps: 2 }), { run: "running" }), 3);
  const kNotAgain = K.banner();
  const nap2 = slept(T + 900, T + 1000);
  K.frames(fr(true, blk({ asleep: nap2, gaps: 3 }), { run: "running" }), 1);
  const kNext = K.banner();
  // the console restarted under the page: its count starts again, and its first sleep is news all the same
  const KR = page();
  KR.frames(fr(true, blk({ asleep: null, gaps: 0 }), { run: "running" }), 1);
  KR.frames(fr(true, blk({ asleep: nap, gaps: 1 }), { run: "running" }), 1);
  KR.el["#encbanner"].style.display = "none";
  KR.frames(fr(true, blk({ asleep: null, gaps: 0 }), { run: "running" }), 2);
  const kRestart = KR.banner();
  KR.frames(fr(true, blk({ asleep: slept(T + 2000, T + 2030), gaps: 1 }), { run: "running" }), 1);
  const kRestartSaid = KR.banner();
  // a page whose first frames carry no account: the first that does is what the page finds, not news
  const K0 = page();
  K0.frames(fr(true, null, { run: "running" }), 2);
  K0.frames(fr(true, blk({ asleep: old, gaps: 1 }), { run: "running" }), 2);
  const WAKE = "⚠ THIS PC WAS ASLEEP for 1 min 0 s (" + hms(T) + " to " + hms(T + 60) + "): the console did not run" + UNWATCHED;
  check("5. a wake is said ONCE, by its `from`: not the sleep the first frame with an account already carries (what a page "
        + "finds when it loads is not news), once for the next, never again for a later frame that still carries it, again "
        + "for the sleep after - and for a restarted console's first, whose count starts again",
        () => kBase === "" && kSaid === WAKE && kHist === 1 && kAfter === 1 && kNotAgain === ""
              && kNext === "⚠ THIS PC WAS ASLEEP for 1 min 40 s (" + hms(T + 900) + " to " + hms(T + 1000) + "): the console did not run" + UNWATCHED
              && kRestart === "" && kRestartSaid === "⚠ THIS PC WAS ASLEEP for 30 s (" + hms(T + 2000) + " to " + hms(T + 2030) + "): the console did not run" + UNWATCHED
              && K0.banner() === "" && K0.history.filter(([k, l]) => /WAS ASLEEP/.test(l)).length === 0,
        () => "first '" + kBase + "'; then " + kSaid.slice(0, 70) + "; in the history " + kHist + " then " + kAfter + "; at the next: "
              + kNext.slice(0, 40) + "; after a restart '" + kRestart + "' then '" + kRestartSaid.slice(0, 40) + "'; no account first: '"
              + K0.banner().slice(0, 40) + "'");

  const wake = (host, frame) => { const W = page(host ? { hostname: host } : {}); W.frames(fr(false, blk({ asleep: null })), 1);
    W.frames(frame, 1); return W.banner(); };
  const wIdle = wake(null, fr(false, blk({ asleep: nap, gaps: 1 })));
  const wPaused = wake(null, fr(false, blk({ asleep: nap, gaps: 1 }), { run: "paused" }));
  const wRunning = wake(null, fr(false, blk({ asleep: nap, gaps: 1 }), { run: "running" }));
  const wStall = wake(null, fr(true, blk({ asleep: slept(T, T + 41.2, "stall"), gaps: 1 })));
  const wWall = wake(null, fr(true, blk({ asleep: slept(T, T + 60, "wall"), gaps: 1 })));
  const wNoTimes = wake(null, fr(true, blk({ asleep: { from: T, to: null, s: 60, how: "suspend" }, gaps: 1 })));
  check("5b. the words: disarmed and idle it is what happened and when; armed or under way (running or paused) it says that "
        + "nothing watched her; a stall is the console's, not a sleep; a sleep read off the wall clock is PROBABLY one; a "
        + "time that is not a number gives no clock times rather than a made-up one",
        () => wIdle === "⚠ THIS PC WAS ASLEEP for 1 min 0 s (" + hms(T) + " to " + hms(T + 60) + "): the console did not run."
              && wPaused === "⚠ THIS PC WAS ASLEEP for 1 min 0 s (" + hms(T) + " to " + hms(T + 60) + "): the console did not run" + UNWATCHED
              && wRunning === wPaused
              && wStall === "⚠ THE CONSOLE STALLED for 41 s (" + hms(T) + " to " + hms(T + 41.2) + "): it did not run" + UNWATCHED
              && wWall === "⚠ THIS PC WAS PROBABLY ASLEEP for 1 min 0 s (" + hms(T) + " to " + hms(T + 60) + ", by its wall clock): the console did not run" + UNWATCHED
              && wNoTimes === "⚠ THIS PC WAS ASLEEP for 1 min 0 s: the console did not run" + UNWATCHED,
        () => [wIdle, wPaused, wRunning, wStall, wWall, wNoTimes].map((w) => w.slice(0, 64)).join(" | "));

  const DUR = [[4.2, "4.2 s"], [9.96, "10.0 s"], [10, "10 s"], [41, "41 s"], [59.4, "59 s"], [60, "1 min 0 s"], [60.5, "1 min 0 s"],
               [61.5, "1 min 2 s"], [3492.4, "58 min 12 s"], [3600, "1 h 0 min"], [7380, "2 h 3 min"], [-3, "0.0 s"], [NaN, "0.0 s"], [null, "0.0 s"]];
  const durBad = DUR.filter(([s, w]) => P0.hostDur(s) !== w);
  check("5c. how long, as the console says it (_host_dur): tenths under ten seconds, whole seconds under a minute, minutes and "
        + "seconds under an hour, hours and minutes - a half rounded to even, as Python rounds",
        () => durBad.length === 0,
        () => durBad.map(([s, w]) => s + " -> '" + P0.hostDur(s) + "' not '" + w + "'").join("; ") || DUR.length + " of " + DUR.length);

  // ── 6. ONE EVENT, ONE BANNER: THE PAGE'S OWN STALL AND SLEEP BANNERS ─────────────────────────────────────────────────
  // the page's stall watch heard of it first: its banner stands, and the host's word takes its place
  const c0 = (T - 0.4) * 1000, c1 = (T + 60.3) * 1000;        // the page's own gap spans the PC's sleep
  const S1 = page();
  S1.env.clock = c0; S1.frames(fr(true, blk(), { run: "running" }), 1); S1.stallWatch();
  S1.env.clock = c1; S1.stallWatch();
  const s1Stall = S1.banner();
  S1.frames(fr(true, blk({ asleep: nap, gaps: 1 }), { run: "running" }), 1);
  check("6. ONE EVENT, ONE BANNER - the page's stall watch heard of it first: its STOPPED RESPONDING banner stood, and the "
        + "host's word took its place; the stall is still recorded",
        () => /^⚠ THE PAGE STOPPED RESPONDING for 60\.7 s/.test(s1Stall) && S1.banner() === WAKE
              && S1.posts.filter((p) => p.kind === "page_stall").length === 1,
        () => "stall banner '" + s1Stall.slice(0, 44) + "', then '" + S1.banner().slice(0, 44) + "'");

  // the host's word first: the stall watch then says nothing of a gap the sleep covers, and records it all the same
  const S2 = page();
  S2.env.clock = c0; S2.frames(fr(true, blk(), { run: "running" }), 1); S2.stallWatch();
  S2.env.clock = c1; S2.frames(fr(true, blk({ asleep: nap, gaps: 1 }), { run: "running" }), 1);
  const s2Host = S2.banner();
  S2.stallWatch();
  check("6b. ... and the other order: the host's word first, and the stall watch then raises NOTHING over it for a gap the "
        + "sleep covers - the page_stall record is still written",
        () => s2Host === WAKE && S2.banner() === WAKE && !S2.history.some(([k, l]) => /STOPPED RESPONDING/.test(l))
              && S2.posts.filter((p) => p.kind === "page_stall").length === 1,
        () => "after the stall watch: '" + S2.banner().slice(0, 50) + "'; stall records " + S2.posts.filter((p) => p.kind === "page_stall").length);

  // the supervising tab's sleep watch (the tab went off screen first), both orders
  const Z1 = page();
  Z1.frames(fr(true, blk(), { run: "running" }), 1);
  Z1.env.clock = c1; Z1.supervisorSlept(c1 - c0, true);
  const z1Tab = Z1.banner();
  Z1.frames(fr(true, blk({ asleep: nap, gaps: 1 }), { run: "running" }), 1);
  const Z2 = page();
  Z2.frames(fr(true, blk(), { run: "running" }), 1);
  Z2.env.clock = c1; Z2.frames(fr(true, blk({ asleep: nap, gaps: 1 }), { run: "running" }), 1);
  Z2.supervisorSlept(c1 - c0, true);
  check("6c. the same with the supervising tab's sleep watch: its THIS TAB WAS ASLEEP banner gives way to the host's word, "
        + "and heard of second it says nothing - the tab slept because the PC under it did - and still writes page_asleep",
        () => /^⚠ THIS TAB WAS ASLEEP for 61 s/.test(z1Tab) && Z1.banner() === WAKE && Z2.banner() === WAKE
              && !Z2.history.some(([k, l]) => /THIS TAB WAS ASLEEP/.test(l)) && Z2.posts.filter((p) => p.kind === "page_asleep").length === 1,
        () => "'" + z1Tab.slice(0, 30) + "' then '" + Z1.banner().slice(0, 30) + "'; second: '" + Z2.banner().slice(0, 30) + "'");

  // a page stall the PC's last sleep does not cover is the page's own, and is said as it always was
  const S3 = page();
  S3.env.clock = (T + 7200) * 1000; S3.frames(fr(true, blk({ asleep: nap, gaps: 1 }), { run: "running" }), 1); S3.stallWatch();
  S3.env.clock += 9000; S3.stallWatch();
  const Z3 = page();
  Z3.frames(fr(true, blk({ asleep: nap, gaps: 1 }), { run: "running" }), 1);
  Z3.env.clock = (T + 7200) * 1000; Z3.supervisorSlept(40000, true);
  const half = page();                                          // a sleep that overlaps the page's gap by less than half
  half.frames(fr(true, blk({ asleep: slept(T, T + 10) }), { run: "running" }), 1);
  const noFrom = page();
  noFrom.frames(fr(true, blk({ asleep: { from: null, to: T + 60, s: 60, how: "suspend" } }), { run: "running" }), 1);
  check("6d. a stall or a tab's sleep the PC's last sleep does not cover - long after it, or overlapping less than half the "
        + "page's gap - is said as it always was; a gap of no length, and a sleep whose start is not a number, cover nothing",
        () => /^⚠ THE PAGE STOPPED RESPONDING for 9\.0 s/.test(S3.banner()) && /^⚠ THIS TAB WAS ASLEEP for 40 s/.test(Z3.banner())
              && half.hostSleepCovers((T + 5) * 1000, (T + 5) * 1000 + 10001) === false
              && half.hostSleepCovers((T + 5) * 1000, (T + 5) * 1000 + 9999) === true
              && half.hostSleepCovers((T + 5) * 1000, (T + 5) * 1000) === false && noFrom.hostSleepCovers(c0, c1) === false,
        () => "'" + S3.banner().slice(0, 40) + "' / '" + Z3.banner().slice(0, 30) + "'");

  // ── 7. UNDER AN ALARM, AND THE STAND-DOWN'S OWN WORDS ─────────────────────────────────────────────────────────────────
  const span = "(" + hms(T) + " to " + hms(T + 60) + ")";
  const WHY = (cause) => "SUPERVISION LOST - the way is off and the plan is held. " + (cause ? cause + ": no" : "No")
    + " browser tab has supervised for 66 s, so no clearance guard or speed governor has been running. Press Resume when a "
    + "chart window is back and you have looked at the water.";
  const CAUSE = { suspend: "THIS PC WAS ASLEEP for 1 min 0 s " + span + " and the console did not run",
                  wall: "THIS PC WAS PROBABLY ASLEEP for 1 min 0 s (" + hms(T) + " to " + hms(T + 60) + ", by its wall clock) and the console did not run",
                  stall: "THE CONSOLE STALLED for 41 s (" + hms(T) + " to " + hms(T + 41) + ")" };
  const held = (cause) => ({ t: T + 61, why: WHY(cause), paused: true });
  const SUP = (because) => "⚠⚠ SUPERVISION LOST — this console took the way off at " + hms(T + 61) + " because " + because
    + ": the clearance guard and the speed governor run in the page, and neither was running anywhere. The plan and her "
    + "place in it are held. Look at the water, then press Resume. She does not carry on by herself.";
  const X1 = page();
  X1.frame(fr(true, blk(), { run: "paused" }));
  X1.frame(fr(true, blk({ asleep: nap, gaps: 1 }), { run: "paused", supervisor_held: held(CAUSE.suspend) }));
  const X2 = page();
  X2.frame(fr(true, blk(), { run: "running" }));
  X2.frame(fr(true, blk({ asleep: nap, gaps: 1 }), { run: "running" }));
  const x2First = X2.banner();
  X2.frame(fr(true, blk({ asleep: nap, gaps: 1 }), { run: "paused", supervisor_held: held(CAUSE.suspend) }));
  const supSuspend = SUP("this PC was asleep for 1 min 0 s " + span + " and the console did not run, so no browser tab was supervising her");
  check("7. the stand-down heard of first (it ticks before the watch's next pass, and names the sleep itself): SUPERVISION LOST "
        + "stands, and the host's word is a history note under it; heard of second, the stand-down's alarm takes the host's "
        + "banner's place - one banner standing either way, and it names the sleep",
        () => X1.banner() === supSuspend && X1.notes.length === 1 && X1.notes[0] === WAKE
              && X1.history.some(([k, l]) => k === "note" && l === X1.notes[0]) && !X1.history.some(([k, l]) => k === "banner" && /^⚠ THIS PC/.test(l))
              && x2First === WAKE && X2.banner() === supSuspend,
        () => "first: '" + X1.banner().slice(0, 60) + "', notes " + X1.notes.length + "; second: '" + x2First.slice(0, 24) + "' then '"
              + X2.banner().slice(0, 24) + "'");

  const supWords = (cause, host) => { const W = page(host ? { hostname: host } : {}); W.frame(fr(true, blk(), { run: "paused", supervisor_held: held(cause) })); return W.banner(); };
  const supWall = supWords(CAUSE.wall), supStall = supWords(CAUSE.stall), supOld = supWords(null), supRemote = supWords(CAUSE.suspend, "192.168.1.20");
  check("7b. the stand-down's banner names what the console named, in the page's voice: a sleep, a sleep by the wall clock, "
        + "a stall; with no cause named it is word for word what it was; a page reached from another PC says the console's PC",
        () => supWall === SUP("this PC was probably asleep for 1 min 0 s (" + hms(T) + " to " + hms(T + 60) + ", by its wall clock) and the console did not run, so no browser tab was supervising her")
              && supStall === SUP("the console stalled for 41 s (" + hms(T) + " to " + hms(T + 41) + "), so no browser tab was supervising her")
              && supOld === SUP("no browser tab was supervising her")
              && supRemote === SUP("the console's PC was asleep for 1 min 0 s " + span + " and the console did not run, so no browser tab was supervising her"),
        () => [supWall, supStall, supOld, supRemote].map((w) => w.slice(60, 120)).join(" | "));

  const causeFn = PY.match(/def host_gap_cause\(g\):[\s\S]*?\n\n/), downFn = PY.match(/def _take_the_way_off\(self[\s\S]*?ENGINE\.pause\(why/);
  check("7c. the console's words the page reads are still the console's: host_gap_cause begins each cause as the page expects "
        + "(THIS PC WAS ASLEEP / THIS PC WAS PROBABLY ASLEEP / THE CONSOLE STALLED), and the stand-down puts it after "
        + "\"held. \" and before \": no browser tab\"",
        () => !!causeFn && /return "THIS PC WAS ASLEEP for %s %s\) and the console did not run"/.test(causeFn[0])
              && /"THIS PC WAS PROBABLY ASLEEP for %s %s, by its wall clock\) and the console did not run"/.test(causeFn[0])
              && /return "THE CONSOLE STALLED for %s %s\)"/.test(causeFn[0])
              && !!downFn && /"SUPERVISION LOST - the way is off and the plan is held\. %s browser tab has supervised/.test(downFn[0])
              && /\(host_gap_cause\(gap\) \+ ": no"\) if named else "No"/.test(downFn[0]),
        () => "host_gap_cause " + (causeFn ? "found" : "MISSING") + ", _take_the_way_off " + (downFn ? "found" : "MISSING"));

  // ── 7d-7g. THE STAND-DOWN'S END (2027-01-01) ──────────────────────────────────────────────────────────────────────
  // The console ends its latch with the pause it is about (Engine.run's setter), so the alert comes down on the frame
  // after a Stop, an E-STOP, a disarm, a Reset, a lost link or a new route, as it does after a Continue. The note says
  // which of the two it was: the same run running again was RELEASED, and anything else ended with its run.
  const RELEASED = "Supervision is back and the stand-down is released.";
  const ENDED = "The supervision stand-down ended with the run it held.";
  const ended = (after) => {
    const W = page();
    W.frame(fr(true, blk(), { run: "paused", run_seq: 7, supervisor_held: held(null) }));
    const up = W.banner().indexOf("⚠⚠ SUPERVISION LOST — ") === 0;
    W.frame(fr(true, blk(), Object.assign({ run_seq: 7 }, after)));
    W.frame(fr(true, blk(), Object.assign({ run_seq: 7 }, after)));           // and the frame after says nothing more
    return { up, banner: W.banner(), notes: W.notes.slice(), inHistory: W.history.filter(([k]) => k === "note").map(([, l]) => l) };
  };
  const one = (r, words) => r.up && r.banner === "" && r.notes.length === 1 && r.notes[0] === words
                            && r.inHistory.length === 1 && r.inHistory[0] === words;
  const cont = ended({ run: "running" });
  check("7d. a CONTINUE - the run that was held, running again - takes SUPERVISION LOST down and says it was released, "
        + "once, in the history too",
        () => one(cont, RELEASED), () => JSON.stringify(cont));
  const stopd = ended({ run: "stopped" }), idled = ended({ armed: false, run: "idle" }),
        routed = ended({ run: "running", run_seq: 8, behavior: "goto" });
  check("7e. a STOP (stopped), an E-STOP, a disarm or a Reset (idle) and a NEW ROUTE (running, but another run) each "
        + "take it down as well, and the note does not call a stopped boat released: it ended with the run it held",
        () => one(stopd, ENDED) && one(idled, ENDED) && one(routed, ENDED),
        () => JSON.stringify({ stopd, idled, routed }));
  const W7 = page();
  W7.frame(fr(true, blk(), { run: "paused", run_seq: 7, supervisor_held: held(null) }));
  W7.frame(fr(true, blk(), { run: "paused", run_seq: 7, supervisor_held: held(null) }));
  const standing = [W7.banner().indexOf("⚠⚠ SUPERVISION LOST — ") === 0, W7.notes.length];
  const fresh = page();
  fresh.frame(fr(true, blk(), { run: "stopped", run_seq: 7 }));
  check("7f. while the latch stands the banner stands and nothing is noted; and a page that never saw the stand-down "
        + "says nothing of its end",
        () => standing[0] === true && standing[1] === 0 && fresh.banner() === "" && fresh.notes.length === 0,
        () => JSON.stringify({ standing, fresh: [fresh.banner(), fresh.notes] }));
  const elder = page();
  elder.frame(fr(true, blk(), { run: "stopped", run_seq: 7, supervisor_held: { t: T + 61, why: WHY(null), paused: false } }));
  check("7g. a console from before this, still running, whose latch outlived the pause: the banner does not tell the "
        + "operator to press Resume for a boat that is not paused",
        () => elder.banner() === "⚠⚠ SUPERVISION LOST — this console took the way off at " + hms(T + 61)
              + " because no browser tab was supervising her: the clearance guard and the speed governor run in the page, "
              + "and neither was running anywhere. The plan and her place in it are held. She is no longer paused, so "
              + "Resume is not what she needs; command her from here.",
        () => elder.banner().slice(-120));
  // 7h (2027-01-02). THE WORDS NAMED A BUTTON THE PAGE DOES NOT HAVE: the banner said "press Continue", the console's
  // refusal "press CONTINUE THE SURVEY on the SUPERVISION LOST alert". The one button is Pause, which reads Resume while
  // she is paused; Continue, beside Start, is for a survey broken off or a passage, and releases nothing here.
  const label = (/\$\("#b_pause"\)\.textContent = held \? "([^"]+)" : "Pause";/.exec(H) || [])[1];
  const said = PY.replace(/"\s*\n\s*"/g, "");               // (a Python sentence written over several lines, as one)
  const words = { banner: SUP("x"), page: (/"([^"]*then press [^"]*)"/.exec(grab("supHeldSay")) || [])[1],
                  refusal: (/SUPERVISOR_HELD_REFUSAL = \("([^"]*)"\)/.exec(said) || [])[1],
                  note: (/why = \("(SUPERVISION LOST - [^"]*)"/.exec(said) || [])[1],
                  back: (/"([^"]*She stays paused until you [^"]*)"/.exec(said) || [])[1] };
  check("7h. THE STAND-DOWN'S WORDS NAME THE BUTTON THE PAGE HAS: Pause reads Resume while she is paused, and the banner, "
        + "the console's refusal of a Start, its note and its window's line each say to press Resume, none of them Continue",
        () => label === "Resume" && Object.values(words).every((t) => t && /\bpress Resume\b/i.test(t) && !/continue/i.test(t)),
        () => JSON.stringify({ label, words }));

  // ── 8. THIS PC, OR THE CONSOLE'S PC ───────────────────────────────────────────────────────────────────────────────────
  const names = ["localhost", "127.0.0.1", "127.4.5.6", "[::1]", "asv.localhost", "192.168.1.20", "survey-pc", "localhost.example.org", ""]
    .map((h) => h + "=" + page({ hostname: h }).hostPc());
  const rmWall = wake("192.168.1.20", fr(true, blk({ asleep: slept(T, T + 60, "wall"), gaps: 1 })));
  const RM = page({ hostname: "192.168.1.20" });
  RM.frames(fr(true, blk({ awake: "refused", power: battery(41) })), 1);
  RM.frames(fr(true, blk({ awake: "refused", power: battery(41), asleep: nap, gaps: 1 }), { run: "running" }), 1);
  check("8. 'this PC' only on a page served from this PC (localhost, 127.x, [::1], a .localhost name); a page reached from "
        + "another PC - the read-only port - says 'the console's PC', in the bars, the history and the banner",
        () => names.join(" ") === "localhost=this PC 127.0.0.1=this PC 127.4.5.6=this PC [::1]=this PC asv.localhost=this PC "
                                   + "192.168.1.20=the console's PC survey-pc=the console's PC localhost.example.org=the console's PC =the console's PC"
              && RM.bar("awakeBar").textContent === REFUSED.split("this PC").join("the console's PC")
              && RM.bar("batteryBar").textContent === BATT("41%").split("this PC").join("the console's PC")
              && RM.history.some(([k, l]) => l === ARM.both.split("this PC").join("the console's PC"))
              && RM.banner() === WAKE.replace("THIS PC", "THE CONSOLE'S PC")
              && rmWall === "⚠ THE CONSOLE'S PC WAS PROBABLY ASLEEP for 1 min 0 s (" + hms(T) + " to " + hms(T + 60) + ", by its wall clock): the console did not run" + UNWATCHED,
        () => names.filter((n) => !/^(localhost|127\.0\.0\.1|127\.4\.5\.6|\[::1\]|asv\.localhost)=this PC$|=the console's PC$/.test(n)).join(" ")
              || RM.banner().slice(0, 40));

  // ── 9. THE SCREEN WAKE LOCK ───────────────────────────────────────────────────────────────────────────────────────────
  const run = (r, over) => fr(true, blk(), Object.assign({ run: r }, over || {}));
  const L1 = page();
  L1.frames(run("idle"), 3); await flush();
  const l1Idle = L1.wl.requests;
  L1.frames(run("running"), 1); await flush();
  const l1Asked = L1.wl.requests, l1Type = L1.wl.type, l1Held = L1.lock() === L1.wl.live[0];
  L1.frames(run("running"), 20); await flush();
  const l1Again = L1.wl.requests;
  L1.frames(run("idle"), 1); await flush();
  const l1Released = L1.wl.releases, l1After = L1.lock();
  L1.frames(run("running"), 3); await flush();
  check("9. the supervising chart page asks for the SCREEN wake lock when a run is in progress - not while she is only armed "
        + "- once in twenty frames, lets it go when the run ends, and asks again for the next run",
        () => l1Idle === 0 && l1Asked === 1 && l1Type === "screen" && l1Held && l1Again === 1 && l1Released === 1 && l1After === null
              && L1.wl.requests === 2 && L1.lock() === L1.wl.live[1],
        () => "armed and idle " + l1Idle + ", running " + l1Asked + " ('" + l1Type + "'), after 20 frames " + l1Again + ", released "
              + l1Released + ", the next run " + L1.wl.requests);

  const L2 = page();
  L2.frames(run("paused"), 2); await flush();
  check("9b. a paused run is a run in progress: the lock is asked for",
        () => L2.wl.requests === 1 && L2.lock() !== null, () => L2.wl.requests + " request(s)");

  const L3 = page();
  L3.frames(run("running"), 1); await flush();
  L3.env.visible = "hidden";                                  // the browser lets the lock go when the page is hidden
  if (L3.wl.live[0]) L3.wl.live[0].drop();                    // (none to let go is check 9's to report, not a crash)
  L3.frames(run("running"), 6); await flush();
  const l3Hidden = L3.wl.requests;
  L3.env.visible = "visible"; L3.wakeLockShown(); await flush();
  L3.frames(run("running"), 6); await flush();
  const l3Shown = L3.wl.requests;
  L3.wakeLockShown(); await flush();                          // shown again with the lock still held: nothing more
  const L4 = page();                                          // a run that begins while the page is hidden
  L4.env.visible = "hidden";
  L4.frames(run("running"), 3); await flush();
  const l4Hidden = L4.wl.requests;
  L4.env.visible = "visible"; L4.wakeLockShown(); await flush();
  const L5 = page();                                          // shown again while the request is still unanswered
  L5.frames(run("running"), 1); L5.wakeLockShown(); L5.frames(run("running"), 2); await flush();
  check("9c. hidden, the browser drops the lock and nothing is asked while the page is hidden; shown again it is asked for "
        + "ONCE; shown again while it is held, not at all; a run that begins hidden asks when the page is shown; and a "
        + "request still unanswered is not made twice",
        () => l3Hidden === 1 && l3Shown === 2 && L3.wl.requests === 2 && L3.lock() === L3.wl.live[1]
              && l4Hidden === 0 && L4.wl.requests === 1 && L4.lock() !== null && L5.wl.requests === 1,
        () => "hidden " + l3Hidden + ", shown " + l3Shown + ", shown again " + L3.wl.requests + "; begun hidden " + l4Hidden
              + " then " + L4.wl.requests + "; unanswered " + L5.wl.requests);

  const V = page({ view: true });
  V.frames(run("running"), 4); await flush();
  const T2 = page();
  T2.holder("another-tab");
  T2.frames(run("running"), 4); await flush();
  const C = page({ role: "controls" });
  C.frames(run("running"), 4); await flush();
  check("9d. never on the read-only port's page, nor on a chart tab another tab supervises, nor in the controls window",
        () => V.wl.requests === 0 && T2.wl.requests === 0 && C.wl.requests === 0 && V.errors.length === 0,
        () => "read-only " + V.wl.requests + ", view-only tab " + T2.wl.requests + ", controls " + C.wl.requests);

  const quiet = (W) => W.history.length === 0 && W.notes.length === 0 && W.banner() === "" && W.errors.length === 0;
  const NB = page({ navigator: "bare" }), NN = page({ navigator: "none" }), NG = page({ navigator: "throws" });
  let threw = null;
  try { NB.frames(run("running", { host: null }), 4); NN.frames(run("running", { host: null }), 4); await flush(); } catch (e) { threw = e; }
  try { NG.frames(run("running", { host: null }), 4); NG.wakeLockShown(); await flush(); } catch (e) { threw = threw || e; }
  const RF = page();
  RF.wl.refuse = true;
  RF.frames(run("running", { host: null }), 1); await flush();
  RF.frames(run("running", { host: null }), 10); await flush();
  const rfLater = RF.wl.requests;
  RF.wakeLockShown(); await flush();
  const TH = page();
  TH.wl.throws = true;
  try { TH.frames(run("running", { host: null }), 3); await flush(); } catch (e) { threw = threw || e; }
  check("9e. no wake lock in this browser (no navigator.wakeLock, no navigator, or one that throws when it is read): nothing "
        + "thrown and nothing said; refused, or a request that throws: nothing said, not asked again frame after frame, asked "
        + "again when the page is shown again",
        () => !threw && quiet(NB) && quiet(NN) && quiet(NG) && rfLater === 1 && RF.wl.requests === 2 && quiet(RF) && TH.wl.requests === 1 && quiet(TH),
        () => (threw ? "THREW " + threw.message + "; " : "") + "refused: " + rfLater + " then " + RF.wl.requests + "; threw: " + TH.wl.requests);

  const F1 = page();
  F1.frames(run("running"), 1);                               // asked, the answer not in yet ...
  F1.frames(run("idle"), 1);                                  // ... and the run is over before it is
  await flush();
  const F2 = page();
  F2.frames(run("running"), 1); await flush();
  F2.holder("another-tab");                                   // another tab takes the post in the middle of the run
  F2.frames(run("running"), 1); await flush();
  check("9f. a lock granted after the run ended is let go at once; a page that stops supervising lets its lock go",
        () => F1.wl.requests === 1 && F1.wl.releases === 1 && F1.lock() === null && F2.wl.releases === 1 && F2.lock() === null,
        () => "granted late: released " + F1.wl.releases + "; taken over: released " + F2.wl.releases);

  // ── 10. WIRED, PLACED, AND NEVER A FRAME DOWN ─────────────────────────────────────────────────────────────────────────
  const onFrame = grab("onFrame");
  const tail = onFrame.slice(onFrame.lastIndexOf("}catch(e){"));
  check("10. every frame asks: onFrame calls hostCheck LAST, after recordingCheck and outside the frame's try; the page asks "
        + "again for the wake lock when it is shown again; the stall and tab-sleep watches ask whether this PC's sleep covers "
        + "their gap",
        () => /recordingCheck\(\);\n\s*hostCheck\(\);\s*\}$/.test(tail) && !/hostCheck\(\)/.test(onFrame.slice(0, onFrame.lastIndexOf("}catch(e){")))
              && /\ndocument\.addEventListener\("visibilitychange", wakeLockShown\);/.test(H)
              && /hostSleepCovers\(now - gap, now\)/.test(grab("stallWatch"))
              && /hostSleepCovers\(Date\.now\(\) - gapMs, Date\.now\(\)\)/.test(grab("supervisorSlept"))
              && /wakeLockTick\(\);\s*\}$/.test(grab("hostCheck")),
        () => "tail: " + JSON.stringify(tail.slice(-60)));

  const cardStart = H.indexOf('<div class="vcard alertcard" id="alertCard">'), cardEnd = H.indexOf("\n  </div>\n", cardStart);
  const CARD = H.slice(cardStart, cardEnd);
  // the top bar as it stands without them: every id in it, in order, and its 21 pills, PLAN NOT SAVED the newest (26 until 2026-12-24, when her
  // speed, heading, course, pitch and roll went to the Navigation card and the energy pill to the Engineering card)
  const TOP_IDS = "portSel,vesselSel,dot,linktext,p_autonomy,autonomy,ctlReopen,cardsSwap,tideWin,wxWin,curWin,buildPill,diskPill,"
    + "planPill,supPill,recPill,prevLogPill,p_pos,p_home,p_wpt,unitsPill,p_units,p_time";
  const TOP = (H.match(/<div class="topbar">[\s\S]*?\n  <div class="controls">/) || [""])[0];
  const topIds = [...TOP.matchAll(/ id="([A-Za-z_]+)"/g)].map((m) => m[1]);
  check("10b. the two bars are in the ALERTS card, after the lock bar and before the recorder's, hidden until raised, red and "
        + "amber, and surfaces 'Nothing standing' gives way to; NO new pill on the top bar - its ids and its 21 pills are what "
        + "they were",
        () => /id="lockBar"[\s\S]*<div class="awakebar" id="awakeBar"><\/div>\s*<div class="batterybar" id="batteryBar"><\/div>\s*(<!--[\s\S]*?-->\s*)?<div class="recbar" id="recBar">/.test(CARD)
              && (H.match(/id="awakeBar"/g) || []).length === 1 && (H.match(/id="batteryBar"/g) || []).length === 1
              && /\.awakebar\{[^}]*background:var\(--bad\)[^}]*display:none;\}/.test(H)
              && /\.batterybar\{[^}]*background:var\(--warn\)[^}]*display:none;\}/.test(H)
              && /"#awakeBar", "#batteryBar"/.test(grab("alertCardTidy"))
              && topIds.join(",") === TOP_IDS && (TOP.match(/class="pill/g) || []).length === 21,
        () => "in the card: " + /id="awakeBar"/.test(CARD) + "/" + /id="batteryBar"/.test(CARD) + "; the top bar: "
              + topIds.length + " ids, " + (TOP.match(/class="pill/g) || []).length + " pills");

  const E = page();
  const bad = { get awake() { throw new Error("a block that cannot be read"); }, power: null, sleeps_on: null, asleep: null, gaps: 0 };
  let eThrew = null;
  try { E.frames(fr(true, bad, { run: "running" }), 5); await flush(); } catch (e) { eThrew = e; }
  check("10c. a check that throws never takes a frame down: caught, said ONCE on the console (not every frame), and the wake "
        + "lock is still asked for",
        () => !eThrew && E.errors.length === 1 && /a block that cannot be read/.test(E.errors[0]) && E.wl.requests === 1,
        () => (eThrew ? "THREW " + eThrew.message : E.errors.length + " error line(s)") + "; wake lock " + E.wl.requests);

  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})().catch(__crash);
