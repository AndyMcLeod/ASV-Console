// Copyright © 2026 University of New Hampshire and contributors
// Portions of this file were generated with AI assistance and reviewed, tested and modified by the author.
//
// THE WAY OUT TO A PLAN THAT STARTS FAR FROM HER: which way she is sent there, and the words that say it.
//
// An Upload routes the approach from where she lies to the plan's first waypoint on one read of the chart. That read
// has a reach (asv.html RTH_MAX_M), and a plan that started past it was refused. A Go-To past the same reach is planned
// as a passage, and so is a Return-to-Home, so the way out is now chosen by the same rule:
//
//   within the reach          the routed approach, as before (the planner a Go-To flies, at the Transit speed);
//   past it, on a hull that   a PASSAGE to the plan's first waypoint: read along its way, planned coarse with its two
//   can plan a passage        ends in detail, and sailed a section at a time. Upload plans it and sends nothing; Start
//                             sails it; when she arrives the console uploads the plan and starts it;
//   past it, on any other     refused in words, with the reason no passage can be planned.
//
// The way home needs no rule of its own here: End of plan RTH, the RTH button and the low-fuel monitor already go home
// along a passage where home is past the reach.
//
// Every function here is PURE: the page hands in distances, the passage's fuel and labels already formatted, and acts
// on what comes back (asv.html uploadByPassage, outboundStart, outboundArrive). Tested without a page by
// tests/far_survey.js.

/** The limits of the hand-over at the arrival. */
export const OUTBOUND = {
  MODEL_WAIT_S: 120,    // the arrival waits this long for the chart model before it uploads
  TRIES: 2,             // the hand-over is tried this many times (a page reloaded part way through tries once more)
};

/** The three ways out. */
export const OUTBOUND_MODE = { APPROACH: "approach", PASSAGE: "passage", REFUSED: "refused" };

/** The record's states (a passage's `then`): waiting for the arrival, being sent, started, not started, given up. */
export const OUTBOUND_STATE = { WAIT: "wait", SENDING: "sending", DONE: "done", FAILED: "failed", LEFT: "left" };

/** The title of the question Start asks before it sails the way out. */
export const OUTBOUND_TITLE = "Start: sail to the survey as a passage";

/**
 * Which way out for a plan whose first waypoint is `distM` from her. `reachM` is the reach of a routed approach and
 * `passageWhy` is why this vessel cannot plan a passage, or null when it can. A distance that is not a number is the
 * routed approach: nothing is refused, or sailed, on a distance nobody measured.
 */
export function outboundMode(distM, reachM, passageWhy) {
  if (!(distM > reachM)) return OUTBOUND_MODE.APPROACH;
  return passageWhy ? OUTBOUND_MODE.REFUSED : OUTBOUND_MODE.PASSAGE;
}

/**
 * The fuel of the whole errand, from the passage's own fuel leg `x` ({used, arrive}: fuel.js passageFuel) and the
 * vessel's fuel `model` ({floor, reserve}). The way home is charged as the way out was, and she is to come home with
 * the reserve, so what is left for the survey is the arrival less the way home and the reserve level.
 * {arrive, home, left, short}, or null when the passage's fuel is not known. `short`: nothing is left for the survey.
 */
export function outboundFuel(model, x) {
  if (!model || !x || !Number.isFinite(x.arrive) || !Number.isFinite(x.used)
      || !Number.isFinite(model.floor) || !Number.isFinite(model.reserve)) return null;
  const left = x.arrive - x.used - (model.floor + model.reserve);
  return { arrive: x.arrive, home: x.used, left, short: !(left > 0) };
}

/** Does this record still wait for its hand-over: the arrival not reached yet, or reached and not yet answered? */
export function outboundPending(then) {
  return !!(then && (then.state === OUTBOUND_STATE.WAIT || then.state === OUTBOUND_STATE.SENDING));
}

/**
 * What the hand-over does on this frame, she holding at the passage's arrival. `o`: {then, busy, run, holding, seq:
 * the frame's motion number, tries: OUTBOUND.TRIES}. "send": upload the plan and start it. "left": another motion
 * was commanded, or her run ended, so the plan is no longer sent. "failed": it was tried as often as it is tried.
 * null: nothing to do now.
 */
export function outboundStep(o) {
  const t = o && o.then;
  if (!outboundPending(t) || o.busy) return null;
  if (o.run !== "running") return "left";
  if (t.seq != null && o.seq != null && t.seq !== o.seq) return "left";
  if (!o.holding) return null;
  return (t.tries || 0) >= o.tries ? "failed" : "send";
}

