// static/js/preflight.js - THE PREFLIGHT AT START: what the console asks before the operator's Start sends her.
//
// Item 1 of the corrective plan of 2026-12-21, priority 1 ("runs that start unsafely or run blind"): "Preflight at Start.
// Ask before starting when HOME is open water, the plan needs more than one tank, or a ROC sits on land. Name the number
// of sorties and when the low-fuel return will fire, day or night." Where: "Start path and the fuel card".
// The finding behind it, from the watches of the T01 Wilkinson Basin run of 19-20 Dec: "T01 started needing about 18 to 23
// tanks, with an open-water HOME and an inland ROC." Its HOME was open water 21 km off the Outer Cape, and a staged
// Mothership ROC sat at 42.14 N 75.10 W, in New York State: "Confirmed as HOME, it would send her inland."
//
// FOUR CHECKS, each read from what the console already models:
//   1. HOME AT A SHORE (homePlace). HOME is at a shore when the chart that was read has land, a shoreline, an islet or a
//      dock within HOME_SHORE_M of it - the harbor ring's own radius round a port or home end (speedzones.js
//      HARBOR_M_DEFAULT), measured from the shore the speed-law layer reads (SHORE_ROLES, DOCK_ROLES). Within that of a
//      port on the list or the berth it is at a port. Past it, on the chart, it is OPEN WATER; inside the chart's land
//      area it is ON LAND; off the chart that was read, and at no port, it is NOT CHECKED. All three are asked.
//   2. MORE THAN ONE TANK (sortiesOf, sortieWalk). The card's own walk of the mission (asv.html fuelProjection, fuel.js
//      projectMission) and its low-fuel rule, flown sortie by sortie: the first from her level to the point where the
//      low-fuel return fires (the floor, the 20% reserve and the energy home from there); each later one from a full tank
//      at HOME, out to where the last one turned and on until the return fires again. More than one sortie is asked. A
//      battery hull is counted the same way in charges of its pack, as fuel.js models it.
//   3. A ROC ON LAND (rocFindings). A SHORE ROC is a fixed antenna on land by design: its ARRIVAL POINT, the HOME it gives,
//      is what must be in the water. A SHIP ROC must be in the water itself, and so must its arrival point. Every ROC is
//      read, staged ones too - one Confirm makes one HOME. A point inside the chart's land area is ON LAND; one off the
//      chart that was read is NOT CHECKED, said with its distance from her. Both are asked.
//   4. WHEN THE LOW-FUEL RETURN FIRES (lowWhen), always said when the question is asked: the clock time the card's walk
//      reaches the point, her place there, and day or night there and then (sunElevationDeg, the sun's height; day above
//      the sunrise and sunset height of -0.833 deg, civil twilight to -6 deg, night below).
//
// IT ASKS AND COMMANDS NOTHING. The page asks it only on the operator's own Start (asv.html startRun, the Start button);
// Confirm starts her as Start always did, Cancel sends nothing. Every function here is PURE: the page hands in the chart,
// HOME, the ROCs, the fuel model and the card's walk, and the words are made with the page's own formatters.

import { distTo, planeFrame } from "./geodesy.js";
import { dSeg, eachRing, eachPath, eachPoint, ptInGeom } from "./geometry.js";
import { SHORE_ROLES, DOCK_ROLES, HARBOR_M_DEFAULT } from "./speedzones.js";
import { FUEL_RESERVE_FRAC, FUEL_STEP_M, legEnergy, legRun } from "./fuel.js";

export const PREFLIGHT = Object.freeze({
  /** HOME within this of the chart's shore, a dock, a port on the list or the berth is at a shore; past it, open water. */
  HOME_SHORE_M: HARBOR_M_DEFAULT,
  /** The sun's height at sunrise and sunset, deg (its upper edge on the horizon, with the air's refraction). */
  SUN_RISE_DEG: -0.833,
  /** The end of civil twilight, deg: below it, night. */
  SUN_CIVIL_DEG: -6,
});

/** The dialog's title. */
export const PREFLIGHT_TITLE = "Preflight at Start";

