// tests/survey_turn_draw.js - a survey's turn points are drawn only where they show (2026-11-28).
//
// Andy: "It seems locked up and is not answering commands." His largest area at 500 m lines carried 30,418 turn points
// (a 250 m semicircle sampled every 9 m) and render() drew each one as its own diamond - a fill and a stroke - once a
// second. Zoomed out a whole turn lands on a pixel or two, so ~87 diamonds were painted over each other there and one
// render took ~2 s of GPU: the page never caught up. drawMissionWaypoints now skips an arc point OFF THE CANVAS and one
// within a pixel of the arc point drawn just before it in the same color; line ends and labeled waypoints draw as before.
// And the punch's teardrop banner said "500.0 m line spacing is below the 29 m a plain semicircle needs" - it names
// the spacing now only when the spacing is the cause.
//
// DRIVEN: the page's own drawMissionWaypoints, on a canvas stub that records each diamond and label; the banner's
// `tearWhy` statement, evaluated as the page has it.
//
//   node tests/survey_turn_draw.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// PROVEN BY MUTATION (sidecar mutants, 2026-11-28, each killed): no cull -> check 2; no skip -> 1 and 4; a 3 px skip -> 3; the skip
// blind to the color -> 4; no reset after a line end -> 5; the skip on every waypoint -> 5 and 6; the spacing named
// unconditionally -> 7. The line-set key's memo is tests/drawn_lines.js check 9.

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
  const start = H.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = H.indexOf("{", start), depth = 0;
  for (;;) { const c = H[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return H.slice(start, k + 1);
}

console.log("A survey's turn points are drawn only where they show:");

// ── the world: a canvas stub that records every diamond (its center, from the first moveTo) and every label ─────────
function fakeCtx() {
  const c = { diamonds: [], labels: [], _at: null, fillStyle: "", strokeStyle: "", lineWidth: 1,
    beginPath() { c._at = null; }, moveTo(x, y) { if (!c._at) c._at = { x, y: y + 6 }; }, lineTo() {}, closePath() {},
    fill() { if (c._at) c.diamonds.push({ x: c._at.x, y: c._at.y, color: c.fillStyle }); }, stroke() {},
    fillText(t, x, y) { c.labels.push(t); } };
  return c;
}
// toScreen is the identity on pixels: a point's lat is its screen y, its lon its screen x
const draw = new Function("W",
  "\"use strict\"; let ctx, mission, asv; const window = W.window;\n"
  + grab("drawMissionWaypoints")
  + "\nreturn (m, a, wpIndex, w, h) => { ctx = W.fakeCtx(); mission = m; asv = a; window._wpIndex = wpIndex;"
  + " drawMissionWaypoints((lat, lon) => ({ x: lon, y: lat }), w, h); return ctx; };")({ window: {}, fakeCtx });
const W = 1024, Hh = 768, BOAT = { lat: 0, lon: 0 };
const pt = (x, y, turn) => (turn ? { lat: y, lon: x, turn: true } : { lat: y, lon: x });
const end = (x, y) => ({ a: { lat: y, lon: x }, b: { lat: y, lon: x + 400 } });   // a line whose `a` is (x, y)

// 1. a whole turn on two pixels: 1000 arc points between two line ends, as a zoomed-out 785 m turn draws
{
  const arc = []; for (let i = 0; i < 1000; i++) arc.push(pt(300 + 2 * i / 1000, 200 + Math.sin(i / 160) * 0.8, true));
  const lines = [end(300, 200), end(302, 200)];
  const m = { lines, waypoints: [pt(300, 200), ...arc, pt(302, 200)] };
  const c = draw(m, BOAT, 0, W, Hh);
  const arcDrawn = c.diamonds.length - 2;
  check("1. a turn whose thousand points land on two pixels is drawn as a few diamonds - not a thousand - and both "
        + "line ends are drawn",
        () => arcDrawn >= 1 && arcDrawn <= 4 && c.diamonds[0].x === 300 && c.diamonds[c.diamonds.length - 1].x === 302,
        () => c.diamonds.length + " diamonds (" + arcDrawn + " of the 1000 arc points)");
}

// 2. off the canvas: none drawn; on it again: drawn
{
  const off = [pt(-30, 100, true), pt(W + 30, 100, true), pt(500, -30, true), pt(500, Hh + 30, true)];
  const edge = [pt(-7, 100, true), pt(W + 7, 300, true)];      // a diamond's corner still on the canvas
  const c = draw({ lines: [], waypoints: [...off, ...edge] }, BOAT, 0, W, Hh);
  check("2. an arc point off the canvas is not drawn, and one whose diamond still reaches the canvas is",
        () => c.diamonds.length === 2 && c.diamonds[0].x === -7 && c.diamonds[1].x === W + 7,
        () => c.diamonds.map(d => d.x + "," + d.y).join(" ") || "none");
}

// 3. a pixel or more apart: every one drawn (the skip takes overdraw only)
{
  const arc = []; for (let i = 0; i < 50; i++) arc.push(pt(100 + 1.0 * i, 300, true));
  const c = draw({ lines: [], waypoints: arc }, BOAT, 0, W, Hh);
  check("3. arc points a pixel or more apart are every one drawn",
        () => c.diamonds.length === 50, () => c.diamonds.length + " of 50");
}

// 4. the color changes where she has reached: drawn either side of it, however close
{
  const arc = []; for (let i = 0; i < 10; i++) arc.push(pt(400 + 0.01 * i, 300, true));
  const c = draw({ lines: [], waypoints: arc }, BOAT, 5, W, Hh);
  const colors = c.diamonds.map(d => d.color);
  check("4. where the passed color gives way to the ahead color, both are drawn - the skip is within one color",
        () => colors.length === 2 && colors[0] !== colors[1], () => colors.join(" then "));
}

// 5. a diamond drawn between them: the arc point after it is drawn over it, as it always was
{
  const lines = [end(500, 300)];
  const m = { lines, waypoints: [pt(500.2, 300, true), pt(500, 300), pt(500.3, 300, true)] };
  const c = draw(m, BOAT, 0, W, Hh);
  check("5. an arc point right after a line end's diamond is drawn over it, even within a pixel of the arc point before",
        () => c.diamonds.length === 3, () => c.diamonds.length + " diamonds");
}

// 6. line ends and labeled waypoints are never skipped; only a waypoint off the survey's lines and turns is labeled
{
  const lines = [end(600, 300), end(600.3, 300)];
  const m = { lines, waypoints: [pt(600, 300), pt(600.3, 300), pt(600.5, 300), pt(600.6, 300)] };   // 2 ends, 2 placed
  const c = draw(m, BOAT, 0, W, Hh);
  check("6. line ends and placed waypoints are drawn however close together, and only the placed ones carry W#",
        () => c.diamonds.length === 4 && c.labels.join(",") === "W3,W4",
        () => c.diamonds.length + " diamonds, labels " + (c.labels.join(",") || "none"));
}

// 7. the teardrop banner names the spacing only when the spacing is the cause
{
  const m = H.match(/const tearWhy = canWiden[\s\S]*?`;/);
  const why = (canWiden, spacing) => new Function("canWiden", "sp", "needSpacing", "spdAtTxt", "spdKey",
    "\"use strict\"; " + m[0] + " return tearWhy;")(canWiden, { spacing }, 28.8, () => "7 kn", "turn");
  const narrow = m && why(true, 20), wide = m && why(false, 500);
  const used = /teardrops at the ASV's \$\{minTurnR\.toFixed\(1\)\} m minimum radius — \$\{tearWhy\}\./.test(H);
  check("7. a teardrop at 20 m spacing is blamed on the spacing; one at 500 m on its own line ends - never \"500.0 m "
        + "line spacing is below the 29 m\" - and the banner says it",
        () => m && used && /20\.0 m line spacing is below the 29 m/.test(narrow)
              && !/spacing is below/.test(wide) && /line ends are closer together across the line than the 29 m/.test(wide)
              && /500\.0 m line spacing is not the cause/.test(wide),
        () => !m ? "the tearWhy statement is not in the page" : "20 m: \"" + narrow + "\" / 500 m: \"" + wide + "\"");
}

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
