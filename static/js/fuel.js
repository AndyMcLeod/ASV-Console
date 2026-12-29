// static/js/fuel.js - the mission's fuel, and the point she must turn for home.
//
// Andy, 2026-10-11: "In the mission status card add projected fuel usage for mission. Use the DriX Fuel Planner and
// the Transit Calculator projects for reference. Estimate for BEN and [the small-class boat] until we have hard data. Monitor for
// available fuel to RTH. This point is to be calculated by projected having 20% fuel on arrival home. Send Alert and
// shift mission to RTH when fuel hits value."
//
// THE BURN IS THE SIM'S OWN LAW, read from the vessel file (`power`), so what the card projects is what the simulator
// then burns: fuel L/h = idle + (full - idle) (v / high)^exp, v the speed through the water, clamped to [0, high]
// (asv_console.py, the tick's burn and state()'s burn_lph); a battery drains (idle + load v / high) V/s, unclamped,
// exactly as the sim does. DriX's law is the console's fit to the Fuel planner's measured laws (within 2% from 7 to 11
// kn, vessels/drix08.json); BEN's and the small-class boat's are ESTIMATES until there is a measured burn - `measured` says
// which, off the file's own `source` line.
//
// AS THE REFERENCE PROJECTS DO IT (the Fuel planner's engine.py and the Transit Calculator's fuel.py): a leg's TIME
// is its length over the speed made good over the ground, and its FUEL is that time at the burn of the speed through
// the water - the set changes the fuel, never the boat's commanded speed. The RESERVE is a fraction of the TANK, not
// of what is aboard (both projects; Transit's mutate.py fails a load-based floor): 20% of capacity by default, at his
// word, and the operator's to set (RESERVE, below).
//
// ⚠ A BATTERY'S EMPTY IS NOT THE GAUGE'S EMPTY. The console's battery gauge reads 0% at `battery_v.empty` (18 V on the
// small-class boat - where its maker's guide says the steering fails), and 20% of THAT span arrives home at 19.7 V: below the console's
// own critical band (20 V) and its factory low-voltage alarm (23 V, `battery_v.warn`). So a battery's usable
// span for this purpose runs down to `warn`, the alarm, and the reserve is of full - warn. An estimate, like the drain law.
//
// ⚠ ONLY WHILE HOME IS IN RANGE (Andy, 2026-10-11: "automatic RTH only when home is in range, otherwise an alert at 20%
// with no automatic action"). From a visiting harbor with home the far end of a passage, the fuel home plus the reserve
// is more than a full tank, so the RTH point stood above anything she could hold: the monitor read REACHED the moment
// she was armed and sent an RTH the console then refused (doRTH certifies a return of 50 km at most). fuelWatch decides
// which rule a point is under; out of range the monitor watches the reserve itself and only alerts. A DIESEL hull's rule
// only ("Long range missions are not to be undertaken by the battery powered units"): a battery hull keeps the RTH point.
//
// Every function here is PURE: the page hands in the vessel, the speeds, the route and the distance home, and nothing
// in this file commands anything.

import { legGroundMs } from "./targets.js";
import { sogLeg } from "./sogorder.js";

/** Knots to meters per second (targets.js's figure, restated so this module reads alone). */
const FUEL_KN_MS = 0.514444;
const M_PER_DEG = 111320;                // meters a degree of latitude (pathEnergy's stretches)

/**
 * THE RTH RESERVE: what she must have left on arrival home, as a percentage of the tank (a pack: of what is above its
 * alarm). DEFAULT_PCT is Andy's "projected having 20% fuel on arrival home"; since 2026-12-28 the operator sets it, on the
 * Survey card, and it is kept with the plan (`mission.reserve_pct`) and sent back on every state frame.
 *
 * ⚠ ONE NUMBER FOR EVERY RULE THAT KEEPS FUEL BACK: the RTH point, the alert out of range, a passage's legs, the tiles and
 * the preflight all read it off the MODEL (energyModel's `reserve`, reserveFracOf), never off the default here - a check
 * that read the default would send her out on one reserve and home on another.
 *
 * MIN_PCT is not 0 because the way home is an estimate: the RTH she sails runs somewhat longer than the shortest water
 * path the monitor measures (home_field.js), and the reserve is what absorbs that. MAX_PCT leaves half a tank to work with.
 */