/** Start's own question, word for word (asv.html startRun asks it when the preflight does not; tests/preflight_start.js). */
export const START_WORDS = "The transit is planned clear of ENC obstacles (green path). Confirm the routed path looks safe and no uncharted obstacle is in the way.";

const SHORE_PICK = new Set([...SHORE_ROLES, ...DOCK_ROLES]);
const fin = (x) => typeof x === "number" && Number.isFinite(x);
const okLL = (p) => !!p && fin(p.lat) && fin(p.lon);

/** Does the chart that was read cover `p`: inside its box and in no square of it that no chart covers? */
export function chartCovers(chart, p) {
  const b = chart && chart.box;
  if (!b || !okLL(p) || !(p.lat >= b.S && p.lat <= b.N && p.lon >= b.W && p.lon <= b.E)) return false;
  return !(chart.unread || []).some((u) => p.lat >= u.S && p.lat <= u.N && p.lon >= u.W && p.lon <= u.E);
}

/** Is `p` inside the chart's land area (a "land" feature's polygon, its holes read even-odd)? */
export function onLand(features, p) {
  for (const f of features || []) if (f && f.role === "land" && f.geometry && ptInGeom(p.lat, p.lon, f.geometry)) return true;
  return false;
}

/** Meters from `p` to the nearest charted shore or dock (SHORE_ROLES, DOCK_ROLES), or Infinity when the chart has none. */
export function nearestShoreM(features, p) {
  const fr = planeFrame(p), q = { e: 0, n: 0 };
  let best = Infinity;
  const line = (cs) => {
    let a = null;
    for (const c of cs) { const b = fr.toEN({ lat: c[1], lon: c[0] }); if (a) { const d = dSeg(q, a, b); if (d < best) best = d; } a = b; }
  };
  for (const f of features || []) {
    if (!f || !f.geometry || !SHORE_PICK.has(f.role)) continue;
    eachRing(f.geometry, line);
    eachPath(f.geometry, line);
    eachPoint(f.geometry, (c) => { const b = fr.toEN({ lat: c[1], lon: c[0] }), d = Math.hypot(b.e, b.n); if (d < best) best = d; });
  }
  return best;
}

/**
 * CHECK 1: where HOME is - {at, m, name}:
 *   "shore"   a charted shore or dock within HOME_SHORE_M (`m` the distance to it)
 *   "port"    within HOME_SHORE_M of a port on the list or the berth (`name`)
 *   "open"    on the chart, no shore within HOME_SHORE_M (`m` the nearest on the chart that was read, or Infinity)
 *   "land"    inside the chart's land area
 *   "unknown" off the chart that was read, and at no port
 *   "none"    no HOME set
 * `places` [{name, lat, lon}]: the ports on the list and the berth.
 */
export function homePlace(home, chart, places) {
  if (!okLL(home)) return { at: "none" };
  const covered = chartCovers(chart, home);
  if (covered && onLand(chart.features, home)) return { at: "land" };
  let port = null;
  for (const q of places || []) {
    if (!okLL(q)) continue;
    const m = distTo(home, q);
    if (m <= PREFLIGHT.HOME_SHORE_M && (!port || m < port.m)) port = { m, name: q.name || "" };
  }
  if (covered) {
    const m = nearestShoreM(chart.features, home);
    if (m <= PREFLIGHT.HOME_SHORE_M) return { at: "shore", m };
    if (port) return { at: "port", m: port.m, name: port.name };
    return { at: "open", m };
  }
  return port ? { at: "port", m: port.m, name: port.name } : { at: "unknown" };
}

/**
 * CHECK 3: every ROC with a point that is on land or not checked - [{id, name, kind, status, home, what, at, m}]. `what`
 * is "ship" (a ship ROC's own position) or "arrival" (its arrival point, the HOME it gives); `at` "land" or "unread";
 * `m` its distance from her (`here`), or null. One line a ROC: a ship's own position is read first.
 */
