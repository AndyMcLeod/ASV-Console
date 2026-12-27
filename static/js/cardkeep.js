// Copyright © 2026 University of New Hampshire and contributors
// Portions of this file were generated with AI assistance and reviewed, tested and modified by the author.
//
// THE SURVEY CARD, KEPT: the drawing on the card, its settings and its punch, as the text the console keeps, and back.
//
// A survey is drawn, set and punched on the Survey card before it is added to the plan. That work stands in the page's
// memory, and a page that is loaded again starts with none. The chart window in charge therefore hands the card to the
// console as it changes, and reads it back when it opens (asv_console.py, THE SURVEY CARD). This module makes what is
// handed over and takes apart what comes back. When to do either, and what the page then shows, is the page's
// (asv.html, THE SURVEY CARD THROUGH A RELOAD).
//
// THERE ARE TWO PARTS:
//   * THE CARD (packCard, unpackCard): the corners, the settings, the name of its punch, and why there is no punch where
//     there should be one. It is a few kilobytes, is sent at each change, and is small enough to be sent as the page is
//     left.
//   * THE PUNCH (packPunch, unpackPunch): the runs, the turns and the ways round that Punch Out made. It can be
//     megabytes and is sent once a punch, as one text of plain number lists. Points are written [lat, lon, lat, lon]:
//     a list of objects would be twice as long, and the console would spend its time on the quotation marks.
//
// ⚠ THE PUNCH COMES BACK AS IT WAS MADE, NOT BY PUNCHING AGAIN. A punch reads the chart, the water ahead and the ships
// lying there, so a new one is another plan, and it takes minutes. What the runs were cut by is therefore kept with
// them (the "stand": the vessel, the routing floor, the buffer and the rest), and a punch whose stand has changed does
// not come back: standChange says in words what is different, and the page asks for a new one.
//
// ⚠ NOTHING THAT COMES BACK IS TAKEN ON TRUST. Runs from here are added to a plan and sailed, so every number is
// checked. A punch with one field wrong is no punch, and unpackPunch answers null.
//
// Everything here is a pure function of what it is handed, so it is tested without a page (tests/card_keep.js).

/** The longest punch the console takes, in characters (asv_console.py CARD_PUNCH_MAX_CHARS). The most waypoints a plan
 *  may hold, 20,000, come to under one million. */
export const PUNCH_MAX_CHARS = 8 * 1024 * 1024;

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const text = (x) => (typeof x === "string" && x ? x : null);
const num = (x) => (fin(x) ? x : null);
const isPos = (p) => isObj(p) && fin(p.lat) && fin(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
const pos = (p) => ({lat: p.lat, lon: p.lon});
const whole = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;

// ── COMPARING WHAT IS KEPT ────────────────────────────────────────────────────────────────────────────────────────────

/** A value as JSON with the keys of every object in order: two objects that hold the same read the same, whatever
 *  order their keys were written in. The console may hand an object back with its keys in another order. */
export function canonical(v) {
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  if (v && typeof v === "object")
    return "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort()
      .map((k) => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
  const s = JSON.stringify(v);
  return s === undefined ? "null" : s;
}

// A short name for a long value, so that the card can say which area or which hull file it means in a few characters.
// The step is FNV-1a's (Fowler, Noll and Vo): exclusive-or with the next piece, then multiply by the FNV prime. It is
// taken twice, from two starting values, which makes an accidental match between two areas one in 2^64.
const FNV_PRIME = 16777619, FNV_BASIS = 2166136261, SECOND_BASIS = 84696351;
const hashName = (a, b) => (a >>> 0).toString(36) + "." + (b >>> 0).toString(36);

/** A text's short name (FNV-1a, twice). */
export function digestText(s) {
  let a = FNV_BASIS, b = SECOND_BASIS;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, FNV_PRIME);
    b = Math.imul(b ^ c, FNV_PRIME);
  }
  return hashName(a, b);
}

