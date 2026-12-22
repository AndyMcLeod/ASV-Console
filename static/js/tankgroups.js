// static/js/tankgroups.js - A SURVEY SPLIT INTO TANK-SIZED GROUPS, NEAREST HOME FIRST.
//
// Item 10 of the corrective plan of 2026-12-21, priority 2: "When the lines far exceed one tank, sub-tile the survey into
// tank-sized groups, nearest HOME first (decision 4)." The operator's decision 4: "#4. If the sum total lines in a given
// survey far exceed fuel capabilities, then sub-tile the survey in groups proximal to the home." The plan's table of
// actions for the next run: "Size each area to one tank" - "One tank to the RTH point is about 190 L, about 355 NM at 7 kn.
// T01 is about 23 sorties as one plan." The finding, from the watches of the T01 Wilkinson Basin run of 19-20 Dec: one
// survey, started as one plan "needing about 18 to 23 tanks".
//
// WHAT THIS MODULE DOES, for the page's tankSplitOffer (asv.html), which asks at Add to plan:
//   * says where a survey may be cut (tankBlocks): between two of its lines, and never through one line of its drawing.
//     A group's row holds whole lines of the drawing (the survey's `settings.only`, as a Plan B's row does), so its own
//     Punch Out, the row's edit and Punch all punch that group's lines again and no other group's;
//   * sizes the groups (tankGroups): adjacent lines kept together, as many in a group as fit one tank. A group FITS when,
//     flown by itself from HOME - the way out, its lines and turns, the way home and the reserve the low-fuel rule keeps -
//     the walk the preflight at Start counts sorties with (preflight.js sortieWalk) finds ONE sortie from a full tank,
//     and she still has the way home and the reserve at its end (tankPart). The groups are filled from the end of the
//     pattern nearer HOME and run nearest HOME first. One that does not fit even alone is kept and marked, not hidden;
//   * makes the groups surveys of the plan (tankApply): each its own record, number and row, its lines and waypoints
//     together in the run order, the turn between two groups dropped, every group after the first held to wait at HOME;
//   * says it in words (the *Say functions, tankName), held exactly by tests/tank_groups.js, and makes the session
//     log's record (tankRecord).
//
// THE SPEEDS, THE VESSEL AND THE WAY HOME ARE THE PAGE'S: it hands in each leg as the governor will key it
// (routeSpeedKeys), the set, the energy model (fuel.js energyModel) and the low-fuel rule's own ask of the way home
// (fuelWatchAt), which are what the fuel card's walk reads. Nothing here knows a speed or a tank's size.
//
// PURE: a plan in a plane, numbers and words out. No DOM, no fetch, no page state. It commands nothing.

import { FUEL_RESERVE_FRAC, legEnergy, legRun } from "./fuel.js";
import { SORTIE_ASKS, sortieWalk } from "./preflight.js";
import { SURVEY_NAME_MAX, svOf } from "./surveys.js";

/** The dialog's title, by the hull's energy: a tank, or a battery's charge. */
export const TANK_TITLE = "Split into tank-sized groups";
export const CHARGE_TITLE = "Split into charge-sized groups";
export function tankTitle(kind) { return kind === "battery" ? CHARGE_TITLE : TANK_TITLE; }

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const d1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const wordsOf = (kind) => (kind === "battery" ? { tank: "charge", tanks: "charges" } : { tank: "tank", tanks: "tanks" });

/**
 * WHERE A SURVEY MAY BE CUT. `src[k]` is the line of the drawing that committed line k lies on (the punch cuts one drawn
 * line into several where a keep-out crosses it, and orders them cell by cell, so one drawn line's parts need not be
 * neighbors). A cut is allowed only where no drawn line has a part on both sides. Returns the blocks between the allowed
 * cuts, [{l0, l1}] inclusive, in order: each is the least run of committed lines that can be a group.
 */
export function tankBlocks(src) {
  const last = new Map(), out = [];
  (src || []).forEach((i, k) => last.set(i, k));
  let from = 0, reach = -1;
  for (let k = 0; k < (src || []).length; k++) {
    reach = Math.max(reach, last.get(src[k]));
    if (reach === k) { out.push({ l0: from, l1: k }); from = k + 1; }
  }
  return out;
}

