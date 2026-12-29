// tests/rec_pill.js - the page says NOT RECORDING, and says when the recording before this one was cut short.
//
// A passage of 14 hours was recorded for 7: the PC slept with the session log open on a removable drive, the first write
// after the wake was refused, and the recorder stopped for the rest of the session - one line on the console's own
// window and nothing on the page. The recorder now opens the file again, holding what happens meanwhile, and gives its
// own account on every frame (S.log_state; the console's half is tests/log_survives.py), and the page says it:
//   * a FAULT - wanted, and not on - stands in two places while it lasts: a RED pill on the top bar and a red bar in the
//     ALERTS card (the card is what the controls window shows). Their words do not change while it stands - the counts
//     are in the pill's bubble. It goes in the history once when it begins; when it ends both come down and a note says
//     how long it was, how many records were written late and how many were lost;
//   * a console started with --no-log says so on a dim pill; a console that gives no account is shown as nothing;
//   * the recording BEFORE this one, when it ended without a close, is an amber pill that stays until it is clicked -
//     dismissed for the recording it names, in every tab of the browser - and is put in the history once.
// DRIVEN: the page's own recordingCheck, prevLogCheck, prevLogAck, prevLogWords and alertCardTidy, with the two pills,
// the card's surfaces, the history, the note line and the browser's store stubbed, and clockHMS and dateHMS the page's own.
//
//   node tests/rec_pill.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//   ASV_HTML=<a copy of the page> node tests/rec_pill.js      # a mutation run against a sidecar copy
//
// PROVEN BY MUTATION: every check was run against a mutant of the code it guards, on a sidecar copy (ASV_HTML), never
// the page in place. The list and the results are in the handoff entry of this change (HANDOFF_ARCHIVE.md).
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
const OPS = fs.readFileSync(process.env.ASV_OPS || path.join(__dirname, "..", "tools", "build_ops_manual.js"), "utf8");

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

console.log("The page says NOT RECORDING, and when the recording before this one was cut short:");

// One page: its two pills, the ALERTS card's bar and its "nothing standing" line, its history and note line, and the
// browser's store (shared by every page of one browser, so a second `page(store)` is a reload or another tab).
function page(store) {
  const mk = (display) => {
    const p = { style: { display, color: "", borderColor: "" }, writes: 0, _t: "", tips: 0, _ti: "" };
    Object.defineProperty(p, "textContent", { get() { return p._t; }, set(v) { p.writes++; p._t = v; } });
    Object.defineProperty(p, "title", { get() { return p._ti; }, set(v) { p.tips++; p._ti = v; } });
    return p;
  };
  const rec = mk("none"), prev = mk("none"), bar = mk("none"), none = mk(""), banner = mk("none");
  const notes = [], history = [];
  const el = { "#recPill": rec, "#prevLogPill": prev, "#recBar": bar, "#alertNone": none, "#encbanner": banner };
  // eslint-disable-next-line no-eval
  const api = eval("(function(){ \"use strict\";\n"
    + "const $ = (s) => el[s] || null; let S = {};\n"
    + "const recordAction = (kind, text) => { history.push([kind, text]); };\n"
    + "const flashNote = (msg) => notes.push(msg);\n"
    + "const lsGet = (k, d) => (store.has(k) ? JSON.parse(store.get(k)) : d);\n"
    + "const lsSet = (k, v) => { store.set(k, JSON.stringify(v)); };\n"
    + decl(/^const REC_WARN_PREFIX = [^;]*;/m) + "\n" + decl(/^const REC_MORE = [^;]*;/m) + "\n"
    + decl(/^const PREVLOG_ACK_KEY = [^;]*;/m) + "\n" + decl(/^let recFaultSaid = [^;]*;/m) + "\n"
    + ["recSpan", "recCount", "recordingCheck", "prevLogWords", "prevLogCheck", "prevLogAck", "alertCardTidy", "clockHMS", "dateHMS"]
        .map(grab).join("\n")
    + "\nreturn { recordingCheck, prevLogAck, prevLogWords, recSpan, clockHMS, dateHMS, REC_MORE, PREVLOG_ACK_KEY,\n"
    + "         set: (s) => { S = s; } }; })()");
  return Object.assign(api, { rec, prev, bar, none, banner, notes, history,
                              frames(s, n) { api.set(s); for (let i = 0; i < (n || 1); i++) api.recordingCheck(); } });
}
const ON = { on: true, wanted: true, fault: null, gaps: 0, lost: 0 };
const frame = (ls, boot) => ({ boot_id: boot || "100-1", log_state: ls });
const T = 1767335419.0;                       // when the write was refused
const WHY = "OSError: [Errno 22] Invalid argument";
const gap = (held, lost, lostEv) => Object.assign({}, ON, { on: false, fault: Object.assign(
  { since: T, why: WHY, held, lost, tries: 3 }, lostEv === undefined ? {} : { lost_events: lostEv }) });
const tipSentences = (t) => t.split("\nMore: ")[0].split(/[.!?] +(?=[A-Z])/).length;