/** The short name of some rings of points: every bit of every corner counts, and where one ring ends. */
export function digestRings(rings) {
  const value = new Float64Array(1), words = new Uint32Array(value.buffer);
  let a = FNV_BASIS, b = SECOND_BASIS;
  const take = (x) => {
    value[0] = x + 0;                            // (minus zero and zero are one place)
    for (const w of words) { a = Math.imul(a ^ w, FNV_PRIME); b = Math.imul(b ^ w, FNV_PRIME); }
  };
  for (const ring of rings) {
    take(ring.length);
    for (const p of ring) { take(p.lat); take(p.lon); }
  }
  return hashName(a, b);
}

// ── WHAT A PUNCH WAS CUT BY ───────────────────────────────────────────────────────────────────────────────────────────

/** The keep-out switches, as the card names them. */
const SWITCH_NAMES = {land: "Land / shore / docks", depth: "Water shallower than floor", haz: "Aids & hazards",
                      area: "Dredged / restricted", wreck: "Shipwrecks", chan: "Shipping channels"};
const meters = (v) => (fin(v) ? +v.toFixed(2) + " m" : "not set");
const knots = (v) => (fin(v) ? +v.toFixed(2) + " kn" : "not set");
const leads = (l) => meters(l && l[0]) + " in and " + meters(l && l[1]) + " out";
const turnShape = (e) => (e === "eased" ? "eased" : "arcs");

/**
 * WHAT HAS CHANGED since a punch was cut, in words, or "" when nothing has. `was` and `now` are stands:
 * {vessel: her id, name, hull: her hull file's short name, floor, buffer, radius: m, lead: [in, out] m, ease,
 *  speeds: {survey, turn, transit} kn, enf: {land, depth, haz, area, wreck, chan} switches}.
 * Another vessel, or another hull file, is said alone: her floor and her speeds are hers, and follow from it.
 */
export function standChange(was, now) {
  was = isObj(was) ? was : {}; now = isObj(now) ? now : {};
  if (was.vessel !== now.vessel) return "the vessel is now " + (now.name || now.vessel);
  if (was.hull !== now.hull) return (now.name || now.vessel) + "'s hull file has changed";
  const out = [];
  const same = (a, b) => canonical(a) === canonical(b);
  const said = (what, a, b, show) => { if (!same(a, b)) out.push(what + " " + show(b) + ", and it was " + show(a)); };
  said("the routing floor is", was.floor, now.floor, meters);
  said("the buffer is", was.buffer, now.buffer, meters);
  said("the approach radius is", was.radius, now.radius, meters);
  if (!same(was.lead, now.lead)) out.push("the leads are " + leads(now.lead) + ", and they were " + leads(was.lead));
  if (!same(was.ease, now.ease)) out.push("the turns are " + turnShape(now.ease) + ", and they were " + turnShape(was.ease));
  for (const role of ["survey", "turn", "transit"])
    said("the " + role + " speed is", (was.speeds || {})[role], (now.speeds || {})[role], knots);
  for (const key of Object.keys(SWITCH_NAMES)) {
    const a = !!(was.enf || {})[key], b = !!(now.enf || {})[key];
    if (a !== b) out.push(SWITCH_NAMES[key] + " is " + (b ? "on" : "off") + ", and it was " + (a ? "on" : "off"));
  }
  return out.join("; ");
}

/** WHY A PUNCH IS NOT KEPT WITH ITS PATTERN, in the words the card gives after "its punch did not come back: ". */
export const GONE = {
  RUNNING: "Punch Out was still at work when the page was left",
  PART: "the last Punch Out had stopped part-way",
  UNKEPT: "the console could not keep it",
  UNSENT: "the console had not been sent all of it when the page was left",
  DAMAGED: "what the console kept of it is not a whole punch",
};

// ── THE CARD ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The card as the console keeps it, from the page's own state, or null when there is nothing on it: no pattern, and
 * every setting as a new page has it.
 *
 * `o` is {pat: the pattern {A, B, C, align, spAuto, defSp, dirManual}, area: the short name of the survey area its lines
 *   fill (digestRings), or null for a box of three clicks, laid: it stands as its area laid it,
 *   maxDepth: m or null, inverted, startT: epoch s or null, durH: h or null,
 *   planB: {only, outlineM, lowM, name, say, sig} or null, editing: a survey's id or null,
 *   depth: the default spacing's last read, or null, fit: {from, to} or null, dir: the last direction search, or null,
 *   strip: its tide strip was read, struck: [{lat, lon, lenM}], struckKey: what the strikes hold for, short,
 *   noChart, ownNote, dropped, gone: texts or null, punch: {id, stand, water: the level the guard's chart stood at, m,
 *   or null} or null}.
 * A pattern is kept once both of its corners are down. One corner is a click, and says nothing about the lines.
 */
