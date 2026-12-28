// tests/path_card.js - THE PATH PLANNING CARD (Andy, 2026-10-13: "Consider a single path planning card that holds all
// these behaviors and presents the necessary controls and readings for each when chosen. Kill the chips and permanently
// load the Path Planning card in the ASV Controls browser on start", then "add Go-To and go", and "Consider removing the
// repeats in the command bar").
//
// The WPT / SURV / BND / SRCH / TRAN chips and their four cards became ONE card, always loaded, with five tabs (Survey -
// the area its Area row - Search, Transit, Go-To, Waypoints). Driven here: the page's own pathSelect / pathDraw /
// pathEscape / setGotoTarget / gotoFromInputs / pathRender / pathReadings and its real setMode, in a sandbox DOM.
//
//   1-1c  the markup: no chips, the card always shown, five tabs, the bodies keep the four cards' ids (the controls
//         window relays BY ID), the area inside Survey; ONE bridged card, ONE uicard, ONE resizable card; the command
//         bar repeats none of Route rules
//   2-2d  a TAB is what the card shows, DRAWING is the chart's mode: an empty tab arms the chart, one with something
//         drawn does not (and stops another tab's drawing), Waypoints never arms itself, the tab showing changes nothing
//   3-3b  a drawing mode brings its tab (the survey table's ✎ arms "survey"; the area is the Survey tab's); Draw toggles
//   4-4b  Esc stops drawing - and the chart says while it draws, in its own pill, hidden in the controls window
//   5-5c  the Go-To point: a chart click SETS it (nothing commanded), typed fields set it only when both are valid, Go is
//         gated on ARM and stops drawing before it commands
//   5f    the chart menu's Go-To fills the card's point (its latitude and longitude) before it commands (2026-10-14)
//   1d    WAYPOINTS AND END OF PLAN (2026-10-14, Andy: "Move waypoint approach and arrival status and end of plan to the
//         Path Planning card"): Arrival m, Approach m and End of plan are a section of the card under every tab, after
//         Route rules, keeping their ids - and the command bar no longer carries them
//   6-6b  the readings: transit length and time at the transit speed, the plan at the foot, Route rules folded to a line;
//         Waypoints and end of plan in one line too, and its fold
//   7     Add to plan, Sail passage and Follow end the drawing; the search preview follows its tab
//   8     the first render runs once every name it reads is declared
//   9     an END OF PLAN PICKED IS KEPT until the console reports it: the console's echo of the old one, every frame
//         until the debounced save lands, no longer puts it back (it did, picked in the controls window - measured)
//   6c    Route rules and Waypoints and end of plan START FOLDED, a fold the operator set kept; the summary on its own
//         line, shown while folded, each value by name with the No-wake speed (6). 3 mutations, 3/3 caught (2026-11-21)
//   10    every tab's own buttons run across the card (one rule, not the map's 40 px square), the fields fit their values
//         (2026-11-21; the markup scanned for each tab body's direct buttons). 5 sidecar mutations, 5/5 caught: the
//         rule back on the Passage tab alone; the rule gone; a tab button not a .ctl; Pattern | Bounded unset; a 64 px
//         Passage latitude
//   11    each tab's computed readouts in ONE strip (.ppread), a caption over each value, none left outside; Search's
//         readout captioned Route (2026-11-21, the card review's item 3; the markup scanned). 3 mutations, 3/3 caught:
//         the Transit strip gone; Search's readout captioned Legs again; the cells label-beside-value rows again
//   12    a gray note only when it adds something (2026-11-21, item 4): no lead and Arc write their notes EMPTY, an
//         empty note takes no room, the area row's instruction (the Survey switch's note says it) gone. 4 mutations,
//         4/4 caught: the empty rule gone; "lead: none" again; "turns: arc" again; the area row's instruction back.
//         (The speed note's half is tests/speed_knots.js 3b-3d.)
//   13    the Survey tab in three headed sections folding like Route rules - Pattern, Lead and turns (folded to
//         start), Survey window - each control in its own, Punch Out and the Plan B note outside them all, a fold set
//         kept, each folded section's line naming what is in it (2026-11-21, item 5). 4 mutations, 4/4 caught: Speeds
//         lead and turns open to start; the folds not applied; the summary dropping an eased turn NOT AVAILABLE; the
//         window section renamed
//   14    larger type (2026-11-21, item 7): every size on the card one px larger, scoped to it; the card 264 px and the
//         ROC card's default left 14 px clear of it; the head's, the Area row's and the plan foot's buttons sized to
//         their words. 4 mutations, 4/4 caught: the ROC card back at 264 px (under the wider card); the card back to
//         236 px; the survey rows' line not lifted; the buttons' 40 px back
//
//   12b   THE EASE NOTE AND THE APPROACH RADIUS (the review of 2026-11-30): where the approach radius keeps the
//         eased rung from being offered (turns.js easeOffered, the punch's own test), the note says NOT ATTEMPTED
//         in amber and why, and the folded line (13) says it too; read again when Approach m is typed, a hull is
//         adopted or the turn speed changes. 7 mutations on a scratch copy of the tree, 7/7 caught: the note never
//         saying it -> 12b; its amber not cleared -> 12b; the note restating the ladder's test -> 12b; the folded
//         line never saying it -> 13; Approach m not reading the note -> 12b (and plan_save 14b); a hull adopted not
//         reading it -> 12b; the survey speed, not the turn speed, reading it -> 12b
//   12c   (the review of the review) WHERE NO APPROACH RADIUS WOULD SERVE, the note names the turn speed that would,
//         or Arc alone, and the folded line says (turn speed); 5 mutations, 5/5 caught (12c, 13)
//   16    FOLLOW HAS ONE RULE (2026-12-05): a line to drive and the motion gate (armed, no E-STOP, this tab in charge),
//         written by pathReadings alone - the button and the hint beside it - on every frame and every edit of the line.
//         Driven with the page's own canCommand and supervising. 10 mutations on scratch copies (ASV_HTML), 10/10 caught
//         by 16: the second rule back in updateTransitPanel, or the write back in applyCmdState; the rule without the tab
//         in charge, without a line, or wanting two points; pathReadings not writing the button; the hint keyed on armed
//         alone, or without its VIEW ONLY or E-STOP words; updateTransitPanel no longer ending in pathReadings
//   16b   THE HINT'S ORDER (the review of b664da5): in a view-only tab, unarmed or under an E-STOP, the hint is VIEW
//         ONLY - 16's view-only tab is armed and clear, where every order of the three reads the same. 6 mutations on
//         scratch copies (ASV_HTML), 6/6 caught by 16b, every one passed by 16: VIEW ONLY asked after the E-STOP, after
//         ARM, or only when it is the one term missing, or only when armed or under an E-STOP; the two reorders the
//         review named (E-STOP, ARM, VIEW ONLY and E-STOP, VIEW ONLY, ARM)
//   17    A REFUSAL'S ADVICE NAMES A CONTROL BY THE LABEL ON IT (2026-12-05): "Buffer m", read from the markup. 3
//         mutations on scratch copies, 3/3 caught by 17: "Buf m" back in the Go-To's tip, or in the Return-to-Home's;
//         the control relabeled under the tips
//
// PROVEN BY MUTATION (1d, 6b, 9) - 7 sidecar mutations RUN, 7/7 caught:
//   Arr m back on the command bar -> 1d          the section before Route rules -> 1d
//   the summary dropped -> 6b                    the fold not applied -> 6b
//   the echo not waited for -> 9                 the pick never recorded -> 9
//   the wait never ending -> 9
// and 5f, 2 more, 2/2 caught: the menu row not filling the point -> 5f; its promise not returned -> 5f
//
//     node tests/path_card.js      # exit 0 = pass, 1 = fail
"use strict";
function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " + (e && e.stack || e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

const fs = require("fs");
const path = require("path");
const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
// the turn ladder's own test for whether the EASED rung is offered at all (12b, 13: the review of 2026-11-30)
const { easeOffered } = require(path.join(__dirname, "..", "static", "js", "turns.js"));

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok = false, d = detail;
  try { ok = !!(typeof cond === "function" ? cond() : cond); if (typeof detail === "function") d = detail(); }
  catch (e) { ok = false; d = "threw " + e; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (d ? "   [" + d + "]" : ""));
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

console.log("The Path planning card:");

// ── 1. the markup ─────────────────────────────────────────────────────────────────────────────────────────────────────
// THE TWO CARDS (the survey planning review of 2026-12-25, step 4): SCARD is the Survey card, PCARD the Path planning
// card, and CARD the two together - a check of what a tab holds reads CARD, a check of which card holds it the other two.
const SCARD = H.slice(H.indexOf('<div class="panel" id="surveyPanel">'), H.indexOf('<div class="panel" id="pathPanel">'));
const PCARD = H.slice(H.indexOf('<div class="panel" id="pathPanel">'), H.indexOf("<!-- ROC / HOME card"));
const CARD = SCARD + PCARD;
const CONTROLS = H.slice(H.indexOf('<div class="controls">'), H.indexOf("</div>", H.indexOf('<div class="controls">')));
const CMDBAR = H.slice(H.indexOf('<div class="cmdbar">'), H.indexOf('id="b_arm"'));
const bodyOf = (id) => { const m = CARD.match(new RegExp('<div class="ppbody" id="' + id + '" data-tab="(\\w+)">')); return m && m[1]; };
check("1. THE CHIPS ARE GONE AND THE CARD IS ALWAYS THERE: no WPT / SURV / BND / SRCH / TRAN on the toolbar, the card "
      + "authored shown (no display:none), five tab buttons and the Kind row's two kinds, and the bodies keep the four cards' ids - Survey (#linePanel, with "
      + "the area #boundPanel inside it), Search, Transit - beside Passage (2026-10-14), Go-To and Waypoints",
      () => !/id="(wptBtn|lineBtn|bndBtn|srchBtn|tranBtn|areaBtn)"/.test(CONTROLS) && !/id="(wptBtn|lineBtn|bndBtn|srchBtn|tranBtn)"/.test(H)
            && CARD.length > 5000
            && ["search", "transit", "passage", "goto", "wpt"].every(t => new RegExp('id="pp_tab_' + t + '"').test(CARD))
            && ["sv_mode_bounded", "sv_mode_pattern"].every(id => CARD.includes('id="' + id + '"'))   // the survey's, since the Kind row (1l)
            && bodyOf("linePanel") === "survey" && bodyOf("searchPanel") === "search" && bodyOf("transitPanel") === "transit"
            && bodyOf("passagePanel") === "passage" && bodyOf("gotoPanel") === "goto" && bodyOf("wptPanel") === "wpt"
            && CARD.indexOf('id="boundPanel"') > CARD.indexOf('id="linePanel"') && CARD.indexOf('id="boundPanel"') < CARD.indexOf('id="searchPanel"')
            && /id="areaBtn"/.test(CARD),
      () => "card " + CARD.length + " chars; bodies " + ["linePanel", "searchPanel", "transitPanel", "passagePanel", "gotoPanel", "wptPanel"].map(b => b + "=" + bodyOf(b)).join(" "));
