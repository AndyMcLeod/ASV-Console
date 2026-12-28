// tests/tile_card.js - the Tiles card: every tile of a large survey area with where it stands, and the one step to
// take next.
//
// The operator, 2026-12-23: "The user interface for multiple tile management is complex and confusing to mere humans.
// Reconsider and provide a smoother and clearer GUI for the user. If necessary add another card to help out."
//
// DRIVEN: static/js/tilecard.js directly; then the page's own setTilesCard, tileListRows, tileRunNow, renderTilesCard,
// tilesAct, tileUpload and tilesPlanAll in a world of their own. What the world stands in for is what those functions
// only read or call: the area list, the plan, a survey's progress, the console's state, Upload and Start (their
// buttons, and doUpload and startRun themselves), and the page's Punch Out and Add to plan (punchNow, commitPattern).
//
//   1-1c    a tile's state, and the words its row shows
//   2-2b    the rows' counts and the card's head line
//   3-3l    the steps: none, the planning, Plan, End of plan, Upload, Start, Resume, under way, by hand, done; and
//           which comes first
//   3m-3o   an area too large for one sortie: Tile the area, alone with no tiles and last beside them
//   4       what making the plans came to, in words
//   5-5b    the page's rows: the tiles of the list, in the order listed, each with its survey and its progress
//   6-6g    how she stands: a tile uploaded and not started, started, home again, held on a survey, replaced, paused
//   7-7j    the card drawn: closed it reads nothing; its head, its step and button, why a button is off, the next
//           tile marked, a picked row's actions, and no write when nothing changed; the foot's Shortest run and Clear
//           tiles; the step for an area that needs tiling
//   8-8h    a press: Upload from the tile's survey, behind Upload's gate; Start fresh after an upload and plain on a
//           pause; End of plan set; a row picked and moved
//   9-9j    Plan all tiles: each in turn through the card, the punch and Add to plan; a punch refused or unfinished
//           never added; Stop; what refuses it; the question when the card holds work
//   10-10d  the wiring: the card in the page and in every registry a card is in, its button, what opens it, and its
//           first place clear of the Path planning card
//   11-11k  the card opens by itself - an area tiled, a tile on the Survey tab's card, an area too large for one sortie
//           - and one the page opened closes itself; Clear tiles; what the reckoning is made from, and when; and the
//           two places that ask for it
//
//   12-12n  tiles sized for another HOME: the step that comes first, and Tile again; Run all tiles: what it does on a
//           pass, what it waits for, what turns it off, its words, the next tile sent as the console's own, and the wiring
//   12o-12t at rest is the end of a way she was sent and not any hold; held by the guard nothing is sent; a count does
//           not outlive its wait; a stop seen on the frame turns it off; another command in hand; a far tile never sent
//
//   node tests/tile_card.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// ASV_APP points this at a SIDECAR copy of the tree for a mutation run, and ASV_HTML at a sidecar of the page alone.
//
// NOTE: the page's script is <script type="module">, which runs STRICT; the page functions are evaluated strict here.
"use strict";

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 4).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);
let __finished = false;
process.on("beforeExit", () => {
  if (__finished) return;
  console.log("  FAIL 0. the suite stopped before finishing - something waited on an answer it was never given");
  console.log("\n1 CHECK(S) FAILED (stopped before finishing)");
  process.exitCode = 1;
});

const fs = require("fs");
const path = require("path");
const APP = process.env.ASV_APP || path.join(__dirname, "..");
const ASV_HTML = process.env.ASV_HTML || path.join(APP, "static", "asv.html");
const H = fs.readFileSync(ASV_HTML, "utf8").split("\r\n").join("\n");
const C = require(path.join(APP, "static", "js", "tilecard.js"));
const SVS = require(path.join(APP, "static", "js", "surveys.js"));
const T = require(path.join(APP, "static", "js", "surveytiles.js"));

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!(typeof cond === "function" ? cond() : cond);
        note = typeof detail === "function" ? detail() : detail; }
  catch (e) { ok = false; note = "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + String(note).slice(0, 900) + "]" : ""));
  if (!ok) fails++;
}
function grab(name) {
  const start = H.search(new RegExp("(async )?function " + name + "\\("));
  if (start < 0) throw new Error("function " + name + " not found in the page (renamed?)");
  let k = H.indexOf("{", H.indexOf(")", start)), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}
const J = JSON.stringify;
const same = (a, b) => J(a) === J(b);

// ── the module ────────────────────────────────────────────────────────────────
const { TILE_STATE: ST, TILE_STEP: SP } = C;
const sv = (id, done, of, any) => ({ id, label: id, done, of, any: any == null ? done > 0 : any });
const tile = (k, s, fail) => ({ id: "T" + k, k, name: "tile " + k, share: 0.5 + k / 100, sv: s || null, fail: fail || "" });
const rowsOf = (tiles, aboard, run) => C.tileCardRows(tiles, aboard == null ? null : aboard, run || "idle");
const stepsOf = (tiles, o) => { const q = Object.assign({ run: "idle", completion: "rth", aboard: null }, o || {});
  return C.tileCardSteps(Object.assign({ rows: rowsOf(tiles, q.aboard, q.run).rows }, q)); };
const kinds = (s) => s.map((x) => x.kind);

