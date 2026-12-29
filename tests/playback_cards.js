// tests/playback_cards.js - playback renders EVERY record kind, and populates every card at the cursor (2026-09-25).
//
// Andy: "Playback renders 7 of ~20 record kinds ... Playback should have all data in the log that a real mission
// generates so the reality of a playback is improved ... have playback populate all the cards with all the data
// collected during the run." The recorder now writes a full state snapshot every ten seconds, `ais` records, and the
// page's own card data as client:* records; playback resolves all of it at the cursor (cardsAt) and puts every other
// kind on the timeline instead of dropping it.
//
// DRIVEN: playback.html's own functions - EVERY top-level function and UPPERCASE const of the page, lifted by
// tests/lib/playback_world.js (2026-11-05: a named list of fourteen made every new helper a ReferenceError here) - and
// evaluated over a synthetic log holding ONE RECORD OF EVERY KIND the console writes.
//   1   every kind in the log is rendered: on the timeline, or as a stream the chart and cards draw from - N of N
//       (2026-11-05, KNOWINGLY CHANGED: `ais` is a STREAM now - no timeline row per record; 831 "AIS · N contact(s)" rows
//       buried one log's 70 operator commands - and the check says so)
//   2   cardsAt at the end of the run: every card populated from the LAST value before the cursor
//   3   cardsAt mid-run: the EARLIER nogo readout and wind, only the History rows so far, the AIS snapshot still fresh
//   4   an AIS snapshot older than AIS_STALE_S is not the traffic any more
//   5   summarize: a digest for the timeline that reads the record, not the bookkeeping
//   6   the DOM contract: applyAt writes every card id the markup declares, and render draws ROCs and AIS
//   7   a repeated state snapshot is a sample, not a row
//   8   an older log's /api/logevent `command` copies are NOT commands: no timeline row, not in the Cmds count
//   9   CMD_LABEL names every operator command the console logs (amend ... env), and stays one top-level object
//   9e  a command's row says who gave it and why, before the tab; a record from before sources reads as it did
//   10  loadLog: only the LATEST pick is loaded (two answered out of order); the first frame is drawn before the strip
//   10b a chart_ink record says what was read AND what was not (2026-12-13: the water not read is a list, `unread`)
//       (3 page mutants - the refusal alone, an older record's refusal ignored, a joined count lost: all caught)
//   11  the suite wrote nothing
//
//   node tests/playback_cards.js      # exit 0 = pass, 1 = fail
const fs = require("fs");
const path = require("path");
const PW = require("./lib/playback_world.js");

// crash guard: a death outside a check() is REPORTED, not silent (turn_geometry.js 30)
function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

const H = PW.source();          // static/playback.html, or the sidecar ASV_PLAYBACK names
// ⚠ THIS SUITE WRITES NOTHING: every fs write is counted, and the last line asserts none happened
let writes = 0;
for (const k of ["writeFileSync", "appendFileSync", "mkdirSync", "mkdtempSync", "renameSync", "rmSync", "unlinkSync", "writeFile", "appendFile"]) {
  const orig = fs[k];
  if (typeof orig === "function") fs[k] = function () { writes++; return orig.apply(this, arguments); };
}

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? cond() : cond); note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + note + "]" : ""));
  if (!ok) fails++;
}
const grab = (name) => PW.grab(H, name);
// the page's own functions over a log: its parse, then its cards
function W(EVENTS) {
  const w = PW.world(EVENTS, { window: {} });
  return Object.assign({}, w.g(), { cardsAt: w.fn.cardsAt, summarize: w.fn.summarize, lastBefore: w.fn.lastBefore, fn: w.fn, w });
}

// ── the log: one record of every kind ───────────────────────────────────────────────
const t0 = 1790300000;
const state = (t, over) => ({ t, kind: "state", state: Object.assign({
  mode: "sim", run: "running", autonomy: "auto", behavior: "survey", note: "Survey started", wp_index: 3, wp_total: 40,
  home: { lat: 43.073, lon: -70.71 },
  status: { lat_deg: 43.0731, lon_deg: -70.7101, heading_deg: 100, sog_kn: 2.9, battery_v: 26.1, battery_pct: 88, env_set_kn: 0.31, env_set_deg: 120, crab_deg: -3 },
  env: { ok: true, enabled: true, age_s: 600, wind: { speed_kn: 6.9, dir_from_deg: 300 }, sea: { hs_m: 0.19, tp_s: 3.5, dir_from_deg: 300, derived: true } },
  water: { ok: true, offset_m: 1.086, name: "Seavey Island", data_kind: "observed", age_s: 300 },
  current: { ok: false, note: "gomofs does not cover this position" },
  comms: { mode: "none", ok: false, note: "no link reachable" },
  roc: { rocs: [{ id: "ship-1", name: "Mothership", kind: "ship", lat: 43.08, lon: -70.72 }] },
  supervisor: { holder: "8a29303b", tabs: 1, stale: false } }, over || {}) });