export function packCard(o) {
  const p = o.pat || {}, drawn = isPos(p.A) && isPos(p.B), align = whole(p.align, 0, 2) ? p.align : 0;
  const card = {v: 1, pat: null, align, maxDepth: fin(o.maxDepth) && o.maxDepth > 0 ? o.maxDepth : null,
                inverted: !!o.inverted, startT: num(o.startT), durH: num(o.durH)};
  if (!drawn)
    return !align && card.maxDepth === null && !card.inverted && card.startT === null && card.durH === null ? null : card;
  card.pat = {A: pos(p.A), B: pos(p.B), C: isPos(p.C) ? pos(p.C) : null, align,
              spAuto: !!p.spAuto, defSp: fin(p.defSp) && p.defSp > 0 ? p.defSp : null, dirManual: !!p.dirManual};
  card.area = text(o.area);
  card.laid = !!o.laid;
  card.planB = o.planB ? {only: o.planB.only.slice(), outlineM: num(o.planB.outlineM), lowM: num(o.planB.lowM),
                          name: o.planB.name || "", say: o.planB.say || "", sig: num(o.planB.sig)} : null;
  card.editing = text(o.editing);
  card.depth = isObj(o.depth) ? without(o.depth, ["seq"]) : null;
  card.fit = o.fit ? {from: o.fit.from, to: o.fit.to} : null;
  card.dir = isObj(o.dir) ? without(o.dir, ["of", "done", "total"]) : null;
  card.strip = !!o.strip;
  card.struck = o.struck && o.struck.length
    ? {key: o.struckKey, at: o.struck.map((s) => [s.lat, s.lon, num(s.lenM)])} : null;
  card.noChart = text(o.noChart);
  card.ownNote = text(o.ownNote);
  card.dropped = text(o.dropped);
  card.gone = text(o.gone);
  card.punch = o.punch ? {id: o.punch.id, stand: o.punch.stand, water: num(o.punch.water)} : null;
  return card;
}

const without = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

/** Two cards are the same card when this reads the same, whichever side of the console each has been. */
export function cardKey(card) { return canonical(card || null); }

/**
 * The card as it came back, every field checked, in packCard's shape. Null when it is no card at all, and then nothing
 * of it is used. A setting that is not what it should be is read as not set, and the rest of the card stands.
 */
