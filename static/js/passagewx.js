// Copyright © 2026 University of New Hampshire and contributors
// Portions of this file were generated with AI assistance and reviewed, tested and modified by the author.
//
// THE FORECAST ALONG A PASSAGE: the wind and sea NOAA forecasts in each section for the hour she is expected there,
// the operator's limits judged against it, and what it costs her in fuel.
//
// A passage is sailed a section at a time (coarse.js cutSections: about 20 km each). The console is asked for the
// forecast at the middle of each section at the time she is expected there (asv_console.py fetch_wx_along), and
// answers with the wind, the sea, and the LEEWAY the simulator would set her by on each course the section is sailed
// on. The leeway is the console's to work out: it is the simulator's own law of her hull (asv_console.py leeway_en),
// so what a plan charges for the weather is what the simulator then does to her.
//
// THE CLOCK IS STILL WATER'S. A section's time is its length at the passage's speed, counted from the moment asked:
// the passage's start when it is planned, her position when she is under way. No wait at a fuel stop is counted. The
// forecasts are for spans of one to three hours, and a section takes over an hour, so the minutes a head wind adds do
// not move a section into another forecast.
//
// THE LIMITS WARN AND NEVER REFUSE. Wind limit kn is judged against the forecast's sustained wind and Sea limit m
// against its significant wave height; a gust is shown and not judged. Both are off until set. Where no wave forecast
// covers a section the console estimates the sea from the wind, as the simulator does (`est`): that is shown, and its
// leeway is charged, but it is not a forecast of the sea and is not judged against the limit.
//
// THE FUEL IS CHARGED WHERE THE WEATHER COSTS IT, AND NEVER CREDITED (fuel.js passageFuel's `wind`). A forecast that
// helps her is not counted on to arrive with the reserve.
//
// Every function here is PURE: the page hands in the sections, the answer and the clock, and acts on what comes back
// (asv.html passageWxAsk, sailWxCheck, passageWxSail). Tested without a page by tests/passage_wx.js.

/** Knots to meters per second (fuel.js's figure). */
const KN_MS = 0.514444;
/** Meters to a degree of latitude (fuel.js's, coarse.js's). */
const M_PER_DEG = 111320;

export const WX = Object.freeze({
  MAX_SECTIONS: 48,             // the sections of one ask (asv_console.py WX_ALONG_MAX_PTS)
  COURSE_STEP_DEG: 5,           // a stretch's course is asked to the nearest this
  MAX_COURSES: 12,              // the courses of one section (asv_console.py WX_ALONG_MAX_COURSES)
  REREAD_MS: 30 * 60 * 1000,    // under way it is read again this often (the console keeps a forecast read as long)
  STALE_MS: 90 * 60 * 1000,     // a read older than this no longer charges her fuel
  WIND_MIN_KN: 1, WIND_MAX_KN: 100,     // Wind limit kn
  SEA_MIN_M: 0.1, SEA_MAX_M: 15,        // Sea limit m
});

/** A limit as the operator typed it, or as the plan holds it: a number from `min` to `max` rounded to one part in
 *  `per` (halves up, as asv_console.py _wind_limit_kn and _sea_limit_m round), or null (off) for a blank, and undefined
 *  for anything else, which the field refuses. */
function limitOf(v, min, max, per) {
  if (v == null || (typeof v === "string" && !v.trim())) return null;
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < min || n > max) return undefined;
  return Math.floor(n * per + 0.5) / per;
}
/** Wind limit kn: whole knots from WX.WIND_MIN_KN to WX.WIND_MAX_KN, null for off, undefined for a value refused. */
export function windLimitOf(v) { return limitOf(v, WX.WIND_MIN_KN, WX.WIND_MAX_KN, 1); }
/** Sea limit m: tenths of a meter from WX.SEA_MIN_M to WX.SEA_MAX_M, null for off, undefined for a value refused. */
export function seaLimitOf(v) { return limitOf(v, WX.SEA_MIN_M, WX.SEA_MAX_M, 10); }

/** A course to the nearest WX.COURSE_STEP_DEG, 0 to 355. */
export function courseStep(deg) {
  const s = WX.COURSE_STEP_DEG;
  return ((Math.round(deg / s) * s) % 360 + 360) % 360;
}

/**
 * A section's line as its straight stretches, [{m, u: {e, n}, course}]: each stretch's share of the section's own
 * length (`lengthM`, which the planner measured; the stretches share it out as they lie), its unit vector, and its
 * course in degrees true. A section with no line of its own length is one stretch due north that nothing is asked
 * of: its `course` is null.
 */
