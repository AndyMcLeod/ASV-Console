// static/js/chartsource.js - WHOSE CHART THIS IS, where it is not a NOAA ENC (2026-12-14).
//
// The console reads NOAA's ENC wherever one covers the water, at any scale, and another country's chart only where none does
// (asv_console.py ENC_WORLD). Such a chart is other data than the operator is used to: another agency's, on other terms and
// another depth datum, its channel marks the other way round, and no picture of it on NOAA's tiles. So it is never left to be
// guessed at: the corner's credit, the SRC card, the NOGO row, the chart's own banner and the session record all say
// NOT A NOAA ENC and name the publisher - in the words below, held by one list in tests/chart_source.js.
//
// `world` is what the server answers with a chart (asv_console.py _world_info): one entry a country read in the box,
// {band, country, publisher, license, enc, issued: [days]} - [] where every chart is NOAA's or the Corps'. `enc` false: not an
// ENC at all but the depth data one is drawn from (Norway's, norway_depths.py), which its publisher does not approve for
// navigation and which leaves out things an ENC holds - and that is said with its name. Its days are when it was fetched.

/** The bands of other countries' charts. world_cells.py BANDS, the same: tests/world_cells.py holds the two together. */
export const WORLD_BANDS = new Set(["enc_nl", "enc_de", "enc_no"]);
export const isWorldBand = (band) => WORLD_BANDS.has(band);

/** What is taken off a depth charted below a level that is not a low water (the feature says `mean_level`), in meters: an
 *  allowance, not a measurement. world_cells.py MEAN_LEVEL_ALLOWANCE_M, the same (tests/world_cells.py). */
export const MEAN_LEVEL_ALLOWANCE_M = 0.5;

export const NOT_NOAA = "NOT A NOAA ENC";
const listed = (xs) => xs.length < 3 ? xs.join(" and ") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1];
const uniq = (xs) => [...new Set(xs)];

/** The countries whose charts these are, in words: "Netherlands", "Netherlands and Germany". */
export function worldCountries(world){ return listed((world || []).map(w => w.country)); }
/** When the chart sets read were issued: "2026-12-08", or "2026-06-03 to 2026-07-30" over several. "" when not known. */
export function worldIssued(w){
  const d = [...((w && w.issued) || [])].sort();
  return !d.length ? "" : d[0] === d[d.length - 1] ? d[0] : d[0] + " to " + d[d.length - 1];
}
export const isEnc = (w) => w.enc !== false;
/** One chart's publisher, terms and issue, in one line. */
export function worldWho(w){
  const day = worldIssued(w);
  return w.country + ": " + w.publisher + ", license " + w.license + (day ? (isEnc(w) ? ", issued " : ", as of ") + day : "");
}
/** What is said of depth data in an ENC's place. */
export const DEPTH_DATA = "depth data, not a chart";
export const DEPTH_DATA_SAY = "Its publisher does not approve it for navigation. It holds no bridges, overhead lines, cables, wrecks "
                            + "or channels: none of them is kept clear of here";
/** Is any feature of `feats` in the box a country's chart's, its own band or its depths `mean_level`? */
export function anyMeanLevel(feats){ return (feats || []).some(f => f && f.mean_level === true); }

/** The sentence a chart read ends with, and the NOGO row's. */
export function sourceSay(world){
  if(!world || !world.length) return "";
  const enc = world.filter(isEnc), data = world.filter(w => !isEnc(w));
  return NOT_NOAA + ": no NOAA chart covers this water. "
       + (enc.length ? "The chart in use is an Inland ENC - " + enc.map(worldWho).join("; ") + ". " : "")
       + (data.length ? "What is in use is " + DEPTH_DATA + " - " + data.map(worldWho).join("; ") + ". " + DEPTH_DATA_SAY + ". " : "")
       + "It is drawn from its own data, its soundings in meters; no US tide level is added to its depths.";
}
/** The credit in the chart's corner: [its lines], the first two bold. */
export function creditLines(world){
  return ["NOT A", "NOAA ENC", ...uniq((world || []).map(w => w.country)), ...((world || []).every(isEnc) ? [] : ["depth data", "only"])];
}
/** Why NOAA's chart picture is not compared with this chart (asv.html ensureChartInk). */
export function noPictureSay(world){
  return "not compared - NOAA's chart picture does not show the water of the " + worldCountries(world) + " chart";
}
/** What the SRC card's Datum and Correction rows say of a chart of these: [datum, its tip], [correction, its tip]. */
export function datumSay(mean){
  return mean
    ? {datum: "low water, and mean level in part",
       datumTip: "Part of this water is charted below a level the water stands about - a canal's normal level, a closed "
               + "estuary's, the land's datum - and not below a low water.",
       corr: "-" + MEAN_LEVEL_ALLOWANCE_M.toFixed(1) + " m where mean level, else none",
       corrTip: "No US tide station's level is added to these depths. " + MEAN_LEVEL_ALLOWANCE_M.toFixed(1) + " m is taken off each depth "
              + "charted below a mean level before it is judged: an allowance, not a measurement."}
    : {datum: "low water",
       datumTip: "These depths are charted below a low water - the lowest tide, or a river's low-water reference. The console "
               + "reads them as charted.",
       corr: "none: depths as charted",
       corrTip: "No US tide station's level is added to these depths, whatever station is near: it is not measured from the "
              + "same datum."};
}

