// tests/ui_tooltips.js - a hover tip the pointer can never occlude.
//
// Andy: every informational popup was partially hidden under the pointer. Those were
// NATIVE title tooltips - drawn by the browser, positioned by the browser, not the
// page's to move. So static/asv.html now carries ONE delegated layer (#uiTip) that
// takes over from [title]: on hover the title is STASHED off the element (suppressing
// the native tip) and the text is shown anchored to the ELEMENT - below its left edge,
// flipped ABOVE when the bottom would clip, clamped to the viewport - so the pointer,
// sitting on the control, sits on the tip never. Verified live before these checks:
// stash, placement, no-overlap, bottom-edge flip, restore, and the mid-hover-writer
// guard all measured in a browser.
//
// PROVEN BY MUTATION - five mutations RUN against static/asv.html, 5/5 caught (recorded results):
//   * tipPos loses its bottom-edge flip            -> caught by 2
//   * tipPos loses its horizontal clamp            -> caught by 3
//   * the stash stops suppressing the native tip
//     (title left in place)                        -> caught by 5
//   * the restore stops guarding for a mid-hover
//     writer (unconditional restore)               -> caught by 6
//   * the delegation loses its stay-inside guard
//     (moving across a control's children kills
//     the tip)                                     -> caught by 7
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
  let ok, note;
  try {
    ok = !!(typeof cond === "function" ? cond() : cond);
    note = typeof detail === "function" ? detail() : detail;
  } catch (e) { ok = false; note = "THREW: " + e.message; }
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

console.log("Hover tips — anchored to the control, never under the pointer:");

// The REAL constants, parsed out of the page - a copied value here would drift.
const GAP = +(H.match(/TIP_GAP = (\d+)/) || [])[1];
const MARGIN = +(H.match(/TIP_MARGIN = (\d+)/) || [])[1];
const tipPos = new Function("TIP_GAP", "TIP_MARGIN", grab("tipPos") + "; return tipPos;")(GAP, MARGIN);
const R = (l, t, w, h) => ({left: l, top: t, right: l + w, bottom: t + h});

// 1. The default: below the control, aligned to its left edge, with the gap.
check("1. the tip hangs BELOW the control - where the pointer, on the control, cannot be",
      () => {
        const p = tipPos(R(100, 50, 80, 20), 200, 60, 1280, 720);
        return p.left === 100 && p.top === 70 + GAP;
      },
      () => JSON.stringify(tipPos(R(100, 50, 80, 20), 200, 60, 1280, 720)));

// 2. The bottom edge: flip ABOVE, still clear of the control.
check("2. at the bottom edge it flips ABOVE the control",
      () => {
        const p = tipPos(R(100, 690, 80, 20), 200, 60, 1280, 720);
        return p.top === 690 - GAP - 60 && p.top + 60 <= 690;
      },
      "tipBottom 700 <= controlTop 708 - measured live before this check existed");

// 3. The right edge: clamped inside the viewport.
check("3. at the right edge it clamps fully on-screen",
      () => {
        const p = tipPos(R(1250, 50, 20, 20), 300, 60, 1280, 720);
        return p.left === 1280 - 300 - MARGIN && p.left >= 0;
      },
      () => "left=" + tipPos(R(1250, 50, 20, 20), 300, 60, 1280, 720).left);

// 4. A tiny window with no room above OR below: best effort, never negative.
check("4. with no room either side it degrades to below, never off the top",
      () => {
        const p = tipPos(R(10, 30, 80, 20), 200, 200, 1280, 240);
        return p.top >= MARGIN;
      },
      "a tip pushed to negative coordinates is a tip nobody can read");

// 5-7. The mechanism, by source shape.
const MECH = H.slice(H.indexOf("const TIP_DELAY_MS"), H.indexOf("function drawAIS"));
check("5. hover STASHES the title off the element - that is what suppresses the native tip",
      () => /tipStash = text; el\.removeAttribute\("title"\)/.test(MECH),
      "two tips at once (native + ours) would be worse than the bug");
check("6. the restore is GUARDED: a title already back on the element is not overwritten, and no empty words are put back",
      () => /if\(tipStash && !tipEl\.getAttribute\("title"\)\) tipEl\.setAttribute\("title", tipStash\)/.test(MECH),
      "a title written mid-hover is in the stash by then (tipWatch, 13), so the newest words come back");
// (DRIVEN since 2026-12-26: the source line it read is two lines now - a titled control INSIDE the hovered one takes
// the tip over, 19-19k - and "its own children" is the half that must not change)
{
  const W = pageWorld();
  W.body('<div id="mi_row" title="The speed she is ordered"><span id="mi_lbl">Speed</span><b id="mi_val">6.0 kn</b></div>');
  const row = W.q("#mi_row");
  W.over(row); W.wait();
  W.out(row, W.q("#mi_lbl")); W.over(W.q("#mi_lbl")); W.out(W.q("#mi_lbl"), W.q("#mi_val")); W.over(W.q("#mi_val"));
  check("7. DRIVEN: moving within the hovered control's own children keeps the tip up - never taken down, its words the control's",
        () => W.uiTip.style.display === "block" && W.uiTip.textContent === "The speed she is ordered" && W.downs === 0 && !row.hasAttribute("title"),
        () => "tip " + W.uiTip.style.display + " " + JSON.stringify(W.uiTip.textContent) + ", taken down " + W.downs + "x");
}
// ... and the same INSIDE AN ELEMENT WHOSE TITLE IS EMPTY (the review of the Kind row's fixes, 2026-12-26). With the
// hovered control's own title off, the nearest "[title]" above one of its children is that element: it is not a
// control inside the hovered one, so the move must not take the tip down to look again.
{
  const W = pageWorld();
  W.body('<div id="mi_card" title=""><div id="mi_row" title="The speed she is ordered"><span id="mi_lbl">Speed</span><b id="mi_val">6.0 kn</b></div></div>');
  const row = W.q("#mi_row");
  W.over(row); W.wait();
  W.out(row, W.q("#mi_lbl")); W.over(W.q("#mi_lbl")); W.out(W.q("#mi_lbl"), W.q("#mi_val")); W.over(W.q("#mi_val"));
  check("7b. DRIVEN: ... and inside an element whose title is EMPTY the same: the tip stays up through the moves, and that "
        + "element's empty title is left as it is",
        () => W.uiTip.style.display === "block" && W.uiTip.textContent === "The speed she is ordered" && W.downs === 0
              && !row.hasAttribute("title") && W.q("#mi_card").getAttribute("title") === "",
        () => "tip " + W.uiTip.style.display + " " + JSON.stringify(W.uiTip.textContent) + ", taken down " + W.downs + "x; the outer title "
            + JSON.stringify(W.q("#mi_card").getAttribute("title")));
}
check("8. a mousedown hides the tip - a click means acting, not reading",
      () => /addEventListener\("mousedown", hideUiTip, true\)/.test(MECH),
      "");
