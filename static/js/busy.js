// Copyright © 2026 University of New Hampshire and contributors
// Portions of this file were generated with AI assistance and reviewed, tested and modified by the author.
//
// THE BUSY WHEEL: whether the console has work in hand, and the few words that say what it is.
//
// A press on the console can start work that takes seconds or minutes: a chart read, a route search, Punch Out, an
// upload, a passage plan. The wheel is one small sign, always in the same place, that turns for as long as any of that
// work is in hand, so that a quiet screen is never mistaken for a console that has stopped.
//
// The page keeps a flag for each kind of work it does. This module is handed those flags and answers three questions:
// which work is in hand, what to call it, and whether the wheel is up. It starts nothing and it sends nothing.
//
// The wheel is not seen for work shorter than BUSY.SHOW_MS. That delay belongs to the page's stylesheet, where the
// browser runs it without the page's own thread, so that the wheel still comes up, and still turns, while that thread
// is held by the very work it stands for. The number is here so that the page's clock and the stylesheet agree.
//
// Everything here is a pure function of what it is handed, so it is tested without a page (tests/busy_wheel.js).

/** The wheel's own numbers. */
export const BUSY = {
  SHOW_MS: 400,        // work shorter than this never shows the wheel (the stylesheet's delay is the same number)
  HOLD_MS: 600,        // a wheel that was seen stays up this long after its work ends: work that follows does not blink it
  COUNT_FROM_S: 3,     // the seconds are written from here on
  PRESS_MAX_MS: 2000,  // a press that started nothing is over by now, whether or not its release was seen
  ARM_MAX_MS: 60000,   // the controls window: how long it goes on without a word from the chart window
  LIVE_MS: 3000,       // the controls window: a chart window heard this lately is there to carry a press out
  ASK_MS: 300,         // the controls window: how often it asks the chart window while its wheel is up
  IDLE_ASK_MS: 1000,   // ... and how often while it is down
  LABEL_MAX: 28,       // a pressed control is named only where its own words are no longer than this
};

/**
 * Every kind of work the wheel knows, with the words for it. The order is the order of preference where several are in
 * hand at once: what the operator asked for comes first, and the steps the console takes to do it come after, so that
 * an Upload reads "uploading the plan" throughout and not as each chart read and route search inside it.
 */
export const BUSY_JOBS = [
  ["tileplan",  "planning the tiles"],
  ["tiles",     "cutting the tiles"],
  ["upload",    "uploading the plan"],
  ["start",     "starting the run"],
  ["run",       "preparing the run"],
  ["goto",      "planning the Go-To"],
  ["rth",       "planning the way home"],
  ["transit",   "planning the transit"],
  ["sethome",   "setting Home"],
  ["spawn",     "placing the vessel"],
  ["vessel",    "changing the vessel"],
  ["reset",     "resetting"],
  ["port",      "moving the base"],
  ["passage",   "planning the passage"],
  ["sail",      "sending the passage"],
  ["weather",   "reading the weather along the passage"],
  ["corridor",  "reading the chart along the passage"],
  ["punch",     "punching out the lines"],
  ["direction", "finding the shortest line direction"],
  ["spacing",   "reading the depths for the line spacing"],
  ["tide",      "reading the tide for the survey window"],
  ["route",     "planning the route"],
  ["ink",       "reading the chart image"],
  ["chart",     "reading the chart"],
  ["cmd",       "waiting for the console's answer"],
];

/** The words for one kind of work, or "" for a name the wheel does not know. */
export function busyWords(key){
  const job = BUSY_JOBS.find((j) => j[0] === key);
  return job ? job[1] : "";
}

/**
 * The work in hand, as its names in the order of BUSY_JOBS. `flags` is {name: true while that work is in hand}; a name
 * the wheel does not know is left out, so a chart window and a controls window of two builds never show a blank.
 */
export function busyJobs(flags){
  const f = flags || {};
  return BUSY_JOBS.filter((j) => !!f[j[0]]).map((j) => j[0]);
}

/**
 * What a pressed control is called on the wheel: its own words on one line, without the symbol some controls lead or
 * end with, or "" where it has none worth showing (a symbol alone, or more words than a label holds). A press with no
 * name still turns the wheel.
 */
export function busyLabel(text){
  const words = String(text == null ? "" : text).replace(/\s+/g, " ")
    .replace(/^[^A-Za-z0-9]+/, "").replace(/[^A-Za-z0-9)%]+$/, "");
  if(words.length > BUSY.LABEL_MAX) return "";
  return (words.match(/[A-Za-z]/g) || []).length >= 2 ? words : "";
}

