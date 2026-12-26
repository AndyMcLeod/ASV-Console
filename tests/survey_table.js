// tests/survey_table.js - THE SURVEY TABLE (sequenced surveys, phase 2, 2026-10-02).
//
// Andy, 2026-10-02: "Multiple surveys can be created and named/numbered in Survey card. Then the user can select the
// order in which the survey blocks are completed. GOTO function for inter-survey travel." Phase 1 put the surveys in
// the plan (tests/survey_blocks.js). Phase 2 gives them controls, on his calls: each survey keeps its own pattern,
// boundary, Max depth, leads and turn shape (buffer, the three speeds, End of plan and Min depth stay plan-wide); the
// transits between surveys keep right (Rule 9) like every transit; no hold between surveys yet.
//
//   1-6    static/js/surveys.js: surveyEntries, moveSurvey, removeSurvey, replaceSurvey, surveyLabel - pure, and every
//          edit leaves a plan normalizeSurveys judges SOUND (nothing folded, the order it says);
//   7      static/js/passage.js routePlan(..., transitAt): the leg INTO a later survey is routed as a transit - its
//          route IS the pure transit's over the same leg (the standoff, the lane, the re-gate) - and without the set
//          it is the hop it always was (the CONTROL); a one-survey plan routes identically either way;
//   8      the page's commitPattern while a survey is being EDITED: replaced where it stands, its number and name
//          kept, its settings recorded; the old rule (append) as the control; a deleted survey's edit adds a new one;
//   8e-8g  (2026-12-06; Andy, asked 2026-12-05: "Refuse if it was punched") Update S# on the edit of a PUNCHED survey
//          that has not been punched itself is refused - the plan untouched, nothing saved, the edit still on the
//          card - until Punch Out has run on it; a survey added un-punched is still updated as drawn (the control).
//          The button, its tooltip and the note under it: tests/turn_refusal.js 21-21e. PROVEN BY MUTATION: 9
//          sidecar mutations of the page RUN against this suite, 9 caught (the table is in that suite's header);
//   9      editSurvey / applySurveySettings: the drawing and the five settings back on the card, exact values;
//   10     deleteSurvey and moveSurveyRow through the real surveys.js; the confirmation honored;
//   11     committedPatternInfo(sv): each survey described on its own - two surveys at different headings read BLANK
//          as a whole plan (the old reading, the control); cardSurveyId's choice;
//   12     renderSurveyTable: every control has an id (the controls window forwards by id), the ends disabled, ✎
//          disabled without a drawing, a name escaped, a name being typed never rebuilt under the cursor;
//   13     the LINES card's survey headings and their totals; one survey: no heading (the table as it was);
//   14     the chart labels.
//   30b    (2026-11-21, the path card review, item 6) the row's line in WORDS - "⏸ hold · 2 lines · 200 m", it read
//          "⏸2L 200m" - each part named, the glyphs kept in front of their words, wrapping rather than cut off, and
//          only between parts (each held whole by no-break spaces: the lab saw "· 2 / lines +2 deferred").
//          4 mutations, 4/4 caught: the lines "2L" again; the done state a bare "✓"; the line cut off (nowrap) again;
//          the parts not held whole
//
// PROVEN BY MUTATION, 2026-12-06 (the fixes of the b664da5 review's findings A-M, and of their own review; Andy,
// 2026-12-06: "Yes, fix them") - 3 mutations RUN against this suite, each one change in a scratch clone of the tree
// with this suite run there as the hook runs it; 3 caught here, none by a throw alone:
//   * the stamp not written           -> 22e
//   * an un-punched survey stamped    -> 22e
//   * the stamp not rounded to the mm -> 22e
//
// PROVEN BY MUTATION, 2026-12-06 (the follow-ups the A-M fixes left; Andy, 2026-12-06: "Fix the follow-ups") - 2
// mutations RUN against this suite, each one change in a scratch clone of the tree with this suite run there as the
// hook runs it; 2 caught here, none by a throw alone:
//   * the finding never said (the hint always) -> 24d
//   * Punch all's refusal quotes the hint      -> 24d
//
// PROVEN BY MUTATION, 2026-12-18 (Inverted on the card; Andy, 2026-12-18: "the backwards function is not working as
// intended") - 7 mutations RUN against this suite, each one change in a sidecar copy of the page; 7 caught here, none
// by a throw alone:
//   * the un-punched lines not inverted           -> 25b
//   * their order reversed, the lines not turned  -> 25b
//   * the lines turned, their order kept          -> 25b
//   * the box makes no punch again                -> 25c, 25c2, 25d, 25e
//   * the box punches a card that had no punch    -> 25d, 25e
//   * the old punch kept while the new is made    -> 25c
//   * the box's setting not taken                 -> 25c, 25d
// ... and 7 more for the drawing's start, end and arrowheads (runMarks, patDirectionMarks), 7 caught:
//   * the marks read off the drawing, not the build Add to plan commits -> 25h, 25h2, 25i, 25j
//   * the arrowheads pointing backwards           -> 25g, 25h, 25i
//   * the start and the end changed places        -> 25g, 25h, 25h2, 25i, 25j
//   * the end at the last run's entry             -> 25g, 25h, 25h2, 25i
//   * short runs keeping their arrowheads         -> 25j
//   * the arrowhead at the run's entry            -> 25g, 25h, 25h2, 25i
//   * the least length a tenth of it              -> 25j
// ... and 4 for the order kept between redraws (patDrawnOrder), 4 caught: a kept order never checked against the
// lines -> 25h3; one that outlives the Inverted box -> 25h, 25h2, 25h3; only a line's first end compared -> 25h3; a
// punch marked by the kept order of its drawing -> 25i. A fifth, the order never kept, costs time and cannot change a
// result.
//
//   node tests/survey_table.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// ASV_HTML, SURVEYS_JS and PASSAGE_JS point this at SIDECAR copies for a mutation run.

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
const ASV_HTML = process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html");
const SURVEYS_JS = process.env.SURVEYS_JS || path.join(__dirname, "..", "static", "js", "surveys.js");
const PASSAGE_JS = process.env.PASSAGE_JS || path.join(__dirname, "..", "static", "js", "passage.js");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const SV = require(SURVEYS_JS);
const G = require("../static/js/geodesy.js");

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
function decl(re) {
  const m = H.match(re);
  if (!m) throw new Error("test setup: declaration " + re + " not found (renamed?)");
  return m[0];
}
const copy = (o) => JSON.parse(JSON.stringify(o));
const tags = (list) => list.map((x) => x.sv || "-").join(" ");
const ids = (m) => m.surveys.map((s) => s.id).join(",");

// A plan in plain numbers: waypoint n at 44.9 + n * 1e-4 N.
const W = (n, sv, extra) => ({ lat: 44.9 + n * 1e-4, lon: -67.0, ...(sv ? { sv } : {}), ...(extra || {}) });
const Ln = (i, j, sv) => ({ a: W(i), b: W(j), ...(sv ? { sv } : {}) });
// Three surveys and two free waypoints: S1 (2 lines), a free waypoint, S2 (1 line), S3 (1 line), a free waypoint.
const THREE = () => ({
  waypoints: [W(0, "S1"), W(1, "S1"), W(2, "S1", { turn: true }), W(3, "S1"), W(4, "S1"), W(50), W(5, "S2"), W(6, "S2"),
              W(7, "S3"), W(8, "S3"), W(51)],
  lines: [Ln(0, 1, "S1"), Ln(3, 4, "S1"), Ln(5, 6, "S2"), Ln(7, 8, "S3")],
  surveys: [{ id: "S1", no: 1, name: "" }, { id: "S2", no: 2, name: "Ledge" }, { id: "S3", no: 3, name: "" }],
});
const sound = (m) => { const c = copy(m), r = SV.normalizeSurveys(c); return !r.folded && !r.migrated && ids(c) === ids(m); };

console.log("The survey table - sequenced surveys, phase 2:");

// ── 1. surveyEntries ─────────────────────────────────────────────────────────────────────────────────────────────
{
  const m = THREE();
  const e = [...SV.surveyEntries(m.waypoints)].sort((a, b) => a - b);
  check("1. surveyEntries names the waypoint where the plan ENTERS each survey from something else - S2 after a free "
        + "waypoint, S3 straight after S2 - and not the approach (index 0, routePlan's own), not a point INSIDE a "
        + "survey, not a free waypoint after one",
        () => JSON.stringify(e) === "[6,8]", JSON.stringify(e));
  check("1b. ... and a plan with no tags (every fixture, a plan from before surveys) has none - its routing unchanged",
        () => SV.surveyEntries([W(0), W(1), W(2)]).size === 0 && SV.surveyEntries([]).size === 0
              && SV.surveyEntries(null).size === 0);
}

// ── 2-3. moveSurvey ──────────────────────────────────────────────────────────────────────────────────────────────
{
  const m = THREE();
  const ok = SV.moveSurvey(m, "S3", -1);
  check("2. ▲ on S3 runs it before S2 - in the survey list AND in both plan lists, every entry moving with its survey "
        + "(the turn waypoint inside S1 untouched), and the plan stays SOUND",
        () => ok && ids(m) === "S1,S3,S2" && tags(m.lines) === "S1 S1 S3 S2"
              && tags(m.waypoints) === "S1 S1 S1 S1 S1 - S3 S3 S2 S2 -"
              && m.waypoints[6].lat === W(7).lat && m.waypoints[8].lat === W(5).lat && m.waypoints[2].turn === true
              && sound(m),
        () => ids(m) + " | " + tags(m.waypoints));
  const m2 = THREE();
  SV.moveSurvey(m2, "S1", +1);
  check("2b. ▼ on S1 swaps it with S2 and the FREE waypoint between them stays between them - a free waypoint is "
        + "never moved by a survey edit",
        () => ids(m2) === "S2,S1,S3" && tags(m2.waypoints) === "S2 S2 - S1 S1 S1 S1 S1 S3 S3 -"
              && m2.waypoints[2].lat === W(50).lat && m2.waypoints[10].lat === W(51).lat && sound(m2),
        () => tags(m2.waypoints));
  const m3 = THREE(), before = JSON.stringify(m3);
  check("3. ... and ▲ on the first, ▼ on the last, or an unknown id changes NOTHING and says so (false)",
        () => SV.moveSurvey(m3, "S1", -1) === false && SV.moveSurvey(m3, "S3", +1) === false
              && SV.moveSurvey(m3, "S9", -1) === false && JSON.stringify(m3) === before);
  const m4 = THREE();
  SV.moveSurvey(m4, "S3", -1); SV.moveSurvey(m4, "S3", -1);
  check("3b. two ▲ take S3 to the front; its number and name go with it (the number stays with the survey)",
        () => ids(m4) === "S3,S1,S2" && m4.surveys[2].name === "Ledge" && m4.surveys[2].no === 2
              && tags(m4.lines) === "S3 S1 S1 S2" && sound(m4), () => ids(m4) + " | " + tags(m4.lines));
}

// ── 4. removeSurvey ──────────────────────────────────────────────────────────────────────────────────────────────
{
  const m = THREE();
  const ok = SV.removeSurvey(m, "S2");
  check("4. deleting S2 takes its record, its line and its waypoints - the free waypoints, S1 and S3 untouched, S3 "
        + "still number 3 - and the plan stays SOUND",
        () => ok && ids(m) === "S1,S3" && m.surveys[1].no === 3 && tags(m.lines) === "S1 S1 S3"
              && tags(m.waypoints) === "S1 S1 S1 S1 S1 - S3 S3 -" && sound(m), () => tags(m.waypoints));
  const m2 = THREE(), before = JSON.stringify(m2);
  check("4b. ... and an unknown id deletes nothing", () => SV.removeSurvey(m2, "S7") === false && JSON.stringify(m2) === before);
}

// ── 5. replaceSurvey ─────────────────────────────────────────────────────────────────────────────────────────────
{
  const m = THREE();
  SV.replaceSurvey(m, "S2", [Ln(20, 21, "S2"), Ln(22, 23, "S2")], [W(20, "S2"), W(21, "S2"), W(22, "S2"), W(23, "S2")]);
  check("5. replaceSurvey puts S2's new lines and waypoints WHERE ITS OLD ONES WERE - after S1 and the free waypoint, "
        + "before S3 - and the plan stays SOUND",
        () => tags(m.lines) === "S1 S1 S2 S2 S3" && m.lines[2].a.lat === W(20).lat
              && tags(m.waypoints) === "S1 S1 S1 S1 S1 - S2 S2 S2 S2 S3 S3 -" && m.waypoints[6].lat === W(20).lat
              && !m.waypoints.some((p) => p.lat === W(5).lat) && sound(m), () => tags(m.waypoints));
  const m2 = { waypoints: [W(0, "S1"), W(1, "S1")], lines: [Ln(0, 1, "S1")], surveys: [{ id: "S1", no: 1 }, { id: "S2", no: 2 }] };
  SV.replaceSurvey(m2, "S2", [Ln(5, 6, "S2")], [W(5, "S2"), W(6, "S2")]);
  check("5b. ... and a survey with nothing in the plan yet gets its entries at the END", () => tags(m2.lines) === "S1 S2"
        && tags(m2.waypoints) === "S1 S1 S2 S2");
}

// ── 6. surveyLabel ───────────────────────────────────────────────────────────────────────────────────────────────
check("6. a survey's label is its NUMBER, then its name if it has one - 'S2 Ledge', 'S3' - whatever its id",
      () => SV.surveyLabel({ id: "S2", no: 2, name: " Ledge " }) === "S2 Ledge" && SV.surveyLabel({ id: "x", no: 3, name: "" }) === "S3"
            && SV.surveyLabel({ id: "S4", no: 4 }) === "S4" && SV.surveyLabel(null) === "");

