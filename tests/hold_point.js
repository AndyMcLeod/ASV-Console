// tests/hold_point.js - WHERE a boat is asked to hold, and how much water it has there.
//
// The command-time half of the Eastport work. Andy, 2026-09-02: *"A vessel must consider
// what is ahead of it and modify trajectory or speed or FINAL TARGET to ENSURE nogo areas
// are never entered."* The run-time ladder (in_extremis.js) is the braces: it catches a boat
// being set onto a structure while it holds. This is the belt: the boat should not be ASKED
// to hold somewhere unsafe, and when it is set off a safe hold point it should not drive a
// blind bearing back.
//
// Two defects, both stated in the handoff and both fixed here:
//
//   1. THE HOLD POINT WAS WHATEVER THE PLAN ENDED WITH. A Go-To onto a pier, or a
//      Return-to-Home to a HOME set at a berth, was REFUSED - which arrived at the one moment
//      it was least useful, mid-mission on the chained RTH. The target is now a HOLD POINT:
//      moved to the nearest clear water in ANY direction (hold.js, a radial search - the
//      existing snapClearLL nudges along ONE axis, which is right for splitting a leg and
//      wrong for a hold), with the whole hold DISC clear, and the move is said out loud.
//   2. THE RE-APPROACH WAS A RAW BEARING. SimVcu's station-keep branch turned toward the
//      hold point and drove, with no keep-out check, from any range. It is now told, with
//      every holding command, how much water is certified clear round the hold point
//      (`hold_clear_m`); inside that disc a chord back to the center is clear by
//      construction, beyond it the boat takes the way off and the console supplies a ROUTED
//      re-approach (reapproachIfSetOff -> /api/cmd/reapproach). The vessel side of that is
//      tests/hold_station.py; this file holds the geometry and the page wiring.
//
//   node tests/hold_point.js      # exit 0 = pass, 1 = fail   (stdlib Node)
//
// PROVEN BY MUTATION - mutations RUN against sidecar copies, and the checks that went red:
//   snapClearRadial searches ONE axis (degStep 180)                -> 3
//   the snap margin drops the hold radius (buf only)               -> 4
//   holdTarget ignores the snap and returns the operator's point   -> 7, 7b
//   holdClearM forgets to subtract the buffer                      -> 5
//   doGoTo commands the operator's point rather than the route end -> 9
//   the page never calls reapproachIfSetOff                        -> 12
//   reapproachIfSetOff loses its authority gate                    -> 11
//   ... or its supervising gate, or stands down for rthPending()  -> 11 (and passage_sail 16j)
// and the review of 2026-11-30 (6g2, 6g3, 10b, 21b), on a scratch copy of the tree, each killed:
//   the margin from her point, not her disc's edge (no + R)       -> 6g3, 21b (and survey_wait 1, 6, 7)
//   the margin reaching only half the buffer past her edge        -> 6g3, 21b (and survey_wait 1, 6, 7)
//   holdTarget asks without her radius                            -> 6g2, 6g3 (and survey_wait 1, 6)
//   the hold disc's CROWDED margin without her radius             -> 21b
//   the mission card's hold line names the arrival radius again   -> 10b
//   (6g2 stays green under the first: it holds the OUTCOME, and holdTarget's disc gate moves that point on its own)
// and the review of the review (6g4; the page's half is survey_wait 28b), each killed:
//   holdTarget ignores marginAtPoint (her edge's margin always) -> 6g4
//   marginAtPoint drops the disc as well as the margin          -> 6g4
//
// ⚠ PAGE CHECKS READ CODE, NOT COMMENTS. Every function grabbed from the page has its
// line comments stripped before a regex touches it - the self-matching trap has now been
// sprung three times in this repo (a check matching the comment that explained the fix).