// 1. nothing to say
const P = page(new Map());
P.frames({}, 3); P.frames({ log_state: null }, 3); P.frames(frame(ON), 5);
check("1. a console that gives no account - an older one, or null - and a console that is recording: nothing is said, "
      + "the pills and the bar stay down, and none is written again",
      () => P.notes.length === 0 && P.history.length === 0 && P.rec.style.display === "none" && P.prev.style.display === "none"
            && P.bar.style.display === "none" && P.none.style.display === "" && P.rec.writes <= 1 && P.prev.writes <= 1 && P.bar.writes <= 1,
      () => P.notes.length + " notes, " + P.history.length + " in the history; pills '" + P.rec.style.display + "' '"
            + P.prev.style.display + "', bar '" + P.bar.style.display + "', written " + [P.rec.writes, P.prev.writes, P.bar.writes].join("/"));

// 2. a fault
const w0 = P.rec.writes, b0 = P.bar.writes, t0 = P.rec.tips;
P.frames(frame(gap(1, 0)), 4);
P.frames(frame(gap(7, 0)), 8);
P.frames(frame(gap(19, 0)), 8);                      // twenty frames, the hold growing
const since = P.clockHMS(T * 1000);
const tip2 = "The session log cannot be written since " + since + " (" + WHY + "). The console keeps trying: "
  + "19 records held to write when it opens, 0 lost.";
check("2. the session log cannot be written: a RED pill on the top bar, NOT RECORDING, with why, since when, how many "
      + "records are held and how many lost on hover, then its manual section; its words written once in twenty frames "
      + "while the hold grows, the bubble when its count changes",
      () => P.rec.style.display === "" && P.rec.textContent === "⚠ NOT RECORDING"
            && P.rec.title === tip2 + "\nMore: Operations manual 14 Session recording and playback"
            && P.rec.style.color === "var(--bad)" && P.rec.style.borderColor === "var(--bad)"
            && P.rec.writes - w0 === 1 && P.rec.tips - t0 === 3,
      () => "'" + P.rec.textContent + "', color " + P.rec.style.color + ", words written " + (P.rec.writes - w0)
            + " time(s) and the bubble " + (P.rec.tips - t0) + " in twenty frames; title: " + P.rec.title.replace(/\n/g, " | "));
check("2b. ... and a red BAR in the ALERTS card - the card is what the controls window shows - saying since when and "
      + "why, and that the console holds what happens and keeps trying: written ONCE in those twenty frames, in words "
      + "that carry no count (the card is mirrored whenever it changes), and 'Nothing standing' is down while it is up",
      () => P.bar.style.display === "block" && P.bar.writes - b0 === 1 && P.none.style.display === "none"
            && P.bar.textContent === "⚠ NOT RECORDING since " + since + " — the session log cannot be written (" + WHY + "). "
               + "The console holds what happens and keeps trying to open it again."
            && !/\b19\b|\b7\b/.test(P.bar.textContent.replace(since, "")),
      () => "written " + (P.bar.writes - b0) + " time(s), nothing-standing '" + P.none.style.display + "': " + P.bar.textContent);
check("2c. it goes in the history ONCE when it begins - not once a frame - and the banner slot is left to whatever "
      + "holds it; the bubble is two sentences and a manual section the manual really has",
      () => JSON.stringify(P.history) === JSON.stringify([["banner", "⚠ NOT RECORDING since " + since + " — the session log cannot be written (" + WHY + ")"]])
            && P.banner.writes === 0 && P.banner.style.display === "none" && P.notes.length === 0
            && tipSentences(P.rec.title) === 2 && /c\.push\(H1\("14  Session recording and playback"\)\)/.test(OPS)
            && P.rec.title.endsWith(P.REC_MORE),
      () => JSON.stringify(P.history) + "; " + tipSentences(P.rec.title) + " sentence(s); the section in the manual: "
            + /H1\("14  Session recording and playback"\)/.test(OPS));

// 2d. the hold has filled: records have been lost
const w2d = P.rec.writes, b2d = P.bar.writes;
P.frames(frame(gap(31000, 5, 0)), 4);
P.frames(frame(gap(31000, 90, 0)), 4);
const bar2d = P.bar.textContent;
check("2d. when the hold has filled and records have been lost the pill and the bar say so - once, however the count "
      + "climbs - as a thing DONE (a file back for a moment makes room again, and 'now being lost' stood all the "
      + "same), and the bubble has the number",
      () => P.rec.textContent === "⚠ NOT RECORDING · RECORDS LOST" && P.rec.writes - w2d === 1 && P.bar.writes - b2d === 1
            && /Its hold has filled: records of her track and readings have been lost; commands and events are still held\.$/.test(bar2d)
            && !/now being lost|LOSING/.test(bar2d + P.rec.textContent)
            && /31000 records held to write when it opens, 90 lost\.$/.test(P.rec.title.split("\nMore: ")[0]) && P.history.length === 1,
      () => "'" + P.rec.textContent + "' written " + (P.rec.writes - w2d) + ", bar " + (P.bar.writes - b2d) + ": " + bar2d.slice(-110));
