// tests/spawn_trail.js - the trail belongs to a BOOT, and a respawn ends the boot.
//
// Andy, twice, five days apart:
//
//   "when respawning delete the initial position and the line. It's unneeded."
//   "When respawning, do not inscribe the blue line. If I respawn it means the initial
//    placement was sub-optimal and is therefore unnecessary to remember."
//
// The first report was left open in the handoff with "resetForNewArea ALREADY clears the
// track, so whatever he is seeing is something else". IT IS NOT SOMETHING ELSE - IT IS THAT
// CLEAR, AND THE PROBLEM IS *WHEN* IT RUNS. Three call sites cleared the trail PRE-EMPTIVELY,
// before the command that reboots the sim: doSpawn, resetForNewArea (port change) and
// switchVessel. All three were racing the frames they were trying to get ahead of, and all
// three lost, because the boot-id rule that was supposed to be the real mechanism only ever
// ran ONCE PER PAGE LOAD (`if(bootChecked) return`).
//
// MEASURED ON A LIVE CONSOLE, not reasoned about - the fixture below is a verbatim capture
// of /events across a real /api/cmd/spawn, and it is the whole reason this suite exists:
//
//     +0.028 s  boot A  43.07300,-70.71000   <- the OLD link, still ticking at 4 Hz AFTER
//     +0.030 s  boot A  43.07300,-70.71000      the operator clicked and the page cleared
//     +0.038 s  boot B  (no fix)                the trail
//     +0.295 s  boot B  43.09300,-70.76600   <- the new placement
//
// Two points survive, so `track.length > 1`, so the chart strokes a line between them in
// --track (#39c0ff): a 5,066 m blue line from the placement he was moving AWAY from to the
// one he chose. That is "the initial position and the line".
//
// Note the third frame: the new boot arrives with NO POSITION AT ALL. connect() clears
// `status` so a new link's life starts with no telemetry (home_spawn.py check 10), so the
// boot change and the first new fix land on DIFFERENT frames. Any fix keyed on "the frame
// whose position moved" would miss it. The fixture keeps that ordering for exactly that
// reason.
//
//   node tests/spawn_trail.js      # exit 0 = pass, 1 = fail   (stdlib Node, no deps)
//
// THE RULES THIS SUITE ENCODES:
//   * The boot id is checked on EVERY frame, not just the first. One comparison serves both
//     cases - a page refresh into a rebooted server (against the id stored beside the
//     restored trail) and a reboot under a page that never reloaded (against the live id).
//   * The clear lands on the frame that REPORTS the new boot, which is the earliest thing
//     that can also wipe a stale fix already pushed. A pre-emptive clear cannot do that.
//   * ...and it must not clear on EVERY frame: within one boot the trail still accumulates.
//     Checks 5 and 6 are the acceptance case that pairs with check 2's refusal.
//   * A REFUSED spawn costs the operator nothing - not the trail, not the drawn route. The
//     client half of the rule home_spawn.py check 6b holds the server to.
//   * clearTrack(), never a bare `track = []`: the mirror and the pending save go too.
//
// THIS SUITE RESTS ON A SERVER CONTRACT THAT IS ALREADY TESTED BOTH WAYS, and is worth
// nothing without it: an accepted spawn mints a new boot_id (home_spawn.py check 7) and a
// refused one leaves it alone (check 6b). If those ever stop holding, this suite passes
// while the console is broken - so they are named here rather than assumed.
//
// PROVEN BY MUTATION (recorded results, run against a SIDECAR copy of asv.html - the real file is never
// mutated, and `git diff` was checked after every run):
//   see the block at the foot of this file.

// --- crash guard: a throw outside a check() must still REPORT ------------------------
// Setup here evals page source and builds a world; a throw there would kill the process
// before a single FAIL line printed, and "no FAIL lines" is indistinguishable from "passed"
// to anything reading stdout - so a mutation that crashes this suite would score SURVIVED.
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
const G = require("../static/js/geodesy.js");     // distTo: the trail's step is in meters (review #21)

