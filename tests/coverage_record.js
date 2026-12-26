// tests/coverage_record.js - the page keeps the record of lines run on the console, and a survey can be marked by hand.
//
// The review of bounded survey planning (2026-12-25), findings D4 and D13. Which part of each survey line she has run
// was kept in one browser: another browser or PC showed every tile as planned, and Run all tiles would have flown the
// first tile again. A stall of the page left a hole in a line that nothing closed, and nothing let the operator say
// the tile was done. And the lines record was written the first time a run left "running" and never again.
//
// DRIVEN: the page's own trackLineCoverage, saveLineCov, covLoad, covSend, covTick, clearSurveyProgress, markSurvey and
// logLinesIfRun, lifted from static/asv.html, against a console that keeps the record as asv_console.py does
// (tests/coverage_store.py holds that side). The frame's three statements that write the lines record are lifted out
// of onState as text and run.
//
//   node tests/coverage_record.js      # exit 0 = pass, 1 = fail   (stdlib Node)
"use strict";
// A throw outside a check() is reported as a failed check, never a silent death.
function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 4).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);
const fs = require("fs");
const path = require("path");
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const ASV_HTML = process.env.ASV_HTML || path.join(APP, "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const SVS = require(path.join(APP, "static", "js", "surveys.js"));

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? cond() : cond);
        note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + String(note).slice(0, 700) + "]" : ""));
  if (!ok) fails++;
}
function grab(name) {
  const start = H.search(new RegExp("(async )?function " + name + "\\("));
  if (start < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  let k = H.indexOf("{", H.indexOf(")", start)), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
function decl(re) {
  const m = H.match(new RegExp(re, "m"));
  if (!m) throw new Error("declaration " + re + " not found in the page (renamed?)");
  return m[0];
}
const J = JSON.stringify;
const same = (a, b) => J(a) === J(b);
const tick = () => new Promise((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 12; i++) await tick(); };

// ── a console that keeps the record as asv_console.py does ──────────────────────────────────────────────────────────
function consoleOf(rev, cov) {
  const C = { rev: rev || 0, cov: JSON.parse(J(cov || {})), posts: [], gets: 0, fail: "", bad: null, hold: null };
  const join = (a, b) => b.reduce((l, x) => SVS.addCoverage(l, x[0], x[1], 1), (a || []).slice());
  const answer = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  C.fetch = async (url, opt) => {
    if (url !== "/api/coverage") throw new Error("unexpected fetch " + url);
    if (C.hold) await C.hold;
    if (C.fail === "down") throw new Error("down");
    if (C.fail) return answer(503, { error: C.fail });
    if (!opt || !opt.method) { C.gets++; return answer(200, C.bad || { rev: C.rev, cov: JSON.parse(J(C.cov)) }); }
    const b = JSON.parse(opt.body); C.posts.push(b);
    const before = J(C.cov);
    for (const k of b.drop || []) delete C.cov[k];
    for (const k in b.set || {}) if (!(b.drop || []).includes(k)) C.cov[k] = join(C.cov[k], b.set[k]);
    if (J(C.cov) !== before) C.rev++;
    return answer(200, { ok: true, rev: C.rev });
  };
  return C;
}

// ── the page ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const DECLS = ["^const LINE_DONE_FRAC = [^;]*;", "^const COV_STEP_MAX_M = [^;]*;.*$", "^const LINE_COV_KEY = [^;]*;", "^let lineCov = .*$",
               "^let covPrev = null, covSavedAt = 0;", "^const LINE_COV_DIRTY_KEY = [^;]*;", "^const COV_SEND_MS = [^;]*;.*$",
               "^const COV_READ_RETRY_MS = [^;]*;", "^let covRev = null, [^;]*;", "^const covDirty = .*$", "^const covDrop = .*$"].map(decl);
const FNS = ["lineCovFrame", "lineGeoKey", "trackLineCoverage", "saveLineCov", "lineDoneFrac", "covJoin", "covOk", "covSay", "covTick",
             "covLoad", "covSend", "clearSurveyProgress", "surveyUnderWay", "markSurvey"].map(grab);
const M_PER_DEG = 111320;
/** A page: `o` is {store: the browser's kept values, con: the console, lines, surveys, role}. */
function page(o) {
  const store = o.store || new Map(), con = o.con;
  const w = { notes: [], logs: [], asks: [], answer: true, clock: 1e6, tablesDrawn: 0, run: { run: "idle", aboard: null } };
  const src = `
    const lsGet = (k, d) => store.has(k) ? JSON.parse(store.get(k)) : d;
    const lsSet = (k, v) => { store.set(k, JSON.stringify(v)); };
    const Date = { now: () => w.clock };
    const fetch = (u, opt) => con.fetch(u, opt);
    const flashNote = (t) => { w.notes.push(t); };
    const logClient = (kind, data) => { w.logs.push([kind, data]); };
    const guiConfirm = async (title, say, opt) => { w.asks.push([title, say, opt]); if(w.onAsk) w.onAsk(); return w.answer; };
    const renderSurveyTable = () => { w.tablesDrawn++; };
    const renderTilesCard = () => {};
    const tileRunNow = () => w.run;
    let _tilesKey = "k";
    let UIROLE = ${J(o.role || "main")}, missionLoaded = ${o.unloaded ? "false" : "true"};
    let mission = w.mission, asv = null, runLineIdx = -1;
    const toEN = (p, o) => ({ e: (p.lon - o.lon) * ${M_PER_DEG}, n: (p.lat - o.lat) * ${M_PER_DEG} });
    const distTo = (a, b) => Math.hypot((b.lon - a.lon) * ${M_PER_DEG}, (b.lat - a.lat) * ${M_PER_DEG});
    const surveyById = (id) => (mission.surveys || []).find(s => s.id === id) || null;
    const surveyLabel = (s) => "S" + s.no;
    ${DECLS.join("\n")}
    ${FNS.join("\n")}
    return { trackLineCoverage, saveLineCov, lineDoneFrac, lineCovFrame, covTick, covLoad, covSend, clearSurveyProgress, markSurvey,
             at: (i, p) => { runLineIdx = i; asv = p; },
             get cov(){ return lineCov; }, set cov(v){ lineCov = v; }, get rev(){ return covRev; },
             get dirty(){ return [...covDirty].sort(); }, get drop(){ return [...covDrop].sort(); },
             get tilesKey(){ return _tilesKey; }, setLoaded: (v) => { missionLoaded = v; } };`;
  w.mission = { lines: o.lines || [], surveys: o.surveys || [] };
  const p = new Function("store", "con", "w", "addCoverage", "coveredM", src)(store, con, w, SVS.addCoverage, SVS.coveredM);
  return Object.assign(p, { w, store });
}
// lines along a meridian, 1,113.2 m each: line i of survey sv at longitude -67 - i/100
const line = (i, sv, back) => { const a = { lat: 44.9, lon: -67 - i / 100 }, b = { lat: 44.91, lon: -67 - i / 100 };
                                return Object.assign(back ? { a: b, b: a } : { a, b }, sv ? { sv } : {}); };
const key = (i) => "44.900000," + (-67 - i / 100).toFixed(6) + ",44.910000," + (-67 - i / 100).toFixed(6);
const LEN = 0.01 * M_PER_DEG;
/** She runs line `i` from `m0` to `m1` meters along it (its south end is 0), a frame every `step` m. */
function runLine(p, i, m0, m1, step) {
  const lon = -67 - i / 100, d = m1 > m0 ? 1 : -1;
  for (let m = m0; d * (m1 - m) >= -1e-9; m += d * (step || 10)) { p.at(i, { lat: 44.9 + m / M_PER_DEG, lon }); p.trackLineCoverage(); }
}
const covered = (list) => SVS.coveredM(list, 0, 1e9);
// (meters to the nearest whole one: a position is a latitude, and comes back a hair off the meter it was put at)
const rl = (list) => (list || []).map((x) => x.map(Math.round));
const rc = (cov) => Object.fromEntries(Object.entries(cov || {}).map(([k, v]) => [k, rl(v)]));
const SURVEYS = [{ id: "s1", no: 1 }, { id: "s2", no: 2 }];
const LINES = [line(0, "s1"), line(1, "s1", true), line(2, "s2")];

(async () => {
  console.log("The record of lines run - kept on the console, and marked by hand:");

  // 1. the key
  { const p = page({ con: consoleOf() });
    const L = [[44.9, -67.0, 44.91, -67.01], [44.91, -67.01, 44.9, -67.0], [0.0078125, -0.0078125, 0.0078125, -0.5],
               [-0.0, 1e-7, -1e-7, 0], [38.7812345, -75.1000005, 38.7812345, -75.2], [-33.5, 151.2500015, -33.6, 151.25]];
    // (the console's coverage_key gives the same list: tests/coverage_store.py 10)
    const KEYS = ["44.900000,-67.000000,44.910000,-67.010000", "44.900000,-67.000000,44.910000,-67.010000",
                  "0.007813,-0.007813,0.007813,-0.500000", "-0.000000,0.000000,0.000000,0.000000",
                  "38.781234,-75.100000,38.781234,-75.200000", "-33.500000,151.250001,-33.600000,151.250000"];
    const got = L.map((l) => p.lineCovFrame({ a: { lat: l[0], lon: l[1] }, b: { lat: l[2], lon: l[3] } }).key);
    check("1. A LINE'S KEY is the list the console's own key is held to, character for character", same(got, KEYS), J(got)); }

  // 2. a console with no record yet takes the browser's
  { const store = new Map([["asv_line_cov_v1", J({ [key(0)]: [[0, 400]], [key(2)]: [[50, 90]] })]]);
    const con = consoleOf(0, {}), p = page({ con, store, lines: LINES, surveys: SURVEYS });
    await p.covLoad(); await settle();
    check("2. A CONSOLE THAT HOLDS NO RECORD YET takes what this browser kept: read once, sent whole, and the page holds "
          + "the console's revision after it",
          con.gets === 1 && con.posts.length === 1 && same(con.cov, { [key(0)]: [[0, 400]], [key(2)]: [[50, 90]] })
          && p.rev === 1 && same(p.dirty, []) && same(p.cov, con.cov), () => J([con.gets, con.posts.length, con.cov, p.rev, p.dirty])); }

  // 3. a console with a record: the console's is the record
  { const store = new Map([["asv_line_cov_v1", J({ [key(0)]: [[0, 400]], [key(1)]: [[0, 100]], [key(2)]: [[0, 30]] })],
                           ["asv_line_cov_dirty_v1", J([key(2)])]]);
    const con = consoleOf(7, { [key(0)]: [[600, 700]], [key(2)]: [[25, 200]] }), p = page({ con, store, lines: LINES, surveys: SURVEYS });
    await p.covLoad(); await settle();
    check("3. A CONSOLE THAT HOLDS A RECORD is the record: a line this page did not change is the console's, one the "
          + "console does not hold is forgotten here, and one this page had still to send is joined to the console's and sent",
          same(p.cov, { [key(0)]: [[600, 700]], [key(2)]: [[0, 200]] }) && same(con.cov[key(2)], [[0, 200]]) && same(con.cov[key(0)], [[600, 700]])
          && con.posts.length === 1 && same(Object.keys(con.posts[0].set), [key(2)]) && p.rev === 8 && same(p.dirty, [])
          && same(JSON.parse(store.get("asv_line_cov_v1")), { [key(0)]: [[600, 700]], [key(2)]: [[0, 200]] }),
          () => J([p.cov, con.cov, con.posts, p.rev])); }

  // 4. coverage on a line: kept, and sent on the clock and when the line is left
  { const con = consoleOf(3, {}), p = page({ con, lines: LINES, surveys: SURVEYS });
    await p.covLoad(); await settle();
    runLine(p, 0, 0, 100); await settle();
    const early = con.posts.length, dirty0 = p.dirty.slice();
    p.w.clock += 6000; runLine(p, 0, 100, 200); await settle(); // the first record of a run goes with the browser's own save
    const first = con.posts.length;
    // (the console is offered the record each time the browser's own copy is saved, every 5 s: 10 s after a send is
    //  too soon, 16 s is not, and what goes is what she had run by that frame)
    p.w.clock += 10000; runLine(p, 0, 200, 300); await settle();
    const before15 = con.posts.length - first;
    p.w.clock += 6000; runLine(p, 0, 300, 400); await settle();
    const at15 = con.posts.length - first, held15 = J(rl(con.cov[key(0)]));
    runLine(p, 0, 400, 600); await settle();
    const stillOne = con.posts.length - first;
    runLine(p, 1, 0, 50); await settle();                       // onto the next line: the first one's record goes at once
    const onLeave = con.posts.length - first, heldLeave = J(rl(con.cov[key(0)]));
    runLine(p, 1, 50, 300); p.at(-1, { lat: 44.9, lon: -67 }); p.trackLineCoverage(); await settle();   // off every line
    const offLine = con.posts.length - first;
    p.trackLineCoverage(); p.trackLineCoverage(); await settle();
    check("4. WHAT SHE RUNS IS KEPT AND SENT: after one record nothing goes for 15 s on a line, then what she ran; a line "
          + "left for another, or for none, goes at once; and frames off every line send nothing more",
          early === 0 && same(dirty0, [key(0)]) && first === 1 && before15 === 0 && at15 === 1 && held15 === J([[0, 300]]) && stillOne === 1
          && onLeave === 2 && heldLeave === J([[0, 600]]) && offLine === 3 && con.posts.length - first === 3
          && Math.abs(covered(con.cov[key(1)]) - 300) < 1e-6 && p.rev === con.rev && same(p.dirty, []),
          () => J([early, first, before15, at15, held15, stillOne, onLeave, heldLeave, offLine, con.posts.length, con.cov, p.rev, con.rev])); }

  // 4b. the same water either way round, and a jump is not coverage
  { const con = consoleOf(1, {}), p = page({ con, lines: LINES, surveys: SURVEYS });
    await p.covLoad(); await settle();
    runLine(p, 1, 1000, 800);                                   // line 1 is laid north to south: she runs it from its `a` end
    p.at(1, { lat: 44.9 + 300 / M_PER_DEG, lon: -67.01 }); p.trackLineCoverage();   // 500 m on in one frame: a resume elsewhere
    runLine(p, 1, 300, 250);
    check("4b COVERAGE IS MEASURED FROM THE KEY'S OWN END whichever way the line is laid, and a step of more than 40 m "
          + "in one frame is not coverage",
          same(p.cov[key(1)].map((x) => x.map(Math.round)), [[250, 300], [800, 1000]]), () => J(p.cov[key(1)])); }

  // 5. a console that does not answer
  { const store = new Map(), con = consoleOf(2, {}), p = page({ con, store, lines: LINES, surveys: SURVEYS });
    await p.covLoad(); await settle();
    con.fail = "down";
    runLine(p, 0, 0, 100); runLine(p, 2, 0, 20); await settle();
    p.w.clock += 20000; runLine(p, 2, 20, 40); await settle();
    const notesDown = p.w.notes.slice(), dirtyDown = p.dirty.slice(), kept = JSON.parse(store.get("asv_line_cov_dirty_v1") || "[]").sort();
    con.fail = "";
    p.w.clock += 20000; runLine(p, 2, 40, 60); await settle(); p.saveLineCov(true); await settle();
    check("5. A CONSOLE THAT DOES NOT ANSWER: said once, however often it fails; what she ran stays in this browser and "
          + "is still to send, kept through a reload; and it goes, and is said, once the console answers",
          notesDown.length === 1 && /^⚠ The record of lines run was not kept on the console: down\. It is kept in this browser and sent again\.$/.test(notesDown[0])
          && same(dirtyDown, [key(0), key(2)].sort()) && same(kept, dirtyDown)
          && same(p.dirty, []) && same(rl(con.cov[key(0)]), [[0, 100]]) && Math.abs(covered(con.cov[key(2)]) - 60) < 1e-6
          && p.w.notes.length === 2 && p.w.notes[1] === "The record of lines run is kept on the console again.",
          () => J([notesDown, dirtyDown, kept, p.dirty, con.cov, p.w.notes]));
    // ... and a page reloaded while it was down sends it after its first read
    con.fail = "down"; p.w.clock += 20000; runLine(p, 2, 60, 80); p.saveLineCov(true); await settle(); con.fail = "";
    const p2 = page({ con, store, lines: LINES, surveys: SURVEYS });
    const dirtyAtBoot = p2.dirty.slice();
    await p2.covLoad(); await settle();
    check("5b A PAGE RELOADED WHILE THE CONSOLE WAS DOWN still knows what it had to send, and sends it after its first read",
          same(dirtyAtBoot, [key(2)]) && Math.abs(covered(con.cov[key(2)]) - 80) < 1e-6 && same(p2.dirty, []),
          () => J([dirtyAtBoot, con.cov[key(2)], p2.dirty])); }

  // 6. two pages on one run
  { const con = consoleOf(1, {});
    const a = page({ con, lines: LINES, surveys: SURVEYS }), b = page({ con, lines: LINES, surveys: SURVEYS });
    await a.covLoad(); await b.covLoad(); await settle();
    runLine(a, 0, 0, 300); a.saveLineCov(true); await settle();
    runLine(b, 0, 250, 700); runLine(b, 2, 0, 90); b.saveLineCov(true); await settle();
    const bReads = con.gets;
    a.w.clock += 6000; b.w.clock += 6000;
    b.covTick({ cov_rev: con.rev });                            // b wrote last: the frame's revision is its own
    await settle();
    a.covTick({ cov_rev: con.rev }); await settle();            // a did not: it reads
    check("6. TWO PAGES ON ONE RUN both add to the record and neither takes the other's away; the page that did not "
          + "write the last change reads it when a frame carries a revision that is not its own, and the page that did does not",
          same(rl(con.cov[key(0)]), [[0, 700]]) && con.gets === bReads + 1 && same(a.cov, con.cov) && a.rev === con.rev && b.rev === con.rev
          && Math.abs(covered(a.cov[key(2)]) - 90) < 1e-6, () => J([con.cov, con.gets - bReads, a.cov, a.rev, b.rev, con.rev])); }

  // 6b. another page wrote between this page's read and its send
  { const con = consoleOf(4, {}), a = page({ con, lines: LINES, surveys: SURVEYS });
    await a.covLoad(); await settle();
    con.cov[key(2)] = [[0, 500]]; con.rev = 9;                  // another page's writes, unseen
    runLine(a, 0, 0, 100); a.saveLineCov(true); await settle();
    check("6b A SEND ANSWERED WITH A REVISION THAT IS NOT THE ONE AFTER THIS PAGE'S means another page wrote between: "
          + "the record is read, and the page holds the other's lines",
          a.rev === 10 && same(a.cov[key(2)], [[0, 500]]) && same(rl(a.cov[key(0)]), [[0, 100]]) && con.gets === 2,
          () => J([a.rev, a.cov, con.gets])); }

  // 7. when the frame's revision is read
  { const con = consoleOf(5, { [key(0)]: [[0, 10]] });
    const mk = (o) => page(Object.assign({ con, lines: LINES, surveys: SURVEYS }, o));
    const quiet = async (p, s) => { const g = con.gets; p.covTick(s); await settle(); return con.gets - g; };
    const p = mk({});
    const first = await quiet(p, { cov_rev: 5 });               // the page has read nothing yet: its revision is none
    const same5 = await quiet(p, { cov_rev: 5 });
    const none = [await quiet(p, { cov_rev: null }), await quiet(p, {}), await quiet(p, null), await quiet(p, { cov_rev: "6" })];
    const ctl = await quiet(mk({ role: "controls" }), { cov_rev: 5 }), unl = await quiet(mk({ unloaded: true }), { cov_rev: 5 });
    p.w.clock += 6000;
    const other = await quiet(p, { cov_rev: 6 });               // (the console's is still 5: any revision not the page's is read)
    check("7. THE FRAME'S REVISION: read when it is not this page's, not when it is, not when the frame carries none, "
          + "and never by the controls window or before the plan is read",
          first === 1 && same5 === 0 && same(none, [0, 0, 0, 0]) && ctl === 0 && unl === 0 && other === 1,
          () => J([first, same5, none, ctl, unl, other])); }
  { // (a failing read counts no GET in consoleOf, so its tries are counted off the page's clock: one note, then a retry)
    const con = consoleOf(5, {}), f = page({ con, lines: LINES, surveys: SURVEYS });
    let tries = 0; const real = con.fetch; con.fetch = async (u, o) => { tries++; return real(u, o); };
    con.fail = "busy";
    f.covTick({ cov_rev: 5 }); await settle(); f.covTick({ cov_rev: 5 }); await settle();
    f.w.clock += 4900; f.covTick({ cov_rev: 5 }); await settle();
    const at49 = tries;
    f.w.clock += 200; f.covTick({ cov_rev: 5 }); await settle();
    const at51 = tries;
    con.fail = ""; f.w.clock += 6000; f.covTick({ cov_rev: 5 }); await settle();
    check("7b a read that fails is asked once, again only after 5 s, and the record is held once it answers",
          at49 === 1 && at51 === 2 && tries === 3 && f.rev === 5 && f.w.notes.length === 2, () => J([at49, at51, tries, f.rev, f.w.notes])); }

  // 8. an answer that is not a record
  { const store = new Map([["asv_line_cov_v1", J({ [key(0)]: [[0, 400]] })]]);
    const bads = [{ rev: 3 }, { rev: "3", cov: {} }, { rev: 3, cov: [] }, { rev: 3, cov: { [key(0)]: [[0, "x"]] } }, { rev: 3, cov: { [key(0)]: [[1, 2, 3]] } }, null];
    const out = [];
    for (const bad of bads) {
      const con = consoleOf(3, {}); con.bad = bad === null ? "nope" : bad;
      const p = page({ con, store: new Map(store), lines: LINES, surveys: SURVEYS });
      await p.covLoad(); await settle();
      runLine(p, 0, 400, 500); p.saveLineCov(true); await settle();
      out.push([p.rev, same(rl(p.cov[key(0)]), [[0, 500]]), con.posts.length, p.w.notes.length === 1 && /is not a record/.test(p.w.notes[0])]);
    }
    check("8. AN ANSWER THAT IS NOT A RECORD is not taken for one: what this browser holds stands, it is said, and "
          + "nothing is sent until the record has been read",
          out.every((x) => same(x, [null, true, 0, true])), () => J(out)); }

  // 9. a line out of this page's plan is never dropped on the console
  { const con = consoleOf(6, { [key(0)]: [[0, 100]], [key(5)]: [[0, 900]] });
    const p = page({ con, lines: LINES, surveys: SURVEYS });
    await p.covLoad(); await settle();
    const had = !!p.cov[key(5)];
    runLine(p, 0, 100, 200); p.saveLineCov(true); await settle();
    check("9. A LINE THAT IS NOT IN THIS PAGE'S PLAN is left out of what the page holds and is never sent as dropped: "
          + "another window's plan may hold it, and the console keeps it",
          had && !p.cov[key(5)] && same(con.cov[key(5)], [[0, 900]]) && con.posts.every((b) => !(b.drop || []).length)
          && same(rl(con.cov[key(0)]), [[0, 200]]), () => J([had, p.cov, con.cov, con.posts])); }

  // 10. a send in flight
  { const con = consoleOf(2, {}), p = page({ con, lines: LINES, surveys: SURVEYS });
    await p.covLoad(); await settle();
    runLine(p, 0, 0, 100);
    let open; con.hold = new Promise((r) => { open = r; });
    p.saveLineCov(true); await settle();
    runLine(p, 0, 100, 250); p.saveLineCov(true); await settle();      // she runs on while the answer is out
    const inFlight = con.posts.length;
    con.hold = null; open(); await settle();
    const after = [con.posts.length, p.dirty.slice(), J(rl(con.cov[key(0)]))];
    p.saveLineCov(true); await settle();
    check("10. ONE SEND AT A TIME: what she runs while an answer is out is not sent beside it, stays to send, and goes next",
          inFlight === 0 && same(after, [1, [key(0)], J([[0, 100]])]) && con.posts.length === 2 && same(rl(con.cov[key(0)]), [[0, 250]]) && same(p.dirty, []),
          () => J([inFlight, after, con.posts.length, con.cov, p.dirty])); }

  // 11. clear a survey's progress
  { const con = consoleOf(3, { [key(0)]: [[0, 900]], [key(1)]: [[0, 400]], [key(2)]: [[0, 50]] });
    const a = page({ con, lines: LINES, surveys: SURVEYS }), b = page({ con, lines: LINES, surveys: SURVEYS });
    await a.covLoad(); await b.covLoad(); await settle();
    a.clearSurveyProgress("s1"); await settle();
    b.w.clock += 6000; b.covTick({ cov_rev: con.rev }); await settle();
    check("11. A SURVEY'S PROGRESS CLEARED is forgotten on the console, so in every window: its lines dropped, the "
          + "other survey's kept, the tables drawn again, a record of it written, and the note as it was",
          same(con.cov, { [key(2)]: [[0, 50]] }) && same(a.cov, con.cov) && same(b.cov, con.cov)
          && same(con.posts[0].drop.slice().sort(), [key(0), key(1)].sort()) && same(a.drop, []) && a.tilesKey === null
          && same(a.w.logs, [["survey_marked", { sv: "s1", no: 1, done: false }]]) && a.w.notes[0] === "S1's progress cleared - it reads as not run.",
          () => J([con.cov, a.cov, b.cov, con.posts, a.w.logs, a.w.notes]));
    // ... and a page that still holds the old stretches does not put them back
    runLine(b, 2, 50, 100); b.saveLineCov(true); await settle();
    check("11b and a window that held those lines does not send them back with its next record",
          same(Object.keys(con.cov), [key(2)]) && same(rl(con.cov[key(2)]), [[0, 100]]), () => J(con.cov)); }

  // 11c. a clear made while the console did not answer
  { const con = consoleOf(3, { [key(0)]: [[0, 900]], [key(2)]: [[0, 50]] }), p = page({ con, lines: LINES, surveys: SURVEYS });
    await p.covLoad(); await settle();
    con.fail = "down"; p.clearSurveyProgress("s1"); await settle();
    const pending = p.drop.slice();
    con.fail = ""; p.w.clock += 6000; await p.covLoad(); await settle();
    check("11c A SURVEY CLEARED WHILE THE CONSOLE DID NOT ANSWER stays cleared: the record read next does not put its "
          + "lines back on this page, and the drop goes with the read",
          same(pending, [key(0), key(1)].sort()) && !p.cov[key(0)] && !con.cov[key(0)] && same(con.cov[key(2)], [[0, 50]]) && same(p.drop, []),
          () => J([pending, p.cov, con.cov, p.drop]));
    // ... and marked surveyed after it, the mark is what the console is sent
    con.fail = "down"; p.clearSurveyProgress("s2"); await settle();
    await p.markSurvey("s2", true); await settle();
    con.fail = ""; p.saveLineCov(true); await settle();
    check("11d and a survey cleared, then marked surveyed, before the console answers is sent as surveyed",
          same(con.cov[key(2)], [[0, Math.ceil(LEN)]]) && same(p.drop, []), () => J([con.cov, p.drop])); }

  // 12. marked surveyed by hand
  { const con = consoleOf(3, { [key(0)]: [[0, 300], [700, 900]] }), p = page({ con, lines: LINES, surveys: SURVEYS });
    await p.covLoad(); await settle();
    p.w.answer = false;
    const no = await p.markSurvey("s1", true); await settle();
    const afterNo = [J(con.cov), con.posts.length, p.w.asks.length];
    p.w.answer = true;
    const yes = await p.markSurvey("s1", true); await settle();
    const fr = [p.lineDoneFrac(LINES[0]), p.lineDoneFrac(LINES[1]), p.lineDoneFrac(LINES[2])];
    const ask = p.w.asks[1];
    check("12. A SURVEY MARKED SURVEYED BY HAND: asked first, in the simulator too, and a No changes nothing; a Yes "
          + "records every one of its lines as run whole, whichever way each is laid, on the console; the other survey is as it was",
          no === false && same(afterNo, [J({ [key(0)]: [[0, 300], [700, 900]] }), 0, 1]) && yes === true && same(fr, [1, 1, 0])
          && same(con.cov[key(0)], [[0, Math.ceil(LEN)]]) && same(con.cov[key(1)], [[0, Math.ceil(LEN)]]) && !con.cov[key(2)]
          && ask[2] && ask[2].always === true && same(p.dirty, [])
          && same(p.w.logs, [["survey_marked", { sv: "s1", no: 1, done: true, lines: 2 }]]) && p.w.notes.slice(-1)[0] === "S1 is marked surveyed.",
          () => J([no, afterNo, yes, fr, con.cov, ask, p.w.logs, p.w.notes]));
    check("12b the question's words, exactly",
          ask[0] === "Mark S1 surveyed" && ask[1] === "Record every one of S1's 2 line(s) as run? The record is the console's, for every window: "
            + "Run all tiles and Upload pass a surveyed tile by. Use it for a survey she did run that the page did not see whole.",
          () => J(ask));
    // marked not surveyed
    const asks0 = p.w.asks.length;
    const un = await p.markSurvey("s1", false); await settle();
    const ask2 = p.w.asks[asks0];
    check("12c MARKED NOT SURVEYED: asked first, then its record is forgotten on the console as a cleared survey's is",
          un === true && same(con.cov, {}) && p.lineDoneFrac(LINES[0]) === 0 && ask2[2].always === true && ask2[0] === "Mark S1 not surveyed"
          && ask2[1] === "Forget which of S1's 2 line(s) were run? The record is the console's, for every window: it reads as not run, "
            + "and Run all tiles and Upload send it again.", () => J([un, con.cov, ask2])); }

  // 13. what a mark refuses
  { const con = consoleOf(3, {}), p = page({ con, lines: LINES, surveys: SURVEYS.concat([{ id: "s3", no: 3 }]) });
    await p.covLoad(); await settle();
    p.w.run = { run: "running", aboard: "s1" };
    const underWay = await p.markSurvey("s1", true), other = await p.markSurvey("s2", true); await settle();
    const asked1 = p.w.asks.length, note1 = p.w.notes[0];
    p.w.run = { run: "idle", aboard: "s1" };
    const atRest = await p.markSurvey("s1", true); await settle();
    const gone = await p.markSurvey("nope", true), noLines = await p.markSurvey("s3", true);
    // started while the question was up
    p.w.run = { run: "idle", aboard: null }; p.clearSurveyProgress("s2"); await settle();
    p.w.onAsk = () => { p.w.run = { run: "running", aboard: "s2" }; };
    const startedMeanwhile = await p.markSurvey("s2", true); await settle();
    p.w.onAsk = null; p.w.run = { run: "idle", aboard: null };
    // replaced while the question was up
    p.w.onAsk = () => { p.w.mission.surveys = p.w.mission.surveys.map((s) => s.id === "s2" ? { id: "s2", no: 2 } : s); };
    const replaced = await p.markSurvey("s2", true); await settle();
    check("13. NOT FOR THE SURVEY SHE IS UNDER WAY ON, with no question asked and a note saying so - another survey is "
          + "marked meanwhile, and that one once she is at rest; not for a survey that is gone or has no lines; and not "
          + "where she was started on it, or it was replaced, while the question was up",
          underWay === false && other === true && asked1 === 1 && note1 === "S1 is under way: mark it once she is at rest."
          && atRest === true && gone === false && noLines === false && startedMeanwhile === false && replaced === false && !con.cov[key(2)],
          () => J([underWay, other, asked1, note1, atRest, gone, noLines, startedMeanwhile, replaced, con.cov])); }

  // 14. the lines record
  { const FRAME = (() => { const s = grab("onState"), a = s.indexOf("const freshRun"), b = s.indexOf("prevRun=s.run;");
                           if (a < 0 || b < a) throw new Error("onState's run bookkeeping not found (renamed?)"); return s.slice(a, b + "prevRun=s.run;".length); })();
    const src = `
      ${decl("^let lineActual=\\[\\], lineClock=null, prevRun=null, loggedLines=false;")}
      ${decl("^let loggedLineSum = 0;.*$")}
      ${grab("lineSecondsRun")}
      ${grab("logLinesIfRun")}
      let runSeq = null, rthChained = false, rthChainFailed = false, rthChainBusyAt = 0, rthChainEscapeRun = null;
      const logLineTable = (r) => { out.push(r); };
      const resetLineStats = () => { lineActual = [0, 0, 0]; loggedLines = false; loggedLineSum = 0; out.push("reset"); };
      const resetRunTimer = () => {}, startNewMotion = () => {}, grantOnNewMotion = () => {}, renderLineTable = () => {};
      const covTick = (s) => { ticks.push(s.cov_rev); };
      const frame = (s) => { ${FRAME} };
      return { frame, ran: (i, sec) => { lineActual[i] = (lineActual[i] || 0) + sec; }, logLinesIfRun };`;
    const mk = () => { const out = [], ticks = []; return Object.assign(new Function("out", "ticks", src)(out, ticks), { out, ticks }); };
    const F = (run, seq, extra) => Object.assign({ run, run_seq: seq, behavior: "survey", cov_rev: 4 }, extra || {});
    // a run paused once, resumed, and ended
    const a = mk();
    a.frame(F("idle", 1)); a.frame(F("running", 2)); a.ran(0, 100);
    a.frame(F("paused", 2)); a.frame(F("paused", 2)); a.frame(F("running", 2)); a.ran(1, 80); a.frame(F("idle", 2));
    a.frame(F("idle", 2));
    check("14. THE LINES RECORD is written each time a run leaves running with lines run since the last record: at a "
          + "pause, and again at the end of the run it was written once for before",
          same(a.out, ["reset", "paused", "idle"]), () => J(a.out));
    // paused twice with nothing run between; a run that ran no line
    const b = mk();
    b.frame(F("idle", 1)); b.frame(F("running", 2)); b.ran(0, 50); b.frame(F("paused", 2)); b.frame(F("running", 2)); b.frame(F("paused", 2));
    const c = mk();
    c.frame(F("idle", 1)); c.frame(F("running", 2)); c.frame(F("idle", 2)); c.frame(F("running", 3)); c.frame(F("idle", 3));
    check("14b nothing run since the last record writes none; and a run that ran no line still leaves its one record, "
          + "as it always did",
          same(b.out, ["reset", "paused"]) && same(c.out, ["reset", "idle", "reset", "idle"]), () => J([b.out, c.out]));
    // Run all tiles: she is never idle between two tiles - the return home and the next tile are new motions
    const d = mk();
    d.frame(F("idle", 1)); d.frame(F("running", 2)); d.ran(0, 300);
    d.frame(F("running", 3, { behavior: "rth" }));              // the tile ends: End of plan's return, a new motion
    d.frame(F("running", 3, { behavior: "rth" }));
    d.frame(F("running", 4)); d.ran(1, 200);                    // the next tile, uploaded and started at HOME
    d.frame(F("running", 5, { behavior: "rth" }));
    d.frame(F("running", 6, { behavior: "hold" }));             // a motion with no line run since the last record
    check("14c UNDER RUN ALL TILES, where she is never idle between two tiles, each tile's lines are recorded as the "
          + "next motion is commanded; a motion with no line run since writes none",
          same(d.out, ["reset", "motion", "motion"]), () => J(d.out));
    check("14d and every frame asks for the console's record of lines run",
          same(d.ticks, [4, 4, 4, 4, 4, 4, 4]), () => J(d.ticks)); }

  console.log("\n" + (fails ? fails + " CHECK(S) FAILED" : "all " + ran + " checks passed"));
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("  FAIL 0. the suite itself CRASHED before finishing - " + (e && e.stack || e)); console.log("\n1 CHECK(S) FAILED"); process.exit(1); });