export const RESERVE = Object.freeze({ DEFAULT_PCT: 20, MIN_PCT: 5, MAX_PCT: 50 });

/** A reserve as the operator typed it, or as the plan or a frame holds it: whole percent (halves up), or null for
 *  anything that is not a number from RESERVE.MIN_PCT to RESERVE.MAX_PCT. */
export function reservePctOf(v) {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;         // (a blank is 0: refused below)
  return Number.isFinite(n) && n >= RESERVE.MIN_PCT && n <= RESERVE.MAX_PCT ? Math.floor(n + 0.5) : null;
}

/** The projection's step along the route, m: where along it the RTH point is looked for. */
export const FUEL_STEP_M = 250;

/**
 * The slowest she is taken to make good over the ground on any leg, m/s - the CPA clock's floor (CPA_MIN_LEG_MS). A set
 * stronger than her speed through the water would stall her; the floor makes that leg very expensive, not free.
 */
export const FUEL_MIN_GROUND_MS = 0.3;

/** Above the RTH point by this fraction of the usable span, the card warns that she is close to it. */
export const FUEL_NEAR_FRAC = 0.05;

/**
 * Back above the RTH point by this fraction of the usable span (refueled, a nearer home), it re-arms. (The energy
 * override does not re-arm by a level any more - under it there is none: rthDecision drops the latch outright.)
 */
export const FUEL_REARM_FRAC = 0.02;

/**
 * The vessel's energy model, from its file and its top speed (kn): null when the file carries none she can be
 * projected from.
 *
 *   { kind: "fuel" | "battery", unit: "L" | "V", full, floor, reserve, rateAt(kn) per hour, measured, source }
 *
 * `floor` is empty FOR A MISSION (0 L; a battery's factory alarm), `reserve` what she must arrive home with, above the
 * floor: `reservePct` of the span from floor to full (the operator's RTH reserve; the default where it is not one).
 * Levels are in the unit: liters aboard, or the pack's volts.
 */
export function energyModel(vessel, highKn, reservePct) {
  const p = vessel && vessel.power, frac = (reservePctOf(reservePct) ?? RESERVE.DEFAULT_PCT) / 100;
  if (!p || !(highKn > 0)) return null;
  if (p.type === "fuel" && p.fuel) {
    const f = p.fuel, cap = f.capacity_l;
    if (!(cap > 0) || ![f.burn_lph_idle, f.burn_lph_full, f.burn_exp].every(Number.isFinite)) return null;
    return {
      kind: "fuel", unit: "L", full: cap, floor: 0, reserve: frac * cap,
      rateAt: (kn) => {
        const fr = Math.min(1, Math.max(0, (kn || 0) / highKn));
        return f.burn_lph_idle + (f.burn_lph_full - f.burn_lph_idle) * Math.pow(fr, f.burn_exp);
      },
      measured: /^\s*MEASURED\b/.test(f.source || ""), source: f.source || "",
    };
  }
  if (p.type === "battery" && p.battery_v && p.drain) {
    const b = p.battery_v, d = p.drain;
    if (![b.full, b.warn, d.idle, d.load].every(Number.isFinite) || !(b.full > b.warn)) return null;
    return {
      kind: "battery", unit: "V", full: b.full, floor: b.warn, reserve: frac * (b.full - b.warn),
      rateAt: (kn) => (d.idle + d.load * ((kn || 0) / highKn)) * 3600,
      measured: false, source: p.source || "",
    };
  }
  return null;
}

/** The reserve a model keeps, as a fraction of its usable span (floor to full) - what every sentence that names the
 *  reserve's percentage reads. */
export function reserveFracOf(model) {
  const span = model ? model.full - model.floor : 0;
  return span > 0 ? model.reserve / span : NaN;
}

/** That percentage in words: "20%". */
export function reservePctSay(model) { return Math.round(100 * reserveFracOf(model)) + "%"; }

/**
 * WHAT A CHANGE OF THE RESERVE WOULD DO TO HER NOW, so the page can ask first. `now` and `next` are fuelWatch's answers at
 * her position under the reserve in force and the one asked for, `dec` is rthDecision's under the one asked for:
 *   "send"   she is at or below the new RTH point, and would be sent home on the next frame
 *   "alert"  home goes out of range: she would only be alerted, and no longer sent home
 *   ""       neither: the change is taken without a question
 */