// ── 7. routePlan's transitAt ─────────────────────────────────────────────────────────────────────────────────────
// planner_guard_seam 7g's block: a hull-sized block across a leg. Here the leg is the one BETWEEN two surveys: S1 ends
// at (-58, 0), S2 starts at (37, 0). Routed as the pure transit of that one leg is routed (Go-To's, keepRightAll) when
// it is a survey's approach; as a hop between waypoints (the buffer, no lane) without the set.
{
  const { nogo } = require("../static/js/state.js");
  const { routePlan } = require(PASSAGE_JS);
  const K = require("../static/js/keepouts.js");
  const F = G.planeFrame({ lat: 43.07, lon: -70.71 });
  const at = (e, n) => F.fromEN(e, n);
  const { bbOf } = require("../static/js/geometry.js");     // the model's own box (a hand-rolled one hid the block)
  const block = (rotDeg) => { const r = rotDeg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    const pts = [[-13, -7], [13, -7], [13, 7], [-13, 7]].map(([x, y]) => ({ e: x * c - y * s, n: x * s + y * c }));
    return { ring: pts, bb: bbOf(pts), kind: "a hull-sized block" }; };
  const model = (polys) => ({ polys, lines: [], points: [], marks: [], sys: [], chans: [] });
  const minClear = (route, from, ko) => { let m = Infinity, prev = F.toEN(from);
    for (const w of route) { const q = F.toEN(w), n = Math.max(1, Math.ceil(Math.hypot(q.e - prev.e, q.n - prev.n) / 0.5));
      for (let i = 0; i <= n; i++) { const t = i / n; m = Math.min(m, K.clearanceM({ e: prev.e + (q.e - prev.e) * t, n: prev.n + (q.n - prev.n) * t }, ko, 200)); }
      prev = q; }
    return m; };
  const key = (r) => r.map((p) => p.lat.toFixed(8) + "," + p.lon.toFixed(8)).join(";");
  const saved = { ready: nogo.ready, frame: nogo.frame, ko: nogo.ko, buffer: nogo.buffer };
  const got = [];
  let one = null;
  try {
    nogo.ready = true; nogo.frame = F; nogo.buffer = 3;
    for (const rot of [-42, 30, 60]) {
      const ko = model([block(rot)]); nogo.ko = ko;
      const start = at(-120, 0);
      const wps = [{ ...at(-120, 0), sv: "S1" }, { ...at(-58, 0), sv: "S1" }, { ...at(37, 0), sv: "S2" }, { ...at(100, 0), sv: "S2" }];
      const ent = SV.surveyEntries(wps);
      const withSet = routePlan(start, wps, false, 19.5, ent);
      const without = routePlan(start, wps, false, 19.5);                 // the CONTROL: the hop it always was
      const pure = routePlan(at(-58, 0), [at(37, 0)], true, 19.5);        // Go-To's routing of that one leg
      const slice = (r) => { const i = r.findIndex((p) => Math.abs(F.toEN(p).e + 58) < 0.01 && Math.abs(F.toEN(p).n) < 0.01);
                             const j = r.findIndex((p) => Math.abs(F.toEN(p).e - 37) < 0.01 && Math.abs(F.toEN(p).n) < 0.01);
                             return (i >= 0 && j > i) ? r.slice(i + 1, j + 1) : null; };
      const sW = slice(withSet.route), sO = slice(without.route);
      got.push({ rot, ent: [...ent].join(","), same: !!sW && key(sW) === key(pure.route),
                 mW: sW ? minClear(sW, at(-58, 0), ko) : -1, mO: sO ? minClear(sO, at(-58, 0), ko) : -1,
                 inW: withSet.insideStandoff, unr: withSet.unroutable.length + without.unroutable.length });
    }
    // one survey: the same plan with S2's tags made S1's - no entry, so the set changes nothing
    const ko = model([block(30)]); nogo.ko = ko;
    const wps1 = [at(-120, 0), at(-58, 0), at(37, 0), at(100, 0)].map((p) => ({ ...p, sv: "S1" }));
    one = { a: key(routePlan(at(-120, 0), wps1, false, 19.5, SV.surveyEntries(wps1)).route),
            b: key(routePlan(at(-120, 0), wps1, false, 19.5).route), n: SV.surveyEntries(wps1).size };
  } finally {
    nogo.ready = saved.ready; nogo.frame = saved.frame; nogo.ko = saved.ko; nogo.buffer = saved.buffer;
  }
  check("7. Upload's router routes the leg INTO a later survey exactly as Go-To routes that leg - the same waypoints, "
        + "found at the 19.5 m standoff and through the lane pass - in three orientations of a block across it",
        () => got.length === 3 && got.every((g) => g.ent === "2" && g.same && g.unr === 0 && g.inW === 0 && g.mW >= 19.5 - 0.05),
        () => got.map((g) => "rot " + g.rot + ": " + (g.same ? "= Go-To's" : "DIFFERS") + ", " + g.mW.toFixed(1) + " m").join("; "));
  check("7b. CONTROL - without the set the same leg is the hop it always was: routed at the buffer, inside the "
        + "standoff (what the old Upload flew between two surveys)",
        () => got.every((g) => g.mO >= 3 - 0.05 && g.mO < 19.5),
        () => got.map((g) => "rot " + g.rot + ": " + g.mO.toFixed(1) + " m").join("; "));
  check("7c. ... and a ONE-survey plan has no entry, so it routes identically with the set and without it",
        () => one && one.n === 0 && one.a === one.b);
}

// ── the page world: the survey table, the edit, the card ────────────────────────────────────────────────────────
function el(id) {
  return { id, value: "", textContent: "", disabled: false, style: {}, title: "", writes: 0, _html: "",
           get innerHTML() { return this._html; }, set innerHTML(v) { this._html = v; this.writes++; },
           contains(x) { return !!x && x.inside === id; } };
}
function pageWorld() { return pageWorldWithEnv().w; }
// A punched pattern of `n` parallel lines, `len` m long, `sp` m apart, at bearing `brg`, starting at east offset `e0`.
const REF = { lat: 43.07, lon: -70.71 };
const P = (e, n) => G.fromEN(e, n, REF);
function pattern(n, len, sp, brg, e0, n0) {
  const r = brg * Math.PI / 180, ux = Math.sin(r), uy = Math.cos(r), vx = Math.cos(r), vy = -Math.sin(r);
  const out = [];
  for (let i = 0; i < n; i++) {
    const ox = e0 + vx * sp * i, oy = (n0 || 0) + vy * sp * i;
    const a = P(ox, oy), b = P(ox + ux * len, oy + uy * len);
    out.push(i % 2 ? [b, a] : [a, b]);
  }
  return out;
}
const lead0 = (n) => Array.from({ length: n }, () => ({ in: 0, out: 0 }));
const ANCH = (e) => ({ A: P(e, 0), B: P(e + 30, 100), C: P(e + 10, 0), align: 1 });
function commit(w, lines, anchors) {
  w.set({ clip: lines, transits: lines.slice(1).map(() => []), lead: lead0(lines.length), anchors });
  return w.commitPattern();
}