// 2e. ... and commands and events with them: the bar no longer says they are held
const w2e = P.rec.writes, b2e = P.bar.writes;
P.frames(frame(gap(31400, 95, 1)), 4);
P.frames(frame(gap(31400, 140, 46)), 4);
const bar2e = P.bar.textContent;
check("2e. once a COMMAND OR EVENT has been lost the bar says that too, and stops saying they are held - it said "
      + "'commands and events still held' for any loss at all, the events' own bound passed or not; the bubble has "
      + "how many, and the pill's own words do not change again",
      () => /Its hold has filled: records of her track and readings have been lost, and commands and events with them\.$/.test(bar2e)
            && !/still held/.test(bar2e) && P.bar.writes - b2e === 1 && P.rec.writes - w2e === 0
            && P.rec.textContent === "⚠ NOT RECORDING · RECORDS LOST"
            && /31400 records held to write when it opens, 140 lost, 46 commands or events among them\.$/.test(P.rec.title.split("\nMore: ")[0])
            && tipSentences(P.rec.title) === 2 && P.history.length === 1,
      () => "bar written " + (P.bar.writes - b2e) + ", pill " + (P.rec.writes - w2e) + ": " + bar2e.slice(-110) + " | " + P.rec.title.split("\n")[0].slice(-80));
// 2f. a console that counts no events apart (an older one) is not made to say they were lost, nor is one command a plural
const P2f = page(new Map());
P2f.frames(frame(gap(10, 3)), 2);
const bar2f = P2f.bar.textContent, tip2f = P2f.rec.title.split("\nMore: ")[0];
P2f.frames(frame(gap(10, 3, 1)), 2);
check("2f. a console that does not count the events apart says nothing of them being lost, and one is 'command or "
      + "event', not a plural",
      () => /commands and events are still held\.$/.test(bar2f) && /10 records held to write when it opens, 3 lost\.$/.test(tip2f)
            && /3 lost, 1 command or event among them\.$/.test(P2f.rec.title.split("\nMore: ")[0]),
      () => bar2f.slice(-70) + " | " + tip2f.slice(-50) + " | " + P2f.rec.title.split("\n")[0].slice(-60));

// 3. recording again
const CLOSED = Object.assign({}, ON, { gaps: 1, lost: 90, last_gap: { from: T, to: T + 21.4, why: WHY, lost: 90, held: 31000 } });
P.frames(frame(CLOSED), 6);
check("3. recording again: the pill and the bar come down, 'Nothing standing' is back, and ONE note says how long the "
      + "gap was, how many records were written late and how many were lost",
      () => P.rec.style.display === "none" && P.rec.textContent === "" && P.rec.title === "" && P.bar.style.display === "none"
            && P.bar.textContent === "" && P.none.style.display === "" && P.notes.length === 1
            && P.notes[0] === "Recording again after 21 s: 31000 records written late, 90 lost. The gap is marked in the session log.",
      () => "pill '" + P.rec.style.display + "', bar '" + P.bar.style.display + "', notes " + JSON.stringify(P.notes));
// a second fault: said again. The console's counts stand through it - they never fall within one session
P.frames(frame(Object.assign(gap(1, 0), { gaps: 1, lost: 90 })), 2);
const CLOSED2 = Object.assign({}, ON, { gaps: 2, lost: 90, last_gap: { from: T + 100, to: T + 101, why: WHY, lost: 0, held: 1 } });
P.frames(frame(CLOSED2), 3);
check("3b. a second fault is said again - in the history a second time, the bar up and down again - and a gap that "
      + "lost nothing says so; one record reads in the singular",
      () => P.history.length === 2 && P.bar.style.display === "none" && P.notes.length === 2
            && P.notes[1] === "Recording again after 1 s: 1 record written late, none lost. The gap is marked in the session log.",
      () => P.history.length + " in the history; notes " + JSON.stringify(P.notes.slice(1)));

// 3c. a fault that begins in the frame interval the last one ended in
const R3 = page(new Map());
R3.frames(frame(ON), 2);
R3.frames(frame(gap(3, 0)), 2);
const since3c = R3.clockHMS((T + 4.2) * 1000);
R3.frames(frame(Object.assign({}, ON, { on: false, gaps: 1, last_gap: { from: T, to: T + 4, why: WHY, lost: 0, held: 3 },
                                       fault: { since: T + 4.2, why: WHY, held: 1, lost: 0, lost_events: 0, tries: 1 } })), 3);
check("3c. a fault that begins in the frame interval the last one ended in is ANOTHER fault: it goes in the history "
      + "too - the page asked only whether there was one, and the second was never noted - while the first is said "
      + "over, once, and the bar stands on with the second's time",
      () => R3.history.length === 2 && R3.history[1][1].indexOf("since " + since3c) > 0 && since3c !== since
            && R3.notes.length === 1 && /^Recording again after 4 s: 3 records written late, none lost\./.test(R3.notes[0])
            && R3.bar.style.display === "block" && R3.bar.textContent.indexOf("since " + since3c) > 0,
      () => R3.history.length + " in the history: " + R3.history.map((h) => h[1].slice(0, 42)).join(" | ") + "; notes "
            + JSON.stringify(R3.notes));

