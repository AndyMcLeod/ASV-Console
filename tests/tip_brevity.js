// tests/tip_brevity.js - a help bubble is two sentences and a manual section.
//
// Andy (2026-12-01): "The help bubbles that pop up over items in the cards are very helpful. They are far too long and
// involved. Shorten them to 2 sentences and a manual page for further help." His calls: the reference is an Operations
// manual SECTION, number and title ("More: Operations manual 9.5 Punch Out"); the chart page's fixed bubbles AND its
// live ones (the playback page is not in it); and what a bubble no longer says is MOVED into the section it names.
//
// So every title on the chart page's markup is either a short mechanical label (a drag handle, a close button) or
//   <at most two sentences, at most BODY_MAX characters>\nMore: Operations manual <N.N Title>
// where <N.N Title> is a heading the manual's builder really pushes. A live bubble's words are assembled at run time,
// so for those this suite holds the reference (every "More: Operations manual" in the page names a real section) and
// the builders that other code READS back: the Upload button's title quoted as a refusal reason, the speed selectors'
// tail swapped on a hull ordered over the ground.
//
// PROVEN BY MUTATION: check 1's rule is run on made-up bubbles first (check 0): a third sentence, a long body, a reference to no
// section, a reference on the same line are each refused, and a good bubble is accepted.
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

// ASV_HTML / ASV_OPS point this at SIDECAR copies for a mutation run.
const H = fs.readFileSync(process.env.ASV_HTML
                || path.join(__dirname, "..", "static", "asv.html"), "utf8").replace(/\r\n/g, "\n");
const OPS = fs.readFileSync(process.env.ASV_OPS
                || path.join(__dirname, "..", "tools", "build_ops_manual.js"), "utf8").replace(/\r\n/g, "\n");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try {
    ok = !!(typeof cond === "function" ? cond() : cond);
    note = typeof detail === "function" ? detail() : detail;
  } catch (e) { ok = false; note = "threw: " + (e && e.message || e); }
  if (!ok) fails++;
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "\n         " + note : ""));
}
function grab(name) {
  let start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  if (H.slice(start - 6, start) === "async ") start -= 6;
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}