const EVENTS = [
  { t: t0 + 0, kind: "session_start", pid: 1, argv: ["--sim"] },
  { t: t0 + 1, kind: "connect", mode: "sim", host: null },
  state(t0 + 2),
  { t: t0 + 3, kind: "telemetry", run: "running", wp_index: 3, status: { lat_deg: 43.0732, lon_deg: -70.7102, heading_deg: 101, sog_kn: 3.0 } },
  { t: t0 + 4, kind: "client:nogo", text: "1300 zones · floor 2.0 m", cls: "", ready: true },
  { t: t0 + 5, kind: "client:history", what: "banner", text: "Nogo established (1300 nogo zone(s))" },
  { t: t0 + 6, kind: "command", path: "/api/cmd/arm", body: { on: true }, code: 200 },
  { t: t0 + 7, kind: "client:activity", activity: "surveying", detail: "on coverage line 1 of 7", behavior: "survey", line: 1 },
  { t: t0 + 8, kind: "client:guard", shown: true, cls: "guardbar blind", text: "GUARD BLIND 96.8 m off a keep-out" },
  { t: t0 + 9, kind: "client:lines", lines: [{ len_m: 100, plan_s: 60, actual_s: 30 }], turns: [], transits: [{ hop: 1, from: 2, to: 3, m: 653, plan_s: 211, sec: 20 }], runtime: "1:00 · 2:00 left · 33%", survey: "5m @ survey", approach: "1m @ high", wpt: "3 / 40" },
  { t: t0 + 10, kind: "ais", count: 2, vessels: [{ mmsi: 1, name: "TUG ONE", lat: 43.07, lon: -70.70, cog: 90, sog: 4.0 }, { mmsi: 2, name: "FERRY", lat: 43.06, lon: -70.71, cog: 270, sog: 8.5 }] },
  { t: t0 + 20, kind: "client:nogo", text: "1310 zones · floor 2.0 m · +10 chart", cls: "warn", ready: true },
  { t: t0 + 21, kind: "client:history", what: "cmd", text: "Arm" },
  state(t0 + 22, { env: { ok: true, enabled: true, age_s: 60, wind: { speed_kn: 8.0, dir_from_deg: 310 }, sea: { hs_m: 0.25, tp_s: 4.0, dir_from_deg: 310, derived: false } } }),
  { t: t0 + 30, kind: "spawn", lat: 43.073, lon: -70.71 },
  { t: t0 + 31, kind: "log_quiet", reason: "sim boat home and idle for 600 s", resumes: "when a mission is planned" },
  { t: t0 + 32, kind: "log_resume", reason: "mission planned" },
  { t: t0 + 33, kind: "supervisor_took", tab: "8a29303b", took_over: false },
  { t: t0 + 34, kind: "storage_ok", free_mb: 429336 },
  { t: t0 + 35, kind: "loop_fault", error: "ZeroDivisionError", where: "line 1" },
  { t: t0 + 36, kind: "loop_recovered", error: "ZeroDivisionError", count: 3 },
  // the console's own program files out of reach, read again, and a look at them that the drive held; a pass of the
  // 4 Hz loop that did not end, and its end (tests/build_look.py). Each is a row on the timeline, like any of the
  // console's own events.
  { t: t0 + 36.2, kind: "build_unread", why: "FileNotFoundError: [Errno 2] No such file or directory" },
  { t: t0 + 36.3, kind: "build_read", after_s: 12.0, on_disk: "041eab5ad6a5" },
  { t: t0 + 36.4, kind: "build_look_slow", s: 6.6, read: true },
  { t: t0 + 36.5, kind: "loop_stall", s: 2.1, in: "held_home (held_drive_console.py:383)",
    where: "held_home (held_drive_console.py:383) < _run_loop (asv_console.py:14675) < _run (asv_console.py:14589)" },
  { t: t0 + 36.6, kind: "loop_stall_end", s: 4.3 },
  { t: t0 + 37, kind: "logs_compressed", files: 4, raw_mb: 12.1 },
  { t: t0 + 38, kind: "ais_service_exit", code: 1, restart_in_s: 5 },
  { t: t0 + 39, kind: "client:page_stall", gap_ms: 5200, mode: "survey" },
  { t: t0 + 40, kind: "client:survey_lines", reason: "run end", lines: [{ len_m: 100, plan_s: 60, actual_s: 62 }], turns: [], total_len_m: 100 },
  { t: t0 + 41, kind: "client:guard_low", how: "helm", clearance_m: 2.1 },
  { t: t0 + 42, kind: "client:berth_grant", at: { lat: 43.073, lon: -70.71 } },
  // a passage's progress, every five minutes and at each new section (2026-12-13): its row reads the operator's line
  { t: t0 + 42.5, kind: "client:passage_progress", id: "Pm4x1", way: "passage", state: "running", sec: 0, sent: 1, n: 5,
    total_m: 50000, left_m: 47000, made_m: 3000, port_m: 27000, port: "P1", sog_kn: 9.7, made_kn: null, plan_kn: 7,
    eta_made_s: null, eta_plan_s: 13052, fuel: 200, fuel_port: 192.1, fuel_ok: true, override: false, fuel_route_end: null,
    text: "sailing section 1 of 5 (the next one sent) · route aboard to its end 17.0 km · ~1h 45m" },
  { t: t0 + 43, kind: "disconnect", mode: "sim" },
  // the console's watch of its PC (2026-12-13): a change of power, a refused keep-awake request, a sleep - each a row
  { t: t0 + 44, kind: "host_power", ac: false, battery_pct: 34, charging: false, saver: false, left_s: 5400, no_battery: false, why: "source" },
  { t: t0 + 45, kind: "host_awake", held: true, display: false, why: "refused" },
  { t: t0 + 48, kind: "host_gap", from: t0 + 45.5, to: t0 + 47.9, asleep_s: 2.4, how: "suspend", armed: true, run: "running", behavior: "survey" },
  // the load, once a minute (2026-12-13): the console's and the page's - a quiet minute of each, a stream (no row; 9f)
  { t: t0 + 50, kind: "host_load", span_s: 60, ticks: 240, late: 0, gap_ms_mean: 251.2, gap_ms_worst: 262.0, work_ms_mean: 1.1,
    work_ms_worst: 4.2, clamped: 0, cpu_s: 1.2, cpu_pct: 2.0, pc_cpu_pct: 11.5, threads: 31, sse: 1, sse_dropped: 0 },
  { t: t0 + 51, kind: "client:perf", span_s: 60, frames: 240, frame_ms_mean: 3.1, frame_ms_worst: 12.0, render_n: 260,
    render_ms_mean: 2.2, render_ms_worst: 9.5, long_n: 0, long_ms: 0, long_worst_ms: 0, heap_mb: 88.1, lag_ms_min: 4,
    lag_ms_max: 31, timer_gap_ms_worst: 512, hidden_s: 0, role: "main", sup: true, track: 900 },
  { t: t0 + 90, kind: "session_end" },
];
const kinds = [...new Set(EVENTS.map((e) => e.kind))];

console.log("Playback renders every record kind, and populates every card at the cursor:");
let R = null, err = null;
try { R = W(EVENTS); } catch (e) { err = e; }
check("0. the page's own functions evaluate over the synthetic log", () => !err && !!R, () => err ? "THREW " + err.message : kinds.length + " kinds in the log");
if (!R) { console.log("\n1 CHECK(S) FAILED"); process.exit(1); }