(async () => {
  check("1. A TILE'S STATE: to plan with no survey; planned with one; part surveyed once a line is begun; surveyed once "
        + "every line is run",
        () => C.tileState(tile(1), null, "idle") === ST.TODO && C.tileState(tile(1, sv("S1", 0, 4)), null, "idle") === ST.PLANNED
              && C.tileState(tile(1, sv("S1", 1, 4)), null, "idle") === ST.PART && C.tileState(tile(1, sv("S1", 0, 4, true)), null, "idle") === ST.PART
              && C.tileState(tile(1, sv("S1", 4, 4)), null, "idle") === ST.DONE && C.tileState(tile(1, sv("S1", 0, 0)), null, "idle") === ST.PLANNED);
  check("1b the tile whose survey is aboard is ABOARD at rest and UNDER WAY while she runs or is paused on it - and no "
        + "other tile is; a tile every line of which is run is surveyed even while it is the one aboard; one whose plan "
        + "could not be made says so until it is in the plan",
        () => C.tileState(tile(1, sv("S1", 0, 4)), "S1", "idle") === ST.ABOARD && C.tileState(tile(1, sv("S1", 1, 4)), "S1", "running") === ST.FLYING
              && C.tileState(tile(1, sv("S1", 1, 4)), "S1", "paused") === ST.FLYING && C.tileState(tile(2, sv("S2", 0, 4)), "S1", "running") === ST.PLANNED
              && C.tileState(tile(1, sv("S1", 4, 4)), "S1", "running") === ST.DONE
              && C.tileState(tile(1, null, "no chart"), null, "idle") === ST.FAILED && C.tileState(tile(1, sv("S1", 0, 4), "no chart"), null, "idle") === ST.PLANNED);
  check("1c THE WORDS A ROW SHOWS, each exactly",
        () => same([ST.DONE, ST.FLYING, ST.ABOARD, ST.PART, ST.PLANNED, ST.FAILED, ST.TODO].map((s) => C.tileStateSay(s, tile(1, sv("S1", 3, 8)))),
                   ["✓ surveyed", "under way · 3/8 lines", "aboard", "3/8 lines", "planned", "⚠ plan by hand", "to plan"]),
        () => J([ST.DONE, ST.FLYING, ST.ABOARD, ST.PART, ST.PLANNED, ST.FAILED, ST.TODO].map((s) => C.tileStateSay(s, tile(1, sv("S1", 3, 8))))));

  const mix = [tile(1, sv("S1", 4, 4)), tile(2, sv("S2", 1, 4)), tile(3, sv("S3", 0, 4)), tile(4), tile(5, null, "no chart")];
  check("2. THE ROWS keep the order they were handed, each with its state and its words, and count the surveyed, the "
        + "planned (begun and aboard among them), those to plan and those to plan by hand",
        () => { const R = rowsOf(mix, "S3", "idle");
                return same(R.rows.map((r) => [r.id, r.state, r.say]), [["T1", ST.DONE, "✓ surveyed"], ["T2", ST.PART, "1/4 lines"],
                              ["T3", ST.ABOARD, "aboard"], ["T4", ST.TODO, "to plan"], ["T5", ST.FAILED, "⚠ plan by hand"]])
                       && same(R.count, { all: 5, done: 1, todo: 1, failed: 1, planned: 2 }); },
        () => J(rowsOf(mix, "S3", "idle").count));
  check("2b THE HEAD LINE names only the states that have a tile",
        () => C.tileCardHead(rowsOf(mix).count) === "5 tiles · 1 surveyed · 2 planned · 1 to plan · 1 to plan by hand"
              && C.tileCardHead(rowsOf([tile(1)]).count) === "1 tile · 1 to plan" && C.tileCardHead(rowsOf([]).count) === "No tiles"
              && C.tileCardHead(rowsOf([tile(1, sv("S1", 2, 2)), tile(2, sv("S2", 2, 2))]).count) === "2 tiles · 2 surveyed",
        () => C.tileCardHead(rowsOf(mix).count));

  check("3. NO TILES: one step that says where Tile is, and no button",
        () => { const s = stepsOf([]); return s.length === 1 && s[0].kind === SP.NONE && !s[0].button && /Tile, on the Survey tab's Area row/.test(s[0].say); });
  check("3b NONE PLANNED YET: the one step is Plan all, with the count, and nothing to upload",
        () => { const s = stepsOf([tile(1), tile(2), tile(3)]);
                return s.length === 1 && s[0].kind === SP.PLAN && s[0].button === "Plan all 3 tiles" && s[0].act === "plan" && !s[0].off
                       && s[0].say === "Make the plan of each of the 3 tiles not planned yet: each is punched out against the chart and added to the plan, in turn."; },
        () => J(stepsOf([tile(1), tile(2), tile(3)])));
  check("3c SOME PLANNED: Plan comes first with those left, in the singular for one, and the next tile can be sent meanwhile",
        () => { const s = stepsOf([tile(1, sv("S1", 0, 4)), tile(2)]);
                return same(kinds(s), [SP.PLAN, SP.UPLOAD]) && s[0].button === "Plan 1 tile"
                       && s[0].say === "Make the plan of the tile not planned yet: it is punched out against the chart and added to the plan."
                       && s[1].button === "Upload tile 1"; },
        () => J(stepsOf([tile(1, sv("S1", 0, 4)), tile(2)])));
  check("3d UPLOAD names the first tile LISTED that is planned and not surveyed, and carries its survey; its sentence "
        + "says Send for the first tile and Refuel once one is surveyed",
        () => { const a = stepsOf([tile(1, sv("S1", 0, 4)), tile(2, sv("S2", 0, 4))]), b = stepsOf([tile(1, sv("S1", 4, 4)), tile(2, sv("S2", 0, 4))]);
                const c = stepsOf([tile(2, sv("S2", 0, 4)), tile(1, sv("S1", 0, 4))]);
                return a.length === 1 && a[0].kind === SP.UPLOAD && a[0].button === "Upload tile 1" && a[0].act === "upload" && a[0].arg === "S1"
                       && a[0].say === "Send tile 1 to her. Upload routes her from where she lies to its first line."
                       && b[0].button === "Upload tile 2" && b[0].arg === "S2"
                       && b[0].say === "Refuel her, then send tile 2. Upload routes her from where she lies to its first line."
                       && c[0].button === "Upload tile 2" && c[0].arg === "S2"; },
        () => J(stepsOf([tile(1, sv("S1", 4, 4)), tile(2, sv("S2", 0, 4))])));
  check("3e A TILE PART SURVEYED is still the next: its sentence gives its lines and both ways on",
        () => { const s = stepsOf([tile(1, sv("S1", 3, 8)), tile(2, sv("S2", 0, 4))]);
                return s[0].kind === SP.UPLOAD && s[0].arg === "S1"
                       && s[0].say === "Tile 1 is part surveyed, 3 of 8 lines run. Upload sends it whole again; Continue, beside Start, carries on from where she broke off."; },
        () => J(stepsOf([tile(1, sv("S1", 3, 8))])));
  check("3f WHY UPLOAD IS OFF rides on its step, and Start's on Start's, never one on the other",
        () => { const u = stepsOf([tile(1, sv("S1", 0, 4))], { uploadOff: "ARM before uploading a plan", startOff: "x" });
                const s = stepsOf([tile(1, sv("S1", 0, 4))], { aboard: "S1", uploadOff: "x", startOff: "ARM before starting her" });
                return u[0].off === "ARM before uploading a plan" && s[0].kind === SP.START && s[0].off === "ARM before starting her"
                       && stepsOf([tile(1, sv("S1", 0, 4))])[0].off === ""; });
  check("3g THE TILE ABOARD: Start, by its number, and no Upload",
        () => { const s = stepsOf([tile(1, sv("S1", 4, 4)), tile(2, sv("S2", 0, 4))], { aboard: "S2" });
                return s.length === 1 && s[0].kind === SP.START && s[0].button === "Start tile 2" && s[0].act === "start"
                       && s[0].say === "Tile 2 is aboard. Check the green path on the chart, then start her. She surveys it and comes home."; },
        () => J(stepsOf([tile(2, sv("S2", 0, 4))], { aboard: "S2" })));
  check("3h END OF PLAN NOT RTH: that step in place of Upload, Start and the under-way line, its setting named",
        () => { const a = stepsOf([tile(1, sv("S1", 0, 4))], { completion: "loiter" }), b = stepsOf([tile(1, sv("S1", 0, 4))], { completion: "loiter", aboard: "S1" });
                const c = stepsOf([tile(1, sv("S1", 1, 4))], { completion: "hold", aboard: "S1", run: "running" });
                return [a, b, c].every((s) => s.length === 1 && s[0].kind === SP.RTH && s[0].button === "Set End of plan to RTH" && s[0].act === "rth")
                       && a[0].say === "End of plan is LOITER: she would not come home at the end of a tile. Set it to RTH first." && /is HOLD:/.test(c[0].say)
                       // ... and nothing asks for it where no tile is left to fly
                       && !kinds(stepsOf([tile(1)], { completion: "loiter" })).includes(SP.RTH); },
        () => J(stepsOf([tile(1, sv("S1", 0, 4))], { completion: "loiter" })));
  check("3i UNDER WAY ON A TILE: a line that says so with its lines, no button, FIRST - and Plan after it, off, with why",
        () => { const s = stepsOf([tile(1, sv("S1", 2, 6)), tile(2)], { aboard: "S1", run: "running" });
                return same(kinds(s), [SP.FLYING, SP.PLAN]) && !s[0].button
                       && s[0].say === "Tile 1 is under way, 2 of 6 lines run. She comes home when it ends."
                       && s[1].off === "she is under way, and the Survey tab's card is not changed meanwhile"; },
        () => J(stepsOf([tile(1, sv("S1", 2, 6)), tile(2)], { aboard: "S1", run: "running" })));
  check("3j UNDER WAY ON SOMETHING ELSE: the next tile waits, said, with no button",
        () => { const s = stepsOf([tile(1, sv("S1", 0, 4))], { run: "running" });
                return s.length === 1 && s[0].kind === SP.BUSY && !s[0].button && s[0].say === "She is under way. The next, tile 1, can be sent when she is at rest."; });
  check("3k PAUSED ON A TILE: Resume, which is Start's; paused on something else, the next tile can be uploaded",
        () => { const s = stepsOf([tile(1, sv("S1", 2, 6))], { aboard: "S1", run: "paused", startOff: "" }), o = stepsOf([tile(1, sv("S1", 0, 4))], { run: "paused" });
                return s.length === 1 && s[0].kind === SP.START && s[0].button === "Resume tile 1" && s[0].act === "start"
                       && s[0].say === "Tile 1 is paused, 2 of 6 lines run. Resume carries on with it." && o[0].kind === SP.UPLOAD; },
        () => J(stepsOf([tile(1, sv("S1", 2, 6))], { aboard: "S1", run: "paused" })));
  check("3l THE END: every tile surveyed says so; tiles left with no plan that could not be made say what to do by hand; "
        + "and while the plans are being made the one step is the planning, with Stop",
        () => { const d = stepsOf([tile(1, sv("S1", 4, 4)), tile(2, sv("S2", 2, 2))]), h = stepsOf([tile(1, sv("S1", 4, 4)), tile(2, null, "no chart"), tile(3, null, "x")]);
                const p = stepsOf([tile(1, sv("S1", 0, 4)), tile(2)], { planning: { at: 2, of: 5 } });
                return d.length === 1 && d[0].kind === SP.DONE && d[0].say === "Every tile is surveyed." && !d[0].button
                       && h.length === 1 && h[0].kind === SP.HAND && !h[0].button
                       && h[0].say === "2 tiles have no plan: click one, press Show, then Punch Out and Add to plan on the Survey tab. Its row says why."
                       && /^1 tile has no plan/.test(stepsOf([tile(1, null, "x")])[0].say)
                       && p.length === 1 && p[0].kind === SP.PLANNING && p[0].button === "Stop planning" && p[0].act === "stop"
                       && p[0].say === "Making the plan of tile 2 of 5: Punch Out against the chart, then Add to plan."; },
        () => J(stepsOf([tile(1, sv("S1", 4, 4)), tile(2, null, "no chart")])));

  const NEED = "The survey area on the Survey tab's card is too large for one sortie: as it stands it takes about 2.3 tanks. "
             + "Tile cuts it into tiles of one tank each, and they are listed here.";
  check("3m AN AREA TOO LARGE FOR ONE SORTIE, AND NO TILES: the one step is Tile the area, with what the area takes - "
        + "in place of the sentence that says where Tile is",
        () => { const s = stepsOf([], { need: NEED });
                return s.length === 1 && s[0].kind === SP.TILE && s[0].button === "Tile the area" && s[0].act === "tile" && s[0].say === NEED && !s[0].off; },
        () => J(stepsOf([], { need: NEED })));
  check("3n ... AND BESIDE TILES IT COMES LAST, after whatever the tiles' own next step is: Plan, Upload, under way, by "
        + "hand and done alike - and with no such area there is no such step",
        () => { const cases = [stepsOf([tile(1), tile(2)], { need: NEED }), stepsOf([tile(1, sv("S1", 0, 4))], { need: NEED }),
                               stepsOf([tile(1, sv("S1", 2, 6)), tile(2)], { need: NEED, aboard: "S1", run: "running" }),
                               stepsOf([tile(1, null, "x")], { need: NEED }), stepsOf([tile(1, sv("S1", 4, 4))], { need: NEED })];
                return same(cases.map(kinds), [[SP.PLAN, SP.TILE], [SP.UPLOAD, SP.TILE], [SP.FLYING, SP.PLAN, SP.TILE], [SP.HAND, SP.TILE], [SP.DONE, SP.TILE]])
                       && cases.every((s) => s[s.length - 1].say === NEED && s[s.length - 1].act === "tile")
                       && !kinds(stepsOf([tile(1), tile(2)])).includes(SP.TILE) && !kinds(stepsOf([tile(1)], { need: "" })).includes(SP.TILE); },
        () => J([stepsOf([tile(1), tile(2)], { need: NEED }), stepsOf([tile(1, sv("S1", 4, 4))], { need: NEED })].map(kinds)));
  check("3o ... after End of plan's step too; but while the tiles' plans are being made the one step is the planning",
        () => same(kinds(stepsOf([tile(1, sv("S1", 0, 4)), tile(2)], { need: NEED, planning: { at: 2, of: 2 } })), [SP.PLANNING])
              && same(kinds(stepsOf([tile(1, sv("S1", 0, 4))], { need: NEED, completion: "loiter" })), [SP.RTH, SP.TILE]),
        () => J([stepsOf([tile(1, sv("S1", 0, 4)), tile(2)], { need: NEED, planning: { at: 2, of: 2 } }), stepsOf([tile(1, sv("S1", 0, 4))], { need: NEED, completion: "loiter" })].map(kinds)));

  check("4. WHAT MAKING THE PLANS CAME TO, each exactly: all added; some refused, each with its reason and the way on; stopped",
        () => C.tilePlanDoneSay([{ k: 1, ok: true }, { k: 2, ok: true }], false) === "TILES PLANNED: 2 of 2 added to the plan. The Tiles card sends them one at a time."
              && C.tilePlanDoneSay([{ k: 1, ok: true }, { k: 2, ok: false, why: "no chart" }, { k: 3, ok: false, why: "a turn too tight" }], false)
                 === "⚠ TILES PLANNED: 1 of 3 added to the plan; NOT PLANNED: tile 2 - no chart; tile 3 - a turn too tight. Click such a tile on the Tiles card, "
                   + "press Show, then Punch Out and Add to plan on the Survey tab. The Tiles card sends them one at a time."
              && C.tilePlanDoneSay([{ k: 1, ok: true }], true) === "TILES PLANNED: 1 of 1 added to the plan; stopped before the rest. The Tiles card sends them one at a time."
              && C.tilePlanDoneSay([{ k: 1, ok: false, why: "no chart" }], false)
                 === "⚠ TILES PLANNED: 0 of 1 added to the plan; NOT PLANNED: tile 1 - no chart. Click such a tile on the Tiles card, press Show, then Punch Out and Add to plan on the Survey tab.",
        () => C.tilePlanDoneSay([{ k: 1, ok: true }, { k: 2, ok: false, why: "no chart" }], true));

  // ── the page ──────────────────────────────────────────────────────────────────
  const FNS = ["tileOk", "areaInPlan", "tipBody", "setTilesCard", "tileListRows", "tileRunNow", "renderTilesCard", "tilesAct", "tileUpload", "tilesPlanAll",
               "tileListHasTiles", "tilesCardWanted", "tilesCardSettle", "tileNeedInputs", "tileNeedSoon", "tileNeedCheck", "tilesClearAsked",
               "tilesStaleNow", "tilesAgainAsked", "tileAutoNow", "tileAutoOff", "tileAutoAsked", "tileAutoTick", "tileAutoSend"];
  const NEED_WAIT = (H.match(/^const TILE_NEED_WAIT_MS = \d+;/m) || ["const TILE_NEED_WAIT_MS = NaN;"])[0];
  const tl = (k) => ({ k, of: 3, line_m: 1000 * k, wpts: 100, share: 0.5 + k / 10, kind: "fuel" });
  const pts = [{ lat: 43, lon: -70 }, { lat: 43, lon: -69.9 }, { lat: 43.1, lon: -69.9 }];
  const newList = () => ({ v: 1, key: "tiles#k", file: "the area on the card, tiled", rows: [
    { id: "A1", name: "an area of the file", pts }, { id: "T1", name: "tile 1", pts, tile: tl(1) },
    { id: "T2", name: "tile 2", pts, tile: tl(2) }, { id: "T3", name: "tile 3", pts, tile: tl(3) }],
    order: ["T2", "A1", "T1", "T3"], card: null, carry: null });
  const world = (o) => {
    const w = Object.assign({ list: newList(), S: { run: "idle", status: {}, behavior: "", completion: "rth", armed: true, estop: false },
      prog: {}, punch: {}, uploadOk: true, loses: "", confirm: true, loadFails: null, onPunch: null, surveys: [],
      uploads: [], starts: [], loads: [], punches: [], marks: [], commits: [], banners: [], notes: [], logs: [], asked: [], acts: [], shown: [], modes: [],
      listDraws: 0, completionChanges: 0,
      // the area on the Survey tab's card, for the reckoning of whether it needs tiling: bounded or not, its ring, what
      // Tile would size it from (`inputs`, tileInputs' answer) and what it takes as it stands (`whole`, wholeNeed's)
      bounded: false, ring: [{ lat: 43, lon: -70 }, { lat: 43, lon: -69 }, { lat: 44, lon: -69 }], inputs: { o: {}, model: { kind: "fuel" } }, whole: null,
      kn: { transit: 10, survey: 5, turn: 2 }, timers: [], cleared: [], reorders: [], tiled: 0, listSaves: 0, stateSaves: 0, inputReads: 0, wholeReads: 0 }, o || {});
    const src = [
      "'use strict';",
      "let areaList = w.list, areaPick = null, _areaListKey = 'k', planIntent = null, tilePlanRun = null, tileSent = null, tileUploadBusy = false, _tilesKey = null;",
      "let tileBusy = false, punchAllBusy = false, editingSv = null, patClip = null, mode = 'pan', runLineIdx = -1, lastRunLine = -1, card = null;",
      "const tilePlanFail = new Map(), mission = {lines: [], surveys: w.surveys}, S = w.S, UIROLE = w.role || 'main';",
      "let tilesAuto = false, tileNeeded = null, tileNeedKey = '', tileNeedTimer = null; " + NEED_WAIT + " const MAX_SURVEY_LINES = 600;",
      "let surveyBounded = w.bounded, boundary = w.ring, boundaryHoles = [], pat = {A: {lat: 43, lon: -70}, B: {lat: 44, lon: -69}, C: {lat: 43, lon: -69.99}};",
      "const {tileRowSay, tileNeededSay, tilesStale, tilesStaleSay, usableEnergy, tankWord, tileShareNow, tilesReserve, tilesReserveSay} = T, reservePctNow = () => w.reserve || 20, fmtDist = (m) => Math.round(m) + ' m', roleSpeed = (r) => w.kn[r];",
      // Run all tiles and the tiles' HOME: her position, the stops pressed, who may command, her level and what Start answers
      "let tileAuto = null, routeStopGen = 0, routeStopName = null, continueStagedAt = 0, pendingNext = null, asv = w.asv || null;",
      "let continueBusy = false, goToSurveyBusy = false, continueHoldBusy = false, reflyBusy = false, outboundBusy = false;",
      "const RTH_MAX_M = 50000, waypointsFrom = (m, sv) => (w.wps && w.wps[sv]) || [];",
      "const KN_TO_MS = 0.514444, roleSpeedMS = (r) => w.kn[r] * KN_TO_MS, applyCmdState = () => {}, outboundStaged = () => w.staged || null;",
      "const distTo = (a, b) => Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos(a.lat * Math.PI / 180));",
      "const energyLevel = (m, st) => (st && Number.isFinite(st.fuel_l) ? st.fuel_l : null), fuelFmt = (m, x) => Math.round(x) + ' L';",
      "const supervising = () => w.sup !== false, canCommand = () => !!(S.armed && !S.estop) && supervising();",
      "const boundaryActive = () => surveyBounded && boundary.length >= 3;",
      "const tileInputs = () => { w.inputReads++; if(w.inputs === 'throws') throw new Error('no pattern'); return w.inputs; };",
      "const wholeNeed = (o) => { w.wholeReads++; return w.whole; };",
      "const setTimeout = (f, ms) => { w.timers.push({f, ms}); return w.timers.length; }, clearTimeout = (id) => { w.cleared.push(id); };",
      "const areaReorderShortest = (kind) => { w.reorders.push(kind); }, tileAreaAsked = async () => { w.tiled++; };",
      "const saveAreaList = () => { w.listSaves++; }, saveAreaState = () => { w.stateSaves++; };",
      "const {TILE_STATE, TILE_AUTO, TILE_REST_BEHAVIORS, tileCardRows, tileCardHead, tileCardSteps, tilePlanDoneSay, tileAutoStep, tileAutoAskSay, tileAutoSentSay, tileAutoFailedSay, tileMarks} = C, {surveyLabel} = SVS;",
      // a survey marked by hand (the page's markSurvey: tests/coverage_record.js 12-13), and the pattern on the card
      "const markSurvey = async (id, done) => { w.marks.push([id, done]); return true; }, currentPattern = () => (w.pattern === false ? null : {lines: []});",
      "const cls = () => { const s = new Set(); return {toggle: (c, on) => { on ? s.add(c) : s.delete(c); }, has: (c) => s.has(c)}; };",
      "const els = {'#tilesPanel': {style: {display: 'none'}}, '#tilesBody': {innerHTML: '', writes: 0}, '#tilesBtn': {classList: cls()},",
      "  '#b_upload': {disabled: false, title: 'Send the plan on the chart to the boat. She flies it when you press Start.\\nMore: Operations manual 11.2 The sequence'},",
      "  '#b_start': {disabled: false}, '#c_completion': {value: w.S.completion, onchange: () => { w.completionChanges++; w.S.completion = els['#c_completion'].value; }}};",
      "let html = ''; Object.defineProperty(els['#tilesBody'], 'innerHTML', {get: () => html, set: (v) => { html = v; els['#tilesBody'].writes++; }});",
      "const $ = (s) => els[s] || null;",
      "const showPanel = (el, show) => { el.style.display = show ? 'block' : 'none'; };",
      "const surveyProgress = (id) => w.prog[id] || {done: 0, of: 4, any: false}, surveyById = (id) => mission.surveys.find((s) => s.id === id) || null;",
      "const fuelModel = () => w.model || ({kind: w.kind || 'fuel'});",
      "const rocEsc = (s) => String(s == null ? '' : s).replace(/[&<>\"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;'}[c]));",
      "const doUpload = async (o) => { w.uploads.push(o); if(w.uploadOk) planIntent = {kind: 'upload'}; return w.uploadOk; };",
      "const startRun = async (o) => { w.starts.push(o === undefined ? 'plain' : o); return w.startOk !== false; };",
      "const areaOnCard = () => (card ? areaList.rows.find((r) => r.id === card) : null);",
      "const areaLoad = (id, why) => { w.loads.push([id, why]); if(w.loadFails === id) return false; card = id; patClip = null; w.pattern = true; return true; };",
      "const punchNow = async () => { w.punches.push(card); patClip = w.punch[card] === 'unfinished' || w.pattern === false ? null : {}; if(w.onPunch) w.onPunch(card, api); };",
      "const punchRefusal = () => (w.punch[card] === 'refused' ? {short: 'a reversal is too tight to steer'} : null), punchUnfinishedSay = () => 'no chart was read under it';",
      "const commitPattern = async () => { w.commits.push(card); if(w.punch[card] === 'nocommit') return; const n = mission.surveys.length + 1;",
      "  mission.surveys.push({id: 'S' + n, no: n, name: '', area: areaList.key + '/' + card, sortie: true}); patClip = null;",
      "  const at = areaList.order.indexOf(card), have = areaInPlan(); card = areaList.order.slice(at + 1).find((id) => !have.has(id)) || null; };",
      "const areaLoadLoses = () => w.loses, guiConfirm = async (title, text, opts) => { w.asked.push({title, text, opts}); return w.confirm; };",
      "const showBanner = (t) => w.banners.push(t), flashNote = (t) => w.notes.push(t), logClient = (k, d) => w.logs.push([k, d]);",
      // (the page's own list render draws the card and puts away one with nothing left to list: the two calls it makes)
      "const renderAreaList = () => { w.listDraws++; renderTilesCard(); tilesCardSettle(); }, render = () => {}, areaAct = (a, id) => w.acts.push([a, id]);",
      "const areaLoadAsked = async (id) => { w.shown.push(id); return true; }, setMode = (m) => { mode = m; w.modes.push(m); };",
      ...FNS.map(grab),
      "const api = {" + FNS.join(", ") + ",",
      "  st: () => ({tileSent, planIntent, html, writes: els['#tilesBody'].writes, shown: els['#tilesPanel'].style.display, btnOn: els['#tilesBtn'].classList.has('on'),",
      "              areaPick, fails: [...tilePlanFail], surveys: mission.surveys, card, planning: tilePlanRun, areaListKey: _areaListKey,",
      "              auto: tilesAuto, need: tileNeeded, areaList, timer: tileNeedTimer, tileAuto, mode}),",
      "  set: (k, v) => { if(k === 'planIntent') planIntent = v; else if(k === 'tileSent') tileSent = v; else if(k === 'editingSv') editingSv = v;",
      "    else if(k === 'punchAllBusy') punchAllBusy = v; else if(k === 'runLineIdx') runLineIdx = v; else if(k === 'lastRunLine') lastRunLine = v;",
      "    else if(k === 'lines') mission.lines = v; else if(k === 'areaList') areaList = v; else if(k === 'card') card = v; else if(k === 'patClip') patClip = v;",
      "    else if(k === 'bounded') surveyBounded = v; else if(k === 'boundary') boundary = v; else if(k === 'tilePlanRun') tilePlanRun = v; else if(k === 'pat') pat = v;",
      "    else if(k === 'holes') boundaryHoles = v; else if(k === 'asv') asv = v; else if(k === 'stop'){ routeStopGen++; routeStopName = v; }",
      "    else if(k === 'continueBusy') continueBusy = v; else if(k === 'goToSurveyBusy') goToSurveyBusy = v; else if(k === 'continueHoldBusy') continueHoldBusy = v;",
      "    else if(k === 'reflyBusy') reflyBusy = v; else if(k === 'outboundBusy') outboundBusy = v;",
      "    else if(k === 'uploadOff'){ els['#b_upload'].disabled = !!v; els['#b_upload'].title = v || ''; } else if(k === 'startOff') els['#b_start'].disabled = !!v; },",
      "  stop: () => { if(tilePlanRun) tilePlanRun.stop = true; }};",
      "return api;",
    ].join("\n");
    w.api = new Function("w", "C", "SVS", "T", src)(w, C, SVS, T);
    return w;
  };
  const planned = (ids) => ids.map((id, i) => ({ id: "S" + (i + 1), no: i + 1, name: "", area: "tiles#k/" + id, sortie: true }));

  {
    const w = world({ surveys: planned(["T1", "T3"]).concat([{ id: "S9", no: 9, name: "", area: "other#k/T2" }]), prog: { S1: { done: 2, of: 5, any: true } } });
    const r = w.api.tileListRows();
    check("5. THE PAGE'S ROWS are the list's TILES only, in the order the list is in, each with its number, name and share",
          () => same(r.map((t) => [t.id, t.k, t.name, t.share]), [["T2", 2, "tile 2", 0.7], ["T1", 1, "tile 1", 0.6], ["T3", 3, "tile 3", 0.8]]),
          () => J(r.map((t) => [t.id, t.k])));
    check("5b each with its survey IN THIS LIST'S plan and that survey's progress - a survey of another list's tile of the "
          + "same id is not its",
          () => r[0].sv === null && same(r[1].sv, { id: "S1", label: "S1", done: 2, of: 5, any: true }) && same(r[2].sv, { id: "S2", label: "S2", done: 0, of: 4, any: false })
                && w.api.tileListRows.length === 0 && world({ list: null }).api.tileListRows().length === 0,
          () => J(r.map((t) => t.sv)));
  }

  {
    const w = world({ surveys: planned(["T2", "T1"]) }), a = w.api, it = { kind: "upload" };
    check("6. HOW SHE STANDS, with nothing uploaded from the card: at rest, no tile aboard",
          () => same(a.tileRunNow(), { run: "idle", aboard: null }));
    a.set("planIntent", it); a.set("tileSent", { sv: "S1", intent: it, started: false });
    check("6b A TILE THE CARD UPLOADED IS ABOARD, at rest, until she moves on it - also where the upload was staged on a "
          + "pause or a hold, which the console reports as a run",
          () => { const r0 = a.tileRunNow(); w.S.run = "paused"; const r1 = a.tileRunNow(); w.S.run = "running"; w.S.status = { holding: true }; w.S.behavior = "rth";
                  const r2 = a.tileRunNow();
                  return [r0, r1, r2].every((r) => same(r, { run: "idle", aboard: "S1" })) && a.st().tileSent.started === false; });
    w.S.run = "running"; w.S.status = { holding: false }; w.S.behavior = "survey";
    check("6c ONCE SHE MOVES ON IT the tile is under way, and stays so when another route command replaces the plan's "
          + "record (the guard's way round, the return home)",
          () => { const r0 = a.tileRunNow(); a.set("planIntent", { kind: "rth" }); w.S.behavior = "rth"; const r1 = a.tileRunNow();
                  return same(r0, { run: "running", aboard: "S1" }) && same(r1, { run: "running", aboard: "S1" }) && a.st().tileSent.started === true; });
    check("6d HELD ON A SURVEY (the guard's hold, an End wait) is still under way; PAUSED on it reads paused",
          () => { w.S.behavior = "survey"; w.S.status = { holding: true }; const r0 = a.tileRunNow(); w.S.run = "paused"; const r1 = a.tileRunNow();
                  return same(r0, { run: "running", aboard: "S1" }) && same(r1, { run: "paused", aboard: "S1" }); });
    check("6e HOME AGAIN, station-keeping after the return - which the console still reports as a run - is at rest, and "
          + "the card's upload is over",
          () => { w.S.run = "running"; w.S.behavior = "rth"; w.S.status = { holding: true }; const r = a.tileRunNow();
                  return same(r, { run: "idle", aboard: null }) && a.st().tileSent === null; });
    check("6f AN UPLOAD REPLACED BEFORE IT WAS STARTED (another upload, a Go-To) is no longer the tile aboard",
          () => { const x = world({ surveys: planned(["T2"]) }); x.api.set("planIntent", it); x.api.set("tileSent", { sv: "S1", intent: it, started: false });
                  x.api.set("planIntent", { kind: "goto" });
                  const r = x.api.tileRunNow(), gone = x.api.st().tileSent === null;
                  // (nor is one with no record at all behind it: null is not "the same record")
                  x.api.set("planIntent", null); x.api.set("tileSent", { sv: "S1", intent: null, started: false });
                  return same(r, { run: "idle", aboard: null }) && gone && same(x.api.tileRunNow(), { run: "idle", aboard: null }); });
    check("6g WITH NO UPLOAD OF THE CARD'S OWN (a reload, a tile sent from the survey table) the tile under way is the one "
          + "whose line she is on, or was last on between lines - and none at rest",
          () => { const x = world(); x.api.set("lines", [{ sv: "S1" }, { sv: "S2" }]); x.S.run = "running"; x.S.status = {}; x.S.behavior = "survey";
                  x.api.set("runLineIdx", 1); const r0 = x.api.tileRunNow();
                  x.api.set("runLineIdx", -1); x.api.set("lastRunLine", 0); const r1 = x.api.tileRunNow();
                  x.api.set("lastRunLine", -1); const r2 = x.api.tileRunNow();
                  x.S.run = "idle"; x.api.set("runLineIdx", 1); const r3 = x.api.tileRunNow();
                  return same(r0, { run: "running", aboard: "S2" }) && same(r1, { run: "running", aboard: "S1" }) && same(r2, { run: "running", aboard: null })
                         && same(r3, { run: "idle", aboard: null }); });
  }

  {
    const w = world({ surveys: planned(["T2", "T1"]), prog: { S1: { done: 4, of: 4, any: true } } }), a = w.api;
    a.renderTilesCard();
    check("7. CLOSED, THE CARD WRITES NOTHING; opened (setTilesCard), it is shown, its button lit, and drawn; closed "
          + "again the button goes out; and the controls window draws none of its own",
          () => { const s0 = a.st(); a.setTilesCard(true); const s1 = a.st(); a.setTilesCard(false); const s2 = a.st(); a.setTilesCard(true);
                  const c = world({ role: "controls" }); c.api.setTilesCard(true);
                  return s0.writes === 0 && s0.html === "" && s1.shown === "block" && s1.btnOn && s1.writes === 1 && s2.shown === "none" && !s2.btnOn
                         && c.api.st().writes === 0; });
    const h = () => a.st().html;
    const stepBtn = (i) => (h().match(new RegExp('<button class="ctl small" id="tiles_go' + i + '"([^>]*)>([^<]*)</button>')) || []);
    check("7b ITS HEAD LINE, and ITS STEPS: the first marked as the one to take, each button carrying its act and its "
          + "argument - Plan for tile 3, then Upload for tile 1 (tile 2, listed first, is surveyed)",
          () => /<div class="tlsum" id="tiles_sum">3 tiles · 1 surveyed · 1 planned · 1 to plan<\/div>/.test(h())
                && /<div class="tlstep now" id="tiles_step0">/.test(h()) && /<div class="tlstep" id="tiles_step1">/.test(h())
                && stepBtn(0)[2] === "Plan 1 tile" && /data-tact="plan"/.test(stepBtn(0)[1]) && !/disabled/.test(stepBtn(0)[1])
                && stepBtn(1)[2] === "Upload tile 1" && /data-tact="upload" data-targ="S2"/.test(stepBtn(1)[1]),
          () => h().slice(0, 700));
    check("7c A BUTTON THAT CANNOT BE PRESSED IS OFF AND SAYS WHY, in Upload's own words without its manual pointer",
          () => { a.set("uploadOff", "ARM before uploading a plan.\nMore: Operations manual 11.2 The sequence"); a.renderTilesCard();
                  const ok = / disabled/.test(stepBtn(1)[1]) && /<span class="tloff">Not now: ARM before uploading a plan\.<\/span>/.test(h()) && !/disabled/.test(stepBtn(0)[1]);
                  a.set("uploadOff", ""); a.renderTilesCard();
                  return ok && !/tloff/.test(h()) && !/disabled/.test(stepBtn(1)[1]); },
          () => h().slice(0, 900));
    const row = (i) => (h().match(new RegExp('<div class="(tlrow[^"]*)" id="tiles_r' + i + '" data-tact="pick" data-targ="([^"]*)"[^>]*>([\\s\\S]*?)</div>')) || []);
    check("7d THE ROWS in the order listed, each with its number, name, share and state; THE NEXT TILE TO FLY marked, and "
          + "no other",
          () => same([0, 1, 2].map((i) => [row(i)[1], row(i)[2]]), [["tlrow", "T2"], ["tlrow next", "T1"], ["tlrow", "T3"]])
                && /<span class="tlno">2<\/span><span class="tlname">tile 2<\/span><span class="tlshare">70%<\/span><span class="tlst done">✓ surveyed<\/span>/.test(row(0)[3])
                && /<span class="tlst planned">planned<\/span>/.test(row(1)[3]) && /<span class="tlst todo">to plan<\/span>/.test(row(2)[3]),
          () => J([0, 1, 2].map((i) => [row(i)[1], row(i)[2]])));
    const tip = (i) => (h().match(new RegExp('id="tiles_r' + i + '" data-tact="pick" data-targ="[^"]*" title="([^"]*)"')) || [])[1] || "";
    check("7d2 A ROW'S TIP gives the tile's figures - its line and its share of a tank, which the list under the Area row "
          + "used to give - with where it stands and its survey",
          () => tip(1) === "tile 1: planned, S2 in the plan; tile 1 of 3: about 1000 m of line, 60% of what one tank gives a sortie with its way out and back. "
                           + "Click to show its actions.\nMore: Operations manual 9.3.5 Tiling a large area"
                && /^tile 3: to plan; tile 3 of 3: about 3000 m of line, 80% of what one tank/.test(tip(2)),
          () => J([tip(1), tip(2)]));
    const foot = (id) => (h().match(new RegExp('<button class="ctl small" id="' + id + '" data-tact="([a-z]+)"( disabled)? title="([^"]*)">([^<]*)</button>')) || []);
    check("7h UNDER THE ROWS, THE WHOLE LIST'S ACTIONS: Shortest run and Clear tiles, each with its act and a tip of its "
          + "own; and no foot on a card with no tiles",
          () => /<\/div><div class="tlfoot" id="tiles_foot">/.test(h()) && foot("tiles_order")[1] === "order" && !foot("tiles_order")[2] && foot("tiles_order")[4] === "Shortest run"
                && foot("tiles_clear")[1] === "clear" && foot("tiles_clear")[4] === "Clear tiles"
                && /^SHORTEST RUN: /.test(foot("tiles_order")[3]) && /^CLEAR TILES: /.test(foot("tiles_clear")[3])
                && (() => { const e = world({ list: null }); e.api.setTilesCard(true); return !/tlfoot/.test(e.api.st().html) && /No tiles/.test(e.api.st().html); })()
                && (() => { const L = newList(); L.order = ["A1", "T1"]; const e = world({ list: L }); e.api.setTilesCard(true);
                            return / id="tiles_order" data-tact="order" disabled /.test(e.api.st().html); })(),
          () => h().slice(-700));
  }
  {
    const w = world({ surveys: planned(["T2", "T1"]), prog: { S1: { done: 4, of: 4, any: true } } }), a = w.api;
    a.setTilesCard(true);
    const row = (i) => (a.st().html.match(new RegExp('<div class="(tlrow[^"]*)" id="tiles_r' + i + '" data-tact="pick" data-targ="([^"]*)"[^>]*>([\\s\\S]*?)</div>')) || []);
    const none = !/tlacts/.test(a.st().html);
    await a.tilesAct("pick", "T2"); a.renderTilesCard();
    const r = row(0)[3] || "";
    const b = (s) => (r.match(new RegExp('<button class="ctl small" id="tiles_r0_' + s + '" data-tact="' + s + '" data-targ="T2"( disabled)?')) || null);
    check("7e A PICKED ROW shows its actions - Show, Earlier, Later, Remove - each with the tile's id and an id of its own; "
          + "the first cannot go earlier; no other row shows any; and picking redraws the list under the Area row too",
          () => none && a.st().areaPick === "T2" && /tlrow on/.test(row(0)[1]) && !!b("show") && !b("show")[1] && !!b("up") && b("up")[1] === " disabled"
                && !!b("dn") && !b("dn")[1] && !!b("x") && (a.st().html.match(/tlacts/g) || []).length === 1 && w.listDraws === 1 && a.st().areaListKey === null,
          () => r.slice(0, 300));
    await a.tilesAct("pick", "T2"); a.renderTilesCard();
    check("7e2 a second press on the row puts its actions away",
          () => a.st().areaPick === null && !/tlacts/.test(a.st().html));
    const n0 = a.st().writes; a.renderTilesCard(); a.renderTilesCard();
    w.prog.S2 = { done: 1, of: 4, any: true }; a.renderTilesCard();
    check("7f NOTHING IS WRITTEN WHEN NOTHING IT SAYS CHANGED (a rebuild under the cursor would lose a press), and it is "
          + "written again when a tile's progress moves",
          () => a.st().writes === n0 + 1 && /1\/4 lines/.test(a.st().html), () => a.st().writes - n0);
  }
  {
    const x = world({ kind: "battery", punch: { T2: "refused" } }); x.api.setTilesCard(true);
    await x.api.tilesPlanAll(); x.api.renderTilesCard();
    const t = x.api.st().html;
    check("7g WHY A TILE'S PLAN COULD NOT BE MADE is on its row; a battery hull's rows speak of a charge, not a tank",
          () => /<span class="tlst failed">⚠ plan by hand<\/span><span class="tlwhy">a reversal is too tight to steer<\/span>/.test(t)
                && /% of what one charge gives a sortie with its way out and back/.test(t) && !/of what one tank/.test(t), () => t.slice(0, 500));
  }
  {
    // the area on the Survey tab's card too large for one sortie: the step on the card, with tiles and without
    const whole = { over: "fuel", share: 2.3, lineM: 500000, outM: 0, wpts: 900, lines: 80 };
    const e = world({ list: null, bounded: true, whole }); e.api.tileNeedCheck();
    const eh = e.api.st().html;
    const m = world({ surveys: planned(["T2"]), bounded: true, whole }); m.api.setTilesCard(true); m.api.tileNeedCheck();
    const mh = m.api.st().html;
    check("7i THE STEP FOR AN AREA THAT NEEDS TILING: with no tiles the card says what the area takes and offers Tile the "
          + "area, marked as the step to take; with tiles it is the last step, after theirs",
          () => /<div class="tlsum" id="tiles_sum">No tiles<\/div><div class="tlstep now" id="tiles_step0"><span class="tlsay">The survey area on the Survey tab's card is too large for one sortie: as it stands it takes about 2\.3 tanks\. Tile cuts it into tiles of one tank each, and they are listed here\.<\/span><button class="ctl small" id="tiles_go0" data-tact="tile" data-targ=""[^>]*>Tile the area<\/button><\/div>$/.test(eh)
                && /id="tiles_go0" data-tact="plan"/.test(mh) && /id="tiles_go1" data-tact="upload" data-targ="S1"/.test(mh)
                && /<div class="tlstep" id="tiles_step2"><span class="tlsay">The survey area[^<]*<\/span><button class="ctl small" id="tiles_go2" data-tact="tile"/.test(mh),
          () => eh.slice(0, 600));
    await e.api.tilesAct("tile", ""); await m.api.tilesAct("order", ""); await m.api.tilesAct("clear", "");
    check("7j ITS BUTTON IS THE AREA ROW'S TILE (asked there, as ever); Shortest run puts the TILES in order and no other "
          + "row; Clear tiles asks before it forgets any",
          () => e.tiled === 1 && same(m.reorders, ["tile"]) && m.asked.length === 1 && m.asked[0].title === "Clear the tiles",
          () => J([e.tiled, m.reorders, m.asked]));
  }

  {
    const w = world({ surveys: planned(["T2", "T1"]) }), a = w.api;
    a.setTilesCard(true);
    await a.tilesAct("upload", "S1");
    check("8. UPLOAD on the card is Upload from the tile's survey - that survey and no other, as the operator's - and "
          + "the tile is then the one aboard, on the very record that upload left",
          () => w.uploads.length === 1 && w.uploads[0].fromSv === "S1" && w.uploads[0].issuer.src === "operator" && w.uploads[0].issuer.why === "Upload a tile from the Tiles card"
                && a.st().tileSent && a.st().tileSent.sv === "S1" && a.st().tileSent.intent === a.st().planIntent && a.st().tileSent.started === false
                && same(a.tileRunNow(), { run: "idle", aboard: "S1" }) && /Start tile 2/.test(a.st().html),
          () => J([w.uploads, a.st().tileSent]));
    await a.tilesAct("start", "");
    check("8b START after the card's upload is a FRESH run (a pause it would resume belonged to the plan the upload replaced)",
          () => w.starts.length === 1 && same(w.starts[0], { fresh: true }), () => J(w.starts));
    w.S.run = "running"; w.S.status = {}; w.S.behavior = "survey"; a.tileRunNow(); w.S.run = "paused";
    await a.tilesAct("start", "");
    check("8c ... and on a tile PAUSED under way it is Start as the command bar's: a resume, not a fresh run",
          () => w.starts.length === 2 && w.starts[1] === "plain", () => J(w.starts));
  }
  {
    const w = world({ surveys: planned(["T2"]), uploadOk: false }), a = w.api;
    await a.tilesAct("upload", "S1");
    const s0 = a.st().tileSent;
    w.uploadOk = true; a.set("uploadOff", "She is under way on a plan, and an upload never changes what the boat is doing: Pause, Hold or Stop her first.\nMore: Operations manual 11.2 The sequence");
    await a.tilesAct("upload", "S1"); await a.tilesAct("upload", "S404");
    check("8d AN UPLOAD THAT WAS REFUSED leaves no tile aboard; with Upload off nothing is sent and the note gives "
          + "Upload's own reason; a survey no longer in the plan sends nothing",
          () => s0 === null && w.uploads.length === 1 && a.st().tileSent === null
                && w.notes[w.notes.length - 1] === "Upload S1: not now - She is under way on a plan, and an upload never changes what the boat is doing: Pause, Hold or Stop her first.",
          () => J([w.uploads.length, w.notes]));
  }
  {
    const w = world({ surveys: planned(["T2"]) }); w.S.completion = "loiter"; const a = w.api;
    a.setTilesCard(true);
    const before = /Set End of plan to RTH/.test(a.st().html);
    await a.tilesAct("rth", "");
    check("8e SET END OF PLAN TO RTH sets Route rules' own control and fires its change, as if the operator had - and the "
          + "card moves on to Upload",
          () => before && w.completionChanges === 1 && w.S.completion === "rth" && /Upload tile 2/.test(a.st().html) && !/Set End of plan/.test(a.st().html),
          () => a.st().html.slice(0, 300));
    await a.tilesAct("up", "T1"); await a.tilesAct("dn", "T2"); await a.tilesAct("x", "T3"); await a.tilesAct("show", "T1");
    check("8f EARLIER, LATER AND REMOVE are the list's own (areaAct), so the two lists cannot disagree; SHOW puts the "
          + "tile on the Survey tab's card through its own question and turns the card to Survey",
          () => same(w.acts, [["up", "T1"], ["dn", "T2"], ["x", "T3"]]) && same(w.shown, ["T1"]) && same(w.modes, ["survey"]), () => J([w.acts, w.shown, w.modes]));
    const u0 = w.uploads.length, st0 = w.starts.length;
    await a.tilesAct("stop", ""); await a.tilesAct("nonsense", "");
    check("8g a press that is none of these does nothing", () => w.uploads.length === u0 && w.starts.length === st0 && w.acts.length === 3);
  }
  {
    // two presses on Upload, the second while the first is still out
    const w = world({ surveys: planned(["T2"]) }), a = w.api;
    const p1 = a.tileUpload("S1"), p2 = a.tileUpload("S1"); await p1; await p2;
    const n1 = w.uploads.length;
    await a.tileUpload("S1");
    check("8h A SECOND PRESS while an upload is out sends no second upload; a press once it is back sends its own",
          () => n1 === 1 && w.uploads.length === 2, () => J([n1, w.uploads.length]));
  }
  {
    const w = world({ surveys: [] }), a = w.api;
    a.setTilesCard(true);
    await a.tilesPlanAll();
    check("9. PLAN ALL TILES takes every tile not in the plan, IN THE ORDER LISTED, each onto the card, through the real "
          + "Punch Out and then Add to plan - the tile that Add to plan itself put on the card next is not loaded twice - "
          + "and never an area that is not a tile",
          () => same(w.punches, ["T2", "T1", "T3"]) && same(w.commits, ["T2", "T1", "T3"]) && same(w.loads, [["T2", "tiles-plan"], ["T1", "tiles-plan"]])
                && same(a.st().surveys.map((s) => s.area), ["tiles#k/T2", "tiles#k/T1", "tiles#k/T3"]) && a.st().planning === null,
          () => J([w.punches, w.commits, w.loads]));
    check("9b its banner is what it came to, it is recorded, and the card then offers the first tile listed",
          () => w.banners[w.banners.length - 1] === "TILES PLANNED: 3 of 3 added to the plan. The Tiles card sends them one at a time."
                && same(w.logs[w.logs.length - 1], ["tiles_plan", { key: "tiles#k", asked: 3, ok: 3, failed: [], stopped: false }])
                && /Upload tile 2/.test(a.st().html) && !/Plan all/.test(a.st().html),
          () => J([w.banners[w.banners.length - 1], w.logs[w.logs.length - 1]]));
  }
  {
    const w = world({ surveys: planned(["T1"]), punch: { T2: "refused", T3: "unfinished" } }), a = w.api;
    await a.tilesPlanAll();
    check("9c A PUNCH THAT WAS REFUSED, AND ONE THAT DID NOT FINISH, ARE NEVER ADDED TO THE PLAN (unfinished, Add to plan "
          + "would add the drawing un-punched): each is left out with its reason, the others go on, and a tile already in "
          + "the plan is not planned again",
          () => same(w.punches, ["T2", "T3"]) && w.commits.length === 0 && a.st().surveys.length === 1
                && w.logs[w.logs.length - 1][1].asked === 2          // (two were asked for: the one in the plan is not counted)
                && same(a.st().fails, [["tiles#k/T2", "a reversal is too tight to steer"], ["tiles#k/T3", "no chart was read under it"]])
                && w.banners[w.banners.length - 1] === "⚠ TILES PLANNED: 0 of 2 added to the plan; NOT PLANNED: tile 2 - a reversal is too tight to steer; "
                   + "tile 3 - no chart was read under it. Click such a tile on the Tiles card, press Show, then Punch Out and Add to plan on the Survey tab.",
          () => J([w.punches, w.commits, a.st().fails]));
    w.punch = {}; await a.tilesPlanAll();
    check("9d ... and planned again once it can be, a tile's reason goes",
          () => a.st().surveys.length === 3 && a.st().fails.length === 0, () => J(a.st().fails));
  }
  {
    const w = world({ punch: { T1: "nocommit" } }), a = w.api;
    w.onPunch = (card) => { if(card === "T1") a.stop(); };
    await a.tilesPlanAll();
    check("9e A TILE ADD TO PLAN DID NOT TAKE is not counted as planned; STOP PLANNING ends it between two tiles - the one "
          + "being punched is finished, the rest are left, and the banner says it was stopped",
          () => same(w.punches, ["T2", "T1"]) && same(a.st().surveys.map((s) => s.area), ["tiles#k/T2"])
                && same(a.st().fails, [["tiles#k/T1", "Add to plan did not take it"]])
                && /^⚠ TILES PLANNED: 1 of 2 added to the plan; NOT PLANNED: tile 1 - Add to plan did not take it\..*; stopped before the rest\./.test(w.banners[w.banners.length - 1])
                && w.logs[w.logs.length - 1][1].stopped === true,
          () => J([w.punches, a.st().fails, w.banners[w.banners.length - 1]]));
  }
  {
    const mk = (f) => { const w = world(); f(w); return w.api.tilesPlanAll().then(() => w); };
    const ed = await mk((w) => w.api.set("editingSv", "S1")), pa = await mk((w) => w.api.set("punchAllBusy", true));
    const uw = await mk((w) => { w.S.run = "running"; w.S.status = {}; });
    check("9f REFUSED, in words, with nothing punched: while a survey is being edited on the card, while Punch all runs, "
          + "and while she is under way",
          () => [ed, pa, uw].every((w) => w.punches.length === 0 && w.loads.length === 0)
                && ed.banners[0] === "TILES NOT PLANNED: a survey is being edited on the card - press Update, or Reset, first."
                && pa.banners[0] === "TILES NOT PLANNED: Punch all is running - plan the tiles when it is done."
                && uw.banners[0] === "TILES NOT PLANNED: she is under way, and the card's pattern is not changed meanwhile.",
          () => J([ed.banners, pa.banners, uw.banners]));
    const ask = await mk((w) => { w.loses = "the pattern's Punch Out"; w.confirm = false; });
    const yes = await mk((w) => { w.loses = "the pattern's Punch Out"; }), quiet = await mk(() => {});
    check("9g WORK ON THE CARD IS NOT THROWN AWAY UNASKED: the question names what would go, Cancel plans nothing, Confirm "
          + "plans; with nothing to lose there is no question",
          () => ask.asked.length === 1 && ask.asked[0].title === "Plan 3 tile(s)" && /the pattern's Punch Out is DISCARDED/.test(ask.asked[0].text)
                && ask.asked[0].opts.always === true && ask.punches.length === 0 && yes.punches.length === 3 && quiet.asked.length === 0,
          () => J([ask.asked, ask.punches.length, yes.punches.length]));
    const lf = await mk((w) => { w.loadFails = "T1"; });
    check("9h A TILE THAT COULD NOT BE PUT ON THE CARD is left out with that said, and the next is tried",
          () => same(lf.punches, ["T2", "T3"]) && same(lf.api.st().fails, [["tiles#k/T1", "it could not be put on the card"]]), () => J([lf.punches, lf.api.st().fails]));
    const sw = world(); sw.onPunch = (card) => { if(card === "T2") sw.api.set("card", "A1"); };
    await sw.api.tilesPlanAll();
    check("9i THE CARD CHANGED UNDER A PUNCH (another area loaded while it ran): what is on the card is NOT added as that "
          + "tile, and the planning ends there",
          () => same(sw.punches, ["T2"]) && sw.commits.length === 0 && same(sw.api.st().fails, [["tiles#k/T2", "the card was changed while it was punched"]]),
          () => J([sw.punches, sw.commits, sw.api.st().fails]));
  }

  {
    const w = world(), a = w.api;
    a.set("card", "T2"); a.set("patClip", { old: true });
    await a.tilesPlanAll();
    check("9j A TILE ALREADY ON THE CARD WITH A PUNCH (made before a setting was changed, perhaps) is put on the card afresh "
          + "and punched now, not added as it stood",
          () => same(w.loads[0], ["T2", "tiles-plan"]) && same(w.punches, ["T2", "T1", "T3"]) && a.st().surveys.length === 3, () => J(w.loads));
  }

  {
    // S6: the tile on the card with no pattern - after a reload, a Reset or Punch all
    const w = world({ pattern: false }), a = w.api;
    a.set("card", "T2");
    await a.tilesPlanAll();
    check("9k A TILE ON THE CARD WITH NO PATTERN (a reload, a Reset, Punch all) is put on the card afresh, which lays "
          + "its pattern, and is then punched and added: it had failed, and failed again at every press",
          () => same(w.loads[0], ["T2", "tiles-plan"]) && same(w.punches, ["T2", "T1", "T3"]) && a.st().surveys.length === 3 && a.st().fails.length === 0,
          () => J([w.loads, w.punches, a.st().fails]));
  }

  // ── 13. a tile marked by hand ─────────────────────────────────────────────────
  {
    const rowOf = (state, s) => ({ state, sv: s });
    check("13. WHAT A ROW OFFERS: Mark surveyed for a tile in the plan and not surveyed; Mark not surveyed once any of "
          + "it is recorded as run; both for one part surveyed; neither for a tile with no survey or no lines; and for "
          + "the tile under way both are off, with why",
          () => same(C.tileMarks(rowOf(ST.PLANNED, sv("S1", 0, 4))), { mark: true, unmark: false, off: "" })
                && same(C.tileMarks(rowOf(ST.PART, sv("S1", 1, 4))), { mark: true, unmark: true, off: "" })
                && same(C.tileMarks(rowOf(ST.PART, sv("S1", 0, 4, true))), { mark: true, unmark: true, off: "" })
                && same(C.tileMarks(rowOf(ST.DONE, sv("S1", 4, 4))), { mark: false, unmark: true, off: "" })
                && same(C.tileMarks(rowOf(ST.ABOARD, sv("S1", 0, 4))), { mark: true, unmark: false, off: "" })
                && same(C.tileMarks(rowOf(ST.FLYING, sv("S1", 1, 4))), { mark: true, unmark: true, off: "it is the tile under way" })
                && same(C.tileMarks(rowOf(ST.TODO, null)), { mark: false, unmark: false, off: "" })
                && same(C.tileMarks(rowOf(ST.PLANNED, sv("S1", 0, 0))), { mark: false, unmark: false, off: "" })
                && same(C.tileMarks(null), { mark: false, unmark: false, off: "" }),
          () => J([C.tileMarks(rowOf(ST.PART, sv("S1", 1, 4))), C.tileMarks(rowOf(ST.FLYING, sv("S1", 1, 4)))]));
    // on the card: T2 planned (S1), T1 surveyed (S2), T3 with no survey
    const w = world({ surveys: planned(["T2", "T1"]), prog: { S2: { done: 4, of: 4, any: true } } }), a = w.api;
    a.setTilesCard(true);
    const btn = async (id, i) => { if (a.st().areaPick !== id) await a.tilesAct("pick", id); a.renderTilesCard();
      const h = a.st().html, m = (k) => h.match(new RegExp('<button class="ctl small" id="tiles_r' + i + '_' + k + '" data-tact="' + k + '" data-targ="([^"]*)"( disabled)? title="([^"]*)">([^<]*)</button>'));
      return { mark: m("mark"), unmark: m("unmark") }; };
    const b2 = await btn("T2", 0), b1 = await btn("T1", 1), b3 = await btn("T3", 2);
    check("13b ON THE CARD a picked row shows them beside its other actions, each carrying the tile's SURVEY: the planned "
          + "tile Mark surveyed, the surveyed one Mark not surveyed, and a tile with no survey neither",
          () => b2.mark && b2.mark[1] === "S1" && !b2.mark[2] && b2.mark[4] === "Mark surveyed" && !b2.unmark
                && b1.unmark && b1.unmark[1] === "S2" && !b1.unmark[2] && b1.unmark[4] === "Mark not surveyed" && !b1.mark
                && !b3.mark && !b3.unmark,
          () => J([b2, b1, b3]));
    check("13c their bubbles, exactly",
          () => b2.mark[3] === "MARK this tile SURVEYED, asked first: every line of it is recorded as run, and Upload and Run all tiles pass it by. For a tile she ran that the page did not see whole.\nMore: Operations manual 9.3.5 Tiling a large area"
                && b1.unmark[3] === "MARK this tile NOT SURVEYED, asked first: the record of its lines run is forgotten. Upload and Run all tiles send it again.\nMore: Operations manual 9.3.5 Tiling a large area",
          () => J([b2.mark[3], b1.unmark[3]]));
    await a.tilesAct("mark", "S1"); await a.tilesAct("unmark", "S2");
    check("13d a press hands the survey to the page's own mark, surveyed or not, which asks before it changes anything",
          () => same(w.marks, [["S1", true], ["S2", false]]), () => J(w.marks));
    // the tile under way
    const f = world({ surveys: planned(["T2", "T1"]), prog: { S1: { done: 1, of: 4, any: true } }, S: { run: "running", status: {}, behavior: "survey", completion: "rth", armed: true, estop: false } });
    f.api.set("lines", [{ sv: "S1" }]); f.api.set("runLineIdx", 0);
    f.api.setTilesCard(true); await f.api.tilesAct("pick", "T2"); f.api.renderTilesCard();
    const hf = f.api.st().html;
    check("13e for the tile under way both are shown and neither can be pressed",
          () => / id="tiles_r0_mark" data-tact="mark" data-targ="S1" disabled /.test(hf) && / id="tiles_r0_unmark" data-tact="unmark" data-targ="S1" disabled /.test(hf),
          () => hf.slice(hf.indexOf("tlacts"), hf.indexOf("tlacts") + 900));
    // a record read from the console that changes a row's buttons redraws the card
    const g = world({ surveys: planned(["T2"]) }), ga = g.api;
    ga.setTilesCard(true); await ga.tilesAct("pick", "T2"); ga.renderTilesCard();
    const w0 = ga.st().writes; g.prog.S1 = { done: 0, of: 4, any: true }; ga.renderTilesCard();
    check("13f the card is drawn again when a tile's record changes what its row offers",
          () => ga.st().writes === w0 + 1 && /tiles_r0_unmark/.test(ga.st().html), () => J([w0, ga.st().writes]));
  }

  // ── the wiring ────────────────────────────────────────────────────────────────
  const decl = (re) => (H.match(re) || [""])[0];
  check("10. THE CARD IS IN THE PAGE - its panel, head, close and body - and in every registry a card is in: mirrored to "
        + "the controls window, titled there, hidden in the split, resizable, and dragged by its head",
        () => /<div id="tilesPanel" style="position:absolute;[^"]*display:none;/.test(H) && /<div id="tilesPanelHead"/.test(H) && /<span id="tilesClose"/.test(H)
              && /<div id="tilesBody"/.test(H) && /"#tilesPanel"/.test(decl(/const UI_BRIDGED = \[[^\]]*\]/))
              && /"#tilesPanel":"Tiles"/.test(decl(/const UI_CARD_TITLES = \{[^}]*\}/)) && /body\.ui-split #tilesPanel/.test(H)
              && /\{sel:"#tilesPanel",\s*body:"#tilesBody"\}/.test(decl(/const RESIZABLE_CARDS = \[[\s\S]*?\n\];/))
              && /makeDraggablePanel\(\$\("#tilesPanel"\), \$\("#tilesPanelHead"\), \{key: TILESPANEL_KEY, ignore: "#tilesClose"\}\);/.test(H));
  // The card opens by itself, so where it first opens matters: beside the Path planning card, never on its controls.
  const px = (re) => { const m = re.exec(H); return m ? +m[1] : NaN; };
  // (the Survey card has the panels' own place and the Path planning card stands right of it: clear of that one is clear of both)
  const pathLeft = px(/\n  #pathPanel\{left:(\d+)px;\}/), pathWide = px(/\n  #pathPanel\{width:(\d+)px;/);
  const tilesLeft = px(/<div id="tilesPanel" style="position:absolute;[^"]*?left:(\d+)px;/);
  check("10d ITS FIRST PLACE IS CLEAR OF THE PATH PLANNING CARD: the card opens by itself, and its left edge is at or beyond "
        + "that card's right edge (a place the operator dragged it to is kept, as before)",
        () => pathLeft > 0 && pathWide > 0 && tilesLeft >= pathLeft + pathWide,
        () => "Tiles card left " + tilesLeft + " px, Path planning card " + pathLeft + " to " + (pathLeft + pathWide) + " px");
  check("10b ITS BUTTON AND ITS CLOSE open and shut it, and a click in it goes to tilesAct with the act and argument of "
        + "the control pressed - never one that is disabled",
        () => /<button class="ctl small" id="tilesBtn" title="[^"]*More: Operations manual 9\.3\.5 Tiling a large area">TILES<\/button>/.test(H)
              && /\$\("#tilesBtn"\)\.onclick = \(\) => setTilesCard\(\$\("#tilesPanel"\)\.style\.display === "none"\);/.test(H)
              && /\$\("#tilesClose"\)\.onclick = \(\) => setTilesCard\(false\);/.test(H)
              && /\$\("#tilesBody"\)\.addEventListener\("click", \(e\) => \{\s*const b = e\.target\.closest\("\[data-tact\]"\); if\(!b \|\| b\.disabled\) return;[\s\S]{0,120}tilesAct\(b\.dataset\.tact, b\.dataset\.targ \|\| ""\)/.test(H));
  check("10c TILING AN AREA OPENS THE CARD, the list's own render draws it (so it follows the plan and every state frame), "
        + "and the page takes the module's functions",
        () => /showBanner\(tiledSay\(what, plan\.tiles\.length, first\)\);\n\s*if\(typeof tilesCardWanted === "function"\) tilesCardWanted\(\);/.test(H)
              && /function renderAreaList\(\)\{\n  if\(UIROLE === "controls"\) return;[^\n]*\n  if\(typeof renderTilesCard === "function"\) renderTilesCard\(\);[^\n]*\n  if\(typeof tilesCardSettle === "function"\) tilesCardSettle\(\);/.test(H)
              && /import \{ TILE_STATE, TILE_AUTO, TILE_REST_BEHAVIORS, tileCardRows, tileCardHead, tileCardSteps, tilePlanDoneSay, tileAutoStep, tileAutoAskSay,\s*\n\s*tileAutoSentSay, tileAutoFailedSay, tileMarks \} from "\/static\/js\/tilecard\.js";/.test(H));

  // ── 11. the card opens by itself, and one the page opened closes itself ─────────
  // The operator, 2026-12-24: "IF a tile structure is selected or required activate the tile card."
  const whole = { over: "fuel", share: 2.3, lineM: 500000, outM: 0, wpts: 900, lines: 80 };
  const S0 = () => ({ run: "idle", status: {}, behavior: "", completion: "rth", armed: true, estop: false, route_max_wpts: 20000 });
  {
    const w = world(), a = w.api;
    a.tilesCardWanted();
    const s1 = a.st();
    const c = world({ role: "controls" }); c.api.tilesCardWanted();
    check("11. THE CARD ASKED FOR BY THE PAGE: closed, it is opened, its button lit, drawn, and marked as the page's own; "
          + "the controls window opens none of its own",
          () => s1.shown === "block" && s1.btnOn && s1.auto === true && s1.writes === 1 && c.api.st().shown === "none" && c.api.st().writes === 0,
          () => J([s1.shown, s1.btnOn, s1.auto, s1.writes, c.api.st().shown]));
    const o = world(); o.api.setTilesCard(true); const n0 = o.api.st().writes; o.api.tilesCardWanted();
    check("11b ... and a card the operator opened stays his - it is drawn afresh, and not marked as the page's",
          () => o.api.st().shown === "block" && o.api.st().auto === false && o.api.st().writes === n0 + 1, () => J([o.api.st().auto, o.api.st().writes - n0]));
    // settle: a page-opened card with nothing to list is put away; any other stays
    const gone = world({ list: null }); gone.api.tilesCardWanted(); gone.api.tilesCardSettle();
    const tiles = world(); tiles.api.tilesCardWanted(); tiles.api.tilesCardSettle();
    const his = world({ list: null }); his.api.setTilesCard(true); his.api.tilesCardSettle();
    const noTile = newList(); noTile.order = ["A1"];
    const areasOnly = world({ list: noTile }); areasOnly.api.tilesCardWanted(); areasOnly.api.tilesCardSettle();
    const stale = newList(); stale.order = ["T9", "A1"];                              // a tile's id with no row is no tile
    const staleW = world({ list: stale }); staleW.api.tilesCardWanted(); staleW.api.tilesCardSettle();
    check("11c A CARD THE PAGE OPENED IS PUT AWAY ONCE IT HAS NOTHING TO LIST: with no list, or a list whose order holds no "
          + "tile, it closes and its button goes out; with a tile listed it stays; and a card the operator opened stays "
          + "open with nothing on it",
          () => gone.api.st().shown === "none" && !gone.api.st().btnOn && gone.api.st().auto === false && tiles.api.st().shown === "block"
                && his.api.st().shown === "block" && areasOnly.api.st().shown === "none" && staleW.api.st().shown === "none",
          () => J([gone.api.st().shown, tiles.api.st().shown, his.api.st().shown, areasOnly.api.st().shown, staleW.api.st().shown]));
  }
  {
    const w = world({ list: null, bounded: true, whole, S: S0() }), a = w.api;
    a.tileNeedCheck();
    const s1 = a.st();
    // reckoned again with nothing changed, and the list under the Area row drawn: the card the page opened stays up
    a.tileNeedCheck(); await a.tilesAct("pick", "none");
    const s1b = a.st();
    // what it takes changes (a spacing widened, say) while the same area is on the card: the open card says the new figure
    w.whole = Object.assign({}, whole, { share: 1.4 }); a.tileNeedCheck();
    const s1c = a.st();
    w.whole = whole; a.tileNeedCheck();
    a.setTilesCard(false); a.tileNeedCheck();
    const s2 = a.st();
    a.set("boundary", w.ring.map((p) => ({ lat: p.lat, lon: p.lon }))); a.tileNeedCheck();
    const s3 = a.st();
    check("11d AN AREA TOO LARGE FOR ONE SORTIE BRINGS THE CARD UP, with what it takes in the module's own sentence; "
          + "closed by hand it STAYS CLOSED while that area is the one on the card, and still says so when opened; "
          + "another area that is too large brings it up again",
          () => s1.need && s1.need.over === "fuel" && s1.need.say === T.tileNeededSay(whole, { kind: "fuel" }, { maxLines: 600, maxWpts: 20000 })
                && s1.shown === "block" && s1.auto === true && /Tile the area/.test(s1.html)
                && s2.shown === "none" && !!s2.need && s3.shown === "block" && s3.auto === true,
          () => J([s1.need, s1.shown, s2.shown, s3.shown]));
    check("11d1 ... WHILE THE AREA STILL NEEDS TILING THE CARD THE PAGE OPENED STAYS UP, reckoned again or the area list "
          + "redrawn, and it follows what the area takes: 2.3 tanks, then 1.4 with the same area on the card",
          () => s1b.shown === "block" && s1b.auto === true && /takes about 2\.3 tanks/.test(s1b.html)
                && s1c.shown === "block" && /takes about 1\.4 tanks/.test(s1c.html) && !/2\.3 tanks/.test(s1c.html),
          () => J([s1b.shown, s1b.auto, s1c.shown, s1c.html.slice(0, 260)]));
    const lim = (over) => { const x = world({ list: null, bounded: true, whole: Object.assign({}, whole, { over, lines: 1500, wpts: 30000 }), S: S0() });
                            x.api.tileNeedCheck(); return x.api.st().need.say; };
    check("11d2 ... the limits its sentence names are the page's own: the 600 lines a pattern draws, and the console's "
          + "route limit",
          () => /takes 1500 lines, more than the 600 a pattern draws\./.test(lim("lines"))
                && /takes about 30,000 waypoints, more than a tile's share of the 20,000 the console takes\./.test(lim("waypoints")),
          () => J([lim("lines"), lim("waypoints")]));
    // what is never an area that needs tiling
    const off = (o, f) => { const x = world(Object.assign({ list: null, bounded: true, whole, S: S0() }, o)); x.api.tilesCardWanted();
                            if (f) f(x); x.api.tileNeedCheck(); return x; };
    const unb = off({ bounded: false }), ed = off({}, (x) => x.api.set("editingSv", "S1"));
    const onTile = off({ list: newList() }, (x) => x.api.set("card", "T1")), onArea = off({ list: newList() }, (x) => x.api.set("card", "A1"));
    const err = off({ inputs: { error: "no HOME is set" } }), thr = off({ inputs: "throws" }), none = off({ whole: null });
    const fits = off({ whole: Object.assign({}, whole, { over: "" }) });
    check("11e WHAT IS NOT AN AREA THAT NEEDS TILING, and is not reckoned: no bounded area, a survey being edited (its own "
          + "area), and a TILE on the card (the answer already) - while a listed area that is no tile IS reckoned",
          () => [unb, ed, onTile].every((x) => x.api.st().need === null && x.inputReads === 0) && !!onArea.api.st().need && onArea.inputReads === 1,
          () => J([unb, ed, onTile, onArea].map((x) => [!!x.api.st().need, x.inputReads])));
    check("11e2 ... nor one there is nothing to size from (said when Tile is pressed, not here), one that cannot be "
          + "reckoned, or one that FITS one sortie; and the card the page had opened is put away - unless tiles are listed",
          () => [err, thr, none, fits].every((x) => x.api.st().need === null && x.api.st().shown === "none") && err.wholeReads === 0 && thr.wholeReads === 0
                && unb.api.st().shown === "none" && onTile.api.st().shown === "block",
          () => J([err, thr, none, fits, onTile].map((x) => [!!x.api.st().need, x.api.st().shown])));
    const was = world({ list: null, bounded: true, whole, S: S0() }); was.api.tileNeedCheck(); was.whole = null; was.api.tileNeedCheck();
    check("11e3 AN AREA MADE SMALL ENOUGH (or put away) takes its step with it: the card the page opened for it closes",
          () => was.api.st().need === null && was.api.st().shown === "none", () => J([was.api.st().need, was.api.st().shown]));
  }
  {
    const w = world({ list: null, bounded: true, whole, S: S0() }), a = w.api;
    a.tileNeedSoon(); a.tileNeedSoon();
    const t1 = w.timers.length, ms = (w.timers[0] || {}).ms, c1 = w.cleared.length;
    w.kn.survey = 6; a.tileNeedSoon();
    const t2 = w.timers.length, c2 = w.cleared.slice(), before = a.st().need;
    w.timers[1].f();
    const s = a.st();
    a.tileNeedSoon(); const t3 = w.timers.length;
    w.kn.turn = 3; a.tileNeedSoon();
    const c = world({ role: "controls", list: null, bounded: true, whole }); c.api.tileNeedSoon();
    check("11f THE AREA IS RECKONED ONCE IT HAS STOOD UNCHANGED FOR 400 ms, and only when something it is made from "
          + "changed: one timer for the first call and none for the next, a change meanwhile puts that timer off and sets "
          + "another, nothing is reckoned until one fires, and none is set in the controls window",
          () => t1 === 1 && ms === 400 && c1 === 0 && t2 === 2 && same(c2, [1]) && before === null && !!s.need && s.timer === null
                && t3 === 2 && w.timers.length === 3 && same(w.cleared, [1]) && c.timers.length === 0,
          () => J([t1, ms, c1, t2, c2, !!before, !!s.need, s.timer, t3, w.timers.length, w.cleared, c.timers.length]));
  }
  {
    const L = newList(), w = world({ list: L, bounded: true, S: S0() }), a = w.api;
    let last = a.tileNeedInputs();
    const first = last;
    const moved = (f) => { f(); const k = a.tileNeedInputs(), d = k !== last; last = k; return d; };
    const ring2 = w.ring.map((p) => ({ lat: p.lat, lon: p.lon })); ring2[1].lat += 0.001;
    const ring3 = ring2.map((p) => ({ lat: p.lat, lon: p.lon })); ring3[2].lon += 0.001;
    const all = [
      ["a corner's latitude", () => a.set("boundary", ring2)], ["a corner's longitude", () => a.set("boundary", ring3)],
      ["a corner more", () => a.set("boundary", ring3.concat([{ lat: 0, lon: 0 }]))],
      ["a hole", () => a.set("holes", [[{ lat: 43.2, lon: -69.5 }, { lat: 43.2, lon: -69.4 }, { lat: 43.3, lon: -69.4 }]])],
      ["the pattern's first corner", () => a.set("pat", { A: { lat: 43.1, lon: -70 }, B: { lat: 44, lon: -69 }, C: { lat: 43, lon: -69.99 } })],
      ["its far corner", () => a.set("pat", { A: { lat: 43.1, lon: -70 }, B: { lat: 44.1, lon: -69 }, C: { lat: 43, lon: -69.99 } })],
      ["its spacing point", () => a.set("pat", { A: { lat: 43.1, lon: -70 }, B: { lat: 44.1, lon: -69 }, C: { lat: 43, lon: -69.98 } })],
      ["HOME", () => { w.S.home = { lat: 43, lon: -70.5 }; }], ["the vessel", () => { w.S.vessel_id = "another"; }],
      ["the transit speed", () => { w.kn.transit = 11; }], ["the survey speed", () => { w.kn.survey = 6; }], ["the turn speed", () => { w.kn.turn = 3; }],
      ["the route limit", () => { w.S.route_max_wpts = 10000; }], ["the list's area on the card", () => { L.card = "T1"; }],
      ["a survey being edited", () => a.set("editingSv", "S1")]].map(([name, f]) => [name, moved(f)]);
    a.set("bounded", false);
    check("11g WHAT THE RECKONING IS MADE FROM: every one of these changes it - a corner, a hole, the pattern's three points, HOME, "
          + "the vessel, the three speeds, the route limit, the list's area on the card, an edit - and with no bounded "
          + "area it is nothing",
          () => first !== "" && all.every(([, d]) => d === true) && a.tileNeedInputs() === "",
          () => J(all.filter(([, d]) => !d).map(([n]) => n)));
  }
  {
    // Clear tiles: a list of tiles alone is forgotten whole
    const only = newList(); only.rows = only.rows.filter((r) => r.tile); only.order = ["T2", "T1", "T3"];
    const w = world({ list: only }), a = w.api;
    a.tilesCardWanted();
    w.confirm = false; await a.tilesClearAsked();
    const kept = a.st().areaList === only && w.listSaves === 0 && w.notes.length === 0, q = w.asked[0] || {};
    w.confirm = true; await a.tilesClearAsked();
    const s = a.st();
    check("11h CLEAR TILES ASKS FIRST, in these words; with Cancel nothing changes; confirmed, a list of tiles alone is "
          + "forgotten WHOLE and sent to the console as such, the list under the Area row is redrawn, the note counts "
          + "them, and the card the page had opened closes",
          () => kept && q.title === "Clear the tiles" && q.opts && q.opts.always === true
                && q.text === "Forget the 3 tile(s) listed? The surveys already added to the plan stay as they are, and the area on the Survey tab's card stays on it."
                && s.areaList === null && s.areaPick === null && w.listSaves === 1 && w.stateSaves === 0 && w.listDraws === 1
                && w.notes[w.notes.length - 1] === "The tiles are cleared: 3 forgotten." && s.shown === "none",
          () => J([kept, q, s.areaList, w.listSaves, w.stateSaves, w.listDraws, w.notes, s.shown]));
    // ... and in a list that also holds areas the areas stay
    const mixed = newList(); mixed.card = "T1";
    const m = world({ list: mixed }); await m.api.tilesAct("pick", "T3"); const picked = m.api.st().areaPick;
    await m.api.tilesClearAsked();
    const ms = m.api.st();
    check("11i IN A LIST THAT ALSO HOLDS AREAS THE AREAS STAY: the tiles leave the order, their rows stay in the list's "
          + "file, the picked tile and the list's card (a tile) are let go, only the list's STATE is sent - and the "
          + "question says the areas stay",
          () => picked === "T3" && ms.areaList === mixed && same(mixed.order, ["A1"]) && mixed.rows.length === 4 && mixed.card === null && ms.areaPick === null
                && m.stateSaves === 1 && m.listSaves === 0
                && m.asked[0].text === "Forget the 3 tile(s) listed? The surveys already added to the plan stay as they are, and the area on the Survey tab's card "
                                       + "stays on it. The 1 area(s) listed with them stay in the area list.",
          () => J([picked, mixed.order, mixed.rows.length, mixed.card, ms.areaPick, m.stateSaves, m.listSaves, m.asked[0]]));
    const keepCard = newList(); keepCard.card = "A1";
    const kc = world({ list: keepCard }); await kc.api.tilesAct("pick", "A1"); await kc.api.tilesClearAsked();
    check("11i2 ... and an AREA that is the list's card, or the row picked, stays so",
          () => keepCard.card === "A1" && kc.api.st().areaPick === "A1", () => J([keepCard.card, kc.api.st().areaPick]));
    // refused, or nothing to do
    const busy = world(); busy.api.set("tilePlanRun", { at: 1, of: 3, stop: false }); await busy.api.tilesClearAsked();
    const noList = world({ list: null }); await noList.api.tilesClearAsked();
    const noTiles = newList(); noTiles.order = ["A1"];
    const nt = world({ list: noTiles }); await nt.api.tilesClearAsked();
    const swapped = world(); swapped.confirm = undefined;
    const other = newList();
    Object.defineProperty(swapped, "confirm", { get: () => { swapped.api.set("areaList", other); return true; } });
    await swapped.api.tilesClearAsked();
    const started = world();
    Object.defineProperty(started, "confirm", { get: () => { started.api.set("tilePlanRun", { at: 1, of: 3, stop: false }); return true; } });
    await started.api.tilesClearAsked();
    check("11j NOT CLEARED: while the tiles' plans are being made (said, and nothing asked); with no list, or no tile "
          + "listed (nothing asked); and where the list was replaced, or the planning begun, while the question was up",
          () => busy.asked.length === 0 && busy.notes[0] === "The tiles' plans are being made: stop the planning, then clear the tiles."
                && busy.api.st().areaList.order.length === 4 && noList.asked.length === 0 && nt.asked.length === 0
                && swapped.asked.length === 1 && swapped.api.st().areaList === other && other.order.length === 4 && swapped.listSaves === 0 && swapped.stateSaves === 0
                && started.asked.length === 1 && started.api.st().areaList.order.length === 4 && started.stateSaves === 0 && started.listSaves === 0,
          () => J([busy.asked.length, busy.notes, noList.asked.length, nt.asked.length, swapped.asked.length, other.order, started.api.st().areaList.order]));
  }

  // ── 12. tiles sized for another HOME, and Run all tiles ─────────────────────────────────────────────────────────
  {
    const rowsOf = (sts) => sts.map((st, i) => ({ id: "T" + (i + 1), k: i + 1, state: st, sv: st === "todo" ? null : { id: "S" + (i + 1), done: st === "done" ? 4 : 0, of: 4 } }));
    const base = { rows: rowsOf(["planned", "planned"]), run: "idle", completion: "rth", planning: null };
    const st1 = C.tileCardSteps({ ...base, stale: { say: "moved", again: true } }), st2 = C.tileCardSteps({ ...base, run: "running", stale: { say: "moved", again: true } });
    const st3 = C.tileCardSteps({ ...base, stale: { say: "moved", again: false } }), st4 = C.tileCardSteps({ ...base, rows: rowsOf(["todo", "todo"]), stale: { say: "moved", again: true } });
    const st5 = C.tileCardSteps({ ...base, rows: rowsOf(["done", "done"]), stale: { say: "moved", again: true } });
    check("12. TILES SIZED FOR ANOTHER HOME COME BEFORE EVERY OTHER STEP: the sentence with Tile again, its button off under "
          + "way with the reason; no button where the area they were cut from is not kept; first also with no tile planned "
          + "and with every tile surveyed; and no such step while HOME stands",
          () => st1[0].kind === "stale" && st1[0].say === "moved" && st1[0].button === "Tile again" && st1[0].act === "again" && st1[0].off === "" && st1[1].kind === "upload"
                && st2[0].kind === "stale" && st2[0].off === "she is under way, and the Survey tab's card is not changed meanwhile"
                && st3[0].kind === "stale" && st3[0].button === undefined && st3[0].act === undefined
                && st4[0].kind === "stale" && st4[1].kind === "plan" && st5[0].kind === "stale" && st5[1].kind === "done"
                && C.tileCardSteps(base)[0].kind === "upload" && C.TILE_STEP.STALE === "stale",
          () => J([st1, st2, st3, st4, st5].map((x) => x.map((y) => [y.kind, y.button, y.off]))));

    const nx = (state) => ({ k: 2, id: "T2", state, sv: { id: "S2" } });
    const A0 = { next: nx("planned"), todo: 0, run: "idle", busy: false, planning: false, stale: false, completion: "rth", stopped: "", cmdOff: "",
                 homeOff: "", fuelOff: "", uploadOff: "", nowMs: 1000, dueMs: null };
    const a = (o) => C.tileAutoStep({ ...A0, ...o }), act = (o) => a(o).act;
    check("12b RUN ALL TILES, WHAT IT DOES ON A PASS: at HOME, armed, fueled, End of plan RTH, the next tile planned - the "
          + "count begins, runs to its end, and the tile is sent; a tile aboard is sent though Upload is off; and it is 60 s "
          + "within 150 m of HOME",
          () => act({}) === "arm" && a({}).say === "tile 2 is sent in 60 s" && act({ dueMs: 61000 }) === "count"
                && a({ dueMs: 61000 }).say === "tile 2 is uploaded and started in 60 s. Disarm her, or turn Run all tiles off, to keep her at HOME"
                && a({ dueMs: 1001 }).say.startsWith("tile 2 is uploaded and started in 1 s.") && act({ dueMs: 1000 }) === "send" && act({ dueMs: 5 }) === "send"
                && act({ uploadOff: "no chart" }) === "wait" && act({ uploadOff: "no chart", next: nx("aboard") }) === "arm"
                && C.TILE_AUTO.WAIT_MS === 60000 && C.TILE_AUTO.HOME_M === 150,
          () => J([a({}), a({ dueMs: 61000 }), a({ dueMs: 1000 }), a({ uploadOff: "no chart" })]));
    check("12c ... WHAT IT WAITS FOR, each in words and each dropping the count: a pause, the plans being made, no tile "
          + "planned yet, tiles sized for another HOME, End of plan not RTH, a window that cannot command, her not at "
          + "HOME, fuel short, Upload off - and under way or sending it does nothing",
          () => same([{ run: "paused" }, { planning: true }, { next: null, todo: 2 }, { stale: true }, { completion: "hold" }, { cmdOff: "she is disarmed" },
                      { homeOff: "she lies 900 m from it" }, { fuelOff: "about 76 L aboard, and she has 30 L" }, { uploadOff: "no chart model" }].map((o) => [act({ ...o, dueMs: 5 }), a(o).say]),
                     [["wait", "She is paused. Run all tiles waits for Resume"], ["wait", "The tiles' plans are being made. Run all tiles waits for them"],
                      ["wait", "No tile is planned yet: press Plan all tiles. Run all tiles waits for the plans"],
                      ["wait", "The tiles are sized for another HOME or RTH reserve. Run all tiles waits for them to be cut again"],
                      ["wait", "End of plan is not RTH, so she would not come home at the end of a tile. Run all tiles waits for it"],
                      ["wait", "Run all tiles waits: she is disarmed"], ["wait", "Run all tiles waits for her at HOME: she lies 900 m from it"],
                      ["wait", "REFUEL HER: tile 2 takes about 76 L aboard, and she has 30 L. It is sent by itself once she has it"],
                      ["wait", "Run all tiles waits: no chart model"]])
                && same(a({ run: "running", next: nx("flying"), dueMs: 5 }), { act: "", say: "The tile after tile 2 is sent by itself once she is home with the fuel for it" })
                && same(a({ run: "running", dueMs: 5 }), { act: "", say: "The next tile is sent by itself once she is home with the fuel for it" })
                && same(a({ busy: true, dueMs: 5 }), { act: "", say: "Sending tile 2." }),
          () => J([a({ run: "paused" }), a({ fuelOff: "x" }), a({ run: "running" }), a({ busy: true })]));
    check("12d ... AND WHAT TURNS IT OFF: a Stop, Pause, Hold or E-STOP pressed - before anything else, a send under way "
          + "too - every tile surveyed, and a tile part surveyed, which is the operator's to decide",
          () => same(a({ stopped: "STOP", busy: true, run: "running" }), { act: "off", say: "STOP was pressed: Run all tiles is off" })
                && same(a({ next: null, todo: 0 }), { act: "off", say: "every tile is surveyed: Run all tiles is off" })
                && same(a({ next: nx("part") }), { act: "off", say: "tile 2 is part surveyed, and whether to carry on with it or fly it whole again is yours to say: Run all tiles is off" }),
          () => J([a({ stopped: "STOP" }), a({ next: null }), a({ next: nx("part") })]));
    check("12e ITS WORDS: the question before it is turned on, the banner as a tile is sent, and the one where a send did not take",
          () => C.tileAutoAskSay(9, "tank") === "Run the 9 tiles not surveyed yet one after another, in the order listed? At the end of each tile she comes home. "
                + "Once she lies at HOME, armed, with the tank the next tile takes, the console counts down 60 s, then uploads that tile and STARTS HER, with no further question. "
                + "KEEP HER DISARMED WHILE ANYONE IS NEAR HER: refueled and armed, she leaves by herself. Stop, Pause, Hold and E-STOP turn this off, and so does a page reloaded. A stop or an E-STOP from another window turns it off too. This page must stay open."
                && C.tileAutoAskSay(1, "charge").startsWith("Run the 1 tile not surveyed yet") && /with the charge the next tile takes/.test(C.tileAutoAskSay(1, "charge"))
                && C.tileAutoSentSay(3) === "RUN ALL TILES: tile 3 was uploaded and started."
                && C.tileAutoFailedSay(3, "its Start was not taken") === "⚠ RUN ALL TILES IS OFF: tile 3 was not started - its Start was not taken. Upload and Start on the Tiles card send it by hand.",
          () => C.tileAutoAskSay(9, "tank"));
  }
  {
    // the page: three tiles cut for a HOME at 43 N 70 W from a row "whole", all planned; a hull of 100 L with 20 kept
    const MODEL = { kind: "fuel", unit: "L", full: 100, floor: 0, reserve: 20, rateAt: (kn) => kn * kn / 10 };
    const HOME0 = { lat: 43, lon: -70 };
    const tiledList = (from) => { const L = newList(); L.rows.forEach((r) => { if (r.tile) Object.assign(r.tile, { home_lat: 43, home_lon: -70 }, from ? { from } : {}); });
                                  if (from) L.rows.push({ id: from, name: "the whole area", pts }); return L; };
    const mk = (o) => world(Object.assign({ list: tiledList("whole"), model: MODEL, asv: { lat: 43, lon: -70 }, surveys: planned(["T2", "T1", "T3"]),
      S: { run: "idle", status: { fuel_l: 95 }, behavior: "", completion: "rth", armed: true, estop: false, home: { ...HOME0 } } }, o || {}));
    const w = mk(), a = w.api;
    const near0 = a.tilesStaleNow();
    w.S.home.lon = -70.2;                                                    // about 16 km west
    const st = a.tilesStaleNow(), m = Math.hypot(0, 0.2 * 111320 * Math.cos(43 * Math.PI / 180));
    const noRow = mk({ list: tiledList(null) }); noRow.S.home.lon = -70.2;
    const lost = mk(); lost.S.home.lon = -70.2; lost.api.st().areaList.rows.pop();
    const old = mk({ list: newList() }); old.S.home.lon = -70.2;
    const noHome = mk(); noHome.S.home = null;
    check("12f THE PAGE: the tiles are sized for another HOME once HOME lies far enough from the one they carry - how far, "
          + "the sentence, and the row to cut again; no row to cut again where the tiles name none or the list no longer "
          + "holds it; and nothing is said while HOME stands, of tiles that carry no HOME, or with no HOME",
          () => near0 === null && st && Math.abs(st.m - m) < 1 && st.again === true && st.from === "whole" && st.say === T.tilesStaleSay(Math.round(st.m) + " m", true)
                && noRow.api.tilesStaleNow().again === false && noRow.api.tilesStaleNow().from === null && noRow.api.tilesStaleNow().say === T.tilesStaleSay(Math.round(m) + " m", false)
                && lost.api.tilesStaleNow().again === false && old.api.tilesStaleNow() === null && noHome.api.tilesStaleNow() === null,
          () => J([near0, st, noRow.api.tilesStaleNow(), old.api.tilesStaleNow()]));
    a.setTilesCard(true);
    const html = a.st().html;
    await a.tilesAct("again");
    check("12g THE CARD SAYS IT FIRST, with Tile again; pressed, the row the tiles were cut from goes onto the Survey tab's "
          + "card, the Survey tab is shown, and Tile's own question does the rest",
          () => { return /<div class="tlstep now" id="tiles_step0"><span class="tlsay">⚠ HOME has moved \d+ m since these tiles were cut/.test(html)
                               && /<button class="ctl small" id="tiles_go0" data-tact="again" data-targ=""/.test(html)
                               && same(w.loads, [["whole", "tiles-again"]]) && same(w.modes, ["survey"]) && w.tiled === 1; },
          () => J([html.slice(0, 300), w.loads, w.modes, w.tiled]));
    // THE RTH RESERVE CHANGED SINCE THE CUT (2026-12-28): the tiles take 60%, 70% and 80% of what a tank gives with 20 of its
    // 100 L kept. With 35 kept the largest takes 98% of what is left to spend; with 10 kept each leaves more unspent.
    const kept = (pct, o) => mk(Object.assign({ reserve: pct, model: { ...MODEL, reserve: pct } }, o || {}));
    const rs = Object.fromEntries([10, 19, 20, 25, 35].map((p) => [p, kept(p).api.tilesStaleNow()]));
    const cut35 = tiledList("whole"); cut35.rows.forEach((r) => { if (r.tile) r.tile.reserve_pct = 35; });
    const same35 = kept(35, { list: cut35 }).api.tilesStaleNow(), back20 = kept(20, { list: cut35 }).api.tilesStaleNow();
    const both = kept(35); both.S.home.lon = -70.2; const bothSay = both.api.tilesStaleNow();
    check("12u THE TILES AND THE RTH RESERVE: raised until a tile takes more than she may now spend, they are sized for another "
          + "reserve - said, with the row to cut again; raised or lowered a little they stand; lowered, they still fit, and "
          + "cutting them again is for later; a tile carries the reserve it was cut with, and one that carries none was cut "
          + "with 20%; a HOME that has moved is said first",
          () => same(rs[35], { m: 0, from: "whole", again: true, later: false, say: T.tilesReserveSay("over", 20, 35, true, "tank") })
                && same(rs[10], { m: 0, from: "whole", again: true, later: true, say: T.tilesReserveSay("under", 20, 10, true, "tank") })
                && rs[19] === null && rs[20] === null && rs[25] === null && same35 === null
                && back20 && back20.later === true && back20.say === T.tilesReserveSay("under", 35, 20, true, "tank")
                && bothSay.later === false && /^⚠ HOME has moved/.test(bothSay.say),
          () => J([rs, same35, back20, bothSay]));
    const over = kept(35), under = kept(10); over.api.setTilesCard(true); under.api.setTilesCard(true);
    const stepsOf = (x) => [...x.api.st().html.matchAll(/<div class="tlstep(?: now)?" id="tiles_step(\d)"><span class="tlsay">([^<]{0,46})/g)].map((r) => r[2]);
    const shareOf = (x) => x.api.tileListRows().map((r) => +r.share.toFixed(3));
    const pass = async (x) => { await x.api.tileAutoAsked(); const n = x.api.tileAutoNow(); return n.act + ": " + n.say.slice(0, 60); };
    const passOver = await pass(kept(35, { S: { ...over.S, home: { ...HOME0 } } })), passUnder = await pass(kept(10, { S: { ...under.S, home: { ...HOME0 } } }));
    check("12v ... ON THE CARD: more kept back, it is the first step; less kept back, the tiles can be sent as they are and it "
          + "comes after; Run all tiles waits for the first and not for the second; and each tile's share is of what a tank "
          + "gives with the reserve of now",
          () => /^⚠ The RTH reserve is 35% and these tiles were/.test(stepsOf(over)[0]) && stepsOf(under).length === 2
                && /tile 2/.test(stepsOf(under)[0]) && /^These tiles were sized with 20% kept/.test(stepsOf(under)[1])
                && passOver === "wait: The tiles are sized for another HOME or RTH reserve. Run all" && !/^wait/.test(passUnder)
                && same(shareOf(over), [0.862, 0.738, 0.985]) && same(shareOf(under), [0.622, 0.533, 0.711]) && same(shareOf(mk()), [0.7, 0.6, 0.8]),
          () => J([stepsOf(over), stepsOf(under), passOver, passUnder, shareOf(over), shareOf(under)]));
    const uw = mk(); uw.S.home.lon = -70.2; uw.S.run = "running"; uw.S.behavior = "survey"; uw.S.status = { holding: false };
    const ed = mk(); ed.S.home.lon = -70.2; ed.api.set("editingSv", "S1");
    const lf = mk({ loadFails: "whole" }); lf.S.home.lon = -70.2;
    const on = mk(); on.S.home.lon = -70.2; await on.api.tileAutoAsked(); const wasOn = !!on.api.st().tileAuto;
    await uw.api.tilesAgainAsked(); await ed.api.tilesAgainAsked(); await lf.api.tilesAgainAsked(); await on.api.tilesAgainAsked();
    check("12h NOT TILED AGAIN under way or while a survey is edited, each said and nothing loaded; where the row cannot be "
          + "put on the card, said and not tiled; and Run all tiles is turned off by it",
          () => { return uw.loads.length === 0 && uw.tiled === 0 && uw.banners[0] === "NOT TILED AGAIN: she is under way, and the Survey tab's card is not changed meanwhile."
                               && ed.loads.length === 0 && ed.banners[0] === "NOT TILED AGAIN: a survey is being edited on the card - press Update, or Reset, first."
                               && lf.tiled === 0 && lf.banners[0] === "NOT TILED AGAIN: the area the tiles were cut from could not be put on the card."
                               && wasOn && on.api.st().tileAuto === null && on.tiled === 1
                               && on.banners.includes("RUN ALL TILES: the tiles are being cut again: Run all tiles is off."); },
          () => J([uw.banners, ed.banners, lf.banners, on.banners, wasOn]));
  }
  {
    const MODEL = { kind: "fuel", unit: "L", full: 100, floor: 0, reserve: 20, rateAt: (kn) => kn * kn / 10 };
    const mk = (o) => { const L = newList(); return world(Object.assign({ list: L, model: MODEL, asv: { lat: 43, lon: -70 }, surveys: planned(["T2", "T1", "T3"]),
      S: { run: "idle", status: { fuel_l: 95 }, behavior: "", completion: "rth", armed: true, estop: false, home: { lat: 43, lon: -70 } } }, o || {})); };
    const no = mk({ confirm: false }); await no.api.tileAutoAsked();
    const w = mk(), a = w.api;
    a.setTilesCard(true);
    const offHtml = a.st().html;
    await a.tileAutoAsked();
    const A = a.st().tileAuto, onHtml = a.st().html;
    check("12i RUN ALL TILES ON THE CARD: a button that reads OFF; pressed, the question is asked with the tiles left and the "
          + "word for her tank, and answered no nothing is on; answered yes it is on for this list, recorded, the button "
          + "reads ON, and the count for the next tile has begun and is said on the card and in a banner",
          () => /<div class="tlstep" id="tiles_auto_row"><button class="ctl small" id="tiles_auto" data-tact="auto" title="RUN ALL TILES: [^"]+More: Operations manual 9\.3\.5 Tiling a large area">Run all tiles: OFF<\/button><\/div>/.test(offHtml)
                && no.asked.length === 1 && no.asked[0].title === "Run all tiles" && no.asked[0].text === C.tileAutoAskSay(3, "tank") && no.asked[0].opts.always === true
                && no.api.st().tileAuto === null && no.logs.length === 0
                && A && A.key === "tiles#k" && A.stop0 === 0 && A.busy === false && A.due > Date.now() + 55000 && A.due <= Date.now() + 60000
                && same(w.logs[0], ["tiles_auto", { on: true, key: "tiles#k", left: 3 }])
                && w.banners[0] === "RUN ALL TILES: tile 2 is uploaded and started in 60 s. Disarm her, or turn Run all tiles off, to keep her at HOME."
                && /<div class="tlstep now" id="tiles_auto_row"><span class="tlsay" id="tiles_auto_say">tile 2 is uploaded and started in \d+ s\. Disarm her, or turn Run all tiles off, to keep her at HOME\.<\/span><button [^>]+>Run all tiles: ON<\/button>/.test(onHtml)
                && w.uploads.length === 0 && w.starts.length === 0,
          () => J([offHtml.match(/<div class="tlstep[^>]*id="tiles_auto_row">.*?<\/div>/), no.asked.length, A, w.logs, w.banners, onHtml.match(/id="tiles_auto_row">.{0,200}/)]));
    // the count runs out: the next tile, the first listed, is uploaded and started as the console's own
    A.due = Date.now() - 1; a.tileAutoTick();
    await new Promise((r) => setTimeout(r, 20));
    check("12j THE COUNT ENDED, THE NEXT TILE IS SENT: Upload from its survey and a fresh, confirmed Start, each with no "
          + "question and named as the console's own in the record; the tile is the card's own upload, the banner says "
          + "it, it is recorded, and the option stays on for the tile after",
          () => same(w.uploads, [{ fromSv: "S1", auto: true, issuer: { src: "chain", why: "Run all tiles: the next tile, uploaded" } }])
                && w.starts.length === 1 && w.starts[0].confirmed === true && w.starts[0].fresh === true && w.starts[0].auto === true
                && same(w.starts[0].issuer, { src: "chain", why: "Run all tiles: the next tile, started" }) && w.starts[0].stillStaged() === null
                && a.st().tileSent && a.st().tileSent.sv === "S1" && a.st().tileSent.started === false
                && w.banners[w.banners.length - 1] === "RUN ALL TILES: tile 2 was uploaded and started."
                && same(w.logs[w.logs.length - 1], ["tiles_auto", { sent: 2, sv: "S1" }])
                && a.st().tileAuto === A && A.busy === false && A.due === null,
          () => J([w.uploads, w.starts.map((x) => [x.confirmed, x.fresh, x.auto, x.issuer]), a.st().tileSent, w.banners, w.logs, A]));
    // what it waits for, from how she stands: each drops a count that had begun
    const waits = async (set) => { const v = mk(); await v.api.tileAutoAsked(); set(v); v.api.tileAutoTick(); await new Promise((r) => setTimeout(r, 5));
                                   return [v.api.st().tileAuto && v.api.st().tileAuto.due, v.api.tileAutoNow().say, v.uploads.length]; };
    const away = await waits((v) => v.api.set("asv", { lat: 43.01, lon: -70 })), short = await waits((v) => { v.S.status = { fuel_l: 75 }; });
    const dis = await waits((v) => { v.S.armed = false; }), est = await waits((v) => { v.S.armed = false; v.S.status = { fuel_l: 95, holding: true }; }), sup = await waits((v) => { v.sup = false; });
    const upOff = await waits((v) => v.api.set("uploadOff", "No chart model yet.\nMore: Operations manual 11.2 The sequence"));
    const noLevel = await waits((v) => { v.S.status = {}; }), just = await waits((v) => { v.S.status = { fuel_l: 76 }; });
    const edge = await waits((v) => v.api.set("asv", { lat: 43 + 149 / 111320, lon: -70 }));
    check("12k IT WAITS, AND SENDS NOTHING: more than 150 m from HOME; with less aboard than the tile's share of a tank and "
          + "the reserve (76 L here: 70% of the 80 L a sortie has, and the 20 L kept); disarmed, holding or not; a window not "
          + "supervising; Upload off, in Upload's own words - while a level that is not read, the very fuel it takes, and "
          + "149 m from HOME let the count run",
          () => same(away, [null, "Run all tiles waits for her at HOME: she lies 1113 m from it", 0])
                && same(short, [null, "REFUEL HER: tile 2 takes about 76 L aboard, and she has 75 L. It is sent by itself once she has it", 0])
                && same(dis, [null, "Run all tiles waits: she is disarmed. ARM her when she may leave", 0])
                && same(est, [null, "Run all tiles waits: she is disarmed. ARM her when she may leave", 0]) && same(sup, [null, "Run all tiles waits: this window is not supervising", 0])
                && same(upOff, [null, "Run all tiles waits: No chart model yet", 0])
                && noLevel[0] > 0 && just[0] > 0 && edge[0] > 0,
          () => J([away, short, dis, est, sup, upOff, noLevel, just, edge]));
    // what turns it off
    const offBy = async (set, send) => { const v = mk(send); await v.api.tileAutoAsked(); const B = v.api.st().tileAuto; await set(v, B); await new Promise((r) => setTimeout(r, 20));
                                         return [v.api.st().tileAuto, v.banners[v.banners.length - 1], v.notes[v.notes.length - 1], v.uploads.length, v.starts.length, v.logs[v.logs.length - 1]]; };
    const stop = await offBy((v) => { v.api.set("stop", "PAUSE"); v.api.tileAutoTick(); });
    const press = await offBy((v) => v.api.tilesAct("auto"));
    const swap = await offBy((v) => { v.api.set("areaList", Object.assign(newList(), { key: "other#k" })); v.api.tileAutoTick(); });
    const done = await offBy((v) => { v.prog.S1 = v.prog.S2 = v.prog.S3 = { done: 4, of: 4, any: true }; v.api.tileAutoTick(); });
    const upNo = await offBy((v, B) => { B.due = Date.now() - 1; v.api.tileAutoTick(); }, { uploadOk: false });
    const goNo = await offBy((v, B) => { B.due = Date.now() - 1; v.api.tileAutoTick(); }, { startOk: false });
    const way = await offBy((v, B) => { Object.defineProperty(v, "uploadOk", { get: () => { v.staged = { id: "P1" }; return true; } });
                                        B.due = Date.now() - 1; v.api.tileAutoTick(); });
    check("12l IT IS TURNED OFF, AND SAYS WHY: by a stop pressed; by its own button; where the tiles it was turned on for "
          + "are no longer listed; with every tile surveyed; and by a send that did not take - an Upload refused (no Start "
          + "follows), a Start refused, a way out that is a passage (not started: Start asks about that one)",
          () => stop[0] === null && stop[1] === "RUN ALL TILES: PAUSE was pressed: Run all tiles is off." && stop[2] === "Run all tiles is off." && stop[3] === 0
                && press[0] === null && press[1] === "RUN ALL TILES: turned off on the Tiles card."
                && swap[0] === null && swap[1] === "RUN ALL TILES: the tiles it was turned on for are no longer listed: it is off."
                && done[0] === null && done[1] === "RUN ALL TILES: every tile is surveyed: Run all tiles is off."
                && upNo[0] === null && upNo[3] === 1 && upNo[4] === 0 && upNo[2] === C.tileAutoFailedSay(2, "its Upload was not taken (the banner says why)")
                && same(upNo[5], ["tiles_auto", { on: false, k: 2, why: "its Upload was not taken (the banner says why)" }])
                && goNo[0] === null && goNo[3] === 1 && goNo[4] === 1 && goNo[2] === C.tileAutoFailedSay(2, "its Start was not taken (the banner says why)")
                && way[0] === null && way[3] === 1 && way[4] === 0 && way[1] === C.tileAutoFailedSay(2, "its way out is a passage, and Start asks about that one"),
          () => J([stop, press, swap, done, upNo, goNo, way]));
    // a stop pressed while the upload is out withdraws the start
    const mid = mk(); await mid.api.tileAutoAsked(); const B = mid.api.st().tileAuto; B.due = Date.now() - 1;
    Object.defineProperty(mid, "uploadOk", { get: () => { mid.api.set("stop", "STOP"); return true; } });
    mid.api.tileAutoTick(); await new Promise((r) => setTimeout(r, 20));
    const aboard = mk(); aboard.api.set("planIntent", { kind: "upload" }); aboard.api.set("tileSent", { sv: "S1", intent: aboard.api.st().planIntent, started: false });
    aboard.S.plan_staged = true;        // (its own plan, staged aboard, is not another command in hand)
    await aboard.api.tileAutoAsked(); aboard.api.st().tileAuto.due = Date.now() - 1; aboard.api.tileAutoTick(); await new Promise((r) => setTimeout(r, 20));
    check("12m A STOP PRESSED WHILE THE UPLOAD IS OUT WITHDRAWS THE START: nothing is started over the operator's word; and "
          + "a tile already aboard is started without another upload",
          () => mid.uploads.length === 1 && mid.starts.length === 0 && mid.api.st().tileAuto === null
                && mid.banners[mid.banners.length - 1] === C.tileAutoFailedSay(2, "STOP was pressed")
                && aboard.uploads.length === 0 && aboard.starts.length === 1 && aboard.starts[0].auto === true,
          () => J([mid.uploads.length, mid.starts.length, mid.banners, aboard.uploads.length, aboard.starts.length]));
    // ── the review of 2026-12-25: at rest is not any hold, a count that outlived its wait, a stop from elsewhere ────
    const nx = (state) => ({ k: 2, id: "T2", state, sv: { id: "S2" } });
    const stepOf = (o) => C.tileAutoStep({ next: nx("planned"), todo: 0, run: "idle", busy: false, planning: false, stale: false, completion: "rth", stopped: "",
                                           cmdOff: "", homeOff: "", fuelOff: "", uploadOff: "", nowMs: 1000, dueMs: null, ...o }), act = (o) => stepOf(o).act;
    check("12o WHAT IT DOES ON A PASS, THE REST: held on station by a hold that is not a tile's end it WAITS, at HOME and "
          + "fueled too, and under way does not hide that; E-STOP set and a stop seen on the frame turn it OFF, before a "
          + "send in hand; another command in hand is waited for; and a tile past the reach of a routed approach turns it "
          + "off in words, unless it is aboard already",
          () => same(stepOf({ held: true }), { act: "wait", say: "She is held on station by a hold that is not the end of a tile. Run all tiles waits for it to end" })
                && act({ held: true, run: "running", dueMs: 5 }) === "wait" && act({ held: true, next: nx("flying"), run: "running" }) === "wait"
                && same(stepOf({ estop: true, busy: true }), { act: "off", say: "E-STOP is set: Run all tiles is off" })
                && same(stepOf({ cut: true, busy: true, run: "running" }), { act: "off", say: "She was stopped while under way: Run all tiles is off" })
                && same(stepOf({ otherOff: "another command is being sent", dueMs: 5 }), { act: "wait", say: "Run all tiles waits: another command is being sent" })
                && same(stepOf({ farOff: "60000 m" }), { act: "off", say: "tile 2 starts 60000 m from her, and the way out to it is a passage that Start asks about. Upload and start it on this card: Run all tiles is off" })
                && act({ farOff: "60000 m", next: nx("aboard") }) === "arm" && act({ farOff: "60000 m", homeOff: "she lies 9 km from it" }) === "wait"
                && same(C.TILE_REST_BEHAVIORS, ["rth", "goto", "transit", "search"]),
          () => J([stepOf({ held: true }), stepOf({ estop: true }), stepOf({ cut: true }), stepOf({ otherOff: "x" }), stepOf({ farOff: "60000 m" })]));
    {
      const st = (run, behavior, holding, sent) => { const v = mk(); v.S.run = run; v.S.behavior = behavior; v.S.status = { fuel_l: 95, holding };
        if(sent){ v.api.set("planIntent", { kind: "upload" }); v.api.set("tileSent", { sv: "S1", intent: v.api.st().planIntent, started: sent === "started" }); }
        return [v.api.tileRunNow(), v.api.st().tileSent && v.api.st().tileSent.sv]; };
      const rests = ["rth", "goto", "transit", "search"].map((b) => st("running", b, true)[0]);
      const helds = ["hold", "escape", "passage", ""].map((b) => st("running", b, true)[0]);
      const sv = st("running", "survey", true)[0], mvHold = st("running", "hold", false)[0];
      const heldSent = st("running", "hold", true, "started"), heldStaged = st("running", "hold", true, "staged"), restSent = st("running", "rth", true, "started");
      check("12p AT REST IS THE END OF A WAY SHE WAS SENT, NOT ANY HOLD: holding after a return, a Go-To, a transit or a "
            + "search she is at rest; holding on the guard's hold, an escape, a passage or a behavior not named she is "
            + "HELD and reads under way; a hold on a survey is the tile under way, not held; moving is never held; a tile "
            + "under way stays this card's through a hold, and is over once she is at rest",
            () => rests.every((r) => same(r, { run: "idle", aboard: null })) && helds.every((r) => same(r, { run: "running", aboard: null, held: true }))
                  && same(sv, { run: "running", aboard: null }) && same(mvHold, { run: "running", aboard: null })
                  && same(heldSent, [{ run: "running", aboard: "S1", held: true }, "S1"]) && same(heldStaged, [{ run: "running", aboard: "S1", held: true }, "S1"])
                  && same(restSent, [{ run: "idle", aboard: null }, null]),
            () => J([rests, helds, sv, mvHold, heldSent, heldStaged, restSent]));
    }
    {
      // the guard holds her at HOME, armed and fueled, the count already past: nothing is sent, and the count is dropped
      const g = mk(); await g.api.tileAutoAsked(); const G = g.api.st().tileAuto, armed = G.due > 0;
      g.S.run = "running"; g.S.behavior = "hold"; g.S.status = { fuel_l: 95, holding: true }; G.due = Date.now() - 1;
      g.api.tileAutoTick(); await new Promise((r) => setTimeout(r, 20));
      const heldSay = g.api.tileAutoNow().say, heldDue = G.due, heldUp = g.uploads.length, heldOn = g.api.st().tileAuto === G;
      // released to rest at HOME after a return: the count begins again from its start, and only then is the tile sent
      g.S.behavior = "rth"; g.api.tileAutoTick(); await new Promise((r) => setTimeout(r, 20));
      const again = G.due, againUp = g.uploads.length;
      check("12q HELD BY THE GUARD AT HOME, NOTHING IS SENT: armed, fueled, within 150 m and the count run out, a frame "
            + "that reads running, holding, behavior hold sends no tile, drops the count and says she is held, the option "
            + "still on; at rest after a return the count begins again at 60 s",
            () => armed && heldUp === 0 && g.starts.length === 0 && heldDue === null && heldOn && /^She is held on station/.test(heldSay)
                  && again > Date.now() + 55000 && againUp === 0,
            () => J([armed, heldUp, heldDue, heldOn, heldSay, again - Date.now(), againUp]));
    }
    {
      // the count armed, then a run of the operator's own: back at rest at HOME the count starts over
      const c = mk(); await c.api.tileAutoAsked(); const K = c.api.st().tileAuto; K.due = Date.now() - 1;
      c.S.run = "running"; c.S.behavior = "goto"; c.S.status = { fuel_l: 95, holding: false };
      c.api.tileAutoTick(); await new Promise((r) => setTimeout(r, 20));
      const underWay = [K.due, c.uploads.length];
      c.S.status = { fuel_l: 95, holding: true }; c.api.tileAutoTick(); await new Promise((r) => setTimeout(r, 20));
      check("12r THE COUNT DOES NOT OUTLIVE ITS WAIT: armed and then overtaken by a run of the operator's own, it is dropped "
            + "while she is under way, and at rest at HOME again the tile is counted for from 60 s, not sent at once",
            () => same(underWay, [null, 0]) && K.due > Date.now() + 55000 && c.uploads.length === 0 && c.starts.length === 0 && c.api.st().tileAuto === K,
            () => J([underWay, K.due - Date.now(), c.uploads.length]));
    }
    {
      const seen = async (frames) => { const v = mk(); await v.api.tileAutoAsked();
        for(const f of frames){ Object.assign(v.S, f); v.api.tileAutoTick(); await new Promise((r) => setTimeout(r, 5)); }
        return [v.api.st().tileAuto !== null, v.banners[v.banners.length - 1], v.uploads.length]; };
      const mvng = { run: "running", behavior: "survey", status: { fuel_l: 95, holding: false } }, hldg = { run: "running", behavior: "rth", status: { fuel_l: 95, holding: true } };
      const idle = { run: "idle", behavior: "", status: { fuel_l: 95 } };
      const cut = await seen([mvng, idle]), ended = await seen([mvng, hldg, idle]), es = await seen([{ estop: true }]);
      const esWay = await seen([mvng, { estop: true }]), never = await seen([idle, idle]);
      check("12s A STOP THIS PAGE DID NOT SEE PRESSED TURNS IT OFF: under way on one frame and idle on the next, with no "
            + "press here, it is off and says so; a tile that ended through its hold and then a disarm at rest leaves it "
            + "on; E-STOP set on a frame turns it off, at rest or under way; and idle that was never under way is no stop",
            () => cut[0] === false && cut[1] === "RUN ALL TILES: She was stopped while under way: Run all tiles is off." && cut[2] === 0
                  && ended[0] === true && es[0] === false && es[1] === "RUN ALL TILES: E-STOP is set: Run all tiles is off."
                  && esWay[0] === false && never[0] === true,
            () => J([cut, ended, es, esWay, never]));
    }
    {
      const waitsFor = async (set, o) => { const v = mk(o); await v.api.tileAutoAsked(); const K = v.api.st().tileAuto; set(v); if(K) K.due = Date.now() - 1;
        v.api.tileAutoTick(); await new Promise((r) => setTimeout(r, 20));
        return [v.api.st().tileAuto !== null, v.api.st().tileAuto ? v.api.tileAutoNow().say : v.banners[v.banners.length - 1], v.uploads.length, v.starts.length]; };
      const flags = [];
      for(const k of ["continueBusy", "goToSurveyBusy", "continueHoldBusy", "reflyBusy", "outboundBusy"]) flags.push(await waitsFor((v) => v.api.set(k, true)));
      const stagedPlan = await waitsFor((v) => { v.S.plan_staged = true; }), stagedWay = await waitsFor((v) => { v.staged = { id: "P1" }; });
      const far = await waitsFor(() => {}, { wps: { S1: [{ lat: 43.5, lon: -70 }] } }), near = await waitsFor(() => {}, { wps: { S1: [{ lat: 43.4, lon: -70 }] } });
      check("12t IT WAITS FOR ANOTHER COMMAND IN HAND, AND NEVER SENDS A FAR TILE: a Continue, a row's Go-To, a held "
            + "survey's Continue, a Refly or a passage being sent, a plan staged for Start that is not the tile's, a "
            + "passage staged - each waited for with the count run out, nothing sent; a tile whose first waypoint lies "
            + "past 50 km from her turns it off with the distance, and one inside it is sent",
            () => flags.every((f) => same(f, [true, "Run all tiles waits: another command is being sent", 0, 0]))
                  && same(stagedPlan, [true, "Run all tiles waits: a plan that is not the next tile's is staged for Start. Start it, or upload another, first", 0, 0])
                  && same(stagedWay, [true, "Run all tiles waits: a passage is staged for Start", 0, 0])
                  && far[0] === false && far[2] === 0 && far[3] === 0
                  && far[1] === "RUN ALL TILES: tile 2 starts 55660 m from her, and the way out to it is a passage that Start asks about. Upload and start it on this card: Run all tiles is off."
                  && near[2] === 1 && near[3] === 1,
            () => J([flags, stagedPlan, stagedWay, far, near]));
    }
    check("12n THE WIRING: every state frame runs it, caught so that a fault in it cannot take the frame; it runs in the "
          + "chart window alone; and the page takes the module's names",
          () => /\n  try\{ tileAutoTick\(\); \}catch\(e\)\{ console\.error\(e\); \}/.test(grab("onState"))
                && /if\(!A \|\| UIROLE !== "main"\) return;/.test(grab("tileAutoTick"))
                && /import \{ TILE_STATE, TILE_AUTO, TILE_REST_BEHAVIORS, tileCardRows, tileCardHead, tileCardSteps, tilePlanDoneSay, tileAutoStep, tileAutoAskSay,\s*\n\s*tileAutoSentSay, tileAutoFailedSay, tileMarks \} from "\/static\/js\/tilecard\.js";/.test(H));
  }

  // tileNeedSoon is cheap and asks nothing while its inputs stand, so it is called wherever they can change: the Survey
  // tab's readout (the area drawn, moved or cleared, the spacing, the direction) and every state frame (HOME, the hull,
  // the speeds). Without the first an area drawn with the console's stream down is never reckoned; without the second a
  // new HOME or hull is not. Each call is guarded, because other suites lift these functions without it.
  const ASKS = /\n  if\(typeof tileNeedSoon === "function"\) tileNeedSoon\(\);/;
  check("11k THE AREA IS RECKONED AGAIN WHEN THE SURVEY TAB'S CARD CHANGES AND WHEN THE CONSOLE'S STATE DOES: the card's "
        + "readout and the state frame both ask, each behind a guard",
        () => ASKS.test(grab("updatePatReadout")) && ASKS.test(grab("onState")),
        () => J({ readout: ASKS.test(grab("updatePatReadout")), frame: ASKS.test(grab("onState")) }));

  console.log(fails ? "\n" + fails + " CHECK(S) FAILED of " + ran : "\nall " + ran + " checks passed");
  __finished = true;
  process.exit(fails ? 1 : 0);
})();
