// tests/ui_split_peers.js - the two-window split when there are MORE than two pages (2026-10-10).
//
// Andy: "behavior is buggy. When closing the control browser all the cards failed to come over to chart window. The
// Alert card is flashing with continuous updates."
//
// The chart window and the controls window talk over one BroadcastChannel, and it reaches EVERY page of the console,
// not one pair. Every start of the console opens a chart and a controls window, and pages left open from before
// reconnect on their own - his session had two chart pages reporting in. With no idea who was on the other end:
//   * both charts mirrored into the controls window, four times a second each (the page rewrites many readouts every
//     frame whether or not they changed), and it swapped between their two alert cards - the same banners at
//     different times: the flashing, reproduced live (29 rebuilds of the card in 5 s);
//   * every click on the controls window ran in BOTH charts;
//   * and a second controls window left open answers for the one closed, so the chart keeps its cards hidden -
//     reproduced live, and the likely reason his did not come back.
// The fix, each rule a check here:
//   * ONLY THE SUPERVISING CHART drives the controls window: it alone mirrors into it, carries out what it sends, and
//     hides its own cards; a view-only chart keeps its own (3), and the controls window follows supervision (4);
//   * the SAME PICTURE IS NOT SENT AGAIN - a forced send for a page that has just said hello (2);
//   * each controls page says which it is and when it was opened, the chart keeps a table of the ones alive, and of
//     two controls windows the NEWER steps aside - silent at once, then closed (5, 7).
// And (2026-10-18, Andy: "Stop moving cards to chart automatically unless the browser window closes. allow button to
// swap back and forth."):
//   * a controls window is gone when it CLOSES: it holds a Web Lock for its life and the chart waits on it, so the cards
//     come back the moment it closes, the chart hidden or not (6), never while it is open but asleep (8), and a word
//     still on its way from a closed one brings nothing back (8b); a page that holds no lock (one loaded before, or a
//     browser without Web Locks) still goes by its silence, 6-7 s after its last word (6b);
//   * the chart's swap pill and the controls window's own buttons move the cards between the two while both are open;
//     only the supervising chart heeds them; a controls window coming after none takes the cards again (9, 9b).
// And (the review of 2026-11-30): a field typed in the controls window is committed as it is on the chart - on Enter
// or on leaving it, never part-way through the typing - so the relay says which event it carries, and the chart
// runs a field's change only for a change (10). PROVEN BY MUTATION - on a scratch copy of the tree, each killed: the controls
// window saying no event -> 10; the chart committing every keystroke again -> 10. And (the review of the review) a
// controls page gone mid-edit leaves no uncommitted text in the chart's fields (10b; 7 mutations, 7/7 caught).
//
// The pages here are the page's OWN functions - setupUISplit, pushUISync, applyUISync, the peer table, the split rule,
// the supervision hook - each evaluated in its own world, connected by a fake channel that delivers to every other
// page, on a fake clock, sharing one fake Web Locks manager.
//
//   node tests/ui_split_peers.js      # exit 0 = pass, 1 = fail   (stdlib Node)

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
// ASV_HTML points this at a SIDECAR copy for a mutation run, never the real page.
const H = fs.readFileSync(process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html"), "utf8");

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
  if (typeof detail === "function") { try { detail = detail(); } catch (e) { detail = "detail threw " + e.message; } }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (detail ? "   [" + detail + "]" : "") + err);
  if (!ok) fails++;
}

// ---- one clock, one channel ----------------------------------------------------------------------------------- //
const clock = { t: 1000000 };
const timers = [];                     // {page, at, every, fn}
const pages = [];
// a page ASLEEP (the browser froze it - open, but it runs nothing and answers nothing) hears nothing and fires no timer
function deliver(from, m) {
  for (const p of pages) {
    if (p === from || p.closed || p.asleep || !p.bus.onmessage) continue;
    p.got.push(m.t);
    p.bus.onmessage({ data: JSON.parse(JSON.stringify(m)) });
  }
}
const flush = () => new Promise(r => setImmediate(r));      // a freed lock's grant runs as a promise settles
async function advance(ms) {
  const end = clock.t + ms;
  await flush();
  for (;;) {
    const due = timers.filter(x => !x.page.closed && !x.page.asleep && x.at <= end).sort((a, b) => a.at - b.at)[0];
    if (!due) break;
    clock.t = Math.max(clock.t, due.at);
    if (due.every) due.at += due.every; else timers.splice(timers.indexOf(due), 1);
    due.fn();
    await flush();
  }
  clock.t = end;
}