// 4. a gap this page never saw as a fault
const Q = page(new Map());
Q.frames(frame(Object.assign({}, CLOSED2)), 3);        // the first frames of a page loaded after two gaps: not news
const n4a = Q.notes.length;
Q.frames(frame(Object.assign({}, ON, { gaps: 3, lost: 94, last_gap: { from: T + 300, to: T + 600, why: WHY, lost: 4, held: 0 } })), 3);
const n4b = Q.notes.length;
Q.frames(frame(Object.assign({}, ON, { gaps: 0, lost: 0 }), "200-2"), 3);     // the console restarted: its count starts over
check("4. a gap that closed between two frames, or while the tab slept, is still said - from the console's own count - "
      + "once; a page's first frame says nothing of gaps before it, and a console restarted (the count back to 0) is no gap",
      () => n4a === 0 && n4b === 1 && /after 5 min: 0 records written late, 4 lost\./.test(Q.notes[0])
            && Q.notes.length === 1 && Q.history.length === 0 && Q.bar.style.display === "none",
      () => n4a + " -> " + n4b + " -> " + Q.notes.length + " note(s): " + JSON.stringify(Q.notes));
check("4b. a span reads in seconds, then minutes, then hours - one under a second says that, never '0 s', and an "
      + "unreadable one says so",
      () => Q.recSpan(0.4) === "less than a second" && Q.recSpan(0.99) === "less than a second" && Q.recSpan(1) === "1 s"
            && Q.recSpan(89) === "89 s" && Q.recSpan(90) === "2 min" && Q.recSpan(5399) === "90 min"
            && Q.recSpan(9000) === "2.5 h" && Q.recSpan(NaN) === "an unknown time" && Q.recSpan(-1) === "an unknown time",
      () => [0.4, 0.99, 1, 89, 90, 5399, 9000, NaN, -1].map((x) => Q.recSpan(x)).join(" | "));
// 4c. two or more gaps closed between two frames this page handled
const MANY = "Recording again: 2 gaps in the recording have closed since this page last heard from the console";
const Q2 = page(new Map());
Q2.frames(frame(Object.assign({}, ON, { gaps: 1, lost: 10, last_gap: { from: T, to: T + 5, why: WHY, lost: 10, held: 2 } })), 2);
Q2.frames(frame(Object.assign({}, ON, { gaps: 3, lost: 14010, last_gap: { from: T + 9000, to: T + 9002, why: WHY, lost: 0, held: 1 } })), 3);
Q2.frames(frame(Object.assign({}, ON, { gaps: 5, lost: 14010, last_gap: { from: T + 9100, to: T + 9101, why: WHY, lost: 0, held: 1 } })), 2);
Q2.frames(frame(Object.assign({}, ON, { gaps: 7, lost: 14011, last_gap: { from: T + 9200, to: T + 9201, why: WHY, lost: 1, held: 0 } })), 2);
const Q3 = page(new Map());                                 // a console that gives no count of the lost
Q3.frames(frame({ on: true, wanted: true, fault: null, gaps: 1, last_gap: { from: T, to: T + 5, why: WHY, lost: 0, held: 2 } }), 2);
Q3.frames(frame({ on: true, wanted: true, fault: null, gaps: 3, last_gap: { from: T + 50, to: T + 52, why: WHY, lost: 0, held: 1 } }), 2);
check("4c. TWO OR MORE gaps closed since the last frame this page handled - a tab back from hours asleep - are said "
      + "as that many, with what they lost together: the note was worded from the last gap alone, and said 'after "
      + "2 s, none lost' of a spell whose first gap had lost fourteen thousand records; nothing lost is said so, one "
      + "record in the singular, and a console that gives no count has none invented for it",
      () => Q2.notes.length === 3
            && Q2.notes[0] === MANY + ", 14000 records lost in them. Each is marked in the session log."
            && Q2.notes[1] === MANY + ", nothing lost in them. Each is marked in the session log."
            && Q2.notes[2] === MANY + ", 1 record lost in them. Each is marked in the session log."
            && Q3.notes.length === 1 && Q3.notes[0] === MANY + ". Each is marked in the session log.",
      () => JSON.stringify(Q2.notes) + " | " + JSON.stringify(Q3.notes));