// ── ITS DRAWING (chartlayers.js drawENC). NOAA's chart picture is blank over this water, so the layer that elsewhere lies over
// the picture is the chart itself here: the depths filled, the land solid, the soundings as numbers.
/** A depth area's fill, shoalest first: {to, fill} - the first whose `to` its SHALLOWEST depth is under. A chart's own
 *  custom: what dries is green, the shoalest water the deepest blue, deep water near white. */
export const DEPTH_INK = [{to: 0, fill: "#a3bd9d"}, {to: 2, fill: "#84b9e0"}, {to: 5, fill: "#a9cfea"}, {to: 10, fill: "#c9e1f0"},
                          {to: Infinity, fill: "#e6f1f6"}];
/** An area that gives no depth: its shallowest is 0 and it has no deepest, as most Dutch inland water is charted. */
export const DEPTH_UNKNOWN_INK = "#c3c9cc";
export const LAND_INK = "#d9c99a", DOCK_INK = "#b79a6a", SOUNDING_INK = "#27455f";
export function depthInk(props){
  const d1 = props && props.DRVAL1, d2 = props && props.DRVAL2;
  if(d1 == null && d2 == null) return DEPTH_UNKNOWN_INK;
  if(d2 == null && !(d1 > 0) && !(d1 < 0)) return DEPTH_UNKNOWN_INK;
  const d = d1 != null ? d1 : d2;
  return DEPTH_INK.find(k => d < k.to).fill;
}
/** One sounding is drawn in each box this many pixels across and down, the SHOALEST of those in it. */
export const SOUNDING_BOX_PX = [38, 20];
/** The soundings to draw of `pts` [{x, y, d}], (ox, oy) where the world's own pixel (0, 0) lies: the boxes are laid from
 *  there, so a sounding does not come and go as the view moves. */
export function thinSoundings(pts, ox, oy){
  const [bw, bh] = SOUNDING_BOX_PX, best = new Map();
  for(const p of pts){
    const k = Math.floor((p.x - ox) / bw) + "," + Math.floor((p.y - oy) / bh), was = best.get(k);
    if(!was || p.d < was.d) best.set(k, p);
  }
  return [...best.values()];
}

// ── ITS MARKS. The world's buoyage is in two regions (IALA): in the Americas a channel's PORT-hand marks are green, in Europe
// they are RED. The hand is the chart's (CATLAM) and the routing reads the hand alone; only the color changes.
export const PORT_HAND = {B: "#3fbf6b", A: "#e0483f"}, STBD_HAND = {B: "#e0483f", A: "#3fbf6b"};
/** A lateral mark's color: by its hand, in its region - or, on another country's chart with no hand given, by the color it
 *  is charted in (3 red, 4 green). Null for neither. */
export function markInk(f){
  const p = (f && f.props) || {}, cat = p.CATLAM, abroad = isWorldBand(f && f.band), r = abroad ? "A" : "B";
  if(cat == 1 || cat == 3) return PORT_HAND[r];
  if(cat == 2 || cat == 4) return STBD_HAND[r];
  const c = abroad ? String(p["COLOUR"] ?? "").split(",")[0] : "";
  return c === "3" ? "#e0483f" : c === "4" ? "#3fbf6b" : null;
}
