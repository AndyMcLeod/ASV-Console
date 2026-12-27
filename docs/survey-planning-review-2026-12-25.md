# Bounded survey planning: code review and plan

2026-12-25. The code reviewed is master at `86ae5b2`. Line numbers are in `static/asv.html` unless a file is named.

## 1. How the review was made

Four reviewers each read one part of the code from end to end: the operator's sequence and the cards it is spread over,
the pattern geometry and Punch Out, the saving of the area, the list, the tiles and the plan, and Upload, the run and the
work done on every frame. Nothing was changed and no suite was run. The findings were then checked against the code a
second time. Each finding below is marked **checked** where the second reading confirmed the lines it rests on, and
**reported** where it stands on the first reviewer's reading alone. No finding was reproduced in a running console, and
only two timings were measured. Section 9 lists what was not read.

Severity is **high** for a wrong plan, lost work or a motion nobody ordered, **medium** for a function that fails or
misleads, and **low** for the rest.

## 2. Summary

The geometry is sound in the main. The line count, odd rings, a failed punch and the join checks all hold, and no path
was found that sends the wrong part of a plan or credits a line to the wrong survey. The console's store is carefully
built.

The trouble is in four places.

1. **Run all tiles, which landed today, has three faults that matter** (section 3). It can start her out of a hold the
   guard put her in near HOME, it can send a tile with no count, and a Stop or E-STOP pressed in another window does not
   turn it off. It should stay off until they are mended.
2. **Work is lost without a word.** A page that has had one save refused never saves again and says so once. A punch can
   finish against a drawing that changed while the chart was read. Several buttons discard a punch or an area with no
   question.
3. **Nothing holds the sequence.** The steps sit in five places and two windows, in an order that is not the order they
   are done in, and what to do next is said by whichever of six hint lines and one banner wrote last. Only the Tiles card
   works out the one next step from how things stand.
4. **The cost grows with the square of the plan.** Each frame draws and measures every line of every tile, each save
   sends the whole plan, and Punch Out walks every line at a 2 m step whatever the water. A faster machine hides this
   until the plan grows.

## 3. Run all tiles: mend first

| # | Finding | Severity | Status |
|---|---|---|---|
| T1 | **She can be started out of a guard hold.** `tileRunNow` (18615) reads a boat that is running, holding and on behavior `hold` or `escape` as idle. Within 150 m of HOME with fuel in hand the count runs and the next tile is uploaded and started over the guard's hold, again every 60 s. Away from HOME the same misreading marks the tile part surveyed and turns the option off, with a reason that is not the cause. The end-of-plan chain has a list of behaviors for this (`CHAINABLE_BEHAVIORS`, 29668); Run all tiles has none. | high | checked |
| T2 | **A tile can be sent with no count.** The count's due time is dropped only on a wait and at a send (18816). Armed at HOME and then overtaken by a Start or Go-To of the operator's, it is long past when she next lies at HOME, and the tile goes at once. | medium | checked |
| T3 | **A stop from elsewhere does not turn it off.** The option watches a counter of presses made on this page (18784, 18829). A Stop, Pause or E-STOP from another window or PC, or a stop of the console's own, leaves it on. After an E-STOP is cleared and she is armed, the count starts again. | high | checked |
| T4 | **A far tile cannot be sent.** The way out by passage is closed to an automatic upload (32186), so a tile more than 50 km from her is refused and the option goes off. The check written for that case (18844) is never reached. | medium | checked |
| T5 | It does not wait for a plan the operator staged by hand, a staged passage or a Continue in hand, and its send does not check that the plan aboard is still its own (18829). | medium | reported |
| T6 | One refusal ends the whole sequence, where a refusal for her being under way back onto station would pass in seconds. | low | reported |
| T7 | No preflight is asked per tile (18849). This may be what is wanted. | low | reported |

## 4. The sequence and its cards

### 4.1 The sequence as it is