export function rocFindings(rocs, chart, homeId, here) {
  const out = [];
  for (const r of rocs || []) {
    if (!r) continue;
    const pts = [];
    if (r.kind === "ship" && okLL(r)) pts.push({ what: "ship", p: { lat: r.lat, lon: r.lon } });
    if (okLL(r.arrival)) pts.push({ what: "arrival", p: r.arrival });
    for (const q of pts) {
      const at = !chartCovers(chart, q.p) ? "unread" : onLand(chart.features, q.p) ? "land" : null;
      if (!at) continue;
      out.push({ id: r.id, name: r.name || r.id, kind: r.kind === "ship" ? "ship" : "shore", status: r.status === "active" ? "active" : "staged",
                 home: homeId != null && r.id === homeId, what: q.what, at, m: okLL(here) ? distTo(here, q.p) : null,
                 lat: q.p.lat, lon: q.p.lon });
      break;
    }
  }
  return out;
}

/** The most times the sortie walk asks the way home over a whole plan (its stride is the plan's length over this). */
export const SORTIE_ASKS = 2000;

/**
 * THE SORTIES, WALKED as the low-fuel rule flies them: from `level0` (null: a full tank) along `legs` (fuel.js
 * projectMission's: {a, b, twKn, sog?} in a plane, in the set `drift`), on until her level comes down to the RTH point -
 * the floor, the reserve and `homeNeedAt(p)`, the energy home from there - then home to refuel and back out to that point
 * from a full tank (the same energy again: the console's Continue rejoins a survey where she broke off), on until it fires
 * again, to the plan's end. The energy is walked at FUEL_STEP_M, as projectMission walks it; the way home is asked every
 * `strideM` (at least FUEL_STEP_M), so a return is found up to a stride late. A point she cannot reach from a full tank
 * and come home from with the reserve ends the count: Infinity. {sorties, turns: [{alongM, need}]}
 */
export function sortieWalk(model, legs, drift, level0, homeNeedAt, strideM) {
  const out = { sorties: 1, turns: [] };
  if (!model || !Array.isArray(legs) || typeof homeNeedAt !== "function") return out;
  const reserve = model.floor + model.reserve, stride = Math.max(FUEL_STEP_M, strideM || 0);
  let level = fin(level0) ? Math.min(level0, model.full) : model.full, along = 0, nextAsk = 0;
  for (const g of legs) {
    const de = g.b.e - g.a.e, dn = g.b.n - g.a.n, L = Math.hypot(de, dn);
    if (!(L > 0)) continue;
    const u = { e: de / L, n: dn / L }, run = legRun(g.twKn || 0, drift || { e: 0, n: 0 }, u, g.sog);
    const n = Math.max(1, Math.ceil(L / FUEL_STEP_M)), step = L / n;
    for (let k = 1; k <= n; k++) {
      level -= legEnergy(model, step, run.twKn, run.groundMs);
      along += step;
      if (along < nextAsk) continue;
      nextAsk = along + stride;
      const need = homeNeedAt({ e: g.a.e + u.e * step * k, n: g.a.n + u.n * step * k });
      if (!fin(need) || level > reserve + need) continue;
      out.turns.push({ alongM: along, need });
      level = model.full - need;
      if (level <= reserve + need) { out.sorties = Infinity; return out; }
      out.sorties++;
    }
  }
  return out;
}

/**
 * CHECK 2: the sorties the plan needs, off the card's walk `P` (fuel.js projectMission: used, turn; `home`, the way home
 * from its end when End of plan is RTH; and `walk` {legs, drift, needAt}, the legs it walked and its own ask of the way
 * home, asv.html fuelProjection) from her level `level0` (null when it is not known: counted from a full tank). Null with
 * no model or no plan. {need, usable, tanks, sorties, turns, exact}:
 *   need     what the plan takes, End of plan's return home included
 *   usable   one tank (or charge) above the 20% reserve
 *   tanks    need / usable
 *   sorties  sortieWalk's count (Infinity: a full tank does not reach the work and back); whole tanks with no walk
 *   exact    her level known and the plan walked
 */