export function unpackCard(card) {
  if (!isObj(card) || card.v !== 1) return null;
  const p = card.pat;
  if (p !== null && !(isObj(p) && isPos(p.A) && isPos(p.B) && (p.C === null || isPos(p.C)) && whole(p.align, 0, 2))) return null;
  const out = {pat: null, align: whole(card.align, 0, 2) ? card.align : 0,
               maxDepth: fin(card.maxDepth) && card.maxDepth > 0 ? card.maxDepth : null, inverted: card.inverted === true,
               startT: fin(card.startT) && card.startT > 0 ? card.startT : null, durH: fin(card.durH) && card.durH > 0 ? card.durH : null,
               area: null, laid: false, planB: null, editing: null, depth: null, fit: null, dir: null, strip: false, struck: [],
               struckKey: null, noChart: null, ownNote: null, dropped: null, gone: null, punch: null};
  if (p === null) return out;
  out.pat = {A: pos(p.A), B: pos(p.B), C: p.C ? pos(p.C) : null, align: p.align};
  if (p.spAuto === true) out.pat.spAuto = true;
  if (fin(p.defSp) && p.defSp > 0) out.pat.defSp = p.defSp;
  if (p.dirManual === true) out.pat.dirManual = true;
  out.area = text(card.area);
  out.laid = card.laid === true;
  const b = card.planB;
  if (isObj(b) && Array.isArray(b.only) && b.only.length && b.only.every((i) => whole(i, 0, 1e6)))
    out.planB = {only: b.only.slice(), outlineM: num(b.outlineM), lowM: num(b.lowM), name: text(b.name) || "",
                 say: text(b.say) || "", sig: num(b.sig)};
  out.editing = text(card.editing);
  out.depth = depthRead(card.depth) ? {...card.depth} : null;
  out.fit = isObj(card.fit) && fin(card.fit.from) && fin(card.fit.to) ? {from: card.fit.from, to: card.fit.to} : null;
  out.dir = dirFound(card.dir) ? {...card.dir} : null;
  out.strip = card.strip === true;
  if (isObj(card.struck) && text(card.struck.key) && Array.isArray(card.struck.at)
      && card.struck.at.every((s) => Array.isArray(s) && isPos({lat: s[0], lon: s[1]}) && (s[2] === null || fin(s[2])))) {
    out.struck = card.struck.at.map((s) => ({lat: s[0], lon: s[1], lenM: s[2]}));
    out.struckKey = card.struck.key;
  }
  for (const k of ["noChart", "ownNote", "dropped", "gone"]) out[k] = text(card[k]);
  const q = card.punch;
  if (isObj(q) && text(q.id))
    out.punch = {id: q.id, stand: isObj(q.stand) ? q.stand : {}, water: num(q.water)};
  return out;
}

/** Is `d` a reading of the default spacing that the note under Spacing can be written from (asv.html depthSpacingAsk)? */
function depthRead(d) {
  if (!isObj(d)) return false;
  const shoal = isObj(d.shoal) && fin(d.shoal.depth) && !!text(d.shoal.kind);
  const range = !d.dr || (isObj(d.dr) && fin(d.dr.min) && fin(d.dr.max));
  if (d.state === "file") return fin(d.sp);
  if (d.state === "found") return shoal && fin(d.sp) && range;
  return (d.state === "reading" || d.state === "none" || d.state === "failed") && range;
}

/** Is `d` the end of a direction search that the note under Direction can be written from (asv.html dirShortestAsk)? */
function dirFound(d) {
  const at = (x) => isObj(x) && fin(x.bearingDeg) && fin(x.pathM) && fin(x.coverShare);
  if (!isObj(d)) return false;
  return d.state === "searching" || d.state === "none" || (d.state === "found" && at(d.best) && (!d.was || at(d.was)));
}

// ── THE PUNCH ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const runOut = (r) => [r[0].lat, r[0].lon, r[1].lat, r[1].lon];
const runIn = (r) => [{lat: r[0], lon: r[1]}, {lat: r[2], lon: r[3]}];
const isRun = (r) => Array.isArray(r) && r.length === 4 && isPos({lat: r[0], lon: r[1]}) && isPos({lat: r[2], lon: r[3]});
const isRuns = (l) => Array.isArray(l) && l.every(isRun);
const isPair = (x) => Array.isArray(x) && x.length === 2 && fin(x[0]) && fin(x[1]);
/** Two points no more than about 0.1 m apart: the end of a run built again by the turn after it moves in its last bits. */
const near = (a, b) => !!a && !!b && Math.abs(a.lat - b.lat) < 1e-6 && Math.abs(a.lon - b.lon) < 1e-6;

/**
 * The gaps whose join was drawn with waypoints of its own (`patRoutes`): each route's gap, by its two ends. The routes
 * are in the order of the gaps, so each is looked for after the one before it.
 */
function routeGaps(o) {
  const gaps = [];
  let from = 0;
  for (const route of o.routes) {
    for (let k = from; k + 1 < o.clip.length; k++) {
      if (!near(route[0], o.clip[k][1]) || !near(route[route.length - 1], o.clip[k + 1][0])) continue;
      gaps.push(k); from = k + 1;
      break;
    }
  }
  return gaps;
}

