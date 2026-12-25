// Copyright © 2026 University of New Hampshire and contributors
// Portions of this file were generated with AI assistance and reviewed, tested and modified by the author.
//
// THE TILES CARD: what it lists and the one step it offers next.
//
// A large survey area cut into tiles (surveytiles.js) is run one tile to a sortie: each tile's plan is made, she is
// sent one tile, she comes home, she is refueled, and the next tile is sent. Those steps belong to the Area row,
// Punch Out, Add to plan, Route rules, the survey table and the command bar. This module reads where the tiles stand
// and says, in one sentence and one button, what comes next. It decides nothing about the vessel and sends nothing:
// the page's own Punch Out, Upload and Start do the work, behind their own checks and questions. The card is the one
// place the tiles are listed.
//
// Everything here is a pure function of what it is handed, so it is tested without a page (tests/tile_card.js).

/** The state of one tile, in the order a row is judged: the first that holds is its state. */
export const TILE_STATE = {
  DONE: "done",         // every line of its survey has been run
  FLYING: "flying",     // its survey is the plan aboard and she is under way
  ABOARD: "aboard",     // its survey is the plan aboard and she has not been started
  PART: "part",         // some of its lines have been run
  PLANNED: "planned",   // its survey is in the plan, none of it run
  FAILED: "failed",     // its plan could not be made by itself: the operator makes it by hand
  TODO: "todo",         // not in the plan yet
};

/** The step the card offers: each has a sentence and, where the operator has something to press, a button. */
export const TILE_STEP = {
  NONE: "none", TILE: "tile", PLANNING: "planning", PLAN: "plan", RTH: "rth", UPLOAD: "upload", START: "start",
  FLYING: "flying", BUSY: "busy", HAND: "hand", DONE: "done",
};

const underWay = (run) => run === "running" || run === "paused";   // on a tile: flying it, or paused on it
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);

/**
 * One tile's state. `t` is {sv: its survey in the plan or null, fail: why its plan could not be made or ""}, where a
 * survey is {id, done, of, any}: the lines run, the lines it has, and whether any part of one was run. `aboard` is the
 * id of the survey this page last uploaded by itself, while that upload is still the plan aboard, and `run` is the
 * console's run state.
 */
export function tileState(t, aboard, run){
  const s = t && t.sv;
  if(!s) return t && t.fail ? TILE_STATE.FAILED : TILE_STATE.TODO;
  if(s.of > 0 && s.done >= s.of) return TILE_STATE.DONE;
  if(aboard != null && aboard === s.id) return underWay(run) ? TILE_STATE.FLYING : TILE_STATE.ABOARD;
  return s.any ? TILE_STATE.PART : TILE_STATE.PLANNED;
}

/** A tile's state in the words its row shows. */
export function tileStateSay(state, t){
  const s = t && t.sv;
  switch(state){
    case TILE_STATE.DONE: return "✓ surveyed";
    case TILE_STATE.FLYING: return "under way" + (s && s.of ? " · " + s.done + "/" + s.of + " lines" : "");
    case TILE_STATE.ABOARD: return "aboard";
    case TILE_STATE.PART: return s.done + "/" + s.of + " lines";
    case TILE_STATE.PLANNED: return "planned";
    case TILE_STATE.FAILED: return "⚠ plan by hand";
    default: return "to plan";
  }
}

/**
 * The card's rows and its count of each state. `tiles` is the tiles in the order they are listed, each
 * {id, k: its number, name, share: its share of one sortie's fuel, sv, fail}.
 */
export function tileCardRows(tiles, aboard, run){
  const rows = (tiles || []).map(t => { const state = tileState(t, aboard, run); return {...t, state, say: tileStateSay(state, t)}; });
  const n = (st) => rows.filter(r => r.state === st).length;
  return {rows,
          count: {all: rows.length, done: n(TILE_STATE.DONE), todo: n(TILE_STATE.TODO), failed: n(TILE_STATE.FAILED),
                  planned: rows.length - n(TILE_STATE.DONE) - n(TILE_STATE.TODO) - n(TILE_STATE.FAILED)}};
}

/** The line at the head of the card: how many tiles, and how many stand in each state that has any. */
export function tileCardHead(count){
  if(!count || !count.all) return "No tiles";
  return [plural(count.all, "tile", "tiles"), count.done ? count.done + " surveyed" : "", count.planned ? count.planned + " planned" : "",
          count.todo ? count.todo + " to plan" : "", count.failed ? count.failed + " to plan by hand" : ""].filter(Boolean).join(" · ");
}

/**
 * The steps the card offers, the first of them the one to take now: [{kind, say, button, act, arg, off}]. A step with
 * no `button` only says where things stand. `off` is why its button cannot be pressed now, in words, or "".
 *
 * `o` is {rows: tileCardRows' rows, planning: {at, of} while the tiles' plans are being made else null,
 *         run: the console's run state, completion: End of plan's setting, aboard: as for tileState,
 *         uploadOff / startOff: why Upload / Start cannot be pressed now, or "",
 *         need: the sentence for an area on the Survey tab's card that is too large for one sortie, or ""}.
 *
 * The order of the tiles is the order they are flown in: the next tile is the first listed whose survey is in the plan
 * and not yet surveyed. Making the plans comes first while any tile has none, and the next tile can be sent meanwhile.
 * An area that needs tiling is the one step while there are no tiles, and the last step while there are.
 */
