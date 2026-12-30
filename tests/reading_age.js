// tests/reading_age.js - every reading on the card says how old it is (review #13, 2026-09-14).
//
// The water level, the weather and the surface current each came from a background monitor that could die
// and leave its last reading standing - still marked ok - and nothing on the card said when any of them was
// taken. The console now sends `age_s` (and `monitor_error` when the last update failed), and the rows say
// it: the water level always, with the survey panel's note; the wind with its oldest buoy report; the
// current only once it is older than CURRENT_AGE_SHOW_S, because it is recomputed every minute. A water
// level past WATER_STALE_S is marked NOT APPLIED - the gate itself is tests/water_trust.js 16-21, and the
// server half is tests/reading_age.py.
// DRIVEN: the page's own updateWaterUI, updateEnvUI, updateCurrentUI, fmtAge and monitorErrTxt, with the
// real waterTrust from static/js/chart.js and the card's elements stubbed.
//
//   node tests/reading_age.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// PROVEN BY MUTATION - 17 mutations RUN in a scratch clone against this suite and water_trust.js together, 17/17 caught:
//   a water level never stale -> water_trust 17, 18; here 3, 4     stale AT the limit -> water_trust 16
//   a stale level applied anyway -> water_trust 17, 18             the manual exemption lost for age -> water_trust 19
//   any age value read as a number -> water_trust 20               a far band rescues a stale level -> water_trust 18; here 4
//   the water row shows no age -> 2, 3, 5                          a stale level not marked -> 3
//   the note drops the age reason -> 3, 4                          a failed update never said -> 5, 6, 7
//   the wind row shows no age -> 6                                 an age shown with the sim weather off -> 6
//   the current's age always shown -> 7                            the current's age never shown -> 7
//   hours without their minutes padded -> 1                        the tooltip says nothing of the age -> 3
//   an age's spaces break -> 1-7
// AND 5 more (2026-12-01, the model note's label, on a scratch copy by ASV_HTML), 5/5 caught: the line before the
//   fix -> 7p; the OFS label always -> 7r; the labels swapped -> 7r, 7p; the note dropped with a model in it -> 7p;
//   the label keyed on the model's weight, not its presence -> 7p
// AND 5 more (2026-12-05, the WATER M box under an override, the same way), 5/5 caught by 5b: the box never written under
//   an override (the line before the fix); rewritten when it already says the number; written while the operator types in
//   it; not emptied when the override is cleared; the override shown only in an empty box
//
// NOTE: the page's script is <script type="module">, which runs STRICT - so the functions under test are
// evaluated strict here too.

// --- crash guard: a throw outside a check() must still REPORT ------------------------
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

// ASV_HTML points this at a SIDECAR copy for a mutation run - every read of the page goes through it.
const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const { WATER_STALE_S, waterTrust } = require(process.env.CHART_JS || "../static/js/chart.js");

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
  const m = H.match(new RegExp(re, "m"));
  if (!m) throw new Error("test setup: declaration " + re + " not found (renamed?)");
  return m[0];
}

console.log("Every reading on the card says how old it is:");

const el = () => ({ textContent: "", title: "", value: "", placeholder: "", style: {} });
const els = {};
for (const id of ["#v_water", "#sp_water_note", "#sp_water", "#v_set", "#v_current", "#v_rho"]) els[id] = el();
const world = { $: (s) => els[s], waterTrust, WATER_STALE_S, document: { activeElement: null },
                fmtDist: (m) => Math.round(m / 1000) + " km" };
// eslint-disable-next-line no-eval
// ⚠ setTip is the ONE door a runtime tooltip goes through (2026-09-23): the suppression
// works by REMOVING the title attribute while hovered, so a direct write re-arms the native
// tip under the pointer. Stubbed to the plain write here - what this suite is about is the
// TEXT, and ui_tooltips owns the hover behavior itself.
function setTip(el, text){ if(el) el.title = text; }
const page = eval("(function(){ \"use strict\"; const $ = world.$, waterTrust = world.waterTrust, WATER_STALE_S = world.WATER_STALE_S,"
  + " document = world.document, fmtDist = world.fmtDist; let roseEnv = null, roseCur = null, roseSet = null;\n"   // (roseSet: the rose's SET arrow, 2026-10-08)
  + decl("^const CURRENT_AGE_SHOW_S = [^;]*;") + "\n" + decl("^const FORECAST_AGE_SHOW_S = [^;]*;") + "\n"
  + ["fmtAge", "monitorErrTxt", "dirTxt", "isForecast", "roseDeg", "roseWindSay", "roseSeaSay", "roseTipRows", "updateWaterUI", "updateEnvUI", "currentBasisTxt", "updateCurrentUI", "updateDensityUI"].map(grab).join("\n")
  + "\nreturn { fmtAge, updateWaterUI, updateEnvUI, updateCurrentUI, updateDensityUI, CURRENT_AGE_SHOW_S, roseSet: () => roseSet,"
  + " roseEnv: () => roseEnv, roseWindSay, roseSeaSay, roseTipRows }; })()");

