// tests/ais_stall.js - THE ALERT FOR AN AIS FEED CONNECTED BUT NOT POPULATING (Andy, 2026-10-20: "generate an alert when the
// AIS card is not populating even though its connected to the given service. Force retry connection every minute if this
// condition persists." The service half - the stall, its minute, the reconnect - is tests/ais_stall.py.)
//
// The page's own pollAIS, aisStallSay and aisStallNote, fed the console's /api/ais answers:
//   1. one source, connected and `stalled`: the card reads "stalled", keeps the contacts it holds, and the ALERT is raised
//      naming the source and how long it has been dry; the card's note gives the live figures and the tries;
//   2. still stalled on the next poll: no second alert while it is showing, the note moves on; COVERED by another
//      banner, it is raised again on the service's next try (once a minute) - not on every poll;
//   3. vessels arriving again: the alert lifted, and a note says so;
//   4. a dry source beside a live one is NOT a stall (no alert); a source in error is its own state (the alert lifted,
//      silently - the card says "feed error"); an offline service and a failed poll are not stalls either;
//   5. the card's status line has the state, and a stalled poll is not news to the contact list (aisHeard).
//   6. THE GUARD'S BAR: a run on a silent or failing feed stands TRAFFIC NOT WATCHED on the ALERTS card, said once an
//      episode; not without a run, not beside GUARD OFF, not on a tab that is not in charge; gone when vessels arrive;
//   7. the record: the rung keeps its level (clear) and says the traffic is not watched, posted once as the feed goes
//      silent and once as it comes back; the AIS model's record too. It commands nothing.
//   8. AFTER 15 MIN OF IT, THE OPERATOR IS TOLD (the corrective plan of 2026-12-21, item 3; Andy: "The 15 minute
//      suggestion is fine." and "notify only"): one banner at 15 min, never before, never twice, naming the heartbeat; the
//      feed heard again lifts it with a note, and the next episode has its own 15 min; a failing feed says failing; the
//      run ended lifts it without the note; a bar that went down starts the clock over; nothing is commanded;
//   9. AN EMPTY RANGE WITH A LIVE FEED IS A CLEAR SEA (Andy: "Also consider that there are no contacts within the selected
//      range and this could appear like a fault."): the poll reads "empty", no alert, no bar and no notice however long
//      it lasts; and the card says the feed and its heartbeat were heard (aisFeedHeard);
//  10. the reconnects' wait as the service serves it (stall_wait_s, doubling to 15 min) in the card's note and the alert.
//  11. HER OWN WATER NOT HEARD (2027-01-01): the feed is live, and the console answers that no vessel has reported within
//      10 nm of her in 15 min (tests/ais_heard.py). The same bar in words of its own, and ONE banner for as long as her
//      water stays unheard, however many runs; "not known" says nothing and ends nothing; a vessel heard there again is
//      said in a note; the feed's own silence comes first; the record carries it; the card's status line says it; the
//      playback page's row names it. It commands nothing.
//   PROVEN BY MUTATION (8-10) on a sidecar copy, 16 of 16 caught: the notice never raised -> 8, 8b, 8c; at 14 min -> 8;
//   on every frame -> 8; the clock never started over -> 8, 8c; not lifted -> 8, 8b; 'watched again' with the feed not
//   heard -> 8b, or never -> 8; the heartbeat not named -> 8; a failing feed called silent -> 8b; an empty range read as
//   silent -> 6, 8, 9; the empty card without the feed's clock -> 9b, or the heartbeat's -> 9b; the note or the poll
//   dropping the served wait -> 1, 2, 10; the notice commanding a hold -> 8c; the alert still saying every minute -> 1.
//
//   node tests/ais_stall.js      # exit 0 = pass, 1 = fail   (stdlib Node)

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
const UNITS = fs.readFileSync(path.join(ROOT, "static", "js", "units.js"), "utf8").split("\r\n").join("\n");

