// tests/manual_form.js - the manuals' form: lead-ins in bold, no dates of when, a line per suite in 13.1, the banners
// at a glance, and the map of Operations 6.4.
//
// The operator's review of the manuals (2026-12-05/07) left five readability suggestions open, and the operator took
// four of them (2026-12-11, step 6 of the outstanding list): the ALL-CAPS paragraph lead-ins made bold sentence case,
// the technical manual's 13.1 table recast, a table of the banners, and the length of Operations 6.4. Each of them is
// the kind of form that erodes a paragraph at a time with every suite green - the review had removed every date of
// when a feature or a fix went in, and by step 6 fifteen had come back in the technical manual's prose and thirteen
// in its suite descriptions. So this suite holds them:
//   1. runs() in tools/docx_kit.js sets **words** in bold - carried across a code span, never read inside one - and
//      every paragraph string in the builders closes the bold it opens (an odd ** bolds the rest of its paragraph).
//   2. no paragraph opens in capitals but the words the screen itself writes that way (LEAD_KEPT, each one found).
//   3. no date of when: a date in the manuals' text is one a reader types or reads (a date and its time, as the screen
//      writes one) or an ocean model's time origin, and nothing else.
//   4. 13.1's table is a line for each suite, no more than 20 words, from GUARDS_SHORT, and 13.1.4 is each suite's
//      GUARDS entry under a heading of its own - every suite in tests/ in both, and nothing that is not one.
//   5. Operations 16.5, the banners at a glance: every opening a row names is text the page can raise, every section
//      a row points to is one the manual has, and 4.4 points to the table.
//   6. Operations 6.4: its map names each of its subsections and nothing else, and no stretch of its prose runs past
//      PROSE_RUN_MAX words without a heading.
//   7. what the manuals state of the program is the program's (2026-12-18): the review of their wording found fifteen
//      statements that had gone wrong as the code moved on. Those a suite can read from the code are read: the
//      development guide's counts in 6.2 and 7.2, the tile format the technical manual calls current, the playback's
//      keep-awake words in 11.1.2, and no maintainer's plan named in the operator's manual.
//
// PROVEN BY MUTATION: 26 seeded faults, one at a time in sidecar copies, all caught - 22 in tools/docx_kit.js, the
// builders and the page (a bold read inside code, a code run or a table head losing its bold, an unclosed **, a
// lead-in put back in capitals and a kept label converted, a date put back, a suite left without its line or its
// entry, a line past 20 words or for no suite, the table read from GUARDS, 13.1.4 emptied or stripped of its
// headings, a banner renamed in the page, a row pointing to no section, 4.4's pointer dropped, a subsection off
// 6.4's map or one named that is not there, and a heading taken out of 6.4) and 4 in check 2's own reading of a
// lead-in, each caught by 2b's probes.
//
// CHECK 7: 10 more, in sidecar copies of the builders, all caught - each of the old statements put back (three
// mechanics, three to check, prints four, docs_valid.py expects four, 4 documents, tile_v3, the short keep-awake words,
// the plan named in 15.5), a sixth builder added to the set, and a check command dropped from 7.2's list.
//
// ASV_TOOLS points this at sidecar copies of the builders and tools/docx_kit.js for a mutation run; ASV_HTML the page.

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
const TOOLS = process.env.ASV_TOOLS || path.join(ROOT, "tools");
const read = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const BUILDERS = ["build_ops_manual.js", "build_tech_manual.js", "build_dev_guide.js", "build_quickstart.js",
                  "build_quickstart_page.js"];
const SRC = Object.fromEntries(BUILDERS.map(f => [f, read(path.join(TOOLS, f))]));
const KIT = read(path.join(TOOLS, "docx_kit.js"));
const PAGE = [read(process.env.ASV_HTML || path.join(ROOT, "static", "asv.html")),
  ...fs.readdirSync(path.join(ROOT, "static", "js")).filter(f => f.endsWith(".js")).sort()
    .map(f => read(path.join(ROOT, "static", "js", f)))].join("\n");
const OPS = SRC["build_ops_manual.js"], TECH = SRC["build_tech_manual.js"];
const PROSE_RUN_MAX = 350;
const SHORT_WORDS_MAX = 20;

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