| Step | Control | Where it lives |
|---|---|---|
| 1 | Survey tab | Path planning card |
| 2 | Bounded | Survey tab, Pattern section |
| 3 | Draw, Close or Import the area; the area list | Area row (a second Draw is on the card's head) |
| 4 | Start corner, Align, Inverted, Spacing, Direction | Pattern section, above the Area row |
| 5 | Max depth | Pattern section |
| 5 | Min depth, Water, Buffer, keep-outs | Route rules, at the foot of the card |
| 6 | Lead and turns; Start and Duration | two more folding sections |
| 6 | Survey, Turn and Transit speeds | Engineering card |
| 7 | Punch Out, then clearing blocked lines | below those sections |
| 8 | Add to plan | beside Punch Out |
| 9 | The survey table and its row buttons | the top of the Survey tab |
| 10 | Tile | Area row |
| 11 | Plan all tiles, Upload tile, Start tile, Run all tiles | Tiles card |
| 12 | End of plan | another foot section of the card |
| 13 | Arm, Upload, Start, Continue | command bar, chart window only |

The chart, the command bar, every question and the DRAWING tag are in the chart window alone. The cards may be in the
controls window.

### 4.2 Findings

| # | Finding | Severity | Status |
|---|---|---|---|
| S1 | **A question asked from the controls window appears only in the chart window**, and nothing in the controls window says one is waiting. There is one question box (`guiConfirm`, 31857): a second question replaces the first, which is never answered, and a button that set a busy flag before asking stays dead until a reload (Tile at 18380, a row's Go-To at 17111). In the simulator most questions are skipped, so this bites the ones always asked: Tile, Run all tiles, edit, Punch all. | high | checked |
| S2 | **`resetPattern` hides whatever banner is standing** (16219). Add to plan, Reset, a load from the list, an edit and every step of Punch all run it. The only notice that the plan is not being saved goes with the next press. | high | checked |
| S3 | **Add to plan is live for a pattern that was never punched** (`punchRefusal`, 16303; 16094). The lines go in as drawn, with no turns, and the row says so only in its tooltip. This is the documented design. It is also the one order the page never enforces. | high by consequence | checked |
| S4 | **Edit, Punch all and Invert replace the card's area with nothing** when that area is not closed, or is kept while the switch is on Pattern (`applySurveySettings` 16736, `withCardKept` 17163, `surveySettingsNow` 16716). The question is asked only if a pattern is drawn and names only the pattern. | high | checked |
| S5 | **The command bar's Upload always sends the first tile**, surveyed or not (32122; `sortieSplit`, `surveytiles.js` 499). | medium | checked |
| S6 | **Plan all tiles fails the tile already on the card** when the card holds no pattern (18899), which is the case after a reload, a Reset or Punch all. Pressing again repeats it. | medium | checked |
| S7 | **A reload keeps the area and loses the rest**: the start corner, spacing, direction, the punch, Inverted, Start and Duration, Max depth and struck runs (9022, 9108). The area comes back with no lines and nothing says why. | medium | checked |
| S8 | **A punch is discarded with no question** by Reset, the Pattern and Bounded switch (28657), the area's Clear (18217, which also deletes a drawn area for good), a one-area Import, Align, Max depth, the window, Spacing, Direction, a handle drag and CLR PLAN. Load, edit, Punch all and Tile ask first. | medium | checked in part |
| S9 | **A new area keeps the old pattern's corners.** `seedPatternFromBoundary` (17793) does nothing while a pattern exists, and the area's Clear does not reset it, so an area drawn or imported elsewhere is filled from handles that may be off the screen. | medium | checked |
| S10 | **The Area row's hint is written at six events and never brought up to date.** It names a tile that is no longer on the card, or says every area is in the plan after one was deleted. | medium | reported |
| S11 | The Area row's buttons carry no state. Draw on a closed area lights and does nothing. Start has no tooltip saying why it is off. | low | reported |
| S12 | A tile's corner can be dragged, which opens a gap beside its neighbor. After a reload the dragged card is no longer the list's and Add to plan makes a survey that is no tile. | medium | reported |
| S13 | Tile and Plan all tiles check, after their question, that the list and the ring are the same objects, and nothing of what changed inside them (18415, 18887). | low | reported |
| S14 | One banner carries instructions, results and refusals, each replaced by the next. | medium | checked |

### 4.3 Why the flow is hard to follow

- The steps are in five places and two windows, split by kind of control and not by step.
- The order on the card is not the order of work: the result is at the top, the pattern above the area it fills, and
  Punch Out below two folded sections.
- No one thing holds where the operator stands. Each step reads loose variables, and the next step is free text.
- One card does four jobs with the same fields: a new drawing, the edit of a survey, the description of a survey, and
  the scratch space of Punch all and Plan all tiles.
- "The area on the card" may belong to a drawing, a row of the list or a survey being edited, told apart by whether two
  arrays are the same object.
- The same word means different things: Draw (two buttons), Clear (six things), Load and Show (one action), Shortest and
  Shortest run, Inverted and Invert, Go-To the tab and Go-To on a row, Continue (three controls), Upload (three).
- What is kept is split three ways: the plan on the console, the list in a second file, and the pattern, the punch and
  the progress in the page or one browser.

## 5. Pattern geometry and Punch Out

| # | Finding | Severity | Status |
|---|---|---|---|
| G1 | **A punch does not notice the drawing changed while the chart was read.** The pattern is taken at entry (26863), the chart read is awaited (26877), and the lines are read after it (26965). Only the button is disabled. A corner dragged, or a Direction or Spacing typed meanwhile, gives new lines cut against the old read, clear where nothing was read, ordered by the old direction, and offered for Add to plan. The read in boxes checks for this (26876); the model's read does not. Upload's router is a backstop. | high | checked |
| G2 | **Lines through squares the chart could not be read over are said on one path only.** The read in boxes reports them (27726). The model's read summarizes them as clear. | medium | reported |
| G3 | **Plan all tiles and Punch all add such a punch unseen** (18900, 17153). Its notice is a banner replaced by the next tile's, and the survey is recorded as punched. | medium | reported |
| G4 | Lines are laid in one flat frame (9872) and ordered in another (27177). On a large area two lines share a number or a number is skipped: broken runs and extra hops, never a clearance. | low | reported |
| G5 | **An area's holes cut the lines only.** Leads, turns and hops may cross a hole (26851, 27142). A charted island is kept clear by the chart; an operator's own no-go patch is not. | medium | reported |
| G6 | Add to plan does not count waypoints. A survey over the Upload limit is punched, added and saved, and refused only at Upload. The append (17693) could throw past about 100,000 waypoints, leaving lines with no survey record. | low | checked in part |
| G7 | With a buffer under about 1 m the 2 m step (19954) can step over a charted line of no width. No shipped vessel file was checked for so small a buffer. | low | reported |
| G8 | One refused reversal can run 60 or more full turn ladders with no pause (27539), far over the 100 ms slice. The guard and the heartbeat wait on the same thread. | medium | reported |
| G9 | On the model's read the clip does not hand the page back at all (27065). | medium | checked |
| G10 | A punch that ended for no chart, or threw, is taken as finished and may be run up to six more times (14960). | low | reported |

Found sound: the line count, a NaN corner, an empty ring, clockwise and self-crossing rings, a throw in mid-punch, the
serializing of punches, and Add to plan waiting out a punch in hand.

## 6. Saving, the area list and the tiles

| # | Finding | Severity | Status |
|---|---|---|---|
| D1 | **A page that has had one save refused never saves again.** The flag is set in one place (9033) and cleared nowhere. Take over reloads the plan (35252) and leaves it set, so the window in charge saves nothing and says nothing. Upload still works, so she flies surveys the console never stored. | high | checked |
| D2 | **PLAN NOT SAVED is one banner**, with no standing mark and no timed retry. An edit refused for a held file stays unsaved until the next edit. | medium | checked |
| D3 | A save whose answer is lost leaves the page one revision behind, and its next save is refused as a change from elsewhere. | medium | reported |
| D4 | **Which tile is surveyed is kept in one browser** (11426). Another browser or PC shows every tile as planned and Run all tiles would fly tile 1 again. Coverage is credited only between two frames the page saw less than 40 m apart (11414), so a stall of about 11 s leaves a hole that is never closed, the tile reads part surveyed for good, and nothing lets the operator mark it done. Two windows overwrite one another's record. | high | checked |
| D5 | **Importing the same file again drops every tile cut from that list** (18945) and leaves their surveys in the plan. Three of the page's own messages advise that import. Tiling again then plans the same water twice. | medium | checked |
| D6 | Tile again leaves the surveys of the old cut in the plan and offers nothing to remove them. | medium | reported |
| D7 | **Tile again is refused for a cut of about 100 tiles or more**: the tiles about to be replaced are counted with the new ones (18397, 18401). | medium | checked |
| D8 | A survey number is used again after the highest-numbered survey is deleted (17707), and a break-off record is not removed with its survey or by CLR PLAN. Continue could then offer a deleted survey's remainder under a new survey's name. | medium | checked in part |
| D9 | Deleting a waypoint or a line in WPT mode matches by position across the whole plan (27971, 27974). An area added twice loses the same line's waypoints in both. | low | checked |
| D10 | A plan whose survey grouping does not hold is folded into one survey on load, and the next save writes that over every survey record with no backup. No page path that breaks the grouping was found. | medium | reported |
| D11 | Two chart windows and the list: a state from a window holding the old rows is accepted, and the tiles drop out of the order. The list has no revision. | medium | reported |
| D12 | A list the console refused is not sent again, and surveys tagged with it are saved regardless. | low | reported |
| D13 | The lines record (`client:survey_lines`) is written once per pause, not per run, and not per tile under Run all tiles (35526). | medium | checked |
| D14 | After a reload in mid-run the corners that Upload certified only at the slow speed are flown at the role speed. The guard still watches. | medium | reported |
| D15 | Smaller: no save as the page closes, a temporary file left by a failed write, backups five changes deep that Plan all tiles rotates through, and no size cap on a hand-made request. | low | reported |

Found sound: the console's atomic writes and its lock, an unreadable plan set aside and never read as empty, the list
import rolled back whole, the read-only port, and every limit the same on the page and the console.

## 7. Efficiency

N is the lines in the whole plan, S its surveys, W its waypoints.

| # | Finding | Cost | Status |
|---|---|---|---|
| E1 | **The clip samples every line at 2 m** (19954). A large area is about 7.5 million clearance tests. The clearance at a sample is already known (`clearanceM`), so the walk can jump by it and finish each crossing at the fine step. This is the largest single saving. | total line length / 2 m | checked |
| E2 | The channel cuts sample every line at 5 m, test every sample against every channel with no index, and sample again per channel, all before the punch first hands the page back (`routing.js` 5606-5676). | channels x samples | reported |
| E3 | The chart is read over the box of the unclipped lines (19790). For lines at 45 degrees that is up to four times the water, and it can push an area into the read in boxes. | up to 4x chart tiles | checked |
| E4 | An unchanged drawing is rebuilt about five times per render, and its key strings on every mouse move of a drag (28207). | corners x 5 per frame | reported |
| E5 | **Every frame draws every line and waypoint of every tile**, in view or not, and `lineSetKey` compares all N lines once per line drawn (10838). Measured: 19 ms a frame at N = 1,000. | N squared per frame | checked |
| E6 | **The survey table is rebuilt every frame, shown or not**, with the figures and progress of every survey worked out before the test that nothing changed (16868). | S x N per frame | checked |
| E7 | The Tiles card's rows are worked out three to five times a frame while Run all tiles is on. | S x N, several times | reported |
| E8 | `routeSpeedKeys` walks the whole plan for a route that is one tile, and the fuel projection (every 10 s) and the closest-approach track bypass its memo. Measured: 490 ms at N = 1,000, a freeze every 10 s. | about 8 N squared | checked in part |
| E9 | **The whole plan is sent, parsed, walked, written and logged at every edit.** Fifty-four planned tiles are 8 to 40 MB a save, Plan all tiles saves once per tile, and the console serializes the plan five or six times per save. A save record over 4 MB can overflow the recorder's queue and raise NOT RECORDING. | W per edit; W squared over a batch | reported |
| E10 | The direction search runs 180 full clips on the page's thread and pauses only between bearings. | 180 clips | reported |
| E11 | Smaller: the whole route summed three times a frame, the Lines card at N squared when open, coverage rewritten whole every 5 s, both keep-out models rebuilt per punch, and every mirrored card serialized at each change. | | reported |

## 8. The plan

Each step lands as the project's rules ask: a test proven by mutation, the manuals in the same commit, one hook run. The
steps are in the order recommended. The sessions are a guide to size, at one or two steps per hook run.

**Step 1. Run all tiles made safe (T1 to T5).** At rest means the run is idle, or she is holding at the end of a way she
was sent; a guard hold, an escape and a passage hold are waited through. The count is dropped whenever it is not being
counted. The option goes off on the frame's own evidence of a stop or an E-STOP, whoever gave it. A far tile turns the
option off in words, since Start asks about a passage every time. It waits for another command in hand. This step has
landed; T6 and T7 are left for step 6.

**Step 2. Nothing lost without a word (D1, D2, D3, S2, S14, G1, S4, S8).** A loaded plan clears the refused-save flag; a
red PLAN NOT SAVED pill stands while the page holds an unsaved edit, with a timed retry. Notices that must stand get a
place of their own that no reset or later banner clears. A punch is dropped if the drawing changed while the chart was
read. One rule, in one function, for every press that discards a punch or an area: ask, and name what goes. Two sessions.
This step has landed, with two things left as they were. The one banner (S14) still carries instructions, results and
refusals: PLAN NOT SAVED has a place of its own now and a reset of the pattern leaves other warnings standing, and the
rest belongs with step 4's steps strip. And a change of Spacing, Direction, Align, Max depth or the survey window, a
handle drag and the Pattern and Bounded switch still drop a punch without a question (S8): the pattern and the area
stay and one press makes the punch again, so a question on each would cost more than it saved. That is the
operator's to change.

**Step 3. Tiles that keep their record (D4, D5, D6, D7, S5, S6, D13).** The console keeps which surveys were flown,
beside the plan, and the page writes it. A tile can be marked surveyed or not by hand. Tile again counts only what it
keeps, and offers to remove the old cut's surveys that were not flown. A second import of a file keeps its tiles. Upload
on the command bar sends the next tile not surveyed. Two sessions.
This step has landed. The record is `mission.json.coverage.json`, read and written at `/api/coverage`; a browser's own
record goes to a console that holds none, so nothing recorded before is lost. Plan all tiles no longer fails the tile
on the card that has no pattern (S6), and the lines record is written at every pause with lines run since the last
(D13). Left as they were: Clear on a survey's row still asks nothing, and a different file imported does not carry
another file's tiles.

**Step 4. One place that holds the sequence.** This is the answer to "unclear and spread across too many cards". The
operator's direction, given on reading this plan: survey planning becomes a card of its own, and Go-To, Transit and
Passage stay together on the Path planning card. The proposal, for discussion before any of it is built:

- A **Survey card** with its own button, made first as a move in which every control keeps its id and nothing changes
  in behavior. It holds the area and the area list, the pattern, the leads and turns, the survey window, the survey
  table and the waypoint editing of a punched plan. Route rules and End of plan stay with Go-To, Transit and Passage.
- A **steps strip** at the top of the Survey card, worked out from how things stand as the Tiles card's is: Area, Lines,
  Limits, Punch Out, Add to plan, then Upload and Start or Tile. Each step shows done, next or blocked with the reason
  in a sentence, and the next step carries the one button to press.
- The card **laid out in that order**, with the survey table moved below the steps.
- The **limits that shape a punch gathered** in the Limits step: Min and Max depth, Buffer and the survey speed, which
  are on three cards now. The controls stay where they are as well, so nothing an operator knows moves away.
- **Upload and Start for the survey on the card itself**, so the whole sequence can be done in the controls window, and
  a question asked in a window is answered in that window (S1).
- The **pattern, its settings and its punch kept through a reload** (S7), and a new area given a new pattern (S9).
- **One word for one thing**: the list of section 4.3, settled with the operator before any label changes.

**The operator's answers to decision 4, 2026-12-26** ("1. Yes. 2. Yes. 3. No."). The Search patterns move to the Survey
card as a second kind of pattern. The Tiles card stays a card of its own. Min depth, Buffer and the keep-outs are NOT
shown on the Survey card's Limits step: they are set in Route rules and nowhere else. So the fourth point above
changes: the Limits step holds Max depth and the survey speed, and (this part is a reading of his answer, his to
correct) says in a line where the other three are set, since they still shape a punch.

Three or four sessions, the first of them a mock-up to agree on.

**Landed, the mock-up and the first session, 2026-12-26** (`e182211`, merged to master from `feat/survey-card`). The mock-up was shown and the
operator's word was "Build this layout". The Survey card is on the page: the Survey, Search and Waypoints tabs moved to
it with every control's id kept, `SURV` on the button column, a Draw and a fold of its own, and the Survey tab in the
order worked (1 Area, 2 Lines, 3 Limits, 4 Punch Out, 5 Add to plan, the surveys in the plan last). The Limits section
holds Max depth and a line that names the Min depth, the Buffer and the survey speed in force and where each is set.
The Survey card stands at the chart's left edge and the Path planning card to its right, since the Survey card is the
tall one and its foot lay under the Alerts card in the other order. Nothing a control does has changed. **Still to
come in step 4**: the steps strip with its one next action, the Kind row (Bounded, Pattern, Search) in place of the
Survey and Search tabs, Upload and Start on the card, a Survey kn control on the Limits section, the Waypoints tab as
Edit lines, the pattern kept through a reload (S7), a new area given a new pattern (S9), and one word for one thing.

**Landed, the steps strip, 2026-12-26** (branch `feat/survey-steps`). Six steps at the top of the Survey tab, each
done, todo or the step to take, with one sentence and one button that presses the card's own control for it
(`static/js/surveysteps.js`, `tests/survey_steps.js`). Upload and Start are pressed from it, behind the command bar's
own gates, so that point of the list above is met by the strip. Still to come: the Kind row, the Survey kn control,
Edit lines, S7, S9, S1 and one word for one thing.

**Landed, the Kind row, 2026-12-26** (branch `feat/survey-kind`). `Kind: Bounded | Pattern | Search` under the card's
head, in place of the Survey and Search tabs and the switch inside section 1; Waypoints is a button on the head until
it becomes Edit lines (`surveyKind`, `tests/path_card.js` 1h-1m). An independent review of the row before its merge
confirmed 21 findings, and the branch's second commit answers them: the survey's own kind is outlined while Search or
Waypoints shows, the head holds its longest words on one line, the row is written after a plan loads, a button on a
card's head shows its own tip, and the instructions that still named a tab or the switch are corrected
(`tests/path_card.js` 1n-1p and 14c, `tests/ui_tooltips.js` 19-19f). A second review, of those fixes, found no fault in
the page and ten things in the new checks and their words: six faults the checks let through, each given a check that
fails on it (`tests/path_card.js` 1n-1p, `tests/ui_tooltips.js` 7b and 19g-19i, `tests/plan_save.js` 5b2), and four
sentences, put right. A last check, of what that second round changed, found twelve more of the same two kinds and
none in the page: five gaps in the checks, three of them places where the tooltip suite's stand-in page was unlike a
browser (`tests/ui_tooltips.js` 19j, 19k and 20, `tests/path_card.js` 1o and 1p), and seven sentences. With them,
`tests/boundary_file.js` 5d, which the row's commit left passing only where the page has LF line ends, takes a
checkout's CRLF as well. Still to come: the Survey kn control, Edit lines,
S7, S9, S1 and one word for one thing.

**Landed, the survey speed on the card, 2026-12-27** (`bdfc0f7`, merged to master from `feat/survey-kn`). Survey kn is
in the Limits section under Max depth, as in the mock-up, and it stays on the Engineering card as well, so nothing moved. The two are one setting:
either field sets the plan's one survey speed and both show it. Setting it where a survey is planned made one thing
worth saying, since the speed is the whole plan's and a change is ordered at once: while she is under way on the
survey, a note under the field says that a change also reaches the lines she is running (`tests/speed_knots.js` 3e-3g,
`tests/path_card.js` 13c, `tests/survey_steps.js` 3e, 4f and 5e). Trying it in the controls window showed an older
fault, mended with it: a card there stood still for as long as one of its fields kept the focus, which a list does
after every pick (`tests/ui_tooltips.js` 18b-18g). Still to come: Edit lines, S7, S9, S1 and one word for one thing.

**Landed, the card kept through a reload (S7), 2026-12-27** (`fdbe8f2`, merged to master from `feat/pattern-reload`). The console keeps the pattern
on the card, its settings, the runs struck off and its punch, beside the plan, and the page puts them back when it is
loaded again, when the console is restarted and when another window takes over. The punch comes back as it was made, and
only where nothing it was cut by has changed; otherwise the pattern comes back without it, and the note and Add to plan
say why (`static/js/cardkeep.js`, `tests/card_keep.js`, `tests/card_store.py`). A pattern worked in a window is never
replaced by an older copy. Trying it with a restarted console showed that every restart threw the punch away before the
tide station had been read; it is kept through that now, and judged by the first reading. Still to come: Edit lines, S9,
S1 and one word for one thing.

**Step 5. The cost taken out (section 7).** In order of return: the clip's step (E1), the plan drawn to a layer of its
own and a version number on the plan's lines (E5, E6, E7, E8), the plan saved one survey at a time and logged by digest
(E9), the chart read over the area (E3), the channel cuts (E2), the direction search (E10). Each is measured before and
after on this PC, and the page's results must not change. Three sessions.

**Step 6. The rest.** G2, G3, G5, G8, G10, D8 to D12, D14, S10 to S13. Two sessions.

### Decisions that are the operator's

1. **Should Add to plan be refused for a bounded survey that was never punched?** Recommended: yes, with the un-punched
   add kept behind a question for the operator who wants the lines as drawn.
2. **Should an area's holes keep the turns and hops out as well as the lines (G5)?** Recommended: yes.
3. **Where is the record of surveyed tiles kept?** Recommended: on the console, beside the plan.
4. **The Survey card's edges.** Do Search patterns move to it as a second kind of pattern (recommended), or stay with
   Go-To, Transit and Passage? Does the Tiles card stay a card of its own (recommended, since a tiled area can list 50
   rows or more), or become a section of the Survey card? Are Min depth, Buffer and the keep-out switches shown on the
   Survey card's Limits step as well as in Route rules (recommended), or moved?
5. **Does Run all tiles ask the preflight once at turn-on, per tile, or never (T7)?** Recommended: once at turn-on.

## 9. What was not read

The clearing of blocked lines, the deferred lines and the tide cut, the turn shapes in `core_turns.js`, the channel
corridor builders, the import file parsers, Refly, the resume of a held survey, the passage out to a far survey, and the
guard's own cost per frame. Two chart windows editing one plan was read only for the area list.
