// static/js/units.js — the DISPLAY EDGE for distances and durations.
//
// THIS MODULE OWNS `distUnit`. It is the one piece of operator preference that a pure
// formatter needs, and keeping it here rather than in the shared state module is the whole
// point: the value and the only functions entitled to read it live in one file, so nothing
// else can drift from it. The page sets it through setDistUnit() and asks with distUnit().
//
// THE SCOPE DECISIONS BELOW ARE SETTLED - DO NOT WIDEN THEM. Canonical is METERS
// everywhere: vessel files, the mission store, the wire, every calculation. The operator's
// choice is applied HERE, at the display edge, exactly like the feet on chart tiles and the
// nm on the AIS card. SHORT distances (line spacing, buffers, draft, depths, the LINES
// table) always read in METERS - 25 m of spacing is 0.0135 nm, which is unusable - and the
// AIS card reads nm ALWAYS, because its contact list has never been anything else.
// fmtDist() is THE formatter for a long distance; a new readout that hand-rolls its own
// divide-by-1000 kilometer string beside it will not follow the pill.
// (tests/units_toggle.js checks none has crept back in.)
//
// ⚠ THE PILL IS A UNIT SYSTEM, METRIC OR SAE (Andy, 2026-10-17: "Change Distance pill to Metric/SAE and add fuel levels to
// the changeover so we get liters or gallons along with kilometers or miles" - and, asked, NAUTICAL miles on the SAE side,
// the charts', the AIS card's and every knot's mile). METRIC: long distances in km, fuel in liters. SAE: long distances in
// nm, fuel in US gallons (L_PER_GAL). The stored value is still "km" / "nm" - a preference saved before this reads the same
// - and unitLabel() names it on the pill. fmtVol() is THE formatter for a fuel volume, as fmtDist() is for a distance; the
// short distances, the AIS card and the battery's volts are unchanged.

export const M_PER_NM = 1852;                  // one definition, shared with the AIS helpers
export const L_PER_GAL = 3.785411784;          // the US gallon

let _distUnit = "km";                          // module-private; reach it via the accessors

export function distUnit(){ return _distUnit; }
// Returns the normalized value actually adopted, so a caller does not have to re-derive it.
export function setDistUnit(u){
  _distUnit = (u === "nm") ? "nm" : "km";
  return _distUnit;
}

export function fmtDist(m, dp){
  if(m==null) return "--";
  if(m < 1000) return Math.round(m)+" m";      // short stays METRIC in both modes
  const d = dp==null ? 2 : dp;
  return _distUnit==="nm" ? (m/M_PER_NM).toFixed(d)+" nm" : (m/1000).toFixed(d)+" km";
}

/** The pill's word for the unit system `u` (the stored "km" / "nm"): METRIC or SAE. */
export function unitLabel(u){ return (u === undefined ? _distUnit : u) === "nm" ? "SAE" : "METRIC"; }

/** A fuel volume of `l` LITERS in the operator's system: liters (METRIC) or US gallons (SAE). Under 10, to a tenth;
 *  from 10, whole - or to `dp` places where a caller needs two numbers that must not read equal (the low-fuel alert). */
export function fmtVol(l, dp){
  if(l == null || !Number.isFinite(+l)) return "--";
  const v = _distUnit === "nm" ? +l / L_PER_GAL : +l;
  const s = dp != null ? v.toFixed(dp) : Math.abs(v) < 10 ? v.toFixed(1) : String(Math.round(v));
  return s + (_distUnit === "nm" ? " gal" : " L");
}

// The AIS card's own range formatter: ALWAYS nautical miles, never the pill (see above).
export function fmtNm(m){ const nm=m/1852; return nm<10 ? nm.toFixed(1) : ""+Math.round(nm); }

// nm <-> km at the display edge. The WIRE stays in kilometers: /api/ais/radius still takes
// `km`, AIS_SHOW_RADIUS_KM and the --ais-radius-km / --ais-collect-km flags are unchanged,
// and every wire field is still named _km. That is why the flags keep their names.
export function nmFromKm(km){ return km * 1000 / M_PER_NM; }
export function kmFromNm(nm){ return nm * M_PER_NM / 1000; }
// A range as a display FIELD holds it: a tenth of a mile below 10 nm, whole miles above - the contact
// list's own rule (fmtNm above), so a range under 10 nm can be set and read as finely as the list reports
// one. (2026-09-30: whole miles would have shown 5 km as "3", which is 5.56 km - a range on the card that
// is not the one in force. The card's default is 5 nm, which reads 5 either way.)
export function nmField(nm){ return nm < 10 ? Math.round(nm * 10) / 10 : Math.round(nm); }
export function nmRound(km){ return nmField(nmFromKm(km)); }     // km -> nm, as a display field shows it

// --- durations ------------------------------------------------------------------------
export function fmtETA(sec){ sec=Math.max(0,Math.round(sec)); const m=Math.floor(sec/60), s=sec%60;
  return m>0 ? m+"m "+String(s).padStart(2,"0")+"s" : s+"s"; }
// A SPAN IN THE PAGE'S OWN WORDS (2026-12-11; the review of 2026-11-29, finding 46): "7 min", "1 h 5 min", "2 h", "under
// a minute" - as the plan's waits say theirs (waitDur in asv.html), not "7m" and "1h 05m" beside meters and knots. Whole
// minutes first, then the hours in them: the hour and its minutes were rounded apart, so 1 h 59 min 30 s read "1h 60m"
// and 59 min 40 s "60m". Not a number reads "--", never a span ("<1m" for NaN, "Infinityh NaNm" for Infinity before).
export function fmtDur(sec){
  if(!Number.isFinite(sec)) return "--";
  const m = Math.max(0, Math.round(sec / 60)), h = Math.floor(m / 60), mm = m % 60;
  return m < 1 ? "under a minute" : h ? h + " h" + (mm ? " " + mm + " min" : "") : mm + " min";
}
export function fmtMS(s){ s=Math.max(0,Math.round(s)); return Math.floor(s/60)+":"+String(s%60).padStart(2,"0"); }

// --- position -------------------------------------------------------------------------
export function fmtLL(lat, lon){                 // decimal degrees (5 dp ≈ 1 m)
  const f=(v,pos,neg)=> `${Math.abs(v).toFixed(5)}° ${v>=0?pos:neg}`;
  return `${f(lat,'N','S')}  ${f(lon,'E','W')}`;
}