const station = (extra) => Object.assign({ ok: true, offset_m: 0.19, datum: "MLLW", method: "idw3", data_kind: "observed",
  name: "Eastport", source: "station", stations: [{ name: "Eastport", dist_km: 1.2, offset_m: 0.19 }], monitor_error: null }, extra);

// 1. fmtAge - with no-break spaces inside an age, so a narrow row wraps before it rather than through it
const NB = "\u00a0";
check("1. an age reads in whole minutes, then hours and minutes, and its spaces do not break",
      () => page.fmtAge(20) === "<1" + NB + "min" && page.fmtAge(11 * 60 + 10) === "11" + NB + "min"
            && page.fmtAge(65 * 60) === "1" + NB + "h" + NB + "05" + NB + "min",
      () => [20, 670, 3900].map(page.fmtAge).join(" / "));

// 2. a fresh water level
page.updateWaterUI(station({ age_s: 11 * 60 }));
const fresh = { row: els["#v_water"].textContent, note: els["#sp_water_note"].textContent, op: els["#v_water"].style.opacity };
check("2. a live water level says its age on the row and in the survey panel's note, and is applied (no datum mark, "
      + "full opacity)",
      () => fresh.row === "+0.19 m · 11" + NB + "min" && / · 11\u00a0min old$/.test(fresh.note) && fresh.op === 1,
      () => "row '" + fresh.row + "'; note '" + fresh.note + "'; opacity " + fresh.op);

// 3. a stale water level
page.updateWaterUI(station({ age_s: 42 * 60 }));
const stale = { row: els["#v_water"].textContent, tip: els["#v_water"].title, note: els["#sp_water_note"].textContent,
                op: els["#v_water"].style.opacity, it: els["#v_water"].style.fontStyle, col: els["#v_water"].style.color };
check("3. a water level past WATER_STALE_S is marked as not applied - ghosted, italic, in the caution color - and its "
      + "tooltip and note say how old it is and that routing uses chart datum",
      () => stale.row === "+0.19 m · 42" + NB + "min ⚠ (datum)" && stale.op === 0.45 && stale.it === "italic"
            && stale.col === "var(--warn)" && /READING IS 42\u00a0min OLD/.test(stale.tip) && /NOT being applied to charted depths/.test(stale.tip)
            && / — 42\u00a0min old; NOT applied to depths \(using chart datum\)$/.test(stale.note),
      () => "row '" + stale.row + "'; opacity " + stale.op + "; note '" + stale.note.slice(-60) + "'");

// 4. remote and stale: both reasons
page.updateWaterUI(station({ age_s: 42 * 60, stations: [{ name: "Erie", dist_km: 800, offset_m: 0.19 }] }));
const both = els["#sp_water_note"].textContent;
check("4. a reading both remote and stale gives both reasons in one sentence",
      () => / — 800 km away, NOT the local tide, 42\u00a0min old; NOT applied to depths \(using chart datum\)$/.test(both),
      () => "'" + both.slice(-90) + "'");

// 5. manual, and a failed update
page.updateWaterUI(station({ source: "manual", age_s: null }));
const manual = els["#v_water"].textContent;
page.updateWaterUI(station({ age_s: 16 * 60, monitor_error: "KeyError: 'lng'" }));
const errTip = els["#v_water"].title;
check("5. a manual override shows no age; a failed update is in the tooltip, naming the error, while the reading stands",
      () => !/min/.test(manual) && /The last update failed: KeyError: 'lng'/.test(errTip) && /the reading above is the last one it had/.test(errTip)
            && els["#v_water"].textContent === "+0.19 m · 16" + NB + "min",
      () => "manual row '" + manual + "'; tooltip tail '" + errTip.slice(-110).replace(/\n/g, " ") + "'");