// 5. it could not be opened at startup: the same fault
const U = page(new Map());
U.frames(frame(Object.assign({}, ON, { on: false, fault: { since: T, why: "FileExistsError: [WinError 183] Cannot create a file when that file already exists", held: 12, lost: 0, tries: 4 } })), 10);
const U2 = page(new Map());
U2.frames(frame(Object.assign({}, ON, { on: false, fault: { since: null, held: "x" } })), 2);    // ... and one that says little
check("5. a session log that could not be opened when the console started is the same fault - the red pill and the bar, "
      + "with the system's own words - and a fault that names no time or reason is still said, in words",
      () => U.rec.textContent === "⚠ NOT RECORDING" && U.rec.style.color === "var(--bad)" && U.bar.style.display === "block"
            && U.history.length === 1 && /cannot be written \(FileExistsError: \[WinError 183\]/.test(U.history[0][1])
            && /12 records held to write when it opens, 0 lost\./.test(U.rec.title)
            && /since --:--:-- — the session log cannot be written \(no reason given\)/.test(U2.bar.textContent)
            && /0 records held to write when it opens, 0 lost\./.test(U2.rec.title) && U2.rec.textContent === "⚠ NOT RECORDING"
            && U2.history.length === 1,
      () => "'" + U.rec.textContent + "'; history " + JSON.stringify(U.history) + "; the bare one (in the history "
            + U2.history.length + " time(s)): " + U2.bar.textContent);

// 6. --no-log
const N = page(new Map());
N.frames(frame({ on: false, wanted: false, fault: null, gaps: 0, lost: 0 }), 10);
check("6. a console started with --no-log says so on a DIM pill - a fact, not an alarm: no bar, no red, no note, nothing "
      + "in the history",
      () => N.rec.style.display === "" && N.rec.textContent === "REC OFF" && N.rec.style.color === "var(--ink-dim)"
            && N.rec.style.borderColor === "" && N.bar.style.display === "none" && N.none.style.display === ""
            && N.history.length === 0 && N.notes.length === 0 && N.rec.writes === 1
            && N.rec.title === "This console was started with --no-log. Nothing of this session is recorded." + N.REC_MORE,
      () => "'" + N.rec.textContent + "' " + N.rec.style.color + ", bar '" + N.bar.style.display + "', written " + N.rec.writes + " time(s)");

// 7. the recording before this one
const PV = { name: "asv_20260102-063000.jsonl", last_t: 1767335400.25, last_kind: "telemetry", run: "running",
             behavior: "rth", armed: true, wp_index: 12, wp_total: 40 };
const store = new Map();
const V = page(store);
V.frames(frame(Object.assign({}, ON, { prev: PV })), 20);
const words7 = "The recording before this one, asv_20260102-063000.jsonl, ended without a close - its last record is from "
  + V.dateHMS(PV.last_t * 1000) + ", with a run under way (rth, waypoint 13 of 40) - so what that console did after it is not recorded.";
check("7. the recording before this one ended without a close: an amber pill that names the file, when its last record "
      + "was and the run under way - its waypoint numbered as the page's own readout numbers it, from 1, where the "
      + "frame's index counts from 0 - written once in twenty frames, in the history once (as a banner: posted again by a "
      + "reload it moves its line up, where a note would take a new line each time), and the recording pill and bar "
      + "not raised",
      () => V.prev.style.display === "" && V.prev.textContent === "⚠ LAST RECORDING CUT SHORT"
            && V.prev.title === words7 + " Click to dismiss.\nMore: Operations manual 14 Session recording and playback"
            && V.prev.writes === 1 && JSON.stringify(V.history) === JSON.stringify([["banner", words7]])
            && V.rec.style.display === "none" && V.bar.style.display === "none" && tipSentences(V.prev.title) === 2,
      () => "'" + V.prev.textContent + "' written " + V.prev.writes + " time(s); history " + V.history.length + "; title: "
            + V.prev.title.replace(/\n/g, " | "));
V.prevLogAck();
V.frames(frame(Object.assign({}, ON, { prev: PV })), 5);
const V2 = page(store);                                 // a reload, or another tab of this browser
V2.frames(frame(Object.assign({}, ON, { prev: PV })), 5);
check("7b. clicked, it is dismissed for the recording it names: down here, down after a reload and in another tab, "
      + "and not put in the history again",
      () => V.prev.style.display === "none" && V.prev.textContent === "" && V.prev.title === "" && V.history.length === 1
            && V2.prev.style.display === "none" && V2.history.length === 0
            && store.get(V.PREVLOG_ACK_KEY) === '"asv_20260102-063000.jsonl"',
      () => "here '" + V.prev.style.display + "', reloaded '" + V2.prev.style.display + "', history " + V.history.length + "/"
            + V2.history.length + ", stored " + store.get(V.PREVLOG_ACK_KEY));
// the frame's boot_id names the LINK session: a new one at every connect - a Reset, a vessel switch, a port switch
V.frames(frame(Object.assign({}, ON, { prev: PV }), "200-2"), 5);
V2.frames(frame(Object.assign({}, ON, { prev: PV }), "200-2"), 5);
check("7b2. ... and it STAYS dismissed when the link is made again - a Reset, a vessel switch, a port switch, each a new "
      + "boot id on the frame: the notice is about the file, and the file has not changed",
      () => V.prev.style.display === "none" && V2.prev.style.display === "none" && V.history.length === 1 && V2.history.length === 0,
      () => "here '" + V.prev.style.display + "', the other tab '" + V2.prev.style.display + "', history " + V.history.length
            + "/" + V2.history.length);
V2.frames(frame(Object.assign({}, ON, { prev: Object.assign({}, PV, { name: "asv_20260103-070000.jsonl" }) }), "200-2"), 5);
check("7c. ... and the next recording cut short is said again - another file, whatever the frame's boot id",
      () => V2.prev.style.display === "" && /asv_20260103-070000\.jsonl/.test(V2.prev.title) && V2.history.length === 1,
      () => "'" + V2.prev.style.display + "' " + V2.prev.title.slice(0, 70));
check("7d. with no run under way it does not speak of one; a last record with no readable time says so; the first "
      + "waypoint is 1, the count never passes the plan's own, and a plan of none names no waypoint",
      () => !/run under way|waypoint/.test(V.prevLogWords(Object.assign({}, PV, { run: "idle" })))
            && /with a run under way \(survey\) - so/.test(V.prevLogWords(Object.assign({}, PV, { run: "paused", behavior: "survey", wp_index: null })))
            && /is from a time that cannot be read - so/.test(V.prevLogWords({ name: "x.jsonl", last_t: null }))
            && /\(rth, waypoint 1 of 40\)/.test(V.prevLogWords(Object.assign({}, PV, { wp_index: 0 })))
            && /\(rth, waypoint 40 of 40\)/.test(V.prevLogWords(Object.assign({}, PV, { wp_index: 40 })))
            && /\(rth\) - so/.test(V.prevLogWords(Object.assign({}, PV, { wp_index: 0, wp_total: 0 }))),
      () => V.prevLogWords(Object.assign({}, PV, { run: "idle" })));
const X = page(new Map([["asv_prevlog_ack_v1", '"asv_20251130-101500.jsonl"']]));    // a browser that dismissed an EARLIER one
X.frames(frame(Object.assign({}, ON, { prev: { last_t: 5 } })), 3);              // a prev with no name
const noNameX = X.prev.style.display, noNameHist = X.history.length;
X.frames({ log_state: Object.assign({}, ON, { prev: PV }) }, 3);                 // a frame with no boot id at all
check("7e. a prev that names no file raises nothing - it could not be named, or dismissed; and the dismissal of an "
      + "earlier recording does not hide this one, on a frame with a boot id or without",
      () => noNameX === "none" && noNameHist === 0 && X.prev.style.display === "" && X.history.length === 1
            && X.PREVLOG_ACK_KEY === "asv_prevlog_ack_v1",
      () => "no name '" + noNameX + "' (history " + noNameHist + "), another file dismissed '" + X.prev.style.display
            + "', history " + X.history.length);
const G = page(new Map());
G.frames(frame(Object.assign({}, ON, { prev: PV })), 3);
G.frames({ boot_id: "100-1", log_state: null }, 2);                              // a frame with no account: the pill is down ...
const downG = G.prev.style.display;
G.frames(frame(Object.assign({}, ON, { prev: PV })), 3);                         // ... and up again with the next that has one
const againG = G.history.length;
G.frames({ boot_id: "200-2", log_state: null }, 2);                              // down again, and the link made anew ...
G.frames(frame(Object.assign({}, ON, { prev: PV }), "200-2"), 3);                // ... so it comes back under a new boot id
check("7g. in the history ONCE for each recording, however often the pill comes and goes: a frame with no account "
      + "takes it down, the next brings it back - under the same link, and under a new one, whose boot id is "
      + "another - and it is noted once",
      () => downG === "none" && G.prev.style.display === "" && againG === 1 && G.history.length === 1 && G.prev.writes === 5,
      () => "down '" + downG + "', up again '" + G.prev.style.display + "', in the history " + againG + " then "
            + G.history.length + " time(s), the pill written " + G.prev.writes + " time(s)");
// 7h. a browser whose store cannot be written
const deadStore = new Map();
deadStore.set = () => deadStore;
const D7 = page(deadStore);
D7.frames(frame(Object.assign({}, ON, { prev: PV })), 3);
const up7h = D7.prev.style.display;
D7.prevLogAck();
D7.frames(frame(Object.assign({}, ON, { prev: PV })), 5);
const down7h = D7.prev.style.display;
D7.frames(frame(Object.assign({}, ON, { prev: Object.assign({}, PV, { name: "asv_20260103-070000.jsonl" }) })), 3);
check("7h. where the browser's store cannot be written - site data blocked, the store full - the click still takes "
      + "the pill down, for this page: it said 'Click to dismiss' and stayed up; the next recording cut short is "
      + "still said",
      () => up7h === "" && down7h === "none" && deadStore.size === 0 && D7.prev.style.display === "" && D7.history.length === 2,
      () => "up '" + up7h + "', clicked '" + down7h + "', the store holds " + deadStore.size + ", the next file '"
            + D7.prev.style.display + "', history " + D7.history.length);
const Y = page(new Map());
Y.frames(frame({ on: false, wanted: false, fault: null, gaps: 0, lost: 0, prev: PV }), 3);
check("7f. a console told not to record still says it of the one before it: the amber pill beside the dim one",
      () => Y.prev.style.display === "" && Y.rec.textContent === "REC OFF" && Y.history.length === 1,
      () => "'" + Y.prev.style.display + "' '" + Y.rec.textContent + "'");

// 8. wired
const onFrame = grab("onFrame");
const cardStart = H.indexOf('<div class="vcard alertcard" id="alertCard">'), cardEnd = H.indexOf("\n  </div>\n", cardStart);
const CARD = H.slice(cardStart, cardEnd);
const upper = (H.match(/<div class="tbrow tbgroup">[\s\S]*?<div class="tbrow tblive">/) || [""])[0];
const ids = [...upper.matchAll(/ id="([A-Za-z_]+)"/g)].map((m) => m[1]);
check("8. every telemetry frame asks - onFrame calls recordingCheck, LAST but for this PC's check (hostCheck, 2026-12-13), "
      + "so the AIS poll before it never waits on it; the two pills are the LAST of the top bar's upper row (one showing "
      + "moves nothing that was there); the previous recording's is clickable, and its click is the dismissal",
      () => /aisPollTick\(\);[^\n]*\n[^\n]*\n\s*recordingCheck\(\);[ \t]*\r?\n\s*hostCheck\(\);\s*\}$/.test(onFrame)
            && ids.slice(-3).join(",") === "supPill,recPill,prevLogPill"
            && /<div class="pill" id="prevLogPill" style="[^"]*cursor:pointer/.test(H)
            && /\$\("#prevLogPill"\); if\(p\) p\.addEventListener\("click", prevLogAck\)/.test(H)
            && /prevLogCheck\(ls\);\s*\}/.test(grab("recordingCheck")),
      () => "onFrame asks: " + /recordingCheck\(\)/.test(onFrame) + "; the row ends " + ids.slice(-3).join(","));
