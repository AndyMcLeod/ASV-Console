// tests/command_source.js - every order says who gave it: the source and the reason of every command the page sends.
//
// THE FAULT (the plan of 2026-12-12, L1). Every /api/cmd/* POST leaves the page by one door, cmd(path, body), and about
// half of them are the console's own - the speed governor, the clearance guard's rungs, the end-of-plan chain, the
// low-fuel monitor, the passage, the hold's upkeep, the launch grant, the held resumes, the AIS way round, a speed sent
// again. In a recording the operator's orders and the console's read the same: a reader could not tell a Stop pressed
// from a Stop the launch grant made.
//
// THE REPAIR. cmd(path, body, issuer) - `issuer` = {src, why} - sends the source and the reason as two REQUEST HEADERS,
// X-ASV-Src and X-ASV-Why, never in the body; the console records them beside the tab (asv_console.py _order_source,
// tests/post_json.py 17, tests/target_record.py 22c) and acts on neither. The source is one token of a CLOSED LIST:
//   operator  - an operator's own press, sent inside its handler (at once, or after awaiting that press's own planning)
//   governor, guard, passage, chain, fuel, ais, hold, lock, grant, resume, resend - the console's own, sent later by itself
// and none at all where nobody named one, which the console records as "unknown": a missed site reads unknown, NEVER
// operator. ("lock" is on the list and no site sends it: every leg of a lock transit goes on an operator's press on the
// lock bar - TRANSIT THE LOCK, GATE OPEN - GO IN, FAR GATE OPEN - GO ON, CANCEL - and nothing in lockTick sends.)
//
// WHAT IS HELD HERE:
//   1-7   THE DOOR, cmd() lifted and driven over a fetch stub: the two headers, all ASCII, the reason decoding to itself;
//         none without a source; a token off the list sends none; the reason cut by CODE POINTS (a cut through a
//         surrogate pair made encodeURIComponent throw); a reason that cannot be encoded loses only itself; a getter
//         that throws costs neither the other header nor the command; the list itself
//   8     A SPEED SENT AGAIN is the console's own order, "resend", naming whose order it repeats and how many times
//   9     doRTH reads its source from NAMED options - the chain's, the low-fuel monitor's, a press's own - and a doRTH
//         handed a click Event names none (recorded unknown, never operator)
//   10    EVERY CALL OF THE FOUR DOORS (cmd, routeCmd, commandSpeed, sendSpeed) in the page, with the source it carries -
//         an EXACT list, so a new site that carries none, or a site whose source changes, fails here until it is decided
//   11    EVERY CALL OF A FUNCTION THAT TAKES ITS SOURCE FROM ITS CALLER (doGoTo, doUpload, doTransit, doRTH, sailSend,
//         sailPassage, standDownEnd), with the source it is handed - the same exact list
//   12    the three buttons wired straight to a function are arrows now, each handing the operator's press; and the
//         sources the page uses are the list's
//   13    the start's supervisor_release (the stand-down's own flag, in the BODY) and the source are two facts: every
//         start that sends the flag is the operator's - and a source never rides in a body
//   14    a reason is made of rungs, roles, distances and section numbers - never a charted feature's or a contact's name
//   15    EVERY REASON'S WORDING, an exact list: what a reader of a recording sees beside the source is the reason, so one
//         reworded, or a new one, fails here until it is decided
//
// WHERE THE REST LIVES. The reasons each world composes are driven where that world already runs: the governor's in
// tests/speed_modes.js 5c and 6b and tests/speed_zones.js 5k (the zone's), the guard's rungs in tests/clearance_guard.js
// 15v2, the hold's upkeep in tests/hold_point.js 21g and tests/passage_sail.js 16j2, the passage's sections and their end
// clauses in tests/passage_sail.js 19, the held survey's RESUME in tests/guard_resume.js 9b, the AIS way round and the
// held legs in tests/ais_avoid.js 3g, 7c, 17c3, 23c2, 23f2, 23g3 and 30k. Playback's row is tests/playback_cards.js 9e;
// the console's record, tests/post_json.py 17 and tests/target_record.py 22c; the run note's clause,
// tests/run_link_control.py 24.
//
// PROVEN BY MUTATION (2026-12-13, a sidecar page, one change at a time; each line: the mutant -> the checks it failed here):
//   the headers not sent -> 1, 3, 4, 5, 6, 9 · the reason not encoded -> 1, 4, 5 · cut by UTF-16 units -> 4 · the source's
//   header built outside its try -> 6 · the reason built first inside the source's try -> 5, 6 · an absent source sent as
//   operator -> 2, 3, 9 · any token sent -> 3, 7 · the re-send's source dropped -> 8, 10, 12, 14 · the re-send claiming
//   the first order's source -> 8, 10, 12 · the want keeping no source -> 8 · sendSpeed or commandSpeed not handing the
//   source on -> 8, 10 · the governor's, the zone's and the guard's hold tagged operator -> 10 · the chain's and the
//   low-fuel RTH tagged operator -> 9, 12 · the passage's next section tagged operator -> 11 · doRTH reading any first
//   argument as the chain's -> 9 · the STOP site untagged, and a new untagged site -> 10 · the RTH button wired straight
//   again -> 11, 12 · the console's own resume start sending supervisor_release, and the console's own survey resume
//   tagged operator -> 13 · the deviation's reason built from the feature's kind -> 14.
//   And one word changed in each reason a reader of a recording sees, one at a time -> 15, every one; the ones no world
//   drives (a press's own name, the governor's corner and slower-leg-ahead clauses, the guard's start, corridor-hold and
//   high-speed reasons, the console's own way round a held survey, the held leg's hold-back) are held by 15 alone.
//
//   node tests/command_source.js      # exit 0 = pass, 1 = fail   (stdlib Node)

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

