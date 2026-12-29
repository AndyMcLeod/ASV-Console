// tests/plan_save.js - the page saves the plan against the revision it holds, one save at a time,
// and SAYS SO when a save is not kept (review #10, 2026-09-14).
//
// saveMission() posted the plan 400 ms after an edit and never read the answer. Two pages that had
// loaded the same plan - two tabs, or a window left open overnight - each autosaved over the other's
// edits without a word, and a refused or failed save was invisible. The console now refuses an edit
// made to an older revision (tests/mission_store.py 12-13); this is the page half. DRIVEN: the page's
// own saveMission, flushMission and loadMission, with fetch stubbed so an answer can be held open
// while the next save comes due.
//
//   node tests/plan_save.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// PROVEN BY MUTATION - 8 mutations against a sidecar (ASV_HTML), 8 killed, each by the check written for it:
//   the revision not sent -> 1, 2          the answer's revision not adopted -> 1, 2, 4
//   saves not one at a time -> 2           a conflict handled like any failure -> 3
//   a conflict does not stop saving -> 3   other failures silent -> 4
//   loadMission does not take the revision -> 5    the debounce removed -> 6
// The first run scored two of those SURVIVED: the mutated save waited for an answer the fixture
// never gave, and Node exited 0 with nothing printed. Every wait is bounded now, and a suite that
// stops before its summary line reports FAIL 0.
//
// REVIEW #11 (7-11): a page that has not loaded the plan saves nothing and retries the load; RESET, CLR PLAN
// and dropping a held survey ask even in the simulator. PROVEN BY MUTATION - 9 more sidecar mutations, 9 killed:
//   saves go before the plan has loaded -> 7      a failed load taken as a plan -> 8, 8b
//   no retry after a failed load -> 8, 8b         the banner left up after the plan loads -> 8b
//   an empty plan taken as a failed load -> 5, 8c RESET answered by the simulator again -> 9
//   CLR PLAN with no question -> 10               CLR PLAN answered by the simulator -> 10
//   dropping a held survey answered by the simulator -> 11
//
// THE WAYPOINT RADII (14-14c, 2026-11-30): the vessel's own until the operator types one. PROVEN BY MUTATION - 12 sidecar mutations
// of the page side, run with tests/min_depth_floor.js (19o) after a clean control, 12 killed (9 here, by the check
// written for it): loadMission drops the flags -> 14; loadMission shows no field -> 14; an emptied field reads the old
// 2/1 -> 14b; a typed number never flagged -> 14b; not held to its bounds -> 14b; Approach m not sent live -> 14b; a
// field not refreshed to what the plan holds -> 14b; the vessel's approach read from her arrival -> 14b; Reset flags
// the radii as typed -> 14c.
// And the review of 2026-11-30 (14d, 14e; 14b widened): an untyped radius is THIS tab's vessel's once she is held,
// a 0 typed is held to the field's minimum, and the no-flag lists carry every shipped hull's numbers. PROVEN BY MUTATION - on a
// scratch copy of the tree, each killed: the page's no-flag lists without them -> 14e; an untyped radius answered
// late putting the old hull's back -> 14d; a no-flag view read as typed whatever its value -> 14, 14d; a 0 typed
// the vessel's own again -> 14b; the console's lists without them -> 14e (and mission_store 21g); Approach m not
// reading the Ease note -> 14b (and path_card 12b).
//
// NOTE: this suite evaluates page code SLOPPY - a direct eval, so the page's function declarations bind into this
// file. The page itself is <script type="module">, which runs STRICT: an assignment to an undeclared name passes
// here and throws in the page. tests/page_strict.js parses the page and its modules as strict modules; that runtime
// difference is not checked anywhere.
//
// THE AREA'S HOLES (5c, 9; 2026-12-11/12, step 6 of the outstanding list) - PROVEN BY MUTATION (mutate_step6.py: a
// sidecar copy, one change at a time): the page's 5 mutants of the holes in the plan, each killed - saved without them,
// not loaded, Reset keeping them, a hole of two corners kept (5c's ring of two, made to catch it), and Reset's post
// leaving them out (9 asks the post itself, made to catch it: the console reads a plan without them as none).

// --- crash guard: a throw outside a check() must still REPORT ------------------------
function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);
// ⚠ AND A HANG MUST REPORT TOO. A save left waiting on an answer the fixture never gives empties the
// event loop, and Node then exits with code 0 and prints nothing - which a mutation runner reading
// stdout scores as SURVIVED. Two mutations did exactly that on the first run of this suite.
let __finished = false;
process.on("beforeExit", () => {
  if (__finished) return;
  console.log("  FAIL 0. the suite stopped before finishing - something waited on an answer it was never given");
  console.log("\n1 CHECK(S) FAILED (stopped before finishing)");
  process.exitCode = 1;
});

const fs = require("fs");
const path = require("path");