export function sectionStretches(c) {
  const line = c ? [c.from, ...(c.via || []), c.to].filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon)) : [];
  const whole = c && c.lengthM > 0 ? c.lengthM : 0, raw = [];
  let sum = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], k = Math.cos((a.lat + b.lat) / 2 * Math.PI / 180);
    const e = (b.lon - a.lon) * M_PER_DEG * k, n = (b.lat - a.lat) * M_PER_DEG, L = Math.hypot(e, n);
    if (!(L > 0)) continue;
    raw.push({ m: L, u: { e: e / L, n: n / L }, course: (Math.atan2(e, n) * 180 / Math.PI + 360) % 360 });
    sum += L;
  }
  if (!(sum > 0)) return whole > 0 ? [{ m: whole, u: { e: 0, n: 1 }, course: null }] : [];
  const f = whole > 0 ? whole / sum : 1;
  return raw.map((x) => ({ m: x.m * f, u: x.u, course: x.course }));
}

/** The point a fraction `f` (0 to 1) of the way along a section's line, or null when it has none. */
export function sectionPoint(c, f) {
  const line = c ? [c.from, ...(c.via || []), c.to].filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon)) : [];
  if (!line.length) return null;
  const len = [];
  let sum = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], k = Math.cos((a.lat + b.lat) / 2 * Math.PI / 180);
    const L = Math.hypot((b.lon - a.lon) * M_PER_DEG * k, (b.lat - a.lat) * M_PER_DEG);
    len.push(L); sum += L;
  }
  let want = Math.min(1, Math.max(0, f)) * sum;
  for (let i = 1; i < line.length; i++) {
    const L = len[i - 1];
    if (want <= L && L > 0) {
      const t = want / L, a = line[i - 1], b = line[i];
      return { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
    }
    want -= L;
  }
  const last = line[line.length - 1];
  return { lat: last.lat, lon: last.lon };
}

/** The courses to ask of a section: its stretches' courses to the nearest step, the WX.MAX_COURSES that carry the
 *  most of its length, in rising order. */
export function sectionCourses(c) {
  const by = new Map();
  for (const x of sectionStretches(c)) {
    if (x.course == null) continue;
    const k = courseStep(x.course);
    by.set(k, (by.get(k) || 0) + x.m);
  }
  return [...by.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, WX.MAX_COURSES).map((x) => x[0]).sort((a, b) => a - b);
}

/**
 * WHAT TO ASK THE CONSOLE: one sample a section, from section `k0` on, for a start at `t0s` (epoch SECONDS) at `kn`.
 * `firstM` is how far she has to go to the end of section `k0` (her way to its start and all of it, or what is left of
 * it under way); null takes its whole length. Returns
 *
 *   { samples: [{sec, lat, lon, t, tIn, tOut, courses}], more }
 *
 * `t` is the middle of her time in the section, `tIn` and `tOut` when she enters and leaves it, and the place is the
 * middle of what she has left of it. `more` counts the sections past the WX.MAX_SECTIONS asked for: they are read as
 * she nears them.
 */
export function wxSamples(sections, k0, firstM, t0s, kn, max = WX.MAX_SECTIONS) {
  const ms = kn * KN_MS, out = [];
  const from = Number.isInteger(k0) && k0 >= 0 ? k0 : 0;
  if (!Array.isArray(sections) || !(ms > 0) || !Number.isFinite(t0s)) return { samples: out, more: 0 };
  let t = t0s;
  for (let j = from; j < sections.length && out.length < max; j++) {
    const c = sections[j], whole = c && c.lengthM > 0 ? c.lengthM : 0;
    const m = j === from && Number.isFinite(firstM) ? Math.max(0, firstM) : whole;
    const at = sectionPoint(c, whole > 0 ? 1 - m / (2 * whole) : 0.5), dur = m / ms;
    if (at) out.push({ sec: j, lat: at.lat, lon: at.lon, t: Math.round(t + dur / 2), tIn: Math.round(t),
                       tOut: Math.round(t + dur), courses: sectionCourses(c) });
    t += dur;
  }
  return { samples: out, more: Math.max(0, sections.length - from - out.length) };
}

/** The query of GET /api/wx/along for `samples` at `kn`: each sample LAT,LON,EPOCH,COURSE:COURSE..., joined by ";". */
export function wxQuery(samples, kn) {
  return "kn=" + (+kn).toFixed(2) + "&pts=" + samples.map((s) =>
    [s.lat.toFixed(4), s.lon.toFixed(4), s.t, s.courses.join(":")].join(",")).join(";");
}