// --- the manual's sections: "9.5  Punch Out" is referred to as "9.5 Punch Out" ---------------------------------- //
const SECTIONS = new Set();
for (const m of OPS.matchAll(/c\.push\(H[123]\("([0-9][0-9.]*)  ([^"]+)"\)\)/g)) SECTIONS.add(m[1] + " " + m[2]);

// --- the rule --------------------------------------------------------------------------------------------------- //
const BODY_MAX = 200, SHORT_MAX = 90, REF = "\nMore: Operations manual ";
function unescapeHtml(s) {
  return s.replace(/&#10;/g, "\n").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">")
          .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&");
}
// A sentence ends at . ? or ! followed by the end, or by a space and a capital, a digit, a quote, a bracket or a mark.
function sentences(body) {
  const b = body.trim();
  if (!b) return 0;
  return (b.match(/[.?!](?=$|\s+[A-Z0-9"(\[⚠—-])/g) || []).length || 1;
}
/** null when the bubble keeps the rule, else why not. */
function breaks(text) {
  const at = text.lastIndexOf(REF);
  if (at < 0 && text.includes(REF.slice(1))) return "the reference is not on a line of its own";
  if (at < 0) return text.length <= SHORT_MAX && !text.includes("\n") ? null
    : "no 'More: Operations manual' line, and too long (" + text.length + " chars) to be a label";
  const body = text.slice(0, at), ref = text.slice(at + REF.length);
  if (body.includes("\n")) return "a line break inside the body";
  if (!SECTIONS.has(ref)) return "names no manual section: '" + ref + "'";
  if (sentences(body) > 2) return sentences(body) + " sentences";
  if (body.length > BODY_MAX) return body.length + " characters before the reference (at most " + BODY_MAX + ")";
  return null;
}

// --- 0. the rule's own rigor ------------------------------------------------------------------------------------- //
const good = "Trims the lines to water she can work. Read what it reports.\nMore: Operations manual 9.5 Punch Out";
const bad = {
  "a third sentence": "One. Two. Three.\nMore: Operations manual 9.5 Punch Out",
  "a long body": "x".repeat(BODY_MAX + 1) + ".\nMore: Operations manual 9.5 Punch Out",
  "no such section": "One.\nMore: Operations manual 9.5 Punch In",
  "the reference on the body's line": "One. More: Operations manual 9.5 Punch Out",
  "a long label with no reference": "y".repeat(SHORT_MAX + 1),
};
check("0. the rule REFUSES a third sentence, a long body, a section the manual lacks, a reference on the body's "
      + "line and a long label with no reference - and ACCEPTS a two-sentence bubble naming a real section",
      () => SECTIONS.has("9.5 Punch Out") && breaks(good) === null && Object.values(bad).every(t => breaks(t)),
      () => "sections read " + SECTIONS.size + "; good: " + (breaks(good) || "accepted") + "; "
          + Object.entries(bad).map(([k, t]) => k + ": " + (breaks(t) ? "refused" : "ACCEPTED")).join(", "));

// --- 1. every bubble in the chart page's markup ------------------------------------------------------------------ //
const MOD = H.indexOf('<script type="module">');
const MARKUP = H.slice(0, MOD);
const statics = [...MARKUP.matchAll(/<[a-zA-Z]+[^<>]*?\btitle="([^"]*)"/g)].map(m => ({
  line: MARKUP.slice(0, m.index).split("\n").length, text: unescapeHtml(m[1]) }));
const broken = statics.map(s => ({...s, why: breaks(s.text)})).filter(s => s.why);
const withRef = statics.filter(s => s.text.includes(REF)).length;
check("1. EVERY bubble in the chart page's markup is two sentences and a manual section (or a short label)",
      () => statics.length > 100 && withRef > 80 && broken.length === 0,
      () => statics.length + " bubbles, " + withRef + " with a reference"
          + (broken.length ? "; breaking the rule: " + broken.slice(0, 8).map(s => "line " + s.line + " (" + s.why + ")").join("; ")
             + (broken.length > 8 ? " ... and " + (broken.length - 8) + " more" : "") : ""));

// --- 2. every reference in the page names a real section ---------------------------------------------------------- //
// (tipBody's own pattern - "More: Operations manual [^\n]*" - is a pattern, not a reference)
const refs = [...H.matchAll(/More: Operations manual ([^"\n`\\<]+)/g)].map(m => m[1].replace(/&[a-z#0-9]+;$/, "").trim())
  .filter(r => !r.startsWith("[^"));
const dead = [...new Set(refs.filter(r => !SECTIONS.has(r)))];
check("2. every 'More: Operations manual' in the page - markup and script - names a section the manual really has",
      () => refs.length > withRef && dead.length === 0,
      () => refs.length + " references" + (dead.length ? "; naming no section: " + dead.join(" | ") : ""));

// --- 3. the reference is on a line of its own ----------------------------------------------------------------- //
const tipStyle = (H.match(/<div id="uiTip" style="([^"]*)"/) || [])[1] || "";
check("3. the tip shows the reference on its OWN line (#uiTip keeps line breaks: white-space pre-line)",
      () => /white-space:\s*pre-line/.test(tipStyle), () => "#uiTip style: " + tipStyle.slice(0, 120));

// --- 4. a title quoted as a reason leaves its reference behind ---------------------------------------------------- //
eval(grab("tipBody"));
const upTitle = "Nothing to upload yet.\nMore: Operations manual 11.2 The sequence";
check("4. DRIVEN: tipBody takes the reference off a bubble quoted elsewhere, and leaves a bubble without one as it is",
      () => tipBody(upTitle) === "Nothing to upload yet." && tipBody("Nothing to upload yet.") === "Nothing to upload yet."
            && tipBody("") === "",
      () => JSON.stringify(tipBody(upTitle)));
const quoters = ["goToSurvey", "uploadFromSurvey"].map(n => [n, grab(n)]);
check("4b. the survey row's Go-To and Upload from quote the Upload button's bubble through tipBody - the refusal "
      + "note says why, not where to read more",
      () => quoters.every(([, src]) => /tipBody\(b\.title/.test(src) && !/\(b\.title \|\|/.test(src)),
      () => quoters.map(([n, src]) => n + ": " + (/tipBody\(b\.title/.test(src) ? "tipBody" : "RAW b.title")).join(", "));

// --- 5. the speed selectors on a hull ordered over the ground ----------------------------------------------------- //
// fillSpeedSelects replaces each selector's tail from " Whole knots," on with speedOrderTip(), and the No-wake
// speed's "COMMANDED through the water." with the over-ground words - a rewrite that took either anchor out would
// leave the hull ordered over the ground saying "through the water", silently.
eval(grab("speedOrderTip"));
const sel = id => { const m = MARKUP.match(new RegExp('id="' + id + '"[^>]*?title="([^"]*)"'))
                             || MARKUP.match(new RegExp('title="([^"]*)"[^>]*?id="' + id + '"'));
                    return m ? unescapeHtml(m[1]) : null; };
const SPEEDS = [...(H.match(/const SPEED_SELECTS = \[[^;]*\];/) || [""])[0].matchAll(/"#(sp_spd_[a-z]+)"/g)].map(m => m[1]);
const over = SPEEDS.map(id => { const t = sel(id); return [id, t, t == null ? null : t.replace(/ Whole knots,[\s\S]*$/, "") + " " + speedOrderTip()]; });
check("5. DRIVEN: each speed selector's bubble keeps its ' Whole knots,' tail, and on a hull ordered over the ground "
      + "the swapped bubble still keeps the rule - one reference, at its end",
      () => over.length === 3 && over.every(([, t, o]) => t && / Whole knots,/.test(t) && breaks(o) === null && o.split(REF).length === 2),
      () => over.map(([id, t, o]) => id + ": " + (t == null ? "NO TITLE" : breaks(o) || "ok")).join("; "));
const nw = sel("sp_nowake") || "";
check("5b. the No-wake speed's bubble still says 'COMMANDED through the water.' - the words swapped on a hull "
      + "ordered over the ground",
      () => nw.includes("COMMANDED through the water.") && /nw\.title = hullTitle\(nw, t => t\.replace\("COMMANDED through the water\."/.test(H),
      () => JSON.stringify(nw.slice(0, 90)));

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)"
                  : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