check("1b. ... TWO cards cross to the controls window, each ONE uicard - Survey and Path planning - and each ONE resizable "
      + "card on the chart - none of the four old cards named anywhere - and the chart hides both while a controls window shows them",
      () => /const UI_BRIDGED = \[".controls", "#surveyPanel", "#pathPanel", "#rocPanel",/.test(H)
            && /"#surveyPanel":"Survey", "#pathPanel":"Path planning"/.test(H) && /\{sel:"#pathPanel"\}/.test(H) && /\{sel:"#surveyPanel"\}/.test(H)
            && /body\.ui-split #surveyPanel/.test(H)
            && !/"#(linePanel|boundPanel|searchPanel|transitPanel)"/.test(decl("^const UI_BRIDGED = \\[[^\\]]*\\]"))
            && !/"#(linePanel|boundPanel|searchPanel|transitPanel)"/.test(H.slice(H.indexOf("const UI_CARD_TITLES"), H.indexOf("const UI_LAYOUT_KEY")))
            && !/sel:"#(linePanel|boundPanel|searchPanel|transitPanel)"/.test(H)
            && /body\.ui-split #pathPanel/.test(H),
      "two cards, each one mirror and one placement");
check("1c. ROUTE RULES IS THE ONE COPY: Min depth, Water, Buffer, Channel rocks and the chart features (the speeds are on the Engineering card, none on this one, and the survey speed on the Survey card too: 13c) "
      + "are under it, shown under every tab - and the command bar no longer repeats Buffer, Min depth or Transit kn",
      () => { const R = CARD.slice(CARD.indexOf('id="pp_rules"'), CARD.indexOf('id="pp_plan"'));
              return ["sp_mindepth", "sp_water", "sp_buffer", "enf_rock", "enf_land", "enf_chan"].every(id => R.includes('id="' + id + '"'))
                && !/id="(c_buffer|c_mindepth|c_spd_transit)"/.test(H)
                // the speeds are the Engineering card's (the operator, 2026-12-24): none is on this card
                && ["sp_spd_transit", "sp_spd_survey", "sp_spd_turn", "sp_spd_note", "sp_nowake", "sp_harbor_kn", "sp_harbor_m"]
                     .every(id => !CARD.includes('id="' + id + '"') && H.split('id="' + id + '"').length === 2); },
      "(Arr m, Appr m and End of plan stayed on the bar on 10-13; they joined the card on 10-14 - 1d)");
const WHOLE_BAR = H.slice(H.indexOf('<div class="cmdbar">'), H.indexOf("</div>", H.indexOf('id="b_estop"')));
check("1d. WAYPOINTS AND END OF PLAN IS ON THE CARD: Arrival m, Approach m and End of plan - their ids kept, one of each "
      + "in the page - in a section of their own under every tab, after Route rules and before the plan line, folding "
      + "like Route rules; the command bar carries none of them",
      () => { const F = CARD.slice(CARD.indexOf('<div class="pprules" id="pp_follow">'), CARD.indexOf('id="pp_plan"'));
              return CARD.indexOf('id="pp_rules"') < CARD.indexOf('id="pp_follow"') && F.length > 0
                && ["c_arrival", "c_approach", "c_completion"].every(id => F.includes('id="' + id + '"') && H.split('id="' + id + '"').length === 2)
                && /<option value="rth" selected>RTH<\/option><option value="complete">Complete<\/option><option value="loiter">Loiter<\/option><option value="repeat">Repeat<\/option>/.test(F)
                && !/id="(c_arrival|c_approach|c_completion)"/.test(WHOLE_BAR) && /id="b_arm"/.test(WHOLE_BAR)
                && /\$\("#pp_follow_head"\)\.onclick = \(\) => \{ pathFollowFold = !pathFollowFold; lsSet\(PATH_FOLLOW_KEY, pathFollowFold\); pathRender\(\); \};/.test(H)
                && /#pp_follow input, #pp_follow select/.test(H); },
      () => "section at " + CARD.indexOf('id="pp_follow"') + " (Route rules at " + CARD.indexOf('id="pp_rules"') + "); on the bar: "
            + (["c_arrival", "c_approach", "c_completion"].filter(id => WHOLE_BAR.includes('id="' + id + '"')).join(",") || "none"));
// 1e. THE CHART'S OWN BUTTONS ON ITS BAR (Andy, 2026-10-15: "Move the following chips from the controls window to the lower
// toolbar left of the ARM/DISARM button: +,-,BOAT,CHRT,NOGO. They are used for the chart so they should live there").
// The command bar stays on the chart window (not bridged; the controls window hides it), so they are where the chart is
// in either layout - and the control column, which goes to the controls window, carries none of them.
{
  const CHART_IDS = ["zin", "zout", "follow", "chrtBtn", "nogoBtn"];
  const at = CHART_IDS.map(id => CMDBAR.indexOf('id="' + id + '"'));
  const tail = CMDBAR.slice(CMDBAR.indexOf('id="nogoBtn"'));
  check("1e. THE CHART'S BUTTONS ARE ON ITS BAR: + - BOAT CHRT NOGO, in that order, left of ARM past a divider, one of each in "
        + "the page and none in the control column; the bar not mirrored and hidden in the controls window; their height the "
        + "bar's one-line buttons'",
        () => at.every(i => i > 0) && at.every((i, k) => !k || i > at[k - 1]) && /^id="nogoBtn"[^<]*<\/button>\s*<span class="cdiv"><\/span>\s*<button class="cbtn arm" $/.test(tail)
              && CHART_IDS.every(id => !CONTROLS.includes('id="' + id + '"') && H.split('id="' + id + '"').length === 2)
              && !/"\.cmdbar"/.test(decl("^const UI_BRIDGED = \\[[^\\]]*\\]")) && /body\.ui-controls \.cmdbar/.test(H)
              && /\.cmdbar \.ctl\{[^}]*height:30px/.test(H),
        () => "on the bar at " + at.join(",") + "; in the column: " + (CHART_IDS.filter(id => CONTROLS.includes('id="' + id + '"')).join(",") || "none"));
}

// ── 1f-1g. the Survey card (the survey planning review of 2026-12-25, step 4) ───────────────────────────────────────────
{
  const tabsOf = (C) => [...C.matchAll(/<button class="pptab" id="pp_tab_(\w+)"/g)].map((m) => m[1]).join(",");
  const bodiesOf = (C) => [...C.matchAll(/<div class="ppbody" id="(\w+)" data-tab="(\w+)">/g)].map((m) => m[1] + "=" + m[2]).join(",");
  const cards = (H.match(/^const PATH_CARDS = \{[\s\S]*?\}\};/m) || [""])[0];
  check("1f. THE SURVEY CARD HOLDS SURVEY, SEARCH AND WAYPOINTS, THE PATH PLANNING CARD TRANSIT, PASSAGE AND GO-TO: each "
        + "tab's button and body on its own card and nowhere else, every id as it was; the Survey card with a Draw and a "
        + "fold of its own, authored shown; Route rules, Waypoints and end of plan and the plan line on the Path planning "
        + "card alone; and the page's own table of the two cards names the same tabs",
        () => tabsOf(SCARD) === "search" && /<button class="ctl small" id="pp_tab_wpt"/.test(SCARD)   // (the survey's two are the Kind row's: 1l)
              && tabsOf(PCARD) === "transit,passage,goto" && !/id="(sv_mode_\w+|pp_tab_wpt|pp_tab_search)"/.test(PCARD)
              && bodiesOf(SCARD) === "linePanel=survey,searchPanel=search,wptPanel=wpt"
              && bodiesOf(PCARD) === "transitPanel=transit,passagePanel=passage,gotoPanel=goto"
              && /^<div class="panel" id="surveyPanel">\n    <div class="phead" id="surveyPanelHead" title="Drag to move"><span class="pptitle">Survey<\/span>/.test(SCARD)
              && /<button class="ctl small" id="sv_draw" title="[^"]+">Draw<\/button>/.test(SCARD) && /<button class="ctl small" id="sv_fold" title="[^"]+">/.test(SCARD)
              && ["pp_rules", "pp_follow", "pp_plan", "ln_clr", "pp_draw", "pp_fold"].every((id) => PCARD.includes('id="' + id + '"') && !SCARD.includes('id="' + id + '"'))
              && ["sv_table", "sp_punch", "sp_add", "boundPanel", "sp_maxdepth", "sr_add", "wp_hint"].every((id) => SCARD.includes('id="' + id + '"') && !PCARD.includes('id="' + id + '"'))
              && /survey: \{sel: "#surveyPanel", tabs: \["survey", "search", "wpt"\], draw: "#sv_draw", fold: "#sv_fold",/.test(cards)
              && /path: +\{sel: "#pathPanel", tabs: \["transit", "passage", "goto"\], draw: "#pp_draw", fold: "#pp_fold",/.test(cards),
        () => JSON.stringify({ s: [tabsOf(SCARD), bodiesOf(SCARD)], p: [tabsOf(PCARD), bodiesOf(PCARD)] }));
  // SURV shows and hides it, driven: the page's own setSurveyCard over a panel, a chip and the store
  const drive = (stored) => {
    const ls = Object.assign({}, stored), panel = { style: { display: "flex" } }, chip = mkEl("surveyBtn"), shows = [];
    chip.classList.add("on");
    const f = new Function("$", "showPanel", "lsSet", "SURVEY_SHOW_KEY", grab("setSurveyCard") + "\nreturn setSurveyCard;")(
      (s) => ({ "#surveyPanel": panel, "#surveyBtn": chip })[s] || null,
      (el, show) => { shows.push(show); el.style.display = show ? "flex" : "none"; },
      (k, v) => { ls[k] = v; }, "asv_survey_card_show_v1");
    return { f, ls, panel, chip, shows };
  };
  const d = drive({});
  d.f(false); const off = [d.panel.style.display, d.chip.classList.contains("on"), d.ls.asv_survey_card_show_v1];
  d.f(true); const on = [d.panel.style.display, d.chip.classList.contains("on"), d.ls.asv_survey_card_show_v1];
  const d2 = drive({}); d2.f(false, false);                    // the load's own closing of a card he closed: nothing written
  const col = CONTROLS.match(/<button class="ctl small" id="surveyBtn" title="([^"]+)">SURV<\/button>/);
  check("1g. SURV ON THE BUTTON COLUMN SHOWS AND HIDES THE SURVEY CARD, lit while it is up, and the choice is kept: hidden "
        + "it is hidden and stored false, shown again it is stored true; at load the page puts it up unless he had "
        + "closed it, writing nothing then; the chip stands above TILES with a tip that names its manual",
        () => off.join("|") === "none|false|false" && on.join("|") === "flex|true|true"
              && d2.panel.style.display === "none" && !("asv_survey_card_show_v1" in d2.ls)
              && !!col && /More: Operations manual 9 Planning a survey$/.test(col[1].split("&#10;").pop())
              && CONTROLS.indexOf('id="surveyBtn"') < CONTROLS.indexOf('id="tilesBtn"')
              && /\$\("#surveyBtn"\)\.onclick = \(\) => setSurveyCard\(\$\("#surveyPanel"\)\.style\.display === "none"\);\nif\(UIROLE !== "controls"\) setSurveyCard\(lsBool\(SURVEY_SHOW_KEY, true\), false\);/.test(H)
              && /makeDraggablePanel\(\$\("#surveyPanel"\), \$\("#surveyPanelHead"\), \{key: SURVEYPANEL_KEY, ignore: "#sv_draw,#sv_fold,#pp_tab_wpt",/.test(H),
        () => JSON.stringify({ off, on, d2: [d2.panel.style.display, d2.ls] }));
}

// ── the sandbox: the page's own functions over a small DOM ─────────────────────────────────────────────────────────────
function mkEl(id, extra) {
  const cls = new Set();
  return Object.assign({ id, textContent: "", value: "", disabled: false, style: {}, dataset: {},
    classList: { toggle(c, f) { const on = f === undefined ? !cls.has(c) : !!f; if (on) cls.add(c); else cls.delete(c); return on; },
                 contains: (c) => cls.has(c), add: (c) => cls.add(c), remove: (c) => cls.delete(c) } }, extra || {});
}
const SRC = [decl("^const PATH_TABS = .*$"), decl("^const PATH_CARDS = \\{[\\s\\S]*?\\}\\};"), grab("pathCardOf"),
  decl("^const cardTabKept = [\\s\\S]*?\\]\\)\\);"), grab("pathCardTab"), decl("^const PATH_TAB_OF = .*$"), decl("^const PATH_DRAW = .*$"),
  decl("^const PATH_TAG = \\{[^}]*\\};"), decl("^const PATH_TAB_KEY = .*$"),
  grab("setMode"), grab("pathDrawing"), grab("pathEmpty"), grab("pathSelect"), grab("pathDraw"), grab("pathStopDrawing"),
  grab("pathEscape"), grab("searchShown"), grab("setGotoTarget"), grab("gotoFromInputs"), grab("pathLen"), grab("pathTimeTxt"),
  grab("pathRender"), grab("pathReadings"), grab("epochOfLocalInput"), grab("clockHMS"), grab("dateHMS"),
  grab("canFollow"),                 // Follow's one rule, which pathReadings writes the button and its hint from (16)
  // the Survey tab's Pattern / Bounded switch (2026-10-16, 2e-2g)
  grab("pathDrawMode"), grab("surveySetBounded"), grab("renderSurveyKind"), grab("renderSurveyMode"), grab("boundaryActive"),
  // the Kind row (the survey planning review of 2026-12-25, step 4; 1h-1m)
  grab("surveyKindNow"), grab("surveyKind"), grab("surveyWptToggle"), decl("^let svKindBack = .*$"),
  // the Survey tab's sections (2026-11-21, item 5, 13)
  grab("lsBool"), decl("^const SV_SECS = .*$"), decl("^const svFold = .*$"),
  // an eased turn's spiral, for the Run section's line (13; the review of 2026-11-30)
  grab("easeLsM"), grab("easeRemedy")].join("\n");
// (`opts.realGate`, check 16: the page's own canCommand and supervising instead of the stub keyed on `armed`)
function world(ls, opts) {
  const ids = ["#pathPanel", "#surveyPanel", "#sv_draw", "#sv_fold", "#sv_sec_area", "#sv_sec_limits", "#sv_sec_area .pprsum",
    "#sv_sec_limits .pprsum", "#sv_limits_note", "#pp_draw", "#pp_fold", "#pp_rules", "#bnd_draw", "#r_draw", "#gt_lat", "#gt_lon", "#gt_range",
    "#gt_time", "#gt_go", "#gt_hint", "#tr_len", "#tr_time", "#tr_follow", "#tr_hint", "#sr_len", "#wp_n", "#wp_lines", "#wp_len", "#pp_plan .ppsum",
    "#pp_rules .pprsum", "#sp_mindepth", "#sp_buffer", "#sp_water", "#sp_nowake",
    "#pp_follow", "#pp_follow .pprsum", "#c_arrival", "#c_approach", "#c_completion",
    "#pp_tab_search", "#pp_tab_transit", "#pp_tab_passage", "#pp_tab_goto", "#pp_tab_wpt",
    "#sv_mode_pattern", "#sv_mode_bounded", "#boundPanel", "#sv_mode_hint",
    "#sv_sec_pattern", "#sv_sec_run", "#sv_sec_window", "#sv_sec_pattern .pprsum", "#sv_sec_run .pprsum", "#sv_sec_window .pprsum",
    "#sp_count", "#sp_len", "#sp_width", "#sp_maxdepth", "#sp_start", "#sp_dur"];
  const D = {};
  for (const i of ids) D[i] = mkEl(i);
  D["#sp_mindepth"].value = "2"; D["#sp_buffer"].value = "5"; D["#sp_water"].value = ""; D["#sp_nowake"].value = "4.5";
  D["#c_arrival"].value = "2"; D["#c_approach"].value = "1";
  D["#c_completion"].options = [{ text: "RTH" }, { text: "Complete" }, { text: "Loiter" }, { text: "Repeat" }];
  D["#c_completion"].selectedIndex = 0;
  const bodies = ["survey", "search", "transit", "passage", "goto", "wpt"].map(t => mkEl("body-" + t, { dataset: { tab: t } }));
  D["#pathPanel"].querySelectorAll = () => bodies.filter(b => ["transit", "passage", "goto"].includes(b.dataset.tab));
  D["#surveyPanel"].querySelectorAll = () => bodies.filter(b => ["survey", "search", "wpt"].includes(b.dataset.tab));
  const log = { renders: 0, readings: 0, ls: Object.assign({}, ls), seeds: 0, saves: 0 };
  const env = { D, bodies, log, mapEl: { style: {} },
    seedPatternFromBoundary() { log.seeds++; }, saveMission() { log.saves++; },
    depthSpacingAsk(why) { (log.depthAsks || (log.depthAsks = [])).push(why); },   // the default spacing: tests/depth_spacing.js
    lsGet: (k, d) => (k in log.ls ? log.ls[k] : d), lsSet: (k, v) => { log.ls[k] = v; },
    updatePatReadout() {}, updateSearchPanel() {}, updateTransitPanel() {}, render() { log.renders++; },
    distTo: (a, b) => Math.hypot((b.lat - a.lat) * 111320, (b.lon - a.lon) * 111320 * Math.cos(a.lat * Math.PI / 180)),
    fmtDist: (m) => (m < 1000 ? Math.round(m) + " m" : (m / 1000).toFixed(2) + " km"),
    fmtDur: require("../static/js/units.js").fmtDur, fmtBrgRange: () => "045° · 2.00 km",   // the shipped one: '11 min'
    // ROLE-AWARE: transit 6 kn, survey 4 kn - a reading taken at the wrong role's speed says so
    roleSpeed: (r) => (r === "transit" ? "6" : "4"), roleSpeedMS: (r) => (r === "transit" ? 6 : 4) * 0.514444, spdTxt: (k) => k + " kn",
    searchRoute: () => [], searchRouted: null, lead: [0, 0], V: { STEERING_SETTLE_S: 0 }, easeOffered };
  // eslint-disable-next-line no-new-func
  const api = new Function("env", `"use strict";
    const $ = (s) => env.D[s] || null;
    const {mapEl, lsGet, lsSet, updatePatReadout, updateSearchPanel, updateTransitPanel, distTo, fmtDist, fmtDur, fmtBrgRange,
           roleSpeed, roleSpeedMS, spdTxt, searchRoute, seedPatternFromBoundary, saveMission, depthSpacingAsk, easeOffered} = env;
    const reservePctNow = () => env.reserve || 20;    // the RTH reserve in force (tests/rth_reserve.js has its rules)
    const render = () => env.render();
    const renderAreaList = () => {};                  // a file's areas under the Area row: tests/boundary_file.js 5f-5k
    const UIROLE = ${JSON.stringify((opts && opts.role) || "main")};   // the chart window, unless a check asks for the controls window
    let surveyBounded = false, boundary = [], boundaryClosed = false, patClip = null;
    let mode = "pan", rocPlaceKind = null, measPend = null, center = {lat: 43, lon: -70.7};
    let pathTab = "survey", surveyFold = false, pathFold = false, pathRulesFold = false, pathFollowFold = false, gotoTarget = null, searchRouted = env.searchRouted;
    let pat = {A: null, B: null, C: null}, search = {type: "expbox", datum: null}, transit = [], asv = {lat: 43.07, lon: -70.71};
    let mission = {waypoints: [], lines: []}, armed = false, passageWps = [], S = null;
    // the motion gate: a stub keyed on \`armed\` for the card's other checks; for Follow's one rule (16) the page's own
    // canCommand and supervising, over the three names supervising reads
    let SUPERVISES = true, supHolder = null; const CLIENT_ID = "this-tab";
    ${opts && opts.realGate ? grab("supervising") + "\n" + grab("canCommand")
                            : "const canCommand = () => armed, supervising = () => true;"}
    const leadInM = () => env.lead[0], leadOutM = () => env.lead[1], V = env.V;
    ${SRC}
    return { setMode, pathSelect, pathDraw, pathEscape, pathStopDrawing, searchShown, setGotoTarget, gotoFromInputs, pathRender,
             pathReadings, surveySetBounded, pathDrawMode, boundaryActive, surveyKindNow, surveyKind, surveyWptToggle, renderSurveyKind,
             get mode(){ return mode; }, get tab(){ return pathTab; }, pathCardTab, get target(){ return gotoTarget; },
             get bounded(){ return surveyBounded; }, get patClip(){ return patClip; }, get svFold(){ return svFold; },
             set: (k, v) => { if(k === "pat") pat = v; else if(k === "transit") transit = v; else if(k === "search") search = v;
                              else if(k === "boundary"){ boundary = v; boundaryClosed = v.length >= 3; } else if(k === "patClip") patClip = v;
                              else if(k === "mission") mission = v; else if(k === "armed") armed = v; else if(k === "tab") pathTab = v; else if(k === "surveyFold") surveyFold = v;
                              else if(k === "S") S = v; else if(k === "supHolder") supHolder = v;
                              else if(k === "rulesFold") pathRulesFold = v; else if(k === "followFold") pathFollowFold = v;
                              else if(k === "bounded") surveyBounded = v; } };`)(env);   // (the kind as a LOAD sets it: no press, no render)
  return { api, D, bodies, log, env };
}
const shown = (w) => w.bodies.filter(b => b.classList.contains("on")).map(b => b.dataset.tab).join(",");
// (no Survey tab since the Kind row: the survey sections' buttons are Bounded and Pattern, and one of them lit is "survey")
const tabOn = (w) => ["survey", "search", "transit", "passage", "goto", "wpt"].filter(t => t === "survey"
  ? w.D["#sv_mode_pattern"].classList.contains("on") || w.D["#sv_mode_bounded"].classList.contains("on")
  : w.D["#pp_tab_" + t].classList.contains("on")).join(",");

// ── 1h-1m. the Kind row (the survey planning review of 2026-12-25, step 4): Bounded, Pattern or Search ─────────────────
{
  const lit = (w) => ["sv_mode_bounded", "sv_mode_pattern", "pp_tab_search", "pp_tab_wpt"].filter((id) => w.D["#" + id].classList.contains("on")).join(",");
  const st = (w) => [w.api.surveyKindNow(), lit(w), shown(w).split(",").filter((t) => ["survey", "search", "wpt"].includes(t)).join("+"), w.api.mode, w.api.bounded].join("|");
  {
    const w = world({}), a = w.api, seen = [];
    a.pathRender(); seen.push(st(w));
    a.set("pat", { A: { lat: 43, lon: -70.7 }, B: { lat: 43.01, lon: -70.7 }, C: null });   // lines drawn: no press arms the chart
    a.surveyKind("bounded"); seen.push(st(w));
    a.surveyKind("tiles"); a.surveyKind("search"); seen.push(st(w));   // neither is a kind this press takes: the bounded survey stands
    a.pathSelect("search"); seen.push(st(w));               // Search as its button presses it (the tab loop's: 1m)
    a.surveyKind("pattern"); seen.push(st(w));
    check("1h. ONE KIND AT A TIME, AND THE ROW SAYS WHICH: Pattern lit at the start; Bounded pressed is lit alone, the "
          + "survey sections up and the survey bounded; Search pressed is lit alone, the search patterns up, and the survey "
          + "still bounded underneath (the chart armed for its datum, none being set); Pattern pressed from Search brings the survey sections back unbounded; a kind the "
          + "row does not have changes nothing, and nor does Search given to the kind's own press (Search is a tab's)",
          () => seen.join(" ") === "pattern|sv_mode_pattern|survey|pan|false bounded|sv_mode_bounded|survey|bound|true bounded|sv_mode_bounded|survey|bound|true "
                + "search|pp_tab_search|search|search|true pattern|sv_mode_pattern|survey|pan|false",
          () => seen.join(" "));
  }
  {
    // nothing drawn at all: the card arms the chart as it comes up, and for the kind JUST chosen
    const w1 = world({ asv_survey_card_tab_v1: "search", asv_path_tab_v1: "search" }), a1 = w1.api;
    a1.set("tab", "search"); a1.pathRender();
    a1.surveyKind("bounded");
    const w2 = world({}), a2 = w2.api;
    a2.surveySetBounded(true); a2.set("tab", "search"); a2.pathRender();
    const before2 = st(w2);
    a2.surveyKind("pattern");
    check("1i. THE CHART IS ARMED FOR THE KIND JUST CHOSEN, NOT THE ONE BEFORE: from Search with nothing drawn, Bounded arms "
          + "the AREA's drawing (an area comes before its lines) and Pattern, from a bounded survey with no area, the three "
          + "clicks",
          () => st(w1) === "bounded|sv_mode_bounded|survey|bound|true" && w1.D["#sv_draw"].textContent === "Drawing area"
                && before2.startsWith("search|pp_tab_search|search|") && st(w2) === "pattern|sv_mode_pattern|survey|survey|false"
                && w2.D["#sv_draw"].textContent === "Drawing",
          () => st(w1) + " / " + before2 + " -> " + st(w2));
  }
  {
    // the chart on a tab of the OTHER card (Go-To): a kind pressed takes the chart to the survey
    const w = world({ asv_path_card_tab_v1: "goto" }), a = w.api;
    a.set("pat", { A: { lat: 43, lon: -70.7 }, B: { lat: 43.01, lon: -70.7 }, C: null });
    a.pathSelect("goto"); a.setGotoTarget({ lat: 43.1, lon: -70.7 }); a.pathStopDrawing();
    const b = [a.tab, st(w)];
    a.surveyKind("pattern");                            // the kind already lit: still the chart's tab now
    const c = [a.tab, st(w), tabOn(w)];
    check("1j. A KIND PRESSED WHILE THE CHART IS ON THE PATH PLANNING CARD'S TAB TAKES THE CHART TO THE SURVEY: Pattern, lit "
          + "already on its card, pressed with Go-To the chart's tab makes the survey the chart's tab, Go-To still lit on its card",
          () => b.join("|") === "goto|pattern|sv_mode_pattern|survey|pan|false" && c[0] === "survey"
                && c[1] === "pattern|sv_mode_pattern|survey|pan|false" && c[2] === "survey,goto",
          () => JSON.stringify([b, c]));
  }
  {
    const w = world({}), a = w.api, seen = [];
    a.set("pat", { A: { lat: 43, lon: -70.7 }, B: { lat: 43.01, lon: -70.7 }, C: null });
    a.set("mission", { waypoints: [{ lat: 43, lon: -70.7 }, { lat: 43.01, lon: -70.7 }], lines: [] });
    a.surveyKind("bounded"); a.pathStopDrawing();
    a.surveyWptToggle(); seen.push(st(w) + "|" + w.D["#sv_draw"].textContent);
    a.surveyWptToggle(); seen.push(st(w));
    a.pathSelect("search"); a.surveyWptToggle(); seen.push(st(w));
    a.surveyWptToggle(); seen.push(st(w));
    a.surveyWptToggle(); a.surveyKind("pattern"); seen.push(st(w));
    // THE WAY BACK IS THE CARD'S, NOT THE CHART'S TAB, at both ends. The Survey card on Search and Go-To chosen on the
    // other card: Waypoints pressed keeps SEARCH as the way back (the chart's tab then is Go-To). And with Waypoints
    // showing and Go-To chosen again (the Survey card still shows Waypoints, lit), the next press goes back to Search.
    const w3 = world({ asv_path_card_tab_v1: "goto" }), a3 = w3.api;
    a3.pathSelect("search");
    a3.pathSelect("goto"); a3.setGotoTarget({ lat: 43.1, lon: -70.7 }); a3.pathStopDrawing();
    const pre3 = [a3.tab, st(w3)];
    a3.surveyWptToggle();
    a3.pathSelect("goto");
    const mid3 = pre3.concat([a3.tab, st(w3)]);
    a3.surveyWptToggle();
    // ... AND AFTER A RELOAD ON WAYPOINTS (the card kept on it, nothing shown before it): back to the survey sections
    const w4 = world({ asv_survey_card_tab_v1: "wpt" }), a4 = w4.api;
    a4.set("pat", { A: { lat: 43, lon: -70.7 }, B: { lat: 43.01, lon: -70.7 }, C: null });
    a4.set("tab", "wpt"); a4.pathRender();
    const mid4 = st(w4);
    a4.surveyWptToggle();
    check("1k. WAYPOINTS, ON THE CARD'S HEAD, IS AN EDIT AND NOT A KIND: pressed it shows the plan's waypoints, lit, no kind "
          + "lit and the card's Draw reading Edit; pressed again it goes back to the kind the card showed - the bounded "
          + "survey (its area not drawn yet, so the chart is armed for it), or Search - and a kind pressed while it shows leaves it; "
          + "the way back is read off the CARD (with Go-To the chart's tab meanwhile it is still Search); and after a "
          + "reload on Waypoints it is the survey sections",
          () => seen.join(" ") === "wpt|pp_tab_wpt|wpt|pan|true|Edit bounded|sv_mode_bounded|survey|bound|true "
                + "wpt|pp_tab_wpt|wpt|pan|true search|pp_tab_search|search|pan|true pattern|sv_mode_pattern|survey|pan|false"
                && mid3.join("|") === "goto|search|pp_tab_search|search|pan|false|goto|wpt|pp_tab_wpt|wpt|pan|false"
                && a3.tab === "search" && st(w3) === "search|pp_tab_search|search|pan|false"
                && mid4 === "wpt|pp_tab_wpt|wpt|pan|false" && st(w4) === "pattern|sv_mode_pattern|survey|pan|false",
          () => seen.join(" ") + " / other card: " + mid3.join("|") + " -> " + a3.tab + " " + st(w3) + " / reload: " + mid4 + " -> " + st(w4));
  }
  const kindRow = (SCARD.match(/<div class="pptabs" id="sv_kindrow">[\s\S]*?\n    <\/div>/) || [""])[0];
  const kindIds = [...kindRow.matchAll(/<button class="pptab" id="(\w+)" title="[^"]+">([^<]+)<\/button>/g)].map((m) => m[1] + "=" + m[2]).join(",");
  check("1l. THE ROW ON THE PAGE: Kind, then Bounded, Pattern and Search in that order, above every body of the card and "
        + "shown while the card is folded; no Survey tab and no switch inside section 1; Waypoints on the head between the "
        + "title and Draw, and not a handle the card is dragged by",
        () => /^<div class="pptabs" id="sv_kindrow"><label id="sv_kind_lbl" title="[^"]+">Kind<\/label>/.test(kindRow)
              && kindIds === "sv_mode_bounded=Bounded,sv_mode_pattern=Pattern,pp_tab_search=Search"
              && SCARD.indexOf('id="sv_kindrow"') < SCARD.indexOf('id="linePanel"')
              && !/id="pp_tab_survey"|id="sv_moderow"/.test(H)
              && /<span class="pptitle">Survey<\/span>\n      <button class="ctl small" id="pp_tab_wpt" title="[^"]+">Waypoints<\/button>\n      <button class="ctl small" id="sv_draw"/.test(SCARD)
              && /#surveyPanel\.ppfold>:not\(\.phead\):not\(\.pptabs\)\{display:none!important;\}/.test(H)
              && /ignore: "#sv_draw,#sv_fold,#pp_tab_wpt",/.test(H),
        () => kindIds + " | row " + kindRow.length + " chars");
  check("1m. THE ROW IS BOUND: Bounded and Pattern to the kind's own press (not to the switch alone, which would leave "
        + "Search showing), Search to its tab, Waypoints to its toggle, and no tab's button is bound that is not on the page",
        () => /\$\("#sv_mode_pattern"\)\.onclick = \(\) => surveyKind\("pattern"\);/.test(H)
              && /\$\("#sv_mode_bounded"\)\.onclick = \(\) => surveyKind\("bounded"\);/.test(H)
              && /PATH_TABS\.forEach\(t => \{ const b = \$\("#pp_tab_" \+ t\); if\(b && t !== "wpt"\) b\.onclick = \(\) => pathSelect\(t\); \}\);/.test(H)
              && /\$\("#pp_tab_wpt"\)\.onclick = \(\) => surveyWptToggle\(\);/.test(H));
  // ── 1n-1p. the review of the Kind row (2026-12-26) ───────────────────────────────────────────────────────────────────
  // 1n. On the card, the only way back from Search to the survey sections is Bounded or Pattern (from Waypoints its own
  // button goes back too; off the card, the Tiles card's Show and Tile again bring them back by arming the chart for the
  // survey), and neither is lit there. Before the row the way back was the Survey tab, which changed nothing; now the
  // press that goes back and the press that CHANGES THE KIND (and with an area closed drops the punch, unasked) stood
  // side by side, alike. So the survey's own kind is outlined while it is not lit.
  const marked = (w) => ["sv_mode_bounded", "sv_mode_pattern", "pp_tab_search", "pp_tab_wpt"].filter((id) => w.D["#" + id].classList.contains("stands")).join(",");
  {
    const w = world({}), a = w.api, seen = [];
    const AREA = [{ lat: 43, lon: -70.7 }, { lat: 43, lon: -70.69 }, { lat: 43.005, lon: -70.69 }];
    const say = () => seen.push(lit(w) + "/" + marked(w));
    a.set("pat", { A: { lat: 43, lon: -70.7 }, B: { lat: 43.01, lon: -70.7 }, C: null });
    a.pathRender(); say();                                // the survey sections: Pattern lit, nothing outlined
    a.pathSelect("search"); say();                        // Search: Pattern outlined
    a.set("boundary", AREA); a.surveyKind("bounded"); say();   // Bounded lit: nothing outlined
    a.set("patClip", ["a punch"]);
    a.pathSelect("search"); say();                        // Search: Bounded outlined
    a.surveyWptToggle(); say();                           // Waypoints: Bounded still outlined
    a.surveyWptToggle(); say();                           // ... and back on Search
    a.surveyKind("bounded"); say();                       // THE OUTLINED KIND: only goes back
    const kept = a.patClip && a.patClip[0];
    a.pathSelect("search"); a.surveyKind("pattern"); say();   // THE OTHER ONE: a change of kind
    const dropped = a.patClip;
    // ... and the survey's own kind is what the SWITCH says, not what a closed area makes of it: Bounded with nothing
    // drawn, or with two corners dropped, is the outlined one all the same - read off the closed area, Pattern would be
    // outlined there and its press would change the kind (the review of these fixes)
    const u = world({}), b = u.api, open = [];
    b.surveyKind("bounded");                              // nothing drawn
    b.pathSelect("search"); open.push(lit(u) + "/" + marked(u));
    b.surveyWptToggle(); open.push(lit(u) + "/" + marked(u));
    b.surveyKind("bounded");                              // the outlined kind: back, and still a bounded survey
    b.set("boundary", [{ lat: 43, lon: -70.7 }, { lat: 43, lon: -70.69 }]);   // two corners dropped, not closed
    b.pathSelect("search"); open.push(lit(u) + "/" + marked(u));
    b.surveyWptToggle(); open.push(lit(u) + "/" + marked(u));                // ... and on Waypoints over those two corners
    check("1n. THE SURVEY'S OWN KIND IS OUTLINED WHILE SEARCH OR WAYPOINTS SHOWS: no kind is lit there and the survey's is "
          + "outlined, alone; lit, it is not outlined; a press on the outlined kind brings the survey back as it stands, "
          + "its punch kept, where a press on the other one changes the kind and drops the punch; and a bounded survey "
          + "with no area closed yet is outlined as Bounded all the same",
          () => seen.join(" ") === "sv_mode_pattern/ pp_tab_search/sv_mode_pattern sv_mode_bounded/ pp_tab_search/sv_mode_bounded "
                + "pp_tab_wpt/sv_mode_bounded pp_tab_search/sv_mode_bounded sv_mode_bounded/ sv_mode_pattern/"
                && kept === "a punch" && dropped === null
                && open.join(" ") === "pp_tab_search/sv_mode_bounded pp_tab_wpt/sv_mode_bounded pp_tab_search/sv_mode_bounded pp_tab_wpt/sv_mode_bounded"
                && b.bounded === true
                && /\n  #sv_kindrow \.pptab\.stands\{border-style:dashed;border-color:#39c0ff;color:#39c0ff;\}/.test(H),
          () => seen.join(" ") + " | punch kept " + JSON.stringify(kept) + ", then " + JSON.stringify(dropped) + " | no area closed: " + open.join(" "));
  }
  // 1o. The kind is set with no press on the row when a plan is loaded (the page's start, Take over, a vessel switch),
  // when a survey is brought back for an edit and when every survey is punched again. The row was written by the card's
  // own render alone. A plan load and Punch all never reach that, and an edit reaches it only when the chart is not
  // already armed for the pattern's clicks: a Bounded plan reloaded stood with Pattern lit and its Area row hidden
  // until some press. Every one of them writes the pattern's readout, so the row is written there too.
  {
    const w = world({}), a = w.api;
    const AREA = [{ lat: 43, lon: -70.7 }, { lat: 43, lon: -70.69 }, { lat: 43.005, lon: -70.69 }];
    const row = (x) => [lit(x), x.D["#boundPanel"].style.display, /The lines fill the area/.test(x.D["#sv_mode_hint"].textContent)].join("|");
    a.pathRender(); const before = row(w);
    a.set("boundary", AREA); a.set("bounded", true);      // as a load sets it: the variables, and nothing rendered
    const stale = row(w);
    a.renderSurveyKind(); const after = row(w);           // what the pattern's readout calls
    const wc = world({}, { role: "controls" }), c = wc.api;   // the controls window mirrors the chart's picture: it writes none
    c.set("boundary", AREA); c.set("bounded", true); c.renderSurveyKind();
    // The readout's call, DRIVEN: the page's own updatePatReadout, run with every name it reads a stand-in (whatever is
    // asked of it, it answers) but the ones set here, in the states a load, an edit or Punch all can leave. The row's
    // render is called once in each - with nothing drawn too, where a guard on the pattern would return. A test of the
    // source alone saw a return only where it began a line: six other spellings passed it, and so did a condition
    // opened two lines above the call (the review of these fixes). (That a plan LOAD ends in the readout, the kind set
    // first, is driven through the page's own loadMission in tests/plan_save.js 5b2.)
    const RO = grab("updatePatReadout");
    const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.unscopables ? undefined : any),
                                            apply: () => any, construct: () => any, set: () => true, has: () => true });
    const readout = (state) => {
      let calls = 0, threw = "";
      const own = Object.assign({ renderSurveyKind: () => { calls++; } }, state);
      const env = new Proxy(own, { has: () => true, set: (t, k, v) => { t[k] = v; return true; },
                                   get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : any) });
      // eslint-disable-next-line no-new-func
      try { new Function("env", "with(env){ " + RO + "\n updatePatReadout(); }")(env); } catch (e) { threw = " THREW " + String((e && e.message) || e); }
      return calls + threw;
    };
    const P = { lat: 43, lon: -70.7 }, SP = { spacing: 20, direction: 0, legLength: 100, width: 100, count: 5, wanted: 5, capped: false };
    const NONE = { pat: { A: null, B: null, C: null }, currentPattern: () => null, punchRefusal: () => null, editingSv: null,
                   mission: { surveys: [], waypoints: [] }, patSel: null, patClip: null, activeStruck: () => [], cardSurveyId: () => null,
                   committedPatternInfo: () => null, surveyBounded: false, boundary: [], boundaryClosed: false, boundaryActive: () => false };
    const STATES = {
      "nothing drawn": NONE,
      "A alone": { ...NONE, pat: { A: P, B: null, C: null } },
      "a pattern": { ...NONE, pat: { A: P, B: P, C: P }, currentPattern: () => SP },
      "bounded, nothing drawn": { ...NONE, surveyBounded: true },
      "bounded, two corners": { ...NONE, surveyBounded: true, boundary: [P, P] },
      "bounded, its area closed": { ...NONE, surveyBounded: true, boundary: [P, P, P], boundaryClosed: true, boundaryActive: () => true },
      "a punch refused": { ...NONE, pat: { A: P, B: P, C: P }, currentPattern: () => SP, punchRefusal: () => ({ short: "no turn", text: "no turn fits" }) },
      "a plan committed, the card empty": { ...NONE, committedPatternInfo: () => ({ spacing: 20, direction: 0, legLength: 100, width: 100, count: 5 }),
                                            mission: { surveys: [{ id: "s1", no: 1 }], waypoints: [P] } },
    };
    const driven = Object.entries(STATES).map(([k, s]) => readout(s) + " " + k);
    // ... and read from its source, for the states not driven: the call is a statement of the readout's own on a line
    // to itself (two spaces in), the line above it ends a statement, and the word "return" stands nowhere above it.
    const iCall = RO.indexOf('\n  if(typeof renderSurveyKind === "function") renderSurveyKind();');
    const above = iCall > 0 ? RO.slice(0, iCall) : "";
    const reached = iCall > 0 && /;(?:[ \t]*\/\/[^\r\n]*)?\r?$/.test(above) && !/\breturn\b/.test(above);
    check("1o. THE ROW FOLLOWS A KIND SET WITH NO PRESS ON IT: a plan loaded Bounded lights Bounded, shows the Area row and "
          + "says the lines fill the area as soon as the pattern's readout is written - and the page's own readout, driven, "
          + "calls the row's render once in every state: nothing drawn, a pattern begun or laid, bounded with no area, with "
          + "two corners and with its area closed, a punch refused, a plan committed; the controls window, which mirrors "
          + "the chart's picture, writes nothing",
          () => before === "sv_mode_pattern|none|false" && stale === before && after === "sv_mode_bounded||true"
                && row(wc) === "||false" && reached && driven.length === 8 && driven.every((d) => /^1 /.test(d))
                && /\n  renderSurveyKind\(\);\r?\n  renderAreaList\(\);\r?\n\}$/.test(grab("renderSurveyMode")),
          () => JSON.stringify({ before, stale, after, controls: row(wc), reached, driven }));
  }
  // 1p. Bounded pressed while the chart is armed for the pattern's three clicks, an area begun and not closed: the card
  // says to drop the area's corners, and the next click set the pattern's A. What Draw arms on Bounded with no area
  // closed is the area (pathDrawMode); the press now arms that.
  {
    const w = world({}), a = w.api;
    a.surveySetBounded(true);                             // no area: the chart armed for it
    a.set("boundary", [{ lat: 43, lon: -70.7 }, { lat: 43, lon: -70.69 }]);   // two corners dropped, not closed
    a.surveyKind("pattern");                              // Pattern: the area's drawing stops, its corners kept
    const off = a.mode;
    a.surveyKind("bounded"); const idle = a.mode;         // Bounded with corners kept and the chart not armed: not armed
    a.surveyKind("pattern"); a.pathDraw("survey");        // the card's Draw on Pattern: the three clicks
    const armed = a.mode;
    a.surveyKind("bounded");
    const now = a.mode, draw = w.D["#sv_draw"].textContent, says = w.D["#sv_mode_hint"].textContent;   // section 1's words
    a.surveyKind("pattern"); a.setMode("measure");        // the ruler is not this card's drawing: Bounded leaves it armed
    a.surveyKind("bounded");
    // ... and over an area already CLOSED the press takes nothing: Draw on a bounded survey with its area closed is the
    // pattern's three clicks, so the chart stays armed for those - armed for the area there, a click on open water
    // would do nothing (the area is closed) and A, B and C could not be dragged (the review of these fixes)
    const v = world({}), c = v.api;
    c.set("boundary", [{ lat: 43, lon: -70.7 }, { lat: 43, lon: -70.69 }, { lat: 43.005, lon: -70.69 }]);
    c.surveyKind("bounded");                              // an area closed, the survey bounded
    c.surveyKind("pattern"); c.pathDraw("survey");        // Pattern, and the card's Draw: the three clicks
    const armedC = c.mode;
    c.surveyKind("bounded");
    const closed = [armedC, c.mode, v.D["#sv_draw"].textContent, v.D["#r_draw"].textContent, c.pathDrawMode("survey")].join("|");
    check("1p. BOUNDED PRESSED WHILE THE CHART IS ARMED FOR THE PATTERN'S CLICKS, AN AREA BEGUN AND NOT CLOSED, ARMS THE AREA: "
          + "the next click is a corner of the area, as the card says, not the pattern's A - and with the chart not armed "
          + "the press arms nothing (corners are kept, so the card is not empty), nor does it take the chart from the ruler; "
          + "over an area already closed the chart stays armed for the pattern's A, B and C, which Draw arms there",
          () => off === "pan" && idle === "pan" && armed === "survey" && now === "bound" && draw === "Drawing area" && a.mode === "measure"
                && /^Draw the area below, or Import one \(GeoJSON, KML, CSV\): a chart click drops each corner, a click on the first closes it\./.test(says)
                && closed === "survey|survey|Drawing|DRAWING SURVEY PATTERN · ESC TO STOP|survey",
          () => JSON.stringify({ off, idle, armed, now, draw, says, ruler: a.mode, closed }));
  }
}