// 1. EVERY KIND RENDERED. `state`, `telemetry` and `ais` are streams (the track, the cards, the targets layer);
// everything else must be on the timeline. "7 of ~20" was the gap. ⚠ KNOWINGLY CHANGED 2026-11-05: `ais` was a timeline
// row per record (831 of them buried 70 operator commands in one log); it is a stream now - drawn and carded through the
// target model (the AIS sensor holds the record's two contacts) - and it must NOT be on the timeline.
const STREAMS = ["telemetry", "state", "ais", "host_load", "client:perf"];
const onTimeline = new Set(R.MARKS.map((m) => m.ev && m.ev.kind));
const rendered = kinds.filter((k) => onTimeline.has(k) || STREAMS.includes(k));
const missing = kinds.filter((k) => !rendered.includes(k));
const aisSensor = R.PB && R.PB.tgt && R.PB.tgt.ais;
check("1. every kind in the log is rendered - on the timeline, or as the track / card / target streams: " + rendered.length + " of " + kinds.length
      + "; the `ais` stream has no row per record and is in the target model",
      () => missing.length === 0 && R.FIXES.length === 3 && R.STATES.length === 2 && R.AIS.length === 1
            && !onTimeline.has("ais") && !!aisSensor && aisSensor.recs.length === 1 && Object.keys(aisSensor.tracks).length === 2
            && Object.keys(R.CLIENT).sort().join(",") === "activity,berth_grant,guard,guard_low,history,lines,nogo,page_stall,passage_progress,perf,survey_lines",
      () => (missing.length ? "NOT rendered: " + missing.join(", ") : "all " + kinds.length) + "; fixes " + R.FIXES.length + ", states " + R.STATES.length
            + ", ais on the timeline " + onTimeline.has("ais") + ", ais tracks " + (aisSensor ? Object.keys(aisSensor.tracks).length : "none")
            + ", client kinds " + Object.keys(R.CLIENT).sort().join(","));

