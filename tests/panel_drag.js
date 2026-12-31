// tests/panel_drag.js - the floating pop-out panels: ONE drag mechanism, and every
// panel registered on it correctly.
//
// WHY THIS EXISTS. Six panels - the vessel card, SURV, LINES, the AIS table, the SRC
// chart card and ROC - each carried its OWN hand-copied drag: a restore block, a
// mousedown, a window mousemove and a window mouseup. Six copies meant six handlers ran
// on every pointer move anywhere in the window, only for five of them to discover they
// were not dragging. It also meant the copies could drift, and one had:
//
//   * THE SRC CARD NEVER PERSISTED ITS POSITION. Its mouseup cleared the drag state and
//     saved nothing, so it was the one pop-out that forgot where the operator put it.
//     Nothing said so - the card simply reappeared at its authored corner next session,
//     which reads as "it does not remember" rather than "this is broken".
//
// That is the same shape as the resize mechanism the maintainer notes already record
// (see tests/ui_split.js 10-14): a per-card special case beside a general one that
// already did the job. The fix was one `makeDraggablePanel(el, head, opts)` plus a
// single `panelDrag` and ONE pair of window listeners.
//
//   node tests/panel_drag.js      # exit 0 = pass, 1 = fail   (stdlib Node, no deps)
//
// THE SECOND FAULT, reported live by Andy: THE VESSEL STATUS CARD WAS ABSENT FROM THE
// CHART. Not hidden, not broken - display:block and fully live, at a position saved when
// the window was bigger, sitting outside the viewport. The DRAG had always clamped to the
// chart; RESTORE never did, so a position from a larger window (or a second monitor) came
// back verbatim. The vessel card was the cruel case: placeVcard() puts its VESSEL reopen
// pill at the SAME coordinates, so the one control that brings the card back went off-screen
// with it and there was no way home. 12-20 cover the clamp; the clamp is DISPLAY-ONLY, so a
// card parked at the edge of a big monitor still returns there when the window is big again.
//
// THAT RESIDUAL IS NOW CLOSED. The pop-outs that start hidden were shown from SEVEN bare
// `style.display = ...` sites, so a panel restored while hidden kept the 0x0 sliver clamp
// and appeared with only a corner on the chart. showPanel(el, show, display) shows and
// re-clamps in one step, in that order. 21-23 keep it that way. Verified live: every keyed
// pop-out seeded at {4000,3000} while hidden now reveals FULLY inside the chart, with the
// stored position untouched.
//
// THE ALERTS CARD LOCKED TO THE LEFT (Andy, 2026-09-29: "The alert card when on the chart
// browser window locks to the left of the frame and cannot be moved around. also, not all the
// lines wrap"). The card is authored centered, left:50% plus translateX(-50%), and the drag
// released its bottom anchor but never the translate - so it was drawn half its own width left
// of where the drag and the clamp put it, and its width:auto grew it to the room right of its
// left edge. 28-31: the translate released on both paths (the page's own drag code, run against
// a model of the card's CSS), a width that does not move with the card, every line wrapping,
// and a position key that no longer reads v1's centers as left edges. Verified live first on a
// throwaway console: a 100 px drag right from 400 put the card's left edge at 51, not 500.
//
// Most of these are SOURCE-SHAPE assertions, in the house style of tests/ui_split.js: which
// listener a browser calls is not observable from Node, and the regression this guards is
// precisely a registration going missing or losing an option. The live behavior WAS
// verified separately in a real browser - all six panels dragged, landed, persisted,
// released their anchors and restored across a reload, and the three close buttons
// refused to start a drag while a plain header still did.
//
// PROVEN BY MUTATION (verified by mutation, not assumed): drop the SRC card's `key` and 6 fails - that
// is the original defect restored. Drop LINES' `unanchor` and 7 fails; drop the AIS
// `ignore` and 8 fails. Point two panels at the same storage key and 5 fails. Re-add a
// second window mousemove that reads panelDrag and 2 fails. Leave a per-panel drag
// variable behind and 3 fails. Make the helper restore a position without releasing the
// anchor, or stop releasing it during the drag, and 9 fails. Persist on something other
// than mouseup and 10 fails. Remove the missing-element guard and 11 fails.
// The clamp, same way: strip it from the restore path and 18 fails (the reported fault
// restored); feed placePanel the element's on-screen position instead of the stored one and
// 19 fails (the ratchet); clamp only negatives and 13 fails; drop the 0x0 sliver rule and 15
// fails; widen the assumed panel size and 12 fails; measure before showing in placeVcard and
// 20 fails. NOTE 12-17 exercise clampPanelPos DIRECTLY, so they stayed green when the clamp
// was ripped out of its caller - 18 and 19 exist because of that miss.
// showPanel, same way: restore a bare style.display show at any of the seven sites and 21
// fails; clamp before showing and 22 fails; persist on reveal and 23 fails; drop the
// re-clamp entirely and 22 fails. 20 and 22 compare the LAST display write against the
// clamp, not the first - checking indexOf alone let a mutation through that moved the real
// write after the clamp while an earlier one in a guard clause still satisfied it.
// The alerts card (28-31), same way, with the old build as the control (it fails all nine):
// drop `uncenter` from the registration and 28 + 28c-28f fail; stop unanchorPanel releasing the
// translate, or clear it to "" rather than "none", and 28b-28f fail; take the release off the
// restore path and 9 + 28e fail, off the drag path and 9 + 28c/28d/28f; width:auto back, or the
// cap gone, and 29 fails; nowrap or an ellipsis back on the recent rows and 30; the key back to
// v1 and 31. Ten mutations, ten caught.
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
// `cond` may be a value (the source-shape checks) or a THUNK (the clamp checks below, which
// call real code). A throw is reported as a failed check rather than killing the run - see
// the note in tests/stored_settings.js: a harness that cannot survive the fault it tests for
// cannot report it, and a mutation that crashes the process prints no FAIL line at all.
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try {
    ok = !!(typeof cond === "function" ? cond() : cond);
    note = typeof detail === "function" ? detail() : detail;
  } catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + note + "]" : ""));
  if (!ok) fails++;
}