// ── 8. the commit, while a survey is being edited ────────────────────────────────────────────────────────────────
(async () => {
  {
    const w = pageWorld();
    await commit(w, pattern(2, 100, 10, 0, 0), ANCH(0));
    await commit(w, pattern(2, 100, 10, 0, 300), ANCH(300));
    await commit(w, pattern(2, 100, 10, 0, 600), ANCH(600));
    w.renameSurvey("S2", "  Ledge ");
    const s2Old = w.mission.lines.filter((l) => l.sv === "S2").map((l) => l.a.lat).join();
    // the edit: S2 redrawn as THREE lines further north, with its own settings on the card
    w.editingSv = "S2";
    w.setBoundary([P(290, -10), P(400, -10), P(400, 300)]);
    w.mission.lead_mode = "s"; w.mission.lead_in = 6; w.mission.lead_out = 4; w.mission.turn_ease = "eased";
    await commit(w, pattern(3, 80, 12, 0, 300, 200), ANCH(305));
    const m = w.mission, s2 = m.surveys.find((s) => s.id === "S2");
    const s2New = m.lines.filter((l) => l.sv === "S2");
    check("8. Add to plan while S2 is being EDITED replaces S2 WHERE IT STANDS - between S1 and S3 in the survey list "
          + "and in both plan lists, its number 2 and name 'Ledge' kept, its old lines gone, its three new ones in - "
          + "and the plan stays SOUND; the edit ends",
          () => ids(m) === "S1,S2,S3" && s2.no === 2 && s2.name === "Ledge" && s2New.length === 3
                && tags(m.lines) === "S1 S1 S2 S2 S2 S3 S3"
                && tags(m.waypoints).replace(/S2( S2)*/, "S2*") === "S1 S1 S1 S1 S2* S3 S3 S3 S3"
                && !m.lines.some((l) => l.sv === "S2" && s2Old.split(",").includes(String(l.a.lat)))
                && sound(m) && w.editingSv === null && w.cardSv === "S2",
          () => ids(m) + " | " + tags(m.lines) + " | " + tags(m.waypoints) + " | editing " + w.editingSv);
    check("8b. ... and S2 records what it was punched WITH - its boundary (closed), the leads in their unit, the turn "
          + "shape - and the drawing it came from",
          () => s2.settings && s2.settings.boundary.length === 3 && s2.settings.lead_mode === "s"
                && s2.settings.lead_in === 6 && s2.settings.lead_out === 4 && s2.settings.turn_ease === "eased"
                && s2.settings.max_depth_m === null && s2.pattern && Math.abs(s2.pattern.A.lat - ANCH(305).A.lat) < 1e-12
                && s2.punched === true,
          () => JSON.stringify(s2.settings));
    // CONTROL: the same commit with NO edit in progress appends - the phase-1 rule
    await commit(w, pattern(2, 60, 10, 0, 900), ANCH(900));
    check("8c. CONTROL - with no edit in progress Add to plan appends a NEW survey, S4, after S3 (the rule it always had)",
          () => ids(w.mission) === "S1,S2,S3,S4" && w.mission.surveys[3].no === 4 && tags(w.mission.lines).endsWith("S3 S3 S4 S4"),
          () => ids(w.mission) + " | " + tags(w.mission.lines));
    // a survey deleted while it was being edited: the drawing goes in as a NEW survey, never under the dead number
    w.editingSv = "S3";
    w.mission = (SV.removeSurvey(w.mission, "S3"), w.mission);
    await commit(w, pattern(2, 60, 10, 0, 1200), ANCH(1200));
    check("8d. ... and an edit whose survey was deleted meanwhile commits as a NEW survey, S5 - its old number is never "
          + "handed out again",
          () => ids(w.mission) === "S1,S2,S4,S5" && !w.mission.surveys.some((s) => s.no === 3),
          () => ids(w.mission));
    w.setBoundary([]);
  }
  // ── 8e-8g. THE EDIT OF A SURVEY THAT WAS PUNCHED IS NOT UPDATED UN-PUNCHED (Andy, asked 2026-12-05: "Refuse if it
  // was punched"). ✎ loads the survey's drawing back with no punch on it, and Update S# used to be live from that
  // moment: one press replaced the survey's clipped runs and built turns with its lines as drawn. Refused until Punch
  // Out has run on the edit (punchRefusal - the button, its tooltip and the note under it are tests/turn_refusal.js
  // 21-21e) - ONLY for a survey that was punched: one added un-punched is still the operator's to update as drawn.
  // Here because this world has the real editSurvey and the real replaceSurvey: what the PLAN holds after the press.
  {
    const v = pageWorldWithEnv(), w = v.w;
    await commit(w, pattern(2, 100, 10, 0, 0), ANCH(0));                            // S1, PUNCHED
    w.set({ clip: null, drawn: pattern(2, 100, 10, 0, 300), anchors: ANCH(300) });
    await w.commitPattern();                                                         // S2, added UN-punched
    const held = () => JSON.stringify([w.mission.lines, w.mission.waypoints, w.mission.surveys]);
    const before = held(), punchedWas = w.mission.surveys.map((s) => s.punched).join();
    await w.editSurvey("S1");                                                        // ✎: its drawing back, no punch on it
    const loaded = w.editingSv;
    w.set({ clip: null, drawn: pattern(3, 80, 12, 0, 0, 200), anchors: ANCH(5) });   // redrawn - and NOT punched
    const saves0 = v.env.log.saves;
    await w.commitPattern();                                                         // a press of Update S1
    check("8e. Update S1 on the edit of a PUNCHED survey that has not been punched itself is REFUSED: the plan is "
          + "untouched - S1's clipped runs and its turns where they were - nothing is saved, the edit stays on the "
          + "card, and the banner and the note say Punch Out first",
          () => punchedWas === "true,false" && loaded === "S1" && held() === before && w.editingSv === "S1"
                && v.env.log.saves === saves0
                && v.env.log.banners.some((b) => /^UPDATE S1 REFUSED — S1 was punched, and this edit of it has not been\./.test(b)
                                                 && /Punch Out, then Update S1\.$/.test(b))
                && v.env.log.notes.some((n) => /^Not updated — S1 was punched and this edit of it is not - Punch Out first\.$/.test(n)),
          () => "plan untouched: " + (held() === before) + "; editing " + w.editingSv + "; saves " + saves0 + " -> "
                + v.env.log.saves + "; banner: " + (v.env.log.banners.slice(-1)[0] || "none").slice(0, 60)
                + "; note: " + (v.env.log.notes.slice(-1)[0] || "none").slice(0, 60));
    await commit(w, pattern(3, 80, 12, 0, 0, 200), ANCH(5));                         // Punch Out has run on the edit
    const m = w.mission, s1 = m.surveys.find((s) => s.id === "S1");
    check("8f. ... and once Punch Out has run on the edit, Update S1 replaces S1 where it stands - its three new lines "
          + "in, still first in the order, still punched - and the edit ends",
          () => ids(m) === "S1,S2" && tags(m.lines) === "S1 S1 S1 S2 S2" && s1.punched === true && sound(m)
                && w.editingSv === null,
          () => ids(m) + " | " + tags(m.lines) + " | punched " + s1.punched + " | editing " + w.editingSv);
    const bannersWere = v.env.log.banners.length;
    await w.editSurvey("S2");                                                        // S2 was ADDED un-punched
    w.set({ clip: null, drawn: pattern(4, 60, 10, 0, 300), anchors: ANCH(300) });
    await w.commitPattern();
    const s2 = w.mission.surveys.find((s) => s.id === "S2");
    check("8g. CONTROL - a survey that was ADDED un-punched is still the operator's to update as drawn: S2's edit, "
          + "un-punched, replaces it with its four lines and no refusal is said",
          () => ids(w.mission) === "S1,S2" && tags(w.mission.lines) === "S1 S1 S1 S2 S2 S2 S2" && s2.punched === false
                && w.editingSv === null && v.env.log.banners.length === bannersWere && sound(w.mission),
          () => ids(w.mission) + " | " + tags(w.mission.lines) + " | S2 punched " + s2.punched + " | banners "
                + bannersWere + " -> " + v.env.log.banners.length);
  }

  // ── 9. editSurvey / applySurveySettings ────────────────────────────────────────────────────────────────────────
  {
    const w = pageWorld();
    await commit(w, pattern(2, 100, 10, 0, 0), ANCH(0));
    const st = { boundary: [P(-5, -5), P(50, -5), P(50, 120)], max_depth_m: 40, lead_mode: "s", lead_in: 10,
                 lead_out: 12, turn_ease: "eased" };
    w.mission.surveys[0].settings = st;
    w.mission.surveys[0].name = "Pier";
    await w.editSurvey("S1");
    const E = w.surveySettingsNow();
    check("9. ✎ loads S1 back onto the card: its drawing (corners, alignment), its boundary CLOSED, Max depth 40, leads "
          + "10 s / 12 s, eased turns - the card in SURV, S1 being edited",
          () => w.editingSv === "S1" && w.pat.A && Math.abs(w.pat.A.lat - ANCH(0).A.lat) < 1e-12 && w.pat.align === 1
                && Math.abs(w.pat.C.lon - ANCH(0).C.lon) < 1e-12 && w.boundaryClosed && w.boundary.length === 3
                && E.max_depth_m === 40 && E.lead_mode === "s" && E.lead_in === 10 && E.lead_out === 12
                && E.turn_ease === "eased" && w.mission.lead_in === 10,
          () => JSON.stringify({ ed: w.editingSv, E }));
    const w2 = pageWorld();
    await commit(w2, pattern(2, 100, 10, 0, 0), ANCH(0));
    w2.mission.surveys[0].pattern = null;
    await w2.editSurvey("S1");
    check("9b. a survey with no recorded drawing (planned before surveys were kept) cannot be loaded back - nothing "
          + "changes (9d: the note says why)",
          () => w2.editingSv === null && w2.pat.A === null);
    const w3 = pageWorld();
    await commit(w3, pattern(2, 100, 10, 0, 0), ANCH(0));
    delete w3.mission.surveys[0].settings;
    w3.mission.lead_in = 7;
    await w3.editSurvey("S1");
    check("9c. a survey from before phase 2 (no settings recorded) loads its drawing and leaves the card's settings as "
          + "they were",
          () => w3.editingSv === "S1" && w3.mission.lead_in === 7 && w3.pat.A !== null);
    // 9e. THE SWITCH COMES BACK WITH THE SURVEY (2026-10-16): one recorded with its area comes back BOUNDED (9), one
    // recorded without an area comes back PATTERN - with the card on Bounded, and an area on it, when the edit was pressed
    const w4 = pageWorld();
    await commit(w4, pattern(2, 100, 10, 0, 0), ANCH(0));
    w4.mission.surveys[0].settings = { boundary: [], max_depth_m: null, lead_mode: "m", lead_in: 0, lead_out: 0, turn_ease: "arc" };
    w4.setBoundary([P(-5, -5), P(50, -5), P(50, 120)]); w4.surveyBounded = true;
    await w4.editSurvey("S1");
    check("9e. EDITING BRINGS THE SURVEY'S OWN SWITCH BACK: S1 recorded in an area comes back Bounded (9); one recorded with "
          + "no area comes back PATTERN, though the card was on Bounded with an area when its edit was pressed",
          () => w.surveyBounded === true && w4.editingSv === "S1" && w4.surveyBounded === false && !w4.boundaryClosed,
          () => JSON.stringify({ s1: w.surveyBounded, s4: w4.surveyBounded, closed4: w4.boundaryClosed }));
    // 9f-9g. THE CARD'S AREA GOES WITH AN EDIT, SO THE EDIT ASKS (the review of 2026-12-25, S4): the survey brings its own
    // area, and one on the card that nothing else holds - kept while the switch is on Pattern, or still being drawn -
    // was replaced with no word unless a pattern was drawn too, and then the question named only the pattern
    const RING9 = () => [P(-5, -5), P(50, -5), P(50, 120), P(-5, 120)];
    const edit9 = async (set, answer) => { const v = pageWorldWithEnv(), x = v.w;
      await commit(x, pattern(2, 100, 10, 0, 0), ANCH(0));
      x.mission.surveys[0].settings = { boundary: [P(-5, -5), P(50, -5), P(50, 120)], max_depth_m: null, lead_mode: "m", lead_in: 0, lead_out: 0, turn_ease: "arc" };
      set(x); v.env.answer = answer; v.env.log.asked.length = 0;
      await x.editSurvey("S1");
      return { asked: v.env.log.asked.map((q) => q.msg), opts: v.env.log.asked.map((q) => q.opts && q.opts.always), ed: x.editingSv, n: x.boundary.length, closed: x.boundaryClosed }; };
    const kept9 = await edit9((x) => { x.setBoundary(RING9()); x.surveyBounded = false; }, false);
    const yes9 = await edit9((x) => { x.setBoundary(RING9()); x.surveyBounded = false; }, true);
    const open9 = await edit9((x) => { x.setBoundary(RING9().slice(0, 2)); }, false);
    const own9 = await edit9((x) => { x.setBoundary([P(-5, -5), P(50, -5), P(50, 120)]); x.surveyBounded = true; }, false);
    const none9 = await edit9(() => {}, false);
    check("9f. AN EDIT ASKS BEFORE IT REPLACES AN AREA NOTHING ELSE HOLDS: one kept on the card while the switch is on "
          + "Pattern, or one still being drawn, with no pattern drawn - named with its corners; a no leaves the card as "
          + "it was, a yes loads the survey with its own area",
          () => kept9.asked.length === 1 && kept9.opts[0] === true
                && kept9.asked[0] === "S1's drawing is loaded onto the card. It brings its own survey area, so the survey area on the card (4 corners) is DISCARDED too."
                && kept9.ed === null && kept9.n === 4 && yes9.ed === "S1" && yes9.n === 3
                && open9.asked.length === 1 && /so the survey area being drawn \(2 corners so far\) is DISCARDED too\.$/.test(open9.asked[0])
                && open9.ed === null && open9.n === 2,
          () => JSON.stringify([kept9, yes9, open9]));
    check("9g. ... and not where nothing is lost: the card's area is the survey's own (the plan holds it), or there is none",
          () => own9.asked.length === 0 && own9.ed === "S1" && none9.asked.length === 0 && none9.ed === "S1",
          () => JSON.stringify([own9, none9]));
    // 9h. PUNCH ALL AND INVERT LEAVE THE CARD'S AREA AS IT WAS: the settings they keep hold an area only while it bounds
    // the lines, so one kept while the switch is on Pattern, or one being drawn, came back as none
    const all9 = async (set) => { const v = pageWorldWithEnv(), x = v.w;
      await commit(x, pattern(2, 100, 10, 0, 0), ANCH(0));
      v.env.punch = () => ({ clip: pattern(2, 100, 10, 0, 0) });
      const ring = set(x); const bounded = x.surveyBounded, closed = x.boundaryClosed;
      await x.punchAll();
      return x.boundary === ring && x.boundaryClosed === closed && x.surveyBounded === bounded && x.boundary.length === ring.length; };
    const a9 = [await all9((x) => { const r = RING9(); x.setBoundary(r); x.surveyBounded = false; return r; }),
                await all9((x) => { const r = RING9().slice(0, 2); x.setBoundary(r); x.surveyBounded = true; return r; }),
                await all9((x) => { const r = RING9(); x.setBoundary(r); x.surveyBounded = true; return r; })];
    check("9h. PUNCH ALL PUTS THE CARD'S AREA BACK AS IT WAS, whatever it was: kept while the switch is on Pattern, still "
          + "being drawn (two corners), or bounding the lines - the same corners, closed or open, the switch where it stood",
          () => a9.every(Boolean), () => JSON.stringify(a9));
  }
  {
    // the notes and the question - the env is reachable through a world built with its log kept
    const SVn = pageWorldWithEnv();
    const { w, env } = SVn;
    await commit(w, pattern(2, 100, 10, 0, 0), ANCH(0));
    w.mission.surveys[0].pattern = null;
    await w.editSurvey("S1");
    check("9d. ... and its note names the reason (no recorded drawing) and the way on", () =>
          env.log.notes.some((t) => /no recorded drawing/.test(t) && /draw it again/.test(t)), () => env.log.notes.join(" | "));
    const v = pageWorldWithEnv();
    await commit(v.w, pattern(2, 100, 10, 0, 0), ANCH(0));
    v.w.set({ clip: null }); v.w.pat.A = P(500, 0);                 // a pattern being drawn
    v.env.answer = false;
    await v.w.editSurvey("S1");
    check("9e. ✎ over a pattern being drawn ASKS first (in the simulator too), and a No keeps the drawing and starts no edit",
          () => v.env.log.asked.length === 1 && v.env.log.asked[0].opts.always === true && v.w.editingSv === null
                && v.w.pat.A && Math.abs(v.w.pat.A.lat - P(500, 0).lat) < 1e-12);
  }

  // ── 10. delete and move through the page ───────────────────────────────────────────────────────────────────────
  {
    const v = pageWorldWithEnv();
    for (const e of [0, 300, 600]) await commit(v.w, pattern(2, 100, 10, 0, e), ANCH(e));
    v.env.answer = false;
    await v.w.deleteSurvey("S2");
    const kept = ids(v.w.mission);
    v.env.answer = true; v.w.editingSv = "S2";
    await v.w.deleteSurvey("S2");
    check("10. ✕ asks first (always), a No deletes nothing; a Yes takes S2 out - S3 keeps its number - and ends an edit of it",
          () => kept === "S1,S2,S3" && ids(v.w.mission) === "S1,S3" && v.w.mission.surveys[1].no === 3
                && v.w.editingSv === null && v.env.log.asked.every((a) => a.opts.always === true)
                && /2 line\(s\) and 4 waypoint\(s\)/.test(v.env.log.asked[0].msg),
          () => ids(v.w.mission) + " | " + (v.env.log.asked[0] || {}).msg);
    v.w.moveSurveyRow("S3", -1);
    check("10b. ▲ through the page runs S3 first, saves, and says the new order and that Upload sends it",
          () => ids(v.w.mission) === "S3,S1" && tags(v.w.mission.lines) === "S3 S3 S1 S1"
                && v.env.log.notes.some((t) => /Run order: S3, S1\. Upload sends the new order/.test(t)),
          () => v.env.log.notes.slice(-1)[0]);
  }

  // ── 11. committedPatternInfo(sv) and cardSurveyId ──────────────────────────────────────────────────────────────
  {
    const w = pageWorld();
    await commit(w, pattern(4, 200, 10, 0, 0), ANCH(0));            // S1: N-S lines 10 m apart
    await commit(w, pattern(3, 150, 25, 90, 400, -300), ANCH(400)); // S2: E-W lines 25 m apart
    const all = w.committedPatternInfo(), s1 = w.committedPatternInfo("S1"), s2 = w.committedPatternInfo("S2");
    check("11. each survey is described on its own - S1 4 lines 10 m apart, S2 3 lines 25 m apart at 90° - where the "
          + "whole plan, the old reading (the CONTROL), is BLANK: two surveys at different headings are not one pattern",
          () => all === null && s1 && s1.count === 4 && Math.abs(s1.spacing - 10) < 0.05
                && s2 && s2.count === 3 && Math.abs(s2.spacing - 25) < 0.05 && Math.abs(((s2.direction % 180) + 180) % 180 - 90) < 0.5,
          () => JSON.stringify({ all, s1: s1 && [s1.count, s1.spacing.toFixed(2)], s2: s2 && [s2.count, s2.spacing.toFixed(2), s2.direction.toFixed(1)] }));
    w.cardSv = null; const last = w.cardSurveyId();
    w.cardSv = "S1"; const picked = w.cardSurveyId();
    w.editingSv = "S2"; const editing = w.cardSurveyId();
    w.editingSv = null; w.cardSv = "S9"; const gone = w.cardSurveyId();
    check("11b. the card describes the survey being edited, else the row picked, else the last listed - and a picked "
          + "survey since deleted falls back to the last",
          () => last === "S2" && picked === "S1" && editing === "S2" && gone === "S2", [last, picked, editing, gone].join(","));
  }

  // ── 12. renderSurveyTable ──────────────────────────────────────────────────────────────────────────────────────
  {
    const v = pageWorldWithEnv();
    for (const e of [0, 300, 600]) await commit(v.w, pattern(2, 100, 10, 0, e), ANCH(e));
    v.w.mission.surveys[1].name = 'Bob\'s "<pier>"';
    v.w.mission.surveys[2].pattern = null;
    v.w.renderSurveyTable();
    const tb = v.env.els["#sv_table"], html = tb.innerHTML;
    const idsIn = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
    const acts = [...html.matchAll(/<(\w+)[^>]*data-act="([^"]+)"[^>]*>/g)];
    // (3 rows x 6 ids, and the PICKED row's actions - four since phase 3a, five with 3b's hold, six with the sortie
    //  mark of 2026-12-21, seven with Mark done of 2026-12-26 - S3, the one just committed)
    check("12. one row per survey, in run order; EVERY control - row, name, ▲ ▼ ✎ ✕, and the picked row's seven "
          + "actions - carries a unique id (the controls window forwards clicks and edits BY ID)",
          () => /S1<\/span>[\s\S]*S2<\/span>[\s\S]*S3<\/span>/.test(html) && idsIn.length === 25
                && new Set(idsIn).size === 25 && acts.length === 22 && acts.every((m) => / id="/.test(m[0]))
                && /id="svr2_go"/.test(html) && !/id="svr0_go"/.test(html),
          () => idsIn.length + " ids, " + new Set(idsIn).size + " unique, " + acts.length + " actions");
    check("12b. ▲ is disabled on the first row, ▼ on the last, ✎ on the survey with no recorded drawing - and only there",
          () => /id="svr0_up"[^>]* disabled/.test(html) && !/id="svr1_up"[^>]* disabled/.test(html)
                && /id="svr2_dn"[^>]* disabled/.test(html) && !/id="svr1_dn"[^>]* disabled/.test(html)
                && /id="svr2_ed"[^>]* disabled/.test(html) && !/id="svr0_ed"[^>]* disabled/.test(html));
    check("12c. a name with quotes and angle brackets is ESCAPED into the field, never parsed as markup",
          () => html.includes('value="Bob\'s &quot;&lt;pier&gt;&quot;"') && !html.includes("<pier>"));
    const writes = tb.writes;
    v.w.mission.surveys[0].name = "typed";
    v.env.document.activeElement = { tagName: "INPUT", inside: "sv_table" };
    v.w.renderSurveyTable();
    const heldOff = tb.writes === writes;
    v.env.document.activeElement = null;
    v.w.renderSurveyTable();
    check("12d. the table is NOT rebuilt under a name being typed, and is the moment the field lets go",
          () => heldOff && tb.writes === writes + 1 && tb.innerHTML.includes('value="typed"'));
    v.w.renderSurveyTable();
    check("12e. ... and nothing changed, nothing is rewritten (the table is not rebuilt every frame)", () => tb.writes === writes + 1);
    // 12e2 (the review of 2026-11-29): the units pill is a change - the rows kept km after a switch to nm
    v.env.unit = "nm"; v.w.renderSurveyTable(); v.env.unit = undefined;
    const inNm = tb.innerHTML, textNm = inNm.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");   // (the row holds its parts with no-break spaces)
    check("12e2. ... but a units switch IS one: the table is rebuilt in the new unit",
          () => tb.writes === writes + 2 && / nm\b/.test(textNm) && !/\d m\b/.test(textNm),
          () => "writes " + (tb.writes - writes) + "; " + ((textNm.match(/[\d.]+ n?m\b/g) || []).slice(0, 4).join(", ")));
    v.w.renderSurveyTable();
    v.w.editingSv = "S2"; v.w.renderSurveyTable();
    check("12f. the survey being edited is marked on its row, and the note under the table says what Update will do",
          () => /class="svrow[^"]* edit"[^>]*data-sv="S2"/.test(tb.innerHTML) && v.env.els["#sv_note"].style.display === ""
                && /EDITING S2 .* Update S2 replaces it where it stands/.test(v.env.els["#sv_note"].textContent),
          () => v.env.els["#sv_note"].textContent);
    const e2 = pageWorldWithEnv();
    e2.w.renderSurveyTable();
    check("12g. a plan with no surveys shows no table", () => e2.env.els["#sv_table"].style.display === "none"
          && e2.env.els["#sv_head"].style.display === "none");
    // 12h. UNBLOCK (2026-11-06): a survey holding a leg the last Upload refused gets the way on from that refusal on its
    // row - picked or not - and only that survey; one with no drawing to punch again is not offered it.
    v.w.editingSv = null;
    const s2wp = v.w.mission.waypoints.filter((p) => p.sv === "S2");
    const s3wp = v.w.mission.waypoints.filter((p) => p.sv === "S3");
    v.w.runUnsafe = [[s2wp[0], { lat: s2wp[1].lat, lon: s2wp[1].lon }], [s3wp[0], { lat: s3wp[1].lat, lon: s3wp[1].lon }]];
    v.w.renderSurveyTable();
    const h12 = tb.innerHTML;
    v.w.runUnsafe = [];
    v.w.renderSurveyTable();
    const h12b = tb.innerHTML;
    check("12h. a survey holding a leg the last Upload refused offers Unblock on its own row (and only it); one with no "
          + "recorded drawing is not offered it; with the refusal gone, neither is",
          () => /id="svr1_unb" data-act="unblock" data-sv="S2"/.test(h12) && !/id="svr0_unb"/.test(h12)
                && !/id="svr2_unb"/.test(h12) && !/data-act="unblock"/.test(h12b),
          () => [...h12.matchAll(/id="(svr\d_unb)"/g)].map((m) => m[1]).join(",") + " | after: "
                + [...h12b.matchAll(/id="(svr\d_unb)"/g)].map((m) => m[1]).join(","));
    // 12i. (review 2026-11-06) ONLY A LEG INSIDE ONE SURVEY: the approach from the boat into S2, and the leg from S1's
    // end into S2's start, both END in S2 - and no strike of S2's lines changes the water they cross
    const unbs = (h) => [...h.matchAll(/id="(svr\d_unb)"/g)].map((m) => m[1]).join(",");
    const s1wp = v.w.mission.waypoints.filter((p) => p.sv === "S1");
    v.w.runUnsafe = [[P(-500, -500), { lat: s2wp[0].lat, lon: s2wp[0].lon }],
                     [s1wp[s1wp.length - 1], { lat: s2wp[0].lat, lon: s2wp[0].lon }]];
    v.w.renderSurveyTable();
    const h12i = tb.innerHTML;
    check("12i. a refused leg that only ENDS in a survey - the approach from the boat, the leg from the survey before - "
          + "does not offer Unblock: both its ends must be that survey's own",
          () => !/data-act="unblock"/.test(h12i), () => "offered: " + (unbs(h12i) || "none"));
    // 12j. Update S2 after the refusal: the refused legs are history - until the next route command refuses again
    v.w.runUnsafe = [[s2wp[0], { lat: s2wp[1].lat, lon: s2wp[1].lon }]];
    v.w.editingSv = "S2";
    await commit(v.w, pattern(2, 100, 10, 0, 300), ANCH(300));     // the same drawing: its waypoints where they were
    v.w.renderSurveyTable();
    const h12j = tb.innerHTML;
    const s2now = v.w.mission.waypoints.filter((p) => p.sv === "S2");
    const sameEnds = s2now.length === s2wp.length && Math.abs(s2now[0].lat - s2wp[0].lat) < 1e-9
                     && Math.abs(s2now[1].lat - s2wp[1].lat) < 1e-9;
    v.w.runUnsafe = [[s2now[0], { lat: s2now[1].lat, lon: s2now[1].lon }]];          // a NEW refusal (a new array)
    v.w.renderSurveyTable();
    const h12k = tb.innerHTML;
    check("12j. Update S2 after the refusal takes its Unblock away - even with its waypoints back where the refused leg "
          + "ran - and the next refusal of S2's legs offers it again",
          () => sameEnds && !/id="svr1_unb"/.test(h12j) && /id="svr1_unb" data-act="unblock" data-sv="S2"/.test(h12k),
          () => "same ends " + sameEnds + "; after Update: " + (unbs(h12j) || "none") + "; next refusal: " + (unbs(h12k) || "none"));
    v.w.runUnsafe = [];
    // 12k. PLAN B (the survey window phase 3): the picked row of a survey whose window deferred lines - with a drawing to
    // load them from - offers Plan B; a row with none deferred, or no drawing, or not picked, does not
    const pbs = (h) => [...h.matchAll(/id="(svr\d_planb)" data-act="planb" data-sv="(S\d)"/g)].map((m) => m[1] + ":" + m[2]).join(",");
    const svs = v.w.mission.surveys, run = { a: P(0, 0), b: P(0, 50), why: "tide", need_m: 0.4 };
    const keep = svs.map((s) => s.deferred);
    // (S1 none deferred; S2 and S3 two each - S3 has no recorded drawing)
    svs.forEach((s) => { s.deferred = s.id === "S1" ? null : [{ ...run, i: 1 }, { ...run, i: 3 }]; });
    const noDraw = svs.find((s) => !(s.pattern && s.pattern.A && s.pattern.B));
    const picks = {};
    for (const s of svs) { v.w.cardSv = s.id; v.w.renderSurveyTable(); picks[s.id] = pbs(tb.innerHTML); }
    v.w.cardSv = "S2"; v.w.renderSurveyTable();
    const tip2 = (tb.innerHTML.match(/id="svr1_planb"[^>]*title="([^"]*)"/) || [])[1] || "";
    svs.forEach((s, k) => { s.deferred = keep[k]; });
    const ls = grab("renderSurveyTable").length && H.match(/else if\(act === "planb"\) planBFrom\(id\)\.catch\(/);
    check("12k. the picked row of a survey whose window deferred lines offers PLAN B - not a row with none deferred, one "
          + "with no drawing to load them from, or a row not picked - its tip saying it loads them as a NEW survey and "
          + "leaves this one as it is; the table's click sends it to planBFrom",
          () => picks.S1 === "" && picks.S2 === "svr1_planb:S2" && picks.S3 === "" && noDraw && noDraw.id === "S3"
                && /load the 2 line\(s\) this survey's window deferred onto the card as a NEW survey/.test(tip2)
                && /S2 Bob's &quot;&lt;pier&gt;&quot; stays as it is\.\nMore: Operations manual 9\.9 [^\n]*$/.test(tip2) && !!ls,   // (its name, escaped once)
          () => JSON.stringify(picks) + " | no drawing: " + (noDraw && noDraw.id) + " | tip ..." + tip2.slice(-90));
    // 12k2. ... and the row's tip counts the lines its record could not hold among the deferred, never as drawn (the
    // review of 2026-11-29, its second round: "5 line(s) DEFERRED - dashed lavender on the chart", then of 3 of them
    // "not dashed")
    svs.forEach((s) => { if (s.id === "S2") { s.deferred = [{ ...run, i: 1 }, { ...run, i: 3 }]; s.deferred_cut = 3; } });
    v.w.renderSurveyTable();
    const rowTip = (tb.innerHTML.match(/id="svr1" data-act="pick" data-sv="S2" title="([^"]*)"/) || [])[1] || "";
    svs.forEach((s, k) => { s.deferred = keep[k]; delete s.deferred_cut; });
    const at12 = rowTip.indexOf("DEFERRED");
    check("12k2. a row whose record could not hold all its deferred lines counts them all and calls only the recorded "
          + "ones dashed: \"5 line(s) DEFERRED by its window, not in the plan - 2 of them dashed lavender\" (was: all 5 "
          + "\"dashed lavender\", then 3 of them \"not dashed\")",
          () => /5 line\(s\) DEFERRED by its window, not in the plan - 2 of them dashed lavender on the chart: /.test(rowTip)
                && /3 more deferred lines were too many to record/.test(rowTip),
          () => "tip: ..." + rowTip.slice(Math.max(0, at12 - 12), at12 + 240));
    v.w.cardSv = null;
  }

  // ── 13. the LINES card ─────────────────────────────────────────────────────────────────────────────────────────
  {
    const skel = (() => { // eslint-disable-next-line no-new-func
      return new Function("\"use strict\";\n" + grab("rocEsc") + "\n" + grab("lineTableSkeleton") + "\nreturn lineTableSkeleton;")(); })();
    const rows = [0, 1, 2].map((i) => ({ i, len: "100", tip: "", lead: 0 }));
    const plain = skel(rows, false, [], { len: 300, lead: 0 }, []);
    const same = skel(rows, false, [], { len: 300, lead: 0 }, [], []);
    const grouped = skel(rows, false, [], { len: 300, lead: 0 }, [], [{ j: 0, at: 0, label: "S1" }, { j: 1, at: 2, label: "S2 <Ledge>" }]);
    check("13. LINES: each survey gets a heading row in front of its first line, carrying its own plan and actual cells; "
          + "a plan with no groups is the table exactly as it was",
          () => plain === same && !/lt_s0/.test(plain)
                && /<tr id="lt_s0"[\s\S]*S1[\s\S]*<tr id="lt_r0"[\s\S]*<tr id="lt_r1"[\s\S]*<tr id="lt_s1"[\s\S]*S2 &lt;Ledge&gt;[\s\S]*<tr id="lt_r2"/.test(grouped)
                && /id="lt_s1_plan"/.test(grouped) && /id="lt_s1_act"/.test(grouped));
    const R = grab("renderLineTable");
    check("13b. ... and renderLineTable builds the groups only for MORE than one survey, and fills each heading with the "
          + "sum of ITS lines' plan and actual",
          () => /if\(svList\.length > 1\)\{/.test(R)
                && /const gp = g\.rows\.reduce\(\(a,r\)=>a\+r\.plan,0\), ga = g\.rows\.reduce\(\(a,r\)=>a\+r\.act,0\);/.test(R)
                && /lineTableSkeleton\(lines, anyLead, tt,[\s\S]*?, ht, groups\)/.test(R)
                && /groups\.map\(g => \[g\.at, g\.label\]\)/.test(R));
  }

  // ── 14. the chart labels ───────────────────────────────────────────────────────────────────────────────────────
  {
    const calls = [];
    const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => calls.push([k, ...a])),
                                set: (t, k, v) => { t[k] = v; if (k === "fillStyle") calls.push(["fill", v]); return true; } });
    // eslint-disable-next-line no-new-func
    const draw = new Function("ctx", "SV", "M", "\"use strict\";\nconst surveyLabel = SV.surveyLabel; let editingSv = 'S2';"
      + " const mission = M;\n" + grab("drawSurveyLabels") + "\nreturn drawSurveyLabels;")(ctx, SV,
      { lines: [Ln(0, 1, "S1"), Ln(2, 3, "S1"), Ln(4, 5, "S2")],
        surveys: [{ id: "S1", no: 1, name: "Pier" }, { id: "S2", no: 2, name: "" }, { id: "S3", no: 3, name: "" }] });
    draw((lat, lon) => ({ x: Math.round((lat - 44.9) * 1e4), y: 0 }));
    const texts = calls.filter((c) => c[0] === "fillText").map((c) => c[1] + "@" + c[2]);
    const fills = calls.filter((c) => c[0] === "fill").map((c) => c[1]);
    check("14. the chart names each survey beside its FIRST line's start - 'S1 Pier' at line 1, 'S2' at its own first "
          + "line - the one being edited in the editor's cyan, marked so; a survey with no lines is not drawn",
          () => JSON.stringify(texts) === JSON.stringify(["S1 Pier@5", "S2 — editing@9"])
                && fills[fills.length - 2] === "#ffd76a" && fills[fills.length - 1] === "#39c0ff",
          () => JSON.stringify(texts) + " " + JSON.stringify(fills));
  }

  // ═══ PHASE 3a (2026-10-02): backwards, upload from here, Go-To start, line progress, the water stamp, Punch all ═══

  // ── 15. runBackwards and its place in the punch ─────────────────────────────────────────────────────────────────
  {
    const A = { lat: 1 }, B = { lat: 2 }, C = { lat: 3 }, D = { lat: 4 };
    const r = SV.runBackwards([[A, B], [C, D]]);
    check("15. BACKWARDS walks the punch's runs from the other end: the last run first, each the other way - the same "
          + "path entered where it used to end",
          () => r.length === 2 && r[0][0] === D && r[0][1] === C && r[1][0] === B && r[1][1] === A
                && SV.runBackwards([]).length === 0 && SV.runBackwards(null).length === 0);
    const PO = grab("punchOut");
    const iOrder = PO.indexOf("const ro=regionOrder("), iRev = PO.indexOf("if(patReverse) ro.ordered = runBackwards(ro.ordered);"),
          iShort = PO.indexOf("const shortened = ro.ordered.map");
    check("15b. ... applied to the ORDERED runs, after regionOrder and BEFORE the margins, leads and turns are built - so "
          + "they are built for the reversed path",
          () => iOrder > 0 && iRev > iOrder && iShort > iRev, [iOrder, iRev, iShort].join(" < "));
  }

  // ── 16. surveyStartIdx / waypointsFrom ──────────────────────────────────────────────────────────────────────────
  {
    const m = THREE();
    const from = SV.waypointsFrom(m, "S2");
    check("16. Upload from S2 sends S2 and everything after it - S3, the free waypoint at the end - and nothing before; "
          + "a survey with no waypoints gives NOTHING, never the whole plan",
          () => SV.surveyStartIdx(m, "S2") === 6 && tags(from) === "S2 S2 S3 S3 -" && from[0].lat === W(5).lat
                && SV.waypointsFrom(m, "S9").length === 0 && SV.surveyStartIdx(m, "S9") === -1,
          () => tags(from));
  }

  // ── 17. addCoverage / coveredM ──────────────────────────────────────────────────────────────────────────────────
  {
    let c = SV.addCoverage([], 10, 20);
    c = SV.addCoverage(c, 50, 60); c = SV.addCoverage(c, 15, 30); c = SV.addCoverage(c, 30.5, 40, 1);
    check("17. coverage merges what overlaps or touches (a gap under a frame's step closes, a real hole stays) and "
          + "counts only what lies inside the asked span",
          () => JSON.stringify(c) === "[[10,40],[50,60]]" && SV.coveredM(c, 0, 100) === 40 && SV.coveredM(c, 35, 55) === 10
                && JSON.stringify(SV.addCoverage(c, 5, 5)) === JSON.stringify(c),
          () => JSON.stringify(c));
  }

  // ── 18-20. trackLineCoverage, surveyProgress, saveLineCov ───────────────────────────────────────────────────────
  {
    const v = pageWorldWithEnv(), w = v.w;
    await commit(w, pattern(2, 100, 10, 0, 0), ANCH(0));            // S1: two 100 m lines
    await commit(w, pattern(1, 100, 10, 0, 300), ANCH(300));        // S2: one
    const L0 = w.mission.lines[0], L1 = w.mission.lines[1];
    const along = (L, m) => { const t = m / G.distTo(L.a, L.b);
      return { lat: L.a.lat + (L.b.lat - L.a.lat) * t, lon: L.a.lon + (L.b.lon - L.a.lon) * t }; };
    const run = (k, L, from, to, step) => { for (let m = from; m <= to + 1e-9; m += step) { w.at(k, along(L, m)); w.trackLineCoverage(); } };
    run(0, L0, 0, 50, 2);
    const p1 = w.surveyProgress("S1"), f50 = w.lineDoneFrac(L0);
    run(0, L0, 50, 92, 2);
    const f92 = w.lineDoneFrac(L0), p2 = w.surveyProgress("S1");
    check("18. a line is covered by the steps she runs ON it; it reads PARTIAL until 90% of it is run, then DONE - by "
          + "coverage, not time",
          () => Math.abs(f50 - 0.5) < 0.02 && p1.done === 0 && p1.any && p1.of === 2
                && f92 >= 0.9 && p2.done === 1 && p2.of === 2,
          () => "50 m: " + f50.toFixed(3) + " " + JSON.stringify(p1) + "; 92 m: " + f92.toFixed(3) + " " + JSON.stringify(p2));
    w.at(-1, null); w.trackLineCoverage();                           // off the line
    w.at(1, along(L1, 0)); w.trackLineCoverage(); w.at(1, along(L1, 60)); w.trackLineCoverage();
    const jump = w.lineDoneFrac(L1);
    w.at(1, along(L1, 10)); w.trackLineCoverage(); w.at(-1, null); w.trackLineCoverage(); w.at(1, along(L1, 20)); w.trackLineCoverage();
    const broken = w.lineDoneFrac(L1);
    check("18b. ... a jump bigger than a frame's step (a resume elsewhere on the line) is NOT coverage between, and a "
          + "frame off the line breaks the run",
          () => jump === 0 && broken === 0, () => "jump " + jump + ", across a break " + broken);
    // the same water run the other way: a reversed line keeps what was run
    const rev = { a: L0.b, b: L0.a, lead_in_m: 0, lead_out_m: 0 };
    check("18c. the SAME line run the other way (a survey punched backwards over it) keeps its coverage - the key and "
          + "the meters are the line's, not its direction's",
          () => w.lineGeoKey(rev) === w.lineGeoKey(L0) && Math.abs(w.lineDoneFrac(rev) - w.lineDoneFrac(L0)) < 1e-9);
    // 18d: the leads are RUN, not coverage - a line run over its coverage alone is done
    {
      const LL = { a: L0.a, b: L0.b, lead_in_m: 20, lead_out_m: 10, sv: "S1" };
      const keep = w.lineCov; w.lineCov = {};
      run(0, LL, 20, 90, 2);                                     // line 0 in the world has LL's two ends
      const fl = w.lineDoneFrac(LL), fbare = w.lineDoneFrac({ a: LL.a, b: LL.b });
      check("18d. a line's LEADS are run, not coverage: run over its coverage alone (20 m in, 10 m out of 100 m) it is "
            + "fully covered, where the same run measured against the whole line is 70%",
            () => Math.abs(fl - 1) < 1e-9 && Math.abs(fbare - 0.7) < 0.01,
            () => "with leads " + fl.toFixed(3) + ", whole line " + fbare.toFixed(3));
      w.lineCov = keep;
    }
    // 18e-18f: what the chart draws MAGENTA (Andy, 2026-11-20: "Color code lines that are done with magenta and hold the
    // color for all completed lines/line segments") - lineDoneSpans, [t0, t1] fractions along the line's own a->b
    {
      const keep = w.lineCov;
      const near = (sp, want) => sp.length === want.length
        && sp.every((s, i) => Math.abs(s[0] - want[i][0]) < 0.01 && Math.abs(s[1] - want[i][1]) < 0.01);
      const show = (sp) => JSON.stringify(sp.map((s) => s.map((x) => +x.toFixed(3))));
      w.lineCov = {}; w.at(-1, null); w.trackLineCoverage();
      const none = w.lineDoneSpans(L0);
      run(0, L0, 20, 50, 2);
      const part = w.lineDoneSpans(L0), back = w.lineDoneSpans(rev);
      w.at(-1, null); w.trackLineCoverage(); run(0, L0, 70, 80, 2);
      const two = w.lineDoneSpans(L0);
      const LL = { a: L0.a, b: L0.b, lead_in_m: 30, lead_out_m: 10, sv: "S1" };
      const leadPart = w.lineDoneSpans(LL);                         // [20,50] + [70,80] inside the coverage [30,90]
      w.lineCov = {}; w.at(-1, null); w.trackLineCoverage(); run(0, L0, 0, 92, 2);
      const done = w.lineDoneSpans(L0), doneLead = w.lineDoneSpans({ ...LL, lead_in_m: 0, lead_out_m: 8 });
      w.lineCov = keep; w.at(-1, null); w.trackLineCoverage();
      check("18e. the chart draws in MAGENTA what she has run of a line: each piece of its coverage while it is partial "
            + "- along the line's own way whichever way it was run, never over its leads - and the WHOLE coverage once "
            + "it is done (92 m of 100 m), so a completed line holds the color whole; nothing for a line not run",
            () => none.length === 0 && near(part, [[0.2, 0.5]]) && near(back, [[0.5, 0.8]])
                  && near(two, [[0.2, 0.5], [0.7, 0.8]]) && near(leadPart, [[0.3, 0.5], [0.7, 0.8]])
                  && near(done, [[0, 1]]) && near(doneLead, [[0, 0.92]]),
            () => [none, part, back, two, leadPart, done, doneLead].map(show).join(" "));
    }
    check("18f. ... and render draws them: the plan-lines loop strokes lineDoneSpans(L) in LINE_DONE_INK - the page's "
          + "--magenta - after the line's amber, so over it, and before the end dots",
          () => {
            const i = H.indexOf("  mission.lines.forEach((L,i)=>{\n    const a = toScreen(L.a.lat,L.a.lon), b = toScreen(L.b.lat,L.b.lon), act = (i===runLineIdx);");
            const loop = i < 0 ? "" : H.slice(i, H.indexOf("\n  drawSurveyLabels(toScreen);", i));
            const amber = loop.indexOf('ctx.setLineDash(act?[]:[7,5]); ctx.strokeStyle = act ? "#ffd76a"');
            const dn = loop.indexOf("const dn = lineDoneSpans(L);"), ink = loop.indexOf("ctx.strokeStyle = LINE_DONE_INK;");
            const dots = loop.indexOf("for(const p of [a,b]){");
            const inkV = (H.match(/^const LINE_DONE_INK = "([^"]+)";/m) || [])[1], css = (H.match(/--magenta:(#[0-9a-fA-F]+);/) || [])[1];
            return !!loop && amber > 0 && dn > amber && ink > dn && dots > ink && !!inkV && inkV === css;
          });
    // 19: by DRAWN line
    run(0, L0, 0, 100, 2);
    w.at(1, along(L1, 0)); w.trackLineCoverage(); run(1, L1, 0, 100, 2);
    const done = w.surveyProgress("S1"), none = w.surveyProgress("S2");
    check("19. a survey is DONE when every one of its lines is; another survey's lines count nothing for it",
          () => done.done === 2 && done.of === 2 && none.done === 0 && !none.any && none.of === 1,
          () => JSON.stringify({ done, none }));
    // 20: saving
    v.env.ls = {}; w.missionLoaded = false; w.saveLineCov(true);
    const before = JSON.stringify(v.env.ls);
    w.missionLoaded = true; w.lineCov = { ...w.lineCov, "1,2,3,4": [[0, 5]] }; w.saveLineCov(true);
    const saved = v.env.ls.asv_line_cov_v1 || {};
    check("20. progress is saved in this browser, PRUNED to the plan's lines - and never before the plan has loaded, "
          + "when pruning to an empty plan would erase it",
          () => before === "{}" && Object.keys(saved).length === 2 && !("1,2,3,4" in saved) && (w.lineGeoKey(L0) in saved),
          () => before + " -> " + Object.keys(saved).join(" | "));
    // 28: clear progress
    w.clearSurveyProgress("S1");
    check("28. Clear progress forgets ONE survey's lines and saves at once", () => !w.surveyProgress("S1").any
          && w.lineDoneFrac(L0) === 0 && !(w.lineGeoKey(L0) in (v.env.ls.asv_line_cov_v1 || {})));
  }

  // ── 21-22. the water stamp ──────────────────────────────────────────────────────────────────────────────────────
  {
    const v = pageWorldWithEnv(), w = v.w;
    v.env.sea.waterOffset = 0.39;
    await commit(w, pattern(2, 100, 10, 0, 0), ANCH(0));
    w.set({ clip: null, drawn: pattern(1, 50, 10, 0, 300), anchors: ANCH(300) }); await w.commitPattern();   // un-punched
    const [s1, s2] = w.mission.surveys;
    check("21. Add to plan stamps a punched survey with the water level its lines were cut at, and when; an un-punched "
          + "one with none",
          () => s1.water_m === 0.39 && typeof s1.punched_at === "string" && !isNaN(Date.parse(s1.punched_at))
                && s2.water_m === null && s2.punched_at === null && s1.settings.reverse === false,
          () => JSON.stringify([s1.water_m, s1.punched_at, s2.water_m]));
    const at = (lvl) => { v.env.sea.waterOffset = lvl; return w.surveyTideMoved(s1); };
    const r = [at(0.39), at(0.20), at(0.14), at(0.64), at(-0.5)];
    // (2026-11-07) a FALL only: every punch is cut at the survey's predicted low, so water over the level it was cut at
    // leaves out only lines deep enough nearer high water - nothing unsafe, and the flag said "re-punch" all up a flood
    check("22. the row flags the tide only once it has FALLEN a quarter meter under the level the lines were cut at "
          + "(signed, negative), never for a rise, and never a survey with no stamp",
          () => r[0] === null && r[1] === null && Math.abs(r[2] + 0.25) < 1e-9 && r[3] === null
                && Math.abs(r[4] + 0.89) < 1e-9 && w.surveyTideMoved(s2) === null,
          () => JSON.stringify(r));
    v.env.sea.waterOffset = -0.5; w.renderSurveyTable();
    const html = v.env.els["#sv_table"].innerHTML;
    check("22b. ... and says so on the row: ⚠ before its figures, FALLEN under the level it was cut at and what it means "
          + "in its tip",
          () => /svinfo">⚠/.test(html)
                && /FALLEN 0\.89 m under the level it was cut at: its lines were cut for deeper water than there is now/.test(html),
          () => (html.match(/svinfo">[^<]*/) || [""])[0] + " | " + (html.match(/FALLEN[^"]*/) || [""])[0]);
    v.env.sea.waterOffset = 0.64; w.renderSurveyTable();
    const htmlRise = v.env.els["#sv_table"].innerHTML;
    check("22c. ... and a row whose water has RISEN over the cut level carries no ⚠ and no tide words",
          () => !/svinfo">⚠/.test(htmlRise) && !/FALLEN|ROSE|RISEN/.test(htmlRise),
          () => (htmlRise.match(/svinfo">[^<]*/) || [""])[0]);
    // 22d (2026-11-07): the stamp says where the level came from - the punch's own words, as the card showed them
    v.env.sea.waterOffset = 0.39;
    const say = "cut at -0.31 m, the lowest predicted along it over the next 1.3 h (Stn, 3 km off)";
    w.patFunnel = { cut: { bufM: 3, waterM: -0.31, setKn: null, held: false, say } };
    await commit(w, pattern(1, 100, 10, 0, 600), ANCH(600));
    const s3 = w.mission.surveys[w.mission.surveys.length - 1];
    w.patFunnel = { cut: { bufM: 3, waterM: -0.31, setKn: null, held: false, say: "x".repeat(900) } };
    await commit(w, pattern(1, 100, 10, 0, 900), ANCH(900));
    const s4 = w.mission.surveys[w.mission.surveys.length - 1];
    w.patFunnel = null;
    check("22d. Add to plan stamps the level the lines were CUT at (the predicted low, not the water now) and the words "
          + "that say where it came from - capped at 400 characters, as the server takes it; with no cut on record, none",
          () => s3.water_m === -0.31 && s3.water === say && s4.water.length === 400 && s1.water === null,
          () => JSON.stringify([s3.water_m, s3.water, s4.water && s4.water.length, s1.water]));
    // 22e: the radius its turns were built at - the punch's own (patFunnel.turnR), to the millimeter; none un-punched
    w.patFunnel = { turnR: 4.81431, cut: { bufM: 3, waterM: 0, setKn: null, held: false, say } };
    await commit(w, pattern(1, 100, 10, 0, 1200), ANCH(1200));
    const s5 = w.mission.surveys[w.mission.surveys.length - 1];
    w.set({ clip: null, drawn: pattern(1, 50, 10, 0, 1500), anchors: ANCH(1500) }); await w.commitPattern();   // un-punched
    const s6 = w.mission.surveys[w.mission.surveys.length - 1];
    w.patFunnel = null;
    check("22e. Add to plan stamps a punched survey with the radius its punch built the turns at, to the millimeter; an "
          + "un-punched one (the last punch's record still standing) and a punch with no radius on record, with none",
          () => s5.turn_r_m === 4.814 && s6.turn_r_m === null && s3.turn_r_m === null,
          () => JSON.stringify([s5.turn_r_m, s6.turn_r_m, s3.turn_r_m]));
  }

  // ── 23. the row's state and the picked row's actions ────────────────────────────────────────────────────────────
  {
    const v = pageWorldWithEnv(), w = v.w;
    await commit(w, pattern(2, 100, 10, 0, 0), ANCH(0));
    await commit(w, pattern(2, 100, 10, 0, 300), ANCH(300));
    w.mission.surveys[1].pattern = null;
    w.cardSv = "S1"; w.renderSurveyTable();
    const h1 = v.env.els["#sv_table"].innerHTML;
    check("23. only the PICKED row carries the actions; Invert is offered where a drawing was recorded, Clear "
          + "progress only where there is progress",
          () => /id="svr0_go"/.test(h1) && /id="svr0_from"/.test(h1) && !/id="svr1_go"/.test(h1)
                && !/id="svr0_rev"[^>]* disabled/.test(h1) && /id="svr0_clr"[^>]* disabled/.test(h1) && />Invert</.test(h1));
    w.mission.surveys[0].settings.reverse = true; w.renderSurveyTable();
    check("23b. ... and a survey that runs inverted offers Forwards", () => />Forwards</.test(v.env.els["#sv_table"].innerHTML));
    w.mission.surveys.forEach((x) => { x.pattern = null; }); w.renderSurveyTable();
    check("23c. Punch all is disabled when no survey has a drawing to punch again, and says why",
          () => v.env.els["#sv_punchall"].disabled === true && /No survey here has a recorded drawing/.test(v.env.els["#sv_punchall"].title));
  }

  // ── 24-25. repunch: Punch all and Invert ────────────────────────────────────────────────────────────────────────
  {
    const v = pageWorldWithEnv(), w = v.w;
    for (const e of [0, 300, 600]) await commit(w, pattern(2, 100, 10, 0, e), ANCH(e));
    w.mission.surveys[2].pattern = null;                               // S3: nothing to punch again
    const s2Before = JSON.stringify(w.mission.lines.filter((l) => l.sv === "S2"));
    // the punch as the chart answers it now: S1 comes out as 3 lines, S2 is REFUSED (a red reversal)
    v.env.punch = ({ pat }) => Math.abs(pat.A.lon - ANCH(0).A.lon) < 1e-12 ? { clip: pattern(3, 90, 10, 0, 0) }
                              : { clip: pattern(2, 100, 10, 0, 300), red: [{ turn: true, run: 1, why: "nogo", by: "a dock / pier" }] };
    v.env.els["#sp_lead_in"].value = "0"; w.mission.lead_in = 7;          // the card's own setting, to come back after
    // (a Plan B was on the card: its lines and outline are its DRAWING's, and Punch all discards the drawing - 24b2)
    w.setPlanB({ only: [1, 3], outlineM: 1.1, lowM: 0 });
    await w.punchAll();
    const m = w.mission, b = v.env.log.banners.slice(-1)[0] || "";
    check("24. Punch all re-punches each survey with a drawing and puts it back WHERE IT STANDS (S1 now 3 lines, still "
          + "first); a REFUSED one is left exactly as it was, one with no drawing skipped - and the banner says which",
          () => ids(m) === "S1,S2,S3" && m.lines.filter((l) => l.sv === "S1").length === 3
                && JSON.stringify(m.lines.filter((l) => l.sv === "S2")) === s2Before
                && tags(m.lines) === "S1 S1 S1 S2 S2 S3 S3"
                && /1 of 3 re-punched \(S1 3L\)/.test(b) && /REFUSED, left as it was: S2 - /.test(b) && /skipped: S3 \(no recorded drawing\)/.test(b),
          () => tags(m.lines) + " | " + b);
    check("24b. ... and the card's own settings are back afterwards, the edit ended, nothing left busy",
          () => w.mission.lead_in === 7 && w.editingSv === null && !w.punchAllBusy && w.pat.A === null,
          () => JSON.stringify({ lead: w.mission.lead_in, ed: w.editingSv, busy: w.punchAllBusy }));
    check("24b2. ... but NOT a Plan B's lines, outline and anchor: they belong to the drawing Punch all discarded, and "
          + "put back on the empty card they made the next survey drawn a nameless 'Plan B' - only those line numbers "
          + "of ITS lines flown, judged against another survey's outline (the phase 3 review, four reviewers)",
          () => w.planB.only === null && w.planB.outlineM === null && w.planB.lowM === null,
          () => JSON.stringify(w.planB));
    // a punch that did not finish (no chart): commitPattern would commit the drawing UN-punched - the repunch must not
    const s1Before = JSON.stringify(w.mission.lines.filter((l) => l.sv === "S1"));
    v.env.punch = () => null;
    const r = await w.repunchSurvey("S1");
    check("24c. a punch that did not finish (no chart) is a refusal: the survey stays as it was - never committed "
          + "un-punched",
          () => !!r.refused && /did not finish/.test(r.refused)
                && JSON.stringify(w.mission.lines.filter((l) => l.sv === "S1")) === s1Before,
          () => JSON.stringify(r));
    // 24d. ... AND PUNCH ALL'S BANNER SAYS WHAT THE PUNCH FOUND (the 2026-12-06 follow-ups). The refusal quoted the hint
    // under the card, which the readout has by then put back to its drag hint - so the banner said "Drag A / B / C ..."
    // for a survey with no chart under it. A punch with no chart is named by what it found (env.noChart, as punchOut
    // leaves it); one that stopped for another reason still quotes the hint.
    const DRAG = "Drag A / B / C to move the pattern, then Punch Out.";
    v.env.els["#sp_hint"].textContent = DRAG;
    v.env.noChart = "no chart came back for it (no ENC coverage here)";
    await w.punchAll();
    const b24d = v.env.log.banners.slice(-1)[0] || "";
    v.env.noChart = null;
    const r24d = await w.repunchSurvey("S1");
    check("24d. ... and Punch all's banner says what that punch found - no chart, and why - not the drag hint under the "
          + "card; a punch that stopped for another reason still quotes the hint",
          () => b24d.indexOf("REFUSED, left as it was: S1 - the punch did not finish: no chart came back for it (no ENC "
                             + "coverage here); S2 - the punch did not finish: no chart came back for it") >= 0
                && !/Drag A/.test(b24d) && r24d.refused === "the punch did not finish (" + DRAG + ")",
          () => b24d + " | " + JSON.stringify(r24d));
    // 25: backwards
    v.env.log.punches.length = 0;
    v.env.punch = ({ reverse }) => ({ clip: reverse ? SV.runBackwards(pattern(3, 90, 10, 0, 0)) : pattern(3, 90, 10, 0, 0) });
    await w.reverseSurvey("S1");
    const back = w.mission.surveys[0], firstAfter = w.mission.lines[0];
    await w.reverseSurvey("S1");
    const fwd = w.mission.surveys[0];
    check("25. Invert punches the survey again with the flag turned over and replaces it where it stands - recorded "
          + "on the survey; pressed again it runs forwards",
          () => v.env.log.punches.length === 2 && v.env.log.punches[0].reverse === true && v.env.log.punches[1].reverse === false
                && back.settings.reverse === true && fwd.settings.reverse === false && ids(w.mission) === "S1,S2,S3"
                && Math.abs(firstAfter.a.lat - pattern(3, 90, 10, 0, 0)[2][1].lat) < 1e-12,
          () => JSON.stringify(v.env.log.punches.map((x) => x.reverse)));
  }

  // ── 25b-25e. INVERTED ON THE CARD (Andy, 2026-12-18: "the backwards function is not working as intended ... the
  // entire pattern will be run in reverse so the highest number line becomes the lowest and each line is run in reverse
  // of its initial direction"). The box acted only inside Punch Out: ticking it dropped the punch on the card and made
  // none, and Add to plan then committed the bare drawing FORWARDS, recorded as running the other way.
  {
    const key = (list) => list.map((l) => l.a.lat.toFixed(7) + "," + l.a.lon.toFixed(7) + ">" + l.b.lat.toFixed(7) + "," + l.b.lon.toFixed(7)).join(" ");
    const want = (runs) => runs.map((r) => r[0].lat.toFixed(7) + "," + r[0].lon.toFixed(7) + ">" + r[1].lat.toFixed(7) + "," + r[1].lon.toFixed(7)).join(" ");
    const drawing = pattern(3, 100, 10, 0, 0);
    // 25b: a drawing added with NO punch
    const f = pageWorldWithEnv();
    f.w.set({ drawn: drawing, anchors: ANCH(0) });
    await f.w.commitPattern();
    const fwdLines = key(f.w.mission.lines);
    const i = pageWorldWithEnv();
    i.w.set({ drawn: drawing, anchors: ANCH(0) }); i.w.setPatReverse(true);
    await i.w.commitPattern();
    const invLines = key(i.w.mission.lines), invWps = i.w.mission.waypoints;
    check("25b. a drawing added to the plan WITHOUT a punch is inverted too: the last line first, each line the other "
          + "way, the waypoints in that order, and the survey recorded as inverted - the control, the box clear, is "
          + "committed as drawn",
          () => fwdLines === want(drawing) && f.w.mission.surveys[0].settings.reverse === false
                && invLines === want(SV.runBackwards(drawing)) && invLines !== fwdLines
                && Math.abs(invWps[0].lat - drawing[2][1].lat) < 1e-12 && Math.abs(invWps[0].lon - drawing[2][1].lon) < 1e-12
                && Math.abs(invWps[5].lat - drawing[0][0].lat) < 1e-12 && Math.abs(invWps[5].lon - drawing[0][0].lon) < 1e-12
                && i.w.mission.surveys[0].settings.reverse === true && i.w.mission.surveys[0].punched === false,
          () => "forwards " + (fwdLines === want(drawing)) + ", inverted " + (invLines === want(SV.runBackwards(drawing))));
    // 25c-25e: the box itself
    const v = pageWorldWithEnv(), w = v.w, L = v.env.log;
    v.env.punch = ({ reverse }) => ({ clip: reverse ? SV.runBackwards(drawing) : drawing });
    w.setCard({ A: ANCH(0).A, B: ANCH(0).B, C: ANCH(0).C, align: 1 });
    w.set({ clip: drawing, transits: [[], []], lead: lead0(3), drawn: drawing, anchors: ANCH(0) });
    w.invertChanged(true);
    await Promise.resolve();
    const punchedInv = w.patClip ? want(w.patClip) : null;
    check("25c. ticking Inverted with a punch on the card makes the punch AGAIN, inverted - the card is not left "
          + "un-punched for Add to plan to commit the bare drawing; and the old punch, cut for the other direction, is "
          + "off the card BEFORE the new one is begun (a punch takes time, and Add to plan may be pressed meanwhile)",
          () => w.patReverse === true && L.punches.length === 1 && L.punches[0].reverse === true && L.punches[0].had === false
                && punchedInv === want(SV.runBackwards(drawing)),
          () => JSON.stringify(L.punches.map((x) => x.reverse)) + " | punched " + (punchedInv !== null));
    w.invertChanged(false);
    await Promise.resolve();
    check("25c2. ... and cleared, it is punched again forwards",
          () => w.patReverse === false && L.punches.length === 2 && L.punches[1].reverse === false && want(w.patClip) === want(drawing),
          () => JSON.stringify(L.punches.map((x) => x.reverse)));
    w.set({ clip: null, drawn: drawing, anchors: ANCH(0) });
    w.invertChanged(true);
    await Promise.resolve();
    check("25d. with NO punch on the card the box makes none: the drawing stays un-punched, the setting taken",
          () => w.patReverse === true && L.punches.length === 2 && w.patClip === null,
          () => L.punches.length + " punches");
    w.set({ clip: drawing, transits: [[], []], lead: lead0(3), drawn: drawing, anchors: ANCH(0) });
    v.env.punch = () => null;
    w.invertChanged(false);
    await Promise.resolve();
    check("25e. a punch that cannot be made again (no chart) leaves the card UN-punched - never the old punch, cut "
          + "for the other direction",
          () => w.patReverse === false && L.punches.length === 3 && w.patClip === null,
          () => L.punches.length + " punches, clip " + (w.patClip === null ? "none" : "kept"));
  }

  // ── 25f-25j. THE DRAWING SHOWS THE WAY IT WILL BE RUN (Andy, 2026-12-18: "show the drawing's direction before a
  // punch"). An inverted drawing looked the same as a forwards one until it was in the plan. The card's drawing now
  // carries a start, an end and an arrowhead on every run (runMarks), read off patternWaypoints - the build Add to
  // plan commits. The screen here: 1 px a meter, x east, y DOWN (north is up), as a chart is.
  {
    const toScreen = (lat, lon) => { const e = G.llEN(lat, lon, REF); return { x: e.e, y: -e.n }; };
    const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.01;
    const px = (ll) => toScreen(ll.lat, ll.lon);
    const UP = -Math.PI / 2, DOWN = Math.PI / 2, ang = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 1e-6;
    const drawing = pattern(3, 100, 10, 0, 0);       // three north-south lines 10 m apart: up, down, up
    const v = pageWorldWithEnv(), w = v.w;
    check("25f. no drawing on the card: nothing is marked", () => w.patDirectionMarks(toScreen) === null);
    w.setCard({ A: ANCH(0).A, B: ANCH(0).B, C: ANCH(0).C, align: 1 });
    w.set({ drawn: drawing, anchors: ANCH(0) });
    const fwd = w.patDirectionMarks(toScreen);
    check("25g. an UN-PUNCHED drawing is marked as it will be run: the start at the first line's first end, the end "
          + "at the last line's far end, and an arrowhead at the middle of each line pointing the way it is run - up, "
          + "down, up",
          () => near(fwd.start, px(drawing[0][0])) && near(fwd.end, px(drawing[2][1])) && fwd.heads.length === 3
                && fwd.heads.every((h, k) => h.run === k && near(h, { x: 10 * k, y: -50 }) && ang(h.a, k % 2 ? DOWN : UP)),
          () => JSON.stringify(fwd));
    w.setPatReverse(true);
    const inv = w.patDirectionMarks(toScreen);
    check("25h. INVERTED, the same drawing with no punch: the start and the end change places, and every arrowhead "
          + "is turned round, the last line's first",
          () => near(inv.start, px(drawing[2][1])) && near(inv.end, px(drawing[0][0])) && inv.heads.length === 3
                && inv.heads.every((h, k) => near(h, { x: 10 * (2 - k), y: -50 }) && ang(h.a, k % 2 ? UP : DOWN)),
          () => JSON.stringify(inv));
    // 25h3. THE ORDER IS KEPT BETWEEN REDRAWS, AND NEVER PAST A CHANGE: a line's end moved IN PLACE (a dragged corner
    // edits the drawing's own points), and the box cleared and ticked again
    const again = w.patDirectionMarks(toScreen);
    const movedTo = P(20, 160), was = drawing[2][1];
    drawing[2][1] = movedTo;
    const moved = w.patDirectionMarks(toScreen);
    drawing[2][1] = was;
    w.setPatReverse(false); const backFwd = w.patDirectionMarks(toScreen);
    w.setPatReverse(true);
    check("25h3. the marks of a drawing that has not changed are the same on the next redraw, and a kept order never "
          + "outlives the drawing: one line's end moved in place moves the start with it, and the box cleared is "
          + "forwards again at once",
          () => JSON.stringify(again) === JSON.stringify(inv) && near(moved.start, px(movedTo)) && !near(moved.start, inv.start)
                && near(backFwd.start, px(drawing[0][0])) && near(w.patDirectionMarks(toScreen).start, px(was)),
          () => JSON.stringify({ moved: moved.start, back: backFwd.start }));
    // the marks are of the plan Add to plan would add: the same order, the same ends
    const built = w.patternWaypointsLines();
    check("25h2. ... and they are of the lines Add to plan would add, in their order",
          () => built.length === 3 && near(inv.start, px(built[0].a)) && near(inv.end, px(built[2].b))
                && inv.heads.every((h, k) => near(h, { x: (px(built[k].a).x + px(built[k].b).x) / 2, y: -50 })));
    // a punch on the card: its runs, in ITS order (here a punch that kept two runs, the far one first)
    // (the un-punched order is KEPT first, forwards - so a punch marked from the kept order would show here)
    w.setPatReverse(false); w.patDirectionMarks(toScreen);
    const punched = [[drawing[2][1], drawing[2][0]], [drawing[0][0], drawing[0][1]]];
    w.set({ clip: punched, transits: [[]], lead: lead0(2), drawn: drawing, anchors: ANCH(0) });
    const pm = w.patDirectionMarks(toScreen);
    check("25i. a PUNCH on the card is marked by its own runs, in the order the punch made, not the drawing's",
          () => near(pm.start, px(drawing[2][1])) && near(pm.end, px(drawing[0][1])) && pm.heads.length === 2
                && ang(pm.heads[0].a, DOWN) && ang(pm.heads[1].a, UP) && near(pm.heads[0], { x: 20, y: -50 }),
          () => JSON.stringify(pm));
    // zoomed out: a run under 24 px on screen carries no arrowhead; the start and the end stay
    const far = (lat, lon) => { const p = toScreen(lat, lon); return { x: p.x * 0.2, y: p.y * 0.2 }; };
    const small = w.patDirectionMarks(far), edge = w.runMarks([[P(0, 0), P(0, 24.1)], [P(5, 23.9), P(5, 0)]], toScreen, 24);
    check("25j. zoomed out until a run is under 24 px long, it carries no arrowhead (a run just over does, one just under "
          + "does not), and the start and the end are still marked; no runs, no marks",
          () => small.heads.length === 0 && near(small.start, far(drawing[2][1].lat, drawing[2][1].lon)) && !!small.end
                && edge.heads.length === 1 && edge.heads[0].run === 0
                && w.runMarks([], toScreen, 24) === null && w.runMarks(null, toScreen, 24) === null,
          () => JSON.stringify({ small: small.heads.length, edge: edge.heads.map((h) => h.run) }));
  }

  // ── 26. THE ROW'S GO-TO RUNS THE SURVEY (Andy, 2026-12-01) ────────────────────────────────────────────────────────
  // It was a bare Go-To to the survey's first waypoint: she arrived, held, and End of plan RTH took her home from its first
  // line. Now it is Upload from and Start in one press, through their own code (the held survey's Continue's shape).
  {
    const v = pageWorldWithEnv(), w = v.w, L = v.env.log;
    await commit(w, pattern(2, 100, 10, 0, 0), ANCH(0));
    await commit(w, pattern(2, 100, 10, 0, 300), ANCH(300));
    const none = () => L.asked.length === 0 && L.uploads.length === 0 && L.starts.length === 0 && L.gotos.length === 0;
    v.env.armed = false; await w.goToSurvey("S2");
    const unarmed = none() && /^Go-To S2: arm first \(and clear E-STOP\)\.$/.test(L.notes.slice(-1)[0] || "");
    v.env.armed = true;
    v.env.els["#b_upload"].disabled = true;
    v.env.els["#b_upload"].title = "She is under way on a plan, and an upload never changes what the boat is doing: Pause, Hold or Stop her first";
    await w.goToSurvey("S2");
    const gated = none() && /^Go-To S2: not now - She is under way on a plan, .*: Pause, Hold or Stop her first\.$/.test(L.notes.slice(-1)[0] || "");
    v.env.els["#b_upload"].disabled = false;
    v.env.answer = false; await w.goToSurvey("S2");
    const declined = L.asked.length === 1 && L.asked[0].title === "Start the autonomous survey" && L.uploads.length === 0
                     && L.starts.length === 0;
    v.env.answer = true; v.env.uploadTakes = false; await w.goToSurvey("S2");
    const notTaken = L.uploads.length === 1 && L.starts.length === 0;
    v.env.uploadTakes = true; v.env.uploadStages = { n: 7, seq: 3 };            // taken STAGED: its record banked
    let again = null, notedThen = null;
    // (the second press once, from inside the first's Start: unhooked first, so a press that is NOT refused ends too)
    v.env.startHook = async () => { v.env.startHook = null; const u = L.uploads.length; notedThen = L.notes.slice(-1)[0] || "";
                                    await w.goToSurvey("S2"); again = L.uploads.length - u; };
    await w.goToSurvey("S2");
    v.env.startHook = null; v.env.uploadStages = undefined;
    const st = L.starts[0] || {};
    const kept = typeof st.stillStaged === "function" ? st.stillStaged() : "no stillStaged";
    w.pendingNext = null;                                                       // the staged slot taken by something else
    const gone = typeof st.stillStaged === "function" ? st.stillStaged() : null;
    check("26. the survey row's GO-TO RUNS THE SURVEY (Andy, 2026-12-01 - it was a bare Go-To to its first waypoint, and End "
          + "of plan RTH took her home from there): refused unarmed, in words; behind the Upload button's own gate, its "
          + "reason quoted; Start's own question FIRST - a No sends nothing; then Upload FROM the survey (its hold not "
          + "released) and Start, confirmed and FRESH, through their own code - never a Go-To; an upload not taken starts "
          + "nothing; a second press while the first is in its Start does nothing; the re-approach stands down from the "
          + "upload to the Start's answer and no longer; and a staged plan replaced meanwhile starts nothing, said",
          () => unarmed && gated && declined && notTaken && L.gotos.length === 0
                && L.uploads.length === 2 && L.uploads.every((u) => u.fromSv === "S2" && u.release === undefined)
                && L.starts.length === 1 && st.confirmed === true && st.fresh === true && st.stagedAt > 0 && again === 0
                && /^Go-To S2: uploading the plan from it on - routed to its first line - to start it\.$/.test(notedThen)
                && w.continueStagedAt === 0 && kept === null
                && /^⚠ GO-TO S2: the plan it staged is no longer aboard - .* NOTHING WAS STARTED: press Go-To on its row again\.$/.test(gone || ""),
          () => JSON.stringify({ unarmed, gated, declined, notTaken, gotos: L.gotos.length, uploads: L.uploads,
                                 st: { c: st.confirmed, f: st.fresh, at: st.stagedAt }, starts: L.starts.length, again,
                                 notedThen, csa: w.continueStagedAt, kept, gone, notes: L.notes.slice(-3) }));
    const sqOf = (src) => { const m = src.match(/guiConfirm\("Start the autonomous survey",\s*"([^"]+)"\)/); return m ? m[1] : null; };
    check("26c. ... and the question it asks first is startRun's own, word for word",
          () => sqOf(grab("goToSurvey")) !== null && sqOf(grab("goToSurvey")) === sqOf(grab("startRun")));
  }
  // ── 27. Upload from here ─────────────────────────────────────────────────────────────────────────────────────────
  {
    const v = pageWorldWithEnv(), w = v.w;
    await commit(w, pattern(2, 100, 10, 0, 0), ANCH(0));
    await commit(w, pattern(2, 100, 10, 0, 300), ANCH(300));
    v.env.els["#b_upload"].disabled = true; v.env.els["#b_upload"].title = "ARM before uploading a plan";
    await w.uploadFromSurvey("S2");
    const gated = v.env.log.uploads.length === 0 && /ARM before uploading a plan/.test(v.env.log.notes.slice(-1)[0] || "");
    // 27b (the review of 2026-11-29): a reason that is a sentence of its own - the VIEW ONLY one - ends in a full stop,
    // and the refusal used to add a second
    v.env.els["#b_upload"].title = "VIEW ONLY — another browser tab is supervising this console. Stop, Pause and E-STOP work from any tab.";
    await w.uploadFromSurvey("S2");
    const note27b = v.env.log.notes.slice(-1)[0] || "";
    check("27b. ... and quotes that reason ONCE-stopped: a reason ending in a full stop gets no second",
          () => /work from any tab\.$/.test(note27b) && !/\.\.$/.test(note27b), () => JSON.stringify(note27b.slice(-40)));
    v.env.els["#b_upload"].disabled = false; await w.uploadFromSurvey("S2");
    check("27. Upload from here stands behind the Upload button's own gate and says its reason; open, it hands doUpload "
          + "the survey (1q-1s in tests/pause_resume.js drive what doUpload does with it)",
          () => gated && v.env.log.uploads.length === 1 && v.env.log.uploads[0].fromSv === "S2");
  }

  // ═══ PHASE 3b (2026-10-02): THE HOLD BEFORE A SURVEY - she waits at its start until Continue ═══

  // ── 29. splitAtHold ─────────────────────────────────────────────────────────────────────────────────────────────
  {
    const m = THREE();
    const none = SV.splitAtHold(m.waypoints, m.surveys);
    m.surveys[1].hold = true;                                         // S2 held
    const a = SV.splitAtHold(m.waypoints, m.surveys);
    m.surveys[2].hold = true;                                         // and S3
    const rel = SV.splitAtHold(SV.waypointsFrom(m, "S2"), m.surveys, "S2");
    m.surveys[0].hold = true;                                         // S1, the first: index 0
    const first = SV.splitAtHold(m.waypoints, m.surveys);
    check("29. the split is at the FIRST held survey's first waypoint, inclusive (a free waypoint before it goes with "
          + "the part); no hold, no split; Continue's release skips the hold it answers and splits at the next; a held "
          + "first survey splits at index 0 - she goes to its start and waits",
          () => none === null && a && a.held === "S2" && a.cut === 6 && tags(a.part) === "S1 S1 S1 S1 S1 - S2"
                && rel && rel.held === "S3" && tags(rel.part) === "S2 S2 S3" && first && first.cut === 0 && first.part.length === 1
                && SV.splitAtHold(m.waypoints, m.surveys.map((x) => ({ ...x, hold: "yes" }))) === null,
          () => JSON.stringify({ a: a && [a.held, a.cut], rel: rel && [rel.held, rel.cut], first: first && first.cut }));
  }

  // ── 30-33. the toggle, Continue, the edit, the label ────────────────────────────────────────────────────────────
  {
    const v = pageWorldWithEnv(), w = v.w;
    await commit(w, pattern(2, 100, 10, 0, 0), ANCH(0));
    await commit(w, pattern(2, 100, 10, 0, 300), ANCH(300));
    const saves = v.env.log.saves;
    w.toggleSurveyHold("S2");
    const on = w.mission.surveys[1].hold === true && v.env.log.saves === saves + 1
               && /Hold before S2 is ON/.test(v.env.log.notes.slice(-1)[0] || "");
    w.cardSv = "S2"; w.renderSurveyTable();
    const h = v.env.els["#sv_table"].innerHTML;
    check("30. the picked row's Hold toggles the hold before its survey, saves the plan and says what Upload will do; "
          + "a held survey shows ⏸ on its row",
          () => { const rows = h.split('<div class="svrow').slice(1);   // one piece per row, in order
                  return on && />Hold: on</.test(h) && rows.length === 2
                         && !/svinfo">⏸/.test(rows[0]) && /svinfo">⏸/.test(rows[1]); },
          () => (h.match(/svinfo">[^<]*/g) || []).join(" | "));
    // 30b (2026-11-21, the path card review, item 6): the row's line in WORDS. It read "⏸⚠3/6 2L(+2) 668m"; each part is
    // named now, " · " between them, the glyphs kept in front of the words they stood for (22b and 30 above still find
    // them first), and the line wraps when it needs a second one instead of being cut off with an ellipsis.
    {
      const raw = (h.match(/svinfo">[^<]*/g) || []).map((x) => x.slice(8)), info = raw.map((x) => x.replace(/\u00a0/g, " "));
      const src = grab("renderSurveyTable"), css = (H.match(/\n {8}#sv_table \.svinfo\{[^}]*\}/) || [""])[0];   // the table's own rule (item 7 lifts its size earlier in the page)
      check("30b. THE ROW'S LINE IN WORDS: \"2 lines · 200 m\", the held one \"⏸ hold · 2 lines · 200 m\" (it read "
            + "\"⏸2L 200m\"); a run part \"3/6 run\" or \"✓ done\", deferred lines \"+2 deferred\", a fall \"⚠ water fell\"; "
            + "the line wrapping, not cut off, and only between parts (each held whole: \"2 lines\" never split)",
            () => info.length === 2 && /^2 lines · \d+(\.\d+)? k?m$/.test(info[0]) && /^⏸ hold · 2 lines · \d+(\.\d+)? k?m$/.test(info[1])
                  && /^⏸\u00a0hold · 2\u00a0lines · /.test(raw[1])
                  && /"✓ done"/.test(src) && /"\/" \+ p\.of \+ " run"/.test(src) && /" \+" \+ dN \+ " deferred"/.test(src)
                  && /"⚠ water fell"/.test(src) && /\.filter\(Boolean\)\s*\.map\(x => x\.replace\(\/ \/g, "\\u00a0"\)\)\.join\(" · "\)/.test(src)
                  && /overflow-wrap:anywhere/.test(css) && !/nowrap|ellipsis/.test(css),
            () => JSON.stringify({ info, css }));
    }
    // Continue: only on the held survey's row, and only open when she is holding
    // (phase 4: where she is and whether it is open is waitState's one answer - the split's own run is a survey that
    //  ends in a loiter under End of plan RTH; the words name where she is, not "its start" of any hold anywhere)
    w.pendingHold = { sv: "S2", at: 1, mode: "loiter" };
    Object.assign(v.env.S, { run: "running", behavior: "survey", run_completion: "loiter", completion: "rth" });
    v.env.S.status = { holding: false }; w.renderSurveyTable();
    const enRoute = v.env.els["#sv_table"].innerHTML;
    v.env.S.status = { holding: true }; w.renderSurveyTable();
    const there = v.env.els["#sv_table"].innerHTML;
    // ... a hold that is NOT the split's (a Go-To's end, an escape): open as before, and said as what it is
    v.env.S.behavior = "goto"; w.renderSurveyTable();
    const elsewhere = v.env.els["#sv_table"].innerHTML;
    v.env.S.behavior = "survey"; w.renderSurveyTable();
    check("31. Continue appears on the HELD survey's row only - closed while she is on her way (said so), open "
          + "(\"Continue S2 ▶\") once she holds where she waits - and a hold somewhere else is said as that, not as "
          + "holding where she waits",
          () => /id="svr1_cont"[^>]* disabled[^>]*>Continue closed: On her way</.test(enRoute) && !/svr0_cont/.test(enRoute)
                && /id="svr1_cont"(?![^>]* disabled)[^>]*title="CONTINUE: upload the plan from this survey on and start it - she is holding where she waits for it\.\nMore: [^"]*"[^>]*>Continue S2 ▶</.test(there)
                && /id="svr1_cont"(?![^>]* disabled)[^>]*she is holding \(goto\), not where she was to wait\.\nMore: [^"]*"[^>]*>Continue S2 ▶</.test(elsewhere),
          () => (there.match(/svr1_cont[^<]*/) || [""])[0] + " || " + (enRoute.match(/svr1_cont[^<]*<?[^<]*/) || [""])[0].slice(-60));
    // 31b. THE COUNTDOWN'S LINE (phase 4): a survey with a start that waits - held, or the one aboard is waiting for -
    // has a line of its own for it, written in place each frame; one she has BEGUN has none unless she is waiting for
    // it (the lab, 2026-11-20: released early, S1's row counted down to its start as she flew it)
    {
      const cdOf = () => { w.renderSurveyTable(); return /id="svr1_cd"/.test(v.env.els["#sv_table"].innerHTML); };
      const hold0 = w.pendingHold;
      w.pendingHold = null;
      const noStart = cdOf();
      w.mission.surveys[1].settings = { ...(w.mission.surveys[1].settings || {}), start_t: Date.now() / 1000 + 7200 };
      w.pendingHold = { sv: "S1", at: 2, mode: "loiter" };          // (a change of key: the table is built again)
      const held = cdOf();
      const L2 = w.mission.lines.find((l) => l.sv === "S2"), k2 = w.mission.lines.indexOf(L2);
      const along = (L, m) => { const t = m / G.distTo(L.a, L.b);
        return { lat: L.a.lat + (L.b.lat - L.a.lat) * t, lon: L.a.lon + (L.b.lon - L.a.lon) * t }; };
      for (let m = 0; m <= 40; m += 2) { w.at(k2, along(L2, m)); w.trackLineCoverage(); }
      w.pendingHold = null;
      const begun = w.surveyProgress("S2").any === true && cdOf();
      w.pendingHold = { sv: "S2", at: 3, mode: "loiter" };
      const waitingAgain = cdOf();
      check("31b. the countdown has a line of its own on a held survey with a start, and none with no start; once she "
            + "has BEGUN the survey it is gone - its row no longer counts down to a start she flew early - unless the "
            + "plan aboard is waiting for it",
            () => noStart === false && held === true && begun === false && waitingAgain === true,
            () => JSON.stringify({ noStart, held, begun, waitingAgain, any: w.surveyProgress("S2").any }));
      delete w.mission.surveys[1].settings.start_t;
      w.pendingHold = hold0; w.renderSurveyTable();
    }
    // 31c. (the phase 4 review) THE WAIT BUTTON SAYS WHEN HOME IS NOT IN EFFECT - shown ON with the hold off, Upload
    // flew it straight through and nothing said so - and turning the hold off says it does not wait at home either;
    // and THE ROW'S CONTINUE IS WRITTEN IN PLACE, so a name box left in focus does not keep it closed and unflashing
    {
      const s2 = w.mission.surveys[1], tb = v.env.els["#sv_table"], hold0 = w.pendingHold;
      s2.settings = { ...(s2.settings || {}), start_t: Date.now() / 1000 + 7200 }; s2.wait = "home"; w.pendingHold = null;
      w.renderSurveyTable(); const homeOn = (tb.innerHTML.match(/<button[^>]*id="svr1_wait"[^>]*>[^<]*</) || [""])[0];
      w.toggleSurveyHold("S2"); const offNote = v.env.log.notes.slice(-1)[0] || "";
      w.renderSurveyTable(); const homeOff = (tb.innerHTML.match(/<button[^>]*id="svr1_wait"[^>]*>[^<]*</) || [""])[0];
      w.toggleSurveyHold("S2"); delete s2.wait;
      // (the loiter's tip promises channels kept out only while Shipping channels is checked - the search keeps none else)
      w.renderSurveyTable(); const loiterTip = (tb.innerHTML.match(/<button[^>]*id="svr1_wait"[^>]*>[^<]*</) || [""])[0];
      delete s2.settings.start_t;
      w.pendingHold = hold0; w.renderSurveyTable();
      const flashes = new Set(), btn = { disabled: false, textContent: "Continue S2 ▶", title: "",
                                         classList: { toggle: (c, on) => { if (on) flashes.add(c); else flashes.delete(c); } } };
      v.env.els["#svr1_cont"] = btn;
      const writes = tb.writes;
      v.env.document.activeElement = { tagName: "INPUT", inside: "sv_table" };
      v.env.S.status = { holding: false }; w.renderSurveyTable();
      const closedInPlace = tb.writes === writes && btn.disabled === true && btn.textContent === "Continue closed: On her way"
                            && /^Continue is closed: she is on her way to where she waits/.test(btn.title);
      v.env.S.status = { holding: true }; w.renderSurveyTable();
      const openInPlace = tb.writes === writes && btn.disabled === false && btn.textContent === "Continue S2 ▶" && !flashes.has("flash");
      v.env.document.activeElement = null; delete v.env.els["#svr1_cont"]; w.renderSurveyTable();
      check("31c. Wait: home shows ON only with Hold on and a start ahead - with the hold off it is 'Wait: home (off)', its "
            + "tip saying it is not in effect and why, and turning the hold off says it does not wait at home either; and "
            + "the waiting row's Continue is written IN PLACE - closed and opened again with a name box in focus and the "
            + "table not rebuilt",
            () => />Wait: home</.test(homeOn) && /title="WAIT AT HOME is ON/.test(homeOn)
                  && />Wait: home \(off\)</.test(homeOff) && /title="WAIT AT HOME is set but NOT IN EFFECT: it needs Hold on and a start ahead, and Hold is off - she flies it as she gets there\. Click for LOITER\.\nMore: [^"]*"/.test(homeOff)
                  && /^Hold before S2 is off - so it does not wait at home either: she flies it as she gets there\.$/.test(offNote)
                  && />Wait: loiter</.test(loiterTip) && /out of navigation channels while Shipping channels is checked\./.test(loiterTip)
                  && closedInPlace && openInPlace,
            () => JSON.stringify({ homeOn: homeOn.slice(-40), homeOff: homeOff.slice(-60), offNote, closedInPlace, openInPlace, btn: [btn.disabled, btn.textContent] }));
    }
    // the gates
    v.env.S.status = { holding: false }; await w.continueHold("S2");
    const notThere = v.env.log.uploads.length === 0 && /she is on her way to where she waits - Continue opens when she is holding there/.test(v.env.log.notes.slice(-1)[0] || "");
    v.env.S.run = "paused"; v.env.S.status = { holding: true }; await w.continueHold("S2");
    const paused = v.env.log.uploads.length === 0 && /press Start/.test(v.env.log.notes.slice(-1)[0] || "");
    v.env.S.run = "running"; await w.continueHold("S1");
    const wrong = v.env.log.uploads.length === 0 && /not waiting for S1/.test(v.env.log.notes.slice(-1)[0] || "");
    check("32. Continue sends nothing unless THIS survey's hold is the one aboard and she is holding there - not on the "
          + "way, not paused (Start would resume the old part)",
          () => notThere && paused && wrong, () => JSON.stringify(v.env.log.notes.slice(-3)));
    v.env.uploadTakes = false; await w.continueHold("S2");
    const noStart = v.env.log.starts.length === 0;
    v.env.uploadTakes = true; await w.continueHold("S2");
    check("32b. holding there, Continue uploads FROM S2 RELEASING its hold, then starts it through the Start button's "
          + "own code - and an upload that was not taken starts nothing",
          () => noStart && v.env.log.uploads.slice(-1)[0].fromSv === "S2" && v.env.log.uploads.slice(-1)[0].release === "S2"
                && v.env.log.starts.length === 1,
          () => JSON.stringify(v.env.log.uploads.slice(-2)) + " starts=" + v.env.log.starts.length);
    // an edit keeps the hold; a delete drops the pending one
    w.editingSv = "S2";
    await commit(w, pattern(3, 80, 10, 0, 300), ANCH(305));
    check("33. a survey edited and updated in place keeps its hold (it is the survey's, not the drawing's)",
          () => w.mission.surveys[1].id === "S2" && w.mission.surveys[1].hold === true);
    w.pendingHold = { sv: "S2", at: 1 }; v.env.answer = true;
    await w.deleteSurvey("S2");
    check("33b. deleting the survey she was told to hold for drops the pending hold - its Continue has nothing to send",
          () => w.pendingHold === null);
  }
  {
    const calls = [];
    const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => calls.push([k, ...a])), set: (t, k, v) => { t[k] = v; return true; } });
    // eslint-disable-next-line no-new-func
    const draw = new Function("ctx", "SV", "M", "\"use strict\";\nconst surveyLabel = SV.surveyLabel; let editingSv = null;"
      + " const mission = M;\n" + grab("drawSurveyLabels") + "\nreturn drawSurveyLabels;")(ctx, SV,
      { lines: [Ln(0, 1, "S1"), Ln(4, 5, "S2")], surveys: [{ id: "S1", no: 1, name: "" }, { id: "S2", no: 2, name: "Ledge", hold: true }] });
    draw(() => ({ x: 0, y: 0 }));
    const texts = calls.filter((c) => c[0] === "fillText").map((c) => c[1]);
    check("33c. the chart marks a held survey's label: \"S2 Ledge ⏸ hold\"",
          () => JSON.stringify(texts) === JSON.stringify(["S1", "S2 Ledge ⏸ hold"]), JSON.stringify(texts));
  }

  console.log(fails ? "\n" + fails + " CHECK(S) FAILED of " + ran : "\nall checks passed (" + ran + ")");
  process.exit(fails ? 1 : 0);
})();

// A page world whose env (the elements, the notes, the confirmation answer) the checks can reach.
function pageWorldWithEnv() {
  const els = {};
  for (const id of ["sv_table", "sv_head", "sv_note", "sp_mindepth", "sp_maxdepth", "sp_lead_mode", "sp_lead_in",
                    "sp_lead_out", "sp_turn_ease", "sp_align", "sp_add", "sp_hint", "sp_reverse", "sv_punchall",
                    "b_upload"]) els["#" + id] = el(id);
  els["#sp_mindepth"].value = "2";
  const env = { els, log: { notes: [], asked: [], saves: 0, modes: [], banners: [], punches: [], gotos: [], uploads: [] },
                answer: true, SVM: SV, G, document: { activeElement: null }, sea: { waterOffset: 0 }, armed: true,
                ls: {}, punch: null, S: { run: "idle", status: {} } };
  env.log.starts = [];
  const w = buildWorld(env);
  return { w, env };
}
function buildWorld(env) {
  // eslint-disable-next-line no-new-func
  const f = new Function("env", "\"use strict\";\n"
    + "const $ = (s) => env.els[s]; const document = env.document;\n"
    + "const {replaceSurvey, moveSurvey, removeSurvey, surveyLabel, normalizeSurveys,"
    + " runBackwards, surveyStartIdx, waypointsFrom, addCoverage, coveredM} = env.SVM;\n"
    + "const llEN = env.G.llEN, distTo = env.G.distTo, toEN = env.G.toEN; const sea = env.sea;\n"
    + "let runLineIdx = -1, asv = null, missionLoaded = true;\n"
    + "const lsGet = (k, d) => (k in env.ls ? env.ls[k] : d), lsSet = (k, v) => { env.ls[k] = JSON.parse(JSON.stringify(v)); };\n"
    + "const canCommand = () => !!env.armed;\n"
    // the hold before a survey (3b): what the vessel says about holding, the split's record, Start as a press
    + "let S = env.S; let pendingHold = null; const setPendingHold = (v) => { pendingHold = v; };\n"
    // (what it was handed, and the re-approach's stand-down as it stood at the Start - the row's Go-To, 26)
    + "const startRun = async (o) => { env.log.starts.push({...(o || {}), stagedAt: continueStagedAt});"
    + "  if(env.startHook) await env.startHook(o); return env.startTakes !== false; };\n"
    // punchRefusal's wording asks these about a red reversal (the refusal itself is tests/turn_refusal.js's subject)
    + "const roleSpeed = () => 'survey', minTurnRadiusM = () => 5, kindsSummary = () => 'a dock / pier';\n"
    // punchRefusal judges a slower turn against the slowest WHOLE KNOT on offer (2026-10-09): none in this world
    + "const V = { SPEED_KN: { low: 1.5, survey: 3.0, high: 6.0 }, SPEED_STEPS: [] };\n"
    + "const doGoTo = async (t) => { env.log.gotos.push(t); }; const doUpload = async (o) => { env.log.uploads.push(o);"
    + "  if(env.uploadStages !== undefined) pendingNext = env.uploadStages; return env.uploadTakes !== false; };\n"
    // the punch, as the suite says it came out: {clip, red} - or null for a punch that did not finish (no chart)
    // (... and one with no chart says what it found, as punchOut leaves it - env.noChart, 24d)
    + "const punchNow = async () => { env.log.punches.push({reverse: patReverse, A: pat.A && {...pat.A}, had: !!patClip});"
    + "  patNoChart = null; const r = env.punch ? env.punch({pat, reverse: patReverse}) : null;"
    + "  if(!r){ patClip = null; if(env.noChart){ patNoChart = env.noChart; patNoChartKey = patPlaceKey(); } return; }"
    + "  patClip = r.clip; patTransits = r.clip.slice(1).map(() => []); patLead = r.clip.map(() => ({in: 0, out: 0}));"
    + "  patRed = r.red || []; patJoined = true; ANCHORS = {A: pat.A, B: pat.B, C: pat.C, align: pat.align}; };\n"
    // (the distance unit the units pill sets - env.unit, 12e2; km, written in meters, unless a check switches it)
    + "const distUnit = () => env.unit || 'km';\n"
    + "const fmtDist = (m) => distUnit() === 'nm' ? (m / 1852).toFixed(2) + ' nm' : Math.round(m) + ' m';\n"
    + "let mission = {lines: [], waypoints: [], surveys: [], lead_mode: 'm', lead_in: 0, lead_out: 0, turn_ease: 'arc'};\n"
    + "let planKind = null; const NO_LEAD = {in: 0, out: 0};\n"
    + "let patClip = null, patTransits = [], patLead = [], patRepunchT = null, punchInFlight = null, drawn = [];\n"
    + "let patRed = [], patJoined = true, patDropped = null, patFunnel = null; let turnSlowAt = {}; let ANCHORS = null;\n"
    + "let pat = {A: null, B: null, C: null, align: 0}, mode = 'pan', boundary = [], boundaryHoles = [], spFit = null, boundaryClosed = false, boundDrag = null;\n"
    + "let surveyBounded = true;\n"   // the Survey tab's switch (2026-10-16): BOUNDED, as these checks assumed; 9e drives it
    + decl(/^let editingSv = [^;]*;/m) + "\n" + decl(/^let cardSv = [^;]*;/m) + "\n"
    + decl(/^let patNoChart = [^;]*;/m) + "\n"   // what the last Punch Out found with no chart: punchRefusal says it
    + decl(/^const LEAD_MAX_M = [^;]*;/m) + "\n" + decl(/^const LINE_PART_OFFSET_M = [^;]*;/m) + "\n"
    + decl(/^let _drawnLines = [^;]*;/m) + "\n" + decl(/^let _svTableKey = [^;]*;/m) + "\n"
    + decl(/^let patReverse = [^;]*;/m) + "\n" + decl(/^const RUN_HEAD_MIN_PX = [^;]*;/m) + "\n" + decl(/^let patDirMemo = [^;]*;/m) + "\n" + decl(/^const SURVEY_TIDE_FLAG_M = [^;]*;/m) + "\n"
    // the survey window (2026-11-19): its start and duration ride the settings; ✎ reads the strip (stubbed: the strip
    // itself is tests/survey_window.js 11)
    + decl(/^let patStartT = [^;]*;/m) + "\n" + decl(/^const WATER_WINDOW_MAX_H = [^;]*;/m) + "\n"
    // ... and the lines its window deferred (phase 2): the record Add to plan writes, the row's count and tip (12k)
    + decl(/^let patDefer = [^;]*;/m) + "\n" + decl(/^const SURVEY_DEFERRED_MAX = [^;]*;/m) + "\n"
    // ... and Plan B (phase 3): its lines and outline ride the settings, its button rides the row (12l)
    + decl(/^let patOnly = [^;]*;/m) + "\n" + "const patSourceAll = () => drawn;\n"
    // ... and what the phase 3 review added: the anchor level, the drawing a Plan B's numbers are of, the search's word
    + decl(/^let patOutlineLowM = [^;]*;/m) + "\n" + decl(/^let patPlanBSay = [^;]*;/m) + "\n"
    + grab("planBSig") + "\n" + grab("planBDrawingCheck") + "\n"
    + "let punchLevel = null; const punchLevelFor = () => null; const tideStripRefresh = () => Promise.resolve();\n"
    + decl(/^const LINE_DONE_FRAC = [^;]*;/m) + "\n" + decl(/^const COV_STEP_MAX_M = [^;]*;/m) + "\n"
    + decl(/^const LINE_COV_KEY = [^;]*;/m) + "\n" + "let lineCov = {};\n" + decl(/^let covPrev = [^;]*;/m) + "\n"
    // (the record's keeping on the console is tests/coverage_record.js's: here what is to send is noted and nothing sent)
    + "const LINE_COV_DIRTY_KEY = 'asv_line_cov_dirty_v1'; const covDirty = new Set(), covDrop = new Set(); const covSend = () => {};\n"
    + decl(/^let punchAllBusy = [^;]*;/m) + "\n"
    + "const flushRepunch = async () => {}; const updatePatReadout = () => {};\n"
    + "const currentPattern = () => ({anchors: ANCHORS}); const patSourceLines = () => drawn;\n"
    + "const resetPattern = () => { editingSv = null; pat = {A: null, B: null, C: null, align: pat.align}; patClip = null;"
    + " patRed = []; patReverse = false; patNoChart = null; };\n"
    + "const recalcCommittedForSpeed = () => {}; const saveMission = () => { env.log.saves++; };\n"
    + "const render = () => {}; const renderLineTable = () => {}; const showBanner = (t) => env.log.banners.push(t);\n"
    + "const flashNote = (t) => env.log.notes.push(t);\n"
    + "const guiConfirm = (title, msg, opts) => { env.log.asked.push({title, msg, opts}); return Promise.resolve(env.answer); };\n"
    + "const setMode = (m) => { env.log.modes.push(m); mode = m; };\n"
    + "const updateLeadNote = () => {}; const updateEaseNote = () => {};\n"
    // UNBLOCK (2026-11-06): the legs the last Upload refused, which a row's Unblock button is offered against (12h)
    + "let runUnsafe = [];\n" + decl(/^const _eqLL=[^;]*;/m) + "\n" + decl(/^let unblockDone = [^;]*;/m) + "\n"
    // the clearing itself is tests/auto_clear.js's: here only what Add to plan tells it (stop; this survey was Updated)
    + "const stopClearingFor = () => {};\n"
    // THE WAIT (the survey window phase 4): the row's Wait button, its countdown, and Continue's one answer. The run's
    // kind and End of plan ride env.S; what is aboard is never short here (the fuel question: tests/survey_wait.js)
    + decl(/^let continueHoldBusy = [^;]*;/m) + "\n" + decl(/^const CHAINABLE_BEHAVIORS = [^;]*;/m) + "\n"
    + decl(/^let continueStagedAt = [^;]*;/m) + "\n" + decl(/^let goToSurveyBusy = [^;]*;/m) + "\n"
    // (the Upload button's title is quoted as the refusal reason without its manual line - tests/tip_brevity.js 4)
    + grab("tipBody") + "\n"
    + "const waitFuelShort = () => env.fuelShort || null; const fuelFmt = (m, x) => String(x); const logClient = () => {};\n"
    + "const roleSpeedMS = () => 2.0; const setMsNow = () => 0;\n" + decl(/^const WAIT_SET_FLOOR_MS = [^;]*;/m) + "\n"
    // (a staged upload's record, kept beside the hold's: none here but what a check sets)
    + "let pendingNext = null; const setPendingNext = (v) => { pendingNext = v; };\n"
    // THE AREAS FROM A FILE (2026-11-27): none here - the list, its rows and its link are tests/boundary_file.js's (5f-5k)
    + decl(/^let areaList = null, [^;]*;/m) + "\n" + "const renderAreaList = () => {};\n"
    + ["rocEsc", "depthRange", "areaOnCard", "areaCardEnd", "areaPatKey", "areaLoadLoses", "cardAreaKept", "cardLoses", "boundaryActive", "lineSetKey", "linePartContinues", "drawnLines", "lineNo", "lineCount",
       "committedPatternInfo", "surveySettingsNow", "applySurveySettings", "holesOf", "surveyById", "surveyFigures",
       "renderSurveyTable", "cardSurveyId", "surveysChanged", "editSurvey", "deleteSurvey", "moveSurveyRow",
       "renameSurvey", "emptyPunchRefusal", "isStepKey", "spdTxt", "spdAtTxt", "slowestSelectableKey", "punchRefusal", "patNoChartHere", "patPlaceKey", "punchUnfinishedSay", "patUnpunchedRuns", "patternWaypoints", "commitPattern", "invertChanged", "runMarks", "patDirectionMarks", "patDrawnOrder",
       // phase 3a
       "lineCovFrame", "lineGeoKey", "trackLineCoverage", "saveLineCov", "lineDoneFrac", "lineDoneSpans", "surveyProgress",
       "surveyTideMoved", "goToSurvey", "uploadFromSurvey", "repunchSurvey", "withCardKept", "punchAll",
       "reverseSurvey", "clearSurveyProgress", "holdWaiting", "toggleSurveyHold", "continueHold",
       // phase 4, the wait
       "chainableRun", "heldSplitRun", "onSplitRun", "toggleSurveyWait", "waitState", "waitLeaveT", "waitDur", "waitCountdownSay",
       "waitCountdownWrite", "waitContFace", "waitFastMS", "continueAsk",
       "surveysUploadBlocked", "noteSurveyUpdated",
       // the survey window (2026-11-19)
       "surveyStartT", "surveyDurH", "surgeWhen", "clockHMS", "dateHMS", "commitWaitsForStart", "showSurveyWindow", "localInputOf",
       // ... phase 2
       "deferredRecord", "deferredFit", "deferredCutSay", "surveyDeferredN", "deferredWhy", "fmtLevel",
       // ... phase 3
       "showPlanBNote", "planBLines", "patOnlyIdx", "patSourceIdx"].map(grab).join("\n")
    + "\nreturn { get mission(){ return mission; }, set mission(v){ mission = v; },"
    + " get editingSv(){ return editingSv; }, set editingSv(v){ editingSv = v; }, get cardSv(){ return cardSv; },"
    + " set cardSv(v){ cardSv = v; }, get pat(){ return pat; }, get boundary(){ return boundary; },"
    + " get boundaryClosed(){ return boundaryClosed; }, setBoundary: (b) => { boundary = b; boundaryClosed = b.length >= 3; },"
    + " get surveyBounded(){ return surveyBounded; }, set surveyBounded(v){ surveyBounded = v; },"
    + " commitPattern, editSurvey, deleteSurvey, moveSurveyRow, renameSurvey, renderSurveyTable, cardSurveyId,"
    + " committedPatternInfo, surveySettingsNow, applySurveySettings,"
    + " trackLineCoverage, saveLineCov, lineDoneFrac, lineDoneSpans, surveyProgress, surveyTideMoved, goToSurvey, uploadFromSurvey,"
    + " repunchSurvey, punchAll, reverseSurvey, clearSurveyProgress, lineGeoKey, toggleSurveyHold, continueHold,"
    + " get pendingHold(){ return pendingHold; }, set pendingHold(v){ pendingHold = v; },"
    + " set pendingNext(v){ pendingNext = v; }, get continueStagedAt(){ return continueStagedAt; },"
    + " set runUnsafe(v){ runUnsafe = v; }, set patFunnel(v){ patFunnel = v; },"
    + " get lineCov(){ return lineCov; }, set lineCov(v){ lineCov = v; }, get patReverse(){ return patReverse; },"
    + " setPatReverse: (v) => { patReverse = v; }, invertChanged, patDirectionMarks, runMarks, get patClip(){ return patClip; },"
    + " setCard: (p) => { pat = p; }, patternWaypointsLines: () => patternWaypoints().lines, at: (k, p) => { runLineIdx = k; asv = p; },"
    + " set missionLoaded(v){ missionLoaded = v; }, get punchAllBusy(){ return punchAllBusy; },"
    // (a Plan B on the card: its lines, its outline, the level its Max depth is anchored at - 24b2)
    + " get planB(){ return {only: patOnly, outlineM: patOutlineM, lowM: patOutlineLowM}; },"
    + " setPlanB: (o) => { patOnly = o.only; patOutlineM = o.outlineM; patOutlineLowM = o.lowM; },"
    + " set: (o) => { patClip = o.clip || null; patTransits = o.transits || []; patLead = o.lead || [];"
    + "   drawn = o.drawn || []; ANCHORS = o.anchors || null; } };");
  return f(env);
}