// ── 2. tab vs drawing ──────────────────────────────────────────────────────────────────────────────────────────────────
{
  // (each card shows a tab of its own: the Survey card Survey, the Path planning card the one kept for it - Go-To here)
  const w = world({ asv_path_card_tab_v1: "goto" }), a = w.api;
  a.pathRender();
  const start = [a.mode, tabOn(w), shown(w), w.D["#pp_draw"].textContent, w.D["#r_draw"].style.display];
  a.pathSelect("transit");                                   // nothing drawn on Transit: the chart is armed for it
  const armed = [a.mode, tabOn(w), shown(w), w.D["#pp_draw"].textContent, w.D["#pp_draw"].classList.contains("on"),
                 w.D["#r_draw"].textContent, w.D["#r_draw"].style.display, w.D["#bnd_draw"].classList.contains("on"),
                 w.D["#sv_draw"].textContent, w.D["#sv_draw"].classList.contains("on")];
  check("2. AN EMPTY TAB ARMS THE CHART FOR ITSELF, AS THE OLD CHIP'S FIRST CLICK DID: from panning on Survey, Transit "
        + "(nothing drawn) shows its body on its own card, lights THAT card's Draw ('Drawing') - the Survey card keeps "
        + "its tab and its Draw unlit - and the chart's pill says what a click will do",
        () => start.join("|") === "pan|survey,goto|survey,goto|Draw|none"
              && armed.join("|") === "transit|survey,transit|survey,transit|Drawing|true|DRAWING TRANSIT LINE · ESC TO STOP||false|Draw|false",
        () => JSON.stringify({ start, armed }));
  a.set("pat", { A: { lat: 43, lon: -70.7 }, B: null, C: null });
  a.pathSelect("survey");                                    // drawing Transit; Survey HAS a pattern: stop, do not draw
  const s1 = [a.mode, tabOn(w), shown(w), w.D["#pp_draw"].textContent, w.D["#r_draw"].style.display];
  a.pathSelect("search"); a.pathSelect("survey");            // from panning, a tab with something drawn stays panning
  const s2 = [a.mode, tabOn(w)];
  check("2b. A TAB WITH SOMETHING DRAWN DOES NOT ARM THE CHART - and choosing it stops another tab's drawing - so a click "
        + "to look at the chart is never a point added to a plan",
        () => s1.join("|") === "pan|survey,transit|survey,transit|Draw|none",
        () => JSON.stringify({ s1, s2 }));
  check("2c. ... (Search had nothing drawn, so choosing it armed the datum; Survey after it, with its pattern, panned)",
        () => s2.join("|") === "pan|survey,transit", () => JSON.stringify(s2));
  const w2 = world(), b = w2.api;
  b.pathSelect("wpt");
  const wp = [b.mode, tabOn(w2), w2.D["#sv_draw"].textContent];
  b.pathDraw("survey"); const wpOn = [b.mode, w2.D["#sv_draw"].textContent, w2.D["#r_draw"].textContent];
  b.pathDraw("survey"); const wpOff = [b.mode, w2.D["#sv_draw"].textContent];
  b.pathSelect("goto"); b.pathSelect("goto");                // the tab already showing: nothing changes
  const same = [b.mode, tabOn(w2)];
  b.set("pat", { A: { lat: 43, lon: -70.7 }, B: null, C: null });
  b.pathSelect("survey"); b.pathDraw("survey");              // drawing a survey that has a corner down...
  b.pathSelect("survey");                                    // ...and its own tab clicked again: still drawing
  same.push(b.mode, tabOn(w2));
  check("2d. WAYPOINTS NEVER ARMS ITSELF - a click there ADDS a waypoint - its button reads Edit, Edit arms it "
        + "('EDITING WAYPOINTS'), again disarms; and choosing the tab already showing changes nothing",
        () => wp.join("|") === "pan|transit,wpt|Edit" && wpOn.join("|") === "wpt|Editing|EDITING WAYPOINTS · ESC TO STOP"
              && wpOff.join("|") === "pan|Edit" && same.join("|") === "goto|goto,wpt|survey|survey,goto",
        () => JSON.stringify({ wp, wpOn, wpOff, same }));
}

