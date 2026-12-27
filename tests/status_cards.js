// tests/status_cards.js - the Navigation and Engineering cards: what each holds, where it is shown, and how it is
// opened and closed.
//
// The operator, 2026-12-24: "From the path planning card, remove the no wake kn and harbor kn and survey kn and turns
// kn and transit kn selections. Put them onto a new Engineering card. From the status bar move the fuel status pill
// onto it. From Mission Status card move shaft speed, fuel onto it." And: "Create a Navigation card. Move the SOG, HDG,
// COG, Pitch, Roll pills from the Status bar onto it. From the mission status card move the set/crab to navigation
// card."
//
// SOURCE SHAPE for where a thing stands in the page (1-4, 8); DRIVEN for what the page does (5-7): the cards' own
// wiring lifted whole from the page into a world of its own, engBtnState, and updateMissionCard with no run in
// progress. What the world stands in for is what that code only reads or calls: the stored choices, the elements,
// showPanel and the drag registration.
//
//   1      the Navigation card's seven readings, in their order, each in the page once and on no other surface
//   1b     the Rudder row: the angle in whole degrees with its side, amidships, and a link that reports none
//   2-2c   the Engineering card's gauge, readings and settings, likewise; each still bound by its id; the shaft row
//          hidden until a frame carries a shaft
//   3-3b   a card that can go to the controls window: mirrored, wrapped, resizable; in one place at a time by its own
//          choice; its place on the chart
//   4      the NAV and ENG buttons, last in the control column (the NTM chip before them: tests/ntm_alert.js 9-9d)
//   5-5f   open until closed: the default, the button, the x, a choice kept, a change in another window followed, and
//          each card dragged by its head with its right anchor released
//   5g-5j  on the chart until sent to the controls window: the default, the switch and what it sends, with no other
//          window, a choice kept and one followed from the other window
//   6-6c   the ENG button's state: low fuel, the energy override, a battery hull, a healthy frame; asked every frame
//   7-7b   the Engineering card's readings are written with no run in progress, once a call, a fault in one caught
//   8      the tabs' Time rows are read again when a speed on the Engineering card changes
//   9      the words, one exact list
//
//   node tests/status_cards.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// ASV_APP points this at a SIDECAR copy of the tree for a mutation run, and ASV_HTML at a sidecar of the page alone.
//
// NOTE: the page's script is <script type="module">, which runs STRICT; the page code is evaluated strict here.
"use strict";

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 4).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