const num = (v, lo, hi) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const words = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");

/**
 * THE CONSOLE'S ANSWER, LAID ON WHAT WAS ASKED: one row a sample,
 *
 *   { sec, lat, lon, t, tIn, tOut, courses,
 *     wind: {kn, from, gustKn, by} | null, sea: {hs, tp, tpEst, from, est, by} | null,
 *     lee: [{e, n}] | null,      the leeway on each course asked, m/s east and north
 *     why, late }
 *
 * Nothing in the answer is trusted to be a number: a wind or a sea with a value that is not one is none, and a leeway
 * that does not match the courses asked is none. `late`: the console had not read it when it answered.
 */
export function wxRows(samples, ans) {
  const rows = ans && Array.isArray(ans.rows) ? ans.rows : [];
  return samples.map((s, i) => {
    const r = rows[i] && typeof rows[i] === "object" ? rows[i] : null;
    const w = r && r.wind && typeof r.wind === "object" ? r.wind : null;
    const q = r && r.sea && typeof r.sea === "object" ? r.sea : null;
    const kn = w ? num(w.kn, 0, 250) : null, wf = w ? num(w.from, 0, 360) : null;
    const hs = q ? num(q.hs_m, 0, 40) : null;
    const lee = r && Array.isArray(r.lee) && r.lee.length === s.courses.length
      && r.lee.every((p) => Array.isArray(p) && num(p[0], -20, 20) != null && num(p[1], -20, 20) != null)
      ? r.lee.map((p) => ({ e: p[0], n: p[1] })) : null;
    return {
      sec: s.sec, lat: s.lat, lon: s.lon, t: s.t, tIn: s.tIn, tOut: s.tOut, courses: s.courses,
      wind: kn != null && wf != null ? { kn, from: wf % 360, gustKn: num(w.gust_kn, 0, 400), by: words(w.by, 80) } : null,
      sea: hs != null ? { hs, tp: num(q.tp_s, 0, 60), tpEst: !!q.tp_est, from: num(q.from, 0, 360), est: !!q.est,
                          by: words(q.by, 80) } : null,
      lee, why: r ? words(r.why, 300) : "", late: !r || !!r.late,
    };
  });
}

/** The leeway a row gives on `course`: the one asked nearest to it, or null when the row has none. */
export function leeFor(row, course) {
  if (!row || !row.lee || !row.lee.length || course == null) return null;
  let best = -1, bd = Infinity;
  row.courses.forEach((c, i) => {
    const d = Math.abs(((course - c + 540) % 360) - 180);
    if (d < bd) { bd = d; best = i; }
  });
  return best < 0 ? null : row.lee[best];
}

/**
 * THE ROWS ABOVE THE LIMITS: [{row, wind, sea}] - `wind` when its sustained wind is over `windKn`, `sea` when its
 * significant wave height is over `seaM`. A limit that is null is off, and a row with no wind or no sea is not above
 * that limit: what was not read is said as not read, never as a warning. Nor is a sea estimated from the wind.
 */
export function wxOver(rows, windKn, seaM) {
  const out = [];
  for (const row of rows || []) {
    const wind = Number.isFinite(windKn) && !!row.wind && row.wind.kn > windKn;
    const sea = Number.isFinite(seaM) && !!row.sea && !row.sea.est && row.sea.hs > seaM;
    if (wind || sea) out.push({ row, wind, sea });
  }
  return out;
}

/** The keys of what is above the limits, one a section and limit ("6|wind"): what a later read compares with. */
export function wxOverKeys(over) {
  const out = [];
  for (const o of over || []) {
    if (o.wind) out.push(o.row.sec + "|wind");
    if (o.sea) out.push(o.row.sec + "|sea");
  }
  return out;
}

/** The strongest wind and the highest FORECAST sea of `rows`: {wind: row | null, sea: row | null, est}. A sea
 *  estimated from the wind is not one; `est` says there was such a sea and no forecast one. */
export function wxWorst(rows) {
  let wind = null, sea = null, est = false;
  for (const r of rows || []) {
    if (r.wind && (!wind || r.wind.kn > wind.wind.kn)) wind = r;
    if (r.sea && r.sea.est) est = true;
    if (r.sea && !r.sea.est && (!sea || r.sea.hs > sea.sea.hs)) sea = r;
  }
  return { wind, sea, est: est && !sea };
}
/** The sea of a forecast in a few words, for its line and its banner: the highest, or that there is none. */
function seaTop(top, where) {
  return top.sea ? "sea to " + m1(top.sea.sea.hs) + (where ? " (" + where(top.sea) + ")" : "")
       : top.est ? "sea estimated from the wind" : "no sea read";
}