// ---- the browser's Web Locks: ONE manager for every page (a lock belongs to the origin, not to a page) ----------- //
// Granted in the order asked, one holder per name, and LATER - never inside the request, as the browser grants it; held
// while the callback's promise is unsettled; and every lock a page holds is freed when the page closes (lockFreeAll) -
// what the browser does for a page closed, reloaded or crashed.
const locks = { held: new Map(), queue: [] };              // name -> holding page; [{page, name, cb, done}]
function lockPump() {
  locks.queue = locks.queue.filter(q => !q.page.closed);
  const i = locks.queue.findIndex(q => !locks.held.has(q.name));
  if (i < 0) return;
  const q = locks.queue.splice(i, 1)[0];
  locks.held.set(q.name, q.page);
  const release = () => { if (locks.held.get(q.name) === q.page) locks.held.delete(q.name); q.done(); lockPump(); };
  const r = q.cb();
  if (r && typeof r.then === "function") r.then(release, release); else release();
  lockPump();
}
function lockFreeAll(page) { for (const [n, p] of [...locks.held]) if (p === page) locks.held.delete(n); setImmediate(lockPump); }
const lockApi = page => ({ request: (name, cb) => new Promise(done => { locks.queue.push({ page, name, cb, done }); setImmediate(lockPump); }) });

const SRC = [grabDecl("UI_BRIDGED"), grabDecl("UI_PEER_GONE_MS"), grabDecl("UI_LOCK"), grab("uiCardsTo"),
             grab("setupUISplit"), grab("pushUISync"), grab("applyUISync"),
             // the controls window's relay of a radius keyed in as the number shown (2026-11-30; 10c) - lifted when the
             // page has it, so the suite still runs against a build from before it
             ...(H.includes("function retypeCommits(") ? [grab("retypeCommits")] : []),
             grabDecl("uiMirrored"), grab("uiSameNode"), grab("uiMorph"),      // the mirror's patch (ui_tooltips 17-18)
             grab("uiPeersPrune"), grab("uiSplitApply"), grab("uiSupervisionChanged"), grab("uiOlder"), grab("uiYield"),
             // ⚠ applySupervisor ALSO ADOPTS AN AVOIDING RECORD THE CONSOLE KEPT ACROSS A HANDOVER since
             // 2026-11-03, so it reads the page's own record and raises one; both are stand-ins here, because
             // which tab holds the flag is tests/supervisor_page.js 6g's subject and not this suite's.
             "let avoiding = null;",
             "const avoidingRaise = (why, kind) => { avoiding = {why, kind}; };",
             grab("supervising"), grab("applySupervisor"),
             // the chart says whether it can be seen, and the controls window keeps its word (2026-10-17; status_bar 6-6c
             // hold the watch - nothing asks the console here, so it says nothing)
             grabDecl("SUPERVISOR_BEAT_MS"), grabDecl("CHART_WATCH_MS"), grabDecl("chartWatch"), grabDecl("CHART_COVERED_SAY"), grabDecl("CHART_SLEEP_SAY"),
             grab("chartStoppedSay"), grab("chartNoneSay"), grab("chartWatchVerdict"), grab("chartWatchVis"),
             // ⚠ chartWatchRender ALSO DRAWS THE CONTROLS WINDOW'S AVOIDING BADGE since 2026-11-03, from the
             // same poll - lifted beside its caller, or the render is a bare ReferenceError. Its wording is
             // tests/supervisor_page.js 6i's subject, so the sentence and the phrasing are stand-ins here.
             "const AVOID_TIP = \"when the badge comes down\";",
             "const avoidingSay = (a) => \"AVOIDING - \" + a.why.toUpperCase() + \" \" + a.kind;",
             grab("controlsAvoidShow"),
             grab("chartWatchRender"), grab("chartWarnShow")].join("\n");
// the page's own state, as the page declares it
const STATE = ["uiPeers", "uiWatched", "uiClosed", "uiYielded", "uiLockFree", "uiCardsHome"].map(grabDecl).join("\n");