// ── 2h-2j. TWO CARDS (the survey planning review of 2026-12-25, step 4; the operator: "Perhaps survey functionality
// should be separate card from other path planning. Go to, transit and passage belong together") ───────────────────────
{
  const w = world({ asv_path_card_tab_v1: "passage" }), a = w.api;
  a.set("pat", { A: { lat: 43, lon: -70.7 }, B: null, C: null });
  a.pathRender();
  const first = [shown(w), tabOn(w)];
  const drawn = () => [a.mode, a.tab, w.D["#sv_draw"].textContent, w.D["#sv_draw"].classList.contains("on"),
                       w.D["#pp_draw"].textContent, w.D["#pp_draw"].classList.contains("on")].join("|");
  a.pathDraw("survey"); const d1 = drawn();                  // the Survey card's Draw: its own tab
  a.pathDraw("path"); const d2 = drawn();                    // the other card's Draw while this one draws: it takes the chart
  a.pathDraw("path"); const d3 = drawn();                    // and again: back to panning
  a.pathDraw("survey"); a.pathDraw("survey"); const d4 = drawn();
  check("2h. EACH CARD HAS ITS OWN DRAW: the Survey card's arms the chart for the tab that card shows and only it lights; "
        + "the Path planning card's, pressed while the survey is drawn, takes the chart for ITS tab (the chart's tab with "
        + "it) and the Survey card's goes out; pressed again it pans; a card's Draw pressed twice arms and pans",
        () => first.join("|") === "survey,passage|survey,passage"
              && d1 === "survey|survey|Drawing|true|Draw|false" && d2 === "passage|passage|Draw|false|Drawing|true"
              && d3 === "pan|passage|Draw|false|Draw|false" && d4 === "pan|survey|Draw|false|Draw|false",
        () => JSON.stringify({ first, d1, d2, d3, d4 }));
  a.pathSelect("search");                                    // the Survey card to Search...
  const kept1 = [shown(w), w.log.ls.asv_survey_card_tab_v1, w.log.ls.asv_path_tab_v1];
  a.pathSelect("goto");                                      // ...then a tab of the OTHER card: Search stays up on its own
  const kept2 = [a.tab, shown(w), tabOn(w), a.pathCardTab("survey"), a.pathCardTab("path"), a.searchShown(),
                 w.log.ls.asv_survey_card_tab_v1, w.log.ls.asv_path_card_tab_v1];
  a.setMode("pan"); const kept3 = a.searchShown();
  a.pathSelect("survey"); const kept4 = [a.searchShown(), shown(w)];
  check("2i. A CARD KEEPS THE TAB LAST CHOSEN ON IT while the chart's tab is the other card's: Search stays up on the "
        + "Survey card after Go-To is chosen - and its preview with it, panning or not, until the card shows another tab - "
        + "and each card's tab is kept under its own key",
        () => kept1.join("|") === "search,passage|search|search"
              && kept2.join("|") === "goto|search,goto|search,goto|search|goto|true|search|goto"
              && kept3 === true && kept4.join("|") === "false|survey,goto",
        () => JSON.stringify({ kept1, kept2, kept3, kept4 }));
  const w2 = world(), b = w2.api;
  b.set("surveyFold", true); b.pathRender();
  const f1 = [w2.D["#surveyPanel"].classList.contains("ppfold"), w2.D["#pathPanel"].classList.contains("ppfold"),
              w2.D["#sv_fold"].textContent, w2.D["#pp_fold"].textContent];
  check("2j. EACH CARD FOLDS BY ITSELF: the Survey card folded to its tabs leaves the Path planning card open, each fold "
        + "button showing its own card's state - and the page binds each card's Draw and fold to that card",
        () => f1.join("|") === "true|false|\u25B8|\u25BE"
              && /\$\("#pp_draw"\)\.onclick = \(\) => pathDraw\("path"\);\n\$\("#sv_draw"\)\.onclick = \(\) => pathDraw\("survey"\);/.test(H)
              && /\$\("#sv_fold"\)\.onclick = \(\) => \{ surveyFold = !surveyFold; lsSet\(SURVEY_FOLD_KEY, surveyFold\); pathRender\(\); \};/.test(H),
        () => JSON.stringify(f1));
}

// ── 2e-2g. PATTERN OR BOUNDED (Andy, 2026-10-16: "For some surveys the boundary box is critical and should have a draw
// mode or an input mode for pre-drawn surveys. Otherwise, allow the unbounded survey pattern 3 point draw functionality";
// asked, he chose a Pattern / Bounded switch and importing a file). ─────────────────────────────────────────────────────
{
  const w = world(), a = w.api;
  a.set("tab", "transit"); a.pathRender();
  a.pathSelect("survey");                                    // a plan from scratch: PATTERN, nothing drawn - the three clicks
  const pat0 = [a.mode, a.bounded, w.D["#sv_mode_pattern"].classList.contains("on"), w.D["#sv_mode_bounded"].classList.contains("on"),
                w.D["#boundPanel"].style.display, w.D["#sv_mode_hint"].textContent];
  a.surveySetBounded(true);                                  // BOUNDED with no area: the chart armed to draw the AREA
  const b0 = [a.mode, a.bounded, w.D["#sv_mode_bounded"].classList.contains("on"), w.D["#boundPanel"].style.display,
              w.D["#sv_mode_hint"].textContent, w.D["#sv_draw"].textContent, w.log.saves];
  a.pathDraw("survey"); const bOff = a.mode; a.pathDraw("survey"); const bOn = a.mode;   // the card's Draw: off, then the area again
  check("2e. PATTERN IS THE PLAIN THREE-CLICK SURVEY: a Survey tab with nothing drawn arms the pattern's clicks, the switch "
        + "reads Pattern, the Area row is hidden and the tab says how to draw A, B and C; BOUNDED with no area arms the AREA "
        + "(the card's Draw too), shows the Area row, says Draw or Import, and is saved with the plan",
        () => pat0.slice(0, 5).join("|") === "survey|false|true|false|none" && /click A the start corner, B the opposite corner, C the line spacing/.test(pat0[5])
              && b0.slice(0, 4).join("|") === "bound|true|true|" && /Draw the area below, or Import one \(GeoJSON, KML, CSV\)/.test(b0[4])
              && b0[5] === "Drawing area" && b0[6] === 1 && bOff === "pan" && bOn === "bound",
        () => JSON.stringify({ pat0, b0, bOff, bOn }));
  const AREA = [{ lat: 43, lon: -70.7 }, { lat: 43, lon: -70.69 }, { lat: 43.005, lon: -70.69 }];
  a.set("boundary", AREA); a.set("patClip", ["a punch"]); a.setMode("pan"); a.pathRender();
  const bDraw = a.pathDrawMode("survey"), bHint = w.D["#sv_mode_hint"].textContent, bActive = a.boundaryActive();
  a.setMode("bound");                                        // drawing the area when Pattern is chosen: it stops
  a.surveySetBounded(false);
  const p1 = [a.mode, a.bounded, a.boundaryActive(), a.patClip, w.D["#boundPanel"].style.display, a.pathDrawMode("survey"), w.log.saves];
  a.set("patClip", ["a punch"]);
  a.surveySetBounded(true);                                  // back to Bounded with the area closed: the area's lines
  const b1 = [a.mode, a.boundaryActive(), a.patClip, w.log.seeds];
  check("2f. WITH AN AREA CLOSED, Bounded fills it - the card's Draw moves A, B and C ('survey') and says so; PATTERN then "
        + "stops the area being drawn, hides the Area row and no longer applies it (the punch, cut to it, thrown away) - the "
        + "area KEPT; Bounded again applies it, seeds the pattern from it if there is none, and throws the punch away",
        () => bDraw === "survey" && /The lines fill the area/.test(bHint) && bActive === true
              && p1.join("|") === "pan|false|false||none|survey|2" && b1.join("|") === "pan|true||1",
        () => JSON.stringify({ bDraw, bHint, bActive, p1, b1 }));
  const w2 = world(), c = w2.api;
  c.set("patClip", ["kept"]); c.surveySetBounded(true);     // no area: the lines are the same either way - the punch stands
  const keep = [c.patClip && c.patClip[0], c.mode];
  c.surveySetBounded(true); const again = w2.log.saves;      // the same choice again: nothing changes, nothing saved twice
  c.set("tab", "transit"); c.setMode("pan"); c.pathSelect("survey");   // Bounded, nothing drawn: choosing the tab arms the area
  const arm = c.mode;
  // EMPTY ON BOUNDED IS "NO AREA", NOT "NO PATTERN": a pattern drawn on Pattern and no area yet - the tab still arms the
  // area; an area and no pattern - the tab has something drawn, and stays panning
  c.set("pat", { A: { lat: 43, lon: -70.7 }, B: null, C: null });
  c.set("tab", "transit"); c.setMode("pan"); c.pathSelect("survey");
  const armPat = c.mode;
  const w3 = world(), d = w3.api;
  d.set("boundary", [{ lat: 43, lon: -70.7 }, { lat: 43, lon: -70.69 }, { lat: 43.005, lon: -70.69 }]); d.surveySetBounded(true);
  d.set("tab", "transit"); d.setMode("pan"); d.pathSelect("survey");
  const panArea = d.mode;
  check("2g. a switch that does not change the lines (no area closed) keeps the punch; choosing the same mode again saves "
        + "nothing; on Bounded the Survey tab is EMPTY when it has no AREA - choosing it arms the area, with a pattern drawn "
        + "or not - and not empty with an area and no pattern (it stays panning)",
        () => keep.join("|") === "kept|bound" && again === 1 && arm === "bound" && armPat === "bound" && panArea === "pan",
        () => JSON.stringify({ keep, again, arm, armPat, panArea }));
}

