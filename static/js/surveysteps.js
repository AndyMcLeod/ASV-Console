// Copyright © 2026 University of New Hampshire and contributors
// Portions of this file were generated with AI assistance and reviewed, tested and modified by the author.
//
// THE SURVEY CARD'S STEPS: where a survey stands in its six steps, and the one step to take next.
//
// A survey is planned in an order: its area, its lines, its limits, Punch Out, Add to plan, then Upload and Start (or
// Tile, for an area too large for one tank). The controls for those steps are the Survey card's sections, in that
// order. This module reads where things stand and says which steps are done, which one is next, and what to press, in
// one sentence and one button. It decides nothing about the vessel and sends nothing: the page's own Draw, Punch Out,
// Add to plan, Upload and Start do the work, behind their own checks and questions.
//
// Everything here is a pure function of what it is handed, so it is tested without a page (tests/survey_steps.js).

/** The six steps, in the order they are worked. */
export const SURVEY_STEPS = ["area", "lines", "limits", "punch", "add", "send"];

/** How a step stands. One step at most is not "done" or "todo": the step to take now. */
export const STEP_STATE = {
  DONE: "done",         // nothing more to do on it
  NOW: "now",           // the step to take next
  BUSY: "busy",         // the page or the vessel is at work on it: nothing to press
  BLOCKED: "blocked",   // it cannot be taken as things stand, and the sentence says why
  TODO: "todo",         // a later step
};

const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
const stop = (s) => String(s || "").replace(/[.\s]+$/, "");

/**
 * What the card holds: "pattern" while lines are drawn on it (both corners down), "plan" while it holds none and the
 * plan has a survey, "empty" otherwise. A drawing in progress is never "plan": the operator is making a new survey.
 */
export function cardHolds(o){
  const p = (o && o.pat) || {};
  if(p.a && p.b) return "pattern";
  if(p.a || (o && o.drawing)) return "empty";
  return o && o.surveys > 0 ? "plan" : "empty";
}

/**
 * The step to take now: {step, state, say, button, act, off}. A step with no `button` only says where things stand.
 * `act` names what the button does - "draw", "seed", "punch", "add", "tile", "tiles", "upload" or "start" - and `off`
 * is why it cannot be pressed now, in words, or "".
 *
 * `o` is {kind: "pattern" | "bounded",
 *         area: {closed}: the survey area, on Bounded,
 *         pat: {a, b}: the corners of the lines on the card that are down,
 *         drawing: "" | "survey" | "bound": what the chart is drawing for this card now,
 *         lines: how many lines the drawing has, or null,
 *         punchBusy: Punch Out is at work, punched: its runs stand, runs: how many,
 *         note: why a punch's chart could not be read, while the drawing lies where it was asked for, or "",
 *         refused: why Add to plan is refused, in a few words, or "",
 *         editing: the label of the survey the card is an edit of ("S2"), or "",
 *         need: the sentence for an area too large for one sortie, or "",
 *         surveys: how many surveys the plan has, left: how many of them are not wholly run,
 *         done, of: the lines run and the lines there are, over the plan,
 *         tiles: how many tiles the area list holds,
 *         run: "idle" | "running" (under way on the survey) | "paused" | "busy" (under way on something else),
 *         aboard: the survey plan is uploaded and she has not been started on it,
 *         inCharge: this page is the one that commands her (surveySpeedSay),
 *         uploadOff / startOff: why Upload / Start cannot be pressed now, or ""}.
 */