// ASV_HTML lets a mutation run point at a sidecar copy. Unset = the real page.
const HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const H = fs.readFileSync(HTML, "utf8");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!cond(); note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + note + "]" : ""));
  if (!ok) fails++;
}

// --- lift the REAL code out of the page ------------------------------------ //
// A missing anchor is a loud failure, never a silent skip: this suite is worthless if it
// quietly stops testing the code it names.
function grab(name) {
  const start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("anchor gone: function " + name + " (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
function between(a, b) {
  const i = H.indexOf(a); if (i < 0) throw new Error("anchor gone: " + JSON.stringify(a));
  const j = H.indexOf(b, i); if (j < 0) throw new Error("anchor gone: " + JSON.stringify(b));
  return H.slice(i, j);
}
// The source-shape checks read CODE, not prose. Without this the comment beside a rule can
// satisfy the check written to enforce it - the comment in resetForNewArea quotes the very
// `track = []` that check 11 exists to forbid.
function code(s) { return s.replace(/\/\/[^\n]*/g, ""); }

// onState's own append: since 2026-10-17 a call to layTrack, which TRACK_BLOCK lifts (tests/trail_backfill.js holds the
// stretch it asks the console for - these frames carry no server_t, so it asks nothing here)
const PUSH_CALL   = "    layTrack(asv, s.server_t);";
const TRACK_BLOCK = between("const TRACK_KEY =", "let asv = null;");
const PUSH        = "    layTrack(asv);";
const MAX_TRACK   = Number(/MAX_TRACK\s*=\s*(\d+)/.exec(H)[1]);
const TRACK_SAVE_MS = Number(/TRACK_SAVE_MS\s*=\s*(\d+)/.exec(H)[1]);

// The page has all of this in ONE lexical scope, so the world is built as one function body
// rather than as separately-eval'd pieces - nothing is rewritten to be testable.
//
// localStorage is a PARAMETER, not a global. It was a global first, and that was a hole: a
// later world replaced it, so an un-canceled save timer belonging to an EARLIER world wrote
// into the later world's store and check 13 could not see it - the clearTimeout mutation
// would have survived. Each world now owns its store lexically, the way the page owns the
// browser's.
function makeWorld(stored) {
  const map = new Map();
  if (stored !== undefined) map.set("asv_track_v1", JSON.stringify(stored));
  const store = {
    map,
    getItem(k)    { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
  };
  const body = [
    "let asv = null, renders = 0;",
    "function render(){ renders++; }",
    // (checkBoot gives up the old session's plan picture through the page's one door, 2026-10-09 - recorded here)
    "const gaveUp = []; function giveUpRoute(why){ gaveUp.push(why); }",
    // (... and reads her hull again, 2026-11-30: loadVessel's restarted read - recorded here, 15b)
    "const vesselReads = []; function loadVessel(o){ vesselReads.push(o === undefined ? null : o); }",
    grab("lsGet"), grab("lsSet"), grab("lsDel"),
    "const MAX_TRACK = " + MAX_TRACK + ";",
    TRACK_BLOCK,
    "function __push(a){ asv = a;\n" + PUSH + "\n}",
    "return { checkBoot, clearTrack, saveTrack, push: __push,",
    "         get track(){ return track; }, get renders(){ return renders; }, get gaveUp(){ return gaveUp.slice(); },",
    "         get vesselReads(){ return JSON.parse(JSON.stringify(vesselReads)); } };",
  ].join("\n");
  const w = new Function("localStorage", "distTo", body)(store, G.distTo);
  w.store = store;
  return w;
}

// onState's own order: checkBoot first, then the position append.
function frame(W, boot, lat, lon) {
  W.checkBoot(boot);
  if (lat == null || lon == null) return;
  W.push({ lat: lat, lon: lon });
}
function spanM(track) {
  if (track.length < 2) return 0;
  const a = track[0], b = track[track.length - 1];
  return Math.hypot((b.lat - a.lat) * 111320, (b.lon - a.lon) * 111320 * 0.73);
}

// --- THE FIXTURE: a verbatim /events capture across a real /api/cmd/spawn --- //
// [seconds relative to the click, boot tag, lat, lon]. Boot A is the console the operator
// was looking at; boot B is the one the spawn created.
const CAPTURE = [
  [-0.983, "A", 43.073, -70.710],
  [-0.731, "A", 43.073, -70.710],
  [-0.478, "A", 43.073, -70.710],
  [-0.226, "A", 43.073, -70.710],
  [ 0.028, "A", 43.073, -70.710],          // <- the old link, still ticking AFTER the click
  [ 0.030, "A", 43.073, -70.710],
  [ 0.038, "B", null,   null   ],          // <- new boot, no telemetry yet
  [ 0.295, "B", 43.093, -70.766],          // <- the new placement
  [ 0.619, "B", 43.093, -70.766],
  [ 0.812, "B", 43.093, -70.766],
  [ 1.066, "B", 43.093, -70.766],
  [ 1.316, "B", 43.093, -70.766],
];

console.log("Respawn - the trail belongs to a boot, and the boot ended:");

// --- 1-4. the reported defect --------------------------------------------- //
check("1. the page still has the code this suite names",
      () => TRACK_BLOCK.indexOf("function checkBoot") >= 0 && /function layTrack\([\s\S]*?track\.push/.test(TRACK_BLOCK)
            && H.indexOf(PUSH_CALL) >= 0
            && MAX_TRACK > 0,
      () => "checkBoot+push lifted, MAX_TRACK=" + MAX_TRACK);

const W1 = makeWorld();
for (const [, b, la, lo] of CAPTURE) frame(W1, "boot-" + b, la, lo);
check("2. THE REPORT: a respawn inscribes no line",
      () => W1.track.length <= 1,
      () => W1.track.length + " point(s), " + spanM(W1.track).toFixed(0) + " m end to end");

check("3. ...and the one point left is the NEW placement, not the old one",
      () => W1.track.length === 1 && Math.abs(W1.track[0].lat - 43.093) < 1e-9
            && Math.abs(W1.track[0].lon - (-70.766)) < 1e-9,
      () => W1.track.length ? W1.track[0].lat.toFixed(5) + "," + W1.track[0].lon.toFixed(5)
                            : "(empty)");

// The stale fix is already IN the trail when the boot change lands - which is the whole
// reason a pre-emptive clear cannot do this job.
const W2 = makeWorld();
frame(W2, "boot-A", 43.073, -70.710);
const hadStale = W2.track.length === 1;
frame(W2, "boot-B", null, null);
check("4. a stale fix already pushed is WIPED by the boot change, not joined to",
      () => hadStale && W2.track.length === 0,
      () => "stale point present first: " + hadStale + ", after the boot frame: " + W2.track.length);

// --- 5-6. the acceptance case: the trail still works ---------------------- //
const W3 = makeWorld();
for (let i = 0; i < 6; i++) frame(W3, "boot-A", 43.073 + i * 0.001, -70.710);
check("5. within ONE boot the trail still accumulates",
      () => W3.track.length === 6,
      () => W3.track.length + " points over 6 frames");

check("6. ...and a repeated boot id never clears it",
      () => { const n = W3.track.length; frame(W3, "boot-A", 43.0796, -70.710);
              return W3.track.length === n + 1; },
      () => W3.track.length + " points after one more frame of the same boot");

// --- 7-9b. the first-load arm, unchanged ---------------------------------- //
const OLD_TRAIL = [{ lat: 43.070, lon: -70.700 }, { lat: 43.071, lon: -70.701 }];
const Wsame = makeWorld({ bootId: "boot-A", track: OLD_TRAIL });
check("7. a page refresh WITHIN a session keeps the restored trail",
      () => { const n = Wsame.track.length; frame(Wsame, "boot-A", 43.072, -70.702);
              return n === 2 && Wsame.track.length === 3; },
      () => "restored " + OLD_TRAIL.length + ", now " + Wsame.track.length);

const Wboot = makeWorld({ bootId: "boot-A", track: OLD_TRAIL });
check("8. a refresh into a REBOOTED server drops the restored trail",
      () => { frame(Wboot, "boot-B", 43.093, -70.766); return Wboot.track.length === 1; },
      () => Wboot.track.length + " point(s) left");

const Wlegacy = makeWorld(OLD_TRAIL);                    // legacy untagged array: no stored id
check("9. a legacy untagged trail is not dropped on a guess",
      () => { frame(Wlegacy, "boot-A", 43.072, -70.702); return Wlegacy.track.length === 3; },
      () => Wlegacy.track.length + " points (2 restored + 1)");

const Wnoid = makeWorld();
frame(Wnoid, "boot-A", 43.073, -70.710);
check("9b. a frame carrying no boot id at all clears nothing",
      () => { frame(Wnoid, null, 43.0731, -70.710); return Wnoid.track.length === 2; },
      () => Wnoid.track.length + " points");

// --- 10-11. the call sites ------------------------------------------------ //
const DOSPAWN = code(grab("doSpawn"));
// ⚠ ANCHORED ON THE NAMED TEST, NOT ON A SPELLING OF IT. This pinned the literal
// `if(!r || !r.ok) return;`, which was a FOURTH textual form of a question the page
// asked four different ways - two of them wrong on an answer carrying neither field.
// Since 2026-09-22 there is one: took(r). A check anchored to a spelling makes the
// repair that removes the spelling look like the regression.
check("10. a REFUSED spawn throws nothing away - doSpawn clears only past the ok gate",
      () => { const gate = DOSPAWN.indexOf("if(!took(r)) return;");
              const clr  = DOSPAWN.indexOf("clearTrack()");
              return gate >= 0 && clr > gate; },
      () => "gate@" + DOSPAWN.indexOf("if(!took(r)) return;") +
            " clearTrack@" + DOSPAWN.indexOf("clearTrack()"));

const RFNA = code(grab("resetForNewArea"));
check("11. a port change uses clearTrack(), not a bare `track = []`",
      () => RFNA.indexOf("clearTrack()") >= 0 && !/(^|[^.\w])track\s*=\s*\[\]/.test(RFNA),
      () => RFNA.indexOf("clearTrack()") >= 0 ? "clearTrack present"
                                              : "clearTrack MISSING from resetForNewArea");

// --- 12-14. what clearTrack actually has to do ---------------------------- //
const W4 = makeWorld();
frame(W4, "boot-A", 43.073, -70.710);
W4.saveTrack();                                        // arm the throttled mirror write
W4.store.setItem("asv_track_v1", JSON.stringify({ bootId: "boot-A", track: [{ lat: 1, lon: 2 }] }));
W4.clearTrack();
check("12. clearTrack removes the localStorage mirror",
      () => W4.store.getItem("asv_track_v1") === null,
      () => "stored=" + W4.store.getItem("asv_track_v1"));

const W5 = makeWorld();
frame(W5, "boot-A", 43.073, -70.710);
const r0 = W5.renders;
frame(W5, "boot-B", null, null);
check("14. dropping the trail redraws the chart - the line goes at once",
      () => W5.renders > r0,
      () => "renders " + r0 + " -> " + W5.renders);

// 15. AND THE PLAN THE PAGE DREW UNDER THE LAST CONSOLE GOES WITH IT (Andy, 2026-10-09: "On Mission Status Card: The
//     Intent section retains information from the previous session. Clear these data when starting a new mission").
//     A console restarted under an OPEN page gives up the route, its unsafe legs and the Intent card's reasoning
//     through the page's one door (giveUpRoute) - once, saying why. A page loaded fresh into a rebooted server has
//     drawn nothing and gives up nothing (it would say it cleared something it never held); nor does a frame of the
//     same boot.
const Wlive = makeWorld();
Wlive.checkBoot("boot-A"); Wlive.checkBoot("boot-A");
const sameBoot = Wlive.gaveUp.length;
Wlive.checkBoot("boot-B");
const afterRestart = Wlive.gaveUp;
const Wfresh = makeWorld({ bootId: "boot-A", track: OLD_TRAIL });
Wfresh.checkBoot("boot-B");
check("15. a console restarted under an OPEN page gives up the plan it drew there - once, saying why - and a page loaded "
      + "fresh into a rebooted server, or a frame of the same boot, gives up nothing",
      () => sameBoot === 0 && afterRestart.length === 1 && /console restarted/.test(afterRestart[0])
            && Wfresh.gaveUp.length === 0 && Wfresh.track.length === 0,
      () => "same boot: " + sameBoot + "; after the restart: " + JSON.stringify(afterRestart)
            + "; a fresh page into a rebooted server: " + JSON.stringify(Wfresh.gaveUp)
            + " (its stored trail dropped: " + (Wfresh.track.length === 0) + ")");

// 15b. ... AND HER HULL IS READ AGAIN (the review of 2026-11-30). A console restarted on the SAME vessel may fly her from
//      a hull file that changed - the deploy of 2026-11-30 moved every hull's waypoint radii - and the frames' vessel_id
//      cannot show it, so the open page asks loadVessel's restarted read (min_depth_floor.js 19p judges what that read
//      adopts): once, at the restart. A page loaded fresh has just read her at page start, and a frame of the same boot
//      asks nothing.
const Wread = makeWorld();
Wread.checkBoot("boot-A"); Wread.checkBoot("boot-A");
const readSame = Wread.vesselReads.length;
Wread.checkBoot("boot-B"); Wread.checkBoot("boot-B");
const readAfter = Wread.vesselReads;
const Wread2 = makeWorld({ bootId: "boot-A", track: OLD_TRAIL });
Wread2.checkBoot("boot-B");
check("15b. ... and asks for her hull again - once, as a restarted read - while a page loaded fresh into a rebooted "
      + "server, or a frame of the same boot, asks nothing",
      () => readSame === 0 && JSON.stringify(readAfter) === JSON.stringify([{ restarted: true }])
            && Wread2.vesselReads.length === 0,
      () => "same boot: " + readSame + "; after the restart: " + JSON.stringify(readAfter)
            + "; a fresh page into a rebooted server: " + JSON.stringify(Wread2.vesselReads));

// Check 13 has to outlive saveTrack's throttle (TRACK_SAVE_MS, read off the page - it was a
// literal 900 ms here while the page waited 800, and review #21 made the page wait 3000: a
// fixed wait shorter than the throttle passes whether or not the write was canceled), so it
// settles last. It is a real check, not a formality: without clearTrack's clearTimeout the
// armed write fires here and puts the trail back in the store after the operator was told it
// was gone.
(async () => {
  const wait = TRACK_SAVE_MS + 150;
  const held = await new Promise(r => setTimeout(() => r(W4.store.getItem("asv_track_v1")), wait));
  check("13. ...and cancels the pending save, so the trail cannot be written back",
        () => held === null,
        () => "after " + wait + " ms the store holds: " + (held === null ? "nothing" : held));

  // ── 16-16d. A SPAWN READS THE CHART WHERE SHE NOW IS (Andy, 2026-10-13: "on spawn, the app should read charts
  //            associated with new position and reference from there") ──
  // The page's own chartForSpawn, DRIVEN, with refreshNogo recording what the model was when the read was asked for
  // (and, as the page's does, landing a model centered where it was asked).
  const { bboxContains, bboxAround } = require("../static/js/geometry.js");
  const SPAWN_DECL = /^const SPAWN_READ_SAME_M = [^;]*;/m.exec(H);
  const spawnWorld = (nogo0) => {
    const w = { nogo: nogo0, reads: [], renders: 0 };
    // eslint-disable-next-line no-new-func
    w.go = new Function("w", "bboxContains", "distTo",
      "\"use strict\"; let nogo = w.nogo; const updateNogoUI = () => {}, render = () => { w.renders++; };\n"
      + "async function refreshNogo(ll, bbox, ask){ w.reads.push({ll, readyThen: nogo.ready, hadFeatures: !!nogo.features, say: ask && ask.say});\n"
      + "  nogo.busy = true; await new Promise(r => setTimeout(r, 20));\n"
      + "  Object.assign(nogo, {busy: false, ready: true, center: {lat: ll.lat, lon: ll.lon}, features: ['new'], bbox: w.box(ll)}); }\n"
      + (SPAWN_DECL ? SPAWN_DECL[0] : "") + "\nasync " + grab("chartForSpawn") + "\nreturn (ll) => chartForSpawn(ll);")(w, bboxContains, G.distTo);
    w.box = (ll) => bboxAround(ll, 5000);
    return w;
  };
  const HOME = { lat: 43.0730, lon: -70.7100 }, NEAR = { lat: 43.0640, lon: -70.7000 }, FAR = { lat: 42.0535, lon: -70.1991 };
  const readyAt = (c) => ({ ready: true, busy: false, center: c, bbox: bboxAround(c, 5000), features: ["old"], note: "ok" });
  // far: another sea - the old model goes BEFORE the read, and the read is at the spawn point
  const Wf = spawnWorld(readyAt(HOME));
  await Wf.go(FAR);
  check("16. A SPAWN OUTSIDE THE CHART READ: the old model goes first (another sea's - not ready, no features, when the "
        + "read is asked for) and the chart is read round the SPAWN POINT, saying so; the model it leaves is centered there",
        () => Wf.reads.length === 1 && Wf.reads[0].ll === FAR && Wf.reads[0].readyThen === false && !Wf.reads[0].hadFeatures
              && /spawn point/.test(Wf.reads[0].say) && Wf.nogo.center.lat === FAR.lat && Wf.renders >= 1,
        () => JSON.stringify(Wf.reads.map((r) => ({ at: [r.ll.lat, r.ll.lon], readyThen: r.readyThen, features: r.hadFeatures, say: r.say }))));
  // near: the same water - it stands until the new read lands, and the read is still re-centered on the spawn point
  const Wn = spawnWorld(readyAt(HOME));
  await Wn.go(NEAR);
  check("16b. A SPAWN INSIDE THE CHART READ: the model of the same water stands while the read runs, and the read is "
        + "still round the spawn point - the model referenced there",
        () => Wn.reads.length === 1 && Wn.reads[0].ll === NEAR && Wn.reads[0].readyThen === true && Wn.reads[0].hadFeatures
              && Wn.nogo.center.lat === NEAR.lat,
        () => JSON.stringify(Wn.reads.map((r) => ({ at: [r.ll.lat, r.ll.lon], readyThen: r.readyThen }))));
  // a model that was NOT ready (a read that failed): the old re-extract never fired for it - this reads all the same
  const Wu = spawnWorld({ ready: false, busy: false, center: HOME, bbox: bboxAround(HOME, 5000), features: null, note: "no ENC coverage" });
  await Wu.go(NEAR);
  check("16c. ... and after a read that FAILED - a model not ready, which the frame's re-extract never reads past - the "
        + "spawn still reads its chart",
        () => Wu.reads.length === 1 && Wu.reads[0].ll === NEAR && Wu.nogo.ready === true,
        () => Wu.reads.length + " read(s)");
  // an extract in flight that lands centered on the spawn point (the first frame there began it): not read twice
  const Wi = spawnWorld({ ...readyAt(HOME), busy: true });
  setTimeout(() => Object.assign(Wi.nogo, { busy: false, ready: true, center: { lat: NEAR.lat + 0.0002, lon: NEAR.lon } }), 150);
  await Wi.go(NEAR);
  const DOSPAWN2 = code(grab("doSpawn"));
  check("16d. an extract already in flight is waited out, and one that lands centered on the spawn point is not read "
        + "again; and doSpawn asks for the read only past its ok gate",
        () => Wi.reads.length === 0 && Wi.nogo.busy === false
              && DOSPAWN2.indexOf("await chartForSpawn(ll)") > DOSPAWN2.indexOf("if(!took(r)) return;")
              && DOSPAWN2.indexOf("if(!took(r)) return;") >= 0,
        () => Wi.reads.length + " read(s) after the extract in flight landed; chartForSpawn in doSpawn at "
            + DOSPAWN2.indexOf("await chartForSpawn(ll)") + ", the ok gate at " + DOSPAWN2.indexOf("if(!took(r)) return;"));

  console.log("\n" + (fails ? fails + " CHECK(S) FAILED" : "all " + ran + " checks passed"));
  process.exit(fails ? 1 : 0);
})();

// PROVEN BY MUTATION - every line below was RUN against a sidecar copy of static/asv.html, never the
// real file, with `git diff` checked clean after each. Numbers are the checks that actually
// went red, not the ones that looked likely.
//
//   restore checkBoot's `if(bootChecked) return`       -> 2, 3, 4, 14 (THE REPORTED DEFECT)
//   compare against savedBootId on every frame         -> 2, 3, 4, 14
//   clear on every frame instead of on a change        -> 5, 6, 7, 9  (the over-correction)
//   drop the first-load arm (prev = sessionBootId)     -> 8
//   clear when only ONE of the two ids is known        -> 9, 9b
//   drop the render() on a boot change                 -> 14
//   drop clearTrack's lsDel                            -> 12, 13
//   drop clearTrack's clearTimeout                     -> 13
//   move doSpawn's clearTrack back above the ok gate   -> 10
//   put `track = []` back in resetForNewArea           -> 11
//   (2026-10-09) drop checkBoot's giveUpRoute          -> 15
//   (2026-10-09) give up on a fresh page's first frame too -> 15
//
// 10 mutations, 10 killed, none survived and none crashed the suite.
//
// TWO OF THOSE ARE NOT WHAT I PREDICTED, AND THE DIFFERENCE IS THE USEFUL PART. The first
// two also take out 14, because a checkBoot that never fires never calls render() either -
// so 14 is not only about the redraw, it is a second independent witness that the clear ran
// at all. And "drop lsDel" takes out 13 as well as 12, because 13 asks whether the store is
// empty AFTER the throttle window and both halves of clearTrack feed that. 13 still has its
// own rigor: the clearTimeout mutation is caught by 13 ALONE.
//
// ⚠ SINCE REVIEW #21 (2026-09-15) "drop clearTrack's clearTimeout" SURVIVES, AND IT IS AN
// EQUIVALENT MUTANT, NOT A GAP. The old armed write serialized whatever `track` was when it
// fired - after a clear, `{bootId, track: []}` - so an uncancelled timer put an entry back and
// 13 saw it. writeTrack now writes nothing for an empty trail, so the timer that fires after
// a clear finds nothing to put back, and a timer that fires after NEW points were laid writes
// those points under the new boot - which is what the next write would have done anyway. 13
// still holds the property it names; trail_persist.js 10 holds the rest (the trail laid after
// a clear is saved again). clearTimeout stays in clearTrack as the plain statement of intent.
// The 800 ms / 900 ms in check 13 became TRACK_SAVE_MS read off the page for the same review.
//
// THE REVIEW OF 2026-11-30 (15b), on a scratch copy of the tree: checkBoot no longer reading her hull again on a
// restart -> 15b. (What that read adopts - a hull file changed under the restart - is tests/min_depth_floor.js 19p.)