// ── 3. a drawing mode brings its tab ───────────────────────────────────────────────────────────────────────────────────
{
  const w = world(), a = w.api;
  a.set("tab", "transit"); a.pathRender();
  a.setMode("survey");                                      // what the survey table's ✎ does (if(mode !== "survey") setMode("survey"))
  const ed = [a.mode, a.tab, shown(w), w.log.ls.asv_path_tab_v1];
  a.setMode("bound");                                       // the Area row's Draw
  const area = [a.mode, a.tab, w.D["#sv_draw"].textContent, w.D["#bnd_draw"].classList.contains("on"), w.D["#bnd_draw"].textContent,
                w.D["#r_draw"].textContent];
  check("3. A DRAWING MODE BRINGS ITS TAB: the survey table's ✎ arms \"survey\" with the card on Transit - the card "
        + "follows to Survey (and remembers it); the Area row's Draw is the Survey tab's (\"Drawing area\")",
        () => ed.join("|") === "survey|survey|survey,transit|survey"
              && area.join("|") === "bound|survey|Drawing area|true|Drawing|DRAWING SURVEY AREA · ESC TO STOP",
        () => JSON.stringify({ ed, area }));
  a.pathDraw("survey");
  const off = [a.mode, w.D["#sv_draw"].textContent, w.D["#bnd_draw"].classList.contains("on")];
  a.setMode("measure");                                     // the ruler is not the card's: the card keeps its tab, unlit
  const meas = [a.mode, a.tab, w.D["#sv_draw"].textContent, w.D["#r_draw"].style.display];
  check("3b. Draw while drawing the area puts the chart back to panning; the ruler is not a drawing of the card's",
        () => off.join("|") === "pan|Draw|false" && meas.join("|") === "measure|survey|Draw|none",
        () => JSON.stringify({ off, meas }));
}