check("8b. the bar is in the ALERTS card, above the banner slot, hidden until it is raised, and one of the surfaces "
      + "'Nothing standing' gives way to",
      () => cardStart >= 0 && /<div class="recbar" id="recBar"><\/div>\s*<div class="encbanner" id="encbanner">/.test(CARD)
            && (H.match(/id="recBar"/g) || []).length === 1 && /\.recbar\{[^}]*background:var\(--bad\)[^}]*display:none;\}/.test(H)
            && /\["#guardBar", "#trafficBar", "#guardOffBar", "#lockBar", "#awakeBar", "#batteryBar", "#planBar", "#recBar", "#encbanner", "#note"\]/.test(grab("alertCardTidy")),
      () => "in the card: " + /id="recBar"/.test(CARD) + "; styled: " + /\.recbar\{/.test(H));

// 9. records the file did not keep (the console's half is tests/log_survives.py 25): a drive that drops out loses lines
// the console had been told were written. Those it no longer has are counted among the lost and apart (fault.gone,
// fault.gone_events, last_gap.gone); those it still had are written again (last_gap.again).
const gone = (held, lost, lostEv, goneN, goneEv) => Object.assign({}, ON, { on: false, fault:
  { since: T, why: WHY, held, lost, lost_events: lostEv, tries: 1, gone: goneN, gone_events: goneEv } });