// A page: the console's own split-window code in a world of its own.
function makePage(role, id, born, opts) {
  const closeBlocked = !!(opts && opts.closeBlocked);    // a browser that will not let a page close a window it did not open
  const noLocks = !!(opts && opts.noLocks);              // a page with no Web Locks: one loaded before them, or a browser without
  // (`fired`: the events this page dispatched on a relayed field, [id, type]; `docOn`: its document's listeners, by
  //  event - the controls window's relay of a keystroke and of a commit, 10)
  const p = { role, id, closed: false, got: [], sent: [], clicks: [], fired: [], docOn: {}, renders: 0, listeners: {}, mo: null,
              els: {},     // its fields, each the same one every time it is asked for, its value kept (10b)
              dom: {}, hidden: false,
              // the markup's buttons: the chart's pill, and the controls window's own two (static since 2026-10-18)
              made: { cardsSwapCtl: { onclick: null }, cardsHere: { onclick: null } },
              swapPill: { textContent: "", title: "", onclick: null } };
  p.bus = { onmessage: null, postMessage: m => { if (p.closed) return; p.sent.push(m); p.lastSentAt = clock.t; deliver(p, m); } };
  const classes = new Set();
  const el = s => ({
    id: s.replace(/^[#.]/, ""), tagName: "DIV", classList: { contains: () => false },
    get outerHTML() { return p.dom[s] || "<div>" + s + "</div>"; },
    set outerHTML(v) { p.dom[s] = v; p.rebuilt = (p.rebuilt || 0) + 1; },
    querySelectorAll: () => [], contains: () => false,
  });
  const made = e => { if (e.id) p.made[e.id] = e; (e.kids || []).forEach(made); };    // what the page put on its body
  p.el = i => (p.els[i] = p.els[i] || { id: i, type: "button", value: "", style: {}, click: () => p.clicks.push(i),
                                       dispatchEvent: e => { p.fired.push([i, e.type]); } });
  const world = {
    UIROLE: role, CLIENT_ID: id, born,
    uiBus: p.bus,
    navigator: noLocks ? {} : { locks: lockApi(p) },
    document: {
      body: { classList: { contains: c => classes.has(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
                           add: c => classes.add(c), remove: c => classes.delete(c) }, set innerHTML(v) { p.notice = v; },
              appendChild: e => made(e) },
      get hidden() { return p.hidden; }, activeElement: null,
      querySelector: s => el(s),
      getElementById: i => p.el(i),
      addEventListener: (ev, fn) => { (p.docOn[ev] = p.docOn[ev] || []).push(fn); },
      createElement: tag => ({ tagName: tag.toUpperCase(), id: "", className: "", textContent: "", title: "", style: {},
                               onclick: null, kids: [], appendChild(c) { this.kids.push(c); } }),
    },
    window: { addEventListener: (ev, fn) => { p.listeners[ev] = fn; },
              close: () => { if (closeBlocked) return; p.closed = true; p.closedBy = "window.close"; lockFreeAll(p); } },
    setInterval: (fn, ms) => timers.push({ page: p, at: clock.t + ms, every: ms, fn }),
    setTimeout: (fn, ms) => timers.push({ page: p, at: clock.t + ms, every: 0, fn }),
    MutationObserver: class { constructor(cb) { p.mo = cb; } observe() {} },
    Date: { now: () => clock.t },
    render: () => { p.renders++; }, $: s => (s === "#cardsSwap" ? p.swapPill : p.made[s.slice(1)] || null), showBanner: () => {},
    applyAlertWhere: () => {}, alertCardTidy: () => {}, wrapUICards: () => {}, saveUILayout: () => {}, uiSaveSoon: () => {},
    syncUICards: () => {}, Event: class { constructor(t) { this.type = t; } },
  };
  const names = Object.keys(world);
  // eslint-disable-next-line no-new-func
  const f = new Function(...names,
    "const UI_BORN = born;\n" + STATE + "\n" +
    "let tipEl = null; const tipSay = () => {};\n" +     // nothing hovered here: the tip's half is ui_tooltips 13-18
    "const SUPERVISES = UIROLE === \"main\"; let supHolder = null, supStale = false, supSaidViewOnly = false, supWas = true, supAdopted = null;\n" +
    "let supBeatMs = 2000, supStaleMs = 10000;\n" + grabDecl("uiSyncLast") + "\n" + SRC + "\n" +
    "return { setupUISplit, pushUISync, applySupervisor, peers: () => [...uiPeers.keys()], yielded: () => uiYielded, " +
    "home: () => uiCardsHome };");
  p.api = f(...names.map(k => world[k]));
  p.split = () => classes.has("ui-split");
  p.peerOn = () => classes.has("ui-peer");
  p.away = () => classes.has("ui-away");
  pages.push(p);
  p.api.setupUISplit();
  return p;
}
const syncsFrom = p => p.sent.filter(m => m.t === "sync").length;
function mutate(p, html) { if (html != null) p.dom["#alertCard"] = html; p.mo([]); }   // the chart's observer fires
// a window closed with no word - what a real close was measured to send - and every lock it held freed by the browser
function close(p) { p.closed = true; lockFreeAll(p); }

(async () => {
console.log("The split windows, with more than two pages:");

// 1. ONE CHART, ONE CONTROLS WINDOW - the ordinary case stays what it was.
const A = makePage("main", "chart-A", 1000);
const C1 = makePage("controls", "ctl-1", 2000);
await advance(3500);
check("1. one chart and one controls window: the chart hides its cards (split) once the controls window says hello, "
      + "and gives it a picture at once",
      () => A.split() && A.api.peers().join() === "ctl-1" && syncsFrom(A) >= 1 && C1.got.includes("sync"),
      () => "split " + A.split() + ", peers " + A.api.peers() + ", syncs " + syncsFrom(A));

// 2. THE SAME PICTURE IS NOT SENT AGAIN.
let s0 = syncsFrom(A);
for (let i = 0; i < 10; i++) { mutate(A); await advance(250); }
const idle = syncsFrom(A) - s0;
mutate(A, "<div id='alertCard'>NEW</div>"); await advance(250);
check("2. ten frames that rewrite the same readouts send NOTHING; one that changes the picture sends ONE sync",
      () => idle === 0 && syncsFrom(A) - s0 === 1 && C1.dom["#alertCard"] === "<div id='alertCard'>NEW</div>",
      () => "idle frames sent " + idle + ", after a change " + (syncsFrom(A) - s0));

// 3. TWO CHARTS: only the supervising one drives the controls window.
const B = makePage("main", "chart-B", 3000);
A.api.applySupervisor({ holder: "chart-A" }); B.api.applySupervisor({ holder: "chart-A" });
await advance(3000);
s0 = syncsFrom(B);
for (let i = 0; i < 8; i++) { mutate(B, "<div id='alertCard'>B " + i + "</div>"); await advance(250); }
mutate(A, "<div id='alertCard'>A</div>"); await advance(250);
C1.bus.postMessage({ t: "ev", kind: "click", id: "pp_draw" });
check("3. two charts: the SUPERVISING one alone hides its cards, mirrors into the controls window and carries out its "
      + "clicks; the view-only one keeps its own cards, sends nothing however its picture changes, and runs no click",
      () => A.split() && !B.split() && syncsFrom(B) - s0 === 0 && C1.dom["#alertCard"] === "<div id='alertCard'>A</div>"
            && A.clicks.join() === "pp_draw" && B.clicks.length === 0,
      () => "split A " + A.split() + " B " + B.split() + "; syncs from B " + (syncsFrom(B) - s0) + "; clicks A "
            + A.clicks + " B " + B.clicks + "; controls shows " + C1.dom["#alertCard"]);

// 4. SUPERVISION MOVES, AND THE CONTROLS WINDOW WITH IT.
const bSyncs = syncsFrom(B);
A.api.applySupervisor({ holder: "chart-B" }); B.api.applySupervisor({ holder: "chart-B" });
await advance(250);
check("4. TAKE OVER in the other chart: it hides its cards and sends its picture at once (B's 'B 7'), and the chart "
      + "that lost supervision shows its own again",
      () => B.split() && !A.split() && syncsFrom(B) === bSyncs + 1 && C1.dom["#alertCard"] === "<div id='alertCard'>B 7</div>",
      () => "split A " + A.split() + " B " + B.split() + "; controls shows " + C1.dom["#alertCard"]);

// 5. A SECOND CONTROLS WINDOW: the newer steps aside.
const C2 = makePage("controls", "ctl-2", 5000);
await advance(2500);
const c2after = C2.sent.length;
await advance(6000);
check("5. a second controls window, opened after the first, hears it and STEPS ASIDE: it closes itself and says "
      + "nothing more - no ping, no hello, no bye; the first one never yields to it",
      () => C2.api.yielded() && C2.closedBy === "window.close" && C2.sent.length === c2after && !C1.api.yielded() && !C1.closed,
      () => "C2 yielded " + C2.api.yielded() + " (" + C2.closedBy + "), C2 sent after " + (C2.sent.length - c2after)
            + "; C1 yielded " + C1.api.yielded());
check("5b. ... and the chart, which heard the newcomer's hello, lets it go - its lock freed as it stepped aside - and "
      + "stays split on the first",
      () => B.api.peers().join() === "ctl-1" && B.split(), () => "peers " + B.api.peers() + ", split " + B.split());

const C4 = makePage("controls", "ctl-x", 6000, { closeBlocked: true });
await advance(2500);
const c4after = C4.sent.length;
await advance(7000);
check("5c. ... and where the browser will not let it close: it STAYS open but silent - nothing sent from the moment it "
      + "stepped aside - says why it is blank, frees its lock, and the chart lets it go and stays split on the first",
      () => C4.api.yielded() && !C4.closed && C4.sent.length === c4after && /ANOTHER CONTROLS WINDOW IS ALREADY OPEN/.test(C4.notice || "")
            && B.api.peers().join() === "ctl-1" && B.split() && !locks.held.has("asv_ui_controls_ctl-x"),
      () => "yielded " + C4.api.yielded() + ", open " + !C4.closed + ", sent after " + (C4.sent.length - c4after)
            + ", notice " + !!C4.notice + "; chart peers " + B.api.peers());

// 6. CLOSING THE CONTROLS WINDOW gives the cards back the moment its lock is freed - the chart hidden or not.
B.hidden = true;
close(C1);
await advance(10);
const hiddenBack = { split: B.split(), peers: B.api.peers().length };
B.hidden = false;
check("6. the controls window closed with no word (as a real close was measured to send none): the browser frees its "
      + "lock and the cards come back at once - no wait on its silence - even to a chart that is hidden",
      () => !hiddenBack.split && hiddenBack.peers === 0, () => JSON.stringify(hiddenBack));
const C3 = makePage("controls", "ctl-3", 9000, { noLocks: true });
await advance(1000);
const split3 = B.split();
close(C3);
let back3 = null;
// read every 10 ms: the time is the end of the step it changed in, so up to one step late
for (let i = 0; i < 1000 && back3 == null; i++) { await advance(10); if (!B.split()) back3 = clock.t - C3.lastSentAt; }
check("6b. a controls page that holds NO lock (loaded before them, or a browser without): a visible chart gives the cards "
      + "back more than 6 s and within 7 s of its last word (read to 10 ms) - never sooner, which is what rides out the "
      + "page's measured stalls; asked every second",
      () => split3 && back3 != null && back3 > 6000 && back3 <= 7010, () => "back " + back3 + " ms after its last word");

// 7. A BYE drops the page that said it, and only that page; a page with no id is tracked as one.
const D1 = makePage("controls", "ctl-4", 20000);
await advance(500);
B.bus.onmessage({ data: { t: "ping" } });                               // a page loaded before ids: tracked as "anon"
D1.listeners.beforeunload(); close(D1);
const afterBye = { split: B.split(), peers: B.api.peers().join() };
check("7. a controls window's bye drops IT, not every controls page: an older page that names no id still holds the "
      + "split, tracked as one anonymous page",
      () => afterBye.split && afterBye.peers === "anon", () => JSON.stringify(afterBye));

// ---- 2026-10-18: closed, not quiet; and the swap -------------------------------------------------------------- //
close(A); close(B);                                         // a fresh pair: one chart, no supervisor named (it supervises)
const E = makePage("main", "chart-E", 30000);
const C5 = makePage("controls", "ctl-5", 31000);
await advance(3500);
const before8 = E.split();
C5.asleep = true;                                           // the browser freezes it: open, silent, answering nothing
await advance(60000);
const asleep8 = { split: E.split(), peers: E.api.peers().join(), sent: C5.sent.length };
C5.asleep = false; close(C5);
await advance(10);
check("8. A CONTROLS WINDOW ASLEEP IS NOT CLOSED: frozen by the browser for a minute - not a word from it - the chart "
      + "keeps its cards there; closed, they come back at once",
      () => before8 && asleep8.split && asleep8.peers === "ctl-5" && !E.split() && E.api.peers().length === 0,
      () => "before " + before8 + "; asleep 60 s: " + JSON.stringify(asleep8) + "; closed: split " + E.split());
E.bus.onmessage({ data: { t: "ping", from: "ctl-5", born: 31000, lock: true } });   // still on its way as it closed
const late = { split: E.split(), peers: E.api.peers().join() };
check("8b. ... and a word from it still on its way when it closed brings nothing back",
      () => !late.split && late.peers === "", () => JSON.stringify(late));

const C6 = makePage("controls", "ctl-6", 40000);
await advance(3500);
const pill0 = { split: E.split(), peer: E.peerOn(), label: E.swapPill.textContent,
                btn: (H.match(/<div class="pill" id="cardsSwapCtl"[^>]*>([^<]*)<\/div>/) || [])[1] };   // its words, in the markup
C6.made.cardsSwapCtl.onclick();                             // the controls window's own button: the cards to the chart
await advance(250);
const toChart = { split: E.split(), peer: E.peerOn(), home: E.api.home(), away: C6.away(), label: E.swapPill.textContent };
C6.made.cardsHere.onclick();                                // ... and back, from the note it shows while they are away
await advance(250);
const toCtl = { split: E.split(), home: E.api.home(), away: C6.away(), label: E.swapPill.textContent };
E.swapPill.onclick();                                       // the chart's pill: here
await advance(250);
const pillHere = { split: E.split(), away: C6.away() };
E.swapPill.onclick();                                       // ... and back
await advance(250);
const pillBack = { split: E.split(), away: C6.away() };
const F = makePage("main", "chart-F", 41000);               // a second chart, view-only: E supervises
E.api.applySupervisor({ holder: "chart-E" }); F.api.applySupervisor({ holder: "chart-E" });
await advance(500);
C6.made.cardsSwapCtl.onclick();
await advance(250);
const viewOnly = { fHome: F.api.home(), eHome: E.api.home(), eSplit: E.split() };
check("9. THE SWAP: with the controls window open the chart shows its pill (⇄ Cards here) and the controls window "
      + "its button; that button sends the cards to the chart - the chart unsplit, the controls window showing only its "
      + "note, the pill reading ⇄ Cards to Controls - and the note's button brings them back; the chart's pill does "
      + "the same both ways; only the supervising chart heeds it",
      () => pill0.split && pill0.peer && pill0.label === "⇄ Cards here" && /Cards to chart/.test(pill0.btn || "")
            && !toChart.split && toChart.peer && toChart.home === "chart" && toChart.away
            && toChart.label === "⇄ Cards to Controls"
            && toCtl.split && toCtl.home === "controls" && !toCtl.away && toCtl.label === "⇄ Cards here"
            && !pillHere.split && pillHere.away && pillBack.split && !pillBack.away
            && viewOnly.fHome === "controls" && viewOnly.eHome === "chart" && !viewOnly.eSplit,
      () => JSON.stringify({ pill0, toChart, toCtl, pillHere, pillBack, viewOnly }));

close(C6);
await advance(10);
const closedAway = E.split();
const C7 = makePage("controls", "ctl-7", 50000);
await advance(3500);
check("9b. the cards on the chart and the controls window closed: they stay on the chart; a controls window opened "
      + "after takes them again",
      () => !closedAway && E.split() && E.api.home() === "controls" && !C7.away(),
      () => "after the close split " + closedAway + "; the new window: split " + E.split() + ", home " + E.api.home());

// 10. A KEYSTROKE IS AN INPUT, THE COMMIT A CHANGE (the review of 2026-11-30). Every keystroke in a controls-window field
// was carried out in the chart as a change too, so a value part-way through an edit was COMMITTED: an Approach m emptied
// to retype it sent the vessel's own radius to the boat live, and "12" in Buffer applied 1 m first. The controls window
// now says which event it relayed (its own capture listeners, driven here with a keystroke's events and a commit's), and
// the supervising chart dispatches a change for a change alone - and both for a message from a controls page before
// that word, as it always did.
{
  const fire = (ev, id, value) => C7.docOn[ev].forEach(fn => fn({ isTrusted: true, type: ev, stopImmediatePropagation() {},
    target: { id, value, checked: false, closest: () => ({}) } }));
  const n0 = C7.sent.length;
  E.fired.length = 0;
  fire("input", "c_approach", ""); fire("input", "c_approach", ""); fire("input", "c_approach", "2.5");
  fire("change", "c_approach", "2.5");
  C7.bus.postMessage({ t: "ev", kind: "val", id: "sp_buffer", value: "12", checked: false });   // a page before `ev`
  const relayed = C7.sent.slice(n0).map(m => m.ev || "(none)");
  check("10. a keystroke in a controls-window field is relayed as an INPUT and only its commit as a CHANGE - the chart "
        + "dispatches no change while the operator types (an emptied Approach m commits nothing) - and a message with no "
        + "word on which, from a controls page before it, is both, as before",
        () => JSON.stringify(relayed) === JSON.stringify(["input", "input", "input", "change", "(none)"])
              && JSON.stringify(E.fired) === JSON.stringify([["c_approach", "input"], ["c_approach", "input"],
                   ["c_approach", "input"], ["c_approach", "input"], ["c_approach", "change"],
                   ["sp_buffer", "input"], ["sp_buffer", "change"]])
              && F.fired.length === 0,
        () => "relayed " + JSON.stringify(relayed) + "; the supervising chart fired " + JSON.stringify(E.fired)
              + "; the view-only one " + JSON.stringify(F.fired));
}

// 10b. A DRAFT LEFT BY A CONTROLS PAGE THAT WENT MID-EDIT IS NOT KEPT (the review of the review, 2026-11-30). A keystroke
// is an input in the chart alone, so the chart's field holds the typed text until the commit - and a controls page
// reloaded or killed with the focus in the field sends no change at all: the chart's field kept text never applied, and
// the next hello's push showed it in both windows as the value set. Each field's committed text is put back when a
// controls page goes - its lock freed, or its silence - or says hello: only where the field still holds the last text
// relayed, so the chart's own writer (a vessel's radius moved by a switch) stands; a field committed keeps its value; and
// nothing is committed as the page goes.
// PROVEN BY MUTATION (each killed): nothing put back; put back over the chart's own writer; put back after a commit; not put back on
// a page's lock freed, on its silence, or on a hello; committed as it goes -> 10b.
{
  const fire = (pg, ev, id, value) => pg.docOn[ev].forEach(fn => fn({ isTrusted: true, type: ev, stopImmediatePropagation() {},
    target: { id, value, checked: false, closest: () => ({}) } }));
  const fv = (id) => E.el(id).value;
  E.el("c_arrival").value = "4";
  E.fired.length = 0;
  fire(C7, "input", "c_approach", "1"); fire(C7, "input", "c_approach", "1.5");     // typed, never committed
  fire(C7, "input", "sp_buffer", "15");
  fire(C7, "input", "c_arrival", "3");
  E.el("c_arrival").value = "2";            // the chart's own writer meanwhile: a vessel switch moved the untyped radius
  fire(C7, "input", "sp_spacing", "40"); fire(C7, "change", "sp_spacing", "40");     // typed AND committed
  const typed = { approach: fv("c_approach"), buffer: fv("sp_buffer"), arrival: fv("c_arrival"), spacing: fv("sp_spacing") };
  close(C7); await advance(10);             // reloaded mid-edit: no change, no bye - its lock freed
  const freed = { approach: fv("c_approach"), buffer: fv("sp_buffer"), arrival: fv("c_arrival"), spacing: fv("sp_spacing") };
  const G = makePage("controls", "ctl-8", 60000, { noLocks: true });    // a page with no lock, gone by its silence
  await advance(3500);
  fire(G, "input", "c_approach", "9");
  const typedG = fv("c_approach");
  close(G); await advance(8000);
  const silent = fv("c_approach");
  const K = makePage("controls", "ctl-10", 70000);                      // a hello: a reload's, before its old page is known gone
  await advance(3500);
  fire(K, "input", "sp_buffer", "7");
  const typedK = fv("sp_buffer");
  E.bus.onmessage({ data: { t: "hello", from: "ctl-10", born: 70000, lock: true } });
  const hello = fv("sp_buffer");
  const changes = E.fired.filter(f => f[1] === "change").map(f => f[0]);
  check("10b. a controls page gone MID-EDIT leaves no uncommitted text in the chart's fields: put back to the committed "
        + "value when its lock is freed, when it falls silent, or on a hello - where the field still holds the text "
        + "relayed; the chart's own writer stands, a committed field keeps its value, and nothing is committed as it goes",
        () => JSON.stringify(typed) === JSON.stringify({ approach: "1.5", buffer: "15", arrival: "2", spacing: "40" })
              && JSON.stringify(freed) === JSON.stringify({ approach: "2.5", buffer: "12", arrival: "2", spacing: "40" })
              && typedG === "9" && silent === "2.5" && typedK === "7" && hello === "12"
              && JSON.stringify(changes) === JSON.stringify(["sp_spacing"]) && F.fired.length === 0,
        () => JSON.stringify({ typed, freed, typedG, silent, typedK, hello, changes, viewOnly: F.fired.length }));
}

// 10c. A RADIUS KEYED IN AS THE NUMBER ALREADY SHOWN IS TYPED TOO (2026-11-30; Andy: "Fix the typed-field nit"). A
// browser fires a field's change only when its text differs from the text at its last commit, so in the controls
// window the vessel's own 4 m keyed in as 4 relayed only inputs, and the chart never committed it. The controls window
// notes a keystroke in Arrival m or Approach m until the field's next change, and a field left (focusout), or entered
// (after the key's own change), with one noted RELAYS the commit - the chart carries it out as a change. A field only
// clicked into commits nothing; one whose text changed is relayed by its own change alone; Enter's commit is dropped
// when the text moved after the key; another field (Buffer) is left to the browser; and an untrusted input notes nothing.
// And (the review of 2026-11-30) a key taken back (5, then Backspace) relays nothing, nor does a field written since the
// key; a changed text entered is relayed once, by its own change.
{
  const K = pages.filter(p => p.role === "controls" && !p.closed).pop();
  const fld = {};
  const at = (id, value) => { const t = fld[id] = fld[id] || { id, value: "", checked: false, closest: () => ({}) };
                              if (value != null) t.value = value; return t; };
  const fire = (ev, id, value, more) => (K.docOn[ev] || []).forEach(fn => fn(Object.assign({ isTrusted: true, type: ev,
    inputType: ev === "input" ? "insertText" : undefined, stopImmediatePropagation() {}, target: at(id, value) }, more || {})));
  const n0 = K.sent.length;
  const commits = () => K.sent.slice(n0).filter(m => m.t === "ev" && m.ev === "change").map(m => m.id + "=" + m.value);
  E.fired.length = 0;
  const seen = {};
  fire("focusout", "c_approach", "4"); seen.clickedAndLeft = commits().join();
  fire("input", "c_approach", "4", { isTrusted: false }); fire("focusout", "c_approach"); seen.untrusted = commits().join();
  fire("input", "c_approach", "4"); fire("keydown", "c_approach", null, { key: "ArrowLeft" }); await advance(10);
  seen.otherKey = commits().join(); fire("focusout", "c_approach"); seen.sameLeft = commits().join();
  fire("input", "c_approach", "45"); fire("input", "c_approach", "4", { inputType: "deleteContentBackward" });
  fire("focusout", "c_approach"); seen.takenBack = commits().join();
  fire("input", "c_approach", "4"); at("c_approach", "2"); fire("focusout", "c_approach"); seen.scriptWrite = commits().join();
  at("c_approach", "4");
  fire("input", "c_approach", "5"); fire("change", "c_approach", "5"); fire("focusout", "c_approach");
  seen.changedLeft = commits().join();
  fire("input", "sp_buffer", "12"); fire("focusout", "sp_buffer"); seen.buffer = commits().join();
  fire("input", "c_arrival", "3"); fire("keydown", "c_arrival", null, { key: "Enter" }); seen.sameEnterKey = commits().join();
  await advance(10); seen.sameEnter = commits().join();
  fire("focusout", "c_arrival"); seen.sameEnterLeft = commits().join();
  fire("input", "c_arrival", "3"); fire("keydown", "c_arrival", null, { key: "Enter" }); fire("input", "c_arrival", "35");
  await advance(10); seen.movedTick = commits().join();
  fire("change", "c_arrival", "35"); fire("focusout", "c_arrival"); seen.movedLeft = commits().join();
  fire("input", "c_arrival", "7"); fire("keydown", "c_arrival", null, { key: "Enter" }); fire("change", "c_arrival", "7");
  await advance(10); fire("focusout", "c_arrival"); seen.changedEnter = commits().join();
  const changes = E.fired.filter(f => f[1] === "change").map(f => f[0]);
  const want = { clickedAndLeft: "", untrusted: "", otherKey: "", sameLeft: "c_approach=4", takenBack: "c_approach=4",
                 scriptWrite: "c_approach=4", changedLeft: "c_approach=4,c_approach=5",
                 buffer: "c_approach=4,c_approach=5", sameEnterKey: "c_approach=4,c_approach=5",
                 sameEnter: "c_approach=4,c_approach=5,c_arrival=3", sameEnterLeft: "c_approach=4,c_approach=5,c_arrival=3",
                 movedTick: "c_approach=4,c_approach=5,c_arrival=3",
                 movedLeft: "c_approach=4,c_approach=5,c_arrival=3,c_arrival=35",
                 changedEnter: "c_approach=4,c_approach=5,c_arrival=3,c_arrival=35,c_arrival=7" };
  check("10c. a radius KEYED IN AS THE NUMBER ALREADY SHOWN in the controls window is relayed as a commit when left or "
        + "entered, and the supervising chart carries it out as a change; a field only clicked into, given an untrusted "
        + "input or another key, a key taken back or a field written since the key relays none; a changed one its own change alone; Enter's is dropped when the text moved after the key; "
        + "Buffer is left to the browser",
        () => !!K && K.id === "ctl-10" && JSON.stringify(seen) === JSON.stringify(want)
              && JSON.stringify(changes) === JSON.stringify(["c_approach", "c_approach", "c_arrival", "c_arrival", "c_arrival"])
              && F.fired.length === 0,
        () => "controls page " + (K && K.id) + "; " + JSON.stringify(seen) + "; the chart's changes " + JSON.stringify(changes)
              + "; the view-only chart " + F.fired.length);
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED" : "\nall checks passed");
process.exit(fails ? 1 : 0);
})();
