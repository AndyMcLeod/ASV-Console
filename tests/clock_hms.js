// tests/clock_hms.js - every time of day a card shows is HH:mm:ss (2026-11-29).
//
// Andy: "In all cards ensure time references are displayed as HH:mm:ss if appropriate." Before it the page printed a time
// of day five ways: HH:mm:ss (the history, the TIME pill), HH:MM (the break-off and struck-stretch selectors, surgeWhen -
// every start, wait, tide low and surge peak), the browser's locale ("11:38:55 PM": the supervisor's hold, the break-off
// and re-fly tooltips; a date and a 12-hour clock in the history's tooltip), the Start field's minutes, and an AIS ETA as
// broadcast. Now one formatter, clockHMS - with its weekday (surgeWhen) or its date (dateHMS) where the day matters - and
// an AIS ETA, which is UTC, says Z. A DURATION is not a time of day and keeps its own form.
//
// DRIVEN: the page's own clockHMS, dateHMS, surgeWhen, localInputOf, epochOfLocalInput and aisEtaTxt, on local times built
// here (so the checks hold in any time zone). SWEPT: the page, the playback page and static/js for any other formatter of
// a time of day. READ: each site, one line each.
//
//   node tests/clock_hms.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// ASV_HTML points this at a SIDECAR copy for a mutation run.
//
// TEETH (sidecar mutants, 2026-11-29, each killed): the seconds dropped -> 1; a 12-hour clock -> 1; the month off by one
// -> 2; surgeWhen back to HH:MM -> 3; the Start field without its seconds -> 4; an AIS ETA without Z, or its "not
// available" hour shown -> 5; a selector or a tooltip back to its own format -> 6 and 7; the Start field's seconds step
// gone, the AIS card's ETA raw -> 7.

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);
let __finished = false;
process.on("beforeExit", () => {
  if (__finished) return;
  console.log("  FAIL 0. the suite stopped before finishing");
  console.log("\n1 CHECK(S) FAILED (stopped before finishing)");
  process.exitCode = 1;
});

const fs = require("fs");
const path = require("path");
const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const PLAYBACK = fs.readFileSync(path.join(__dirname, "..", "static", "playback.html"), "utf8");
const JS_DIR = path.join(__dirname, "..", "static", "js");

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

console.log("Every time of day a card shows is HH:mm:ss:");

// eslint-disable-next-line no-new-func
const P = new Function("\"use strict\";\n" + ["clockHMS", "dateHMS", "surgeWhen", "localInputOf", "epochOfLocalInput", "aisEtaTxt"]
  .map(grab).join("\n") + "\nreturn { clockHMS, dateHMS, surgeWhen, localInputOf, epochOfLocalInput, aisEtaTxt };")();
const at = (h, m, s) => new Date(2026, 0, 2, h, m, s).getTime();     // Friday 2 January 2026, this computer's time