/**
 * THE PLAN, READY TO BE WALKED IN PARTS. `plan`:
 *   model   fuel.js energyModel
 *   drift   the set {e, n} m/s
 *   home    HOME in the plane {e, n}
 *   pts     the survey's waypoints in the plane, in the order she flies them
 *   run     run[i] {twKn, sog}: how the leg INTO pts[i] is flown (i >= 1), as the governor keys it
 *   out     {twKn, sog}: how the way out from HOME to a group's first waypoint is flown (a transit)
 *   ends    ends[k] {w0, w1}: the indexes in `pts` of committed line k's two ends
 *   needAt  (p) -> the energy home from p by the low-fuel rule's own ask, or null
 * Returns {plan, cumE, cumM, out(w), needEnd(w)}: the energy and the meters flown along `pts` up to each waypoint, the way
 * out to waypoint w {m, e}, and the way home asked at waypoint w - each asked once and kept.
 */
export function tankPrep(plan) {
  const { model, pts, run, home } = plan, drift = plan.drift || { e: 0, n: 0 }, n = pts.length;
  const cumE = new Float64Array(n), cumM = new Float64Array(n);
  const leg = (a, b, how) => {
    const de = b.e - a.e, dn = b.n - a.n, L = Math.hypot(de, dn);
    if (!(L > 0)) return { m: 0, e: 0 };
    const r = legRun((how && how.twKn) || 0, drift, { e: de / L, n: dn / L }, (how && how.sog) || null);
    return { m: L, e: legEnergy(model, L, r.twKn, r.groundMs) };
  };
  for (let i = 1; i < n; i++) { const g = leg(pts[i - 1], pts[i], run[i]); cumE[i] = cumE[i - 1] + g.e; cumM[i] = cumM[i - 1] + g.m; }
  const outs = new Map(), needs = new Map();
  return {
    plan, cumE, cumM,
    out: (w) => { if (!outs.has(w)) outs.set(w, leg(home, pts[w], plan.out)); return outs.get(w); },
    needEnd: (w) => { if (!needs.has(w)) needs.set(w, plan.needAt(pts[w])); return needs.get(w); },
  };
}

/**
 * ONE PART, FLOWN BY ITSELF FROM HOME: the way out to waypoint `w0`, the plan from there to `w1`, then home. The walk is
 * the preflight's own (sortieWalk) from a full tank, the way home asked every `strideM` (never under fuel.js
 * FUEL_STEP_M). {sorties, used, endNeed, level, need, fits, outM, flownM}:
 *   sorties  the walk's count; 2 where the walk found one and her level at its end is not above the RTH point there
 *            (the walk asks every stride, so its last step can go unasked)
 *   used     the energy out and along it; `endNeed` the energy home from its end; `need` both
 *   level    what is aboard at its end, from a full tank
 *   fits     ONE sortie, and at its end she has the way home and the reserve
 */
export function tankPart(pre, w0, w1, strideM) {
  const { plan } = pre, { model, pts, run } = plan;
  const how = (h) => ({ twKn: (h && h.twKn) || 0, sog: (h && h.sog) || null });
  const legs = [{ a: plan.home, b: pts[w0], ...how(plan.out) }];
  for (let i = w0 + 1; i <= w1; i++) legs.push({ a: pts[i - 1], b: pts[i], ...how(run[i]) });
  const w = sortieWalk(model, legs, plan.drift || { e: 0, n: 0 }, null, plan.needAt, strideM || 0);
  const o = pre.out(w0), used = o.e + pre.cumE[w1] - pre.cumE[w0], endNeed = pre.needEnd(w1), level = model.full - used;
  const endOk = !fin(endNeed) || level > model.floor + model.reserve + endNeed;
  return { w0, w1, sorties: w.sorties === 1 && !endOk ? 2 : w.sorties, used, endNeed: fin(endNeed) ? endNeed : null, level,
           need: used + (fin(endNeed) ? endNeed : 0), fits: w.sorties === 1 && endOk, outM: o.m, flownM: pre.cumM[w1] - pre.cumM[w0] };
}

/**
 * THE WHOLE SURVEY AS ONE PLAN FROM HOME, counted as the preflight at Start counts it from a full tank (the way home
 * asked every 1/SORTIE_ASKS of the plan). {need, usable, tanks, sorties, fits}: `tanks` is need / usable, a tank above
 * the reserve; `fits` false is what the page offers the split for.
 */