export function surveyStepNow(o){
  o = o || {};
  const pat = o.pat || {}, bounded = o.kind === "bounded", holds = cardHolds(o);
  const S = STEP_STATE;
  if(o.punchBusy)
    return {step: "punch", state: S.BUSY, say: "Punch Out is trimming the lines against the chart and building the turns."};
  if(holds === "pattern"){
    // AN AREA TOO LARGE FOR ONE TANK comes before Punch Out: a punch of it makes a plan she cannot fly on one sortie
    if(o.need) return {step: "send", state: S.NOW, say: o.need, button: "Tile the area", act: "tile"};
    if(o.note) return {step: "punch", state: S.BLOCKED, say: stop(o.note) + ".", button: "Punch Out again", act: "punch"};
    if(!o.punched && o.refused)
      return {step: "punch", state: S.BLOCKED, button: "Punch Out", act: "punch",
              say: "Add to plan is refused: " + stop(o.refused) + ". Punch Out again."};
    if(!o.punched)
      return {step: "punch", state: S.NOW, button: "Punch Out", act: "punch",
              say: (o.lines > 0 ? plural(o.lines, "line is", "lines are") + " drawn. " : "The lines are drawn. ")
                 + "Punch Out trims them out of land, structures and water outside the depth limits, and builds the turns."};
    if(o.refused)
      return {step: "add", state: S.BLOCKED,
              say: "Add to plan is refused: " + stop(o.refused) + ". The note under the button says what fixes it."};
    return {step: "add", state: S.NOW, button: o.editing ? "Update " + o.editing : "Add to plan", act: "add",
            say: "Punch Out is done" + (o.runs > 0 ? ": " + plural(o.runs, "run", "runs") : "") + ". "
               + (o.editing ? "Update " + o.editing + " replaces that survey with this pattern." : "Add to plan puts the survey in the plan.")};
  }
  // A DRAWING IN PROGRESS: say the click it waits for
  if(o.drawing === "bound")
    return {step: "area", state: S.BUSY,
            say: "Drawing the area: click each corner on the chart, and the first corner again to close it. Esc stops."};
  if(pat.a)
    return {step: "lines", state: S.BUSY, say: "Click the opposite corner of the lines (B)."};
  if(o.drawing === "survey")
    return {step: "lines", state: S.BUSY, say: "Click the start corner of the lines (A). Esc stops."};
  if(holds === "plan"){
    const lines = o.of > 0 ? (o.done || 0) + " of " + o.of + " lines run" : "";
    if(o.tiles > 0)
      return {step: "send", state: S.NOW, button: "Open the Tiles card", act: "tiles",
              say: "The area is cut into " + plural(o.tiles, "tile", "tiles") + ". The Tiles card lists them and gives the next step."};
    if(o.run === "running")
      return {step: "send", state: S.BUSY, say: "She is under way on the survey" + (lines ? ", " + lines : "") + "."};
    if(o.run === "paused")
      return {step: "send", state: S.NOW, button: "Resume", act: "start", off: o.startOff || "",
              say: "The survey is paused" + (lines ? ", " + lines : "") + ". Resume carries on with it."};
    if(o.run === "busy")
      return {step: "send", state: S.BLOCKED, say: "She is under way. The plan can be uploaded when she is at rest."};
    if(!(o.left > 0))
      return {step: "send", state: S.DONE, say: "Every survey in the plan is run. Draw a new pattern to add another."};
    if(o.aboard)
      return {step: "send", state: S.NOW, button: "Start", act: "start", off: o.startOff || "",
              say: "The plan is aboard. Check the green path on the chart, then start her."};
    return {step: "send", state: S.NOW, button: "Upload", act: "upload", off: o.uploadOff || "",
            say: plural(o.surveys, "survey is", "surveys are") + " in the plan"
               + (o.left < o.surveys ? ", " + o.left + " still to run" : "")
               + ". Upload sends the plan to her and routes her from where she lies to its first line."};
  }
  // NOTHING ON THE CARD AND NOTHING IN THE PLAN: the first step
  if(bounded && !(o.area && o.area.closed))
    return {step: "area", state: S.NOW, button: "Draw the area", act: "draw",
            say: "Draw the survey area on the chart, or Import one from a file on the Area row."};
  if(bounded)
    return {step: "lines", state: S.NOW, button: "Lay the lines", act: "seed",
            say: "The area is closed and has no lines on it. Lay the lines fills it at the spacing and direction set."};
  return {step: "lines", state: S.NOW, button: "Draw the lines", act: "draw",
          say: "Click the start corner on the chart, the opposite corner, then a third point: its distance sets the line spacing and its bearing the direction."};
}

/**
 * What a change of Survey kn on the card does while she is under way on the survey, or "" when there is nothing to
 * say. The survey speed is the whole plan's and it is live: set for the survey being planned here, it is ordered on
 * the lines she is running as well. Said only in the tab in charge (`o.inCharge`), the one whose orders she takes.
 */
export function surveySpeedSay(o){
  return o && o.run === "running" && o.inCharge
    ? "She is under way: a change here also changes her speed on the lines she is running." : "";
}

/** The label of the last step: what the survey on the card is sent by. */
function sendLabel(o, now){
  if(now.act === "tile" || now.act === "tiles") return "Tile";
  if(now.act === "start") return "Start";
  if(now.step === "send" && now.state === STEP_STATE.BUSY) return "Under way";
  return "Upload";
}

/**
 * The strip: {steps: [{key, n, label, state}] for the six steps in order, now: surveyStepNow's step,
 * speedNote: surveySpeedSay's line for the Limits section, given with the strip because it turns on the same things}. A step before
 * the one to take is done only where its own work stands: an area too large for one tank sends the operator to Tile
 * with Punch Out and Add to plan not done, and they read "todo".
 */
export function surveySteps(o){
  o = o || {};
  const now = surveyStepNow(o), holds = cardHolds(o), bounded = o.kind === "bounded";
  const inPlan = holds === "plan", drawn = holds === "pattern";
  const done = {
    area: inPlan || drawn || !bounded || !!(o.area && o.area.closed),
    lines: inPlan || drawn,
    limits: inPlan || drawn,
    punch: inPlan || (drawn && !!o.punched && !o.punchBusy),
    add: inPlan,
    send: false,
  };
  const label = {area: "Area", lines: "Lines", limits: "Limits", punch: "Punch Out",
                 add: o.editing && drawn ? "Update " + o.editing : "Add to plan", send: sendLabel(o, now)};
  const steps = SURVEY_STEPS.map((key, i) => ({key, n: i + 1, label: label[key],
    state: key === now.step ? now.state : done[key] ? STEP_STATE.DONE : STEP_STATE.TODO}));
  return {steps, now, speedNote: surveySpeedSay(o)};
}
