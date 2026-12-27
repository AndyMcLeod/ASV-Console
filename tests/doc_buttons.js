// tests/doc_buttons.js - THE FOUR DOCUMENTS ON THE CHART'S COMMAND BAR (Andy, 2026-10-19: "In the chart window lower
// toolbar add 4 buttons - each button opens one of the 4 asv simulator word documents"), AS PDFs IN THE BROWSER since
// 2026-11-19 (Andy: "convert them from word to PDF"; asked, he chose "PDF in the browser").
//
// A button opens /docs/<id> in a tab of its own, which the console serves inline as a PDF. The page half, in a world of
// its own, and the server half BY SOURCE (its live answers are tests/doc_routes.py's):
//   1. the four buttons are on the chart's command bar, at its left end before the zoom buttons and well away from
//      E-STOP, each naming its document as a PDF and its id;
//   2. openDoc opens /docs/<id> in a new tab IN THE CLICK - nothing awaited, nothing posted - and says so; a tab the
//      browser blocks is said, with the address;
//   3. each button is wired to openDoc with its own id, outside cmd() (a VIEW ONLY tab may read the manuals);
//   4. the server names the four PDFs by id, each on disk and a PDF; serves one inline with the PDF type; opens nothing
//      on its own machine (no /api/open_doc, no startfile);
//   5. the manuals name the buttons and the PDFs;
//   6. the quick start's map of the screen is the screen's, and Pause is said as the link does it (the review of
//      2026-11-29);
//   7. the ? button opens the Quick Start ON ONE PAGE (Andy, 2026-12-04), through openDoc, in the click, lit until first
//      pressed; the long in-page card is gone; the server names its PDF, which is on disk and ONE page; and the build
//      lists, the builder and the manuals carry it.
//
//   node tests/doc_buttons.js      # exit 0 = pass, 1 = fail   (stdlib Node)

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
const ROOT = path.join(__dirname, "..");
const H = fs.readFileSync(process.env.ASV_HTML || path.join(ROOT, "static", "asv.html"), "utf8").split("\r\n").join("\n");
const PY = fs.readFileSync(process.env.ASV_APP || path.join(ROOT, "asv_console.py"), "utf8").split("\r\n").join("\n");

function grab(name) {
  let start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  if (H.slice(start - 6, start) === "async ") start -= 6;      // an async function keeps its keyword
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
function grabDecl(name) {
  const i = H.indexOf("const " + name + " =");
  if (i < 0) throw new Error("test setup: declaration " + name + " not found (renamed?)");
  return H.slice(i, H.indexOf(";", i) + 1);
}

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok = false, err = "";
  try { ok = (typeof cond === "function") ? !!cond() : !!cond; }
  catch (e) { ok = false; err = " THREW " + (e && e.message ? e.message : e); }
  if (typeof detail === "function") { try { detail = detail(); } catch (e) { detail = "detail threw " + e.message; } }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (detail ? "   [" + detail + "]" : "") + err);
  if (!ok) fails++;
}
console.log("The four documents on the command bar:");

const IDS = ["quick", "ops", "tech", "dev"], LABELS = { quick: "QUICK", ops: "OPS", tech: "TECH", dev: "DEV" };
const FILES = { quick: "asv-simulator-quick-start.pdf", ops: "asv-simulator-operations-manual.pdf",
                tech: "asv-simulator-technical-manual.pdf", dev: "asv-simulator-development-guide.pdf" };

// ---- 1. the markup ---------------------------------------------------------------------------------------------- //
const bar = H.slice(H.indexOf('<div class="cmdbar">'), H.indexOf('id="b_reset"'));
const btn = id => bar.match(new RegExp(`<button class="ctl small doc" id="doc_${id}" data-doc="${id}" title="([^"]*)">([A-Z ]+)</button>`));
const at = id => bar.indexOf(`id="doc_${id}"`);
check("1. FOUR BUTTONS ON THE CHART'S COMMAND BAR, at its left end: each .ctl.small.doc, id doc_<id>, data-doc its id, its "
      + "title naming the document as a PDF in a new tab (no Word left in it), labeled QUICK / OPS / TECH / DEV; in that "
      + "order, before the zoom buttons, a divider after them, and the whole group before ARM and E-STOP",
      () => IDS.every(id => btn(id) && /\(PDF, in a new tab\)/.test(btn(id)[1]) && !/Word/.test(btn(id)[1]) && btn(id)[2] === LABELS[id])
            && /Quick Start/.test(btn("quick")[1]) && /Operations Manual/.test(btn("ops")[1])
            && /Technical Manual/.test(btn("tech")[1]) && /Development Guide/.test(btn("dev")[1])
            && at("quick") < at("ops") && at("ops") < at("tech") && at("tech") < at("dev")
            && at("dev") < bar.indexOf('id="zin"') && at("dev") < bar.indexOf('id="b_arm"') && at("dev") < bar.indexOf('id="b_estop"')
            // the Ask card's ASK (2026-12-04, tests/ask_card.py) is the one button that may close the group
            && /id="doc_dev"[^\n]*\n(\s*<!--[^\n]*-->\s*\n\s*<button class="ctl small" id="askBtn"[^\n]*\n)?\s*<span class="cdiv"><\/span>\s*\n\s*<button class="ctl" id="zin"/.test(bar),
      () => JSON.stringify({ found: IDS.map(id => !!btn(id)), titles: IDS.map(id => btn(id) && btn(id)[1]) }));