const HOLD_KEPT = " Its hold has filled: records of her track and readings have been lost; commands and events are still held.";
const HOLD_LOST = " Its hold has filled: records of her track and readings have been lost, and commands and events with them.";
const GONE = " Records written before this began are missing from the file, and the console no longer has them to write again.";
const GONE_EV = " Records written before this began are missing from the file, commands or events among them, and the "
  + "console no longer has them to write again.";
const BAR0 = "⚠ NOT RECORDING since " + since + " — the session log cannot be written (" + WHY + "). "
  + "The console holds what happens and keeps trying to open it again.";
const barOf = (ls) => { const p = page(new Map()); p.frames(frame(ls), 2); return p; };
const G9 = barOf(gone(4, 3, 0, 3, 0)), G9b = barOf(gone(4, 3, 1, 3, 1));
check("9. records written before the fault that the file did not keep, and the console no longer has, are LOST - the "
      + "pill says so - but the hold did not lose them: the bar does not say 'Its hold has filled' of them, it says "
      + "what happened; and when a command or event is among them it says that",
      () => G9.rec.textContent === "⚠ NOT RECORDING · RECORDS LOST" && G9.bar.textContent === BAR0 + GONE
            && G9b.bar.textContent === BAR0 + GONE_EV && !/hold has filled/.test(G9.bar.textContent + G9b.bar.textContent)
            && /4 records held to write when it opens, 3 lost\.$/.test(G9.rec.title.split("\nMore: ")[0])
            && /3 lost, 1 command or event among them\.$/.test(G9b.rec.title.split("\nMore: ")[0])
            && tipSentences(G9b.rec.title) === 2,
      () => G9.bar.textContent.slice(BAR0.length) + " |" + G9b.bar.textContent.slice(BAR0.length) + " | "
            + G9b.rec.title.split("\n")[0].slice(-70));
const G9c = barOf(gone(31000, 95, 1, 5, 1)), G9d = barOf(gone(31400, 140, 46, 5, 1)), G9e = barOf(gone(31000, 95, 0, 5, 0));
check("9b. a hold that has filled AS WELL is said as before, of the records it lost alone: 'commands and events are "
      + "still held' stands while the only command lost was one the file did not keep, and gives way once the hold "
      + "has lost one of its own",
      () => G9c.bar.textContent === BAR0 + HOLD_KEPT + GONE_EV && G9d.bar.textContent === BAR0 + HOLD_LOST + GONE_EV
            && G9e.bar.textContent === BAR0 + HOLD_KEPT + GONE,
      () => [G9c, G9d, G9e].map((p) => p.bar.textContent.slice(BAR0.length)).join(" |"));