// ASV_HTML points this at a SIDECAR copy for a mutation run (tests/precommit_hook.py check 8).
const H = fs.readFileSync(process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html"), "utf8");

let fails = 0, ran = 0;
async function check(name, cond, detail) {
  ran++;
  let ok = false, d = detail;
  try { ok = !!(await cond()); if (typeof d === "function") d = d(); }
  catch (e) { d = "THREW " + (e && e.message ? e.message : e); }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (d ? "   [" + d + "]" : ""));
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
function grabDecl(name) {
  for (const kw of ["const ", "let "]) {
    const i = H.indexOf(kw + name + " =");
    if (i >= 0) return H.slice(i, H.indexOf(";", i) + 1);
  }
  throw new Error("test setup: declaration " + name + " not found (renamed?)");
}

// THE CLOSED LIST, as the brief and the console's rule have it (asv_console.py _SRC_TOKEN_RE takes any token of that
// shape; the page sends only these). Check 7 reads cmd()'s own copy against it.
const LIST = ["operator", "governor", "guard", "passage", "chain", "fuel", "ais", "hold", "lock", "grant", "resume", "resend"];

// ── the door, lifted ─────────────────────────────────────────────────────────────────────────────────────────────
// cmd() over a fetch that records what it was handed and answers as the console does (a state with a note). Its other
// names: the supervising tab (this world IS it), the label and the history it writes, the bound. All the page's own but
// the stand-ins for the network and the history.
function door(o = {}) {
  const w = { posts: [], actions: [], notes: [], answer: o.answer };
  const src = [
    "let S = {note: ''};",
    "const supervising = () => true, SUPERVISES = true, VIEW_PORT_SAY = '', CLIENT_ID = 'tab-0123456789';",
    grabDecl("SUPERVISOR_ANY"), grabDecl("CMD_TIMEOUT_MS"),
    "const recordAction = (k, l, s) => w.actions.push([k, l, s]), showNote = (t) => w.notes.push(t);",
    "const fetch = async (p, opts) => { w.posts.push({path: p, opts}); return {ok: true, status: 200,"
      + " json: async () => (w.answer || {ok: true, state: {note: 'done: ' + p}})}; };",
    grab("cmdLabel"), grab("cmd"),
    "return {cmd};",
  ].join("\n");
  w.api = new Function("w", src)(w);
  return w;
}
const hdrs = (w, i = 0) => (w.posts[i] && w.posts[i].opts && w.posts[i].opts.headers) || {};
const isAscii = (s) => typeof s === "string" && /^[\x20-\x7e]*$/.test(s);
const cps = (s) => Array.from(s).length;

(async () => {
  console.log("Every order says who gave it:");

  // 1. a listed source, and a reason with a character outside ASCII
  const WHY1 = "arrival lead 92 m — drift-in";
  const W1 = door();
  const r1 = await W1.api.cmd("/api/cmd/speed", { speed: "low" }, { src: "governor", why: WHY1 });
  const h1 = hdrs(W1), b1 = W1.posts[0] && W1.posts[0].opts.body;
  await check("1. A SOURCE ON THE LIST GOES AS X-ASV-Src, and the reason as X-ASV-Why - all ASCII, decoding to the reason "
              + "itself - beside the tab's own X-ASV-Client and the JSON label; the BODY is the body, holding neither",
    () => h1["X-ASV-Src"] === "governor" && isAscii(h1["X-ASV-Why"]) && decodeURIComponent(h1["X-ASV-Why"]) === WHY1
          && h1["X-ASV-Client"] === "tab-0123456789" && h1["Content-Type"] === "application/json"
          && b1 === JSON.stringify({ speed: "low" }) && !/src|why|issuer|governor/.test(b1)
          && r1 && r1.state && r1.state.note === "done: /api/cmd/speed",
    () => JSON.stringify({ headers: h1, body: b1 }));

  // 2. no source: neither header, and the command goes
  const W2 = door();
  await W2.api.cmd("/api/cmd/stop");
  const W2b = door();
  await W2b.api.cmd("/api/cmd/hold", { hold_clear_m: 12 }, null);
  await check("2. WITH NO SOURCE NEITHER HEADER IS SENT - the console records that order as \"unknown\" - and the command "
              + "goes exactly as before (no source, a null one)",
    () => [W2, W2b].every((w) => w.posts.length === 1 && !("X-ASV-Src" in hdrs(w)) && !("X-ASV-Why" in hdrs(w))
                                  && hdrs(w)["X-ASV-Client"] === "tab-0123456789")
          && W2.posts[0].opts.body === "{}" && W2b.posts[0].opts.body === JSON.stringify({ hold_clear_m: 12 }),
    () => JSON.stringify([hdrs(W2), hdrs(W2b)]));

  // 3. a token off the list
  const OFF = ["pilot", "GOVERNOR", "operator ", " guard", 7, {}, null, undefined, ["operator"], "unknown"];
  const W3 = door();
  for (const s of OFF) await W3.api.cmd("/api/cmd/stop", undefined, { src: s, why: "w" });
  await check("3. A TOKEN OFF THE LIST SENDS NO SOURCE - another word, an upper-case one, one padded with a space, a "
              + "number, an object, nothing, a list holding a listed word, and \"unknown\" itself (the console's word for "
              + "none, never the page's) - the reason still goes, and so does every command",
    () => W3.posts.length === OFF.length && W3.posts.every((p, i) => !("X-ASV-Src" in p.opts.headers)
                                                                     && p.opts.headers["X-ASV-Why"] === "w"),
    () => JSON.stringify(W3.posts.map((p) => p.opts.headers["X-ASV-Src"] || null)));

  // 4. the cut, by code points
  const SHIP = "\u{1F6A2}";
  const edge = "a".repeat(159) + SHIP + "tail", many = SHIP.repeat(300);
  const W4 = door();
  await W4.api.cmd("/api/cmd/stop", undefined, { src: "guard", why: edge });
  await W4.api.cmd("/api/cmd/stop", undefined, { src: "guard", why: many });
  const d4 = [0, 1].map((i) => { try { return decodeURIComponent(hdrs(W4, i)["X-ASV-Why"]); } catch (e) { return null; } });
  await check("4. THE REASON IS CUT BY CODE POINTS, to 160: a character outside the Basic Multilingual Plane straddling "
              + "the cut is kept whole (cut by UTF-16 units it is split, encodeURIComponent throws and the reason is lost), "
              + "and 300 of them go as 160 - all ASCII on the wire",
    () => d4[0] === "a".repeat(159) + SHIP && d4[1] === SHIP.repeat(160) && cps(d4[1]) === 160
          && isAscii(hdrs(W4, 0)["X-ASV-Why"]) && isAscii(hdrs(W4, 1)["X-ASV-Why"]),
    () => JSON.stringify(d4.map((d) => d === null ? null : [cps(d), d.slice(-4)])));

  // 5. a reason that cannot be encoded
  const W5 = door();
  const r5 = await W5.api.cmd("/api/cmd/stop", undefined, { src: "operator", why: "STOP \uD83D" });
  await check("5. A REASON THAT CANNOT BE ENCODED (a lone surrogate) LOSES ONLY ITSELF: the source still goes, the Stop "
              + "goes, and the answer is the console's - not 'network error' for an order that never left",
    () => W5.posts.length === 1 && hdrs(W5)["X-ASV-Src"] === "operator" && !("X-ASV-Why" in hdrs(W5))
          && r5 && r5.state && r5.state.note === "done: /api/cmd/stop" && !W5.notes.some((n) => /network error/.test(n)),
    () => JSON.stringify({ headers: hdrs(W5), answer: r5, notes: W5.notes }));

  // 6. getters that throw
  const W6 = door();
  await W6.api.cmd("/api/cmd/stop", undefined, { src: "operator", get why() { throw new Error("no reason"); } });
  await W6.api.cmd("/api/cmd/stop", undefined, { get src() { throw new Error("no source"); }, why: "STOP" });
  await W6.api.cmd("/api/cmd/stop", undefined, { get src() { throw new Error("x"); }, get why() { throw new Error("y"); } });
  await check("6. EACH HEADER IS BUILT IN A TRY OF ITS OWN: a reason that throws still sends the source, a source that "
              + "throws still sends the reason, and both throwing still send the command - three Stops, three posts",
    () => W6.posts.length === 3 && hdrs(W6, 0)["X-ASV-Src"] === "operator" && !("X-ASV-Why" in hdrs(W6, 0))
          && !("X-ASV-Src" in hdrs(W6, 1)) && hdrs(W6, 1)["X-ASV-Why"] === "STOP"
          && !("X-ASV-Src" in hdrs(W6, 2)) && !("X-ASV-Why" in hdrs(W6, 2))
          && !W6.notes.some((n) => /network error/.test(n)),
    () => JSON.stringify(W6.posts.map((p) => [p.opts.headers["X-ASV-Src"] || null, p.opts.headers["X-ASV-Why"] || null])));

  // 7. the list
  const listIn = (/\[("operator"[^\]]*)\]\s*\.indexOf\(s\) >= 0\) who\["X-ASV-Src"\] = s;/.exec(grab("cmd")) || [])[1];
  const listed = listIn ? JSON.parse("[" + listIn.replace(/\s+/g, " ") + "]") : null;
  await check("7. THE CLOSED LIST cmd() checks a source against is exactly the twelve: operator and the console's eleven",
    () => JSON.stringify(listed) === JSON.stringify(LIST),
    () => JSON.stringify(listed));

  // ── 8. a speed sent again ──────────────────────────────────────────────────────────────────────────────────────
  // commandSpeed and speedReconcile, lifted, over a cmd() that keeps what it is handed. The vessel keeps reporting the
  // speed she had, so the order is re-sent every SPEED_RESEND_MS: each re-send is the console's own, numbered, and names
  // the order it repeats - recorded as the first source's, an order given once and re-sent three times would read as four.
  const sp = (() => {
    const w = { sent: [], now: 1e12 };
    const src = [
      "let S = {armed: true, estop: false, run: 'running', status: {}};",
      grabDecl("SPEED_RESEND_MS"), grabDecl("speedWant"),
      "const makesWayKey = (k) => k, spdTxt = (k) => String(k), isStepKey = () => true, flashNote = () => {}, showBanner = () => {};",
      "const Date = {now: () => w.now};",
      "const cmd = async (p, b, iss) => { w.sent.push({p, b, iss}); return {ok: true, state: {}}; };",
      grab("sendSpeed"), grab("commandSpeed"), grab("speedReconcile"),
      "return {commandSpeed, speedReconcile, S: () => S, MS: SPEED_RESEND_MS};",
    ].join("\n");
    w.api = new Function("w", src)(w);
    return w;
  })();
  const tick = (n) => { for (let i = 0; i < n; i++) { sp.now += sp.api.MS + 1; sp.api.speedReconcile(sp.api.S(), { speed_key: "high" }); } };
  await sp.api.commandSpeed("low", { src: "guard", why: "slow: entry in 30 s" });
  tick(2);
  const guardRun = sp.sent.map((x) => x.iss);
  sp.sent.length = 0;
  await sp.api.commandSpeed("survey");
  tick(1);
  const noneRun = sp.sent.map((x) => x.iss);
  await check("8. A SPEED SENT AGAIN IS THE CONSOLE'S OWN ORDER - \"resend\", numbered, naming the order it repeats and "
              + "its reason (the first send keeps its own source); one first sent with no source is re-sent naming an "
              + "unknown source - never the operator",
    () => guardRun.length === 3 && guardRun[0].src === "guard" && guardRun[0].why === "slow: entry in 30 s"
          && guardRun[1].src === "resend" && guardRun[1].why === "send 2 of the order first sent by guard (slow: entry in 30 s)"
          && guardRun[2].src === "resend" && guardRun[2].why === "send 3 of the order first sent by guard (slow: entry in 30 s)"
          && noneRun.length === 2 && (noneRun[0] == null)
          && noneRun[1].src === "resend" && noneRun[1].why === "send 2 of the order first sent by an unknown source",
    () => JSON.stringify({ guardRun, noneRun }));

  // ── 9. doRTH's source, from named options ────────────────────────────────────────────────────────────────────────
  // doRTH lifted with the page's real cmd(), driven down its no-fix branch (no position: the console drives straight
  // home), which posts the RTH the source was decided for at doRTH's top - so what is asserted is that decision.
  const rth = (opts) => {
    const w = door();
    const src = [
      "let S = {note: '', home: {lat: 43, lon: -70}}, asv = null, planGen = 0, lockTransit = null, rthChainFailed = false;",
      "const supervising = () => true, SUPERVISES = true, VIEW_PORT_SAY = '', CLIENT_ID = 'tab-0123456789';",
      grabDecl("SUPERVISOR_ANY"), grabDecl("CMD_TIMEOUT_MS"),
      "const recordAction = () => {}, showNote = () => {}, showBanner = () => {}, flashNote = () => {}, updateMissionCard = () => {};",
      "const surveyBreakNow = () => null, lockEnd = () => {}, releaseEscapeClaim = () => {};",
      "const fetch = async (p, o) => { w.posts.push({path: p, opts: o}); return {ok: true, status: 200, json: async () => ({ok: true, state: {}})}; };",
      grab("cmdLabel"), grab("cmd"), grab("took"), grab("notTookSay"), grab("doRTH"),
      "return {doRTH};",
    ].join("\n");
    w.api = new Function("w", src)(w);
    return w.api.doRTH(opts).then(() => w);
  };
  const click = { type: "click", isTrusted: true, target: {}, preventDefault() {} };   // what a button wired straight hands
  const R9 = {
    chain: await rth({ chained: true }), fuel: await rth({ why: "LOW FUEL", breakWhy: "fuel" }),
    press: await rth({ issuer: { src: "operator", why: "RTH" } }), event: await rth(click), none: await rth(undefined),
    truthy: await rth({ chained: 1 }),
    // (the End wait, 2026-12-13: the chain fired after one, or with it cut short, says so after its own words - endWaitLets)
    waited: await rth({ chained: true, waited: "after its End wait of 10 min" }),
  };
  const h9 = (k) => hdrs(R9[k]);
  const why9 = (k) => h9(k)["X-ASV-Why"] ? decodeURIComponent(h9(k)["X-ASV-Why"]) : null;
  await check("9. doRTH READS ITS SOURCE FROM NAMED OPTIONS: the end-of-plan chain's (chained: true) is \"chain\" (after an End wait, its word after the chain's), the "
              + "low-fuel monitor's (breakWhy: \"fuel\") \"fuel\", a press's own issuer its own; a click Event - what a "
              + "button wired straight to it hands - and no options name none (unknown), and so does a chained that is "
              + "merely truthy - never the operator",
    () => Object.values(R9).every((w) => w.posts.length === 1 && w.posts[0].path === "/api/cmd/rth")
          && h9("chain")["X-ASV-Src"] === "chain" && why9("chain") === "End of plan RTH, at the end of the plan she flew"
          && h9("waited")["X-ASV-Src"] === "chain" && why9("waited") === "End of plan RTH, at the end of the plan she flew, after its End wait of 10 min"
          && h9("fuel")["X-ASV-Src"] === "fuel" && why9("fuel") === "low fuel at the RTH point"
          && h9("press")["X-ASV-Src"] === "operator" && why9("press") === "RTH"
          && ["event", "none", "truthy"].every((k) => !("X-ASV-Src" in h9(k)) && !("X-ASV-Why" in h9(k))),
    () => JSON.stringify(Object.fromEntries(Object.keys(R9).map((k) => [k, [h9(k)["X-ASV-Src"] || null, why9(k)]]))));

  // ── 10-11. every call site, and the source it carries ───────────────────────────────────────────────────────────
  const { doors, takers } = siteTables(H);
  const DOORS = doorSites(), TAKERS = takerSites();
  const diff = (got, want) => ({ missing: want.filter((r) => !got.includes(r)), extra: got.filter((r) => !want.includes(r)) });
  const d10 = diff(doors, DOORS), d11 = diff(takers, TAKERS);
  await check("10. EVERY CALL OF THE FOUR DOORS - cmd, routeCmd, commandSpeed, sendSpeed - with the source it carries, "
              + "EXACTLY as listed here (" + DOORS.length + " sites): a new one that carries none, or one whose source "
              + "changes, fails until it is decided; the three NONE are no command (the AIS test contact, the ROC)",
    () => doors.length === DOORS.length && !d10.missing.length && !d10.extra.length,
    () => JSON.stringify(d10) + (d10.missing.length || d10.extra.length ? " ALL NOW: " + JSON.stringify(doors) : ""));
  await check("11. EVERY CALL OF A FUNCTION THAT TAKES ITS SOURCE FROM ITS CALLER - doGoTo, doUpload, doTransit, doRTH, "
              + "sailSend, sailPassage, standDownEnd - with what it is handed, EXACTLY as listed here (" + TAKERS.length + ")",
    () => takers.length === TAKERS.length && !d11.missing.length && !d11.extra.length,
    () => JSON.stringify(d11) + (d11.missing.length || d11.extra.length ? " ALL NOW: " + JSON.stringify(takers) : ""));

  // 12. the three buttons, and the sources used
  const C = codeOnly(H);
  const lits = reasonsOf(H);
  const used = [...new Set(lits.flatMap((r) => (r.src.match(/"([a-z_]+)"/g) || []).map((x) => x.slice(1, -1))))].sort();
  await check("12. THE THREE BUTTONS WIRED STRAIGHT TO A FUNCTION ARE ARROWS NOW, each handing the operator's press (a "
              + "function handed the click Event read it as its options); and every source the page names is on the list "
              + "- all but \"lock\", which no site sends (every lock leg is an operator's press on the lock bar)",
    () => /\$\("#b_rth"\)\.onclick = \(\) => doRTH\(\{issuer: \{src: "operator", why: "RTH"\}\}\);/.test(H)
          && /\$\("#b_upload"\)\.onclick = \(\) => doUpload\(\{issuer: \{src: "operator", why: "Upload"\}\}\);/.test(H)
          && /\$\("#tr_follow"\)\.onclick = \(\) => doTransit\(\{issuer: \{src: "operator", why: "Follow the drawn transit"\}\}\);/.test(H)
          && !/\.(onclick|onchange) = (doRTH|doUpload|doTransit|doGoTo|sailPassage|startRun|resumeRun|continueSurvey|reflyStrike);/.test(C)
          && JSON.stringify(used) === JSON.stringify(LIST.filter((s) => s !== "lock").sort()),
    () => JSON.stringify(used));

  // 13. the start's release flag and the source: two facts
  const starts = doors.filter((r) => / \| cmd \| "\/api\/cmd\/start" \| /.test(r));
  const relStarts = siteRows(H).filter((s) => s.callee === "cmd" && s.a[0] === '"/api/cmd/start"' && /SUP_RELEASE/.test(s.a[1] || ""));
  const heldRun = grab("resumeHeldRun");
  const bodies = siteRows(H).filter((s) => s.callee === "cmd" || s.callee === "routeCmd").map((s) => s.a[1] || "");
  await check("13. THE START'S supervisor_release AND ITS SOURCE ARE TWO FACTS: every start that sends the flag (in the "
              + "BODY, as it always was) carries the operator's source - startRun, resumeRun and resumeFromHere by their "
              + "own, the held survey's resume by an issuer that is the console's own (\"resume\") only for the console's "
              + "own try, when the flag is not sent - and no command carries a source in its body",
    () => JSON.stringify(relStarts.map((s) => s.fn)) === JSON.stringify(["startRun", "resumeRun", "resumeFromHere", "resumeHeldRun"])
          && relStarts.every((s) => /^\{src: "operator", why: "[^"]+"\}$/.test(s.a[2] || "") || s.a[2] === "issuer")
          && /const auto = \(opts && opts\.auto\) \|\| null;/.test(heldRun)
          && /const issuer = auto && !\(opts && opts\.manual\)\s*\? \{src: "resume"/.test(heldRun)
          && /: \{src: "operator", why: opts && opts\.around/.test(heldRun)
          && /await cmd\("\/api\/cmd\/start", \(opts && opts\.auto\) \? undefined : SUP_RELEASE, issuer\)/.test(heldRun)
          // (the one start the console gives for a plan a passage was sailed for - startRun's `auto`, at the
          // passage's arrival - carries its caller's source and NOT the flag: a stand-down is never released by it)
          && /opts && opts\.auto \? await cmd\("\/api\/cmd\/start", undefined, opts\.issuer\)/.test(grab("startRun"))
          && starts.length === 6 && bodies.every((b) => !/\b(src|why|issuer)\s*:/.test(b)),
    () => JSON.stringify({ relStarts: relStarts.map((s) => s.fn + " " + (s.a[2] || "").slice(0, 40)), starts }));

  // 14. no names in a reason
  const gov = /const why = ([\s\S]*?);\s*commandedSpeed = want;/.exec(grab("speedGovernor"));
  const grantEnds = callsOf(H, ["stopAtBerth", "standDownEnd"]).map((s) => s.a[0] || "");
  const passWhys = takerRows(H).filter((s) => s.callee === "sailPassage" && s.a[0])
    .map((s) => (/\bwhy:\s*([\s\S]*)\}$/.exec(s.a[0]) || [])[1] || "");
  const exprs = lits.map((r) => r.why).filter((w) => w !== "why").concat(gov ? [gov[1]] : [], grantEnds, passWhys);
  const ids = [...new Set(exprs.flatMap(idsOf))].sort();
  const dId = diff(ids, reasonIds());
  await check("14. A REASON IS MADE OF RUNGS, ROLES, DISTANCES AND SECTION NUMBERS: every name a reason reads - in each "
              + "{src, why} the page hands a door, the governor's own, the launch grant's ends, a long Go-To's passage - "
              + "is one listed here, none a charted feature's or a contact's name (its kind, its name, an MMSI); the "
              + "guard's rung carries the guard's own sentence (a.why: times, meters, the deviation's offset and side)",
    () => lits.length >= 60 && !!gov && grantEnds.length >= 5 && passWhys.length === 2
          && !dId.missing.length && !dId.extra.length,
    () => lits.length + " issuers, " + exprs.length + " reasons; " + JSON.stringify(dId)
          + (dId.missing.length || dId.extra.length ? " ALL NOW: " + JSON.stringify(ids) : ""));

  // 15. every reason's wording. Check 14 holds what a reason may be MADE of; this holds what each one SAYS - every {src, why}
  // the page writes (the source as written, the reason's expression with its spaces closed up), the governor's own, the
  // launch grant's ends as their callers word them and a long Go-To's passage. The worlds that compose them hold what
  // each says in its situation (WHERE THE REST LIVES, above); here a rewording is a decision, not a drift.
  const one = (x) => String(x).replace(/\s+/g, " ").trim();
  const rows15 = lits.map((r) => r.src + " | " + r.why)
    .concat(gov ? ["governor, its own | " + one(gov[1])] : [], grantEnds.map((a) => "launch grant's end | " + one(a)),
            passWhys.map((w) => "a long Go-To's passage | " + one(w)));
  const R15 = reasonRows(), d15 = diff(rows15, R15);
  await check("15. EVERY REASON'S WORDING - each {src, why} the page hands a door, the governor's own, the launch grant's ends "
              + "and a long Go-To's passage - EXACTLY as listed here (" + R15.length + "): a reason reworded, or a new one, "
              + "fails until it is decided",
    () => rows15.length === R15.length && !d15.missing.length && !d15.extra.length,
    () => JSON.stringify(d15) + (d15.missing.length || d15.extra.length ? " ALL NOW: " + JSON.stringify(rows15) : ""));

  console.log("\n" + (fails ? fails + " CHECK(S) FAILED (" + ran + " ran)" : "all checks passed (" + ran + ")"));
  process.exit(fails ? 1 : 0);
})();

// ── the page read as code ─────────────────────────────────────────────────────────────────────────────────────────────
// Comments and the insides of strings, templates and regular expressions blanked (lengths kept), so a call in a comment
// or a word in a string is no call, and braces and commas are counted in code only.
function codeOnly(src) {
  const out = src.split(""), n = src.length;
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== "\n" && out[k] !== "\r") out[k] = " "; };
  let i = 0;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === "/" && d === "/") { const e = src.indexOf("\n", i); const j = e < 0 ? n : e; blank(i, j); i = j; continue; }
    if (c === "/" && d === "*") { const e = src.indexOf("*/", i + 2); const j = e < 0 ? n : e + 2; blank(i, j); i = j; continue; }
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < n && src[j] !== c) {
        if (src[j] === "\\") j++;
        else if (c === "`" && src[j] === "$" && src[j + 1] === "{") {
          let depth = 0;
          for (; j < n; j++) { if (src[j] === "{") depth++; else if (src[j] === "}") { depth--; if (!depth) break; } }
        }
        j++;
      }
      blank(i + 1, j); i = j + 1; continue;
    }
    if (c === "/") {
      let k = i - 1; while (k >= 0 && /\s/.test(src[k])) k--;
      if ("(,=:[!&|?{};".includes(src[k]) || /return$/.test(src.slice(Math.max(0, k - 6), k + 1))) {
        let j = i + 1, inClass = false;
        while (j < n && (src[j] !== "/" || inClass) && src[j] !== "\n") {
          if (src[j] === "\\") j++; else if (src[j] === "[") inClass = true; else if (src[j] === "]") inClass = false;
          j++;
        }
        blank(i + 1, j); i = j + 1; continue;
      }
    }
    i++;
  }
  return out.join("");
}
// every call of `names` in the page: the named function (or the `$("#id").onX =` handler) it is in, and its arguments as
// written, whitespace closed up
function callsOf(src, names) {
  const C = codeOnly(src), fns = [], anchors = [], rows = [];
  let m;
  const rf = /\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g;
  while ((m = rf.exec(C))) {
    const open = C.indexOf("{", C.indexOf(")", m.index));
    let depth = 0, k = open;
    for (; k < C.length; k++) { if (C[k] === "{") depth++; else if (C[k] === "}") { depth--; if (!depth) break; } }
    fns.push({ name: m[1], a: m.index, b: k });
  }
  const ra = /\$\("#([\w-]+)"\)\.(on\w+)\s*=/g;
  while ((m = ra.exec(src))) anchors.push({ at: m.index, name: "$#" + m[1] + "." + m[2] });
  const enclosing = (pos) => {
    let best = null, anc = null;
    for (const f of fns) if (f.a < pos && pos < f.b && (!best || f.a > best.a)) best = f;
    for (const a of anchors) if (a.at < pos && (!best || a.at > best.a)) anc = a;
    return anc && (!best || anc.at > best.a) ? anc.name : best ? best.name : "(top)";
  };
  const argsAt = (pos) => {
    let depth = 0, k = pos, start = pos + 1; const out = [];
    for (; k < C.length; k++) {
      const ch = C[k];
      if (ch === "(" || ch === "{" || ch === "[") depth++;
      else if (ch === ")" || ch === "}" || ch === "]") { depth--; if (!depth) { out.push(src.slice(start, k).replace(/\s+/g, " ").trim()); break; } }
      else if (ch === "," && depth === 1) { out.push(src.slice(start, k).replace(/\s+/g, " ").trim()); start = k + 1; }
    }
    return out.filter((x, i) => x !== "" || i > 0);
  };
  const rc = new RegExp("(?<![\\w$.])(" + names.join("|") + ")\\(", "g");
  while ((m = rc.exec(C))) {
    if (/function\s*$/.test(C.slice(Math.max(0, m.index - 16), m.index))) continue;    // its own declaration
    rows.push({ fn: enclosing(m.index), callee: m[1], a: argsAt(m.index + m[1].length) });
  }
  return rows;
}
const siteRows = (src) => callsOf(src, ["cmd", "routeCmd", "commandSpeed", "sendSpeed"]);
const takerRows = (src) => callsOf(src, ["doGoTo", "doUpload", "doTransit", "doRTH", "sailSend", "sailPassage", "standDownEnd"]);
// WHO an argument names: the tokens of its `src: "..."` literals; else the expression after `src:`; else the argument
// itself (a name handed on - issuer, how.issuer); NONE for no argument at all. For doRTH, the named options it reads.
function whoOf(arg) {
  if (arg == null || arg === "" || arg === "undefined") return "NONE";
  const lit = arg.match(/\bsrc:\s*"([a-z_]+)"/g);
  if (lit) return lit.map((x) => /"([a-z_]+)"/.exec(x)[1]).join("|");
  const ex = /\bsrc:\s*([^,}]+)/.exec(arg);
  if (ex) return ex[1].trim();
  if (/\bchained:\s*true\b/.test(arg)) return "chained: true";
  if (/\bbreakWhy:\s*"fuel"/.test(arg)) return "breakWhy: fuel";
  return arg;
}
// every {src: ..., why ...} the page writes, in code (not a comment): the source as written and the reason's expression
// to its top-level comma or brace ("why" for the shorthand - the governor's, read from its own const in check 14)
function reasonsOf(src) {
  const C = codeOnly(src), out = [];
  const exprAt = (pos) => {
    let depth = 0, k = pos;
    for (; k < C.length; k++) {
      const ch = C[k];
      if (ch === "(" || ch === "{" || ch === "[") depth++;
      else if (ch === ")" || ch === "}" || ch === "]") { if (!depth) break; depth--; }
      else if ((ch === "," || ch === ";") && !depth) break;
    }
    return src.slice(pos, k).replace(/\s+/g, " ").trim();
  };
  const re = /\bsrc:\s*([^,}]+),\s*why\b(\s*:\s*)?/g;
  let m;
  while ((m = re.exec(C))) {
    const s0 = m.index + m[0].indexOf(m[1]);
    out.push({ src: src.slice(s0, s0 + m[1].length).trim(), why: m[2] ? exprAt(m.index + m[0].length) : "why" });
  }
  return out;
}
// the names an expression reads: what is left when its strings are blanked, keywords dropped
function idsOf(expr) {
  return (codeOnly(expr).match(/[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g) || [])
    .filter((t) => !["typeof", "null", "undefined", "true", "false"].includes(t));
}
function siteTables(src) {
  const doors = siteRows(src).map((s) => {
    const two = s.callee === "commandSpeed" || s.callee === "sendSpeed";
    return [s.fn, s.callee, s.a[0] || "", whoOf(two ? s.a[1] : s.a[2])].join(" | ");
  });
  const takers = takerRows(src).map((s) => {
    const at = s.callee === "sailSend" ? 8 : (s.callee === "doGoTo" || s.callee === "standDownEnd") ? 1 : 0;
    return [s.fn, s.callee, whoOf(s.a[at])].join(" | ");
  });
  return { doors, takers };
}

// ── THE LISTS. A change to one is a decision about who gives an order: make it here, in the same change. ─────────────
// [the function it is in | the door | its path (or the speed key) | the source: a token, an expression handed on, NONE]
// The pass-throughs hand on their caller's (routeCmd, sendSpeed, commandSpeed, doGoTo, doRTH, sailSend, doTransit,
// doUpload); a $#id handler is an operator's press by its nature; NONE is no command at all.
function doorSites() {
  return [
    "routeCmd | cmd | path | issuer",
    "maybeLatchBerth | cmd | \"/api/cmd/berth\" | grant",
    "stopAtBerth | cmd | \"/api/cmd/stop\" | grant",
    "standDownEnd | cmd | \"/api/cmd/stop\" | opts && opts.src === \"operator\" ? \"operator\" : \"grant\"",
    "clearanceGuard | cmd | \"/api/cmd/amend\" | guard",
    "clearanceGuard | commandSpeed | key | guard",
    "clearanceGuard | commandSpeed | runningKey | guard",
    "clearanceGuard | commandSpeed | lieuKey | guard",
    "clearanceGuard | cmd | \"/api/cmd/start\" | guard",
    "clearanceGuard | cmd | \"/api/cmd/stop\" | guard",
    "clearanceGuard | cmd | \"/api/cmd/hold\" | guard",
    "clearanceGuard | commandSpeed | \"high\" | guard",
    "clearanceGuard | cmd | \"/api/cmd/escape\" | guard",
    "sendSpeed | cmd | \"/api/cmd/speed\" | issuer",
    "commandSpeed | sendSpeed | key | issuer",
    "speedReconcile | sendSpeed | speedWant.key | resend",
    "zoneOnlyGovern | commandSpeed | zc.key | governor",
    "zoneOnlyGovern | commandSpeed | k | governor",
    "speedGovernor | commandSpeed | want | governor",
    "setFuelToRthPoint | cmd | \"/api/cmd/energy\" | operator",
    "doGoTo | routeCmd | \"/api/cmd/goto\" | how.issuer",
    "lockGoIn | commandSpeed | slowestMakingWayKey(setMsNow()) || \"low\" | operator",
    "lockEnd | cmd | \"/api/cmd/hold\" | operator",
    "doSetHome | cmd | \"/api/cmd/sethome\" | operator",
    "doRTH | cmd | \"/api/cmd/rth\" | issuer",
    "doRTH | routeCmd | \"/api/cmd/rth\" | issuer",
    "sailSend | routeCmd | home ? \"/api/cmd/rth\" : \"/api/cmd/transit\" | issuer",
    "doTransit | routeCmd | \"/api/cmd/transit\" | (opts && opts.issuer) || null",
    "$#c_approach.onchange | cmd | \"/api/cmd/approach\" | operator",
    "reapproachIfSetOff | routeCmd | \"/api/cmd/reapproach\" | hold",
    "holdDiscTick | cmd | \"/api/cmd/hold_clear\" | hold",
    "$#b_arm.onclick | cmd | \"/api/cmd/arm\" | operator",
    "$#b_arm.onclick | cmd | \"/api/cmd/arm\" | operator",
    "doUpload | cmd | \"/api/cmd/upload\" | issuer",
    "doUpload | cmd | \"/api/cmd/upload\" | issuer",
    "doUpload | cmd | \"/api/cmd/upload\" | issuer",
    "startRun | cmd | \"/api/cmd/start\" | opts.issuer",
    "startRun | cmd | \"/api/cmd/start\" | operator",
    "continueSurvey | cmd | \"/api/cmd/upload\" | operator",
    "reflyStrike | cmd | \"/api/cmd/upload\" | operator",
    "resumeRun | cmd | \"/api/cmd/amend\" | operator",
    "resumeRun | commandSpeed | resumeKey | operator",
    "resumeRun | cmd | \"/api/cmd/start\" | operator",
    "resumeFromHere | cmd | \"/api/cmd/amend\" | operator",
    "resumeFromHere | cmd | \"/api/cmd/start\" | operator",
    "aisAroundRunning | cmd | \"/api/cmd/amend\" | ais|operator",
    "placeTestContact | cmd | \"/api/ais/test\" | NONE",
    "clearTestContacts | cmd | \"/api/ais/test\" | NONE",
    "$#b_pause.onclick | cmd | \"/api/cmd/pause\" | operator",
    "$#b_stop.onclick | cmd | \"/api/cmd/stop\" | operator",
    "continueAtLow | commandSpeed | slowestMakingWayKey(setMsNow()) || \"low\" | operator",
    "resumeHeldLeg | commandSpeed | slowestMakingWayKey(setMsNow()) || \"low\" | issuer",
    "resumeHeldLeg | cmd | \"/api/cmd/\" + beh | issuer",
    "resumeHeldLeg | cmd | \"/api/cmd/hold\" | issuer.src",
    "resumeHeldRun | cmd | \"/api/cmd/pause\" | issuer",
    "resumeHeldRun | cmd | \"/api/cmd/upload\" | issuer",
    "resumeHeldRun | cmd | \"/api/cmd/hold\" | issuer.src",
    "resumeHeldRun | commandSpeed | slowestMakingWayKey(setMsNow()) || \"low\" | issuer",
    "resumeHeldRun | cmd | \"/api/cmd/start\" | issuer",
    "resumeHeldRun | cmd | \"/api/cmd/hold\" | issuer.src",
    "$#b_hold.onclick | cmd | \"/api/cmd/hold\" | operator",
    "$#b_estop.onclick | cmd | \"/api/cmd/estop\" | operator",
    "doSpawn | cmd | \"/api/cmd/spawn\" | operator",
    "resetMission | cmd | \"/api/cmd/reset\" | operator",
    "$#battPill.onclick | cmd | \"/api/cmd/energy\" | operator",
    "rocPost | cmd | \"/api/roc\" | NONE",
  ];
}
// [the function it is in | the function that takes a source | the source it is handed]
// sailPassage is an operator's press whatever it is handed: `why` only words it (a long Go-To's passage says so).
// standDownEnd's Stop is the launch grant's own ("grant") unless its caller hands {src: "operator"}: DROP THE GRANT alone.
function takerSites() {
  return [
    "grantTick | standDownEnd | NONE",
    "grantOnNewMotion | standDownEnd | NONE",
    "clearanceGuard | standDownEnd | {offerHold: false}",
    "fuelTick | doRTH | breakWhy: fuel",
    "goToSurvey | doUpload | operator",
    "uploadFromSurvey | doUpload | operator",
    "tileAutoSend | doUpload | chain",
    "tileUpload | doUpload | operator",
    "surveyStepAct | doUpload | operator",
    "continueHold | doUpload | operator",
    "goToOrPassage | doGoTo | operator",
    "outboundStart | sailPassage | {then: hand, why: \"Start: the passage to the start of a plan past the reach of a routed approach\"}",
    "outboundArrive | doUpload | passage",
    "goToOrPassage | sailPassage | {why: \"Go-To \" + Math.round(d) + \" m away, past the one-leg reach: sailed as a passage\"}",
    "lockStart | doGoTo | operator",
    "lockGoIn | doGoTo | operator",
    "lockGoOn | doGoTo | operator",
    "sailPassage | sailSend | operator",
    "sailAppend | sailSend | passage",
    "continueSend | sailSend | passage|operator",
    "divertPassage | doGoTo | operator",
    "sailHome | sailSend | how && how.issuer",
    "$#tr_follow.onclick | doTransit | operator",
    "$#b_upload.onclick | doUpload | operator",
    "$#tr_sail.onclick | sailPassage | NONE",
    "$#b_rth.onclick | doRTH | operator",
    "onState | doRTH | chained: true",
    "dropTheGrant | standDownEnd | operator",
  ];
}
// the names the page's reasons read (check 14) - each a rung's, a role's, a distance's, a count's or a section's,
// never a feature's or a contact's name
function reasonIds() {
  return [
    "GUARD_HELM_S", "Math.round", "P.kind", "P.sections.length", "a.why", "around",
    "at", "atCorner", "backedM", "bc.toFixed", "byContact", "clockS.toFixed",
    "commandedSpeed", "d", "first.src", "first.why", "govLead", "govLead.d",
    "govLead.idx", "grant.cMax.toFixed", "job", "k", "keyFaster", "lead", "low",
    "line", "name", "on", "opts", "opts.around", "opts.at",
    "opts.waited", "opts.why", "planned", "role", "roleSpeed", "shrink", "speedWant.sends",
    "st.off_station_m", "via.length", "want", "why", "zc", "zc.d",
    "zc.key", "zc.where",
  ];
}
// what each reason says (check 15), as the page writes it: "<the source as written> | <the reason's expression>"
function reasonRows() {
  return [
    "\"grant\" | \"launch point: she is alongside, at rest, at the start of the session\"",
    "\"grant\" | \"departure stopped at the berth: \" + why",
    "opts && opts.src === \"operator\" ? \"operator\" : \"grant\" | \"launch grant ended: \" + why",
    "\"guard\" | \"deviate: \" + a.why",
    "\"guard\" | \"slow: \" + a.why",
    "\"guard\" | \"slow, again over a faster order not yet taken: \" + a.why",
    "\"guard\" | \"slow rather than hold, the track clear at that speed: \" + a.why",
    "\"guard\" | \"back on station: her own hold, paused, resumed - \" + a.why",
    "\"guard\" | \"hold, made a stop inside the launch corridor: \" + a.why",
    "\"guard\" | \"hold: \" + a.why",
    "\"guard\" | \"in extremis: high speed, for the steerage to beat the set\"",
    "\"guard\" | \"in extremis: \" + a.why",
    "\"resend\" | \"send \" + speedWant.sends + \" of the order first sent by \" + (typeof first.src === \"string\" ? first.src : \"an unknown source\") + (typeof first.why === \"string\" && first.why ? \" (\" + first.why + \")\" : \"\")",
    "\"governor\" | \"speed zone cap\" + (zc.where === \"ahead\" ? \", the zone \" + Math.round(zc.d) + \" m ahead\" : zc.where === \"leaving\" ? \", leaving the zone\" : \", in the zone\") + \"; her leg is not known to this page\"",
    "\"governor\" | \"clear of the speed zone: the speed she had before it, put back\"",
    "\"governor\" | why",
    "\"operator\" | \"set the fuel to the RTH point (chart menu, simulator)\"",
    "\"operator\" | \"Go-To a survey: the plan uploaded from it on\"",
    "\"operator\" | \"Upload from a survey\"",
    "\"chain\" | \"Run all tiles: the next tile, uploaded\"",
    "\"chain\" | \"Run all tiles: the next tile, started\"",
    "\"operator\" | \"Upload a tile from the Tiles card\"",
    "\"operator\" | \"Upload, from the Survey card's steps\"",
    "\"operator\" | \"Continue a survey that waits\"",
    "\"operator\" | \"Go-To\"",
    "\"operator\" | \"lock transit: TRANSIT THE LOCK, to hold short of the near gate\"",
    "\"operator\" | \"lock transit: GATE OPEN - GO IN, held low\"",
    "\"operator\" | \"lock transit: GATE OPEN - GO IN, into the chamber\"",
    "\"operator\" | \"lock transit: FAR GATE OPEN - GO ON, out past the far gate\"",
    "\"operator\" | \"lock transit: CANCEL TRANSIT, held at a gate\"",
    "\"operator\" | \"Set Home here (chart menu)\"",
    "\"chain\" | \"End of plan RTH, at the end of the plan she flew\" + (typeof opts.waited === \"string\" && opts.waited ? \", \" + opts.waited : \"\")",
    "\"fuel\" | \"low fuel at the RTH point\"",
    "\"operator\" | (opts && typeof opts.why === \"string\" && opts.why) || \"Sail passage\"",
    "\"passage\" | (P.kind === \"rth\" ? \"home along the passage\" : \"the passage\") + \": section \" + (k + 1) + \" of \" + P.sections.length + \", sent before she reaches the end of section \" + k",
    "\"passage\" | \"the passage's arrival: the plan it was sailed for, uploaded\"",
    "\"passage\" | \"the passage's arrival: the plan it was sailed for, started\"",
    "\"passage\" | \"the passage rejoined in section \" + (k + 1) + \" of \" + P.sections.length + \", at the end of the Go-To given while she sailed\"",
    "\"operator\" | \"Continue passage, section \" + (k + 1) + \" of \" + P.sections.length",
    "\"operator\" | \"Divert the passage (chart menu)\"",
    "\"operator\" | \"Follow the drawn transit\"",
    "\"operator\" | \"the approach radius, typed\"",
    "\"hold\" | \"set \" + Math.round(st.off_station_m || 0) + \" m off station: routed back to her hold point\"",
    "\"hold\" | \"the disc round her hold point re-measured, \" + Math.round(want) + \" m: \" + (!shrink ? \"opened again\" : byContact ? \"a contact in it\" : \"the chart's clear water shrank\")",
    "\"operator\" | \"DISARM\"",
    "\"operator\" | \"ARM, confirmed\"",
    "\"operator\" | \"Upload\"",
    "\"operator\" | \"Start\"",
    "\"operator\" | \"Continue survey\"",
    "\"operator\" | \"Refly the struck coverage\"",
    "\"operator\" | \"resume from the pause, backed \" + Math.round(backedM) + \" m down the line\"",
    "\"operator\" | \"resume from the pause, held low\"",
    "\"operator\" | \"resume from the pause\"",
    "\"operator\" | \"Resume from here on line \" + line + \" (chart menu)\"",
    "\"operator\" | \"Resume from here (chart menu)\"",
    "\"ais\" | \"the way round a contact on the track ahead, \" + (via.length ? via.length + \" waypoint(s) clear of her\" : \"no detour\") + \", spliced into the running plan\"",
    "\"operator\" | \"ROUTE ROUND (chart menu), spliced into the running plan\"",
    "\"operator\" | \"PAUSE\"",
    "\"operator\" | \"STOP\"",
    "\"operator\" | \"RTH\"",
    "\"operator\" | \"CONTINUE AT LOW SPEED on the guard bar\"",
    "\"resume\" | around ? \"the way round, planned while she held for it\" : low ? \"the held \" + name + \" handed back at low speed: no way round, and its way on reads clear\" : \"the held \" + name + \" handed back: its way read clear again\"",
    "\"operator\" | around ? \"ROUTE ROUND HER NOW\" : at ? \"resume the held \" + name + \" from the point chosen\" : \"RESUME the held \" + name + \" on the guard bar\"",
    "issuer.src | \"back on station: the \" + name + \" sent got no answer\"",
    "\"resume\" | opts.around ? \"the way round, planned while she held for it\" : low ? \"the held survey handed back at low speed: no way round, and its way on reads clear\" : \"the held survey handed back: its way read clear again\"",
    "\"operator\" | opts && opts.around ? \"ROUTE ROUND HER NOW\" : opts && opts.at ? \"resume the held survey from the point chosen\" : \"RESUME the held survey on the guard bar\"",
    "issuer.src | \"back on station: the remainder was not taken\"",
    "issuer.src | \"back on station: the resume did not start\"",
    "\"operator\" | \"HOLD\"",
    "\"operator\" | on ? \"E-STOP latched\" : \"E-STOP cleared\"",
    "\"operator\" | \"move her here (chart menu, simulator)\"",
    "\"operator\" | \"Reset, confirmed\"",
    "\"operator\" | \"the energy override, toggled on the energy pill\"",
    "governor, its own | (zc && zc.key && want === zc.key && keyFaster(job, zc.key) ? \"speed zone cap\" + (zc.where === \"ahead\" ? \", the zone \" + Math.round(zc.d) + \" m ahead\" : zc.where === \"leaving\" ? \", leaving the zone\" : \", in the zone\") : lead && govLead ? \"slower leg ahead at waypoint \" + govLead.idx + \", \" + Math.round(govLead.d) + \" m on\" : \"role \" + role + (planned !== roleSpeed(role) ? (atCorner ? \", a flagged corner\" : \", a slow-radius turn\") : \"\")) + (commandedSpeed == null ? \"; none of its own standing\" : \"\")",
    "launch grant's end | \"she is giving ground: \" + bc.toFixed(1) + \" m against the \" + grant.cMax.toFixed(1) + \" m she had made.\"",
    "launch grant's end | \"she is not getting clear: no ground made in \" + GUARD_HELM_S + \" s.\"",
    "launch grant's end | \"the departure clock ran out after \" + clockS.toFixed(0) + \" s.\"",
    "launch grant's end | \"a new motion was commanded, which the launch grant does not cover.\"",
    "launch grant's end | \"the keep-out model is no longer available, so nothing can be certified.\"",
    "launch grant's end | \"the operator dropped the launch grant.\"",
    "a long Go-To's passage | \"Start: the passage to the start of a plan past the reach of a routed approach\"",
    "a long Go-To's passage | \"Go-To \" + Math.round(d) + \" m away, past the one-leg reach: sailed as a passage\"",
  ];
}