export function tankOnePlan(pre) {
  const { plan } = pre, last = plan.pts.length - 1, model = plan.model;
  const p = tankPart(pre, 0, last, (pre.out(0).m + pre.cumM[last]) / SORTIE_ASKS);
  const usable = model.full - model.floor - model.reserve;
  return { need: p.need, usable, tanks: usable > 0 ? p.need / usable : Infinity, sorties: p.sorties, fits: p.fits };
}

/**
 * THE GROUPS. `src` as tankBlocks takes it. Adjacent blocks are kept together, as many in a group as fit one tank
 * (tankPart's `fits`), filled from the end of the pattern nearer HOME, so the fullest groups are the nearest. Each
 * group's size is guessed from the energies kept (tankPrep) and then CONFIRMED by the walk itself, a block given back
 * while it fails. A block that does not fit alone is a group all the same, `fits` false. They are returned in the order
 * they are run: nearest HOME first, by the least distance from HOME to any point of a group's lines.
 *
 * `o` {pause, sliceMs, now, stale}: after `sliceMs` of work the page is handed back (`await pause()`), as Punch Out's
 * joins hand it back; `stale()` true then ends the work (null). Returns {groups, blocks, walks, pauses, fromEnd}, each
 * group tankPart's answer with {l0, l1 (committed lines), w0, w1 (waypoints), segs, lines (of the drawing), only (their
 * numbers in the drawing), lineM, nearM}.
 */
export async function tankGroups(pre, src, o) {
  const { plan } = pre, { model, pts, ends, home } = plan;
  const blocks = tankBlocks(src).map((b) => ({ ...b, w0: ends[b.l0].w0, w1: ends[b.l1].w1 }));
  const B = blocks.length, reserve = model.floor + model.reserve;
  // how near HOME lines l0..l1 come: the least distance from HOME to any point of any of them
  const lineM = (k) => {
    const a = pts[ends[k].w0], b = pts[ends[k].w1], de = b.e - a.e, dn = b.n - a.n, L2 = de * de + dn * dn;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((home.e - a.e) * de + (home.n - a.n) * dn) / L2)) : 0;
    return Math.hypot(a.e + t * de - home.e, a.n + t * dn - home.n);
  };
  const nearOf = (l0, l1) => { let m = Infinity; for (let k = l0; k <= l1; k++) m = Math.min(m, lineM(k)); return m; };
  if (!B) return { groups: [], blocks: 0, walks: 0, pauses: 0, fromEnd: false };
  // WHICH END TO FILL FROM: the end of the pattern nearer HOME. Run from the far end, the lines are grouped from the last
  // back; inside a group they are flown in the order the punch gave them, either way.
  const fromEnd = B > 1 && nearOf(blocks[B - 1].l0, blocks[B - 1].l1) < nearOf(blocks[0].l0, blocks[0].l1);
  const span = (i, j) => (fromEnd ? [B - 1 - j, B - 1 - i] : [i, j]);
  const guess = (i, j) => {
    const [b0, b1] = span(i, j), w0 = blocks[b0].w0, w1 = blocks[b1].w1, need = pre.needEnd(w1);
    return model.full - pre.out(w0).e - (pre.cumE[w1] - pre.cumE[w0]) > reserve + (fin(need) ? need : 0);
  };
  const now = o && o.now ? o.now : () => Date.now();
  let t0 = now(), walks = 0, pauses = 0;
  const part = (i, j) => { const [b0, b1] = span(i, j); walks++; return { b0, b1, ...tankPart(pre, blocks[b0].w0, blocks[b1].w1, 0) }; };
  const made = [];
  for (let i = 0; i < B;) {
    let j = i;
    while (j + 1 < B && guess(i, j + 1)) j++;
    let p = part(i, j);
    while (!p.fits && j > i) { j--; p = part(i, j); }
    made.push(p);
    i = j + 1;
    if (o && o.pause && now() - t0 >= (o.sliceMs || 0)) {
      await o.pause(); pauses++; t0 = now();
      if (o.stale && o.stale()) return null;
    }
  }
  const groups = made.map((p) => {
    const l0 = blocks[p.b0].l0, l1 = blocks[p.b1].l1;
    let lineM = 0;
    for (let k = l0; k <= l1; k++) { const a = pts[ends[k].w0], b = pts[ends[k].w1]; lineM += Math.hypot(b.e - a.e, b.n - a.n); }
    const only = [...new Set(src.slice(l0, l1 + 1))].sort((a, b) => a - b);
    const { b0, b1, ...rest } = p;
    return { ...rest, l0, l1, segs: l1 - l0 + 1, lines: only.length, only, lineM, nearM: nearOf(l0, l1) };
  });
  groups.sort((a, b) => a.nearM - b.nearM || a.l0 - b.l0);
  return { groups, blocks: B, walks, pauses, fromEnd };
}