export function sortiesOf(model, P, level0) {
  if (!model || !P || !P.legs) return null;
  const usable = model.full - model.floor - model.reserve;
  const homeEnd = P.home && fin(P.home.need) ? P.home.need : 0;
  const need = (P.used || 0) + homeEnd;
  const tanks = usable > 0 ? need / usable : Infinity;
  const W = P.walk;
  if (!W || !Array.isArray(W.legs)) return { need, usable, tanks, sorties: Math.max(1, Math.ceil(tanks - 1e-9)), turns: 0, exact: false };
  const total = W.legs.reduce((m, g) => m + Math.hypot(g.b.e - g.a.e, g.b.n - g.a.n), 0);
  const w = sortieWalk(model, W.legs, W.drift, level0, W.needAt, total / SORTIE_ASKS);
  return { need, usable, tanks, sorties: w.sorties, turns: w.turns.length, exact: fin(level0) };
}

// ── THE SUN ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const RAD = Math.PI / 180;
/**
 * The sun's height above the horizon, deg, at epoch `tMs` and {lat, lon} - NOAA's solar position equations (the Solar
 * Calculator's: the sun's mean longitude and anomaly, the equation of center, the obliquity and the equation of time), no
 * refraction. Good to well under a minute of sunrise and sunset at these latitudes (tests/preflight_start.js 1).
 */
export function sunElevationDeg(tMs, lat, lon) {
  const jd = tMs / 86400000 + 2440587.5, T = (jd - 2451545) / 36525;
  const L0 = ((280.46646 + T * (36000.76983 + T * 0.0003032)) % 360 + 360) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T), Mr = M * RAD;
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * Mr) * (0.019993 - 0.000101 * T)
          + Math.sin(3 * Mr) * 0.000289;
  const om = (125.04 - 1934.136 * T) * RAD;
  const lam = (L0 + C - 0.00569 - 0.00478 * Math.sin(om)) * RAD;
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = (eps0 + 0.00256 * Math.cos(om)) * RAD;
  const decl = Math.asin(Math.sin(eps) * Math.sin(lam));
  const y = Math.tan(eps / 2) ** 2, L0r = L0 * RAD;
  const eqMin = 4 / RAD * (y * Math.sin(2 * L0r) - 2 * e * Math.sin(Mr) + 4 * e * y * Math.sin(Mr) * Math.cos(2 * L0r)
                           - 0.5 * y * y * Math.sin(4 * L0r) - 1.25 * e * e * Math.sin(2 * Mr));
  const utcMin = (((tMs % 86400000) + 86400000) % 86400000) / 60000;
  const tst = ((utcMin + eqMin + 4 * lon) % 1440 + 1440) % 1440;
  const ha = (tst / 4 - 180) * RAD, phi = lat * RAD;
  const cz = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha);
  return 90 - Math.acos(Math.max(-1, Math.min(1, cz))) / RAD;
}
/** "day" | "twilight" | "night" for a height of the sun, deg. */
export function sunPhase(elevDeg) {
  return elevDeg > PREFLIGHT.SUN_RISE_DEG ? "day" : elevDeg > PREFLIGHT.SUN_CIVIL_DEG ? "twilight" : "night";
}

/**
 * CHECK 4: when the low-fuel return fires. `o` {now, model, P, level, override, hasHome, turnMode, turnLL}: the card's walk
 * and where its point lies (`turnLL`), and fuel.js fuelWatch's mode there ("rth", or "alert": home out of range, no return
 * sent). {state, ...}: "fires" with {mode, t, s, lat, lon, elev, phase, alongM}; "none" with {levelEnd} (she flies the
 * plan above it); "override", "unknown" (her level not reported), "nohome", "nomodel", "noplan".
 */
export function lowWhen(o) {
  if (!o || !o.model) return { state: "nomodel" };
  if (o.override) return { state: "override" };
  if (!fin(o.level)) return { state: "unknown" };
  if (!o.hasHome) return { state: "nohome" };
  const P = o.P;
  if (!P || !P.legs) return { state: "noplan" };
  if (!P.turn || !okLL(o.turnLL)) {
    const homeEnd = P.home && fin(P.home.need) ? P.home.need : 0;
    return { state: "none", levelEnd: fin(P.levelEnd) ? P.levelEnd - homeEnd : null, home: homeEnd > 0 };
  }
  const s = fin(P.turn.seconds) ? P.turn.seconds : 0, t = o.now + s * 1000;
  const elev = sunElevationDeg(t, o.turnLL.lat, o.turnLL.lon);
  return { state: "fires", mode: o.turnMode === "alert" ? "alert" : "rth", t, s, lat: o.turnLL.lat, lon: o.turnLL.lon,
           elev, phase: sunPhase(elev), alongM: P.turn.alongM };
}