const IDS = new Set((H.match(/\bid="[^"]+"/g) || []).map(s => s.slice(4, -1)));

function grab(name) {                            // a whole `function NAME(...){...}`
  const start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
function grabDecl(name) {                        // `const NAME = ...;` on one line
  const m = H.match(new RegExp("^\\s*(?:const|let|var)\\s+" + name + "\\s*=.*?;", "m"));
  if (!m) throw new Error("test setup: declaration " + name + " not found (renamed?)");
  return m[0];
}
const PLACE = grab("placePanel");                              // the restore path
const MOVE = (H.match(/window\.addEventListener\("mousemove"[\s\S]{0,500}?\n\}\);/) || [""])[0];

// --- parse the registrations ---------------------------------------------- //
// Each call is makeDraggablePanel(<el>, <head>, {<opts>}); possibly wrapped over lines.
// Take the text from the "(" to its matching ")" so an option list can wrap freely.
function calls(name) {
  const out = [];
  let i = 0;
  for (;;) {
    i = H.indexOf(name + "(", i);
    if (i < 0) break;
    let k = H.indexOf("(", i), depth = 0, end = k;
    // Skip the DECLARATION - its parameter names would otherwise be resolved as if they
    // were element variables (`el` collides with a `const el = $(...)` elsewhere, which
    // silently invented a seventh panel the first time this test ran).
    if (/function\s+$/.test(H.slice(Math.max(0, i - 10), i))) { i = k; continue; }
    for (; end < H.length; end++) {
      const c = H[end];
      if (c === "(") depth++;
      else if (c === ")") { depth--; if (!depth) break; }
    }
    out.push(H.slice(k + 1, end));
    i = end;
  }
  return out;
}
// A `const NAME = $("#sel")` / `NAME = $("#sel")` map, so a registration written with a
// variable resolves to the selector it actually binds.
const VARSEL = {};
for (const m of H.matchAll(/\b([A-Za-z_$][\w$]*)\s*=\s*\$\("(#[A-Za-z0-9_-]+)"\)/g)) VARSEL[m[1]] = m[2];
// A `const NAME_KEY = "..."` map, so a registration written with a constant resolves too.
const VARKEY = {};
for (const m of H.matchAll(/\b([A-Z][A-Z0-9_]*_KEY)\s*=\s*"([^"]+)"/g)) VARKEY[m[1]] = m[2];

const selOf = (tok) => {
  tok = tok.trim();
  const direct = tok.match(/^\$\("(#[A-Za-z0-9_-]+)"\)$/);
  if (direct) return direct[1];
  return VARSEL[tok] || null;
};

const REG = calls("makeDraggablePanel").map(argtext => {
  // split the first two args off the leading part, before the options object
  const brace = argtext.indexOf("{");
  const head = brace < 0 ? argtext : argtext.slice(0, brace);
  const parts = head.split(",");
  const opts = brace < 0 ? "" : argtext.slice(brace);
  const keyTok = (opts.match(/\bkey:\s*([A-Za-z0-9_$]+)/) || [])[1];
  return {
    el: selOf(parts[0] || ""),
    head: selOf(parts[1] || ""),
    key: keyTok ? (VARKEY[keyTok] || keyTok) : null,
    unanchor: (opts.match(/\bunanchor:\s*"([a-z]+)"/) || [])[1] || null,
    uncenter: /\buncenter:\s*true\b/.test(opts),
    ignore: (opts.match(/\bignore:\s*"([^"]+)"/) || [])[1] || null,
    persist: /\bpersist:/.test(opts),
    noRestore: /\brestore:\s*false/.test(opts),
    optsText: opts,                              // the options as written, so 28c can run them
  };
});

// Everything the page AUTHORS for one panel: its inline style, its #id rule and its own class rules, from the
// page's stylesheet with the comments stripped. Check 7 used to read the inline style alone, and the alerts card is
// placed by its CLASS rule (.alertcard{left:50%;transform:translateX(-50%);bottom:108px}), which it could not see.
// A rule counts only when the selector IS the id or the class - `.alertcard .vhead{` is about something else.
const STYLE_TEXT = (H.match(/<style[^>]*>[\s\S]*?<\/style>/g) || []).join("\n").replace(/\/\*[\s\S]*?\*\//g, " ");
function authoredFor(sel) {
  const id = sel.slice(1);
  const tag = (H.match(new RegExp('<[a-z]+\\b[^>]*\\bid="' + id + '"[^>]*>')) || [""])[0];
  const classes = ((tag.match(/\bclass="([^"]*)"/) || [])[1] || "").split(/\s+/).filter(Boolean);
  const decls = [(tag.match(/\bstyle="([^"]*)"/) || [])[1] || ""];
  for (const s of ["#" + id, ...classes.map(c => "." + c)])
    for (const m of STYLE_TEXT.matchAll(new RegExp("(^|[},])\\s*" + s.replace(/[.#-]/g, "\\$&") + "\\{([^}]*)\\}", "g")))
      decls.push(m[2]);
  return decls.join(";");
}

// The helper body, for the invariants that live inside it.
const HELPER = H.slice(H.indexOf("function makeDraggablePanel"),
                       H.indexOf("const VCARD_KEY"));

console.log("Panel drag — one mechanism, and every pop-out registered on it:");

check("1. every draggable pop-out is registered through the shared helper",
      REG.length >= 6, REG.length + " panels: " + REG.map(r => r.el || "?").join(", "));

// 2. ONE mechanism. Exactly one window mousemove may read panelDrag, and one mouseup.
const moveHandlers = (H.match(/window\.addEventListener\("mousemove"[\s\S]{0,160}?panelDrag/g) || []).length;
const upHandlers = (H.match(/window\.addEventListener\("mouseup"[\s\S]{0,160}?panelDrag/g) || []).length;
check("2. ONE window mousemove and ONE mouseup serve every panel",
      moveHandlers === 1 && upHandlers === 1,
      moveHandlers + " mousemove, " + upHandlers + " mouseup reading panelDrag");

// 3. No per-panel drag state may survive - each one was a whole private copy.
const strays = ["vdrag", "survDrag", "lineTableDrag", "aisTableDrag", "rocDrag"]
  .filter(v => new RegExp("\\b" + v + "\\b").test(H));
check("3. no per-panel drag state variables are left behind",
      strays.length === 0, strays.length ? strays.join(", ") : "one panelDrag holds whichever is live");

// 4. Every registration binds something real.
const badSel = REG.filter(r => !r.el || !r.head || !IDS.has(r.el.slice(1)) || !IDS.has(r.head.slice(1)));
check("4. every registered panel and header resolves in the DOM",
      badSel.length === 0,
      badSel.length ? badSel.map(r => (r.el || "?") + "/" + (r.head || "?")).join(", ")
                    : REG.length + " pairs checked");

// 5. A copy-paste that reused a key would silently tie two panels to one position.
const keys = REG.map(r => r.key).filter(Boolean);
check("5. every panel that persists uses its OWN storage key",
      new Set(keys).size === keys.length,
      keys.length + " keys, " + new Set(keys).size + " distinct");

// 6. THE ORIGINAL DEFECT. Every panel must persist SOMEHOW - by key, or by its own
// callback (the vessel card folds position into the prefs that also hold `hidden`).
const forgetful = REG.filter(r => !r.key && !r.persist);
check("6. NO PANEL FORGETS WHERE IT WAS PUT — each persists by key or by callback",
      forgetful.length === 0,
      forgetful.length ? forgetful.map(r => r.el).join(", ")
                       : REG.filter(r => r.key).length + " by key, " + REG.filter(r => r.persist).length + " by callback");

// 7. A card authored bottom- or right-anchored must release that anchor, or the anchor
// and the new left/top fight and the card stretches instead of moving.
// Read from everything the page authors for the panel, its class rules included (authoredFor, above).
const anchored = REG.filter(r => r.el && /(^|[;\s])(bottom|right):\s*\d/.test(authoredFor(r.el)));
const unreleased = anchored.filter(r => !r.unanchor);
check("7. a bottom/right-anchored panel declares the anchor to release",
      unreleased.length === 0,
      unreleased.length ? unreleased.map(r => r.el).join(", ")
                        : anchored.map(r => r.el + ":" + r.unanchor).join(", ") || "none authored anchored");

// 8. A close control inside the drag grip must not start a drag. Each header's markup is
// one line, so "does this header contain a Close id" is answerable directly.
const LINES = H.split("\n");
const needIgnore = REG.filter(r => {
  if (!r.head) return false;
  const line = LINES.find(l => l.includes('id="' + r.head.slice(1) + '"'));
  return line && /id="[A-Za-z0-9_]*Close"/.test(line);
});
const missing = needIgnore.filter(r => !r.ignore);
check("8. every header carrying a close button excludes it from the grip",
      missing.length === 0,
      missing.length ? missing.map(r => r.el).join(", ")
                     : needIgnore.map(r => r.ignore).join(", "));

// 9. The anchor must be released on BOTH paths. Releasing only while dragging leaves a
// restored panel fighting its own anchor on the next page load, which is the stretch bug
// arriving one session later - exactly the kind of gap a hand-copied block leaves.
// Counts the SHARED unanchor helper. It was an inline `release()` closure until the clamp
// work split restore out into placePanel, which left two copies of the same two-line rule -
// so it became a function, and this now checks both paths call THAT.
// Names the two paths explicitly rather than counting call sites: a count of ">= 2" stayed
// green when the restore path lost its unanchor, because a third site elsewhere covered for
// it. Which paths, not how many.
check("9. the anchor is released on RESTORE as well as during the drag",
      () => /function unanchorPanel\(/.test(H) && /unanchorPanel\(/.test(PLACE) && /unanchorPanel\(/.test(MOVE),
      () => "restore:" + /unanchorPanel\(/.test(PLACE) + " drag:" + /unanchorPanel\(/.test(MOVE));

// 10. Event-driven persistence, the lesson from the resize save: a ResizeObserver or a
// rAF is delivered with the rendering steps and an occluded window has those suspended.
// Matches the STORE HELPER rather than a raw localStorage call - the storage guards were
// consolidated into lsGet/lsSet/lsDel afterwards, and this check named the old shape.
check("10. the position is persisted on mouseup, not on a rendering-driven callback",
      /window\.addEventListener\("mouseup"[\s\S]{0,400}?\blsSet\(/.test(H),
      "mouseup lands whatever the window is doing");

// 11. The controls window renders a subset of the page, so a panel can legitimately be
// absent. Without the guard the helper throws during start-up and takes the rest with it.
check("11. a panel absent from this window is skipped, not thrown on",
      /if\(!el \|\| !head\) return;/.test(HELPER),
      "the controls window renders a subset of these panels");

// --- 12-17. THE CLAMP. Behavioral, not source-shape: clampPanelPos is pure geometry. --- //
// THE REPORTED FAULT (Andy, live): the vessel status card was absent from the chart. It was
// not hidden and not broken - it was display:block, fully live, at a position saved when the
// window was bigger, sitting outside the viewport. The drag had always clamped; RESTORE
// never did. The vessel card was the cruel case because placeVcard() puts its VESSEL reopen
// pill at the SAME coordinates, so the one control that brings the card back went with it.
let MAP = { width: 1280, height: 720 };
globalThis.mapEl = { getBoundingClientRect: () => MAP };
// the command bar, for cmdbarFloor (34): none here for 12-17, as the controls window has none. A page from before the
// floor has no cmdbarFloor, so it is taken when there is one - that page then fails 34 alone, not this whole suite.
let CMDBAR_EL = null;
globalThis.document = { querySelector: s => (s === ".cmdbar" ? CMDBAR_EL : null) };
globalThis.getComputedStyle = e => ({ zIndex: e && e.z != null ? String(e.z) : "auto" });
const optional = f => { try { return f(); } catch (e) { return ""; } };
eval(grabDecl("PANEL_MIN_VIS") + "\n" + optional(() => grabDecl("CMDBAR_GAP")) + "\n" + optional(() => grab("cmdbarFloor"))
     + "\n" + grab("clampPanelPos"));
const panel = (w, h) => ({ offsetWidth: w, offsetHeight: h });

check("12. a position that already fits is left exactly where it is",
      () => { const c = clampPanelPos(panel(196, 354), 900, 96);
              return c.left === 900 && c.top === 96; },
      "clamping must not move a card the operator placed legitimately");

check("13. THE REPORTED FAULT: a position saved on a bigger window is pulled back on screen",
      () => { const c = clampPanelPos(panel(196, 354), 2400, 1300);
              return c.left === 1280 - 196 && c.top === 720 - 354; },
      () => { const c = clampPanelPos(panel(196, 354), 2400, 1300);
              return "2400,1300 -> " + c.left + "," + c.top + " in a 1280x720 chart"; });

check("14. a negative position is pulled back too (dragged off the top or left)",
      () => { const c = clampPanelPos(panel(196, 354), -500, -80);
              return c.left === 0 && c.top === 0; },
      "0,0 is the near corner");

// A hidden panel measures 0x0. Clamping against a width of zero would allow left = full
// chart width, parking it exactly at the edge - missing again the moment it is shown.
check("15. a HIDDEN panel (0x0) is still kept reachable, not parked at the far edge",
      () => { const c = clampPanelPos(panel(0, 0), 5000, 5000);
              return c.left <= 1280 - 120 && c.top <= 720 - 120; },
      () => { const c = clampPanelPos(panel(0, 0), 5000, 5000);
              return "0x0 panel -> " + c.left + "," + c.top + " (a sliver is assumed)"; });

check("16. a panel larger than the chart lands at the near corner, not at a negative offset",
      () => { const c = clampPanelPos(panel(2000, 1200), 300, 300);
              return c.left === 0 && c.top === 0; },
      "an oversized card must still show its header");

// NO RATCHET. The clamp is display-only and re-derived from the STORED position, so
// shrinking the window and growing it back returns the card to where the operator put it.
// Clamping the already-clamped DOM value instead would strand it at the smaller size.
check("17. shrinking the window and growing it back RESTORES the stored position",
      () => {
        const stored = { left: 1050, top: 300 }, p = panel(196, 354);   // fits the big chart
        MAP = { width: 700, height: 500 };
        const small = clampPanelPos(p, stored.left, stored.top);      // squeezed
        MAP = { width: 1280, height: 720 };
        const back = clampPanelPos(p, stored.left, stored.top);       // re-derived from STORAGE
        const ratchet = clampPanelPos(p, small.left, small.top);      // what re-clamping the DOM would give
        return back.left === 1050 && back.top === 300 && ratchet.left !== 1050;
      },
      "re-clamping the on-screen value instead would leave it at the small window's edge");

// --- 18-19. THE CALLER MUST USE IT. ---------------------------------------- //
// 12-17 prove the geometry. They do NOT prove the restore path calls it: mutation showed
// that ripping clampPanelPos out of placePanel left all six green, because they exercise
// the pure function directly. Having a correct helper and honouring it are two assertions.
check("18. the RESTORE path actually clamps — a correct helper nothing calls is no help",
      () => /clampPanelPos\(/.test(PLACE),
      "this is the exact line whose absence was the reported fault");

// Re-clamping the element's CURRENT position ratchets: shrink the window and grow it back
// and the card stays at the small window's edge for good. 17 proves the maths is reversible;
// this proves placePanel feeds it the stored value rather than the on-screen one.
check("19. ... from the STORED position, not the element's current on-screen position",
      () => /lsGet\(/.test(PLACE) && !/parseFloat\(\s*el\.style/.test(PLACE),
      "reads storage: " + /lsGet\(/.test(PLACE) + ", reads the DOM: " + /parseFloat\(\s*el\.style/.test(PLACE));

// --- 20. ORDER OF OPERATIONS in placeVcard. -------------------------------- //
// A display:none element measures 0x0, so clamping before the card is shown falls back to
// the sliver rule and leaves it half off the chart on the very reveal meant to rescue it.
// Measured doing exactly that in a browser (card revealed at 1160,600 in a 1280x720 chart);
// same family as the move-grip paint-order check, and invisible to every other assertion.
const VC = grab("placeVcard");
check("20. placeVcard sets visibility BEFORE it measures for the clamp",
      () => writesBeforeClamp(VC).ok, () => writesBeforeClamp(VC).note);

// --- 21-23. ONE WAY TO SHOW A PANEL. -------------------------------------- //
// The residual left by the clamp work: six pop-outs were shown from SEVEN separate bare
// `style.display = ...` sites (two of them auto-opens I missed on the first sweep), so a
// panel restored while hidden kept the 0x0 sliver clamp and appeared with only a corner on
// the chart. showPanel() shows and re-clamps in one step. This check is the thing that
// stops the seven growing back to eight.
const SHOW = grab("showPanel");
const rawShows = H.split("\n")
  .map((l, i) => ({ line: i + 1, text: l }))
  // ASSIGNMENT only. `=(?!=)` because reading `style.display === "none"` to decide whether
  // to toggle is fine and common - it is the WRITE that has to go through showPanel.
  .filter(o => /\.style\.display\s*=(?!=)/.test(o.text))
  .filter(o => !/^\s*(\/\/|\*)/.test(o.text.trim()))
  // Derived from the registrations themselves, so a seventh panel is covered the day it is
  // registered rather than the day someone remembers to add it to a list here.
  .filter(o => REG.map(r => r.el).filter(Boolean).some(sel => o.text.includes('"' + sel + '"')));
check("21. no registered pop-out is shown by a bare style.display any more",
      () => rawShows.length === 0,
      () => rawShows.length ? rawShows.map(o => "line " + o.line + ": " + o.text.trim().slice(0, 50)).join(" | ")
                            : "every show goes through showPanel()");

// EVERY display write must precede the measure, not merely the first one. Checking
// `indexOf` alone let a mutation through that moved the real write after the clamp while an
// earlier write in an early-return branch still satisfied it.
function writesBeforeClamp(src) {
  const clampAt = src.indexOf("clampPanelPos(");
  const writes = [...src.matchAll(/\.style\.display\s*=(?!=)/g)].map(m => m.index);
  return { ok: clampAt > 0 && writes.length > 0 && Math.max(...writes) < clampAt,
           note: "last display write @" + (writes.length ? Math.max(...writes) : "none") + ", clamp @" + clampAt };
}
check("22. showPanel sets display BEFORE it re-clamps",
      () => writesBeforeClamp(SHOW).ok, () => writesBeforeClamp(SHOW).note);

// The re-clamp must not write storage: it only tightens what is on screen now, so the next
// restore or resize still re-derives the operator's own position from lsGet.
check("23. ... and does NOT persist, so a reveal cannot overwrite the stored position",
      () => !/lsSet\(/.test(SHOW) && !/saveVcardPrefs\(/.test(SHOW),
      "showing a panel is not the operator moving it");

// --- a card is not a mode ------------------------------------------------------------
// REPORTED LIVE (Andy, 2026-08-09): opening the ROC card deselected the SURV chip. The
// drawn pattern survived - it is kept across mode switches on purpose - but the MODE was
// canceled, so mid-layout a glance at HOME cost the operator their drawing mode.
//
// The cause was a `setMode("pan")` inside the ROC button, whose comment explained it as
// hiding "any mode panel behind it": #rocPanel and the mode panels are all `.panel`, so
// they shared one default position and the card opened on top of them. The cure closed
// the operator's mode instead of moving the card. It was also UNCONDITIONAL while the
// collision was not - a dragged ROC position is persisted, so for anyone who had ever
// moved the card there was no overlap left to justify it.
//
// Checked as a PAIR, because either half alone is a half-fix: the button must not touch
// the mode, AND the card must not default on top of the mode panels - otherwise removing
// the setMode simply restores the overlap it was papering over.
// Read the handler's real BODY (brace-matched, not a fixed window) and strip comments
// before matching. The first version of check 24 did neither and failed against the fixed
// code, because the comment explaining the removal quotes the very call it removed - the
// same self-matching trap roc_persist.py hit when its "no suite writes the registry" audit
// found its own source text. A source-shape check must read CODE, not prose about code.
function stripComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}
function handlerBody(id) {
  const at = H.indexOf('$("#' + id + '").onclick');
  if (at < 0) return null;
  const open = H.indexOf("{", at);
  if (open < 0) return "";
  let k = open, depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return stripComments(H.slice(open, k + 1));
}
const ROCBTN = handlerBody("rocBtn");
check("24. opening the ROC card does NOT cancel the chart mode",
      () => ROCBTN !== null && !/setMode\(/.test(ROCBTN),
      () => (ROCBTN || "").match(/setMode\([^)]*\)/) ?
            "still calls " + ROCBTN.match(/setMode\([^)]*\)/)[0] : "no setMode call in the body");

// ... and the sibling cards never did, which is what made ROC the odd one out. Derived
// from the source so a NEW card that cancels the mode is caught the day it is written.
const CARD_TOGGLES = ["linesBtn", "srcBtn", "rocBtn"];
check("24b no card toggle cancels the mode (ROC was the only one that did)", () => {
  for (const id of CARD_TOGGLES) {
    const body = handlerBody(id);
    if (body && /setMode\(/.test(body)) return false;
  }
  return true;
}, () => CARD_TOGGLES.filter(id => handlerBody(id) !== null).join(" / ") + " checked");

// The ROC card must not default onto the mode panels' spot. `.panel` puts every panel at
// left:14px and the mode panels are 158px wide, so anything sharing that origin lands on
// top of SURV. Read BOTH numbers out of the stylesheet rather than restating them.
function panelDefaults() {
  const rule = (H.match(/\.panel\{[^}]*\}/) || [""])[0];
  const left = parseFloat((rule.match(/left:(-?[\d.]+)px/) || [0, NaN])[1]);
  const width = parseFloat((rule.match(/width:([\d.]+)px/) || [0, NaN])[1]);
  const roc = (H.match(/id="rocPanel"[^>]*style="([^"]*)"/) || [0, ""])[1];
  const rocLeft = parseFloat((roc.match(/left:(-?[\d.]+)px/) || [0, NaN])[1]);
  return { left, width, rocLeft, right: left + width };
}
check("25. the ROC card's default position CLEARS the mode panels",
      () => { const d = panelDefaults();
              return Number.isFinite(d.rocLeft) && d.rocLeft >= d.right; },
      () => { const d = panelDefaults();
              return "mode panels " + d.left + "-" + d.right + "px, ROC opens at " + d.rocLeft + "px"; });

// --- what "visible" means is the PANEL's property, not the caller's ---------------------
// The ROC card opened as `display:block`, overriding `.panel`'s `display:flex`, so it lost
// the 6px row gap SURV has. The cause was showPanel defaulting to "block" and expecting
// each caller to pass "flex" - which exactly one of seven call sites did, while the ROC
// card is shown from THREE. Derived from the class now, so no caller can forget.
//
// FUNCTIONAL, not source-shape: run the real showPanel against a fake element and read
// back what it set. A regex for the word "flex" would pass on a comment mentioning it -
// the trap check 24 fell into one commit ago.
function displayAfterShow(classes) {
  const el = { classList: { contains: c => classes.includes(c) },
               style: { display: "none", left: "", top: "" } };
  const fn = new Function("clampPanelPos", "return " + SHOW)(() => ({ left: 0, top: 0 }));
  fn(el, true);
  return el.style.display;
}
check("26. a .panel opens as FLEX, so it keeps the row gap the stylesheet gives it",
      () => displayAfterShow(["panel"]) === "flex",
      () => ".panel -> " + displayAfterShow(["panel"]));

check("26b ... and a plain pop-out still opens as block",
      () => displayAfterShow(["rsz"]) === "block",
      () => "non-.panel -> " + displayAfterShow(["rsz"]));

// The derivation only pays off if the callers STOP passing the hint - otherwise one
// forgotten argument is still a differently-rendered card. The ROC card is the case that
// proved it, so name it rather than counting call sites.
// BALANCED PARENS, not [^)]*. The first version of this check used a character class that
// cannot cross a ")", so `showPanel($("#linePanel"), mode==="survey", "block")` hid its
// third argument behind the ")" of $("#linePanel") - and the mutation restoring a
// hard-coded display SURVIVED. Any check that reads a CALL has to parse the call.
function showPanelCalls() {
  const out = [];
  for (let i = 0; ; ) {
    const at = H.indexOf("showPanel(", i);
    if (at < 0) break;
    i = at + 10;
    if (/function\s+$/.test(H.slice(Math.max(0, at - 12), at))) continue;   // the definition
    let k = at + "showPanel".length, depth = 0;
    for (;;) {
      const c = H[k];
      if (c === "(") depth++;
      else if (c === ")") { depth--; if (!depth) break; }
      if (k++ > at + 400) break;                       // unbalanced: give up, don't hang
    }
    out.push(H.slice(at, k + 1));
  }
  return out;
}
const HARDCODED = showPanelCalls().filter(s => /"(flex|block|inline[\w-]*)"/.test(s));
check("26c no call site hard-codes a display any more - every one derives it",
      () => HARDCODED.length === 0,
      () => HARDCODED.length ? HARDCODED.join(" | ")
                             : showPanelCalls().length + " showPanel calls, none hard-coded");

// --- 27: the WIND ROSE is the one movable thing that is NOT a panel ------------------- //
// Andy asked for it "on the chart... with background transparency", explicitly not a card
// or chip, so it is painted straight onto the map canvas and cannot use makeDraggablePanel
// (there is no DOM element to move). That exemption is fine; what is NOT fine is the thing
// it creates: an object sitting over the chart in EVERY mode, which the mode chain would
// otherwise act underneath - a press on it dropping a waypoint, placing a pattern corner
// or anchoring a measurement. Same class as the right-button misfire the chain already
// guards. Verified live before this was written: in WPT mode a press on the rose added no
// waypoint while a press on open water still did.
{
  const md = H.slice(H.indexOf('mapEl.addEventListener("mousedown"'),
                     H.indexOf('window.addEventListener("mouseup"'));
  const roseAt = md.indexOf("roseAt(");
  const firstMode = md.indexOf('mode === "survey"');
  check("27. the wind rose claims a press BEFORE any mode handler sees it",
        () => roseAt >= 0 && firstMode >= 0 && roseAt < firstMode,
        () => "roseAt at " + roseAt + ", first mode branch at " + firstMode
              + " (rose must come first, or a press on it edits the plan underneath)");
  // the branch body carries object literals, so brace-counting a regex is the wrong tool:
  // assert instead that a `return` lands between the hit test and the first mode branch
  const branch = md.slice(roseAt, firstMode);
  check("27b. ... and it RETURNS, so no pan starts under it either",
        () => /\breturn;/.test(branch),
        () => "no `return` between roseAt() and the first mode branch - the chain runs on");
  check("27c. releasing the drag PERSISTS the position, so it survives a reload",
        () => /roseDrag\s*\)\s*\{[\s\S]{0,220}lsSet\(ROSE_KEY/.test(H),
        () => "mouseup must lsSet(ROSE_KEY, ...)");
  // The rose is clamped on READ, not on write - a window resize can strand a position
  // that was legal when it was saved. roseCentre() is the only place that answers "where
  // is it", so the clamp belongs there and nowhere else.
  //
  // THIS RUNS roseCentre RATHER THAN PATTERN-MATCHING IT. The first version asserted the
  // literal `Math.max(ROSE_R` and so failed the moment the clamp was IMPROVED - widened
  // to the rose's true drawn extent, which reaches past R (cardinal letters at 1.20 R,
  // the wind, sea, current and set lines hanging below them - ROSE_READ, to 2.30 R and 0.20 R tall,
  // all four one format; moved down off the "S" 2026-10-08 - and the mission's tide curve
  // under those, ROSE_TIDE, 2026-12-15). A check that pins the shape
  // of an expression fails on correct changes and passes on wrong ones with the same
  // shape; the property is what matters, so drive the function and look at the answer.
  {
    const VW = 900, VH = 700;
    // eslint-disable-next-line no-eval
    const centerAt = eval(
      "(function(px, py){ " + grabDecl("ROSE_R") + "\n" + grabDecl("ROSE_READ") + "\n" + grabDecl("ROSE_SIDE") + "\n" + grabDecl("ROSE_TIDE") + "\n" +
      "  var rosePos = {x:px, y:py};\n" +
      "  var viewSize = function(){ return {w:" + VW + ", h:" + VH + "}; };\n" +
      grab("roseCentre") + "\n  return roseCentre(); })");
    const farOut = centerAt(99999, 99999), farNeg = centerAt(-99999, -99999);
    // The whole rose must land inside the viewport, readings included - not just its hub.
    const R = parseFloat(grabDecl("ROSE_R").match(/=\s*([\d.]+)/)[1]);
    const READ = JSON.parse(grabDecl("ROSE_READ").match(/=\s*(\[[^\]]*\])/)[1]);
    const num = (k) => parseFloat(grabDecl("ROSE_TIDE").match(new RegExp("\\b" + k + ":\\s*([\\d.]+)"))[1]);
    // to the foot of a dot (0.072 R) on the lowest water of the tide curve, under the last reading, 0.20 R tall
    // ... and to the ends of its longest line: 25 characters (a wind with its gust and a forecast's mark, a set marked
    // "(stream)") of type 0.20 R tall and 0.55 of that wide. The cardinal letters, at 1.20 R, are inside that.
    const below = R * (READ[READ.length - 1] + 0.20 + num("gap") + num("h") + 0.072), side = R * (25 * 0.20 * 0.55 / 2);
    const inside = (p) => p.x - side >= -1 && p.x + side <= VW + 1
                       && p.y - R * 1.20 >= -1 && p.y + below <= VH + 1;
    check("27d. the position is clamped inside the viewport every time it is read",
          () => inside(farOut) && inside(farNeg),
          () => "bottom-right -> " + JSON.stringify(farOut) + ", top-left -> "
                + JSON.stringify(farNeg) + " in a " + VW + "x" + VH + " view"
                + " (the READINGS hang to " + below.toFixed(0) + " px below the center)");
  }
}

// --- 27e. EACH READING IN ITS ARROW'S COLOR (Andy, 2026-12-15) ---------------------------- //
// "The graphic colors and the text colors should match. i.e., the wind arrow and the text should be the same color".
// The needle was red with a blue tail over black text, and the current's and the set's lines were darker than their
// arrows. DRIVEN, not read: the rose is drawn on a recording pen, and each arrow (told by its rotation) is held against
// the line that names it.
{
  const draw = eval("(function(roseEnv, roseCur, roseSet){ var out = [], turn = null, stack = [], path = [];\n"
    + "  var put = function(k, style, t, y, font, pts){ out.push({k: k, style: style, turn: turn, t: t, y: y, font: font, pts: pts}); };\n"
    + "  var ctx = {save: function(){ stack.push(turn); }, restore: function(){ turn = stack.pop(); },\n"
    + "    rotate: function(a){ turn = Math.round(a*180/Math.PI); }, translate: function(){}, closePath: function(){},\n"
    + "    beginPath: function(){ path = []; }, moveTo: function(x, y){ path.push([x, y]); }, lineTo: function(x, y){ path.push([x, y]); },\n"
    + "    arc: function(x, y, r){ out.push({k: 'arc', r: r}); }, strokeText: function(){},\n"
    + "    fill: function(){ put('fill', this.fillStyle, undefined, undefined, undefined, path.slice()); },\n"
    + "    stroke: function(){ put('edge', this.strokeStyle, undefined, undefined, undefined, path.slice()); },\n"
    + "    fillText: function(t, x, y){ put('text', this.fillStyle, t, y, this.font); }};\n"
    + "  var roseDrag = null, roseRows = 1, roseCentre = function(){ return {x: 0, y: 0}; }, roseArm = function(){};\n"
    + "  var drawRoseTide = function(c, R, y){ out.push({k: 'tide', y: y, rows: roseRows}); };\n"
    + ["ROSE_R", "ROSE_READ", "ROSE_INK", "ROSE_INK_SOFT", "ROSE_WIND", "ROSE_WIND_TAIL", "ROSE_SEA", "ROSE_SEA_ARROW", "ROSE_OFF", "ROSE_TIDE"].map(grabDecl).join("\n") + "\n"
    + ["roseDeg", "roseWindSay", "roseSeaSay", "roseSeaToward", "drawWindRose"].map(grab).join("\n") + "\n  drawWindRose(); return out; })");
  const env = (o) => ({ enabled: true, source: "ndbc", wind: { speed_kn: 7, dir_from_deg: 190 }, ...o });   // toward 370
  const num27 = (k) => parseFloat(grabDecl("ROSE_TIDE").match(new RegExp("\\b" + k + ":\\s*([\\d.]+)"))[1]);
  const cur = (o) => ({ ok: true, speed_kn: 0.3, set_deg: 45, ...o }), set = { kn: 0.5, deg: 120 };
  const look = (log, turn, word) => ({ arrow: log.filter(x => x.turn === turn), text: log.find(x => x.k === "text" && x.t.indexOf(word) === 0) });
  const rgb = (c) => (String(c).match(/\d+(?:\.\d+)?/g) || []).slice(0, 3).join(",");
  const hue = (c) => { const [r, g, b] = rgb(c).split(",").map(Number);
    return r > g && r > b ? (g > 80 ? "amber" : "red") : g > r && g > b ? "green" : b > r ? "blue" : "gray"; };
  const lit = draw(env(), cur(), set), off = draw(env({ source: "off" }), cur(), set), est = draw(env(), cur({ projected_h: 12 }), set);
  const fcst = look(draw(env({ wind: { speed_kn: 7, dir_from_deg: 190, src: "forecast" } }), cur(), set), 370, "wind");
  const W = look(lit, 370, "wind"), C = look(lit, 45, "current"), T = look(lit, 120, "set");
  const G = look(off, 370, "wind"), E = look(est, 45, "current");
  const whole = (q) => q.arrow.length >= 3 && q.arrow.every(x => rgb(x.style) === rgb(q.text.style));
  // contrast with the halo's white, as WCAG has it; the lines are large bold text, whose floor is 3
  const lum = (c) => rgb(c).split(",").map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const read = [W, C, T].map(q => 1.05 / (lum(q.text.style) + 0.05));
  check("27f. a forecast wind carries the ~ a projected current does, in the wind's own color; a measured one does not",
        () => fcst.text.t === "wind 7.0 kn 190° ~" && fcst.text.style === W.text.style && W.text.t === "wind 7.0 kn 190°",
        () => fcst.text.t + " | " + W.text.t);
  check("27e. each reading on the rose is in its arrow's color - the wind's line and BOTH halves of its needle, the "
        + "current's, the set's - three colors apart, each dark enough to read; with no live wind the needle and its line "
        + "gray together; an estimated current stays hollow, its edge and its line the current's blue",
        () => whole(W) && whole(C) && whole(T) && whole(G)
              && W.arrow.find(x => x.k === "fill").style === W.text.style && C.arrow[0].style === C.text.style && T.arrow[0].style === T.text.style
              && hue(W.text.style) === "red" && hue(C.text.style) === "blue" && hue(T.text.style) === "amber"
              && rgb(G.text.style) !== rgb(W.text.style) && read.every(v => v >= 3)
              && E.arrow.filter(x => x.k === "fill").every(x => rgb(x.style) === "255,255,255")
              && E.arrow.filter(x => x.k === "edge").every(x => x.style === C.text.style) && E.text.style === C.text.style && / ~$/.test(E.text.t),
        () => JSON.stringify({ wind: W.text.style, current: C.text.style, set: T.text.style, off: G.text.style, contrast: read.map(v => +v.toFixed(1)) }));

  // --- 27g-27j. THE WIND'S GUST AND THE SEA, ON THE ROSE; AND THE ROSE A FIFTH SMALLER ------------------------------ //
  // The operator: "move sea state data to the compass rose graphic and remove from mission status. Remove wind data from
  // mission status but add the gust value to the compass rose wind text ... Shrink compass rose graphic and text by 20%".
  // Driven on the same recording pen: what each line says, where it hangs and in what ink.
  const R = parseFloat(grabDecl("ROSE_R").match(/=\s*([\d.]+)/)[1]);
  const READ = JSON.parse(grabDecl("ROSE_READ").match(/=\s*(\[[^\]]*\])/)[1]);
  const texts = (log) => log.filter(x => x.k === "text" && !/^[NESW]$/.test(x.t));
  const said = (log) => texts(log).map(x => x.t), rowOf = (log) => texts(log).map(x => +(x.y / R).toFixed(2));
  const gusty = { speed_kn: 7, dir_from_deg: 190, gust_kn: 9.5, gust_src: "buoy" };
  const seaOf = (o) => ({ hs_m: 0.45, tp_s: 6.1, dir_from_deg: 270, derived: false, ...o });
  const g1 = said(draw(env({ wind: gusty }), cur(), set))[0];
  const g2 = said(draw(env({ wind: { ...gusty, gust_kn: 12, src: "forecast", gust_src: "forecast" } }), cur(), set))[0];
  const g3 = said(draw(env({ wind: { ...gusty, gust_kn: null } }), cur(), set))[0];
  const g4 = said(draw(env({ source: "off", wind: gusty }), cur(), set))[0];
  check("27g. the gust is on the wind's line after a G, to the tenth of a knot the wind is given to; before the ~ of a "
        + "forecast; none where none is reported, and none on a link with no simulated weather",
        () => g1 === "wind 7.0 G9.5 kn 190°" && g2 === "wind 7.0 G12.0 kn 190° ~" && g3 === "wind 7.0 kn 190°" && g4 === "wind sim only",
        () => JSON.stringify([g1, g2, g3, g4]));
  const full = draw(env({ sea: seaOf() }), cur(), set), fullT = texts(full);
  const seaLine = fullT.find(x => /^sea /.test(x.t));
  const seaEst = said(draw(env({ sea: seaOf({ derived: true }) }), cur(), set))[1];
  const seaFc = said(draw(env({ sea: seaOf({ src: "forecast" }) }), cur(), set))[1];
  const bare = said(draw(env({ sea: { hs_m: 1.5 } }), cur(), set))[1];
  const noSea = said(draw(env({ sea: null }), cur(), set)), offSea = said(draw(env({ source: "off", sea: seaOf() }), cur(), set));
  const stilled = texts(draw(env({ enabled: false, sea: seaOf() }), cur(), set));
  check("27h. THE SEA HAS A LINE OF ITS OWN under the wind's: its height, its period and where it comes from, in a "
        + "color no other line has, dark enough to read; ending ~ where it is an estimate from the wind "
        + "or a forecast; no line with no sea or on a link with no simulated weather; gray with the wind's while the "
        + "weather is switched off",
        () => seaLine && seaLine.t === "sea 0.45 m 6.1 s 270°"
              && 1.05 / (lum(seaLine.style) + 0.05) >= 3 && ![W, C, T].some(q => rgb(q.text.style) === rgb(seaLine.style))
              && seaEst === "sea 0.45 m 6.1 s 270° ~" && seaFc === "sea 0.45 m 6.1 s 270° ~" && bare === "sea 1.50 m"
              && !noSea.some(t => /^sea/.test(t)) && !offSea.some(t => /^sea/.test(t))
              && rgb(stilled[1].style) === rgb(stilled[0].style) && rgb(stilled[0].style) === rgb(G.text.style),
        () => JSON.stringify({ sea: seaLine, seaEst, seaFc, bare, noSea, offSea, stilled: stilled.slice(0, 2).map(x => x.style) }));
  const tideOf = (log) => log.find(x => x.k === "tide");
  const windOnly = draw(env({ sea: null }), cur({ ok: false }), { kn: 0, deg: 0 });
  const noCur = draw(env({ sea: seaOf() }), cur({ ok: false }), set), noSeaLog = draw(env({ sea: null }), cur(), set);
  check("27i. FOUR LINES, TOP TO BOTTOM: wind, sea, current, set, each hung at the next of ROSE_READ's four places; a line "
        + "with nothing to say gives its place to the next, and the tide curve hangs under the last line there is",
        () => READ.length === 4 && JSON.stringify(said(full).map(t => t.split(" ")[0])) === JSON.stringify(["wind", "sea", "current", "set"])
              && JSON.stringify(rowOf(full)) === JSON.stringify(READ) && tideOf(full).rows === 4
              && Math.abs(tideOf(full).y / R - (READ[3] + 0.20 + num27("gap"))) < 1e-6
              && JSON.stringify(said(noCur).map(t => t.split(" ")[0])) === JSON.stringify(["wind", "sea", "set"])
              && JSON.stringify(rowOf(noCur)) === JSON.stringify(READ.slice(0, 3)) && tideOf(noCur).rows === 3
              && JSON.stringify(said(noSeaLog).map(t => t.split(" ")[0])) === JSON.stringify(["wind", "current", "set"])
              && JSON.stringify(rowOf(noSeaLog)) === JSON.stringify(READ.slice(0, 3))
              && said(windOnly).length === 1 && rowOf(windOnly)[0] === READ[0] && tideOf(windOnly).rows === 1
              && Math.abs(tideOf(windOnly).y / R - (READ[0] + 0.20 + num27("gap"))) < 1e-6,
        () => JSON.stringify({ full: said(full), rows: rowOf(full), tide: tideOf(full), noCur: said(noCur), windOnly: said(windOnly) }));
  // A FIFTH SMALLER, THE TYPE WITH IT. The radius was 92 px; the outer ring was drawn at 0.98 of it, the cardinal letters
  // 0.24 of it tall and the lines 0.20. Each is held to four fifths of what it measured then, so the one number cannot be
  // changed back, and no part of the drawing can be given a size of its own.
  const px = (x) => parseFloat((x.font.match(/([\d.]+)px/) || [])[1]);
  const ring = Math.max(...full.filter(x => x.k === "arc").map(x => x.r));
  const letter = px(full.find(x => x.k === "text" && x.t === "N")), lineType = fullT.map(px);
  check("27j. THE ROSE IS A FIFTH SMALLER THAN IT WAS, graphic and text together: its radius 73.6 px where it was 92, its "
        + "outer ring, its letters and every line under it four fifths of their old size",
        () => Math.abs(R - 0.8 * 92) < 1e-9 && Math.abs(ring - 0.8 * 92 * 0.98) < 1e-6 && Math.abs(letter - 0.8 * 92 * 0.24) < 0.06
              && lineType.length === 4 && lineType.every(v => Math.abs(v - 0.8 * 92 * 0.20) < 0.06),
        () => JSON.stringify({ R, ring, letter, lineType }));

  // --- 27o-27r. THE SEA'S ARROW ------------------------------------------------------------------------------------ //
  // The operator, shown the sea's line in the rose's own black with no arrow: "sea arrow with its own color". Driven on
  // the recording pen, which keeps each path's points: what color it is, which way it points, when there is none, and
  // its shape. The suite's sea comes from 270, so it goes 090: a turn no other arrow of these scenes has.
  const inkOf = (name) => rgb(grabDecl(name).match(/"([^"]+)"/)[1]);
  const drawn = (log) => log.filter(x => x.turn != null && ![370, 45, 120].includes(x.turn));     // all but wind, current, set
  const S = look(full, 90, "sea"), stilledLog = draw(env({ enabled: false, sea: seaOf() }), cur(), set);
  const St = look(stilledLog, 90, "sea");
  const apart = [W.text.style, C.text.style, T.text.style].map(rgb).concat([inkOf("ROSE_INK"), inkOf("ROSE_TIDE_INK"), inkOf("ROSE_OFF")]);
  check("27o. THE SEA HAS AN ARROW IN A COLOR OF ITS OWN: every stroke of it and its line the one green, which is none of "
        + "the wind's red, the current's blue, the set's amber, the tide's purple, the rose's black and the gray of a "
        + "reading that is off, and dark enough to read; gray with its line while the weather is switched off",
        () => S.arrow.length === 3 && S.arrow.every(x => x.k === "edge" && x.style === S.text.style) && hue(S.text.style) === "green"
              && rgb(S.text.style) === inkOf("ROSE_SEA") && !apart.includes(rgb(S.text.style)) && new Set(apart).size === apart.length
              && 1.05 / (lum(S.text.style) + 0.05) >= 3
              && St.arrow.length === 3 && St.arrow.every(x => rgb(x.style) === inkOf("ROSE_OFF")) && rgb(St.text.style) === inkOf("ROSE_OFF"),
        () => JSON.stringify({ arrow: S.arrow.map(x => x.k + " " + x.style), line: S.text, apart, off: St.arrow.map(x => x.style) }));
  // WHICH WAY. The line gives where the sea comes FROM; the arrow points where it is GOING, as the needle's dark half
  // does for the wind. And it is drawn before the needle and the other arrows, so one lying along it is not hidden.
  const goes = (from) => [...new Set(drawn(draw(env({ sea: seaOf({ dir_from_deg: from }) }), cur(), set)).map(x => ((x.turn % 360) + 360) % 360))];
  const order = (turn) => full.findIndex(x => x.turn === turn), lastSea = full.lastIndexOf(S.arrow[S.arrow.length - 1]);
  check("27p. IT POINTS THE WAY THE SEA IS GOING, the direction on its line turned about: from 270 it points 090, from 010 "
        + "190, from 350 170, from 180 north; and it is drawn before the needle, the current's arrow and the set's",
        () => JSON.stringify([270, 10, 350, 180].map(goes)) === JSON.stringify([[90], [190], [170], [0]])
              && lastSea >= 0 && lastSea < order(370) && lastSea < order(45) && lastSea < order(120),
        () => JSON.stringify({ goes: [270, 10, 350, 180].map(goes), lastSea, wind: order(370), current: order(45), set: order(120) }));
  // WHEN THERE IS NONE, AND WHEN THERE IS. An arrow for nothing would point somewhere: with no sea, with no simulated
  // weather, and with a height and no direction (a turn of NaN is counted here too). But wherever its line gives a
  // direction it has its arrow, whatever the height beside it: a forecast gives a harbor a sea of 0.00 m with a direction,
  // and the rose draws what it is given, line and arrow both.
  const none = [env({ sea: null }), env({ source: "off", sea: seaOf() }), env({ sea: { hs_m: 1.5 } }), env({ sea: seaOf({ dir_from_deg: null }) })].map(e => drawn(draw(e, cur(), set)).length);
  const flatLog = draw(env({ sea: seaOf({ hs_m: 0, src: "forecast" }) }), cur(), set);
  check("27q. AN ARROW WHEREVER ITS LINE GIVES A DIRECTION, AND NOWHERE ELSE: none with no sea, on a link with no "
        + "simulated weather, or with no direction reported; a sea its line writes as 0.00 m with a direction has its "
        + "arrow, pointing the way that direction goes",
        () => none.every(n => n === 0) && said(flatLog)[1] === "sea 0.00 m 6.1 s 270° ~"
              && drawn(flatLog).length === 3 && drawn(flatLog).every(x => x.turn === 90),
        () => JSON.stringify({ none, flat: [said(flatLog)[1], drawn(flatLog).map(x => x.turn)] }));
  // ITS SHAPE. A shaft and two open heads one behind the other, where the current's arrow has one filled head: both are
  // the water's and they follow opposite conventions, so they are not to be told apart by color alone. Measured in R.
  const pts = S.arrow.map(x => x.pts.map(p => [p[0] / R, -p[1] / R]));                 // [across, along the way it goes]
  const shaft = pts.find(p => p.length === 2) || [[NaN, NaN], [NaN, NaN]], heads = pts.filter(p => p.length === 3);
  const reach = [].concat(...pts).map(p => Math.hypot(p[0], p[1]));
  const headOk = (h) => h[1][0] === 0 && Math.abs(h[0][0] + h[2][0]) < 1e-9 && Math.abs(h[0][0]) > 0.08 && h[0][1] === h[2][1] && h[1][1] > h[0][1] + 0.05;
  check("27r. A SHAPE OF ITS OWN ON THE RING: a shaft along the way it goes and two heads on it, one behind the other, "
        + "each as wide to either side and pointing outward, the leading one at the shaft's end; lines only, nothing "
        + "filled, where the current's arrow has a filled head; all of it outside the set's arrow and inside the ring's "
        + "outer edge, clear of the cardinal letters",
        () => pts.length === 3 && heads.length === 2 && shaft.every(p => p[0] === 0) && shaft[1][1] > shaft[0][1] + 0.25
              && heads.every(headOk) && Math.abs(Math.max(heads[0][1][1], heads[1][1][1]) - shaft[1][1]) < 1e-9
              && Math.abs(heads[0][1][1] - heads[1][1][1]) > 0.10 && Math.min(heads[0][1][1], heads[1][1][1]) > shaft[0][1]
              && !S.arrow.some(x => x.k === "fill") && C.arrow.some(x => x.k === "fill")
              && Math.min(...reach) > 0.56 && Math.max(...reach) <= 1.0,
        () => JSON.stringify({ pts: pts.map(p => p.map(q => q.map(v => +v.toFixed(3)))), reach: [Math.min(...reach), Math.max(...reach)].map(v => +v.toFixed(3)) }));
}

// --- 27k-27n. THE ROSE'S TIP ----------------------------------------------------------------------------------- //
// What the Mission Status card's Wind and Sea rows said beside their values - where each reading is from, how old it
// is - went to a tip a pointer on the rose brings up (updateRoseTip; its words are tests/reading_age.js's). The page's
// own functions, run in a window 1400 by 900 with the chart 20 px in and 30 px down, the rose left at (600, 300) on it.
{
  const mk = () => ({ style: { display: "none" }, textContent: "", offsetWidth: 420, offsetHeight: 96 });
  const world = (o) => {
    const st = Object.assign({ dragging: false, patDrag: null, boundDrag: null, searchDrag: false, wpDrag: null, roseDrag: null,
                               rows: ["Wind from the nearest NOAA buoys.", "More: Operations manual 7.4 Wind and sea"], roseRows: 4,
                               pos: { x: 600, y: 300 }, view: { w: 900, h: 700 }, map: { left: 20, top: 30 }, win: { w: 1400, h: 900 } }, o);
    const tip = mk(), ais = { style: { display: "block" } }, line = { style: { display: "block" } };
    const mapEl = { contains: (t) => t === "chart", getBoundingClientRect: () => st.map };
    // eslint-disable-next-line no-eval
    const page = eval("(function(st, tip, ais, line, mapEl){\n"
      + ["ROSE_R", "ROSE_READ", "ROSE_SIDE", "ROSE_TIDE", "TIP_DELAY_MS"].map(grabDecl).join("\n") + "\n"
      + "  var rosePos = st.pos, roseRows = st.roseRows, roseEnv = {}, viewSize = function(){ return st.view; };\n"
      + "  var dragging = st.dragging, patDrag = st.patDrag, boundDrag = st.boundDrag, searchDrag = st.searchDrag, wpDrag = st.wpDrag, roseDrag = st.roseDrag;\n"
      + "  var innerWidth = st.win.w, innerHeight = st.win.h;\n"
      + "  var $ = function(q){ return q === '#roseTip' ? tip : q === '#aisTip' ? ais : q === '#lineTip' ? line : null; };\n"
      + "  var roseTipRows = function(){ return st.rows; };\n"
      + ["roseCentre", "roseAt", "roseOver", "tipPos", "updateRoseTip"].map(grab).join("\n")
      + "\n  return {tip: updateRoseTip, center: roseCentre}; })")(st, tip, ais, line, mapEl);
    return { tip, ais, line, st, center: page.center,
             at: (x, y, target) => page.tip({ clientX: st.map.left + x, clientY: st.map.top + y, target: target || "chart" }) };
  };
  const R = parseFloat(grabDecl("ROSE_R").match(/=\s*([\d.]+)/)[1]);
  const READ = JSON.parse(grabDecl("ROSE_READ").match(/=\s*(\[[^\]]*\])/)[1]);
  const px = (v) => parseFloat(v);
  const a = world({});
  const onHub = a.at(600, 300), shown = { ...a.tip.style }, words = a.tip.textContent, others = [a.ais.style.display, a.line.style.display];
  const b = world({}), onLine = b.at(600 + R * 1.2, 300 + R * (READ[3] + 0.1));           // on the fourth line, wide of the ring
  const c = world({}), under = c.at(600, 300 + R * (READ[3] + 0.6));                       // below the last line: the tide's room
  const d = world({ roseRows: 1 }), oneRow = d.at(600, 300 + R * (READ[1] + 0.1));         // where a second line would hang, with one
  const e = world({}), clear = e.at(200, 200);
  const ab = world({}), above = ab.at(600, 300 - R * 1.6);                                 // over the rose, clear of its ring
  const SIDE = parseFloat(grabDecl("ROSE_SIDE").match(/=\s*([\d.]+)/)[1]);
  const bs = world({}), beside = bs.at(600 + R * (SIDE + 0.3), 300 + R * READ[1]);         // level with a line, wide of its end
  check("27k. a pointer on the rose, or on a line under it, brings up its tip - the rows one to a line - and takes down a "
        + "vessel's and a survey line's under it; off the rose, above its ring, below its last line, wide of a line's "
        + "end, or where a line there is not would hang, it does not",
        () => onHub === true && shown.display === "block" && words === "Wind from the nearest NOAA buoys.\nMore: Operations manual 7.4 Wind and sea"
              && others.every(v => v === "none") && onLine === true && b.tip.style.display === "block"
              && under === false && c.tip.style.display === "none" && c.ais.style.display === "block"
              && oneRow === false && clear === false && above === false && beside === false && e.tip.style.display === "none",
        () => JSON.stringify({ onHub, shown, words, others, onLine, under, oneRow, clear, above, beside }));
  const up = world({}); up.at(600, 300); up.at(200, 200);
  const offChart = world({}), card = offChart.at(600, 300, "a card over the chart");
  const held = ["dragging", "patDrag", "boundDrag", "searchDrag", "wpDrag", "roseDrag"].map(k => {
    const w = world({ [k]: k === "boundDrag" ? 0 : true }); return [k, w.at(600, 300), w.tip.style.display]; });
  const none = world({ rows: [] }), empty = none.at(600, 300);
  check("27l. ... it comes down when the pointer leaves the rose; it is not shown through a card that lies over the rose, "
        + "nor while the chart, the rose or a handle is being dragged, nor before any weather has been read",
        () => up.tip.style.display === "none" && card === false && offChart.tip.style.display === "none"
              && held.every(h => h[1] === false && h[2] === "none") && empty === false && none.tip.style.display === "none",
        () => JSON.stringify({ up: up.tip.style.display, card, held, empty }));
  // THE ROSE'S OWN PLACE IS THE BOTTOM RIGHT CORNER, where a tip hung below and right of the pointer is off the screen:
  // the chart fills the window here, the rose is pushed into that corner, and the pointer is on its lowest line.
  const k = world({ pos: { x: 99999, y: 99999 }, view: { w: 1400, h: 900 }, map: { left: 0, top: 0 } });
  const kc = k.center(), ky = kc.y + R * (READ[3] + 0.1), kOn = k.at(kc.x, ky);
  const edge = { left: px(k.tip.style.left), top: px(k.tip.style.top), w: k.tip.offsetWidth, h: k.tip.offsetHeight };
  check("27m. the tip is placed beside the pointer and wholly inside the window: 14 px right of and below it where there "
        + "is room, and with the rose in the bottom right corner drawn back from the right edge and put above the pointer",
        () => px(shown.left) === 20 + 600 + 14 && px(shown.top) === 30 + 300 + 14
              && kOn === true && kc.x > 1400 - 2 * R && ky > 900 - edge.h && edge.left >= 0 && edge.left + edge.w <= 1400
              && edge.top >= 0 && edge.top + edge.h <= ky,
        () => JSON.stringify({ roomy: [shown.left, shown.top], corner: kc, pointer: ky, edge }));
  const md = H.slice(H.indexOf('mapEl.addEventListener("mousedown"'), H.indexOf('window.addEventListener("mouseup"'));
  const grabRose = md.slice(md.indexOf("roseAt("), md.indexOf('mode === "survey"'));
  check("27n. ... and the page asks for it on every move of the pointer, after the vessel's and the line's it takes the "
        + "place of; takes it down as the rose is taken hold of and as the pointer leaves the chart; and the controls "
        + "window, which has no chart, never shows it",
        () => /updateLineTip\(e\);[^\n]*\n\s*updateAisTip\(e\);[^\n]*\n\s*updateRoseTip\(e\);/.test(H)
              && /\$\("#roseTip"\)\.style\.display = "none";/.test(grabRose)
              && /mapEl\.addEventListener\("mouseleave", \(\)=>\{[^}]*\$\("#roseTip"\)\.style\.display="none";/.test(H)
              && /body\.ui-controls #roseTip/.test(H) && /<div id="roseTip" style="[^"]*pointer-events:none[^"]*white-space:pre;/.test(H),
        () => "the mousemove, mousedown or mouseleave handler, the controls window's rule or the tip's own element");
}

// --- 28-31. THE ALERTS CARD ON THE CHART (Andy, 2026-09-29) ------------------------------ //
// "The alert card when on the chart browser window locks to the left of the frame and cannot be moved around.
// also, not all the lines wrap." The card is authored centered - left:50% plus translateX(-50%) - and the drag
// released its bottom anchor but never the translate, so it was drawn half its own width LEFT of the position the
// drag and the clamp work in. Measured on a 1600 px chart: a 100 px drag right from 400 put its left edge at 51,
// not 500. Its width:auto made it as wide as the room right of its left edge (800 authored, 898 dragged), so
// the clamp held it in a band at the left edge. And its recent rows were nowrap with an ellipsis.
const centered = () => REG.filter(r => r.el && /transform:\s*translate/.test(authoredFor(r.el)));
check("28. a panel CENTERED by a translate declares `uncenter`, so the drag and the restore release it",
      () => centered().length > 0 && centered().every(r => r.uncenter),
      () => centered().map(r => r.el + (r.uncenter ? " releases it" : " does NOT release it")).join(", ")
            || "no centered panel found - the alerts card is authored so, by its class rule");

eval(grab("unanchorPanel"));
check("28b. ... and unanchorPanel releases the translate with the anchor, and leaves another panel's transform alone",
      () => { const a = { style: { bottom: "108px", transform: "" } }, b = { style: { bottom: "44px", transform: "scale(2)" } };
              unanchorPanel(a, { unanchor: "bottom", uncenter: true }); unanchorPanel(b, { unanchor: "bottom" });
              return a.style.bottom === "auto" && a.style.transform === "none"
                  && b.style.bottom === "auto" && b.style.transform === "scale(2)"; },
      "one call releases both, on the path the drag and the restore share");

// 28c-28f. THE REPORTED FAULT, on the page's OWN drag path - makeDraggablePanel, the window mousemove and mouseup,
// placePanel, unanchorPanel, clampPanelPos - run with the alerts card's own registration options against a model of
// its CSS: 800 wide at left:50% of a 1600 x 900 chart, bottom:108px, and drawn half its width left of its `left`
// for as long as the translate is on. Only the geometry is modeled; every decision is the page's.
function alertDrag(stored, moves) {
  const store = stored ? { k: stored } : {}, on = {};
  const win = { addEventListener: (t, f) => (on[t] = on[t] || []).push(f) };
  const src = H.slice(H.indexOf("const dragPanels = [];"), H.indexOf("const VCARD_KEY"));
  const api = new Function("window", "lsGet", "lsSet", "clampPanelPos", "placeVcard",
                           src + "\nreturn { makeDraggablePanel };")(
    win, (k, d) => (k in store ? store[k] : d), (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    clampPanelPos, () => {});
  const W = 800, HT = 162;
  const card = { offsetWidth: W, offsetHeight: HT, style: { left: "", top: "", bottom: "", transform: "" },
    getBoundingClientRect() {
      const left = this.style.left ? parseFloat(this.style.left) : 1600 * 0.5;
      const top = this.style.top ? parseFloat(this.style.top) : 900 - 108 - HT;
      const x = left - (this.style.transform === "none" ? 0 : W / 2);
      return { left: x, top, right: x + W, bottom: top + HT, width: W, height: HT };
    } };
  const head = { addEventListener: (t, f) => { head["on" + t] = f; } };
  const reg = REG.find(r => r.el === "#alertCard");
  if (!reg) throw new Error("the alerts card is not registered with makeDraggablePanel");
  const opts = new Function("ALERTCARD_KEY", "return (" + reg.optsText + ");")("k");
  const evt = (x, y) => ({ clientX: x, clientY: y, button: 0, target: { closest: () => null }, stopPropagation() {} });
  const was = MAP; MAP = { width: 1600, height: 900 };
  try {
    api.makeDraggablePanel(card, head, opts);
    const out = { restored: card.getBoundingClientRect(), steps: [] };
    for (const [dx, dy] of moves) {
      const r0 = card.getBoundingClientRect(), gx = r0.left + 60, gy = r0.top + 8;
      head.onmousedown(evt(gx, gy));
      on.mousemove.forEach(f => f(evt(gx + dx, gy + dy)));
      on.mouseup.forEach(f => f(evt(gx + dx, gy + dy)));
      out.steps.push({ from: r0, to: card.getBoundingClientRect(), stored: store.k });
    }
    return out;
  } finally { MAP = was; }
}
{
  let one = null, edges = null, back = null, why = "";
  try {
    one = alertDrag(null, [[100, -200]]).steps[0];
    edges = alertDrag(null, [[-3000, 0], [6000, 0], [0, -3000], [0, 6000]]).steps.map(t => t.to);
    back = alertDrag({ left: 300, top: 438 }, []).restored;
  } catch (e) { why = "THREW: " + e.message; }
  check("28c. THE REPORTED FAULT: a drag moves the card WITH the mouse - 100 px right lands it 100 px right",
        () => one && one.to.left === one.from.left + 100 && one.to.top === one.from.top - 200,
        () => why || ("grabbed at " + one.from.left + "," + one.from.top + ", dragged +100,-200, landed at "
                      + one.to.left + "," + one.to.top + (one.to.left !== one.from.left + 100 ? " - the translate is still on" : "")));
  check("28d. ... and it reaches every edge of the chart and stops there, fully on it",
        () => edges && edges[0].left === 0 && edges[1].right === 1600 && edges[2].top === 0 && edges[3].bottom === 900,
        () => why || ("left edge at " + edges[0].left + ", right edge at " + edges[1].right + ", top at " + edges[2].top
                      + ", bottom at " + edges[3].bottom + " in a 1600 x 900 chart"));
  check("28e. ... and a stored position is restored where the card was LEFT - the translate released on restore too",
        () => back && back.left === 300 && back.top === 438,
        () => why || ("stored 300,438, restored at " + back.left + "," + back.top));
  check("28f. ... and what is stored is where the card IS",
        () => one && one.stored && one.stored.left === one.to.left && one.stored.top === one.to.top,
        () => why || ("stored " + JSON.stringify(one.stored) + ", on screen at " + one.to.left + "," + one.to.top));
}

// 29. width:auto on an absolutely placed box is the room to the right of its left edge, so the card changed width
// with every move. max-content under a cap is the same width wherever the card is.
const CARD_RULE = (STYLE_TEXT.match(/(^|[},])\s*\.alertcard\{([^}]*)\}/) || [])[2] || "";
check("29. the card's width does not move with the card: max-content under a cap, never width:auto",
      () => /(^|;)\s*width:\s*max-content/.test(CARD_RULE) && !/(^|;)\s*width:\s*auto/.test(CARD_RULE)
            && /(^|;)\s*max-width:\s*\d/.test(CARD_RULE),
      () => (CARD_RULE.match(/(^|;)\s*(min-|max-)?width:[^;]*/g) || []).map(d => d.replace(/^;\s*/, "")).join("; ")
            || "no .alertcard rule found");

// 30. "not all the lines wrap": the recent rows were the lines that did not.
const CUT = [...STYLE_TEXT.matchAll(/([^{}]+)\{([^}]*)\}/g)]
  .filter(m => /\.alert(card|recent)\b|#alert(Card|Body|Recent)\b/.test(m[1])
            && /white-space:\s*nowrap|text-overflow:\s*ellipsis/.test(m[2]))
  .map(m => m[1].trim());
check("30. every line in the card wraps: no rule for the card or its recent rows cuts one off with nowrap or an ellipsis",
      () => CUT.length === 0 && /\.alertrecent \.arow \.ax\{/.test(STYLE_TEXT),
      () => CUT.length ? "still cut off: " + CUT.join(" | ") : "the recent rows wrap like the guard bar, the banner and the note");

// 31. A v1 position was stored with the translate on: its `left` is where the card's CENTER was. Read as a left
// edge it would put the card half its width right of where it was left, so the key moved on.
check("31. the card's position key has moved on from v1, whose stored left is the card's CENTER",
      () => !!VARKEY.ALERTCARD_KEY && VARKEY.ALERTCARD_KEY !== "asv_alertcard_v1",
      () => "ALERTCARD_KEY = " + VARKEY.ALERTCARD_KEY);

// 32. HOLD, RTH AND E-STOP UNDER THE MISSION STATUS CARD (the review of 2026-11-29). The card (.vcard, z 7) opens right
// of center and as tall as the window, and the command bar (z 6) ran under it: below ~1150 px wide the card's default
// spot lay over the bar's right end - HOLD, RTH, E-STOP - so a click there landed on the card. The bar is over every
// card the chart shows unasked now, and still under a modal: the confirmation (.cfmwrap) above it. (The quick start's
// backdrop, .qsback, was the other until 2026-12-04, when the ? button came to open the Quick Start on one page as a PDF.)
const ruleOf = sel => (STYLE_TEXT.match(new RegExp("(^|[},])\\s*" + sel.replace(/\./g, "\\.") + "\\{([^}]*)\\}")) || [])[2] || "";
const zOf = sel => { const m = ruleOf(sel).match(/(^|;)\s*z-index:\s*(-?\d+)/); return m ? +m[2] : NaN; };
const HELP_TAG = (H.match(/<button[^>]*id="helpBtn"[^>]*>/) || [""])[0];
const HELP_Z = +((HELP_TAG.match(/z-index:\s*(\d+)/) || [])[1]);
const Z = { cmdbar: zOf(".cmdbar"), vcard: zOf(".vcard"), vminipill: zOf(".vminipill"), guardbar: zOf(".guardbar"),
            panel: zOf(".panel"), note: zOf(".note"), help: HELP_Z, cfmwrap: zOf(".cfmwrap") };
check("32. HOLD, RTH and E-STOP are never under a card the chart shows unasked: the command bar is above the vessel and "
      + "alerts cards, the vessel pill, the guard bar, the panels, the note and the ? button - and still under a modal "
      + "(the confirmation above it)",
      () => ["vcard", "vminipill", "guardbar", "panel", "note", "help"].every(k => Number.isFinite(Z[k]) && Z.cmdbar > Z[k])
            && Z.cmdbar < Z.cfmwrap && H.indexOf('<div class="cmdbar">') > 0,
      () => JSON.stringify(Z));

// 32a. A QUESTION IS OVER EVERY CARD. The confirmation stood above the bar and below the pop-out cards, so a card open
// over the middle of the chart hid the question, and the Tiles card hid the ones its own buttons ask. Every level the page
// names is read here with what it is the level of: an id where it is written in a tag, a selector where it is in a rule,
// "script" where the script writes it. What may stand over a question is one short list; anything else is a card on it.
const LEVELS = [...H.matchAll(/z-index:\s*(-?\d+)/g)].map(m => {
  const before = H.slice(Math.max(0, m.index - 900), m.index), tag = before.lastIndexOf("<"), rule = before.lastIndexOf("{");
  const line = before.slice(before.lastIndexOf("\n") + 1);
  const id = tag > rule && (before.slice(tag).match(/\bid="([^"]+)"/) || [])[1];
  const sel = !/"position:fixed/.test(line) && (before.slice(0, rule).match(/([^{}"\n]+)$/) || [])[1];
  return { of: id ? "#" + id : sel ? sel.trim() : "script", z: +m[1] }; });
const CARD_COUNT = ((H.match(/const UI_CARD_TITLES = \{([\s\S]*?)\};/) || [])[1] || "").match(/"#\w+":/g) || [];
const STACK_TOP = +((H.match(/UICARD_FRONT_Z = (\d+);/) || [])[1]) + CARD_COUNT.length - 1;
const POPOUTS = ["#lineTablePanel", "#tilesPanel", "#aisTablePanel", "#chartPanel", "#askCard"];
const popZ = POPOUTS.map(id => (LEVELS.find(l => l.of === id) || {}).z);
const tipZ = (LEVELS.find(l => l.of === "#uiTip") || {}).z;
const overAsk = LEVELS.filter(l => l.z >= Z.cfmwrap && l.of !== ".cfmwrap").map(l => l.of).sort();
check("32a. a question is over every card: the pop-outs, and the highest the controls window can stack its own - and only "
      + "the tooltip, the chart's menu and the controls window's two warning bars (the guard steering her, the chart "
      + "stopped) are over a question",
      () => popZ.every(z => Number.isFinite(z) && z < Z.cfmwrap) && CARD_COUNT.length >= 12 && STACK_TOP < Z.cfmwrap && tipZ > Z.cfmwrap
            && JSON.stringify(overAsk) === JSON.stringify(["#uiTip", ".cmenu", "script", "script", "script"]),
      () => JSON.stringify({ question: Z.cfmwrap, popouts: popZ, stack_top: STACK_TOP, cards: CARD_COUNT.length, over: overAsk }));

// 32a2. AND SO IS THE MOVING BASE NOTICE, under the question. It stood below the pop-out cards too, so a card open over the
// middle of the chart hid the one sign that a shift of port was in hand. It lies over cards, so it must take no click.
const moveRule = ruleOf(".portmove"), moveZ = zOf(".portmove");
const overMove = LEVELS.filter(l => l.z >= moveZ && l.z < Z.cfmwrap && l.of !== ".portmove").map(l => l.of).sort();
check("32a2. the MOVING BASE notice is over every card and under a question, with only the pointer's own tips between, and a "
      + "click goes through it to the card below",
      () => popZ.every(z => z < moveZ) && moveZ < Z.cfmwrap && JSON.stringify(overMove) === JSON.stringify(["#aisTip", "#lineTip", "#roseTip"])
            && /(^|;)\s*pointer-events:\s*none/.test(moveRule),
      () => JSON.stringify({ notice: moveZ, question: Z.cfmwrap, popouts: popZ, between: overMove }));

// 32b. ... AND IT STAYS INSIDE THE WINDOW. One row, centered by left:50% and a translate, it ran off both edges of a
// narrow window and under the ? button. It wraps now, and is centered by margins between two insets clear of that button
// - not by left:50%, which leaves the bar only the half of the window right of its left edge to fill, so it wrapped at
// twice the width it needed to (measured live: three rows at 1100 px where two do).
const BAR = ruleOf(".cmdbar");
const insetL = +((BAR.match(/(^|;)\s*left:\s*(\d+)px/) || [])[2]), insetR = +((BAR.match(/(^|;)\s*right:\s*(\d+)px/) || [])[2]);
const helpRight = +((HELP_TAG.match(/left:\s*(\d+)px/) || [])[1]) + +((ruleOf(".ctl").match(/(^|;)\s*width:\s*(\d+)px/) || [])[2]);
check("32b. ... and the bar wraps INSIDE the window, centered between two insets clear of the ? button - never left:50% "
      + "with a translate, which runs a one-row bar off a narrow window and halves the room a wrapping one has",
      () => /(^|;)\s*flex-wrap:\s*wrap/.test(BAR) && !/left:\s*50%/.test(BAR) && !/translateX/.test(BAR)
            && /(^|;)\s*margin:\s*0 auto/.test(BAR) && /(^|;)\s*width:\s*fit-content/.test(BAR)
            && Number.isFinite(helpRight) && insetL > helpRight && insetR === insetL,
      () => "insets " + insetL + "/" + insetR + " px, the ? button's right edge at " + helpRight + " px; rule: " + BAR.trim().slice(0, 160));

// 32c. ... AND WHAT STANDS ABOVE IT RISES WITH ITS ROWS (the review of 2026-11-29, finding 39, caught by the review of
// that report). 32b's wrap put a second row where the RC banner - the failsafe's own words - the readout, the NOGO key
// and the alerts card were placed for a bar of ONE row: measured live at 1100 x 800, 14 of the banner's 20 px and the
// readout's last line under the bar. cmdbarLift sets --cmdbar-lift to the height the rows past the first add, and each
// of the four stands that much higher. The rows below are the bar's buttons as measured at 1100 px (top, height).
const LIFT_SRC = (() => { try { return grab("cmdbarLift"); } catch (e) { return null; } })();
const liftFor = kids => {
  let said = null;
  const doc = { querySelector: s => (s === ".cmdbar" && kids) ? { children: kids } : null,
                documentElement: { style: { setProperty: (k, v) => { said = k + "=" + v; } } } };
  const ret = new Function("document", LIFT_SRC + "\nreturn cmdbarLift();")(doc);
  return ret + " (" + said + ")";
};
const btn = (top, h) => ({ offsetTop: top, offsetHeight: h });
const ROW1 = [btn(7, 31), btn(8, 30), btn(8, 30), btn(7, 31)], ROW2 = [btn(46, 30), btn(46, 30), btn(46, 30)];
const LIFTED = [".rcbanner", ".readout", ".nogokey", ".alertcard"]
  .map(sel => [sel, (ruleOf(sel).match(/(^|;)\s*bottom:\s*([^;]*)/) || [])[2] || "(none)"]);
check("32c. ... and what stands above the bar rises with its rows: --cmdbar-lift is 0 on one row and the second row's "
      + "height on two, and the RC banner, the readout, the NOGO key and the alerts card each add it to their bottom - "
      + "re-measured when the bar changes size and on a window resize",
      () => LIFT_SRC !== null
            && liftFor(ROW1) === "0px (--cmdbar-lift=0px)"
            && liftFor([...ROW1, ...ROW2]) === "38px (--cmdbar-lift=38px)"
            && liftFor([btn(0, 0), btn(0, 0)]) === "0px (--cmdbar-lift=0px)" && liftFor(null) === "0px (--cmdbar-lift=0px)"
            && LIFTED.every(([, b]) => /^calc\(\d+px \+ var\(--cmdbar-lift, 0px\)\)$/.test(b.trim()))
            && /max-height:\s*calc\(100vh - \d+px - var\(--cmdbar-lift, 0px\)\)/.test(ruleOf(".alertcard"))
            && /new ResizeObserver\(\s*cmdbarLift\s*\)\.observe\(/.test(H)
            && /window\.addEventListener\("resize",\s*cmdbarLift\)/.test(H) && /^cmdbarLift\(\);/m.test(H),
      () => LIFT_SRC === null ? "no cmdbarLift on the page"
            : "one row " + liftFor(ROW1) + ", two " + liftFor([...ROW1, ...ROW2]) + ", hidden " + liftFor([btn(0, 0)])
              + "; " + LIFTED.map(([s, b]) => s + " bottom:" + b.trim()).join(", "));

// 33. THE GUARD AND LOCK BARS' BUTTONS ARE AS WIDE AS THEIR WORDS (the review of 2026-11-29). .ctl is the chart's 40 px
// icon square, and nothing on the bars overrode it: measured in a lab, CONTINUE AT LOW SPEED, PROCEED and RELEASE LOW
// were 40 x 34 px with their words running 46-91 px down out of them; after, 145-246 px wide and nothing spilling.
const barCtl = [...STYLE_TEXT.matchAll(/([^{}]+)\{([^}]*)\}/g)]
  .filter(m => m[1].split(",").map(s => s.trim()).some(s => s === ".guardbar .ctl") && m[1].split(",").map(s => s.trim()).some(s => s === ".lockbar .ctl"))
  .map(m => m[2]);
check("33. the guard and lock bars' buttons are as wide as their words - width:auto over .ctl's 40 px square, and free to "
      + "grow taller when a narrow window wraps them",
      () => barCtl.some(d => /(^|;)\s*width:\s*auto/.test(d) && /(^|;)\s*height:\s*auto/.test(d))
            && /(^|[},])\s*\.ctl\{[^}]*width:\s*40px/.test(STYLE_TEXT),
      () => barCtl.length ? barCtl.map(d => d.trim()).join(" | ") : "no rule for .guardbar .ctl and .lockbar .ctl");

// 34. A CARD ABOVE THE BAR STOPS AT ITS TOP (the review of 2026-11-29, finding 39's "left"). The Lines and AIS tables,
// the Chart source card and Ask the manuals stand above the bar (z 40-41), and the clamp let them down over it: dragged
// to the chart's foot they lay over HOLD, RTH and E-STOP, and a click there was theirs. The page's own clampPanelPos (the
// drag, the restore and the reveal all come through it: 18, 21), with the bar where the pane measured it - at 1100 x 800
// on two rows (68 to 1032 px, its top at 702) and at 1600 x 900 on one (250 to 1350, its top at 840).
const pcard = (w, h, z) => ({ offsetWidth: w, offsetHeight: h, z });
const barAt = (l, t, r, b, shown = true) => ({ offsetHeight: shown ? b - t : 0, z: 8,
                                               getBoundingClientRect: () => ({ left: l, top: t, right: r, bottom: b }) });
const clampOn = (map, bar, el, left, top) => {
  const was = MAP; MAP = map; CMDBAR_EL = bar;
  try { return clampPanelPos(el, left, top); } finally { MAP = was; CMDBAR_EL = null; }
};
const M11 = { left: 0, top: 0, width: 1100, height: 800 }, B11 = barAt(68, 702, 1032, 788);
const M16 = { left: 0, top: 0, width: 1600, height: 900 }, B16 = barAt(250, 840, 1350, 888);
const CL = {
  over: clampOn(M11, B11, pcard(300, 96, 41), 400, 760),          // dragged down onto the bar: 702 - 6 - 96 = 600
  tall: clampOn(M11, B11, pcard(300, 650, 41), 400, 300),         // a tall card goes as high as it must: 46
  fits: clampOn(M11, B11, pcard(300, 96, 41), 400, 200),          // clear of it already: left where it is
  under: clampOn(M11, B11, pcard(196, 656, 7), 840, 140),         // the Mission status card, under the bar: not held
  beside: clampOn(M16, B16, pcard(150, 96, 41), 1440, 860),       // a wide window's corner, beside the bar: to the foot, 804
  edge: clampOn(M16, B16, pcard(150, 96, 41), 1350, 860),         // its left edge on the bar's right edge: beside, 804
  clip: clampOn(M16, B16, pcard(150, 96, 41), 1349, 860),         // a pixel over it: 840 - 6 - 96 = 738
  hidden: clampOn(M11, barAt(68, 702, 1032, 788, false), pcard(300, 96, 41), 400, 760),   // no bar shown: the foot, 704
  auto: clampOn(M11, B11, pcard(300, 96, "auto"), 400, 760),      // no z-index of its own: not above the bar, 704
};
check("34. A CARD ABOVE THE BAR STOPS AT ITS TOP: a table or card drawn over the bar, dragged onto it, stops 6 px above it "
      + "(600 px at 1100 x 800) - a tall one as high as it must - while one beside the bar (a wide window's corner) still goes "
      + "to the foot, and a card under the bar (the Mission status card, z 7), one with no z-index, or any card while the bar "
      + "is not shown is held by the chart's edges alone",
      () => CL.over.left === 400 && CL.over.top === 600 && CL.tall.top === 46 && CL.fits.left === 400 && CL.fits.top === 200
            && CL.under.top === 140 && CL.beside.left === 1440 && CL.beside.top === 804 && CL.edge.top === 804
            && CL.clip.top === 738 && CL.hidden.top === 704 && CL.auto.top === 704,
      () => Object.entries(CL).map(([k, c]) => k + " " + c.left + "," + c.top).join("; "));

// 34b. ... AND THEIR OWN PLACES END ABOVE IT. Until the operator moves a card it stands at its authored place, which the
// clamp does not touch - and the Lines table's foot was 44 px off the chart's, over the first buttons of a bar on two rows
// (measured at 1100 x 800: its foot at 756, the bar's top at 702), while the AIS table, the chart card and the Ask card,
// hung from their tops, ran down over the bar as they grew (.rsz lets a card be 82% of the window). Each now ends 66 px off
// the foot - the bar's own 12 px, its one row's 48 (measured: 86 px on two rows, less the second row's 38) and CMDBAR_GAP
// - and --cmdbar-lift higher: the Lines table's foot is there and its head 8 px inside the top, and each card hung from
// its top is no taller than the room down to it. The controls window, which has no bar, keeps its own sizes.
const styleOf = id => ((H.match(new RegExp('<div id="' + id + '" style="([^"]*)"')) || [])[1] || "");
const topOf = id => +((styleOf(id).match(/(^|;)top:(\d+)px/) || [])[2]);
const capOf = id => +((STYLE_TEXT.match(new RegExp("body:not\\(\\.ui-controls\\) #" + id
                     + "\\{max-height:min\\(82vh, calc\\(100vh - (\\d+)px - var\\(--cmdbar-lift, 0px\\)\\)\\);\\}")) || [])[1]);
const BAR_FOOT = +((BAR.match(/(^|;)\s*bottom:\s*(\d+)px/) || [])[2]), ONE_ROW = 48;
const GAP_PX = +((optional(() => grabDecl("CMDBAR_GAP")).match(/=\s*(\d+)/) || [])[1]);
const ROOM = BAR_FOOT + ONE_ROW + GAP_PX;
const linesFoot = +((styleOf("lineTablePanel").match(/(^|;)bottom:calc\((\d+)px \+ var\(--cmdbar-lift, 0px\)\)/) || [])[2]);
const CAPS = { lineTablePanel: capOf("lineTablePanel"), aisTablePanel: capOf("aisTablePanel"), chartPanel: capOf("chartPanel"),
               askCard: capOf("askCard") };
check("34b. ... and their own places end above it: the Lines table's foot " + ROOM + " px off the chart's (the bar's 12, its "
      + "row's 48, the gap's 6) and the rows past the first higher, its head inside the window; the AIS table, the chart card "
      + "and the Ask card no taller than the room from their tops down to there - in the chart window only",
      () => ROOM === 66 && linesFoot === ROOM && CAPS.lineTablePanel === ROOM + 8
            && ["aisTablePanel", "chartPanel", "askCard"].every(id => Number.isFinite(topOf(id)) && CAPS[id] === topOf(id) + ROOM),
      () => "room " + ROOM + " (bar foot " + BAR_FOOT + ", gap " + GAP_PX + "); Lines foot " + linesFoot + "; caps "
            + JSON.stringify(CAPS) + "; tops " + JSON.stringify({ ais: topOf("aisTablePanel"), chart: topOf("chartPanel"), ask: topOf("askCard") }));

// 34c. THE CHART'S CREDIT STANDS BESIDE THE BAR (the review of 2026-11-29, finding 39's "left"). One line in the corner,
// 90 px wide at right 8, its first 30 px were under a bar of two rows at 1100 and 1024 px. The bar keeps its insets clear
// (32b: 68 px a side), so a credit no wider than the inset less its own offset and a gap is beside the bar at every width
// - two lines, its padding inside its width - and clear of the Mission status card's own place, 64 px in (vcardDefaultPos).
const ATTRIB = ruleOf(".attrib");
const aRight = +((ATTRIB.match(/(^|;)\s*right:\s*(\d+)px/) || [])[2]), aMax = +((ATTRIB.match(/(^|;)\s*max-width:\s*(\d+)px/) || [])[2]);
const vcardIn = +((grab("vcardDefaultPos").match(/r\.width - 196 - (\d+)/) || [])[1]);
check("34c. the chart's credit stands beside the bar at every width: two lines no wider than the bar's inset less its "
      + "offset and a gap, its padding inside that width - and clear of the Mission status card's own place",
      () => Number.isFinite(aRight) && Number.isFinite(aMax) && /(^|;)\s*box-sizing:\s*border-box/.test(ATTRIB)
            && aRight + aMax <= insetR - 4 && Number.isFinite(vcardIn) && aRight + aMax <= vcardIn
            && /<div class="attrib" id="chartCredit">Chart:<br><a [^>]*>NOAA ENC<\/a><\/div>/.test(H),
      () => "right " + aRight + " + max-width " + aMax + " = " + (aRight + aMax) + " px; the bar's inset " + insetR
            + ", the card's " + vcardIn + "; rule: " + ATTRIB.trim().slice(0, 140));

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)"
                  : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