function __crash(e) {
  console.log("  FAIL 0. the suite itself CRASHED before finishing - " +
              ((e && e.stack) ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  console.log("\n1 CHECK(S) FAILED (crashed before finishing)");
  process.exit(1);
}
process.on("uncaughtException", __crash);
process.on("unhandledRejection", __crash);

// the AVOIDING record the guard, the resumes and setPlanIntent now touch (2026-11-02):
// a stub, because this suite owns none of the flag's behavior - tests/ais_avoid.js does.
let avoiding = null; const avoidingRaise = (why, kind, rejoin) => { avoiding = {why, kind, rejoin}; }; const avoidingNow = () => avoiding;
// the Doing row asks avoidingShown(), not avoidingNow(), since 2026-11-03 - two surfaces, one function, so a
// view-only page cannot have the badge and the row disagree. Stood in for here, where the subject is the card.
const avoidingShown = () => avoiding;
const avoidingSay = (a) => "AVOIDING - " + a.why.toUpperCase() + " " + a.kind;
const AVOID_TIP = "when the badge comes down";

const fs = require("fs");
const path = require("path");
const { bbOf } = require("../static/js/geometry.js");
const { planeFrame } = require("../static/js/geodesy.js");
const { blocked } = require("../static/js/keepouts.js");
const { snapClearLL } = require("../static/js/routing.js");
const H = require("../static/js/hold.js");
const S = require("../static/js/state.js");
const P = require("../static/js/passage.js");

let fails = 0, ran = 0;
function check(name, cond, detail) {
  ran++;
  let ok;
  try { ok = !!(typeof cond === "function" ? cond() : cond); }
  catch (e) { ok = false; detail = (detail ? detail + " — " : "") + "THREW: " + e.message; }
  console.log((ok ? "  ok   " : "  FAIL ") + name + (detail ? "   [" + detail + "]" : ""));
  if (!ok) fails++;
}
function grab(src, name) {
  const start = src.indexOf("function " + name + "(");
  if (start < 0) throw new Error("test setup: function " + name + " not found (renamed?)");
  let k = src.indexOf("{", start), depth = 0;
  for (;;) { const c = src[k]; if (c === "{") depth++; else if (c === "}") { depth--; if (!depth) break; } k++; }
  return src.slice(start, k + 1);
}
// ⚠ BLOCK COMMENTS TOO. The first draft stripped only `//` lines, and a mutation that
// commented the onState call out as `/* reapproachIfSetOff(s, st); */` SURVIVED check 12 -
// the text was still there, inside a comment. Both forms go before a regex looks.
// ⚠ AND CR-AWARE (2026-11-16): the page is CRLF in a checkout, and `.` stops at a CR, so `//.*$` stripped NO line comment
// there - every one survived, and check 11's "rthPending() is not called" read its own explanation.
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "")
                           .replace(/^[^\n]*\/\/[^\n]*$/gm, (l) => l.replace(/\/\/[^\r\n]*/, ""));

// A pier lying east-west from e=-400 to e=+400, its near face at n=30, 300 m deep.
function pierModel() {
  const r = [{ e: -400, n: 30 }, { e: 400, n: 30 }, { e: 400, n: 330 }, { e: -400, n: 330 }];
  return { polys: [{ ring: r, bb: bbOf(r), kind: "a dock / pier" }],
           lines: [], points: [], marks: [], sys: [], chans: [] };
}
const BUF = 5, HOLD_R = 2;
const KO = pierModel();

console.log("The hold point, and the water round it:");

// ── 1-6. THE GEOMETRY ──────────────────────────────────────────────────────────────
check("1. a point in clear water is its own hold point — nothing moves",
      () => { const r = H.snapClearRadial({ e: 0, n: -100 }, KO, BUF, HOLD_R);
              return r && r.moved === 0 && r.e === 0 && r.n === -100; },
      "moved 0");

{
  const r = H.snapClearRadial({ e: 0, n: 50 }, KO, BUF, HOLD_R);   // 20 m INSIDE the pier
  check("2. a point inside the pier is moved to the nearest clear water, off the near face",
        () => r && r.moved > 0 && r.n < 30 - (BUF + HOLD_R) && !blocked(r, KO, BUF + HOLD_R),
        r ? "to n=" + r.n.toFixed(1) + " (face at 30, margin " + (BUF + HOLD_R) + "), moved "
              + r.moved.toFixed(0) + " m" : "null");
}

{
  // Just inside the pier's EAST END: 2 m from the end face, 10 m from the near face. The
  // nearest clear water is EAST (2 + 7 = 9 m) and not SOUTH (10 + 7 = 17 m). A one-axis
  // nudge along north-south - what snapClearLL does - finds the further one.
  const p = { e: 398, n: 40 };
  const r = H.snapClearRadial(p, KO, BUF, HOLD_R);
  const frame = planeFrame({ lat: 44.9, lon: -66.98 });
  const ll = snapClearLL(frame.fromEN(p.e, p.n), frame, KO, BUF + HOLD_R, 0, 1);
  const llMoved = ll ? Math.hypot(frame.toEN(ll).e - p.e, frame.toEN(ll).n - p.n) : null;
  check("3. ANY DIRECTION: at the pier's end the nearest water is off the END, not the face — "
        + "and the one-axis nudge would have gone further",
        () => r && r.e > 400 && Math.abs(r.n - 40) < 6 && r.brg >= 60 && r.brg <= 120
              && llMoved != null && r.moved < llMoved,
        r ? "radial " + r.moved.toFixed(0) + " m on " + r.brg + "°; north-south nudge "
              + (llMoved != null ? llMoved.toFixed(0) + " m" : "refused") : "null");
}

{
  // THE WHOLE DISC IS CLEAR, not just the center. The boat wanders the hold radius before it
  // re-approaches, so a hold point clear only at its center alarms the moment the tide moves.
  const r = H.snapClearRadial({ e: 0, n: 50 }, KO, BUF, HOLD_R);
  let bad = 0;
  for (let a = 0; a < 360; a += 10) {
    const q = { e: r.e + HOLD_R * Math.sin(a * Math.PI / 180), n: r.n + HOLD_R * Math.cos(a * Math.PI / 180) };
    if (blocked(q, KO, BUF)) bad++;
  }
  check("4. the whole hold DISC round the snapped point is clear at the operator's buffer",
        () => bad === 0 && r.n <= 30 - (BUF + HOLD_R) + 1e-9,
        bad + " of 36 points on the hold circle blocked; center " + (30 - r.n).toFixed(1) + " m off the face");
}

check("5. holdClearM is the water round a point LESS the buffer: 12 m off the face is 7 m of "
      + "certified water, inside is none, open water is the cap less the buffer",
      () => Math.abs(H.holdClearM({ e: 0, n: 18 }, KO, BUF) - 7) < 1e-6
            && H.holdClearM({ e: 0, n: 100 }, KO, BUF) === 0
            && H.holdClearM({ e: 0, n: -5000 }, KO, BUF) === 500 - BUF,
      "7 / 0 / 495");

{
  // Boxed in: a keep-out square 400 m to every side - beyond the search cap.
  const r = [{ e: -400, n: -400 }, { e: 400, n: -400 }, { e: 400, n: 400 }, { e: -400, n: 400 }];
  const box = { polys: [{ ring: r, bb: bbOf(r), kind: "land" }], lines: [], points: [], marks: [], sys: [], chans: [] };
  check("6. no clear water within the cap is a REFUSAL (null), not the least-bad point",
        () => H.snapClearRadial({ e: 0, n: 0 }, box, BUF, HOLD_R) === null,
        "cap " + H.snapCapM(BUF) + " m, nearest water 400 m");
}

// ── 6b-6e. THE WORKING MARGIN. "Not blocked" was the old test for a hold point and it is
// not enough: Eastport's HOME passed it with 1.47 m of clear water and the boat drove there
// at 6.07 kn (measured, session 20260903-170505). The margin a berth needs is the water the
// SET moves the boat through while the guard is deciding - the ladder's own HOLD_S budget -
// floored at hull scale so a dead calm is not authority to park against a wall.
{
  const G = require("../static/js/guard.js");
  check("6b. the margin is the ladder's own decision budget spent at the present set, floored "
        + "at hull scale - not a taste",
        () => Math.abs(H.holdMarginM(0) - H.HOLD_MARGIN_MIN_M) < 1e-9
              && Math.abs(H.holdMarginM(1.0) - 1.0 * G.HOLD_S) < 1e-9
              && H.holdMarginM(0.17) === H.HOLD_MARGIN_MIN_M,
        "calm " + H.holdMarginM(0) + " m; 1 m/s of set -> " + H.holdMarginM(1.0)
          + " m (HOLD_S=" + G.HOLD_S + " s); Eastport's 0.33 kn is under the floor");

  // THE REPORTED CASE, to the meter: a pier face 6.5 m off gives 1.5 m of clear water at a
  // 5 m buffer - what HOME actually had. It is not blocked. It must still be refused as a
  // place to leave a boat.
  const face = [{ e: -400, n: 6.5 }, { e: 400, n: 6.5 }, { e: 400, n: 306 }, { e: -400, n: 306 }];
  const EAST = { polys: [{ ring: face, bb: bbOf(face), kind: "a dock / pier" }],
                 lines: [], points: [], marks: [], sys: [], chans: [] };
  const need = H.holdMarginM(0.33 * 0.514444);
  const sn = H.snapClearRadial({ e: 0, n: 0 }, EAST, BUF, HOLD_R, { need });
  check("6c. EASTPORT: a point that is NOT blocked but has 1.5 m of clear water is still "
        + "moved - the old test passed it and the boat hit the pier",
        () => !blocked({ e: 0, n: 0 }, EAST, BUF)          // genuinely not blocked
              && sn && sn.moved > 0 && sn.clr - BUF >= need - 1e-9,
        sn ? "1.5 m -> moved " + sn.moved.toFixed(1) + " m on brg " + sn.brg + ", now "
             + (sn.clr - BUF).toFixed(2) + " m clear (needs " + need.toFixed(1) + ")" : "null");

  // ⚠ 6c ON ITS OWN DOES NOT ISOLATE THE MARGIN RULE, and a mutation proved it: Eastport's
  // 1.5 m fails BOTH the old test (blocked at buf+holdR) and the new one, so collapsing the
  // rule back to "not blocked" still relocated that point and 6c stayed green. The rules
  // only disagree in the BAND between them - clear water above `buf+holdR` but under the
  // working margin - so that band is where the check has to stand.
  const band = [{ e: -400, n: 9 }, { e: 400, n: 9 }, { e: 400, n: 309 }, { e: -400, n: 309 }];
  const BAND = { polys: [{ ring: band, bb: bbOf(band), kind: "a dock / pier" }],
                 lines: [], points: [], marks: [], sys: [], chans: [] };
  const bandSn = H.snapClearRadial({ e: 0, n: 0 }, BAND, BUF, HOLD_R, { need });
  check("6c2. ... so: 4 m of clear water passes 'not blocked' at every margin the old rule "
        + "used, and is STILL moved, because 4 m is not room to hold a boat",
        () => !blocked({ e: 0, n: 0 }, BAND, BUF + HOLD_R)   // the old rule says fine
              && bandSn && bandSn.moved > 0                  // the new one moves it anyway
              && bandSn.clr - BUF >= need - 1e-9,
        bandSn ? "4 m clear -> moved " + bandSn.moved.toFixed(1) + " m, now "
                 + (bandSn.clr - BUF).toFixed(2) + " m (needs " + need.toFixed(1) + ")" : "null");
  check("6d. ... and it moves AWAY from the pier, never along the face into the same trouble",
        () => sn && sn.n < 0 && sn.brg > 90 && sn.brg < 270,
        sn ? "brg " + sn.brg + ", n=" + sn.n.toFixed(1) + " (pier face at n=6.5)" : "null");
  check("6e. a berth with room to spare is left EXACTLY where the operator put it",
        () => { const far = H.snapClearRadial({ e: 0, n: -80 }, EAST, BUF, HOLD_R, { need });
                return far && far.moved === 0 && far.e === 0 && far.n === -80; },
        "no gratuitous relocation of a point that was already fine");

  // ⚠⚠ 6g IS THE CHECK THAT WAS MISSING, AND ITS ABSENCE IS THE WHOLE INCIDENT. Everything
  // above drives snapClearRadial directly - but the reason Eastport's HOME was used as it
  // stood is that it never REACHED snapClearRadial: holdTarget gated the whole relocation on
  // `blockedInfo(en, ko, buf)`, the BARE buffer. HOME's clearance was 6.5 m against a 5 m
  // buffer, so it was "not blocked", so nothing was consulted and 1.47 m of clear water went
  // to the vessel as a hold point. A check that skips the gate cannot see the gate.
  const frame = planeFrame({ lat: 44.9, lon: -66.98 });
  S.nogo.ready = true; S.nogo.frame = frame; S.nogo.ko = EAST; S.nogo.buffer = BUF;
  const ht = P.holdTarget(frame.fromEN(0, 0), { holdR: HOLD_R });
  const htEn = ht.to ? frame.toEN(ht.to) : null;
  check("6g. THE GATE: holdTarget itself moves a point that is clear of the BARE buffer but "
        + "has no room to hold in - the exact way Eastport's HOME reached the vessel",
        () => !blocked({ e: 0, n: 0 }, EAST, BUF)      // the old gate said "fine, use it"
              && !ht.error && ht.heldOff && ht.heldOff.tight === true
              && htEn && htEn.n < 0 && ht.holdClear >= ht.need - 1e-9,
        ht.error ? ht.error
                 : "moved " + (ht.heldOff ? ht.heldOff.m.toFixed(1) : "0") + " m; holdClear "
                   + (ht.holdClear != null ? ht.holdClear.toFixed(2) : "?") + " m, needs "
                   + (ht.need != null ? ht.need.toFixed(1) : "?"));
  check("6h. ... and it says WHICH reason, because 'it is in the pier' and 'there is no room "
        + "to sit there' are different sentences to an operator",
        () => ht.heldOff && ht.heldOff.tight === true && /too tight/.test(ht.heldOff.kind),
        ht.heldOff ? ht.heldOff.kind : "no heldOff");

  // ⚠⚠ 6g2: AND THE HOLD DISC IS THE OTHER HALF OF THAT GATE. 6g stands with HOLD_R = 2,
  // which is UNDER the working margin - so there the two predicates agree, and a gate asking
  // only for `need` still passes it. They part company in the band ABOVE the margin and
  // BELOW the hold radius: room for the boat, none for its wander. That band is where this
  // check has to stand, and it is reachable from the panel - Appr m accepts 0.5 to 50 m.
  //
  // The last clause is the rigorous one: the disc the vessel is TOLD it has must cover the
  // disc the vessel will actually use. Before the gate was removed this returned
  // heldOff: null, moved 0 and holdClear 8.0 - a boat sent to wander 20 m round a point with
  // 8 m of water, and told in `hold_clear_m` that it had room.
  //
  // ⚠ SINCE 2026-11-30 THE MARGIN CONTAINS THE DISC (hold.js holdMarginM: measured from the
  // edge of the disc she may wander, so holdTarget's `need` is the radius plus the water it
  // always asked - 6g3). The band this check stood in - margin satisfied, disc blocked - is
  // gone: a 20 m radius is 26 m of margin. What it still holds is the outcome: room for the
  // BOAT is no place to hold one that may wander 20 m, the margin holdTarget asked says so,
  // and the disc the vessel is told of covers the disc she will use.
  {
    // The pier face is at n = 6.5 (see 6d), so a point at n = -10 is 16.5 m off it: 11.5 m
    // of certified water, comfortably over the 6.0 m a point needs for the boat alone - and
    // inside the 25 m disc a 20 m hold radius needs.
    const WIDE = 20;                              // an operator-set Appr m, well over the floor
    const p13 = { e: 0, n: -10 };                 // 16.5 m off the face -> 11.5 m clear
    const need13 = H.holdMarginM(0, { holdR: WIDE });   // holdTarget's own margin: 26 m
    const wide = P.holdTarget(frame.fromEN(p13.e, p13.n), { holdR: WIDE });
    const wEn = wide.to ? frame.toEN(wide.to) : null;
    check("6g2. ... and the HOLD DISC is the other half of that gate: water enough for the "
          + "BOAT is still no place to hold one that may wander 20 m - the margin holdTarget asks carries the radius",
          () => H.holdClearM(p13, EAST, BUF) >= H.holdMarginM(0)     // room for the boat alone...
                && Math.abs(wide.need - need13) < 1e-9          // ...but the margin asked counts her disc
                && !wide.error && wide.heldOff && wide.heldOff.m > 0  // ...so it moves
                && wEn && !blocked(wEn, EAST, BUF + WIDE)      // onto water the DISC fits in
                && wide.holdClear >= WIDE - 1e-9,              // ...and it says so
          "16.5 m off the face: " + H.holdClearM(p13, EAST, BUF).toFixed(1) + " m clear (the boat alone needs "
          + H.holdMarginM(0).toFixed(1) + " m), hold radius " + WIDE + " m, margin asked "
          + (wide.need != null ? wide.need.toFixed(1) : "?") + " m -> "
          + (wide.heldOff ? "moved " + wide.heldOff.m.toFixed(1) + " m, holdClear "
             + wide.holdClear.toFixed(1) + " m"
             : "NOT MOVED, holdClear " + (wide.holdClear != null
                ? wide.holdClear.toFixed(1) : "?") + " m"));
  }

  // ⚠⚠ 6g3 (the review of 2026-11-30): THE MARGIN IS MEASURED FROM THE EDGE OF HER DISC. The
  // guard judges her where she IS - on station the drift, and the helm when it reaches half the
  // buffer inside HELM_S - and a boat holding in a set sits AT her radius (SimVcu: mean exactly
  // the radius, past it half the time). Measured from the POINT, the DriX's 4 m against her
  // 5 m buffer: a HOME 12 m off a pier face in a 0.3 m/s set onto it was accepted where it
  // stood, and from 8 m off the face the drift reaches half the buffer in 18.5 s - the helm, an
  // escape at her HIGH speed. Judged by the guard's own assess, a METER PAST the disc's
  // down-set edge (her overshoot: 0.07 to 1.0 m in SimVcu, every shipped hull, 0.3 to
  // 1.2 m/s), with the point the old margin accepted as the control - it must read helm, or
  // this geometry proves nothing. Then every shipped hull's radius and floor buffer, at a point
  // 1 cm outside the margin holdTarget ITSELF asks: it stands, and still reads hold - so a
  // margin reaching only to half the buffer from her edge (the helm line ON her radius; past
  // the 1.5 s dwell in a 0.9 m/s set) fails here as the old one does above.
  {
    const G = require("../static/js/guard.js");
    const wallAt = (n) => { const r = [{ e: -400, n }, { e: 400, n }, { e: 400, n: n + 300 }, { e: -400, n: n + 300 }];
      return { polys: [{ ring: r, bb: bbOf(r), kind: "a dock / pier" }], lines: [], points: [], marks: [], sys: [], chans: [] }; };
    const SET = 0.3, drift = { e: 0, n: SET };                 // 0.58 kn, north - onto the face
    const lvl = (en, ko, buf) => G.assess(en, drift, drift, ko, buf).level;   // on station the page judges the DRIFT
    const hold = (ko, buf, holdR, from) => {
      S.nogo.ko = ko; S.nogo.buffer = buf;
      const ht = P.holdTarget(frame.fromEN(0, from || 0), { holdR, setMs: SET, setDeg: 0 });
      const en = ht.to ? frame.toEN(ht.to) : null;
      return { ht, en, past: en ? lvl({ e: en.e, n: en.n + holdR + 1 }, ko, buf) : null };
    };
    const W12 = wallAt(12);
    const control = lvl({ e: 0, n: 4 }, W12, 5);               // the old margin's point, her 4 m edge
    const drix = hold(W12, 5, 4);
    const HULLS = [["DriX", 4, 5], ["small-class", 2, 3], ["BEN", 2, 8]];
    const edges = HULLS.map(([name, holdR, buf]) => {
      const need = hold(wallAt(1000), buf, holdR, 0).ht.need;      // the margin holdTarget asks, in open water
      const r = hold(wallAt(buf + need + 0.01), buf, holdR);
      return { name, holdR, buf, need, stood: !r.ht.error && !r.ht.heldOff, past: r.past };
    });
    S.nogo.buffer = BUF;
    const arith = Math.abs(H.holdMarginM(SET, { holdR: 4 }) - (H.holdMarginM(SET) + 4)) < 1e-9
                  && H.holdMarginM(SET, { holdR: 0 }) === H.holdMarginM(SET)
                  && H.holdMarginM(SET, { holdR: NaN }) === H.holdMarginM(SET)
                  && H.holdMarginM(SET, {}) === H.holdMarginM(SET);
    check("6g3. THE MARGIN IS MEASURED FROM THE EDGE OF HER DISC: the DriX's 4 m HOME 12 m off a pier in a 0.58 kn set "
          + "onto it is moved (the old margin left it, and from her edge the guard took the helm), and at every shipped "
          + "hull's radius and buffer a point at the margin holdTarget asks still reads HOLD a meter past her edge",
          () => control === "helm" && arith
                && !drix.ht.error && drix.ht.heldOff && drix.ht.heldOff.m > 0 && drix.past === "hold"
                && edges.every(x => x.stood && x.past === "hold"),
          "control (the old margin's point, her 4 m edge): " + control + "; DriX 4 m at 12 m: "
          + (drix.ht.error ? drix.ht.error : (drix.ht.heldOff ? "moved " + drix.ht.heldOff.m.toFixed(1) + " m" : "NOT MOVED")
             + ", a meter past her edge " + drix.past)
          + "; at the margin: " + edges.map(x => x.name + " " + x.holdR + " m/" + x.buf + " m need "
             + (x.need != null ? x.need.toFixed(1) : "?") + (x.stood ? " stood, " : " MOVED, ") + x.past).join("; ")
          + (arith ? "" : "; ARITHMETIC: holdMarginM(0.3, {holdR:4}) = " + H.holdMarginM(SET, { holdR: 4 })));
  }

  // ⚠ 6g4 (the review of the review, 2026-11-30): THE WAY BACK ONTO A STATION ASKS THE MARGIN FROM THE POINT WHERE
  // THE ONE FROM HER DISC'S EDGE FINDS NOTHING (holdTarget's `marginAtPoint`; survey_wait 28b drives the page's half).
  // The small-class boat (3 m buffer, 2 m radius) held 4.5 m off the south face of a 20 m fairway - a hold that
  // snapped no point: from her disc's edge no point in it has the margin, and her way back was refused; from the
  // point, the fairway's middle has it. And the disc is still asked whole: with an 8 m radius typed, the same
  // fairway has room for the margin from the point and none for the disc - refused.
  {
    const fairway = (w) => {
      const s = [{ e: -400, n: -304.5 }, { e: 400, n: -304.5 }, { e: 400, n: -4.5 }, { e: -400, n: -4.5 }];
      const f = w - 4.5, nr = [{ e: -400, n: f }, { e: 400, n: f }, { e: 400, n: f + 300 }, { e: -400, n: f + 300 }];
      return { polys: [{ ring: s, bb: bbOf(s), kind: "land" }, { ring: nr, bb: bbOf(nr), kind: "land" }],
               lines: [], points: [], marks: [], sys: [], chans: [] }; };
    const ask = (o) => { S.nogo.ko = fairway(20); S.nogo.buffer = 3;
      const ht = P.holdTarget(frame.fromEN(0, 0), { holdR: 2, setMs: 0, setDeg: 0, ...o });
      return { ht, en: ht.to ? frame.toEN(ht.to) : null }; };
    const edge = ask({}), point = ask({ marginAtPoint: true }), disc = ask({ marginAtPoint: true, holdR: 8 });
    S.nogo.buffer = BUF;
    check("6g4. THE WAY BACK ONTO A STATION, WHERE THE MARGIN FROM HER DISC'S EDGE FINDS NOTHING, ASKS IT FROM THE "
          + "POINT: the small-class boat 4.5 m off one face of a 20 m fairway is refused at her edge's 8 m and brought "
          + "to the fairway's middle at the point's 6 m; and the disc is still asked whole - an 8 m radius typed, refused",
          () => !!edge.ht.error && /under 8 m of clear water/.test(edge.ht.error)
                && !point.ht.error && !!point.en && Math.abs(point.en.n - 5.5) < 1.5 && !!point.ht.heldOff && point.ht.need === 6
                && !!disc.ht.error,                  // (the same water as `point`: only the disc differs)
          "at her edge: " + (edge.ht.error || "NOT REFUSED") + "; from the point: "
          + (point.ht.error || ("held at n=" + (point.en ? point.en.n.toFixed(1) : "?") + ", need " + point.ht.need))
          + "; an 8 m radius: " + (disc.ht.error || "NOT REFUSED"));
  }
  S.nogo.ko = KO;
}

// ── 6f. DOWN-SET, WHERE THE GEOMETRY ALLOWS A CHOICE. Two equally-near berths, one either
// side of a pile: take the one the set carries the boat AWAY from the hazard from, so the
// station-keeping correction is made heading INTO the set - the direction a boat can stop
// in. A preference, never a rule: it is scaled by `need` so it cannot buy a tighter berth.
{
  const pile = { polys: [], lines: [],
                 points: [{ e: 0, n: 0, r: 3, kind: "a pile" }], marks: [], sys: [], chans: [] };
  const need = H.HOLD_MARGIN_MIN_M;
  const setMs = 1.0;
  const east = H.snapClearRadial({ e: 0, n: 0 }, pile, BUF, HOLD_R, { need, setE: setMs, setN: 0 });
  const west = H.snapClearRadial({ e: 0, n: 0 }, pile, BUF, HOLD_R, { need, setE: -setMs, setN: 0 });
  check("6f. the set decides WHICH equally-good berth: down-set of the pile, so the drift "
        + "carries the boat off it and the correction is made into the set",
        () => east && west && east.e > 0 && west.e < 0,
        east && west ? "set east -> brg " + east.brg + " (e=" + east.e.toFixed(1)
                       + "); set west -> brg " + west.brg + " (e=" + west.e.toFixed(1) + ")" : "null");
}

// ── 7-8. THE PLANNER: the target is a hold point ───────────────────────────────────
{
  const frame = planeFrame({ lat: 44.9, lon: -66.98 });
  S.nogo.ready = true; S.nogo.frame = frame; S.nogo.ko = KO; S.nogo.buffer = BUF;
  const from = frame.fromEN(0, -300);
  const onPier = frame.fromEN(0, 50);
  const plan = P.planNogoRoute(from, onPier, { holdR: HOLD_R });
  const end = plan.route ? frame.toEN(plan.route[plan.route.length - 1]) : null;
  check("7. a Go-To onto the pier is not refused: the route ends at the nearest clear water and "
        + "says what the point sat in and how far off it the boat will hold",
        () => !plan.error && plan.heldOff && plan.heldOff.kind === "a dock / pier"
              && plan.heldOff.m > 0 && end && !blocked(end, KO, BUF + HOLD_R)
              && Math.abs(end.e) < 1 && end.n < 30 - (BUF + HOLD_R),
        plan.error ? plan.error : "route ends " + (end ? (30 - end.n).toFixed(1) : "?")
              + " m off the face, heldOff " + (plan.heldOff ? plan.heldOff.m.toFixed(0) + " m" : "none"));
  check("7b. ... and the plan carries the certified clear disc for the vessel",
        () => plan.holdClear != null && plan.holdClear >= HOLD_R - 1e-9 && plan.holdClear < 50,
        "holdClear " + (plan.holdClear != null ? plan.holdClear.toFixed(1) : "none") + " m");
  const clear = P.planNogoRoute(from, frame.fromEN(0, -50), { holdR: HOLD_R });
  const cend = clear.route ? frame.toEN(clear.route[clear.route.length - 1]) : null;
  check("8. a target in clear water is left EXACTLY where the operator put it",
        () => !clear.error && !clear.heldOff && cend && Math.abs(cend.e) < 1e-6 && Math.abs(cend.n + 50) < 1e-6
              && Math.abs(clear.holdClear - (80 - BUF)) < 1e-6,
        "heldOff " + (clear.heldOff ? "SET" : "null") + ", holdClear " + (clear.holdClear != null ? clear.holdClear.toFixed(1) : "?"));
  const r = [{ e: -400, n: -400 }, { e: 400, n: -400 }, { e: 400, n: 400 }, { e: -400, n: 400 }];
  S.nogo.ko = { polys: [{ ring: r, bb: bbOf(r), kind: "land" }], lines: [], points: [], marks: [], sys: [], chans: [] };
  const boxed = P.holdTarget(frame.fromEN(0, 0), { holdR: HOLD_R });
  check("8b. boxed in, the refusal remains and names the search cap",
        () => boxed.error && /nowhere within \d+ m/.test(boxed.error) && boxed.reason.mode === "target",
        boxed.error || "no error");
  // (the review of 2026-11-29: a buffer that is not a number made the cap NaN, and the refusal said "nowhere within NaN m")
  S.nogo.buffer = NaN;
  const nanBuf = P.holdTarget(frame.fromEN(0, 0), { holdR: HOLD_R });
  S.nogo.buffer = BUF;
  check("8c. ... and with a buffer that is not a number it names that cause and quotes no cap (never \"NaN m\")",
        () => nanBuf.error && /not a number/.test(nanBuf.error) && !/NaN/.test(nanBuf.error),
        nanBuf.error || "no error");
  S.nogo.ko = KO;
}

// ── 9-14. THE PAGE WIRING ──────────────────────────────────────────────────────────
{
// ASV_HTML points this at a SIDECAR copy for a mutation run - without it a sweep writes
// its mutants to a file this suite never reads and scores every one as SURVIVED (audited
// 2026-09-21: 21 of the 53 suites reading this page had no override).
  const PAGE = fs.readFileSync(process.env.ASV_HTML
                || path.join(__dirname, "..", "static", "asv.html"), "utf8");
  const goTo = noComments(grab(PAGE, "doGoTo"));
  const rth = noComments(grab(PAGE, "doRTH"));
  const tran = noComments(grab(PAGE, "doTransit"));
  const guard = noComments(grab(PAGE, "clearanceGuard"));
  const re = noComments(grab(PAGE, "reapproachIfSetOff"));
  const onState = noComments(grab(PAGE, "onState"));
  const act = noComments(grab(PAGE, "currentActivity"));
  const hr = noComments(grab(PAGE, "holdRadiusM"));

  check("9. Go-To commands the ROUTE'S END - the hold point - not the operator's point, and "
        + "sends the certified disc with it",
        () => /const hp = plan\.route\[plan\.route\.length-1\]/.test(goTo)
              // posted through routeCmd since 2026-10-06 (the in-flight count the guard's look-ahead reads)
              && /routeCmd\("\/api\/cmd\/goto", \{lat:hp\.lat, lon:hp\.lon, route:plan\.route, hold_clear_m:plan\.holdClear,[\s\S]{0,120}?\}(,[^;]{0,60})?\)/.test(goTo)
              && !/\{lat:target\.lat, lon:target\.lon, route/.test(goTo)
              // the hold options plus the transit standoff (2026-09-26; the turn radius at the plan speed, 2026-10-06), to the
              // route worker and to the page's own search beside it (2026-10-12, tests/route_worker.js)
              // (in planGoToLeg since 2026-10-18 - the lock transit plans its legs there - which doGoTo plans through)
              && /const plan = await planGoToLeg\(how\.from \|\| \{lat:asv\.lat,lon:asv\.lon\}, target, "Go-To"\);/.test(goTo)
              && /const o = \{\.\.\.holdOpts\(\), standoffM: transitStandoffM\(\)\};/.test(noComments(grab(PAGE, "planGoToLeg")))
              && /planOffThread\(\{op: "nogo", args: \{from, to: target, opts: o\}\}, \(\) => planNogoRoute\(from, target, o\)\)/.test(noComments(grab(PAGE, "planGoToLeg"))),
        "a Go-To that names the pier as its target would hold ON the pier");
  // The #b_hold handler in full, so the check reads the property rather than a distance.
  const BH = PAGE.indexOf('$("#b_hold").onclick');
  const BHOLD_SRC = noComments(PAGE.slice(BH, PAGE.indexOf('$("#', BH + 10)));
  check("9b. ... and RTH, Transit, Hold and the guard's hold rung all send it too",
        () => /routeCmd\("\/api\/cmd\/rth", \{route:plan\.route, hold_clear_m:plan\.holdClear,[\s\S]{0,120}?\}(,[^;]{0,60})?\)/.test(rth)
              && /tgt = transit\[transit\.length-1\], o = holdOpts\(\)/.test(tran) && /ht = passageHoldTarget\(tgt, o\);/.test(tran)
              && /\{op: "holdRoute", args: \{target: tgt, holdOpts: o,/.test(tran)
              && /routeCmd\("\/api\/cmd\/transit", \{route: plan\.route, hold_clear_m: plan\.holdClear,[\s\S]{0,120}?\}(,[^;]{0,60})?\)/.test(tran)
              && /cmd\("\/api\/cmd\/hold", \{hold_clear_m: holdClearAt\(asv\)\}(, \{[^}]*\})?\)/.test(guard)
              // ⚠ THE WHOLE HANDLER, NOT A 300-CHARACTER WINDOW. #b_hold grew a comment
              // when it started reading its command's answer, and the post fell outside
              // the window - a check measuring distance rather than the property.
              && /cmd\("\/api\/cmd\/hold", \{hold_clear_m: holdClearAt\(asv\)\}(, \{[^}]*\})?\)/.test(BHOLD_SRC),
        "every holding command tells the vessel how much water it has");
  // 9b2. ... AND THE DISC A PLANNED HOLD SENDS COUNTS THE CONTACTS (2026-09-29). The plan's disc is measured in
  // passageKo's model - the chart's, and the vessels not under way in the plan's read (a drawn transit's since
  // 2026-12-06) - and never a contact under way, so Go-To, RTH and Transit correct it (holdClearWithContacts) BEFORE
  // anything reads it: the coast
  // solve, the command and the Intent card all take `plan.holdClear`, and a correction after the coast solve would let
  // a coast-in be judged against water with a ship in it. What ships is tested in tests/command_result.js 10b.
  const before = (src, a, ...later) => { const i = src.indexOf(a);
    return i >= 0 && later.every((l) => { const j = src.indexOf(l); return j >= 0 && i < j; }); };
  check("9b2. Go-To, RTH and Transit correct the plan's disc for the contacts BEFORE the coast solve and the command read it",
        () => before(goTo, "plan.holdClear = holdClearWithContacts(hp, plan.holdClear)",
                     "solveCoastFor(plan)", 'routeCmd("/api/cmd/goto", {lat:hp.lat')
              && before(rth, "plan.holdClear = holdClearWithContacts(plan.route[plan.route.length-1] || S.home, plan.holdClear)",
                        "solveCoastFor(plan)", 'routeCmd("/api/cmd/rth", {route:plan.route')
              && before(tran, "plan.holdClear = holdClearWithContacts(ht.to, ht.holdClear)",
                        'routeCmd("/api/cmd/transit", {route: plan.route'),
        "a disc measured without the contacts the guard sees lets a boat set off station drive back through a ship");
  // 9c. EVERY hold point is chosen against the SAME water. Four call sites reach the
  // planner; if one of them forgets the set, a berth commanded from that button is sized by
  // a different rule than the others - and the one that forgets is the one that hits a pier.
  check("9c. all four hold-point call sites go through the one set-aware definition, and it "
        + "reads the LIVE set rather than assuming calm",
        () => (noComments(PAGE).match(/holdOpts\(\)/g) || []).length >= 5   // 4 call sites + the definition
              && /setMs:\s*\(st\.env_set_kn \|\| 0\) \* 0\.514444/.test(noComments(grab(PAGE, "holdOpts")))
              && /setDeg:\s*st\.env_set_deg/.test(noComments(grab(PAGE, "holdOpts"))),
        "the margin a berth needs is the set's, so the set has to reach the planner");
  // 9d. The two patterns above were loosened to admit a second field on those commands, so
  // this names what that field has to be - otherwise "anything at all may follow the disc"
  // is all they still assert.
  check("9d. the solved drift-in rides the same commands as the disc, on the three approaches "
        + "that end at a berth (the drawn transit since 2026-10-08: its end is a hold too)",
        () => /coast_from_m: gCoast \? gCoast\.groundM : null/.test(goTo)
              && /coast_from_m: rCoast \? rCoast\.groundM : null/.test(rth)
              && /coast_from_m: tCoast \? tCoast\.groundM : null/.test(tran)
              && /solveCoastFor\(plan\)/.test(goTo) && /solveCoastFor\(plan\)/.test(rth)
              && /solveCoastFor\(plan\)/.test(tran),
        "null is the honest degrade - a hull with no coast datum powers in as it always did");
  check("10. the hold radius is the vessel model's own floor, never below it",
        () => /Math\.max\(HOLD_RADIUS_MIN_M, \+\(mission\.approach_radius_m\) \|\| 0\)/.test(hr)
              && Math.abs(H.HOLD_RADIUS_MIN_M - 2.0) < 1e-9,
        "SimVcu holds within max(approach, 2.0); the client's disc must be the same disc");
  // 10b. ... and the mission card's hold line names THAT disc (the review of 2026-11-30). It named the arrival radius,
  // which no hold reads: typed Arrival 10 m beside the DriX's 4 m approach, "6 m off (arrival 10 m)" read as inside her
  // circle while the sim was still driving her in - and widening Arrival to settle a hold changes nothing.
  const holdLine = (noComments(PAGE).match(/"LOITER — station-keeping at the last waypoint"\)[\s\S]{0,400}?SET OFF STATION/)
                    || [""])[0];
  check("10b. the mission card's hold line names the disc she holds within (holdRadiusM), never the arrival radius",
        () => /\+ " \(holds within "\+holdRadiusM\(\)\+" m\)"/.test(holdLine) && !/arrival_radius_m/.test(holdLine),
        holdLine ? holdLine.replace(/\s+/g, " ").slice(0, 160) : "the hold line was not found");
  // (2026-11-16: from the SUPERVISING tab only - a view-only one was refused before the wire, said, every 3 s - and no
  // longer stood down for a pending end-of-plan RTH: the far one plans for minutes, and she sat set off station with the
  // way off for all of it; its fences and the chain's re-arm do not move for the re-approach - tests/passage_sail.js 16j)
  check("11. the routed re-approach fires only with authority, only when the vessel ASKS, only from the supervising tab, "
        + "and never under a moving home - and is not stood down while an end-of-plan RTH is pending",
        () => /st\.hold_wants_route/.test(re) && /s\.armed && !s\.estop/.test(re)
              && /s\.home_following/.test(re) && /if\(!supervising\(\)\) return;/.test(re) && !/rthPending\(\)/.test(re)
              // (2026-11-20, the survey window phase 4: a WAIT POINT's way back carries the lesser of the route's disc and
              //  the disc the point was found with at the wait's low - every other hold's is the route's own, as it was)
              && /const body = \{route: plan\.route, hold_clear_m: wr && wr\.to && Number\.isFinite\(plan\.holdClear\) \? Math\.min\(plan\.holdClear, wr\.holdClear\) : plan\.holdClear\};/.test(re)
              // (the phase 4 review: stood down only between a Continue's TAKEN upload and its Start, and not for long -
              //  never by the button's own latch, which is up through every question it asks)
              && /if\(continueStartPending\(\)\) return;/.test(re) && !/continueHoldBusy/.test(re)
              && /routeCmd\("\/api\/cmd\/reapproach", body(, \{[^}]*\})?\)/.test(re)
              && /planNogoRoute\(/.test(re),
        "a re-approach sent to a boat the operator is driving is a control the console was never given");
  check("11b. ... one in flight at a time, with a floor between them",
        () => /reapproachBusy/.test(re) && /REAPPROACH_MIN_MS/.test(re) && /finally \{ reapproachBusy = false; \}/.test(re),
        "the tide sets a tight hold off every few seconds; each re-approach is a real command");
  check("11c. ... and a refused route back is SAID, with the boat left where it is",
        () => /NO clear route back/.test(re) && /plan\.error/.test(re),
        "silence would read as a re-approach in progress");
  check("12. and it is actually CALLED from onState, on every frame — as a statement of its "
        + "own, not text inside a comment",
        () => /^\s*reapproachIfSetOff\(s, st\);/m.test(onState),
        "a re-approach nothing calls leaves the boat with the way off, for ever");
  check("13. the cards say when the boat is set beyond the certified water",
        () => /hold_wants_route/.test(act) && /off_station_m/.test(act)
              && /SET OFF STATION/.test(noComments(grab(PAGE, "updateMissionCard"))),
        "a boat that has taken the way off must not read as 'station-keeping'");
  check("14. the reasoning is captured WITH the plan: a moved hold point is a 'why'",
        () => /plan\.heldOff/.test(noComments(grab(PAGE, "setPlanIntent")))
              && /holding "[\s\S]{0,80} off it, at the nearest clear water/.test(grab(PAGE, "setPlanIntent")),
        "the operator picked a point they can see; the boat stops somewhere else");
}

// ── 20. THE DISC COUNTS THE CONTACTS (2026-09-29) ─────────────────────────────────────
// `hold_clear_m` is the water round the hold point inside which the vessel drives a STRAIGHT chord back - clear by
// construction because nothing in the disc is a keep-out. It was measured against the charted model alone: held 51 m
// short of FRIGGA, the disc sent was 64 m, with her inside it. The page's own holdClearAt and koWithAis, in a world
// of one frame, the charted model and this frame's contacts.
{
  const fr = planeFrame({ lat: 43.07, lon: -70.71 });
  const OPENW = { polys: [], lines: [], points: [], marks: [], sys: [], chans: [] };
  const hull = [{ e: 41, n: -4 }, { e: 61, n: -4 }, { e: 61, n: 4 }, { e: 41, n: 4 }];   // 20 x 8, her center 51 m east
  const HULL = { ring: hull, bb: bbOf(hull), kind: "AIS: FRIGGA (20 x 8 m assumed)" };
  const PAGE20 = fs.readFileSync(process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html"), "utf8");
  const make = new Function("nogo", "aisKoDrawn", "holdClearM", "aisAvoidKeepouts",
    grab(PAGE20, "koWithAis") + "\n" + grab(PAGE20, "holdClearAt") + "\nreturn { holdClearAt };");
  const at = fr.fromEN(0, 0);
  const nogo = { ready: true, ko: OPENW, frame: fr, buffer: 3 };
  const withHer = make(nogo, [HULL], H.holdClearM, (k) => k).holdClearAt(at);
  const without = make(nogo, [], H.holdClearM, (k) => k).holdClearAt(at);
  check("20. the hold disc counts the CONTACTS the guard sees: a hold 41 m from a moored hull certifies the water only as far as her less the buffer, where the charted model alone certified the whole cap round her",
        () => withHer != null && withHer <= 41 - 3 + 0.05 && withHer >= 41 - 3 - 0.5 && without > 100,
        "with her: " + (withHer == null ? "null" : withHer.toFixed(1)) + " m; no contacts drawn: " + (without == null ? "null" : without.toFixed(1)) + " m");
}

// ── 21. THE HOLD DISC RE-CERTIFIED WHILE SHE HOLDS (Andy, 2026-09-30, item 7 of his list: "Re-checking the hold disc
//        when a contact moves in. It's checked only when the command is sent.") - the page's own holdDiscTick, holdClearAt
//        and koWithAis against a hull that moors in, closes, and leaves; only the wire and the words are stubbed ──────
async function check21() {
  const fr = planeFrame({ lat: 43.07, lon: -70.71 });
  const OPENW = { polys: [], lines: [], points: [], marks: [], sys: [], chans: [] };
  const hullAt = (e0) => { const r = [{ e: e0, n: -4 }, { e: e0 + 20, n: -4 }, { e: e0 + 20, n: 4 }, { e: e0, n: 4 }];
    return { ring: r, bb: bbOf(r), kind: "AIS: FRIGGA (20 x 8 m assumed)", mmsi: 338000001 }; };
  const PAGE21 = fs.readFileSync(process.env.ASV_HTML || path.join(__dirname, "..", "static", "asv.html"), "utf8");
  const decl = (name) => { const m = PAGE21.match(new RegExp("^(?:const|let|var)\\s+" + name + "\\s*=[^;]*;", "m"));
    if (!m) throw new Error("test setup: declaration " + name + " not found (renamed?)"); return m[0]; };
  const W = { sent: [], notes: [], banners: [], logged: [], setMs: 0, reply: () => ({ ok: true }), supervising: true };
  const body = [
    "let aisKoDrawn = [];",
    "const supervising = () => W.supervising;",
    // (with the source and the reason each order was handed - 21g - which the page sends as two request headers)
    "function cmd(p, b, iss){ W.sent.push({ p, b, iss }); return Promise.resolve(W.reply(p, b)); }",
    grab(PAGE21, "took"),
    "const flashNote = (m) => W.notes.push(m), showBanner = (m) => W.banners.push(m);",
    "const logClient = (k, d) => W.logged.push({ kind: k, data: d });",
    "const fmtDist = (m) => (Math.round(m * 10) / 10) + ' m';",
    "const setMsNow = () => W.setMs;",
    "const holdRadiusM = () => 2;",                 // her hold radius - the small-class boat's 2 m (2026-11-30)
    "const aisNearestPoly = (p, polys) => polys[0] || null;",
    "let planIntent = { why: [] };",
    decl("HOLD_RECERT_MS"), decl("holdDiscAt"), decl("holdDiscCeil"),
    grab(PAGE21, "koWithAis"), grab(PAGE21, "holdClearAt"), "async " + grab(PAGE21, "holdDiscTick"),
    "return { tick: holdDiscTick, setAis: (l) => { aisKoDrawn = l; }, HOLD_RECERT_MS };",
  ].join("\n");
  const nogo = { ready: true, ko: OPENW, frame: fr, buffer: 3 };
  const M = new Function("nogo", "holdClearM", "aisAvoidKeepouts", "holdMarginM", "W", body)(
    nogo, H.holdClearM, (k) => k, H.holdMarginM, W);
  const realNow = Date.now;
  let clock = 1_800_000_000_000;
  Date.now = () => clock;
  try {
    const hp = fr.fromEN(0, 0);
    const s = { run: "running", armed: true, estop: false, run_seq: 4, home_following: false };
    const st = { holding: true, hold: { lat: hp.lat, lon: hp.lon }, hold_clear_m: 497 };   // open water: the cap less the buffer
    const step = async () => { clock += M.HOLD_RECERT_MS + 1; await M.tick(s, st); };
    const took = () => { const x = W.sent[W.sent.length - 1]; if (x) st.hold_clear_m = x.b.hold_clear_m; };   // the vessel took it
    await step();                                                   // open water, nothing near
    const nOpen = W.sent.length;
    M.setAis([hullAt(41)]); await step();                           // FRIGGA moors 41 m east of her point
    const first = W.sent.slice(), firstNote = W.notes[W.notes.length - 1] || ""; took();
    // AT ONCE AGAIN, WITH A REAL REASON TO SEND - she has closed to 30 m (a 27 m disc, far outside the band): only the
    // pace holds it back. (The first draft ticked again with nothing changed, and the band sent nothing paced or not -
    // the mutation that removed the pace survived it.)
    M.setAis([hullAt(30)]);
    const n0 = W.sent.length; await M.tick(s, st); const paced = W.sent.length - n0;
    M.setAis([hullAt(41)]);
    M.setAis([hullAt(40.6)]); const nH = W.sent.length; await step();                  // she shifts 0.4 m: inside the band
    const band = W.sent.length - nH; M.setAis([hullAt(41)]);
    W.setMs = 0.9;                                                  // a 1.75 kn set: 18 m, and her 2 m radius - 20 m
    M.setAis([hullAt(10)]); await step(); took();                   // she closes to 10 m: CROWDED
    M.setAis([hullAt(8)]); await step(); took();                    // and 8 m: said once, not again
    const crowded = W.banners.filter(x => /HOLD POINT CROWDED/.test(x)).length;
    M.setAis([]); await step(); const backTo = W.sent[W.sent.length - 1].b.hold_clear_m; took();   // she leaves
    const backWho = W.sent[W.sent.length - 1].iss;                  // (21g)
    const backNote = W.notes[W.notes.length - 1] || "";
    check("21. a contact that moors in the water round her hold point SHRINKS the disc the vessel holds - to her less the buffer, sent with a note naming her, said and logged - where open water sent nothing; and it is paced, not re-sent every frame",
          nOpen === 0 && first.length === 1 && first[0].p === "/api/cmd/hold_clear"
          && Math.abs(first[0].b.hold_clear_m - 38) < 0.6 && /FRIGGA/.test(first[0].b.note)
          && /HOLD DISC RE-CERTIFIED: 3[78](\.\d)? m clear round her hold point \(was 497 m\)/.test(firstNote)
          && W.logged.some(e => e.kind === "hold_disc" && e.data.by === "contact" && e.data.mmsi === 338000001) && paced === 0,
          "open water sent " + nOpen + "; first " + JSON.stringify(first.map(x => [x.p, x.b])) + "; note '" + firstNote.slice(0, 110)
          + "'; at once again sent " + paced);
    check("21f. ... and a contact's hull shifting 0.4 m is inside the band: nothing re-sent (a moving hull would otherwise be a stream of discs) - and the page's state handler asks this tick every frame, beside the routed re-approach",
          band === 0 && /reapproachIfSetOff\(s, st\);[^\n]*\n\s*holdDiscTick\(s, st\);/.test(PAGE21),
          "0.4 m shift sent " + band + "; the state handler "
          + (/reapproachIfSetOff\(s, st\);[^\n]*\n\s*holdDiscTick\(s, st\);/.test(PAGE21) ? "calls holdDiscTick" : "does NOT call holdDiscTick"));
    check("21b. ... and a disc under the working margin a hold point needs in the set (18 m in 1.75 kn, measured from the edge of her 2 m disc: 20 m) is said ONCE as a CROWDED hold point - moving it is the operator's",
          crowded === 1 && /under the 20 m a hold point needs/.test(W.banners.find(x => /CROWDED/.test(x)) || ""),
          "CROWDED said " + crowded + " time(s): " + JSON.stringify(W.banners.map(x => x.slice(0, 120))));
    // THE CEILING: a new hold (a new run) whose planned disc is 50 m in the same open water
    s.run_seq = 5; st.hold_clear_m = 50;
    const nC = W.sent.length; await step(); const ceilIdle = W.sent.length - nC;
    M.setAis([hullAt(41)]); await step(); took();
    M.setAis([]); await step(); const ceilBack = W.sent[W.sent.length - 1].b.hold_clear_m; took();
    check("21c. ... and when she leaves the disc comes BACK - to the one the hold began with and no wider: 497 m for a hold certified at 497, 50 m for one certified at 50 (the open water round it is not a certificate)",
          backTo === 497 && /may drive straight back within it again/.test(backNote) && ceilIdle === 0 && ceilBack === 50,
          "back to " + backTo + " ('" + backNote.slice(-60) + "'); a 50 m hold in open water sent " + ceilIdle
          + " at first, and came back to " + ceilBack);
    // NO AUTHORITY: a view-only tab, a disarmed console, a moving home - and a boat not holding
    const nA = W.sent.length;
    W.supervising = false; M.setAis([hullAt(41)]); await step(); W.supervising = true;
    s.armed = false; await step(); s.armed = true;
    s.home_following = true; await step(); s.home_following = false;
    st.holding = false; await step(); st.holding = true;
    check("21d. ... and nothing is sent without the authority to send it: a view-only tab, a disarmed console, a hold that chases a moving home, or a boat not holding",
          W.sent.length === nA, "sent " + (W.sent.length - nA) + ": " + JSON.stringify(W.sent.slice(nA).map(x => x.b)));
    // A REFUSAL: nothing of its own said, and tried again after the pace
    W.reply = () => ({ ok: false, refused: true, error: "the vessel is not station-keeping" });
    s.run_seq = 6; st.hold_clear_m = 497; W.notes = [];
    const nR = W.sent.length; await step(); await step();
    const tries = W.sent.slice(nR).filter(x => x.p === "/api/cmd/hold_clear").length;
    W.reply = () => ({ ok: true });
    check("21e. ... and a REFUSED re-certification claims nothing - no RE-CERTIFIED note - and is tried again after the pace, not given up",
          tries === 2 && !W.notes.some(n => /RE-CERTIFIED/.test(n)),
          "tries " + tries + ", notes " + JSON.stringify(W.notes));
    // 21g. WHO GAVE IT (2026-12-13, the plan of 2026-12-12): the disc is the console's own upkeep of her hold - "hold" - and
    // its reason says the meters and what changed them: a contact in it, the water opened again, the chart's clear water
    // shrank. Never the contact's name or number, nor the feature's: the BODY's note still names her (21, as it always
    // has - it is the vessel's), but the reason recorded beside every order is the order's. The chart's case is its own
    // scene: a fresh hold, no contact, a charted pile 30 m east of her point.
    s.run_seq = 7; st.hold_clear_m = 497; M.setAis([]);
    const pileR = [{ e: 30, n: -2 }, { e: 34, n: -2 }, { e: 34, n: 2 }, { e: 30, n: 2 }];
    nogo.ko = { ...OPENW, polys: [{ ring: pileR, bb: bbOf(pileR), kind: "a pile" }] };
    const nK = W.sent.length; await step(); const chartSent = W.sent.slice(nK); nogo.ko = OPENW;
    const discWhy = /^the disc round her hold point re-measured, (\d+) m: (a contact in it|opened again|the chart's clear water shrank)$/;
    const whoOf = (x) => (x && x.src === "hold" && discWhy.exec(x.why || "")) || null;
    check("21g. ... and every disc says the console gave it as the upkeep of her hold, with the meters and what changed them - "
          + "a contact in it (38 m), the water opened again (497 m), the chart's clear water shrank (a charted pile, no contact) - "
          + "never the contact's name or number, nor the feature's",
          !!whoOf(first[0].iss) && /^3[78]$/.test(whoOf(first[0].iss)[1]) && whoOf(first[0].iss)[2] === "a contact in it"
          && !!whoOf(backWho) && whoOf(backWho)[1] === "497" && whoOf(backWho)[2] === "opened again"
          && chartSent.length === 1 && chartSent[0].p === "/api/cmd/hold_clear" && !!whoOf(chartSent[0].iss)
          && whoOf(chartSent[0].iss)[2] === "the chart's clear water shrank" && +whoOf(chartSent[0].iss)[1] < 497
          && W.sent.every((x) => x.iss && x.iss.src === "hold" && !/FRIGGA|338000001|pile|AIS/.test(x.iss.why)),
          JSON.stringify({ first: first[0] && first[0].iss, back: backWho, chart: chartSent.map((x) => x.iss) }));
  } finally { Date.now = realNow; }
}

check21().catch(e => check("21. the hold disc re-certified while she holds", false, "the check CRASHED: " + e.message))
  .then(() => {
    console.log(fails ? "\n" + fails + " CHECK(S) FAILED (" + ran + " ran)"
                      : "\nall checks passed (" + ran + ")");
    process.exit(fails ? 1 : 0);
  });