// ── 4. Esc, and the chart's pill ───────────────────────────────────────────────────────────────────────────────────────
{
  const w = world(), a = w.api;
  a.pathSelect("goto");
  const was = a.mode, r1 = a.pathEscape(), after = [a.mode, w.D["#r_draw"].style.display], r2 = a.pathEscape();
  a.setMode("measure"); const r3 = a.pathEscape();
  const ESC = H.slice(H.indexOf('if(e.key !== "Escape") return;'), H.indexOf("// --- the Path planning card ---"));
  check("4. ESC STOPS DRAWING: drawing the Go-To point, Esc pans (and hides the pill); panning, it does nothing; the "
        + "ruler is left to its own Esc - and the page's Esc handler asks pathEscape after its own clauses",
        () => was === "goto" && r1 === true && after.join("|") === "pan|none" && r2 === false && r3 === false && a.mode === "measure"
              && /if\(mode === "measure"\) setMode\("pan"\);\s*\n\s*else pathEscape\(\);/.test(ESC),
        () => JSON.stringify({ was, r1, after, r2, r3 }));
  const css = H.slice(0, H.indexOf("</style>"));
  check("4b. THE PILL IS THE CHART'S OWN - outside the readout strip the card covers on a single window - and is hidden "
        + "in the controls window, which has no chart to click",
        () => /<div class="drawtag" id="r_draw"/.test(H) && H.indexOf('id="r_draw"') < H.indexOf('<div class="readout">')
              && /\.drawtag\{position:absolute;top:88px;left:50%/.test(css) && /body\.ui-controls #r_draw/.test(H),
        "on top of the chart, centered, click-through");
}

// ── 5. the Go-To point ─────────────────────────────────────────────────────────────────────────────────────────────────
{
  const w = world(), a = w.api;
  a.setGotoTarget({ lat: 43.09, lon: -70.72 });
  const set = [a.target && a.target.lat, w.D["#gt_lat"].value, w.D["#gt_lon"].value, w.D["#gt_range"].textContent, w.D["#gt_go"].disabled,
               /^ARM to Go/.test(w.D["#gt_hint"].textContent)];
  a.set("armed", true); a.pathReadings();
  const armedGo = [w.D["#gt_go"].disabled, w.D["#gt_hint"].textContent.slice(0, 20)];
  w.D["#gt_lat"].value = "95"; w.D["#gt_lon"].value = "-70.7"; a.gotoFromInputs();
  const bad = [a.target, w.D["#gt_go"].disabled];
  w.D["#gt_lat"].value = "43.05"; a.gotoFromInputs();
  const typed = a.target;
  check("5. THE POINT IS SET, NOT COMMANDED: setGotoTarget writes the fields and the range; Go stays off until ARM (and "
        + "says so); a typed latitude of 95 is no point (Go off again); both fields valid make one",
        () => set[0] === 43.09 && set[1] === "43.090000" && set[2] === "-70.720000" && set[3] === "045° · 2.00 km" && set[4] === true && set[5]
              && armedGo[0] === false && /^Go plans the route/.test(armedGo[1])
              && bad[0] === null && bad[1] === true && typed && typed.lat === 43.05 && typed.lon === -70.7,
        () => JSON.stringify({ set, armedGo, bad, typed }));
  const CLICK = (H.match(/\} else if\(mode === "goto"\)\{[\s\S]*?\} else if\(mode === "measure"\)/) || [""])[0];
  check("5b. ... and a CHART CLICK in the Go-To mode only calls setGotoTarget - no doGoTo, no request - the command is "
        + "the card's Go (and the chart menu's own row, as before)",
        () => /setGotoTarget\(ll\);/.test(CLICK) && !/doGoTo|routeCmd|postJSON|fetch\(/.test(CLICK) && /cmRow\("#cmGoto",\s*ll => \{/.test(H),
        () => CLICK.replace(/\s+/g, " ").slice(0, 160));
  // 5f (2026-10-14, Andy: "When a GOTO is clicked on chart, fill in the latitude/longitude entries in the Path Planning
  // Card"): the menu's Go-To row, run as the page has it, with setGotoTarget and its command stubbed - goToOrPassage since
  // 2026-10-14 (a long Go-To is a passage: tests/passage_tab.js)
  const ROW = (H.match(/cmRow\("#cmGoto",\s*(ll => \{[^\n]*\})\);/) || [])[1];
  const calls = [];
  const failed = Promise.reject(new Error("refused"));
  failed.catch(() => {});
  // eslint-disable-next-line no-new-func
  const row = ROW && new Function("setGotoTarget", "goToOrPassage", "return " + ROW + ";")(
    (ll) => calls.push("set " + ll.lat + "," + ll.lon), (ll) => { calls.push("go " + ll.lat + "," + ll.lon); return failed; });
  const ret = row ? row({ lat: 43.1, lon: -70.6 }) : null;
  check("5f. THE MENU'S GO-TO FILLS THE CARD'S POINT: the row sets the Go-To point - the fields, the range, Go - at the "
        + "clicked position BEFORE it commands the Go-To there, and returns the command's promise so a refusal is still said",
        () => calls.join(";") === "set 43.1,-70.6;go 43.1,-70.6" && ret === failed,
        () => JSON.stringify({ row: ROW ? ROW.slice(0, 80) : "not found", calls, returned: ret === failed }));
  const GO = H.slice(H.indexOf('$("#gt_go").onclick'), H.indexOf("document.querySelectorAll(\"#pp_rules input"));
  check("5c. GO is refused unARMED in words, stops the drawing, then commands exactly as the menu's Go-To does "
        + "(goToOrPassage: doGoTo, or a passage past RTH_MAX_M)",
        () => /if\(!canCommand\(\)\)\{ flashNote\("Go-To: ARM first\."\); return; \}/.test(GO)
              && GO.indexOf("pathStopDrawing();") > 0 && GO.indexOf("pathStopDrawing();") < GO.indexOf("goToOrPassage(")
              && /goToOrPassage\(\{lat: gotoTarget\.lat, lon: gotoTarget\.lon\}\)\.catch\(/.test(GO),
        () => GO.replace(/\s+/g, " ").slice(0, 200));
}

{
  // the marker: drawn while the Go-To tab shows (drawing or panning) or the chart is placing it, and nowhere else
  const draws = (mode, tab, target) => {
    const ops = [];
    const ctx = { save() {}, restore() {}, beginPath() {}, stroke() {}, moveTo() {}, lineTo() {},
                  arc: (x, y) => ops.push("arc " + x + "," + y), fillText: (t) => ops.push("text " + t) };
    // eslint-disable-next-line no-new-func
    // (the marker follows the tab the PATH PLANNING CARD shows - `tab` here - not the chart's own tab, which may be the
    // Survey card's: `pathTab` is handed in as "survey" so a marker keyed on it again is not drawn, and the check says so)
    const f = new Function("ctx", "mode", "pathTab", "pathCardTab", "gotoTarget", grab("drawGotoTarget") + "\nreturn drawGotoTarget;")(
      ctx, mode, "survey", (card) => (card === "path" ? tab : "survey"), target);
    f((lat, lon) => ({ x: Math.round(lon * 10), y: Math.round(lat * 10) }));
    return ops.join(";");
  };
  const T = { lat: 43, lon: -70 };
  const r = { panTab: draws("pan", "goto", T), placing: draws("goto", "survey", T), other: draws("pan", "transit", T), none: draws("goto", "goto", null) };
  check("5d. THE POINT IS ON THE CHART while its tab shows - panning included - or while the chart is placing it; not "
        + "under another tab, and nothing without a point",
        () => r.panTab === "arc -700,430;text GO-TO" && r.placing === r.panTab && r.other === "" && r.none === "",
        () => JSON.stringify(r));
  check("5e. ... drawn by render, after the passage layers (whose order passage_plan / passage_sail pin)",
        () => /drawPassage\(toScreen\);\s*\n\s*drawSail\(toScreen\);\s*\n\s*drawGotoTarget\(toScreen\);/.test(H));
}
// 5g (the review of 2026-11-29): THE HINT SAYS WHERE THE GO-TO LEAVES HER. It said "holds her at the point" under End of
// plan RTH - the default - which sends her home from it (a Go-To is a chainable run: ops manual 11.5); the Go button's
// tip said "hold there" and the Transit's Follow "station-keep at the end", with no word of the return.
{
  const w = world(), a = w.api, hint = () => w.D["#gt_hint"].textContent;
  a.setGotoTarget({ lat: 43.09, lon: -70.72 });
  const home = { lat: 43.07, lon: -70.71 }, said = {};
  a.set("S", { completion: "rth", home }); a.pathReadings(); said.rthUnarmed = hint();
  a.set("armed", true); a.pathReadings(); said.rth = hint();
  a.set("S", { completion: "loiter", home }); a.pathReadings(); said.loiter = hint();
  a.set("S", { completion: "rth", home: null }); a.pathReadings(); said.noHome = hint();
  a.set("S", null); a.pathReadings(); said.noFrame = hint();
  const goTip = (H.match(/id="gt_go"[^>]*title="([^"]*)"/) || [])[1] || "", trTip = (H.match(/id="tr_follow"[^>]*title="([^"]*)"/) || [])[1] || "";
  check("5g. the Go-To hint says where the run leaves her: under End of plan RTH with a home, the point and then home; "
        + "under Loiter, or with no home to go to, or before any frame, held at the point; the Go and Follow tips name both",
        () => said.rth === "Go plans the route round the chart's keep-outs and takes her to the point, then End of plan RTH sends her home from it."
              && /^ARM to Go \(and no E-STOP\)\. .*End of plan RTH sends her home from it\.$/.test(said.rthUnarmed)
              && said.loiter === "Go plans the route round the chart's keep-outs and holds her at the point."
              && said.noHome === said.loiter && said.noFrame === said.loiter
              && /holds there/.test(goTip) && /End of plan RTH \(the default\), is sent home from it/.test(goTip)
              && /station-keeps at its end/.test(trTip) && /End of plan RTH \(the default\), is sent home from it/.test(trTip),
        () => JSON.stringify(said) + " | " + goTip + " | " + trTip);
}

// ── 6. the readings ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const w = world(), a = w.api;
  a.set("transit", [{ lat: 43, lon: -70.7 }, { lat: 43.0180, lon: -70.7 }]);       // ~2,004 m north
  a.set("mission", { waypoints: [{ lat: 43, lon: -70.7 }, { lat: 43.009, lon: -70.7 }, { lat: 43.009, lon: -70.69 }], lines: [1, 2] });
  a.pathReadings();
  const r = { tl: w.D["#tr_len"].textContent, tt: w.D["#tr_time"].textContent, n: w.D["#wp_n"].textContent, lines: w.D["#wp_lines"].textContent,
              plan: w.D["#pp_plan .ppsum"].textContent, rules: w.D["#pp_rules .pprsum"].textContent };
  a.set("mission", { waypoints: [], lines: [] }); a.pathReadings();
  const empty = w.D["#pp_plan .ppsum"].textContent;
  check("6. THE READINGS: the transit line's length and its time at the TRANSIT speed (2.00 km at 6 kn, 11 min); the "
        + "plan at the foot of every tab (3 waypoints, its length; 'plan: empty' with none); Route rules in one line, each "
        + "value by its name - and no speed: the transit, no-wake and harbor speeds are the Engineering card's",
        () => r.tl === "2.00 km" && r.tt === "11 min at 6 kn" && r.n === "3" && r.lines === "2"
              && r.plan === "plan: 3 wpts · 1.82 km" && empty === "plan: empty"
              && r.rules === "min 2 m · buffer 5 m · water auto",
        () => JSON.stringify({ r, empty }));
  const fol0 = w.D["#pp_follow .pprsum"].textContent;
  w.D["#c_arrival"].value = "5"; w.D["#c_completion"].selectedIndex = 2; a.pathReadings();
  const fol1 = w.D["#pp_follow .pprsum"].textContent;
  a.pathRender(); const open = w.D["#pp_follow"].classList.contains("fold");
  a.set("followFold", true); a.pathRender(); const folded = w.D["#pp_follow"].classList.contains("fold");
  const rulesWith = w.D["#pp_rules"].classList.contains("fold");
  check("6b. WAYPOINTS AND END OF PLAN IN ONE LINE TOO - the arrival, the approach and the end of plan as the selector "
        + "names it - following an edit; and it folds on its own, Route rules left open",
        () => fol0 === "arrive 2 m · approach 1 m · RTH" && fol1 === "arrive 5 m · approach 1 m · Loiter"
              && open === false && folded === true && rulesWith === false,
        () => JSON.stringify({ fol0, fol1, open, folded, rulesWith }));
  // 6c (2026-11-21): the sandbox above declares the folds itself, so their START is judged in the page's own declaration
  const folds = (H.match(/^let pathFold = .*\n^let pathFollowFold = .*$/m) || [""])[0];
  check("6c. BOTH SECTIONS START FOLDED, each a line naming its values - Route rules and Waypoints and end of plan open "
        + "were 15 rows under every tab (the Survey tab 2.7 screens tall) - and a fold the operator set is kept (each read "
        + "from its own key); the summary sits on its own line under the title, shown while folded",
        () => /pathRulesFold = lsBool\(PATH_RULES_KEY, true\)/.test(folds) && /pathFollowFold = lsBool\(PATH_FOLLOW_KEY, true\)/.test(folds)
              && /pathFold = lsBool\(PATH_FOLD_KEY, false\)/.test(folds)
              && /\.pprules \.pprsum\{flex-basis:100%;/.test(H) && /\.pprules:not\(\.fold\) \.pprsum\{display:none;\}/.test(H),
        () => folds.replace(/\s+/g, " "));
}

// ── 7. what ends the drawing, and the search preview ───────────────────────────────────────────────────────────────────
{
  const w = world(), a = w.api;
  a.pathSelect("search"); a.pathEscape();                   // panning on the Search tab
  const pan = [a.mode, a.searchShown()];
  a.pathSelect("wpt");                                      // the Survey card on another of its tabs
  const other = a.searchShown();
  check("7. THE SEARCH PREVIEW FOLLOWS ITS TAB, drawing or not (it was drawn in search MODE only, and the card now shows "
        + "the tab while panning) - gone once its card shows another tab - and the page's draw and route both ask searchShown",
        () => pan.join("|") === "pan|true" && other === false
              && /if\(!searchShown\(\) \|\| !search\.datum\) return;/.test(H) && /if\(!search\.datum \|\| !searchShown\(\) \|\| !nogo\.ready\) return;/.test(H),
        () => JSON.stringify({ pan, other }));
  check("7b. ADD TO PLAN, SAIL PASSAGE AND FOLLOW END THE DRAWING: a committed pattern (it resets) or search (its datum "
        + "clears) stops drawing, a refused one does not; Sail stops it on the press; Follow's doTransit already pans",
        () => /\$\("#sp_add"\)\.onclick = async \(\)=>\{ await commitPattern\(\); if\(!pat\.A\) pathStopDrawing\(\); \};/.test(H)
              && /\$\("#sr_add"\)\.onclick = \(\)=>\{ commitSearch\(\); if\(!search\.datum\) pathStopDrawing\(\); \};/.test(H)
              && /\$\("#tr_sail"\)\.addEventListener\("click", \(\) => pathStopDrawing\(\)\);/.test(H)
              && /\$\("#tr_sail"\)\.onclick = \(\) => sailPassage\(\);/.test(H)
              && /setMode\("pan"\); render\(\);\n\}/.test(grab("doTransit")),
        "four ways out of drawing, beside Esc and Draw");
}

// ── 8. the first render ────────────────────────────────────────────────────────────────────────────────────────────────
check("8. THE FIRST RENDER RUNS AFTER EVERY NAME IT READS IS DECLARED - S (canCommand) is declared far below the card's "
      + "bindings, so the bindings render nothing and the boot line renders it - and the state frames keep it current",
      () => /if\(UIROLE === "main"\)\{ setFollow\(\); pathRender\(\); render\(\);/.test(H)
            && H.indexOf("let S = {};") < H.indexOf("if(UIROLE === \"main\"){ setFollow(); pathRender(); render();")
            && !/\npathRender\(\);/.test(H.slice(H.indexOf("// --- the Path planning card ---"), H.indexOf("let S = {};")))
            && /pathReadings\(\);\s+\/\/ the Path planning card: Go-To range and gate/.test(grab("applyCmdState")),
      "a const read before its declaration is a ReferenceError at load, not an undefined");

// ── 9. the end of plan picked is kept until the console has it ─────────────────────────────────────────────────────────
// Driven: the page's own syncCompletionSel (called on every state frame) and the selector's own onchange, with the
// clock, the focus and the save stubbed. The console's frames carry s.completion; until the debounced save lands they
// carry the OLD one.
{
  const at = H.indexOf('$("#c_completion").onchange = ()=>{');
  if (at < 0) throw new Error("test setup: the end of plan's onchange not found (renamed?)");
  let k = H.indexOf("{", at), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  const ONCHANGE = H.slice(at, k + 2);
  const make = () => {
    const env = { t: 0, saves: 0, focus: null, el: { value: "rth" } };
    // eslint-disable-next-line no-new-func
    const api = new Function("env", `"use strict";
      const Date = { now: () => env.t };
      const $ = (s) => (s === "#c_completion" ? env.el : null);
      const document = { get activeElement(){ return env.focus; } };
      const saveMission = () => { env.saves++; }, flashNote = () => {}, updateMissionCard = () => {}, renderLineTable = () => {};
      let mission = { completion: "rth" };
      ${decl("^const COMPLETION_ECHO_MS = .*$")}
      ${decl("^let completionAsked = .*$")}
      ${grab("syncCompletionSel")}
      ${ONCHANGE}
      return { sync: syncCompletionSel, get mission(){ return mission; } };`)(env);
    return { env, api };
  };
  const pick = (w, v, t) => { w.env.t = t; w.env.el.value = v; w.env.el.onchange(); };
  const frame = (w, v, t) => { w.env.t = t; w.api.sync({ completion: v }); return w.env.el.value + "/" + w.api.mission.completion; };
  // a: picked Loiter; the console still says RTH for two frames, then Loiter; later another writer makes it Complete
  const a = make();
  pick(a, "loiter", 1000);
  const aRun = [frame(a, "rth", 1250), frame(a, "rth", 1500), frame(a, "loiter", 1750), frame(a, "complete", 2000)];
  // b: picked Loiter; the save never lands (refused) - the console's RTH is put back once the wait is over, not before
  const b = make();
  pick(b, "loiter", 1000);
  const bRun = [frame(b, "rth", 1000 + 4900), frame(b, "rth", 1000 + 5100)];
  // c: nothing picked: the selector follows the console at once; and not while the operator has it open
  const c = make();
  const cRun = [frame(c, "complete", 100)];
  c.env.focus = c.env.el; cRun.push(frame(c, "repeat", 200));
  check("9. AN END OF PLAN PICKED IS KEPT UNTIL THE CONSOLE HAS IT: Loiter picked, the frames still carrying RTH leave it "
        + "Loiter (selector and plan), the frame carrying Loiter ends the wait, and a later change elsewhere is followed; "
        + "a pick the console never reports gives way to the console's value after COMPLETION_ECHO_MS; with no pick the "
        + "selector follows at once, and never while the operator has it open",
        () => a.env.saves === 1 && aRun.join(" ") === "loiter/loiter loiter/loiter loiter/loiter complete/complete"
              && bRun.join(" ") === "loiter/loiter rth/rth" && cRun.join(" ") === "complete/complete complete/complete"
              && /^const COMPLETION_ECHO_MS = 5000;/m.test(H) && /syncCompletionSel\(s\);/.test(H),
        () => JSON.stringify({ aRun, bRun, cRun, saves: a.env.saves }));
}

// ── 10. EVERY TAB'S OWN BUTTONS ACROSS THE CARD (2026-11-21, Andy: "Review the path planning panel and try to make it
// more clear and user friendly"). `.ctl` is the map's 40 px square; a button standing in a tab's body with no rule of
// its own took it, so PUNCH OUT folded onto two lines and ADD TO PLAN onto three (measured in the lab: 40 x 34 px, Reset
// below them 203 px), and Go and Search's Add to plan with them - the Passage tab alone had the full-width rule. The
// markup is scanned for the buttons that stand DIRECTLY in each tab's body (comments, styles and scripts set aside), so
// a button a later tab adds is covered or this goes red; and the fields sized to what they hold.
{
  const page = H.replace(/<!--[\s\S]*?-->/g, "").replace(/<style\b[\s\S]*?<\/style>/g, "").replace(/<script\b[\s\S]*?<\/script>/g, "");
  const VOID = new Set(["input", "br", "img", "hr", "meta", "link", "col", "source"]);
  const direct = {};
  const re = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g;
  let m, open = null, depth = 0;
  while ((m = re.exec(page))) {
    const close = m[0][1] === "/", tag = m[1].toLowerCase(), attrs = m[2];
    if (!open) {
      const pb = !close && tag === "div" && /class="ppbody"/.test(attrs) && /id="([^"]+)"/.exec(attrs);
      if (pb) { open = pb[1]; depth = 1; direct[open] = []; }
      continue;
    }
    if (close) { if (--depth === 0) open = null; continue; }
    if (tag === "button" && depth === 1) direct[open].push({ id: (/id="([^"]+)"/.exec(attrs) || [])[1], ctl: /class="[^"]*\bctl\b/.test(attrs) });
    if (!VOID.has(tag) && !/\/\s*$/.test(attrs)) depth++;
  }
  const all = Object.values(direct).flat(), ids = all.map((b) => b.id);
  const WANT = ["sp_punch", "sp_add", "sr_add", "sr_reset", "tr_follow", "tr_plan", "tr_sail", "tr_read", "gt_go", "gt_clr"];
  check("10. EVERY TAB'S OWN BUTTONS RUN ACROSS THE CARD: every button standing in a tab's body is a .ctl, and ONE rule "
        + "gives each the card's width (not the map's 40 px square) - not a rule per tab, which left Survey, Search and "
        + "Go-To folding PUNCH OUT, ADD TO PLAN and GO; Pattern | Bounded side by side; the number fields 64 px, a typed "
        + "latitude/longitude 120 px on both tabs, Search's pattern by name",
        () => Object.keys(direct).length === 6 && WANT.every((id) => ids.includes(id)) && all.every((b) => b.ctl)
              && /^\s*\.ctl\{width:40px;/m.test(H)
              && /^\s*\.ppbody > button\.ctl\{width:auto;align-self:stretch;\}/m.test(H)
              && !/#\w+Panel > button\.ctl\{/.test(H)
              && /#sv_kindrow\{flex-wrap:nowrap;align-items:center;\}/.test(H) && /#sv_kindrow \.pptab\{flex:1 1 0;\}/.test(H)
              && /#pathPanel \.prow > input\[type=number\]\{width:64px;\}/.test(H)
              && /#pathPanel \.prow > #gt_lat,#pathPanel \.prow > #gt_lon,#pathPanel \.prow > #ps_lat,#pathPanel \.prow > #ps_lon\{width:120px;\}/.test(H)
              && /#sr_type\{width:118px;\}/.test(H),
        () => Object.entries(direct).map(([k, v]) => k + ":" + v.map((b) => b.id + (b.ctl ? "" : "(NOT .ctl)")).join(",")).join(" "));
}

// ── 11. THE READOUTS IN ONE STRIP PER TAB (2026-11-21, the card review's item 3). A tab's computed values - the lines,
// their length and width; a route's points, length and time - were label / value rows like the settings around them, so
// what the drawing WORKS OUT TO read as more things to set. Each tab now has ONE .ppread strip, a caption over each value;
// the ids and their writers are unchanged (the controls window relays by id, and 6 above reads them). The markup is
// scanned: which readouts stand in which tab's strip, in order, and none left outside one. And Search's readout is the
// route's waypoint count, captioned Route - it said "Legs" a row under the Legs SETTING.
{
  const page = H.replace(/<!--[\s\S]*?-->/g, "").replace(/<style\b[\s\S]*?<\/style>/g, "").replace(/<script\b[\s\S]*?<\/script>/g, "");
  const VOID = new Set(["input", "br", "img", "hr", "meta", "link", "col", "source"]);
  const strips = {}, outside = [];
  const READ = ["sp_count", "sp_len", "sp_width", "sr_count", "sr_len", "tr_count", "tr_len", "tr_time", "ps_count", "ps_len",
                "ps_time", "gt_range", "gt_time", "wp_n", "wp_lines", "wp_len"];
  const re = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g;
  let m, body = null, inRead = 0, depth = 0;
  while ((m = re.exec(page))) {
    const close = m[0][1] === "/", tag = m[1].toLowerCase(), attrs = m[2];
    if (!body) {
      const pb = !close && tag === "div" && /class="ppbody"/.test(attrs) && /id="([^"]+)"/.exec(attrs);
      if (pb) { body = pb[1]; depth = 1; inRead = 0; }
      continue;
    }
    if (close) { if (inRead && depth === inRead) inRead = 0; if (--depth === 0) body = null; continue; }
    const id = (/\bid="([^"]+)"/.exec(attrs) || [])[1];
    if (tag === "div" && /class="ppread"/.test(attrs)) { (strips[body] = strips[body] || []).push([]); inRead = depth + 1; }
    else if (id && READ.includes(id)) { if (inRead) strips[body][strips[body].length - 1].push(id); else outside.push(body + ":" + id); }
    if (!VOID.has(tag) && !/\/\s*$/.test(attrs)) depth++;
  }
  const got = Object.fromEntries(Object.entries(strips).map(([k, v]) => [k, v.map((s) => s.join(","))]));
  const WANT = { linePanel: ["sp_count,sp_len,sp_width"], searchPanel: ["sr_count,sr_len"], wptPanel: ["wp_n,wp_lines,wp_len"],
                 transitPanel: ["tr_count,tr_len,tr_time"], passagePanel: ["ps_count,ps_len,ps_time"], gotoPanel: ["gt_range,gt_time"] };
  const SR = page.slice(page.indexOf('id="searchPanel"'), page.indexOf('id="transitPanel"'));
  check("11. THE READOUTS IN ONE STRIP PER TAB: each of the six tabs has exactly one .ppread holding its computed values in "
        + "order (Survey: lines, line length, width) and no readout stands outside one; the strip a caption over each value "
        + "(a column per cell, wrapping when a value is long); Search's readout captioned Route, 'Legs' left to the setting",
        () => JSON.stringify(got) === JSON.stringify(WANT) && outside.length === 0
              && READ.every((id) => page.split('id="' + id + '"').length === 2)
              && /<label>Route<\/label><span class="phint" id="sr_count"/.test(SR) && SR.split("<label>Legs</label>").length === 2
              && /\.ppread \.prow\{flex:1 1 auto;min-width:54px;flex-direction:column;/.test(H) && /\.ppread\{display:flex;flex-wrap:wrap;/.test(H),
        () => JSON.stringify({ got, outside }));
}

// ── 12. A GRAY NOTE ONLY WHEN IT ADDS SOMETHING (2026-11-21, the card review's item 4). The Survey tab carried a note
// under nearly every control, several only repeating it: "lead: none" under two zeros, "turns: arc" under Arc, the area
// row's "Press Draw, then click..." under the Survey switch's own note saying how. A note with nothing to add is now
// written EMPTY and an empty one takes no room; what a note adds - a lead's run in meters, an eased turn's spiral or
// that this hull cannot ease, in amber - it still says. The lead and turn-shape writers run here on stubs.
{
  const mk = () => ({ textContent: "stale", style: { color: "" } });
  const D = { "#sp_lead_note": mk(), "#sp_ease_note": mk() };
  const w = { lin: 0, lout: 0, mission: { lead_mode: "m", turn_ease: "arc", approach_radius_m: 2 },
              V: { STEERING_SETTLE_S: 0, VESSEL: { name: "Test hull" } }, easeOffered };
  const api = new Function("w", "D", [
    "const $ = (s) => D[s] || null, mission = w.mission, V = w.V, easeOffered = w.easeOffered;",
    "const leadInM = () => w.lin, leadOutM = () => w.lout, fmtDist = (m) => m.toFixed(0) + ' m';",
    "const spdTxt = (k) => k + ' kn', roleSpeed = () => '7', roleSpeedMS = () => 3.6, easeLsM = () => (w.ls != null ? w.ls : 9);",
    grab("updateLeadNote"), grab("updateEaseNote"), grab("easeRemedy"),
    "return { updateLeadNote, updateEaseNote };"].join("\n"))(w, D);
  api.updateLeadNote(); api.updateEaseNote();
  const none = [D["#sp_lead_note"].textContent, D["#sp_ease_note"].textContent];
  w.lin = 20; w.lout = 10; w.mission.turn_ease = "eased";
  api.updateLeadNote(); api.updateEaseNote();
  const some = [D["#sp_lead_note"].textContent, D["#sp_ease_note"].textContent, D["#sp_ease_note"].style.color];
  w.V.STEERING_SETTLE_S = 2.5; api.updateEaseNote();
  const eased = D["#sp_ease_note"].textContent;
  const authored = (id) => (CARD.match(new RegExp('<div class="phint" id="' + id + '"[^>]*>([^<]*)</div>')) || [])[1];
  const tags = ["sp_lead_note", "sp_ease_note", "bnd_hint"].map(authored);
  check("12. A NOTE ONLY WHEN IT ADDS SOMETHING: no lead and Arc write their notes EMPTY (the zeros and the control say "
        + "it), and an empty note takes no room; a lead still says its run in meters, Eased its spiral - or, on a hull "
        + "with no settle time, NOT AVAILABLE in amber; the area row authored and cleared empty, the Survey switch's "
        + "note saying how an area closes",
        () => none.join("|") === "|"
              && /^lead: 20 m in \/ 10 m out — \+30 m of RUN per line/.test(some[0])
              && /NOT AVAILABLE/.test(some[1]) && some[2] === "var(--warn)" && /^turns: eased — 2\.5 s of steering settle/.test(eased)
              && tags.join("|") === "||"
              && /#pathPanel div\.phint:empty\{display:none;\}/.test(H)
              && /\$\("#bnd_hint"\)\.textContent = "";/.test(grab("clearBoundary"))
              && /a chart click drops each corner, a click on the first closes it/.test(grab("renderSurveyKind")),
        () => JSON.stringify({ none, some, eased, tags }));
  // 12b (the review of 2026-11-30). ASKED FOR, ABLE TO - AND NOT OFFERED: the same 9 m of spiral at a 4 m approach radius
  // (the DriX's own since 2026-11-30) is under four waypoint spacings, so the ladder never offers the eased rung - by the
  // ladder's OWN test, turns.js easeOffered, the real one here. The note says so in amber and names the radius; at 2 m it
  // says the spiral again, in the note's own gray. And it is read again wherever the radius, the hull or the turn speed
  // moves: the Approach field's handler, applyVesselToUI after it moves an untyped radius, a turn speed set.
  w.mission.approach_radius_m = 4; api.updateEaseNote();
  const unoffered = [D["#sp_ease_note"].textContent, D["#sp_ease_note"].style.color];
  w.mission.approach_radius_m = 2; api.updateEaseNote();
  const back = [D["#sp_ease_note"].textContent, D["#sp_ease_note"].style.color];
  const AV = grab("applyVesselToUI"), SR = grab("setRoleSpeed");
  const wired = [/\$\("#c_approach"\)\.onchange = \(\)=>\{\n  const v = radiusTyped\("approach", 0\.5\);\n  updateEaseNote\(\);/.test(H),
                 AV.indexOf("updateEaseNote();") > AV.indexOf('mission.approach_radius_m = hullRadiusM("approach")'),
                 /if\(role === "turn"\) updateEaseNote\(\);/.test(SR)];
  check("12b. EASED, BUT NOT OFFERED AT THIS APPROACH RADIUS: a spiral under four waypoint spacings (9 m at a 4 m "
        + "approach radius) says NOT ATTEMPTED in amber, naming the radius - the ladder's own test, never a restated one - "
        + "and at 2 m the spiral again, not in amber; read again by the Approach field, a hull adopted and a turn speed set",
        () => /^turns: eased NOT ATTEMPTED — 2\.5 s of steering settle at 7 kn = 9 m of spiral, and an eased turn needs /.test(unoffered[0])
              && /the approach radius is 4\.0 m, so every reversal stays a plain arc/.test(unoffered[0])
              && unoffered[1] === "var(--warn)"
              && /^turns: eased — 2\.5 s of steering settle at 7 kn = 9 m of spiral each end/.test(back[0]) && back[1] === ""
              && /easeOffered\(ls, \{approachM: mission\.approach_radius_m\}\)/.test(grab("updateEaseNote"))
              && wired.every(Boolean),
        () => JSON.stringify({ unoffered, back, wired }));
  // 12c (the review of the review, 2026-11-30). WHERE NO APPROACH RADIUS WOULD SERVE, THE NOTE SAYS SO: 1.5 s of settle
  // at 2 kn on the small-class boat is 1.54 m of spiral, under four times the least radius the field takes (0.5 m) - so
  // "lower the approach radius" named a remedy that cannot work. It names the slowest whole knot the Turn selector offers
  // whose spiral the least radius serves (3 kn: 2.31 m), or Arc alone where none does; where a lower radius would serve
  // (12b's 9 m at 4 m) it still says lower it. The punch's readout says easeRemedy's own words.
  // PROVEN BY MUTATION (each killed): the remedy judged at the plan's radius, not the least -> 12c; the turn speed never named ->
  // 12c; the slowest knot not the first that serves -> 12c; the punch's old sentence back -> 12c; the folded line
  // saying (approach radius) whatever the cause -> 13.
  Object.assign(w.V, { STEERING_SETTLE_S: 1.5, SPEED_STEPS: [2, 3, 4, 5, 6] }); w.ls = 1.5 * 2 * 0.514444;
  w.mission.approach_radius_m = 2; api.updateEaseNote();
  const noRadius = [D["#sp_ease_note"].textContent, D["#sp_ease_note"].style.color];
  w.V.SPEED_STEPS = [2]; api.updateEaseNote();
  const noKnot = D["#sp_ease_note"].textContent;
  Object.assign(w.V, { STEERING_SETTLE_S: 2.5, SPEED_STEPS: [2, 3, 4, 5, 6] }); w.ls = 9; w.mission.approach_radius_m = 4;
  api.updateEaseNote();
  const radiusStill = D["#sp_ease_note"].textContent;
  w.ls = null; w.mission.approach_radius_m = 2;
  const pAt = H.indexOf("EASED turns were NOT attempted"), PUNCH = pAt < 0 ? "" : H.slice(pAt, pAt + 500);
  check("12c. WHERE NO APPROACH RADIUS WOULD SERVE: a spiral under four times the least radius the field takes (1.54 m "
        + "at 2 kn, 1.5 s of settle) names the slowest turn speed that would serve (3 kn) - or Arc alone where none does - "
        + "never a lower approach radius; where a lower radius would serve the note still says so; the punch's readout "
        + "says the same words",
        () => /reversal stays a plain arc\. No approach radius brings it at this turn speed - its 1\.5 m of spiral is under four times the least the field takes, 0\.5 m: a turn speed of 3 kn or more would, with the approach radius at 0\.5 m - a wider turn - or leave the turn shape on Arc\.$/.test(noRadius[0])
              && noRadius[1] === "var(--warn)"
              && /reversal stays a plain arc\. No approach radius brings it at this turn speed - its 1\.5 m of spiral is under four times the least the field takes, 0\.5 m: leave the turn shape on Arc\.$/.test(noKnot)
              && /reversal stays a plain arc\. Lower the approach radius, or leave the turn shape on Arc\.$/.test(radiusStill)
              && /`that spacing would ship as an arc wearing the word "eased"\. ` \+ easeRemedy\(easeLs\)\.say/.test(PUNCH)
              && !/Lower the approach `/.test(PUNCH),
        () => JSON.stringify({ noRadius, noKnot, radiusStill }));
}

// ── 13. THE SURVEY TAB IN THREE SECTIONS (2026-11-21, the card review's item 5). The tab ran a column of rows with nothing
// to say which belonged together. Now PATTERN (the lines and their area), SPEEDS, LEAD AND TURNS (set for a hull and a
// sensor, then mostly left: folded to start) and SURVEY WINDOW, each headed and folding like Route rules, a fold set by
// hand kept. Punch Out and what it reports - the Plan B note included - stay outside them: no fold hides what the
// punch says. Folded, a section's line names what is in it, an eased turn this hull cannot fly too (its amber note
// folds away with the section). The markup is scanned for which section holds each control; the folds and the lines
// run in the sandbox on the page's own SV_SECS, svFold and lsBool.
{
  const LP = H.slice(H.indexOf('<div class="ppbody" id="linePanel"'), H.indexOf('<div class="ppbody" id="searchPanel"'))
    .replace(/<!--[\s\S]*?-->/g, "").replace(/<style\b[\s\S]*?<\/style>/g, "");
  const VOID = new Set(["input", "br", "img", "hr", "meta", "link", "col", "source"]);
  const re = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, stack = [], where = {}, order = [];
  let m;
  while ((m = re.exec(LP))) {
    const close = m[0][1] === "/", tag = m[1].toLowerCase(), attrs = m[2];
    if (close) { stack.pop(); continue; }
    const id = (/\bid="([^"]+)"/.exec(attrs) || [])[1];
    const sec = /class="pprules svsec"/.test(attrs) && id ? id.replace("sv_sec_", "") : null;
    if (sec) order.push(sec);
    if (id) where[id] = stack.filter(Boolean).slice(-1)[0] || "none";
    if (!VOID.has(tag) && !/\/\s*$/.test(attrs)) stack.push(sec);
  }
  const IN = { area: ["sv_mode_hint", "boundPanel", "bnd_draw", "bnd_import", "bnd_tile", "bnd_list"],
               pattern: ["sp_align", "sp_reverse", "sp_spacing", "sp_dir", "sp_count", "sp_len", "sp_width"],
               limits: ["sp_maxdepth", "sv_spd_survey", "sv_spd_note", "sv_reserve", "sv_reserve_note", "sv_limits_note"],
               run: ["sp_lead_in", "sp_lead_out", "sp_lead_mode", "sp_lead_note", "sp_turn_ease", "sp_ease_note"],
               window: ["sp_start", "sp_dur", "sp_tide", "sp_tide_ref", "sp_tide_note"],
               none: ["sv_table", "sv_head", "sv_note", "sv_step_punch", "sp_planb_note", "sp_punch", "sp_add", "sp_refuse", "sp_clear", "sp_reset", "sp_hint", "sp_strike"] };
  const wrong = Object.entries(IN).flatMap(([s, ids]) => ids.filter((id) => where[id] !== s).map((id) => id + "@" + where[id]));
  const SECS = ["area", "pattern", "run", "limits", "window"];
  // THE ORDER IT IS WORKED IN: the sections, then Punch Out and Add to plan under their own line, then the surveys in the plan
  const at = (id) => LP.indexOf('id="' + id + '"');
  const worked = at("sv_sec_window") < at("sv_step_punch") && at("sv_step_punch") < at("sp_punch") && at("sp_punch") < at("sp_add")
    && at("sp_strike") < at("sv_head") && at("sv_head") < at("sv_table")
    && /<div class="ppsub" id="sv_step_punch">4 Punch Out, 5 Add to plan<\/div>/.test(LP)
    && [["area", "1 Area"], ["pattern", "2 Lines"], ["limits", "3 Limits"]].every(([k, t]) => LP.includes('id="sv_sec_' + k + '_head"') && new RegExp('id="sv_sec_' + k + '_head" title="[^"]+"><span>' + t + "</span>").test(LP));
  const heads = SECS.every((k) => new RegExp('<div class="pprules-head" id="sv_sec_' + k
    + '_head" title="[^"]+"><span>[^<]+</span><span class="pprsum"></span></div>').test(LP));
  // the folds: the page's defaults, then a fold set by hand kept; the lines at the defaults, then with something in each
  const w = world(), a = w.api; a.pathRender();
  const dflt = [JSON.stringify(a.svFold), SECS.map((k) => w.D["#sv_sec_" + k].classList.contains("fold")).join(",")];
  const sum = () => SECS.map((k) => w.D["#sv_sec_" + k + " .pprsum"].textContent);
  w.D["#sp_count"].textContent = "6"; w.D["#sp_len"].textContent = "314 m"; w.D["#sp_width"].textContent = "181 m";
  a.pathReadings(); const s0 = sum();
  w.env.reserve = 35; w.env.lead = [20, 0]; a.set("mission", { waypoints: [], lines: [], turn_ease: "eased", approach_radius_m: 2 }); w.D["#sp_maxdepth"].value = "40";
  w.D["#sp_start"].value = "2026-11-22 06:30"; w.D["#sp_dur"].value = "3"; a.pathReadings(); const s1 = sum();
  const note1 = w.D["#sv_limits_note"].textContent;
  w.env.V.STEERING_SETTLE_S = 4; a.pathReadings(); const s2 = sum()[2];
  // (the review of 2026-11-30) the same 8.2 m of spiral at a 4 m approach radius - under four spacings: never offered
  a.set("mission", { waypoints: [], lines: [], turn_ease: "eased", approach_radius_m: 4 }); a.pathReadings(); const s3 = sum()[2];
  // (the review of the review) 0.9 s of settle at 4 kn is 1.85 m of spiral - no approach radius serves: the turn speed
  w.env.V.STEERING_SETTLE_S = 0.9;
  a.set("mission", { waypoints: [], lines: [], turn_ease: "eased", approach_radius_m: 2 }); a.pathReadings(); const s4 = sum()[2];
  // the Area section's line: Pattern, Bounded with no area yet, Bounded with one
  a.surveySetBounded(true); a.pathReadings(); const ar1 = sum()[0];
  a.set("boundary", [{ lat: 43, lon: -70.7 }, { lat: 43, lon: -70.69 }, { lat: 43.005, lon: -70.69 }]); a.pathReadings(); const ar2 = sum()[0];
  const w2 = world({ asv_path_sv_run_fold_v1: false, asv_path_sv_window_fold_v1: true, asv_path_sv_area_fold_v1: true }); w2.api.pathRender();
  const kept = SECS.map((k) => w2.D["#sv_sec_" + k].classList.contains("fold")).join(",");
  check("13. THE SURVEY TAB IN THE ORDER IT IS WORKED: 1 Area, 2 Lines, Lead and turns, 3 Limits, Survey window - each headed "
        + "and folding like Route rules, each control in its own - then Punch Out and Add to plan under a line that numbers "
        + "them, their reports and the Plan B note outside every section, and the surveys in the plan last; no row's old "
        + "divider left; Lead and turns FOLDED to start and a fold set by hand kept; folded, each "
        + "line names what is in it - an eased turn this hull cannot fly, NOT AVAILABLE, and one the approach radius keeps "
        + "the ladder from offering, NOT ATTEMPTED; the Limits section says where Min depth, Buffer and the chart "
        + "features are set, each with its value",
        () => order.join(",") === "area,pattern,run,limits,window" && wrong.length === 0 && heads && worked && !/punchsep/.test(LP)
              && dflt.join("|") === '{"area":false,"pattern":false,"run":true,"limits":false,"window":true}|false,false,true,false,true'
              && kept === "true,false,false,false,true"
              && ar1 === "bounded · no area yet" && ar2 === "bounded · the lines fill the area"
              && note1 === "Min depth 2 m, Buffer 5 m and the chart features she keeps out of are set in Route rules, on the Path planning card."
              && />Lead and turns<\/span>/.test(LP) && !/Speeds, lead and turns/.test(H)
              && s0.join("|") === "pattern · nothing bounds the lines|lines 6 · line len 314 m · width 181 m|lead none · arc turns"
                                   + "|no max depth · survey 4 kn · reserve 20%|start on arrival · its own flight"
              && s1.join("|") === "pattern · nothing bounds the lines|lines 6 · line len 314 m · width 181 m"
                                   + "|lead 20 m in / 0 m out · eased turns NOT AVAILABLE"
                                   + "|max depth 40 m · survey 4 kn · reserve 35%|start 2026-11-22 06:30:00 · 3 h"
              && s2 === "lead 20 m in / 0 m out · eased turns"
              && s3 === "lead 20 m in / 0 m out · eased turns NOT ATTEMPTED (approach radius)"
              && s4 === "lead 20 m in / 0 m out · eased turns NOT ATTEMPTED (turn speed)"
              && /SV_SECS\.forEach\(\(\[k, key\]\) => \{ \$\("#sv_sec_" \+ k \+ "_head"\)\.onclick = \(\) => \{ svFold\[k\] = !svFold\[k\]; lsSet\(key, svFold\[k\]\); pathRender\(\); \}; \}\);/.test(H)
              && /#pp_follow input, #pp_follow select, \.svsec input, \.svsec select/.test(H),
        () => JSON.stringify({ order, wrong, heads, worked, dflt, kept, ar1, ar2, note1, s0, s1, s2, s3, s4 }));

  // 13c. SURVEY KN IN THE LIMITS SECTION (2026-12-27, the layout the operator approved): the survey speed is set where the
  // lines are planned as well as on the Engineering card. Its field is filled, bound and shown by tests/speed_knots.js
  // 3e-3g, and what the note under it says is tests/survey_steps.js 3e and 5e.
  const LIM = LP.slice(LP.indexOf('id="sv_sec_limits"'), LP.indexOf('id="sv_sec_window"'));
  const rows = [...LIM.matchAll(/<div class="prow"><label>([^<]+)<\/label><(\w+)[^>]*? id="(\w+)"|<div class="phint" id="(\w+)"/g)]
    .map((r) => (r[4] ? r[4] : r[1] + "=" + r[2] + "#" + r[3])).join(",");
  const speedsIn = (C) => [...C.matchAll(/<select id="(s[pv]_spd_\w+)"/g)].map((r) => r[1]).join(",");
  check("13c. THE SURVEY SPEED AND THE RTH RESERVE ARE SET ON THE SURVEY CARD: in 3 Limits, under Max depth, a field labeled Survey kn as the "
        + "Engineering card's is, then the note on it, the RTH reserve with its own, then the line on the other limits; it is the one speed on the "
        + "card, and the Path planning card has none; the section's own bubble names it",
        () => rows === "Max depth m=input#sp_maxdepth,Survey kn=select#sv_spd_survey,sv_spd_note,RTH reserve %=input#sv_reserve,sv_reserve_note,sv_limits_note"
              && speedsIn(SCARD) === "sv_spd_survey" && speedsIn(PCARD) === "" && H.split('id="sv_spd_survey"').length === 2 && H.split('id="sv_reserve"').length === 2
              && /id="sv_sec_limits_head" title="[^"]*the speed they are run at, the fuel kept back for the way home/.test(LIM),
        () => JSON.stringify({ rows, survey: speedsIn(SCARD), path: speedsIn(PCARD) }));
}

// ── 14. LARGER TYPE (2026-11-21, the card review's item 7). The card read at 7.5-9.5 px - captions, notes, section lines,
// the survey rows - while its values change under the operator's eye. Every size on it one px larger, scoped to
// #pathPanel (the other panels keep theirs), and the card 28 px wider so the rows that fitted still fit; the ROC card,
// which opens beside it, keeps its 14 px gap (its default left was set from this card's width). Measured in the lab:
// no clipped text and no overflowing row on any tab, Pattern or Bounded, on the chart (264 px) or in the controls
// window - once the head's, the Area row's and the plan foot's buttons sized to their words (at 10 px the base .ctl's
// 40 px cut CLR PLAN and "Drawing area").
{
  const W = +((H.match(/\n  #pathPanel\{width:(\d+)px;/) || [])[1]);
  const ROC = +((H.match(/<div class="panel" id="rocPanel" style="display:none;width:252px;left:(\d+)px;">/) || [])[1]);
  const LEFT = +((H.match(/\n  \.panel\{position:absolute;left:(\d+)px;/) || [])[1]);
  // (the Survey card has the panels' own place, the Path planning card stands 12 px right of it, and the ROC card clear of both)
  const PLEFT = +((H.match(/\n  #pathPanel\{left:(\d+)px;\}/) || [])[1]);
  const SIZES = [["#pathPanel label", 10], ["#pathPanel .enf label", 11], ["#pathPanel .phint", 10.5],
    ["#pathPanel input,#pathPanel select", 12], ["#pathPanel .ctl.small", 11], ["#pathPanel .phead", 10], ["#pathPanel .pptab", 9.5],
    ["#pathPanel .ppsub", 10], ["#pathPanel .pprules-head", 12], ["#pathPanel .pprules .pprsum", 9.5], ["#pathPanel .ppread label", 8.5],
    ["#pathPanel .ppread .phint", 12], ["#pathPanel #sv_table .svno,#pathPanel #sv_table .svname", 11], ["#pathPanel #sv_table button", 10],
    ["#pathPanel #sv_table .svacts button", 9.5], ["#pathPanel #sv_table .svcont", 10], ["#pathPanel #sv_table .svinfo", 9.5],
    ["#pathPanel .phead .ctl,#pathPanel .pparea .ppbtns .ctl,#pathPanel .ppplan .ctl", 10]];
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\#]/g, "\\$&");
  const missing = SIZES.filter(([sel, px]) => !new RegExp("\\n  " + esc(sel) + "\\{font-size:" + px + "px;\\}").test(H)).map(([s]) => s);
  check("14. LARGER TYPE: every size on the card one px larger, scoped to #pathPanel (captions 8.5, labels 10, notes "
        + "10.5, values and fields 12, the survey rows 9.5-11); the card 264 px wide and the ROC card's default left 14 px "
        + "clear of it; the head's, the Area row's and the plan foot's buttons sized to their words, never under 40 px",
        () => W === 264 && PLEFT === LEFT + W + 12 && ROC === PLEFT + W + 14 && missing.length === 0
              && /\n  #pathPanel \.phead \.ctl,#pathPanel \.pparea \.ppbtns \.ctl,#pathPanel \.ppplan \.ctl\{width:auto;min-width:40px;\}/.test(H)
              && /<div id="sv_head" style="display:none;font-family:var\(--mono\);font-size:10px;/.test(H),
        () => JSON.stringify({ W, ROC, LEFT, missing }));
}

// 15. THE SECTION HEADS (2026-11-21, Andy: "the new drop down section titles should be larger, and more colorful with
// distinct separator lines"). Every folding section - Route rules, Waypoints and end of plan, and the Survey tab's
// three - is one .pprules: its head 12 px, bold, in the track cyan, over a cyan line, two px more air under it; the
// folded line under the head stays plain (normal weight, faint), so the title reads first. Measured in the lab: all
// 15 heads on the six tabs on one line at 12 px.
{
  const SEC = (H.match(/\n  \.pprules\{[^}]*\}/) || [""])[0];
  const HEAD = (H.match(/\n  \.pprules-head\{display:flex;[^}]*\}/) || [""])[0];
  const SUM = (H.match(/\n  \.pprules \.pprsum\{[^}]*\}/) || [""])[0];
  check("15. SECTION HEADS: every folding section's title 12 px, bold, in the track cyan, over a cyan separator line "
        + "(padding 7 px under it); the folded summary line under the title stays normal weight and faint",
        () => /border-top:1px solid rgba\(57,192,255,\.45\);padding-top:7px;/.test(SEC)
              && /color:var\(--track\);font-weight:600;/.test(HEAD)
              && /color:var\(--ink-faint\);/.test(SUM) && /font-weight:400;/.test(SUM)
              && /\n  #pathPanel \.pprules-head\{font-size:12px;\}/.test(H),
        () => JSON.stringify({ SEC, HEAD, SUM }));
}

// 14b. THE SURVEY CARD IS UNDER THE SAME RULES: every stylesheet rule scoped to #pathPanel has its twin for #surveyPanel on
// the line after it, the same but for the id, so the tabs that moved read as they did.
{
  const css = H.slice(0, H.indexOf("</style>")).split("\n");
  const rules = css.map((ln, i) => [ln, css[i + 1] || ""]).filter(([ln]) => /#pathPanel/.test(ln) && /\{/.test(ln) && !/^  #pathPanel\{(width|left):/.test(ln));
  const lone = rules.filter(([ln, next]) => next !== ln.split("#pathPanel").join("#surveyPanel")).map(([ln]) => ln.trim().slice(0, 60));
  check("14b. EVERY RULE OF THE PATH PLANNING CARD HAS ITS TWIN FOR THE SURVEY CARD on the line after it - the type, the "
        + "buttons, the fold - and the Survey card is as wide, at the panels' own place with the Path planning card to its right",
        () => rules.length >= 25 && lone.length === 0
              && /\n  #surveyPanel\{width:264px;max-height:calc\(100vh - 150px\);overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;\}\n  #pathPanel\{left:290px;\}/.test(H)
              && /\n  #pp_draw\.on,#sv_draw\.on\{/.test(H),
        () => JSON.stringify({ rules: rules.length, lone }));
}

// 14c. THE SURVEY CARD'S HEAD HOLDS ITS LONGEST WORDS ON ONE LINE (the review of the Kind row, 2026-12-26). Waypoints went
// onto the head beside Draw, and Draw reads "Drawing area" at its longest: at the head's base rules that came 13 px past
// the 264 px card - 24 px with the card's scrollbar up - the two worded buttons gave way, and Draw's words folded onto
// two lines of an 18 px button. A suite cannot lay a page out, so this holds the ROOM, worked from the stylesheet's own
// numbers at the widest letter a monospace font has (0.6 em - Menlo; Consolas, the lab's font, is 0.55): the grip, the
// title, Waypoints, Draw at its longest and the fold button, with their gaps, inside the card less its border, the
// head's padding and a thin scrollbar. The base rules are worked the same way and must NOT fit, so the sum is shown
// able to fail. (It was measured in a real browser as well: the handoff has the numbers.)
{
  // (a rule that is not found is a FAILED check naming it, not a crash: the sum is then not a number)
  const unread = [], num = (re, what) => { const m = H.match(re); if (!m) { unread.push(what); return NaN; } return parseFloat(m[1]); };
  const EM = 0.6, BAR = 11;
  const cardW = num(/\n  #surveyPanel\{width:(\d+)px;/, "Survey card width"), edge = num(/\n  \.panel\{[^}]*border:(\d+)px solid/, "panel border");
  const headPad = num(/\n  \.panel \.phead\{[^}]*padding:\d+px (\d+)px;/, "head padding"), titleLs = num(/\n  \.panel \.phead\{[^}]*letter-spacing:(\.\d+)em;/, "head letter spacing");
  const headPx = num(/\n  #surveyPanel \.phead\{font-size:(\d+)px;\}/, "head type size"), grip = num(/\n  \.panel \.phead::before\{[^}]*font-size:(\d+)px;/, "grip size");
  const btnPx = num(/\n  #surveyPanel \.phead \.ctl,#surveyPanel \.pparea \.ppbtns \.ctl,#surveyPanel \.ppplan \.ctl\{font-size:(\d+)px;\}/, "head button type size");
  const btnEdge = num(/\n  \.ctl\{[^}]*border:(\d+)px solid/, "button border");
  const own = { gap: num(/\n  #surveyPanel \.phead\{gap:(\d+)px;\}/, "Survey head gap"),
                pad: num(/\n  #surveyPanel \.phead \.ctl\{padding:0 (\d+)px;letter-spacing:[\d.]+(?:em)?;white-space:nowrap;\}/, "Survey head button padding"),
                ls: num(/\n  #surveyPanel \.phead \.ctl\{padding:0 \d+px;letter-spacing:([\d.]+)(?:em)?;white-space:nowrap;\}/, "Survey head button letter spacing"),
                fold: num(/\n  #surveyPanel \.phead #sv_fold\{min-width:(\d+)px;\}/, "Survey fold button width") };
  const base = { gap: num(/\n  \.panel \.phead\{[^}]*gap:(\d+)px;\}/, "base head gap"),
                 pad: num(/\n  #surveyPanel \.phead \.ctl\{height:18px;padding:0 (\d+)px;font-size:9px;\}/, "base head button padding"),
                 ls: num(/\n  \.ctl\.small\{[^}]*letter-spacing:(\.\d+)em;/, "base button letter spacing"),
                 fold: num(/\n  #surveyPanel \.phead \.ctl,#surveyPanel \.pparea \.ppbtns \.ctl,#surveyPanel \.ppplan \.ctl\{width:auto;min-width:(\d+)px;\}/, "base button width") };
  const title = (SCARD.match(/<span class="pptitle">([^<]+)<\/span>/) || [])[1] || "", wpt = (SCARD.match(/id="pp_tab_wpt"[^>]*>([^<]+)</) || [])[1] || "";
  // Draw's words, off the line that writes them: the longest is the one that must fit
  const drawSays = [...((grab("pathRender").match(/const t = mine \? ([^;]*);/) || [])[1] || "").matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((s) => !["bound", "wpt"].includes(s));
  const longest = drawSays.reduce((a, b) => (b.length > a.length ? b : a), "");
  const word = (s, px, lsEm) => s.length * (EM * px + lsEm * px);
  const need = (r) => grip + word(title, headPx, titleLs)
    + (word(wpt, btnPx, r.ls) + 2 * r.pad + 2 * btnEdge) + (word(longest, btnPx, r.ls) + 2 * r.pad + 2 * btnEdge)
    + Math.max(r.fold, EM * btnPx + 2 * r.pad + 2 * btnEdge) + 4 * r.gap;       // five things on the head, four gaps
  const room = cardW - 2 * edge - BAR - 2 * headPad;
  check("14c. THE SURVEY CARD'S HEAD HOLDS ITS LONGEST WORDS ON ONE LINE: the grip, SURVEY, WAYPOINTS, Draw reading DRAWING "
        + "AREA and the fold button fit the 264 px card with its scrollbar up, at the widest letter a monospace font has - "
        + "where the head's base rules do not (the control) - and the head's buttons never fold their words",
        () => unread.length === 0 && title === "Survey" && wpt === "Waypoints" && longest === "Drawing area" && drawSays.length === 5
              && need(own) <= room && need(base) > room + 20
              && own.fold >= 18,                          // the fold button no narrower than the head's 18 px buttons are tall
        () => (unread.length ? "NOT READ FROM THE STYLESHEET: " + unread.join(", ") + "; " : "") + "room " + room + " px; needed " + need(own).toFixed(1) + " px as set (" + JSON.stringify(own) + "), "
            + need(base).toFixed(1) + " px at the base rules (" + JSON.stringify(base) + "); Draw says " + drawSays.join(" / "));
}

// 16. FOLLOW HAS ONE RULE (2026-12-05). Two lines grayed the Transit tab's Follow and they did not agree: applyCmdState, on
// every frame, asked canCommand (armed, no E-STOP, this tab in charge); updateTransitPanel, on every edit of the line,
// asked armed and no E-STOP alone - so a view-only tab's Follow lit at each point dropped, until the next frame - and the
// hint beside it, written on an edit alone, went stale. Driven: the page's own canFollow, canCommand, supervising and
// pathReadings, the state set as the console's frames set it.
{
  const w = world(null, { realGate: true }), a = w.api, fol = w.D["#tr_follow"], hint = w.D["#tr_hint"];
  const LINE = [{ lat: 43.07, lon: -70.71 }, { lat: 43.08, lon: -70.70 }];
  const at = (S, transit, holder) => { a.set("S", S); a.set("transit", transit); a.set("supHolder", holder === undefined ? null : holder);
                                       fol.disabled = "unset"; a.pathReadings(); return [fol.disabled, hint.textContent]; };
  const ON = { armed: true, estop: false }, MORE = " Click to add more points.";
  const r = { empty: at(ON, []), unarmed: at({ armed: false, estop: false }, LINE), on: at(ON, LINE),
              one: at(ON, LINE.slice(0, 1)), viewOnly: at(ON, LINE, "another-tab"), mine: at(ON, LINE, "this-tab"),
              estop: at({ armed: false, estop: true }, LINE), estopArmed: at({ armed: true, estop: true }, LINE) };
  const PANEL = grab("updateTransitPanel"), CMD = grab("applyCmdState");
  check("16. FOLLOW HAS ONE RULE - a line to drive, and the motion gate (armed, no E-STOP, THIS TAB IN CHARGE) - written in "
        + "one place: lit with a line of one point or more by the tab in charge, armed; off - the hint saying which term "
        + "is missing - with no line, unarmed, under an E-STOP, and in a view-only tab however armed; and neither "
        + "updateTransitPanel nor applyCmdState writes the button or its hint - each ends in pathReadings, which does",
        () => r.empty[0] === true && /^Press Draw, then click the chart to drop transit points/.test(r.empty[1])
              && r.unarmed[0] === true && r.unarmed[1] === "ARM to Follow." + MORE
              && r.on[0] === false && r.on[1] === "Follow to drive the transit (ENC-routed), or click to add more points."
              && r.one[0] === false && r.mine[0] === false && r.mine[1] === r.on[1]
              && r.viewOnly[0] === true && r.viewOnly[1] === "VIEW ONLY: press TAKE OVER in the top bar to Follow from this tab." + MORE
              && r.estop[0] === true && r.estop[1] === "Clear the E-STOP, then ARM to Follow." + MORE
              && r.estopArmed[0] === true && r.estopArmed[1] === r.estop[1]
              && !/tr_follow|tr_hint/.test(PANEL) && !/tr_follow|tr_hint/.test(CMD)
              && /\n  pathReadings\(\);\n\}$/.test(PANEL) && /\n  pathReadings\(\);[^\n]*\n\}$/.test(CMD)
              && H.split('$("#tr_follow")').length === 3              // its click binding, and pathReadings' one write
              && /function canFollow\(s\)\{ return transit\.length >= 1 && canCommand\(s\); \}/.test(H),
        () => JSON.stringify(r));
  // 16b. THE HINT'S ORDER, which only a view-only tab with a SECOND term missing can show: in 16 the view-only tab is armed
  // and clear, so VIEW ONLY is the one term missing there and any order of the three reads the same (the review of b664da5).
  const vo = { unarmed: at({ armed: false, estop: false }, LINE, "another-tab"),
               estop: at({ armed: false, estop: true }, LINE, "another-tab") };
  const VIEW = "VIEW ONLY: press TAKE OVER in the top bar to Follow from this tab." + MORE;
  check("16b. ... and in a view-only tab the hint is VIEW ONLY whatever else is missing - unarmed, or under an E-STOP - "
        + "since neither ARM nor clearing the E-STOP lights Follow there; TAKE OVER is the first step",
        () => vo.unarmed[0] === true && vo.unarmed[1] === VIEW && vo.estop[0] === true && vo.estop[1] === VIEW,
        () => JSON.stringify(vo));
}

// 17. A REFUSAL'S ADVICE NAMES A CONTROL BY THE LABEL ON IT (2026-12-05). The Go-To's and the Return-to-Home's refusal tips
// said to lower the "Buf m"; the control, under Route rules on this card, is labeled "Buffer m". The label is read from
// the markup here, not retyped, so the two cannot part again without this going red.
{
  const LBL = (H.match(/<label>([^<]*)<\/label><input[^>]*id="sp_buffer"/) || [])[1];
  const GOTO = grab("doGoTo"), RTH = grab("doRTH");
  check("17. the Go-To's and the RTH's refusal tips name the buffer control by the label on it (Buffer m), and no "
        + "text in the page calls it anything shorter",
        () => LBL === "Buffer m" && GOTO.includes('"Try a point on the near side of it, or lower the ' + LBL + ' / relax the nogo enforce toggles."')
              && RTH.includes('"Reposition Home to clear water, or relax the nogo (' + LBL + ' / enforce toggles)."')
              && !/\bBuf m\b/.test(H),
        () => JSON.stringify({ label: LBL, goto: (GOTO.match(/or lower the [^"]*/) || [""])[0], rth: (RTH.match(/or relax the nogo [^"]*/) || [""])[0] }));
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