function grabIn(src, name) {
  let start = src.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  if (src.slice(start - 6, start) === "async ") start -= 6;
  let k = src.indexOf("{", start), depth = 0;
  for (;;) { const c = src[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return src.slice(start, k + 1);
}
const grab = (name) => grabIn(H, name);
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
console.log("The alert for an AIS feed connected but not populating:");

// ---- the page's poll and alert, in a world of their own ----------------------------------------------------------- //
function mkWorld() {
  const w = { banners: [], downs: [], notes: [], answer: null };
  const src = [
    "let UIROLE = 'chart', aisBusy = false, aisPollBegun = 0, aisPollCtl = null, aisVessels = [], aisBeyondRpts = [];",
    "let aisPolledAt = 0, aisArea = null, aisState = 'idle', aisSrc = null, aisSrcName = null, aisNote = '';",
    "let aisStall = null, aisStallSaid = false, aisStallSaidAt = -1;",
    "const $ = (s) => (s === '#encbanner' ? slot : null);",
    "const aisWanted = () => true, aisCenter = () => ({lat: 43.07, lon: -70.71}), aisFloorQuery = () => '', aisHeldQuery = () => '';",
    "const renderAisTable = () => {}, render = () => {};",
    "let aisCredits = []; const aisCreditLines = () => [], aisCreditPaint = () => {};",   // the credit lines: tests/ais_credit.js
    grabIn(UNITS, "fmtDur"),
    grabDecl("AIS_STALL_BANNER"), grab("aisStallNote"), grab("aisStallSay"), grab("pollAIS"), grab("aisHeard"),
    grab("aisUnheard"),
    "return { poll: pollAIS, state: () => aisState, stall: () => aisStall, vessels: () => aisVessels,",
    "         note: () => aisStallNote(aisStall), heard: () => aisHeard(), unheard: () => aisUnheard() };",
  ].join("\n");
  // eslint-disable-next-line no-new-func
  // the banner slot as the page has it: one line, shown or not - showBanner fills it, takeDownBanner hides it
  w.slot = { textContent: "", style: { display: "none" } };
  // the poll writes the charted depth under each vessel at anchor (2026-11-01: ais_keepout.js aisWithChart) - no chart
  // here, so the records come back as they went
  w.api = new Function("fetch", "showBanner", "takeDownBanner", "flashNote", "slot", "aisWithChart", "nogo", "sea", src)(
    async () => { if (w.answer instanceof Error) throw w.answer; return { json: async () => w.answer }; },
    (t) => { w.banners.push(t); w.slot.textContent = t; w.slot.style.display = "block"; },
    (re) => { w.downs.push(re); if (re.test(w.slot.textContent)) w.slot.style.display = "none"; },
    (t) => w.notes.push(t), w.slot,
    require("../static/js/ais_keepout.js").aisWithChart, { features: null }, { waterOffset: 0 });
  return w;
}
const ship = (mmsi, age) => ({ mmsi, lat: 43.07, lon: -70.70, age, name: "SHIP " + mmsi });
const answer = (sources, vessels = [ship(1, 80), ship(2, 95)]) => ({ ok: true, vessels, count: vessels.length, sources,
                                                                     area: { mode: "sea", show_km: 9.26, collected: 40 } });
// the wait the service serves for the connection in hand: 60 s doubled for each try made, to 900 s (ais_service.stall_wait)
const dry = (quiet, tries) => ({ state: "ok", stalled: true, quiet_s: quiet, stall_retries: tries,
                                 stall_wait_s: Math.min(900, 60 * Math.pow(2, tries)),
                                 note: "connected, but no vessel report for " + quiet + " s - reconnecting after "
                                       + Math.min(900, 60 * Math.pow(2, tries)) + " s, each wait twice the last up to 900 s" });
const wet = { state: "ok", stalled: false, quiet_s: 1, stall_retries: 0, note: "connected" };

(async () => {
  // 1-3. one source: dry, still dry, wet again
  const W = mkWorld();
  W.answer = answer({ aisstream: dry(72, 1) });
  await W.api.poll();
  const s1 = { state: W.api.state(), stall: W.api.stall(), held: W.api.vessels().length, note: W.api.note(), heard: W.api.heard() };
  W.answer = answer({ aisstream: dry(135, 2) });
  await W.api.poll();
  const s2 = { state: W.api.state(), note: W.api.note(), banners: W.banners.length };
  // ANOTHER BANNER COVERS IT (the chart read's, measured live): the next poll of the same try says nothing; the next try does
  W.slot.textContent = "Nogo established (1469 nogo zone(s) · band harbor).";
  W.answer = answer({ aisstream: dry(140, 2) });
  await W.api.poll();
  const sameTry = W.banners.length;
  W.answer = answer({ aisstream: dry(197, 3) });
  await W.api.poll();
  const nextTry = { n: W.banners.length, text: W.banners[W.banners.length - 1] };
  W.answer = answer({ aisstream: dry(201, 3) });
  await W.api.poll();
  const shown = W.banners.length;
  W.answer = answer({ aisstream: wet }, [ship(1, 2), ship(3, 1)]);
  await W.api.poll();
  const s3 = { state: W.api.state(), stall: W.api.stall(), downs: W.downs.length, heard: W.api.heard() };
  check("1. ONE SOURCE CONNECTED AND STALLED: the card reads 'stalled' and keeps the contacts it holds (the last heard); "
        + "the ALERT is raised naming the source and how long it has been dry, and that the console reconnects after a "
        + "minute and then at twice the wait up to 15 min; the card's note gives the live figures and the wait the service "
        + "serves; a stalled poll is not news to the list (aisHeard)",
        () => s1.state === "stalled" && s1.held === 2 && s1.heard === false
              && JSON.stringify(s1.stall) === JSON.stringify({ name: "aisstream", quiet_s: 72, retries: 1, wait_s: 120 })
              && W.banners[0] === "⚠ AIS NOT POPULATING — aisstream says it is connected, but no vessel report has "
                 + "arrived for 72 s. The console reconnects to it after a minute, then waits twice as long before each "
                 + "next try, up to 15 minutes, until vessels arrive; the contacts on the chart are the last ones heard."
              && s1.note === "no vessel report for 1 min · reconnecting after 2 min (1 so far)",
        () => JSON.stringify({ s1, banner: W.banners[0] }));
  check("2. STILL STALLED ON THE NEXT POLL: no second alert while it shows, and the card's note moves on (2 min, 2 tries); "
        + "COVERED by another banner, it is NOT raised again on a poll of the same try, but IS on the service's next try, "
        + "with the figures of then - and not again while that one shows",
        () => s2.state === "stalled" && s2.banners === 1 && s2.note === "no vessel report for 2 min · reconnecting after 4 min (2 so far)"
              && sameTry === 1 && nextTry.n === 2 && /^⚠ AIS NOT POPULATING — aisstream [^\n]* for 197 s\./.test(nextTry.text)
              && shown === 2,
        () => JSON.stringify({ s2, sameTry, nextTry, shown }));
  check("3. VESSELS ARRIVING AGAIN: the state 'ok', the alert LIFTED (the regex it is lifted by matches it and nothing "
        + "else), and a note says the feed is populating again, naming it",
        () => s3.state === "ok" && s3.stall === null && s3.downs === 1 && W.downs[0].test(W.banners[0])
              && W.slot.style.display === "none"
              && !W.downs[0].test("⚠ AIS KEEP-OUTS BLIND — x") && s3.heard === true
              && W.notes.join("|") === "AIS populating again — aisstream: vessels arriving.",
        () => JSON.stringify({ s3, notes: W.notes }));

  // 4. not a stall: a dry feed beside a live one; an error; an offline service; a failed poll
  const B = mkWorld();
  B.answer = answer({ aisstream: dry(300, 4), aishub: wet });
  await B.api.poll();
  const beside = { state: B.api.state(), stall: B.api.stall(), banners: B.banners.length };
  const E = mkWorld();
  E.answer = answer({ aisstream: dry(80, 1) });
  await E.api.poll();
  E.answer = answer({ aisstream: { state: "error", stalled: false, quiet_s: 140, stall_retries: 0, note: "aisstream: Api Key Is Not Valid" } }, []);
  await E.api.poll();
  const err = { state: E.api.state(), stall: E.api.stall(), banners: E.banners.length, downs: E.downs.length, notes: E.notes.length };
  const O = mkWorld();
  O.answer = { ok: false, vessels: [], count: 0, note: "AIS service unreachable", area: { mode: "sea" } };
  await O.api.poll();
  const off = { state: O.api.state(), stall: O.api.stall(), banners: O.banners.length };
  const F = mkWorld();
  F.answer = answer({ aisstream: dry(70, 1) });
  await F.api.poll();
  F.answer = new Error("Failed to fetch");
  await F.api.poll();
  const failed = { state: F.api.state(), stall: F.api.stall(), downs: F.downs.length, notes: F.notes.length };
  check("4. NOT A STALL: a dry source beside a live one (no alert); a source in ERROR is its own state - an alert up is "
        + "lifted silently, the card saying 'feed error'; an offline service and a failed poll are 'offline', the alert "
        + "lifted without a 'populating again'",
        () => beside.state === "ok" && beside.stall === null && beside.banners === 0
              && err.state === "error" && err.stall === null && err.banners === 1 && err.downs === 1 && err.notes === 0
              && off.state === "offline" && off.stall === null && off.banners === 0
              && failed.state === "offline" && failed.stall === null && failed.downs === 1 && failed.notes === 0,
        () => JSON.stringify({ beside, err, off, failed }));

  // 5. the card's status line, by source (it needs the card's DOM to run)
  const R = grab("renderAisTable");
  check("5. THE CARD SAYS IT: renderAisTable has the 'stalled' state - red, 'connected, not populating', the source and "
        + "aisStallNote's figures - ahead of the 'empty' branch; and aisHeard counts only 'ok' and 'empty' as news",
        () => /else if\(aisState==="stalled"\)\{\s*stDot="#d9534f"; stMain="connected, not populating" \+ held;\s*stNote=\[srcLbl, aisStallNote\(aisStall\)\]\.filter\(Boolean\)\.join\(" · "\); \}/.test(R)
              && R.indexOf('aisState==="stalled"') < R.indexOf('aisState==="empty"')
              && /function aisHeard\(\)\{ return aisState === "ok" \|\| aisState === "empty"; \}/.test(H),
        () => "");

  // ── 6. THE GUARD'S BAR. An overnight run read "clear" for hours on a feed that had sent no vessel: the service answered
  // every poll, so the guard's model was never stale. The page's own trafficSilent, trafficSay and alertCardTidy.
  // The page's own showBanner and takeDownBanner on a banner slot of the world's; flashNote kept as the history keeps it.
  // `g.now` is the page's clock (every frame moves it 3 s; a test moves it on by hand); `g.src` the feed's own health
  // from the service (aisSrc) - its heartbeat named, as the service serves it since 2026-12-21.
  const mkTraffic = () => {
    const els = {}, g = { hist: [], posts: [], errs: [], notes: [], writes: 0, sup: true, now: 1e12 };
    const $ = (s) => els[s] || (els[s] = { style: {}, t: "", get textContent() { return this.t; }, set textContent(v) { g.writes++; this.t = v; } });
    const world = new Function("$", "g", "console", `"use strict";
      const Date = { now: () => g.now }, supervising = () => g.sup, recNum = (v) => v;
      const recordAction = (kind, label) => { g.hist.push([kind, label]); }, logClient = (kind, data) => { g.posts.push([kind, data]); };
      const flashNote = (msg) => { recordAction("note", msg); g.notes.push(msg); };
      const nogo = { ready: true }, grant = null, aisMotion = () => null;
      let S = null, clearance = null, aisState = "ok", aisSrcName = "aisstream", aisVessels = [], aisPolledAt = 0;
      let aisSrc = { state: "ok", stalled: false, quiet_s: 1, heartbeat: { name: "Boston Harbor", quiet_s: 1 } };
      let aisKoStale = false, aisKoBlind = false, aisTorn = false, aisKoNote = "0 AIS contacts modeled";
      let aisArea = null;
      ${/^const TRAFFIC_PREFIX = [^\n]*/m.exec(H)[0]} ${/^let trafficSaid = [^\n]*/m.exec(H)[0]}
      ${/^const TRAFFIC_HERE_PREFIX = [^\n]*/m.exec(H)[0]} ${/^const TRAFFIC_HERE_BANNER = [^\n]*/m.exec(H)[0]}
      ${/^let trafficHereUp = [^\n]*/m.exec(H)[0]}
      ${/^export (const M_PER_NM = [^;]*;)/m.exec(UNITS)[1]}
      ${["nmFromKm", "nmField", "nmRound"].map((n) => grabIn(UNITS, n)).join("\n")}
      ${/^const TRAFFIC_NOTIFY_MS = [^\n]*/m.exec(H)[0]} ${/^const TRAFFIC_NOTIFY_BANNER = [^\n]*/m.exec(H)[0]}
      ${/^let trafficSince = [^\n]*/m.exec(H)[0]}
      ${/^let aisHeadLogged = [^\n]*/m.exec(H)[0]}
      ${/^let guardLevelLogged = [^\n]*/m.exec(H)[0]}
      ${/^const GUARD_LEVEL_MIN_MS = [^\n]*/m.exec(H)[0]}
      ${/^const AIS_MODEL_MOVE_MS = [^\n]*/m.exec(H)[0]}
      ${grabIn(UNITS, "fmtDur")}
      ${["aisGuardWanted", "trafficSilent", "trafficNotice", "trafficSay", "alertCardTidy", "logGuardLevel", "logAisModel",
         "showBanner", "takeDownBanner", "aisHeard", "aisUnheard", "aisHereSay", "trafficHereBar", "trafficHereNotice",
         "trafficHereSay"].map(grab).join("\n")}
      g.setSrc = (v) => { aisSrc = v; }; g.notifyMs = TRAFFIC_NOTIFY_MS;
      g.setArea = (v) => { aisArea = v; }; g.cardSay = () => aisHereSay(aisUnheard());
      return (run, st, live = true, armed = true) => { S = { run, armed, estop: false }; aisState = st;
        clearance = live ? { m: 400, koFrame: { fromEN: () => null }, level: "clear", why: "nothing within 45 s on the route ahead" } : { m: null };
        g.now += 3000; trafficSay(); logGuardLevel(); logAisModel(); return trafficSilent(); };`)(
      $, g, { error: (...a) => g.errs.push(a.map(String).join(" ")) });
    g.at = (...a) => { const fact = world(...a); return { fact, text: $("#trafficBar").t, shown: $("#trafficBar").style.display, none: $("#alertNone").style.display }; };
    g.banner = () => ($("#encbanner").style.display === "block" ? $("#encbanner").t : "");
    g.banners = () => g.hist.filter((h) => h[0] === "banner" && h[1].indexOf("⚠ TRAFFIC NOT WATCHED FOR ") === 0).map((h) => h[1]);
    g.hereBanners = () => g.hist.filter((h) => h[0] === "banner" && h[1].indexOf("⚠ TRAFFIC NOT HEARD HERE — ") === 0).map((h) => h[1]);
    g.bars = () => g.hist.filter((h) => h[0] === "banner" && h[1].indexOf("TRAFFIC NOT HEARD HERE — ") === 0).map((h) => h[1]);
    return g;
  };
  const G = mkTraffic();
  const heard = G.at("running", "ok"), quietSea = G.at("running", "empty");
  const gone = G.at("running", "stalled"), w0 = G.writes, still = G.at("running", "stalled"), w1 = G.writes, histOne = G.hist.length;
  const paused = G.at("paused", "stalled"), noRun = G.at("idle", "stalled"), noModel = G.at("running", "stalled", false);
  const unarmed = G.at("running", "stalled", true, false);
  G.sup = false; const other = G.at("running", "stalled"); G.sup = true;
  const failing = G.at("running", "error"), backAgain = G.at("running", "ok");
  const WATCH = " · the guard is watching the chart, and only the vessels last heard: keep the lookout for other vessels yourself";
  check("6. A RUN ON A SILENT FEED: the bar stands on the ALERTS card in exact words, written once, in the history once; a "
        + "failing feed says failing; it goes when vessels arrive. Vessels heard, or a feed that is heard with none in range, "
        + "raise nothing",
        () => heard.text === "" && quietSea.text === "" && gone.shown === "block" && gone.none === "none"
              && gone.text === "TRAFFIC NOT WATCHED — aisstream is connected but is sending no vessel reports" + WATCH
              && still.text === gone.text && w1 === w0 && histOne === 1 && G.hist[0][0] === "banner" && G.hist[0][1] === gone.text
              && failing.text === "TRAFFIC NOT WATCHED — aisstream is failing" + WATCH
              && backAgain.text === "" && backAgain.shown === "none" && backAgain.none === "" && !G.errs.length,
        () => JSON.stringify({ gone, histOne, w0, w1, failing, backAgain, errs: G.errs }));
  check("6b. paused, it stands; with no run, with no model (GUARD OFF says it), disarmed, or on a tab not in charge, it does not",
        () => paused.text === gone.text && noRun.text === "" && noModel.text === "" && unarmed.text === "" && unarmed.fact === null
              && other.text === "" && other.fact === "silent",
        () => JSON.stringify({ paused, noRun, noModel, unarmed, other }));
  const onS = grab("onState");
  check("6c. WIRED: onState asks it on every frame right after GUARD OFF; the bar is in the ALERTS card once, hidden until shown",
        () => /guardOffSay\(\);[^\n]*\n\s*if\(typeof trafficSay === "function"\) trafficSay\(\);/.test(onS)
              && (H.match(/id="trafficBar"/g) || []).length === 1 && /\.trafficbar\{[^}]*display:none;\}/.test(H)
              && H.indexOf('id="trafficBar"') > H.indexOf('id="alertBody"') && H.indexOf('id="trafficBar"') < H.indexOf('id="alertNone"'),
        () => "");
  G.posts.length = 0;
  G.at("running", "ok"); G.at("running", "stalled"); G.at("running", "stalled"); G.at("running", "ok");
  const rungs = G.posts.filter((p) => p[0] === "guard_level").map((p) => [p[1].level, p[1].traffic]);
  const models = G.posts.filter((p) => p[0] === "ais_model").map((p) => [p[1].stale, p[1].silent]);
  check("7. THE RECORD: the rung stays the ladder's own and carries the silence, posted as it begins and as it ends, not between; "
        + "the AIS model's record the same, and not called stale",
        () => JSON.stringify(rungs) === '[["clear","silent"],["clear",null]]' && JSON.stringify(models) === '[[false,"silent"],[false,null]]',
        () => JSON.stringify({ rungs, models }));

  // ── 8. AFTER 15 MIN, THE OPERATOR IS TOLD - AND NOTHING IS COMMANDED (the corrective plan of 2026-12-21, item 3).
  const MIN = 60 * 1000, NOTICE_TAIL = "The guard is watching the chart, and only the vessels last heard. Nothing has been "
    + "commanded: keep the lookout for other vessels yourself.";
  const N = mkTraffic();
  N.setSrc({ state: "ok", stalled: true, quiet_s: 70, stall_retries: 1, heartbeat: { name: "Boston Harbor", quiet_s: 70 } });
  N.at("running", "stalled");                                   // the bar goes up: the 15 min begin
  N.now += 15 * MIN - 3000 - 1; N.at("running", "stalled");     // 1 ms short of 15 min
  const justShort = { n: N.banners().length, slot: N.banner() };
  N.at("running", "stalled");                                   // 15 min (and 3 s)
  const at15 = { n: N.banners().length, slot: N.banner() };
  N.now += 5 * MIN; N.at("running", "stalled"); N.at("paused", "stalled");
  const at20 = { n: N.banners().length, hist: N.hist.length };
  N.at("running", "empty");                                     // the feed heard again, the operating area empty
  const back = { n: N.banners().length, slot: N.banner(), notes: N.notes.slice() };
  N.at("running", "stalled"); N.now += 14 * MIN; N.at("running", "stalled");
  const second14 = N.banners().length;
  N.now += MIN; N.at("running", "stalled");
  const second15 = N.banners().length;
  check("8. AFTER 15 MIN OF TRAFFIC NOT WATCHED THE OPERATOR IS TOLD, ONCE: no banner 1 ms short of 15 min; at 15 min the "
        + "banner in exact words, naming the feed and its heartbeat, in the history once; not again at 20 min or paused; the "
        + "feed heard again lifts it, with a note saying so; the next episode has its own 15 min",
        () => N.notifyMs === 15 * MIN && justShort.n === 0 && justShort.slot === ""
              && at15.n === 1 && at15.slot === "⚠ TRAFFIC NOT WATCHED FOR 15 MIN — aisstream is connected but has sent no "
                 + "vessel report, from the operating area or from Boston Harbor, its heartbeat: the feed has stopped. " + NOTICE_TAIL
              && at20.n === 1 && back.n === 1 && back.slot === ""
              && JSON.stringify(back.notes) === JSON.stringify(["TRAFFIC WATCHED AGAIN — aisstream: vessel reports arriving, "
                 + "after 20 min without."])
              && second14 === 1 && second15 === 2 && !N.errs.length,
        () => JSON.stringify({ justShort, at15, at20, back, second14, second15, errs: N.errs }));
  const FL = mkTraffic();
  FL.setSrc({ state: "error", note: "aisstream: Api Key Is Not Valid" });
  FL.at("running", "error"); FL.now += 15 * MIN; FL.at("running", "error");
  const failing15 = FL.banner();
  FL.at("idle", "error");                                         // the run ended, the feed still failing
  const ended = { slot: FL.banner(), notes: FL.notes.slice(), n: FL.banners().length };
  const NH = mkTraffic();
  NH.setSrc({ state: "ok", stalled: true, quiet_s: 70 });         // a service with no heartbeat
  NH.at("running", "stalled"); NH.now += 15 * MIN; NH.at("running", "stalled");
  const plain15 = NH.banner();
  check("8b. A FAILING FEED says failing; a feed with no heartbeat says no more than it knows; the run ending lifts the "
        + "banner without saying the feed is back",
        () => failing15 === "⚠ TRAFFIC NOT WATCHED FOR 15 MIN — aisstream is failing. " + NOTICE_TAIL
              && plain15 === "⚠ TRAFFIC NOT WATCHED FOR 15 MIN — aisstream is connected but has sent no vessel report. " + NOTICE_TAIL
              && ended.slot === "" && ended.notes.length === 0 && ended.n === 1 && !FL.errs.length && !NH.errs.length,
        () => JSON.stringify({ failing15, plain15, ended, errs: FL.errs.concat(NH.errs) }));
  const GAP = mkTraffic();
  GAP.setSrc({ state: "ok", stalled: true, quiet_s: 70, heartbeat: { name: "Boston Harbor", quiet_s: 70 } });
  GAP.at("running", "stalled"); GAP.now += 10 * MIN; GAP.at("running", "stalled");
  GAP.at("running", "stalled", false);                             // the model gone: GUARD OFF stands instead, this bar goes down
  GAP.at("running", "stalled"); GAP.now += 10 * MIN; GAP.at("running", "stalled");
  const gap10 = GAP.banners().length;
  GAP.now += 5 * MIN; GAP.at("running", "stalled");
  const gap15 = GAP.banners().length;
  const sayFns = grab("trafficSay") + grab("trafficNotice");
  check("8c. CONTINUOUS MEANS THE BAR'S OWN 15 MIN: a bar that went down (the model gone) starts the clock over - nothing at "
        + "10 min after it, the notice at 15; AND IT IS NOTIFY ONLY: neither function sends, posts or commands anything",
        () => gap10 === 0 && gap15 === 1
              && !/\b(cmd|sendSpeed|sendCmd|doHold|doRTH|doGoTo|holdHere|fetch|post)\s*\(/.test(sayFns),
        () => JSON.stringify({ gap10, gap15 }));

  // ── 9. AN EMPTY RANGE WITH A LIVE FEED IS A CLEAR SEA, NOT A FAULT.
  const E9 = mkTraffic();
  E9.at("running", "empty"); E9.now += 30 * MIN; const empty30 = E9.at("running", "empty");
  const PW = mkWorld();
  const live = { state: "ok", stalled: false, quiet_s: 2, stall_retries: 0, stall_wait_s: 0, note: "connected",
                 heartbeat: { name: "Boston Harbor", box: [-71.1, 42.25, -70.8, 42.42], reports: 812, quiet_s: 2 } };
  PW.answer = answer({ aisstream: live }, []);
  await PW.api.poll(); await PW.api.poll();
  const poll9 = { state: PW.api.state(), stall: PW.api.stall(), banners: PW.banners.length, heard: PW.api.heard() };
  check("9. NO CONTACT IN RANGE WHILE THE FEED IS HEARD: the poll reads 'empty' - heard, no stall, no alert - and a run on it "
        + "half an hour long stands no TRAFFIC NOT WATCHED bar and no notice, and records nothing as silent",
        () => poll9.state === "empty" && poll9.stall === null && poll9.banners === 0 && poll9.heard === true
              && empty30.fact === null && empty30.text === "" && E9.banners().length === 0 && E9.hist.length === 0
              && E9.posts.every((p) => !(p[1] && (p[1].traffic || p[1].silent))),
        () => JSON.stringify({ poll9, empty30, hist: E9.hist, posts: E9.posts.map((p) => [p[0], p[1].traffic, p[1].silent]) }));
  const heardFn = new Function(grabIn(UNITS, "fmtDur") + "\n" + grab("aisFeedHeard") + "\nreturn aisFeedHeard;")();
  const words9 = [heardFn(live), heardFn({ quiet_s: 3 }), heardFn({ quiet_s: 40, heartbeat: { name: "Rotterdam", quiet_s: null } }),
                  heardFn({ quiet_s: null }), heardFn(null)];
  const R9 = grab("renderAisTable");
  check("9b. THE EMPTY CARD SAYS THE FEED IS LIVE: when it and its heartbeat were last heard, by the service's clocks "
        + "(aisFeedHeard), in the 'empty' branch only",
        () => JSON.stringify(words9) === JSON.stringify(["feed heard under a minute ago · heartbeat Boston Harbor under a minute ago",
                                                         "feed heard under a minute ago",
                                                         "feed heard 1 min ago · heartbeat Rotterdam not heard yet", "", ""])
              && /stNote=\[srcLbl, inner, aisState==="empty" \? aisFeedHeard\(aisSrc\) : ""\]\.filter\(Boolean\)\.join\(" · "\);/.test(R9),
        () => JSON.stringify(words9));

  // ── 10. THE RECONNECTS' WAIT, as the service serves it
  const noteFn = new Function(grabIn(UNITS, "fmtDur") + "\n" + grab("aisStallNote") + "\nreturn aisStallNote;")();
  const notes10 = [noteFn({ name: "aisstream", quiet_s: 3600, retries: 5, wait_s: 900 }),
                   noteFn({ name: "aisstream", quiet_s: 90, retries: 0 })];
  check("10. THE CARD'S NOTE SAYS THE WAIT IN FORCE (stall_wait_s, at its 15 min cap after five tries), and with no wait "
        + "served, that it grows",
        () => JSON.stringify(notes10) === JSON.stringify(["no vessel report for 1 h · reconnecting after 15 min (5 so far)",
                                                          "no vessel report for 2 min · reconnecting with a growing wait"]),
        () => JSON.stringify(notes10));

  // ── 11. HER OWN WATER NOT HEARD. The feed is live - its heartbeat, 80 km off, keeps it from reading stalled - and the
  // console's answer says that no vessel has reported within 10 nm of her in 15 min (asv_console.py _ais_heard_here,
  // tests/ais_heard.py). Nothing can tell that from a clear sea, so it is said as what it is, and commands nothing.
  const block = (unheard, more = {}) => Object.assign({ km: 18.52, window_s: 900, age_s: null, listen_s: 5000, unheard }, more);
  const seaArea = (unheard, more = {}) => Object.assign({ mode: "sea", show_km: 9.26, collected: 25, shown: 0, nearest_km: 81.9,
                                                          heard: block(unheard) }, more);
  const HERE_BAR = "TRAFFIC NOT HEARD HERE — aisstream is live, but no vessel has reported within 10 nm of her in 15 min · "
    + "a clear sea, or water no receiver hears: the guard cannot tell which, so keep the lookout for other vessels yourself";
  const HERE_BANNER = "⚠ TRAFFIC NOT HEARD HERE — aisstream is live, but no vessel has reported within 10 nm of her in the "
    + "last 15 min; the nearest vessel it holds is 44 nm off. That is a clear sea, or water that no receiver hears, and "
    + "the guard cannot tell which. Nothing has been commanded: keep the lookout for other vessels yourself.";
  const U = mkTraffic();
  const before = U.at("running", "empty");                       // no block yet: an empty range on a live feed, as in 9
  U.setArea(seaArea(null)); const unknown = U.at("running", "empty");
  U.setArea(seaArea(false)); const heardHere = U.at("running", "empty");
  U.setArea(seaArea(true));
  const up11 = U.at("running", "empty"), w11 = U.writes, slot11 = U.banner();
  const still11 = U.at("running", "empty"), w11b = U.writes;
  const shownToo = U.at("running", "ok");                        // vessels on the card beyond the radius: said all the same
  check("11. A RUN ON WATER THAT IS NOT HEARD: the bar stands on the ALERTS card in exact words, written once and in the "
        + "history once, and ONE banner says it at once in exact words with the nearest vessel held - the quarter hour is "
        + "already in the fact; with vessels on the card beyond the radius it stands too. No block, 'not known' and "
        + "'heard' raise nothing",
        () => before.text === "" && unknown.text === "" && unknown.fact === null && heardHere.text === "" && heardHere.fact === null
              && up11.fact === "unheard" && up11.text === HERE_BAR && up11.shown === "block" && up11.none === "none"
              && still11.text === HERE_BAR && w11b === w11 && shownToo.text === HERE_BAR
              && slot11 === HERE_BANNER && U.bars().length === 1 && U.hereBanners().length === 1
              && U.banners().length === 0 && !U.errs.length,
        () => JSON.stringify({ before, unknown, heardHere, up11, slot11, bars: U.bars().length, here: U.hereBanners().length, errs: U.errs }));
  const paused11 = U.at("paused", "empty"), noRun11 = U.at("idle", "empty"), slotIdle = U.banner();
  const again11 = U.at("running", "empty"), afterSecond = { bars: U.bars().length, banners: U.hereBanners().length, slot: U.banner() };
  const noModel11 = U.at("running", "empty", false), unarmed11 = U.at("running", "empty", true, false);
  U.sup = false; const other11 = U.at("running", "empty"); U.sup = true;
  check("11b. paused, it stands; with no run it goes and its banner with it; THE NEXT RUN IN THE SAME UNHEARD WATER STANDS "
        + "THE BAR AGAIN - in the history again - AND RAISES NO SECOND BANNER; with no model (GUARD OFF says it), disarmed, "
        + "or on a tab not in charge, nothing",
        () => paused11.text === HERE_BAR && noRun11.text === "" && slotIdle === ""
              && again11.text === HERE_BAR && afterSecond.bars === 2 && afterSecond.banners === 1 && afterSecond.slot === ""
              && noModel11.text === "" && unarmed11.text === "" && unarmed11.fact === null
              && other11.text === "" && other11.fact === "unheard",
        () => JSON.stringify({ paused11, noRun11, slotIdle, again11, afterSecond, noModel11, unarmed11, other11 }));
  const K = mkTraffic();
  K.setArea(seaArea(true)); K.at("running", "empty");
  K.setArea(seaArea(null)); const gap = K.at("running", "empty"), gapNotes = K.notes.length;
  K.setArea(seaArea(true)); K.at("running", "empty");
  const afterGap = { banners: K.hereBanners().length, bars: K.bars().length, notes: K.notes.length };
  K.setArea(seaArea(false, { nearest_km: 3.2 })); const heardAgain = K.at("running", "empty");
  const notesHeard = K.notes.slice(), slotHeard = K.banner();
  K.at("running", "empty");                                       // heard still: the note is not said twice
  const notesOnce = K.notes.length;
  K.setArea(seaArea(true)); K.at("running", "empty");
  const second = { banners: K.hereBanners().length, slot: K.banner() };
  check("11c. 'NOT KNOWN' TAKES THE BAR DOWN AND ENDS NOTHING: no note, and when it is not heard again there is no second "
        + "banner. A VESSEL HEARD THERE AGAIN lifts the bar and says so in a note, once; after that her water going "
        + "unheard is a new spell, with its own banner",
        () => gap.text === "" && gap.fact === null && gapNotes === 0
              && afterGap.banners === 1 && afterGap.bars === 2 && afterGap.notes === 0
              && heardAgain.text === "" && slotHeard === ""
              && JSON.stringify(notesHeard) === JSON.stringify(["TRAFFIC HEARD HERE AGAIN — aisstream: a vessel has reported "
                 + "within 10 nm of her."])
              && notesOnce === 1 && second.banners === 2 && second.slot === HERE_BANNER && !K.errs.length,
        () => JSON.stringify({ gap, gapNotes, afterGap, heardAgain, notesHeard, notesOnce, second, errs: K.errs }));
  const Q = mkTraffic();
  Q.setArea(seaArea(true)); Q.at("running", "empty"); Q.at("idle", "empty");          // told, and the run over
  Q.setArea(seaArea(false)); Q.at("idle", "empty");
  const idleNote = Q.notes.slice();
  const L = mkTraffic();
  L.setArea(Object.assign(seaArea(true), { mode: "lake", name: "Lake Erie", nearest_km: undefined }));
  L.at("running", "ok");
  const lakeBanner = L.banner();
  const FE = mkTraffic();
  FE.setArea(seaArea(true)); FE.at("running", "empty");                               // told
  FE.setArea(seaArea(false));                        // a vessel reported there, and then every source failed
  const failingBar = FE.at("running", "error"), failingNotes = FE.notes.length;
  FE.at("running", "ok");
  const liveNotes = FE.notes.slice();
  check("11d. the note that her water is heard again is said with no run in progress too (it closes what the banner "
        + "opened); it waits for a live feed's answer - while the feed is failing the bar says that, and the note is "
        + "not said until the feed is live; and where the console gives no nearest vessel - a lake - the banner says "
        + "no more than it knows",
        () => JSON.stringify(idleNote) === JSON.stringify(["TRAFFIC HEARD HERE AGAIN — aisstream: a vessel has reported "
                 + "within 10 nm of her."])
              && failingBar.fact === "error" && failingBar.text.indexOf("TRAFFIC NOT WATCHED — ") === 0 && failingNotes === 0
              && JSON.stringify(liveNotes) === JSON.stringify(idleNote)
              && lakeBanner === HERE_BANNER.replace("; the nearest vessel it holds is 44 nm off", ""),
        () => JSON.stringify({ idleNote, failingBar, failingNotes, liveNotes, lakeBanner }));
  const FS = mkTraffic();
  FS.setSrc({ state: "ok", stalled: true, quiet_s: 70, heartbeat: { name: "Boston Harbor", quiet_s: 70 } });
  FS.setArea(seaArea(true));                                       // the block of the last answer before the feed went dry
  const silentFirst = FS.at("running", "stalled");
  FS.now += 15 * MIN; FS.at("running", "stalled");
  const silentNotice = FS.banner().indexOf("⚠ TRAFFIC NOT WATCHED FOR 15 MIN — ") === 0;
  FS.setSrc({ state: "ok", stalled: false, quiet_s: 1, heartbeat: { name: "Boston Harbor", quiet_s: 1 } });
  const thenHere = FS.at("running", "empty");
  const turn = { notes: FS.notes.slice(), slot: FS.banner(), feedBanners: FS.banners().length, hereBanners: FS.hereBanners().length };
  const backSilent = FS.at("running", "stalled"), slotSilent = FS.banner();
  check("11e. THE FEED'S OWN SILENCE COMES FIRST: stalled, the bar says the feed is silent whatever the last answer said of "
        + "her water. When the feed is heard again over unheard water, its notice is lifted with its note and this banner "
        + "goes up; and if the feed goes dry again the bar is the feed's and this banner comes down",
        () => silentFirst.fact === "silent" && silentFirst.text.indexOf("TRAFFIC NOT WATCHED — ") === 0 && silentNotice
              && thenHere.fact === "unheard" && thenHere.text === HERE_BAR && turn.slot === HERE_BANNER
              && turn.feedBanners === 1 && turn.hereBanners === 1
              && JSON.stringify(turn.notes) === JSON.stringify(["TRAFFIC WATCHED AGAIN — aisstream: vessel reports arriving, "
                 + "after 15 min without."])
              && backSilent.fact === "silent" && backSilent.text.indexOf("TRAFFIC NOT WATCHED — ") === 0 && slotSilent === ""
              && !FS.errs.length,
        () => JSON.stringify({ silentFirst, silentNotice, thenHere, turn, backSilent, slotSilent, errs: FS.errs }));
  const RC = mkTraffic();
  RC.setArea(seaArea(false)); RC.at("running", "ok");
  RC.setArea(seaArea(true)); RC.at("running", "empty"); RC.at("running", "empty");
  RC.setArea(seaArea(false)); RC.at("running", "ok");
  const rungs11 = RC.posts.filter((p) => p[0] === "guard_level").map((p) => [p[1].level, p[1].traffic]);
  const models11 = RC.posts.filter((p) => p[0] === "ais_model").map((p) => [p[1].stale, p[1].silent]);
  const hereFns = ["trafficHereSay", "trafficHereBar", "trafficHereNotice", "aisUnheard", "aisHereSay"].map(grab).join("\n");
  check("11f. THE RECORD: the rung stays the ladder's own and carries 'unheard', posted as it begins and as it ends, not "
        + "between; the AIS model's record the same. AND IT IS NOTIFY ONLY: none of its functions sends, posts or commands",
        () => JSON.stringify(rungs11) === '[["clear",null],["clear","unheard"],["clear",null]]'
              && JSON.stringify(models11) === '[[false,null],[false,"unheard"],[false,null]]'
              && !/\b(cmd|sendSpeed|sendCmd|doHold|doRTH|doGoTo|holdHere|fetch|post)\s*\(/.test(hereFns),
        () => JSON.stringify({ rungs11, models11 }));
  // the poll hands the console's block to the page whole, and only a poll a live feed answered may say it
  const PU = mkWorld();
  const liveSrc = { state: "ok", stalled: false, quiet_s: 2, stall_retries: 0, stall_wait_s: 0, listen_s: 5000, note: "connected" };
  const withArea = (sources, vessels, area) => Object.assign(answer(sources, vessels), { area });
  PU.answer = withArea({ openwaters: liveSrc }, [], seaArea(true));
  await PU.api.poll();
  const polled = { state: PU.api.state(), unheard: PU.api.unheard() };
  PU.answer = withArea({ openwaters: liveSrc }, [], seaArea(null));
  await PU.api.poll();
  const polledUnknown = PU.api.unheard();
  PU.answer = withArea({ openwaters: dry(72, 1) }, [], seaArea(true));
  await PU.api.poll();
  const polledStalled = { state: PU.api.state(), unheard: PU.api.unheard() };
  PU.answer = Object.assign(withArea({ openwaters: liveSrc }, [], seaArea(true)), { ok: false });
  await PU.api.poll();
  const polledOffline = { state: PU.api.state(), unheard: PU.api.unheard() };
  check("11g. THE POLL: the answer's block reaches the page whole; 'not known' is null; and a poll that a live feed did "
        + "not answer - stalled, or the service offline - says nothing of her water whatever block it carries",
        () => polled.state === "empty" && JSON.stringify(polled.unheard) === JSON.stringify(block(true))
              && polledUnknown === null && polledStalled.state === "stalled" && polledStalled.unheard === null
              && polledOffline.state === "offline" && polledOffline.unheard === null,
        () => JSON.stringify({ polled, polledUnknown, polledStalled, polledOffline }));
  const C11 = mkTraffic();
  C11.at("running", "empty");
  const cardNone = C11.cardSay();
  C11.setArea(seaArea(true)); C11.at("running", "empty");
  const cardSays = C11.cardSay();
  C11.setArea(seaArea(true, { heard: block(true, { km: 8, window_s: 1800 }) })); C11.at("running", "empty");
  const cardOther = C11.cardSay();
  const R11 = grab("renderAisTable");
  check("11h. THE CARD SAYS IT at the end of its status line, in exact words from the console's own radius and window, in "
        + "the empty branch and in the one with vessels shown; and nothing while her water is heard",
        () => cardNone === "" && cardSays === "none heard within 10 nm in 15 min: a clear sea, or water no receiver hears"
              && cardOther === "none heard within 4.3 nm in 30 min: a clear sea, or water no receiver hears"
              && /stNote=\[stNote, aisHereSay\(aisUnheard\(\)\)\]\.filter\(Boolean\)\.join\(" · "\);/.test(R11)
              && /stNote=\[srcLbl, nearest\?\("nearest "\+nearest\):"", aisHereSay\(aisUnheard\(\)\)\]\.filter\(Boolean\)\.join\(" · "\);/.test(R11),
        () => JSON.stringify({ cardNone, cardSays, cardOther }));
  const PB = fs.readFileSync(path.join(ROOT, "static", "playback.html"), "utf8").split("\r\n").join("\n");
  const rowFn = new Function("const numOr = (v) => (v == null || !isFinite(+v) ? null : +v);\n" + grabIn(PB, "fmtGuardLevel")
                             + "\nreturn fmtGuardLevel;")();
  const rows11 = [rowFn({ level: "clear", traffic: "unheard" }), rowFn({ level: "clear", traffic: "silent" }),
                  rowFn({ level: "clear", traffic: "error" }), rowFn({ level: "clear", traffic: null })];
  check("11i. THE PLAYBACK PAGE'S ROW names it, and still tells a silent feed from a failing one",
        () => JSON.stringify(rows11) === JSON.stringify([
          "CLEAR · traffic not heard here (a clear sea, or water no receiver hears)",
          "CLEAR · traffic not watched (AIS silent)", "CLEAR · traffic not watched (AIS failing)", "CLEAR"]),
        () => JSON.stringify(rows11));

  console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();