export function reserveChange(now, next, dec) {
  if (dec && dec.send) return "send";
  if (now && next && now.mode === "rth" && next.mode === "alert") return "alert";
  return "";
}

/**
 * IS A CHANGE OF THE RESERVE A NEW WATCH (the monitor's latch dropped: rthDecision's `acted`)? `was` and `now` are the
 * model's reserves, `was` null where there is none to compare. The latch says her last crossing was answered, and it is
 * let go only 2% of the tank above the point - so a reserve lowered by less than that left it set, and the new, lower
 * point was never answered at all. Lowered, she is watched afresh once she is above the new point; raised, afresh at once.
 * Lowered with her still below it, the crossing is the one already answered, and she is not sent home a second time.
 */
export function reserveNewWatch(was, now, level, rth) {
  if (!Number.isFinite(was) || !Number.isFinite(now) || was === now) return false;
  return now > was || (Number.isFinite(level) && Number.isFinite(rth) && level > rth);
}

/**
 * THE LINE UNDER THE RTH RESERVE FIELD: {say, warn}. `o`: {model, w: fuelWatch's answer where she is or null, need: the
 * energy home from there or null, level: her level or null, override: the energy override is on, tilePct: what a tile
 * is sized to come home with in percent, or null where there is no area to tile}; `fmt(level)` writes a level.
 */
export function reserveSay(o, fmt) {
  const m = o && o.model;
  if (!m) return { say: "This vessel's file carries no energy model, so nothing is kept back.", warn: false };
  const kept = fmt(m.floor + m.reserve) + (m.kind === "fuel" ? "" : " (its " + m.floor + " V alarm and " + reservePctSay(m) + " of the pack above it)");
  const tile = Number.isFinite(o.tilePct) ? " A tile is sized to come home with about " + Math.round(o.tilePct) + "%." : "";
  if (o.override) return { say: "NOT MONITORED: the energy override is on." + tile, warn: true };
  const w = o.w;
  if (!w || !Number.isFinite(w.level) || !Number.isFinite(o.level)) return { say: "Home with " + kept + " left." + tile, warn: false };
  if (w.mode === "alert")
    return { say: "Home is out of range: she is alerted at " + fmt(w.level) + " and NOT sent home." + tile, warn: true };
  return { say: "RTH point now " + fmt(w.level) + ": " + fmt(o.need) + " to get home, with " + kept + " left." + tile, warn: false };
}

/**
 * Her level now, in the model's unit, off the console's state frame - or null when the vessel reports none.
 *
 * ⚠ NULL UNDER THE ENERGY OVERRIDE (`status.unlimited_energy`, 2026-11-10): the console then reports a full pack or
 * tank whatever the vessel says, and a forced reading is not her level. Every reader already has a "no level" path -
 * the projection shows the usage and not what is left, a passage starts from a full tank and says so, Continue is not
 * held for fuel, a break-off banks no level - where a fictitious full tank was read as fuel aboard: the RTH monitor
 * sent a battery hull home on it (rthDecision), and a survey broken off at "full" could never be continued (no reading
 * is 2% above full). The pill shows the forced reading; that is the status, not this.
 */
export function energyLevel(model, status) {
  if (!model || !status || status.unlimited_energy) return null;
  const v = model.kind === "fuel" ? status.fuel_l : status.battery_v;
  return Number.isFinite(v) ? v : null;
}

/** The energy one leg takes: `m` meters at `twKn` through the water, `groundMs` made good. */
export function legEnergy(model, m, twKn, groundMs) {
  if (!model || !(m > 0)) return 0;
  return model.rateAt(twKn) * (m / Math.max(FUEL_MIN_GROUND_MS, groundMs)) / 3600;
}

/**
 * ONE LEG'S RUN: {twKn, groundMs} - the speed through the water she burns at and the speed over the ground she covers
 * it at, its unit vector `u`, in the set `drift`. `kn` is through the water and the set along the leg is added to it,
 * as on every hull until 2026-11-29 - or, with `sog` {floorKn, topKn} given, `kn` is ORDERED OVER THE GROUND and the
 * shaft holds it (sogorder.js sogLeg: the Fuel planner's chain - the clock follows the order, the fuel follows what
 * it took through the water; a stream on her nose costs fuel, not time).
 */