// 1. the time of day
{
  const got = [P.clockHMS(at(0, 0, 0)), P.clockHMS(at(9, 5, 7)), P.clockHMS(at(13, 0, 0)), P.clockHMS(at(23, 59, 59)),
               P.clockHMS(new Date(at(12, 0, 1))), P.clockHMS(NaN), P.clockHMS(undefined)];
  check("1. A TIME OF DAY IS HH:mm:ss, 24-hour and zero-padded: midnight 00:00:00, 09:05:07, 1 pm 13:00:00 (never 01:00:00 "
        + "or PM), 23:59:59, a Date the same, and --:--:-- for none",
        () => got.join(",") === "00:00:00,09:05:07,13:00:00,23:59:59,12:00:01,--:--:--,--:--:--",
        () => JSON.stringify(got));
}
// 2. with its date
{
  const got = [P.dateHMS(at(9, 5, 7)), P.dateHMS(new Date(2026, 10, 29, 23, 0, 30).getTime()), P.dateHMS(NaN)];
  check("2. WITH ITS DATE: 2026-01-02 09:05:07 and 2026-11-29 23:00:30 - the month and day as the calendar has them - "
        + "and -- for none",
        () => got.join(",") === "2026-01-02 09:05:07,2026-11-29 23:00:30,--",
        () => JSON.stringify(got));
}
// 3. with its weekday (surgeWhen takes SECONDS)
{
  const got = [P.surgeWhen(at(14, 5, 9) / 1000), P.surgeWhen(new Date(2026, 0, 4, 0, 0, 0).getTime() / 1000)];
  check("3. A COMING EVENT WITH ITS WEEKDAY (surgeWhen - every start, wait, tide low and surge peak): Fri 14:05:09, Sun 00:00:00",
        () => got.join(",") === "Fri 14:05:09,Sun 00:00:00", () => JSON.stringify(got));
}
// 4. the Start field
{
  const t = at(6, 30, 5) / 1000;
  const shown = P.localInputOf(t), back = P.epochOfLocalInput(shown), noSec = P.epochOfLocalInput("2026-01-02T06:30");
  check("4. THE START FIELD HOLDS ITS SECONDS (2026-01-02T06:30:05) and reads back to the same second; a value with none "
        + "(the browser drops :00) reads at :00; none is blank",
        () => shown === "2026-01-02T06:30:05" && back === t && noSec === t - 5 && P.localInputOf(0) === "" && P.localInputOf(NaN) === "",
        () => JSON.stringify({ shown, back: back - t, noSec: noSec - t }));
}
// 5. an AIS ETA
{
  const got = ["05-15 14:00", "05-15 00:07", "05-15 24:60", "05-15 14:60", "12-31 24:00", "05-15", null, undefined]
    .map(P.aisEtaTxt);
  check("5. AN AIS ETA (broadcast month, day, hour, minute - UTC) reads 05-15 14:00:00Z; an hour or minute AIS sends as "
        + "not available (24, 60) leaves the date alone; anything else is shown as it came",
        () => got.join(",") === "05-15 14:00:00Z,05-15 00:07:00Z,05-15,05-15,12-31,05-15,,",
        () => JSON.stringify(got));
}
// 6. the sweep: no other formatter of a time of day
{
  const helpers = ["clockHMS", "dateHMS"].map(grab);
  let rest = H; for (const h of helpers) rest = rest.split(h).join("");
  const code = (s) => s.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l)).join("\n");
  const page = code(rest), pb = code(PLAYBACK);
  const pageHits = (page.match(/\.get(Hours|Minutes|Seconds)\(\)|toLocaleTimeString|toTimeString|toLocaleDateString/g) || []);
  const localeAny = (page.match(/[\w.)\]]+\.toLocaleString\(\)/g) || []).filter((m) => !/^(n|maxW)\.toLocaleString\(\)$/.test(m));
  const utc = (page.match(/getUTC(Hours|Minutes|Seconds)\(\)/g) || []).length;
  const utcAll = /const U=p\(d\.getUTCHours\(\)\)\+":"\+p\(d\.getUTCMinutes\(\)\)\+":"\+p\(d\.getUTCSeconds\(\)\);/.test(grab("tickClock"));
  const pbHits = (pb.match(/\.get(Hours|Minutes|Seconds)\(\)|toLocaleTimeString|toTimeString/g) || []);
  const jsHits = fs.readdirSync(JS_DIR).filter((f) => f.endsWith(".js"))
    .filter((f) => /\.get(Hours|Minutes|Seconds)\(\)|toLocaleTimeString|toTimeString/.test(code(fs.readFileSync(path.join(JS_DIR, f), "utf8"))));
  check("6. NO OTHER FORMATTER OF A TIME OF DAY: outside clockHMS and dateHMS the page reads no hour, minute or second of a "
        + "Date and asks the browser's locale for none (its two locale strings are waypoint COUNTS); the UTC clock is the "
        + "TIME pill's alone; the playback page (its own HH:mm:ss fmtClock) and static/js read none",
        () => pageHits.length === 0 && localeAny.length === 0 && utc === 3 && utcAll && pbHits.length === 0 && jsHits.length === 0,
        () => JSON.stringify({ pageHits, localeAny, utc, utcAll, pbHits, jsHits }));
}
// 7. each site, one line each
{
  const sites = {
    alertsCard: /at\.textContent = clockHMS\(a\.t\);/.test(grab("renderAlertRecent")),
    historyRow: /setCellText\(row\.firstChild, clockHMS\(a\.t\)\);/.test(grab("fillHistoryRow")),
    historyTip: /row\.title = dateHMS\(a\.t\) \+ " — "/.test(grab("fillHistoryRow")),
    heldBanner: /const at = held\.t \? clockHMS\(held\.t \* 1000\) : null;/.test(grab("supHeldSay")),
    breakSelector: /breakLabel\(x\) \+ " · " \+ clockHMS\(x\.t\)/.test(grab("renderBreakControls")),
    breakTip: /", broken off at " \+ clockHMS\(b\.t\)/.test(grab("renderBreakControls")),
    strikeSelector: /strikeLabel\(x\) \+ " · " \+ clockHMS\(x\.t \|\| 0\)/.test(grab("renderStrikeControls")),
    strikeTip: /\+ clockHMS\(k\.t \|\| 0\) \+ " when "/.test(grab("renderStrikeControls")),
    aisCard: /" · ETA "\+aisEtaTxt\(v\.eta\)/.test(grab("updateAisTip")),
    windowSummary: /"start " \+ \(st != null \? dateHMS\(st \* 1000\) : "on arrival"\)/.test(grab("pathReadings")),
    startField: /<input type="datetime-local" id="sp_start" step="1"/.test(H),
    clockPill: /const L=clockHMS\(d\.getTime\(\)\);/.test(grab("tickClock")),
    surgeWhen: /clockHMS\(t \* 1000\)/.test(grab("surgeWhen")),
    startInput: /return dateHMS\(t \* 1000\)\.replace\(" ", "T"\);/.test(grab("localInputOf")),
  };
  check("7. EACH SITE ASKS THE ONE FORMATTER: the alerts card and the history (its tooltip with the date), the supervisor's "
        + "hold, the break-off and struck-stretch selectors and tooltips, the AIS card's ETA, the Survey window's folded line "
        + "and its Start field (stepping by the second), the TIME pill, surgeWhen",
        () => Object.values(sites).every(Boolean),
        () => Object.entries(sites).filter(([, v]) => !v).map(([k]) => k).join(", ") || "all " + Object.keys(sites).length + " in place");
}

__finished = true;
console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exitCode = fails ? 1 : 0;
