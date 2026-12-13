// tests/action_history.js - the Mission Status card keeps a history of what the console did (review #22, 2026-09-15).
//
// Andy: "There's no history of what the console did. Notes disappear after 4 s, and banners share one slot that about
// 40 different messages overwrite. Add a timestamped list of the last 20 actions to the Mission Status card."
// One recorder is fed by the three ways the console speaks - a command it sends, with the answer it got (the server's
// own note, or the refusal in words); a note it flashes; a banner it posts - newest first, 20 kept, a repeat of the
// newest counted up, kept in localStorage per viewer, and drawn into the card by patching rows, never by markup.
// DRIVEN: the page's own recordAction, historyText, fillHistoryRow, historyRow, renderHistory, cmd, cmdLabel, showNote,
// flashNote, showBanner, setCellText and storage helpers, over a DOM stub that counts inserts, removes and markup
// writes, a fetch that answers as the console does, and a store.
//
//   node tests/action_history.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// PROVEN BY MUTATION - 33 sidecar mutations RUN, 33/33 caught:
//   a command not recorded -> 1, 2, 5b, 6              the reply's note always the answer -> 2, 6
//   the reply's note never taken -> 1, 2, 6            a refusal recorded as a plain command -> 3
//   a refusal flashed through flashNote (two lines) -> 3, 4    a dropped command not recorded -> 4
//   a flashed note not recorded -> 5, 5b, 7, 8, 9      a banner recorded on every re-assertion -> 5
//   a banner never recorded -> 5, 5b, 10               no counting up -> 5, 5b, 6, 9
//   a repeat matched on answer text only -> 6          banners merged only with the newest line -> 5b
//   commands merged anywhere -> 5b                     a merged banner left where it was -> 5b
//   banner numbers not set aside -> 5b                 a merged banner keeps its old words -> 5b
//   the cap dropped -> 7, 9                            oldest first -> 2, 4, 5, 5b, 6, 7, 8, 9
//   not persisted -> 8, 9                              storage trusted as it is -> 8
//   a repeat rebuilds the list -> 9                    a moved row rebuilt, not moved -> 5b
//   a new entry rebuilds the list -> 5b, 9             the last row not dropped -> 7, 9
//   written as markup -> 1, 2, 3, 4, 5b, 6, 9, 10      no truncation -> 10
//   the count not shown -> 5b, 6, 9                    the tooltip loses the text -> 10
//   refusals not styled apart -> 10                    disarm named Arm -> 11
//   a deviation loses its reason -> 11                 the section removed from the card -> 12
//   not drawn at load -> 8, 9, 12
// ⚠ THE FIRST RUN CAUGHT 24 OF 27, AND ALL THREE MISSES WERE THIS SUITE: check 5 never asserted the re-asserted
// banner's own count (recording every re-assertion read as one line "×10"); damaged storage CRASHED the world's
// construction instead of failing check 8; and commenting out the load-time draw broke the harness's block anchor, so
// that mutant crashed too. A crash is not a catch - it names nothing. And the DOM stub's insertBefore first COPIED a
// node already in the list instead of moving it, which is not what a browser does; 5b found it.
//
// LIVE (port 8796, a temp copy running Andy's Eastport plan): after Arm, Upload, Start, Pause, E-STOP on and off and a
// Return home the E-STOP had disarmed, the card read, newest first, "Return home — refused: ARM before commanding the
// boat" (red), "E-STOP released — Command E-STOP released (still SAFE/disarmed).", "E-STOP — COMMAND E-STOP latched...",
// "Pause — Paused (next waypoint held).", "Speed high — Speed: high (14.0 kn) - applied live." (the speed governor's own
// command), "Start — Survey started (will Return-to-Home at the end).", "Upload — Run plan uploaded (719 waypoints ·
// ENC-routed, rth).", "Arm — ARMED...", and the load banners in amber; a reload brought all of it back. Two faults were
// found THERE, not here: a time column left a 196 px card ~23 characters a line (a banner took seven lines), so the
// time runs inline and a row shows 120 characters; and every load posts two banners - four reloads had taken eight
// lines - so a banner posted again moves up, matched with its numbers set aside (the zone count read 585, 599, 737).
// After both: three reloads, two lines, each ×3.
//
// A NEW MISSION STARTS ITS OWN HISTORY (Andy, 2026-10-14: "Mission Status Card: Delete history and intent after each
// mission. These data are available in playback. It confuses the current mission." - when the NEXT one starts, his
// choice): 14 newMission keeps only the lines since the press, stored, redrawn, the boundary logged; 15 a page takes up
// another page's write; 16 the commands that start one (Upload, Sail passage, RTH along a passage) and the ones that do
// not (Upload from here, Continue past a hold, the RTH chain and the low-fuel shift). Go-To, RTH and Transit are DRIVEN
// in tests/command_result.js 54, Sail passage in tests/passage_sail.js 4.
//
// NOTE: the page's script is <script type="module">, which runs STRICT; the lifted code runs in a strict function here.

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