export function legRun(kn, drift, u, sog) {
  if (sog) {
    const r = sogLeg(kn, drift, u, sog.floorKn, sog.topKn, FUEL_MIN_GROUND_MS);
    return { twKn: r.twKn, groundMs: r.groundMs };
  }
  return { twKn: kn, groundMs: legGroundMs(kn * FUEL_KN_MS, drift, u, FUEL_MIN_GROUND_MS) };
}

/**
 * The energy to get HOME from a point `distM` away along the water, at `twKn` through it, in the set `drift` {e, n} m/s
 * taken along `u` {e, n}, the straight line from the point to home (the water route bends; the set is one reading at
 * the boat). Null when the distance is unknown. With `sog` {floorKn, topKn}, `twKn` is the speed ORDERED OVER THE
 * GROUND (legRun).
 */
export function homeEnergy(model, distM, twKn, drift, u, sog) {
  if (!model || !Number.isFinite(distM)) return null;
  if (distM <= 0) return 0;
  const run = legRun(twKn, drift, u || { e: 0, n: 0 }, sog);
  return legEnergy(model, distM, run.twKn, run.groundMs);
}

/**
 * The energy home along a WAY HOME of stretches, `pts` [{lat, lon}] from the point to home (2026-10-12: home along a
 * passage, which bends round headlands for hundreds of km): each stretch at `twKn` in the set `drift` taken along ITS
 * OWN direction - homeEnergy summed, so a way home of one straight stretch is exactly homeEnergy's. Each stretch is
 * measured flat at its own mean latitude. `sog`: as homeEnergy's.
 */
export function pathEnergy(model, pts, twKn, drift, sog) {
  if (!model || !Array.isArray(pts)) return null;
  let sum = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], k = Math.cos((a.lat + b.lat) / 2 * Math.PI / 180);
    const e = (b.lon - a.lon) * M_PER_DEG * k, n = (b.lat - a.lat) * M_PER_DEG, L = Math.hypot(e, n);
    if (L > 0) sum += homeEnergy(model, L, twKn, drift, { e: e / L, n: n / L }, sog);
  }
  return sum;
}

/** THE RTH POINT: the level at which she must turn for home to arrive with the reserve - `need` the energy home. */
export function rthLevel(model, need) {
  return model && Number.isFinite(need) ? model.floor + model.reserve + need : null;
}

/**
 * WHICH RULE THE MONITOR WATCHES BY, FROM A POINT (Andy, 2026-10-11: "automatic RTH only when home is in range,
 * otherwise an alert at 20% with no automatic action"). Home is IN RANGE when the console would route a return there
 * (`farM` null - the page's rthTooFar, the test doRTH refuses by) and a FULL tank gets her there with the reserve (the
 * RTH point is not above `full`). Then she is watched against the RTH point and sent home at it, as before. Otherwise -
 * further than a return the console will route, beyond a full tank, or no home known - she is watched against the
 * reserve itself (floor + reserve) and the console only alerts, for the operator to find a port.
 *
 * ⚠ A DIESEL HULL'S RULE ONLY (Andy, the same day: "Long range missions are not to be undertaken by the battery powered
 * units. Consider this only for the diesel powered ASV"). A battery hull is ALWAYS watched against the RTH point and sent
 * home at it, as before, however far home is: a battery boat out of range of home is set up wrong, and the loud REACHED
 * (and doRTH's refusal past 50 km, "Set Home where she is") is the right thing to say. No home known: `level` null, not
 * monitored, as before.
 *
 *   { mode: "rth" | "alert", level, why: null | "far" | "fuel" | "unknown" }   - `level` the one she is watched against
 */
export function fuelWatch(model, need, farM) {
  if (!model) return null;
  if (model.kind !== "fuel") return { mode: "rth", level: rthLevel(model, need), why: null };
  const reserveLevel = model.floor + model.reserve;
  if (Number.isFinite(farM)) return { mode: "alert", level: reserveLevel, why: "far" };
  const rth = rthLevel(model, need);
  if (rth == null) return { mode: "alert", level: reserveLevel, why: "unknown" };
  if (rth > model.full) return { mode: "alert", level: reserveLevel, why: "fuel" };
  return { mode: "rth", level: rth, why: null };
}