/**
 * THE WEATHER'S PIECES ALONG SECTIONS `k` TO `j`, in the order sailed: [{sec, m, u, drift}] - every stretch of each
 * section with the leeway its row gives on that stretch's course, `drift` null where the section has no row or no
 * leeway (still water is charged there). `firstM`: of section `k` only its last `firstM` meters are still to sail (she
 * left the passage part way along it, and goes back to where she left); absent, the whole of it.
 */
export function wxPieces(sections, rows, k, j, firstM) {
  const by = new Map((rows || []).map((r) => [r.sec, r])), out = [], k0 = Math.max(0, k);
  for (let s = k0; s <= j && s < (sections || []).length; s++) {
    const row = by.get(s), stretches = sectionStretches(sections[s]);
    let skip = s === k0 && Number.isFinite(firstM) ? Math.max(0, stretches.reduce((a, x) => a + x.m, 0) - Math.max(0, firstM)) : 0;
    for (const x of stretches) {
      const drop = Math.min(skip, x.m);
      skip -= drop;
      if (x.m - drop > 0) out.push({ sec: s, m: x.m - drop, u: x.u, drift: leeFor(row, x.course) });
    }
  }
  return out;
}

/**
 * THE PIECES LAID ON A LEG OF `L` METERS (fuel.js passageFuel's `wind`): [{at, m, u, drift}], `at` meters into the leg.
 * "scale": the pieces are the leg, and share its length out (a plan's fuel leg, whose length the planner measured a
 * little differently from its sections'). "end": the pieces END where the leg ends, as measured - under way the leg
 * is what she has left to the next port, so pieces behind her fall off its start and a way back to the passage, ahead
 * of them, is still water. Only the pieces that carry a leeway are returned.
 */
export function wxLay(pieces, L, how) {
  const total = (pieces || []).reduce((a, p) => a + p.m, 0), out = [];
  if (!(total > 0) || !(L > 0)) return out;
  const f = how === "scale" ? L / total : 1;
  let at = how === "scale" ? 0 : L - total;
  for (const p of pieces) {
    const m = p.m * f, a0 = Math.max(0, at), a1 = Math.min(L, at + m);
    if (a1 > a0 && p.drift) out.push({ at: a0, m: a1 - a0, u: p.u, drift: p.drift });
    at += m;
  }
  return out;
}

// ── THE WORDS ────────────────────────────────────────────────────────────────────────────────────────────────────
const deg3 = (d) => String(Math.round(d) % 360).padStart(3, "0") + "°";
const kn0 = (v) => Math.round(v) + " kn";
const m1 = (v) => v.toFixed(1) + " m";

/** A row's wind in a few characters: "040° 18 kn g25", or "--" with none. */
export function wxWindSay(w) {
  if (!w) return "--";
  return deg3(w.from) + " " + kn0(w.kn) + (w.gustKn != null && Math.round(w.gustKn) > Math.round(w.kn) ? " g" + Math.round(w.gustKn) : "");
}
/** A row's sea: "1.2 m 6 s", the period marked "~" where it was estimated from the height; "0.7 m est." for a sea
 *  estimated from the wind; "--" with none. */
export function wxSeaSay(s) {
  if (!s) return "--";
  if (s.est) return m1(s.hs) + " est.";
  return m1(s.hs) + (s.tp != null ? " " + (s.tpEst ? "~" : "") + Math.round(s.tp) + " s" : "");
}

/** Section numbers as the operator counts them, runs joined: [4, 5, 6, 9] -> "5-7, 10". */
export function wxSections(secs) {
  const s = [...new Set(secs)].sort((a, b) => a - b), out = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? (s[i] + 1) + "-" + (s[j] + 1) : String(s[i] + 1));
    i = j;
  }
  return out.join(", ");
}

/**
 * WHAT IS ABOVE THE LIMITS, IN A SENTENCE with no full stop: each limit's worst section and how many it is over in,
 * and the hours they span. `when(epochSeconds)` writes a time. "" when nothing is above them.
 */