const fs = require("fs");
const path = require("path");
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const ASV_HTML = process.env.ASV_HTML || path.join(APP, "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? cond() : cond);
        note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + String(note).slice(0, 900) + "]" : ""));
  if (!ok) fails++;
}
function grab(name) {
  const start = H.search(new RegExp("(async )?function " + name + "\\("));
  if (start < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  let k = H.indexOf("{", H.indexOf(")", start)), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
const J = JSON.stringify;
const same = (a, b) => J(a) === J(b);
/** The page's markup from one marker to another, its comments taken out; empty where either marker is missing. */
function between(from, to) {
  const a = H.indexOf(from), b = a < 0 ? -1 : H.indexOf(to, a);
  return a < 0 || b < 0 ? "" : H.slice(a, b).replace(/<!--[\s\S]*?-->/g, "");
}
const idsIn = (html) => [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const once = (id) => H.split('id="' + id + '"').length === 2;

// the surfaces: the top status bar, the control column, the two cards, the Mission Status card, the Path planning card
const BAR = between('<div class="topbar">', '<div class="controls">');
const CONTROLS = between('<div class="controls">', "</div>");
const NAV = between('<div class="vcard statcard navcard" id="navCard">', '<div class="vcard statcard engcard" id="engCard">');
const ENG = between('<div class="vcard statcard engcard" id="engCard">', '<div class="vcard" id="vcard">');
const VCARD = between('<div class="vcard" id="vcard">', '<div class="vminipill" id="vReopen"');
// (the Survey card and the Path planning card together: the tabs stand on the two since the Survey card was made)
const PATH = between('<div class="panel" id="surveyPanel">', "<!-- ROC / HOME card");
const ELSEWHERE = { "the top status bar": BAR, "the Mission Status card": VCARD, "the Path planning card": PATH };
const strays = (ids) => Object.entries(ELSEWHERE).flatMap(([where, html]) => ids.filter((id) => idsIn(html).includes(id)).map((id) => id + " on " + where));
const labels = (html) => [...html.matchAll(/<(?:span class="vk"[^>]*|label|div class="vsechead")>([^<]+)</g)].map((m) => m[1]);

console.log("The Navigation and Engineering cards:");

// ── 1. the Navigation card ─────────────────────────────────────────────────────────────────────────────────────────
const NAV_IDS = ["p_sog", "p_hdg", "p_cog", "p_rudder", "p_pitch", "p_roll", "v_set"];
check("1. THE NAVIGATION CARD HOLDS HER SPEED AND COURSE OVER THE GROUND, HEADING, RUDDER ANGLE, PITCH, ROLL AND THE SET, in that order "
      + "under their labels: each reading keeps its id, is in the page once, and is on no other surface - not the top "
      + "status bar, not the Mission Status card",
      () => BAR.length > 0 && VCARD.length > 0 && PATH.length > 0
            && same(idsIn(NAV), ["navCard", "navHead", "navWhere", "navClose", "navBody"].concat(NAV_IDS))
            && same(labels(NAV), ["SOG", "HDG", "COG", "Rudder", "Pitch", "Roll", "Set / crab"])
            && NAV_IDS.every(once) && strays(NAV_IDS).length === 0
            && NAV_IDS.every((id) => new RegExp('<span class="vv" id="' + id + '"[^>]*>--</span>').test(NAV)),
      () => J({ ids: idsIn(NAV), labels: labels(NAV), twice: NAV_IDS.filter((id) => !once(id)), strays: strays(NAV_IDS) }));

// ── 2. the Engineering card ────────────────────────────────────────────────────────────────────────────────────────
const ENG_READ = ["battPill", "p_batt_k", "p_batt", "mi_shaft_row", "mi_shaft", "mi_fuel_k", "mi_fuel", "mi_rthpt_k", "mi_rthpt"];
const ENG_SET = ["sp_spd_survey", "sp_spd_turn", "sp_spd_transit", "sp_spd_note", "sp_nowake", "sp_harbor_kn", "sp_harbor_m"];
check("2. THE ENGINEERING CARD HOLDS THE ENERGY PILL, THE SHAFT, THE MISSION'S FUEL AND THE RTH POINT, AND UNDER 'Speeds' "
      + "THE SURVEY, TURN, TRANSIT, NO-WAKE AND HARBOR SETTINGS, in that order: each keeps its id, is in the page once, "
      + "and is on no other surface - not the top status bar, not the Mission Status card, not the Path planning card",
      () => same(idsIn(ENG), ["engCard", "engHead", "engWhere", "engClose", "engBody"].concat(ENG_READ, ["eng_speeds"], ENG_SET))
            && same(labels(ENG), ["Shaft", "Fuel", "RTH point", "Speeds", "Survey kn", "Turn kn", "Transit kn", "No-wake kn", "Harbor kn", "Harbor m"])
            && ENG_READ.concat(ENG_SET).every(once) && strays(ENG_READ.concat(ENG_SET)).length === 0,
      () => J({ ids: idsIn(ENG), labels: labels(ENG), twice: ENG_READ.concat(ENG_SET).filter((id) => !once(id)), strays: strays(ENG_READ.concat(ENG_SET)) }));
check("2b. EACH IS STILL BOUND BY ITS ID, so the code that fills and reads it is the code that did: the three selectors are "
      + "empty in the markup and filled from the vessel (SPEED_SELECTS), each commanding its role - the survey speed's second "
      + "field, on the Survey card, from the same list (tests/speed_knots.js 3e); the No-wake and Harbor "
      + "fields and the pill's click are bound as they were",
      () => ["survey", "turn", "transit"].every((r) => new RegExp('<select id="sp_spd_' + r + '" title="[^"]+"></select>').test(ENG))
            && /const SPEED_SELECTS = \[\["transit", "#sp_spd_transit"\], \["turn", "#sp_spd_turn"\], \["survey", "#sp_spd_survey"\], \["survey", "#sv_spd_survey"\]\];\nSPEED_SELECTS\.forEach\(\(\[role, id\]\) => \{ const el = \$\(id\); if\(el\) el\.onchange = \(\) => setRoleSpeed\(role, el\.value\); \}\);/.test(H)
            && /\$\("#sp_nowake"\)\.onchange = \(\)=>setNoWake\(\$\("#sp_nowake"\)\.value\);/.test(H)
            && /\$\("#sp_harbor_kn"\)\.onchange = setHarbor;\n\$\("#sp_harbor_m"\)\.onchange = setHarbor;/.test(H)
            && /\$\("#battPill"\)\.onclick = async \(\)=>\{/.test(H) && /<div class="pill batt" id="battPill" title="Click to toggle the energy override/.test(ENG));
check("2c. THE SHAFT ROW IS HIDDEN UNTIL A FRAME CARRIES A SHAFT: its markup starts it hidden, so a hull with none never "
      + "shows the row",
      () => /<div class="vrow" id="mi_shaft_row" style="display:none"><span class="vk">Shaft<\/span><span class="vv" id="mi_shaft">--<\/span><\/div>/.test(ENG));

// ── 3. a card like the others ──────────────────────────────────────────────────────────────────────────────────────
{
  const decl = (name) => { const i = H.indexOf("const " + name + " ="); return i < 0 ? "" : H.slice(i, H.indexOf(";", i)); };
  const bridged = (decl("UI_BRIDGED").match(/"([.#][A-Za-z0-9_-]+)"/g) || []).map((s) => s.slice(1, -1));
  const titles = decl("UI_CARD_TITLES");
  const resizable = H.slice(H.indexOf("const RESIZABLE_CARDS"), H.indexOf("function loadCardSizes"));
  const cssStart = H.indexOf('const s = document.createElement("style"); s.textContent =');
  const CSS = H.slice(cssStart, H.indexOf("document.head.appendChild(s);", cssStart));
  const splitList = (CSS.match(/body\.ui-split [^"]*/g) || []).join(" ");
  // every rule of the injected block that names one of the two cards and hides it, as "selector{...}"
  const hides = (CSS.match(/"[^"]*"/g) || []).map((s) => s.slice(1, -1)).join("").split("}").map((r) => r + "}")
    .filter((r) => /#(navCard|engCard)\b/.test(r.split("{")[0]) && /display:none/.test(r)).sort();
  check("3. EACH CAN GO TO THE CONTROLS WINDOW AS THE OTHER CARDS DO: mirrored there (UI_BRIDGED), wrapped as 'Navigation' "
        + "and 'Engineering' (UI_CARD_TITLES) and resizable with its own body (RESIZABLE_CARDS)",
        () => bridged.includes("#navCard") && bridged.includes("#engCard")
              && /"#navCard":"Navigation"/.test(titles) && /"#engCard":"Engineering"/.test(titles)
              && /\{sel:"#navCard",\s+body:"#navBody"\}/.test(resizable) && /\{sel:"#engCard",\s+body:"#engBody"\}/.test(resizable),
        () => J({ bridged, titled: (titles.match(/"#(nav|eng)Card":"[^"]+"/g) || []) }));
  check("3a. ... AND IS IN ONE PLACE AT A TIME, BY ITS OWN CHOICE: hidden on the chart only while a controls window is "
        + "alive and its choice says controls, hidden in the controls window only while its choice says chart - four rules, "
        + "and no other hides either card; neither is in the list every mirrored card is hidden by, which would take it "
        + "off the chart whatever was chosen",
        () => same(hides, ["body.ui-controls.eng-on-chart #engCard{display:none!important;}",
                           "body.ui-controls.nav-on-chart #navCard{display:none!important;}",
                           "body.ui-main.ui-split.eng-in-controls #engCard{display:none!important;}",
                           "body.ui-main.ui-split.nav-in-controls #navCard{display:none!important;}"])
              && splitList.length > 0 && !/#(navCard|engCard)\b/.test(splitList),
        () => J({ hides, inSplitList: (splitList.match(/#(nav|eng)Card/g) || []) }));
  const rule = (sel) => { const m = new RegExp("\\n  " + sel.replace(/[.#]/g, "\\$&") + "\\{([^}]*)\\}").exec(H); return m ? m[1] : ""; };
  const px = (css, prop) => +((new RegExp("(?:^|;)" + prop + ":(\\d+)px").exec(css) || [])[1]);
  const z = (css) => +((/z-index:(\d+)/.exec(css) || [])[1]);
  const nav = rule(".navcard"), eng = rule(".engcard");
  // THE NAVIGATION CARD'S HEIGHT, MEASURED in a browser at its seven rows with the set's on two lines. A layout cannot
  // be run here, so the figure is tied to the count of rows: a row added to the card fails this until the card is
  // measured again and the Engineering card's first place moved under its new foot. (The Rudder row was added with
  // the Engineering card left at 262 px, and the Navigation card's last row lay under it.)
  const NAV_ROWS_MEASURED = 7, NAV_CARD_PX = 175;
  check("3b. ON THE CHART THEY STAND IN A COLUMN LEFT OF MISSION STATUS, UNDER THE CARDS THAT CARRY WARNINGS: both anchored "
        + "to the right at the same inset, wider than Mission Status's own place (64 px in, 196 px wide), Navigation at "
        + "the cards' 96 px and Engineering clear of its foot (" + NAV_CARD_PX + " px tall at " + NAV_ROWS_MEASURED
        + " rows), and drawn under the Alerts, Notices and Mission Status cards",
        () => px(nav, "right") === px(eng, "right") && px(nav, "right") >= 64 + 196 && px(nav, "top") === 96
              && labels(NAV).length === NAV_ROWS_MEASURED && px(eng, "top") >= px(nav, "top") + NAV_CARD_PX
              && px(eng, "top") <= px(nav, "top") + NAV_CARD_PX + 12
              && z(rule(".statcard")) < z(rule(".vcard")) && z(rule(".statcard")) > 0,
        () => J({ nav, eng, rows: labels(NAV).length, statcard: rule(".statcard"), vcardZ: z(rule(".vcard")) }));
}

// ── 1b. the Rudder row (the operator, 2026-12-25: "Add rudder angle value to Navigation card") ───────────────────
// The frame's rudder_deg is positive to starboard (asv_console.py SimVcu, tests/rudder_angle.py). The card says whole
// degrees and the side the rudder is put over to, so no sign has to be remembered at a glance.
{
  const rudderSay = new Function(grab("rudderSay") + "\nreturn rudderSay;")();
  const said = [12.4, -12.6, 35, -35, 0.4, -0.4, 0, 0.5, -0.5].map(rudderSay);
  const none = [null, undefined, NaN, Infinity, -Infinity, "5", {}].map(rudderSay);
  const writes = (grab("onState").match(/\$\("#p_rudder"\)\.textContent = rudderSay\(st\.rudder_deg\);/g) || []).length;
  check("1b. THE RUDDER ROW SAYS WHOLE DEGREES AND THE SIDE - stbd for an angle above zero, port for one below - 0 with "
        + "no side within half a degree of amidships, and -- for a frame that carries no angle; written from every frame, once",
        () => same(said, ["12° stbd", "13° port", "35° stbd", "35° port", "0°", "0°", "0°", "1° stbd", "1° port"])
              && none.every((t) => t === "--") && writes === 1,
        () => J({ said, none, writes }));
}

// ── 4. the buttons ─────────────────────────────────────────────────────────────────────────────────────────────────
check("4. NAV AND ENG ARE THE LAST TWO BUTTONS OF THE CONTROL COLUMN, each a button with a tooltip - the column is "
      + "mirrored, so both are in the controls window too",
      () => same(idsIn(CONTROLS), ["aisBtn", "rocBtn", "clear", "linesBtn", "surveyBtn", "tilesBtn", "srcBtn", "ntmBtn", "navBtn", "engBtn"])
            && /<button class="ctl small" id="navBtn" title="[^"]+">NAV<\/button>/.test(CONTROLS)
            && /<button class="ctl small" id="engBtn" title="[^"]+">ENG<\/button>/.test(CONTROLS),
      () => J(idsIn(CONTROLS)));

// ── 5. open until closed ───────────────────────────────────────────────────────────────────────────────────────────
// The cards' own wiring, lifted whole: the keys, the list of the two cards, the three functions, the loop that binds
// each card's button, x and drag, and the storage listener.
const WIRE_FROM = H.indexOf('const NAV_OPEN_KEY = "asv_nav_open_v1"');
const WIRE_LAST = H.indexOf('window.addEventListener("storage", e => { for(const c of STATUS_CARDS){');
const WIRE_TO = WIRE_LAST < 0 ? -1 : H.indexOf("} });\n", WIRE_LAST) + 5;
const WIRING = WIRE_FROM < 0 || WIRE_TO < WIRE_FROM ? "" : H.slice(WIRE_FROM, WIRE_TO);
function classList() {
  const set = new Set();
  return { toggle(name, on) { if (on) set.add(name); else set.delete(name); }, contains: (name) => set.has(name), list: () => [...set].sort() };
}
/** A world for the wiring: `stored` is what localStorage holds when the page loads, and `peer` says whether this
 *  window has the channel to another (the page's uiBus). */
function world(stored, peer) {
  const w = { ls: Object.assign({}, stored || {}), els: {}, drags: [], listeners: [], shows: [], body: classList(), syncs: 0, pushes: 0 };
  const $ = (sel) => w.els[sel] || (w.els[sel] = { sel, style: { display: "" }, classList: classList(), onclick: null, textContent: "" });
  const lsGet = (key, fallback) => (key in w.ls ? w.ls[key] : fallback);
  const lsSet = (key, value) => { w.ls[key] = value; };
  const showPanel = (el, show) => { el.style.display = show ? "block" : "none"; w.shows.push([el.sel, !!show]); };
  const makeDraggablePanel = (card, head, o) => { w.drags.push([card.sel, head.sel, o]); };
  const win = { addEventListener: (ev, fn) => { w.listeners.push([ev, fn]); } };
  // eslint-disable-next-line no-new-func
  w.api = new Function("$", "lsGet", "lsSet", "showPanel", "makeDraggablePanel", "window", "document", "syncUICards", "uiBus", "pushUISync",
    '"use strict";\n' + grab("lsBool") + "\n" + WIRING + "\nreturn {STATUS_CARDS, statusCardOpen, statusCardApply, statusCardSet, statusCardWhere};")(
    $, lsGet, lsSet, showPanel, makeDraggablePanel, win, { body: { classList: w.body } }, () => { w.syncs++; },
    peer ? {} : null, () => { w.pushes++; });
  w.shown = (card) => w.els[card].style.display !== "none";
  w.lit = (btn) => w.els[btn].classList.contains("on");
  w.says = (btn) => w.els[btn].textContent;
  w.storage = (key) => w.listeners.filter(([ev]) => ev === "storage").forEach(([, fn]) => fn({ key }));
  return w;
}
{
  const w = world();
  check("5. OPEN UNTIL CLOSED: with no choice stored, both cards are shown and both buttons lit - and loading the page "
        + "stores nothing",
        () => WIRING.length > 0 && w.shown("#navCard") && w.shown("#engCard") && w.lit("#navBtn") && w.lit("#engBtn")
              && Object.keys(w.ls).length === 0,
        () => J({ nav: [w.shown("#navCard"), w.lit("#navBtn")], eng: [w.shown("#engCard"), w.lit("#engBtn")], ls: w.ls }));
  w.els["#navBtn"].onclick();
  const closed = [w.shown("#navCard"), w.lit("#navBtn"), w.ls.asv_nav_open_v1, w.shown("#engCard"), w.lit("#engBtn"), "asv_eng_open_v1" in w.ls];
  w.els["#navBtn"].onclick();
  const again = [w.shown("#navCard"), w.lit("#navBtn"), w.ls.asv_nav_open_v1];
  check("5b. ITS BUTTON CLOSES IT AND OPENS IT AGAIN, AND THE CHOICE IS KEPT: NAV pressed, the Navigation card is hidden, "
        + "its button unlit and the choice stored - the Engineering card and its button as they were; pressed again, it "
        + "is shown, lit and stored open",
        () => same(closed, [false, false, false, true, true, false]) && same(again, [true, true, true]),
        () => J({ closed, again }));
  w.els["#engClose"].onclick();
  const byX = [w.shown("#engCard"), w.lit("#engBtn"), w.ls.asv_eng_open_v1, w.shown("#navCard")];
  w.els["#engClose"].onclick();
  const byXTwice = [w.shown("#engCard"), w.ls.asv_eng_open_v1];
  w.els["#engBtn"].onclick();
  check("5c. ITS x CLOSES IT, and only closes: the Engineering card hidden, ENG unlit, the choice stored, the Navigation "
        + "card as it was; pressed on a closed card it stays closed; and ENG brings it back",
        () => same(byX, [false, false, false, true]) && same(byXTwice, [false, false]) && w.shown("#engCard") && w.lit("#engBtn")
              && w.ls.asv_eng_open_v1 === true,
        () => J({ byX, byXTwice, back: [w.shown("#engCard"), w.lit("#engBtn"), w.ls.asv_eng_open_v1] }));
  const kept = world({ asv_nav_open_v1: false });
  check("5d. A CLOSED CARD IS CLOSED AFTER A RELOAD: with the Navigation card's choice stored closed, the page loads with it "
        + "hidden and NAV unlit, and the Engineering card open",
        () => !kept.shown("#navCard") && !kept.lit("#navBtn") && kept.shown("#engCard") && kept.lit("#engBtn"),
        () => J({ nav: [kept.shown("#navCard"), kept.lit("#navBtn")], eng: [kept.shown("#engCard"), kept.lit("#engBtn")] }));
  const other = world();
  other.ls.asv_eng_open_v1 = false; other.storage("asv_eng_open_v1");
  const followed = [other.shown("#engCard"), other.lit("#engBtn"), other.shown("#navCard")];
  const n0 = other.shows.length; other.ls.asv_nav_open_v1 = false; other.storage("asv_units_v1");
  check("5e. A CHANGE MADE IN ANOTHER WINDOW IS FOLLOWED: the Engineering card's choice stored closed elsewhere and the "
        + "storage event for its key, and this page hides it and unlights ENG; an event for another key changes nothing",
        () => same(followed, [false, false, true]) && other.shows.length === n0 && other.shown("#navCard"),
        () => J({ followed, after: other.shows.length - n0 }));
  check("5f. EACH IS DRAGGED BY ITS HEAD, its place kept under its own key, neither the x nor the switch a grip - and the "
        + "right anchor it is authored with released once it is placed by left and top (unanchor), or the two would "
        + "stretch it",
        () => same(w.drags, [["#navCard", "#navHead", { key: "asv_navcard_pos_v1", unanchor: "right", ignore: "#navClose, #navWhere" }],
                             ["#engCard", "#engHead", { key: "asv_engcard_pos_v1", unanchor: "right", ignore: "#engClose, #engWhere" }]]),
        () => J(w.drags));

  // where each lives while a controls window is open
  const d = world(null, true);
  const places = (x) => x.body.list().join(" ");
  check("5g. ON THE CHART UNTIL SENT TO THE CONTROLS WINDOW: with no choice stored, the page says both cards are on the "
        + "chart (the two classes the hiding rules read), each switch reads the move it would make, TO CONTROLS, and "
        + "nothing is stored; a stored word that is neither place reads as the chart",
        () => places(d) === "eng-on-chart nav-on-chart" && d.says("#navWhere") === "TO CONTROLS" && d.says("#engWhere") === "TO CONTROLS"
              && Object.keys(d.ls).length === 0
              && places(world({ asv_nav_where_v1: "elsewhere", asv_eng_where_v1: 7 })) === "eng-on-chart nav-on-chart",
        () => J({ body: places(d), says: [d.says("#navWhere"), d.says("#engWhere")], ls: d.ls }));
  const s0 = d.syncs;
  d.els["#engWhere"].onclick();
  const sent = [places(d), d.says("#engWhere"), d.says("#navWhere"), d.ls.asv_eng_where_v1, "asv_nav_where_v1" in d.ls, d.pushes, d.syncs > s0, d.shown("#engCard")];
  d.els["#engWhere"].onclick();
  const back = [places(d), d.says("#engWhere"), d.ls.asv_eng_where_v1, d.pushes];
  check("5h. THE SWITCH SENDS ITS OWN CARD, AND BRINGS IT BACK: pressed on the Engineering card, that card is in the "
        + "controls window and its switch reads ON CHART, the choice is stored, the controls window's wrappers are "
        + "settled and the mirror is sent at once - the Navigation card where it was, and the card still open; pressed "
        + "again, it is on the chart, stored so, and sent again",
        () => same(sent, ["eng-in-controls nav-on-chart", "ON CHART", "TO CONTROLS", "controls", false, 1, true, true])
              && same(back, ["eng-on-chart nav-on-chart", "TO CONTROLS", "chart", 2]),
        () => J({ sent, back }));
  const alone = world(null, false);
  alone.els["#navWhere"].onclick();
  check("5i. ... AND WITH NO OTHER WINDOW TO TELL, the choice is stored and applied all the same, and nothing is sent",
        () => places(alone) === "eng-on-chart nav-in-controls" && alone.ls.asv_nav_where_v1 === "controls" && alone.pushes === 0,
        () => J({ body: places(alone), ls: alone.ls, pushes: alone.pushes }));
  const kept2 = world({ asv_nav_where_v1: "controls" });
  const far = world();
  far.ls.asv_nav_where_v1 = "controls"; far.storage("asv_nav_where_v1");
  const farNow = [places(far), far.says("#navWhere"), far.says("#engWhere")];
  far.ls.asv_eng_where_v1 = "controls"; far.storage("asv_nav_open_v1");
  check("5j. THE CHOICE IS KEPT, AND FOLLOWED FROM THE OTHER WINDOW: stored in the controls window, the Navigation card "
        + "loads there with its switch reading ON CHART; a change stored elsewhere and the storage event for its key, and "
        + "this page moves that card alone; an event for another key moves nothing",
        () => places(kept2) === "eng-on-chart nav-in-controls" && kept2.says("#navWhere") === "ON CHART" && kept2.says("#engWhere") === "TO CONTROLS"
              && same(farNow, ["eng-on-chart nav-in-controls", "ON CHART", "TO CONTROLS"]) && places(far) === "eng-on-chart nav-in-controls",
        () => J({ kept: [places(kept2), kept2.says("#navWhere")], farNow, after: places(far) }));
}

// ── 6. the ENG button's state ──────────────────────────────────────────────────────────────────────────────────────
{
  const btn = { classList: classList() };
  // eslint-disable-next-line no-new-func
  const engBtnState = new Function("$", '"use strict";\n' + grab("engBtnState") + "\nreturn engBtnState;")((sel) => (sel === "#engBtn" ? btn : null));
  const after = (st) => { engBtnState(st); return btn.classList.list().join(","); };
  const fuel = (state, extra) => Object.assign({ energy_type: "fuel", fuel_l: 100, fuel_state: state }, extra || {});
  const warn = after(fuel("warn")), crit = after(fuel("critical")), ok = after(fuel("ok")), unknown = after(fuel(undefined));
  check("6. LOW FUEL IS SAID ON THE ENG BUTTON, for a card that is closed: amber at the fuel state's warn, red at critical, "
        + "and nothing on a healthy frame or one that reports no state - each frame replaces the last",
        () => warn === "warn" && crit === "critical" && ok === "" && unknown === "",
        () => J({ warn, crit, ok, unknown }));
  const ovr = after(fuel("critical", { unlimited_energy: true })), ovrOk = after(fuel("ok", { unlimited_energy: true }));
  const ovrWarn = after(fuel("warn", { unlimited_energy: true }));
  const off = after(fuel("warn", { unlimited_energy: false }));
  check("6b. THE ENERGY OVERRIDE IS SAID ON IT, AND ALONE: under the override the button is the override's magenta whatever "
        + "the fuel state reads - nothing is monitored then - and the state's color is back the frame the override ends",
        () => ovr === "ovr" && ovrWarn === "ovr" && ovrOk === "ovr" && off === "warn",
        () => J({ ovr, ovrWarn, ovrOk, off }));
  const batt = after({ energy_type: "battery", battery_v: 23.1, battery_state: "critical", fuel_state: "ok" });
  const battOk = after({ energy_type: "battery", battery_v: 25.9, battery_state: "ok", fuel_state: "critical" });
  const litersOnly = after({ fuel_l: 12, fuel_state: "warn", battery_state: "critical" });
  check("6c. A BATTERY HULL IS READ BY ITS BATTERY STATE, a fuel hull by its fuel state - the same test the pill makes (a "
        + "frame that says fuel, or carries liters)",
        () => batt === "critical" && battOk === "" && litersOnly === "warn",
        () => J({ batt, battOk, litersOnly }));
  const frame = grab("onState");
  check("6d. ... AND IT IS ASKED ON EVERY TELEMETRY FRAME, beside the pill's own override color",
        () => /\n  \$\("#battPill"\)\.classList\.toggle\("ovr", !!st\.unlimited_energy\);\n  engBtnState\(st\);/.test(frame));
}

// ── 7. the Engineering card's readings, with no run ────────────────────────────────────────────────────────────────
{
  const CARD_FN = grab("updateMissionCard");
  const drive = (o) => {
    const w = { calls: [], errors: [], block: { style: { display: "flex" } } };
    const S = { status: { srpm: 900, fuel_l: 100 }, run: "idle" };
    // eslint-disable-next-line no-new-func
    const fn = new Function("$", "S", "runRoute", "nogo", "fillShaftRow", "renderFuelRows", "console",
      '"use strict";\n' + CARD_FN + "\nreturn updateMissionCard;")(
      (sel) => (sel === "#v_mission" ? w.block : null), S, null, { busy: false },
      (st) => { w.calls.push(["shaft", st === S.status]); },
      () => { w.calls.push(["fuel"]); if (o && o.fuelThrows) throw new Error("test: the fuel rows threw"); },
      { error: (e) => w.errors.push(String(e && e.message)) });
    let threw = null;
    try { fn(); } catch (e) { threw = e.message; }
    return { calls: w.calls, errors: w.errors, block: w.block.style.display, threw };
  };
  const idle = drive(), faulted = drive({ fuelThrows: true });
  check("7. THE ENGINEERING CARD'S READINGS ARE WRITTEN WITH NO RUN IN PROGRESS: the card is up whether or not there is a "
        + "run, so with her idle and no route the shaft row is written from the frame's own status and the fuel and RTH "
        + "point rows are written - each once - while the Mission Status card's Run block is hidden",
        () => same(idle.calls, [["shaft", true], ["fuel"]]) && idle.block === "none" && idle.threw === null,
        () => J(idle));
  check("7b. A FAULT IN THE FUEL ROWS IS CAUGHT THERE: it is reported, and the Run block is still put away",
        () => faulted.threw === null && same(faulted.errors, ["test: the fuel rows threw"]) && faulted.block === "none",
        () => J(faulted));
  const body = CARD_FN, at = (s) => body.indexOf(s), count = (s) => body.split(s).length - 1;
  check("7c. ... AND ONCE A CALL, a run or none: each is called in one place, before the Run block decides whether it has "
        + "anything to show",
        () => count("fillShaftRow(") === 1 && count("renderFuelRows(") === 1 && at("if(!active) return;") > 0
              && at("fillShaftRow(st);") > 0 && at("fillShaftRow(st);") < at("if(!active) return;")
              && at("try{ renderFuelRows(); }catch") > 0 && at("try{ renderFuelRows(); }catch") < at("if(!active) return;"),
        () => J({ shaft: [count("fillShaftRow("), at("fillShaftRow(st);")], fuel: [count("renderFuelRows("), at("try{ renderFuelRows(); }catch")], gate: at("if(!active) return;") }));
}

// ── 8. the Time rows follow a speed changed on the Engineering card ────────────────────────────────────────────────
{
  const m = /document\.querySelectorAll\(("#pp_rules input, [\s\S]*?)\)\n  \.forEach\(el => el\.addEventListener\("change", \(\) => pathReadings\(\)\)\);/.exec(H);
  // eslint-disable-next-line no-new-func
  const selectors = m ? String(new Function("return " + m[1] + ";")()).split(",").map((s) => s.trim()) : [];
  const speeds = ENG.slice(ENG.indexOf('id="eng_speeds"'));
  check("8. THE TABS' TIME ROWS ARE READ AGAIN WHEN A SPEED ON THE ENGINEERING CARD CHANGES: they are lengths at the Transit "
        + "speed, so the listener that reads the Path planning card's readings again watches the Engineering card's Speeds "
        + "section too - which holds all six settings",
        () => selectors.includes("#eng_speeds input") && selectors.includes("#eng_speeds select") && selectors.includes("#pp_rules select")
              && ["sp_spd_survey", "sp_spd_turn", "sp_spd_transit", "sp_nowake", "sp_harbor_kn", "sp_harbor_m"].every((id) => speeds.includes('id="' + id + '"')),
        () => J(selectors));
}

// ── 9. the words ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const MORE_NAV = "&#10;More: Operations manual 4.8 The Navigation card", MORE_ENG = "&#10;More: Operations manual 4.9 The Engineering card";
  const WHERE = "Where this card lives while the controls window is open: on the chart, or in the controls window with the other cards. One place at a time.";
  const WORDS = [
    ["the Navigation card's head", NAV, '<span>NAVIGATION</span><button class="ctl small statwhere" id="navWhere" title="' + WHERE + MORE_NAV + '">TO CONTROLS</button><span class="vclose" id="navClose" title="Close this card. The NAV button brings it back.' + MORE_NAV + '">&times;</span>'],
    ["the Engineering card's head", ENG, '<span>ENGINEERING</span><button class="ctl small statwhere" id="engWhere" title="' + WHERE + MORE_ENG + '">TO CONTROLS</button><span class="vclose" id="engClose" title="Close this card. The ENG button brings it back.' + MORE_ENG + '">&times;</span>'],
    ["the NAV button", CONTROLS, 'id="navBtn" title="Show or hide the Navigation card: her speed and course over the ground, her heading, pitch and roll, and the set with her crab angle.' + MORE_NAV + '">NAV<'],
    ["the ENG button", CONTROLS, 'id="engBtn" title="Show or hide the Engineering card: fuel or battery, shaft, RTH point and the speeds she is run at. Its edge is magenta under the energy override, amber or red on low fuel.' + MORE_ENG + '">ENG<'],
    ["the course's tip", NAV, 'title="Course over ground — the direction the boat is actually tracking (differs from heading by the crab angle when wind/waves set it off its bow line).' + MORE_NAV + '"><span class="vk">COG</span>'],
    ["the rudder's tip", NAV, 'title="Rudder angle, and the side it is put over to. In the simulator it is the share of her turn rate in use, of the rudder limit in the vessel file.' + MORE_NAV + '"><span class="vk">Rudder</span>'],
    ["the pitch's tip", NAV, 'title="Vessel pitch (bow up +). In the sim, driven by the sea state (head seas pitch most).' + MORE_NAV + '"><span class="vk">Pitch</span>'],
    ["the roll's tip", NAV, 'title="Vessel roll (starboard down +). In the sim, driven by the sea state (beam seas roll most).' + MORE_NAV + '"><span class="vk">Roll</span>'],
    ["the current row names the Navigation card's set", VCARD, "A model prediction: the Navigation card's Set / crab is what she is actually fighting.&#10;More: Operations manual 7.4 Wind and sea"],
    ["the Survey tab's section, renamed", PATH, 'title="The lead-in and lead-out, and the turn shape - set for a hull and a sensor, then mostly left. Click to fold or open.&#10;More: Operations manual 9.2 Adjusting the pattern"><span>Lead and turns</span>'],
    ["the Transit tab's Time row", PATH, 'id="tr_time" style="color:var(--ink);" title="The drawn length at the Transit speed (the Engineering card), through the water - current and wind change it'],
    ["the Passage tab's Time row", PATH, 'id="ps_time" style="color:var(--ink);" title="That length at the Transit speed (the Engineering card), through the water'],
    ["the Go-To tab's Time row", PATH, 'id="gt_time" style="color:var(--ink);" title="The straight-line range at the Transit speed (the Engineering card).'],
    ["the Time rows on a hull ordered over the ground", H, 'if(trT) trT.title = "The drawn length at the Transit speed (the Engineering card), "'],
    ["... and the Passage tab's", H, 'if(psT) psT.title = "That length at the Transit speed (the Engineering card), "'],
    ["the override's note", H, '+ "(the Engineering card\'s RTH point row says what it watches).");'],
  ];
  const missing = WORDS.filter(([, where, text]) => !where.includes(text)).map(([what]) => what);
  check("9. THE WORDS, one exact list: the two cards' heads with their switch and their x, the two buttons, the rudder's tip, the three tips that came off the "
        + "top status bar and now name the Navigation card's section, the Mission Status card's Current row naming the "
        + "Navigation card's set, the Survey tab's section renamed 'Lead and turns', every Time row saying the Transit "
        + "speed is the Engineering card's, and the override's note naming the Engineering card's RTH point row - and "
        + "nothing in the page still says the Transit speed is Route rules'",
        () => missing.length === 0 && !/Transit speed \(Route rules\)/.test(H),
        () => "missing: " + (missing.join("; ") || "none") + "; Route rules still named: " + /Transit speed \(Route rules\)/.test(H));
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED of " + ran : "\nall " + ran + " checks passed");
process.exit(fails ? 1 : 0);