console.log("The Mission Status card keeps a history of what the console did:");

// ── a DOM that counts ────────────────────────────────────────────────────────────────────────────────────────────
const W = { inserts: 0, removes: 0, markup: 0 };
function textNode(v) { return { nodeType: 3, nodeValue: String(v) }; }
function makeEl(tag, id) {
  const el = { tagName: tag, id: id || "", className: "", title: "", style: {}, childNodes: [] };
  Object.defineProperty(el, "firstChild", { get: () => el.childNodes[0] || null });
  Object.defineProperty(el, "lastChild", { get: () => el.childNodes[el.childNodes.length - 1] || null });
  Object.defineProperty(el, "textContent", {
    get: () => el.childNodes.map((n) => (n.nodeType === 3 ? n.nodeValue : n.textContent)).join(""),
    set: (v) => { el.childNodes = String(v) === "" ? [] : [textNode(v)]; },
  });
  Object.defineProperty(el, "innerHTML", { get: () => "", set: () => { W.markup++; } });
  // like the DOM, inserting a node that is already a child MOVES it
  const detach = (c) => { const j = el.childNodes.indexOf(c); if (j >= 0) el.childNodes.splice(j, 1); };
  el.appendChild = (c) => { detach(c); el.childNodes.push(c); W.inserts++; return c; };
  el.insertBefore = (c, ref) => { detach(c); const i = el.childNodes.indexOf(ref); if (i < 0) el.childNodes.push(c); else el.childNodes.splice(i, 0, c); W.inserts++; return c; };
  el.removeChild = (c) => { const i = el.childNodes.indexOf(c); if (i >= 0) el.childNodes.splice(i, 1); W.removes++; return c; };
  return el;
}
function makeStore(init) {
  const map = new Map(init ? [["asv_history_v1", init]] : []);
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}
// fetch answering as the console's POST dispatch does: 200 {ok, state}, 409 {error, state}, or a dropped connection
function makeFetch() {
  const f = async (url, init) => {
    f.calls.push({ url, body: JSON.parse(init.body || "{}") });
    const a = f.next.shift() || { status: 200, body: { ok: true, state: { note: f.note } } };
    if (a.drop) throw new TypeError("Failed to fetch");
    return { ok: a.status < 400, status: a.status, json: async () => a.body };
  };
  f.calls = []; f.next = []; f.note = "Simulator connected. No hardware in the loop.";
  return f;
}

// The history's declarations and functions, lifted one by one; and the page's own load-time draw, lifted only if the
// page still makes it - a page that stopped drawing at load is a failed check below, not a harness that cannot start.
const HIST_DECLS = decl(/^const HISTORY_MAX = [^;]*;/m) + "\n" + grab("historyStored") + "\n"
  + decl(/^let actionLog = historyStored\(\);$/m);