export function tileCardSteps(o){
  const rows = (o && o.rows) || [];
  const tile = o && o.need ? [{kind: TILE_STEP.TILE, button: "Tile the area", act: "tile", say: o.need}] : [];
  if(!rows.length) return tile.length ? tile
    : [{kind: TILE_STEP.NONE, say: "No survey area is cut into tiles. Tile, on the Survey tab's Area row, cuts an area too large for one tank."}];
  if(o.planning) return [{kind: TILE_STEP.PLANNING, button: "Stop planning", act: "stop",
                          say: "Making the plan of tile " + o.planning.at + " of " + o.planning.of + ": Punch Out against the chart, then Add to plan."}];
  const todo = rows.filter(r => r.state === TILE_STATE.TODO), failed = rows.filter(r => r.state === TILE_STATE.FAILED);
  const next = rows.find(r => r.sv && r.state !== TILE_STATE.DONE) || null;
  const running = o.run === "running";
  const plan = !todo.length ? [] : [{kind: TILE_STEP.PLAN, act: "plan",
    button: todo.length === rows.length ? "Plan all " + plural(todo.length, "tile", "tiles") : "Plan " + plural(todo.length, "tile", "tiles"),
    off: running ? "she is under way, and the Survey tab's card is not changed meanwhile" : "",
    say: todo.length === 1 ? "Make the plan of the tile not planned yet: it is punched out against the chart and added to the plan."
       : "Make the plan of each of the " + todo.length + " tiles not planned yet: each is punched out against the chart and added to the plan, in turn."}];
  if(!next){
    if(todo.length) return [...plan, ...tile];
    return [failed.length
      ? {kind: TILE_STEP.HAND, say: plural(failed.length, "tile has", "tiles have") + " no plan: click one, press Show, then Punch Out and Add to plan on the Survey tab. Its row says why."}
      : {kind: TILE_STEP.DONE, say: "Every tile is surveyed."}, ...tile];
  }
  const lines = next.sv.done + " of " + next.sv.of + " lines run";
  let fly;
  if(o.completion !== "rth")
    // (first, under way too: the setting is live, and she comes home from the tile she is on only with it)
    fly = {kind: TILE_STEP.RTH, button: "Set End of plan to RTH", act: "rth",
           say: "End of plan is " + String(o.completion || "none").toUpperCase() + ": she would not come home at the end of a tile. Set it to RTH first."};
  else if(running)
    fly = next.state === TILE_STATE.FLYING
      ? {kind: TILE_STEP.FLYING, say: "Tile " + next.k + " is under way, " + lines + ". She comes home when it ends."}
      : {kind: TILE_STEP.BUSY, say: "She is under way. The next, tile " + next.k + ", can be sent when she is at rest."};
  else if(o.run === "paused" && next.state === TILE_STATE.FLYING)
    fly = {kind: TILE_STEP.START, button: "Resume tile " + next.k, act: "start", off: o.startOff || "",
           say: "Tile " + next.k + " is paused, " + lines + ". Resume carries on with it."};
  else if(next.state === TILE_STATE.ABOARD)
    fly = {kind: TILE_STEP.START, button: "Start tile " + next.k, act: "start", off: o.startOff || "",
           say: "Tile " + next.k + " is aboard. Check the green path on the chart, then start her. She surveys it and comes home."};
  else {
    const begun = rows.some(r => r.state === TILE_STATE.DONE || r.state === TILE_STATE.PART);
    fly = {kind: TILE_STEP.UPLOAD, button: "Upload tile " + next.k, act: "upload", arg: next.sv.id, off: o.uploadOff || "",
           say: next.state === TILE_STATE.PART
             ? "Tile " + next.k + " is part surveyed, " + lines + ". Upload sends it whole again; Continue, beside Start, carries on from where she broke off."
             : (begun ? "Refuel her, then send tile " + next.k + "." : "Send tile " + next.k + " to her.") + " Upload routes her from where she lies to its first line."};
  }
  // WHAT TO DO NOW COMES FIRST: under way that is how she stands; at rest it is the plans still to make
  return [...(running ? [fly, ...plan] : [...plan, fly]), ...tile];
}

/** What making the tiles' plans came to, for the banner: `res` is [{k, ok, why}] in the order they were tried. */
export function tilePlanDoneSay(res, stopped){
  const ok = res.filter(r => r.ok), bad = res.filter(r => !r.ok);
  return (bad.length ? "⚠ " : "") + "TILES PLANNED: " + ok.length + " of " + res.length + " added to the plan"
    + (bad.length ? "; NOT PLANNED: " + bad.map(r => "tile " + r.k + " - " + r.why).join("; ")
                    + ". Click such a tile on the Tiles card, press Show, then Punch Out and Add to plan on the Survey tab" : "")
    + (stopped ? "; stopped before the rest" : "") + "."
    + (ok.length ? " The Tiles card sends them one at a time." : "");
}