// ⚠⚠ 10. DRIVEN: A RUNTIME WRITE DOES NOT RE-ARM THE NATIVE TIP UNDER THE POINTER. Check 6
// holds the restore on LEAVE; this holds the write DURING the hover, which is the half that
// undid the mechanism. Five readouts rewrite their titles at runtime and the suppression
// works by REMOVING the attribute, so a plain `el.title = ...` put it straight back - on
// EVERY state frame for any tip carrying a live value. The fuel pill is the sharp case: its
// tooltip is the only place `endurance_h` and `range_nm` appear at all, so it is a tip the
// operator dwells on, and it was re-attached four times a second while they read it.
// ⚠ THE PAIR IS THE CHECK. The un-hovered element must still get its attribute, or a
// "fix" that simply never wrote a title would pass the first half and take every tooltip on
// the page away.
{
  const mkEl = () => { const a = {}; return {
    title: "", setAttribute(k, v){ a[k] = v; this.title = v; },
    getAttribute(k){ return a[k]; }, removeAttribute(k){ delete a[k]; this.title = ""; } }; };
  const uiTip = { style: { display: "none" }, textContent: "" };
  const $ = () => uiTip;
  let tipEl = null, tipStash = "", tipOuter = [];
  eval(grab("setTip")); eval(grab("tipSay"));

  const hovered = mkEl(), other = mkEl();
  tipEl = hovered; tipStash = "old text";
  hovered.title = "";                       // the hover has already stashed it away
  setTip(hovered, "new text while hovered");
  const onHovered = { attr: hovered.title, stash: tipStash };

  setTip(other, "written to an element nobody is on");
  const onOther = { attr: other.title, stash: tipStash };

  // ... and a tip that is ON SCREEN follows the value rather than freezing at the hover.
  uiTip.style.display = ""; uiTip.textContent = "old text";
  setTip(hovered, "fresher still");
  const shown = uiTip.textContent;

  check("10. DRIVEN: a runtime title write during a hover goes to the STASH, not back onto "
        + "the element - and an un-hovered element still gets its title",
        () => onHovered.attr === "" && onHovered.stash === "new text while hovered"
              && onOther.attr === "written to an element nobody is on"
              && shown === "fresher still",
        () => "hovered: attribute " + JSON.stringify(onHovered.attr) + " (empty = the native "
            + "tip stays suppressed), stash " + JSON.stringify(onHovered.stash)
            + "; un-hovered: " + JSON.stringify(onOther.attr)
            + "; the shown tip followed the value -> " + JSON.stringify(shown));
  // ... and a control that HOLDS the hovered one has its title stashed too (19): words written to it wait there
  const holder = mkEl();
  tipOuter = [[holder, "Drag to move"]];
  setTip(holder, "Drag to move the card");
  check("10b. DRIVEN: words written to a control that HOLDS the hovered one go to its own stash, not onto it",
        () => holder.title === "" && tipOuter[0][1] === "Drag to move the card" && tipStash === "fresher still",
        () => "holder's attribute " + JSON.stringify(holder.title) + ", its stash " + JSON.stringify(tipOuter[0][1])
            + "; the hovered control's stash untouched: " + JSON.stringify(tipStash));
}

check("9. the tip element is pointer-transparent and wraps long text",
      () => /id="uiTip"[^>]*pointer-events:none/.test(H) && /id="uiTip"[^>]*max-width:\s*\d+px/.test(H),
      "a tip that catches the mouse would flicker; a nowrap tip would run off-screen");