// ---- 2-3. openDoc and the wiring, in a world of their own ------------------------------------------------------- //
// `opens` answers window.open: a tab (an object), or null - the browser blocked it. `fetch` is recorded: nothing may be
// posted, and an await before the open would make the browser take it for a pop-up, so it is opened in the click.
function mkWorld(opens) {
  const w = { notes: [], opened: [], posts: [], buttons: IDS.map(id => ({ className: "ctl small doc", dataset: { doc: id }, onclick: null })) };
  const fetch = async (url, opts) => { w.posts.push({ url, opts }); return { json: async () => ({ ok: true }) }; };
  const src = grabDecl("DOC_NAMES") + "\n" + grab("openDoc") + "\n"
    + (H.match(/for\(const b of document\.querySelectorAll\("\.cmdbar button\.doc"\)\) b\.onclick = [^\n]*/) || [""])[0]
    + "\nreturn {openDoc};";
  // eslint-disable-next-line no-new-func
  w.api = new Function("document", "fetch", "window", "flashNote", "CLIENT_ID", src)(
    { querySelectorAll: sel => (sel === ".cmdbar button.doc" ? w.buttons : []) }, fetch,
    { open: (u, t) => { w.opened.push([u, t]); return opens ? {} : null; } }, m => w.notes.push(m), "tab-A");
  return w;
}
const W1 = mkWorld(true), W2 = mkWorld(false);
const r1 = W1.api.openDoc("ops"), r2 = W2.api.openDoc("tech");
check("2. openDoc OPENS /docs/<id> IN A NEW TAB, IN THE CLICK: synchronous (not async, no await - so the browser takes it "
      + "for the operator's own), nothing posted, and it says the PDF opened; a tab the browser blocks is said, with the "
      + "address and the way round it",
      () => r1 === "opened" && W1.opened.length === 1 && W1.opened[0][0] === "/docs/ops" && W1.opened[0][1] === "_blank"
            && /^Opened the Operations Manual \(PDF\) in a new tab\.$/.test(W1.notes[0]) && W1.posts.length === 0
            && r2 === "blocked" && W2.opened.length === 1 && W2.opened[0][0] === "/docs/tech"
            && /did not open the Technical Manual: allow pop-ups for the console, or open \/docs\/tech\./.test(W2.notes[0])
            && !/^async /.test(grab("openDoc")) && !/\bawait\b/.test(grab("openDoc")) && !/fetch\(|cmd\(/.test(grab("openDoc")),
      () => JSON.stringify({ r1, r2, opened: [W1.opened, W2.opened], notes: [W1.notes[0], W2.notes[0]], posts: W1.posts.length }));
// 3. the wiring: each button's click opens ITS document
const W3 = mkWorld(true);
for (const b of W3.buttons) b.onclick();
check("3. EACH BUTTON IS WIRED to openDoc with its own id (its data-doc): four clicks, four tabs, quick / ops / tech / dev",
      () => W3.buttons.every(b => typeof b.onclick === "function")
            && W3.opened.map(o => o[0]).join() === IDS.map(id => "/docs/" + id).join(),
      () => JSON.stringify(W3.opened));

// ---- 4. the server, by source and by disk ---------------------------------------------------------------------- //
const docFiles = (PY.match(/DOC_FILES = \{[\s\S]*?\}/) || [""])[0];
const onDisk = IDS.map(id => { try { const b = fs.readFileSync(path.join(ROOT, "docs", FILES[id])); return b.length > 1000 && b.slice(0, 5).toString() === "%PDF-"; } catch (e) { return false; } });
check("4. THE SERVER NAMES THE FOUR PDFs BY ID (DOC_FILES: quick, ops, tech, dev - the four tools/build_pdfs.py writes), "
      + "each on disk under docs/ and a PDF; GET /docs/<id> serves one INLINE with the PDF type and its file name "
      + "(_serve_doc); it opens nothing on its own machine - no /api/open_doc, no DOC_OPEN, no startfile of a document; "
      + "never a path from the browser (doc_path picks the file by id)",
      () => IDS.every(id => docFiles.includes(`"${id}": "${FILES[id]}"`)) && onDisk.every(Boolean)
            && /elif root\.startswith\("\/docs\/"\):\s*#[^\n]*\n\s*self\._serve_doc\(root\[len\("\/docs\/"\):\]\)/.test(PY)
            && /def _serve_doc\(self, doc\):/.test(PY) && /self\.send_header\("Content-Type", PDF_MIME\)/.test(PY)
            && /PDF_MIME = "application\/pdf"/.test(PY)
            && /self\.send_header\("Content-Disposition", 'inline; filename="%s"' % DOC_FILES\[doc\]\)/.test(PY)
            && !/path == "\/api\/open_doc"/.test(PY) && !/\bDOC_OPEN\b/.test(PY) && !/def open_doc\(/.test(PY)
            && /def doc_path\(doc\):[\s\S]*?name = DOC_FILES\.get\(str\(doc or ""\)\)/.test(PY)
            && !/os\.path\.join\(DOCS_DIR, (doc|body)/.test(PY),
      () => JSON.stringify({ onDisk, named: IDS.map(id => docFiles.includes(`"${id}": "${FILES[id]}"`)) }));

// ---- 5. the manuals name them ---------------------------------------------------------------------------------- //
const README = fs.readFileSync(path.join(ROOT, "README.md"), "utf8"), OPS = fs.readFileSync(path.join(ROOT, "tools", "build_ops_manual.js"), "utf8"),
      TECH = fs.readFileSync(path.join(ROOT, "tools", "build_tech_manual.js"), "utf8");
check("5. THE MANUALS NAME THE BUTTONS: the README and the operations manual say QUICK / OPS / TECH / DEV open the four "
      + "documents as PDFs, and the technical manual's API table carries /docs/<id> and no longer /api/open_doc",
      () => /QUICK[^\n]*OPS[^\n]*TECH[^\n]*DEV[^\n]*PDF/.test(README) && /QUICK[^\n]*OPS[^\n]*TECH[^\n]*DEV[^\n]*PDF/.test(OPS)
            && /`\/docs\/<id>`/.test(TECH) && !/`\/api\/open_doc`/.test(TECH),
      () => "");

// ---- 6. the quick start's map of the screen, and Pause (the review of 2026-11-29) ------------------------------- //
// ⚠ ITS MAP WAS THE SCREEN BEFORE 2026-10-15: "Button column - Chart layers and planning modes", "Bottom bar - Run
// parameters and the commands". The planning modes and the run parameters are on the Path planning card, the chart's
// own controls and the four manuals on the command bar, and the column holds what the page puts in it. And both manuals
// said Pause HOLDS POSITION: the link takes the way off and steers nothing while paused (SimVcu.tick: `moving` is false),
// so she drifts with any set - Hold is what station-keeps.
{
  const QS = fs.readFileSync(path.join(ROOT, "tools", "build_quickstart.js"), "utf8").split("\r\n").join("\n");
  const row = (k) => (QS.match(new RegExp('\\["' + k + '[^"]*", "([^"]*)"\\]')) || [])[1] || "";
  const col = (H.match(/<div class="controls">([\s\S]*?)<\/div>/) || [])[1] || "";
  const colBtns = (col.match(/>([A-Z]+)<\/button>/g) || []).map((x) => x.slice(1, -9));
  const bar = (H.match(/<div class="cmdbar">([\s\S]*?)id="b_reset"/) || [])[1] || "";
  const barOwn = ["QUICK", "OPS", "TECH", "DEV", "BOAT"].filter((w) => bar.indexOf(">" + w + "<") >= 0)
    .concat(/id="chrtBtn"/.test(bar) ? ["CHRT"] : [], /id="nogoBtn"/.test(bar) ? ["NOGO"] : []);
  const colRow = row("Button column"), barRow = row("Command bar"), cardRow = row("Path planning card"), surveyRow = row("Survey card");
  // the card's tabs as the page labels them, each named in the row's list of tabs (the review of 2026-11-29, its second
  // round: the row named five of the six - not Waypoints, which its "Waypoints and end of plan" let a plain search pass)
  // (the Survey card's are its Kind row's since 2026-12-26 - Bounded, Pattern, Search - so a tab button is any .pptab)
  const tabs = [...H.matchAll(/<button class="pptab" id="\w+"[^>]*>([^<]+)<\/button>/g)].map((m) => m[1]);
  // (the tabs stand on two cards since the Survey card was made: each row names its own card's, and no tab is on both)
  const said = (r) => (r.match(/the ([^.]*?) tabs\b/i) || r.match(/Kind row chooses ([^.]*)$/) || [])[1] || "";
  const onCard = (id) => [...H.slice(H.indexOf('<div class="panel" id="' + id + '">')).split('<div class="panel" id="')[1]
    .matchAll(/<button class="pptab" id="\w+"[^>]*>([^<]+)<\/button>/g)].map((m) => m[1]);
  const named = (list, r) => list.length === 3 && list.every((t) => new RegExp("(^|[ ,])" + t + "([ ,]|$)").test(said(r)));
  const twoCards = named(onCard("surveyPanel"), surveyRow) && named(onCard("pathPanel"), cardRow)
    && onCard("surveyPanel").every((t) => !new RegExp("(^|[ ,])" + t + "([ ,]|$)").test(said(cardRow)));
  const tabsSaid = said(surveyRow) + ", " + said(cardRow);
  // ... and WAYPOINTS, which is not on the Kind row: it stands on the Survey card's head, and the row says where (the
  // review of the Kind row, 2026-12-26: the map named the row's three and left a reader to find the fourth)
  const wptHead = ((H.match(/<div class="phead" id="surveyPanelHead"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || "").match(/id="pp_tab_wpt"[^>]*>([^<]+)</);
  const wptSaid = !!wptHead && new RegExp("\\b" + wptHead[1] + " on its head\\b").test(surveyRow);
  const pauseQS = row("`Pause`"), pauseOPS = (OPS.match(/\["`Pause`", "([^"]*)"/) || [])[1] || "";
  const sim = /moving = self\._running and not self\._paused and not self\._estop and self\._plan/.test(PY);
  check("6. THE QUICK START'S MAP IS THE SCREEN'S: its button-column row names each button the column holds, its "
        + "command-bar row the bar's own chart controls and manuals, the Survey card's row names its Kind row's three and Waypoints on its head, the Path planning card's its own three tabs, and no "
        + "row places planning modes or run parameters anywhere; and Pause is said as the link does it - the way taken "
        + "off, nothing holding her on station - in the quick start and the operations manual, beside a Hold that does",
        () => colBtns.length >= 4 && colBtns.every((b) => colRow.indexOf("`" + b + "`") >= 0)
              && barOwn.length === 7 && barOwn.every((b) => barRow.indexOf(b) >= 0)
              && tabs.length >= 6 && tabs.every((t) => new RegExp("(^|[ ,])" + t + "([ ,]|$)").test(tabsSaid)) && twoCards && wptSaid
              && !/planning modes|Run parameters/i.test(QS)
              && sim && [pauseQS, pauseOPS].every((t) => /^Takes the way off/.test(t) && /drifts with any current or wind/.test(t)
                                                   && !/Holds position/i.test(t))
              && /Station-keeps where she is/.test(row("`Hold`")),
        () => JSON.stringify({ colBtns, colRow: colRow.slice(0, 60), barOwn, tabs, tabsSaid, wptHead: wptHead && wptHead[1], wptSaid, sim, pauseQS: pauseQS.slice(0, 40), pauseOPS: pauseOPS.slice(0, 40) }));
}

// ---- 7. the ? button: the Quick Start on one page (Andy, 2026-12-04) ------------------------------------------------ //
// "generate a one page version of the quick start. attach it to the question mark chip instead of the longer version."
// The button opened a long in-page Quick Start card; it opens /docs/onepage now, the PDF, through openDoc as the bar's
// buttons do. A tab cannot be opened unasked, so the first run lights the button instead, until it is pressed (QS_KEY,
// the card's own key, so a console whose card was dismissed is not lit again).
{
  const HELP = (H.match(/<button class="ctl" id="helpBtn" title="([^"]*)"[^>]*>\?<\/button>/) || [])[1] || "";
  const wire = (H.match(/\$\("#helpBtn"\)\.onclick = [^\n]*/) || [""])[0];
  const lit = (H.match(/if\(lsGet\(QS_KEY, null\) == null\) \$\("#helpBtn"\)\.classList\.add\("on"\);/) || [""])[0];
  // a world of its own: the button, the page's storage (`stored` undefined: nothing stored), and openDoc as the page has it
  function helpWorld(stored) {
    const w = { opened: [], notes: [], store: stored === undefined ? {} : { asv_qs_seen_v1: stored }, cls: new Set() };
    const btn = { onclick: null, classList: { add: c => w.cls.add(c), remove: c => w.cls.delete(c) } };
    const src = grabDecl("DOC_NAMES") + "\n" + grab("openDoc") + "\n" + grabDecl("QS_KEY") + "\n" + wire + "\n" + lit;
    // eslint-disable-next-line no-new-func
    new Function("$", "lsGet", "lsSet", "window", "flashNote", src)(
      sel => (sel === "#helpBtn" ? btn : null), (k, f) => (k in w.store ? w.store[k] : f), (k, v) => { w.store[k] = v; },
      { open: (u, t) => { w.opened.push([u, t]); return {}; } }, m => w.notes.push(m));
    w.btn = btn;
    return w;
  }
  const fresh = helpWorld(), seen = helpWorld(true);
  const litFirst = fresh.cls.has("on"), litSeen = seen.cls.has("on");
  if (typeof fresh.btn.onclick === "function") fresh.btn.onclick();
  check("7. THE ? BUTTON OPENS THE QUICK START ON ONE PAGE: its title names it as a PDF in a new tab; pressed, openDoc "
        + "opens /docs/onepage in a new tab, IN THE CLICK, and says so; it is lit on a first run (nothing stored) and "
        + "not where the card's key is stored, and a press stores the key and puts the light out; and the long in-page "
        + "card it opened is gone (no #quickstart, no backdrop, no showQS)",
        () => HELP === "Open the Quick Start on one page (PDF, in a new tab)"
              && fresh.opened.length === 1 && fresh.opened[0][0] === "/docs/onepage" && fresh.opened[0][1] === "_blank"
              && fresh.notes[0] === "Opened the Quick Start on one page (PDF) in a new tab."
              && litFirst && !litSeen && !fresh.cls.has("on") && fresh.store.asv_qs_seen_v1 === true
              && !/\bawait\b/.test(wire)
              && !/id="quickstart"|id="qsBack"|\bshowQS\b|\.qsback\{/.test(H),
        () => JSON.stringify({ HELP, wire: wire.slice(0, 80), opened: fresh.opened, note: fresh.notes[0], litFirst, litSeen,
                               after: [...fresh.cls], stored: fresh.store }));
  // the PDF: named by the server, on disk, and ONE page - the counter read first on the full Quick Start, which is not
  const pdfOf = f => { try { return fs.readFileSync(path.join(ROOT, "docs", f)); } catch (e) { return null; } };
  const pagesOf = b => (b ? (b.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length : -1);
  const ONE = "asv-simulator-quick-start-one-page", one = pdfOf(ONE + ".pdf"), full = pdfOf(FILES.quick);
  const DOCS_JS = fs.readFileSync(path.join(ROOT, "tools", "build_docs.js"), "utf8");
  const PDFS_PY = fs.readFileSync(path.join(ROOT, "tools", "build_pdfs.py"), "utf8");
  const PAGE_JS = fs.readFileSync(path.join(ROOT, "tools", "build_quickstart_page.js"), "utf8");
  const QS = fs.readFileSync(path.join(ROOT, "tools", "build_quickstart.js"), "utf8");
  check("7b. ... AND ITS PDF IS ONE PAGE: the server names it by id (DOC_FILES onepage), it is on disk and a PDF of ONE "
        + "page (the page count reads the full Quick Start as more than one); build_docs.js runs its builder, which "
        + "writes its .docx, and build_pdfs.py converts it; the full Quick Start's map, the operations manual and the "
        + "README say the ? button opens it",
        () => docFiles.includes(`"onepage": "${ONE}.pdf"`) && !!one && one.slice(0, 5).toString() === "%PDF-" && pagesOf(one) === 1
              && pagesOf(full) > 1
              && /"build_quickstart_page\.js"/.test(DOCS_JS) && PDFS_PY.includes(`"${ONE}"`)
              && PAGE_JS.includes(`write("${ONE}.docx"`)
              && /\["`\?` bottom-left", "The Quick Start on one page/.test(QS)
              && /`\?` button[^\n]*Quick Start on one page/.test(OPS) && /`\?` button[^\n]*Quick Start on one page/.test(README),
        () => JSON.stringify({ onDisk: !!one, pages: pagesOf(one), fullPages: pagesOf(full) }));
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