// 5b. THE WATER M BOX SHOWS THE OVERRIDE IN FORCE (2026-12-05). The override is the console's, so it outlives a page
// reload and reaches a window that never typed it; the box was written only while there was none, so a page loaded under
// one showed an empty box reading "auto" - and emptying the box is how an override is cleared.
{
  const box = els["#sp_water"], man = (m) => station({ source: "manual", offset_m: m, age_s: null });
  box.value = ""; box.placeholder = "auto"; world.document.activeElement = null;
  page.updateWaterUI(man(1.2));                               // a page loaded under an override
  const loaded = box.value;
  box.value = "1.20"; page.updateWaterUI(man(1.2));           // already says it, as typed: left as typed
  const typed = box.value;
  box.value = "0.5"; world.document.activeElement = box;      // being typed in: not touched
  page.updateWaterUI(man(1.2));
  const typing = box.value;
  world.document.activeElement = null;
  page.updateWaterUI(man(-0.35));                             // changed from another window: this one follows
  const other = box.value;
  page.updateWaterUI(station({ age_s: 60 }));                 // cleared: empty again, the live level its placeholder
  const cleared = { value: box.value, placeholder: box.placeholder };
  check("5b. the WATER M box holds a manual override in force - on a page loaded under one, and when another window "
        + "changes it - leaves what the operator typed as typed, is never written while they type in it, and is empty "
        + "again, the live level its placeholder, once the override is cleared",
        () => loaded === "1.2" && typed === "1.20" && typing === "0.5" && other === "-0.35"
              && cleared.value === "" && cleared.placeholder === "0.19",
        () => JSON.stringify({ loaded, typed, typing, other, cleared }));
}

// 6. the weather
const env = (extra) => Object.assign({ ok: true, enabled: true, source: "buoy", wind: { speed_kn: 4.8, dir_from_deg: 310 },
  sea: { hs_m: 0.09, tp_s: 2.9, dir_from_deg: 310 }, age_s: 50 * 60, monitor_error: null }, extra);
// THE WIND AND THE SEA ARE ON THE CHART'S COMPASS ROSE. The Mission Status card had a Wind row and a Sea row, each with
// its age and a tooltip; the operator had them taken off ("move sea state data to the compass rose graphic and remove
// from mission status. Remove wind data from mission status but add the gust value to the compass rose wind text"). The
// values are the two lines under the rose (roseWindSay, roseSeaSay), and what the rows said beside them - where each
// reading is from and how old it is - is the tip a pointer on the rose brings up (roseTipRows, a row to a sentence).
// `weather(block)` is what the page shows of a block: updateEnvUI hands it to the rose, and the lines and the tip are
// read off what the rose was handed.
const weather = (block) => { page.updateEnvUI(block, {}); const e = page.roseEnv();
  return { wind: page.roseWindSay(e), sea: page.roseSeaSay(e), tip: page.roseTipRows(e) }; };
const rowOf = (w, re) => w.tip.find((t) => re.test(t)) || "";
const wind = weather(env()), windManual = weather(env({ source: "manual", age_s: null }));
const windOff = weather(env({ source: "off", age_s: 50 * 60 })), windErr = weather(env({ monitor_error: "KeyError: 'WSPD'" }));
const windGust = weather(env({ wind: { speed_kn: 4.8, dir_from_deg: 310, gust_kn: 6.4, gust_factor: 1.333 } }));
const windStill = weather(env({ enabled: false })), windNone = weather(env({ wind: null, sea: null }));
const MORE = "More: Operations manual 7.4 Wind and sea";
const CARD = H.slice(H.indexOf('<div class="vcard" id="vcard">'), H.indexOf('id="v_nogo"'));
check("6. the rose's tip says how old the buoy reports behind the wind and the sea are, each named as the oldest in the "
      + "blend; no age under a manual override, which it says is set by hand; on a link with no simulated weather one "
      + "sentence; a failed update is a row of it; and it ends with its manual section",
      () => wind.wind === "wind 4.8 kn 310°" && wind.sea === "sea 0.09 m 2.9 s 310°"
            && rowOf(wind, /^Wind /) === "Wind from the nearest NOAA buoys, observed 50" + NB + "min ago (the oldest buoy report in the blend)."
            && rowOf(wind, /^Sea /) === "Sea from the nearest NOAA buoys, observed 50" + NB + "min ago (the oldest buoy report in the blend)."
            && windManual.wind === "wind 4.8 kn 310°" && !/observed|NOAA buoys/.test(windManual.tip.join(" "))
            && /^Set by hand, in part or in whole/.test(windManual.tip[0])
            && windOff.wind === "wind sim only" && windOff.sea === null && windOff.tip.length === 2 && /this link reports neither/.test(windOff.tip[0])
            && windErr.tip.some((t) => /^The last update failed: KeyError: 'WSPD'/.test(t))
            && [wind, windManual, windOff, windErr].every((w) => w.tip[w.tip.length - 1] === MORE),
      () => JSON.stringify({ lines: [wind.wind, wind.sea], tip: wind.tip, manual: windManual.tip, off: windOff }));
