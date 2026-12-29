// WHOSE AIS DATA IS SHOWN: the credit lines a feed asks to be shown with its positions.
//
// Open Waters AIS asks that its credit be shown wherever its data is, with the text as given. The AIS service serves the lines
// with the feed's status (tests/ais_openwaters.py 9-9e, 16), the console keeps them with the session record
// (tests/target_record.py 15b), and this suite holds what the two pages do with them:
//   1-1c  which lines are shown: each once, in a steady order, not the network's own line twice, a bounded number of them
//   2-2c  how a line is cut into text and links: nothing dropped or reworded, and a link only of a plain https address
//   3-3c  the page writes them node by node - at the foot of the AIS card whole, in the chart's corner by name
//   4-4d  ... when: for the contacts of the answer in hand, in the corner only while the chart uses them, written on change
//   5     the feed is named on the card, and ranked first among the feeds
//   6-6b  the playback page shows the lines the record kept
//
// Run:  node tests/ais_credit.js
//
// PROVEN BY MUTATION (a sidecar copy of the tree, one change at a time, the baseline passing there first). 17 of 17:
//   the network's own line kept beside a line that begins with it .......... 1
//   any number of lines shown; a line's control characters shown ........... 1c
//   a link made of any address ............................................. 2b, 3c
//   the address dropped from the card's line ............................... 3
//   the address written out in the corner; its tip empty; never seated ..... 4
//   the corner shown while the chart uses no contact ....................... 4b
//   the foot written again on every call ................................... 4c
//   the credit not read from the poll, or kept after a failed poll or
//   after the layer is turned off .......................................... 4d
//   the feed not ranked first on the card .................................. 5
//   the playback page reading no credit, saying the network's own line
//   twice, or hiding the credit of a sensor whose record is an old one ..... 6
"use strict";
const fs = require("fs");
const path = require("path");

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