/** A group's name: "<the survey's name> tank 2 of 23", or "tank 2 of 23 of S1" for a survey with no name. */
export function tankName(base, part, parts, kind, no) {
  const tail = wordsOf(kind).tank + " " + part + " of " + parts, b = typeof base === "string" ? base.trim() : "";
  return b ? b.slice(0, Math.max(0, SURVEY_NAME_MAX - tail.length - 1)).trim() + " " + tail : tail + " of S" + no;
}

/**
 * MAKE THE GROUPS SURVEYS OF THE PLAN, in place. `m` the plan (its grouping holds: surveys.js normalizeSurveys), `id` the
 * survey to split, `groups` tankGroups' in run order, `o` {kind, label}: the hull's energy and the survey's label as the
 * operator knew it. The first group keeps the survey's id and number; each other gets the next number the plan has not
 * used. A group's lines and waypoints are the survey's own from its first line's start to its last line's end, tagged
 * with its id and put where the survey's were, in the run order; the waypoints BETWEEN two groups (the turn that joined
 * them) are dropped, and the last line of a group no longer names a slow turn out of it. Every group after the first is
 * held and waits at HOME; the first keeps the survey's own hold. Each record carries the drawing's line numbers it holds
 * (`settings.only`) and which part it is (`settings.tank` {of, part, parts, over}). Returns {ids, recs}, or null,
 * changing nothing, when the survey is not there or the groups are not its lines taken once each.
 */
export function tankApply(m, id, groups, o) {
  const list = m.surveys || [], at = list.findIndex((s) => s && s.id === id), n = (groups || []).length;
  if (at < 0 || n < 2) return null;
  const rec = list[at], L = m.lines || [], W = m.waypoints || [];
  const lAt = [], wAt = [];
  L.forEach((x, i) => { if (svOf(x) === id) lAt.push(i); });
  W.forEach((x, i) => { if (svOf(x) === id) wAt.push(i); });
  const together = (ix) => ix.length > 0 && ix[ix.length - 1] - ix[0] === ix.length - 1;
  if (!together(lAt) || !together(wAt)) return null;
  const Ls = lAt.map((i) => L[i]), Ws = wAt.map((i) => W[i]);
  const byLine = groups.slice().sort((a, b) => a.l0 - b.l0);
  let next = 0, wNext = 0;
  for (const g of byLine) {
    if (g.l0 !== next || !(g.l1 >= g.l0) || !(g.w0 >= wNext) || !(g.w1 > g.w0) || g.w1 >= Ws.length) return null;
    next = g.l1 + 1; wNext = g.w1 + 1;
  }
  if (next !== Ls.length) return null;
  const ids = new Set(list.map((s) => s.id));
  let no = list.reduce((k, s) => Math.max(k, +s.no || 0), 0);
  const recs = [], newL = [], newW = [];
  groups.forEach((g, k) => {
    let gid = id, gno = rec.no;
    if (k > 0) { do { no++; } while (ids.has("S" + no)); gid = "S" + no; gno = no; ids.add(gid); }
    const gl = Ls.slice(g.l0, g.l1 + 1), gw = Ws.slice(g.w0, g.w1 + 1);
    for (const x of gl) x.sv = gid;
    for (const x of gw) x.sv = gid;
    if (gl[gl.length - 1].slow_turn_out) gl[gl.length - 1].slow_turn_out = false;
    newL.push(...gl); newW.push(...gw);
    recs.push({ ...rec, id: gid, no: gno, name: tankName(rec.name, k + 1, n, o && o.kind, rec.no),
                hold: k > 0 ? true : !!rec.hold, ...(k > 0 ? { wait: "home" } : {}),
                settings: { ...(rec.settings || {}), only: g.only.slice(),
                            tank: { of: String((o && o.label) || "S" + rec.no), part: k + 1, parts: n, ...(g.fits ? {} : { over: true }) } } });
  });
  m.lines = [...L.slice(0, lAt[0]), ...newL, ...L.slice(lAt[lAt.length - 1] + 1)];
  m.waypoints = [...W.slice(0, wAt[0]), ...newW, ...W.slice(wAt[wAt.length - 1] + 1)];
  m.surveys = [...list.slice(0, at), ...recs, ...list.slice(at + 1)];
  return { ids: recs.map((r) => r.id), recs };
}

