// tests/ui_split.js - the two-window split: what is bridged, and what belongs where.
//
// Two things this guards, one of them an operator decision.
//
// 1. THE REGISTRATION LISTS MUST RESOLVE. The split works by naming selectors in three
//    places - UI_BRIDGED (mirrored to the controls window), UI_CARD_TITLES (wrapped as a
//    draggable card there), and the injected controls-window CSS. A selector that no longer
//    matches anything fails SILENTLY: the panel simply stops mirroring, or stops being
//    hidden, and nothing anywhere says so. The maintainer notes have claimed "every bridged
//    selector resolves" since the port - as a sentence somebody checked once. This makes it
//    a test.
//
// 2. THE VESSEL-STATUS CARD BELONGS TO THE CHART WINDOW (Andy, 2026-08-02). It used to be
//    bridged, so the SAME card appeared in BOTH windows - "VESSEL STATUS" on the chart, and
//    a "Vessel" card in the controls window with nine rows trimmed out to stop it echoing
//    the top status bar. Two copies of one card is not a second view, it is a second place
//    to look. The chart window has the card, the top bar has the quick read, the controls
//    window is the toolbar. Her speed, heading, course, pitch and roll and the energy pill
//    left the top status bar for the Navigation and Engineering cards on the operator's
//    word of 2026-12-24 (tests/status_cards.js); the bar keeps the five readouts no card shows.
//
//   node tests/ui_split.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// These are SOURCE-SHAPE assertions, like the move-grip draw order: which window a card
// renders in is not observable without standing up two real browser windows, and the
// regression this guards is precisely an entry in a list. A future port from the sibling
// console - which arranges its own windows differently - is exactly how #vcard would get
// re-added without anyone noticing.
//
// PROVEN BY MUTATION (verified by mutation, not assumed): put "#vcard" back in UI_BRIDGED and 5 fails;
// back in UI_CARD_TITLES and 6 fails; drop the controls-window hide rule and 7 fails; add
// "#vcard" to the ui-split hide list, which would strip it from the CHART window too, and 8
// fails. Break any bridged selector and 2 fails; any card title and 3; any id in the
// injected CSS and 4. Give .rsz a fixed `display` and 11 fails. Drop the vessel card from
// the registry and 12 fails. Save only through the ResizeObserver, with no mouseup, and 13
// fails. Persist any inline size rather than only a changed one and 14 fails.
//
// NOTE: this suite evaluates page code SLOPPY - a direct eval, so the page's function declarations bind into this
// file. The page itself is <script type="module">, which runs STRICT: an assignment to an undeclared name passes
// here and throws in the page. tests/page_strict.js parses the page and its modules as strict modules; that runtime
// difference is not checked anywhere.

// --- crash guard: a throw outside a check() must still REPORT ------------------------
// check() turns a throw inside its own thunk into a failed check. Scenario SETUP is not
// inside one - building a world, eval-ing page code, awaiting a fetch - and a throw there
// would kill the process before a single FAIL line printed. "No FAIL lines" and "the
// process died" are indistinguishable to anything reading stdout, so a mutation that
// crashes this suite would score as SURVIVED. Report it instead, in the normal format.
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

// ASV_HTML points this at a SIDECAR copy for a mutation run - without it a sweep writes
// its mutants to a file this suite never reads and scores every one as SURVIVED (audited
// 2026-09-21: 21 of the 53 suites reading this page had no override).
const H = fs.readFileSync(process.env.ASV_HTML
                || path.join(__dirname, "..", "static", "asv.html"), "utf8");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  console.log((cond ? "  ok   " : "  FAIL ") + name + (detail ? "   [" + detail + "]" : ""));
  if (!cond) fails++;
}