/**
 * ALL FOUR, and whether to ask. `inp` {now, here, home, chart {features, box, unread}, places, rocs, homeId, model, P,
 * level, override, turnMode, turnLL}. {ask, home, homeAsk, fuel, fuelAsk, kind, rocs, low}.
 */
export function preflightFind(inp) {
  const i = inp || {};
  const home = homePlace(i.home, i.chart, i.places);
  const homeAsk = home.at === "open" || home.at === "land" || home.at === "unknown";
  const fuel = sortiesOf(i.model, i.P, i.level);
  const fuelAsk = !!fuel && fuel.sorties > 1;
  const rocs = rocFindings(i.rocs, i.chart, i.homeId, i.here);
  const low = lowWhen({ now: i.now, model: i.model, P: i.P, level: i.level, override: i.override, hasHome: okLL(i.home),
                        turnMode: i.turnMode, turnLL: i.turnLL });
  return { ask: homeAsk || fuelAsk || rocs.length > 0, home, homeAsk, fuel, fuelAsk, rocs, low,
           kind: i.model ? i.model.kind : null, unit: i.model ? i.model.unit : null,
           model: i.model ? { full: i.model.full, floor: i.model.floor, reserve: i.model.reserve } : null };
}

const llSay = (lat, lon) => Math.abs(lat).toFixed(2) + (lat >= 0 ? " N " : " S ") + Math.abs(lon).toFixed(2) + (lon >= 0 ? " E" : " W");
const one = (x) => (Math.round(x * 10) / 10).toFixed(1);

/**
 * THE QUESTION'S WORDS. `fmt` the page's formatters: {dist(m), vol(level), when(epoch ms), dur(s)} - fmtDist, fuelFmt,
 * dateHMS and fmtDur. A line for each check that asks, then the low-fuel return, then Start's own question.
 */