// the page's own listener for another page's write (2026-10-14), lifted whole; null if it is gone (check 15 says so)
const STORAGE_LISTENER = (/^window\.addEventListener\("storage", e => \{\n  if\(e\.key !== HISTORY_KEY\) return;\n[^\n]*\n\}\);$/m.exec(H) || [""])[0];
const LOAD_CALL = /^renderHistory\(\);$/m.test(H) ? "renderHistory();" : "";
const HISTORY_SHOW = Number(/HISTORY_SHOW = (\d+)/.exec(H)[1]);
function makeWorld(store) {
  const els = { "#historyBody": makeEl("div", "historyBody"), "#note": makeEl("div", "note"), "#encbanner": makeEl("div", "encbanner") };
  const doc = { createElement: (t) => makeEl(t) };
  const fetchStub = makeFetch();
  const body = [
    "\"use strict\";",
    "const $ = (s) => els[s];",
    "let S = { note: fetchStub.note };",
    // review #14: cmd() asks whether this tab is the supervising one. This world is a supervising tab - the
    // view-only refusal is tests/supervisor_page.js's subject, not this suite's.
    "const supervising = () => true; const CLIENT_ID = \"test-tab\";",
    "const SUPERVISOR_ANY = [\"/api/cmd/stop\", \"/api/cmd/pause\", \"/api/cmd/estop\"];",
    // cmd() bounds its own fetch (2026-09-22); the bound comes across from the page.
    decl(/^const CMD_TIMEOUT_MS = [^;]*;/m),
    grab("lsGet"), grab("lsSet"), grab("lsDel"), grab("setCellText"),
    HIST_DECLS,
    // recordAction posts a NEW row into the session log (2026-09-25, playback's History card); the post is
    // tests/page_log_posts.js's subject - here it must merely find its name. (Recorded since 2026-10-14: newMission's
    // boundary, check 14.)
    "const logClient = (k, d) => logs.push([k, d]);",
    // recordAction also feeds the ALERTS card's own tail (2026-09-28) - stubbed here so the history's insert
    // economy (check 10) is measured alone; the real renderAlertRecent is check 13's subject. (Counted, check 14.)
    "const renderAlertRecent = () => { counts.alerts++; };",
    ["recordAction", "historyText", "fillHistoryRow", "historyRow", "renderHistory", "newMission", "clockHMS", "dateHMS"].map(grab).join("\n"),
    LOAD_CALL,
    STORAGE_LISTENER,
    grab("cmd").replace(/^function cmd/, "async function cmd"), grab("cmdLabel"), decl(/^let noteTimer = [^;]*;/m),
    grab("showNote"), grab("flashNote"), grab("showBanner"),
    "return { recordAction, renderHistory, newMission, cmd, cmdLabel, flashNote, showBanner, get log(){ return actionLog; },",
    "         setNote: (n) => { S.note = n; } };",
  ].join("\n");
  const logs = [], counts = { alerts: 0, writes: 0 }, handlers = {};
  const win = { addEventListener: (k, f) => { handlers[k] = f; } };
  const setItem = store.setItem; store.setItem = (k, v) => { counts.writes++; return setItem(k, v); };
  const w = new Function("els", "document", "localStorage", "fetch", "fetchStub", "setTimeout", "clearTimeout", "window", "logs", "counts", body)(
    els, doc, store, fetchStub, fetchStub, () => 0, () => {}, win, logs, counts);
  w.els = els; w.fetch = fetchStub; w.store = store; w.logs = logs; w.counts = counts; w.handlers = handlers;
  return w;
}
const rowsOf = (w) => w.els["#historyBody"].childNodes.filter((n) => /\bhrow\b/.test(n.className));
const rowText = (r) => r.lastChild.textContent;