/**
 * Whether a press in the chart window is still being carried out: {label, at} as it was, or null once it is over. A
 * press ends at its release, which the page sees for itself; this is the limit for one whose release never came (the
 * button let go outside the window). It is judged only when the page's thread is free, so it never cuts a press short
 * while that press's own work holds the thread.
 */
export function busyPressKeep(press, now){
  if(!press) return null;
  return now - press.at <= BUSY.PRESS_MAX_MS ? press : null;
}

/**
 * A press in the controls window, as it begins: {label, at, sent, live}. The controls window carries nothing out
 * itself: the press is handed to the chart window, and `sent` is the number of the question put to the chart window
 * after it (0 until the press is released). `live` is whether a chart window is there to carry it out, which is
 * known from when it was last heard (`heardAt`).
 */
export function busyArmNew(label, heardAt, now){
  return {label, at: now, sent: 0, live: now - heardAt <= BUSY.LIVE_MS};
}

/**
 * Whether a press in the controls window still stands: the press as it was, or null.
 *
 * Until its release it stands as a press in the chart window does. After it, it stands until the chart window answers
 * the question numbered `sent` (the page drops it then), and only with a chart window there: a controls window with
 * no chart window behind it shows no wheel for work nobody is doing. With a chart window that then falls silent it
 * goes on to BUSY.ARM_MAX_MS, because a chart window whose thread is held by the work cannot answer.
 */
export function busyArmKeep(arm, now){
  if(!arm) return null;
  if(!arm.sent) return now - arm.at <= BUSY.PRESS_MAX_MS ? arm : null;
  return arm.live && now - arm.at <= BUSY.ARM_MAX_MS ? arm : null;
}

/**
 * The chart window's last word, as the controls window reads it: the work it named, or none once that word is older
 * than BUSY.ARM_MAX_MS. `word` is {jobs, at}. A chart window that has closed says nothing more, and its last word
 * must not turn the wheel for good.
 */
export function busyHeard(word, now){
  if(!word || !Array.isArray(word.jobs)) return [];
  return now - word.at <= BUSY.ARM_MAX_MS ? busyJobs(Object.fromEntries(word.jobs.map((k) => [k, true]))) : [];
}

/**
 * The wheel, one step on. `was` is the answer of the step before ({on: false} at first), and the answer is
 * {on, since, idleAt, what, named}:
 *   on      the wheel is up;
 *   since   when it came up, for the seconds;
 *   idleAt  when its work ended, while it is held up after it, or null;
 *   what    the words for the work, kept through the hold;
 *   named   work with a name of its own has been in hand since the wheel came up.
 *
 * `now` is {jobs: the work in hand (busyJobs), press: the label of a press being carried out ("" for one with no name)
 * or null, asking: a question to the operator is on the screen}.
 *
 * While a question is up the console is waiting for the operator, not working, and the wheel is down whatever is in
 * hand behind it. A wheel that was up for less than BUSY.SHOW_MS was never seen, and goes down the moment its work
 * ends; one that was seen is held for BUSY.HOLD_MS, and work that begins inside the hold carries on the same count.
 * The hold is for work that follows work. A press that no named work followed is over at its release, however long
 * the button was held down: nothing came of it that more could follow.
 */
export function busyStep(was, now, atMs){
  const before = was || {on: false};
  const off = {on: false, since: null, idleAt: null, what: "", named: false};
  const jobs = (now && now.jobs) || [], press = now && now.press != null ? String(now.press) : null;
  if(now && now.asking) return off;
  if(jobs.length || press != null){
    const what = jobs.length ? busyWords(jobs[0]) : press;
    return {on: true, since: before.on ? before.since : atMs, idleAt: null, what,
            named: jobs.length > 0 || !!(before.on && before.named)};
  }
  if(!before.on || !before.named) return off;                          // a press alone: nothing to hold
  const idleAt = before.idleAt != null ? before.idleAt : atMs;
  if(idleAt - before.since < BUSY.SHOW_MS) return off;                 // never seen: nothing to hold
  if(atMs - idleAt >= BUSY.HOLD_MS) return off;
  return {on: true, since: before.since, idleAt, what: before.what, named: true};
}

/**
 * What the wheel says: {words, seconds}. The words are "Working", with what the work is where it has a name. The
 * seconds are a count of their own, written from BUSY.COUNT_FROM_S, so that work which has run long reads as running
 * and not as stuck; "" before that, and for a wheel that is down.
 */
export function busySay(step, atMs){
  if(!step || !step.on) return {words: "", seconds: ""};
  const elapsedS = Math.floor(Math.max(0, atMs - step.since) / 1000);
  return {words: "Working" + (step.what ? ": " + step.what : ""),
          seconds: elapsedS >= BUSY.COUNT_FROM_S ? elapsedS + " s" : ""};
}