const sections = (n) => n + " section" + (n === 1 ? "" : "s");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** The fuel sentence of the staged plan and of Start's question. `f` is outboundFuel's answer with each figure already
 *  formatted ({arrive, home, left} text, `short`), or null when her level is not known. */
export function outboundFuelSay(f) {
  if (!f) return "";
  return f.short
    ? "⚠ She arrives with " + f.arrive + " and the way home from there takes about " + f.home + ": NOTHING is left for "
      + "the survey, and the low-fuel monitor would turn her home on arrival. Refuel her, or set HOME nearer the survey. "
    : "She arrives with " + f.arrive + "; the way home from there takes about " + f.home + ", which leaves about "
      + f.left + " for the survey. ";
}

/**
 * Upload's banner once the way out is planned. `o`: {what: the plan's label ("the plan", or a survey's), dist: her
 * distance to its start, reach, length: the passage's length, n: its sections, dur: its time under way, fuel}.
 */
export function outboundStagedSay(o) {
  return "UPLOAD: " + o.what + " starts " + o.dist + " from her, past the " + o.reach + " an Upload routes its approach "
    + "over, so the way there is planned as a PASSAGE: " + o.length + " in " + sections(o.n) + ", about " + o.dur
    + " under way. " + outboundFuelSay(o.fuel) + "NOTHING IS SENT YET. Start sails the passage, and the console uploads "
    + o.what + " and starts it when she arrives.";
}

/** Start's question before the way out is sailed. `o` as for outboundStagedSay. */
export function outboundAskSay(o) {
  return "Sail " + o.length + " to the start of " + o.what + " as a passage, in " + sections(o.n) + ", about " + o.dur
    + " under way? " + outboundFuelSay(o.fuel) + "When she arrives the console uploads " + o.what + " and starts it "
    + "with no further question, and End of plan answers where that plan ends. Check the passage drawn on the chart. "
    + "Stop, Pause and Hold work throughout.";
}

/** Upload's refusal where the way out cannot be sailed: `why` is the passage's own reason. */
export function outboundNotStagedSay(what, why) {
  return "⚠ UPLOAD NOT STAGED: the passage to the start of " + what + " cannot be sailed: " + why + ". Nothing was "
    + "sent. The passage planned for it is on the Passage tab.";
}

/** Added to Upload's refusal of a far plan on a vessel that cannot plan a passage. */
export function outboundRefusedSay(why) {
  return " The way there cannot be planned as a passage: " + why + ".";
}

/** Start's refusal where the staged way out can no longer be sailed. */
export function outboundStartRefusedSay(what, why) {
  return "⚠ START REFUSED: the passage to the start of " + what + " cannot be sailed now: " + why + ". Nothing was "
    + "sent. Upload again to plan it from where she is.";
}

/** Added to the banner of a passage under way that a plan waits behind. */
export function outboundUnderWaySay(what) {
  return " When she arrives, the console uploads " + what + " and starts it.";
}

/** The banner at the arrival. */
export function outboundArrivedSay(what, n) {
  return "PASSAGE ARRIVED at the start of " + what + ": all " + sections(n) + " sailed. The console uploads " + what
    + " and starts it now.";
}

/** The note once the plan is started at the arrival. */
export function outboundStartedSay(what) {
  return cap(what) + " was uploaded and started at the passage's arrival.";
}

/** The note where the hand-over did not start the plan. `rth`: End of plan is RTH, so she is sent home from there. */
export function outboundFailedSay(what, why, rth) {
  return "⚠ " + what.toUpperCase() + " WAS NOT STARTED at the passage's arrival: " + why + ". "
    + (rth ? "End of plan RTH sends her home from here. " : "She holds here. ")
    + "Upload and Start send it by hand.";
}

/** The note where the hand-over was given up for another command. */
export function outboundLeftSay(what, why) {
  return cap(what) + " is no longer uploaded and started at the passage's arrival: " + why + ". Upload and Start send it "
    + "by hand.";
}

/** The passage's line on the Passage tab, added to it while a plan waits behind it or once it was handed over. */
export function outboundLineSay(then) {
  if (!then || !then.what) return "";
  return then.state === OUTBOUND_STATE.DONE ? " · " + then.what + " started at the arrival"
       : then.state === OUTBOUND_STATE.FAILED ? " · " + then.what + " NOT started at the arrival"
       : then.state === OUTBOUND_STATE.LEFT ? " · " + then.what + " no longer sent at the arrival"
       : " · then " + then.what + ", uploaded and started at the arrival";
}