(async () => {
  // 1-2. a command and its answer
  const W1 = makeWorld(makeStore());
  W1.fetch.note = "Run plan uploaded (722 waypoints · ENC-routed, rth).";
  await W1.cmd("/api/cmd/upload", { route: [{}, {}] });
  W1.setNote(W1.fetch.note);                          // the next frame brings the server's note to the page
  const firstRow = rowsOf(W1)[0];
  check("1. a command that is answered is one line: the operator's word for it and the server's own note in reply",
        () => W1.log.length === 1 && W1.log[0].kind === "cmd" && rowText(firstRow) === "Upload — Run plan uploaded (722 waypoints · ENC-routed, rth).",
        () => rowsOf(W1).map(rowText).join(" | "));
  await W1.cmd("/api/cmd/start");
  check("2. a reply that leaves the server's note as it was borrows no answer from an earlier command",
        () => W1.log.length === 2 && rowText(rowsOf(W1)[0]) === "Start" && rowText(rowsOf(W1)[1]).startsWith("Upload — Run plan"),
        () => rowsOf(W1).map(rowText).join(" | "));

  // 3-4. refused, and dropped
  const W3 = makeWorld(makeStore());
  W3.fetch.next.push({ status: 409, body: { error: "not armed", state: { note: W3.fetch.note } } });
  const r3 = await W3.cmd("/api/cmd/start");
  check("3. a REFUSED command is ONE line - the command and the refusal in words - and the refusal still flashes",
        () => r3.ok === false && W3.log.length === 1 && W3.log[0].kind === "refused" && rowText(rowsOf(W3)[0]) === "Start — refused: not armed"
              && W3.els["#note"].textContent === "not armed" && W3.els["#note"].style.display === "block",
        () => rowsOf(W3).map(rowText).join(" | ") + "; on screen: '" + W3.els["#note"].textContent + "'");
  W3.fetch.next.push({ drop: true });
  await W3.cmd("/api/cmd/stop");
  check("4. a command the network dropped says so, once",
        () => W3.log.length === 2 && rowText(rowsOf(W3)[0]) === "Stop — network error" && W3.els["#note"].textContent === "network error",
        () => rowsOf(W3).map(rowText).join(" | "));

  // 5. notes and banners
  const W5 = makeWorld(makeStore());
  W5.flashNote("Keep-out 12 s ahead and closing — HOLDING.");
  for (let i = 0; i < 10; i++) W5.showBanner("⚠ CONSOLE LOOP FAULT — the guard raised 3 time(s).");   // re-asserted per frame
  const afterRepeat = W5.log.length;
  W5.showBanner("3 transit(s) auto-routed around obstacles (amber).");
  W5.els["#encbanner"].style.display = "none";          // cleared ...
  W5.showBanner("3 transit(s) auto-routed around obstacles (amber).");   // ... and posted again
  check("5. a flashed note is kept; a banner is kept when it is POSTED - ten re-assertions of the same words on screen "
        + "are one posting, counted once - and a banner posted again after it was cleared is kept again",
        () => afterRepeat === 2 && W5.log.length === 3 && W5.log[0].n === 2 && W5.log[1].kind === "banner" && W5.log[1].n === 1
              && W5.log[2].kind === "note",
        () => W5.log.map((a) => a.kind + ":" + a.label.slice(0, 24) + " x" + a.n).join(" | "));

  // 5b. a banner posted again later moves up; commands keep their order
  const W5b = makeWorld(makeStore());
  W5b.showBanner("Extracting ENC nogo boundaries for the operating area…");
  W5b.showBanner("Nogo established (585 nogo zone(s) · band harbor).");
  W5b.flashNote("Speed changed");
  const loadRow = rowsOf(W5b)[2];                        // the first banner's row, before the page loads again
  W5b.els["#encbanner"].style.display = "none";
  W5b.showBanner("Extracting ENC nogo boundaries for the operating area…");     // the next load posts both again ...
  W5b.showBanner("Nogo established (737 nogo zone(s) · band harbor).");        // ... the count grown since
  const texts5b = rowsOf(W5b).map(rowText);
  await W5b.cmd("/api/cmd/start"); await W5b.cmd("/api/cmd/pause"); await W5b.cmd("/api/cmd/start");
  const order = W5b.log.slice(0, 3).map((a) => a.label).join(", ");
  check("5b. a banner posted again after other lines MOVES its line to the top counted up - the same row, moved, its "
        + "numbers set aside in the match and the newest words shown - so the load-time banners of four reloads are two "
        + "lines, not eight; commands are never merged past the newest line, so Start, Pause, Start stays three lines in "
        + "that order",
        () => texts5b.length === 3 && texts5b[0] === "Nogo established (737 nogo zone(s) · band harbor). ×2"
              && texts5b[1] === "Extracting ENC nogo boundaries for the operating area… ×2" && texts5b[2] === "Speed changed"
              && rowsOf(W5b)[4] === loadRow && order === "Start, Pause, Start",
        () => texts5b.join(" | ") + "; then " + order + "; moved row is the same node: " + (rowsOf(W5b)[4] === loadRow));

  // 6. a repeat of the newest counts up
  const W6 = makeWorld(makeStore());
  W6.fetch.note = "Speed: low (3.0 kn) - applied live.";
  await W6.cmd("/api/cmd/speed", { speed: "low" });
  W6.setNote(W6.fetch.note);
  for (let i = 0; i < 4; i++) await W6.cmd("/api/cmd/speed", { speed: "low" });
  await W6.cmd("/api/cmd/speed", { speed: "high" });
  check("6. the same command sent five times is ONE line counted up - the first reply's answer kept, the time the "
        + "last - and a different one is a new line",
        () => W6.log.length === 2 && W6.log[1].n === 5 && rowText(rowsOf(W6)[1]) === "Speed low — Speed: low (3.0 kn) - applied live. ×5"
              && rowText(rowsOf(W6)[0]) === "Speed high",
        () => rowsOf(W6).map(rowText).join(" | "));

  // 7. the cap
  const W7 = makeWorld(makeStore());
  for (let i = 1; i <= 25; i++) W7.flashNote("note " + i);
  check("7. twenty are kept, newest first: the 25th is at the top and the first five are gone",
        () => W7.log.length === 20 && W7.log[0].label === "note 25" && W7.log[19].label === "note 6" && rowsOf(W7).length === 20,
        () => W7.log.length + " kept, " + W7.log[0].label + " ... " + W7.log[19].label + ", " + rowsOf(W7).length + " rows");

  // 8. it outlives the page
  const W8 = makeWorld(W7.store);
  // built inside a guard: a history that throws at load would stop the page, and here it must fail check 8, not the run
  const loadFrom = (raw) => { try { return makeWorld(makeStore(raw)); } catch (e) { return { log: [], threw: e.message }; } };
  const damaged = [loadFrom("{\"not\":\"a list\"}"), loadFrom("[{\"t\":1},null,{\"label\":\"ok\",\"t\":5}]"), loadFrom("not json")];
  check("8. a reload brings the history back and draws it; storage holding something else gives back only what is "
        + "whole, without throwing",
        () => W8.log.length === 20 && W8.log[0].label === "note 25" && rowsOf(W8).length === 20
              && damaged.every((d) => !d.threw) && damaged[0].log.length === 0 && damaged[1].log.length === 1 && damaged[1].log[0].label === "ok" && damaged[2].log.length === 0,
        () => "restored " + W8.log.length + " (" + rowsOf(W8).length + " rows); damaged stores gave "
              + damaged.map((d) => (d.threw ? "THREW " + d.threw : d.log.length)).join(", "));

  // 9. patched in place
  const before = rowsOf(W8).slice();
  let s = { ...W };
  W8.flashNote("note 25");                              // a repeat of the newest
  const repeat = { inserts: W.inserts - s.inserts, removes: W.removes - s.removes };
  const sameAfterRepeat = rowsOf(W8).every((r, i) => r === before[i]);
  s = { ...W };
  W8.flashNote("note 26 <b>not markup</b>");            // a new one
  const fresh = { inserts: W.inserts - s.inserts, removes: W.removes - s.removes };
  const after = rowsOf(W8);
  check("9. the card is patched, not rebuilt: a repeat rewrites the top row's text in the same row; a new entry inserts "
        + "one row and drops the last, the other nineteen the same nodes; and a message is text, never markup",
        () => repeat.inserts === 0 && repeat.removes === 0 && sameAfterRepeat && rowText(before[0]) === "note 25 ×2"
              && fresh.inserts === 3 && fresh.removes === 1 && after.length === 20 && after.slice(1).every((r, i) => r === before[i])
              && rowText(after[0]) === "note 26 <b>not markup</b>" && W.markup === 0,
        () => "repeat: " + repeat.inserts + " inserts / " + repeat.removes + " removes; new: " + fresh.inserts + " inserts (a row and its two cells) / "
              + fresh.removes + " removes; markup writes " + W.markup);

  // 10. long words, and the time
  const W10 = makeWorld(makeStore());
  const long = "⚠⚠ IN EXTREMIS — being set onto a pier and stopping would not answer it. " + "x".repeat(300);
  W10.showBanner(long);
  const r10 = rowsOf(W10)[0];
  check("10. a long message is cut to fit the card with an ellipsis, and the row's tooltip carries all of it with the "
        + "date and time",
        () => rowText(r10).length === HISTORY_SHOW && HISTORY_SHOW <= 160 && rowText(r10).endsWith("…") && r10.title.endsWith(long)
              && /^\d\d:\d\d:\d\d$/.test(r10.firstChild.textContent) && r10.className === "hrow banner",
        () => rowText(r10).length + " chars shown; time '" + r10.firstChild.textContent + "'; class " + r10.className);

  // 11. the words
  const L = W10.cmdLabel;
  check("11. commands are named in the operator's words: arm and disarm, E-STOP and its release, the speed key, a "
        + "deviation with its reason, a ROC operation",
        () => L("/api/cmd/arm", { on: true }) === "Arm" && L("/api/cmd/arm", { on: false }) === "Disarm"
              && L("/api/cmd/estop", { on: true }) === "E-STOP" && L("/api/cmd/estop", { on: false }) === "E-STOP released"
              && L("/api/cmd/speed", { speed: "low" }) === "Speed low"
              && L("/api/cmd/amend", { note: "Deviation: 4 m right to keep clear of a pier." }) === "Route amended — Deviation: 4 m right to keep clear of a pier."
              && L("/api/roc", { op: "select_home" }) === "ROC select home" && L("/api/cmd/rth") === "Return home",
        () => [L("/api/cmd/arm", { on: false }), L("/api/cmd/estop", { on: false }), L("/api/roc", { op: "select_home" })].join(" | "));

  // 12. where it lives
  const card = H.slice(H.indexOf('<div class="vcard" id="vcard">'), H.indexOf('<div class="vminipill" id="vReopen"'));
  const iHist = H.indexOf("const HISTORY_MAX = "), iRender = H.indexOf("\nrenderHistory();\n");
  // 13. THE ALERTS CARD'S TAIL (2026-09-28): the last few banners, notes and refusals, newest first, so a note that
  //     faded four seconds ago is still there to read - commands are the history's business, not this list's.
  {
    const els13 = { "#alertRecent": makeEl("div", "alertRecent") };
    const t0 = new Date(2026, 8, 28, 10, 6, 37).getTime();
    const log13 = [
      { t: t0 + 9000, kind: "note", label: "Keep-out 45 s ahead \u2014 SLOWED to low.", answer: "", n: 3 },
      { t: t0 + 8000, kind: "cmd", label: "Start", answer: "Survey started", n: 1 },
      { t: t0 + 7000, kind: "banner", label: "\u26a0 SLOW \u2014 AIS: FRIGGA (20 x 8 m assumed) ahead in 45 s (61.8 m off).", answer: "", n: 1 },
      { t: t0 + 6000, kind: "refused", label: "Go-To", answer: "refused: ARM first", n: 1 },
      { t: t0 + 5000, kind: "note", label: "n5", answer: "", n: 1 }, { t: t0 + 4000, kind: "note", label: "n4", answer: "", n: 1 },
      { t: t0 + 3000, kind: "note", label: "n3", answer: "", n: 1 }, { t: t0 + 2000, kind: "note", label: "n2", answer: "", n: 1 },
      { t: t0 + 1000, kind: "banner", label: "b1", answer: "", n: 1 },
    ];
    const body13 = ["\"use strict\";", "const $ = (s) => els[s];", decl(/^const ALERT_WHERE_KEY = [^;]*;/m),
                    grab("historyText"), grab("clockHMS"), grab("renderAlertRecent"), "renderAlertRecent(); return els;"].join("\n");
    let rows13 = null, err13 = null;
    try { new Function("els", "document", "actionLog", body13)(els13, { createElement: (t) => makeEl(t) }, log13); rows13 = els13["#alertRecent"].childNodes; }
    catch (e) { err13 = e.message; }
    check("13. the ALERTS card's tail lists the last six banners, notes and refusals newest first - never a command - each with its time, the repeat count, and its kind on the row",
          () => !err13 && rows13.length === 6 && rows13.every(r => /\barow\b/.test(r.className))
                && rows13[0].className === "arow note" && rows13[0].childNodes[0].textContent === "10:06:46"
                && rows13[0].childNodes[1].textContent === "Keep-out 45 s ahead \u2014 SLOWED to low. \u00d73"
                && rows13[1].className === "arow banner" && /FRIGGA/.test(rows13[1].childNodes[1].textContent)
                && rows13[2].className === "arow refused" && rows13[2].childNodes[1].textContent === "Go-To \u2014 refused: ARM first"
                && rows13[5].childNodes[1].textContent === "n3" && !rows13.some(r => /Start/.test(r.childNodes[1].textContent)),
          () => err13 ? "THREW: " + err13 : rows13.map(r => r.className + ": " + r.childNodes.map(c => c.textContent).join(" ")).join(" | "));
  }
  // 14. A NEW MISSION STARTS ITS OWN HISTORY: lines from before the press go, the lines since stay - stored, the card
  //     redrawn, the alerts card's tail with it, the boundary logged for playback; nothing older, nothing written.
  {
    const T = 1791990000000;
    const e = (dt, kind, label) => ({ t: T + dt, kind, label, answer: "", n: 1 });
    const stored = [e(5000, "cmd", "Go-To"), e(4000, "banner", "Routing to the point"), e(3000, "note", "End of plan"),
                    e(2000, "cmd", "Start"), e(1000, "cmd", "Upload")];
    const W14 = makeWorld(makeStore(JSON.stringify(stored)));
    const before = { writes: W14.counts.writes, alerts: W14.counts.alerts };
    W14.newMission(T + 3500, "Go-To");
    const after = { log: W14.log.map((a) => a.label), rows: rowsOf(W14).map(rowText), store: JSON.parse(W14.store.getItem("asv_history_v1")).map((a) => a.label),
                    writes: W14.counts.writes - before.writes, alerts: W14.counts.alerts - before.alerts, logs: W14.logs.slice() };
    const w2 = W14.counts.writes;
    W14.newMission(T, "Upload");                          // nothing older than this: nothing goes, nothing is written
    check("14. A NEW MISSION STARTS ITS OWN HISTORY (newMission): the lines from before the press go, the lines since "
          + "stay, newest first - stored, the card redrawn and the alerts card's tail with it, the boundary logged with what "
          + "went; a press with nothing older drops nothing and writes nothing, and is still logged",
          () => JSON.stringify(after.log) === '["Go-To","Routing to the point"]' && JSON.stringify(after.rows) === '["Go-To","Routing to the point"]'
                && JSON.stringify(after.store) === JSON.stringify(after.log) && after.writes === 1 && after.alerts === 1
                && after.logs.length === 1 && after.logs[0][0] === "mission_new" && after.logs[0][1].what === "Go-To" && after.logs[0][1].dropped === 3
                && W14.counts.writes === w2 && W14.log.length === 2 && W14.logs[1][0] === "mission_new" && W14.logs[1][1].dropped === 0,
          () => JSON.stringify({ after, then: W14.logs }));
  }
  // 15. ANOTHER PAGE'S WRITE IS TAKEN UP: the controls window or a second chart page writes the store; this page adopts it
  //     and redraws - a different key is left alone
  {
    const W15 = makeWorld(makeStore(JSON.stringify([{ t: 1, kind: "cmd", label: "Old A", answer: "", n: 1 },
                                                    { t: 2, kind: "cmd", label: "Old B", answer: "", n: 1 }])));
    const h = W15.handlers.storage;
    W15.store.map.set("asv_history_v1", JSON.stringify([{ t: 9, kind: "cmd", label: "New", answer: "", n: 1 }]));
    if (h) h({ key: "asv_units" });
    const ignored = W15.log.map((a) => a.label);
    if (h) h({ key: "asv_history_v1" });
    check("15. ANOTHER PAGE'S WRITE IS TAKEN UP: the store written elsewhere, this page's list and card become it; a write "
          + "to another key changes nothing",
          () => !!h && STORAGE_LISTENER !== "" && JSON.stringify(ignored) === '["Old A","Old B"]'
                && JSON.stringify(W15.log.map((a) => a.label)) === '["New"]' && JSON.stringify(rowsOf(W15).map(rowText)) === '["New"]',
          () => JSON.stringify({ listener: !!h, ignored, now: W15.log.map((a) => a.label) }));
  }
  // 16. WHO STARTS ONE: Upload (both of its accepted paths - the routed one and the one sent with no model), unless it is
  //     Upload from here or the Continue past a hold; Sail passage, after its first section is sent; and the RTH button's
  //     way home along a passage - the time taken at the press, before anything is awaited
  {
    const up = (() => { const st = H.indexOf("async function doUpload("); let k = H.indexOf("{", H.indexOf(")", st)), d = 0;
      for (;;) { const c = H[k]; if (c === "{") d++; else if (c === "}") { d--; if (!d) break; } k++; } return H.slice(st, k + 1); })();
    const sp = grab("sailPassage"), sh = grab("sailHome"), rth = grab("doRTH"), go = grab("doGoTo"), tr = grab("doTransit");
    const code = (src) => src.replace(/\/\/[^\n]*/g, "");      // (an "await" in a comment is no await)
    const firstAwait = (src) => code(src).indexOf("await ");
    const atPress = (src) => code(src).indexOf("missionAt") > 0 && code(src).indexOf("missionAt") < firstAwait(src);
    const ups = up.match(/if\(!fromSv && !release\) newMission\(missionAt, "Upload"\);/g) || [];
    const pins = {
      upload: ups.length === 2 && up.indexOf('setPlanIntent("survey", raw, raw.route, false, pressedAt);') < up.indexOf("newMission(") && atPress(up),
      sail: atPress(sp) && sp.indexOf('newMission(missionAt, "Sail passage");') > sp.indexOf("if(r.error || r.soft)"),
      home: /function sailHome\(H, brk, far, missionAt = null, how = null\)/.test(sh)
            && /if\(missionAt != null\) newMission\(missionAt, fresh \? "RTH as a passage home" : "RTH along the passage"\);/.test(sh)
            && sh.indexOf("newMission(") > sh.indexOf("if(r.error || r.soft)"),
      // (2026-11-13) the way home planned as a passage from where she is: the press's time handed through to sailHome
      // (the review, 2026-11-13: the press's fence and the monitor's rule handed through on `how`; the one plan in sailHomeFreshRun)
      fresh: /const out = await sailHomeFresh\(brk, far, missionAt, how\);/.test(rth)
             && /fl\.done = sailHomeFreshRun\(brk, far, missionAt, fl\);/.test(grab("sailHomeFresh"))
             && /return sailHome\(homePassageRecord\(out\.plan, fl\.lowFuel\), brkNow, far, missionAt, how\);/.test(grab("sailHomeFreshRun")),
      rth: /const missionAt = chained \|\| \(opts && opts\.breakWhy\) \? null : Date\.now\(\);/.test(rth)
           // (2026-11-16: the fence handed on a `how` doRTH keeps, so it can read back what withdrew the way home)
           && /const how = \{fence: rthFence\(chained\), chained, issuer\};[^\n]*\n\s*const out = await sailHome\(H, brk, far, missionAt, how\);/.test(rth) && atPress(rth),   // (+ who sent it: 2026-12-13)
      press: atPress(go) && atPress(tr),
    };
    check("16. WHO STARTS ONE: Upload on both of its accepted paths but not Upload from here or the Continue past a hold; "
          + "Sail passage once its first section is sent; the RTH button's way home along a passage - or planned as one from "
          + "where she is (2026-11-13) - not the chain's (the mission she is on, 2026-11-12) or the low-fuel shift's - each "
          + "timed at the press, before anything is awaited",
          () => Object.values(pins).every(Boolean),
          () => JSON.stringify(pins));
  }
  check("12. the section is on the Mission Status card, and the history is declared and drawn at the top of the module - "
        + "before any code that can post a banner or flash a note",
        () => /id="v_history"/.test(card) && /id="historyBody"/.test(card) && iHist > 0 && iRender > iHist
              && iRender < H.indexOf("let track = loadTrack();") && iRender < H.indexOf("async function cmd(")
              && iRender < H.indexOf("function showBanner("),
        () => "declared at " + iHist + ", drawn at " + iRender + "; first showBanner at " + H.indexOf("function showBanner("));

  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();
