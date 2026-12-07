// static/js/route_job.js - ONE ROUTE SEARCH, run where it is handed: in route_worker.js, OFF the page's thread.
//
// ⚠ WHY (2026-10-12, Andy: "move the route planner into a worker"). A Go-To up the Piscataqua held his supervising
// page's thread 11 s, read the chart wider, and held it 17.8 s more: the clearance guard, the readouts and the controls
// all stopped for as long as the search ran, a second chart tab took supervision from the silent one, and the Go-To it
// then sent was refused. The search is passage.js's own - planNogoRoute, routePlan, holdTarget (and passageHoldTarget,
// holdTarget in the model a route is laid in, since 2026-12-06) - unchanged; only WHERE it runs moves. The page
// (asv.html planOffThread) sends what the planner reads and takes back what it returns.
//
// WHAT THE PLANNER READS, and so all that is sent (passage.js, and the chart.js / keepouts.js / hold.js / routing.js
// bodies it calls, which take the model as an argument): nogo.ko, nogo.frame, nogo.buffer, nogo.bbox, nogo.unread,
// nogo.ready, nogo.ais (with `askedAt`, when the page asked for the search: passageKo judges the read's age as of then,
// not when this side's queue reaches it - 2026-12-06), and V (V.CHANNEL_REACH_M, V.REACH_ROCK - the whole block is sent,
// it is small). It WRITES
// sea.laneUsed and sea.lanePartial (channelLaneRoute's mirror), which go back with the answer. A field added to that
// list without being sent here is a search on a different world from the page's - tests/route_worker.js asserts the
// answer is the page's own, field for field, on the New Castle chart.
//
// ⚠ THE MODEL IS SENT ONCE, BY ID. A keep-out model is never changed after it is built - rebuildNogo makes a new one
// and folds the chart-image structures in before anything else sees it - so an id stands for one model for good, and
// a search after the first is a small message. Its feature count travels with every search all the same, and a model
// that does not match is refused (and the page plans on its own thread, as it always did).
// ⚠ AND THE PAGE SAYS WHICH TO KEEP (`keep`, on every search): the chart's own model and nothing else, so a passage
// section's model at its own water, or the way round a contact, is dropped when its search is done. Two caches that
// each decided for themselves would drift; this one does as it is told, in the order the searches were sent.
import { V, nogo, sea } from "./state.js";
import { planeFrame } from "./geodesy.js";
import { planNogoRoute, routePlan, passageHoldTarget, legPath, beyondChart } from "./passage.js";

const models = new Map();

/** A model's feature count: the check that the model held under an id is the one the page planned on - its margin
 *  layer's too (deep water first, passage.js deepFirst), so a model held without its layer is not taken for it. */
export function koCount(ko){
  if(!ko) return -1;
  const m = ko.margin;
  return (ko.polys || []).length + (ko.lines || []).length + (ko.points || []).length
       + (m ? (m.polys || []).length + (m.lines || []).length + (m.points || []).length + (m.sayOnly || []).length : 0);
}
/** The ids this side holds now (tests/route_worker.js). */
export function heldModels(){ return [...models.keys()]; }

// ── THE MODEL GOES OVER AS ONE ARRAY OF NUMBERS (2026-10-12, Andy: "go ahead with the transfer change") ───────────────
// Copied as objects - a structured clone of every ring point - the Piscataqua chart's model (2,033 keep-outs, 222,280
// ring and line points) cost the page 227-684 ms each time it went to the worker, on top of the read's own work; the
// model's own build is 67-94 ms. Packed, every ring and line point goes into ONE Float64Array whose
// buffer is TRANSFERRED - handed over, not copied, the page's own array emptied by the post - and only the small records
// beside it are cloned: 17 ms to pack and 6 ms to clone the rest, on the same model. Exact: a point is {e, n} wherever a
// model is built (geodesy toEN/llEN, the contacts' hulls), and a Float64Array holds each double as it is.
/** The model `ko` packed: {xy: Float64Array of every polys[].ring and lines[].pts point, e then n, polys/lines: their
 *  records without the points but with where they lie in `xy` (s..e, in numbers), rest: every other field of `ko`,
 *  margin: its margin layer's the same way, in the same `xy` (deep water first: 599 areas and 65,554 ring points on his
 *  61 km Go-To's chart, which a clone would have copied point by point) - its polys, lines and `sayOnly` (a river's
 *  channel, keepouts.js riverChannelArea)}. */