const read = (name) => fs.readFileSync(path.join(__dirname, "..", "static", name), "utf8").split("\r\n").join("\n");
const H = process.env.ASV_HTML ? fs.readFileSync(process.env.ASV_HTML, "utf8").split("\r\n").join("\n") : read("asv.html");
const P = read("playback.html");
const AC = require("../static/js/aiscredit.js");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok, note;
  try { ok = !!cond(); } catch (e) { ok = false; note = "THREW: " + e.message; }
  if (note === undefined) { try { note = detail ? detail() : ""; } catch (e) { note = "(detail threw: " + e.message + ")"; } }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (note ? "   [" + String(note).slice(0, 900) + "]" : ""));
  if (!ok) fails++;
}
function grab(src, name) {
  const start = src.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = src.indexOf("{", start), depth = 0;
  for (;;) { const c = src[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return src.slice(start, k + 1);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The three kinds of credit line the stream was recorded naming: its own receivers, a relayed pool, and an open government
// feed, whose line is terms in words with an abbreviation in brackets (its wording here is made up).
const OW = "Open Waters AIS (https://openwaters.io/ais/)";
const HUB = OW + ". AISHub (https://www.aishub.net)";
const NLOD = OW + ". Data delivered by an open government feed. Contains data under a national license for open government data "
           + "(NLOD) distributed by a coastal administration.";

console.log("Whose AIS data is shown:");

// ---- 1. which lines are shown ------------------------------------------------------------------------------------------
check("1. the lines shown are each feed's, each once and in a steady order - and the network's own line is not said twice "
      + "beside a line that begins with it, though alone it stands",
      () => same(AC.aisCreditLines({ openwaters: { state: "ok", credits: [OW] } }), [OW])
            && same(AC.aisCreditLines({ openwaters: { credits: [NLOD, OW, HUB, HUB] } }), [HUB, NLOD])
            && same(AC.aisCreditLines({ a: { credits: [HUB] }, b: { credits: ["Another feed, CC BY 4.0", OW] } }),
                    ["Another feed, CC BY 4.0", HUB])
            && same(AC.creditsShown([OW, OW]), [OW]),
      () => JSON.stringify(AC.aisCreditLines({ openwaters: { credits: [NLOD, OW, HUB, HUB] } })));
check("1b. a status that names none, or names them as anything but a list of text, shows none",
      () => [null, undefined, "text", 7, {}, { a: null }, { a: "x" }, { a: {} }, { a: { credits: "one line" } },
             { a: { credits: [5, null, "", "   ", {}, ["x"]] } }].every(s => same(AC.aisCreditLines(s), [])),
      () => JSON.stringify(AC.aisCreditLines({ a: { credits: [5, null, "", "   "] } })));
const many = Array.from({ length: 12 }, (_, i) => "Feed " + String(i).padStart(2, "0"));
const flat = AC.aisCreditLines({ a: { credits: ["Line one\r\nSecond\u0000\u0007\u2028line   here " + "y".repeat(400)] } });
check("1c. a line is a far end's text: it is shown as one line of printable characters no longer than 300, and no more "
      + "than eight of them at once",
      () => AC.aisCreditLines({ a: { credits: many } }).length === AC.AIS_CREDIT_MAX && AC.AIS_CREDIT_MAX === 8
            && flat.length === 1 && flat[0].length === AC.AIS_CREDIT_CHARS && AC.AIS_CREDIT_CHARS === 300
            && flat[0].startsWith("Line one Second line here yyy") && !/[\u0000-\u001f\u2028]/.test(flat[0])
            && AC.creditLine(42) === "" && AC.creditLine("  a  \n b ") === "a b",
      () => JSON.stringify(flat).slice(0, 120));

// ---- 2. how a line is cut ----------------------------------------------------------------------------------------------
const linksOf = (line) => AC.creditParts(line).filter(p => p.url).map(p => [p.text, p.url]);
check("2. a line is cut into text and each name with its address, and joined back it is the line again, character for "
      + "character: nothing is dropped or reworded",
      () => [OW, HUB, NLOD, "No address here.", "", "Trailing (https://example.org/a) text (and brackets)."]
              .every(line => AC.creditJoin(AC.creditParts(line)) === line)
            && same(linksOf(OW), [["Open Waters AIS", "https://openwaters.io/ais/"]])
            && same(linksOf(HUB), [["Open Waters AIS", "https://openwaters.io/ais/"], ["AISHub", "https://www.aishub.net"]])
            && same(AC.creditParts(HUB).map(p => p.text), ["Open Waters AIS", ". ", "AISHub"])
            && same(linksOf(NLOD), [["Open Waters AIS", "https://openwaters.io/ais/"]])
            && AC.creditParts(NLOD)[1].text.endsWith("(NLOD) distributed by a coastal administration."),
      () => JSON.stringify(AC.creditParts(HUB)));
const HOSTILE = ["Bad (javascript:alert(1))", "Plain (http://example.org/a)", "Tag (https://example.org/<script>)",
                 "Quote (https://example.org/\"onmouseover=\"x)", "Host (https://exa mple.org/a)",
                 "User (https://user:pw@example.org/a)", "Data (data:text/html,x)", "<img src=x onerror=alert(1)>",
                 "Good (https://example.org/ok) <b>bold</b> (https://example.org/\u202eevil)"];
check("2b. A LINK IS MADE ONLY OF A PLAIN HTTPS ADDRESS: a script address, plain http, an address with markup, a quote, a "
      + "space or a name and password in it are left as the text they are - and the line still joins back whole",
      () => HOSTILE.every(line => AC.creditJoin(AC.creditParts(line)) === AC.creditLine(line))
            && HOSTILE.slice(0, 8).every(line => linksOf(line).length === 0)
            && same(linksOf(HOSTILE[8]), [["Good", "https://example.org/ok"]])
            && HOSTILE.every(line => AC.creditParts(line).every(p => !p.url || /^https:\/\/[A-Za-z0-9.-]+(\/|$)/.test(p.url))),
      () => JSON.stringify(HOSTILE.map(linksOf)));
check("2c. as words, for a place that holds only text: the label and the lines; nothing where there are none",
      () => AC.aisCreditSay([HUB, NLOD]) === "AIS data: " + HUB + " · " + NLOD && AC.aisCreditSay([]) === ""
            && AC.aisCreditSay(null) === "" && AC.AIS_CREDIT_LABEL === "AIS data: ",
      () => AC.aisCreditSay([OW]));

// ---- 3. the page writes them node by node ------------------------------------------------------------------------------
// A stand-in for the few DOM calls the two functions make: an element keeps its children, and its text is theirs.
function makeNode(tag) {
  return {
    tag, children: [], style: {}, dataset: {}, own: "", title: "", offsetHeight: 0,
    get textContent() { return this.children.length ? this.children.map(c => c.textContent).join("") : this.own; },
    set textContent(v) { this.children = []; this.own = String(v); },
    get firstChild() { return this.children[0] || null; },
    appendChild(c) { this.children.push(c); return c; },
    insertBefore(c, ref) { const i = this.children.indexOf(ref); if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; },
  };
}
const fakeDocument = { createElement: (tag) => makeNode(tag), createTextNode: (text) => { const n = makeNode("#text"); n.own = String(text); return n; } };
const allNodes = (el) => [el].concat(...el.children.map(allNodes));
function pageWorld() {
  const env = { document: fakeDocument, creditParts: AC.creditParts, AIS_CREDIT_LABEL: AC.AIS_CREDIT_LABEL,
                AIS_CREDIT_FOOT_PX: +((H.match(/const AIS_CREDIT_FOOT_PX = (\d+);/) || [])[1]),
                aisCredits: [], wanted: true, fills: 0,
                els: { "#aisCreditLine": makeNode("div"), "#aisChartCredit": makeNode("div"), "#chartCredit": makeNode("div") } };
  env.$ = (sel) => env.els[sel] || null;
  env.aisWanted = () => env.wanted;
  env.els["#chartCredit"].offsetHeight = 30;
  const made = new Function("env", "with(env){ " + grab(H, "aisCreditFill") + "\n" + grab(H, "aisCreditPaint")
                                  + "\n return { aisCreditFill, aisCreditPaint }; }")(env);
  return Object.assign(env, made);
}
const W3 = pageWorld();
const card = makeNode("div"), corner = makeNode("div");
W3.aisCreditFill(card, [HUB, NLOD], true);
W3.aisCreditFill(corner, [HUB, NLOD], false);
const links3 = allNodes(card).filter(n => n.tag === "a");
check("3. at the foot of the AIS card each line is written out WHOLE, as the feed gave it - one row a line, the address "
      + "after its name - and each name is a link that opens apart from the page",
      () => same(card.children.map(row => row.textContent), [HUB, NLOD]) && links3.length === 3
            && links3.every(a => a.target === "_blank" && a.rel === "noopener noreferrer" && /^https:\/\//.test(a.href))
            && same(links3.map(a => [a.textContent, a.href]),
                    [["Open Waters AIS", "https://openwaters.io/ais/"], ["AISHub", "https://www.aishub.net"],
                     ["Open Waters AIS", "https://openwaters.io/ais/"]]),
      () => JSON.stringify(card.children.map(row => row.textContent)));
check("3b. in the chart's corner the address is the link and is not written out, and every other word of the line is "
      + "there: the names, and the terms a feed states in words",
      () => same(corner.children.map(row => row.textContent),
                 ["Open Waters AIS. AISHub", NLOD.replace(" (https://openwaters.io/ais/)", "")])
            && allNodes(corner).filter(n => n.tag === "a").length === 3,
      () => JSON.stringify(corner.children.map(row => row.textContent)));
const hostile3 = makeNode("div");
W3.aisCreditFill(hostile3, HOSTILE, true);
const body3 = grab(H, "aisCreditFill") + grab(H, "aisCreditPaint") + grab(P, "targetCreditText");
check("3c. A LINE IS NEVER READ AS MARKUP: it is written as text nodes and links made one by one - markup in a line stays "
      + "the characters it is, no link leads anywhere but a plain https address, and neither page writes a line as HTML",
      () => same(hostile3.children.map(row => row.textContent), HOSTILE.map(AC.creditLine))
            && same(allNodes(hostile3).filter(n => n.tag === "a").map(a => a.href), ["https://example.org/ok"])
            && allNodes(hostile3).every(n => ["div", "a", "#text"].includes(n.tag))
            && !/innerHTML|outerHTML|insertAdjacentHTML|setHtml|document\.write/.test(body3)
            && /\$\("#a_credit"\)\.textContent = targetCreditText\(c\.targets\);/.test(P),
      () => JSON.stringify(allNodes(hostile3).filter(n => n.tag === "a").map(a => a.href)));

// ---- 4. when ----------------------------------------------------------------------------------------------------------
const W4 = pageWorld();
const foot = W4.els["#aisCreditLine"], box = W4.els["#aisChartCredit"];
W4.aisCreditPaint();
const none4 = [foot.style.display, box.style.display, foot.textContent, box.textContent];
W4.aisCredits = [HUB];
W4.aisCreditPaint();
check("4. with no credit to show both places are hidden and empty; with one, the card's foot reads the label and the line "
      + "whole, and the corner 'AIS:' and its names, with the whole line in its tip - seated above the chart's own credit",
      () => same(none4, ["none", "none", "", ""]) && foot.style.display === "" && box.style.display === ""
            && foot.textContent === "AIS data: " + HUB && box.textContent === "AIS:Open Waters AIS. AISHub"
            && box.title === "AIS data:\n" + HUB && W4.AIS_CREDIT_FOOT_PX === 15 && box.style.bottom === "45px",
      () => JSON.stringify([none4, foot.textContent, box.textContent, box.title, box.style.bottom]));
W4.wanted = false;                                    // the layer off and the guard not asking: the chart uses no contact
W4.aisCreditPaint();
const off4 = [foot.style.display, foot.textContent, box.style.display, box.textContent, box.title];
W4.wanted = true;
W4.aisCreditPaint();
check("4b. THE CORNER SHOWS IT ONLY WHILE THE CHART USES THE CONTACTS - the layer on, or the guard holding them - and it "
      + "is back when it does again; the card's foot is the card's, and stands as it was",
      () => same(off4, ["", "AIS data: " + HUB, "none", "", ""]) && box.style.display === ""
            && box.textContent === "AIS:Open Waters AIS. AISHub",
      () => JSON.stringify(off4));
const before4 = [foot.children[0], box.children[0]];
W4.els["#chartCredit"].offsetHeight = 56;             // the chart's credit grew: another country's chart
W4.aisCreditPaint();
const kept4 = foot.children[0] === before4[0] && box.children[0] === before4[1];
W4.aisCredits = [HUB, NLOD];
W4.aisCreditPaint();
check("4c. nothing is written again while the lines are the same - only the corner is seated again, over a chart credit "
      + "that has grown - and a change of lines is written at once",
      () => kept4 && box.style.bottom === "71px" && foot.children[0] !== before4[0]
            && foot.textContent === "AIS data: " + HUB + NLOD && box.children.length === 3,
      () => JSON.stringify([kept4, box.style.bottom, foot.textContent.slice(0, 60)]));
const poll = grab(H, "pollAIS"), toggle = grab(H, "setAIS");
check("4d. the lines are those of THE ANSWER IN HAND: read from every poll's feeds beside its vessels, emptied by a poll "
      + "that failed, and emptied with the contacts when the layer is turned off and the guard holds none - each followed "
      + "by a repaint - and the card's furniture is built with its foot",
      () => /const srcs = \(d && d\.sources\) \|\| \{\};[\s\S]{0,200}aisCredits = aisCreditLines\(srcs\);/.test(poll)
            && /catch\(e\)\{ aisVessels=\[\];[\s\S]{0,200}aisCredits=\[\];/.test(poll)
            && /finally\{[^}]*renderAisTable\(\); aisCreditPaint\(\);/.test(poll)
            && /if\(!aisGuardWanted\(\)\)\{ aisVessels=\[\]; aisTorn=true; aisCredits=\[\]; \}/.test(toggle)
            && /aisCreditPaint\(\); \}$/.test(toggle)
            && /<div id="aisCreditLine" style="display:none;/.test(grab(H, "ensureAisSkeleton"))
            && /aisCreditPaint\(\);/.test(grab(H, "ensureAisSkeleton")),
      () => poll.slice(poll.indexOf("const srcs"), poll.indexOf("const srcs") + 260));

// ---- 5. the feed on the card ------------------------------------------------------------------------------------------
const cover = new Function("return " + (H.match(/const AIS_SRC_COVER = (\{[\s\S]*?\});/) || [])[1])();
const aisSrcCover = new Function("AIS_SRC_COVER", grab(H, "aisSrcCover") + "; return aisSrcCover;")(cover);
const pref = JSON.parse((poll.match(/const pref = (\[[^\]]*\]);/) || [])[1]);
check("4e. the links on the card's foot take the card's ink: the browser's own link blue cannot be read on the card",
      () => /#aisCreditLine a\{color:var\(--ink-dim\);\}/.test(H) && /\.attrib a\{color:var\(--ink-dim\);/.test(H),
      () => "the page styles #aisCreditLine a: " + /#aisCreditLine a\{[^}]*\}/.exec(H));

check("5. the feed is named on the card with what it is - volunteer receivers - and is the first of the feeds the card "
      + "names when several are live; the others are as they were",
      () => aisSrcCover("openwaters") === "volunteer receivers" && aisSrcCover("aisstream") === "global"
            && aisSrcCover("nmea-udp-10110") === "local receiver" && aisSrcCover("unknown") === null
            && same(pref, ["openwaters", "aisstream", "aishub", "opencpn", "nmea", "digitraffic"])
            && /<div class="attrib" id="aisChartCredit" style="display:none"><\/div>/.test(H)
            && (H.match(/id="aisChartCredit"/g) || []).length === 1
            && /#aisChartCredit\{overflow-wrap:anywhere;\}/.test(H),
      () => JSON.stringify([cover, pref]));

// ---- 6. the playback page ---------------------------------------------------------------------------------------------
const targetCreditText = new Function(grab(P, "targetCreditText") + "; return targetCreditText;")();
const sensor = (credits, more) => Object.assign({ sensor: "ais", contacts: [], stale: false,
                                                 health: { openwaters: { state: "ok", stalled: false, quiet_s: 1, n: 5, credits } } }, more);
check("6. THE PLAYBACK PAGE SHOWS THE CREDIT THE RECORD KEPT with the targets it replays: the lines of the record at that "
      + "time, each once, the network's own not twice - and of a sensor whose last record is an old one too, for its "
      + "contacts are still listed",
      () => targetCreditText([sensor([OW])]) === "AIS data: " + OW
            && targetCreditText([sensor([OW, HUB, NLOD])]) === "AIS data: " + HUB + " · " + NLOD
            && targetCreditText([sensor([HUB], { stale: true })]) === "AIS data: " + HUB
            && targetCreditText([sensor([HUB]), sensor([HUB, NLOD], { sensor: "other" })]) === "AIS data: " + HUB + " · " + NLOD,
      () => targetCreditText([sensor([OW, HUB, NLOD])]));
check("6b. a record that names none - an older session's, a feed that asks for none, no health at all - shows nothing, "
      + "and what is not a line of text is not shown; the card has the line's place under its sensors",
      () => [[], null, undefined, [sensor(undefined)], [sensor("text")], [sensor([5, null, ""])],
             [{ sensor: "ais", contacts: [], health: null }], [{ sensor: "ais", contacts: [], health: { a: null, b: "x" } }]]
              .every(t => targetCreditText(t) === "")
            && /<div class="vnote" id="a_sensors"><\/div>\s*<div class="vnote" id="a_credit"[^>]*><\/div>/.test(P),
      () => JSON.stringify(targetCreditText([sensor([5, null, ""])])));

console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)" : "\nall checks passed (" + ran + ")");
process.exit(fails ? 1 : 0);