// ---- reading a builder: its string literals (comments skipped), and the paragraphs each one makes ------------------
function literals(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === "/" && d === "/") { const j = src.indexOf("\n", i); i = j < 0 ? src.length : j; continue; }
    if (c === "/" && d === "*") { const j = src.indexOf("*/", i + 2); i = j < 0 ? src.length : j + 2; continue; }
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < src.length && src[j] !== c && !(c !== "`" && src[j] === "\n")) j += src[j] === "\\" ? 2 : 1;
      out.push({ at: i, end: j + 1, q: c, raw: src.slice(i + 1, j) });
      i = j + 1; continue;
    }
    i++;
  }
  return out;
}
const unescape = (raw) => raw.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (m, e) =>
  e === "n" ? "\n" : e === "t" ? "\t" : e[0] === "u" && e.length === 5 ? String.fromCharCode(parseInt(e.slice(1), 16)) : e);
const paragraphs = (lit) => unescape(lit.raw).split(/\n\s*\n/);
// The strings a builder sets as paragraphs: P, B and B2's text, NOTE's (its label is a label), every step of a STEPS,
// and each paragraph of a GUARDS entry.
function paraStrings(src) {
  const lits = literals(src), out = [];
  const before = (l) => src.slice(Math.max(0, l.at - 12), l.at).replace(/\s+/g, "");
  lits.forEach((l, k) => {
    if (/(^|[^A-Za-z0-9_])(P|B|B2)\($/.test(before(l))) out.push(...paragraphs(l));
    else if (/NOTE\($/.test(before(l)) && lits[k + 1] && /^\s*,\s*$/.test(src.slice(l.end, lits[k + 1].at)))
      out.push(...paragraphs(lits[k + 1]));
  });
  for (const m of src.matchAll(/STEPS\(\[/g)) {
    const end = src.indexOf("]));", m.index);
    lits.filter(l => l.at > m.index && l.at < end).forEach(l => out.push(...paragraphs(l)));
  }
  const g = src.indexOf("const GUARDS = {");
  if (g >= 0) {
    const e = src.indexOf("\n};", g);
    lits.filter(l => l.at > g && l.at < e && !/^\s*:/.test(src.slice(l.end, l.end + 3))).forEach(l => out.push(...paragraphs(l)));
  }
  return out;
}

// ---- 1. runs(): bold across a code span, never inside one; every paragraph closes the bold it opens -------------------
{
  const a = KIT.indexOf("function runs("), b = KIT.indexOf("\n}\n", a);
  class Run { constructor(o) { this.o = o; } }
  const runs = new Function("TextRun", "MONO", "INK", KIT.slice(a, b + 2) + "\nreturn runs;")(Run, "MONO", "INK");
  // what a reader sees: runs set alike side by side read as one
  const R = (t, o) => runs(t, o).reduce((out, r) => {
    const f = (r.o.bold ? 1 : 0) + "|" + (r.o.font === "MONO" ? 1 : 0), last = out[out.length - 1];
    if (last && last.f === f) last.t += r.o.text; else out.push({ t: r.o.text, f });
    return out;
  }, []).map(x => x.t + "|" + x.f);
  const cases = [
    ["plain **bold** plain", undefined, ["plain |0|0", "bold|1|0", " plain|0|0"]],
    ["**a `b` c**", undefined, ["a |1|0", "b|1|1", " c|1|0"]],
    ["`x**y` z", undefined, ["x**y|0|1", " z|0|0"]],
    ["`**` then **b**", undefined, ["**|0|1", " then |0|0", "b|1|0"]],
    ["**", undefined, []],
    ["Harness", { bold: true }, ["Harness|1|0"]],
  ];
  const wrong = cases.filter(([t, o, want]) => JSON.stringify(R(t, o)) !== JSON.stringify(want));
  check("1. runs() sets **words** in bold, carried across a code span and never read inside one; a table head's own "
        + "bold still holds",
        () => wrong.length === 0,
        () => wrong.length ? wrong.map(([t, o, want]) => JSON.stringify(t) + " -> " + JSON.stringify(R(t, o))
                                        + ", want " + JSON.stringify(want)).join(" | ")
                           : cases.length + " strings set as intended");

  const odd = [];
  for (const f of BUILDERS) for (const l of literals(SRC[f])) for (const p of paragraphs(l)) {
    const n = (p.replace(/`[^`]*`/g, "").match(/\*\*/g) || []).length;
    if (n % 2) odd.push(f + ": " + p.slice(0, 70));
  }
  check("1b. ... and every paragraph a builder writes closes the bold it opens (an odd ** would bold the rest of it)",
        () => odd.length === 0,
        () => odd.length ? odd.slice(0, 4).join(" | ") : "every ** in the five builders is paired");
}

// ---- 2. no paragraph opens in capitals but the words the screen writes that way --------------------------------------
// LEAD_KEPT: what the screen itself writes in capitals - a button (PROCEED, TAKE OVER), a badge or a status (AVOIDING,
// TELEMETRY STALE), a banner (HOME ALONG THE PASSAGE), a card's section (ROUTE RULES), a recording's group (SESSION) -
// and the chart's classes, which the keep-out lists name in capitals wherever they name them (UNSURVEYED, DREDGED
// AREAS) - and the one safety step written as a command, TAKE THE TRANSMITTER. Each must still be found, so the list
// cannot keep a label the manuals no longer open with.
const LEAD_KEPT = ["AVOIDING", "CONTINUE", "⚠ DISK SPACE LOW", "LINK RESTORED", "+N SEABED", "PARTIAL",
  "ROUTE ROUND HER NOW", "ROUTE ROUND", "ROUTE RULES", "WAYPOINTS AND END OF PLAN", "PLAN PASSAGE", "SAIL PASSAGE",
  "HOME ALONG THE PASSAGE", "PATTERN", "SPEEDS, LEAD AND TURNS", "EASED", "IMPORT", "UNSURVEYED", "AQUACULTURE",
  "OLD CHART", "INCOMPLETE", "PUNCH ALL", "UPLOAD FROM", "BACKWARDS", "PROCEED", "CONTINUE AT LOW SPEED",
  "CANCEL OVERRIDE", "LEAVE IT HOLDING", "RESUME SURVEY AT LOW SPEED", "SHORE", "READ CHART", "TELEMETRY STALE",
  "CONSOLE FAULT", "ADD TO PLAN", "SESSION", "VESSEL", "ENVIRONMENT", "TARGETS", "TAKE THE TRANSMITTER",
  "RESTART CONSOLE", "RELOAD PAGE", "NO START", "NO START SEARCHED", "LIFECYCLE", "GATE OPEN - GO IN",
  "DREDGED AREAS", "OVERHEAD", "SHORE ROC", "CONFIRM", "SURVEYING", "TAKE OVER", "LINK LOST", "RESUME"];
const ACRONYMS = new Set(("AIS RTH GPS NOAA ENC ENCS ROC ROCS VCU USCG NAVCEN TSS IMO MMSI UTC SOG COG HDOP ID IDS API "
  + "URL HTTP JSON CSV KML GPX PDF PDFS PC IP TCP UDP NMEA ASV ASVS US NOGO S-57 STOFS NWS NDBC PORTS OFS CO-OPS USACE "
  + "COLREGS CPA TCPA OK E-STOP").split(" "));
function capsLead(text) {
  const s = text.replace(/^And (\([^)]*\) )?(that )?/, "");
  if (/^["\u201c`]/.test(s)) return null;                       // a quoted label as the screen shows it, or code
  const lead = [];
  for (const t of s.split(/\s+/)) {
    if (!/[A-Za-z0-9]/.test(t)) { lead.push(t); continue; }      // a dash, a mark
    if (!/[A-Z]/.test(t) || /[a-z]/.test(t)) break;
    lead.push(t);
    if (/[.:?!]["'\u201d\u2019)*]*$/.test(t)) break;
  }
  const bare = (t) => t.replace(/^[("'\u201c\u2018*+]+|[)"'\u201d\u2019.,;:!?*]+$/g, "");
  const words = lead.map(bare).filter(w => /[A-Z]{2,}/.test(w) && !ACRONYMS.has(w) && !/[_.]/.test(w));
  if (!(words.length >= 2 || (words.length === 1 && words[0].replace(/[^A-Z]/g, "").length >= 5))) return null;
  return lead.join(" ").replace(/^\*\*/, "").replace(/[\s.,:;*\u2013\u2014-]+$/, "");
}
{
  const found = [];
  for (const f of BUILDERS) for (const p of paraStrings(SRC[f])) {
    const L = capsLead(p);
    if (L) found.push({ f, L, p });
  }
  const bad = found.filter(x => !LEAD_KEPT.includes(x.L));
  const stale = LEAD_KEPT.filter(k => !found.some(x => x.L === k));
  check("2. no paragraph opens in capitals but the words the screen writes that way (" + LEAD_KEPT.length + " kept, "
        + "each still found); every other lead-in is bold sentence case",
        () => bad.length === 0 && stale.length === 0 && found.length >= 40,
        () => bad.length ? bad.length + " in capitals: " + bad.slice(0, 5).map(x => x.f + ": " + x.p.slice(0, 60)).join(" | ")
            : stale.length ? "kept but no longer found: " + stale.join(", ")
            : found.length + " paragraphs open with the screen's own capitals");

  const probe = [
    ["A SHIP STOPPED AT A CHARTED BERTH is routed round.", "A SHIP STOPPED AT A CHARTED BERTH"],
    ["And (5c) THE AREA'S HOLES RIDE THE PLAN: the save carries them.", "THE AREA'S HOLES RIDE THE PLAN"],
    ["RESIDUAL: one join is not split.", "RESIDUAL"],
    ["**A ship stopped at a charted berth** is routed round.", null],
    ["A ROC is created by clicking the chart.", null], ["AIS CPA and TCPA are worked out.", null],
    ["`PITCH` is the pitch.", null], ["\"PROCEED\" is the button.", null], ["NATURAL_BERTH_M is 50 m.", null],
  ];
  const wrongP = probe.filter(([t, want]) => capsLead(t) !== want);
  check("2b. ... and the rule is rigorous: a lead-in in capitals is found, after an And and its checks too; a bold "
        + "one, an acronym, a code name or a quoted label is not",
        () => wrongP.length === 0,
        () => wrongP.length ? wrongP.map(([t, w]) => JSON.stringify(t) + " -> " + capsLead(t) + ", want " + w).join(" | ")
                            : probe.length + " lines read as intended");
}

// ---- 3. no date of when -------------------------------------------------------------------------------------------------
{
  const ORIGINS = ["since 2015-01-01", "since 2016-01-01", "since 2018-01-01"];   // the ocean models' time origins
  const dated = [], kept = [];
  for (const f of BUILDERS) for (const l of literals(SRC[f])) {
    const s = unescape(l.raw);
    for (const m of s.matchAll(/\b20\d\d-\d\d-\d\d\b/g)) {
      const after = s.slice(m.index, m.index + 19), around = s.slice(Math.max(0, m.index - 6), m.index + 10);
      if (/^20\d\d-\d\d-\d\d \d\d:\d\d:\d\d$/.test(after) || ORIGINS.includes(around)) kept.push(f + ": " + m[0]);
      else dated.push(f + ": " + s.slice(Math.max(0, m.index - 50), m.index + 20).replace(/\n/g, " "));
    }
  }
  check("3. no date of when a feature or a fix went in, anywhere in the manuals' text (" + kept.length + " dates kept: "
        + "a date and time as the screen writes one, and the ocean models' time origins)",
        () => dated.length === 0 && kept.length >= 7,
        () => dated.length ? dated.length + " dated: " + dated.slice(0, 4).join(" | ")
                           : "none; kept " + kept.length + " (" + [...new Set(kept)].join(", ") + ")");
}

// ---- 4. 13.1: a line for each suite in the table, and each suite in full in 13.1.4 ----------------------------------------
{
  const block = (name) => { const a = TECH.indexOf("const " + name + " = {"), b = TECH.indexOf("\n};", a);
                            return a < 0 || b < 0 ? "const " + name + " = {};" : TECH.slice(a, b + 3); };
  const fa = TECH.indexOf("function harnessFiles()"), fb = TECH.indexOf("// ---- content", fa);
  const T = new Function("fs", "path", "__dirname", "H4", "P",
    block("GUARDS") + "\n" + block("GUARDS_SHORT") + "\n" + TECH.slice(fa, fb)
    + "\nreturn { GUARDS, GUARDS_SHORT, harnessFiles, harnessRows, harnessFull };")(
      fs, path, path.join(ROOT, "tools"), (t) => ({ h4: t }), (t) => ({ p: t }));
  const suites = fs.readdirSync(path.join(ROOT, "tests")).filter(f => /\.(js|py)$/.test(f)).sort();
  const cmd = (f) => (f.endsWith(".js") ? "node" : "python") + " tests/" + f;
  const gap = (map) => suites.filter(f => !map[f]).concat(Object.keys(map).filter(k => !suites.includes(k)).map(k => k + " (no such suite)"));
  const longS = suites.filter(f => T.GUARDS_SHORT[f] && (T.GUARDS_SHORT[f].split(/\s+/).length > SHORT_WORDS_MAX
                                    || /\n/.test(T.GUARDS_SHORT[f]) || !/^[A-Z`"]/.test(T.GUARDS_SHORT[f])
                                    || !/\.$/.test(T.GUARDS_SHORT[f])));
  check("4. every suite in tests/ has a line in GUARDS_SHORT - one sentence, no more than " + SHORT_WORDS_MAX
        + " words - and an entry in GUARDS, and neither names a suite that is not there",
        () => gap(T.GUARDS_SHORT).length === 0 && gap(T.GUARDS).length === 0 && longS.length === 0,
        () => gap(T.GUARDS_SHORT).length ? "GUARDS_SHORT: " + gap(T.GUARDS_SHORT).slice(0, 6).join(", ")
            : gap(T.GUARDS).length ? "GUARDS: " + gap(T.GUARDS).slice(0, 6).join(", ")
            : longS.length ? "not one short sentence: " + longS.map(f => f + " (" + T.GUARDS_SHORT[f].split(/\s+/).length + " words)").join(", ")
            : suites.length + " suites, a line and an entry each");

  const rows = T.harnessRows(), full = T.harnessFull();
  const want = suites.flatMap(f => [{ h4: cmd(f) }, ...(T.GUARDS[f] || "").split(/\n\s*\n/).map(t => ({ p: t.trim() }))]);
  const a131 = TECH.indexOf('c.push(H2("13.1  Regression harnesses"));'), a1311 = TECH.indexOf('c.push(H3("13.1.1  ', a131);
  const a1314 = TECH.indexOf('c.push(H3("13.1.4  What each suite guards, in full"));'), a132 = TECH.indexOf('c.push(H2("13.2  ', a131);
  const tblAt = TECH.indexOf('c.push(TBL(["Harness", "Guards"], harnessRows(),', a131);
  const fullAt = TECH.indexOf("harnessFull()", a1314);
  check("4b. ... the table in 13.1 is those lines, a row for each suite, and 13.1.4 each suite's command as a heading "
        + "with its GUARDS entry under it, a paragraph per blank line, in the table's order",
        () => rows.length === suites.length && rows.every((r, k) => r[0] === "`" + cmd(suites[k]) + "`" && r[1] === T.GUARDS_SHORT[suites[k]])
           && JSON.stringify(full) === JSON.stringify(want)
           && a131 >= 0 && tblAt > a131 && tblAt < a1311 && a1314 > a1311 && a1314 < a132 && fullAt > a1314 && fullAt < a132,
        () => rows.length + " rows for " + suites.length + " suites; 13.1.4 " + full.length + " blocks for "
              + want.length + " wanted; the table " + (tblAt > a131 && tblAt < a1311 ? "in 13.1" : "NOT in 13.1")
              + ", 13.1.4 " + (a1314 > a1311 && a1314 < a132 && fullAt > a1314 && fullAt < a132 ? "before 13.2 and filled" : "MISSING or unfilled"));
}

// ---- 5. Operations 16.5: the banners at a glance ----------------------------------------------------------------------
{
  const at = OPS.indexOf('c.push(H2("16.5  Banners at a glance"));'), next = OPS.indexOf('c.push(H1("17  ', at);
  const t0 = OPS.indexOf("c.push(TBL(", at), t1 = OPS.indexOf("]));", t0);
  const [hdr, rows] = at >= 0 && t0 > at && t0 < next ? eval("[" + OPS.slice(t0 + "c.push(TBL(".length, t1 + 1) + "]") : [[], []];
  const heads = new Set([...OPS.matchAll(/c\.push\(H[1-4]\("(\d+(?:\.\d+)*)  /g)].map(m => m[1]));
  const openings = rows.flatMap(r => String(r[0]).split(/, (?=\S)/).map(o => o.replace(/^\u2026\s*/, "").replace(/\u2026$/, "").trim()));
  const absent = openings.filter(o => !PAGE.includes(o));
  const cites = rows.flatMap(r => String(r[3]).match(/\d+(?:\.\d+)+/g) || []);
  const noSec = cites.filter(c => !heads.has(c));
  const thin = rows.filter(r => r.length !== 4 || r.some(x => !String(x).trim()));
  const s44 = OPS.slice(OPS.indexOf('c.push(H2("4.4  '), OPS.indexOf('c.push(H2("4.5  '));
  check("5. Operations 16.5 lists the banners by how they begin: every opening it names is text the page or its "
        + "modules can raise, every section a row points to is one the manual has, and 4.4 points to the table",
        () => hdr.length === 4 && rows.length >= 15 && absent.length === 0 && noSec.length === 0 && thin.length === 0
           && cites.length >= rows.length && /\b16\.5\b/.test(s44),
        () => absent.length ? "not in the page: " + absent.slice(0, 5).join(" | ")
            : noSec.length ? "no such section: " + noSec.join(", ")
            : thin.length ? thin.length + " row(s) without all four cells"
            : !/\b16\.5\b/.test(s44) ? "4.4 does not point to 16.5"
            : rows.length + " rows, " + openings.length + " openings found in the page, " + cites.length + " sections cited");
}

// ---- 6. Operations 6.4: its map, and no long stretch without a heading -------------------------------------------------
{
  const a = OPS.indexOf('c.push(H2("6.4  Keeping right in channels"));'), b = OPS.indexOf('c.push(H2("6.5  ', a);
  const S = OPS.slice(a, b);
  const subs = [...S.matchAll(/c\.push\(H3\("(6\.4\.\d+)  /g)].map(m => m[1]);
  const mapAt = S.indexOf('c.push(P("Where each part of keeping right is described:"));');
  const m0 = S.indexOf("c.push(TBL(", mapAt), m1 = S.indexOf("]));", m0);
  const mapRows = mapAt >= 0 && m0 > mapAt ? eval("[" + S.slice(m0 + "c.push(TBL(".length, m1 + 1) + "]")[1] : [];
  const cited = mapRows.flatMap(r => String(r[1]).match(/6\.4\.\d+/g) || []);
  const unnamed = subs.filter(s => !cited.includes(s)), extra = cited.filter(c => !subs.includes(c));
  const before61 = mapAt >= 0 && mapAt < S.indexOf('c.push(H3("6.4.1  ');
  check("6. Operations 6.4 opens with a map that names each of its " + subs.length + " subsections, and nothing that "
        + "is not one",
        () => subs.length >= 14 && mapRows.length >= 8 && unnamed.length === 0 && extra.length === 0 && before61,
        () => unnamed.length ? "not on the map: " + unnamed.join(", ")
            : extra.length ? "on the map but no such subsection: " + extra.join(", ")
            : !before61 ? "the map is not at 6.4's head"
            : mapRows.length + " rows naming " + new Set(cited).size + " subsections");

  let run = 0, worst = 0, worstAt = "", head = "6.4", inTbl = false;
  for (const ln of S.split("\n")) {
    const h = /c\.push\(H[234]\("([^"]+)"/.exec(ln);
    if (h) { run = 0; head = h[1]; continue; }
    if (/c\.push\(TBL\(/.test(ln)) inTbl = true;
    if (inTbl) { if (/\]\)\);\s*$/.test(ln)) inTbl = false; continue; }
    run += literals(ln).map(l => unescape(l.raw)).join(" ").split(/\s+/).filter(Boolean).length;
    if (run > worst) { worst = run; worstAt = head; }
  }
  check("6b. ... and no stretch of 6.4's prose runs past " + PROSE_RUN_MAX + " words without a heading",
        () => worst > 0 && worst <= PROSE_RUN_MAX,
        () => "the longest is " + worst + " words, under " + worstAt);
}

// ---- 7. what the manuals state of the program, read from the program ---------------------------------------------------
{
  const WORD = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  const DEV = SRC["build_dev_guide.js"];
  const between = (src, from, to) => { const a = src.indexOf(from); return a < 0 ? "" : src.slice(a, src.indexOf(to, a + 1)); };
  const docs = (between(read(path.join(TOOLS, "build_docs.js")), "const SCRIPTS = [", "];").match(/"build_\w+\.js"/g) || []).length;
  const s62 = between(DEV, 'c.push(H2("6.2  ', 'c.push(H2("6.3  '), s72 = between(DEV, 'c.push(H2("7.2  ', 'c.push(H2("7.3  ');
  const points = (s62.match(/c\.push\(B\(/g) || []).length;
  const cmds = (between(s72, 'c.push(P("Then check from the repository root:"));', "]));").match(/"(?:python|node) tests\//g) || []).length;
  const want = [
    [s62, (WORD[points] || "").replace(/^./, c => c.toUpperCase()) + " mechanics lie behind this", points + " points in 6.2"],
    [s72, "one command to build and " + WORD[cmds] + " to check", cmds + " check commands in 7.2"],
    [s72, "a full rebuild prints " + WORD[docs] + ".", docs + " builders in build_docs.js"],
    [s72, "first check, which expects " + WORD[docs] + ".", docs + " builders in build_docs.js"],
    [s72, "Document set rebuilt (" + docs + " documents)", docs + " builders in build_docs.js"],
  ];
  const wrong = want.filter(([sec, words]) => !sec.includes(words));
  check("7. the development guide's counts are the repository's: the mechanics in 6.2, and in 7.2 the check commands and "
        + "the documents a rebuild writes",
        () => docs > 0 && points > 0 && cmds > 0 && wrong.length === 0,
        () => wrong.length ? wrong.map(w => "not said: \"" + w[1] + "\" (" + w[2] + ")").join("; ")
                           : points + " mechanics, " + cmds + " check commands, " + docs + " documents");

  const fmt = (/^_ENC_TILE_FMT = "(tile_v\d+)_/m.exec(read(path.join(ROOT, "asv_console.py"))) || [])[1];
  const cur = between(TECH, 'c.push(H4("Tile currency"));', "c.push(H4(");
  const said = (/Each tile is a `(tile_v\d+)` file/.exec(cur) || [])[1];
  check("7b. ... the tile format the technical manual calls current is the one the console writes",
        () => !!fmt && said === fmt, () => "the manual says " + said + ", the console writes " + fmt);

  const pc = between(read(path.join(ROOT, "static", "playback.html")), "const PC_AWAKE = {", "};");
  const words = [...pc.matchAll(/\w+: "([^"]+)"/g)].map(m => m[1]);
  const s1112 = between(TECH, 'c.push(H3("11.1.2  ', "c.push(H2(");
  const unsaid = words.filter(w => !s1112.includes("'" + w + "'"));
  check("7c. ... 11.1.2 quotes the playback's words for the PC's keep-awake as the page has them",
        () => words.length >= 6 && unsaid.length === 0,
        () => unsaid.length ? "not quoted: " + unsaid.join(" | ") : words.length + " found");

  const plans = [...OPS.matchAll(/[A-Z_]+_PLAN\.md/g)].map(m => m[0]);
  check("7d. ... and the operations manual sends no operator to a maintainer's plan",
        () => OPS.length > 0 && plans.length === 0, () => plans.length ? plans.join(", ") : "none named");
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