/** Line numbers of a drawing as the operator counts them, from 1, in runs: "16 to 30" or "3, 7 to 9". */
export function tankLinesSay(only) {
  const v = [...new Set((only || []).filter(Number.isInteger))].sort((a, b) => a - b), out = [];
  for (let i = 0; i < v.length;) {
    let j = i;
    while (j + 1 < v.length && v[j + 1] === v[j] + 1) j++;
    out.push(j > i ? (v[i] + 1) + " to " + (v[j] + 1) : String(v[i] + 1));
    i = j + 1;
  }
  return out.join(", ");
}

/** Why a survey that needs more than one tank is not offered the split, a sentence each (tankSay's `blocked`). */
const BLOCKED = {
  completion: (o) => "End of plan is " + String(o.completion || "none").toUpperCase() + ". A group ends with End of plan RTH taking her home: set End of plan to RTH.",
  roc: () => "HOME is a ROC's, which moves. A group waits at a fixed home: choose a fixed home.",
  window: () => "It has a start time, a duration or a Plan B's lines. A survey with a window is not split.",
  lines: () => "Its lines could not be matched to the lines of its drawing, so a group's row could not be punched again by itself.",
  one: () => "Its lines make one group, which cannot be cut smaller between two lines.",
};

/**
 * THE QUESTION'S WORDS. `o` {label, kind, one (tankOnePlan), lines, lineM, groups, over, far, rthMaxM, blocked [codes],
 * completion}; `fmt` the page's formatters {dist(m), vol(level)} - fmtDist and fuelFmt. With `blocked` it is a notice:
 * what stands in the way, and nothing is split.
 */
export function tankSay(o, fmt) {
  const w = wordsOf(o.kind), one = o.one;
  const head = o.label + " needs more than one " + w.tank + ": about " + fmt.vol(one.need) + ", " + d1(one.tanks) + " " + w.tanks
    + " above the " + Math.round(FUEL_RESERVE_FRAC * 100) + "% reserve"
    + (fin(one.sorties) ? ", about " + one.sorties + " sorties as one plan"
                        : ", and a full " + w.tank + " does not reach its far lines and come back with the reserve")
    + " (" + o.lines + (o.lines === 1 ? " line, " : " lines, ") + fmt.dist(o.lineM) + ").";
  if (o.blocked && o.blocked.length)
    return head + "\nIt is NOT split into " + w.tank + "-sized groups:\n" + o.blocked.map((c) => "- " + BLOCKED[c](o)).join("\n")
      + "\n\nNothing was changed: it is one survey, and the preflight at Start asks. To be asked again: ✎ on its row, Punch Out, "
      + "then Update it. Confirm or Cancel closes this.";
  const lines = [head,
    "Split it into " + o.groups + " " + w.tank + "-sized groups, nearest HOME first? Each group is its own row, sized to fly from HOME and "
      + "back on one " + w.tank + " with the reserve.",
    "Each row after the first is held and waits at HOME: she flies a group, End of plan RTH takes her home, you refuel her and "
      + "press Continue on the next row."];
  if (o.over > 0)
    lines.push("⚠ " + o.over + " of the groups " + (o.over === 1 ? "does" : "do") + " not fit one " + w.tank + " even alone: a line too long, "
      + "or too far from HOME. " + (o.over === 1 ? "Its row says" : "Their rows say") + " so, and the preflight at Start asks.");
  if (o.far > 0)
    lines.push("⚠ " + o.far + " of the groups " + (o.far === 1 ? "starts or ends" : "start or end") + " more than " + fmt.dist(o.rthMaxM)
      + " from HOME. Upload refuses a group that starts that far from her, and a wait at home after one that ends that far: "
      + (o.far === 1 ? "it needs" : "they need") + " a nearer HOME.");
  return lines.join("\n") + "\n\nConfirm splits it. Cancel keeps it one survey, and the preflight at Start asks.";
}

