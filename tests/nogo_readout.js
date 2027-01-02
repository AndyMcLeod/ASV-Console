// tests/nogo_readout.js - the Nogo row must name its STATE, not just a count.
//
// Andy's report: the Nogo entry "always shows ...loading". It did, and it was not a
// wording problem - it was a repaint bug hiding behind a vague word.
//
// `refreshNogo()` ended its SUCCESS path with `rebuildNogo(); nogo.busy=false;`, and
// rebuildNogo() finishes by calling updateNogoUI(). So the row was painted while `busy`
// was still true, printed "loading…", and then nothing repainted it - the one path that
// ends in a working model was the one path that never showed it. Every behavior routed
// correctly off a model the card insisted was still loading. That is the worst kind of
// stale readout: it reports NOT READY about something that is.
//
// The wording was the second half. "loading…" says nothing about what is being loaded or
// how long it has been at it, and a bare zone count cannot distinguish the two opposite
// facts that both look like zero:
//
//   clear water    the chart was read and there is genuinely nothing to avoid
//   no chart       there is no model at all, so every route is UNVERIFIED and direct
//
// Same lesson the AIS table already learned about its link status: name the state.
//
//   node tests/nogo_readout.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// Every state is DERIVED from values the model already carries - `busy`, `nogo.band` (set by
// a successful extract), `nogo.ready` (the model in force), `nogo.note`, and the keep-out
// counts. ONE STATE FIELD WAS ADDED FOR IT (2026-12-13, the plan of 2026-12-12): `nogo.read`,
// a read that landed whole, which rebuildNogo folds into `ready` - so a read that found
// nothing to keep out of is a model in force ("clear — none charted"), and an empty model
// that is not (a read not whole, a model that built to nothing) says so. The row reads
// `ready`; tests/guard_open_water.js owns the rule itself.
//
// PROVEN BY MUTATION (verified by mutation, not assumed): RESTORE THE ORIGINAL BUG - rebuild the model
// before clearing `busy` - and 10 and 11 fail. (Until 2026-12-13: key the "have chart data" test off
// `nogo.ready` instead of `nogo.band` and 4 and 6 failed - `ready` was false over clear water then. It
// is the branch now, and 4b holds the other side: an empty model NOT in force is never "clear".)
// Drop the busy branch and 1, 2 and 12 fail. Drop the `nogo.since` elapsed
// counter and 2 fails. Fold the no-chart state back into the clear-water wording and 5, 13
// and 14 fail. Drop the article strip from the kind tally and 7 fails. Return the raw note
// untruncated and 6 fails. Leave the thrown-extract path without a note and 14 fails.
// And 35-35f (2026-11-16, the read's bound; 7 page mutants RUN on scratch copies through ASV_HTML, all killed): a give-up that
// never keeps the model (35, 35c), one that keeps it wherever she is (35b), the command's record not marked late or its
// short-circuit dropped (35e), a withdrawal taken for a give-up during the read or while queued (35f), and the Nogo row left
// without the failure said beside the zones it kept (35).
// And 36-36c (2026-12-05, which kind of "no model"; 7 page mutants RUN the same way, all killed): the branch keyed on the
// band alone again, or blind to a failed read or to a no-chart read after a good one (36b); one wording for both causes
// (36, 36b); and the stand-down taken for any model that is not ready, or for a failed re-read whose model stands (36c).
// And 36d (the review of b664da5; 2 page mutants RUN the same way, both killed by 36d alone - every other check, here and in
// the four other suites that run nogoReadout, passed them): a read that fails after a good read of CLEAR water, the one
// state that only `failedRead ||` in the branch condition decides - the term deleted, or kept only over zones.
// (2026-12-13, the plan of 2026-12-12: the branch is `!nogo.band || !nogo.ready` now, and 4, 36c and 36d's first half were
// rewritten to it - clear water read whole is a model in force, a model kept over a failed re-read says NOT re-read on its
// face, and an empty model kept so stands. Their mutants are tests/guard_open_water.js's run: 48 RUN on sidecar copies,
// all killed, and of those this suite killed six - the row's branch back on its old condition and its no-model tip that
// never says the chart WAS read (4b), the NOT re-read chip dropped (36c, 36d) or kept only over zones (36d), `stands`
// asking for keep-outs (36d), and rebuildNogo back to `n>0` (36d).)
//
// PROVEN BY MUTATION, 2026-12-06 (the fixes of the b664da5 review's findings A-M, and of their own review; Andy,
// 2026-12-06: "Yes, fix them") - 20 mutations RUN against this suite, each one change in a scratch clone of the tree
// with this suite run there as the hook runs it; 20 caught here, none by a throw alone:
//   * the tip loses the fix condition                         -> 36, 36b, 36d, 36e
//   * the tip loses the NOGO press                            -> 36, 36b, 36d, 36e
//   * the given-up stood-down banner as before                -> 35b
//   * the chart service's error banner as before              -> 27f
//   * the thrown read's banner as before                      -> 27f
//   * the banner over a model that stands names NOGO          -> 35
//   * the banner over a model that stands loses the condition -> 35
//   * rebuildNogo's note loses the condition                  -> 27g
//   * the NOGO press reads only with a fix                    -> 36e, 36f
//   * a retry on a clock beside the fix-only one              -> 36e
//   * the fix-only block's gate changed                       -> 36e
//   * the press reads round home or the chart's middle        -> 36f
//   * the press reads the failed place even with a fix        -> 36f
//   * a given-up read over a model that stands keeps no place -> 36f
//   * a given-up read over none keeps no place                -> 36f
//   * the chart service's error keeps no place                -> 36f
//   * a thrown read keeps no place                            -> 36f
//   * a box's failed read keeps its caller's center           -> 36f
//   * the chart service's error keeps a box's caller's center -> 36f
//   * a thrown read keeps a box's caller's center             -> 36f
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

// The vessel-derived parameter block moved to static/js/state.js (2026-08-09). The page
// functions eval'd below read V.NOGO_MIN_DEPTH_M / V.WRECK_RADIUS_M / ..., so the suite
// needs the SAME object the page mutates - and gets it, rather than a stub, so a check
// that leans on a vessel default is reading the real one.
const { V } = require("../static/js/state.js");

// ASV_HTML points this at a SIDECAR copy for a mutation run - without it a sweep writes
// its mutants to a file this suite never reads and scores every one as SURVIVED (audited
// 2026-09-21: 21 of the 53 suites reading this page had no override).
const H = fs.readFileSync(process.env.ASV_HTML
                || path.join(__dirname, "..", "static", "asv.html"), "utf8");

function grab(name) {
  let start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  // keep an `async` prefix: refreshNogo awaits the chart fetch, and a body torn off its
  // `async` keyword is a SyntaxError rather than a quiet wrong answer - but only because
  // someone checked. Grab the modifier with the function.
  if (H.slice(start - 6, start) === "async ") start -= 6;
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}

V.NOGO_MIN_DEPTH_M = 2.3;             // the DriX: 2.0 m draft + 0.3 m under-keel clearance
// The page reads the SHARED nogo object now, so scenarios are written into it rather
// than rebinding a local. Keys are cleared first: Object.assign cannot remove a field,
// and a model that omits one would otherwise inherit the previous scenario's value.
const { nogo, sea } = require("../static/js/state.js");

// THE REAL MODULE, not its source text lifted out of the page. A renamed or
// deleted export now fails HERE, at load, instead of quietly resolving to a stale
// copy - and the checks below exercise the function that actually ships.
// nogoDR comes from the same module, and is imported for the same reason: the readout prints
// the EFFECTIVE depth floor now (the deeper of the hull's own and the operator's Min depth), so
// a stub here would let this suite stay green while the row printed a floor the keep-out model
// had not been built at - which is the exact fault that change was made to fix.
// airNeedM (2026-10-12): the readout says what she needs overhead - the real one, read off the live V.
const { nogoKindCounts, nogoDR, airNeedM } = require("../static/js/chart.js");
// whose chart it is, where not a NOAA ENC (2026-12-14): the readout's words for one are chartsource.js's
const { NOT_NOAA, noPictureSay, sourceSay, worldCountries } = require("../static/js/chartsource.js");
// THE SEABED'S GAPS (2026-09-30): refreshNogo folds them in as features and the readout counts them by their kind,
// so the real module has to resolve in the eval'd scope - a free SKIN_KIND is a RUNTIME error inside the readout,
// which is exactly how this suite first went red on the change.
// (skinOverHarbour is skin.js's since 2026-10-17; refreshNogo asks it through skinOffThread, which with no worker here
// walks it on this side exactly as before)
const { skinGaps, skinGapFeature, SKIN_KIND, SKIN_CLASSES, skinOverHarbour } = require("../static/js/skin.js");
// ... read over the harbor chart alone in a layered extract (2026-10-11): refreshNogo asks the page's own
// skinOverHarbour, which reads each feature's box (featureLLBox) and tests a point in it (ptInGeom) - the real ones.
const { ptInGeom } = require("../static/js/geometry.js");
const { eachRing: _eR, eachPath: _eP, eachPoint: _ePt } = require("../static/js/core_geometry.js");
// rebuildNogo() builds a FRAME now (Andy, 2026-08-20: "use frame"), so planeFrame has
// to resolve in the eval'd scope below. A free variable there is a RUNTIME error inside
// the function, never a load error -- which is why this suite went red at "it shows the
// model that was actually built" rather than anywhere near the real cause.
const { planeFrame } = require("../static/js/geodesy.js");
// ⚠ THE READOUT NOW ALSO SPEAKS FOR THE CHART-IMAGE SCAN, so `chartInk` has to resolve in
// the eval'd scope for the same reason planeFrame does: a free variable here is a RUNTIME
// error INSIDE the function, so the suite goes red somewhere far from the cause. Default it
// to the never-scanned state, which is what a fresh page has.
let chartInk = { key: null, lines: [], detached: [], note: null, z: null, ms: 0, busy: false };
function setInk(m){ chartInk = Object.assign(
  { key:null, lines:[], detached:[], note:null, z:null, ms:0, busy:false }, m || {}); }
function setNogo(m){ for (const k of Object.keys(nogo)) delete nogo[k];
                     return Object.assign(nogo, m); }
// eslint-disable-next-line no-eval
eval(grab("bandWord"));                 // nogoReadout says the band through it (2026-11-04)
// eslint-disable-next-line no-eval
eval(grab("nogoReadout"));

// `ran` is printed in the summary on purpose. The last half of this suite is async, and a
// stray top-level process.exit() once cut it off after check 9 - the process ended at 0
// having silently skipped five checks, which is the "passes while testing nothing" failure
// this repo already knows about. A visible count makes that impossible to miss again.
let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  console.log((cond ? "  ok   " : "  FAIL ") + name + (detail ? "   [" + detail + "]" : ""));
  if (!cond) fails++;
}
// ⚠⚠ A SUITE THAT STOPS RUNNING ITS CHECKS MUST NOT EXIT 0. The checks below live in an
// async IIFE, and an await that never settles does not crash node - it runs out of work and
// the process exits CLEANLY, mid-suite, printing no summary. A runner reading the exit code
// scores that as PASSED. Found by mutation (2026-09-22): dropping refreshNogo's `settle()`
// left three waiters suspended for ever, checks 19-19c never ran, the summary never printed,
// and the mutant was reported SURVIVED. This flag is the evidence that the end was reached.
let finished = false;
process.on("exit", (code) => {
  if (finished || code !== 0) return;
  console.log("  FAIL 0. the suite EXITED EARLY without reaching its summary - an await that "
            + "never settled, after " + ran + " check(s) ran. Exiting 0 here reads as a pass.");
  process.exitCode = 1;
});
function summary() {
  finished = true;
  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)"
                    : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
}

// A keep-out model as buildKeepouts() returns it: land/shallow rings, shoreline paths,
// hazard and buoy points, each carrying the human `kind` string nogoKind() gave it.
function model(over) {
  return Object.assign({
    busy: false, since: null, band: "enc_5", note: "nogo not loaded", ready: true,
    ko: {
      polys: [{ kind: "land" }, { kind: "land" }, { kind: "water shallower than 2.3 m" }],
      lines: [{ kind: "the shoreline" }],
      points: [{ kind: "a charted hazard" }, { kind: "a channel buoy" }]
    }
  }, over || {});
}
const read = (over, ink) => { setNogo(model(over)); setInk(ink); return nogoReadout(); };

console.log("Nogo readout — the row has to say which of four things is true:");

// ── THE CHART IMAGE. Andy, 2026-09-04: NOAA's renderer carries structures its vector
// service does not, so the console reads the picture too - and the readout has to say
// whether it did. "The ENC has nothing there" and "nobody looked" are different states and
// only one of them is safe to plan on.
check("17. a chart-image scan that FOUND something is on the row and in its tip, and is " +
      "named as coming from a PICTURE rather than from the ENC",
      (()=>{ const r = read({}, {note:"2 structure(s) read off the chart the ENC does not carry",
                                 lines:[{lengthM:10},{lengthM:15}]});
             return /\+2 chart/.test(r.text) && r.cls === "warn"
                 && /read from the RENDERED chart, not from the ENC/.test(r.title); })(),
      "drawn in magenta, counted separately, and never presented as published vector data");
// ⚠ 17b EXISTS BECAUSE THE COUNT READ THE LINES ALONE, so an enforced, drawn and
// banner-announced marina footprint was silently missing from the one number on the card.
check("17b. ... and FOOTPRINTS are counted with the lines",
      (()=>{ const r = read({}, {note:"3 structure(s) read off the chart",
                                 lines:[{lengthM:10}], areas:[{lengthM:20},{lengthM:30}]});
             return /\+3 chart/.test(r.text) && /read from the RENDERED chart/.test(r.title); })(),
      "a readout that undercounts the model looks like an answer");
check("18. ... and a scan that has NOT been made says so, rather than reading as clean",
      (()=>{ const r = read({}, {note:null, lines:[]});
             return !/chart/.test(r.text) && /not compared here yet/.test(r.title); })(),
      "a silent absence would read exactly like open water");