export function packKo(ko){
  const polys = ko.polys || [], lines = ko.lines || [];
  const mg = ko.margin || null, mpolys = (mg && mg.polys) || [], mlines = (mg && mg.lines) || [];
  const msay = (mg && mg.sayOnly) || [];
  let n = 0;
  for(const q of polys) n += q.ring.length;
  for(const q of lines) n += q.pts.length;
  for(const q of mpolys) n += q.ring.length;
  for(const q of mlines) n += q.pts.length;
  for(const q of msay) n += q.ring.length;
  const xy = new Float64Array(n * 2);
  let k = 0;
  const put = (pts) => { const s = k; for(const p of pts){ xy[k++] = p.e; xy[k++] = p.n; } return [s, k]; };
  const packP = (q) => { const [s, e] = put(q.ring); const r = {...q}; delete r.ring; return {r, s, e}; };
  const packL = (q) => { const [s, e] = put(q.pts); const r = {...q}; delete r.pts; return {r, s, e}; };
  const pr = polys.map(packP), lr = lines.map(packL);
  const rest = {...ko}; delete rest.polys; delete rest.lines; delete rest.margin;
  let margin = null;
  if(mg){
    const mr = {...mg}; delete mr.polys; delete mr.lines; delete mr.sayOnly;
    margin = {polys: mpolys.map(packP), lines: mlines.map(packL), sayOnly: msay.map(packP), rest: mr,
              hasPolys: "polys" in mg, hasLines: "lines" in mg, hasSay: "sayOnly" in mg};
  }
  return {xy, polys: pr, lines: lr, rest, hasPolys: "polys" in ko, hasLines: "lines" in ko, margin};
}
/** The model `packKo` packed, as the page built it: the same fields, each ring and line its own array of {e, n}. */
export function unpackKo(pk){
  const xy = pk.xy;
  const pts = (s, e) => { const out = new Array((e - s) / 2); for(let i = s, j = 0; i < e; i += 2, j++) out[j] = {e: xy[i], n: xy[i + 1]}; return out; };
  const unpack = (p, rest) => {
    const o = {...rest};
    if(p.hasPolys) o.polys = p.polys.map(({r, s, e}) => ({...r, ring: pts(s, e)}));
    if(p.hasLines) o.lines = p.lines.map(({r, s, e}) => ({...r, pts: pts(s, e)}));
    if(p.hasSay) o.sayOnly = p.sayOnly.map(({r, s, e}) => ({...r, ring: pts(s, e)}));
    return o;
  };
  const ko = unpack(pk, pk.rest);
  if(pk.margin) ko.margin = unpack(pk.margin, pk.margin.rest);
  return ko;
}
function modelOf(ref){
  const ko = models.get(ref.id);
  if(!ko) throw new Error("the keep-out model " + ref.id + " is not one this side holds");
  if(koCount(ko) !== ref.n) throw new Error("the keep-out model " + ref.id + " is not the one the page planned on ("
                                            + koCount(ko) + " features, not " + ref.n + ")");
  return ko;
}
// A caller's own model (`opts.ko`: the way in round a contact) arrives as a reference to one sent beside it.
function withKo(opts){
  return opts && opts.ko && opts.ko.id != null ? {...opts, ko: modelOf(opts.ko)} : opts;
}
// ... and each survey's own model (routePlan's `ropts.svKo`: a survey's legs on the chart at the water it was cut for,
// 2026-11-08), the same way: a reference to one sent beside the chart's.
function withSvKo(ropts){
  if(!ropts || !ropts.svKo) return ropts;
  const svKo = {};
  for(const [sv, r] of Object.entries(ropts.svKo)) svKo[sv] = r && r.id != null ? modelOf(r) : r;
  return {...ropts, svKo};
}