/** The note after the answer. `o` {label, kind, groups, first, last (labels), sorties}; `how`: "split" | "one" | "stale". */
export function tankDoneSay(o, how) {
  const w = wordsOf(o.kind);
  if (how === "split")
    return o.label + " is split into " + o.groups + " " + w.tank + "-sized groups, " + o.first + " to " + o.last + ", nearest HOME first. "
      + "Upload sends the first; after each return, refuel her and press Continue on the next row.";
  if (how === "stale")
    return o.label + " was NOT split: the plan changed while the question was up. It is as it stands now.";
  return o.label + " stays one survey" + (fin(o.sorties) ? ": about " + o.sorties + " sorties" : "") + ". The preflight at Start asks.";
}

/** A group's row: {tag, tip} - the tag among the row's figures, the sentence added to the row's bubble. `tk` the
 *  record's `settings.tank`. */
export function tankRowSay(tk, kind) {
  const w = wordsOf(kind), what = w.tank + " " + tk.part + " of " + tk.parts;
  return { tag: what + (tk.over ? " ⚠ over one " + w.tank : ""),
           tip: " It is " + what + " of " + tk.of + ", sized to fly from HOME and back on one " + w.tank + " with the reserve."
                + (tk.over ? " ⚠ By the fuel walk at its last punch it does NOT fit one " + w.tank + " by itself: a line too long, or too "
                             + "far from HOME." : "") };
}

/** The card's line while a group is being edited: which of the drawing's lines it flies. */
export function tankCardSay(tk, only, kind) {
  const w = wordsOf(kind), n = (only || []).length;
  return w.tank.toUpperCase() + " GROUP: line" + (n === 1 ? " " : "s ") + tankLinesSay(only) + " of this drawing only - " + w.tank + " "
    + tk.part + " of " + tk.parts + " of " + tk.of + ". Reset to draw anew.";
}

/** Said when the drawing on the card changed under a group's line numbers: the edit has ended, the group is as it was.
 *  `label` the group's own. */
export function tankChangedSay(tk, label, kind) {
  const w = wordsOf(kind);
  return "The drawing changed, so the card is no longer " + w.tank + " " + tk.part + " of " + tk.parts + " of " + tk.of
    + ": its line numbers were of the drawing as it was. The edit has ended and " + label + " is as it was. The card is a new "
    + "survey of every line drawn: Add to plan adds it beside the " + w.tank + " groups.";
}

/**
 * What the session log keeps (client:tank_split). `o` {sv, kind, one, lines, lineM, home, blocked, far, ms, msParts, walks,
 * list}: `ms` the sizing's time and `msParts` its pieces (the plan, the count as one plan, the lines of the drawing, the groups);
 * `answer` "split" | "one" | "blocked" | "stale"; `list` the groups in run order with the ids they were given (null
 * where none was made).
 */
export function tankRecord(o, answer) {
  const r2 = (x) => (fin(x) ? Math.round(x * 100) / 100 : null), km = (m) => (fin(m) ? Math.round(m / 100) / 10 : null);
  const one = o.one || {};
  return {
    sv: o.sv, asked: true, answer, unit: o.kind === "battery" ? "V" : "L",
    home: o.home ? { lat: +o.home.lat.toFixed(5), lon: +o.home.lon.toFixed(5) } : null,
    one: { lines: o.lines, km: km(o.lineM), need: r2(one.need), usable: r2(one.usable), tanks: r2(one.tanks),
           sorties: fin(one.sorties) ? one.sorties : "none" },
    blocked: o.blocked && o.blocked.length ? o.blocked.slice() : null,
    count: (o.list || []).length, far: o.far || 0, ms: fin(o.ms) ? Math.round(o.ms) : null,
    ms_parts: (o.msParts || []).map((x) => Math.round(x)), walks: o.walks || 0,
    groups: (o.list || []).map((g, k) => ({ part: k + 1, sv: g.sv || null, lines: g.lines, segs: g.segs, km: km(g.lineM),
                                           flown_km: km(g.outM + g.flownM), need: r2(g.need), left: r2(g.level - (g.endNeed || 0)),
                                           fits: !!g.fits, sorties: fin(g.sorties) ? g.sorties : "none", near_km: km(g.nearM) })),
  };
}