export function preflightSay(f, fmt) {
  const lines = [];
  const fuelHull = f.kind !== "battery";
  const tank = fuelHull ? "tank" : "charge", tanks = fuelHull ? "tanks" : "charges";
  const ret = fuelHull ? "low-fuel return" : "low-battery return";
  const pct = (x) => (f.model && f.model.full > f.model.floor ? Math.round(100 * (x - f.model.floor) / (f.model.full - f.model.floor)) : null);
  const h = f.home;
  if (h.at === "open")
    lines.push("HOME is open water: no charted shore or dock within " + fmt.dist(PREFLIGHT.HOME_SHORE_M) + " of it ("
      + (fin(h.m) ? "the nearest on the chart that was read is " + fmt.dist(h.m) + " off" : "none on the chart that was read")
      + "). The " + ret + " and End of plan's RTH both go to HOME.");
  else if (h.at === "land")
    lines.push("HOME is on land, inside the chart's land area. A return there is held off at the nearest clear water, or refused.");
  else if (h.at === "unknown")
    lines.push("HOME is off the chart that was read and at no port on the list, so it is not checked for a shore.");
  const s = f.fuel;
  if (f.fuelAsk) {
    const head = "The plan needs more than one " + tank + ": about " + fmt.vol(s.need) + ", " + one(s.tanks) + " " + tanks
      + " above the " + Math.round(FUEL_RESERVE_FRAC * 100) + "% reserve.";
    if (!fin(s.sorties))
      lines.push(head + " A full " + tank + " does not take her from HOME out to where a " + ret + " fires and back with the reserve,"
        + " so the plan cannot be flown in sorties from this HOME.");
    else if (!s.exact)
      lines.push(head + " About " + s.sorties + " sorties, counted from a full " + tank + ": her level is not known.");
    else
      lines.push(head + " About " + s.sorties + " sorties, each ending "
        + (f.low && f.low.state === "fires" && f.low.mode === "alert" ? "at the reserve with an alert only: home is out of range." : "in the " + ret + " to HOME."));
  }
  for (const r of f.rocs) {
    const who = "ROC " + r.name + " (" + r.kind + ", " + r.status + (r.home ? ", HOME" : "") + ")";
    const what = r.what === "ship" ? who + " is" : who + "'s arrival point is";
    lines.push(what + (r.at === "land" ? " on land, inside the chart's land area."
      : " off the chart that was read" + (fin(r.m) ? ", " + fmt.dist(r.m) + " from her" : "") + ", at " + llSay(r.lat, r.lon)
        + ", so it is not checked for land.")
      + (r.home ? " It is HOME now." : " Made HOME, the " + ret + " would go there."));
  }
  const L = f.low;
  if (L) {
    const Ret = ret.charAt(0).toUpperCase() + ret.slice(1);
    if (L.state === "fires") {
      const sun = L.phase === "day" ? "in daylight"
        : (L.phase === "night" ? "at night" : "in twilight") + " (the sun " + Math.round(-L.elev) + " degrees below the horizon)";
      lines.push((L.mode === "alert" ? "The " + (fuelHull ? "low-fuel" : "low-battery") + " alert" : "The " + ret)
        + " is expected at " + fmt.when(L.t) + ", in " + fmt.dur(L.s) + ", " + sun + ", at " + llSay(L.lat, L.lon) + "."
        + (L.mode === "alert" ? " Home is out of range there, so no return is sent." : ""));
    } else if (L.state === "none")
      lines.push("No " + ret + " is expected on this plan" + (fin(L.levelEnd) ? ": she ends it with " + fmt.vol(L.levelEnd)
        + (pct(L.levelEnd) != null ? " (" + pct(L.levelEnd) + "%)" : "") + (L.home ? " at HOME" : "") : "") + ".");
    else if (L.state === "override") lines.push("The energy override is on: no " + ret + " will fire.");
    else if (L.state === "unknown") lines.push("Her " + (fuelHull ? "fuel" : "battery") + " level is not reported, so the " + ret + " is not monitored.");
    else if (L.state === "nohome") lines.push("No HOME is set, so no " + ret + " can be sent.");
    else if (L.state === "nomodel") lines.push("This vessel's file carries no energy model, so no low-fuel return is monitored.");
    else if (L.state === "noplan") lines.push(Ret + ": not projected, with no plan aboard.");
  }
  return lines.join("\n") + "\n\n" + START_WORDS + "\nConfirm starts her. Cancel sends nothing.";
}

/** What the session log keeps of it (client:preflight): what was found, and the operator's answer ("start" | "cancel",
 *  or null when nothing was found and the question was not asked). */
export function preflightRecord(f, answer) {
  const r2 = (x) => (fin(x) ? Math.round(x * 100) / 100 : null);
  const s = f.fuel, L = f.low || {};
  return {
    asked: !!f.ask, answer: answer || null,
    home: { at: f.home.at, m: fin(f.home.m) ? Math.round(f.home.m) : null, name: f.home.name || null, ask: !!f.homeAsk },
    fuel: s ? { unit: f.unit, need: r2(s.need), usable: r2(s.usable), tanks: r2(s.tanks), sorties: fin(s.sorties) ? s.sorties : "none",
                turns: s.turns, exact: s.exact, ask: !!f.fuelAsk } : null,
    rocs: f.rocs.map((r) => ({ id: r.id, kind: r.kind, status: r.status, home: r.home, what: r.what, at: r.at,
                               km: fin(r.m) ? Math.round(r.m / 100) / 10 : null })),
    low: L.state === "fires" ? { state: L.state, mode: L.mode, t: Math.round(L.t / 1000), s: Math.round(L.s), phase: L.phase,
                                 sun_deg: Math.round(L.elev * 10) / 10, lat: +L.lat.toFixed(4), lon: +L.lon.toFixed(4) }
                             : { state: L.state || null },
  };
}