// ASV_HTML points this at a SIDECAR copy for a mutation run - every read of the page goes through it.
const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");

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
function grab(name) {
  let start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  if (H.slice(start - 6, start) === "async ") start -= 6;
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
// (with what a save that is not kept stands on, 2026-12-25: its declarations and the four functions that say it. The
//  timed retry is handed to __retry, the suite's own, so that no check waits five seconds on a real clock.)
const DECL = ["^let missionRev = [^;]*;", "^let missionLoaded = [^;]*;", "^const MISSION_LOAD_RETRY_MS = [^;]*;",
              "^const MISSION_SAVE_RETRY_MS = [^;]*;", "^let missionSaveFault = [^;]*;"]
  .map((re) => {
    const m = H.match(new RegExp(re, "m"));
    if (!m) throw new Error("test setup: declaration " + re + " not found (renamed?)");
    return m[0];
  }).join("\n") + "\n" + ["planSaveSay", "planSaveBarSay", "planSaveCheck", "missionConflictOurs"].map(grab).join("\n");
const grabFlush = () => { const f = grab("flushMission"), g = f.replace("setTimeout(flushMission, MISSION_SAVE_RETRY_MS)", "__retry(flushMission, MISSION_SAVE_RETRY_MS)");
                          if (g === f) throw new Error("test setup: flushMission's timed retry not found (renamed?)"); return g; };
// The vessel's own waypoint radii and the two fields that show them (2026-11-30): loadMission and resetMission call
// them - and loadMission takes a plan view's radius through radiusLoaded, the console's no-flag defaults beside it (the
// review of 2026-11-30). Lifted when the page has them, so this suite still runs against a build from before them.
const RADII = [...(H.match(/^const RADIUS_DEFAULTS = [^;]*;/m) || []),
               ...["hullRadiusM", "radiusLoaded", "radiiShown"].filter((n) => H.includes("function " + n + "(")).map(grab)]
  .join("\n");

console.log("Saving the plan - against a revision, one at a time, and said when it is not kept:");

(async () => {
  // ---- the page's world, as the save path reads it --------------------------------------- //
  let mission = { waypoints: [{ lat: 44.9, lon: -67.0 }], lines: [] };
  let boundary = [], boundaryHoles = [], boundaryClosed = false, saveTimer = null;
  let surveyBounded = false;          // the Survey tab's switch (2026-10-16): saved and loaded with the plan - 5b
  const banners = [];
  const showBanner = (t) => banners.push(t);
  const calls = [];
  let fetchFails = false;
  // Every POST is HELD until the check answers it, so a save can be kept in flight on purpose.
  const fetch = (url, opts) => new Promise((resolve, reject) => {
    if (fetchFails) { reject(new Error("net::ERR_CONNECTION_REFUSED")); return; }
    calls.push({ url, body: opts && opts.body ? JSON.parse(opts.body) : null, resolve });
  });
  const answer = (i, status, json) => calls[i].resolve({
    ok: status >= 200 && status < 300, status, json: () => Promise.resolve(json) });
  const settle = () => new Promise((r) => setTimeout(r, 0));
  // A save promise, or 100 ms - whichever is first: a mutated save that never finishes must fail the
  // check that is waiting on it, not stall the suite.
  const within = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 100))]);
  // loadMission's own world, stubbed only so it runs to its end rather than into its catch-all.
  // normalizeSurveys is the REAL one (2026-10-02): loadMission judges the plan's surveys with it, and check 12 is
  // about exactly that judgment - a stub here would pass whatever the page did with them.
  const { normalizeSurveys } = require("../static/js/surveys.js");
  const { noWakeKnOf, NO_WAKE_DEFAULT_KN } = require("../static/js/speedzones.js");   // its No-wake speed and resetMission's (2026-11-20): the REAL ones
  const { harborKnOf, harborMOf } = require("../static/js/speedzones.js");   // its harbor speed and radius (2026-12-13): the REAL ones
  const { RESERVE, reservePctOf } = require("../static/js/fuel.js");         // its RTH reserve (2026-12-28): the REAL ones
  const { windLimitOf, seaLimitOf } = require("../static/js/passagewx.js");  // a passage's weather limits (2026-12-28): the REAL ones
  let reserveSet = null; const reserveShown = () => {};                      // the field and its note: tests/rth_reserve.js
  const pels = {}, $ = (sel) => pels[sel] || (pels[sel] = { value: 0, style: {} }), V = {}, nogo = {};
  const SPEED_ROLES = eval((H.match(/^const SPEED_ROLES = (\[[^\]]*\]);/m) || [])[1]);     // the page's own three
  const retries = [], __retry = (fn, ms) => { retries.push({ fn, ms }); return 1000 + retries.length; };
  const clockHMS = (ms) => "12:00:00", alertCardTidy = () => { tidies++; }, recordAction = (k, t) => history.push([k, t]);
  let tidies = 0; const history = [];
  // loadMission shows the radii as a vessel arriving does - never over the field being typed in (radiiShown(true)), so
  // it asks which has the focus: none here, but in 14g.
  const document = { activeElement: null };
  // (updateSpeedNote shows the plan's speeds on their fields - tests/speed_knots.js; here, what they were when a load asked it: 5b3)
  const speedsShown = [];
  const updateSpeedNote = () => { speedsShown.push(SPEED_ROLES.map((r) => (mission.speeds || {})[r]).join("/")); };
  const bufferFloor = (b) => b, updateLeadNote = () => {};
  // (the pattern's readout, which writes the Survey card's Kind row: what the kind was when a load wrote it - 5b2)
  const readouts = [];
  const updateEaseNote = () => {}, updatePatReadout = () => { readouts.push(surveyBounded); }, render = () => {};
  // loadMission asks floorFollows after its Min depth (2026-11-09): the REAL one, which with no chart here (nogo has no
  // features) rebuilds nothing - tests/min_depth_floor.js 18 is its subject.
  // eslint-disable-next-line no-eval
  const page = eval("(function(){ " + DECL + "\n" + grab("saveMission") + "\n" + grabFlush() + "\n"
    + grab("floorFollows") + "\n" + RADII + "\n" + grab("holesOf") + "\n" + grab("loadMission") + "\n"
    + "return { saveMission, flushMission, loadMission, get: () => ({ missionRev, missionSaving, "
    + "missionSaveAgain, missionConflict, missionLoaded, surveyBounded }), setRev: (v) => { missionRev = v; }, "
    + "setLoaded: (v) => { missionLoaded = v; } }; })()");

  // 1. The revision goes out with the save, and the answer's revision is the next one. (Checks 1-6 are
  // made on a page that HAS loaded its plan - 7 and 8 are the one that has not.)
  page.setLoaded(true);
  page.setRev(7);
  const f1 = page.flushMission();
  await settle();
  const sent7 = calls.length === 1 ? calls[0].body.rev : "(no save)";
  answer(0, 200, { ok: true, rev: 8 });
  await within(f1);
  const f2 = page.flushMission();
  await settle();
  const sent8 = calls.length === 2 ? calls[1].body.rev : "(no save)";
  answer(1, 200, { ok: true, rev: 9 });
  await within(f2);
  check("1. a save carries the revision this page holds, and the revision the console answers is the next one sent",
        () => sent7 === 7 && sent8 === 8 && page.get().missionRev === 9 && banners.length === 0,
        () => "sent " + sent7 + " then " + sent8 + "; holds " + page.get().missionRev);

  // 2. One save at a time: the next one waits for the answer, then goes with ITS revision.
  const n0 = calls.length;
  const fa = page.flushMission();
  await settle();
  const fb = page.flushMission();                 // due while the first is still in flight
  await settle();
  const whileBusy = calls.length - n0;
  answer(n0, 200, { ok: true, rev: 10 });
  await within(fa);
  await settle();
  const queued = calls.length - n0 === 2 ? calls[n0 + 1].body.rev : "(not sent)";
  answer(n0 + 1, 200, { ok: true, rev: 11 });
  await within(fb);
  await settle();
  check("2. one save at a time: a save due while one is in flight waits for its answer, then goes with the new revision",
        () => whileBusy === 1 && queued === 10 && page.get().missionRev === 11,
        () => "in flight together: " + whileBusy + "; the waiting save went with rev " + queued);

  // 3. An edit made to an older revision: said plainly, and the page stops saving.
  const n1 = calls.length;
  const fc = page.flushMission();
  await settle();
  answer(n1, 409, { error: "the plan was changed from somewhere else after this page loaded it", rev: 14 });
  await settle(); await settle();
  // (the page asks the console whose plan it holds: another window's here - 15c is the page's own)
  const asked409 = calls.length - n1 === 2 && calls[n1 + 1].url === "/api/mission" && calls[n1 + 1].body === null;
  if (asked409) answer(n1 + 1, 200, { waypoints: [], lines: [], rev: 14, save_id: "another-3" });
  await within(fc);
  const stopped = page.flushMission();
  await settle();
  await within(stopped);
  const after409 = calls.length - n1 - (asked409 ? 1 : 0);
  check("3. a save REFUSED as stale is said plainly - edits here are not being kept, reload - and the page stops saving",
        () => page.get().missionConflict === true && after409 === 1
              && /PLAN NOT SAVED/.test(banners.join(" ")) && /NOT being kept/.test(banners.join(" "))
              && /reload/.test(banners.join(" ")),
        () => "saves after the refusal: " + (after409 - 1) + "; banner: " + (banners[banners.length - 1] || "none"));

  // 4. Any other failure is said too, and the next edit tries again. A fresh page: the one above
  // has stopped saving, which is what check 3 wants of it.
  const page2 = eval("(function(){ " + DECL + "\n" + grab("saveMission") + "\n" + grabFlush() + "\n"
    + "return { flushMission, get: () => ({ missionRev, missionConflict }), setRev: (v) => { missionRev = v; }, "
    + "setLoaded: (v) => { missionLoaded = v; } }; })()");
  page2.setLoaded(true);
  page2.setRev(20);
  banners.length = 0;
  const n2 = calls.length;
  const fd = page2.flushMission();
  await settle();
  answer(n2, 503, { error: "the plan could not be saved: disk full" });
  await within(fd);
  const said503 = banners.join(" ");
  fetchFails = true;
  await within(page2.flushMission());
  fetchFails = false;
  const saidNet = banners.join(" ");
  const fe = page2.flushMission();
  await settle();
  const retried = calls.length - n2;
  answer(calls.length - 1, 200, { ok: true, rev: 21 });
  await within(fe);
  check("4. a save that fails any other way - the console's error, or no answer at all - is said too, and the next edit tries again",
        () => /PLAN NOT SAVED — the plan could not be saved: disk full/.test(said503)
              && /the console did not answer/.test(saidNet)
              && page2.get().missionConflict === false && retried === 2 && page2.get().missionRev === 21,
        () => "banners: " + banners.map((b) => b.slice(0, 50)).join(" | ") + "; saves sent " + retried);

  // 5. The revision comes in with the plan - and a console that keeps none leaves the page sending none.
  const load = async (plan) => {
    const f = page.loadMission();
    await settle();
    calls[calls.length - 1].resolve({ ok: true, status: 200, json: () => Promise.resolve(plan) });
    await within(f);
    return page.get().missionRev;
  };
  const withRev = await load({ waypoints: [], lines: [], rev: 33 });
  const withoutRev = await load({ waypoints: [], lines: [] });
  check("5. loading the plan takes its revision - and a plan from a console that keeps none leaves the page sending none",
        () => withRev === 33 && withoutRev === null,
        () => "after rev 33: " + withRev + "; after a plan with no rev: " + withoutRev);

  // 5b. THE SURVEY TAB'S SWITCH RIDES THE PLAN (2026-10-16, Andy: a bounded survey "should have a draw mode or an input
  // mode for pre-drawn surveys. Otherwise, allow the unbounded survey pattern 3 point draw"): the save carries
  // `survey_bounded` as the page holds it, a load takes it as saved - and a plan saved BEFORE the switch (none) loads
  // Bounded exactly when its area was closed, which is when an area applied then.
  const AREA = [{ lat: 43, lon: -70.7 }, { lat: 43, lon: -70.69 }, { lat: 43.005, lon: -70.69 }];
  const sent5b = calls[0] && calls[0].body ? calls[0].body.survey_bounded : "(no save)";
  const rd5 = [];                     // (5b2: the kind as each load's readout found it)
  const boundedOf = async (plan) => { const n = readouts.length; await load(plan); rd5.push(readouts.slice(n)); return page.get().surveyBounded; };
  const b5 = {
    savedTrue: await boundedOf({ waypoints: [], lines: [], survey_bounded: true }),
    savedFalseWithArea: await boundedOf({ waypoints: [], lines: [], survey_bounded: false, boundary: AREA, boundary_closed: true }),
    oldClosed: await boundedOf({ waypoints: [], lines: [], boundary: AREA, boundary_closed: true }),
    oldOpen: await boundedOf({ waypoints: [], lines: [], boundary: AREA, boundary_closed: false }),
    oldNone: await boundedOf({ waypoints: [], lines: [] }),
  };
  check("5b. the Survey tab's switch is SAVED with the plan (survey_bounded) and LOADED as saved - Pattern kept even with an "
        + "area closed; a plan from before the switch loads Bounded only when its area was closed",
        () => sent5b === false && b5.savedTrue === true && b5.savedFalseWithArea === false && b5.oldClosed === true
              && b5.oldOpen === false && b5.oldNone === false,
        () => JSON.stringify({ sent5b, b5 }));

  // 5b2. ... AND THE CARD IS WRITTEN FOR THE KIND THE LOAD SET (the review of the Kind row, 2026-12-26). The Kind row -
  // Bounded or Pattern lit, the Area row shown or hidden - is written from the pattern's readout, and a load presses
  // nothing: without the readout at its end, or with it written before the kind is taken from the plan, a plan saved
  // Bounded stood with Pattern lit and its Area row hidden until some press. Each of 5b's five loads writes it, and
  // the last time it does the kind is the plan's.
  const last5 = rd5.map((r) => (r.length ? r[r.length - 1] : "not written"));
  check("5b2. ... and every load writes the pattern's readout AFTER the kind is taken from the plan, so the Survey card's "
        + "Kind row is written for the plan just loaded with nothing pressed",
        () => JSON.stringify(last5) === JSON.stringify([true, false, true, false, false]),
        () => "the kind at each load's last readout: " + JSON.stringify(last5) + ", written " + rd5.map((r) => r.length).join("/")
            + " times (5b's loads: saved Bounded, saved Pattern with an area, old and closed, old and open, old with none)");

  // 5b3. ... AND ITS SPEEDS ARE SHOWN, ONCE THE PLAN HAS ONE FOR EVERY ROLE (2026-12-27): the survey speed has a field on
  // two cards, and updateSpeedNote is what writes them all. Asked before the plan's speeds are taken, or before a plan
  // older than the three speeds has been given them, the fields would open showing another plan's, or none.
  const shownBy = async (plan) => { const n = speedsShown.length; await load(plan); return speedsShown.slice(n).pop() || "not shown"; };
  const sp5 = [await shownBy({ waypoints: [], lines: [], speeds: { transit: "6", turn: "4", survey: "7" }, speed: "9" }),
               await shownBy({ waypoints: [], lines: [], speeds: { turn: "3" }, speed: "5" }),
               await shownBy({ waypoints: [], lines: [] })];
  check("5b3. a plan's load shows its speeds on their fields: the three it was saved with; an old plan's one speed for each "
        + "role it has none for; and the survey speed's name for a plan with none at all",
        () => sp5.join(" ") === "6/4/7 5/3/5 survey/survey/survey", () => "transit/turn/survey as shown: " + sp5.join(" "));

  // 5b4. ... AND A PASSAGE'S WEATHER LIMITS (2026-12-28, the forecast along a passage): a load takes the plan's Wind limit
  // and Sea limit as the plan holds them and shows them on their two fields, blank for off. A plan saved before them,
  // or one holding what no plan can, has both OFF: no limit is ever made up.
  const limitsOf = async (plan) => { await load(plan); const shown = (id) => (pels[id] ? pels[id].value : "not written");      // (a field never written is said by name)
    return [mission.wind_limit_kn, mission.sea_limit_m, shown("#ps_wind_lim"), shown("#ps_sea_lim")]; };
  const lim5 = [await limitsOf({ waypoints: [], lines: [], wind_limit_kn: 20, sea_limit_m: 1.5 }),
                await limitsOf({ waypoints: [], lines: [], wind_limit_kn: 20.5, sea_limit_m: null }),
                await limitsOf({ waypoints: [], lines: [] }),
                await limitsOf({ waypoints: [], lines: [], wind_limit_kn: 400, sea_limit_m: "high" })];
  check("5b4. a plan's load takes a passage's weather limits and shows them on their fields: both as saved; a half knot "
        + "rounded up and a limit that is off shown blank; and both OFF for a plan saved before them or holding what no "
        + "plan can",
        () => JSON.stringify(lim5) === JSON.stringify([[20, 1.5, 20, 1.5], [21, null, 21, ""], [null, null, "", ""], [null, null, "", ""]]),
        () => JSON.stringify(lim5));

  // 5c. THE AREA'S HOLES RIDE THE PLAN (2026-12-11, step 6 of the outstanding list; the operator's call, "Cut lines at
  // holes"): the save carries `boundary_holes` as the page holds them; a load takes them for a closed area - none for an
  // open one, from a plan saved before them, or a ring that is not three or more positions
  const HOLES5c = [[{ lat: 43.002, lon: -70.698 }, { lat: 43.002, lon: -70.696 }, { lat: 43.003, lon: -70.696 }]];
  boundary = AREA.slice(); boundaryClosed = true; boundaryHoles = HOLES5c;
  // (a fresh page: the first one stopped saving at check 3, as that check wants)
  const page5c = eval("(function(){ " + DECL + "\n" + grab("saveMission") + "\n" + grabFlush() + "\n"
    + "return { flushMission, setLoaded: (v) => { missionLoaded = v; }, setRev: (v) => { missionRev = v; } }; })()");
  page5c.setLoaded(true);
  page5c.setRev(39);
  const n5c = calls.length;
  const f5c = page5c.flushMission();
  await settle();
  const sent5c = calls[n5c] && calls[n5c].body ? calls[n5c].body.boundary_holes : "(no save)";
  if (calls[n5c]) answer(n5c, 200, { ok: true, rev: 40 });
  await within(f5c);
  const holesAfter = async (plan) => { await load(plan); return JSON.stringify(boundaryHoles); };
  const h5c = {
    closed: await holesAfter({ waypoints: [], lines: [], boundary: AREA, boundary_closed: true, boundary_holes: HOLES5c }),
    open: await holesAfter({ waypoints: [], lines: [], boundary: AREA, boundary_closed: false, boundary_holes: HOLES5c }),
    old: await holesAfter({ waypoints: [], lines: [], boundary: AREA, boundary_closed: true }),
    bad: await holesAfter({ waypoints: [], lines: [], boundary: AREA, boundary_closed: true,
                            boundary_holes: [[{ lat: 1, lon: 2 }], "x", [{ lat: 1, lon: 1 }, { lat: 1, lon: 2 }, { lat: 2, lon: "q" }],
                                              [{ lat: 1, lon: 1 }, { lat: 1, lon: 2 }]] }),     // (one corner, not a ring, not a position, two corners)
  };
  check("5c. THE AREA'S HOLES RIDE THE PLAN: the save carries boundary_holes as the page holds them, and a load takes them "
        + "for a closed area - none for an open one, none from a plan saved before them, and no ring that is not three or "
        + "more positions",
        () => JSON.stringify(sent5c) === JSON.stringify(HOLES5c) && h5c.closed === JSON.stringify(HOLES5c)
              && h5c.open === "[]" && h5c.old === "[]" && h5c.bad === "[]",
        () => JSON.stringify({ sent5c, h5c }));

  // 6. The debounce is kept: a burst of edits is ONE save, 400 ms after the last.
  const n3 = calls.length;
  const page3 = eval("(function(){ " + DECL + "\n" + grab("saveMission") + "\n" + grabFlush() + "\n"
    + "return { saveMission, setLoaded: (v) => { missionLoaded = v; } }; })()");
  page3.setLoaded(true);
  page3.saveMission(); page3.saveMission(); page3.saveMission();
  await new Promise((r) => setTimeout(r, 250));
  const early = calls.length - n3;
  await new Promise((r) => setTimeout(r, 300));
  const late = calls.length - n3;
  if (late) answer(calls.length - 1, 200, { ok: true, rev: 1 });
  check("6. a burst of edits is still ONE save, sent after the pause - the revision did not cost the debounce",
        () => early === 0 && late === 1, () => "at 250 ms " + early + " sent; at 550 ms " + late);

  // ── 7-8c. NEVER A PLAN THIS PAGE DID NOT LOAD (review #11) ───────────────────────────────────
  // A page whose load failed - the console still starting, the plan file locked for a moment - carried on
  // with an EMPTY plan, and its first edit saved that over the real one.
  const page4 = eval("(function(){ " + DECL + "\n" + grab("saveMission") + "\n" + grabFlush() + "\n"
    + "return { flushMission }; })()");
  banners.length = 0;
  const n4 = calls.length;
  await within(page4.flushMission());
  check("7. a page that has NOT loaded the plan saves nothing - it never writes its empty plan over the real one - and says so",
        () => calls.length === n4 && /PLAN NOT SAVED — this page has not loaded the plan/.test(banners.join(" ")),
        () => "saves sent " + (calls.length - n4) + "; banner: " + (banners[0] || "none"));

  const timers = [];
  const els = { "#encbanner": { textContent: "", style: { display: "none" } } };
  const loadingPage = () => eval("(function(){ const setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };"
    + " const clearTimeout = () => {}; const $ = (sel) => els[sel] || { value: 0, style: {} };"
    + " const showBanner = (t) => { banners.push(t); els['#encbanner'].textContent = t; els['#encbanner'].style.display = 'block'; };\n"
    + DECL + "\n" + grab("saveMission") + "\n" + grabFlush() + "\n" + grab("floorFollows") + "\n" + RADII + "\n"
    + grab("holesOf") + "\n" + grab("loadMission") + "\n"
    + "return { loadMission, flushMission, get: () => ({ missionLoaded, missionRev }) }; })()");
  const page5 = loadingPage();
  const tryLoad = async (p, reply) => {        // reply: [status, body] or "no answer"
    banners.length = 0;
    const t0 = timers.length;
    if (reply === "no answer") fetchFails = true;
    const f = p.loadMission();
    await settle();
    fetchFails = false;
    if (reply !== "no answer") calls[calls.length - 1].resolve({ ok: reply[0] >= 200 && reply[0] < 300, status: reply[0],
                                                               json: () => Promise.resolve(reply[1]) });
    await within(f);
    return { loaded: p.get().missionLoaded, said: banners.join(" "), retry: timers.slice(t0).map((t) => t.ms) };
  };
  const locked = await tryLoad(page5, [503, { error: "mission.json could not be read (locked)" }]);
  const silent = await tryLoad(page5, "no answer");
  const notPlan = await tryLoad(page5, [200, { hello: "not a plan" }]);
  check("8. a load that fails - an error, no answer, or an answer that is not a plan - leaves the page NOT loaded, says "
        + "why, and tries again in 3 s",
        () => [locked, silent, notPlan].every((o) => !o.loaded && /PLAN NOT LOADED/.test(o.said) && o.retry.join() === "3000")
              && /could not be read \(locked\)/.test(locked.said) && /did not answer/.test(silent.said)
              && /was not a plan/.test(notPlan.said),
        () => [locked, silent, notPlan].map((o) => "loaded=" + o.loaded + " retry=" + o.retry + " '" + o.said.slice(17, 60) + "'").join(" | "));
  const nBefore = calls.length;
  // no retry scheduled (a mutation) must fail 8b, not crash it
  const lastTimer = timers[timers.length - 1];
  const retryDone = lastTimer ? lastTimer.fn() : Promise.resolve();
  await settle();
  if (calls.length > nBefore) calls[calls.length - 1].resolve({ ok: true, status: 200,
    json: () => Promise.resolve({ waypoints: [{ lat: 44.9, lon: -67.0 }, { lat: 44.91, lon: -67.0 }], lines: [], rev: 5 }) });
  await within(retryDone);
  const bannerAfter = els["#encbanner"].style.display;
  const fs5 = page5.flushMission();
  await settle();
  const sentRev = calls.length > nBefore + 1 ? calls[calls.length - 1].body.rev : "(no save)";
  if (calls.length > nBefore + 1) calls[calls.length - 1].resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true, rev: 6 }) });
  await within(fs5);
  check("8b. ... and the retry that succeeds loads the plan, takes the banner down, and saves go again - with its revision",
        () => page5.get().missionLoaded === true && bannerAfter === "none" && sentRev === 5,
        () => "loaded=" + page5.get().missionLoaded + " banner " + bannerAfter + " save sent rev " + sentRev);
  const page6 = loadingPage();
  const empty = await tryLoad(page6, [200, { waypoints: [], lines: [], rev: 0 }]);
  check("8c. ... while an EMPTY plan is a plan - no file yet is not a failed load, and nothing is said",
        () => empty.loaded === true && empty.said === "" && empty.retry.length === 0,
        () => "loaded=" + empty.loaded + " said '" + empty.said + "' retries " + empty.retry.length);

  // ── 9-11. WHAT DESTROYS WORK ASKS FIRST, IN THE SIMULATOR TOO (review #11) ─────────────────
  // guiConfirm answers yes by itself in the simulator unless asked with {always: true} - so RESET wiped the
  // saved plan and the trail on one click, CLR PLAN had no question at all, and dropping a held survey's
  // remainder was not asked about either. Each is driven with the answer NO, then YES.
  const asked = [];
  let answerYes = false;
  const guiConfirm = (title, msg, opts) => { asked.push({ title, msg, opts: opts || {} }); return Promise.resolve(answerYes); };
  const posted = [], commanded = [], replaced = [], listSaves = [];
  // (the areas imported from a file - THE AREAS FROM A FILE, 2026-11-27 - go with the plan: forgotten, and that written)
  const resetPage = eval("(function(){ let mission = { waypoints: [{ lat: 1, lon: 2 }], lines: [] }, boundary = [], "
    + "boundaryHoles = [[{ lat: 1, lon: 2 }, { lat: 1, lon: 3 }, { lat: 2, lon: 3 }]], boundaryClosed = false, surveyBounded = false, saveTimer = null; const clearTrack = () => {}, flashNote = () => {}, clearTimeout = () => {};"
    + " let areaList = { key: 'blocks.geojson#1', rows: [], order: [] }, areaPick = 'A1', areaPostChain = Promise.resolve();"
    + " const saveAreaList = () => { listSaves.push(areaList); };"
    + " const fetch = (u, o) => { posted.push(JSON.parse(o.body)); return Promise.resolve({ ok: true }); };"
    + " const cmd = (p) => { commanded.push(p); return Promise.resolve({ ok: true }); };"
    + " const location = { pathname: '/', replace: (u) => replaced.push(u) };\n"
    + RADII + "\n" + grab("resetMission") + "\nreturn { resetMission, plan: () => mission, holes: () => boundaryHoles }; })()");
  answerYes = false;
  await within(resetPage.resetMission());
  const resetNo = { q: asked[asked.length - 1], posted: posted.length, commanded: commanded.length, replaced: replaced.length,
                    kept: resetPage.plan().waypoints.length, lists: listSaves.length, holes: resetPage.holes().length };
  answerYes = true;
  await within(resetPage.resetMission());
  check("9. RESET asks even in the simulator ({always: true}); a NO keeps the plan and sends nothing, a YES clears the plan "
        + "and the survey area list (and the area's holes: 2026-12-11, none in the plan it posts), power-cycles the boat and reloads",
        () => resetNo.q && resetNo.q.title === "Reset the mission" && resetNo.q.opts.always === true
              && resetNo.holes === 1 && resetPage.holes().length === 0
              && resetNo.posted === 0 && resetNo.commanded === 0 && resetNo.replaced === 0 && resetNo.kept === 1 && resetNo.lists === 0
              && posted.length === 1 && posted[0].waypoints.length === 0 && commanded.join() === "/api/cmd/reset"
              && Array.isArray(posted[0].boundary_holes) && posted[0].boundary_holes.length === 0     // (the plan it posts has none)
              && replaced.length === 1 && listSaves.length === 1 && listSaves[0] === null,
        () => "no: " + JSON.stringify(resetNo) + "; yes: posted " + posted.length + " commanded " + commanded + " reloaded " + replaced.length
            + " area list saved " + JSON.stringify(listSaves));

  const saves = [];
  const clearPage = eval("(function(){ let mission = { waypoints: [{ lat: 1, lon: 2, sv: 'S1' }, { lat: 1, lon: 3, sv: 'S1' }], "
    + "lines: [{ a: { lat: 1, lon: 2 }, b: { lat: 1, lon: 3 }, sv: 'S1' }], surveys: [{ id: 'S1', no: 1 }] }, "
    + "runRoute = [1], planIntent = {}, runUnsafe = [];"
    + " const resetPattern = () => {}, render = () => {}, saveMission = () => saves.push(1);\n"
    // ⚠ clearPlan counts DRAWN lines now rather than the segments the keep-outs left,
    // so it asks lineCount(). This fixture has one drawn line per segment, so the number it
    // confirms is unchanged - what moved is WHICH QUESTION it asks.
    + " const lineCount = () => mission.lines.length;\n"
    // The REAL giveUpRoute: clearPlan drops the drawn route through it now, and it records
    // WHAT THIS PAGE DID so the Intent card can name the act instead of blaming another
    // console. A stub would hold this green while the recording was broken.
    + "let routeGone = null;\n" + grab("giveUpRoute") + "\n"
    // a cleared plan takes the pending hold with it (sequenced surveys 3b) - the hold's Continue is tests/survey_table.js
    + "const setPendingHold = () => {}, setPendingNext = () => {};\n"
    // what the Survey card would lose with it (cardLoses: tests/boundary_file.js 10-10d) - nothing, until 10b says so
    + "let cardLose = ''; const cardLoses = (o) => (o && o.pattern && !o.carried ? cardLose : 'asked wrongly');\n"
    + grab("clearPlan") + "\nreturn { clearPlan, plan: () => mission, gone: () => routeGone, lose: (t) => { cardLose = t; },"
    + " empty: () => { mission = { waypoints: [], lines: [] }; } }; })()");
  const q0 = asked.length;
  answerYes = false;
  await within(clearPage.clearPlan());
  const clearNo = { q: asked[q0], kept: clearPage.plan().waypoints.length, saves: saves.length };
  answerYes = true;
  await within(clearPage.clearPlan());
  // ... and its SURVEYS go with their lines (2026-10-02): a cleared plan listing a survey with nothing in it would carry
  // that survey's number into the next plan, whose first pattern would then be S2.
  const clearYes = { cleared: clearPage.plan().waypoints.length === 0 && clearPage.plan().lines.length === 0
                              && Array.isArray(clearPage.plan().surveys) && clearPage.plan().surveys.length === 0,
                     saves: saves.length };
  clearPage.empty();
  const q1 = asked.length;
  await within(clearPage.clearPlan());
  check("10. CLR PLAN asks even in the simulator, naming what it deletes; a NO keeps the plan unsaved, a YES clears and saves - "
        + "and an EMPTY plan is cleared without a question",
        () => clearNo.q && clearNo.q.title === "Clear the plan" && clearNo.q.opts.always === true && clearNo.kept === 2
              && clearNo.saves === 0 && clearYes.cleared && clearYes.saves === 1 && asked.length === q1 && saves.length === 2,
        () => "no: " + JSON.stringify(clearNo) + "; yes: " + JSON.stringify(clearYes) + "; empty asked " + (asked.length - q1));

  // 10b. ... and what goes from the Survey card with it (the review of 2026-12-25)
  const plainMsg = clearNo.q && clearNo.q.msg;
  clearPage.empty(); clearPage.lose("the pattern's Punch Out");
  const q1b = asked.length, s1b = saves.length;
  answerYes = false;
  await within(clearPage.clearPlan());
  const loseQ = asked[q1b], loseNoSaves = saves.length - s1b;
  answerYes = true;
  await within(clearPage.clearPlan());
  clearPage.lose("");
  check("10b. ... and it names what goes from the Survey card with the plan - a punch, an edit, a pattern being drawn - "
        + "and asks for that alone over an empty plan, where it had asked nothing; with nothing there the words are as "
        + "they were",
        () => loseQ && loseQ.title === "Clear the plan" && loseQ.opts.always === true
              && / On the Survey card, the pattern's Punch Out is discarded too\.$/.test(loseQ.msg) && loseNoSaves === 0
              && asked.length === q1b + 2 && saves.length === s1b + 1
              && /mission\.json\.bak1\.$/.test(plainMsg || ""),
        () => JSON.stringify([loseQ, loseNoSaves, asked.length - q1b, saves.length - s1b, plainMsg]));

  const dropPage = eval("(function(){ let guardHeld = { route: [1, 2, 3], idx: 1 }; const guardLevel = 'hold', clearance = {};"
    + " const guardHeldOffer = () => guardHeld, flashNote = () => {}, renderGuardBar = () => {};\n"
    + grab("dropHeldSurvey") + "\nreturn { dropHeldSurvey, held: () => guardHeld }; })()");
  const q2 = asked.length;
  answerYes = false;
  await within(dropPage.dropHeldSurvey());
  const dropNo = { q: asked[q2], kept: dropPage.held() !== null };
  answerYes = true;
  await within(dropPage.dropHeldSurvey());
  check("11. dropping a held survey's remainder asks even in the simulator; a NO keeps it, a YES forgets it",
        () => dropNo.q && dropNo.q.title === "Leave the boat holding" && dropNo.q.opts.always === true && dropNo.kept
              && dropPage.held() === null,
        () => "no: asked " + (dropNo.q && dropNo.q.title) + " always=" + (dropNo.q && dropNo.q.opts.always) + " kept=" + dropNo.kept
              + "; yes: held=" + JSON.stringify(dropPage.held()));

  // ── 12. THE SURVEYS COME IN WITH THE PLAN, AND ARE JUDGED (sequenced surveys, phase 1, 2026-10-02) ─────────────
  // loadMission rebuilds `mission` from an explicit whitelist, so `surveys` has to be named in it or it is dropped -
  // and written back as none by the next save, the `speeds` defect. Then the plan is judged: a plan from before
  // surveys were kept is ONE survey, S1; a sound one keeps its surveys and their numbers; a broken one is folded into
  // one survey and SAID. Driven through the page's own loadMission and the real normalizeSurveys.
  {
    const W = (n, sv) => ({ lat: 44.9 + n * 1e-4, lon: -67.0, ...(sv ? { sv } : {}) });
    const Ln = (i, j, sv) => ({ a: W(i), b: W(j), ...(sv ? { sv } : {}) });
    const loadPlan = async (plan) => { banners.length = 0; await load(JSON.parse(JSON.stringify(plan))); return mission; };
    const old = await loadPlan({ waypoints: [W(0), W(1), W(2), W(3)], lines: [Ln(0, 1), Ln(2, 3)], rev: 40 });
    const oldOk = old.surveys.length === 1 && old.surveys[0].id === "S1" && old.surveys[0].no === 1
                  && old.lines.every((L) => L.sv === "S1") && old.waypoints.every((p) => p.sv === "S1") && !banners.length;
    const two = await loadPlan({
      waypoints: [W(0, "S7"), W(1, "S7"), W(2, "S7"), W(3, "S7"), W(4, "S2"), W(5, "S2"), W(6)],
      lines: [Ln(0, 1, "S7"), Ln(2, 3, "S7"), Ln(4, 5, "S2")],
      surveys: [{ id: "S7", no: 7, name: "North basin" }, { id: "S2", no: 2, name: "" }], rev: 41 });
    const twoOk = two.surveys.map((s) => s.id + "#" + s.no + ":" + s.name).join(",") === "S7#7:North basin,S2#2:"
                  && two.waypoints[6].sv === undefined && two.lines[2].sv === "S2" && !banners.length;
    const bad = await loadPlan({
      waypoints: [W(0, "S1"), W(1, "S1"), W(2, "S2"), W(3, "S2"), W(4, "S1"), W(5, "S1")],
      lines: [Ln(0, 1, "S1"), Ln(2, 3, "S2"), Ln(4, 5, "S1")],
      surveys: [{ id: "S1", no: 1 }, { id: "S2", no: 2 }], rev: 42 });
    const badOk = bad.surveys.length === 1 && bad.surveys[0].id === "S1"
                  && bad.lines.every((L) => L.sv === "S1") && bad.waypoints.every((p) => p.sv === "S1")
                  && banners.some((b) => /PLAN LOADED AS ONE SURVEY/.test(b) && /survey S1's lines are not together/.test(b));
    check("12. the plan's SURVEYS come in through loadMission's whitelist and are judged: a plan from before them loads as "
          + "ONE survey, S1, everything tagged; a sound one keeps its surveys, numbers and names in run order, a free "
          + "waypoint free; a broken grouping is folded into one survey and SAID",
          () => oldOk && twoOk && badOk,
          () => "old: " + JSON.stringify(old.surveys) + " | two: " + two.surveys.map((s) => s.id + "#" + s.no).join(",")
                + " free=" + JSON.stringify(two.waypoints[6].sv) + " | broken: " + JSON.stringify(bad.surveys)
                + " banner: " + (banners[0] || "none").slice(0, 90));
  }

  // ── 13. THE STRUCK COVERAGE COMES IN WITH THE PLAN (2026-11-05, the re-fly offer's first defect) ──────────
  // fea88fb banked strikes on the plan (bankStrike -> mission.strikes, server round-trip proven by
  // tests/mission_store.py 18) but left `strikes` OUT of loadMission's whitelist rebuild - so a reloaded page
  // forgot the bank and its first save wiped it server-side: the `speeds` defect, found by the re-fly census.
  // Driven through the page's own loadMission, then the next save is read for what it posts back.
  {
    const SK = { id: "k13", t: 1700000000000, n: 2, m: 55, lines: [2, 3], by: ["AIS: X (30 x 8 m, moored)"],
                 wps: [{ lat: 44.9001, lon: -67.0 }, { lat: 44.9002, lon: -67.0 }] };
    // a fresh page world: `page` stopped saving at check 3's conflict, which is its own proven behavior
    const page7 = loadingPage();
    await tryLoad(page7, [200, { waypoints: [], lines: [], rev: 50, strikes: [SK] }]);
    const kept = Array.isArray(mission.strikes) && mission.strikes.length === 1
                 && mission.strikes[0].id === "k13" && mission.strikes[0].wps.length === 2;
    const nf = calls.length;
    const ff = page7.flushMission();
    await settle();
    const body = calls.length > nf ? calls[nf].body : null;
    const postedBack = !!(body && Array.isArray(body.strikes) && body.strikes.length === 1
                          && body.strikes[0].id === "k13");
    if (calls.length > nf) answer(nf, 200, { ok: true, rev: 51 });
    await within(ff);
    await tryLoad(page7, [200, { waypoints: [], lines: [], rev: 52 }]);
    const emptied = Array.isArray(mission.strikes) && mission.strikes.length === 0
                    && page7.get().missionRev === 52;
    check("13. the STRUCK COVERAGE comes in through loadMission's whitelist - the bank survives the reload - and the "
          + "next save posts it back whole; a plan carrying none loads an empty bank, not an undefined one",
          () => kept && postedBack && emptied,
          () => "kept=" + kept + " postedBack=" + postedBack + " (body.strikes "
                + JSON.stringify(body && body.strikes) + ") emptied=" + emptied);
  }

  // ── 14-14c. THE WAYPOINT RADII ARE THE VESSEL'S UNTIL THE OPERATOR TYPES ONE (2026-11-30) ───────────────────
  // Andy: Arrival m and Approach m 2 m on the small-class boat and BEN, 4 m on the DriX. The console resolves the plan's
  // radii (asv_console.py _radii_of; tests/mission_store.py 21-21f), so the page must carry the flags that say which were
  // typed through loadMission's whitelist - left out, the next save sends none and the console guesses from the number -
  // show both fields, take a typed number as the operator's and an emptied field as the vessel's, and Reset to hers.
  {
    els["#c_arrival"] = { value: "" }; els["#c_approach"] = { value: "" };
    const page8 = loadingPage();
    await tryLoad(page8, [200, { waypoints: [], lines: [], rev: 60, arrival_radius_m: 5, arrival_radius_set: true,
                                 approach_radius_m: 4, approach_radius_set: false }]);
    const got = [mission.arrival_radius_m, mission.arrival_radius_set, mission.approach_radius_m, mission.approach_radius_set];
    const shown = [els["#c_arrival"].value, els["#c_approach"].value];
    const nf = calls.length;
    const ff = page8.flushMission();
    await settle();
    const body = calls.length > nf ? calls[nf].body : null;
    if (calls.length > nf) answer(nf, 200, { ok: true, rev: 61 });
    await within(ff);
    // a plan view with no flags (from a console before them) loads both as the vessel's - false, never undefined
    await tryLoad(page8, [200, { waypoints: [], lines: [], rev: 62, arrival_radius_m: 2, approach_radius_m: 1 }]);
    const noFlags = [mission.arrival_radius_set, mission.approach_radius_set];
    delete els["#c_arrival"]; delete els["#c_approach"];
    check("14. the waypoint radii come in through loadMission's whitelist WITH THEIR FLAGS - a typed 5 m arrival and the "
          + "vessel's 4 m approach - both fields show them, and the next save posts them back flags and all; a plan with "
          + "no flags loads both as the vessel's (false), never undefined",
          () => JSON.stringify(got) === "[5,true,4,false]" && shown[0] === 5 && shown[1] === 4
                && !!body && body.arrival_radius_m === 5 && body.arrival_radius_set === true
                && body.approach_radius_m === 4 && body.approach_radius_set === false
                && noFlags[0] === false && noFlags[1] === false,
          () => "loaded " + JSON.stringify(got) + "; shown " + JSON.stringify(shown) + "; posted " + JSON.stringify(body
                && [body.arrival_radius_m, body.arrival_radius_set, body.approach_radius_m, body.approach_radius_set])
                + "; no flags " + JSON.stringify(noFlags));
  }
  {
    // The two fields' own handlers, run as the page runs them: lifted whole, over a vessel whose radii are 3 m arrival
    // and 4 m approach - two numbers, so a field that took the other's default would show.
    const HM = H.match(/^\$\("#c_arrival"\)\.onchange = .*\n\$\("#c_approach"\)\.onchange = [\s\S]*?\n\};/m);
    const fe = { "#c_arrival": { value: "" }, "#c_approach": { value: "" } };
    const saves = [], cmds = [], eases = [];
    // eslint-disable-next-line no-eval
    const F = HM && H.includes("function radiusTyped(") ? eval("(function(){ let mission = { arrival_radius_m: 3, "
      + "arrival_radius_set: false, approach_radius_m: 4, approach_radius_set: false };"
      + " const V = { VESSEL: { maneuvering: { arrival_radius_m: 3, approach_m: 4 } } };"
      + " const $ = (s) => fe[s]; const saveMission = () => { saves.push(JSON.stringify(mission)); };"
      + " const cmd = (p, b) => { cmds.push([p, b && b.m]); };"
      // the Ease note, read again at the radius the plan now holds (path_card.js 12b; the review of 2026-11-30)
      + " const updateEaseNote = () => { eases.push(mission.approach_radius_m); };\n"
      + RADII + "\n" + grab("radiusTyped") + "\n" + HM[0] + "\nreturn { plan: () => mission }; })()") : null;
    const step = (sel, text) => {
      fe[sel].value = text; fe[sel].onchange();
      const m = F.plan();
      return [m.arrival_radius_m, m.arrival_radius_set, m.approach_radius_m, m.approach_radius_set, fe[sel].value];
    };
    const seen = F ? {
      arrival7: step("#c_arrival", "7"), approachTiny: step("#c_approach", "0.2"), arrival80: step("#c_arrival", "80"),
      approachEmpty: step("#c_approach", ""), arrivalWord: step("#c_arrival", "abc"), approach3: step("#c_approach", "3"),
      // (the review of 2026-11-30: a 0 or a negative is a number, held to the minimum - not the vessel's own - and
      //  Arrival m's minimum is its own 1 m)
      approachZero: step("#c_approach", "0"), arrivalLow: step("#c_arrival", "0.4"), arrivalNeg: step("#c_arrival", "-3"),
    } : null;
    const want = { arrival7: [7, true, 4, false, 7], approachTiny: [7, true, 0.5, true, 0.5],
                   arrival80: [50, true, 0.5, true, 50], approachEmpty: [50, true, 4, false, 4],
                   arrivalWord: [3, false, 4, false, 3], approach3: [3, false, 3, true, 3],
                   approachZero: [3, false, 0.5, true, 0.5], arrivalLow: [1, true, 0.5, true, 1],
                   arrivalNeg: [1, true, 0.5, true, 1] };
    check("14b. a number TYPED in Arrival m or Approach m is the operator's - held to the field's bounds (1-50 m, 0.5-50 m), "
          + "a 0 or a negative to the minimum, and shown as held - and an EMPTIED field, or one that is not a number, is "
          + "the vessel's own again; each is saved, and Approach m is sent live as the plan holds it - and the Ease note "
          + "read again at it, the spacing the eased rung is offered at",
          () => !!seen && JSON.stringify(seen) === JSON.stringify(want) && saves.length === 9
                && JSON.stringify(cmds) === JSON.stringify([["/api/cmd/approach", 0.5], ["/api/cmd/approach", 4],
                                                            ["/api/cmd/approach", 3], ["/api/cmd/approach", 0.5]])
                && JSON.stringify(eases) === JSON.stringify([0.5, 4, 3, 0.5]),
          () => (seen ? JSON.stringify(seen) : "the handlers or radiusTyped not found") + "; saves " + saves.length
                + "; sent " + JSON.stringify(cmds) + "; Ease note read at " + JSON.stringify(eases));
  }
  {
    // Reset, over a vessel whose radii are 4 m: the plan it writes holds hers, flagged as hers.
    V.VESSEL = { maneuvering: { arrival_radius_m: 4, approach_m: 4 } };
    answerYes = true;
    const n14 = posted.length;
    await within(resetPage.resetMission());
    delete V.VESSEL;
    const p14 = posted.length > n14 ? posted[posted.length - 1] : null;
    check("14c. RESET writes the vessel's own radii, flagged as hers (false) - not 2 m and 1 m whatever the vessel",
          () => !!p14 && p14.arrival_radius_m === 4 && p14.arrival_radius_set === false
                && p14.approach_radius_m === 4 && p14.approach_radius_set === false,
          () => JSON.stringify(p14 && [p14.arrival_radius_m, p14.arrival_radius_set, p14.approach_radius_m,
                                        p14.approach_radius_set]));
  }
  {
    // 14d. A PLAN VIEW'S RADIUS AS THIS TAB HOLDS IT (radiusLoaded, the review of 2026-11-30). One the console resolved
    // as the vessel's is THIS TAB'S vessel's once she is held: a view read under the small-class boat (2/2, flagged as
    // hers) that lands after this tab followed a switch to a DriX (4/4) must not put 2 m back. One typed stays as typed.
    // A view from a console BEFORE the flags is taken as sent - that console flies the number - typed or not by the
    // console's own no-flag rule, so a typed 7 survives the next save and the restart into a console that keeps flags.
    // With no vessel held yet, the console's own resolution.
    els["#c_arrival"] = { value: "" }; els["#c_approach"] = { value: "" };
    const held = () => [mission.arrival_radius_m, mission.arrival_radius_set, mission.approach_radius_m,
                        mission.approach_radius_set, els["#c_arrival"].value, els["#c_approach"].value];
    const page9 = loadingPage();
    V.VESSEL = { maneuvering: { arrival_radius_m: 4, approach_m: 4 } };                        // a DriX, held
    const seen = {};
    await tryLoad(page9, [200, { waypoints: [], lines: [], rev: 70, arrival_radius_m: 2, arrival_radius_set: false,
                                 approach_radius_m: 2, approach_radius_set: false }]);
    seen.late = held();
    await tryLoad(page9, [200, { waypoints: [], lines: [], rev: 71, arrival_radius_m: 7, arrival_radius_set: true,
                                 approach_radius_m: 2, approach_radius_set: false }]);
    seen.typed = held();
    await tryLoad(page9, [200, { waypoints: [], lines: [], rev: 72, arrival_radius_m: 7, approach_radius_m: 1 }]);
    seen.oldTyped = held();
    await tryLoad(page9, [200, { waypoints: [], lines: [], rev: 73, arrival_radius_m: 5, approach_radius_m: 4 }]);
    seen.oldDefaults = held();
    await tryLoad(page9, [200, { waypoints: [], lines: [], rev: 74, arrival_radius_m: 0, approach_radius_m: "3" }]);
    seen.oldJunk = held();
    delete V.VESSEL;                                                                         // none held yet
    await tryLoad(page9, [200, { waypoints: [], lines: [], rev: 75, arrival_radius_m: 2, arrival_radius_set: false,
                                 approach_radius_m: 2, approach_radius_set: false }]);
    seen.noVessel = held();
    delete els["#c_arrival"]; delete els["#c_approach"];
    const want = { late: [4, false, 4, false, 4, 4], typed: [7, true, 4, false, 7, 4], oldTyped: [7, true, 1, false, 7, 1],
                   oldDefaults: [5, false, 4, false, 5, 4], oldJunk: [4, false, 4, false, 4, 4],
                   noVessel: [2, false, 2, false, 2, 2] };
    check("14d. a radius the console answers as the vessel's is THIS TAB'S vessel's once she is held - a late answer "
          + "for the hull it left cannot put hers back - one typed stays; a view from a console before the flags is "
          + "taken as sent, typed or not by the console's own rule, and junk is the vessel's; with no vessel held, the "
          + "console's own",
          () => JSON.stringify(seen) === JSON.stringify(want),
          () => JSON.stringify(seen));
  }
  {
    // 14e. ONE NO-FLAG RULE AT BOTH ENDS: the page's RADIUS_DEFAULTS are the console's _RADII lists, number for number - a
    // number added at one end only would read as typed there and as the vessel's at the other.
    const PY = fs.readFileSync(process.env.ASV_APP || path.join(__dirname, "..", "asv_console.py"), "utf8");
    const nums = (s) => (s || "").split(",").map((x) => +x.trim()).filter((x) => x === x).sort((a, b) => a - b);
    const py = { arrival: nums((PY.match(/\("arrival_radius_m", "arrival_radius_set", \(([^)]*)\)\)/) || [])[1]),
                 approach: nums((PY.match(/\("approach_radius_m", "approach_radius_set", \(([^)]*)\)\)/) || [])[1]) };
    const pm = H.match(/^const RADIUS_DEFAULTS = \{arrival: \[([^\]]*)\], approach: \[([^\]]*)\]\};/m) || [];
    const pg = { arrival: nums(pm[1]), approach: nums(pm[2]) };
    check("14e. the page reads a plan with no flag by the console's own lists - arrival and approach, number for number",
          () => py.arrival.length > 0 && py.approach.length > 0 && JSON.stringify(py) === JSON.stringify(pg),
          () => "console " + JSON.stringify(py) + "; page " + JSON.stringify(pg));
  }
  {
    // 14f. A RADIUS KEYED IN AS THE NUMBER ALREADY SHOWN IS TYPED TOO (2026-11-30; Andy: "Fix the typed-field nit"). A
    // browser fires a field's change only when its text differs from the text at its last commit, so the vessel's own
    // 4 m keyed in as 4 committed nothing and stayed hers. The chart window's two fields, their own handlers and the
    // page's wiring (retypeCommits), driven with the events a browser sends - measured in Edge: a keystroke is a trusted
    // input; a changed text's change comes before the blur, and Enter's before any timer; the same text has none. A
    // field keyed and left, or entered, commits once; one only clicked into, or given a relayed input, commits nothing;
    // one whose text changed commits by the browser's change alone; Enter's commit is dropped when the text moved after
    // the key; and the controls window wires none of it here (its relay is ui_split_peers 10c). And (the review of
    // 2026-11-30) a key taken back (5, then Backspace) is not the number typed, nor is a field a script wrote since the
    // key - loadMission writes the plan's radius over a focused field - so neither commits; emptied and keyed again
    // does. The field's value is TEXT here, as an input's is: a plain property kept radiiShown's NUMBER, so the Enter
    // timer's text test failed for a reason no browser has, and a timer that ignored the note passed.
    const HM = H.match(/^\$\("#c_arrival"\)\.onchange = .*\n\$\("#c_approach"\)\.onchange = [\s\S]*?\n\};/m);
    const WIRE = H.match(/^if\(UIROLE !== "controls"\)\{\n  const rc = retypeCommits\([\s\S]*?\n\}\n/m);
    const has = !!(HM && WIRE && H.includes("function retypeCommits("));
    const mk = (id, value) => {
      const L = {};
      let text = String(value);
      const el = { id, get value() { return text; }, set value(v) { text = String(v); }, onchange: null, L,
        addEventListener: (t, fn) => { (L[t] = L[t] || []).push(fn); },
        // a dispatched event as the page's handlers see it: the onchange property first (set before the wiring), then
        // the listeners in the order added
        dispatchEvent: (ev) => { const e = { type: ev.type, isTrusted: !!ev.isTrusted, key: ev.key, inputType: ev.inputType,
                                             target: el };
          if (e.type === "change" && el.onchange) el.onchange(e);
          (L[e.type] || []).forEach((f) => f(e)); } };
      return el;
    };
    const world = (role) => {
      const els = { c_arrival: mk("c_arrival", "3"), c_approach: mk("c_approach", "4") };
      const saves = [], cmds = [], timers = [];
      // eslint-disable-next-line no-eval
      const F = has ? eval("(function(){ let mission = { arrival_radius_m: 3, arrival_radius_set: false, "
        + "approach_radius_m: 4, approach_radius_set: false };"
        + " const V = { VESSEL: { maneuvering: { arrival_radius_m: 3, approach_m: 4 } } };"
        + " const UIROLE = " + JSON.stringify(role) + ";"
        + " const $ = (s) => els[s.slice(1)]; const document = { activeElement: null, getElementById: (i) => els[i] || null };"
        + " const setTimeout = (fn) => { timers.push(fn); };"
        + " const saveMission = () => { saves.push(1); }; const cmd = (p, b) => { cmds.push(b && b.m); };"
        + " const updateEaseNote = () => {};\n"
        + RADII + "\n" + grab("radiusTyped") + "\n" + HM[0] + "\n" + grab("retypeCommits") + "\n" + WIRE[0]
        + "\nreturn { plan: () => mission }; })()") : null;
      return { els, saves, cmds, timers, F };
    };
    const W = world("main");
    // a keystroke that puts text in, one that takes it out, and a script's write (no event at all)
    const key = (id, text) => { W.els[id].value = text;
      W.els[id].dispatchEvent({ type: "input", isTrusted: true, inputType: "insertText" }); };
    const del = (id, text) => { W.els[id].value = text;
      W.els[id].dispatchEvent({ type: "input", isTrusted: true, inputType: "deleteContentBackward" }); };
    const script = (id, text) => { W.els[id].value = text; };
    // a relayed or scripted input - the page's relay sends a bare Event; this one even names an insertion - notes nothing
    const relayed = (id, text) => { W.els[id].value = text;
      W.els[id].dispatchEvent({ type: "input", isTrusted: false, inputType: "insertText" }); };
    const change = (id) => W.els[id].dispatchEvent({ type: "change", isTrusted: true });
    const leave = (id) => W.els[id].dispatchEvent({ type: "blur", isTrusted: true });
    const enter = (id) => W.els[id].dispatchEvent({ type: "keydown", isTrusted: true, key: "Enter" });
    const tick = () => W.timers.splice(0).forEach((f) => f());
    const snap = () => { const m = W.F.plan(); return [m.arrival_radius_set, m.approach_radius_set, W.saves.length, W.cmds.join()]; };
    const seen = {};
    if (has) {
      leave("c_approach"); seen.clickedAndLeft = snap();
      relayed("c_arrival", "3"); leave("c_arrival"); seen.relayed = snap();
      key("c_arrival", "35"); del("c_arrival", "3"); leave("c_arrival"); seen.takenBack = snap();
      key("c_arrival", "3"); script("c_arrival", "2"); leave("c_arrival"); seen.scriptWrite = snap(); script("c_arrival", "3");
      key("c_arrival", "1"); script("c_arrival", "3"); leave("c_arrival"); seen.writtenBack = snap();
      key("c_arrival", "3"); W.els.c_arrival.dispatchEvent({ type: "keydown", isTrusted: true, key: "ArrowLeft" }); tick();
      seen.otherKey = snap(); leave("c_arrival"); seen.sameLeft = snap();
      key("c_approach", "4"); script("c_approach", "2"); enter("c_approach"); tick(); seen.scriptEnter = snap();
      script("c_approach", "4");
      del("c_approach", ""); key("c_approach", "4"); enter("c_approach"); seen.sameEnterKey = snap(); tick(); seen.sameEnter = snap();
      leave("c_approach"); seen.sameEnterLeft = snap();
      key("c_approach", "5"); change("c_approach"); leave("c_approach"); seen.changedLeft = snap();
      key("c_approach", "6"); enter("c_approach"); change("c_approach"); tick(); leave("c_approach"); seen.changedEnter = snap();
      key("c_approach", "6"); enter("c_approach"); key("c_approach", "65"); tick(); seen.movedTick = snap();
      change("c_approach"); leave("c_approach"); seen.movedLeft = snap();
    }
    const C = has ? world("controls") : null;
    const wiredHere = C ? Object.keys(C.els.c_arrival.L).length + Object.keys(C.els.c_approach.L).length : -1;
    const want = { clickedAndLeft: [false, false, 0, ""], relayed: [false, false, 0, ""], takenBack: [false, false, 0, ""],
                   scriptWrite: [false, false, 0, ""], writtenBack: [false, false, 0, ""], otherKey: [false, false, 0, ""],
                   sameLeft: [true, false, 1, ""], scriptEnter: [true, false, 1, ""],
                   sameEnterKey: [true, false, 1, ""], sameEnter: [true, true, 2, "4"], sameEnterLeft: [true, true, 2, "4"],
                   changedLeft: [true, true, 3, "4,5"], changedEnter: [true, true, 4, "4,5,6"],
                   movedTick: [true, true, 4, "4,5,6"], movedLeft: [true, true, 5, "4,5,6,50"] };
    check("14f. a radius KEYED IN AS THE NUMBER ALREADY SHOWN is typed too - the field left, or entered (after the key), "
          + "commits it once, saved and Approach m sent live, emptied and keyed again too; a field only clicked into, given "
          + "a relayed input or another key, a key taken back, or a field a script wrote since the key commits nothing; one whose text changed commits by the browser's change alone; Enter's commit is dropped when the "
          + "text moved after the key, and the leave commits it; the controls window wires none of it on its fields",
          () => has && JSON.stringify(seen) === JSON.stringify(want) && wiredHere === 0,
          () => (has ? JSON.stringify(seen) : "retypeCommits, its wiring or the handlers not found")
                + "; listeners on the controls window's fields " + wiredHere);
  }
  {
    // 14g. A PLAN LOADING LEAVES A FIELD BEING TYPED IN ALONE (2026-11-30; Andy, "yes, do it", on the typed-field
    // review's offer). loadMission - a vessel switch's, the boot read, Take over, the not-loaded retry - wrote the plan's
    // radius over a field the operator was typing in: the number typed was lost, and the plan's committed AS TYPED by
    // the browser's change at the leave wherever it differed from the text at the focus. Now it waits for the leave, as
    // a vessel arriving does (min_depth_floor 19q): the other field shows the plan's at once, the one being typed in
    // keeps its text through one load and the next, and once left (nothing committed) shows the plan's latest - one
    // blur heard, then none.
    const mk = (text) => {
      const ls = [];
      return { value: text, ls, addEventListener: (t, fn, o) => { ls.push({ t, fn, once: !!(o && o.once) }); } };
    };
    const leave = (el) => {
      document.activeElement = null;
      const now = el.ls.filter((l) => l.t === "blur");
      for (let i = el.ls.length - 1; i >= 0; i--) if (el.ls[i].t === "blur" && el.ls[i].once) el.ls.splice(i, 1);
      now.forEach((l) => l.fn());
    };
    els["#c_arrival"] = mk("2"); els["#c_approach"] = mk("3");        // Approach m: 3 keyed over the 2 it showed
    const shown = () => [els["#c_arrival"].value, els["#c_approach"].value, mission.approach_radius_m,
                         els["#c_approach"].ls.filter((l) => l.t === "blur").length];
    const page10 = loadingPage();
    const seen = {};
    document.activeElement = els["#c_approach"];
    await tryLoad(page10, [200, { waypoints: [], lines: [], rev: 80, arrival_radius_m: 4, arrival_radius_set: false,
                                  approach_radius_m: 4, approach_radius_set: false }]);
    seen.load = shown();
    await tryLoad(page10, [200, { waypoints: [], lines: [], rev: 81, arrival_radius_m: 4, arrival_radius_set: false,
                                  approach_radius_m: 6, approach_radius_set: true }]);
    seen.again = shown();
    leave(els["#c_approach"]);
    seen.left = shown();
    // nothing focused: both shown at once, as before
    await tryLoad(page10, [200, { waypoints: [], lines: [], rev: 82, arrival_radius_m: 5, arrival_radius_set: true,
                                  approach_radius_m: 2, approach_radius_set: false }]);
    seen.unfocused = shown();
    document.activeElement = null;
    delete els["#c_arrival"]; delete els["#c_approach"];
    const want = { load: [4, "3", 4, 1], again: [4, "3", 6, 2], left: [4, 6, 6, 0], unfocused: [5, 2, 2, 0] };
    check("14g. a plan LOADING leaves the radius field being typed in alone - the other field shows the plan's at once, "
          + "the one typed in keeps its text through this load and the next, and once left shows the plan's latest; with "
          + "no field focused both show the plan's at once",
          () => JSON.stringify(seen) === JSON.stringify(want),
          () => JSON.stringify(seen));
  }

  // ── A SAVE THAT IS NOT KEPT STANDS, IS TRIED AGAIN, AND A PLAN LOADED AGAIN SAVES AGAIN (the review of 2026-12-25) ──
  {
    const mk = () => eval("(function(){ " + DECL + "\n" + grab("saveMission") + "\n" + grabFlush() + "\n"
      + grab("floorFollows") + "\n" + RADII + "\n" + grab("holesOf") + "\n" + grab("loadMission") + "\n"
      + "return { flushMission, loadMission, get: () => ({ missionRev, missionConflict, missionSaveFault, missionSaveIds }), "
      + "setRev: (v) => { missionRev = v; }, setLoaded: (v) => { missionLoaded = v; } }; })()");
    const none = { style: {} }, bar = () => pels["#planBar"] || none, pill = () => pels["#planPill"] || none;
    const ans = (i, st, j) => { if (calls[i] && calls[i].resolve) answer(i, st, j); };      // (a save a fault never sent has no answer to give)
    const fresh = () => { delete pels["#planBar"]; delete pels["#planPill"]; retries.length = 0; history.length = 0; banners.length = 0; const P = mk(); P.setLoaded(true); P.setRev(30); return P; };
    const send = async (P, status, json) => { const n = calls.length, f = P.flushMission(); await settle(); answer(n, status, json); await settle(); await settle(); return [n, f]; };

    // 15. a failure of the moment: the bar and the pill stand, a retry is set, and a save that is kept takes them down
    const P = fresh();
    const [, f1] = await send(P, 503, { error: "the plan could not be saved: the file is held" }); await within(f1);
    const up = [bar().style.display, bar().textContent, pill().style.display, pill().textContent, pill().title, retries.length, retries[0] && retries[0].ms, history.length];
    const n1 = calls.length; if (retries[0]) retries[0].fn(); await settle();
    const again = calls.length - n1; ans(n1, 200, { ok: true, rev: 31 }); await settle(); await settle();
    const down = [bar().style.display, bar().textContent, pill().style.display, P.get().missionSaveFault, P.get().missionRev];
    check("15. A SAVE THE CONSOLE DID NOT TAKE STANDS ON THE PAGE AND IS SENT AGAIN: a red bar in the ALERTS card and a pill on "
          + "the top bar, with since when and why, in the history once; the save is set to go again in 5 s, not only at the next "
          + "edit; and the save that is kept takes both down",
          () => up[0] === "block" && up[1] === "⚠ PLAN NOT SAVED since 12:00:00 — the plan could not be saved: the file is held. Your edits are held on this page, and the console is asked again every 5 s."
                && up[2] === "" && up[3] === "⚠ PLAN NOT SAVED" && up[4] === up[1] + "\nMore: Operations manual 9.8 Committing"
                && up[5] === 1 && up[6] === 5000 && up[7] === 1 && again === 1
                && down[0] === "none" && down[1] === "" && down[2] === "none" && down[3] === null && down[4] === 31,
          () => JSON.stringify([up, again, down]));

    // 15b. the same failure twice: said once in the history, its start kept; no answer at all is said as that
    const Q = fresh();
    const [, q1] = await send(Q, 503, { error: "x" }); await within(q1);
    const since1 = (Q.get().missionSaveFault || {}).since; const tid = tidies;
    const [, q2] = await send(Q, 503, { error: "x" }); await within(q2);
    fetchFails = true; await within(Q.flushMission()); fetchFails = false;
    check("15b. ... while it lasts it is one fault: its start is kept and the same words are in the history once; a console "
          + "that does not answer is said as that, a retry set each time",
          () => since1 > 0 && Q.get().missionSaveFault.since === since1 && history.length === 2 && tidies === tid + 1
                && /the console did not answer\. Your edits are held/.test(bar().textContent) && retries.length === 3,
          () => JSON.stringify([history.length, tidies - tid, bar().textContent, retries.length]));

    // 15c. refused for another revision, and the plan the console holds carries this page's own save name
    const R = fresh();
    const [r0, rf] = await send(R, 409, { error: "the plan was changed from somewhere else", rev: 31 });
    const mine = calls[r0].body.save_id, askedGet = calls.length - r0 === 2 && calls[r0 + 1].body === null;
    ans(r0 + 1, 200, { waypoints: [], lines: [], rev: 31, save_id: mine }); await settle(); await settle();
    const resent = calls.length - r0 === 3 ? calls[r0 + 2].body : null;
    if (resent) answer(r0 + 2, 200, { ok: true, rev: 32 });
    await within(rf); await settle();
    check("15c. A SAVE WHOSE ANSWER WAS LOST IS NOT A CHANGE FROM ELSEWHERE: every save names itself; refused for another "
          + "revision the page asks the console for the plan, and one carrying its own save's name is its own - the revision "
          + "is taken, the save goes again against it, the page goes on saving and nothing stands",
          () => /^[A-Za-z0-9_-]{1,48}$/.test(mine) && askedGet && resent && resent.rev === 31 && resent.save_id !== mine
                && R.get().missionConflict === false && R.get().missionRev === 32 && R.get().missionSaveFault === null && banners.length === 0,
          () => JSON.stringify([mine, askedGet, resent && [resent.rev, resent.save_id], R.get().missionConflict, R.get().missionRev, banners]));

    // 15d. ... and another window's plan, a plan with no name, or an answer that is no plan: a real conflict, standing
    const conflict = async (getStatus, getJson) => { const C = fresh(); const [c0, cf] = await send(C, 409, { error: "the plan was changed from somewhere else", rev: 31 });
      ans(c0 + 1, getStatus, typeof getJson === "function" ? getJson(calls[c0].body.save_id) : getJson); await within(cf); await settle();
      const n = calls.length, f = C.flushMission(); await settle();
      const sent = calls.length - n; if (sent) ans(n, 200, { ok: true, rev: 99 });
      await within(f); await settle();
      return [C.get().missionConflict, sent, bar().style.display, bar().textContent, retries.length, C.get().missionRev]; };
    const other = await conflict(200, { waypoints: [], lines: [], rev: 31, save_id: "another-9" });
    const unnamed = await conflict(200, { waypoints: [], lines: [], rev: 31 });
    // (its own name on an answer that is a refusal, or with no revision beside it, proves nothing either)
    const noPlan = await conflict(503, (mine) => ({ error: "no", rev: 31, save_id: mine })), noRev = await conflict(200, (mine) => ({ waypoints: [], save_id: mine }));
    check("15d. ... while a plan another window saved, one with no name, an answer that is no plan or one with no revision "
          + "is a real conflict: the page stops saving, no retry is set, and the bar STANDS saying so and what to do",
          () => [other, unnamed, noPlan, noRev].every((x) => x[0] === true && x[1] === 0 && x[2] === "block" && x[4] === 0 && x[5] === 30
                && x[3] === "⚠ PLAN NOT SAVED since 12:00:00 — the plan was changed from somewhere else. This page has stopped saving, and edits made on it are not kept. Reload it, or press TAKE OVER, to pick up the plan the console holds."),
          () => JSON.stringify([other, unnamed, noPlan, noRev]));

    // 15e. the plan loaded again (TAKE OVER's loadMission): the page saves again
    const T = fresh();
    const [t0, tf] = await send(T, 409, { error: "the plan was changed from somewhere else", rev: 31 });
    ans(t0 + 1, 200, { waypoints: [], lines: [], rev: 31, save_id: "another-9" }); await within(tf); await settle();
    const stood = [T.get().missionConflict, bar().style.display];
    const nL = calls.length, lf = T.loadMission(); await settle();
    answer(nL, 200, { waypoints: [{ lat: 44.9, lon: -67.0 }], lines: [], rev: 31, completion: "rth" }); await within(lf); await settle();
    const loaded = [T.get().missionConflict, T.get().missionSaveFault, bar().style.display, T.get().missionRev];
    const nS = calls.length, sf = T.flushMission(); await settle();
    const savedAgain = calls.length - nS === 1 ? calls[nS].body.rev : "(no save)";
    if (calls.length - nS === 1) answer(nS, 200, { ok: true, rev: 32 });
    await within(sf);
    check("15e. A PLAN LOADED AGAIN IS THE CONSOLE'S, AND THE PAGE SAVES AGAIN: after a conflict that stood, loadMission - "
          + "TAKE OVER's - takes the bar down and the next edit is saved against the revision loaded",
          () => stood[0] === true && stood[1] === "block" && loaded[0] === false && loaded[1] === null && loaded[2] === "none" && loaded[3] === 31
                && savedAgain === 31 && T.get().missionRev === 32,
          () => JSON.stringify([stood, loaded, savedAgain]));
  }

  __finished = true;
  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();
