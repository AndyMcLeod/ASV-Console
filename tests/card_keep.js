// tests/card_keep.js - what is on the Survey card comes back when the page is loaded again: the pattern, its settings,
// the runs struck off and its Punch Out.
//
// The review of bounded survey planning (2026-12-25), finding S7: "A reload keeps the area and loses the rest ... The area
// comes back with no lines and nothing says why." The console keeps the card now; its half is tests/card_store.py.
//
// DRIVEN: static/js/cardkeep.js directly; then the page's own block THE SURVEY CARD THROUGH A RELOAD, lifted whole, with
// the page's own resetPattern, strikes, refusal and water-level rule, in two pages that share one console. The first page
// draws and punches, the second is opened as after a reload, and what the second holds is compared with the first,
// variable by variable. The console here keeps the card by asv_console.py's rules and hands objects back with their keys
// in another order.
//
//   1-1c    comparing what is kept: the keys in any order, and the short names
//   2-2b    what a punch was cut by, and what has changed since
//   3-3f    the card: kept, back the same, and what is wrong in it let go
//   4-4e    the punch: back the same, and one field wrong is no punch
//   5       the words, one exact list
//   6-6m    a reload: everything on the card is back, and nothing is sent again
//   7-7f    when it is sent: as it stands, once a change, its punch once a punch, one save at a time
//   8-8i    a punch that does not come back, and why
//   9-9d    a pattern drawn in another area
//   10-10i  two windows, and an answer that comes in while the card is worked
//   11-11f  a console that does not answer, will not, or cannot
//   12-12e  the page being left, and the mission reset
//   13-13i  the water level before the first reading
//   14-14f  the runs struck off
//   15      the wiring: page start, the timer, Take over, the reset
// ASV_APP points this at a SIDECAR copy of the tree for a mutation run, and ASV_HTML at a sidecar of the page alone.
//
//   node tests/card_keep.js      # exit 0 = pass, 1 = fail   (stdlib Node)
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
const M = require(path.join(APP, "static", "js", "cardkeep.js"));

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
/** One part of the suite, by its first check. One that stops on something it was never given is a failure, and the parts
 *  after it still run. */
async function part(name, f) {
  try { await f(); }
  catch (e) {
    ran++; fails++;
    console.log("  FAIL 0. the part from check " + name + " on STOPPED before its checks were done - " + ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  }
}
function grab(name) {
  const start = H.search(new RegExp("^(async )?function " + name + "\\(", "m"));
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
const clone = (v) => JSON.parse(J(v));
const tick = () => new Promise((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 15; i++) await tick(); };
/** A value as one text whatever the order of its keys, a Set as the list it holds. */
const flat = (v) => (v instanceof Set ? { set: [...v].sort((a, b) => a - b) } : Array.isArray(v) ? v.map(flat)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, flat(x)])) : v);
const show = (v) => M.canonical(flat(v));
const same = (a, b) => show(a) === show(b);
/** The same JSON value with the keys of every object the other way round. */
const reversed = (v) => (Array.isArray(v) ? v.map(reversed) : v && typeof v === "object"
  ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reversed(x)])) : v);