check("6a. ... and the Mission Status card has no Wind row and no Sea row: none in its markup, and nothing the page "
      + "writes; the weather block still reaches the rose, switched off or with no reading in it too",
      () => CARD.length > 500 && !/>Wind<|>Sea<|v_wind|v_sea/.test(CARD) && !/[#"]v_wind|[#"]v_sea/.test(H)
            && windStill.wind === "wind 4.8 kn 310°" && /^The simulator's weather is switched off/.test(windStill.tip[0])
            && windNone.wind === "wind calm" && windNone.sea === null && windNone.tip.some((t) => /^No wind is reported/.test(t)),
      () => JSON.stringify({ card: CARD.length, named: (H.match(/[#"]v_(wind|sea)/g) || []).length, still: windStill.tip[0], none: windNone }));
// 6d. THE WATER'S DENSITY (2026-10-09): measured, estimated, and off
page.updateDensityUI({ ok: true, rho: 1021.71, estimated: false, age_s: 12 * 60, obs_t: 1,
  salinity: { psu: 29.02, source: "measured", name: "Seavey Island", dist_km: 2.6 },
  temp: { c: 13.3, source: "measured", name: "Seavey Island", dist_km: 2.6 } });
const rhoMeas = { row: els["#v_rho"].textContent, tip: els["#v_rho"].title, col: els["#v_rho"].style.color };
page.updateDensityUI({ ok: true, rho: 1022.17, estimated: true, age_s: null,
  salinity: { psu: 35, source: "estimate", note: "no CO-OPS salinity station within 25 km - open ocean assumed" },
  temp: { c: 28.7, source: "buoy" } });
const rhoEst = { row: els["#v_rho"].textContent, tip: els["#v_rho"].title, col: els["#v_rho"].style.color };
page.updateDensityUI({ ok: false, source: "off", note: "sim only" });
const rhoOff = els["#v_rho"].textContent;
check("6d. the density row reads the water's density and its age, names where its salinity and temperature were "
      + "measured, marks an estimate with ~ and the warning color and says which half is estimated, and reads sim only off",
      () => rhoMeas.row === "1021.7 kg/m\u00b3 \u00b7 12" + NB + "min" && /salinity 29\.02 PSU measured at Seavey Island/.test(rhoMeas.tip)
            && /temperature 13\.3 \u00b0C measured at Seavey Island/.test(rhoMeas.tip) && rhoMeas.col === ""
            && rhoEst.row === "1022.2 kg/m\u00b3 ~" && /salinity 35 PSU ESTIMATED/.test(rhoEst.tip)
            && /from the weather buoys/.test(rhoEst.tip) && /warn/.test(rhoEst.col) && rhoOff === "-- (sim only)",
      () => "measured '" + rhoMeas.row + "'; estimated '" + rhoEst.row + "' (" + rhoEst.col + "); off '" + rhoOff + "'");
// 6g. THE BUOYS' GUST (2026-10-09): on the wind's line as "G", and the tip says what it is - or that none was reported
check("6g. a measured gust reads on the rose's wind line (wind 4.8 G6.4 kn 310°) and the tip names it as the buoys' peak "
      + "gust; with none reported the line has no G and the tip says the sim's own default size is in use",
      () => windGust.wind === "wind 4.8 G6.4 kn 310°"
            && rowOf(windGust, /^G /) === "G 6.4 kn is the buoys' own peak gust (NDBC GST), and the sim's gusts reach it."
            && wind.tip.includes("No gust reported: the sim's gusts use its default size.") && !/ G/.test(wind.wind),
      () => "line '" + windGust.wind + "'; tip " + JSON.stringify(windGust.tip));

// 6h. A FORECAST IS CALLED ONE (2026-12-28): where no buoy in reach reports the wind or the sea the console takes NOAA's
// forecast for the hour. Its line on the rose ends ~, each half on its own, and the tip says whose forecast it is in
// place of the buoys' age, and its own age only once reads have been missed.
const NWS = "the National Weather Service's forecast";
const fcWind = { speed_kn: 19.4, dir_from_deg: 200, gust_kn: 29.2, gust_src: "forecast", src: "forecast", by: NWS };
const fcSea = { hs_m: 1.5, tp_s: 6.1, tp_est: true, dir_from_deg: 200, src: "forecast", by: NWS };
const NOBUOY = ", as no buoy in reach has reported it in two hours";
const TILDE = "~ marks a forecast or an estimate, not a measurement.";
const fcBoth = weather(env({ source: "forecast", wind: fcWind, sea: fcSea, age_s: 40, forecast_age_s: 1200 }));
const fcOld = weather(env({ source: "forecast", wind: fcWind, sea: Object.assign({}, fcSea, { tp_est: false }), age_s: 1500, forecast_age_s: 1500 }));
const fcSeaOnly = weather(env({ sea: fcSea, forecast_age_s: 30 })), fcWindOnly = weather(env({ source: "forecast", wind: fcWind, forecast_age_s: 30 }));
const fcOff = weather(env({ source: "off", wind: fcWind, sea: fcSea, forecast_age_s: 30 }));
const seaEst = weather(env({ sea: { hs_m: 0.3, tp_s: 2.5, dir_from_deg: 310, derived: true } }));
check("6h. a forecast wind or sea ends ~ on the rose, each on its own, and the tip says whose forecast it is and why in "
      + "place of the buoys' age, its own age only past 20 min, that the gust is the forecast's, and that a period was "
      + "estimated; a sea estimated from the wind ends ~ and the tip says that; the ~ is explained only where one shows",
      () => fcBoth.wind === "wind 19.4 G29.2 kn 200° ~" && fcBoth.sea === "sea 1.50 m 6.1 s 200° ~"
            && rowOf(fcBoth, /^Wind /) === "Wind from " + NWS + NOBUOY + "."
            && rowOf(fcBoth, /^G /) === "G 29.2 kn is the forecast's own gust, and the sim's gusts reach it."
            && rowOf(fcBoth, /^Sea /) === "Sea from " + NWS + NOBUOY + ". It gives no usable period, so that is estimated from the height."
            && !/observed|buoys'/.test(fcBoth.tip.join(" ")) && fcBoth.tip.includes(TILDE)
            && rowOf(fcOld, /^Wind /) === "Wind from " + NWS + NOBUOY + ", last read 25" + NB + "min ago."
            && rowOf(fcOld, /^Sea /) === "Sea from " + NWS + NOBUOY + ", last read 25" + NB + "min ago."
            && fcSeaOnly.wind === "wind 4.8 kn 310°" && fcSeaOnly.sea.endsWith(" ~")
            && /nearest NOAA buoys, observed 50/.test(rowOf(fcSeaOnly, /^Wind /)) && !/observed/.test(rowOf(fcSeaOnly, /^Sea /))
            && fcWindOnly.wind.endsWith(" ~") && fcWindOnly.sea === "sea 0.09 m 2.9 s 310°" && /observed 50/.test(rowOf(fcWindOnly, /^Sea /))
            && fcOff.wind === "wind sim only" && fcOff.sea === null && !/forecast/.test(fcOff.tip.join(" "))
            && seaEst.sea === "sea 0.30 m 2.5 s 310° ~" && /^Sea estimated from the wind: no buoy in reach reports waves/.test(rowOf(seaEst, /^Sea /))
            && seaEst.tip.includes(TILDE) && fcWindOnly.tip.includes(TILDE) && fcSeaOnly.tip.includes(TILDE) && !wind.tip.includes(TILDE),
      () => JSON.stringify([fcBoth, fcOld.tip, fcSeaOnly, fcWindOnly.sea, fcOff, seaEst]));

// 7. the current
const cur = (extra) => Object.assign({ ok: true, source: "gomofs", tag: "t", speed_kn: 0.45, set_deg: 120, projected_h: 0,
  age_s: 40, monitor_error: null }, extra);
page.updateCurrentUI(cur());
const curFresh = { row: els["#v_current"].textContent, tip: els["#v_current"].title, col: els["#v_current"].style.color };
page.updateCurrentUI(cur({ age_s: page.CURRENT_AGE_SHOW_S + 5 * 60 }));
const curOld = { row: els["#v_current"].textContent, col: els["#v_current"].style.color };
page.updateCurrentUI({ ok: false, note: "gomofs does not cover this position", monitor_error: "RuntimeError: boom", age_s: null });
const curErr = els["#v_current"].title;
check("7. the current - recomputed every minute - shows its age only once it is past CURRENT_AGE_SHOW_S, in the caution "
      + "color; the tooltip always says when it was computed; and a failed update is said even when there is no reading",
      () => curFresh.row === "0.45 kn @ 120°" && curFresh.col === "" && /computed <1\u00a0min ago/i.test(curFresh.tip)
            && curOld.row === "0.45 kn @ 120° · 10" + NB + "min" && /warn/.test(curOld.col)
            && /The last update failed: RuntimeError: boom/.test(curErr),
      () => "fresh '" + curFresh.row + "'; old '" + curOld.row + "' " + curOld.col + "; not-ok tooltip '"
            + curErr.replace(/\n/g, " ").slice(0, 120) + "'");

// 7s. A CYCLE READ FROM NOAA'S S3 COPY SAYS SO (2026-10-09, ofs_s3.py): the model server was down
page.updateCurrentUI(cur({ via: "s3" }));
const curS3 = els["#v_current"].title;
page.updateCurrentUI(cur());
const curThredds = els["#v_current"].title;
check("7s. a reading whose cycle came from NOAA's S3 copy says so in its tooltip; one from the model server does not",
      () => /cycle t \(read from NOAA's S3 copy - its model server was down\)/.test(curS3) && !/S3/.test(curThredds),
      () => "s3 tooltip '" + curS3.replace(/\n/g, " ").slice(0, 200) + "'");
// 7r. A MODEL THE STATIONS REJECT IS SAID TO BE LEFT OUT (2026-10-09, stream_fusion.fuse): the console's model_note,
//     as the readout at New Castle words it - the stations alone, at full weight, and no "Model gomofs" line
page.updateCurrentUI(cur({ source: "NOAA predictions", tag: null, w_stations: 1.0, model: null,
  stations: [["PIR0702", "Fort Point", 312, 1.0]],
  model_note: "gomofs left out here - the 7 NOAA stations within 15 km where it has water reject its fit (no fit with a gain of 0.4 to 2.5)" }));
const curRej = els["#v_current"].title;
check("7r. where the stations reject the model the tooltip names the stations alone and says why the model is not in it",
      () => /NOAA tidal current predictions: Fort Point .* \(100%\)/.test(curRej)
            && /No model in it: gomofs left out here - the 7 NOAA stations within 15 km where it has water reject its fit/.test(curRej)
            && !/Model gomofs, cycle/.test(curRej) && !/weight/.test(curRej),
      () => "tooltip '" + curRej.replace(/\n/g, " ").slice(0, 300) + "'");
// 7p. WITH A MODEL IN THE READING THE NOTE IS SAID AS THE OFS'S (2026-12-01, Andy at Pago Pago: "fix the tooltip
//     contradiction"): the reading as the console sent it there - a PacIOOS window alone, no station, no OFS named for
//     the port - had read "model PacIOOS Samoa, weight 100%. No model in it: no forecast model named for this port".
page.updateCurrentUI(cur({ source: "PacIOOS Samoa", tag: null, w_stations: 0, stations: [], near_station_m: null,
  model: { label: "PacIOOS Samoa", gain: 1, lag_s: 0, calibrated_by: 0 },
  model_note: "no forecast model named for this port" }));
const curPac = els["#v_current"].title;
check("7p. with a PacIOOS window carrying the reading, the OFS's reason is said as the OFS's - not as 'No model in it' "
      + "(7r: a model left out still says that)",
      () => /model PacIOOS Samoa, weight 100%; NOAA OFS: no forecast model named for this port/.test(curPac)
            && !/No model in it/.test(curPac),
      () => "tooltip '" + curPac.replace(/\n/g, " ").slice(0, 300) + "'");
// 7b. THE FUSED READING SAYS WHAT IT WAS BUILT FROM (2026-10-07, stream_fusion.py): the NOAA prediction stations with
//     their distance and share, and the model with the gain and lag that calibrated it - while an OFS-only reading's
//     tooltip still names the model and its cycle (7 above).
page.updateCurrentUI(cur({ source: "NOAA predictions + dbofs calibrated", tag: null, w_stations: 0.37,
  stations: [["PIR0710", "General Sullivan Bridge", 1000, 0.8], ["ACT0791", "Dover Point, west of", 1500, 0.2]],
  model: { label: "dbofs", gain: 1.3, lag_s: 720, calibrated_by: 2 } }));
const fusedTip = els["#v_current"].title;
check("7b. a fused reading's tooltip names the prediction stations with distance and share, and the model with its "
      + "calibration and weight",
      () => /NOAA tidal current predictions: General Sullivan Bridge .* off \(80%\), Dover Point, west of .* off \(20%\)/.test(fusedTip)
            && /model dbofs, calibrated to 2 stations \(gain 1\.30, lag \+12 min\), weight 63%/.test(fusedTip)
            && !/cycle \?/.test(fusedTip) && els["#v_current"].textContent === "0.45 kn @ 120°",
      () => "tooltip '" + fusedTip.slice(0, 220) + "'");

// 8. THE SET SAYS WHERE IT CAME FROM (2026-09-29): on a link that reports none the console fills in the tidal-stream
//    FORECAST under the boat (with_forecast_set), and the row says so - it is what the guard is using, and it is not
//    the whole set (the wind's leeway is not in it). The vessel's own set reads as it always did.
page.updateEnvUI(env(), { env_set_kn: 1.2, env_set_deg: 45, env_set_src: "stream" });
const setFc = { row: els["#v_set"].textContent, tip: els["#v_set"].title };
page.updateEnvUI(env(), { env_set_kn: 1.75, env_set_deg: 272 });
const setOwn = { row: els["#v_set"].textContent, tip: els["#v_set"].title };
check("8. the SET row says when it is the tidal-stream FORECAST the console filled in - and that the leeway is not in it - and reads as the vessel's own set otherwise",
      () => /^1\.20 kn @ /.test(setFc.row) && /stream forecast/.test(setFc.row) && /FORECAST of the tidal stream/.test(setFc.tip)
            && /leeway is not in it/.test(setFc.tip)
            && /^1\.75 kn @ /.test(setOwn.row) && !/forecast/.test(setOwn.row) && /The set the vessel reports/.test(setOwn.tip),
      () => "forecast row '" + setFc.row + "'; own row '" + setOwn.row + "'");

// 9. THE ROSE'S SET IS THE SET ROW'S (Andy, 2026-10-08: "the set arrow on the compass rose is gone. bring it back",
//    then "Set and current both"). The chart rose draws the vessel's SET as its own arrow beside the current's, and it
//    is fed from the very frame and fields the SET row is written from - so the two cannot disagree, which is what the
//    rose's old "set" (really the current forecast) did. Where the console filled in the forecast, it carries that too.
page.updateEnvUI(env(), { env_set_kn: 1.75, env_set_deg: 272 });
const rsOwn = page.roseSet();
page.updateEnvUI(env(), { env_set_kn: 1.2, env_set_deg: 45, env_set_src: "stream" });
const rsFc = page.roseSet();
check("9. the chart rose's SET arrow is fed the SET row's own value, frame by frame - and knows when it is the filled-in forecast",
      () => rsOwn && rsOwn.kn === 1.75 && rsOwn.deg === 272 && rsOwn.src == null
            && rsFc && rsFc.kn === 1.2 && rsFc.deg === 45 && rsFc.src === "stream",
      () => "own " + JSON.stringify(rsOwn) + "; forecast " + JSON.stringify(rsFc));

// 10. THE SURGE ROW (2026-10-13, Andy: "approve 1, 1b, 2 and 6" - item 2): NOAA's STOFS-3D level minus the tide prediction
// at her station over the next 24 h (asv_console.py surge_outlook) - the lowest and when, in the caution color past
// SURGE_WARN_M under; the highest when it never runs under; "with the tide" within SURGE_SHOW_M; none said with why
const sEl = el();
// eslint-disable-next-line no-new-func
const surgePage = new Function("sEl", "setTip", "\"use strict\"; const $ = (s) => (s === \"#v_surge\" ? sEl : null);\n"
  + "const fmtDist = (m, dp) => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(dp == null ? 2 : dp) + ' km';\n"   // the tooltip's distances (2026-10-18)
  + decl("^const SURGE_SHOW_M = [^;]*;") + "\n" + decl("^const SURGE_WARN_M = [^;]*;") + "\n"
  + ["surgeWhen", "clockHMS", "surgeText", "updateSurgeUI"].map(grab).join("\n") + "\nreturn { surgeWhen, updateSurgeUI };")(sEl, setTip);
const T10 = Date.UTC(2026, 9, 14, 2, 0, 0) / 1000, T10b = T10 + 9 * 3600;
const at10 = (t) => { const d = new Date(t * 1000); return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()] + " "
  + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0")
  + ":" + String(d.getSeconds()).padStart(2, "0"); };              // HH:mm:ss in every card (2026-11-29)
const sOk = (o) => Object.assign({ ok: true, low_m: -0.28, low_t: T10, high_m: 0.66, high_t: T10b, station: "8423898",
  name: "Fort Point", km: 0.1, cycle: "20261013", age_h: 10, how: "datum", fit_m: null }, o);
const s10 = {};
surgePage.updateSurgeUI(sOk()); s10.under = { txt: sEl.textContent, tip: sEl.title, col: sEl.style.color };
surgePage.updateSurgeUI(sOk({ low_m: -0.02, high_m: 0.03, how: "observed", fit_m: 0.06 })); s10.flat = { txt: sEl.textContent, tip: sEl.title, col: sEl.style.color };
surgePage.updateSurgeUI(sOk({ low_m: 0.12, high_m: 0.33 })); s10.over = { txt: sEl.textContent, col: sEl.style.color };
surgePage.updateSurgeUI({ ok: false, note: "the STOFS forecast is not loaded yet" }); s10.none = { txt: sEl.textContent, tip: sEl.title };
check("10. THE SURGE ROW: under the tide it reads the lowest and when, in the caution color, the tooltip naming the gauge, "
      + "the cycle and how it was tied (NOAA's datums where the gauge is down); within 5 cm it reads 'with the tide', tied "
      + "to the gauge (to the fit); over the tide only, the highest; with no forecast, '--' and why",
      () => s10.under.txt === "-0.28 m · " + at10(T10) && s10.under.col === "var(--warn)" && /Fort Point/.test(s10.under.tip)
            && /Fort Point, 100 m from her/.test(s10.under.tip) && /cycle 20261013 12Z, 10 h old/i.test(s10.under.tip) && /NOAA's datums \(its gauge is not reporting\)/.test(s10.under.tip)
            && s10.flat.txt === "with the tide" && s10.flat.col === "" && /tied to its gauge's observations \(to 0\.06 m\)/.test(s10.flat.tip)
            && s10.over.txt === "+0.33 m · " + at10(T10b) && s10.over.col === ""
            && s10.none.txt === "--" && /not loaded yet/.test(s10.none.tip),
      () => JSON.stringify(s10));
// 10b. A BORROWED SURGE (Andy approved it 2026-10-13): her tide station Seavey Island, which STOFS has no point at, takes
// Fort Point's - the tooltip names where the surge IS, and for which station, and how far apart
surgePage.updateSurgeUI(sOk({ station: "8419870", name: "Seavey Island", km: 0.1, from_id: "8423898", from_name: "Fort Point", from_km: 2.6 }));
s10.lent = { txt: sEl.textContent, tip: sEl.title };
surgePage.updateSurgeUI(sOk()); s10.own = { tip: sEl.title };
check("10b. A BORROWED SURGE IS SAID: 'NOAA STOFS-3D at Fort Point, 100 m from her (for Seavey Island, her tide station, which "
      + "STOFS has no point at; 2.6 km from it)' - the reading as before; a station's own surge says nothing of borrowing",
      () => s10.lent.txt === s10.under.txt && /^NOAA STOFS-3D at Fort Point, 100 m from her \(for Seavey Island, her tide station, which STOFS has no point at; 2\.6 km from it\) against/.test(s10.lent.tip)
            && !/for |has no point/.test(s10.own.tip) && s10.own.tip === s10.under.tip,
      () => JSON.stringify({ lent: s10.lent, own: s10.own }));

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