export function wxOverSay(over, windKn, seaM, when) {
  if (!over || !over.length) return "";
  const parts = [];
  const w = over.filter((o) => o.wind), s = over.filter((o) => o.sea);
  if (w.length) {
    const top = w.reduce((a, o) => (o.row.wind.kn > a.row.wind.kn ? o : a));
    parts.push("wind " + kn0(top.row.wind.kn) + " from " + deg3(top.row.wind.from) + " against your " + kn0(windKn)
      + " in section" + (w.length > 1 ? "s " : " ") + wxSections(w.map((o) => o.row.sec)));
  }
  if (s.length) {
    const top = s.reduce((a, o) => (o.row.sea.hs > a.row.sea.hs ? o : a));
    parts.push("sea " + m1(top.row.sea.hs) + " against your " + m1(seaM)
      + " in section" + (s.length > 1 ? "s " : " ") + wxSections(s.map((o) => o.row.sec)));
  }
  const t0 = Math.min(...over.map((o) => o.row.tIn)), t1 = Math.max(...over.map((o) => o.row.tOut));
  return parts.join("; ") + ", between " + when(t0) + " and " + when(t1);
}

/**
 * THE PASSAGE TAB'S ONE LINE for a forecast held: `wx` {t0, rows, more, calm, hand} - `t0` the moment it was asked for,
 * epoch ms - and the limits. `when(epochSeconds)` writes a time; without it the line does not say when it was read.
 */
export function wxLine(wx, windKn, seaM, when) {
  const rows = (wx && wx.rows) || [];
  const read = rows.filter((r) => r.wind || r.sea), top = wxWorst(rows), over = wxOver(rows, windKn, seaM);
  const lead = "forecast" + (when && wx && Number.isFinite(wx.t0) ? " read " + when(Math.round(wx.t0 / 1000)) : "") + ": ";
  if (!read.length) return lead + "NOT read for any section" + (rows[0] && rows[0].why ? " - " + rows[0].why : "");
  const limits = Number.isFinite(windKn) || Number.isFinite(seaM);
  const secs = new Set(over.map((o) => o.row.sec)).size;
  return lead + [top.wind ? "wind to " + kn0(top.wind.wind.kn) : "no wind read", seaTop(top)].join(", ")
    + (secs ? " · ABOVE YOUR LIMITS in " + secs + " of " + rows.length + " section" + (rows.length > 1 ? "s" : "")
            : limits ? " · within your limits" : "")
    + (read.length < rows.length ? " · " + (rows.length - read.length) + " not read" : "")
    + (wx.more ? " · " + wx.more + " further section" + (wx.more > 1 ? "s are" : " is") + " read as she nears " + (wx.more > 1 ? "them" : "it") : "")
    + (wx.hand && wx.hand.length ? " · the weather is set by hand" : "")
    + (wx.calm ? " · the simulator's weather is off: none of it is charged" : "");
}

/**
 * THE FORECAST IN THE PLAN'S OWN WORDS, for its banner: the strongest wind and the highest sea with where and when,
 * what is above the limits, and what could not be read. Starts with a space and ends with a full stop; "" with no
 * forecast held. `lead`: how the times count ("leaving now").
 */
export function wxBanner(wx, windKn, seaM, when, lead) {
  if (!wx || !wx.rows || !wx.rows.length) return "";
  const rows = wx.rows, read = rows.filter((r) => r.wind || r.sea), top = wxWorst(rows);
  if (!read.length) return " THE FORECAST along it could NOT be read" + (rows[0].why ? " (" + rows[0].why + ")" : "")
    + ": her fuel is judged in still water.";
  const at = (r) => "section " + (r.sec + 1) + ", " + when(r.t);
  let t = " FORECAST along it, " + lead + ": "
    + [top.wind ? "wind to " + kn0(top.wind.wind.kn) + " from " + deg3(top.wind.wind.from) + " (" + at(top.wind) + ")" : "no wind read",
       seaTop(top, at)].join(", ") + ".";
  const over = wxOver(rows, windKn, seaM);
  if (over.length) t += " ⚠ ABOVE YOUR LIMITS: " + wxOverSay(over, windKn, seaM, when) + ".";
  if (read.length < rows.length) t += " " + (rows.length - read.length) + " of its " + rows.length + " sections could not be read.";
  if (wx.more) t += " Sections " + (rows[rows.length - 1].sec + 2) + " on are read as she nears them.";
  if (wx.hand && wx.hand.length) t += " The simulator's weather is set by hand, and this is what it is set to.";
  if (wx.calm) t += " The simulator's weather is switched off, so none of this is charged to her fuel.";
  return t;
}