/**
 * A finished punch as one text, from the page's own state. `o` is {clip: the runs [[p0, p1]..], lead, trim: [{in, out}..]
 * one a run, transits: [[points]..] one a gap, routes: [[points]..], red: [{run, turn, why, by, a, b, upload}..],
 * slowAt: {gap: true}, funnel, defer, deferTime, level, flown, hint, durText, apprText}: the page's variables of those
 * names (asv.html, `patClip` and the ones declared after it).
 */
export function packPunch(o) {
  const via = [];
  o.transits.forEach((pts, k) => { if (pts && pts.length) via.push([k, ...pts.flatMap((p) => [p.lat, p.lon])]); });
  const pair = (x) => [(x && x.in) || 0, (x && x.out) || 0];
  const d = o.defer;
  return JSON.stringify({
    v: 1,
    clip: o.clip.map(runOut), lead: o.clip.map((r, k) => pair(o.lead[k])), trim: o.clip.map((r, k) => pair(o.trim[k])),
    via, routes: routeGaps(o),
    red: o.red.map((r) => ({run: r.run, turn: !!r.turn, why: text(r.why), by: text(r.by), a: [r.a.lat, r.a.lon],
                            b: [r.b.lat, r.b.lon], upload: typeof r.upload === "boolean" ? r.upload : null})),
    slow: Object.keys(o.slowAt).map(Number),
    funnel: o.funnel,
    defer: d ? {...without(d, ["of", "out", "lines"]), out: [...d.out],
                lines: d.lines.map((x) => ({...x, runs: x.runs.map(runOut), ...(x.low ? {low: x.low.map(runOut)} : {})}))} : null,
    deferTime: o.deferTime ? {key: o.deferTime.key, lines: [...o.deferTime.lines]} : null,
    level: o.level, flown: o.flown, hint: o.hint, durText: o.durText, apprText: o.apprText,
  });
}

/** The lines a window deferred, as punchOut left them, or null. Throws when they are not that. */
function deferIn(d, need) {
  if (d === null) return null;
  need(isObj(d) && Array.isArray(d.out) && d.out.every((i) => whole(i, 0, 1e6)) && Array.isArray(d.lines));
  need(d.lines.every((x) => isObj(x) && whole(x.i, 0, 1e6) && text(x.why) && isRuns(x.runs) && (x.low === undefined || isRuns(x.low))));
  return {...d, out: new Set(d.out),
          lines: d.lines.map((x) => ({...x, runs: x.runs.map(runIn), ...(x.low ? {low: x.low.map(runIn)} : {})}))};
}

/**
 * The punch back from its text, in packPunch's shape and with `unsafe`, the red joins as the chart draws them. Null when
 * any of it is not what a punch is: these runs are added to a plan and sailed, so a part of one is none.
 */