(async () => {
// ── the module ────────────────────────────────────────────────────────────────────────────────────────────────────────
console.log("What is kept, and what of it is believed when it comes back:");

check("1. TWO VALUES THAT HOLD THE SAME READ THE SAME, whatever order their keys were written in, a key with no value "
      + "counted as none; another value, another order in a list, or one key more reads differently",
      () => M.canonical({ b: 1, a: [{ d: 2, c: null }], e: undefined }) === M.canonical({ a: [{ c: null, d: 2 }], b: 1 })
         && M.canonical([1, 2]) !== M.canonical([2, 1]) && M.canonical({ a: 1 }) !== M.canonical({ a: 1, b: null })
         && M.canonical({ a: 1 }) !== M.canonical({ a: "1" }) && M.canonical(undefined) === "null" && M.canonical(null) === "null",
      () => M.canonical({ b: 1, a: [{ d: 2, c: null }], e: undefined }));
const ring = [{ lat: 41, lon: -70 }, { lat: 41.5, lon: -70 }, { lat: 41.5, lon: -70.5 }, { lat: 41, lon: -70.5 }];
const nudged = (i, k) => ring.map((p, n) => (n === i ? { ...p, [k]: p[k] + 1e-13 } : p));
check("1b. AN AREA'S SHORT NAME: the same for the same corners, handed back by the console too; another for a corner moved "
      + "by the last bit of its latitude or longitude, for the corners in another order, and for a ring divided in two",
      () => { const n = M.digestRings([ring]);
              return n === M.digestRings([reversed(clone(ring))]) && n !== M.digestRings([nudged(2, "lat")]) && n !== M.digestRings([nudged(0, "lon")])
                && n !== M.digestRings([[...ring].reverse()]) && n !== M.digestRings([ring.slice(0, 2), ring.slice(2)])
                && M.digestRings([[{ lat: 0, lon: -0 }]]) === M.digestRings([[{ lat: 0, lon: 0 }]]); },
      () => M.digestRings([ring]));
check("1c. ... and a text's: the same for the same text, another for one letter more, fewer or changed, or two that change places",
      () => new Set(["hull", "hulls", "hul", "bull", "hvll", "hlul", ""].map(M.digestText)).size === 7 && M.digestText("hull") === M.digestText("hull"));

// what a punch was cut by, and the punch
const STAND = { vessel: "drix08", name: "The big one", hull: "h1", floor: 4, buffer: 10, radius: 25, lead: [50, 30], ease: "arc",
                speeds: { survey: 8, turn: 6, transit: 10 }, enf: { land: true, depth: true, haz: true, area: false, wreck: true, chan: true } };
const but = (o) => ({ ...STAND, ...o });
check("2. NOTHING HAS CHANGED since a punch was cut where the same things stand, whatever order their keys came back in",
      () => M.standChange(STAND, but({})) === "" && M.standChange(reversed(clone(STAND)), STAND) === "");
const CHANGES = [["vessel and all that follows from her", but({ vessel: "ben", name: "Ben", hull: "h2", floor: 2, speeds: {} })], ["hull file", but({ hull: "h2", floor: 2 })],
  ["floor", but({ floor: 4.5 })], ["buffer", but({ buffer: 12 })], ["approach radius", but({ radius: 20 })], ["lead in", but({ lead: [40, 30] })],
  ["lead out", but({ lead: [50, 0] })], ["turn shape", but({ ease: "eased" })], ["survey speed", but({ speeds: { ...STAND.speeds, survey: 7 } })],
  ["turn speed", but({ speeds: { ...STAND.speeds, turn: 5 } })], ["transit speed", but({ speeds: { ...STAND.speeds, transit: 9.5 } })],
  ...Object.keys(STAND.enf).map((k) => [k + " switch", but({ enf: { ...STAND.enf, [k]: !STAND.enf[k] } })]),
  ["two things", but({ floor: 5, buffer: 0 })], ["what is missing", {}]];
check("2b. ANYTHING IT WAS CUT BY that is not the same now is a change, said",
      () => CHANGES.every(([, now]) => M.standChange(STAND, now) !== "" && M.standChange(now, STAND) !== ""),
      () => CHANGES.filter(([, now]) => !M.standChange(STAND, now) || !M.standChange(now, STAND)).map((c) => c[0]).join(", ") || CHANGES.length + " changes");

// the card
const P0 = { A: { lat: 41.1, lon: -70.9 }, B: { lat: 41.12, lon: -70.87 }, C: { lat: 41.1005, lon: -70.9 }, align: 1, spAuto: true, defSp: 45.5, dirManual: true };
const CARD = { pat: P0, area: "area1", laid: true, maxDepth: 60, inverted: true, startT: 1800000000, durH: 6.5,
               planB: { only: [2, 5, 6], outlineM: 1.25, lowM: -0.1, name: "S1 Plan B", say: "Two lines wait.", sig: 77123 }, editing: "s1",
               depth: { state: "found", seq: 9, shoal: { depth: 7.5, kind: "sounding" }, sp: 45.5, fail: null, unread: 0, dr: { min: 4, max: 60 }, applied: true, punched: false, area: true },
               fit: { from: 20, to: 45.5 }, dir: { state: "found", of: P0, done: 4, total: 4, best: { bearingDeg: 31, pathM: 9100, coverShare: 0.98 }, was: null }, strip: true,
               struck: [{ lat: 41.11, lon: -70.88, lenM: 812.5 }, { lat: 41.111, lon: -70.881, lenM: null }], struckKey: "k1",
               noChart: null, ownNote: "read in 3 boxes", dropped: null, gone: null, punch: { id: "w1.1", stand: STAND, water: 0.4 } };
const EMPTY = { pat: { A: null, B: null, C: null, align: 0 }, laid: false, maxDepth: 0, inverted: false, startT: null, durH: null };
const backOf = (o) => M.unpackCard(reversed(clone(M.packCard(o))));
await part("3", async () => {
  const got = backOf(CARD), want = { ...CARD, align: 1 };
  want.depth = { ...CARD.depth }; delete want.depth.seq;
  want.dir = { state: "found", best: CARD.dir.best, was: null };
  const off = Object.keys({ ...got, ...want }).filter((k) => !same(got[k], want[k]));
  check("3. THE CARD COMES BACK AS IT WAS KEPT, every field of it, through the console and its keys in another order; only what "
        + "belongs to the page that was left is not in it (a read's number, a search's own pattern and count)", !off.length, () => off.map((k) => k + ": " + show(got[k]) + " for " + show(want[k])).join(" | ") || "same");
  const plain = { ...CARD, pat: { A: P0.A, B: P0.B, C: null, align: 2, spAuto: false, defSp: null }, area: null, laid: false, planB: null, editing: null, depth: null, fit: null,
                  dir: null, strip: false, struck: [], struckKey: null, ownNote: null, punch: null, noChart: "no chart there", dropped: "the tide fell", gone: "it stopped" };
  const g2 = backOf(plain), off2 = Object.keys(plain).filter((k) => k !== "pat" && !same(g2[k], plain[k]));
  check("3b. ... and a pattern with only its corners down comes back with no more than it had, and why it has no punch",
        () => !off2.length && same(g2.pat, { A: P0.A, B: P0.B, C: null, align: 2 }) && g2.align === 2, () => off2.join(", ") || show(g2.pat));
});
check("3c. NOTHING ON THE CARD IS NO CARD: no pattern and every setting as a new page has it. One corner is no pattern, but any "
      + "one setting is kept without one",
      () => M.packCard(EMPTY) === null && M.packCard({ ...EMPTY, pat: { ...P0, B: null, align: 0 } }) === null && M.packCard({ ...EMPTY, pat: { ...P0, A: null, align: 0 } }) === null
         && [{ pat: { ...EMPTY.pat, align: 2 } }, { maxDepth: 30 }, { inverted: true }, { startT: 1800000000 }, { durH: 4 }].every((o) => {
              const c = M.packCard({ ...EMPTY, ...o }), b = c && M.unpackCard(clone(c));
              return !!b && b.pat === null && [b.align, b.maxDepth, b.inverted, b.startT, b.durH].filter((v) => v).length === 1; }),
      () => J(M.packCard({ ...EMPTY, maxDepth: 30 })));
check("3d. WHAT IS NO CARD IS NOT USED: another version, a corner that is no position or missing, no alignment",
      () => { const c = M.packCard(CARD);
              return [null, [], "card", {}, { ...c, v: 2 }, { ...c, pat: undefined }, { ...c, pat: {} }, { ...c, pat: { ...c.pat, A: null } }, { ...c, pat: { ...c.pat, B: null } },
                      { ...c, pat: { ...c.pat, B: { lat: 91, lon: 0 } } }, { ...c, pat: { ...c.pat, A: { lat: 0, lon: 181 } } }, { ...c, pat: { ...c.pat, C: { lat: 1 } } },
                      { ...c, pat: { ...c.pat, A: { lat: "41", lon: -70 } } }, { ...c, pat: { ...c.pat, align: 3 } }].every((x) => M.unpackCard(x) === null) && !!M.unpackCard(c); });
await part("3e", async () => {
  const c = M.packCard(CARD), none = (o, k, v) => { const b = M.unpackCard({ ...c, ...o }); return !!b && !!b.pat && same(b[k], v === undefined ? null : v); };
  const bad = [["maxDepth", { maxDepth: -3 }], ["maxDepth", { maxDepth: "30" }], ["startT", { startT: 0 }], ["durH", { durH: -1 }], ["inverted", { inverted: "yes" }, false],
    ["laid", { laid: 1 }, false], ["strip", { strip: 1 }, false], ["area", { area: 5 }], ["editing", { editing: { id: "s1" } }], ["planB", { planB: { ...c.planB, only: [] } }], ["planB", { planB: { ...c.planB, only: [1.5] } }],
    ["planB", { planB: { ...c.planB, only: [-1] } }], ["fit", { fit: { from: 20 } }], ["fit", { fit: { to: 20 } }], ["depth", { depth: { state: "found", sp: 20 } }], ["depth", { depth: { state: "found", shoal: { depth: 4, kind: "sounding" } } }],
    ["depth", { depth: { state: "file" } }], ["depth", { depth: { state: "odd" } }], ["depth", { depth: { state: "none", dr: { min: 4 } } }], ["depth", { depth: { state: "found", shoal: { depth: 4, kind: "sounding" }, sp: 20, dr: { min: 4 } } }], ["dir", { dir: { state: "found" } }], ["dir", { dir: { state: "found", best: { bearingDeg: 1, pathM: 2 } } }],
    ["dir", { dir: { state: "found", best: CARD.dir.best, was: {} } }], ["dir", { dir: { state: "odd" } }], ["struck", { struck: { key: "k", at: [[91, 0, 1]] } }, []], ["struck", { struck: { key: "k", at: [[1, 2, "3"]] } }, []], ["struck", { struck: { at: [[1, 2, 3]] } }, []],
    ["punch", { punch: { stand: STAND } }], ["punch", { punch: { id: "" } }], ["gone", { gone: 4 }], ["dropped", { dropped: {} }], ["noChart", { noChart: "" }], ["ownNote", { ownNote: 1 }]];
  const off = bad.filter(([k, o, v]) => !none(o, k, v));
  check("3e. A SETTING THAT IS NOT WHAT IT SHOULD BE IS NOT SET, and the rest of the card stands", !off.length, () => off.map((x) => x[0] + " " + J(x[1])).join(" | ") || bad.length + " of them");
  check("3f. ... and each reading of the default spacing and end of a direction search the page writes is one it can come back to",
        () => [{ state: "file", sp: 20 }, { state: "none", dr: { min: 4, max: 0 }, sp: null }, { state: "failed", fail: "no answer", dr: { min: 4, max: 0 } }, { state: "reading" }].every((d) => same(M.unpackCard({ ...c, depth: d }).depth, d))
           && [{ state: "searching" }, { state: "none", why: "x" }, { state: "found", best: CARD.dir.best, was: CARD.dir.best }].every((d) => same(M.unpackCard({ ...c, dir: d }).dir, d)));
});

// the punch
const at = (lat, lon) => ({ lat, lon });
const RUNS = [[at(41.1, -70.9), at(41.12, -70.9)], [at(41.12, -70.899), at(41.1, -70.899)], [at(41.1, -70.898), at(41.105, -70.898)], [at(41.11, -70.898), at(41.12, -70.898)], [at(41.12, -70.897), at(41.1, -70.897)]];
const VIA = [[at(41.1202, -70.8998), at(41.1203, -70.8994)], [], [at(41.106, -70.8985)], []];
const PUNCH = {
  clip: RUNS, lead: [{ in: 50, out: 30 }, { in: 50, out: 0 }, { in: 0, out: 0 }, { in: 12.5, out: 30 }, { in: 50, out: 30 }],
  trim: [{ in: 0, out: 1.5 }, { in: 0, out: 0 }, { in: 2, out: 0 }, { in: 0, out: 0 }, { in: 0, out: 0 }], transits: VIA,
  routes: [[RUNS[0][1], ...VIA[0], RUNS[1][0]], [RUNS[2][1], ...VIA[2], RUNS[3][0]]],
  red: [{ run: 2, turn: true, why: "nogo", by: "WRECKS", a: RUNS[1][1], b: RUNS[2][0] }, { run: 4, turn: false, why: "nogo", by: null, block: { info: {} }, a: RUNS[3][1], b: RUNS[4][0], upload: false }],
  slowAt: { 0: true }, funnel: { drawn: 5, clipped: 5, struck: 1, turnR: 28.4, cut: { bufM: 10, waterM: 0.4, setKn: null, held: true, startT: null, say: "+0.40 m, the lowest predicted", high: null } },
  defer: { of: [1], out: new Set([3, 4]), lines: [{ i: 3, why: "needs +0.9 m", runs: [[at(41.1, -70.896), at(41.12, -70.896)]], low: [[at(41.1, -70.896), at(41.11, -70.896)]] }, { i: 4, why: "time", runs: [] }], lowM: 0.4, highM: 1.6, tide: true },
  deferTime: { key: "t|1", lines: new Set([4]) }, level: { m: 0.4, say: "+0.40 m", read: true, hours: 5, flightM: 9000, key: "lines", at: 5 }, flown: { key: "lines", m: 9400 },
  hint: "5 run(s) kept. Add to plan.", durText: "1 h 12 min", apprText: "0.4 km" };
await part("4", async () => {
  const back4 = M.unpackPunch(M.packPunch(PUNCH));
  const want = { ...PUNCH, funnel: { ...PUNCH.funnel, cut: { ...PUNCH.funnel.cut, held: false } }, defer: { ...PUNCH.defer }, unsafe: PUNCH.red.map((r) => [r.a, r.b]),
                 red: PUNCH.red.map((r) => ({ run: r.run, turn: r.turn, why: r.why, by: r.by, a: r.a, b: r.b, upload: typeof r.upload === "boolean" ? r.upload : null })) };
  delete want.defer.of;
  const off = Object.keys({ ...back4, ...want }).filter((k) => !back4 || !same(back4[k], want[k]));
  check("4. A PUNCH COMES BACK AS IT WAS MADE: the runs, their leads and what was trimmed, the ways round and which are drawn, the "
        + "red joins and Upload's verdict on each, the slow turns, what was cut and at which water, the lines a window deferred, and "
        + "what the card said of it. A clearing's hold is let go", () => !off.length && back4.defer.out instanceof Set && back4.deferTime.lines instanceof Set,
        () => off.map((k) => k + ": " + show(back4 && back4[k]) + " for " + show(want[k])).join(" | ") || "same");
});
await part("4b", async () => {
  // two gaps alike: a detour of one point each, the second alone drawn as a route
  const hair = (p) => at(p.lat + 4e-8, p.lon - 4e-8);
  const o = { ...PUNCH, transits: [[at(41.121, -70.8995)], [], [at(41.106, -70.8985)], []], routes: [[hair(RUNS[2][1]), at(41.106, -70.8985), hair(RUNS[3][0])]], red: [], defer: null, deferTime: null };
  const b = M.unpackPunch(M.packPunch(o));
  const all = M.unpackPunch(M.packPunch({ ...o, routes: [[RUNS[0][1], at(41.121, -70.8995), RUNS[1][0]], [RUNS[2][1], at(41.106, -70.8985), RUNS[3][0]]] }));
  check("4b. ... the ways round drawn are the gaps they were drawn in, found by their ends though a turn moved those by a hair, and "
        + "each is drawn once", () => same(b.routes, [[RUNS[2][1], at(41.106, -70.8985), RUNS[3][0]]]) && b.routes[0][0] === b.clip[2][1] && all.routes.length === 2 && same(all.routes[0][0], RUNS[0][1]),
        () => show(b.routes));
  const bare = { ...o, transits: [], routes: [], slowAt: {}, level: null, flown: null };
  const [s, t, u, v, x, y] = [0, 1, 2, 3, 4, 5].map((i) => at(41.1 + i / 1000, -70.9 - i / 1000)), m1 = at(41.2, -70.91), m2 = at(41.21, -70.92), shared = [[s, t], [u, t], [x, y], [x, v]];
  const drawn = (clip, transits, routes) => { const q = M.unpackPunch(M.packPunch({ ...bare, clip, transits, routes })); return q ? show(q.routes) === show(routes) : false; };
  check("4b2. ... BY BOTH OF THEIR ENDS, where two gaps share one, and each after the one before it, where they share both",
        () => drawn(shared, [[], [m1], []], [[t, m1, x]]) && drawn(shared, [[], [], [m1]], [[y, m1, x]]) && drawn([[s, t], [u, v], [s, t], [u, v]], [[m1], [], [m2]], [[t, m1, u], [t, m2, u]]));
  const one = M.unpackPunch(M.packPunch({ ...bare, clip: [RUNS[0]] })), none = M.unpackPunch(M.packPunch({ ...bare, clip: [] }));
  check("4c. ... and a punch of one run, or of none, is one too", () => one.clip.length === 1 && one.transits.length === 0 && none.clip.length === 0 && none.level === null && none.flown === null);
});
await part("4d", async () => {
  const txt = M.packPunch(PUNCH), P = JSON.parse(txt), wrong = [];
  const no = (name, f) => { const p = JSON.parse(txt); try { f(p); } catch (e) { wrong.push(name + " (it is not in the text)"); return; } if (M.unpackPunch(J(p)) !== null) wrong.push(name); };
  no("version", (p) => { p.v = 2; }); no("no runs", (p) => { delete p.clip; }); no("a run of three", (p) => { p.clip[1].pop(); }); no("a run off the world", (p) => { p.clip[1][0] = 95; });
  no("a run with a word", (p) => { p.clip[1][3] = "-70"; }); no("a run missing", (p) => { p.clip.pop(); }); no("leads short", (p) => { p.lead.pop(); }); no("trims short", (p) => { p.trim.pop(); }); no("a lead of one", (p) => { p.lead[0] = [50]; });
  no("a lead that is none", (p) => { p.trim[0] = [null, 0]; }); no("a detour in no gap", (p) => { p.via[0][0] = 4; }); no("a detour in gap -1", (p) => { p.via[0][0] = -1; }); no("a detour half a point", (p) => { p.via[0].pop(); }); no("a detour of no point", (p) => { p.via[0].length = 1; });
  no("a gap twice", (p) => { p.via[1][0] = p.via[0][0]; }); no("a detour off the world", (p) => { p.via[0][1] = -91; }); no("no detours", (p) => { delete p.via; }); no("a route in no gap", (p) => { p.routes[0] = 4; }); no("a route's gap a word", (p) => { p.routes[0] = "0"; }); no("no routes", (p) => { p.routes = null; });
  no("a slow turn past the last gap", (p) => { p.slow[0] = 4; }); no("no slow turns", (p) => { p.slow = {}; }); no("a red join of no run", (p) => { p.red[0].run = 0; }); no("a red join past the last", (p) => { p.red[0].run = 5; }); no("a red join half told", (p) => { p.red[0].turn = 1; });
  no("a red join nowhere", (p) => { p.red[0].a = [95, 0]; }); no("a red join's other end", (p) => { p.red[0].b = [41]; }); no("a red join's end of three", (p) => { p.red[0].a.push(1); }); no("a verdict that is none", (p) => { p.red[0].upload = "pending"; }); no("no red list", (p) => { p.red = null; });
  no("no funnel", (p) => { p.funnel = null; }); no("no cut", (p) => { p.funnel.cut = null; }); no("no water", (p) => { p.funnel.cut.waterM = null; }); no("no buffer", (p) => { p.funnel.cut.bufM = "10"; });
  no("a deferral that is none", (p) => { p.defer = {}; }); no("a deferred line's number", (p) => { p.defer.out[0] = 1.5; }); no("a deferred line's why", (p) => { p.defer.lines[0].why = ""; }); no("a deferred line's runs", (p) => { p.defer.lines[0].runs[0] = [1, 2, 3]; });
  no("a deferred line's low", (p) => { p.defer.lines[0].low = [[1]]; }); no("a deferred line's place", (p) => { p.defer.lines[1].i = -1; }); no("time lines with no key", (p) => { p.deferTime.key = ""; }); no("time lines that are none", (p) => { p.deferTime.lines = [-1]; });
  no("a level with no figure", (p) => { p.level.m = null; }); no("a level of no lines", (p) => { p.level.key = 4; }); no("a flight with no figure", (p) => { p.flown.m = "9400"; }); no("a flight of no lines", (p) => { delete p.flown.key; });
  no("no hint", (p) => { delete p.hint; }); no("no duration", (p) => { p.durText = 3; }); no("no approach", (p) => { p.apprText = null; });
  check("4d. ONE FIELD WRONG IS NO PUNCH: these runs are added to a plan and sailed", () => !wrong.length && ["", "null", "[]", txt.slice(0, -1), undefined].every((t) => M.unpackPunch(t) === null) && !!M.unpackPunch(J(P)), () => wrong.join(", ") || "none of them came back");
});
await part("4e", async () => {
  // 20,000 waypoints, the most a plan may hold: 2,500 runs, each way round of six points
  const R = Array.from({ length: 2500 }, (_, i) => [at(41.123456789012345, -70.123456789012345 - i * 1e-5), at(41.223456789012345, -70.123456789012345 - i * 1e-5)]);
  const T = R.slice(1).map((r, i) => Array.from({ length: 6 }, (_, k) => at(41.223456789012345 + k * 1e-7, -70.123456789012345 - i * 1e-5 - k * 1e-7)));
  const z = R.map(() => ({ in: 50, out: 30 })), t = M.packPunch({ ...PUNCH, clip: R, lead: z, trim: z, transits: T, routes: [], red: [], defer: null, deferTime: null });
  const py = fs.readFileSync(path.join(APP, "asv_console.py"), "utf8").match(/^CARD_PUNCH_MAX_CHARS = (\d+) \* 1024 \* 1024\b/m);
  check("4e. THE LONGEST PLAN'S PUNCH FITS several times over, and the page and the console give a punch the same bound",
        () => !!py && +py[1] * 1024 * 1024 === M.PUNCH_MAX_CHARS && t.length * 4 < M.PUNCH_MAX_CHARS && M.unpackPunch(t).clip.length === 2500, () => t.length + " characters of " + M.PUNCH_MAX_CHARS);
});

// the words
const WORDS = [
  ...Object.values(M.GONE),
  ...CHANGES.map(([, now]) => M.standChange(STAND, now)),
  ...[{ pattern: true, punch: true }, { pattern: true, punch: true, other: true }, { pattern: true }, { pattern: true, other: true }, { pattern: true, gone: M.GONE.PART }, { pattern: false }, { pattern: false, other: true },
      { kept: true }, { elsewhere: true }].map(M.cardBackSay),
  ...["read", "save", "refused", "again"].map((w) => M.cardFaultSay(w, "the disk is full")),
  M.goneRefusal(M.GONE.PART).short, M.goneRefusal(M.GONE.PART).text,
];
const WANT = [
  "Punch Out was still at work when the page was left",
  "the last Punch Out had stopped part-way",
  "the console could not keep it",
  "the console had not been sent all of it when the page was left",
  "what the console kept of it is not a whole punch",
  "the vessel is now Ben",
  "The big one's hull file has changed",
  "the routing floor is 4.5 m, and it was 4 m",
  "the buffer is 12 m, and it was 10 m",
  "the approach radius is 20 m, and it was 25 m",
  "the leads are 40 m in and 30 m out, and they were 50 m in and 30 m out",
  "the leads are 50 m in and 0 m out, and they were 50 m in and 30 m out",
  "the turns are eased, and they were arcs",
  "the survey speed is 7 kn, and it was 8 kn",
  "the turn speed is 5 kn, and it was 6 kn",
  "the transit speed is 9.5 kn, and it was 10 kn",
  "Land / shore / docks is off, and it was on",
  "Water shallower than floor is off, and it was on",
  "Aids & hazards is off, and it was on",
  "Dredged / restricted is on, and it was off",
  "Shipwrecks is off, and it was on",
  "Shipping channels is off, and it was on",
  "the routing floor is 5 m, and it was 4 m; the buffer is 0 m, and it was 10 m",
  "the vessel is now undefined",
  "The Survey card is back as it was: the pattern, its settings and its Punch Out.",
  "The Survey card is as the other window left it: the pattern, its settings and its Punch Out.",
  "The Survey card's pattern and settings are back as they were.",
  "The Survey card's pattern and settings are as the other window left them.",
  "The Survey card's pattern and settings are back as they were. Its Punch Out is not: the last Punch Out had stopped part-way. Punch Out again.",
  "",
  "The Survey card's pattern is gone from the other window, and from this one with it.",
  "The Survey card stays as it is: it was worked in this window. The pattern the console kept is replaced by this one.",
  "⚠ The Survey card's pattern was not brought back: it was drawn in another survey area than the one on the card now. It is left on the console until a pattern is drawn here, and that is kept in its place.",
  "⚠ The Survey card could not be brought back: the disk is full. It is left as it is on the console until a pattern is drawn here, and that is kept in its place.",
  "⚠ The Survey card is not kept on the console: the disk is full. What is on it stands on this page alone, and is sent again.",
  "⚠ The Survey card is not kept on the console: the disk is full. What is on it stands on this page alone, and is sent again when it changes.",
  "The Survey card is kept on the console again.",
  "its punch did not come back when the page was loaded again",
  "ADD TO PLAN REFUSED — this pattern had been punched, and its punch did not come back when the page was loaded again: the last Punch Out had stopped part-way. Adding now would commit the pattern UN-punched - its lines as drawn, through anything in the way, with no turns between them. Punch Out again.",
];
check("5. THE WORDS, one exact list: why a punch is not kept or does not come back, the note as the card is read, and what is "
      + "said when it cannot be", () => J(WORDS) === J(WANT), () => WORDS.map((x, i) => (x !== WANT[i] ? i + ": " + x : "")).filter(Boolean).join(" | ") || WANT.length + " as listed");

// ── the page ──────────────────────────────────────────────────────────────────────────────────────────────────────────
console.log("\nThe page, loaded again:");
/** A console that keeps the card as asv_console.py does (tests/card_store.py holds that side). */
function consoleOf() {
  const C = { card: null, punch: null, counts: {}, posts: [], texts: 0, asked: 0, gets: 0, copies: 0, beacons: 0, fail: "", hold: null, punchError: null };
  const answer = (status, body) => ({ ok: status === 200, status, json: async () => reversed(clone(body)) });
  C.take = (b) => {
    C.posts.push(b);
    if (b.punch) { C.texts++; C.punch = clone(b.punch); }
    if (b.by in C.counts && b.n <= C.counts[b.by]) return answer(200, { ok: true, kept: false });
    C.card = clone(b.card); C.counts[b.by] = b.n;
    if (b.card === null) C.punch = null;
    return answer(200, { ok: true, kept: true });
  };
  C.fetch = async (url, opt) => {
    if (url !== "/api/card") throw new Error("unexpected fetch " + url);
    const post = !!(opt && opt.method), body = post ? JSON.parse(opt.body) : null, hold = C.hold;
    C.asked++;
    if (!post) { C.gets++; if (!opt || opt.cache !== "no-store") C.copies++; }      // (what the browser may answer by itself)
    if (hold) await hold;
    if (C.fail === "down") throw new Error("down");
    if (C.fail) return answer(+C.fail.slice(0, 3), { error: C.fail.slice(4) });
    if (post) return C.take(body);
    const want = C.card && C.card.punch ? C.card.punch.id : null;
    return answer(200, { card: C.card, punch: want && C.punch && C.punch.id === want && !C.punchError ? C.punch : null, ...(want && C.punchError ? { punch_error: C.punchError } : {}) });
  };
  return C;
}

const BLOCK = H.slice(H.indexOf("// ── THE SURVEY CARD THROUGH A RELOAD"), H.indexOf("\nfunction boundHandleAt("));
const PAGE_FNS = ["resetPattern", "activeStruck", "strikesBackHold", "strikesSettle", "strikeKeyOwn", "strikeSelectedRun", "patStrikeKey", "patPlaceKey", "patNoChartHere", "areaPatKey",
                  "boundaryActive", "depthRange", "leadMetres", "leadInM", "leadOutM", "showSurveyWindow", "showPlanBNote", "surveyById", "modelLevelM", "waterUnread", "levelBeforeRead",
                  "applyWaterOffset", "cutWaits", "punchRefusal"].map(grab);
const PAGE_DECLS = ["^const TIDE_REBUILD_M = [^;]*;", "^const WATER_WINDOW_MAX_H = [^;]*;", "^const LEAD_MAX_M = [^;]*;"].map(decl);
// what is the page's own to hold, and what each holds on a new page
const LETS = { pat: { A: null, B: null, C: null, align: 0 }, patDrag: null, patClip: null, patLead: [], patTrim: [], patUnsafe: [], patRed: [], patJoined: false, patFunnel: null, patDropped: null, patGone: null,
  patLevelFrom: null, patNoChart: null, patNoChartKey: null, punchOwnSaid: null, patRoutes: [], patTransits: [], turnSlowAt: {}, patStruck: [], patStruckKey: null, patStruckOwn: null, patSel: null, patRepunchT: null,
  punchInFlight: null, punchBusy: false, patClipMemo: null, patReverse: false, patStartT: null, patDurH: null, tideStrip: null, tideStripBusy: null, patDefer: null, patDeferTime: null, patDeferMemo: null, patOnly: null,
  patOutlineM: null, patPlanBName: "", patOutlineLowM: null, patOnlySig: null, patPlanBSay: "", editingSv: null, cardSv: null, areaSeed: null, spFit: null, depthSp: null, depthSpSeq: 0, dirFind: null, punchLevel: null,
  punchFlown: null, clr: { gen: 0, phase: "idle" }, punchAllBusy: false, tilePlanRun: null, boundary: [], boundaryHoles: [], boundaryClosed: false, surveyBounded: false, missionLoaded: true, supHolder: null };
// ... that a reload has to bring back (patStruck is asked as activeStruck; depthSp and dirFind without what is the page's)
const BACK = ["pat", "patClip", "patLead", "patTrim", "patUnsafe", "patRed", "patJoined", "patFunnel", "patDropped", "patNoChart", "patNoChartKey", "punchOwnSaid", "patRoutes", "patTransits", "turnSlowAt", "patReverse",
  "patStartT", "patDurH", "patDefer", "patDeferTime", "patOnly", "patOutlineM", "patPlanBName", "patOutlineLowM", "patOnlySig", "patPlanBSay", "editingSv", "cardSv", "areaSeed", "spFit", "punchLevel", "punchFlown"];
const FIELDS = ["#sp_align", "#sp_maxdepth", "#sp_start", "#sp_dur"], TEXTS = ["#sp_hint", "#v_surveydur", "#v_approach", "#sp_planb_note"];
const HULL = { id: "drix08", name: "The big one", hull: { draft_m: 2, loa_m: 7.71 }, speeds: [4, 6, 8] };
let pages = 0;
/** A page on console `con`: `o` sets what it holds. A new page's plan is `mission`, and its vessel, chart and water are the
 *  same as every other page's unless `o` says so. */
function page(con, o) {
  o = o || {};
  const id = o.id || "page-" + (++pages);
  const w = { clock: 1e6, notes: [], logs: [], calls: [], els: {}, throwAt: "", errors: [], leave: [], capped: false };
  const el = (sel) => w.els[sel] || (w.els[sel] = { value: sel === "#sp_align" ? "0" : "", checked: false, textContent: "", style: { display: "" }, disabled: false });
  const world = {
    w, M, con, CLIENT_ID: id, UIROLE: "main", SUPERVISES: o.SUPERVISES !== false,
    V: o.V || { VESSEL: clone(HULL), SPEED_KN: { low: 4, survey: 8, high: 10, turn: 6 }, NOGO_MIN_DEPTH_M: 4, OPER_MIN_DEPTH_M: 0 },
    mission: Object.assign({ surveys: [{ id: "s1", no: 1, punched: true }], approach_radius_m: 25, lead_in: 50, lead_out: 30, turn_ease: "arc", speeds: { survey: "survey", turn: "turn", transit: "high" } }, o.mission || {}),
    nogo: Object.assign({ enf: clone(STAND.enf), buffer: 10, features: [1, 2, 3], builtOffset: 0.4, band: "coastal" }, o.nogo || {}),
    sea: { waterOffset: o.level !== undefined ? o.level : 0.4 }, chartInk: o.chartInk || { key: "ink|1", lines: [], areas: [] },
    $: el, fetch: (u, x) => con.fetch(u, x), Date: { now: () => w.clock },
    navigator: { sendBeacon: (u, b) => { con.beacons++; if (u !== "/api/card" || b.type !== "application/json") throw new Error("not the card's beacon"); con.take(JSON.parse(b.text)); return true; } },
    Blob: class { constructor(parts, opt) { this.text = parts.join(""); this.type = opt.type; } },
    addEventListener: (kind, f) => { if (kind === "pagehide") w.leave.push(f); }, console: { error: (e) => w.errors.push(e) },
    flashNote: (t) => w.notes.push(t), logClient: (kind, d) => w.logs.push([kind, clone(d)]),
    // (the page's readout writes the hint, and a pattern cut short says so there)
    updatePatReadout: () => { w.calls.push("readout"); el("#sp_hint").textContent = w.capped ? "CUT SHORT" : "Drag A / B / C to reshape."; if (w.throwAt === "readout") { w.throwAt = ""; throw new Error("the readout fell over"); } },
    currentPattern: () => ({ capped: w.capped, spacing: 40 }), minTurnRadiusM: () => 28, slowestSelectableKey: () => "low", spdTxt: (k) => k, SKEW_LIMIT_DEG: 30, render: () => w.calls.push("render"), pathRender: () => w.calls.push("pathRender"),
    tideStripRefresh: () => { w.calls.push("strip"); p.set({ tideStripBusy: {} }); }, depthSpacingAsk: (why) => w.calls.push("depth " + why), dirShortestAsk: (why) => w.calls.push("dir " + why),
    endClearing: () => {}, releasePunchHold: () => {}, punchOwnDrop: () => {}, rebuildNogo: () => { w.calls.push("rebuild"); },
    effectiveWaterOffset: (wl) => (wl && wl.ok && wl.offset_m != null ? wl.offset_m : 0), localInputOf: (t) => (t ? "T" + t : ""), fmtLevel: (m) => m + " m",
    roleSpeed: (role) => world.mission.speeds[role], nogoDR: () => ({ min: Math.max(world.V.NOGO_MIN_DEPTH_M, world.V.OPER_MIN_DEPTH_M), max: 0 }),
    patCoverMid: () => ({ lat: 41.1105, lon: -70.9 }), patIdentSeg: (k) => RUNS[k], distTo: (a, b) => Math.hypot(a.lat - b.lat, a.lon - b.lon) * 111320,
    dropStruckFromPunch: () => {}, scheduleRepunch: () => { w.calls.push("repunch"); }, kindsSummary: () => "wrecks", emptyPunchRefusal: () => ({ short: "nothing left" }),
  };
  const init = Object.assign(clone(LETS), o.lets || {});
  const src = '"use strict";\n'
    + "const { PUNCH_MAX_CHARS, GONE, canonical, digestText, digestRings, standChange, packCard, unpackCard, cardKey, packPunch, unpackPunch, cardBackSay, cardFaultSay, goneRefusal } = M;\n"
    + Object.keys(LETS).map((k) => "let " + k + " = init." + k + ";").join("\n") + "\nlet __in;\n" + PAGE_DECLS.join("\n") + "\n" + PAGE_FNS.join("\n") + "\n" + BLOCK
    + "\ncardOpen = " + (o.closed ? "false" : "true") + ";"
    + "\nreturn { ev: (s) => eval(s), set: (o) => { for (const k in o) { __in = o[k]; eval(k + ' = __in'); } } };";
  const names = Object.keys(world);
  const api = new Function("init", ...names, src)(init, ...names.map((n) => world[n]));
  const p = { id, w, el, ev: api.ev, set: api.set, V: world.V, mission: world.mission, nogo: world.nogo, sea: world.sea, chartInk: world.chartInk };
  if (!o.away) api.set({ supHolder: id });
  p.look = async (n) => { for (let i = 0; i < (n || 1); i++) { w.clock += 500; api.ev("cardTick()"); await settle(); } };
  p.leave = () => w.leave.forEach((f) => f());
  return p;
}
const AREA = { boundary: ring, boundaryHoles: [], boundaryClosed: true, surveyBounded: true };
/** The first page's work: a pattern drawn in the area on the card, every setting on it, and its punch. */
function work(p, more) {
  p.set({ pat: clone(P0), patStartT: 1800000000, patDurH: 6.5, patReverse: true, patOnly: [2, 5, 6], patOutlineM: 1.25, patOutlineLowM: -0.1, patPlanBName: "S1 Plan B", patPlanBSay: "Two lines wait.", patOnlySig: 77123,
          editingSv: "s1", cardSv: "s1", spFit: { from: 20, to: 45.5 }, depthSp: { ...CARD.depth }, tideStrip: { r: {} } });
  p.ev("dirFind = { state: 'found', of: pat, done: 4, total: 4, best: { bearingDeg: 31, pathM: 9100, coverShare: 0.98 }, was: null }");
  p.ev("areaSeed = areaPatKey(); punchOwnSaid = { key: patPlaceKey(), text: 'read in 3 boxes' }");
  p.el("#sp_align").value = "1"; p.el("#sp_maxdepth").value = "60"; p.el("#sp_reverse").checked = true; p.ev("showSurveyWindow(); showPlanBNote()");
  p.ev("patStruck = [{ lat: 41.11, lon: -70.88, lenM: 812.5 }]; patStruckKey = patStrikeKey()");
  punched(p, more);
}
/** Punch Out's own writes, a finished punch: `more` changes what it left. */
function punched(p, more) {
  const u = Object.assign({}, PUNCH, more || {});
  p.set({ patClip: clone(u.clip), patLead: clone(u.lead), patTrim: clone(u.trim), patTransits: clone(u.transits), patRoutes: clone(u.routes), patRed: clone(u.red), patUnsafe: clone(u.red.map((r) => [r.a, r.b])), turnSlowAt: clone(u.slowAt),
          patFunnel: clone(u.funnel), patDefer: u.defer && { ...clone({ ...u.defer, out: 0 }), out: new Set(u.defer.out) }, patDeferTime: u.deferTime && { key: u.deferTime.key, lines: new Set(u.deferTime.lines) },
          punchLevel: clone(u.level), punchFlown: clone(u.flown), patJoined: true, patDropped: null });
  p.el("#sp_hint").textContent = u.hint; p.el("#v_surveydur").textContent = u.durText; p.el("#v_approach").textContent = u.apprText;
}
/** What a page has on its card, name by name. */
function holds(p) {
  const h = {};
  for (const k of BACK) h[k] = flat(p.ev(k));
  if (h.patFunnel && h.patFunnel.cut) h.patFunnel.cut = { ...h.patFunnel.cut, held: false };
  if (h.patDefer) delete h.patDefer.of;
  h.patRed = h.patRed.map((r) => ({ run: r.run, turn: r.turn, why: r.why, by: r.by, a: r.a, b: r.b, upload: typeof r.upload === "boolean" ? r.upload : null }));
  h.struck = p.ev("activeStruck()");
  h.depthSp = p.ev("depthSp && { ...depthSp, seq: 0 }"); h.dirFind = p.ev("dirFind && dirFind.of === pat ? { state: dirFind.state, best: dirFind.best, was: dirFind.was } : null");
  for (const f of FIELDS) h[f] = p.el(f).value;
  for (const f of TEXTS) h[f] = p.el(f).textContent;
  h["#sp_reverse"] = p.el("#sp_reverse").checked;
  return h;
}
const differs = (a, b) => Object.keys({ ...a, ...b }).filter((k) => !same(a[k], b[k]));
const saying = (a, b) => differs(a, b).map((k) => k + ": " + show(b[k]).slice(0, 160) + " for " + show(a[k]).slice(0, 160)).join(" | ");

await part("6", async () => { // 6. a reload
  const con = consoleOf(), one = page(con, { lets: AREA });
  await one.look(2);
  work(one);
  await one.look(2);
  const had = holds(one), sent = con.posts.length;
  const two = page(con, { lets: clone(AREA) });
  await two.look();
  const has = holds(two);
  check("6. THE PAGE LOADED AGAIN HAS WHAT THE ONE THAT WAS LEFT HAD: the corners, every setting on the card, the runs struck off, "
        + "the punch whole, and what the card said of it", () => con.card && con.punch && !differs(had, has).length, () => saying(had, has) || Object.keys(had).length + " of them the same");
  check("6b. ... it is said, in the note and in the record, and the chart and the card are drawn",
        () => J(two.w.notes) === J([WANT[24]]) && J(two.w.logs) === J([["card_back", { pattern: true, punched: true, other: false, kept: "the console's", runs: 5, gone: null }]])
           && ["readout", "pathRender", "render"].every((c) => two.w.calls.includes(c)), () => J(two.w.notes) + " " + J(two.w.logs) + " " + J(two.w.calls));
  check("6c. ... the tide strip that was up is read again, and what was not being read or searched for is not",
        () => two.w.calls.includes("strip") && !two.w.calls.some((c) => /^(depth|dir) /.test(c)), () => two.w.calls.join(", "));
  await two.look(6);
  check("6d. ... AND NOTHING OF IT IS SENT AGAIN: a card that came back is the card the console holds, its punch the same punch",
        () => sent === 1 && con.posts.length === 1 && con.gets === 2 && same(two.ev("cardNow()"), one.ev("cardNow()")), () => con.posts.length + " sent, " + con.gets + " read");
  check("6d2. ... and it is the console's own answer each time, never a copy the browser has", () => con.gets === 2 && con.copies === 0);
  check("6e. ... and Add to plan takes the punch as it would have", () => same(two.ev("punchRefusal()"), one.ev("punchRefusal()")) && two.ev("patGone") === null);
  // a third page from the second's: nothing is lost by coming back twice
  const three = page(con, { lets: clone(AREA) });
  await three.look(3);
  check("6f. ... and a second reload brings back the same", () => !differs(had, holds(three)).length && con.posts.length === 1, () => saying(had, holds(three)));
  three.el("#sp_maxdepth").value = "55"; await three.look(2);
  check("6f2. ... a setting changed after it is sent without the punch: the console has that one", () => con.posts.length === 2 && con.texts === 1 && con.card.maxDepth === 55 && !!con.punch && con.card.punch.id === con.punch.id, () => con.posts.length + " sent, " + con.texts + " with a punch");
});
await part("6g", async () => { // 6g-6j. cards of other kinds
  const con = consoleOf(), one = page(con);
  await one.look(2);
  one.set({ pat: { A: P0.A, B: P0.B, C: null, align: 2 }, depthSp: { state: "reading", seq: 3 } });
  one.el("#sp_align").value = "2"; one.ev("patNoChart = 'no chart there'; patNoChartKey = patPlaceKey(); patDropped = 'the water fell'");
  await one.look(2);
  const had = holds(one), two = page(con);
  await two.look();
  check("6g. A PATTERN WITH TWO CORNERS AND NO PUNCH comes back too, with why it has none; a depth read that was going is asked again, and is "
        + "not said to be going",
        () => differs(had, holds(two)).sort().join() === "#sp_hint,depthSp" && two.ev("depthSp") === null && two.w.calls.includes("depth reload") && !two.w.calls.includes("strip")
           && two.ev("patDropped") === "the water fell" && two.ev("patNoChartHere()") === "no chart there" && J(two.w.notes) === J([WANT[26]]), () => saying(had, holds(two)) + " " + two.w.calls.join(","));
  one.set({ depthSp: null }); one.ev("dirFind = { state: 'searching', of: pat, done: 1, total: 9 }"); await one.look(2);
  const three = page(con); await three.look();
  check("6h. ... as is a direction search that was going", () => three.w.calls.includes("dir reload") && three.ev("dirFind") === null, () => three.w.calls.join(","));
  one.ev("resetPattern()"); one.set({ pat: { A: null, B: null, C: null, align: 2 } }); one.el("#sp_maxdepth").value = "25"; await one.look(2);
  const four = page(con); four.w.capped = false; await four.look();
  check("6i. ... and settings with no pattern, with nothing said: they are on the card to be read, and no banner is taken down for them",
        () => con.card.pat === null && four.el("#sp_maxdepth").value === "25" && four.el("#sp_align").value === "2" && four.ev("pat.align") === 2 && !four.w.notes.length && four.ev("depthSpSeq") === 1,
        () => J(con.card) + " " + J(four.w.notes));
  one.el("#sp_maxdepth").value = ""; one.set({ pat: { A: P0.A, B: null, C: null, align: 0 } }); await one.look(2);
  const five = page(con); await five.look(3);
  check("6j. ... and a card with one corner down, or none, is no card: the console is told there is none, and a new page starts as new",
        () => con.card === null && con.punch === null && !differs(holds(page(consoleOf())), { ...holds(five), "#sp_hint": "" }).length && !five.w.notes.length && !five.w.logs.length, () => J(con.card) + saying(holds(page(consoleOf())), holds(five)));
});
await part("6k", async () => { // 6k. a survey since deleted; a pattern cut short; a plan with a longer duration than is read
  const con = consoleOf(), one = page(con, { lets: AREA });
  await one.look(2); work(one); await one.look(2);
  con.card.durH = 400;
  const two = page(con, { lets: clone(AREA), mission: { surveys: [] } }); two.w.capped = true; await two.look();
  check("6k. THE EDIT OF A SURVEY THAT HAS LEFT THE PLAN comes back as a new pattern; a pattern cut short says that before what its punch "
        + "said; and a duration past what is read ahead is the longest that is",
        () => two.ev("editingSv") === null && two.ev("cardSv") === null && !!two.ev("patClip") && two.el("#sp_hint").textContent === "CUT SHORT" && two.el("#v_surveydur").textContent === "1 h 12 min" && two.ev("patDurH") === 24,
        () => [two.ev("editingSv"), two.el("#sp_hint").textContent, two.ev("patDurH")].join(" "));
});

await part("6l", async () => { // 6l-6m. what the page holds of another drawing; a tide strip on its way
  const con = consoleOf(), one = page(con, { lets: AREA });
  await one.look(2); work(one);
  one.set({ areaSeed: "as another was laid", tideStrip: null, tideStripBusy: {} }); one.ev("punchOwnSaid = { key: 'where another lay', text: 'read in 3 boxes' }; dirFind = { ...dirFind, of: {} }");
  await one.look(2);
  const two = page(con, { lets: clone(AREA) }); await two.look();
  check("6l. WHAT THE PAGE HOLDS OF ANOTHER DRAWING is not this one's: a search for its direction, a chart read in boxes for it, and that it stood "
        + "as its area laid it", () => !!two.ev("patClip") && two.ev("dirFind") === null && two.ev("punchOwnSaid") === null && two.ev("areaSeed") === null, () => J([two.ev("dirFind"), two.ev("punchOwnSaid"), two.ev("areaSeed")]));
  check("6m. ... and a tide strip still being read as the page was left is read", () => two.w.calls.includes("strip"));
});

console.log("\nWhen it is sent:");
await part("7", async () => {
  const con = consoleOf(), p = page(con);
  await p.look();
  p.set({ pat: clone(P0) });
  for (let i = 0; i < 4; i++) { p.ev("pat.B = { lat: " + (41.12 + i / 1000) + ", lon: -70.87 }"); await p.look(); }
  const moving = con.posts.length;
  await p.look();
  const stood = con.posts.length;
  await p.look(5);
  check("7. A CORNER BEING DRAGGED IS NOT SENT; one that stands is, half a second after, once", () => moving === 0 && stood === 1 && con.posts.length === 1 && con.card.pat.B.lat === 41.123, () => [moving, stood, con.posts.length].join(" "));
  punched(p);
  await p.look(2);
  const first = con.posts[1];
  p.el("#sp_maxdepth").value = "30"; await p.look(2);
  p.set({ patReverse: true }); await p.look(2);
  check("7b. THE PUNCH GOES ONCE: with the first card that names it, and not again as the settings beside it change",
        () => con.posts.length === 4 && !!first.punch && first.punch.id === first.card.punch.id && con.texts === 1 && con.posts.slice(2).every((b) => !("punch" in b) && b.card.punch.id === first.punch.id), () => con.posts.map((b) => (b.punch ? "punch" : "card")).join(","));
  const before = first.punch.id;
  const changed = [];
  const again = async (what, f) => { const n = con.texts; f(); await p.look(2); if (con.texts !== n + 1 || con.card.punch.id === before) changed.push(what); };
  await again("a run struck off", () => p.ev("patClip = patClip.slice()")); await again("Upload's verdict", () => p.ev("patRed = patRed.map(r => ({...r, upload: true}))"));
  await again("a level read", () => p.ev("punchLevel = {...punchLevel}")); await again("the window's lines", () => p.ev("patDefer = {...patDefer}")); await again("the time lines", () => p.ev("patDeferTime = {...patDeferTime}"));
  await again("the funnel", () => p.ev("patFunnel = {...patFunnel}")); await again("the flight", () => p.ev("punchFlown = {...punchFlown}"));
  check("7c. ... AND AGAIN WHEN IT IS ANOTHER PUNCH: other runs, another verdict of Upload's, another level, window or flight", () => !changed.length, () => changed.join(", ") || con.texts + " texts");
  check("7d. every save is counted, by this page's own id", () => con.posts.every((b, i) => b.n === i + 1 && b.by === p.id) && Object.keys(con.posts[0]).sort().join() === "by,card,n", () => con.posts.map((b) => b.n).join());
});
await part("7e", async () => {
  const con = consoleOf(), p = page(con), told = [];
  let depth = 40;
  await p.look(); p.set({ pat: clone(P0) }); await p.look(2);
  // while `on` stands a setting is changed and nothing is asked of the console; once `off` does it is sent, after `reads` reads
  const hush = async (what, on, off, reads) => {
    const asked = con.asked, gets = con.gets;
    p.set(on); p.el("#sp_maxdepth").value = String(++depth); await p.look(4);
    if (con.asked !== asked) told.push(what + ": asked meanwhile");
    p.set(off); await p.look(4);
    if (!con.card || con.card.maxDepth !== depth) told.push(what + ": not sent after it");
    if (con.gets - gets !== reads) told.push(what + ": read " + (con.gets - gets) + " times");
  };
  await hush("another window in charge", { supHolder: "other" }, { supHolder: p.id }, 1); await hush("nobody in charge", { supHolder: null }, { supHolder: p.id }, 0);
  await hush("Punch all", { punchAllBusy: true }, { punchAllBusy: false }, 0); await hush("Plan all tiles", { tilePlanRun: { n: 1 } }, { tilePlanRun: null }, 0);
  await hush("a plan not read", { missionLoaded: false }, { missionLoaded: true }, 0);
  check("7e. NOTHING IS ASKED OF THE CONSOLE while another window is in charge or none is, while Punch all or Plan all tiles works on the card, or "
        + "before the plan is read; what changed meanwhile goes after it, once read again where another window was in charge", () => !told.length, () => told.join(", ") || "none asked");
  p.set({ supHolder: "other" }); await p.look(); p.set({ supHolder: null }); const g0 = con.gets; await p.look(4); const g1 = con.gets; p.set({ supHolder: p.id }); await p.look(4);
  check("7e2. ... and that read waits until this window is in charge: not while nobody is", () => g1 === g0 && con.gets === g0 + 1, () => [g0, g1, con.gets].join(" "));
  let go = null; con.hold = new Promise((r) => { go = r; }); const a0 = con.asked;
  p.el("#sp_maxdepth").value = "90"; await p.look(2); p.el("#sp_maxdepth").value = "91"; await p.look(4); const out = con.asked - a0; con.hold = null; go(); await settle(); await p.look(3);
  check("7e3. ONE AT A TIME: with a save still out the next waits for its answer, and then goes", () => out === 1 && con.asked === a0 + 2 && con.card.maxDepth === 91, () => out + " out, " + (con.asked - a0) + " in all");
  const con2 = consoleOf(), viewer = page(con2, { SUPERVISES: false }), novessel = page(con2, { V: { VESSEL: null, SPEED_KN: {} } }), early = page(con2, { closed: true });
  for (const q of [viewer, novessel, early]) { q.set({ pat: clone(P0) }); await q.look(4); q.leave(); }
  check("7f. ... and the read-only port, the controls window, a page whose vessel is not known and one still reading its plan neither read it nor "
        + "send it", () => con2.gets === 0 && con2.posts.length === 0, () => con2.gets + " " + con2.posts.length);
});

console.log("\nA punch that does not come back:");
/** A page opened on it after, once it has read the card. */
const reload = async (con, o) => { const q = page(con, Object.assign({ lets: clone(AREA) }, o || {})); await q.look(); return q; };
/** A console holding what one page worked and punched, and that page. */
const worked = async (more) => { const con = consoleOf(), p = page(con, { lets: clone(AREA) }); await p.look(); work(p, more); await p.look(2); return { con, p }; };
await part("8", async () => {
  const { con } = await worked();
  const kept = clone(con.card), text = clone(con.punch);
  const q = await reload(con, { nogo: { buffer: 15 } }), said = "the buffer is 15 m, and it was 10 m";
  check("8. CUT BY SOMETHING THAT IS NOT THE SAME NOW: the pattern comes back and the punch does not, and the note and Add to plan say why",
        () => same(q.ev("pat"), P0) && q.ev("patClip") === null && q.ev("patFunnel") === null && q.ev("patDropped") === said && q.w.notes[0].endsWith(said + ". Punch Out again.")
           && same(q.ev("punchRefusal()"), M.goneRefusal(said)) && q.w.logs[0][1].gone === said && q.w.logs[0][1].runs === null, () => q.w.notes[0]);
  await q.look(2);
  const r = await reload(con);
  check("8b. ... and it stays gone, for the same reason, through another reload", () => con.card.gone === said && con.card.punch === null && con.card.dropped === null && r.ev("patClip") === null && same(r.ev("punchRefusal()"), M.goneRefusal(said)), () => J(con.card.gone));
  punched(q); await q.look(2);
  check("8c. ... until Punch Out makes another", () => con.card.gone === null && !!con.card.punch && q.ev("punchRefusal()").short === "1 reversal(s) with no flyable turn (red)", () => q.ev("punchRefusal()").short);
  const why = async (f) => { con.card = clone(kept); con.punch = clone(text); con.punchError = null; f(); const x = await reload(con); return x.ev("patClip") ? "back" : x.ev("patDropped"); };
  const got = [await why(() => {}), await why(() => { con.punch = null; }), await why(() => { con.punch.id = "another"; }), await why(() => { con.punchError = "the file is not JSON"; }), await why(() => { con.punch.text = con.punch.text.replace('"v":1', '"v":9'); })];
  check("8d. A PUNCH THE CONSOLE WAS NOT SENT, holds another in place of, cannot read, or kept in pieces does not come back, and which it was is said",
        () => J(got) === J(["back", M.GONE.UNSENT, M.GONE.UNSENT, M.GONE.DAMAGED, M.GONE.DAMAGED]), () => got.join(" | "));
});
await part("8e", async () => {
  const states = [];
  const at8 = async (f, g) => { const { con, p } = await worked(); f(p); await p.look(3); const said = con.card.gone, q = await reload(con); states.push([said, q.ev("patClip") === null, q.ev("patDropped")]); if (g) await g(p, con); };
  let end = null; const going = new Promise((r) => { end = r; });
  await at8((p) => p.set({ punchBusy: true })); await at8((p) => p.set({ patRepunchT: 7 })); await at8((p) => p.set({ clr: { gen: 1, phase: "running" } })); await at8((p) => p.set({ clr: { gen: 1, phase: "checking" } })); await at8((p) => p.set({ clr: { gen: 1, phase: "punching" } }));
  let after = null;
  await at8((p) => p.set({ punchInFlight: going }), async (p, con) => { end(); await settle(); await p.look(3); after = con.card; });
  const part = []; { const { con, p } = await worked(); p.set({ patJoined: false }); await p.look(3); part.push(con.card.gone); }
  check("8e. A PUNCH STILL AT WORK AS THE PAGE IS LEFT - its joins, a strike's own that is due, a clearing's, or one that has yet to put its red joins to "
        + "Upload's router - is not kept as a punch, and the new page says it was at work; so is one that stopped part-way, as that",
        () => states.length === 6 && states.every((s) => s[0] === M.GONE.RUNNING && s[1] && s[2] === M.GONE.RUNNING) && J(part) === J([M.GONE.PART]), () => J(states.map((s) => s[0])) + J(part));
  check("8f. ... and once it has ended it is kept", () => after.gone === null && !!after.punch);
  const { con: c2, p: p2 } = await worked(); let endOld = null, endNew = null;
  p2.set({ punchInFlight: new Promise((r) => { endOld = r; }) }); await p2.look(2); p2.set({ punchInFlight: new Promise((r) => { endNew = r; }) }); await p2.look(2);
  endOld(); await settle(); p2.set({ patReverse: false }); await p2.look(2); const first = c2.card.gone; endNew(); await settle(); await p2.look(2);
  check("8f2. ... and the end of the punch before it is not its end", () => first === M.GONE.RUNNING && c2.card.gone === null && !!c2.card.punch, () => J([first, c2.card.gone]));
  const { con, p } = await worked();
  const fell = Promise.reject(new Error("the punch fell over")); fell.catch(() => {});
  p.set({ clr: { gen: 1, phase: "done" }, punchInFlight: fell }); await settle(); p.ev("patClip = patClip.slice()"); await p.look(3);
  check("8g. ... a clearing that is over, and a punch whose promise failed, hold nothing back", () => con.card.gone === null && con.texts === 2, () => J(con.card.gone));
});
await part("8h", async () => {
  const con = consoleOf(), p = page(con, { lets: clone(AREA) }), bigText = "x".repeat(M.PUNCH_MAX_CHARS + 1);
  await p.look(); work(p, { hint: bigText }); await p.look(4);
  const n = con.posts.length, q = await reload(con);
  check("8h. A PUNCH LONGER THAN THE CONSOLE TAKES is not sent: the pattern is kept without it, and the new page says it could not be kept",
        () => con.texts === 0 && n === 1 && con.card.gone === M.GONE.UNKEPT && !!con.card.pat && q.ev("patDropped") === M.GONE.UNKEPT, () => n + " " + J(con.card && con.card.gone));
});

await part("8i", async () => {
  const { con } = await worked(), V2 = (o) => { const v = { VESSEL: clone(HULL), SPEED_KN: { low: 4, survey: 8, high: 10, turn: 6 }, NOGO_MIN_DEPTH_M: 4, OPER_MIN_DEPTH_M: 0 }; o(v); return { V: v }; };
  const hers = [["another vessel", V2((v) => { v.VESSEL.id = "ben"; v.VESSEL.name = "Ben"; }), "the vessel is now Ben"], ["another hull file", V2((v) => { v.VESSEL.hull.draft_m = 2.1; }), "The big one's hull file has changed"],
    ["her floor", V2((v) => { v.NOGO_MIN_DEPTH_M = 5; }), "the routing floor is 5 m, and it was 4 m"], ["his Min depth", V2((v) => { v.OPER_MIN_DEPTH_M = 6; }), "the routing floor is 6 m, and it was 4 m"],
    ["the buffer", { nogo: { buffer: 0 } }, "the buffer is 0 m, and it was 10 m"], ["the radius", { mission: { approach_radius_m: 20 } }, "the approach radius is 20 m, and it was 25 m"],
    ["the lead in", { mission: { lead_in: 40 } }, "the leads are 40 m in and 30 m out, and they were 50 m in and 30 m out"], ["the lead out", { mission: { lead_out: 0 } }, "the leads are 50 m in and 0 m out, and they were 50 m in and 30 m out"],
    ["the turns", { mission: { turn_ease: "eased" } }, "the turns are eased, and they were arcs"], ["what survey is", V2((v) => { v.SPEED_KN.survey = 7; }), "the survey speed is 7 kn, and it was 8 kn"],
    ["the turn speed", { mission: { speeds: { survey: "survey", turn: "low", transit: "high" } } }, "the turn speed is 4 kn, and it was 6 kn"], ["the transit speed", { mission: { speeds: { survey: "survey", turn: "turn", transit: "survey" } } }, "the transit speed is 8 kn, and it was 10 kn"],
    ["a switch", { nogo: { enf: { ...STAND.enf, wreck: false } } }, "Shipwrecks is off, and it was on"]];
  const off = [];
  for (const [what, o, say] of hers) { const card0 = clone(con.card), q = await reload(con, o); if (q.ev("patClip") !== null || q.ev("patDropped") !== say || !q.ev("pat.A")) off.push(what + ": " + q.ev("patDropped")); con.card = card0; }
  check("8i. EVERYTHING ON THE PAGE THAT A PUNCH IS CUT BY is asked: her, her hull file, the floor (hers or the plan's), the buffer, the radius, the leads, the "
        + "turns, the three speeds and the switches", () => !off.length, () => off.join(" | ") || hers.length + " of them");
  const { con: c2, p: p2 } = await worked(), refit = { ...clone(HULL), hull: { draft_m: 2.4, loa_m: 7.71 } };
  p2.V.VESSEL = refit; punched(p2); await p2.look(2); const q2 = await reload(c2, V2((v) => { v.VESSEL = clone(refit); }));
  check("8i2. ... as she was when it was cut: a punch made on this page after her file was read again is that file's", () => !!q2.ev("patClip") && q2.ev("patDropped") === null, () => String(q2.ev("patDropped")));
});

console.log("\nA pattern drawn in another area:");
await part("9", async () => {
  const { con } = await worked();
  const kept = J(con.card), other = { ...clone(AREA), boundary: nudged(1, "lat") };
  const q = await reload(con, { lets: other });
  await q.look(3);
  check("9. IT IS NOT PUT IN THIS ONE: nothing of it goes on the card, it is said, and what the console holds is left alone",
        () => q.ev("pat.A") === null && q.ev("patClip") === null && q.el("#sp_maxdepth").value === "" && J(q.w.notes) === J([WANT[32]]) && J(con.card) === kept && con.posts.length === 1 && q.w.logs[0][1].kept === "neither: another area", () => J(q.w.notes));
  q.el("#sp_maxdepth").value = "12"; await q.look(3); q.leave();
  const still = J(con.card) === kept;
  q.set({ pat: { ...clone(P0), A: { lat: 41.2, lon: -70.6 } } }); await q.look(2);
  check("9b. ... a setting changed does not write over it, by a save or as the page is left; a pattern drawn here does", () => still && con.card.pat.A.lat === 41.2 && con.card.maxDepth === 12, () => still + " " + J(con.card.pat.A));
});
await part("9c", async () => {
  const { con } = await worked();
  const cases = [["the box of three clicks", { ...clone(AREA), surveyBounded: false }], ["an area still open", { ...clone(AREA), boundaryClosed: false }], ["an area with a hole", { ...clone(AREA), boundaryHoles: [nudged(0, "lat").slice(0, 3)] }], ["no area", {}]];
  const on = []; for (const [name, lets] of cases) { const q = await reload(con, { lets }); if (q.ev("pat.A")) on.push(name); }
  const c2 = consoleOf(), p2 = page(c2, { lets: { ...clone(AREA), surveyBounded: false } }); await p2.look(); p2.set({ pat: clone(P0) }); await p2.look(2);
  const q2 = await reload(c2, { lets: {} }), q3 = await reload(c2);
  check("9c. ... AN AREA IS ITS RINGS, IN FORCE: a hole more, the area still open, or none in force is another. A box of three clicks goes back wherever no "
        + "area is in force, and not into one", () => !on.length && same(q2.ev("pat"), P0) && q3.ev("pat.A") === null, () => on.join(", ") || "none put back");
});
await part("9d", async () => {
  const con = consoleOf(), p = page(con, { lets: clone(AREA) }); await p.look(); p.el("#sp_maxdepth").value = "33"; await p.look(2);
  const q = await reload(con, { lets: {} });
  check("9d. ... and settings kept with no pattern go on the card whatever area is on it", () => q.el("#sp_maxdepth").value === "33" && !q.w.notes.length, () => q.el("#sp_maxdepth").value + " " + J(q.w.notes));
});

console.log("\nTwo windows:");
await part("10", async () => {
  const { con, p } = await worked();
  const had = holds(p), q = page(con, { lets: clone(AREA), away: true });
  q.set({ supHolder: p.id });
  await q.look(3);
  check("10. A SECOND WINDOW OPENS WITH THE CARD TOO, as it opens with the plan, and sends nothing while the first is in charge",
        () => !differs(had, holds(q)).length && con.posts.length === 1, () => saying(had, holds(q)));
  p.ev("pat.A = { lat: 41.0995, lon: -70.9 }; patClip = null"); await p.look(2);
  const seen = J(q.ev("pat.A")); await q.look(3);
  p.set({ supHolder: q.id }); q.set({ supHolder: q.id }); await q.look();
  check("10b. ... coming into charge it reads the card again and has what the first left there, in those words",
        () => seen === J(P0.A) && q.ev("pat.A.lat") === 41.0995 && q.ev("patClip") === null && q.w.notes[1] === WANT[27] && q.w.logs[1][1].other === true, () => J(q.w.notes));
  q.ev("resetPattern()"); await q.look(2); q.set({ supHolder: p.id }); await p.look(); p.set({ supHolder: p.id }); await p.look();
  check("10c. ... and a pattern reset there is gone from the first when it comes back into charge", () => p.ev("pat.A") === null && p.w.notes.at(-1) === WANT[30], () => J(p.w.notes));
  const n = p.w.notes.length, g = con.gets; p.set({ supHolder: q.id }); await p.look(2); p.set({ supHolder: p.id }); await p.look(3);
  check("10d. ... with nothing changed there, it is read and nothing is said or sent", () => con.gets === g + 1 && p.w.notes.length === n && p.ev("cardDue(cardKey(cardNow()))") === false, () => con.gets - g + " read");
});
await part("10e", async () => {
  const mk = async () => { const { con, p } = await worked(); const q = page(con, { lets: clone(AREA), away: true }); q.set({ supHolder: p.id }); await q.look(2); return { con, p, q }; };
  // drawn there while the first is in charge
  { const { con, p, q } = await mk(); q.ev("pat.B = { lat: 41.13, lon: -70.86 }; patClip = null"); p.ev("pat.A = { lat: 41.05, lon: -70.9 }; patClip = null"); await p.look(2); await q.look(2);
    q.set({ supHolder: q.id }); await q.look(); const mine = q.ev("pat.B.lat"), note = q.w.notes.at(-1), log = q.w.logs.at(-1)[1].kept; await q.look(2);
    check("10e. WORK IN FRONT OF THE OPERATOR IS NEVER REPLACED: a pattern drawn in a window before it comes into charge stays, is said to, and is kept in "
          + "the other's place", () => mine === 41.13 && note === WANT[31] && log === "this window's" && con.card.pat.B.lat === 41.13 && con.card.pat.A.lat === P0.A.lat, () => note); }
  { const { con, p, q } = await mk(); punched(q); q.ev("cardPunchNow()"); p.set({ patReverse: false }); await p.look(2); q.set({ supHolder: q.id }); await q.look();
    check("10f. ... and so does a punch made there", () => !!q.ev("patClip") && q.w.notes.at(-1) === WANT[31] && q.ev("patReverse") === true, () => q.w.notes.at(-1));
    void con; }
  { const { con, p, q } = await mk(); q.ev("patClip = null; patDropped = 'the water fell'; pat.C = { lat: 41.1006, lon: -70.9 }"); p.set({ patReverse: false }); await p.look(2); q.set({ supHolder: q.id }); await q.look();
    check("10g. ... but what changes by itself in a window that only watches is nobody's work: a spacing read, or a punch the tide threw away there, gives way "
          + "to what the first left", () => !!q.ev("patClip") && q.ev("patReverse") === false && same(q.ev("pat.C"), P0.C) && q.w.notes.at(-1) === WANT[25], () => q.w.notes.at(-1));
    void con; }
  { const { p, q } = await mk(); punched(q); await q.look(); q.ev("patClip = patClip.slice(); patJoined = false"); await q.look(); p.set({ patReverse: false }); await p.look(2); q.set({ supHolder: q.id }); await q.look();
    check("10g2. ... nor is a punch that stopped part-way there, whatever punch was whole before it", () => q.ev("patJoined") === true && q.ev("patReverse") === false && q.w.notes.at(-1) === WANT[25], () => q.w.notes.at(-1)); }
});
await part("10h", async () => {
  // the first read is out while its operator draws; and a page whose old self is still said to be in charge
  const { con } = await worked(); let go = null; con.hold = new Promise((r) => { go = r; });
  const q = page(con, { lets: clone(AREA) }); await q.look(); q.set({ pat: { ...clone(P0), A: { lat: 41.3, lon: -70.9 } } }); con.hold = null; go(); await settle();
  check("10h. ... nor is a pattern drawn while the card was being read replaced", () => q.ev("pat.A.lat") === 41.3 && q.w.notes[0] === WANT[31]);
  /** A page opened on `con`, with `f` done to it while the console's answer is out. */
  const during = async (con, f) => { let go = null; con.hold = new Promise((r) => { go = r; }); const x = page(con, { lets: clone(AREA) }); await x.look(); await f(x); con.hold = null; go(); await settle(); return x; };
  const { con: c3 } = await worked(), s = await during(c3, (x) => x.set({ pat: { A: { lat: 41.3, lon: -70.9 }, B: null, C: null, align: 0 } }));
  check("10h2. ... though one corner alone, a click, is no pattern and gives way to it", () => same(s.ev("pat"), P0) && !!s.ev("patClip") && J(s.w.notes) === J([WANT[24]]), () => J(s.w.notes));
  const c4 = consoleOf(), t = page(c4, { lets: clone(AREA) }); await t.look(); t.el("#sp_maxdepth").value = "33"; await t.look(2);
  const u = await during(c4, (x) => x.set({ pat: clone(P0) })); await u.look(2);
  check("10h3. ... and where the console had settings and no pattern, the one drawn here stays with nothing said", () => !u.w.notes.length && u.w.logs[0][1].kept === "this window's" && !!c4.card.pat && c4.card.maxDepth === null, () => J(u.w.notes) + J(u.w.logs));
  const late = [];
  for (const [what, on, off] of [["Punch all", "punchAllBusy = true", "punchAllBusy = false"], ["Plan all tiles", "tilePlanRun = {}", "tilePlanRun = null"], ["a Take over", "cardOpen = false", "cardOpen = true"], ["a punch made here", "punchBusy = true", "punchBusy = false"]]) {
    const { con: c } = await worked(), x = await during(c, (y) => y.ev(on)), used = !!x.ev("pat.A") || x.w.notes.length + x.w.logs.length, gets = c.gets;
    if (used) late.push(what + ": put on the card in the middle of it");
    await x.look(4); if (c.gets !== gets) late.push(what + ": read in the middle of it");
    x.ev(off); await x.look(); if (!x.ev("patClip") || c.gets !== gets + 1) late.push(what + ": not read after it");
  }
  check("10h4. AN ANSWER THAT LANDS IN THE MIDDLE OF Punch all, Plan all tiles, a Take over or a punch made here is not used, nothing is read while it lasts, and "
        + "the card is read after it", () => !late.length, () => late.join(", ") || "none used");
  const { con: c2 } = await worked(), r = page(c2, { lets: clone(AREA), away: true }); r.set({ supHolder: "its old self" }); await r.look(2); r.set({ supHolder: r.id }); await r.look(3);
  check("10i. ... and a reload that finds its old self still in charge has the card at once, and says it once", () => !!r.ev("patClip") && J(r.w.notes) === J([WANT[24]]) && c2.gets === 3 && c2.posts.length === 1, () => J(r.w.notes) + " " + c2.gets);
});

console.log("\nA console that does not answer, or cannot:");
await part("11", async () => {
  const { con } = await worked(); con.fail = "down";
  const q = page(con, { lets: clone(AREA) }); await q.look(80);
  const asked = con.gets; q.set({ pat: { ...clone(P0), align: 0 } }); await q.look(3); const sent = con.posts.length; q.set({ pat: clone(LETS.pat) });
  con.fail = ""; await q.look(11);
  check("11. NO ANSWER IS ASKED FOR AGAIN every 5 s for as long as it takes, with nothing said and nothing sent, and the card then comes back",
        () => asked === 1 + 1 + 7 && sent === 1 && !!q.ev("patClip") && J(q.w.notes) === J([WANT[24]]), () => asked + " asked, " + J(q.w.notes));
});
await part("11b", async () => {
  const { con } = await worked(); const kept = J(con.card); con.fail = "503 the disk is full";
  const q = page(con, { lets: clone(AREA) }); await q.look(40);
  const asked = con.gets; con.fail = ""; q.el("#sp_maxdepth").value = "12"; await q.look(3); const left = J(con.card) === kept;
  q.set({ pat: { ...clone(P0), A: { lat: 41.2, lon: -70.6 } } }); await q.look(2);
  check("11b. A CARD THE CONSOLE CANNOT READ is asked for three times, then said once, and left there until a pattern is drawn here",
        () => asked === 1 + 3 && q.w.notes[0] === WANT[33] && left && con.card.pat.A.lat === 41.2 && q.w.notes.length === 2 && q.w.notes[1] === WANT[36], () => asked + " " + J(q.w.notes));
  const { con: c2 } = await worked(); c2.card = { v: 7 }; const r = page(c2, { lets: clone(AREA) }); await r.look(40);
  check("11c. ... as is one that is no card", () => r.w.notes.length === 1 && r.w.notes[0].includes("what the console kept is not a survey card") && r.ev("pat.A") === null, () => J(r.w.notes));
});
await part("11d", async () => {
  const { con, p } = await worked(); con.fail = "503 the disk is full"; p.el("#sp_maxdepth").value = "12"; const n0 = con.posts.length;
  let tries = 0; const f0 = con.fetch; con.fetch = async (u, x) => { if (x && x.method) tries++; return f0(u, x); };
  await p.look(30); const t1 = tries, said = J(p.w.notes); con.fail = ""; await p.look(12);
  check("11d. A SAVE THAT FAILS is said once and tried again every 5 s, and it is said when the card is kept again",
        () => t1 === 3 && said === J([WANT[34]]) && con.posts.length === n0 + 1 && con.card.maxDepth === 12 && J(p.w.notes) === J([WANT[34], WANT[36]]), () => t1 + " tries, " + J(p.w.notes));
  con.fail = "400 the disk is full"; tries = 0; p.el("#sp_maxdepth").value = "13"; await p.look(40); const t2 = tries; p.el("#sp_maxdepth").value = "14"; await p.look(3); const t3 = tries; con.fail = ""; p.el("#sp_maxdepth").value = "13"; await p.look(3);
  const c3 = consoleOf(), p3 = page(c3, { lets: clone(AREA) }); await p3.look(); work(p3); c3.fail = "503 the disk is full"; await p3.look(3); const none = c3.texts; c3.fail = ""; await p3.look(12);
  check("11d2. ... with its punch, where it was to take one", () => none === 0 && c3.texts === 1 && !!c3.punch && c3.card.punch.id === c3.punch.id, () => c3.texts + " with a punch");
  check("11e. ... AND ONE THE CONSOLE WILL NOT TAKE is said and not sent again until the card changes", () => t2 === 1 && t3 === 2 && p.w.notes[2] === WANT[35] && con.card.maxDepth === 14 - 1 && p.w.notes.at(-1) === WANT[36], () => [t2, t3].join(" ") + J(p.w.notes));
});
await part("11f", async () => {
  const { con } = await worked(); const kept = J(con.card);
  const q = page(con, { lets: clone(AREA) }); q.w.throwAt = "readout"; await q.look(4);
  check("11f. A CARD THE PAGE FAILS TO PUT BACK leaves the card here empty and the console's as it is, and that is said",
        () => q.ev("pat.A") === null && q.ev("patClip") === null && J(con.card) === kept && q.w.notes.length === 1 && /^⚠ The Survey card could not be brought back: /.test(q.w.notes[0]) && q.w.errors.length === 1, () => J(q.w.notes) + " " + J(q.ev("pat")));
});

console.log("\nThe page being left, and the mission reset:");
await part("12", async () => {
  const { con, p } = await worked();
  p.leave(); const none = con.beacons;
  p.el("#sp_maxdepth").value = "12"; p.leave();
  check("12. A CHANGE NOT SENT YET goes as the page is left, and nothing goes where all of it was sent", () => none === 0 && con.beacons === 1 && con.card.maxDepth === 12 && !("punch" in con.posts.at(-1)) && !!con.card.punch, () => none + " " + con.beacons);
  punched(p); await settle(); p.leave(); const q = await reload(con);
  check("12b. ... a punch the console was not sent does not go with it, and the new page says it was not sent", () => con.texts === 1 && q.ev("patDropped") === M.GONE.UNSENT && same(q.ev("pat"), P0), () => J(q.ev("patDropped")));
});
await part("12c", async () => {
  const { con, p } = await worked(); let go = null; con.hold = new Promise((r) => { go = r; });
  p.el("#sp_maxdepth").value = "12"; await p.look(2); p.el("#sp_maxdepth").value = "13"; const wasOut = con.posts.length; p.leave(); con.hold = null; go(); await settle();
  const kept = con.card.maxDepth; await p.look(3);
  check("12c. ... it overtakes a save still out: the later word stands, and a page that comes back from the browser's own cache sends its card again",
        () => wasOut === 1 && kept === 13 && con.posts.map((b) => b.n).join() === "1,3,2,4" && con.card.maxDepth === 13, () => con.posts.map((b) => b.n + ":" + b.card.maxDepth).join(" "));
  // ... and what it last said is what it holds, whichever answer comes in after
  const { con: c3, p: p3 } = await worked(); let go3 = null; c3.hold = new Promise((r) => { go3 = r; });
  p3.el("#sp_maxdepth").value = "12"; await p3.look(2); p3.el("#sp_maxdepth").value = "13"; p3.leave(); p3.el("#sp_maxdepth").value = "12"; c3.hold = null; go3(); await settle(); const word = c3.card.maxDepth; await p3.look(3);
  const { con: c4, p: p4 } = await worked(); p4.el("#sp_maxdepth").value = "13"; p4.leave(); const word4 = c4.card.maxDepth; p4.el("#sp_maxdepth").value = "60"; await p4.look(3);
  check("12c2. ... whatever it shows by then: as it was before the page was left, or as a save said that was answered after it", () => word === 13 && c3.card.maxDepth === 12 && word4 === 13 && c4.card.maxDepth === 60, () => [word, c3.card.maxDepth, word4, c4.card.maxDepth].join(" "));
  p4.el("#sp_maxdepth").value = "14"; p4.leave(); p4.set({ supHolder: "other" }); await p4.look(); p4.set({ supHolder: p4.id }); const g4 = c4.gets, n4 = c4.posts.length, x4 = p4.w.notes.length + p4.w.logs.length; await p4.look(3);
  check("12c3. ... and where the console is found to have what stands here, it is left as it is with nothing said or sent", () => c4.gets === g4 + 1 && c4.posts.length === n4 && p4.w.notes.length + p4.w.logs.length === x4 && c4.card.maxDepth === 14, () => J(p4.w.notes));
  const { con: c2, p: p2 } = await worked(); p2.el("#sp_maxdepth").value = "12"; const n = c2.posts.length;
  for (const [on, off] of [[{ supHolder: "other" }, { supHolder: p2.id }], [{ punchAllBusy: true }, { punchAllBusy: false }], [{ tilePlanRun: {} }, { tilePlanRun: null }]]) { p2.set(on); p2.leave(); p2.set(off); }
  const q = page(c2, { lets: clone(AREA) }); q.set({ pat: { ...clone(P0), align: 0 } }); q.leave();
  check("12d. ... and nothing goes from a window not in charge, in the middle of Punch all or Plan all tiles, or before the console's card was read", () => c2.posts.length === n && c2.beacons === 0, () => c2.beacons + " sent");
  await p2.ev("cardForget()"); await settle(); const last = c2.posts.at(-1); p2.el("#sp_maxdepth").value = "44"; await p2.look(4); p2.leave();
  check("12e. THE MISSION RESET: the console is told there is no card, and nothing more of this page's is kept", () => last.card === null && last.by === p2.id && c2.card === null && c2.punch === null && c2.posts.at(-1) === last, () => J(c2.posts.at(-1).card));
  const { con: c5 } = await worked(); let go5 = null; c5.hold = new Promise((r) => { go5 = r; });
  const p5 = page(c5, { lets: clone(AREA) }); await p5.look(); const told = p5.ev("cardForget()"); c5.hold = null; go5(); await told; await settle(); await p5.look(3);
  check("12e2. ... nor is a card that was being read put on it", () => p5.ev("pat.A") === null && !p5.w.notes.length && c5.card === null, () => J(p5.w.notes));
});

console.log("\nThe water level before the first reading:");
const WAITING = { ok: false, note: "waiting for a GPS fix", source: "none", fetched_at: null, monitor_error: null };
const reading = (m) => ({ ok: true, source: "station", offset_m: m, fetched_at: 5, monitor_error: null });
await part("13", async () => {
  const waterOn = (o, more) => { const p = page(consoleOf(), Object.assign({ lets: { pat: clone(P0) } }, o)); punched(p, more); p.water = (wl) => { p.w.wl = wl; p.set({ __wl: wl }); }; return p; };
  const give = (p, wl) => { globalThis.__wl = wl; p.ev("applyWaterOffset(globalThis.__wl)"); return !!p.ev("patClip"); };
  const p = waterOn();
  const kept = [give(p, WAITING), give(p, WAITING), give(p, reading(0.45))];
  check("13. A CONSOLE THAT HAS NOT READ ITS STATION YET MOVES NO WATER: the punch on the card is kept through it, and through a first reading 0.05 m from "
        + "the level it was judged at", () => J(kept) === J([true, true, true]) && p.sea.waterOffset === 0.45 && p.ev("patLevelFrom") === null && p.ev("patDropped") === null, () => J(kept) + p.ev("patDropped"));
  const q = waterOn(); give(q, WAITING); const gone = give(q, reading(0.55)), edge = waterOn(); give(edge, WAITING); const at10 = give(edge, reading(0.5));
  const fell = waterOn({ nogo: { builtOffset: 0.5 }, level: 0.5 }, { funnel: { ...PUNCH.funnel, cut: { ...PUNCH.funnel.cut, waterM: 0.3 } } }); give(fell, WAITING); const lower = give(fell, reading(0.38));
  check("13b. ... a first reading 0.10 m or more from it, above or below, throws the punch away, and says from which level to which",
        () => !gone && q.ev("patDropped") === "the water level moved (+0.40 m to +0.55 m) and the guard's chart was rebuilt at it" && !at10 && !lower && fell.ev("patDropped").startsWith("the water level moved (+0.50 m to +0.38 m)"),
        () => J([gone, at10, lower]) + q.ev("patDropped") + " | " + fell.ev("patDropped"));
  const drift = waterOn({ level: 0.46 }); give(drift, WAITING); const farther = give(drift, reading(0.51));
  check("13b2. ... that level being the one the guard's chart is built at, which the water may have left by a little", () => !farther && drift.ev("patDropped").startsWith("the water level moved (+0.40 m to +0.51 m)"), () => String(drift.ev("patDropped")));
  const anew = waterOn(); give(anew, WAITING); anew.nogo.builtOffset = 0; punched(anew, { funnel: { ...PUNCH.funnel, cut: { ...PUNCH.funnel.cut, waterM: 0 } } }); const its = anew.ev("cardNow().punch.water"), stays = [give(anew, WAITING), give(anew, reading(0.05))];
  check("13b3. ... and each punch has its own: one made before the first reading is measured from the level it was made at", () => its === 0 && J(stays) === J([true, true]), () => its + " " + J(stays) + anew.ev("patDropped"));
  const r = waterOn(); r.nogo.builtOffset = 0.4; give(r, WAITING); r.nogo.builtOffset = 0; r.w.calls.length = 0; const held = give(r, reading(0.42));
  check("13c. ... judged from that level, not from the chart the guard built meanwhile with none, which is built again at the reading", () => held && r.w.calls.includes("rebuild"), () => r.w.calls.join());
  const low = waterOn({}, { funnel: { ...PUNCH.funnel, cut: { ...PUNCH.funnel.cut, waterM: 0.5 } } }); give(low, WAITING); const under = give(low, reading(0.38));
  check("13d. ... and a first reading 0.10 m under the level it was cut at throws it away as that", () => !under && /^the water fell to \+0\.38 m, under the \+0\.50 m it was cut at$/.test(low.ev("patDropped")), () => low.ev("patDropped"));
  const answers = () => [{ ...WAITING, fetched_at: 7 }, { ...WAITING, monitor_error: "no station answered" }, { ok: true, source: "manual", offset_m: 0, fetched_at: null, monitor_error: null }, {}, null].map((wl) => give(waterOn(), wl));
  check("13e. A READ THAT FOUND NO LEVEL, OR FAILED, AND A LEVEL SET BY HAND are answers: the water is what they say, as ever; and so is a frame that says nothing of it",
        () => { const a = answers(); return a.length === 5 && a.every((x) => x === false); }, () => J(answers()));
  const plain = waterOn(); const usual = [give(plain, reading(0.44)), give(plain, reading(0.31)), give(plain, reading(0.52))];
  check("13f. WITH A LEVEL READ ALL ALONG the rule is the one it was: a move under 0.10 m from the level the guard's chart is built at keeps the punch, one over it does not",
        () => J(usual) === J([true, true, false]) && plain.ev("patDropped").startsWith("the water level moved (+0.31 m to +0.52 m)"), () => J(usual) + plain.ev("patDropped"));
  const nochart = waterOn({ nogo: { features: [], builtOffset: 0 }, level: 0.4 }); give(nochart, WAITING); const w1 = give(nochart, reading(0.45)); const nc2 = waterOn({ nogo: { features: [], builtOffset: null }, level: 0.4 }); give(nc2, WAITING); const w2 = give(nc2, reading(0.6));
  check("13g. ... and with no chart read it is the level the page had before", () => w1 && !w2 && nc2.ev("patDropped").startsWith("the water level moved (+0.40 m to +0.60 m)"), () => nc2.ev("patDropped"));
  // after a reload: the level it was left at, whatever this page's own water says when it opens
  const put = async (first) => { const { con } = await worked(), b = await reload(con, { level: 0, nogo: { builtOffset: 0 } }), steps = [give(b, WAITING)], mid = b.ev("cardNow().punch.water"); steps.push(give(b, reading(first))); return { b, steps, mid }; };
  const near = await put(0.33), far = await put(0.55);
  check("13h. A PUNCH PUT BACK IS JUDGED FROM THE LEVEL IT WAS LEFT AT: kept while the console has none to give, then kept or thrown away by how far the "
        + "first reading is from that level", () => J(near.steps) === J([true, true]) && near.mid === 0.4 && J(far.steps) === J([true, false]) && far.b.ev("patDropped").startsWith("the water level moved (+0.40 m to +0.55 m)"), () => J([near.steps, far.steps, near.mid]) + far.b.ev("patDropped"));
  const { con: c3 } = await worked(); const same3 = await reload(c3, { level: 0.4 }); const still = give(same3, reading(0.4)), quick = await reload(c3, { level: 0.55 }), moved = give(quick, reading(0.55));
  check("13i. ... with a level there from the start too: a page loaded again an hour later asks what the page left open would have", () => still && !moved && quick.ev("patDropped").startsWith("the water level moved (+0.40 m to +0.55 m)"), () => still + " " + quick.ev("patDropped"));
});

console.log("\nThe runs struck off:");
await part("14", async () => {
  const struck = (p) => p.ev("activeStruck().length");
  const { con } = await worked();
  const q = await reload(con, { nogo: { features: [], band: null }, chartInk: { key: "", lines: [], areas: [] } });
  const before = struck(q); Object.assign(q.nogo, { features: [1, 2, 3, 4], band: "harbor" }); q.chartInk.key = "ink|2"; q.chartInk.lines.push(1);
  check("14. THEY HOLD THROUGH THE CHART'S READ: the page that was left had read its chart, and this one reads it after the card is back", () => before === 1 && struck(q) === 1, () => before + " then " + struck(q));
  q.set({ patSel: { lat: 41.1105, lon: -70.9 } }); const took = q.ev("strikeSelectedRun()");
  check("14b. ... and a run struck off now joins them", () => took === true && struck(q) === 2, () => String(struck(q)));
  await q.look(); const waiting = !!q.ev("patStruckOwn"); punched(q); await q.look(); const settled = q.ev("patStruckOwn") === null && struck(q) === 2; q.nogo.features.push(5);
  check("14c. ... UNTIL A PUNCH MADE HERE HAS THEM: from then on they hold for the chart it was cut against, as any strike does", () => waiting && settled && struck(q) === 0, () => [waiting, settled, struck(q)].join(" "));
  const r = await reload(con); const n1 = struck(r); r.nogo.buffer = 15; const n2 = struck(r); r.nogo.buffer = 10; const n3 = struck(r); r.set({ patSel: { lat: 41.1105, lon: -70.9 } }); r.nogo.buffer = 20; r.ev("strikeSelectedRun()"); const n4 = struck(r); r.nogo.buffer = 10; const n5 = struck(r);
  check("14d. ANOTHER SETTING IS ANOTHER DRAWING, as ever: they do not hold for another buffer, hold again for the one they were struck in, and a run struck off "
        + "under the other starts a list of its own, which is not the first one's", () => J([n1, n2, n3, n4, n5]) === J([1, 0, 1, 1, 0]), () => J([n1, n2, n3, n4, n5]));
  const z = await reload(con), seen = [struck(z)]; z.el("#sp_maxdepth").value = "40"; seen.push(struck(z)); z.el("#sp_maxdepth").value = "60"; seen.push(struck(z)); z.nogo.enf.wreck = false; seen.push(struck(z)); z.nogo.enf.wreck = true; seen.push(struck(z));
  check("14d2. ... nor for another Max depth or a switch turned, and again for each as it was", () => J(seen) === J([1, 0, 1, 0, 1]), () => J(seen));
  // punched under another buffer: nothing of theirs there, and theirs again under their own, for good once punched there
  const o = await reload(con, { nogo: { features: [], band: null } }), on = []; o.nogo.features = [1, 2, 3, 4]; o.nogo.band = "harbor"; o.nogo.buffer = 15; punched(o); await o.look(3); on.push(struck(o), con.card.struck === null ? "none kept" : "kept"); o.nogo.buffer = 10; on.push(struck(o));
  punched(o); await o.look(3); on.push(struck(o), con.card.struck ? con.card.struck.at.length + " kept" : "none kept"); o.nogo.features.push(6); on.push(struck(o));
  check("14d3. A PUNCH UNDER ANOTHER SETTING DOES NOT END THEM: none of them holds there or is kept as that drawing's, and they hold again for their own, "
        + "where the next punch has them", () => J(on) === J([0, "none kept", 1, 1, "1 kept", 0]), () => J(on));
  const t = await reload(con, { nogo: { buffer: 15 } });
  const moved = { ...clone(P0), A: { lat: 41.1001, lon: -70.9 } }; const u = await reload(con); u.set({ pat: moved });
  check("14e. ... those struck in a setting that is not the one here do not come back, nor do they hold once a corner is moved", () => t.ev("patStruck").length === 0 && struck(u) === 0, () => t.ev("patStruck").length + " " + struck(u));
  // struck off right after a reload, with no strike kept: the chart's read does not end it
  const c2 = consoleOf(), p2 = page(c2, { lets: clone(AREA) }); await p2.look(); work(p2); p2.ev("patStruck = []"); await p2.look(2);
  const v = await reload(c2, { nogo: { features: [] } }); v.set({ patSel: { lat: 41.1105, lon: -70.9 } }); v.ev("strikeSelectedRun()"); v.nogo.features = [1, 2]; const kept14 = struck(v);
  v.set({ punchBusy: true }); v.ev("patClip = patClip.slice()"); await v.look(); const busy = !!v.ev("patStruckOwn"); v.set({ punchBusy: false }); await v.look();
  check("14f. ... and a run struck off before the chart is read stays off once it is; a punch still at work does not settle them", () => kept14 === 1 && busy && v.ev("patStruckOwn") === null && struck(v) === 1, () => [kept14, busy, struck(v)].join(" "));
});

console.log("\nThe wiring:");
await part("15", async () => {
  const line = (re) => { const m = H.match(re); return m ? m.index : -1; };
  const start = /loadPorts\(\)\.then\(loadVessel\)\.then\(loadMission\)\.then\(loadAreaList\)\.finally\(\(\) => \{ cardOpen = true; \}\);/.test(H);
  const timer = /setInterval\(cardTick, CARD_LOOK_MS\);/.test(grab("connect"));
  const pill = H.slice(line(/\$\("#supPill"\)\.onclick = async/), line(/\$\("#b_estop"\)\.onclick = async/));
  const over = /cardOpen = false;[\s\S]*await supervisorBeat\(true\);[\s\S]*try\{ if\(j && j\.you\)\{ await loadVessel\(\); await loadMission\(\); await loadAreaList\(\); \} \}\s*finally\{ cardOpen = true; \}/.test(pill);
  const reset = grab("resetMission"), gone = /await cardForget\(\);/.test(reset) && reset.indexOf("cardForget()") < reset.indexOf("location.replace(");
  const leaves = line(/^addEventListener\("pagehide", cardLeave\);/m), release = line(/^addEventListener\("pagehide", \(\)=>\{\n\s*if\(!SUPERVISES/m);
  check("15. IT RUNS: the card may be read once the vessel, the plan and the area list are, at page start and in Take over; it is looked at from connect(); the "
        + "reset forgets it before the page is loaded again; and the page's last word goes before it gives up its post",
        () => start && timer && over && gone && leaves > 0 && (release < 0 || leaves < release), () => J({ start, timer, over, gone, leaves, release }));
});

console.log(fails ? "\n" + fails + " CHECK(S) FAILED of " + ran : "\nall " + ran + " checks passed");
__finished = true;
process.exit(fails ? 1 : 0);
})();
