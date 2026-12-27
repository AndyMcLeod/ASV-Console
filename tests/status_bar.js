// tests/status_bar.js - the status bar is one line on a 1,536 px screen and two where the window has not the room, and
// nothing in it moves sideways as the numbers change.
//
// The operator, 2026-12-25: "Compress ASV Status bar to one line if possible."; and 2026-12-26, asked whether to cut the
// bar's content until it fits his 1,536 px screen: "Yes, cut it to one line". The bar is a wrapping row of its two
// groups. Side by side, the bar's padding counted, they are 1,474 px on a page just opened (the Controls pill and the
// three station windows' pills standing), 1,488 with a controls window open ("⇄ Cards here") and 1,531 with its cards
// brought to the chart ("⇄ Cards to Controls"); more with a warning up. In a narrower window the readouts go down a
// line as one block, packed from the right as before, so their place across the window is the same on either line.
// What was cut to get there: the bar's name ("ASV Status"), the POS, UNITS and TIME labels, the two pickers' width
// (each was as wide as its longest row) and 2 px from each side of every pill and from every gap.
// Measured live (scratch 8799, at 125% scaling): at 1,536 px one line, the bar 39 px tall; at 1,366 px two lines,
// 65 px; the readouts' right edge 14 px from the window's on both.
//
// What it was, and why it had two lines (2026-10-14):
//
// Andy: "The ASV Status bar should be 2 lines tall. The upper, and left aligned portion, will hold the mission/vessel/
// pills group in roughly the same position they are now. The lower line, aligned right, will hold the dynamic data of
// the ASV. This is to accommodate smaller screens where the dynamic data wraps to the second line and jitters about as
// numbers change. Try to keep everything stable in size and lateral placement."
//
// It was ONE wrapping row - the group, a spacer, the readouts - so nearly every screen broke it inside the readouts, and
// the break moved whenever a width did. Now:
//   1   ONE WRAPPING ROW OF TWO GROUPS: the console's from the left, the readouts' from the right and able to go down a
//       line; no spacer; (1b) the bar added up from its own rules - its padding, its gaps, each pill's padding, each
//       readout's width, each picker's - holds one line at 1,536 px with every pill that stands without a warning;
//       (1c) the two pickers at a fixed width, each showing enough of the choice to tell the shipped ones apart;
//   2   THE GROUP (the upper row in a narrow window): the console's group in its order, the warnings that come and go LAST (five of them since 2026-12-12) - none of the readouts;
//   3   THE READOUTS (the lower row in a narrow window): the five in their order, nothing else (her speed, heading, course, pitch and roll are
//       the Navigation card's and the energy pill the Engineering card's: tests/status_cards.js); the position, the
//       units and the time with no label, each named by its tooltip;
//   4   EVERY CHANGING VALUE AT A FIXED WIDTH, AT ITS LONGEST: each value's min-width (ch) is at least the longest text
//       its writer can put there - derived from the code that writes it (the position and distance formatters run, the
//       console's link modes and states, autonomy labels and route cap read from asv_console.py, the clock's format) -
//       and each writer still writes that format, so a new format fails here before it jitters on the water;
//   5   UNDER THE CARDS: the bar on two lines - its padding, two rows, the gap - fits above the cards and buttons at
//       96 px, and on one line is a row shorter.
//   6   (2026-10-17) THE CONTROLS WINDOW, a window of its own, WATCHES THE CHART: red across its top on the console's
//       word that the chart has stopped handling the stream (its supervisor post stale, or none held past the
//       stale time), amber in a corner for the supervising chart covered or minimized (6, 6b, 6c).
// Measured live (scratch 8796, 1,366 px): 20 s of a Go-To - 40 positions, 21 times, 13 rolls - moved nothing in the bar
// by more than 0.0125 px; every value written at its shortest and then its longest moved nothing by more than 0.1 px.
// The lower row was 1,168 to 1,172 px then; with five readouts (the others on the Navigation and Engineering cards) it is
// about 712 px, one line in a window wider than about 750. At 1,366 px with the station windows
// open, every warning fits beside the group but "VIEW ONLY · the other tab is planning", which adds a line (93 px).
// With the two recording pills (2026-12-13, measured the same way at 1,366 and at 1,280 px): either fits by itself;
// NOT RECORDING · RECORDS LOST beside LAST RECORDING CUT SHORT adds a line; and every warning of the row at its
// longest at once is still two lines there and one below - 93 px, clear of the cards at 96.
//
//   node tests/status_bar.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// PROVEN BY MUTATION - 15 sidecar mutations RUN, 15/15 caught:
//   the spacer back -> 1                       the readouts packed from the left -> 1
//   one wrapping row again -> 1, 5             a readout in the upper row -> 2
//   a new pill between the link and the autonomy word -> 2 (two mutants)
//   POS, SOG, HOME→, WPT, TIME, the link's words, the autonomy word each too narrow -> 4 (seven mutants)
//   the speed written in a longer format -> 4  the bar's padding grown to 26 px (about 107 px tall) -> 5
// (a padding of 20 px - about 95 by the estimate, 89 in fact - still clears 96, so it is not a fault)
//
// PROVEN BY MUTATION, the cut to one line (2026-12-26) - 24 sidecar mutations RUN, 24/24 caught, each by a check named:
//   a pill's padding 5 or 6 px a side -> 1b, 1c (two)          the groups' gap, the items' gap 6 px -> 1b (two)
//   a picker as wide as its longest row again -> 1b, 1c (two)  the port picker 150 px wide -> 1b; 100 px -> 1c
//   the vessel picker 150 px (two vessels read alike), 176 px (a sonar's model number cut) -> 1c (two)
//   a picker cut with no ellipsis -> 1c (two)                  the bar's name back -> 1b, 2
//   the POS, TIME or UNITS label back -> 1b, 3 (three; UNITS tests/units_toggle.js 15 too)
//   the position's or the time's tooltip gone -> 3 (two)       the units pill's tooltip not naming it -> 3
//   the time two characters wider -> 1b                        the bar's own padding 20 px a side -> 1b
//   the bar not wrapping -> 1, 1b, 5                           the readouts packed from the left -> 1, 1b
//   a label's gap to its value 8 px -> 1b
//
// PROVEN BY MUTATION, 2026-12-06 (the fixes of the b664da5 review's findings A-M, and of their own review; Andy,
// 2026-12-06: "Yes, fix them") - 8 mutations RUN against this suite, each one change in a scratch clone of the tree
// with this suite run there as the hook runs it; 8 caught here, none by a throw alone:
//   * the literal back in the caller              -> 6b
//   * the host with its port (location.host)      -> 6b
//   * the window's origin (location.origin)       -> 6b
//   * the host ignored in the words               -> 6b
//   * the other-address sentence dropped          -> 6b
//   * the advice dropped from the banner          -> 6b
//   * the old flat sentence back                  -> 6b
//   * 127.0.0.1 dropped from the two-sites clause -> 6b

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
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const H = fs.readFileSync(process.env.ASV_HTML || path.join(APP, "static", "asv.html"), "utf8").split("\r\n").join("\n");
const PY = fs.readFileSync(path.join(APP, "asv_console.py"), "utf8");
const U = require(path.join(APP, "static", "js", "units.js"));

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
console.log("The status bar is one line on a 1,536 px screen, and nothing in it moves sideways:");