export function unpackPunch(txt) {
  const need = (ok) => { if (!ok) throw new Error("not a punch"); };
  try {
    const p = JSON.parse(txt);
    need(isObj(p) && p.v === 1 && isRuns(p.clip));
    const n = p.clip.length, gap = (k) => whole(k, 0, n - 2);
    for (const l of [p.lead, p.trim]) need(Array.isArray(l) && l.length === n && l.every(isPair));
    const clip = p.clip.map(runIn), io = (x) => ({in: x[0], out: x[1]});
    // the ways round, one list a gap: a gap with none is a straight leg, or red
    const transits = Array.from({length: Math.max(0, n - 1)}, () => []);
    need(Array.isArray(p.via));
    for (const v of p.via) {
      need(Array.isArray(v) && v.length >= 3 && v.length % 2 === 1 && gap(v[0]) && !transits[v[0]].length);
      for (let i = 1; i < v.length; i += 2) {
        const at = {lat: v[i], lon: v[i + 1]};
        need(isPos(at));
        transits[v[0]].push(at);
      }
    }
    need(Array.isArray(p.routes) && p.routes.every(gap) && Array.isArray(p.slow) && p.slow.every(gap));
    const routes = p.routes.map((k) => [clip[k][1], ...transits[k], clip[k + 1][0]]);
    need(Array.isArray(p.red));
    const red = p.red.map((r) => {
      need(isObj(r) && whole(r.run, 1, n - 1) && typeof r.turn === "boolean" && isPair(r.a) && isPair(r.b));
      need(r.upload === null || typeof r.upload === "boolean");
      const a = {lat: r.a[0], lon: r.a[1]}, b = {lat: r.b[0], lon: r.b[1]};
      need(isPos(a) && isPos(b));
      return {run: r.run, turn: r.turn, why: text(r.why), by: text(r.by), a, b, upload: r.upload};
    });
    // what the punch took and the water it was cut at, which the level is judged by from here on
    need(isObj(p.funnel) && isObj(p.funnel.cut) && fin(p.funnel.cut.waterM) && fin(p.funnel.cut.bufM));
    const t = p.deferTime;
    need(t === null || (isObj(t) && !!text(t.key) && Array.isArray(t.lines) && t.lines.every((i) => whole(i, 0, 1e6))));
    need(p.level === null || (isObj(p.level) && fin(p.level.m) && typeof p.level.key === "string"));
    need(p.flown === null || (isObj(p.flown) && fin(p.flown.m) && typeof p.flown.key === "string"));
    for (const s of [p.hint, p.durText, p.apprText]) need(typeof s === "string");
    return {clip, lead: p.lead.map(io), trim: p.trim.map(io), transits, routes, red, unsafe: red.map((r) => [r.a, r.b]),
            slowAt: Object.fromEntries(p.slow.map((k) => [k, true])),
            // (a clearing's hold is let go as the page is left: from here the cut is judged as any other)
            funnel: {...p.funnel, cut: {...p.funnel.cut, held: false}},
            defer: deferIn(p.defer, need), deferTime: t ? {key: t.key, lines: new Set(t.lines)} : null,
            level: p.level, flown: p.flown, hint: p.hint, durText: p.durText, apprText: p.apprText};
  } catch (e) { return null; }
}

// ── WHAT IS SAID ──────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The note when the console's card has been read. `o` is {kept: this window's own stays, elsewhere: its pattern was drawn
 * in another area}, or, for a card put on this one, {pattern: it holds one, punch: its punch came back too, gone: why its
 * punch did not, or "", other: another window changed it since this one last had it}. "" when a page just loaded finds no
 * pattern: a setting that comes back is on the card to be read.
 */
export function cardBackSay(o) {
  if (o.kept) return "The Survey card stays as it is: it was worked in this window. The pattern the console kept is "
    + "replaced by this one.";
  if (o.elsewhere) return "⚠ The Survey card's pattern was not brought back: it was drawn in another survey area than the "
    + "one on the card now. It is left on the console until a pattern is drawn here, and that is kept in its place.";
  if (!o.pattern) return o.other ? "The Survey card's pattern is gone from the other window, and from this one with it." : "";
  if (o.punch) return o.other ? "The Survey card is as the other window left it: the pattern, its settings and its Punch Out."
                              : "The Survey card is back as it was: the pattern, its settings and its Punch Out.";
  return (o.other ? "The Survey card's pattern and settings are as the other window left them."
                  : "The Survey card's pattern and settings are back as they were.")
    + (o.gone ? " Its Punch Out is not: " + o.gone + ". Punch Out again." : "");
}

/** What is said, once a reason, when the console could not give the card back ("read"), could not keep it ("save"), or
 *  would not ("refused"); and when it keeps it again ("again"). */
export function cardFaultSay(what, why) {
  if (what === "again") return "The Survey card is kept on the console again.";
  if (what === "read") return "⚠ The Survey card could not be brought back: " + why + ". It is left as it is on the console "
    + "until a pattern is drawn here, and that is kept in its place.";
  return "⚠ The Survey card is not kept on the console: " + why + ". What is on it stands on this page alone, and is sent "
    + (what === "refused" ? "again when it changes." : "again.");
}

/** Why Add to plan is refused for a pattern that was punched and came back without its punch (asv.html punchRefusal). */
export function goneRefusal(why) {
  return {short: "its punch did not come back when the page was loaded again",
    text: "ADD TO PLAN REFUSED — this pattern had been punched, and its punch did not come back when the page was loaded "
      + "again: " + why + ". Adding now would commit the pattern UN-punched - its lines as drawn, through anything in "
      + "the way, with no turns between them. Punch Out again."};
}