// 30-33. THE CHART'S AGE, AN OLDER COPY, A READ THAT DID NOT ARRIVE WHOLE, AND WHAT SHE NEEDS OVERHEAD (2026-10-12, the
// review "all ENC components understood and applied"). A tile was kept for ever and NOAA corrects week by week; an older
// reader's copy is served only when a read fails; a failed depth layer used to leave the row reading healthy.
{
  // THIS FILE'S check() TAKES A VALUE, NOT A FUNCTION: a condition passed as `() => ...` is a function, always truthy,
  // and these four first shipped that way - passing while testing nothing, until a mutation run scored them SURVIVED.
  const checkF = (name, f, detail) => check(name, f(), detail);
  const encWas = sea.enc, airWas = V.AIR_DRAFT_M, ocWas = V.OVERHEAD_CLEARANCE_M;
  const nine = Date.now() / 1000 - 9 * 86400 - 60;
  const withEnc = (e) => { sea.enc = Object.assign({ features: [], band: "enc_harbour", bands: ["enc_harbour"], layered: true,
                                                     unread: [], partial: [], partialNamed: [], stale: [], aged: 0, readAt: null }, e);
                           return read({}); };
  const r30 = withEnc({ readAt: nine, aged: 2 });
  checkF("30. THE CHART'S AGE is in the tip - the oldest tile's read date and how long ago - and the tiles past a week "
        + "old, each being read again behind the copy in use; a chart merely aged does not warn",
        () => /Chart read: \d{4}-\d{2}-\d{2} \(9 days ago/.test(r30.title) && /2 tile\(s\) past a week old/.test(r30.title)
              && !/old chart/.test(r30.text),
        r30.title.split("\n").filter((l) => /Chart read/.test(l)).join(" ").slice(0, 160));
  // 30b (2026-11-23): a tile of the Corps' river chart is read again after a DAY (its buoys reissued most days) - said as
  // that, not as a week; NOAA's tiles beside it as they were.
  const r30b = withEnc({ readAt: nine, aged: 3, agedRiver: 1 });
  const r30c = withEnc({ readAt: nine, aged: 1, agedRiver: 1 });
  const ln = (r) => r.title.split("\n").filter((l) => /Chart read/.test(l)).join(" ");
  checkF("30b. ... A RIVER TILE PAST A DAY is said as one, beside NOAA's past a week - the Corps' buoys reissued most days; "
        + "river tiles alone say no week and no NOAA",
        () => /2 tile\(s\) past a week old and 1 river tile\(s\) past a day old, each being read again behind the copy in use; NOAA corrects its charts week by week, the Corps reissues its river buoys most days/.test(ln(r30b))
              && /1 river tile\(s\) past a day old, each being read again behind the copy in use; the Corps reissues its river buoys most days/.test(ln(r30c))
              && !/week/.test(ln(r30c)),
        ln(r30b).slice(0, 260) + " || " + ln(r30c).slice(0, 200));
  // 37-37b (2026-12-14): ANOTHER COUNTRY'S CHART, where no NOAA ENC covers the water. (Its sentence's own words, and the
  // seabed, image and age words it lends: tests/chart_source.js 1.)
  const NL = { band: "enc_nl", country: "Netherlands", publisher: "Agency N", license: "L-N", issued: ["2026-12-08"] };
  chartReads = [];                       // (declared below; the checks here run first)
  withEnc({ band: "enc_nl", bands: ["enc_nl"], world: [NL], readAt: nine, aged: 5, agedWorld: 2, agedRiver: 1 });
  const r37 = read({ band: "enc_nl" });
  const r37n = withEnc({ world: [], readAt: nine }), r37old = withEnc({ readAt: nine });
  checkF("37. ANOTHER COUNTRY'S CHART is said on the row - NOT A NOAA ENC - which warns for as long as it is in use; the tip OPENS with whose "
        + "it is and its terms; a NOAA chart, and an answer that does not say, read as they did",
        () => / · NOT A NOAA ENC$/.test(r37.text) && r37.cls === "warn" && r37.title.startsWith(sourceSay([NL]) + "\n\nChart read (ENC band Netherlands")
              && ![r37n, r37old].some((r) => /NOT A NOAA/.test(r.text + r.title)) && r37n.title === r37old.title,
        r37.text + " | " + r37.title.slice(0, 200));
  const noGaps = { skin: { gaps: [], refused: null } };
  const inkSaid = read(noGaps, { note: "nothing the ENC does not already carry", lines: [] });
  sea.enc = { features: [], band: "enc_nl", bands: ["enc_nl"], layered: true, unread: [], partial: [], partialNamed: [], stale: [], world: [NL] };
  const inkAbroad = read(noGaps, { note: "1 stretch asked for was NOT read", lines: [] });
  checkF("37b. ... what is not looked at there is said so: no chart image of NOAA's to compare (whatever the list of unread boxes reads) and no "
        + "seabed gaps; and its tiles past a DAY are counted apart from NOAA's past a week and the Corps'",
        () => inkAbroad.title.includes("Chart image: " + noPictureSay([NL]) + ".") && !/NOT read/.test(inkAbroad.title)
              && /nothing the ENC does not already carry/.test(inkSaid.title)
              && /Seabed gaps: looked for in NOAA's harbor chart alone\./.test(inkAbroad.title) && !/looked for in NOAA's/.test(inkSaid.title)
              && /2 tile\(s\) past a week old and 1 river tile\(s\) past a day old and 2 tile\(s\) of the Netherlands chart past a day old/.test(ln(r37))
              && /the Corps reissues its river buoys most days, its publisher reissues it as the channels move/.test(ln(r37)),
        ln(r37).slice(0, 330));
  const r31 = withEnc({ readAt: nine, stale: ["the chart could not be read again here; a copy read 2026-10-11 by an older reader is used"] });
  checkF("31. AN OLDER READER'S COPY IN USE is on the row (old chart), warns, and its reason is in the tip",
        () => /· old chart/.test(r31.text) && r31.cls === "warn" && /OLDER CHART IN USE: the chart could not be read again/.test(r31.title),
        r31.text);
  const r32 = withEnc({ partial: ["Building_Single_point", "Depth_Area"], partialNamed: ["Depth_Area"] });
  const r32b = withEnc({ partial: ["Building_Single_point"], partialNamed: [] });
  checkF("32. A READ THAT DID NOT ARRIVE WHOLE is on the row (incomplete), warns, names the layers, and says which of them "
        + "the model acts on (that water unread) - or that none of them is, and nothing is refused for it",
        () => /· incomplete/.test(r32.text) && r32.cls === "warn" && /NOT READ WHOLE: Building_Single_point, Depth_Area/.test(r32.title)
              && /Depth_Area the model acts on, so that water is unread/.test(r32.title)
              && /none of them a layer the model acts on, so nothing is refused/.test(r32b.title),
        r32.text + " | " + r32b.text);
  V.AIR_DRAFT_M = 2.85; V.OVERHEAD_CLEARANCE_M = 1.0;
  const r33 = withEnc({});
  V.AIR_DRAFT_M = 0;
  const r33b = withEnc({});
  sea.enc = encWas; V.AIR_DRAFT_M = airWas; V.OVERHEAD_CLEARANCE_M = ocWas;
  checkF("33. WHAT SHE NEEDS OVERHEAD is in the tip: a bridge or line lower than her air draft plus her margin, or with no "
        + "clearance charted - and a hull with no air draft is told nothing overhead is judged; dredged channels and "
        + "unsurveyed water are named in what the model is",
        () => /charted lower than 3\.85 m \(her air draft 2\.85 m \+ 1\.0 m\)/.test(r33.title) && /opening bridge as if shut/.test(r33.title)
              && /nothing overhead is judged - this vessel declares no air draft/.test(r33b.title)
              && /dredged channels by the depth they are kept to, and unsurveyed water always/.test(r33.title),
        (r33.title.match(/and any bridge[^.]*/) || ["(no overhead sentence)"])[0].slice(0, 160));
}

// 20-20e. THE SEABED'S GAPS (Andy, 2026-09-30, the floats at Pepperrell Cove that survey lines and transits crossed).
// Counted from the MODEL, by their own kind, so a gap the structure toggle has switched off is not claimed as a
// keep-out; and every state of the check - found, off, refused, none, not yet - says which it is.
const gapModel = (polys, skin) => ({ skin, ko: { polys: [{ kind: "land" }, ...polys], lines: [], points: [] } });
const TWO = { gaps: [{ areaM2: 193.8 }, { areaM2: 62.4 }], refused: null };
check("20. the seabed's gaps are on the row and in its tip - counted from the MODEL, sized, and named for what they are",
      (()=>{ const r = read(gapModel([{ kind: SKIN_KIND }, { kind: SKIN_KIND }], TWO));
             return /\+2 seabed/.test(r.text) && /Seabed gaps: 2 place/.test(r.title) && /194 m², 62 m²/.test(r.title)
                 && /orange dashes/.test(r.title) && r.cls === ""; })(),
      read(gapModel([{ kind: SKIN_KIND }, { kind: SKIN_KIND }], TWO)).text);
check("20b. ... and with structures switched OFF they are not claimed as keep-outs",
      (()=>{ const r = read(gapModel([], TWO)); return !/seabed/.test(r.text) && /NOT enforced/.test(r.title); })(),
      read(gapModel([], TWO)).text);
check("20c. a REFUSED check - a partial extract - is said, and the row warns",
      (()=>{ const r = read(gapModel([], { gaps: [], refused: "the extract arrived without its Depth_Area layer(s)" }));
             return /Seabed gaps: NOT checked - the extract arrived without/.test(r.title) && r.cls === "warn"; })(),
      "'not checked' must never read as 'none'");
check("20d. a seabed with no gaps says so, rather than saying nothing",
      /Seabed gaps: none/.test(read(gapModel([], { gaps: [], refused: null })).title));
check("20e. ... and a model built before any check (no nogo.skin) carries no seabed sentence and does not throw",
      (()=>{ const r = read(); return !/Seabed/.test(r.title) && !/seabed/.test(r.text); })());

// 22-22c. THE TWO "DISREGARD" OPTIONS (Andy, 2026-09-30: Shipwrecks and Shipping channels on the survey card). Wrecks
// leave EVERY behavior's model, so the row says so and the tip counts them; the channel rules shape only a survey
// punch, so the tip alone says it; and with both armed - the default - neither says anything.
const offModel = (enf, wrecksOff) => ({ enf, ko: { polys: [{ kind: "land" }], lines: [], points: [], wrecksOff } });
check("22. Shipwrecks OFF is on the ROW and in the tip, counted from the model, with what it means",
      (()=>{ const r = read(offModel({ wreck: false }, 3));
             return /· wrecks off$/.test(r.text) && /Shipwrecks OFF: 3 charted wrecks are in this model/.test(r.title)
                 && /every behavior may route and survey over a charted wreck/.test(r.title); })(),
      read(offModel({ wreck: false }, 3)).text);
check("22b. ... and with no wreck charted it still says the option is off - an operator choice is never silent",
      (()=>{ const r = read(offModel({ wreck: false }, 0));
             return /wrecks off/.test(r.text) && /Shipwrecks OFF: no charted wreck is in this model/.test(r.title); })());
check("22c. Shipping channels OFF is in the tip - survey-only, and saying that transits still keep right",
      (()=>{ const r = read(offModel({ chan: false }, 0));
             return !/off/.test(r.text) && /Shipping channels OFF: the survey's channel rules are disregarded/.test(r.title)
                 && /still keep right in a channel/.test(r.title); })(),
      read(offModel({ chan: false }, 0)).text);
check("22d. ... and with both armed, as a fresh page has them, neither sentence appears",
      (()=>{ const r = read(offModel({ wreck: true, chan: true }, 0));
             return !/OFF/.test(r.title) && !/off/.test(r.text); })());

// 1-2. READING. The state that was stuck. It has to be visibly transient, and it has to
// show how long it has been going: a chart service that stopped answering must not look
// the same as one that is merely slow on a first fetch.
check("1. while the extract is in flight the row says it is reading the chart",
      /reading chart/.test(read({ busy: true, since: Date.now() }).text));
check("2. ... and counts the seconds, so a hung fetch is visible as a hung fetch",
      read({ busy: true, since: Date.now() - 42000 }).text.indexOf("42 s") >= 0,
      read({ busy: true, since: Date.now() - 42000 }).text);

// 3. READ, WITH ZONES. The count plus the depth floor - which is vessel-derived, so the
// operator can see what "shallow" means for the boat they are actually driving.
check("3. a read chart reports the zone count and THIS vessel's depth floor",
      read().text === "6 zones · floor 2.3 m", read().text);
check("3b. ... and is not flagged as a problem",
      read().cls === "");

// 4-5. THE PAIR THAT LOOKED IDENTICAL AND ARE OPPOSITE. Both have zero keep-outs. One is
// open water; the other means nothing has been checked and every route is direct and
// unverified. Until 2026-12-13 `nogo.band` told them apart, because `nogo.ready` was false in
// both - which is what kept the clearance guard off over open water read clean. `ready` tells
// them apart now: rebuildNogo makes a WHOLE read that classed nothing a model in force (the
// plan of 2026-12-12; tests/guard_open_water.js), and the row's no-model branch is `!ready`.
// 4 (rewritten 2026-12-13): it held a fixture with `ready: false` reading "clear" - the
// conflation itself; it holds the model in force now, and 4b holds the other side.
{
  const EMPTY_KO = { polys: [], lines: [], points: [] };
  const r4 = read({ ready: true, ko: EMPTY_KO, features: [{}, {}, {}] });
  check("4. chart read, nothing to avoid, model IN FORCE = CLEAR WATER, and not a warning: the floor it is clear at on the "
        + "row, and the tip counting the features read, none a keep-out",
        r4.text === "clear — none charted · floor 2.3 m" && r4.cls === ""
        && /^Chart read \(ENC band 5\): 3 chart feature\(s\), none of them a keep-out at the 2\.3 m floor: open water, which is NOT the same as having no chart data\./.test(r4.title)
        && /Chart image: not compared - a structure read off it is kept only where it touches a charted one/.test(r4.title),
        r4.text + " | " + r4.title.slice(0, 160).replace(/\n/g, " "));
  // 4b. ... AND THE SAME EMPTY MODEL NOT IN FORCE IS NEVER CLEAR. Its read was not whole, or it built nothing from features
  // that are keep-outs (rebuildNogo writes why in the note): the row says the note, warns, and its tip says the chart WAS
  // read and that this is not taken as clear water - not "no chart has been read", which would be false.
  const encWas4 = sea.enc;
  sea.enc = { features: [{}, {}, {}], band: "enc_5" };
  const notWhole = read({ ready: false, ko: EMPTY_KO, features: [{}, {}, {}], failed: null,
                          note: "read NOT whole - no model: 1 square(s) whose chart could not be read" });
  const untrusted = read({ ready: false, ko: EMPTY_KO, features: [{}, {}, {}], failed: null,
                           note: "NOT trusted: the model built no keep-out from 3 chart feature(s) that should be one" });
  sea.enc = encWas4;
  const READ_NOT = /\n\nThe chart WAS read and its model holds no keep-out, but that is not taken as clear water \(above\), so there is NO keep-out model in force: the guard does not assess and every route goes DIRECT - verify the path by eye before committing to it\.\n\nEvery route keeps clear/;
  check("4b. ... and the SAME empty model NOT in force - a read not whole, or a model not trusted - is never 'clear': the "
        + "row says why (the note), warns, and the tip says the chart WAS read but is not taken as clear water",
        [notWhole, untrusted].every((r) => !/clear/.test(r.text) && r.cls === "warn" && READ_NOT.test(r.title)
                                           && !/no chart has been read/.test(r.title))
        && notWhole.text === "read NOT whole - no model: 1 squ…" && untrusted.text === "NOT trusted: the model built no …",
        JSON.stringify([notWhole.text, untrusted.text]));
}
check("5. no chart data at all is NOT 'clear' — it is a warning that routes go direct",
      (r => !/clear/.test(r.text) && r.cls === "warn" && /DIRECT/.test(r.title))(
        read({ ready: false, band: null, note: "no ENC coverage / offline", ko: null })),
      "no band -> unverified, say so");

// 6. A failed read says why, in the tooltip, without the row growing a paragraph.
check("6. a failure names itself, truncated in the row and whole in the tooltip",
      (r => r.text.length <= 34 && /chart read failed/.test(r.title) && /stack/.test(r.title))(
        read({ band: null, ko: null, note: "chart read failed: Error: fetch aborted (stack)" })),
      "long notes must not stretch the card");

// 7. The tooltip breakdown is the operator's answer to "six zones of WHAT". It reuses the
// keep-outs' own kind strings, so it can never invent a category the model does not have.
check("7. the tooltip breaks the count down by kind, most numerous first",
      (t => t.indexOf("2 × land") >= 0 && t.indexOf("1 × shoreline") >= 0 &&
            t.indexOf("1 × charted hazard") >= 0 &&
            t.indexOf("2 × land") < t.indexOf("1 × shoreline"))(read().title),
      "articles stripped, sorted by count");
check("8. ... and every state explains what a nogo IS, with the vessel's own floor",
      [read(), read({ busy: true }), read({ band: null, ko: null })]
        .every(r => /draft \+ under-keel clearance/.test(r.title) && r.title.indexOf("2.3 m") >= 0));

// 9. Degrading safely: a model that never got built must not throw inside the card's
// update path, or the whole vessel-status readout stops with it.
check("9. a missing keep-out model degrades, it does not throw",
      (() => { try { return !!read({ ko: null }).text && !!read({ ko: {} }).text; }
               catch (e) { return false; } })());

// 10-12. THE ACTUAL REPORTED FAULT, driven end to end. Wording alone would not have
// caught it: the row was stuck because of the ORDER of two statements. So run the real
// refreshNogo() over the real rebuildNogo() and updateNogoUI(), stubbing only the leaves
// (the chart fetch, the keep-out builder, the banner, the DOM), and assert what the
// operator is left looking at once the extract has landed.
var enc = { features: [], band: null }, asv = { lat: 38.7896, lon: -75.1609 };
var S = {}, center = { lat: 38.7896, lon: -75.1609 }, NOGO_RADIUS_M = 5000;
var encShow = false, nogoShow = true, banners = [], painted = [];
function bboxAround() { return { W: 0, S: 0, E: 1, N: 1 }; }
function featuresBboxRef() { return { lat: 38.7896, lon: -75.1609 }; }
// nogoDR WAS STUBBED HERE as `() => ({})`, which was harmless only while nothing read its
// result. The readout prints the EFFECTIVE depth floor now, so the stub crashed the suite on
// `undefined.toFixed` - loudly, which is the good kind of stub failure, but a stub returning a
// plausible number would instead have kept this green while the row printed a floor the model
// was never built at. It is the REAL one, imported at the top, for the same reason foldChartInk
// is: this suite evals the shipped nogoReadout and must not be shown a different world.
// ⚠ setTip is the ONE door a runtime tooltip goes through (2026-09-23): the suppression
// works by REMOVING the title attribute while hovered, so a direct write re-arms the native
// tip under the pointer. Stubbed to the plain write here - what this suite is about is the
// TEXT, and ui_tooltips owns the hover behavior itself.
function setTip(el, text){ if(el) el.title = text; }
function render() {}
function showBanner(t) { banners.push(t); }
// ... and a banner of its own that a later read takes down (damagedNotice, 2027-01-01): recorded, by its pattern.
// fmtLL is what the damage's words place it with - the real one.
var takenDown = [];
function takeDownBanner(re) { takenDown.push(re); }
const { fmtLL } = require("../static/js/units.js");
// The row element records EVERY paint, so the test can assert both what was shown during
// the fetch and what the operator is left with afterwards.
var ROW = { title: "", className: "", _t: "--" };
Object.defineProperty(ROW, "textContent", {
  get() { return this._t; }, set(v) { this._t = v; painted.push(v); }
});
var FAKE = { "#v_nogo": ROW,
             "#nogoBtn": { classList: { toggle() {} }, disabled: false },
             "#chrtBtn": { classList: { add() {} } } };
function $(sel) { return FAKE[sel] || null; }
// WHAT THE BUILDER SAYS IT COULD NOT READ WHOLE (2027-01-01; keepouts.js readableFeatures, `damaged`). null: a builder
// that gave no count, which is every check before 40. KO_EMPTY: a model that built NOTHING from one feature that
// should be a keep-out (`classed`), which rebuildNogo does not trust and does not put in force (40e).
var KO_DAMAGED = null, KO_EMPTY = false;
var KO_GAPS = [];                                  // (the covers the model made over what was lost, and a point that is none)
function buildKeepouts() { return { polys: KO_EMPTY ? [] : [{ kind: "land" }], lines: [],
                                    points: KO_EMPTY ? [] : [{ kind: "a charted hazard" }],
                                    ...(KO_EMPTY ? { classed: 1 } : {}),
                                    ...(KO_DAMAGED ? { damaged: KO_DAMAGED } : {}), ...(KO_GAPS.length ? { points: KO_GAPS.slice() } : {}) }; }
// (deep water first's margin layer, hung beside the model by rebuildNogo, 2026-10-12 - tests/deep_first.js is its suite)
function buildMargin() { return { polys: [], lines: [], points: [] }; }
var FETCH = null;
// ⚠ THE BOX IS PASSED THROUGH, because check 19 asks WHICH box a caller fetched - and a
// stub that swallowed its argument would let a refresh fetch the wrong water and stay green.
// ... AND THE NOTE AND THE WITHDRAWAL POLL (2026-11-16, the read's bound): the real fetchENCBbox answers null when the
// console gave no answer to take, with `note.why` the cause in words, or `note.gone` when `gone()` withdrew it - and
// refreshNogo says it by that note. A stub answers null to say exactly that (check 35); "no chart here" is the server's
// own answer, `{band: null}` (check 13).
function fetchENCBbox(b, floor, note, gone) { return FETCH(b, floor, note, gone); }
// ⚠ rebuildNogo NOW FOLDS THE CHART-READ STRUCTURES, through a helper punchOut shares -
// so foldChartInk and the two kinds it stamps have to resolve here too, for the same
// reason planeFrame and chartInk do. THE REAL ONE, not a stub: a stub would keep this
// suite green while the fold it stands in for was broken. `bbOf` is what it builds its
// bounding boxes with, and `chartInk` above starts empty, so an untouched scenario
// folds nothing.
const { bbOf, bboxContains } = require("../static/js/geometry.js");
const { M_PER_DEG_LAT } = require("../static/js/geodesy.js");
const CHART_INK_KIND = "a structure drawn on the chart but absent from the ENC";
const CHART_INK_AREA_KIND = "a structure footprint read off the chart, not in the ENC";
// eslint-disable-next-line no-eval
// ⚠ ensureNogoCovers IS IN THE BUNDLE TOO (2026-09-22), because the queue is only half
// the fix: the other half is that this function answers about THIS PLAN'S water rather than
// about whether a model exists at all. `asv` is null in this world, so it takes its own
// midpoint branch, and ensureChartInk is stubbed - the chart read is chart_ink.js's subject.
var asv = null;
async function ensureChartInk() { return true; }
// (and a box too large to read whole is read along its way - readRouteInk, 2026-12-13 - tests/ink_reads.js's subject)
async function readRouteInk() {}
// updateNogoUI posts the readout into the session log on change (2026-09-25, playback's cards); the post
// itself is tests/page_log_posts.js's subject - here it must merely find its names.
var lastNogoLogged = null;
function logClient() {}
// ... and it shows or hides the NOGO key with the overlay (2026-10-18) - the key is tests/nogo_key.js's subject
function nogoKeyShow() {}
function chartCredit() {}              // ... and whose chart it is, in the corner (2026-12-14) - tests/chart_source.js's subject
// ⚠ NOGO_QUEUE_MAX_MS bounds the queue wait. READ from the page, not retyped, so a suite
// that believes a different bound than the page uses cannot happen - and declared OUT HERE
// as well as inside the bundle, because a `const` in a direct eval stays in the eval's own
// scope and check 19g could not see it.
const NOGO_QUEUE_MAX_MS = +(H.match(/const NOGO_QUEUE_MAX_MS = (\d+)/) || [])[1];
// ⚠ AND THE SERVER'S SPAN LIMIT, which refreshNogo now asks before it fetches (2026-10-03): a box the server would
// refuse is not asked for. Read from the page as well; tests/chart_box.js holds it equal to the server's own.
const ENC_MAX_SPAN_DEG = +(H.match(/const ENC_MAX_SPAN_DEG = ([\d.]+);/) || [])[1];
// ⚠ AND THE KEPT CHART READS, which a WIDER extract of the same chart now keeps (2026-10-03, checks 28-28b): the page's
// own refoldInk and inkNote merge them back into `chartInk` (the real mergeReads), so they must resolve here.
const { mergeReads } = require("../static/js/inkreads.js");
var chartReads = [], inkRefused = [];
// ... and since 2026-12-13 readPlanInk asks whether the one box can be read (the page's inkTileGrid, over geodesy's tile
// math) and reads it through inkTimed (the command's budget, on inkClock) - the real ones; the box too large, read
// along its straight line, is tests/ink_reads.js 5's subject.
const { worldPx, TILE } = require("../static/js/geodesy.js");
// ⚠ AND A FAILED READ'S RETRY (2026-10-18, A3) and the partial `keep` read's merge (A1): read from the page too.
const NOGO_RETRY_MS = +(H.match(/const NOGO_RETRY_MS = (\d+)/) || [])[1];
eval("const NOGO_QUEUE_MAX_MS = " + NOGO_QUEUE_MAX_MS + ";" + "\n" +
     "const NOGO_RETRY_MS = " + NOGO_RETRY_MS + ";" + "\n" + grab("bandWord") + "\n" + grab("keepEarlierClasses") + "\n" +
     "const ENC_MAX_SPAN_DEG = " + ENC_MAX_SPAN_DEG + ";" + "\n" + grab("encSpanRefusal") + "\n" +
     grab("refoldInk") + "\n" + grab("inkNote") + "\n" +
     // rebuildNogo builds from modelFeatures since 2026-10-18 (less a waived lock's gates - tests/lock_transit.js): the real one
     "var lockWaiver = null; function lockFeatureKey(f){ return String(f); }" + "\n" + grab("modelFeatures") + "\n" +
     // (rebuildNogo records what it folded - inkFoldNow, 2026-11-14: a read that changes nothing rebuilds nothing)
     // (what a chart read could not read whole, said by rebuildNogo and on the row - 2027-01-01: the page's own)
     grab("damagedSay") + "\n" + H.match(/^const DAMAGED_BANNER = [^;\n]*;/m)[0] + "\n" +
     H.match(/^let damagedSaid = [^;\n]*;/m)[0] + "\n" + grab("damagedNotice") + "\n" +
     grab("foldChartInk") + "\n" + grab("inkFoldNow") + "\n" + grab("rebuildNogo") + "\n" + grab("nogoStatus") + "\n" +
     grab("updateNogoUI") + "\n" + grab("refreshNogo") + "\n" +
     // a read given up is logged with its bound (encReadMs, 2026-11-16) - the page's own, and its constants READ from the page;
     // and a command's read record is the real one (commandReads), its Stop mark here to press (check 35)
     H.match(/const ENC_READ_MIN_MS = [^;]*;/)[0] + "\n" + H.match(/const ENC_READ_TILE_DEG = [^;]*;/)[0] + "\n" +
     grab("encReadMs") + "\n" + "var routeStopGen = 0, routeStopName = null;" + "\n" + grab("commandReads") + "\n" +
     "const featLLBoxes = new WeakMap(), eachRingF = _eR;\n" +
     grab("featureLLBox").replace(/eachRing\(/g, "_eR(").replace(/eachPath\(/g, "_eP(").replace(/eachPoint\(/g, "_ePt(") + "\n" +
     grab("skinOffThread") + "\n" +
     // readPlanInk (2026-10-02) is the step ensureNogoCovers reads the chart through; with no `opts` - every call in this
     // suite - it is the one ensureChartInk above. What an Upload's plan reads is tests/ink_reads.js's subject.
     H.match(/^const CHART_INK_Z = [^;]*;/m)[0] + "\n" + H.match(/^const CHART_INK_MIN_Z = [^;]*;/m)[0] + "\n" +
     H.match(/^const CHART_INK_MAX_TILES = [^;]*;/m)[0] + "\n" + H.match(/^const CHART_INK_BUDGET_MS = [^;]*;/m)[0] + "\n" +
     H.match(/^const CHART_INK_PAD_M = [^;]*;/m)[0] + "\n" + grab("inkTileGrid") + "\n" + grab("inkClock") + "\n" +
     grab("inkTimed") + "\n" + grab("readPlanInk") + "\n" +
     "const M_PER_DEG_LAT = " + M_PER_DEG_LAT + ";" + "\n" + grab("ensureNogoCovers"));

async function drive(fetchResult) {
  setNogo({ ready: false, busy: false, frame: null, ko: null, band: null,
           note: "nogo not loaded", enf: {}, features: null, bbox: null, center: null });
  sea.enc = { features: [{}], band: "enc_5" };
  painted = []; banners = [];
  FETCH = fetchResult;
  await refreshNogo();
  return { last: painted[painted.length - 1], all: painted.slice() };
}

(async () => {
  const ok = await drive(() => ({ band: "enc_5" }));
  check("10. THE REPORTED FAULT: after a SUCCESSFUL extract the row is not still reading",
        !/reading chart/.test(ok.last),
        "final paint: " + JSON.stringify(ok.last));
  check("11. ... it shows the model that was actually built",
        ok.last === "2 zones · floor 2.3 m" && nogo.busy === false && nogo.ready === true,
        "final paint: " + JSON.stringify(ok.last));
  // The transient state must still have been shown - the fix is about the LAST paint, not
  // about hiding the fact that a fetch happened.
  check("12. ... and 'reading chart' was still shown while the fetch was in flight",
        ok.all.some(t => /reading chart/.test(t)),
        ok.all.length + " paints: " + JSON.stringify(ok.all));

  // 34. THE BANNER OVER A CHART THAT DID NOT ARRIVE WHOLE (2026-10-12). It said "Nogo established" over a chart whose
  // depth layer had failed. Now it names the failed layers the model ACTS ON - and only those (an `extra` failing refuses
  // nothing, and a banner saying it did would be a cause the code cannot produce) - and an older reader's copy in use.
  const withEnc = (e) => () => { sea.enc = Object.assign({ features: [{}], band: "enc_5", partial: [], partialNamed: [], stale: [] }, e);
                                 return { band: "enc_5" }; };
  await drive(withEnc({ partial: ["Building_Single_point", "Depth_Area"], partialNamed: ["Depth_Area"] }));
  const bInc = banners[banners.length - 1] || "";
  await drive(withEnc({ partial: ["Building_Single_point"], partialNamed: [] }));
  const bExtra = banners[banners.length - 1] || "";
  await drive(withEnc({ stale: ["the chart could not be read again here; a copy read 2026-10-11 by an older reader is used"] }));
  const bOld = banners[banners.length - 1] || "";
  check("34. THE BANNER over a chart that did not arrive whole names the failed layer the model acts on and says that water "
        + "is unread; an `extra` failing is not called a refusal; an older reader's copy in use is said",
        /Nogo established/.test(bInc) && /CHART INCOMPLETE: Depth_Area did not arrive - that water is unread/.test(bInc)
          && !/Building_Single_point/.test(bInc) && !/CHART INCOMPLETE/.test(bExtra) && /Nogo established/.test(bExtra)
          && /OLDER CHART IN USE: the chart could not be read again/.test(bOld),
        JSON.stringify([bInc.slice(-110), bExtra.slice(-60), bOld.slice(-90)]));
  // 38 (2026-12-14): the chart's own banner ENDS with whose chart it is, where it is not a NOAA ENC
  const NL38 = { band: "enc_nl", country: "Netherlands", publisher: "Agency N", license: "L-N", issued: [] };
  await drive(withEnc({ world: [NL38] }));
  const bNL = banners[banners.length - 1] || "";
  await drive(withEnc({ world: [] }));
  const bUS = banners[banners.length - 1] || "";
  check("38. THE BANNER a chart read ends with says NOT A NOAA ENC and whose it is - and says neither of NOAA's",
        /Nogo established/.test(bNL) && bNL.endsWith(sourceSay([NL38])) && /Nogo established/.test(bUS) && !/NOT A NOAA/.test(bUS),
        JSON.stringify([bNL.slice(0, 60), bUS.slice(-60)]));

  // 40-40c. A CHART READ THAT WAS NOT WHOLE IS SAID (2027-01-01). keepouts.js counts what it could not read whole
  // (`damaged`, readableFeatures) and tests/damaged_shapes.js holds that count and the words. Here the page's own
  // rebuildNogo, updateNogoUI and nogoReadout run over a builder that says what it met (KO_DAMAGED, above).
  const HURT = { shapes: 2, lost: 1, corners: 3, keepouts: 1,
                 at: [{ role: "land", cls: "Land_Area", shapes: 1, lost: 0, lat: 38.79, lon: -75.16 }] };
  const dmgBanners = () => banners.filter((b) => /^⚠ CHART DAMAGED/.test(b));
  const lastOf = (list) => list[list.length - 1] || "";
  KO_DAMAGED = HURT; takenDown = [];
  const dmg1 = await drive(() => ({ band: "enc_5" }));
  const dmgB1 = dmgBanners(), dmgAll1 = banners.slice(), dmgNote1 = nogo.note, dmgRow1 = { cls: ROW.className, title: ROW.title };
  const dmg2 = await drive(() => ({ band: "enc_5" }));             // the same damage, read again
  const dmgB2 = dmgBanners(), dmgLast2 = lastOf(banners), dmgDown2 = takenDown.length;
  KO_DAMAGED = { shapes: 1, lost: 0, corners: 1, keepouts: 0, at: [] };   // damage, none of it a keep-out
  const dmg3 = await drive(() => ({ band: "enc_5" }));
  const dmgB3 = dmgBanners(), dmgDown3 = takenDown.slice(), dmgRow3 = { cls: ROW.className, title: ROW.title };
  KO_DAMAGED = null;
  const dmg4 = await drive(() => ({ band: "enc_5" }));
  const dmgRow4 = { cls: ROW.className, title: ROW.title, note: nogo.note, down: takenDown.length };
  KO_DAMAGED = HURT; KO_GAPS = [{ e: 30, n: 40, r: 50, gap: true }, { e: 0, n: 0, r: 5 }];
  await drive(() => ({ band: "enc_5" }));
  const dmgGaps1 = nogo.gaps, dmgAt1 = dmgGaps1 && dmgGaps1[0] ? nogo.frame.toEN(dmgGaps1[0]) : { e: NaN, n: NaN };
  KO_DAMAGED = null; KO_GAPS = [];
  await drive(() => ({ band: "enc_5" }));
  check("40. A CHART READ THAT WAS NOT WHOLE is on the Nogo row: DAMAGED after its zones, the row amber, and its tip says "
        + "how many shapes, how many of them keep-outs, and where the first is",
        dmg1.last === "2 zones · floor 2.3 m · DAMAGED" && /warn/.test(dmgRow1.cls)
          && /DAMAGED CHART: 2 charted shape\(s\) could not be read whole/.test(dmgRow1.title)
          && /1 of them keep-out\(s\)/.test(dmgRow1.title) && /The first is near 38\.79000° N {2}75\.16000° W/.test(dmgRow1.title),
        JSON.stringify([dmg1.last, dmgRow1.cls, dmgRow1.title.slice(-330)]));
  check("40a2. ... and the covers the model made over what was lost are kept for the drawing, each where it is, and none of the "
        + "model's other points; with a chart read whole there are none",
        Array.isArray(dmgGaps1) && dmgGaps1.length === 1 && dmgGaps1[0].r === 50 && Math.abs(dmgAt1.e - 30) < 1e-6 && Math.abs(dmgAt1.n - 40) < 1e-6
          && Array.isArray(nogo.gaps) && nogo.gaps.length === 0,
        JSON.stringify([dmgGaps1, nogo.gaps]));
  check("40b. ... in the model's note, and ONCE on the banner: the same damage read again raises no second one",
        / · CHART DAMAGED: 2 shape\(s\) not read whole, 1 of them keep-out\(s\)/.test(dmgNote1) && dmgB1.length === 1
          && /check the chart by eye before she goes near it\.$/.test(dmgB1[0]) && dmgB2.length === 0 && dmgDown2 === 0
          && dmg2.last === dmg1.last,
        JSON.stringify([dmgNote1.slice(-90), dmgB1.length, dmgB2.length, dmgDown2]));
  check("40c. ... damage that is no keep-out stays on the row and raises no banner, and the keep-out's banner is taken "
        + "down by its own words; a read that lands whole says nothing of damage, on the row, in its tip or in the note",
        dmg3.last === "2 zones · floor 2.3 m · DAMAGED" && /warn/.test(dmgRow3.cls)
          && /None of them is a keep-out under the rules in force/.test(dmgRow3.title) && dmgB3.length === 0
          && dmgDown3.length === 1 && dmgDown3[0].test("⚠ CHART DAMAGED — x") && !dmgDown3[0].test("⚠ CHART IMAGE NOT COMPARED — x")
          && dmg4.last === "2 zones · floor 2.3 m" && !/DAMAGED/.test(dmgRow4.title) && !/CHART DAMAGED/.test(dmgRow4.note)
          && !/warn/.test(dmgRow4.cls) && dmgRow4.down === 1,
        JSON.stringify([dmg3.last, dmgRow3.cls, dmgB3.length, dmgDown3.length, dmg4.last, ROW.className, nogo.note.slice(-60)]));
  // 40d-40e. WHERE IT IS SAID, AND OF WHAT. The banner's slot is ONE, and a chart read raises a banner of its own after
  // the model is built: said from rebuildNogo there, the damaged chart's banner was gone in the frame that raised it,
  // and on a first read nothing of it was left standing. The read says it LAST. And it is said of a model in force
  // alone: over a model that built nothing, NOT established is the graver word (KO_EMPTY, above).
  check("40d. THE DAMAGE IS THE BANNER LEFT STANDING by the chart read that found it: said LAST, after the read's own "
        + "banner - which carries it in the model's note - and the same damage read again leaves the read's own standing",
        lastOf(dmgAll1) === dmgB1[0] && /^Nogo established \(/.test(dmgAll1[dmgAll1.length - 2] || "")
          && /CHART DAMAGED: 2 shape\(s\) not read whole, 1 of them keep-out\(s\)\)/.test(dmgAll1[dmgAll1.length - 2] || "")
          && /^Nogo established \(/.test(dmgLast2),
        JSON.stringify(dmgAll1.slice(-2).map((b) => b.slice(0, 40)).concat(dmgLast2.slice(0, 40))));
  const down0 = takenDown.length;
  KO_DAMAGED = HURT; KO_EMPTY = true;                               // a damaged keep-out, and a model that built nothing
  await drive(() => ({ band: "enc_5" }));
  const nf1 = { ready: nogo.ready, last: lastOf(banners), dmg: dmgBanners().length, down: takenDown.length - down0 };
  KO_EMPTY = false;                                                 // in force, the same damage: said, as it had not been
  await drive(() => ({ band: "enc_5" }));
  const nf2 = { ready: nogo.ready, last: lastOf(banners), dmg: dmgBanners().length };
  KO_EMPTY = true;                                                  // out of force again: its banner is taken down
  await drive(() => ({ band: "enc_5" }));
  const nf3 = { ready: nogo.ready, last: lastOf(banners), dmg: dmgBanners().length, down: takenDown.length - down0 };
  KO_EMPTY = false; KO_DAMAGED = null;
  await drive(() => ({ band: "enc_5" }));                           // a whole read: nothing standing, nothing to say
  // ... and THE MODEL BUILT AGAIN WITH NO CHART READ (a toggle, a tide step): rebuildNogo says it itself
  banners = []; const down1 = takenDown.length;
  KO_DAMAGED = HURT; rebuildNogo(); rebuildNogo();
  const rb1 = { n: banners.length, last: lastOf(banners), down: takenDown.length - down1 };
  KO_EMPTY = true; rebuildNogo();
  const rb2 = { ready: nogo.ready, n: banners.length, down: takenDown.length - down1 };
  KO_EMPTY = false; rebuildNogo();
  const rb3 = { ready: nogo.ready, n: banners.length };
  KO_DAMAGED = null; rebuildNogo();                                 // (left as it was found: nothing damaged, nothing said)
  check("40e. ... AND OF A MODEL IN FORCE ALONE: over a model that built nothing the read's NOT established stands, the "
        + "damage in its note, and no damaged banner is raised; in force again it is said; out of force again its banner "
        + "is taken down. A model built again with no chart read says it itself, once, by the same rule",
        nf1.ready === false && nf1.dmg === 0 && nf1.down === 0 && /^Nogo NOT established \(NOT trusted/.test(nf1.last)
          && /CHART DAMAGED: 2 shape\(s\) not read whole, 1 of them keep-out\(s\)\)/.test(nf1.last)
          && nf2.ready === true && nf2.dmg === 1 && /^⚠ CHART DAMAGED — 2 charted shape/.test(nf2.last)
          && nf3.ready === false && nf3.dmg === 0 && nf3.down === 1 && /^Nogo NOT established/.test(nf3.last)
          && rb1.n === 1 && /^⚠ CHART DAMAGED — 2 charted shape/.test(rb1.last) && rb1.down === 0
          && rb2.ready === false && rb2.n === 1 && rb2.down === 1 && rb3.ready === true && rb3.n === 2,
        JSON.stringify([nf1, nf2, nf3, rb1, rb2, rb3].map((x) => ({ ...x, last: x.last ? x.last.slice(0, 34) : undefined }))));

  const off = await drive(() => ({ band: null }));
  check("13. an extract that returns no coverage lands on the no-chart warning",
        !/reading chart/.test(off.last) && /offline|coverage/.test(off.last),
        "final paint: " + JSON.stringify(off.last));

  const bad = await drive(() => { throw new Error("connection reset"); });
  check("14. and a THROWN extract does too, naming the failure",
        !/reading chart/.test(bad.last) && /failed/.test(bad.last) && nogo.busy === false,
        "final paint: " + JSON.stringify(bad.last));

  // 35-35f. A READ GIVEN UP IS NOT A CHART, AND NOT A REASON TO BLIND THE GUARD (2026-11-16, the read's bound). fetchENCBbox
  // answers null when the console gave none to take (none in time, the network, its own 5xx, not JSON), `note.why` the
  // cause. The earlier model STANDS where it will do - the operating area's own read while she is in the water it read (and
  // that read is asked again: nogo.failed), and any box a caller handed in (its plan is refused by its coverage test); it
  // is dropped, said, where it will not. The command's record (commandReads) carries the give-up: its later reads are
  // answered at once, not asked. A press withdrawn (note.gone) - during the read or while it queued - is only that.
  {
    const logs = [], logWas = logClient, asvWas = asv;
    logClient = (k, o) => { logs.push({ k, o }); };
    const reads = () => logs.filter((l) => l.k === "chart_read").map((l) => l.o);
    const noAnswer = (why) => { const f = (b, floor, note) => { f.n++; note.why = why; return null; }; f.n = 0; return f; };
    const built = async () => { asv = asvWas; await drive(() => ({ band: "enc_5" })); banners = []; logs.length = 0; };
    // (what was said, less the "Extracting ENC..." every read opens with)
    const seen = (ask) => ({ ready: nogo.ready, failed: nogo.failed && nogo.failed.why, note: nogo.note,
                             said: banners.filter((t) => !/^Extracting ENC/.test(t)),
                             ask: ask && { failed: ask.failed, late: ask.late }, log: reads() });
    const BOX = { W: 2, S: 2, E: 2.2, N: 2.2 };             // water the earlier model (bboxAround's 0..1) did not read
    try {
      // a. the operating area's own read, she in the water the earlier one read (`asv` null here: the area is hers)
      await built(); FETCH = noAnswer("unanswered in 30 min"); const askA = {};
      await refreshNogo(null, null, askA); const a = seen(askA);
      const aLL = nogo.failed && nogo.failed.ll;            // (36f: the failed read's own place)
      const aRow = nogoReadout();                           // (36c: the row over a model that STANDS)
      // b. ... she OUTSIDE it: the earlier model is not hers to keep
      await built(); asv = { lat: 5, lon: 5 }; FETCH = noAnswer("the console could not be reached");
      await refreshNogo(); const b = seen();
      const bRow = Object.assign(nogoReadout(), { last: painted[painted.length - 1] });   // (36b: the row over one stood down)
      // c. a box handed in, she outside the earlier one: it stands, and is not marked to be read again (the caller's business)
      await built(); asv = { lat: 5, lon: 5 }; FETCH = noAnswer("HTTP 502 - bad gateway"); const askC = {};
      await refreshNogo(null, BOX, askC); const c = seen(askC);
      const cRow = nogoReadout();
      // d. no model at all: nothing stands
      asv = asvWas; logs.length = 0; const d0 = await drive(noAnswer("a reply that was not JSON")); const d = Object.assign(seen(), { last: d0.last });
      check("35. a read GIVEN UP over the water she is in keeps the earlier model (ready), marks the read to be asked again "
            + "(nogo.failed, every 30 s) and says so with its cause; the ask is told it was late; the give-up is logged with its bound",
            a.ready === true && /the console gave no answer it could use to the chart read \(unanswered in 30 min\)/.test(a.failed || "")
            && /^2 nogo zone\(s\) .* the chart over her could NOT be read \(the console gave no answer.*\): these zones are the earlier read's/.test(a.note || "")
            && a.said.length === 1 && /could NOT be read again - the console gave no answer.*unanswered in 30 min.*zones are kept.*every 30 s while she has a position fix\.$/.test(a.said[0])
            && !/press NOGO/.test(a.said[0])
            && a.ask.late === true && /unanswered in 30 min/.test(a.ask.failed || "")
            && a.log.length === 1 && a.log[0].state === "given up" && a.log[0].kept === true && a.log[0].own === true
            && a.log[0].ms === encReadMs({ W: 0, S: 0, E: 1, N: 1 }) && a.log[0].why === "unanswered in 30 min",
            JSON.stringify(a));
      check("35b. ... over water she is NOT in, the earlier model is dropped (not ready), the read marked failed and asked again, "
            + "said with its cause - never 'route DIRECT'",
            b.ready === false && /^chart read failed: the console gave no answer.*could not be reached/.test(b.note || "")
            && /could not be reached/.test(b.failed || "") && b.said.length === 1 && /Nogo extraction failed: .*could not be reached.*every 30 s while she has a position fix \(with none, press NOGO to read it now\)\.$/.test(b.said[0])
            && !/DIRECT/.test(b.said[0]) && b.log.length === 1 && b.log[0].kept === false,
            JSON.stringify(b));
      check("35c. a BOX a caller handed in, given up: the earlier model stands (the caller's coverage test refuses its plan by "
            + "this cause), not marked to be read again; the ask says late and why",
            c.ready === true && c.failed === null && c.said.length === 1 && /^Chart NOT read over that water: .*HTTP 502 - bad gateway.*kept/.test(c.said[0])
            && c.ask.late === true && /HTTP 502 - bad gateway/.test(c.ask.failed || "") && c.log.length === 1 && c.log[0].own === false,
            JSON.stringify(c));
      check("35d. with NO model, a given-up read leaves none, said as a failed read with its cause (not 'no coverage')",
            d.ready === false && /chart read failed: .*not JSON/.test(d.note || "") && /failed/.test(d.last || "") && !/coverage/.test(d.last || ""),
            JSON.stringify(d));
      // 36-36c. THE ROW SAYS WHICH KIND OF "NO MODEL" - AND SAYS IT AFTER A GOOD READ TOO (2026-12-05). Its tip said "every
      // route goes DIRECT" for a read that FAILED, where nothing is routed at all (passage.js chartFailedRefusal); and the
      // branch was keyed on `nogo.band`, which nothing clears, so after one good read a later failed read - or a sea with
      // no chart - left the row showing the earlier read's zones, healthy, with `ready` false. The rows above are the
      // page's own refreshNogo's (a, b, c); two more here; and the states a first read leaves, set by hand.
      {
        const tail = "\nMore: Operations manual 6.2.1 Reading the Nogo row";
        const FAILED = /\n\nThe chart here could NOT be read, so NOTHING is routed - not even a straight line - until it is\. The console reads it again every 30 s while she has a position fix; with none, press NOGO to read it now\. This row shows the zones once it is read\.\n\nEvery route keeps clear/;
        const DIRECT = /\n\nThere is NO keep-out model - no chart has been read for this water - so every route goes DIRECT: verify the path by eye before committing to it\.\n\nEvery route keeps clear/;
        // NOAA's own error, and a sea with no chart, each AFTER a good read, she outside the water it read
        await built(); asv = { lat: 5, lon: 5 };
        FETCH = () => ({ band: null, note: "ENC enc_coastal/158: Could not find service", unread_failed: [[0, 0, 1, 1]] });
        await refreshNogo(); const svcRow = Object.assign(nogoReadout(), { ready: nogo.ready, band: nogo.band,
                                                                             fll: nogo.failed && nogo.failed.ll });
        await built(); asv = { lat: 5, lon: 5 }; FETCH = () => ({ band: null });
        await refreshNogo(); const noneRow = Object.assign(nogoReadout(), { ready: nogo.ready, band: nogo.band, failed: nogo.failed });
        asv = asvWas;
        // a FIRST read (no band yet): failed, no chart, never asked - and clear water, which is none of them
        const why = "chart read failed: Error: connection reset";
        const first = read({ ready: false, band: null, ko: null, note: why, failed: { at: 1, why } });
        const noChart = read({ ready: false, band: null, ko: null, note: "no ENC coverage / offline", failed: null });
        const never = read({ ready: false, band: null, ko: null, note: "nogo not loaded", failed: null });
        // (clear water read whole is a model IN FORCE since 2026-12-13 - `ready` true; it was `ready: false` here, the conflation)
        const clear = read({ ready: true, failed: null, note: "no keep-out: 0 chart feature(s) read", ko: { polys: [], lines: [], points: [] } });
        const ends = (r) => r.title.slice(-tail.length) === tail;
        check("36. the Nogo row's tip tells a read that FAILED - nothing is routed, read again every " + NOGO_RETRY_MS / 1000
              + " s - from a sea no chart was read for - every route DIRECT; neither says the other's; both name the manual",
              FAILED.test(first.title) && !/DIRECT/.test(first.title) && first.cls === "warn" && first.text.length <= 34
              && first.title.indexOf(why) === 0
              && DIRECT.test(noChart.title) && !/could NOT be read|NOTHING is routed/.test(noChart.title) && noChart.cls === "warn"
              && noChart.text === "no ENC coverage / offline"
              && DIRECT.test(never.title) && never.text === "nogo not loaded" && never.cls === "warn"
              && [first, noChart, never].every(ends) && NOGO_RETRY_MS === 30000,
              JSON.stringify([first.title.slice(0, 150), noChart.title.slice(0, 150)]));
        check("36b. AFTER a good read, a read that fails over water she is not in - given up, or NOAA's own error - leaves the "
              + "row saying so with the failed-read tip, and a sea with no chart leaves it saying that with the DIRECT tip: "
              + "never the earlier read's zones, healthy, over a model that is not in force",
              b.ready === false && bRow.text === "chart read failed: the console g…" && bRow.last === bRow.text
              && bRow.cls === "warn" && FAILED.test(bRow.title) && !/DIRECT/.test(bRow.title)
              && svcRow.ready === false && svcRow.band === "enc_5" && svcRow.text === "ENC enc_coastal/158: Could not f…"
              && svcRow.cls === "warn" && FAILED.test(svcRow.title) && !/DIRECT/.test(svcRow.title)
              && noneRow.ready === false && noneRow.band === "enc_5" && noneRow.failed === null
              && noneRow.text === "no ENC coverage / offline" && noneRow.cls === "warn" && DIRECT.test(noneRow.title)
              && ![bRow, svcRow, noneRow].some((r) => /zones/.test(r.text)),
              JSON.stringify([bRow.text, svcRow.text, noneRow.text]));
        // 36c (2026-12-13): the model kept over a re-read that failed says so on its FACE now - " · NOT re-read", amber, a
        // sentence in its tip (it read "2 zones · floor 2.3 m", healthy, with the failure in its note alone); one kept over a
        // box a caller handed in is not marked failed, and reads as before
        check("36c. ... while a model that STANDS still reads its zones - the earlier read's, kept over a re-read that failed "
              + "(she in its water), saying NOT re-read beside them, amber; and over a box a caller handed in, as it was - and "
              + "water read and found clear still reads clear",
              a.ready === true && aRow.text === "2 zones · floor 2.3 m · NOT re-read" && aRow.cls === "warn"
              && /\n\nNOT re-read: the chart round her could NOT be read again \(the console gave no answer it could use to the chart read \(unanswered in 30 min\)\)\. This is the earlier read's model, kept while she is in the water it read, and it is read again every 30 s while she has a position fix\./.test(aRow.title)
              && !FAILED.test(aRow.title) && !DIRECT.test(aRow.title)
              && c.ready === true && cRow.text === "2 zones · floor 2.3 m" && cRow.cls === "" && !/NOT re-read/.test(cRow.title)
              && /clear/.test(clear.text) && clear.cls === "" && !DIRECT.test(clear.title) && !FAILED.test(clear.title),
              JSON.stringify([aRow.text, aRow.cls, cRow.text, clear.text]));
        // 36d. AFTER A GOOD READ OF CLEAR WATER (the review of b664da5; its first half REWRITTEN 2026-12-13, the plan of
        // 2026-12-12). It was: band set, no zones, `ready` false, and a read that failed there had to take the row off
        // "clear - none charted" by the failed read itself. A whole read that found nothing to keep out of IS a model now
        // (rebuildNogo: `nogo.read`, and a builder that classed nothing - `classed: 0` below). So a re-read GIVEN UP while she
        // is in the water it read KEEPS that empty model, as one with zones is kept: in force, `failed` standing, the row
        // amber with NOT re-read beside "clear" - never the failed-read tip over a model the planners still route by (it held
        // the stand-down, "chart read failed: ...", before). The chart service's own error (no band) still stands it down,
        // as it held before: the row says the read failed, with the failed-read tip. The page's own refreshNogo throughout.
        const keepWas = buildKeepouts, EMPTY = () => ({ polys: [], lines: [], points: [], classed: 0 });
        const clearThen = async (fetch) => {
          buildKeepouts = EMPTY;
          try {
            await built(); const was = nogoReadout().text; FETCH = fetch; await refreshNogo();
            return Object.assign(nogoReadout(), { was, ready: nogo.ready, band: nogo.band, failed: !!nogo.failed,
                                                  fll: nogo.failed && nogo.failed.ll,
                                                  n: nogo.ko.polys.length + nogo.ko.lines.length + nogo.ko.points.length,
                                                  last: painted[painted.length - 1] });
          } finally { buildKeepouts = keepWas; }
        };
        const clrGone = await clearThen(noAnswer("the console could not be reached"));
        const clrSvc = await clearThen(() => ({ band: null, note: "ENC enc_coastal/158: Could not find service", unread_failed: [[0, 0, 1, 1]] }));
        check("36d. ... and after a good read of CLEAR water (no zones, a model in force): a re-read GIVEN UP with her in its "
              + "water keeps the empty model - in force, failed standing, the row amber with NOT re-read beside clear, not the "
              + "failed-read tip; the chart service's own error stands it down - the row says the read failed, with the "
              + "failed-read tip: never \"clear - none charted\" over commands refused because the chart could not be read",
              [clrGone, clrSvc].every((r) => r.was === "clear — none charted · floor 2.3 m" && r.band === "enc_5"
                                             && r.n === 0 && r.failed === true && r.last === r.text && r.cls === "warn" && ends(r)
                                             && !DIRECT.test(r.title))
              && clrGone.ready === true && clrGone.text === "clear — none charted · floor 2.3 m · NOT re-read"
              && /\n\nNOT re-read: the chart round her could NOT be read again \(the console gave no answer it could use to the chart read \(the console could not be reached\)\)/.test(clrGone.title)
              && !FAILED.test(clrGone.title)
              && clrSvc.ready === false && clrSvc.text === "ENC enc_coastal/158: Could not f…" && FAILED.test(clrSvc.title),
              JSON.stringify([clrGone.was, clrGone.ready, clrGone.text, clrGone.cls, clrSvc.ready, clrSvc.text, clrSvc.cls]));
        // 36e. THE PROMISE SAYS WHAT THE RETRY NEEDS (the review of b664da5). The one timed re-read of a failed read is
        //      onState's, in its fix-only block, and nothing on a clock asks it: with no link, or a link that reports no
        //      position, nothing reads it again by itself. So the tip says "while she has a position fix" and names NOGO,
        //      whose press reads it while the model is stood down - driven here, its onclick as the page has it, with no fix.
        const onS = grab("onState"), fixHdr = "if(st.lat_deg!=null && st.lon_deg!=null){";
        const armAt = onS.indexOf("else if(!nogo.busy && nogo.failed && Date.now() - nogo.failed.at > NOGO_RETRY_MS){");
        const fixAt = onS.indexOf(fixHdr);
        let fixEnd = fixAt + fixHdr.length - 1;
        for (let dd = 0; fixAt >= 0 && fixEnd < onS.length; fixEnd++) {
          const ch = onS[fixEnd]; if (ch === "{") dd++; else if (ch === "}") { dd--; if (!dd) break; } }
        const fixOnly = fixAt >= 0 && armAt > fixAt && armAt < fixEnd;
        const clocked = (H.match(/set(Interval|Timeout)\([^;]{0,200}/g) || []).filter((t) => /refreshNogo|NOGO_RETRY_MS/.test(t)).length;
        const btn = (H.match(/\$\("#nogoBtn"\)\.onclick = (\(\)=>\{[\s\S]*?\n\});/) || [])[1] || "()=>{}";
        const press = (st, her) => { let n = 0, at = "not read";
          const shown = new Function("nogo", "asv", "refreshNogo", "updateNogoUI", "render",
                                     "let nogoShow = false; (" + btn + ")(); return nogoShow;")(st, her || null, (c) => { n++; at = c; },
                                                                                               () => {}, () => {});
          return { reads: n, shown, at }; };
        const pDown = press({ ready: false, busy: false, failed: { at: 1, why: "x" } });
        const pStands = press({ ready: true, busy: false, failed: { at: 1, why: "x" } });
        check("36e. a failed read's re-read is promised only with a position fix - the retry is onState's fix-only arm and nothing "
              + "on a clock asks it - and the press the tip names reads it with no fix while the model is stood down; over a "
              + "model that stands NOGO shows the overlay and reads nothing",
              fixOnly && clocked === 0 && FAILED.test(first.title) && pDown.reads === 1 && pDown.shown === false
              && pStands.reads === 0 && pStands.shown === true,
              JSON.stringify({ fixOnly, clocked, pDown, pStands }));
        // 36f. ... AND WITH NO FIX THE PRESS READS THE WATER THE FAILED READ WAS FOR (the review of the 2026-12-06 fixes).
        //      refreshNogo with nothing in hand reads round HOME or the chart's middle - water the failed read may not
        //      have been for. The failure now keeps its read's own center (`ll`) on all four ways a read fails - given up
        //      over a model that stands (35a) and over none (36d), the chart service's own error, a throw - and none for
        //      a box a caller handed in; the press hands it over with no fix, and reads round her with one.
        const ownLL = () => (asvWas ? { lat: asvWas.lat, lon: asvWas.lon } : (S.home || center));
        const same = (p, q) => !!p && !!q && p.lat === q.lat && p.lon === q.lon;
        await built(); asv = { lat: 5, lon: 5 }; FETCH = () => { throw new Error("connection reset"); };
        await refreshNogo(); const thrownLL = nogo.failed && nogo.failed.ll; asv = asvWas;
        const boxRead = async (fetch) => { await drive(() => ({ band: null })); FETCH = fetch; await refreshNogo(null, BOX);
                                           return nogo.failed ? nogo.failed.ll : "not failed"; };
        const boxLL = [await boxRead(noAnswer("unanswered in 30 min")),
                       await boxRead(() => ({ band: null, note: "ENC enc_coastal/158: Could not find service", unread_failed: [[2, 2, 3, 3]] })),
                       await boxRead(() => { throw new Error("connection reset"); })];
        const AT = { lat: 5, lon: 5 };
        const fDown = press({ ready: false, busy: false, failed: { at: 1, why: "x", ll: AT } });
        const fFix = press({ ready: false, busy: false, failed: { at: 1, why: "x", ll: AT } }, { lat: 7, lon: 7 });
        const fBox = press({ ready: false, busy: false, failed: { at: 1, why: "x", ll: null } });
        check("36f. ... and with NO FIX the press reads the water the failed read was for: the failure keeps its read's own "
              + "center on all four ways a read fails, and none for a box a caller handed in (given up, the service's error, "
              + "a throw); with a fix it reads round her",
              same(aLL, ownLL()) && same(clrGone.fll, ownLL()) && same(clrSvc.fll, ownLL()) && same(svcRow.fll, AT)
              && same(thrownLL, AT) && boxLL.length === 3 && boxLL.every((v) => v === null)
              && fDown.reads === 1 && fDown.at === AT && fFix.reads === 1 && fFix.at === undefined
              && fBox.reads === 1 && fBox.at === undefined,
              JSON.stringify({ aLL, gone: clrGone.fll, svc: clrSvc.fll, svcRow: svcRow.fll, thrownLL, boxLL,
                               fDown: fDown.at, fFix: fFix.at === undefined ? "her" : fFix.at, fBox: fBox.at === undefined ? "default" : fBox.at }));
      }
      // e. ONE COMMAND'S READS (commandReads): the first given up, the next on the same record is answered at once, not asked
      await built(); asv = asvWas; const rd = commandReads(); const fE = noAnswer("unanswered in 30 min"); FETCH = fE;
      const askE1 = { read: rd }; await refreshNogo(null, BOX, askE1);
      const askE2 = { read: rd }; await refreshNogo(null, { W: 3, S: 3, E: 3.1, N: 3.1 }, askE2);
      const e = { fetched: fE.n, late: rd.late, ask1: { failed: askE1.failed, late: askE1.late }, ask2: { failed: askE2.failed, late: askE2.late },
                  ready: nogo.ready, log: reads().length };
      check("35e. one command's reads: the first given up marks its record late; the next read on that record is answered at "
            + "once - not asked of the console - late, with the first read's cause",
            e.fetched === 1 && e.late === "unanswered in 30 min" && e.ask1.late === true && e.ask2.late === true
            && /gave no answer it could use to the chart read \(unanswered in 30 min\)/.test(e.ask2.failed || "") && e.ready === true && e.log === 1,
            JSON.stringify(e));
      // f. WITHDRAWN during the read: the poll it was handed is the record's own; a Stop pressed ends it, and it is only that
      await built(); const rdF = commandReads(); let handed = null;
      FETCH = (b, floor, note, gone) => { handed = gone; routeStopGen++; routeStopName = "STOP";
                                          if (gone()) { note.gone = true; note.why = "withdrawn"; } return null; };
      const askF = { read: rdF }; await refreshNogo(null, BOX, askF);
      const f = Object.assign(seen(askF), { handed: handed === rdF.gone, late: rdF.late, by: rdF.withdrawn && rdF.withdrawn.by });
      // g. ... and WITHDRAWN WHILE IT QUEUED behind another read: not asked at all
      await built(); const rdG = commandReads(); const fG = noAnswer("never"); FETCH = fG; let rel;
      nogoPending = new Promise((r) => { rel = r; }); nogo.busy = true;
      setTimeout(() => { routeStopGen++; routeStopName = "STOP"; nogo.busy = false; nogoPending = null; rel(); }, 50);
      const askG = { read: rdG }; await refreshNogo(null, BOX, askG);
      const g = Object.assign(seen(askG), { fetched: fG.n, late: rdG.late });
      check("35f. a read WITHDRAWN (a Stop) - during it, through the record's own poll, or while it queued - is only withdrawn: "
            + "said by the press, not late, the model untouched, nothing logged or bannered as a failure; one queued is not asked",
            f.handed && f.ready === true && f.failed === null && f.ask.failed === "STOP was pressed" && f.ask.late === false
            && f.late === null && f.by === "STOP" && f.said.length === 0 && f.log.length === 0
            && g.fetched === 0 && g.ask.failed === "STOP was pressed" && g.late === null && g.ready === true && g.said.length === 0,
            JSON.stringify({ f, g }));
      // h. ANOTHER READ LANDED THIS WATER WHILE THIS ONE WAITED (the review, finding 7): the give-up is moot - nothing said,
      //    nothing marked late or failed, the model that landed kept. (A re-read of the SAME water is not moot: 35, above.)
      await built(); const rdH = commandReads();
      FETCH = (b, floor, note) => { nogo.bbox = { W: 1.9, S: 1.9, E: 2.3, N: 2.3 }; nogo.ready = true;
                                    note.why = "unanswered in 30 min"; return null; };
      const askH = { read: rdH }; await refreshNogo(null, BOX, askH);
      const h = Object.assign(seen(askH), { late: rdH.late });
      check("35g. a read given up AFTER another read landed its water meanwhile is moot: not said, not late, nothing failed or "
            + "logged, the model that landed kept",
            h.ready === true && h.failed === null && h.ask.failed === null && h.ask.late === false && h.late === null
            && h.said.length === 0 && h.log.length === 0,
            JSON.stringify(h));
    } finally { logClient = logWas; asv = asvWas; routeStopName = null; }
  }

  // 21-21c. REFRESHNOGO FOLDS THE SEABED'S GAPS IN AS FEATURES (2026-09-30). A depth area with a float-shaped hole,
  // inside the box this world's bboxAround answers (0..1 degrees each way).
  const sq = (x0, y0, x1, y1, cw) => { const r = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]; return cw ? r.reverse() : r; };
  const scene = (partial) => ({ band: "enc_5", partial, features: [{ role: "depth_area", cls: "Depth_Area", props: {},
    geometry: { type: "Polygon", coordinates: [sq(0.4, 0.4, 0.6, 0.6), sq(0.49, 0.495, 0.51, 0.505, true)] } }] });
  await drive(() => { sea.enc = scene([]); return { band: "enc_5" }; });
  const gapF = (nogo.features || []).filter(f => f.derived === "skin_gap");
  check("21. a successful extract carries its seabed gap as a FEATURE - role dock, its own class and kind - beside "
        + "the extract's own, so every model built from nogo.features sees it",
        nogo.skin && nogo.skin.gaps.length === 1 && gapF.length === 1 && gapF[0].role === "dock"
        && gapF[0].cls === "Skin_Gap_area" && gapF[0].kind === SKIN_KIND && nogo.features.length === 2,
        JSON.stringify({ gaps: nogo.skin && nogo.skin.gaps.length, features: (nogo.features || []).length,
                         derived: gapF.length }));
  await drive(() => { sea.enc = scene(["Depth_Area"]); return { band: "enc_5" }; });
  check("21b. ... and an extract that arrived WITHOUT its depth layer is refused, with nothing folded in",
        nogo.skin && /Depth_Area/.test(nogo.skin.refused || "") && !(nogo.features || []).some(f => f.derived),
        "refused: " + (nogo.skin && nogo.skin.refused));
  // ⚠ THE EXTRACT IS TAKEN BEFORE THE CHECK'S OWN TURN. Another fetch can replace `sea.enc` while it waits; reading it
  // again afterwards would build the model from THAT extract under this one's box.
  await drive(() => { sea.enc = scene([]);
                      setTimeout(() => { sea.enc = { band: "enc_other", partial: [], features: [] }; }, 0);
                      return { band: "enc_5" }; });
  check("21c. ⚠ the extract is captured BEFORE the check's turn - an extract that replaces sea.enc meanwhile is not "
        + "the one the model is built from",
        nogo.band === "enc_5" && (nogo.features || []).length === 2 && nogo.skin && nogo.skin.gaps.length === 1,
        JSON.stringify({ band: nogo.band, features: (nogo.features || []).length }));

  // THE SHIPPED DEFAULT, not the one this suite seeds. Every check above sets
  // V.NOGO_MIN_DEPTH_M to the DriX's 2.3 m first, so none of them can see what the console
  // STARTS at before a vessel profile loads - which is why a mutation moving state.js's
  // default survived the entire suite. It matters: that is the floor in force during the
  // window between page load and /api/vessel answering, and a shallower one would let an
  // early route cross water the boat cannot swim in. 1.0 m is the conservative baseline;
  // the vessel profile raises it to draft + under-keel clearance.
  const stateSrc = fs.readFileSync(
    path.join(__dirname, "..", "static", "js", "state.js"), "utf8");
  const dflt = stateSrc.match(/NOGO_MIN_DEPTH_M:\s*([\d.]+)/);
  check("15. state.js ships a CONSERVATIVE depth floor for the pre-vessel window",
        !!dflt && parseFloat(dflt[1]) === 1.0,
        "default floor " + (dflt ? dflt[1] : "not found") + " m (the vessel raises it)");


  // ── 19. AN EXTRACT IN FLIGHT IS SOMETHING TO WAIT FOR, NOT A REASON TO SAY "DONE" ──
  //
  // refreshNogo used to `return` at once while one was running. Its callers then handed
  // their own callers the PREVIOUS box's `nogo.ready` as coverage of water nobody had
  // fetched - and outside the extract the keep-out model is EMPTY, which reads as CLEAR
  // rather than as unknown. Driven end to end: a Go-To clicked 9.8 km away during the
  // automatic 3 km re-extract was planned as a STRAIGHT LINE through a charted island,
  // with no banner at all, and the identical click a second later detoured 616 m round it.
  // resetForNewArea already waited this window out by hand; the plan paths never did.
  {
    // A fetch that does not resolve until we let it, so a second caller really does arrive
    // mid-flight rather than after.
    let release = null;
    const held = new Promise(r => release = r);
    setNogo({ ready: false, busy: false, frame: null, ko: null, band: null,
              note: "nogo not loaded", enf: {}, features: null, bbox: null, center: null });
    sea.enc = { features: [{}], band: "enc_5" };
    painted = []; banners = [];
    const boxes = [];
    // ⚠ CONCURRENCY IS WHAT `while` BUYS, AND ONLY A COUNTER CAN SEE IT. With `if` all three
    // still fetch all three boxes and the last one still wins, so a check on the boxes alone
    // stays green - the difference is that two extracts are then IN THE AIR AT ONCE, each
    // clobbering the other's pending promise. Measured here, not inferred.
    let inFlight = 0, maxInFlight = 0;
    FETCH = async (b) => {
      boxes.push(b); inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
      try { await held; return { band: "enc_5" }; } finally { inFlight--; }
    };
    const first = refreshNogo(null, { W: -70.8, S: 43.0, E: -70.7, N: 43.1 });
    await Promise.resolve();
    const busyMid = nogo.busy;
    // ⚠ TWO MORE CALLERS ARRIVE WHILE THE FIRST IS STILL IN THE AIR, not one. With a single
    // waiter an `if` is indistinguishable from a `while`: the one wake is the only wake. It
    // takes a THIRD to show that a waiter which wakes to find `busy` set again by the waiter
    // ahead of it goes round once more instead of falling through into a second concurrent
    // extract. Each asks for a DIFFERENT box, so the last one to land is identifiable.
    const second = refreshNogo(null, { W: -70.6, S: 43.0, E: -70.5, N: 43.1 });
    const third  = refreshNogo(null, { W: -70.4, S: 43.0, E: -70.3, N: 43.1 });
    await Promise.resolve();
    const fetchesWhileHeld = boxes.length;
    release();
    await first; await second; await third;
    const overlapped = boxes.some((b, i) => i > 0 && b.E === boxes[i - 1].E);
    check("19. a refresh that arrives MID-EXTRACT waits for it and then does its own, so "
          + "the box each caller asked for is a box that lands - and three waiters queue, "
          + "they do not pile in together",
          busyMid === true && fetchesWhileHeld === 1 && boxes.length === 3 && !overlapped
          && maxInFlight === 1 && nogo.bbox && Math.abs(nogo.bbox.E - (-70.3)) < 1e-9,
          "while the first was in flight: busy=" + busyMid + ", fetches=" + fetchesWhileHeld
          + "; after all three settled: " + boxes.length + " fetch(es) for boxes ending "
          + boxes.map(b => b.E).join(", ") + ", most in flight at once=" + maxInFlight
          + ", nogo.bbox.E="
          + (nogo.bbox ? nogo.bbox.E : "none")
          + ". It used to return at once and leave the caller holding the FIRST box as "
          + "coverage of water in the second");
  }

  // 19b. AND A FAILED EXTRACT RELEASES THE WAITERS. The whole point of waiting is that the
  // caller gets an answer; a throw that never settles the pending promise would hang the
  // Go-To for ever instead of ending it in the ordinary refusal.
  {
    let release = null;
    const held = new Promise(r => release = r);
    setNogo({ ready: false, busy: false, frame: null, ko: null, band: null,
              note: "nogo not loaded", enf: {}, features: null, bbox: null, center: null });
    sea.enc = { features: [{}], band: "enc_5" };
    painted = []; banners = [];
    let n = 0;
    FETCH = async () => { n++; if (n === 1) { await held; throw new Error("connection reset"); }
                          return { band: "enc_5" }; };
    const first = refreshNogo(null, { W: -70.8, S: 43.0, E: -70.7, N: 43.1 });
    await Promise.resolve();
    const second = refreshNogo(null, { W: -70.6, S: 43.0, E: -70.5, N: 43.1 });
    await Promise.resolve();
    release();
    const landed = await Promise.race([
      Promise.all([first, second]).then(() => "both returned"),
      new Promise(r => setTimeout(() => r("HUNG"), 1500)),
    ]);
    check("19b. ... and a FAILED extract releases the waiter rather than hanging it",
          landed === "both returned" && nogo.busy === false,
          landed + "; busy=" + nogo.busy + ", fetches=" + n
          + ". A waiter stranded on a promise nobody settles is a Go-To that never answers");
  }

  // 19c. THE DEADLOCK STOP. `busy` can be left standing by a throw ABOVE the try - in
  // updateNogoUI or nogoStatus - with nothing in flight to wait for. The guard is
  // `busy && pending`, so that case PROCEEDS rather than spinning for ever. Without the
  // second half this check hangs, which is exactly the failure it exists to prevent.
  {
    setNogo({ ready: false, busy: true, frame: null, ko: null, band: null,   // stranded
              note: "nogo not loaded", enf: {}, features: null, bbox: null, center: null });
    sea.enc = { features: [{}], band: "enc_5" };
    painted = []; banners = [];
    let n = 0;
    FETCH = async () => { n++; return { band: "enc_5" }; };
    const landed = await Promise.race([
      refreshNogo(null, { W: -70.6, S: 43.0, E: -70.5, N: 43.1 }).then(() => "returned"),
      new Promise(r => setTimeout(() => r("HUNG"), 1500)),
    ]);
    check("19c. a `busy` flag left standing with nothing in flight does not hang the next "
          + "refresh - it proceeds",
          landed === "returned" && n === 1,
          landed + " after " + n + " fetch(es). `while(busy && pending)`, not `while(busy)`: "
          + "a throw above the try strands busy at true, and a wait on a promise that was "
          + "never created is a console that stops planning");
  }



  // 19g. AND THE QUEUE IS BOUNDED. `fetchENCBbox` is a bare `fetch` with no timeout and no
  // AbortController, so an extract that never returns would take every Go-To, RTH and punch
  // on the page with it - for ever, and with no banner. That is a worse failure than the one
  // the queue fixes, and the repo already knows it: resetForNewArea bounds ITS wait at the
  // same 8 s, and check 2 above exists so a hung fetch stays VISIBLE as a hung fetch. Past
  // the bound a waiter PROCEEDS rather than refusing - the caller then gets a real answer,
  // and the coverage test at the end of ensureNogoCovers is what keeps that answer honest.
  //
  // ⚠ DRIVEN AGAINST A FETCH THAT NEVER SETTLES, with the bound read off the page. The clock
  // is not mocked: the check waits the real 8 s once, which is the price of proving that the
  // thing which used to hang does not.
  {
    setNogo({ ready: false, busy: false, frame: null, ko: null, band: null,
              note: "nogo not loaded", enf: {}, features: null, bbox: null, center: null });
    sea.enc = { features: [{}], band: "enc_5" };
    painted = []; banners = [];
    let n = 0;
    const forever = new Promise(() => {});
    FETCH = async () => { n++; if (n === 1) await forever; return { band: "enc_5" }; };
    const hung = refreshNogo(null, { W: -70.8, S: 43.0, E: -70.7, N: 43.1 });
    await Promise.resolve();
    const t0 = Date.now();
    const landed = await Promise.race([
      refreshNogo(null, { W: -70.6, S: 43.0, E: -70.5, N: 43.1 }).then(() => "returned"),
      new Promise(r => setTimeout(() => r("HUNG"), NOGO_QUEUE_MAX_MS + 6000)),
    ]);
    const waited = Date.now() - t0;
    check("19g. ... and the wait is BOUNDED: an extract that never returns does not take the "
          + "console's planning with it",
          landed === "returned" && waited >= NOGO_QUEUE_MAX_MS - 500
          && waited < NOGO_QUEUE_MAX_MS + 4000 && n === 2,
          landed + " after " + waited + " ms against a bound of " + NOGO_QUEUE_MAX_MS
          + " ms, with " + n + " fetch(es) issued. Unbounded, this call never returns and "
          + "every Go-To, RTH and punch on the page waits behind it in silence");
    void hung;
  }

  // ── 19d. THE CALLER'S QUESTION, THROUGH THE BUSY WINDOW ─────────────────────────────
  //
  // This is the fault as the operator met it: the boat passes the 3 km trigger, onState
  // fires the automatic re-extract, and a Go-To is clicked 9.8 km away while it is in the
  // air. ensureNogoCovers asked refreshNogo, which returned AT ONCE, and then answered TRUE
  // on the strength of the PREVIOUS box - so the leg was planned as a straight line through
  // a charted island, with no banner, and the identical click a second later detoured 616 m
  // round it. Driven here through the real ensureNogoCovers rather than asserted of
  // refreshNogo alone, because the caller's answer is what the planner acts on.
  {
    let release = null;
    const held = new Promise(r => release = r);
    setNogo({ ready: false, busy: false, frame: null, ko: null, band: null,
              note: "nogo not loaded", enf: {}, features: null, bbox: null, center: null });
    sea.enc = { features: [{}], band: "enc_5" };
    painted = []; banners = [];
    const boxes = [];
    FETCH = async (b) => { boxes.push(b); return { band: "enc_5" }; };
    await refreshNogo(null, { W: -70.78, S: 43.02, E: -70.65, N: 43.11 });   // the operating box
    const small = { ...nogo.bbox };
    // the automatic re-extract goes out and is still in the air
    FETCH = async (b) => { boxes.push(b); await held; return { band: "enc_5" }; };
    const auto = refreshNogo(null, { W: -70.79, S: 43.02, E: -70.66, N: 43.12 });
    await Promise.resolve();
    const busyMid = nogo.busy;
    // ...and the operator clicks Go-To, 9.8 km east, outside anything fetched
    const target = { lat: 43.07, lon: -70.56 };
    const ask = ensureNogoCovers([target], 300);
    await Promise.resolve();
    release();
    const answered = await ask;
    await auto;
    // ⚠ STRICTLY INSIDE THE FUNCTION'S OWN 300 m PAD (~0.0037 deg of longitude here), not a
    // round number of my own: a `need` wider than the box the function actually asks for
    // fails for arithmetic rather than for behavior, which is how the first cut of this
    // check went red against a correct fix.
    const need = { W: target.lon - 0.002, S: target.lat - 0.002,
                   E: target.lon + 0.002, N: target.lat + 0.002 };
    check("19d. a plan asked for DURING the automatic re-extract is answered about its own "
          + "water - it waits, fetches the union, and the target's box really is covered",
          busyMid === true && answered === true && bboxContains(nogo.bbox, need)
          && !bboxContains(small, need) && boxes.length === 3,
          "mid-extract busy=" + busyMid + "; ensureNogoCovers answered " + answered
          + " after " + boxes.length + " fetch(es); the target's box was OUTSIDE the "
          + "operating box (" + bboxContains(small, need) + ") and is inside the model now ("
          + bboxContains(nogo.bbox, need) + "). It used to answer true having fetched nothing");
  }

  // 19e. ACCEPTANCE: water the model already covers still answers TRUE, and costs no second
  // extract. A fix that always answered false, or always re-fetched, would satisfy 19d and
  // make every ordinary plan pay for an extract it does not need.
  {
    setNogo({ ready: false, busy: false, frame: null, ko: null, band: null,
              note: "nogo not loaded", enf: {}, features: null, bbox: null, center: null });
    sea.enc = { features: [{}], band: "enc_5" };
    painted = []; banners = [];
    let fetches = 0;
    FETCH = async () => { fetches++; return { band: "enc_5" }; };
    await refreshNogo(null, { W: -70.90, S: 43.00, E: -70.50, N: 43.20 });
    const before = fetches;
    const inside = await ensureNogoCovers([{ lat: 43.07, lon: -70.70 }], 300);
    check("19e. ACCEPTANCE: water the model already covers still answers TRUE, and costs no "
          + "second extract",
          inside === true && fetches === before,
          "answered " + inside + " after " + (fetches - before) + " further fetch(es) - the "
          + "contained-check short-circuit is what keeps an ordinary plan free");
  }

  // 19f. AND THE SURVEY PATH ASKS THE SAME QUESTION THE SAME WAY. ensureNogoArea is the
  // other caller - the one punchOut acts on - and it met this fault from its own side: an
  // auto re-extract in flight left it answering TRUE while `nogo.features` still held the
  // PREVIOUS area's keep-outs, so the new survey was clipped against the old sea. Both now
  // go through refreshNogo's queue (19-19d) and both end on the same coverage test. Source,
  // because the two endings are the thing being held together and a second driven fixture
  // would only re-test the queue; measured against master, ensureNogoArea returned ok=true
  // with features ["OLD-1","OLD-2","OLD-3"] and punchOut's own gate let it through.
  {
    const area = H.slice(H.indexOf("async function ensureNogoArea"),
                         H.indexOf("async function ensureNogoCovers"));
    const covers = H.slice(H.indexOf("async function ensureNogoCovers"),
                           H.indexOf("async function ensureNogoCovers") + 3000);
    const ends = (src) => /return nogo\.ready && bboxContains\(nogo\.bbox, b\);/.test(src);
    check("19f. the SURVEY path and the plan path answer the same question the same way - "
          + "both end on whether the model covers THIS box, not on whether a model exists",
          ends(area) && ends(covers) && /await refreshNogo\(/.test(area)
          && /await refreshNogo\(/.test(covers),
          "ensureNogoArea ends on the coverage test: " + ends(area)
          + "; ensureNogoCovers: " + ends(covers)
          + ". Two readers of one model that disagree about what 'covered' means is how the "
          + "survey path and the plan path came to give different answers about the same sea");
  }

  // ⚠ AND ONE HALF OF THE FIX WAS RECORDED AS UNCOVERED RATHER THAN CLAIMED. ensureNogoArea
  // and ensureNogoCovers now end `return nogo.ready && bboxContains(nogo.bbox, b)`, and with
  // the queue above in place no fixture could reach a state where those two disagree: after
  // refreshNogo the model either covered the asked box or the extract failed and `ready` was
  // false. Measured, not assumed - reverting the `&& bboxContains` alone left every check
  // here green, and reverting the QUEUE alone turns the answer from true into false, which
  // is what shows the two halves do different jobs: the queue makes the answer true for the
  // right reason, and the bboxContains makes it honest if anything ever returns early again.
  // It cost one comparison and was the difference between "cannot happen" and "must not
  // happen". SINCE 2026-10-03 SOMETHING DOES RETURN EARLY - refreshNogo's refusal of a box the
  // server would refuse (26 below), which keeps a READY model of other water - and 26 is the
  // fixture that reaches it: the `&& bboxContains` is now the half that answers.

  // 26-26b. A BOX THE SERVER WILL REFUSE IS NOT ASKED FOR (2026-10-03). The server answers a box over
  // ENC_MAX_SPAN_DEG on a side with a 400, and the no-band branch above took that answer as "no chart":
  // `nogo.ready = false`, so a Go-To to a point 170 km off threw away the model of the water she was IN and
  // planned the leg straight, unchecked. A route that runs past the box is refused now and the page reads the
  // chart over it (tests/chart_box.js), so a wider read is asked for routinely - and one that cannot be had must
  // leave the model alone. Driven: a model of her water, then a plan reaching 2.1 degrees north of it (1.6 when the
  // limit was 1.5; 2.0 since 2026-10-14).
  {
    setNogo({ ready: false, busy: false, frame: null, ko: null, band: null,
              note: "nogo not loaded", enf: {}, features: null, bbox: null, center: null });
    sea.enc = { features: [{}], band: "enc_5" };
    let fetches = 0;
    FETCH = async () => { fetches++; return { band: "enc_5" }; };
    await refreshNogo(null, { W: -70.90, S: 43.00, E: -70.50, N: 43.20 });
    const had = { ready: nogo.ready, features: nogo.features, bbox: nogo.bbox, ko: nogo.ko, frame: nogo.frame };
    const f0 = fetches;
    banners = [];
    const answer = await ensureNogoCovers([{ lat: 43.07, lon: -70.70 }, { lat: 45.20, lon: -70.70 }], 300);
    check("26. a plan whose box would be wider than the server extracts is NOT fetched: the model of the water "
          + "already read stays - ready, its features, its box, its keep-outs - the plan is told its water is "
          + "not covered (false), and the banner names the extract it would take",
          answer === false && fetches === f0 && had.ready === true && nogo.ready === true
          && nogo.features === had.features && nogo.bbox === had.bbox && nogo.ko === had.ko && nogo.frame === had.frame
          && banners.some((t) => /^Chart NOT read over that water: it would take an extract of 0\.40° × 2\.2\d°, and the console reads at most 2\.0° on a side\. The model of the water already read is kept\.$/.test(t)),
          "answered " + answer + ", " + (fetches - f0) + " fetch(es), ready " + nogo.ready + "; banners "
          + JSON.stringify(banners));
  }
  {
    const said = await drive(() => ({ error: "the requested area spans 2.40 x 0.40 degrees; the console extracts at most 2.0 degrees on a side (about 222 km) - set home nearer, or transit in legs" }));
    check("26b. an extract the server REFUSED is named by the server's own words, not as 'no coverage / offline'",
          nogo.ready === false && /^the requested area spans 2\.40 x 0\.40 degrees/.test(nogo.note) && !/offline/.test(said.last),
          "note: " + JSON.stringify(nogo.note) + "; final paint: " + JSON.stringify(said.last));
  }
  // 26c. THE READ SAYS WHAT IT IS (2026-10-03). The reading of the chart along a refused route ran 53 s on the live check
  // under "Extracting ENC nogo boundaries for the operating area…" - its own banner, raised a moment before, gone. A
  // caller's `opts.say` is the banner while the extract runs; without one, the stock words, as ever.
  {
    setNogo({ ready: false, busy: false, frame: null, ko: null, band: null,
              note: "nogo not loaded", enf: {}, features: null, bbox: null, center: null });
    sea.enc = { features: [{}], band: "enc_5" };
    FETCH = async () => ({ band: "enc_5" });
    await refreshNogo(null, { W: -70.90, S: 43.00, E: -70.50, N: 43.20 });
    banners = [];
    const SAY = "Go-To: the route ran past the water the chart was read over - reading the chart along it (1 of 3)…";
    await ensureNogoCovers([{ lat: 43.07, lon: -70.70 }, { lat: 43.30, lon: -70.70 }], 300, { say: SAY });
    const own = banners.slice();
    banners = [];
    await ensureNogoCovers([{ lat: 43.07, lon: -70.70 }, { lat: 43.40, lon: -70.70 }], 300);
    const stock = banners.slice();
    check("26c. a caller's own words are the banner while its extract runs, and without them the stock words",
          own.indexOf(SAY) >= 0 && !own.some((t) => /operating area/.test(t))
          && stock.indexOf("Extracting ENC nogo boundaries for the operating area…") >= 0,
          "with say: " + JSON.stringify(own) + "; without: " + JSON.stringify(stock));
  }

  // 27-27d. A `keep` READ THAT FAILS LEAVES THE MODEL AS IT WAS (2026-10-03, found by the review). planInsideChart asks
  // its reads with `keep`: they are reads asked only to plan a route FURTHER, and an offline NOAA used to turn one into
  // `nogo.ready = false` - the guard stood down over the plan she was running, the automatic re-extract (which needs a
  // model) never came, and the next command went out degraded and straight. Driven through the real refreshNogo and
  // ensureNogoCovers: a model of her water, then a read reaching north that fails each of three ways - and, as the
  // control, the same failure WITHOUT `keep`, which still says "no model" as the operating area's own read always has.
  {
    const base = async () => {
      setNogo({ ready: false, busy: false, frame: null, ko: null, band: null,
                note: "nogo not loaded", enf: {}, features: null, bbox: null, center: null });
      sea.enc = { features: [{}], band: "enc_5" };
      FETCH = async () => ({ band: "enc_5" });
      await refreshNogo(null, { W: -70.90, S: 43.00, E: -70.50, N: 43.20 });
      return { ready: nogo.ready, features: nogo.features, bbox: nogo.bbox, ko: nogo.ko, frame: nogo.frame, enc: sea.enc };
    };
    const same = (had) => nogo.ready === true && had.ready === true && nogo.features === had.features
      && nogo.bbox === had.bbox && nogo.ko === had.ko && nogo.frame === had.frame && sea.enc === had.enc && nogo.busy === false;
    const far = [{ lat: 43.07, lon: -70.70 }, { lat: 43.30, lon: -70.70 }];
    const ways = [
      ["no band (offline)", async () => { sea.enc = { features: [], band: undefined }; return { band: null, note: "ENC offline (no cache for this area)" }; },
       /^ENC offline \(no cache for this area\)$/],
      ["a throw", async () => { throw new Error("connection reset"); }, /^chart read failed: Error: connection reset$/],
      // (an extract missing a layer is no longer a failure here - 27e, A1)
    ];
    const got = [];
    for (const [name, fetch, failedRe] of ways) {
      const had = await base();
      banners = [];
      FETCH = fetch;
      const ask = { keep: true };
      const answer = await ensureNogoCovers(far, 300, ask);
      got.push({ name, answer, kept: same(had), failed: ask.failed, ok: answer === false && same(had) && failedRe.test(ask.failed || "")
                 && banners.some((t) => t === "Chart NOT read over that water: " + ask.failed + ". The model of the water already read is kept.") });
    }
    check("27. a `keep` read that FAILS - no band (offline) or a throw - leaves the model "
          + "of the water already read exactly as it was (ready, features, box, keep-outs, frame, sea.enc), answers false, "
          + "says why in `failed`, and says the model was kept",
          got.every((g) => g.ok),
          JSON.stringify(got.map((g) => ({ way: g.name, answer: g.answer, kept: g.kept, failed: g.failed }))));
    const had = await base();
    FETCH = async () => ({ band: null, note: "ENC offline (no cache for this area)" });
    const plain = await ensureNogoCovers(far, 300);
    check("27b. ... and WITHOUT `keep` the same failure still drops the model, as the operating area's own read always has",
          plain === false && had.ready === true && nogo.ready === false,
          "answered " + plain + ", ready " + nogo.ready);
    // 27e. A PARTIAL `keep` READ IS USED, NOT THROWN AWAY (2026-10-18, A1 - Andy, at the Canaveral lock: "goto path
    // planning is driving over land"). The Go-To's read there brought the land, the gates, the piers and the depths and
    // missed 29 other layers; it was discarded whole and the model kept had none of that land. Now it is taken, with the
    // EARLIER read's features of each class that did not arrive kept in (keepEarlierClasses), none twice.
    {
      const OLD_LAND = { cls: "Land_Area", oid: 2, role: "land" }, OLD_DEPTH = { cls: "Depth_Area", oid: 1, role: "depth_area" };
      const NEW_LAND = { cls: "Land_Area", oid: 3, role: "land" }, NEW_DUP = { cls: "Depth_Area", oid: 1, role: "depth_area" };
      setNogo({ ready: false, busy: false, frame: null, ko: null, band: null,
                note: "nogo not loaded", enf: {}, features: null, bbox: null, center: null });
      sea.enc = { features: [OLD_LAND, OLD_DEPTH], band: "enc_5" };
      FETCH = async () => ({ band: "enc_5" });
      await refreshNogo(null, { W: -70.90, S: 43.00, E: -70.50, N: 43.20 });
      banners = [];
      FETCH = async () => { sea.enc = { features: [NEW_LAND], band: "enc_5", partial: ["Depth_Area"] };
                            return { band: "enc_5", partial: ["Depth_Area"], features: [NEW_LAND] }; };
      const ask = { keep: true };
      await ensureNogoCovers(far, 300, ask);
      const f = nogo.features || [];
      const used = { failed: ask.failed || null, ready: nogo.ready, newLand: f.includes(NEW_LAND), oldDepth: f.includes(OLD_DEPTH),
                     oldLand: f.includes(OLD_LAND), said: banners.some((t) => /The earlier read's 1 feature\(s\) of those layers are kept\./.test(t)),
                     kept: banners.some((t) => /The model of the water already read is kept/.test(t)) };
      // ... and the merge alone: a class that arrived is not doubled, one that did not is kept once
      const enc = { features: [NEW_LAND, NEW_DUP] }, n = keepEarlierClasses(enc, { features: [OLD_LAND, OLD_DEPTH] }, ["Depth_Area"]);
      check("27e. a `keep` read that arrived WITHOUT A LAYER is USED: the new land is in the model, the earlier read's depth "
            + "area (the class that did not arrive) is kept in, the earlier land (a class that did arrive) is not, it is no "
            + "failure, and the banner says what was kept; the merge keeps a missing class's features once, by class and id",
            used.failed === null && used.ready === true && used.newLand && used.oldDepth && !used.oldLand && used.said && !used.kept
            && n === 0 && enc.features.length === 2,
            JSON.stringify({ used, merged: n }));
    }
    // 27f. A READ THAT FAILED IS NOT A SEA WITH NO CHART (2026-10-18, A3): the operating area's own read answering no band
    // because NOAA failed (`unread_failed`, or a throw) sets nogo.failed - the planners refuse on it (unread_water 1d) - and
    // says it is read again; one answering no band because no chart covers the water routes direct, as before; a read
    // that lands clears it. And the wiring: onState asks a failed read again every NOGO_RETRY_MS, and the Upload refuses.
    {
      const run = async (fetch) => {
        setNogo({ ready: false, busy: false, frame: null, ko: null, band: null, note: "nogo not loaded", enf: {}, features: null,
                  bbox: null, center: null, failed: null });
        banners = []; FETCH = fetch;
        await refreshNogo(null, { W: -80.75, S: 28.25, E: -80.50, N: 28.50 });
        return { failed: nogo.failed && nogo.failed.why, ready: nogo.ready, said: banners.slice(-1)[0] || "" };
      };
      const svc = await run(async () => { sea.enc = { features: [], band: null };
        return { band: null, note: "ENC enc_coastal/158: Could not find service", unread_failed: [[-80.75, 28.25, -80.5, 28.5]] }; });
      const threw = await run(async () => { throw new Error("connection reset"); });
      const none = await run(async () => { sea.enc = { features: [], band: null };
        return { band: null, note: "no ENC coverage here", unread: [[-80.75, 28.25, -80.5, 28.5]] }; });
      const after = await (async () => { const f = await run(async () => { sea.enc = { features: [], band: null };
        return { band: null, note: "x", unread_failed: [[0, 0, 1, 1]] }; });
        FETCH = async () => { sea.enc = { features: [{}], band: "enc_5" }; return { band: "enc_5" }; };
        await refreshNogo(null, { W: -80.75, S: 28.25, E: -80.50, N: 28.50 });
        return { before: f.failed, after: nogo.failed, ready: nogo.ready }; })();
      const onState = grab("onState");
      const retried = /else if\(!nogo\.busy && nogo\.failed && Date\.now\(\) - nogo\.failed\.at > NOGO_RETRY_MS\)\{\s*nogo\.failed\.at = Date\.now\(\);\s*refreshNogo\(/.test(onState);
      const upload = /if\(!nogo\.ready\)\{[\s\S]{0,400}const chartFailed = chartFailedRefusal\(\);\s*if\(chartFailed\)\{ showBanner\("Upload refused: "/.test(H);
      check("27f. a read that FAILED (NOAA's error, or a throw) sets nogo.failed and says the chart could NOT be read and is "
            + "read again every 30 s - never 'route DIRECT'; no chart at any scale routes direct as before; a read that lands "
            + "clears it; onState asks a failed read again every NOGO_RETRY_MS, and the Upload refuses one",
            svc.failed === "ENC enc_coastal/158: Could not find service" && !svc.ready && /could NOT be read/.test(svc.said)
            && /reading it again every 30 s while she has a position fix \(with none, press NOGO to read it now\)\.$/.test(svc.said) && !/DIRECT/.test(svc.said)
            && /^chart read failed: Error: connection reset$/.test(threw.failed || "") && /reading it\s+again every 30 s while she has a position fix \(with none, press NOGO to read it now\)\.$/.test(threw.said)
            && none.failed === null && /route DIRECT/.test(none.said)
            && after.before === "x" && after.after === null && after.ready === true && NOGO_RETRY_MS === 30000 && retried && upload,
            JSON.stringify({ svc, threw, none, after, retried, upload }));
      // 27g. THE EARLIER MODEL REBUILT (a tide tick, an enforce toggle) does not END the retry (the 2026-10-18 review): `ready`
      //      comes back true from the standing zones - they are the earlier read's, valid for their own water - the row says
      //      beside them that the chart over her could NOT be read, and the retry clause is keyed on `failed` alone (its
      //      `!nogo.ready` is what killed it)
      await run(async () => { sea.enc = { features: [], band: null }; return { band: null, note: "x", unread_failed: [[0, 0, 1, 1]] }; });
      nogo.features = [{}]; rebuildNogo();
      const rebuilt = { ready: nogo.ready, note: nogo.note, failed: nogo.failed && nogo.failed.why };
      check("27g. the EARLIER model rebuilt after a failed read: ready again (its zones are its own water's), the row saying beside "
            + "them that the chart over her could NOT be read and is read again every 30 s, `failed` standing - and the retry "
            + "clause reads `failed` alone, not `!ready`",
            rebuilt.ready === true && /could NOT be read \(x\)/.test(rebuilt.note) && /reading it again every 30 s while she has a position fix$/.test(rebuilt.note)
            && rebuilt.failed === "x" && retried && !/!nogo\.ready && !nogo\.busy && nogo\.failed/.test(onState),
            JSON.stringify(rebuilt));
      // 35h. A READ GIVEN UP KEEPS THE MODEL AND ITS CENTER (refreshNogo, 35) - so onState's 3 km branch, first, asked it
      //      again EVERY FRAME while she was past 0.6 R of that center (the 2026-11-16 review, finding 2). Its two branches
      //      run here, frame by frame, as the page has them: a failed read waits out NOGO_RETRY_MS, then is asked once.
      const nb = onState.slice(onState.indexOf("if(!nogoInit)"), onState.indexOf("if(supervising())"));
      const frames = (failedAt, n) => { let calls = 0;
        const w = { ready: true, busy: false, center: { lat: 0, lon: 0 }, failed: failedAt == null ? null : { at: failedAt, why: "x" } };
        const f = new Function("nogo", "asv", "distTo", "NOGO_RADIUS_M", "NOGO_RETRY_MS", "refreshNogo", "let nogoInit = true;\n" + nb);
        // (each read asked is given up at once, as a dead console's is: the model and center kept, `failed` stamped now)
        for (let i = 0; i < n; i++) f(w, { lat: 0.1, lon: 0.1 }, () => 9000, 5000, NOGO_RETRY_MS,
                                      () => { calls++; w.failed = { at: Date.now(), why: "x" }; });
        return calls; };
      const fr = { waiting: frames(Date.now() - 1000, 10), due: frames(Date.now() - NOGO_RETRY_MS - 1000, 10), clear: frames(null, 1),
                   cut: nb.length };
      check("35h. a read given up waits out NOGO_RETRY_MS before it is asked again - the 3 km branch does not ask it every frame; "
            + "once due it is asked once (the retry stamps its time), and a model with no failure is re-read past 0.6 R as before",
            fr.cut > 0 && fr.cut < 2000 && fr.waiting === 0 && fr.due === 1 && fr.clear === 1, JSON.stringify(fr));
      // 27h. A CLIPPED PIECE IS ITS OWN OBJECT to keepEarlierClasses (the 2026-10-18 review): a coarse-band feature the server cut
      //      across tiles is several pieces of one oid, each with its `clip`; the piece that arrived must not remove its siblings
      const pieces = (() => {
        const encP = { features: [{ cls: "Land_Area", oid: 1, clip: [0, 0, 1, 1] }] };
        const n = keepEarlierClasses(encP, { features: [{ cls: "Land_Area", oid: 1, clip: [0, 0, 1, 1] }, { cls: "Land_Area", oid: 1, clip: [1, 0, 2, 1] },
                                                        { cls: "Land_Area", oid: 2 }] }, ["Land_Area"]);
        return { n, kept: encP.features.map((f) => f.oid + (f.clip ? ":" + f.clip.join("") : "")) };
      })();
      check("27h. a clipped piece is its own object: the piece that arrived keeps its sibling piece (same oid, another clip) and the "
            + "earlier read's other objects; itself not twice",
            pieces.n === 2 && pieces.kept.join() === "1:0011,1:1021,2", JSON.stringify(pieces));
      // 27i. A BAND WHOSE COVERAGE COULD NOT BE READ (2026-10-19): the server reads the tile with what it knows, names the band
      //      and NOAA's fault, and makes that band's water unread_failed; the page's banner says so beside the model it built
      const covSay = "read without the coastal chart's coverage (NOAA's chart service answered 'Could not find service' - a stopped or "
                   + "restarting service on its server; each query is tried again, up to 12 times): what it would cover is unread";
      const covFail = await run(async () => {
        sea.enc = { features: [{}], band: "enc_harbour", coverageFailed: ["enc_coastal"], note: covSay };
        return { band: "enc_harbour", features: [{}], coverage_failed: ["enc_coastal"], note: covSay, unread_failed: [[-80.6, 28.25, -80.5, 28.5]] }; });
      check("27i. a band whose COVERAGE could not be read: the model is built from the bands that answered (ready, not failed), "
            + "and the banner says COVERAGE NOT READ with the server's words - the band, NOAA's fault, that its water is unread",
            covFail.ready === true && covFail.failed === null && /COVERAGE NOT READ: read without the coastal chart's coverage/.test(covFail.said)
            && /Could not find service/.test(covFail.said) && /what it would cover is unread/.test(covFail.said),
            JSON.stringify(covFail));
    }
  }

  // 28-28b. A WIDER EXTRACT OF THE SAME CHART KEEPS ITS CHART READS (2026-10-03, found by the review). Every read lies in
  // the extract it was taken over, and one that CONTAINS it at the same band holds the same features over every read's
  // water. Dropping them was a regression once planInsideChart began widening the extract along a refused route: a float
  // found earlier left the model the replan and the guard read. Another area, or another band, still drops them.
  {
    const read = { key: "k1", bb: { W: -70.72, S: 43.06, E: -70.71, N: 43.07 }, z: 18, ms: 5, got: 4, tiles: 4, seq: 1,
                   lines: [], areas: [], detached: [] };
    const withRead = async (encBand) => {
      setNogo({ ready: false, busy: false, frame: null, ko: null, band: null,
                note: "nogo not loaded", enf: {}, features: null, bbox: null, center: null });
      sea.enc = { features: [{}], band: "enc_5" };
      FETCH = async () => ({ band: "enc_5" });
      await refreshNogo(null, { W: -70.90, S: 43.00, E: -70.50, N: 43.20 });
      chartReads = [read]; inkRefused = []; refoldInk();
      sea.enc = { features: [{}], band: encBand };
      FETCH = async () => ({ band: encBand });
    };
    await withRead("enc_5");
    await refreshNogo(null, { W: -70.95, S: 42.95, E: -70.45, N: 43.40 });     // contains the first, same band
    const kept = { n: chartReads.length, key: chartInk.key };
    await withRead("enc_5");
    await refreshNogo(null, { W: -71.40, S: 43.30, E: -71.00, N: 43.60 });     // other water
    const other = chartReads.length;
    await withRead("enc_4");
    await refreshNogo(null, { W: -70.95, S: 42.95, E: -70.45, N: 43.40 });     // contains it, another band
    const band = chartReads.length;
    check("28. a WIDER extract of the same chart (it contains the last one, at the same band) keeps every chart read and "
          + "merges them back into the model",
          kept.n === 1 && kept.key === "k1", JSON.stringify(kept));
    check("28b. ... while one over OTHER water, or at ANOTHER band, drops them all, as every new extract used to",
          other === 0 && band === 0, "other water: " + other + " read(s) kept; another band: " + band);
  }

  summary();
})();