// the bar's markup: from its opening tag to the controls that follow it
const bar = H.slice(H.indexOf('<div class="topbar">'), H.indexOf('<div class="controls">'));
const iRow1 = bar.indexOf('<div class="tbrow tbgroup">'), iRow2 = bar.indexOf('<div class="tbrow tblive">');
const row1 = bar.slice(iRow1, iRow2), row2 = bar.slice(iRow2);
const css = (sel) => { const m = new RegExp("\\n\\s*" + sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\{([^}]*)\\}").exec(H); return m ? m[1] : null; };
const idsIn = (html) => [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);

// ── 1. one wrapping row of two groups ─────────────────────────────────────────────────────────
// What each rule is there for. The bar WRAPS, so the readouts go down a line where the two groups do not fit side by
// side; it is a row, not a column, so they share a line where they do. margin-left:auto on the readouts packs them
// from the right on whichever line they are - the place across the window is the same on both - and their own
// justify-content does it for their lines in a window too narrow for the five.
{
  const top = css(".topbar") || "", g = css(".topbar .tbgroup") || "", l = css(".topbar .tblive") || "", r = css(".topbar .tbrow") || "";
  check("1. ONE WRAPPING ROW OF TWO GROUPS: the bar is a row that wraps, of exactly two groups - the console's, packed "
        + "from the LEFT, then the readouts', packed from the RIGHT on whichever line they are - and no spacer between",
        () => /display:flex;flex-wrap:wrap;/.test(top) && !/flex-direction:column/.test(top) && /align-items:center/.test(top)
              && iRow1 > 0 && iRow2 > iRow1 && (bar.match(/class="tbrow /g) || []).length === 2
              && /justify-content:flex-start/.test(g) && /margin-left:auto/.test(l) && /justify-content:flex-end/.test(l)
              && /display:flex/.test(r) && !/class="spacer"/.test(bar),
        () => JSON.stringify({ top, g, l, rows: (bar.match(/class="tbrow /g) || []).length, spacer: /class="spacer"/.test(bar) }));

  // 1b. THE BAR ADDED UP FROM ITS OWN RULES, and laid out by the browser's wrapping rule for a row: a group goes on
  // the line while it fits beside what is there, else on the next. What is INSIDE an item's padding is a fact of the
  // font (measured live, scratch 8799: Consolas at 11 px, 6.048 px a character) or a width the page's rules give (a
  // readout's value at its fixed width in characters, a picker's width). The padding, the gaps and the bar's own
  // padding are read from the rules. So a rule put back - a wider pill, a wider gap, a picker as wide as its longest
  // row, a label, the bar's name - makes the bar added up here wider, and this check says whether it still holds one
  // line. (A pill's border is counted at its full 1 px a side. At 125% scaling a browser draws 0.8, so the page
  // measured 1,474 px where this adds up to 1,479.)
  const num = (re, s) => +((re.exec(s) || [])[1]);
  const pillCss = css(".topbar .tbrow .pill") || "";
  const PAD = num(/padding:\d+px (\d+)px/, top);                      // the bar's own, each side
  const GAP = num(/gap:\d+px (\d+)px/, top);                          // between the two groups on one line
  const ITEM_GAP = num(/gap:\d+px (\d+)px/, r);                       // between two items of a group
  const PILL_PAD = num(/padding:\d+px (\d+)px/, pillCss);             // a pill's, each side
  const LABEL_GAP = num(/gap:(\d+)px/, pillCss);                      // a pill's label to its value
  const CH_PX = 6.048, CH10_PX = 5.498;          // a character of the bar's 11 px font, and of the autonomy word's 10 px
  const BORDER_PX = 2, DOT_PX = 8;               // a pill's border, both sides; the link's dot
  const minCh = (id) => num(new RegExp("#" + id + "\\{[^}]*min-width:(\\d+(?:\\.\\d+)?)ch"), H);
  const pickerRule = (id) => num(new RegExp("#" + id + "\\{width:(\\d+)px;"), H);
  // what is inside a picker left as wide as its longest row (measured before the pickers were given a width)
  const PICKER_WIDEST_PX = { portSel: 183.6, vesselSel: 213.2 };
  const pickerPx = (id) => pickerRule(id) > 0 ? pickerRule(id) : PICKER_WIDEST_PX[id] + 2 * PILL_PAD + BORDER_PX;
  // a label's width (9 px capitals, measured), for whichever labels the markup gives
  const LABEL_PX = { "POS": 16.5, "HOME→": 27.5, "WPT": 16.5, "UNITS": 27.5, "TIME": 22 };
  const labelOf = (id) => (new RegExp('<span class="k">([^<]*)</span><b id="' + id + '"').exec(row2) || [])[1] || null;
  const boxPx = (insidePx) => insidePx + 2 * PILL_PAD + BORDER_PX;
  const readoutPx = (id) => boxPx((labelOf(id) ? LABEL_PX[labelOf(id)] + LABEL_GAP : 0) + minCh(id) * CH_PX);
  // what is inside the pills whose words are fixed (measured): the controls window's three, and the station windows'
  const WORDS_PX = { "▶ Playback": 63.9, "⏏ Controls": 62.0, "⇄ Cards here": 76.1, "⇄ Cards to Controls": 118.5,
                     "⏏ Tide": 37.8, "⏏ Weather": 55.9, "⏏ Current": 55.9 };
  const NAME_PX = 89.7;                          // the bar's name, "ASV Status", where the markup still has it
  /** The console's group with one of the controls window's three pills standing, and the three station windows'. */
  const groupPx = (controlsPill) => {
    const items = [pickerPx("portSel"), pickerPx("vesselSel"), boxPx(DOT_PX + LABEL_GAP + minCh("linktext") * CH_PX),
                   boxPx(minCh("autonomy") * CH10_PX), boxPx(WORDS_PX["▶ Playback"]), boxPx(WORDS_PX[controlsPill]),
                   boxPx(WORDS_PX["⏏ Tide"]), boxPx(WORDS_PX["⏏ Weather"]), boxPx(WORDS_PX["⏏ Current"])];
    if (/class="brand"/.test(bar)) items.unshift(NAME_PX);
    return items.reduce((a, b) => a + b, 0) + (items.length - 1) * ITEM_GAP;
  };
  const READOUTS = ["p_pos", "p_home", "p_wpt", "p_units", "p_time"];
  const livePx = READOUTS.map(readoutPx).reduce((a, b) => a + b, 0) + (READOUTS.length - 1) * ITEM_GAP;
  /** The bar's width on one line: the group (and a warning pill `warningPx` inside its padding, if one), the readouts. */
  const barWidth = (controlsPill, warningPx) => groupPx(controlsPill) + (warningPx ? ITEM_GAP + boxPx(warningPx) : 0)
                                                 + GAP + livePx + 2 * PAD;
  const wraps = /flex-wrap:wrap/.test(top) && !/flex-direction:column/.test(top);
  const fromRight = /margin-left:auto/.test(l);
  /** Which line the readouts are on, and where their right edge is, in a window `win` px wide. */
  const layout = (win, controlsPill, warningPx) => {
    const oneLine = wraps && barWidth(controlsPill, warningPx) <= win;
    return { lines: oneLine ? 1 : 2, liveRight: fromRight ? win - PAD : (oneLine ? win - PAD : PAD + Math.min(livePx, win - 2 * PAD)) };
  };
  const SCREEN = 1536;                           // the operator's: 1,920 px at 125% scaling
  const opened = layout(SCREEN, "⏏ Controls"), split = layout(SCREEN, "⇄ Cards here"), swapped = layout(SCREEN, "⇄ Cards to Controls");
  const laptop = layout(1366, "⏏ Controls"), wide = layout(1920, "⇄ Cards to Controls", 160.7), warned = layout(SCREEN, "⏏ Controls", 160.7);
  const needs = barWidth("⏏ Controls");
  const edge = layout(Math.ceil(needs), "⏏ Controls"), under = layout(Math.ceil(needs) - 1, "⏏ Controls");
  check("1b. ONE LINE ON A 1,536 PX SCREEN, the bar added up from its own rules: with the three station windows' pills "
        + "standing and whichever of the controls window's three - Controls, Cards here, Cards to Controls; two lines at "
        + "1,366 px, and at 1,536 with a warning up (LAST RECORDING CUT SHORT, 161 px inside); one at 1,920 px with it; "
        + "the change at the pixel the rules add up to; and the readouts' right edge at the same place on either line",
        () => PAD > 0 && GAP > 0 && ITEM_GAP > 0 && PILL_PAD > 0 && LABEL_GAP > 0 && READOUTS.every((id) => minCh(id) > 0)
              && opened.lines === 1 && split.lines === 1 && swapped.lines === 1 && laptop.lines === 2 && warned.lines === 2
              && wide.lines === 1 && edge.lines === 1 && under.lines === 2
              && opened.liveRight === SCREEN - PAD && laptop.liveRight === 1366 - PAD && under.liveRight === edge.liveRight - 1,
        () => JSON.stringify({ PAD, GAP, ITEM_GAP, PILL_PAD, LABEL_GAP, group: Math.round(groupPx("⏏ Controls") * 10) / 10,
                               readouts: Math.round(livePx * 10) / 10,
                               bar: ["⏏ Controls", "⇄ Cards here", "⇄ Cards to Controls"].map((p) => Math.round(barWidth(p) * 10) / 10),
                               lines: [opened.lines, split.lines, swapped.lines, laptop.lines, warned.lines, wide.lines] }));

  // 1c. THE TWO PICKERS. A picker is as wide as its longest row whatever is chosen unless a rule says otherwise: the
  // port's "+ Save this view as a port…" made it 198 px, the vessel's longest name 227. Each has a width now, and shows
  // the start of the choice: all of a name that fits, else the characters that fit less one, and an ellipsis.
  const ARROW_PX = 20.03;                        // a picker's arrow (measured: a row of 16 characters made one 130.4 px at 6 px a side)
  const showsCh = (id) => Math.floor((pickerRule(id) - 2 * PILL_PAD - BORDER_PX - ARROW_PX) / CH_PX);
  const saidAs = (name, n) => [...name].length <= n ? name : [...name].slice(0, Math.max(0, n - 1)).join("") + "…";
  const portNames = JSON.parse(fs.readFileSync(path.join(APP, "ports.default.json"), "utf8")).ports.map((p) => p.name);
  const vesselNames = fs.readdirSync(path.join(APP, "vessels")).filter((f) => f.endsWith(".json")).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(APP, "vessels", f), "utf8")).name);
  const portsSaid = portNames.map((n) => saidAs(n, showsCh("portSel"))), vesselsSaid = vesselNames.map((n) => saidAs(n, showsCh("vesselSel")));
  const ellipsis = (id) => new RegExp("#" + id + "\\{width:\\d+px;text-overflow:ellipsis;\\}").test(H);
  check("1c. THE TWO PICKERS AT A FIXED WIDTH, each showing the start of the choice and an ellipsis where it is cut: the "
        + "port picker shows every shipped port's name whole, and the vessel picker enough of every shipped vessel's "
        + "name to tell it from the others, the sonar's model number whole",
        () => pickerRule("portSel") > 0 && pickerRule("vesselSel") > 0 && ellipsis("portSel") && ellipsis("vesselSel")
              && portNames.length >= 2 && portsSaid.every((s, i) => s === portNames[i])
              && vesselNames.length >= 4 && new Set(vesselsSaid).size === vesselNames.length
              && vesselNames.every((n, i) => (n.match(/EM\d+/g) || []).every((model) => new RegExp(model + "(?!\\d)").test(vesselsSaid[i]))),
        () => JSON.stringify({ port: pickerRule("portSel") + " px, " + showsCh("portSel") + " characters", portsSaid,
                               vessel: pickerRule("vesselSel") + " px, " + showsCh("vesselSel") + " characters", vesselsSaid }));
}

// ── 2-3. what each row holds ──────────────────────────────────────────────────────────
// cardsSwap beside ctlReopen (2026-10-18): one or the other shows - reopen a controls window gone, swap with one open
const GROUP = ["portSel", "vesselSel", "dot", "linktext", "p_autonomy", "autonomy", "ctlReopen", "cardsSwap", "tideWin", "wxWin",
               "curWin", "buildPill", "diskPill", "planPill", "supPill", "recPill", "prevLogPill"];
const LIVE = ["p_pos", "p_home", "p_wpt", "unitsPill", "p_units", "p_time"];
// the readings that left the bar for the Navigation and Engineering cards (the operator, 2026-12-24)
const MOVED = ["p_sog", "p_hdg", "p_cog", "p_pitch", "p_roll", "battPill", "p_batt_k", "p_batt"];
{
  const ids = idsIn(row1), at = (id) => ids.indexOf(id);
  check("2. THE UPPER ROW: the console's group in its order - port, vessel, link, autonomy, Playback, Controls, the station "
        + "windows - and the warnings that come and go (build, disk, supervisor, the recording, the recording before "
        + "this one) LAST, so one showing moves nothing; none of the readouts, and the bar's name no longer on it",
        () => JSON.stringify(ids) === JSON.stringify(GROUP) && !/class="brand"/.test(bar) && !/ASV<\/b>/.test(bar)
              && row1.indexOf('<select id="portSel"') === row1.indexOf("<", 1) && /href="\/playback"/.test(row1)
              && at("curWin") < at("buildPill") && LIVE.every((id) => !ids.includes(id)),
        () => JSON.stringify(ids));
}
{
  // the label each readout's pill carries, and the tooltip of each pill that carries none
  const labels = [...row2.matchAll(/<span class="k">([^<]*)<\/span>/g)].map((m) => m[1]);
  const tipOf = (id) => (new RegExp('<div class="pill"[^>]*title="([^"]*)"[^>]*><b id="' + id + '"').exec(row2) || [])[1] || "";
  check("3. THE LOWER ROW: the five readouts, in their order - the position, HOME→, WPT, the units, the time - and nothing "
        + "else: her speed, heading, course, pitch and roll and the energy pill are on no row of the bar, and each is still "
        + "in the page once; HOME→ and WPT carry their labels, and the position, the units and the time carry none, each "
        + "named by its pill's tooltip",
        () => JSON.stringify(idsIn(row2)) === JSON.stringify(LIVE) && MOVED.every((id) => !idsIn(bar).includes(id))
              && MOVED.every((id) => H.split('id="' + id + '"').length === 2)
              && JSON.stringify(labels) === JSON.stringify(["HOME→", "WPT"])
              && /^Her position: latitude, then longitude\.$/.test(tipOf("p_pos")) && /^The display units: click to switch /.test(tipOf("p_units"))
              && tipOf("p_time") === "Local time · UTC",
        () => JSON.stringify({ ids: idsIn(row2), labels, tips: [tipOf("p_pos"), tipOf("p_units").slice(0, 40), tipOf("p_time")] }));
}

// ── 4. fixed widths, at their longest ───────────────────────────────────────────────────
{
  const ch = (id) => { const m = new RegExp("#" + id + "\\{[^}]*min-width:(\\d+(?:\\.\\d+)?)ch").exec(H); return m ? +m[1] : 0; };
  const list = (re) => [...PY.matchAll(re)].map((m) => m[1]);
  // the console's own words: its link modes and states, its autonomy labels, its route cap
  const modes = ((/self\._mode = None\s*#\s*([^\n]*)/.exec(PY) || [])[1] || "").match(/"([a-z]+)"/g).map((s) => s.slice(1, -1));
  const links = [...list(/LINK_[A-Z]+ = "([a-z]+)"/g), "stale"];
  const labelsSrc = PY.slice(PY.indexOf("def _autonomy_label"), PY.indexOf("def state(self)"));
  // (its quoted words, less the two that are not labels: the run state it looks up by, and the status key it reads)
  const labels = [...labelsSrc.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]).filter((w) => w !== "running" && w !== "holding")
    .map((w) => w.toUpperCase());
  const routeMax = +(/^ROUTE_MAX_WPTS = (\d+)/m.exec(PY) || [])[1];
  const len = (s) => [...s].length, longest = (xs) => Math.max(...xs.map(len));
  U.setDistUnit("km"); const homeKm = "359° · " + U.fmtDist(9999990);
  U.setDistUnit("nm"); const homeNm = "359° · " + U.fmtDist(9999990);
  U.setDistUnit("km");
  const want = {
    p_pos: longest([U.fmtLL(-89.99999, -179.99999), U.fmtLL(89.99999, 179.99999), "no fix"]),
    p_home: longest([homeKm, homeNm]),             // a home 9,999 km off, either unit
    p_batt: longest(["100%", "99.99 V", "on RC", "--"]),
    p_wpt: len(routeMax + " / " + routeMax),
    p_time: len("00:00:00 · 00:00:00Z"),
    p_units: longest([U.unitLabel("km"), U.unitLabel("nm")]),   // the unit system, METRIC or SAE (2026-10-17)
    linktext: longest(modes.flatMap((m) => links.map((l) => m + " · " + l)).concat(links)),
    // the autonomy word carries .08em of letter-spacing a character, in a font whose ch is about .6em
    autonomy: Math.ceil(longest(labels) * (1 + 0.08 / 0.6)),
  };
  const short = Object.entries(want).filter(([id, n]) => !(ch(id) >= n)).map(([id, n]) => id + " " + ch(id) + "ch < " + n);
  // ... and each writer still writes the format the width was taken from
  const writers = {
    sog: /\$\("#p_sog"\)\.textContent = st\.sog_kn!=null \? st\.sog_kn\+" kn" : "--";/.test(H) && /"sog_kn": round\(sog_ground, 2\)/.test(PY),
    hdg: /\$\("#p_hdg"\)\.textContent = st\.heading_deg!=null \? st\.heading_deg\+"°" : "--";/.test(H) && /"heading_deg": round\(self\.heading, 1\)/.test(PY),
    cog: /\$\("#p_cog"\)\.textContent = st\.cog_deg!=null \? Math\.round\(st\.cog_deg\)\+"°" : "--";/.test(H),
    att: /\$\("#p_pitch"\)\.textContent = st\.pitch_deg!=null \? st\.pitch_deg\+"°" : "--";/.test(H) && /self\.pitch = round\([^\n]*, 1\)/.test(PY),
    home: /homeTxt = String\(Math\.round\(brg\)%360\)\.padStart\(3,"0"\)\+"° · "\+fmtDist\(rng\);/.test(H),
    pos: /\$\("#p_pos"\)\.textContent = fmtLL\(asv\.lat, asv\.lon\);/.test(H),
    // numbered from 1 and capped at the route's count since the review of 2026-11-29 (check 7) - still N / N at its longest
    wpt: /const wtxt = \(s\.wp_total \? Math\.min\(\(s\.wp_index\|\|0\)\+1, s\.wp_total\)\+" \/ "\+s\.wp_total : "--"\);/.test(H),
    time: /el\.textContent = L\+" · "\+U\+"Z";/.test(H),
    link: /\$\("#linktext"\)\.textContent = s\.mode \? \(s\.mode\+" · "\+\(s\.link\|\|"idle"\)\) : \(s\.link\|\|"idle"\);/.test(H),
    autonomy: /\$\("#autonomy"\)\.textContent = s\.estop \? "E-STOP" : auto;/.test(H) && /const auto = \(s\.autonomy\|\|"safe"\)\.toUpperCase\(\);/.test(H),
  };
  check("4. EVERY CHANGING VALUE OF THE BAR, AND THE ENERGY PILL, AT A FIXED WIDTH, AT ITS LONGEST - derived from the code that writes it (the formatters run, "
        + "the console's modes, states, autonomy labels and route cap read from asv_console.py) - and every writer still "
        + "writing that format; the link and autonomy words (the upper row) too",
        () => short.length === 0 && Object.values(writers).every(Boolean) && modes.includes("serial") && labels.includes("FAILSAFE")
              && routeMax >= 10000,
        () => (short.length ? "too narrow: " + short.join("; ") + "; " : "") + "writers " + JSON.stringify(writers)
              + "; want " + JSON.stringify(want));
}

// ── 5. under the cards ───────────────────────────────────────────────────────────────
{
  const top = css(".topbar") || "", rowcss = css(".topbar .tbrow") || "";
  const pad = +((/padding:(\d+)px/.exec(top) || [])[1]), gap = +((/flex-wrap:wrap;align-items:center;gap:(\d+)px/.exec(top) || [])[1]);
  const ROW_PX = 24;                             // a row's tallest item, a pill or a picker, measured 22-23 px
  const barPx = 2 * pad + 2 * ROW_PX + gap + 1;  // on two lines, and the bottom border
  const onePx = 2 * pad + ROW_PX + 1;            // on one line (measured 40 px)
  const at96 = /\.controls\{position:absolute;top:96px;/.test(H) && /\.panel\{position:absolute;left:14px;top:96px;/.test(H)
               && /function vcardDefaultPos\(\)\{[^\n]*top: 96\}/.test(H);
  check("5. UNDER THE CARDS: the bar on two lines - its padding, a row's tallest pill or picker each, the gap - stands above the "
        + "Path planning card, the Mission Status card and the chart buttons at 96 px, and on one line it is a row and "
        + "the gap shorter",
        () => at96 && pad > 0 && gap > 0 && barPx < 96 && onePx === barPx - ROW_PX - gap && /flex-wrap:wrap/.test(rowcss),
        () => "padding " + pad + ", gap " + gap + " -> about " + barPx + " px on two lines, " + onePx + " on one; cards at 96: " + at96);
}

// ── THE CONTROLS WINDOW, A WINDOW; AND IT WATCHES THE CHART (2026-10-17: the performance review, then "implement option 2") ─
// The morning's red banner said the chart "CANNOT BE SEEN" whenever the chart page was hidden, and Edge calls a window
// hidden when another covers it: on one screen, the Controls window maximized over the Chart, it was up through his whole
// 12:27-12:54 run, which went well. Now RED only on the CONSOLE's word that the chart has stopped (its supervisor post
// stale, or no chart holding it past the stale time), AMBER for the supervising chart covered or minimized.
(async () => {
  const grabFn = (name) => { let st = H.indexOf("function " + name + "("); if (st < 0) throw new Error(name + " not found");
    if (H.slice(st - 6, st) === "async ") st -= 6;      // an async function keeps its keyword
    let k = H.indexOf("{", st), d = 0; for (;;) { const c = H[k]; if (c === "{") d++; else if (c === "}") { d--; if (!d) break; } k++; }
    return H.slice(st, k + 1); };
  const grabDecl = (name) => { const i = H.indexOf("const " + name + " ="); if (i < 0) throw new Error(name + " not declared");
    return H.slice(i, H.indexOf(";", i) + 1) + "\n"; };
  // the page's own watch, in a world of its own: a document, the channel, the console's answers queued, a clock
  const mkWorld = () => {
    const w = { els: {}, posts: [], listeners: {}, intervals: [], fetched: [], answers: [], now: 1e9,
                // the address the Controls window is at: the sleep advice names its host (6b)
                loc: { hostname: "localhost", host: "localhost:8791", origin: "http://localhost:8791" } };
    const body = { kids: [], appendChild(e) { this.kids.push(e); w.els[e.id] = e; } };
    w.body = body;
    w.doc = { getElementById: (id) => w.els[id] || null, body, visibilityState: "visible",
              addEventListener: (ev, fn) => { w.listeners[ev] = fn; },
              createElement: () => ({ id: "", style: {}, attrs: {}, textContent: "", setAttribute(k, v) { this.attrs[k] = v; } }) };
    const fetchStub = (url) => { w.fetched.push(url); const a = w.answers.shift();
      return a ? Promise.resolve({ json: () => Promise.resolve(a) }) : Promise.reject(new Error("the console did not answer")); };
    // ⚠ chartWatchRender ALSO DRAWS THE CONTROLS WINDOW'S AVOIDING BADGE since 2026-11-03, from this same poll -
    // that window opens no stream, so this is the only place it can be drawn from. Lifted BESIDE its caller, or
    // the render is a bare ReferenceError; its WORDING is tests/supervisor_page.js 6i's subject, so `avoidingSay`
    // and the tip are stand-ins here, which is the same division this suite already draws for the verdict.
    const src = grabDecl("SUPERVISOR_BEAT_MS") + grabDecl("CHART_WATCH_MS") + grabDecl("chartWatch") + grabDecl("CHART_COVERED_SAY")
      + "\nconst AVOID_TIP = \"when the badge comes down\";"
      + "\nconst avoidingSay = (a) => \"AVOIDING - \" + a.why.toUpperCase() + \" \" + a.kind;\n"
      + ["chartSleepSay", "chartStoppedSay", "chartNoneSay", "chartWatchVerdict", "chartWatchNote", "chartWatchVis", "chartWatchRender",
         "chartWatchPoll", "chartWatchStart", "chartWarnShow", "controlsAvoidShow"].map(grabFn).join("\n")
      + "\nreturn {chartWatch, chartWatchVerdict, chartWatchVis, chartWatchPoll, chartWatchStart, chartWarnShow,"
      + "        controlsAvoidShow};";
    // eslint-disable-next-line no-new-func
    w.api = new Function("document", "uiBus", "fetch", "setInterval", "setTimeout", "clearTimeout", "AbortController", "Date", "location", src)(
      w.doc, { postMessage: (m) => w.posts.push(m) }, fetchStub, (fn, ms) => w.intervals.push([fn, ms]),
      setTimeout, clearTimeout, AbortController, { now: () => w.now }, w.loc);
    return w;
  };

  // 6. the wiring, and the one element: red across the top, amber small in the corner, hidden for nothing to say
  const reopen = (H.match(/\$\("#ctlReopen"\)\.onclick = [^;]*;/) || [""])[0];
  const E = mkWorld();
  E.api.chartWarnShow(null); const madeForNothing = E.body.kids.length;
  E.api.chartWarnShow({ level: "red", text: "R1" }); const el = E.els.chartWarn;
  const red = el && { shown: el.style.display === "", role: el.attrs.role, top: /top:0/.test(el.style.cssText), text: el.textContent };
  E.api.chartWarnShow({ level: "amber", text: "A1" });
  const amber = el && { shown: el.style.display === "", role: el.attrs.role, corner: /bottom:12px/.test(el.style.cssText)
                        && !/top:0/.test(el.style.cssText), text: el.textContent };
  E.api.chartWarnShow(null); const gone = el && el.style.display === "none";
  E.api.chartWarnShow({ level: "red", text: "R2" }); const once = E.body.kids.length;
  check("6. THE CONTROLS WINDOW IS A WINDOW AND WATCHES THE CHART: the page's own reopen asks for a popup window, not a tab; "
        + "the chart window names itself in its word on whether it can be seen (every visibility change, its hello, and when "
        + "asked: \"vis?\"); the Controls window keeps that word by chart (chartWatchVis) and starts its watch (chartWatchStart) "
        + "- the old warning gone; and its one element shows red across the top, amber small in the corner, nothing for no "
        + "verdict, and is made once",
        () => /"asv_controls",\s*"popup[^"]*"/.test(reopen)
              && /t: "vis", from: CLIENT_ID, hidden: document\.visibilityState === "hidden"/.test(H)
              && /document\.addEventListener\("visibilitychange", sayVis\)/.test(H)
              // (a hello first puts back a draft a controls page left mid-edit - uiDraftsBack, ui_split_peers 10b, 2026-11-30)
              && /if\(m\.t==="hello"\)\{ uiDraftsBack\(\); peerSeen\(m\.from, m\.lock\); pushUISync\(true\); sayVis\(\); return; \}/.test(H)
              && /if\(m\.t==="vis\?"\)\{ sayVis\(\); return; \}/.test(H)
              && /else if\(m\.t==="vis"\) chartWatchVis\(m\);/.test(H)
              && /\nif\(UIROLE === "controls"\) chartWatchStart\(\);/.test(H)
              && /fetch\("\/api\/state"/.test(grabFn("chartWatchPoll"))
              && !/function chartHiddenWarn\(/.test(H)
              && madeForNothing === 0 && red && red.shown && red.role === "alert" && red.top && red.text === "R1"
              && amber && amber.shown && amber.role === "status" && amber.corner && amber.text === "A1"
              && gone && once === 1 && el.textContent === "R2",
        () => JSON.stringify({ reopen: reopen.slice(0, 100), madeForNothing, red, amber, gone, once }));

  // 6b. the verdict, case by case
  const NOW = 5e9, api = E.api;
  const V = (sup, o = {}) => api.chartWatchVerdict({ sup, at: o.at != null ? o.at : NOW, lastFresh: o.lastFresh != null ? o.lastFresh : NOW,
                                                     hidden: new Map(o.hidden || []) }, NOW);
  const fresh = { holder: "A", stale: false, busy: false, age_s: 1.2, stale_s: 10 };
  const lv = (v) => v ? v.level + ":" + v.why : "none";
  const got = {
    noWord: lv(V(null, { hidden: [["A", true]] })),
    oldWord: lv(V({ ...fresh, stale: true, age_s: 30 }, { at: NOW - 7000, hidden: [["A", true]] })),
    covered: lv(V(fresh, { hidden: [["A", true]] })),
    inView: lv(V(fresh, { hidden: [["A", false]] })),
    unasked: lv(V(fresh)),
    otherTab: lv(V(fresh, { hidden: [["B", true]] })),
    stale: V({ ...fresh, stale: true, age_s: 14.2 }, { hidden: [["A", true]] }),
    planning: lv(V({ ...fresh, busy: true, age_s: 30 }, { hidden: [["A", false]] })),
    noneYet: lv(V({ holder: null, stale: false, stale_s: 10 }, { lastFresh: NOW - 5000 })),
    none: V({ holder: null, stale: false, stale_s: 10 }, { lastFresh: NOW - 12000 }),
    forgotten: lv(V({ holder: null, stale: false, stale_s: 10 }, { lastFresh: NOW - 130000 })),
  };
  // the same stale post read in a Controls window at another address: --host <address>, a machine name, a second PC,
  // the loopback typed by hand - the port in the bar too, which the advice must not carry
  const staleAt = (hostname) => { E.loc.hostname = hostname; E.loc.host = hostname + ":8791"; E.loc.origin = "http://" + hostname + ":8791";
    try { const v = V({ ...fresh, stale: true, age_s: 14.2 }, { hidden: [["A", true]] }); return v ? v.text : ""; }
    finally { E.loc.hostname = "localhost"; E.loc.host = "localhost:8791"; E.loc.origin = "http://localhost:8791"; } };
  const atLan = staleAt("192.168.1.50"), atName = staleAt("asv-shore"), atLoop = staleAt("127.0.0.1");
  check("6b. RED ON THE CONSOLE'S WORD, AMBER FOR THE SUPERVISING CHART COVERED: no word from the console, or one older than "
        + "CHART_WATCH_FRESH_MS, says nothing; the supervising chart covered is amber, in view nothing, and another chart's "
        + "word nothing; a stale post is red and says how long, even with the chart's word that it is covered, and names "
        + "the Edge setting that keeps the console awake (\"Never put these sites to sleep\") and the site to add to it: "
        + "the address this window is at, never with its port - localhost as the console opens it by default, the address "
        + "itself under --host <address> or a machine name, 127.0.0.1 typed by hand - and that a window at another "
        + "address needs that one too; a post held "
        + "by a chart that is planning is not red; no chart holding the post is nothing for the stale time - a chart loading "
        + "alongside - and red after it, and still red once the console has forgotten a chart that stopped long ago",
        () => got.noWord === "none" && got.oldWord === "none" && got.covered === "amber:hidden" && got.inView === "none"
              && got.unasked === "none" && got.otherTab === "none"
              && got.stale && got.stale.level === "red" && got.stale.why === "stale" && /STOPPED ANSWERING/.test(got.stale.text)
              && /for 14 s/.test(got.stale.text) && /closed, asleep in the browser, or stuck/.test(got.stale.text)
              // and the one Edge setting that keeps a tab from being put to sleep, and what to add to it (2026-10-18).
              // ⚠ THE SITE IS THE ADDRESS THIS WINDOW IS AT (2026-12-05, and the review of b664da5): Edge takes localhost
              // and 127.0.0.1 for two sites; the banner said 127.0.0.1, then said as a fact that the console opens its
              // windows at localhost, which --host <address> makes false. So it names the page's own host, driven here at
              // four addresses, never with the port. The launcher's line is still read because the README says what it
              // opens by default (localhost for 127.0.0.1 and 0.0.0.0, the address itself otherwise).
              && /add localhost under "Never put these sites to sleep"/.test(got.stale.text)
              && !/add 127\.0\.0\.1 under/.test(got.stale.text)
              && /That is the address this window is at: Edge takes localhost and 127\.0\.0\.1 for two sites, so a console window opened at another address needs that address added as well\./.test(got.stale.text)
              && /add 192\.168\.1\.50 under "Never put these sites to sleep"/.test(atLan) && !/add localhost|8791|http/.test(atLan)
              && /add asv-shore under "Never put these sites to sleep"/.test(atName) && !/add localhost/.test(atName)
              && /add 127\.0\.0\.1 under "Never put these sites to sleep"/.test(atLoop) && !/add localhost/.test(atLoop)
              && !/opens its windows at/.test(got.stale.text + atLan)
              && /url = "http:\/\/%s:%d\/" % \("localhost" if args\.host in \("0\.0\.0\.0", "127\.0\.0\.1"\) else args\.host, args\.port\)/.test(PY)
              && /edge:\/\/settings\/system\/managePerformance/.test(got.stale.text)
              && got.planning === "none" && got.noneYet === "none"
              && got.none && got.none.level === "red" && got.none.why === "none" && /NO CHART WINDOW/.test(got.none.text)
              && /for 12 s/.test(got.none.text) && got.forgotten === "red:none",
        () => JSON.stringify({ ...got, stale: lv(got.stale), none: lv(got.none) }));

  // 6c. the watch driven: the console asked, the chart asked for its word once, an unanswered ask lapses, a shown window asks
  const W = mkWorld(), A = W.api;
  W.answers.push({ supervisor: { ...fresh } });
  A.chartWatchStart();
  await new Promise((r) => setImmediate(r));
  const first = { fetched: W.fetched.slice(), asked: W.posts.filter((m) => m.t === "vis?").length, el: !!W.els.chartWarn,
                  every: W.intervals.length === 1 && W.intervals[0][1] === 2000, onShow: typeof W.listeners.visibilitychange === "function" };
  A.chartWatchVis({ t: "vis", from: "A", hidden: true });
  const amberNow = W.els.chartWarn && W.els.chartWarn.style.display === "" && W.els.chartWarn.attrs.role === "status";
  W.now += 2000; W.answers.push({ supervisor: { ...fresh, age_s: 0.8 } });
  await A.chartWatchPoll();
  const askedAgain = W.posts.filter((m) => m.t === "vis?").length;
  W.now += 13000; W.answers.push({ supervisor: { ...fresh, stale: true, age_s: 15.4 } });
  await A.chartWatchPoll();
  const redNow = W.els.chartWarn && W.els.chartWarn.style.display === "" && W.els.chartWarn.attrs.role === "alert"
                 && /for 15 s/.test(W.els.chartWarn.textContent);
  W.now += 7000;                                     // the console does not answer, and its last word is 7 s old
  await A.chartWatchPoll();
  const lapsed = W.els.chartWarn && W.els.chartWarn.style.display === "none";
  const before = W.fetched.length;
  W.doc.visibilityState = "visible"; W.answers.push({ supervisor: { ...fresh } });
  W.listeners.visibilitychange();
  await new Promise((r) => setImmediate(r));
  const askedOnShow = W.fetched.length === before + 1;
  // the chart closed: the console's post empty, asked on and on - red once no chart has held it for the stale time
  W.now += 2000; W.answers.push({ supervisor: { holder: null, stale: false, stale_s: 10 } });
  await A.chartWatchPoll();
  const noneAtOnce = !W.els.chartWarn || W.els.chartWarn.style.display === "none";
  for (let i = 0; i < 5; i++) { W.now += 2000; W.answers.push({ supervisor: { holder: null, stale: false, stale_s: 10 } }); await A.chartWatchPoll(); }
  const noneRed = W.els.chartWarn && W.els.chartWarn.style.display === "" && /NO CHART WINDOW/.test(W.els.chartWarn.textContent);
  check("6c. THE WATCH, DRIVEN: it asks the console at once (/api/state) and then every 2 s, and again whenever its window "
        + "is shown; it asks the supervising chart for its word once, not again once it has it; the chart's word that it is "
        + "covered shows amber, the console's stale post red; and a console that stops answering takes its word with it - "
        + "nothing is said on a word 7 s old; and with the chart closed - the post empty, answer after answer - nothing at "
        + "first, then red once no chart has held it for the stale time",
        () => first.fetched.length === 1 && first.fetched[0] === "/api/state" && first.asked === 1 && !first.el && first.every
              && first.onShow && amberNow && askedAgain === 1 && redNow && lapsed && askedOnShow && noneAtOnce && noneRed,
        () => JSON.stringify({ first, amberNow, askedAgain, redNow, lapsed, askedOnShow, noneAtOnce, noneRed }));
  // 6d. A CONSOLE RESTART (the 2026-10-18 review): its word lapses - no answer for a minute - then comes back with NO holder while
  //     the chart's stream reconnects seconds behind it. Not red at once (it read RED, counting from a freshness noted before the
  //     lapse); the chart back, nothing; red only once no chart has held it for the stale time FROM the return
  const W4 = mkWorld(), A4 = W4.api;
  W4.answers.push({ supervisor: { ...fresh } }); A4.chartWatchStart(); await new Promise((r) => setImmediate(r));
  W4.now += 60000; await A4.chartWatchPoll();                           // the console down: no answer
  W4.now += 2000; W4.answers.push({ supervisor: { holder: null, stale: false, stale_s: 10 } }); await A4.chartWatchPoll();
  const backQuiet = !W4.els.chartWarn || W4.els.chartWarn.style.display === "none";
  W4.now += 3000; W4.answers.push({ supervisor: { ...fresh } }); await A4.chartWatchPoll();   // the chart's stream reconnected
  const chartBack = !W4.els.chartWarn || W4.els.chartWarn.style.display === "none";
  for (let i = 0; i < 6; i++) { W4.now += 2000; W4.answers.push({ supervisor: { holder: null, stale: false, stale_s: 10 } }); await A4.chartWatchPoll(); }
  const redFromReturn = W4.els.chartWarn && W4.els.chartWarn.style.display === "" && /NO CHART WINDOW/.test(W4.els.chartWarn.textContent);
  check("6d. A CONSOLE RESTART: the console's word lapses for a minute and comes back with no holder - nothing said (the chart's "
        + "stream is reconnecting); the chart back - nothing; the chart gone for the stale time FROM the return - red",
        () => backQuiet && chartBack && redFromReturn, () => JSON.stringify({ backQuiet, chartBack, redFromReturn }));

  // 7 (the review of 2026-11-29): THREE READOUTS THAT SAID SOMETHING THE PAGE BESIDE THEM DID NOT. The WPT pill and the
  // Mission Status row counted the waypoint she heads for from 0 ("0 / 31") beside the Intent card's "waypoint 1 of 31";
  // the Run SPEED tip named a speed the COMMAND BAR selects, where no speed is selected; the port picker's tip told the
  // operator to choose "+ Add port here...", a row the picker writes as "+ Save this view as a port…". Each held to what
  // the page itself writes.
  {
    const wpt = (H.match(/const wtxt = [^;]*;/) || [""])[0];
    const intent = /html \+= row\("waypoint", \(idx\+1\) \+ " of " \+ ir\.length/.test(H);
    const barSelects = (H.slice(H.indexOf('<div class="cmdbar">'), H.indexOf('id="b_reset"')).match(/<select[^>]*id="([^"]+)"/g) || []);
    const speedTip = /command bar (has selected|selects)/.test(H);
    const addRow = (H.match(/add\.textContent="([^"]+)"/) || [])[1] || "";
    const portTip = (H.match(/<select id="portSel"[^>]*title="([^"]*)"/) || [])[1] || "";
    const named = addRow.replace(/[….]+$/, "");
    check("7. the readouts say what the page beside them says: the WPT count numbers the waypoint she heads for from 1, as "
          + "the Intent card does, never past the last; no tip names a speed the command bar selects (it has none); the "
          + "port picker's tip names its last row as the picker writes it",
          () => /Math\.min\(\(s\.wp_index\|\|0\)\+1, s\.wp_total\)/.test(wpt) && intent
                && barSelects.every((x) => !/sp|speed/i.test(x)) && !speedTip
                && named.length > 5 && portTip.indexOf("&quot;" + named) >= 0,
          () => JSON.stringify({ wpt, intent, barSelects: barSelects.length, speedTip, addRow, inTip: portTip.indexOf("&quot;" + named) >= 0 }));
  }

  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();