// 2. THE CARDS AT THE END OF THE RUN: the LAST value before the cursor, for each.
const cEnd = R.cardsAt(t0 + 89);
check("2. cardsAt at the end of the run: wind, sea, set, water, current, comms, supervisor from the LAST state snapshot; "
      + "nogo, intent, guard, lines and run-time from the LAST client records; history newest first; the ROC on the chart",
      () => cEnd.wind === "8 kn @ 310° · 1 min" && cEnd.sea === "0.25 m / 4s @ 310°" && cEnd.set === "0.31 kn @ 120° · crab -3°"
            && cEnd.water === "+1.09 m · Seavey Island · 5 min" && /^-- \(gomofs/.test(cEnd.current) && cEnd.comms === "NONE · -- · no link reachable"
            && cEnd.super === "tab 8a29303b · 1 tab(s)" && cEnd.nogo === "1310 zones · floor 2.0 m · +10 chart" && cEnd.nogoCls === "warn"
            && cEnd.intent === "SURVEYING — on coverage line 1 of 7" && cEnd.guard === "GUARD BLIND 96.8 m off a keep-out"
            && cEnd.lines.length === 1 && cEnd.lines[0].actual_s === 62 && cEnd.runtime === "—"
            && cEnd.history.length === 2 && cEnd.history[0].text === "Arm" && cEnd.history[1].text.startsWith("Nogo established")
            && cEnd.roc.length === 1 && cEnd.roc[0].name === "Mothership",
      () => JSON.stringify({ wind: cEnd.wind, sea: cEnd.sea, set: cEnd.set, water: cEnd.water, current: cEnd.current, comms: cEnd.comms,
                             sup: cEnd.super, nogo: cEnd.nogo, intent: cEnd.intent, guard: cEnd.guard, lines: cEnd.lines.length,
                             runtime: cEnd.runtime, hist: cEnd.history.map((h) => h.text), roc: cEnd.roc.length }).slice(0, 400));

// 3. MID-RUN: the earlier values, and only the history so far. The AIS snapshot (t0+10) is 5 s old here: fresh.
const cMid = R.cardsAt(t0 + 15);
check("3. cardsAt mid-run: the EARLIER nogo readout and wind, only the History rows so far, the LINES tick's run-time and "
      + "its transit (none at the end, where the run-end table has none), and the AIS snapshot still fresh",
      () => cMid.wind === "6.9 kn @ 300° · 10 min" && cMid.nogo === "1300 zones · floor 2.0 m" && cMid.nogoCls === ""
            && cMid.history.length === 1 && cMid.history[0].text.startsWith("Nogo established")
            && cMid.runtime === "1:00 · 2:00 left · 33%" && cMid.survey === "5m @ survey"
            && cMid.transits.length === 1 && cMid.transits[0].sec === 20 && cEnd.transits.length === 0
            && Array.isArray(cMid.ais) && cMid.ais.length === 2 && cMid.ais[0].name === "TUG ONE",
      () => JSON.stringify({ wind: cMid.wind, nogo: cMid.nogo, hist: cMid.history.length, runtime: cMid.runtime, ais: cMid.ais && cMid.ais.length }));

// 4. STALE TRAFFIC IS NOT TRAFFIC. At t0+89 the only snapshot is 79 s old: the card says no traffic, the chart draws none.
check("4. an AIS snapshot older than AIS_STALE_S is not the traffic any more (null, not the last one)",
      () => cEnd.ais === null && R.cardsAt(t0 + 10 + 60).ais !== null && R.cardsAt(t0 + 10 + 61).ais === null,
      () => "at +89 s: " + JSON.stringify(cEnd.ais) + "; at exactly 60 s: shown; at 61 s: null");

// 5. THE DIGEST. A record's own fields, its text or detail when it has one, never the bookkeeping.
const dSpawn = R.summarize(EVENTS.find((e) => e.kind === "spawn"));
const dHist = R.summarize(EVENTS.find((e) => e.kind === "client:history"));
const dAct = R.summarize(EVENTS.find((e) => e.kind === "client:activity"));
const dStall = R.summarize(EVENTS.find((e) => e.kind === "client:page_stall"));
const dPass = R.summarize(EVENTS.find((e) => e.kind === "client:passage_progress"));
const mPass = R.MARKS.find((m) => m.ev && m.ev.kind === "client:passage_progress");
check("5. summarize: a spawn reads its lat/lon, a history row its text, an activity its activity and detail, a stall its gap; "
      + "a passage's progress has a timeline row, and it reads the line the operator's card read",
      () => /lat=43\.073/.test(dSpawn) && /lon=-70\.71/.test(dSpawn) && !/\bkind=|\bt=|\biso=/.test(dSpawn)
            && dHist.startsWith("Nogo established") && dAct === "surveying — on coverage line 1 of 7" && /gap_ms=5200/.test(dStall)
            && !!mPass && dPass === "sailing section 1 of 5 (the next one sent) · route aboard to its end 17.0 km · ~1h 45m",
      () => JSON.stringify([dSpawn, dHist, dAct, dStall, dPass, !!mPass]));

// 6. THE DOM CONTRACT: the markup declares each card id, applyAt writes each, render draws the ROCs and the AIS.
const IDS = ["m_wind", "m_sea", "m_set", "m_current", "m_water", "m_nogo", "m_comms", "m_runtime", "m_survey", "m_approach", "m_super",
             "m_intent", "m_guard", "l_table", "a_list", "h_list",
             // 2026-11-05, the mission record: the guard's rung, the Environment, Session and Vessel rows
             "m_glevel", "e_wind", "e_sea", "e_set", "e_forcing", "e_current", "e_water", "e_density", "e_buoys",
             "s_vessel", "s_port", "s_mode", "s_build", "s_tz", "s_prev", "v_cog", "v_spd", "v_att", "v_hold", "a_sensors",
             // 2026-12-13: the PC the console ran on - held awake or not, its power, its sleeps so far
             "s_pc",
             // review 2026-11-05: what the Targets card cannot show is SAID in the card, not over the chart
             "a_notice"];
const applySrc = grab("applyAt"), renderSrc = grab("render");
const noMarkup = IDS.filter((id) => !H.includes('id="' + id + '"'));
const noWrite = IDS.filter((id) => !applySrc.includes('$("#' + id + '")'));
check("6. the DOM contract: every card id is in the markup and written by applyAt; render draws ROC markers and every sensor's "
      + "contacts (cards.targets); the notices - no traffic record, the AVOIDING fallback, a BLIND model - are the card's, not "
      + "text over the chart",
      () => noMarkup.length === 0 && noWrite.length === 0 && /cards\.roc/.test(renderSrc) && /cards\.targets/.test(renderSrc)
            && !/no traffic record/.test(renderSrc) && /targetNotices\(c\)/.test(applySrc)
            && /c\.transits/.test(applySrc)
            && /cardsAt\(absT\)/.test(renderSrc),
      () => "missing markup: " + (noMarkup.join(",") || "none") + "; not written: " + (noWrite.join(",") || "none"));

// 7. THE CADENCE DOES NOT FLOOD THE TIMELINE. The two state snapshots in this log say the same thing (only the env
// differs): one row, not two. A third with a new note would be a row again.
const stateRows = R.MARKS.filter((m) => m.cls === "state" && m.ev && m.ev.kind === "state");
const R7 = W(EVENTS.concat([state(t0 + 50, { note: "Return-to-Home: following the ENC route", behavior: "rth" })]));
const stateRows7 = R7.MARKS.filter((m) => m.cls === "state" && m.ev && m.ev.kind === "state");
check("7. a state snapshot that repeats the last one's autonomy, note and behavior is a sample, not a timeline row - one row "
      + "for the two here, a second row when the note changes",
      () => stateRows.length === 1 && stateRows7.length === 2 && /Return-to-Home/.test(stateRows7[1].det),
      () => stateRows.length + " row(s) for 2 identical snapshots; " + stateRows7.length + " with a changed third");

// 8. THE LOGEVENT COPY IS NOT A COMMAND. Until 2026-11-05 every page post was written twice - its client:* record and a
// `command` of /api/logevent with the same body: 777 of one log's 847 "commands". The older recordings still hold the
// copies; playback skips them, so neither the timeline nor the Cmds pill counts them. A real command beside them stays.
const ev8 = EVENTS.concat([
  { t: t0 + 44, kind: "command", path: "/api/logevent", body: { kind: "nogo", text: "x" }, code: 200 },
  { t: t0 + 45, kind: "command", path: "/api/logevent", body: { kind: "history", text: "y" }, code: 200 },
  { t: t0 + 46, kind: "command", path: "/api/cmd/stop", body: {}, code: 200 },
]);
const R8 = W(ev8);
const cmdRows8 = R8.MARKS.filter((m) => m.cls.startsWith("cmd"));
check("8. an older log's /api/logevent `command` copies get no timeline row and are not counted as commands; a real command beside them is",
      () => !R8.MARKS.some((m) => m.ev && m.ev.path === "/api/logevent") && cmdRows8.length === 2
            && cmdRows8.some((m) => m.lab === "STOP") && cmdRows8.some((m) => m.lab === "ARM"),
      () => "command rows: " + cmdRows8.map((m) => m.lab).join(",") + "; logevent rows " + R8.MARKS.filter((m) => m.ev && m.ev.path === "/api/logevent").length);

// 9. EVERY OPERATOR COMMAND HAS ITS NAME, and CMD_LABEL stays the one top-level object the console's other readers expect.
const NEW_CMDS = { "/api/cmd/amend": "AMEND", "/api/cmd/reapproach": "RE-APPROACH", "/api/cmd/escape": "ESCAPE", "/api/cmd/hold_clear": "HOLD CLEAR",
                   "/api/cmd/speed": "SPEED", "/api/cmd/reset": "RESET", "/api/cmd/spawn": "SPAWN", "/api/vessel": "VESSEL", "/api/ports": "PORT",
                   "/api/cmd/energy": "ENERGY", "/api/ais/test": "AIS TEST", "/api/ais/radius": "AIS RADIUS", "/api/env": "ENV CFG" };
const ev9 = Object.keys(NEW_CMDS).map((p, i) => ({ t: t0 + 50 + i, kind: "command", path: p, body: p === "/api/cmd/amend" ? { route: [{ lat: 43, lon: -70 }], note: "AIS way round" } : {}, code: 200 }));
const R9 = W(EVENTS.concat(ev9));
const labs9 = ev9.map((e) => (R9.MARKS.find((m) => m.ev === e) || {}).lab);
const bad9 = Object.keys(NEW_CMDS).filter((p, i) => labs9[i] !== NEW_CMDS[p]);
const amendRow = R9.MARKS.find((m) => m.ev === ev9[0]);
check("9. CMD_LABEL names all 13 commands the mission record added (amend ... env) - an amend row says its route and note - and is still "
      + "a top-level `const CMD_LABEL = {` ... `\\n};`",
      () => bad9.length === 0 && /^const CMD_LABEL = \{[\s\S]*?\n\};/m.test(H) && /1 wpts/.test(amendRow.det) && /AIS way round/.test(amendRow.det),
      () => (bad9.length ? "unnamed or misnamed: " + bad9.map((p) => p + "=" + labs9[Object.keys(NEW_CMDS).indexOf(p)]).join(", ") : "all named") + "; amend det " + (amendRow && amendRow.det));

// 9b. A GAP IN THE RECORDING SAYS WHAT IT IS (2026-12-12). The session log could not be written for a while - the PC
// slept with the file open on a removable drive. What the console held through it is written when the file opens, each
// record at the time it was made, and `log_gap` closes it: the LAST record of the gap in the file. Its row stands where
// the gap BEGAN - ahead of the records written late, the one made at its first instant included.
const g0 = t0 + 1000;
const tel = (t) => ({ t, kind: "telemetry", run: "running", wp_index: 3,
                      status: { lat_deg: 43.0733, lon_deg: -70.7103, heading_deg: 101, sog_kn: 3.0 } });
const RG = W([
  state(g0),
  tel(g0 + 8),                                                                         // the last record written before it
  { t: g0 + 9, kind: "command", path: "/api/cmd/stop", body: {}, code: 200 },          // the write refused: held
  { t: g0 + 12, kind: "command", path: "/api/cmd/hold", body: {}, code: 200 },         // held too
  { t: g0 + 30, kind: "log_gap", from: g0 + 9, to: g0 + 30, last_t: g0 + 8, why: "OSError: [Errno 22] Invalid argument",
    lost: 19, lost_kinds: { telemetry: 17, state: 2 }, lost_from: g0 + 14, lost_to: g0 + 29, held: 2, tries: 4 },
  { t: g0 + 31, kind: "telemetry", run: "running", wp_index: 3, status: { lat_deg: 43.0733, lon_deg: -70.7103, heading_deg: 101, sog_kn: 3.0 } },
]);
const gapRow = RG.MARKS.find((m) => m.ev && m.ev.kind === "log_gap");
const gapAt = RG.MARKS.indexOf(gapRow);
const cmdsAt = RG.MARKS.map((m, i) => (m.ev && m.ev.kind === "command" ? i : -1)).filter((i) => i >= 0);
check("9b. a gap in the recording has a row that says what it is - RECORDING GAP: how long, how many records written late, "
      + "how many lost, of which kinds and from when to when into the gap, and why - standing where the gap BEGAN: ahead of both commands held through "
      + "it, the one made at its very first instant too, though the gap's record is after them in the file",
      () => gapRow && gapRow.lab === "RECORDING GAP" && gapRow.t === g0 + 9 && gapAt >= 0 && cmdsAt.length === 2
            && cmdsAt.every((i) => gapAt < i) && RG.MARKS[cmdsAt[0]].t === g0 + 9
            && gapRow.det === "0:21 · 2 records written late · 19 lost (2 state, 17 telemetry), from 0:05 to 0:20 into it · OSError: [Errno 22] Invalid argument",
      () => gapRow ? gapRow.lab + " @ +" + (gapRow.t - g0) + " s, row " + gapAt + " (the commands are rows " + cmdsAt.join(", ") + "): " + gapRow.det : "no row");
const RG1 = W([state(g0), { t: g0 + 4, kind: "ev" }, { t: g0 + 5, kind: "log_gap", from: g0 + 4, to: g0 + 5, why: "", lost: 0, lost_kinds: {}, held: 1 }]);
const gapRow1 = RG1.MARKS.find((m) => m.ev && m.ev.kind === "log_gap");
const RG2 = W([state(g0), { t: g0 + 5, kind: "log_gap", from: g0 + 4, to: g0 + 5, lost: 1, lost_kinds: { telemetry: 1 }, held: 0 },
               { t: g0 + 6, kind: "log_gap" }]);
const gapRows2 = RG2.MARKS.filter((m) => m.ev && m.ev.kind === "log_gap");
check("9c. ... one record reads in the singular and a gap that lost nothing says so; a gap with no why still says the "
      + "rest, and one that says nothing at all is still a row, at its own time",
      () => gapRow1 && gapRow1.det === "0:01 · 1 record written late · none lost"
            && gapRows2.length === 2 && gapRows2[0].det === "0:01 · 0 records written late · 1 lost (1 telemetry)"
            && gapRows2[1].t === g0 + 6 && gapRows2[1].det === "0:00 · 0 records written late · none lost",
      () => (gapRow1 ? gapRow1.det : "no row") + " | " + gapRows2.map((r) => r.det).join(" | "));

// 9d. a gap whose times are not numbers. +null, +"" and +[] are all 0, which is finite: the row stood at time zero, at
// the head of the timeline, and its length read as the whole of the epoch.
const RG3 = W([state(g0), { t: g0 + 40, kind: "log_gap", from: null, to: "", lost: 2, lost_kinds: { state: 2 }, lost_from: null, lost_to: g0 + 39, held: 0 },
               { t: g0 + 50, kind: "log_gap", from: g0 + 44, to: g0 + 50, lost: 3, lost_kinds: { state: 3 }, lost_from: g0 + 40, lost_to: g0 + 49, held: 0 }]);
const gapRows3 = RG3.MARKS.filter((m) => m.ev && m.ev.kind === "log_gap");
check("9d. a gap whose times are not numbers - null, an empty string - stands at its record's own time, never at "
      + "time zero at the head of the timeline, and says no span for a loss it cannot place: one whose times are "
      + "missing, or begin before the gap does",
      () => gapRows3.length === 2 && gapRows3[0].t === g0 + 40 && gapRows3[0].det === "0:00 · 0 records written late · 2 lost (2 state)"
            && gapRows3[1].t === g0 + 44 && gapRows3[1].det === "0:06 · 0 records written late · 3 lost (3 state)"
            && RG3.MARKS.indexOf(gapRows3[0]) > 0,
      () => gapRows3.map((r) => "@ +" + (r.t - g0) + " s: " + r.det).join(" | ") + "; first row at index " + RG3.MARKS.indexOf(gapRows3[0]));

// 9d2. WHAT THE FILE DID NOT KEEP (2026-12-28). A drive that drops out loses lines the console had been told were
// written, and says so only by refusing the next write. The console reads the file back when it opens: the lines it
// still has are written again, ahead of what it held (`again`; `unread` of them out of a part that could not be read),
// and those it no longer has are counted among the lost (`gone`, made from gone_from to gone_to - before the gap).
const WHY9 = "OSError: [Errno 22] Invalid argument";
const gapOf = (over) => Object.assign({ t: g0 + 30, kind: "log_gap", from: g0 + 12, to: g0 + 30, last_t: g0 + 10, why: WHY9,
  held: 1, lost: 0, lost_kinds: {}, lost_from: null, lost_to: null, tries: 3, again: 0, again_from: null, again_to: null,
  unread: 0, gone: 0, gone_from: null, gone_to: null }, over);
const stop12 = { t: g0 + 12, kind: "command", path: "/api/cmd/stop", body: {}, code: 200 };       // the write refused: held
const rowOf = (events) => { const w = W(events); const r = w.MARKS.find((m) => m.ev && m.ev.kind === "log_gap");
                            return r ? { t: r.t - g0, lead: !!r.lead, det: r.det, at: w.MARKS.indexOf(r), marks: w.MARKS } : null; };
const RA = rowOf([state(g0), tel(g0 + 8), tel(g0 + 9), tel(g0 + 10), stop12,
                  gapOf({ again: 2, again_from: g0 + 9, again_to: g0 + 10 })]);
const RA1 = rowOf([state(g0), tel(g0 + 10), stop12, gapOf({ again: 1, again_from: g0 + 10, again_to: g0 + 10, unread: 1 })]);
const RA3 = rowOf([state(g0), tel(g0 + 10), stop12, gapOf({ again: 3, again_from: g0 + 8, again_to: g0 + 10, unread: 2 })]);
check("9d2. a gap whose record says lines were WRITTEN AGAIN says so on its row - the file had not kept them, and they "
      + "are in the recording, each at its own time - and, of those, how many came out of a part that could not be "
      + "read and so may be here twice; nothing is missing, so the row stands where the gap began, as before",
      () => RA && RA.t === 12 && RA.lead === true
            && RA.det === "0:18 · 1 record written late · 2 written again, the file not having kept them · none lost · " + WHY9
            && RA1.det === "0:18 · 1 record written late · 1 written again, the file not having kept it (1 out of a part "
               + "that could not be read: it may be here twice) · none lost · " + WHY9
            && RA3.det === "0:18 · 1 record written late · 3 written again, the file not having kept them (2 out of a part "
               + "that could not be read: they may be here twice) · none lost · " + WHY9,
      () => [RA, RA1, RA3].map((r) => (r ? "@ +" + r.t + " s: " + r.det : "no row")).join(" | "));
const RGN = rowOf([state(g0), tel(g0 + 10), stop12,
                   gapOf({ lost: 3, lost_kinds: { telemetry: 3 }, lost_from: g0 + 2, lost_to: g0 + 6, again: 1,
                           again_from: g0 + 10, again_to: g0 + 10, gone: 3, gone_from: g0 + 2, gone_to: g0 + 6 })]);
const RGN2 = rowOf([state(g0), tel(g0 + 10), stop12,
                    gapOf({ lost: 5, lost_kinds: { command: 1, telemetry: 4 }, lost_from: g0 + 2, lost_to: g0 + 29,
                            gone: 3, gone_from: g0 + 2, gone_to: g0 + 6 })]);
check("9d3. records the file lost FOR GOOD - written before the first refused write, and no longer held by the console - "
      + "are counted among the lost, and were made before the gap began: the row stands where THEY begin, after the "
      + "last record before them, says how long the recording has a hole from there, and says which of the lost they are",
      () => RGN && RGN.t === 2 && RGN.lead === false && RGN.at === 1
            && RGN.det === "0:28 · 1 record written late · 1 written again, the file not having kept it · 3 lost (3 telemetry), "
               + "from 0:00 to 0:04 into it, written and not kept by the file · " + WHY9
            && RGN2.t === 2 && RGN2.det === "0:28 · 1 record written late · 5 lost (1 command, 4 telemetry), from 0:00 to 0:27 "
               + "into it, 3 of them written and not kept by the file · " + WHY9,
      () => [RGN, RGN2].map((r) => (r ? "@ +" + r.t + " s, row " + r.at + ": " + r.det : "no row")).join(" | "));
// A RECORDING FROM BEFORE THE CONSOLE COUNTED THEM: its gap record says `lost: 0`, has no `again`, and names the last
// record the console had written (last_t) - which is not in the file. Four recordings of December 2026 are so.
const OLD = { t: g0 + 21, kind: "log_gap", from: g0 + 18, to: g0 + 21, last_t: g0 + 17, why: WHY9, held: 2, lost: 0,
              lost_kinds: {}, lost_from: null, lost_to: null, tries: 3 };
const stop18 = { t: g0 + 18, kind: "command", path: "/api/cmd/stop", body: {}, code: 200 };
const RO = rowOf([state(g0), stop18, tel(g0 + 19), OLD, tel(g0 + 22)]);
const ROK = rowOf([state(g0), tel(g0 + 17), stop18, tel(g0 + 19), OLD, tel(g0 + 22)]);         // the file kept last_t's record
const ROQ = rowOf([state(g0), tel(g0 + 17), Object.assign({}, OLD, { held: 0, tries: 0, from: g0 + 20, lost: 4,
                   lost_kinds: { telemetry: 4 }, lost_from: g0 + 20, lost_to: g0 + 21, why: "the recorder's queue was full" })]);
const RON = rowOf([state(g0), stop18, tel(g0 + 19), Object.assign({}, OLD, { again: 0 }), tel(g0 + 22)]);
check("9d4. a recording made BEFORE the console counted them says 'none lost' over a hole: its gap's record names the "
      + "last record the console had written, and the file's last record before those written late is older. The "
      + "row finds it: it stands after the last record the file holds, and says how much is not in the file and "
      + "that the console of that day did not count it",
      () => RO && RO.t === 0 && RO.lead === false && RO.at === 1
            && RO.det === "0:21 · 2 records written late · none lost · its first 0:18 not in the file: written, not kept, "
               + "and not counted by the console that made this recording · " + WHY9,
      () => (RO ? "@ +" + RO.t + " s, row " + RO.at + ": " + RO.det : "no row"));
check("9d5. ... and only there: a file that holds the record its gap names says nothing of the kind, nor does a hole in "
      + "the queue, nor a record that says what was written again - the console that made it read the file back",
      () => ROK.t === 18 && ROK.lead === true && ROK.det === "0:03 · 2 records written late · none lost · " + WHY9
            && ROQ.det === "0:01 · 0 records written late · 4 lost (4 telemetry), from 0:00 to 0:01 into it · the recorder's queue was full"
            && RON.t === 18 && RON.det === "0:03 · 2 records written late · none lost · " + WHY9,
      () => [ROK, ROQ, RON].map((r) => (r ? "@ +" + r.t + " s: " + r.det : "no row")).join(" | "));
const RX1 = rowOf([state(g0), tel(g0 + 10), stop12, gapOf({ again: 2, again_from: g0 + 9, again_to: g0 + 10, unread: 5 })]);
const RX2 = rowOf([state(g0), tel(g0 + 10), stop12,
                   gapOf({ lost: 2, lost_kinds: { telemetry: 2 }, lost_from: g0 + 2, lost_to: g0 + 6, gone: 5,
                           gone_from: g0 + 2, gone_to: g0 + 6 })]);
const RX3 = rowOf([state(g0), stop18, tel(g0 + 19), Object.assign({}, OLD, { last_t: String(g0 + 17) }), tel(g0 + 22)]);
check("9d6. counts that do not add up are held to what can be - no more unread than were written again, no more gone "
      + "than were lost - and a last_t that is no number is no time: nothing is concluded from it",
      () => RX1.det === "0:18 · 1 record written late · 2 written again, the file not having kept them (2 out of a part "
               + "that could not be read: they may be here twice) · none lost · " + WHY9
            && RX2.t === 2 && RX2.det === "0:28 · 1 record written late · 2 lost (2 telemetry), from 0:00 to 0:04 into it, "
               + "written and not kept by the file · " + WHY9
            && RX3.t === 18 && RX3.lead === true && RX3.det === "0:03 · 2 records written late · none lost · " + WHY9,
      () => [RX1, RX2, RX3].map((r) => (r ? "@ +" + r.t + " s: " + r.det : "no row")).join(" | "));

// 9e. WHO GAVE THE ORDER (2026-12-13, the plan of 2026-12-12). A command's record says who gave it - `src`: the operator's
// press, or the console's own (its governor, guard, passage, chain ...), or "unknown" where the POST named none - and why
// (`why`). The row says it, before the tab: "operator", or "console: <src>", or "source unknown", the reason in brackets;
// a refusal's words first. A record with no `src` - every recording from before - reads exactly as it did.
// PROVEN BY MUTATION (2026-12-13): the source dropped, "source unknown" printed for a record with none, and the reason
// dropped, each -> 9e.
const s0 = t0 + 2000;
const ev9e = [
  { t: s0 + 1, kind: "command", path: "/api/cmd/stop", body: {}, code: 200, src: "operator", why: "STOP", client: "tab-0123" },
  { t: s0 + 2, kind: "command", path: "/api/cmd/speed", body: { speed: "low" }, code: 200, src: "governor",
    why: "role turn, a slow-radius turn", client: "abcdef12" },
  { t: s0 + 3, kind: "command", path: "/api/cmd/hold", body: {}, code: 200, src: "unknown" },
  { t: s0 + 4, kind: "command", path: "/api/cmd/pause", body: {}, code: 200, client: "abcdef12" },
  { t: s0 + 5, kind: "command", path: "/api/cmd/rth", body: { route: [{ lat: 43, lon: -70 }] }, code: 409,
    error: "ARM before commanding the boat", src: "chain", why: "End of plan RTH, at the end of the plan she flew" },
  { t: s0 + 6, kind: "command", path: "/api/cmd/start", body: {}, code: 200, src: "resume", client: "abcdef12" },
];
const R9e = W([state(s0)].concat(ev9e));
const det9e = ev9e.map((e) => (R9e.MARKS.find((m) => m.ev === e) || {}).det);
check("9e. a command's row says WHO GAVE IT and why, before the tab - \"operator\", \"console: <source>\", \"source unknown\" - "
      + "a refusal's words first; one with no source reads as it always did",
      () => det9e[0] === "operator (STOP) · tab tab-0123"
            && det9e[1] === "low · console: governor (role turn, a slow-radius turn) · tab abcdef12"
            && det9e[2] === "source unknown" && det9e[3] === "tab abcdef12"
            && det9e[4] === "1 wpts · REJECTED 409 (ARM before commanding the boat) · console: chain (End of plan RTH, at the end of the plan she flew)"
            && det9e[5] === "console: resume · tab abcdef12",
      () => JSON.stringify(det9e));

// 9f. THE LOAD, ONCE A MINUTE (2026-12-13): the console's host_load and the page's client:perf are streams - a row each
// would be 720 in six hours - and a BAD minute has a row: late ticks or one past the clamp (the console's), a long task
// over a second (the page's). A quiet minute of each has none. THE ROWS' WORDS, one fixed list.
const s9f = t0 + 3000;
const hl = (o) => Object.assign({ kind: "host_load", span_s: 60, ticks: 240, late: 0, gap_ms_mean: 251, gap_ms_worst: 262, work_ms_mean: 1,
                                  work_ms_worst: 4, clamped: 0, cpu_s: 1.2, cpu_pct: 2, pc_cpu_pct: 11, threads: 31, sse: 1, sse_dropped: 0 }, o);
const pf = (o) => Object.assign({ kind: "client:perf", span_s: 60, frames: 240, frame_ms_mean: 3, frame_ms_worst: 12, render_n: 260,
                                  render_ms_mean: 2, render_ms_worst: 9, long_n: 0, long_ms: 0, long_worst_ms: 0, heap_mb: 88,
                                  lag_ms_min: 4, lag_ms_max: 31, timer_gap_ms_worst: 512, hidden_s: 0, role: "main", sup: true, track: 900 }, o);
const ev9f = [
  hl({ t: s9f + 1 }),                                                                           // quiet: no row
  hl({ t: s9f + 61, late: 3, gap_ms_worst: 1840, clamped: 1, cpu_pct: 12.3, pc_cpu_pct: 64.6, sse_dropped: 2 }),   // bad
  hl({ t: s9f + 121, late: 1, gap_ms_worst: 420.4, cpu_pct: null, pc_cpu_pct: null }),          // one late tick: bad
  hl({ t: s9f + 181, late: 0, clamped: 1, gap_ms_worst: 1300, sse_dropped: 1 }),               // one clamped: bad
  pf({ t: s9f + 2 }),                                                                           // quiet: no row
  pf({ t: s9f + 62, long_n: 3, long_ms: 2100, long_worst_ms: 1460, frame_ms_worst: 120.4, render_ms_worst: 80.2 }),  // bad
  pf({ t: s9f + 122, long_n: 1, long_ms: 1000, long_worst_ms: 1000 }),                         // a second exactly: not bad
  pf({ t: s9f + 182, long_n: null, long_ms: null, long_worst_ms: null, heap_mb: null }),        // no long-task figures
  pf({ t: s9f + 242, long_n: 1, long_ms: 1200, long_worst_ms: 1200, role: "main", sup: false, frame_ms_worst: null, render_ms_worst: null }),
];
const R9f = W([state(s9f)].concat(ev9f));
const rows9f = ev9f.map((e) => { const m = R9f.MARKS.find((x) => x.ev === e); return m ? m.lab + " | " + m.det : null; });
const WANT9F = [
  null,
  "LOAD | 3 late ticks (worst gap 1.8 s) · 1 tick past the 1 s clamp (simulated time lost) · console CPU 12% · PC CPU 65% · 2 frames not sent to a slow window",
  "LOAD | 1 late tick (worst gap 0.4 s)",
  "LOAD | 1 tick past the 1 s clamp (simulated time lost) · console CPU 2% · PC CPU 11% · 1 frame not sent to a slow window",
  null,
  "PAGE LOAD | longest task 1.5 s (3 over 50 ms, 2.1 s in all) · worst frame 120 ms · worst redraw 80 ms · main, supervising",
  null,
  null,
  "PAGE LOAD | longest task 1.2 s (1 over 50 ms, 1.2 s in all) · main",
];
check("9f. the load, once a minute, is a stream: a quiet minute of the console's (host_load) and of the page's (client:perf) "
      + "has no row; a BAD one has one - a late tick, one past the 1 s clamp, a long task over a second (not a second "
      + "exactly) - and the rows' words are exactly these",
      () => JSON.stringify(rows9f) === JSON.stringify(WANT9F) && R9f.CLIENT.perf.length === 5,
      () => JSON.stringify(rows9f));

// 10. ONLY THE LATEST PICK IS LOADED, AND THE FIRST FRAME IS DRAWN BEFORE THE STRIP (review 2026-11-05). loadLog itself,
// with the page's own parseSession, over a fetch the suite answers in the order it chooses; the DOM-bound steps are
// stubs that record their call.
(async () => {
  const FN = PW.functions(H), CN = PW.consts(H), have = new Set(FN.map((f) => f.name));
  const STUBS = ["stopPlay", "showEmpty", "hideEmpty", "buildEventList", "buildRunList", "fitToData", "applyAt", "stripShow", "render", "updateMeta", "seek"]
    .filter((n) => have.has(n));
  // eslint-disable-next-line no-new-func
  const mkLoader = new Function("INJ", `"use strict";
    let FIXES = [], STATES = [], MARKS = [], AIS = [], CLIENT = {}, PB = null, T0 = 0, T1 = 0, DUR = 0;
    let pt = 0, playing = false, draggingScrub = false, zoom = 14, center = {lat: 0, lon: 0}, follow = true,
        showTrack = true, showPlan = true, showTgt = true, showKo = true, showEnv = true;
    let EVENTS = [], loadGen = 0, loadedName = null;
    const window = {}, $ = () => null, fetch = INJ.fetch;
    ${CN.map((c) => c.text).join("\n")}
    ${FN.map((f) => f.text).join("\n")}
    ${STUBS.map((n) => n + " = (...a) => { INJ.calls.push([" + JSON.stringify(n) + "].concat(a)); };").join("\n")}
    return { loadLog, get: () => ({ loadedName, n: EVENTS.length, argv: (EVENTS[0] || {}).argv }) };`);
  const LOGS = {
    big: [{ t: 100, kind: "session_start", argv: ["big"] }, { t: 101, kind: "connect", mode: "sim" }, { t: 102, kind: "disconnect" }, { t: 103, kind: "session_end" }],
    small: [{ t: 200, kind: "session_start", argv: ["small"] }, { t: 201, kind: "connect", mode: "sim" }],
  };
  const pend = {}, calls = [];
  const fetchStub = (url) => new Promise((res) => {
    const f = decodeURIComponent(String(url).split("file=")[1]);
    pend[f] = () => res({ text: async () => LOGS[f].map((e) => JSON.stringify(e)).join("\n") });
  });
  let got = null, err = null;
  try {
    const L = mkLoader({ fetch: fetchStub, calls });
    const pBig = L.loadLog("big"), pSmall = L.loadLog("small");
    pend.small(); await pSmall;                   // the second pick answers first...
    pend.big(); await pBig;                       // ...and the 80 MB one after it
    got = L.get();
  } catch (e) { err = e; }
  const seq = calls.map((c) => c[0]), metas = calls.filter((c) => c[0] === "updateMeta").map((c) => c[1]);
  check("10. only the LATEST pick is loaded: a large recording picked, then a small one, answered in the other order - the small one's "
        + "records under its own name, the large one dropped when it lands (no second load, no deep link pairing its records with the "
        + "small one's name); and the first frame (applyAt) is drawn BEFORE the strip is shown, whose axis the frame's clock text sets",
        () => !err && got.loadedName === "small" && got.n === 2 && got.argv[0] === "small" && JSON.stringify(metas) === '["small"]'
              && seq.indexOf("applyAt") >= 0 && seq.indexOf("applyAt") < seq.indexOf("stripShow") && seq.indexOf("stripShow") < seq.indexOf("render"),
        () => err ? "THREW " + err.message : JSON.stringify({ got, metas, seq }));

  // 10b (2026-12-13, the plan of 2026-12-12). THE CHART IMAGE RECORD SAYS WHAT WAS READ AND WHAT WAS NOT. A record with a
  // refusal said the refusal ALONE, so a session whose reads found piers before one box was refused read as if nothing had
  // been found; and the water not read is a list now (`unread`, each with its words, `n` where two were joined).
  const fci = R.fn.fmtChartInk;
  const both = fci({ z: 18, reads: [{}], lines: [[0, 0, 0, 0], [1, 1, 1, 1]], areas: [], refused: "why B",
                     unread: [{ why: "why A" }, { why: "why B", n: 2 }] });
  const onlyNot = fci({ lines: [], areas: [], reads: [], refused: "why A", unread: [{ why: "why A" }] });
  const legacy = fci({ refused: "why A", lines: [[0, 0, 0, 0]], areas: [], z: 18 });
  check("10b. a chart_ink record says BOTH what was read and what was not - the lines and areas read, and how many "
        + "stretches were not compared and the latest reason; one with nothing read says what was not; an older record "
        + "(the latest refusal alone) is read the same way",
        () => /^2 line\(s\), 0 area\(s\) read off the chart at z18 · 3 stretches not compared — the latest: why B$/.test(both)
              && onlyNot === "not compared — why A" && /^1 line\(s\).* · not compared — why A$/.test(legacy),
        () => JSON.stringify({ both, onlyNot, legacy }));

  check("11. the suite wrote nothing (every fs write function counted)", () => writes === 0, () => writes + " write call(s)");

  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();