/**
 * THE MISSION AHEAD, WALKED: `legs` [{a: {e, n}, b: {e, n}, twKn, idx, sog?}] in a plane, from where she is now, each flown at
 * twKn through the water in the set `drift`; `level0` her level now (or null: the usage is still projected);
 * `homeNeedAt(p)` the energy home from a point (or null where it is unknown). Returns
 *
 *   { used, seconds, levelEnd, turn }
 *
 * `turn` is the FIRST point, stepping FUEL_STEP_M along the route, where her projected level has come down to the
 * RTH point there: {idx, alongM, at: {e, n}, level, rth, seconds} - where the mission will be cut short and she will be
 * sent home, and how long she takes to get there (the preflight at Start says when: preflight.js). Null when the whole
 * mission is flown above it (or her level is unknown).
 */
export function projectMission(model, legs, drift, level0, homeNeedAt) {
  const out = { used: 0, seconds: 0, levelEnd: null, turn: null };
  if (!model || !legs) return out;
  const probe = (at, idx, alongM) => {
    if (out.turn || !Number.isFinite(level0) || !homeNeedAt) return;
    const need = homeNeedAt(at);
    if (!Number.isFinite(need)) return;
    const level = level0 - out.used, rth = rthLevel(model, need);
    if (level <= rth) out.turn = { idx, alongM, at, level, rth, seconds: out.seconds };
  };
  let alongM = 0;
  if (legs.length) probe(legs[0].a, legs[0].idx, 0);
  for (const g of legs) {
    const de = g.b.e - g.a.e, dn = g.b.n - g.a.n, L = Math.hypot(de, dn);
    if (!(L > 0)) continue;
    const u = { e: de / L, n: dn / L };
    // (a leg ordered over the ground - `g.sog` {floorKn, topKn}, 2026-11-29 - takes its length over the order and
    // burns at what the shaft made to hold it: legRun)
    const run = legRun(g.twKn || 0, drift, u, g.sog), gms = run.groundMs;
    const n = Math.max(1, Math.ceil(L / FUEL_STEP_M)), step = L / n;
    for (let k = 1; k <= n; k++) {
      out.used += legEnergy(model, step, run.twKn, gms);
      out.seconds += step / gms;
      alongM += step;
      probe({ e: g.a.e + u.e * step * k, n: g.a.n + u.n * step * k }, g.idx, alongM);
    }
  }
  if (Number.isFinite(level0)) out.levelEnd = level0 - out.used;
  return out;
}

/**
 * THE PASSAGE'S FUEL, LEG BY LEG (Andy, 2026-10-12, step 4 of the long-transit plan: "fuel stops with a per-leg check
 * that each arrives with 20%", the reserve since). `legs` [{lengthM}] - the passage cut at its fuel stops - each flown at `twKn` through
 * still water (a passage's set is not known days ahead); the first from `level0` (her level now, or null: a full tank),
 * each after a fuel stop from a FULL tank. Per leg:
 *
 *   { start, used, arrive, ok, reachM, hours, arriveFrac }
 *
 * `ok`: she arrives with the reserve (floor + the RTH reserve). `reachM`: how far she goes before she is down to it -
 * where, on a leg that fails, a fuel stop has to come first. `arriveFrac` is the arrival as a fraction of the usable
 * span (the card's percent). Null when the speed is not known.
 *
 * `harbor` {kn, m} - the plan's harbor speed (the knots she runs at in a ring, zoneKey's) and its radius: each leg runs
 * from a port to a port, so up to `m` at each end of it is in a ring, and that stretch is charged at the DEARER per-meter
 * burn of the two speeds. In still water a slower speed burns less a mile on every shipped diesel file, so this changes
 * nothing but where the passage itself is flown slow and the harbor speed slower still; and the time in the rings, at the
 * harbor speed, is in `hours`. Null or absent: one speed, as before.
 *
 * THE WEATHER (`wind`; the operator, 2026-12-28: "allow for the wind in the fuel"). `wind[i]` is leg i's pieces of the
 * forecast, [{at, m, u, drift}], in the order sailed and not overlapping (passagewx.js wxLay): `m` meters starting
 * `at` meters into the leg, sailed along the unit vector `u` {e, n} in the leeway `drift` {e, n} m/s the simulator
 * would set her by there. A piece is charged WHAT IT COSTS HER OVER STILL WATER at the speed she sails it - the fuel
 * for its length over the ground she makes good in it, at the burn of her speed through the water (legRun) - AND IS
 * NEVER CREDITED: a piece that helps her adds nothing, so no forecast is counted on to arrive with the reserve.
 * `used`, `arrive`, `ok`, `arriveFrac` and `hours` then carry the charge, `reachM` is walked through the pieces, and
 * the leg says what was charged: `wind` (the energy), `windS` (the seconds) and `windM` (the meters it cost her on).
 * `sog` {floorKn, topKn}: the passage's speed is ordered over the ground, so a piece on her nose costs fuel and no
 * time (legRun). A leg with no `wind[i]` is still water, exactly as before, and carries none of the three.
 */