// -- 11. NOBODY INSIDE THE 4 Hz FRAME WRITES `title` DIRECTLY ---------------------------
// ⚠⚠ CHECK 10 PROVES THE MECHANISM; THIS PROVES IT IS USED. The suppression works by
// REMOVING the title attribute while the element is hovered, so any runtime write puts it
// straight back - and setTip is the one door that does not. The defect this catches is not
// hypothetical: the energy pill's FUEL branch was routed through setTip and given the comment
// "see setTip: not under the pointer", while the BATTERY branch SEVEN LINES BELOW IT, on the
// same pill in the same frame, kept writing `pill.title` directly. The fix landed for a fuel
// vessel and missed every battery one, which is this console's own default hull.
//
// ⚠ SCOPED TO onState's OWN SOURCE, not to a line range, so it follows the function. A tip
// written once at construction cannot be re-armed under a pointer and is not in scope.
{
  const on = grab("onState");
  const direct = (on.match(/[A-Za-z_$][\w$]*\.title\s*=/g) || []);
  check("11. no writer inside the 4 Hz telemetry frame re-arms the native tip - every one "
        + "goes through setTip",
        () => direct.length === 0,
        () => direct.length
                ? direct.length + " direct write(s) in onState: " + direct.join(", ")
                  + " - each re-attaches the native tooltip under the pointer four times a second"
                : "onState writes no title directly; " + (on.match(/setTip\(/g) || []).length
                  + " call(s) go through the guarded writer");
}

// -- 12. ... AND THE PER-FRAME CARDS onState CALLS OUT TO -------------------------------
// ⚠ THE FRAME IS NOT ONLY onState'S OWN BODY. It calls updateRunTime, updateWaterUI and
// updateEnvUI on every telemetry frame, and a tip rewritten in one of those is rewritten just
// as often as one written inline - the run-time tip is a LIVE readout the operator dwells on.
{
  const fns = ["updateRunTime", "updateWaterUI", "updateEnvUI"];
  const bad = [];
  for (const f of fns) {
    const src = grab(f);
    const d = (src.match(/[A-Za-z_$][\w$]*\.title\s*=/g) || []);
    if (d.length) bad.push(f + ": " + d.join(", "));
  }
  check("12. ... and neither do the cards it refreshes on every frame",
        () => bad.length === 0,
        () => bad.length ? bad.join(" | ")
                         : fns.join(", ") + " all write through setTip");
}

// ==== 13-18. DRIVEN: THE TIP HOLDS STEADY UNDER A STILL POINTER (2026-10-14) ================================ //
// Andy: "hovering tool tips flash rather than hold steady so I can read them. Fix this." Measured live on the build
// before the fix, the pointer still for 10 s:
//   * CHART WINDOW: the mission speed readout's title was rewritten 86 times in 8 s by a DIRECT `.title =` write (not
//     setTip), and was back on the hovered element in 107 of 108 samples - the browser's own tip re-armed under the
//     cursor ten times a second;
//   * CONTROLS WINDOW: the mirror replaced the whole Path planning card on each reading change, so the hovered Go
//     button was a NEW element 4 times in 10 s, carrying its title (the browser's tip again) while ours stayed on the
//     node that had gone.
// The fix, each half driven here through the page's OWN code - its whole tooltip layer and its mirror, evaluated
// together over a small DOM:
//   * tipWatch: the hovered control is observed while the pointer is on it; a title written to it - by ANY writer -
//     is taken off before the page is next drawn (the microtask checkpoint, `settle` here) and becomes the tip's words
//     (13-16);
//   * the mirror PATCHES its cards after their first picture (uiMorph): the hovered control is kept, brought up to
//     date (17-18).
function grabDecl(name) {
  for (const kw of ["const ", "let "]) {
    const i = H.indexOf(kw + name + " =");
    if (i >= 0) return H.slice(i, H.indexOf(";", i) + 1);
  }
  throw new Error("test setup: declaration " + name + " not found (renamed?)");
}
function pageWorld(opts) {
  const handlers = {}, timers = [], observers = [], queued = new Set();
  const W = { downs: 0, threw: [] };
  // every world built is kept on the function itself (it is called from checks above this line, where a const
  // declared here would not be made yet): the suite's last check asks each whether a handler of the page's threw in it
  (pageWorld.worlds = pageWorld.worlds || []).push(W);
  // #uiTip: counts every time it is taken DOWN while up - a flash is exactly that
  let disp = "none";
  const style = { left: "", top: "" };
  Object.defineProperty(style, "display", { get: () => disp,
    set: v => { if (disp !== "none" && v === "none") W.downs++; disp = v; } });
  const uiTip = { style, textContent: "", get offsetWidth() { return 200; },
                  get offsetHeight() { return this.textContent.length > 40 ? 120 : 40; } };
  W.uiTip = uiTip;
  class MO {
    constructor(cb) { this.cb = cb; this.on = new Set(); this.q = []; observers.push(this); }
    observe(el, o) { this.on.add(el); this.filter = o && o.attributeFilter; }
    disconnect() { this.on.clear(); this.q = []; queued.delete(this); }
  }
  function notify(el, k) {
    for (const o of observers) {
      if (!o.on.has(el) || (o.filter && !o.filter.includes(k))) continue;
      o.q.push({ type: "attributes", target: el, attributeName: k }); queued.add(o);
    }
  }
  // the microtask checkpoint: everything that runs before the browser next paints or hit-tests. A browser goes ROUND
  // until no observer has records left: what a callback itself writes or takes off is delivered in the same checkpoint,
  // to that callback again (the layer's "our own removal"). With one round only, that second run was never driven.
  // (50 rounds without rest is a layer that feeds itself: kept, and said by the suite's last check.)
  W.settle = () => {
    for (let round = 0; queued.size; round++) {
      if (round === 50) { W.threw.push("settle: the observers did not come to rest in 50 rounds"); for (const o of queued) o.q = []; queued.clear(); break; }
      for (const o of [...queued]) { queued.delete(o); const q = o.q; o.q = []; if (q.length) o.cb(q, o); }
    }
  };
  // ---- a small DOM: elements, text, attributes in order, parse and serialize ----
  function detach(n) { if (n.parentNode) { const k = n.parentNode.kids; k.splice(k.indexOf(n), 1); n.parentNode = null; } }
  function Text(v) { const t = { nodeType: 3, nodeValue: v, parentNode: null, remove() { detach(t); } }; return t; }
  function El(tag) {
    const attrs = new Map();
    const el = { nodeType: 1, tagName: tag.toUpperCase(), kids: [], parentNode: null, rect: null,
      get id() { return attrs.get("id") || ""; },
      get attributes() { return [...attrs].map(([name, value]) => ({ name, value })); },
      get childNodes() { return el.kids; },
      get firstElementChild() { return el.kids.find(k => k.nodeType === 1) || null; },
      get isConnected() { let n = el; while (n.parentNode) n = n.parentNode; return n === DOC; },
      getAttribute: k => (attrs.has(k) ? attrs.get(k) : null), hasAttribute: k => attrs.has(k),
      setAttribute(k, v) { attrs.set(k, String(v)); notify(el, k); },
      removeAttribute(k) { if (attrs.delete(k)) notify(el, k); },
      get title() { return attrs.get("title") || ""; }, set title(v) { el.setAttribute("title", v); },
      appendChild(c) { detach(c); c.parentNode = el; el.kids.push(c); return c; },
      replaceChild(c, old) { detach(c); el.kids[el.kids.indexOf(old)] = c; c.parentNode = el; old.parentNode = null; return old; },
      remove() { detach(el); },
      contains(x) { for (let n = x; n; n = n.parentNode) if (n === el) return true; return false; },
      closest(s) { for (let n = el; n && n.nodeType === 1; n = n.parentNode) if (s === "[title]" && n.hasAttribute("title")) return n; return null; },
      getBoundingClientRect: () => el.rect || { left: 100, top: 50, right: 180, bottom: 70, width: 80, height: 20 },
      get outerHTML() { return ser(el); },
      set outerHTML(h) { el.parentNode.replaceChild(parse(h), el); },
    };
    return el;
  }
  function ser(n) {
    if (n.nodeType === 3) return n.nodeValue;
    const t = n.tagName.toLowerCase();
    return "<" + t + n.attributes.map(a => " " + a.name + '="' + a.value + '"').join("") + ">" + n.kids.map(ser).join("") + "</" + t + ">";
  }
  function parse(h) {
    const top = El("frag"), stack = [top], re = /<(\/?)([a-z0-9]+)((?:\s+[\w-]+="[^"]*")*)\s*>|([^<]+)/gi;
    let m;
    while ((m = re.exec(h))) {
      if (m[4] != null) { stack[stack.length - 1].appendChild(Text(m[4])); continue; }
      if (m[1]) { stack.pop(); continue; }
      const e = El(m[2]);
      for (const a of m[3].matchAll(/([\w-]+)="([^"]*)"/g)) e.setAttribute(a[1], a[2]);
      stack[stack.length - 1].appendChild(e); stack.push(e);
    }
    return top.firstElementChild;
  }
  function find(n, s) {
    if (n.nodeType !== 1) return null;
    if (s[0] === "#" ? n.id === s.slice(1) : (n.getAttribute("class") || "").split(" ").includes(s.slice(1))) return n;
    for (const k of n.kids) { const f = find(k, s); if (f) return f; }
    return null;
  }
  // the tree above the page's own: <body> in <html> in the DOCUMENT, which is a node and not an element - it has no
  // attributes to ask for. In a browser the layer's walk up from a hovered control ends there.
  const DOC = { nodeType: 9, parentNode: null }, html = El("html"), root = El("body");
  html.appendChild(root); html.parentNode = DOC;
  W.body = h => { root.kids.length = 0; root.appendChild(parse(h)); };
  W.q = s => find(root, s);
  W.el = (id, title, rect) => { const e = El("span"); e.setAttribute("id", id); if (title != null) e.setAttribute("title", title);
                                e.rect = rect || null; root.appendChild(e); return e; };
  // (a handler that throws does not stop a browser's page: the error is reported and the page goes on. Here it is
  // kept on the world, and the suite's last check says it by name - a throw is a failed check, not a crash)
  const fire = (ev, e) => { try { handlers[ev](e); } catch (x) { W.threw.push(ev + ": " + String((x && x.message) || x)); } };
  W.over = el => fire("mouseover", { target: el });
  W.out = (el, to) => fire("mouseout", { target: el, relatedTarget: to || null });
  W.wait = () => { const t = timers.splice(0); t.forEach(f => f()); };          // the hover delay elapses
  W.sync = (html, vals) => W.api.applyUISync({ t: "sync", html, vals: vals || {} });
  // the field that has the focus, and whether the operator is in this window at all (a window left keeps its focused field)
  W.focus = el => { document.activeElement = el; }; W.here = true;
  const document = {
    addEventListener: (ev, fn) => { handlers[ev] = fn; }, activeElement: null, hasFocus: () => W.here,
    querySelector: s => find(root, s), getElementById: id => find(root, "#" + id),
    createElement: t => (t === "template" ? { set innerHTML(h) { this.content = { firstElementChild: parse(h) }; } } : El(t)),
  };
  const window = { addEventListener: () => {} };
  // (19k: a browser that has NO MutationObserver - not on window, and not as a bare name either: there a layer that
  // made its observer without asking would stop the page's script at that line)
  const Observer = opts && opts.noObserver ? undefined : MO;
  if (Observer) window.MutationObserver = Observer;
  const $ = s => (s === "#uiTip" ? uiTip : null);
  const setTimeout = fn => { timers.push(fn); return timers.length; }, clearTimeout = () => { timers.length = 0; };
  const SRC = H.slice(H.indexOf("const TIP_DELAY_MS"), H.indexOf("function drawAIS")) + "\n"
            + [grabDecl("UI_BRIDGED"), grabDecl("uiMirrored"), grab("uiSameNode"), grab("uiMorph"),
               H.includes("function uiKeeps(") ? grab("uiKeeps") : "", grab("applyUISync")].join("\n");
  // eslint-disable-next-line no-new-func
  W.api = new Function("document", "window", "$", "setTimeout", "clearTimeout", "MutationObserver", "innerWidth", "innerHeight",
                       "syncUICards", SRC + "\nreturn { applyUISync, setTip };")
                      (document, window, $, setTimeout, clearTimeout, Observer, 1280, 720, () => {});
  return W;
}

// -- 13. THE CHART WINDOW'S CASE: a DIRECT title write, four times a second, under a still pointer --------------- //
{
  const W = pageWorld();
  const go = W.el("mi_speed", "Speed: 6.0 kn"), other = W.el("v_set", "Set 0.4 kn");
  W.over(go); W.wait();
  const up = W.uiTip.style.display === "block" && W.uiTip.textContent === "Speed: 6.0 kn" && !go.hasAttribute("title");
  let present = 0;
  for (let i = 0; i < 40; i++) {                      // ten seconds of the frame writing it directly
    go.title = "Speed: " + (6 + i / 100).toFixed(2) + " kn";
    W.settle();
    if (go.hasAttribute("title")) present++;
  }
  const words = W.uiTip.textContent, downs = W.downs;
  other.title = "Set 0.6 kn"; W.settle();              // ... and a control nobody is on keeps what is written to it
  const otherKept = other.getAttribute("title") === "Set 0.6 kn";
  W.out(go, null);
  const back = go.getAttribute("title");
  check("13. DRIVEN: a title written DIRECTLY to the hovered control 40 times never stays on it, the tip follows "
        + "the words without once coming down, and an un-hovered control keeps its own",
        () => up && present === 0 && words === "Speed: 6.39 kn" && downs === 0 && otherKept && back === "Speed: 6.39 kn",
        () => "shown " + up + "; on the hovered control after the checkpoint " + present + "/40 (the browser's own tip "
            + "re-armed each time); tip reads " + JSON.stringify(words) + ", taken down " + downs + "x; un-hovered kept "
            + otherKept + "; restored on leave " + JSON.stringify(back));
}

// -- 14. Words written during the hover DELAY are the ones shown ------------------------------------------------ //
{
  const W = pageWorld();
  const b = W.el("mi_activity", "Transiting");
  W.over(b); b.title = "Transiting - 2.1 km to go"; W.settle(); W.wait();
  check("14. DRIVEN: words written during the hover delay are the ones the tip shows, not those it had when the hover began",
        () => W.uiTip.style.display === "block" && W.uiTip.textContent === "Transiting - 2.1 km to go" && !b.hasAttribute("title"),
        () => "tip " + W.uiTip.style.display + " " + JSON.stringify(W.uiTip.textContent));
}

// -- 15. A title CLEARED mid-hover takes the tip down, and the old words do not come back --------------------------- //
{
  const W = pageWorld();
  const b = W.el("b_passage", "Plan the passage");
  W.over(b); W.wait();
  const was = W.uiTip.style.display;
  b.title = ""; W.settle();
  const after = W.uiTip.style.display;
  W.out(b, null);
  const back = b.getAttribute("title");
  check("15. DRIVEN: a title CLEARED mid-hover takes the tip down, and the old words are not put back on leave",
        () => was === "block" && after === "none" && !back,
        () => "tip " + was + " -> " + after + "; title after leave " + JSON.stringify(back));
}

// -- 16. A tip that GROWS while up is placed again -------------------------------------------------------------- //
{
  const W = pageWorld();
  const b = W.el("v_water", "short", { left: 100, top: 690, right: 180, bottom: 710, width: 80, height: 20 });
  W.over(b); W.wait();                                  // at the bottom edge: flipped ABOVE the control
  const top0 = parseFloat(W.uiTip.style.top);
  b.title = "x".repeat(60); W.settle();                 // three times as tall
  const top1 = parseFloat(W.uiTip.style.top), h1 = W.uiTip.offsetHeight;
  check("16. DRIVEN: a tip that grows while up is placed again - flipped above the control, it never reaches down over it",
        () => top0 + 40 <= 690 && top1 + h1 <= 690,
        () => "before: top " + top0 + " (40 tall); after: top " + top1 + " (" + h1 + " tall), bottom " + (top1 + h1)
            + " against the control's top 690");
}

// -- 17. THE CONTROLS WINDOW'S CASE: the mirror keeps the hovered control --------------------------------------- //
{
  const W = pageWorld();
  W.body('<div id="pathPanel"><button id="gt_go" title="Go">Go</button><span id="pp_rd" title="Range">--</span></div>');
  const boot = W.q("#gt_go");
  const pic = km => '<div id="pathPanel"><button id="gt_go" title="Go: ' + km + ' km">Go</button>'
                  + '<span id="pp_rd" title="Range ' + km + '">' + km + ' km</span></div>';
  W.sync({ "#pathPanel": pic("4.0") });
  const first = W.q("#gt_go");
  W.over(first); W.wait();
  let same = 0, onIt = 0;
  for (const km of ["3.9", "3.8", "3.7"]) {             // three reading changes while the pointer is still
    W.sync({ "#pathPanel": pic(km) }); W.settle();
    if (W.q("#gt_go") === first) same++;
    if (first.hasAttribute("title")) onIt++;
  }
  const rd = W.q("#pp_rd");
  check("17. DRIVEN: the first picture REPLACES the card (the boot's nodes dropped); every later one PATCHES it - the "
        + "hovered control is the same element through three reading changes, its new words in the tip, never on it",
        () => first !== boot && same === 3 && onIt === 0 && first.isConnected && W.downs === 0
              && W.uiTip.textContent === "Go: 3.7 km" && rd.getAttribute("title") === "Range 3.7" && rd.kids[0].nodeValue === "3.7 km",
        () => "first picture replaced the boot's button " + (first !== boot) + "; kept " + same + "/3; title on it "
            + onIt + "x; tip " + JSON.stringify(W.uiTip.textContent) + ", taken down " + W.downs + "x; readout "
            + JSON.stringify(rd.kids[0].nodeValue) + " / " + JSON.stringify(rd.getAttribute("title")));
  // ... and when the picture takes the hovered control's title AWAY, the tip comes down and nothing stale returns
  W.sync({ "#pathPanel": '<div id="pathPanel"><button id="gt_go">Go</button><span id="pp_rd" title="Range 3.7">3.7 km</span></div>' });
  W.settle();
  const down = W.uiTip.style.display;
  W.out(first, null);
  check("17b. DRIVEN: a picture that drops the hovered control's title takes the tip down, and the old words are not put back",
        () => down === "none" && !first.getAttribute("title"),
        () => "tip " + down + "; title after leave " + JSON.stringify(first.getAttribute("title")));
}

// -- 18. The patch is exact: kept, rebuilt, added, removed --------------------------------------------------------- //
{
  const W = pageWorld();
  W.body('<div id="rocPanel"><ul id="rl"><li id="r1">one</li></ul></div>');
  W.sync({ "#rocPanel": '<div id="rocPanel"><ul id="rl"><li id="r1" style="color:red">one</li><li id="r2">two</li></ul><i id="gone">x</i></div>' });
  const r1 = W.q("#r1"), r2 = W.q("#r2");
  const want = '<div id="rocPanel" class="x"><ul id="rl"><li id="r1">one!</li><li id="r3">three</li><li id="r4">four</li></ul></div>';
  W.sync({ "#rocPanel": want });
  const got = W.q("#rocPanel").outerHTML;
  check("18. DRIVEN: the patched card is EXACTLY the picture - an attribute dropped, text changed, a node of another id "
        + "rebuilt, a row added, a trailing node removed - and the row still there is the same element",
        () => got === want && W.q("#r1") === r1 && W.q("#r3") !== r2 && !W.q("#gone"),
        () => (got === want ? "card == picture" : "card " + got) + "; row 1 kept " + (W.q("#r1") === r1)
            + "; row of another id rebuilt " + (W.q("#r3") !== r2));
}

// -- 18b-18g. A FIELD WITH THE FOCUS DOES NOT STOP ITS CARD (2026-12-27) -------------------------------------------- //
// A pick leaves the focus on its list. The mirror left a card alone while a field in it had the focus, so in the
// controls window the Engineering card's fuel and shaft stood still from a speed picked there until the next click in
// that window, and the Survey card's steps and estimates from any pick on it. The card is patched around the field now.
{
  const CARD = (fuel, more, sel) => '<div id="engCard"><b id="v_fuel">' + fuel + '</b><div id="rows">' + (more || "")
    + '<select id="sp_spd_survey"' + (sel || "") + '><option value="6">6 kn</option><option value="7">7 kn</option></select></div>'
    + '<input id="sp_harbor_m"><i id="tail">' + fuel + '</i></div>';
  const fuel = (W) => W.q("#v_fuel").kids[0].nodeValue + "/" + W.q("#tail").kids[0].nodeValue;
  const mk = () => { const W = pageWorld(); W.body('<div id="engCard"></div>'); W.sync({ "#engCard": CARD("81%") }, { sp_spd_survey: { value: "7" }, sp_harbor_m: { value: "" } }); return W; };
  {
    const W = mk(), list = W.q("#sp_spd_survey");
    W.focus(list); list.value = "6";                    // picked here; the chart has not answered yet
    W.sync({ "#engCard": CARD("80%") }, { sp_spd_survey: { value: "7" } });
    const one = [fuel(W), W.q("#sp_spd_survey") === list, list.isConnected, list.value].join(",");
    W.sync({ "#engCard": CARD("79%", "", ' title="Knots over the ground"') }, { sp_spd_survey: { value: "6" } });
    const two = [fuel(W), W.q("#sp_spd_survey") === list, list.getAttribute("title"), list.value].join(",");
    check("18b. DRIVEN: A LIST JUST PICKED FROM KEEPS THE FOCUS, AND ITS CARD GOES ON: every reading before and after it "
          + "follows the chart, what is new on the list itself comes too, the list is the same element, and what was "
          + "picked is not written over by a picture from before the pick",
          () => one === "80%/80%,true,true,6" && two === "79%/79%,true,Knots over the ground,6", () => one + " | " + two);
  }
  {
    const W = mk(), field = W.q("#sp_harbor_m"), list = W.q("#sp_spd_survey");
    W.focus(field); field.value = "25";                 // half typed
    W.sync({ "#engCard": CARD("80%") }, { sp_harbor_m: { value: "2" }, sp_spd_survey: { value: "6" } });
    const typing = [fuel(W), W.q("#sp_harbor_m") === field, field.value, list.value].join(",");
    W.here = false;                                     // ... and the operator goes to the chart's window
    W.sync({ "#engCard": CARD("78%") }, { sp_harbor_m: { value: "" }, sp_spd_survey: { value: "7" } });
    const away = [fuel(W), field.value, list.value].join(",");
    check("18c. DRIVEN: A NUMBER HALF TYPED is never written over, in this window or while the operator is in the other, "
          + "and the card goes on around it",
          () => typing === "80%/80%,true,25,6" && away === "78%/78%,25,7", () => typing + " | " + away);
  }
  {
    const W = mk(), list = W.q("#sp_spd_survey");
    W.focus(list); list.value = "6"; W.here = false;    // picked here, then the speed set again in the chart's window
    W.sync({ "#engCard": CARD("80%") }, { sp_spd_survey: { value: "7" } });
    const left = list.value; W.here = true; list.value = "6";
    W.sync({ "#engCard": CARD("79%") }, { sp_spd_survey: { value: "7" } });
    check("18d. DRIVEN: A LIST LEFT FOR THE OTHER WINDOW SHOWS WHAT THE CHART HOLDS, though it still has this window's focus; "
          + "back in this window a pick stands again",
          () => left === "7" && list.value === "6", () => "left: " + left + ", back: " + list.value);
  }
  {
    const other = CARD("70%").replace('<div id="engCard">', '<p id="engCard">').replace(/<\/div>$/, "</p>");   // the card of another kind
    const TAKES = { "#sp_spd_survey": [CARD("70%", '<u id="new">x</u>'),                              // a row before it: it would be rebuilt
                                       CARD("70%").replace('<div id="rows">', '<div id="lines">'),    // what holds it is another box now
                                       CARD("70%").replace(/<select[\s\S]*<\/select>/, ""), other],     // it is gone
                    "#sp_harbor_m": [CARD("70%").replace("<input", '<u id="new">x</u><input'),
                                     CARD("70%").replace(/<input[\s\S]*$/, "</div>"), other] };
    const held = [], after = [];
    for (const [id, pics] of Object.entries(TAKES)) {
      const W = mk(), field = W.q(id);
      W.focus(field);
      for (const pic of pics) {
        try { W.sync({ "#engCard": pic }); held.push([fuel(W), W.q(id) === field && field.isConnected].join(",")); }
        catch (e) { held.push("threw " + e.message); }  // (in the page a throw loses the whole picture, every other card's too)
      }
      W.focus(null); W.sync({ "#engCard": pics[0] });
      after.push([fuel(W), !!W.q("#new"), W.q(id) !== field].join(","));
    }
    check("18e. DRIVEN: A PICTURE THAT WOULD TAKE THE FIELD AWAY WAITS, a list's and a number's: something put before it, "
          + "another box around it, the field gone, the card of another kind - the card stands whole as it was, and the "
          + "next picture once the focus has left is taken",
          () => held.length === 7 && held.every((h) => h === "81%/81%,true") && after.join(" ") === "70%/70%,true,true 70%/70%,true,true",
          () => held.join(" ") + " | " + after.join(" "));
  }
  {
    const W = pageWorld();                              // a card with no picture yet: its first one replaces it whole
    W.body(CARD("--")); const list = W.q("#sp_spd_survey"); W.focus(list);
    W.sync({ "#engCard": CARD("81%") });
    const first = [fuel(W), W.q("#sp_spd_survey") === list].join(",");
    W.focus(null); W.sync({ "#engCard": CARD("81%") });
    check("18f. DRIVEN: THE FIRST PICTURE OF A CARD waits for the focus to leave it, as it always has: it replaces the card",
          () => first === "--/--,true" && fuel(W) === "81%/81%" && W.q("#sp_spd_survey") !== list, () => first + " | " + fuel(W));
  }
  {
    const W = pageWorld(); W.body('<div id="rocPanel"></div>');
    const ROC = (n) => '<div id="rocPanel">' + "<p>row</p>".repeat(n) + '<button id="roc_add">Add</button></div>';
    W.sync({ "#rocPanel": ROC(1) }); W.focus(W.q("#roc_add"));
    W.sync({ "#rocPanel": ROC(2) });
    check("18g. DRIVEN: A FOCUSED BUTTON HOLDS NOTHING BACK: the row its click added is shown", () => W.q("#rocPanel").outerHTML === ROC(2),
          () => W.q("#rocPanel").outerHTML);
  }
}

// -- 19. A TITLED CONTROL INSIDE A TITLED ONE (the review of the Kind row, 2026-12-26) ----------------------------- //
// A card's head says "Drag to move" and holds buttons with tips of their own - Waypoints, Draw and the fold button on
// the Survey card. A browser shows the nearest title at or above the pointer, so stashing ONE title was not enough:
//   * the button reached ACROSS the head (the usual way: the head's padding surrounds it): the head was the hovered
//     control, the button "inside it", so the bubble said "Drag to move" and the button kept its own title - the
//     browser's tip, under the pointer;
//   * the button reached directly: its title was stashed and the HEAD's stayed, which the browser shows for a child
//     that has none.
// Now the control under the pointer is the one whose words show, and the title of everything that holds it is
// stashed with it and comes back with it.
{
  const HEAD = '<div id="surveyPanel"><div id="surveyPanelHead" title="Drag to move"><span id="sv_ttl">Survey</span>'
             + '<button id="pp_tab_wpt" title="The plan\'s waypoints">Waypoints</button>'
             + '<button id="sv_draw" title="Arm the chart">Draw</button></div></div>';
  // (each one's title attribute, "-" where it carries none: an EMPTY attribute reads as nothing between the bars)
  const titles = (W) => ["#surveyPanelHead", "#pp_tab_wpt", "#sv_draw"].map((s) => { const t = W.q(s).getAttribute("title"); return t === null ? "-" : t; }).join("|");
  {
    const W = pageWorld(); W.body(HEAD);
    const head = W.q("#surveyPanelHead"), wpt = W.q("#pp_tab_wpt");
    W.over(head); W.wait();                             // across the head's own edge first
    const onHead = W.uiTip.textContent + " / " + titles(W);
    W.out(head, wpt); W.over(wpt);
    const during = W.uiTip.style.display + " / " + titles(W);   // the head's bubble is down, the button's not yet up
    W.wait();
    const onBtn = W.uiTip.style.display + " " + W.uiTip.textContent + " / " + titles(W);
    W.out(wpt, null);
    check("19. DRIVEN: a button reached ACROSS its card's head shows ITS OWN words - the head's bubble comes down, the "
          + "button's goes up after the delay - and while the pointer is on the button neither it nor the head carries a "
          + "title; on leave both are back",
          () => onHead === "Drag to move / -|The plan's waypoints|Arm the chart" && during === "none / -|-|Arm the chart"
                && onBtn === "block The plan's waypoints / -|-|Arm the chart"
                && titles(W) === "Drag to move|The plan's waypoints|Arm the chart" && W.uiTip.style.display === "none",
          () => JSON.stringify({ onHead, during, onBtn, after: titles(W) }));
  }
  {
    const W = pageWorld(); W.body(HEAD);
    const head = W.q("#surveyPanelHead"), wpt = W.q("#pp_tab_wpt"), draw = W.q("#sv_draw");
    W.over(wpt); W.wait();                              // straight onto the button
    const direct = W.uiTip.textContent + " / " + titles(W);
    W.out(wpt, head); W.over(head); W.wait();           // back onto the head's own area
    const back = W.uiTip.textContent + " / " + titles(W);
    W.out(head, draw); W.over(draw); W.wait();          // and on to the next button
    const next = W.uiTip.textContent + " / " + titles(W);
    W.out(draw, null);
    check("19b. DRIVEN: reached directly, the button's words show and the HEAD's title is off as well; back on the head's "
          + "own area the head's words show and the button has its title again; the next button takes over the same way",
          () => direct === "The plan's waypoints / -|-|Arm the chart" && back === "Drag to move / -|The plan's waypoints|Arm the chart"
                && next === "Arm the chart / -|The plan's waypoints|-" && titles(W) === "Drag to move|The plan's waypoints|Arm the chart",
          () => JSON.stringify({ direct, back, next, after: titles(W) }));
  }
  {
    const W = pageWorld(); W.body(HEAD);
    const head = W.q("#surveyPanelHead"), wpt = W.q("#pp_tab_wpt");
    W.over(wpt); W.wait();
    let present = 0;
    for (let i = 0; i < 10; i++) {                      // a writer puts the head's title back, ten times over
      head.title = "Drag to move (" + i + ")"; W.settle();
      if (head.hasAttribute("title")) present++;
    }
    const mid = W.uiTip.textContent + " / " + titles(W) + " / down " + W.downs;
    W.out(wpt, null);
    const left1 = titles(W);                            // the newest words written to it are the ones put back
    W.over(wpt); W.wait();
    W.api.setTip(head, "Drag to move the card");        // ... and a writer that asks properly, the same
    const mid2 = titles(W);
    W.out(wpt, null);
    const left2 = titles(W);
    W.api.setTip(head, "Drag the card");                // nobody on the button now: the words go onto the head itself
    check("19c. DRIVEN: a title written to the head while its button is hovered never stays on it and takes nothing "
          + "down - the button's words stay up - and the head's newest words are the ones put back on leave, by either "
          + "kind of writer; with the pointer gone, a write goes onto the head as it always did",
          () => present === 0 && mid === "The plan's waypoints / -|-|Arm the chart / down 0"
                && left1 === "Drag to move (9)|The plan's waypoints|Arm the chart" && mid2 === "-|-|Arm the chart"
                && left2 === "Drag to move the card|The plan's waypoints|Arm the chart"
                && titles(W) === "Drag the card|The plan's waypoints|Arm the chart",
          () => "on the head after the checkpoint " + present + "/10; " + mid + "; after leave " + left1 + "; setTip: " + mid2
              + " -> " + left2 + "; un-hovered write: " + titles(W));
  }
  {
    // the controls window: the picture takes the HEAD's title away while its button is hovered
    const W = pageWorld(); W.body(HEAD.replace("Arm the chart", "Arm"));
    W.sync({ "#surveyPanel": HEAD });                   // the first picture differs from the boot's card, so it replaces it
    const wpt = W.q("#pp_tab_wpt");
    W.over(wpt); W.wait();
    W.sync({ "#surveyPanel": HEAD.replace(' title="Drag to move"', "") }); W.settle();
    const up = W.uiTip.style.display + " " + W.uiTip.textContent;
    W.out(wpt, null);
    check("19d. DRIVEN: a picture that drops the head's title while its button is hovered leaves the button's tip up, and "
          + "the head's old words are not put back on leave",
          () => W.q("#pp_tab_wpt") === wpt && up === "block The plan's waypoints" && titles(W) === "-|The plan's waypoints|Arm the chart",
          () => up + "; after leave " + titles(W));
  }
  {
    // a control with no title of its own, inside a titled one: its holder's words, as before
    const W = pageWorld(); W.body(HEAD);
    W.over(W.q("#sv_ttl")); W.wait();
    check("19e. DRIVEN: the card's title, which has no words of its own, still shows the head's",
          () => W.uiTip.textContent === "Drag to move" && titles(W) === "-|The plan's waypoints|Arm the chart",
          () => JSON.stringify(W.uiTip.textContent) + " / " + titles(W));
  }
  {
    // EVERY holder, not the nearest: with the button's and the head's titles off, a browser would show the card's
    const W = pageWorld(); W.body(HEAD.replace('<div id="surveyPanel">', '<div id="surveyPanel" title="The Survey card">'));
    const all = () => W.q("#surveyPanel").getAttribute("title") + " > " + titles(W);
    W.over(W.q("#pp_tab_wpt")); W.wait();
    const during = W.uiTip.textContent + " / " + all();
    W.out(W.q("#pp_tab_wpt"), null);
    check("19f. DRIVEN: with a titled card round the titled head, the button's words show and NONE of the three carries a "
          + "title while the pointer is on it; all three are back on leave",
          () => during === "The plan's waypoints / null > -|-|Arm the chart" && all() === "The Survey card > Drag to move|The plan's waypoints|Arm the chart",
          () => during + "; after leave " + all());
  }
  // ── 19g-19k. the review of those fixes (2026-12-26): each is a fault the checks above let through ─────────────────
  {
    // a writer that CLEARS the head's title while its button is hovered: an empty title is still an attribute, so it
    // comes off like any other, and the old words do not come back on leave - as 15 has it for the hovered control
    const W = pageWorld(); W.body(HEAD);
    const head = W.q("#surveyPanelHead"), wpt = W.q("#pp_tab_wpt");
    W.over(wpt); W.wait();
    head.title = ""; W.settle();
    const mid = W.uiTip.style.display + " " + W.uiTip.textContent + " / " + titles(W);
    W.out(wpt, null);
    check("19g. DRIVEN: a writer that CLEARS the head's title while its button is hovered leaves no attribute on the head, "
          + "the button's tip stays up, and the head's old words are not put back on leave",
          () => mid === "block The plan's waypoints / -|-|Arm the chart" && titles(W) === "-|The plan's waypoints|Arm the chart",
          () => mid + "; after leave " + titles(W));
  }
  {
    // THE HOVERED BUTTON GOES WITH NO MOUSEOUT - a re-render took it, or the mirror's picture has something else in its
    // place - and the pointer is then on what held it. Every title taken is put back BEFORE the next control is looked
    // for: looked for first, the holder's title was still off, so no bubble came and its title went back under the
    // pointer, where the browser shows its own tip.
    const one = (W, s) => { const e = W.q(s); if (!e) return "gone"; const t = e.getAttribute("title"); return t === null ? "-" : t; };
    const W = pageWorld(); W.body(HEAD);
    W.over(W.q("#pp_tab_wpt")); W.wait();
    W.q("#pp_tab_wpt").remove();
    W.over(W.q("#sv_ttl")); W.wait();
    const plain = W.uiTip.style.display + " " + W.uiTip.textContent + " / "
                + ["#surveyPanelHead", "#pp_tab_wpt", "#sv_draw"].map((s) => one(W, s)).join("|");
    // ... and through the mirror: a row with a title, its Continue button hovered, and a picture with a countdown there
    const ROW = (inner) => '<div id="surveyPanel"><div id="svr1" title="Survey 1: 22 lines"><span id="svr1_n">S1</span>' + inner + "</div></div>";
    const M = pageWorld(); M.body(ROW('<i id="boot">boot</i>'));
    M.sync({ "#surveyPanel": ROW('<button id="svr1_cont" title="Continue the survey">Continue</button>') });
    const row = M.q("#svr1");
    M.over(M.q("#svr1_cont")); M.wait();
    M.sync({ "#surveyPanel": ROW('<span id="svr1_due">in 2 min</span>') }); M.settle();
    M.over(M.q("#svr1_due")); M.wait();
    const mirrored = (M.q("#svr1") === row) + " " + M.uiTip.style.display + " " + M.uiTip.textContent + " / " + one(M, "#svr1");
    check("19h. DRIVEN: the hovered button GONE with no mouseout, the pointer then on what held it: the holder's words show "
          + "and it carries no title - on the page, and through the mirror, where the row is kept and its button replaced",
          () => plain === "block Drag to move / -|gone|Arm the chart" && mirrored === "true block Survey 1: 22 lines / -",
          () => plain + "; mirrored: " + mirrored);
  }
  {
    // AN ELEMENT WITH NO TITLE BETWEEN the control and a titled holder: a tab's readings strip is titled and holds its
    // readouts inside rows that are not. The walk up goes on past them.
    const W = pageWorld();
    W.body('<div id="pathPanel"><div id="gt_read" title="What this tab works out to"><div id="gt_row"><span id="gt_lbl">Range</span>'
           + '<b id="gt_range" title="From the boat, straight line">1.2 km</b></div></div></div>');
    const three = () => ["#gt_read", "#gt_row", "#gt_range"].map((s) => { const t = W.q(s).getAttribute("title"); return t === null ? "-" : t; }).join("|");
    W.over(W.q("#gt_range")); W.wait();
    const during = W.uiTip.textContent + " / " + three();
    W.out(W.q("#gt_range"), null);
    check("19i. DRIVEN: with an untitled row between a readout and its titled strip, the readout's words show and the STRIP's "
          + "title is off as well while the pointer is on it; both are back on leave",
          () => during === "From the boat, straight line / -|-|-" && three() === "What this tab works out to|-|From the boat, straight line",
          () => during + "; after leave " + three());
  }
  {
    // THE HOLDER'S HOLDER, by each writer: the card round the head, its title written directly, asked through setTip,
    // and dropped by the mirror's picture, each while the head's button is hovered
    const CARD = HEAD.replace('<div id="surveyPanel">', '<div id="surveyPanel" title="The Survey card">');
    const W = pageWorld(); W.body(CARD.replace("Arm the chart", "Arm"));
    W.sync({ "#surveyPanel": CARD });                   // the first picture differs from the boot's card, so it replaces it
    const card = () => { const t = W.q("#surveyPanel").getAttribute("title"); return t === null ? "-" : t; };
    const wpt = W.q("#pp_tab_wpt"), BACK = "Drag to move|The plan's waypoints|Arm the chart";
    W.over(wpt); W.wait();
    W.q("#surveyPanel").title = "The Survey card (2)"; W.settle();
    const direct = card() + " > " + titles(W);
    W.out(wpt, null);
    const left1 = card() + " > " + titles(W);           // (the head's title read too: it was not written, and must be back)
    W.over(wpt); W.wait();
    W.api.setTip(W.q("#surveyPanel"), "The Survey card (3)");   // (read before any checkpoint: nothing is written to it at all)
    const asked = card();
    W.out(wpt, null);
    const left2 = card() + " > " + titles(W);
    W.over(wpt); W.wait();
    W.sync({ "#surveyPanel": CARD.replace(' title="The Survey card"', "") }); W.settle();
    const up = W.uiTip.style.display + " " + W.uiTip.textContent;
    W.out(wpt, null);
    check("19j. DRIVEN: THE HOLDER'S HOLDER IS KEPT LIKE THE NEAREST ONE: a title written to the card while the head's button "
          + "is hovered never stays on it, by either kind of writer, and its newest words are the ones put back, the head's "
          + "own beside them; a picture that drops the card's title leaves the button's tip up and the old words are not put back",
          () => direct === "- > -|-|Arm the chart" && left1 === "The Survey card (2) > " + BACK && asked === "-" && left2 === "The Survey card (3) > " + BACK
                && up === "block The plan's waypoints" && card() === "-" && titles(W) === "Drag to move|The plan's waypoints|Arm the chart",
          () => JSON.stringify({ direct, left1, asked, left2, up, after: card() + " > " + titles(W) }));
  }
  {
    // A BROWSER WITH NO MutationObserver (the layer asks before it makes one): nothing takes a written title off again,
    // so one written to the hovered control, or to what holds it, stays where it was written. Three terms are for that
    // alone: a move within the control does not take the tip down (its own title is the nearest "[title]" by then),
    // and on leave the words written meanwhile are kept on each - not written over by the ones stashed.
    // (driven inside a try: a layer that MAKES its observer without asking throws as the world is built - the name is
    // not there - and one that uses it without asking has its throw kept on the world: a failed check, not a crash)
    let threw = "", moved = "", own = "", upN = "", holder = "";
    try {
      const W = pageWorld({ noObserver: true });
      W.body('<div id="mi_row" title="The speed she is ordered"><span id="mi_lbl">Speed</span><b id="mi_val">6.0 kn</b></div>');
      const row = W.q("#mi_row");
      W.over(row); W.wait();
      row.title = "The speed she is ordered now";
      W.out(row, W.q("#mi_lbl")); W.over(W.q("#mi_lbl")); W.out(W.q("#mi_lbl"), W.q("#mi_val")); W.over(W.q("#mi_val"));
      moved = W.uiTip.style.display + ", taken down " + W.downs + "x";
      W.out(W.q("#mi_val"), null);
      own = row.getAttribute("title");
      const N = pageWorld({ noObserver: true }); N.body(HEAD);
      N.over(N.q("#pp_tab_wpt")); N.wait();
      upN = N.uiTip.style.display + " " + N.uiTip.textContent;
      N.q("#surveyPanelHead").title = "Drag to move (2)";
      N.out(N.q("#pp_tab_wpt"), null);
      holder = titles(N);
      threw = [...W.threw, ...N.threw].join(" | ");
    } catch (e) { threw = String((e && e.message) || e); }
    check("19k. DRIVEN: IN A BROWSER WITH NO MutationObserver the tips still work, and a title written during a hover stays "
          + "where it was written: a move within the hovered control keeps the tip up, and on leave the words written "
          + "meanwhile are kept on the control and on its holder, not written over by the old ones",
          () => !threw && moved === "block, taken down 0x" && own === "The speed she is ordered now" && upN === "block The plan's waypoints"
                && holder === "Drag to move (2)|The plan's waypoints|Arm the chart",
          () => (threw ? "THREW: " + threw + "; " : "") + JSON.stringify({ moved, own, upN, holder }));
  }
}

// -- 20. NO HANDLER OF THE PAGE'S THREW (the review of the Kind row's fixes, 2026-12-26) ------------------------------- //
// The stand-in page was unlike a browser in three places, and each let a fault through. Its tree ended at <body>: a
// browser's goes on to the document, a node with no attributes, and the walk up from a hovered control must stop
// there or every hover throws before its tip is set. Its checkpoint ran each observer once: a browser goes round until
// they rest. And its world with "no MutationObserver" still handed the page one as a bare name. All three are as a
// browser has them now, and a handler that throws is kept on its world and said here by name.
check("20. NO HANDLER THREW: in every world this suite built, each mouseover and mouseout of the page's ran to its end - the "
      + "walk up from a hovered control stops at the document, which has no attributes - and the observers came to rest",
      () => (pageWorld.worlds || []).length > 0 && pageWorld.worlds.every((w) => !w.threw.length),
      () => (pageWorld.worlds || []).length + " worlds; " + ((pageWorld.worlds || []).flatMap((w) => w.threw).slice(0, 3).join(" | ") || "none threw"));

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)"
                  : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