function run(op, a){
  if(op === "nogo") return planNogoRoute(a.from, a.to, withKo(a.opts));
  if(op === "route") return routePlan(a.start, a.wps, a.keepRightAll, a.standoffM, a.transitAt, withSvKo(a.ropts));
  // A drawn transit and a passage's section: where she will hold, then the route to it - one search, as the page's own
  // closure runs them, and the hold point back with the plan. Where she will hold is asked in the model the route to it
  // is laid in - the vessels not under way with the chart's (passageHoldTarget, 2026-12-06) - as planNogoRoute asks it.
  if(op === "holdRoute"){
    const ht = passageHoldTarget(a.target, a.holdOpts);
    if(ht.error) return {ht, plan: null};
    // (`ropts.svKo` resolved as the route op's is, 2026-12-06: the page sends each survey's model as a reference, and
    // handed on raw a reference was planned on as if it were the model - tests/route_worker.js 7g)
    return {ht, plan: routePlan(a.start, [...(a.via || []), ht.to], a.keepRightAll, a.standoffM, undefined, withSvKo(a.ropts))};
  }
  // The red hops a punch left (asv.html judgeRedHops): would UPLOAD route each one? legPath, with the frame, model and
  // buffer routePlan hands a leg between a plan's waypoints - one answer a pair, in order: false (no route), true (a
  // route inside the chart as read), or null - ⚠ A ROUTE ROUND IT THAT LEAVES THE READ BOX (review 2026-11-06), or runs
  // through a square that could not be read. Upload refuses that route as uncharted and reads the chart wider before it
  // routes again (routePlan's `uncharted`), so "Upload routes it" would be a claim about water nobody has read: it is
  // left to Upload, as every red hop was before.
  if(op === "hops") return (a.pairs || []).map((p) => {
    const leg = legPath(p[0], p[1], nogo.frame, nogo.ko, nogo.buffer);
    if(!leg) return false;
    return beyondChart([{lat: p[0].lat, lon: p[0].lon}, ...leg], nogo.bbox, undefined, nogo.unread) ? null : true;
  });
  throw new Error("no such search: " + op);
}

/**
 * One message from the page, answered: {id, ok: true, out, sea: {laneUsed, lanePartial}, ms} or {id, ok: false, error}.
 * `m`: {id, op, args, ko: {id, n} (the model the search stands on as nogo.ko), models: [{id, packed}] (any not yet sent,
 *       packKo'd - or {id, ko} as objects),
 *       keep: [ids] (what to hold after it), state: {V, nogo: {ready, buffer, bbox, unread, ais}, frameRef,
 *       laneUsed, lanePartial}}.
 */
export function routeReply(m){
  const t0 = Date.now();
  try{
    for(const x of (m && m.models) || []) models.set(x.id, x.packed ? unpackKo(x.packed) : x.ko);
    const s = (m && m.state) || {};
    Object.assign(V, s.V || {});
    const n = s.nogo || {};
    nogo.ready = !!n.ready; nogo.buffer = n.buffer; nogo.bbox = n.bbox || null; nogo.unread = n.unread || null;
    nogo.ais = n.ais || null;
    nogo.frame = s.frameRef ? planeFrame(s.frameRef) : null;
    nogo.ko = m.ko ? modelOf(m.ko) : null;
    sea.laneUsed = !!s.laneUsed; sea.lanePartial = !!s.lanePartial;
    const out = run(m.op, m.args || {});
    return {id: m.id, ok: true, out, sea: {laneUsed: sea.laneUsed, lanePartial: sea.lanePartial}, ms: Date.now() - t0};
  }catch(e){
    return {id: m && m.id, ok: false, error: String((e && e.stack) || e), ms: Date.now() - t0};
  }finally{
    const keep = new Set((m && m.keep) || []);
    for(const id of [...models.keys()]) if(!keep.has(id)) models.delete(id);
  }
}