export function passageFuel(model, legs, twKn, level0, harbor, wind, sog) {
  const ms = (twKn || 0) * FUEL_KN_MS;
  if (!model || !(ms > 0) || !legs) return null;
  const perM = legEnergy(model, 1, twKn, ms);
  const hKn = harbor && harbor.kn > 0 && harbor.m > 0 ? harbor.kn : null, hMs = hKn ? hKn * FUEL_KN_MS : 0;
  const perRing = hKn ? Math.max(perM, legEnergy(model, 1, hKn, hMs)) : perM;
  const reserveLevel = model.floor + model.reserve, span = model.full - model.floor;
  return legs.map((g, i) => {
    const start = i === 0 && Number.isFinite(level0) ? Math.min(level0, model.full) : model.full;
    const L = g.lengthM || 0, ringed = hKn ? Math.min(L, 2 * harbor.m) : 0;
    const pieces = wind && Array.isArray(wind[i]) ? wind[i] : null;
    // (in a ring she sails at the harbor speed where that is the slower; half of what is ringed lies at each end)
    const w = pieces ? windCharge(model, pieces, L, twKn, ringed ? { kn: Math.min(twKn, hKn), m: ringed / 2 } : null, sog) : null;
    const still = perM * (L - ringed) + perRing * ringed, used = w ? still + w.used : still, arrive = start - used;
    const base = Math.max(perM, perRing), stillHours = ((L - ringed) / ms + (ringed ? ringed / Math.min(ms, hMs) : 0)) / 3600;
    const out = {
      start, used, arrive, ok: arrive >= reserveLevel,
      reachM: !(start > reserveLevel) ? 0 : w && w.spans.length ? reachThrough(start - reserveLevel, base, w.spans)
                                                                : (start - reserveLevel) / base,
      hours: w ? stillHours + w.seconds / 3600 : stillHours,
      arriveFrac: span > 0 ? (arrive - model.floor) / span : null,
    };
    if (w) { out.wind = w.used; out.windS = w.seconds; out.windM = w.meters; }
    return out;
  });
}

/**
 * WHAT THE WEATHER'S PIECES COST A LEG OF `L` METERS OVER STILL WATER (passageFuel's `wind`): {used, seconds, meters,
 * spans}. Each piece is clipped to the leg and cut where a harbor ring ends (`ring` {kn, m}: the first and the last
 * `m` meters are sailed at `kn`; null for none), and each span is charged the energy and the time by which legRun's
 * run in its leeway exceeds still water at the same speed - never less than nothing. `spans` [{at, m, extra}] are the
 * spans that cost energy, `extra` a meter, for the walk to the reserve (reachThrough).
 */
function windCharge(model, pieces, L, twKn, ring, sog) {
  const spans = [];
  let used = 0, seconds = 0, meters = 0;
  for (const p of pieces) {
    if (!p || !p.drift || !p.u || !(p.m > 0)) continue;
    const a = Math.max(0, p.at), b = Math.min(L, p.at + p.m);
    if (!(b > a)) continue;
    const clamp = (x) => Math.min(b, Math.max(a, x));
    const cuts = ring ? [a, clamp(ring.m), clamp(L - ring.m), b] : [a, b];
    for (let c = 1; c < cuts.length; c++) {
      const m = cuts[c] - cuts[c - 1], mid = (cuts[c] + cuts[c - 1]) / 2;
      if (!(m > 0)) continue;
      const kn = ring && (mid < ring.m || mid > L - ring.m) ? ring.kn : twKn, ms = kn * FUEL_KN_MS;
      const run = legRun(kn, p.drift, p.u, sog);
      const extra = Math.max(0, legEnergy(model, 1, run.twKn, run.groundMs) - legEnergy(model, 1, kn, ms));
      const slower = Math.max(0, 1 / Math.max(FUEL_MIN_GROUND_MS, run.groundMs) - 1 / Math.max(FUEL_MIN_GROUND_MS, ms));
      used += extra * m;
      seconds += slower * m;
      if (extra > 0) { meters += m; spans.push({ at: cuts[c - 1], m, extra }); }
    }
  }
  return { used, seconds, meters, spans };
}