const G9f = barOf(gone(4, 3, 1, 9, 9)), G9g = barOf(gone(4, 0, 0, 2, 1));
const G9h = barOf(Object.assign({}, ON, { on: false, fault: { since: T, why: WHY, held: 4, lost: 3, lost_events: 0, tries: 1, gone: "x" } }));
check("9c. a count of the gone that passes the count of the lost is not believed past it, one with nothing lost says "
      + "nothing, and one that is no number is an older console's: the bar says what it said before",
      () => G9f.bar.textContent === BAR0 + GONE_EV && G9g.bar.textContent === BAR0
            && G9g.rec.textContent === "⚠ NOT RECORDING" && G9h.bar.textContent === BAR0 + HOLD_KEPT,
      () => [G9f, G9g, G9h].map((p) => p.bar.textContent.slice(BAR0.length) || "(nothing more)").join(" |"));
const noteOf = (lastGap, lostAll) => {
  const p = page(new Map());
  p.frames(frame(ON), 2);
  p.frames(frame(Object.assign({}, ON, { gaps: 1, lost: lostAll, last_gap: Object.assign({ from: T, to: T + 14.2, why: WHY }, lastGap) })), 3);
  return p.notes;
};
const N9 = [noteOf({ lost: 0, held: 1, again: 18, gone: 0 }, 0), noteOf({ lost: 0, held: 2, again: 1, gone: 0 }, 0),
            noteOf({ lost: 3, held: 1, again: 2, gone: 3 }, 3), noteOf({ lost: 90, held: 31000, again: 0, gone: 12 }, 90),
            noteOf({ lost: 0, held: 1, again: 0, gone: 0 }, 0), noteOf({ lost: 0, held: 1, again: "x", gone: 5 }, 0)];
check("9d. recording again, the note says how many records were WRITTEN AGAIN because the file had not kept them, and "
      + "of the lost how many had been written before the gap; a gap with neither reads as it always did, and a "
      + "count of the gone with nothing lost is not said",
      () => JSON.stringify(N9) === JSON.stringify([
        ["Recording again after 14 s: 1 record written late, 18 written again because the file had not kept them, none lost. The gap is marked in the session log."],
        ["Recording again after 14 s: 2 records written late, 1 written again because the file had not kept it, none lost. The gap is marked in the session log."],
        ["Recording again after 14 s: 1 record written late, 2 written again because the file had not kept them, 3 lost (written before the gap, and missing from the file). The gap is marked in the session log."],
        ["Recording again after 14 s: 31000 records written late, 90 lost (12 of them written before the gap, and missing from the file). The gap is marked in the session log."],
        ["Recording again after 14 s: 1 record written late, none lost. The gap is marked in the session log."],
        ["Recording again after 14 s: 1 record written late, none lost. The gap is marked in the session log."]]),
      () => JSON.stringify(N9));
// the bar: more events among the gone than events lost; more than records gone; fewer records gone than none; fewer
// events among them than none
const G9i = barOf(gone(4, 5, 1, 3, 4)), G9j = barOf(gone(4, 5, 3, 1, 3));
const G9k = barOf(gone(4, 3, 0, -2, 0)), G9l = barOf(gone(4, 5, 1, 3, -1));
// the note: more gone than lost; fewer of either than none; neither a number
const N9e = [noteOf({ lost: 2, held: 1, again: 0, gone: 5 }, 2), noteOf({ lost: 2, held: 1, again: -1, gone: -1 }, 2),
             noteOf({ lost: 9, held: 1, again: "7", gone: "7" }, 9)];
check("9e. counts that do not add up are held to what can be: no more events among the gone than events lost, nor "
      + "than records gone - so the hold is said to have lost the commands it did lose, and no others; the note counts "
      + "no more gone than lost; and a count below nothing, or one that is no number, is none",
      () => G9i.bar.textContent === BAR0 + HOLD_KEPT + GONE_EV && G9j.bar.textContent === BAR0 + HOLD_LOST + GONE_EV
            && G9k.bar.textContent === BAR0 + HOLD_KEPT && G9l.bar.textContent === BAR0 + HOLD_LOST + GONE
            && JSON.stringify(N9e) === JSON.stringify([
              ["Recording again after 14 s: 1 record written late, 2 lost (written before the gap, and missing from the file). The gap is marked in the session log."],
              ["Recording again after 14 s: 1 record written late, 2 lost. The gap is marked in the session log."],
              ["Recording again after 14 s: 1 record written late, 9 lost. The gap is marked in the session log."]]),
      () => [G9i, G9j, G9k, G9l].map((p) => p.bar.textContent.slice(BAR0.length)).join(" |") + " | " + JSON.stringify(N9e));

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
