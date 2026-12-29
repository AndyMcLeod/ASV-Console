// static/js/aiscredit.js - WHOSE AIS DATA IS SHOWN: the credit lines a feed asks to be shown with its positions.
//
// A feed's status may carry `credits` (ais_service.py, OpenwatersSource): the credit line of each source whose positions the
// service holds, in the feed's own words. Open Waters AIS asks that the credit be shown wherever its data is, with the text as
// given (https://openwaters.io/terms/ and https://openwaters.io/ais/faq/license/): on a map in the map's attribution, in an
// app beside the AIS view. So the page shows the lines in the chart's corner and at the foot of the AIS card, and the playback
// page shows them with the recorded targets. This module is the part that needs no page: which lines are shown, and how one
// is cut into text and links. Nothing here rewords a line.
//
// THE LINES ARE A FAR END'S TEXT. They are shown as text, and a link is made only of an https address written with plain
// characters, so nothing in a line can become markup or the address of a script.

/** The most credit lines shown at once, and the longest one is shown at. asv_console.py keeps the same two with a record. */
export const AIS_CREDIT_MAX = 8;
export const AIS_CREDIT_CHARS = 300;
/** What stands before the lines where they are written out as words. */
export const AIS_CREDIT_LABEL = "AIS data: ";

/** One credit line as it is shown: a single line of printable characters of a bounded length, or "" for anything else. */
export function creditLine(text){
  if(typeof text !== "string") return "";
  return text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim().slice(0, AIS_CREDIT_CHARS);
}

/** The lines among `lines` that are shown: each once, in a steady order, and without a line that another one begins with.
 *  The network's own credit opens the credit of every feed it relays, so beside a relayed feed's line it would be said twice. */
export function creditsShown(lines){
  const distinct = [...new Set((Array.isArray(lines) ? lines : []).map(creditLine).filter(Boolean))].sort();
  return distinct.filter(line => !distinct.some(other => other !== line && other.startsWith(line))).slice(0, AIS_CREDIT_MAX);
}

/** The credit lines to show for the feeds of one answer. `sources` is the AIS service's own map, feed name to status, or a
 *  session record's `health`, which keeps the same `credits` list for each feed. */
export function aisCreditLines(sources){
  const all = [];
  for(const name of Object.keys(sources && typeof sources === "object" ? sources : {})){
    const feed = sources[name];
    if(feed && Array.isArray(feed.credits)) all.push(...feed.credits);
  }
  return creditsShown(all);
}

/** An address a credit may link to: https, a host name, and a path written with plain characters. */
const LINKABLE = /^https:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?(?:\/[A-Za-z0-9._~%+,;=:@\/?#&-]*)?$/;
/** A name and its address as a credit line writes them: "Open Waters AIS (https://openwaters.io/ais/)". */
const NAMED_ADDRESS = /([^.()]*[^.()\s]) \((https:\/\/[^\s()]+)\)/g;

/** One credit line cut into the parts it is shown as: plain text {text}, and each name with its address {text, url}.
 *  Joined back by creditJoin, the parts are the line again, character for character: nothing is dropped or reworded. */
export function creditParts(line){
  const parts = [];
  let from = 0, found;
  line = creditLine(line);
  NAMED_ADDRESS.lastIndex = 0;
  while((found = NAMED_ADDRESS.exec(line))){
    if(!LINKABLE.test(found[2])) continue;                // not an address to link to: it stays in the text around it
    const name = found[1].trimStart(), nameAt = found.index + found[1].length - name.length;
    if(nameAt > from) parts.push({text: line.slice(from, nameAt)});
    parts.push({text: name, url: found[2]});
    from = NAMED_ADDRESS.lastIndex;
  }
  if(from < line.length) parts.push({text: line.slice(from)});
  return parts;
}
/** The line a list of parts was cut from: a named address is written as its name, a space and the address in brackets. */
export function creditJoin(parts){ return parts.map(p => p.url ? p.text + " (" + p.url + ")" : p.text).join(""); }

/** The credit as one line of words, for a place that holds only text. "" when there is none to show. */
export function aisCreditSay(lines){ return lines && lines.length ? AIS_CREDIT_LABEL + lines.join(" · ") : ""; }