// Everything the document actually defines.
const IDS = new Set(H.match(/\bid="[^"]+"/g).map(s => s.slice(4, -1)));
const CLASSES = new Set();
(H.match(/\bclass="[^"]+"/g) || []).forEach(c => c.slice(7, -1).split(/\s+/).forEach(w => w && CLASSES.add(w)));
const resolves = sel => sel[0] === "#" ? IDS.has(sel.slice(1))
                 : sel[0] === "." ? CLASSES.has(sel.slice(1)) : false;

function block(name) {
  const i = H.indexOf("const " + name);
  if (i < 0) throw new Error("test setup: " + name + " not found (renamed?)");
  return H.slice(i, H.indexOf(";", i));
}
const bridged = (block("UI_BRIDGED").match(/"([.#][A-Za-z0-9_-]+)"/g) || []).map(s => s.slice(1, -1));
const titles  = (block("UI_CARD_TITLES").match(/"([.#][A-Za-z0-9_-]+)"\s*:/g) || []).map(s => s.match(/"([^"]+)"/)[1]);

// The injected controls-window stylesheet, as one string.
const cssStart = H.indexOf('const s = document.createElement("style"); s.textContent =');
const cssEnd = H.indexOf("document.head.appendChild(s);", cssStart);
const CSS = H.slice(cssStart, cssEnd);
const cssIds = [...new Set((CSS.match(/#[A-Za-z][A-Za-z0-9_-]*/g) || [])
  .filter(x => !/^#[0-9a-fA-F]{3,8}$/.test(x)))];        // drop color literals

console.log("UI split — the registration lists must resolve, and the card belongs on the chart:");

check("1. all three registration surfaces were found",
      bridged.length > 5 && titles.length > 5 && cssIds.length > 5,
      bridged.length + " bridged, " + titles.length + " titled, " + cssIds.length + " ids in CSS");

const badB = bridged.filter(s => !resolves(s));
check("2. every UI_BRIDGED selector resolves in the DOM",
      badB.length === 0, badB.length ? badB.join(", ") : bridged.length + " checked");
const badT = titles.filter(s => !resolves(s));
check("3. every UI_CARD_TITLES key resolves in the DOM",
      badT.length === 0, badT.length ? badT.join(", ") : titles.length + " checked");
const badC = cssIds.filter(s => !resolves(s));
check("4. every #id in the injected controls-window CSS resolves",
      badC.length === 0, badC.length ? badC.join(", ") : cssIds.length + " checked");

// 5-8. THE OPERATOR'S DECISION. The card is not mirrored, not wrapped, hidden in the
// controls window - and NOT in the ui-split hide list, which is what keeps it on the chart.
check("5. the vessel-status card is NOT bridged to the controls window",
      !bridged.includes("#vcard"), "one card, one place to look");
check("6. ... and is NOT wrapped as a controls-window card",
      !titles.includes("#vcard"));
check("7. ... and IS hidden there outright",
      /body\.ui-controls #vcard\{display:none!important;\}/.test(CSS.replace(/\s+/g, " ")),
      "same page under ?panel=controls, so it is hidden rather than removed");

// 8. The other half, and the easy mistake: hiding it on the CHART window instead. The
// ui-split list strips the toolbar and panels from the chart window while the controls
// window is alive - the vessel card must never join it.
const splitLine = (CSS.match(/body\.ui-split [^"]*/g) || []).join(" ");
check("8. ... and never added to the ui-split list, which would strip it from the CHART",
      !/body\.ui-split #vcard\b/.test(splitLine),
      "the chart window is where it lives");

// 22-25. THE ALERTS CARD (Andy, 2026-09-28: "The pop-up alert messages are blocking each other or covering
// standing messages at the bottom center of the chart screen above the tool bar. Create a new card for this
// information and place it in the controls window with an option to put it in the chart window."). The guard bar,
// the standing banner and the flash note keep their ids and move INTO one card; the card is bridged and wrapped in
// the controls window, hidden on the chart while that window is alive and the choice says controls, hidden in the
// controls window when the choice says chart - and never in the ui-split list, which would strip it from the chart.
const cardStart = H.indexOf('<div class="vcard alertcard" id="alertCard">'), cardEnd = H.indexOf("\n  </div>\n", cardStart);
const CARD_HTML = cardStart >= 0 ? H.slice(cardStart, cardEnd) : "";
check("22. the alerts card exists and holds the guard bar, the banner and the note - the three message surfaces, one home",
      cardStart >= 0 && /id="guardBar"/.test(CARD_HTML) && /id="encbanner"/.test(CARD_HTML) && /id="note"/.test(CARD_HTML)
      && /id="alertWhere"/.test(CARD_HTML) && /id="alertRecent"/.test(CARD_HTML) && /id="alertNone"/.test(CARD_HTML)
      && (H.match(/id="guardBar"/g) || []).length === 1 && (H.match(/id="encbanner"/g) || []).length === 1 && (H.match(/ id="note"/g) || []).length === 1,
      cardStart >= 0 ? "card at " + cardStart + ", " + CARD_HTML.length + " chars" : "no #alertCard in the page");
check("23. ... it is bridged to the controls window and wrapped as a card there, and the three surfaces are no longer hidden there outright",
      bridged.includes("#alertCard") && titles.includes("#alertCard")
      && !/body\.ui-controls \.guardbar/.test(CSS) && !/body\.ui-controls \.encbanner/.test(CSS) && !/body\.ui-controls #note\b/.test(CSS),
      "bridged " + bridged.includes("#alertCard") + ", titled " + titles.includes("#alertCard"));
check("24. ... in ONE place: hidden on the chart only while a controls window is alive AND the choice says controls; hidden in the controls window only when the choice says chart; never in the ui-split list",
      /body\.ui-main\.ui-split\.alerts-in-controls #alertCard\{display:none!important;\}/.test(CSS.replace(/\s+/g, " "))
      && /body\.ui-controls\.alerts-on-chart #alertCard\{display:none!important;\}/.test(CSS.replace(/\s+/g, " "))
      && !/body\.ui-split #alertCard\b/.test(splitLine)
      && /localStorage|lsGet\(ALERT_WHERE_KEY/.test(H.slice(H.indexOf("function alertWhere"), H.indexOf("function alertWhere") + 400))
      && /addEventListener\("storage"/.test(H),
      "the choice is one localStorage key both windows read; a change in either window reaches the other through the storage event");
check("25. ... and on the chart it is resizable and draggable like every other card, laid out inside as a stack (no absolute placement left on the three surfaces)",
      /sel:"#alertCard"/.test(H) && /makeDraggablePanel\(\$\("#alertCard"\), \$\("#alertHead"\)/.test(H)
      && /\.alertcard \.guardbar,\.alertcard \.encbanner,\.alertcard \.note\{position:static/.test(H),
      "registered in RESIZABLE_CARDS, dragged by its head, the surfaces static inside it");

// 9. The top status bar carries the readouts no card shows. The readings that left it for the Navigation and
// Engineering cards (the operator, 2026-12-24) are tests/status_cards.js's subject.
const BAR_HTML = H.slice(H.indexOf('<div class="topbar">'), H.indexOf('<div class="controls">'));
const barPills = (BAR_HTML.match(/<b id="p_[a-z_0-9]+"/g) || []).map(s => s.slice(7, -1));
check("9. the top status bar carries its own quick-read pills: her position, home, the waypoint, the units and the time",
      barPills.join(",") === "p_pos,p_home,p_wpt,p_units,p_time",
      barPills.join(", "));

// 10-13. RESIZABLE CARDS - ONE MECHANISM, not a special case per card.
// The vessel-status card was very nearly given a private resize with its own storage key
// and its own save path, sitting beside the .uicard mechanism that already did the same job
// in the controls window. Two mechanisms for one behavior is how they drift. These lock
// the shared one in place.
const RSZ = H.slice(H.indexOf(".rsz{"), H.indexOf(".vminipill{"));
check("10. there is a SHARED resizable-card class, not per-card CSS",
      /resize:both/.test(RSZ) && /overflow:auto/.test(RSZ)
      && /\.rsz > :first-child\{position:sticky/.test(RSZ),
      "resize + scroll container + sticky header, once");
check("11. ... and it is DISPLAY-AGNOSTIC — cards are shown as block AND as flex",
      !/\.rsz\{[^}]*display:flex/.test(RSZ),
      "requiring one display value would no-op on half the cards");

const reg = H.slice(H.indexOf("const RESIZABLE_CARDS"), H.indexOf("function loadCardSizes"));
const regCards = (reg.match(/sel:"#([A-Za-z0-9_]+)"/g) || []).map(x => x.slice(6, -1));
// DERIVED, not counted. This asserted `regCards.length >= 10` and broke the day the ENV
// card was deleted - the registry was still complete, the magic number had just gone
// stale. The real property is that every panel the PAGE defines is registered, so the
// check reads the panel ids out of the markup: a new card fails this the day it is
// added, and a deleted one needs no edit here. Same rule as the hook's suite list and
// the manual's harness table - name the paths, don't count them.
const pagePanels = [...H.matchAll(/<div class="panel" id="([A-Za-z0-9_]+)"/g)].map(m => m[1]);
const unregistered = pagePanels.filter(id => !regCards.includes(id));
// A BOOLEAN, not a thunk: this file's check() reads `cond` directly rather than calling
// it, so an arrow function here is an object, an object is truthy, and the check passes
// no matter what the page says. Mine did exactly that until an injected unregistered
// panel failed to fail it.
check("12. every panel the page defines is in the resizable registry, vessel card included",
      regCards.includes("vcard") && pagePanels.length > 0 && unregistered.length === 0,
      regCards.length + " registered vs " + pagePanels.length + " panels in the page" +
      (unregistered.length ? "; NOT registered: " + unregistered.join(", ") : ""));

// 13. THE SAVE MUST NOT DEPEND ON RENDERING. A ResizeObserver is delivered with the
// rendering steps, and an occluded window has those suspended - measured in a hidden pane:
// it does not fire at all, not even on attach. Same trap that froze the window-split mirror
// when it used requestAnimationFrame. mouseup and beforeunload are event-driven and land
// whatever the window is doing. BOTH windows are checked: the controls window's own layout
// save had the identical gap.
check("13. the size save is event-driven in BOTH windows, not only observer-driven",
      H.indexOf('window.addEventListener("mouseup", saveCardSizesSoon)') >= 0
      && H.indexOf('window.addEventListener("beforeunload", saveCardSizes)') >= 0
      && H.indexOf('window.addEventListener("mouseup", uiSaveSoon)') >= 0,
      "chart window + controls window both get a mouseup trigger");

// 14. A stored DEFAULT would override a changed default forever - the same shape as the
// mission buffer that undercut a vessel's own floor. Only a size that differs from what the
// markup authored is persisted.
check("14. only an operator-CHANGED size is persisted, never the authored default",
      H.indexOf("rszDefW") >= 0 && H.indexOf("rszDefH") >= 0
      && /w === \(el\.dataset\.rszDefW \|\| ""\)/.test(H),
      "compared against the authored default, not inferred from gestures");

// --- 15-17. A CARD MAY NOT GROW PAST THE SCREEN --------------------------- //
// `max-width:96vw` had always said so for width. Height had no cap at all, so a card sized
// by its CONTENT ran off the bottom: 40 AIS contacts made the traffic card 797 px tall in a
// 720 px viewport, with the rest of the list unreachable. Measured, before and after.
check("15. the chart-window card declares a viewport HEIGHT cap, as it always did for width",
      /\.rsz\{[^}]*max-height:\s*\d+vh/.test(H) && /\.rsz\{[^}]*max-width:\s*96vw/.test(H),
      (H.match(/\.rsz\{[^}]*\}/) || ["(rule not found)"])[0].slice(0, 92));

// The controls window resizes the .uicard WRAPPER instead, and it was uncapped for the same
// reason - two rules for one job is how one of them gets forgotten.
check("16. ... and so does the controls-window wrapper, which is what resizes there",
      /body\.ui-controls \.uicard\{[^"]*max-height:\s*\d+vh/.test(H),
      "the .uicard wrapper is the resizable element in that window");

// THE TRAP THIS WOULD OTHERWISE FALL INTO. makeCardsResizable used to write
// el.style.maxHeight = "none" on restore and on mousedown, to release "the default height
// cap". No card has ever carried a card-level max-height - those live on the BODIES, which
// .rszbody already overrides - so it released nothing and was dead. It was harmless only
// while .rsz had no cap: an inline `none` beats a stylesheet rule, so the first mousedown on
// any card would have uncapped it permanently. A viewport cap is not the operator's to
// release, exactly like max-width, so those writes are gone rather than pointed elsewhere.
check("17. nothing writes an inline maxHeight, which would defeat the cap on first touch",
      !/style\.maxHeight\s*=/.test(H),
      "inline beats the stylesheet — one mousedown and the cap would be gone for good");

// --- 18-22. A UICARD MUST STAY REACHABLE ---------------------------------- //
// The SURV card "did not properly resize and occasionally locked to the right side"
// - ONE bug: wrapUICards restored a saved position VERBATIM, so a layout saved on a
// bigger window put the card past the right edge, where its resize handle (far
// corner) leaves the screen first and its grip follows. The chart pop-outs got this
// fix in 2aef779; the controls window's parallel mechanism never did - the standing
// cost of a parallel mechanism. These checks pin the SAME three properties the
// chart's clamp keeps: clamp on restore, clamp during drag, stored layout never
// rewritten by a clamp (display-only). Five mutations RUN, 5/5 caught, each by
// exactly the check written for it (18-22; the shipped bug restored is U1/19).
// the grab() extractor, as in ais_table.js - brace-matched function source from H
function grab(name){
  const start = H.indexOf("function " + name + "(");
  if(start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for(;;){ const c = H[k]; if(c === "{") depth++; else if(c === "}"){ depth--; if(!depth) break; } k++; }
  return H.slice(start, k + 1);
}
const CLAMP = grab("clampUICard");
const WRAP = grab("wrapUICards"), UISAVE = grab("saveUILayout"), UIDRAG = grab("makeUIDraggable");
const MINVIS = (H.match(/const UICARD_MIN_VIS = (\d+);/) || [0, "0"])[1];   // the real constant, not a copy
const cl = new Function("innerWidth", "innerHeight", "const UICARD_MIN_VIS=" + MINVIS + ";" + CLAMP + "; return clampUICard;")(1280, 720);
check("18. clampUICard: far-right restores land reachable, never off-screen",
      cl(2400, 40).left === 1280 - 120 && cl(2400, 40).top === 40
      && cl(-50, -50).left === 0 && cl(-50, -50).top === 0
      && cl(100, 5000).top === 720 - 28,
      "seeded 2400px in a 1280px window restored at 1160 - measured live");
check("19. the restore path places THROUGH the clamp and remembers the stored layout",
      /placeUICard\(card, parseFloat\(rl\), parseFloat\(rt\)\)/.test(WRAP)
      && /dataset\.storedLeft=rl/.test(WRAP) && /dataset\.storedTop=rt/.test(WRAP),
      "a stale big-monitor position must stay reachable AND stay stored");
check("20. the clamp is DISPLAY-ONLY: a save prefers the STORED value while it stands",
      /dataset\.storedLeft \|\| card\.style\.left/.test(UISAVE)
      && /dataset\.storedTop\s+\|\| card\.style\.top/.test(UISAVE),
      "a beforeunload after a silent clamp must not bake 1160 over the parked 2400");
check("21. a DRAG clamps every move and makes the operator's placement the truth",
      /const mv=ev=>\{ placeUICard\(card/.test(UIDRAG)
      && /delete card\.dataset\.storedLeft/.test(UIDRAG),
      "the grip can never be dragged off-screen; a re-place clears the stored value");
check("22. a window RESIZE re-derives from the STORED layout, never the DOM",
      /addEventListener\("resize"/.test(WRAP)
      && /dataset\.storedLeft\|\|card\.style\.left/.test(WRAP),
      "re-clamping the clamped would RATCHET: shrink then grow strands the card");

// ── 24. A MIRRORED ELEMENT THAT IS ITSELF A BUTTON ───────────────────────────────────────────────────────────────────────
// The controls window relays a click by the id of the element clicked, and passes by an element that is a mirrored root:
// a root is a container of controls as a rule. One that is a control itself (the AIS chip, the NOTICES pill) has to be
// named in UI_BUTTON_ROOTS, or a click on it in that window does nothing at all - the chip did nothing there.
{
  const list = (re) => ((H.match(re) || [0, ""])[1].match(/"#[A-Za-z_]\w*"/g) || []).map((s) => s.slice(2, -1));
  const roots = list(/const UI_BRIDGED = \[([\s\S]*?)\];/), buttons = list(/const UI_BUTTON_ROOTS = \[([^\]]*)\];/);
  // a root the page binds a click to directly: $("#id").onclick = ..., or const x = $("#id") ... x.onclick (the pill)
  const clicked = roots.filter((id) => new RegExp('\\$\\("#' + id + '"\\)\\.onclick\\s*=').test(H)
                                       || new RegExp('<div class="vminipill" id="' + id + '"').test(H));
  const unnamed = clicked.filter((id) => !buttons.includes(id));
  check("24. every mirrored root that is itself a button is named in UI_BUTTON_ROOTS, so its click is relayed to the chart",
        clicked.includes("aisReopen") && clicked.includes("ntmReopen") && unnamed.length === 0
        && buttons.every((id) => roots.includes(id))
        && /if\(\(UI_BRIDGED\.includes\("#"\+el\.id\) && !UI_BUTTON_ROOTS\.includes\("#"\+el\.id\)\)/.test(H),
        "clicked roots: " + clicked.join(", ") + " - not named: " + (unnamed.join(", ") || "none"));
  // WHERE THEY STAND IN THE CONTROLS WINDOW: the strip between the button column (to 52 px) and the first card's default
  // place (190 px), one under the other - at 190 px the chip lay under the Alerts card and could not be clicked.
  const at = (id) => { const m = H.match(new RegExp("body\\.ui-controls #" + id + "\\{position:fixed!important;left:(\\d+)px!important;top:(\\d+)px!important;"));
                       return m ? { left: +m[1], top: +m[2] } : null; };
  const chip = at("aisReopen"), pill = at("ntmReopen");
  check("24b. the chip and the pill stand left of the first card in the controls window, one clear under the other",
        !!chip && !!pill && chip.left >= 56 && chip.left + 50 <= 190 && pill.left >= 56 && pill.left < 190
        && Math.abs(chip.top - pill.top) >= 28,
        JSON.stringify({ chip, pill }));
}

// ── 26. WHICH CARD IS IN FRONT (2026-12-25) ───────────────────────────────────────────────────────────────
// Every card of the controls window had one level, so of two that overlapped the one later in the page covered the
// other for good. The Navigation and Engineering cards, sent to that window, took the two tiles after the Notices
// card's and lay over its list: "Notice to Mariners has disappeared." Now a card that comes up, or is pressed, is
// brought to the front and stays there, and a chip pressed for a card that is up but covered brings the card up
// rather than closing it.
{
  const decl = (name) => { const i = H.indexOf("const " + name); if (i < 0) throw new Error("test setup: " + name + " not found");
                           return H.slice(i, H.indexOf(";", i) + 1); };
  const card = (sel, x, y, w, h) => ({ sel, style: { display: "block" }, dataset: { for: sel },
    getBoundingClientRect: () => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h }) });
  /** The page's stacking code over a list of cards, in page order. */
  const world = (cards) => {
    const document = { querySelectorAll: (q) => (q === ".uicard" ? cards : []),
                       querySelector: (q) => { const m = /^\.uicard\[data-for='([^']+)'\]$/.exec(q); return m ? (cards.find((c) => c.sel === m[1]) || null) : null; } };
    return new Function("document", decl("UICARD_Z") + "\nlet uiFrontStack = [];\n" + decl("UI_CHIP_CARDS") + "\n"
      + grab("uiCardFront") + "\n" + grab("uiCardCovered") + "\n" + grab("uiChipFronts")
      + "\nreturn { uiCardFront, uiCardCovered, uiChipFronts, UI_CHIP_CARDS, UICARD_Z, UICARD_FRONT_Z };")(document);
  };
  const z = (cards) => cards.map((c) => c.style.zIndex === undefined ? "-" : c.style.zIndex);

  // the order a press makes: the latest on top, the ones before it in the order they were brought up, the rest as ruled
  const a = card("#a", 0, 0, 100, 100), b = card("#b", 0, 0, 100, 100), c = card("#c", 0, 0, 100, 100), d = card("#d", 0, 0, 100, 100);
  const s = world([a, b, c, d]);
  s.uiCardFront(a); s.uiCardFront(b); s.uiCardFront(c);
  const first = z([a, b, c, d]);
  s.uiCardFront(a);
  const again = z([a, b, c, d]);
  s.uiCardFront(a);
  const twice = z([a, b, c, d]);
  check("26. A CARD BROUGHT TO THE FRONT IS ABOVE EVERY OTHER, and the ones brought up before it keep their order under "
        + "it: three in turn stand 21, 22, 23; the first again goes on top and the other two close up; a card nobody "
        + "touched keeps the rule's level",
        s.UICARD_Z === 20 && s.UICARD_FRONT_Z === 21 && JSON.stringify(first) === '[21,22,23,"-"]'
        && JSON.stringify(again) === '[23,21,22,"-"]' && JSON.stringify(twice) === '[23,21,22,"-"]',
        JSON.stringify({ first, again, twice }));

  // what "covered" is
  const under = card("#ntmCard", 100, 100, 300, 200), later = card("#navCard", 150, 150, 200, 200);
  const apart = card("#engCard", 500, 100, 100, 100), touching = card("#rocPanel", 400, 100, 100, 100);
  const earlier = card("#pathPanel", 50, 50, 200, 200), hidden = card("#tilesPanel", 100, 100, 300, 200);
  hidden.style.display = "none";
  const w1 = world([earlier, under, later, apart, touching, hidden]);
  const plain = { under: w1.uiCardCovered(under), later: w1.uiCardCovered(later), apart: w1.uiCardCovered(apart), earlier: w1.uiCardCovered(earlier) };
  const w2 = world([earlier, under, apart, touching, hidden]);          // nothing later lies over it
  const clear = w2.uiCardCovered(under);
  const w3 = world([earlier, under, later]);
  w3.uiCardFront(under);
  const fronted = { under: w3.uiCardCovered(under), later: w3.uiCardCovered(later) };
  check("26b. A CARD IS COVERED BY ONE THAT IS SHOWING, OVERLAPS IT AND STANDS ABOVE IT - a higher level, or the same "
        + "level and later in the page: not by a card apart from it, one whose edge only touches its own, one earlier "
        + "in the page, or one that is hidden; and once it is brought to the front, the card that covered it is the "
        + "one covered",
        plain.under === true && plain.later === false && plain.apart === false && plain.earlier === true && clear === false
        && fronted.under === false && fronted.later === true,
        JSON.stringify({ plain, clear, fronted }));

  // the chip: brings a covered card up and ends the press; otherwise the press goes on to the chart
  const under4 = card("#ntmCard", 100, 100, 300, 200), later4 = card("#navCard", 150, 150, 200, 200);   // a window of its own
  const w4 = world([earlier, under4, later4]);
  const took = w4.uiChipFronts("ntmBtn"), after = z([earlier, under4, later4]), nowCovered = w4.uiCardCovered(under4);
  const second = w4.uiChipFronts("ntmBtn");                      // in front now: the press is the chart's, to close it
  const shut = card("#ntmCard", 100, 100, 300, 200); shut.style.display = "none";
  const later5 = card("#navCard", 150, 150, 200, 200);
  const w5 = world([shut, later5]);
  const closed = w5.uiChipFronts("ntmBtn"), untouched = z([shut, later5]);
  const others = [w4.uiChipFronts("aisBtn"), w4.uiChipFronts("clear"), w4.uiChipFronts("srcBtn"), w4.uiChipFronts(undefined)];
  const relay = H.slice(H.indexOf('document.addEventListener("click", e=>{ if(!e.isTrusted) return;'));
  const asks = relay.indexOf("if(uiChipFronts(el.id)){ e.stopImmediatePropagation(); return; }");
  const posts = relay.indexOf('uiBus.postMessage({t:"ev", kind:"click", id:el.id});');
  check("26c. A CHIP PRESSED FOR A CARD THAT IS UP BUT COVERED BRINGS THE CARD TO THE FRONT, AND THE PRESS ENDS THERE: "
        + "relayed, it would close the card. A card in front, a card that is closed, a chip with no card of its own "
        + "and a card not in this window are the chart's press as before; the relay asks before it sends",
        took === true && JSON.stringify(after) === '["-",21,"-"]' && nowCovered === false && second === false
        && closed === false && JSON.stringify(untouched) === '["-","-"]' && others.every((x) => x === false)
        && asks > 0 && posts > asks,
        JSON.stringify({ took, after, nowCovered, second, closed, untouched, others, asks, posts }));

  // every chip named has a button in the column and a card the controls window wraps
  const chips = w4.UI_CHIP_CARDS;
  const column = H.slice(H.indexOf('<div class="controls">'), H.indexOf("</div>", H.indexOf('<div class="controls">')));
  const strays = Object.keys(chips).filter((id) => !new RegExp('<button class="ctl small" id="' + id + '"').test(column) || !titles.includes(chips[id]));
  // THE CARD EACH BUTTON WORKS, read off the page's own bindings: the first card the button's click handler names; the
  // Navigation and Engineering cards from STATUS_CARDS, which pairs each with its button; the NTM chip's from the
  // card its handler's ntmSetClosed shows through renderNtm. A chip named for another's card would raise the wrong one.
  const works = {};
  for (const id of ["linesBtn", "tilesBtn", "srcBtn", "rocBtn", "surveyBtn"]) {
    const bound = '$("#' + id + '").onclick =', i = H.indexOf(bound);
    works[id] = i < 0 ? null : ((/\$\("(#[A-Za-z]+)"\)/.exec(H.slice(i + bound.length, i + bound.length + 300)) || [])[1] || null);
  }
  for (const m of block("STATUS_CARDS").matchAll(/card: "(#[A-Za-z]+)", btn: "#([A-Za-z]+)"/g)) works[m[2]] = m[1];
  if (/ntmSetClosed\(!ntmClosed\(\)\);/.test(grab("ntmBtnPressed")) && /if\(chip\) chip\.onclick = ntmBtnPressed;/.test(grab("ntmStart")))
    works.ntmBtn = (/const card = \$\("(#[A-Za-z]+)"\)/.exec(grab("renderNtm")) || [])[1] || null;
  const sorted = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
  check("26d. every chip named for a card is a button of the control column, its card is one the controls window "
        + "wraps, and it is the card that button works on the chart: NTM, NAV, ENG, TILES, SURV, SRC, LINES and ROC",
        strays.length === 0 && Object.keys(chips).length === 8 && sorted(chips) === sorted(works),
        JSON.stringify({ chips, works, strays }));

  // a card that COMES UP is in front; the window's first sync fronts nothing
  const panels = { "#ntmCard": { shown: true }, "#navCard": { shown: false } };
  const wraps = { "#ntmCard": { style: {}, front: 0 }, "#navCard": { style: {}, front: 0 } };
  for (const sel in panels) panels[sel].closest = () => wraps[sel];
  const fronts = [];
  const sync = new Function("UIROLE", "UI_CARD_TITLES", "document", "getComputedStyle", "uiCardFront",
    grab("syncUICards") + "\nreturn syncUICards;")("controls", { "#ntmCard": "Notices", "#navCard": "Navigation", "#gone": "Gone" },
    { querySelector: (q) => panels[q] || null }, (p) => ({ display: p.shown ? "block" : "none" }), (cardEl) => fronts.push(cardEl));
  sync();
  const firstSync = [wraps["#ntmCard"].style.display, wraps["#navCard"].style.display, fronts.length];
  sync();
  const steady = fronts.length;
  panels["#navCard"].shown = true; sync();                       // sent to the controls window: it comes up
  const cameUp = [wraps["#navCard"].style.display, fronts.length, fronts[0] === wraps["#navCard"]];
  panels["#ntmCard"].shown = false; sync();
  panels["#ntmCard"].shown = true; sync();                       // closed, and opened again
  const reopened = [wraps["#ntmCard"].style.display, fronts.length, fronts[1] === wraps["#ntmCard"]];
  check("26e. A CARD THAT COMES UP IS BROUGHT TO THE FRONT - one sent to this window, one closed and opened again - "
        + "and nothing is at the window's first sync or while a card just stays up",
        JSON.stringify(firstSync) === '["block","none",0]' && steady === 0
        && JSON.stringify(cameUp) === '["block",1,true]' && JSON.stringify(reopened) === '["block",2,true]',
        JSON.stringify({ firstSync, steady, cameUp, reopened }));

  // a card pressed anywhere, or dragged by its grip, comes to the front and is left there at the drop
  const handlers = {};
  const grip = { addEventListener: (t, f) => { handlers["grip:" + t] = f; } };
  const dragged = { style: { zIndex: "" }, dataset: { storedLeft: "1px", storedTop: "2px" }, getBoundingClientRect: () => ({ left: 10, top: 10 }) };
  const pressedOn = [], docH = {};
  new Function("document", "placeUICard", "saveUILayout", "uiCardFront", grab("makeUIDraggable") + "\nreturn makeUIDraggable;")(
    { addEventListener: (t, f) => { docH[t] = f; }, removeEventListener: (t) => { delete docH[t]; } },
    () => {}, () => { pressedOn.push("saved"); }, (cardEl) => { pressedOn.push("front"); cardEl.style.zIndex = 23; })(dragged, grip);
  handlers["grip:mousedown"]({ button: 0, preventDefault() {}, clientX: 20, clientY: 20 });
  const during = dragged.style.zIndex;
  docH.mouseup();
  const dropped = dragged.style.zIndex;
  check("26f. A CARD DRAGGED BY ITS GRIP IS IN FRONT WHILE IT MOVES AND WHERE IT IS DROPPED (it fell back to the rule's "
        + "level at the drop before, under whatever lay there); and a press anywhere on a card brings it to the front",
        during === 23 && dropped === 23 && JSON.stringify(pressedOn) === '["front","saved"]'
        && /card\.addEventListener\("mousedown", \(\) => uiCardFront\(card\), true\);/.test(WRAP),
        JSON.stringify({ during, dropped, pressedOn }));
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)"
                  : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