/** How far `budget` of energy takes her at `base` a meter, through `spans` [{at, m, extra}] that cost `extra` a meter
 *  more, in order along the leg; past the last of them she goes on at `base`. */
function reachThrough(budget, base, spans) {
  let pos = 0, left = budget;
  for (const s of spans) {
    const gap = Math.max(0, s.at - pos);
    if (left <= gap * base) return pos + left / base;
    left -= gap * base;
    pos += gap;
    const m = Math.max(0, s.at + s.m - pos), rate = base + s.extra;
    if (left <= m * rate) return pos + left / rate;
    left -= m * rate;
    pos += m;
  }
  return pos + left / base;
}

/**
 * WHAT THE MONITOR DOES ON THIS FRAME, given her level, the RTH point, and the console's state. Pure; the page acts on
 * it. `o`: {level, rth, model, armed, estop, behavior, atHome, acted, said, override}. `acted` is the page's latch: the
 * console has already sent her home for this crossing, or found her already going. `said`: the page has already SAID
 * this crossing (its alert) - which re-arms as `acted` does (2026-11-10 review: a crossing said where she could not be
 * sent - disarmed at the dock, a window that does not supervise - was never re-armed, and the page's "already said"
 * then swallowed her next alert, the 20% reserve out of range included, whose alert is the monitor's whole answer).
 *
 *   { state: "unknown" | "ok" | "near" | "reached" | "override", send, latch, rearm }
 *
 * ⚠ `o.override` - THE ENERGY OVERRIDE IS ON, AND NOTHING IS MONITORED (Andy, 2026-11-10: "energy over-ride failed in
 * the running instance"). It was judged as a LEVEL: the console reports a full pack under it, a battery hull is watched
 * against the RTH point at any range (fuelWatch), and past the reach of a full pack that point stands ABOVE full - so
 * 3.46 nm from home, with the override on, a full reading was "reached" and the console sent her home over the Go-To
 * she was flying. The state is its own ("override": the card and the pill say NOT MONITORED off it), never a send, and
 * the latch is DROPPED (`rearm`) - so the frame the override goes off is judged as a first look, with her real level.
 *
 *   send  - command the RTH now: reached, not yet acted on, armed, no E-STOP, not at home, and not already going home
 *           ("rth") nor in the guard's in-extremis escape ("escape" - the RTH waits for the operator's next command
 *           there, as the end-of-plan chain does).
 *   latch - the crossing is answered: sent now, or already on her way home.
 *   rearm - back above the RTH point by FUEL_REARM_FRAC of the span (refueled, a nearer home): the next crossing is
 *           acted on again. Under the override, always (below).
 *
 * `o.alertOnly` (fuelWatch's "alert": home out of range, `rth` the reserve itself): reached, it is never a send - the
 * alert IS the answer, so it latches at once and re-arms as above. The latch is not dropped when the rule changes: a
 * boat alerted at 20% out of range that then comes into range is already below the RTH point, and the console does not
 * override the port the operator chose with an RTH of its own; refueled, she re-arms.
 */
export function rthDecision(o) {
  const res = { state: "unknown", send: false, latch: false, rearm: false };
  const m = o && o.model;
  if (!m) return res;
  if (o.override) { res.state = "override"; res.rearm = true; return res; }
  if (!Number.isFinite(o.level) || !Number.isFinite(o.rth)) return res;
  const span = m.full - m.floor;
  if (o.level > o.rth) {
    res.state = o.level <= o.rth + FUEL_NEAR_FRAC * span ? "near" : "ok";
    res.rearm = (!!o.acted || !!o.said) && o.level > o.rth + FUEL_REARM_FRAC * span;
    return res;
  }
  res.state = "reached";
  if (o.acted) return res;
  if (o.alertOnly) { res.latch = true; return res; }
  if (o.behavior === "rth") { res.latch = true; return res; }
  res.send = !!o.armed && !o.estop && !o.atHome && o.behavior !== "escape";
  res.latch = res.send;
  return res;
}
