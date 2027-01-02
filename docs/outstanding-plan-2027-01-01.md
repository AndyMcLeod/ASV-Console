# Outstanding items: review and plan, 2027-01-01

## 1. What this is

On 2027-01-01 the operator asked whether anything was outstanding for the application. The answer was a list made
from the project's notes, its two open plans, git and GitHub. He then asked: "Review your response and generate a plan
to address all these issues one at a time with commit, merge push. Go for critical first. Then iterate."

This file is that review and that plan. It is kept up to date: the commit that lands an item changes the item's State
here.

## 2. How an item lands

One item is one topic and one commit. It lands as the project's rules ask: a check that fails on the old code, proven
by mutation; the manuals, the README and the hook's advice in the same commit; a handoff entry at the top of
`HANDOFF_ARCHIVE.md` and a line in `CLAUDE.md`; every suite of the hook passing. It is then merged to master and
pushed, on the operator's word above. That word covers the items of this plan and nothing else. A Markdown-only commit
after it names the work's commit and the hook's run.

Three rules for what does not fit that.

- **An item that is no fault** is struck off here with the evidence, in a Markdown-only commit. Several items below
  are suspicions that no one has shown failing. Each is shown failing first, on a check, before anything is changed.
- **An item that needs a decision** is built on the recommendation written beside it. The decision stays the
  operator's, and each is made one line to change.
- **An item that needs his word before it can be done at all** waits for it and is passed over meanwhile: something
  deleted, something posted in his name, something of his read. Section 7 lists them.

**From 2027-01-02, small items land together.** A hook run takes about 47 minutes on this PC, and the operator, asked
whether the small items should share one, said "yes, group them." Small items that touch different things land three or
four to a commit. An item that changes how she steers, or what she keeps clear of, lands alone or with its own kind.
What an item turns up goes to the end of this list, unless it could put her in danger. The groups decided so far: 5, 48,
49 and 55; then 50 to 52; then 53 alone; then 7 to 10; and item 6's design by itself.

## 3. The review of the first list

What the first list said was right. It was short in five ways.

1. **It carried four suspected faults forward from the review of 2026-11-29. That review lists fifteen.** `CLAUDE.md`
   names four of them and the 180th meridian. Read against today's code, nine of the fifteen stand as that review left
   them and six could not be settled by reading. They are items 3, 5, 7, 8, 9 and 27 to 30. Items 31 to 33 are numbered
   findings that it and the two October reviews left open.
2. **It left out a belt that review closed only in part.** Under its finding 2 the cause was mended and the belt was
   left: a fallback route is returned without its clearance being asked (item 4).
3. **It left out what an older design still owes.** The second stage of `DEPARTURE_PARADIGM.md`, the way back
   alongside a berth, is not built (item 37). The open points of `MANUAL_ASSISTANT_PLAN.md` belong to the helper, which
   is a project of its own.
4. **It said the AIS feed had not been checked.** It has been now, and the fear was right (item 1).
5. **It could not vouch for items 11 to 13 of the plan of 21 December**, which it had not traced in the code. Each is
   traced before it is built (items 16 to 18).

It also left out the smaller notes that earlier handoffs marked "not checked" or "left as it was". They are gathered
in items 39 to 44.

## 4. The order

**Critical** means that she could be misled about what is round her, left unguarded, or planned through water she
must keep out of. Those come first. Then what loses work or a record. Then what has a person waiting. Then the two
plans already open, the smaller leads of the last review, the features, the checks that need a real browser, and the
housekeeping.

Within a group the order is the sure and the small before the large.

## 5. The items

State is one of: open, in hand, landed (with its commit), struck off (with why), or waits (with what for).

Items 48 to 62 were added after the plan was written: 48 and 49 were found while item 2 was built, 50 to 53 while item 3
was, 54 to 56 while item 4 was, and 57 to 62 while item 54 was. Each stands in its group, under a line that says so.

### A. Critical: misled, unguarded, or planned through a keep-out

1. **Water the AIS feed does not hear reads as a clear sea.** Open Waters hears only where its receivers are. Until
   2027-01-01 it also relayed AISHub's list, and Portsmouth Harbor, Delaware Bay and Lake Erie had vessels only from
   that list. Checked on 2027-01-01 through a scratch copy of the service, 80 s a box and no heartbeat box: Boston
   Harbor 25 vessels, ten of them under a minute old; Portsmouth Harbor, Delaware Bay and Lake Erie none at all. With
   the heartbeat box the console runs beside her own, such water reads as a live feed over an empty sea: the card is
   empty, the feed reads heard, and the guard reads clear. Built: the service serves how long each source has been
   hearing, and the console answers in every AIS area whether any vessel has reported within 10 nm of her in the last
   15 minutes while a source was hearing for all of that time. Where none has, the AIS card's status line says so, a
   run stands the amber bar as TRAFFIC NOT HEARD HERE with one banner for as long as her water stays unheard, a note
   says when a vessel is heard there again, and the record carries it. Said and recorded, and nothing commanded, as a
   silent feed is. The two numbers, the standing bar and the one banner are the operator's to change, and the
   handoff's entry says where. The cure is a receiver of the operator's own (section 6). State: landed 2027-01-01
   (`754aebf`).
2. **A supervision stand-down outlives a Stop and a Reset.** `Engine._clear_supervisor_hold` is called by Start
   alone, so the frame carries `supervisor_held` after the run it stood down is gone, and the page puts SUPERVISION
   LOST back over whatever else is said. Done is: the latch ends with the run it stood down, while a paused run that
   was stood down still refuses Start until it is released. Built: the run's own setter ends the latch whenever the
   run becomes anything but paused, and the page's note says whether she was released or the run was ended. State:
   landed 2027-01-01 (`82ca76f`).
3. **A keep-out shape with a corner that is not a number is taken as clear water.** Suspected on 2026-11-29 and never
   shown. `buildKeepouts` makes each ring with no check of its corners, and every comparison with a value that is not
   a number is false, so such a ring would block nothing. Done is: shown on a check; then such a shape is never read as
   clear water, and the model says what it met. Shown: the middle of an island with one such corner read as clear
   water with 50 m of room, and a corner written null became a corner at 0, 0. Built: every chart corner is read
   before anything is built from it; a damaged shape is kept from the corners that read; each gap in a keep-out is
   covered by a keep-out circle on the two corners beside it; the model counts what it met, and the page says it on
   the Nogo row, in the model's note, in the record and, for a damaged keep-out of a model in force, on one banner.
   A live page then showed the chart's drawing throwing on such a corner on every telemetry frame, so a chart read
   is made readable once where it enters the page and its chart worker. The cover is not a bound on where the lost
   corner was, which is why the operator is told. What it left is items 50 to 53. State: landed 2027-01-02
   (`ad6242b`).
4. **A fallback route is returned without its clearance being asked.** The belt left under finding 2 of the review of
   2026-11-29: `gateLegClear` returns its fallback as it is, and the leg is not counted in `insideStandoff`. Done is:
   the fallback asked at the clearance it was asked for, and counted. Landed as: a fallback that ships is asked
   under the gate's own law (`gateUnclear`), counted by the planners as a leg inside the standoff, and said by its
   cause on the banners, a drawn transit's among them. Nothing is mended by it. What it found is items 54 to 56.
   State: landed 2027-01-02 (`f3627c7`).
5. **A current value that is not a number is read as water.** Suspected on 2026-11-29 and never shown. The fill test in
   `currents.py` lets such a value through, and a fill written as a large positive number would be read as a current.
   Done is: shown on a check; then neither reaches her set. Landed as: one rule at each source of the stream, and
   `currents.py` left as it is. NOAA's files held no such value when read, so the fault was latent. State: landed
   2027-01-02 (`dcc79cb`).

Added while item 4 was built. Item 54 is measured, so it comes next in the order, before item 5. Item 55 comes
before item 6.

54. **A way out of, or into, a berth inside the buffer can pass inside the buffer of something else.** The search
    leads her out of such a berth by one straight leg, asked no nearer than 0.05 m all along it. In a set the
    standoff's re-gate gives every such route up, so the search's own route ships. Measured from a berth 1 m off a
    pier, with a row of piles 14 m out and a 3 m buffer: in calm water she is led round the row, and in a 19.5 m
    standoff the route that ships passes 0.71 m off a pile. Of 6,000 made-up berths with one to three piles near,
    49 routes out shipped inside the buffer in a set. Of 3,000 legs into such a berth, 30 did. Where the standoff is
    no more than the buffer, the buffer's own gate gives some routes up at its splice cap among piles close about
    a berth: 10 of 3,000, the one looked at 2.72 m off a pile. Since item 4 the plan says so and the banner
    warns, and the guard is what holds her. Done is: the route that ships keeps the buffer wherever a route that
    keeps it exists, or the command is refused with the reason; and a local track laid after the lane pass is
    asked again. Landed as: along a run only the features that block the endpoint itself are let off, by the gate
    and by the search's own leg; a gate given a floor leads a start inside it out as the floor's gate does; a
    berth the search's grid cannot see is led out on a fine grid; a berth with no way that keeps the buffer is
    refused, and the refusal says the buffer is why; a local track's legs are asked whole, and the route with a
    track in it is asked again. On 100 made-up berths and 30 at a charted harbor's docks no route breaks the law,
    and none of the made-up berths refused in calm water had a way. A way that exists and is not found is items
    59 and 60. What it leaves is items 57 to 62. State: landed 2027-01-02 (`85a05d2`).
55. **A passage says nothing of a section that lies inside the standoff.** The planners count such a section, and a
    Go-To, a return, a drawn transit and an Upload say it. A passage's sections are planned by the same planner, and
    nothing on the Passage tab, the banner or the record reads that answer. Done is: traced; then a passage says it
    where one of its sections is inside the standoff, and its record holds it. State: landed 2027-01-02 (`dcc79cb`).

Added while item 3 was built. None has been shown failing on a chart that was read. They come before item 6 in the
order.

50. **A corner that reads, and is far from the chart it came with.** A corner reads when it is two numbers on the Earth,
    wherever it lies. A keep-out ring with one corner hundreds of kilometers off is filed in every cell its box covers,
    and a wide enough box ends the filing in "Map maximum size exceeded" (`fileList`): the build throws, the page says
    the chart read failed, and nothing is routed. The circle over a gap between two corners far apart is filed the same
    way. Done is: shown on a check; then such a shape is said as damaged and the model is built. Shown: the build ended
    so once the list had been asked 64 times, and a corner written 0, 0 did it. State: landed 2027-01-02 (`414f7fe`;
    items 50, 51 and 52 in one commit).
51. **The console's own readers of chart corners.** The passage grid (`_tile_grid`) does arithmetic on each corner as it
    comes, and a corner that is not a number raises there. What catches that, and what the passage is told, was not
    traced. And the console writes a value that is not a number into its JSON as a word a browser refuses, so a chart
    read that holds one fails whole on the page. Done is: each traced and shown; then a damaged shape is passed by or
    covered there as on the page, and said. Traced: a raise in the grid failed the child that reads the tile, so the
    whole tile was unread and was read again each time; one in a feature's box ended the whole chart read with a 502;
    and a value that is not a number made the page refuse the whole reply. Each was told as a read that failed, never as
    clear water. State: landed 2027-01-02 (`414f7fe`; items 50, 51 and 52 in one commit).
52. **What item 3 left on the page.** A chart read is made readable where it enters the page, so every reader there is
    handed corners that read. Left: the cover over a gap is in the model and is not drawn on the chart, so the operator
    is given a position and told to check by eye. A Punch Out over chart boxes of its own is trimmed against the covers
    and does not say the damage its boxes met. An entry of a chart's feature list that is no feature is not looked at,
    and a reply whose feature list is no list reads as a chart with nothing in it, unsaid. Done is: the cover drawn, the
    punch's damage said, and the other two shown on a check and mended or shown harmless. Shown: an entry that is no
    feature threw, and a chart named with no list read as open water. State: landed 2027-01-02 (`414f7fe`; items 50, 51
    and 52 in one commit).
53. **A throw in the chart's drawing is a failed telemetry frame.** Seen on a live page while item 3 was built:
    the chart's drawing threw on every frame, the page counted each as failed and said CONSOLE FAULT, and it
    stopped reporting to the console, which is what stands her down. That answer is the safe one. What is open is
    whether a fault in what is only displayed should stop the frame's other work, the guard and the governor
    among it. Which of that work had run before the throw was not traced. Item 6 would take the guard out of the
    page's frame, which answers most of this. Done is: traced; then a throw in the drawing is caught and said,
    and the rest of the frame runs. State: open.

The largest item of this group, and its last.

6. **The clearance guard and the speed governor in the console**, item 16 of the plan of 21 December and the largest
   item here. Both run in the page today. The console's own protection is the stand-down after 45 s with no page
   supervising her. First a design with the decisions that are the operator's, as a document; then the build in
   stages, each an item of its own added here. The design is `docs/console-guard-design-2027-01-02.md`: it recommends
   a small guard in the console that can only slow her and pause her, in five stages, and the page's guard left as it
   is. State: waits for the operator's answers to its seven questions.

### B. Work or a record lost

7. **Two chart windows editing the survey areas: the last save wins.** `/api/areas` keeps a key and no revision.
   Done is: a save over a newer state is refused and said, as a plan's is. State: open.
8. **Two consoles of different builds sharing one charts folder remove each other's chart reads** (`_prune_reads`).
   Shown first. State: open.
9. **A long recording is served by reading it whole**, which takes two to three times its size in memory. Measured
   first. State: open.

### C. A person waiting

10. **The commit hook on Linux**, pull request 1 from an outside contributor, open since 2026-11-20. Master's hook
    looks for `python` only, so a PC with only `python3` skips every Python suite and passes. Done is: the fallback on
    today's hook and in `tools/build_docs.js`, checked in `tests/precommit_hook.py`, and a reply drafted for the
    operator to send or to have sent. State: open.

### D. The plan of 21 December, the rest

Items 1 to 4 and 17 of that plan landed, and the Tile button overtook its item 10. Its list is in the operator's own
document of that name, not in this repository.

11. **Its item 6, the current forecast.** The box fetched is hardly wider than the box asked for (`BBOX_DEG` 0.35),
    so a boat under way has it fetched again every few kilometers, and a read can fall back to an older cycle. Done
    is: a wider box in open water, and the newest cycle preferred. State: open.
12. **Its item 5, a second AIS source for when the first is silent.** The service already merges every source it is
    given. What is not built is anything that brings a second one in by itself. It follows item 1, which decides
    what "silent" means for her own water. State: open.
13. **Its item 9, the line spacing from one sounding.** Auto spacing from several soundings across the area, or a
    warning when one sounding sets it for a large area. State: open.
14. **Its item 8, the sections ordered as one sweep**, with small lobes folded in with their neighbor lines.
    State: open.
15. **Its item 7, the busiest programs recorded** when the PC passes 80% CPU. State: open.
16. **Its item 11, only the line rows that changed are logged.** Traced in the code first. State: open.
17. **Its item 12, the run clock in days and hours past 24 h.** Traced first. State: open.
18. **Its item 13, a banner that repeats is logged with a count and its last time.** Traced first. State: open.
19. **Its items 14 and 15, two questions about the load on 20 December.** They need the recordings of that day, which
    are the operator's (section 7). State: waits.

### E. The review of bounded survey planning, the rest

`docs/survey-planning-review-2026-12-25.md`, section 8. Steps 1 to 3 landed, and so did most of step 4.

20. **Step 4: the Waypoints tab becomes Edit lines.** State: open.
21. **Step 4: a new area is given a new pattern** (its finding S9). State: open.
22. **Step 4: a question asked in one window is answered in that window** (S1). State: open.
23. **Step 4: one word for one thing.** The list of that review's section 4.3 is settled with the operator before a
    label changes. State: waits for that list to be agreed.
24. **Its three questions with no answer on record.** Is Add to plan refused for a bounded survey never punched?
    Do an area's holes keep the turns and hops out as well as the lines? Does Run all tiles ask the preflight once at
    turn-on, for each tile, or never? The review recommends yes, yes and once at turn-on. Built on those unless he
    says otherwise. State: open.
25. **Step 5, the cost taken out**, in that review's order and one commit each: the clip's step; the plan drawn to a
    layer of its own, with a version number on the plan's lines; the plan saved one survey at a time and logged by
    digest; the chart read over the area; the channel cuts; the direction search. Each is measured before and after
    on this PC, and the page's results must not change. State: open.
26. **Step 6, the rest**: its findings G2, G3, G5, G8, G10, D8 to D12, D14, S10 to S13, T6 and T7, one commit each
    unless two are one fault. State: open.

### F. The other leads of the review of 2026-11-29

Each is shown failing first, or struck off.

27. **`planBEarliest` leaves out the run home and back** for a survey that waits at HOME. State: open.
28. **Three reads that trust the far end:** `ofs_s3`'s range read never looks for a 206; a chart tile's fetch and
    ENCDirect's reads time each receive and not the whole read; a TLS context is made for each request.
    State: open.
29. **The 180th meridian.** A NOAA cell's footprint across it becomes a box round the world, and `beyondChart` has no
    wrap. A route across it is refused in words today. State: open.
30. **Six leads that reading could not settle:** nothing says "cannot make way" when she is overpowered and drifts;
    the page's chain to a return at the end of a plan was not exercised; a save's stall may outlast the link's miss
    threshold; TELEMETRY STALE beside "chart window covered"; the Alerts placement reading ON CHART once; and
    `run_start`'s completion reading "loiter" when the page chains the return. State: open.
31. **Finding 55 of that review:** a berth far up a long slip is refused with the wrong cause named. State: open.
32. **The planner is slow at a very large buffer**, which only a hull file can set. State: open.
33. **From the two October reviews:** `currents.TIMEOUT` was left for the operator to call, a whole lock transit was
    never run live, and a few cosmetic findings of a lint run were left. State: open.

Added while item 4 was built.

56. **A Go-To to a berth may be held off on the far side of the pier.** A target inside the buffer is held off at
    the nearest water with room to hold, measured straight. Seen in one made-up harbor: a Go-To to a berth 1 m off
    a pier's north face, with a row of piles 14 m north of it, was held 21 m off, south of the pier. The banner
    says the distance and not the side. Not examined. Done is: traced and shown on a check; then held off on the
    side asked for, or the side said. State: open.

Added while item 54 was built. None is critical: in each the route that ships keeps the buffer off what she does not lie
beside, or the command is refused.

57. **In a set, a run out of a start inside the standoff keeps only the buffer off other things.** The standoff's gate
    asks the stretch from such a start to the first water clear at the standoff as the buffer's own gate asks it. A pile
    beside that stretch is kept the buffer from, not the standoff. It was so before item 54. Done is: measured on
    made-up berths; then the standoff kept off what she does not lie inside the standoff of, or the stretch said on the
    banner. State: open.
58. **The whole of the feature she lies beside is let off.** The rule is by feature and not by distance, so a way out
    may run the length of her own pier's face as near it as she lies, less a quarter of the buffer. A rule by distance
    turned her square out of a long shore (the note in `gateLegClear`). Done is: measured how far such runs go along
    charted piers; then a bound on the run if they go far. State: open.
59. **A narrow way beyond the fine grid's reach is not found.** The search's grid has cells of 3 m or more, and water
    only a little wider than twice the buffer may hold none of them. The fine grid leads her only about a berth: 15
    buffers from it, 30 to 90 m. A way out that stays that narrow beyond it, or narrow water between two ends clear of
    the buffer, is refused with "no way round it was found". It was so before item 54. Done is: shown on a check; then
    led through, or the refusal says the water is too narrow for the search. State: open.
60. **More than three open waters about a berth.** The fine grid hands back one way for each open water in reach, the
    three nearest her target (`LEAD_EXITS`). Where a fourth is the only one with a way on, the leg is refused. The
    sweeps met no such berth, made up or charted. Done is: a check where the fourth water alone has the way on; then
    every water handed back, or the refusal says it. State: open.
61. **The lane's gate gives up an arrival it could mend.** Into a berth inside the buffer, where a vertex of the lane's
    route lies in the blocked water before the goal, the gate runs to its splice cap and gives the route up. The
    search's own route ships, which keeps the law, and the keep-right lane is lost for that leg. The start's side does
    not have it. Done is: traced; then the arrival mended as the departure is. State: open.
62. **A last leg 3 cm inside the standoff, seen once.** A Go-To in a set, to a target held off, ended 19.468 m and
    19.495 m off a pile at a 19.5 m standoff, and nothing was said. Seen on a draft of item 54 in one probe, and not
    looked for on the code before it. Done is: shown on a check, or struck off; then the leg kept, or said. State: open.

### G. Features, and calls that are the operator's

Each is built on the recommendation beside it unless he says otherwise.

34. **A Log out button on the page.** A login ends today after 12 h unused, at a restart, or at `POST /logout`.
    State: open.
35. **The page says nothing when the console cannot read its own program files.** The frame carries `build_unread`
    and no card shows it. Recommended: a quiet line on the ALERTS card. State: open.
36. **A retrace of the way she came**, for a return the search cannot route. Recommended: offered in the refusal,
    never taken by itself. State: open.
37. **The way back alongside a berth**, stage 2 of `DEPARTURE_PARADIGM.md`. That design waits for the first stage to
    have flown a few departures. State: waits for his word that it has.
38. **The feeds that are left.** aisstream's service said it would close on 2026-12-31: is its source taken out?
    The Digitraffic feed shows no publisher's credit and its reports' own times are not read. State: waits for his
    word on the first; the second is open.

Added while item 2 was built.

48. **An order that is not a Start is taken while she is stood down.** Only a Start asks for the stand-down's release.
    The page's low-fuel return is such an order: a page that comes back sends her home at the RTH point with nobody
    having looked at the water. The operations manual says so since item 2. Recommended: the low-fuel return is kept,
    because a boat left paused until her tank is empty is worse, and its banner says that she had been stood down.
    State: landed 2027-01-02 (`dcc79cb`), as recommended.
49. **The stand-down's words name a control the page does not have.** The alert says "press Continue", the console's
    refusal says "press CONTINUE THE SURVEY on the SUPERVISION LOST alert", and the manual says Press Continue. The
    page's control reads Resume (the Pause button while she is paused), and Start releases it too. Recommended: the
    alert, the refusal and the manual say Resume. State: landed 2027-01-02 (`dcc79cb`), as recommended.

### H. Notes that earlier handoffs left

39. **A passage's section times ignore the current.** State: open.
40. **A request that reads or writes its own file still waits on a hung drive**, and the technical manual names 5 of
    the 16 files the build watch looks at. State: open.
41. **The session log is read back only after a refused write.** A session that ends with none is never read back,
    and a hole in the middle of a file is not looked for. State: open.
42. **Tiles:** tiles cut before a tile carried its HOME cannot be called stale, and two tiles that would fit one
    tank are not joined. State: open.
43. **Left as they were by the survey review's steps 2 and 3:** the one banner still carries instructions, results
    and refusals; Clear on a survey's row asks nothing; a different file imported does not carry another file's
    tiles. State: open.
44. **Seen only by suites, never in a real browser:** the chart layers drawn without the worker, a Punch Out over a
    sounded hazard area, the Working wheel in a second browser, the controls window clicked with a real mouse, and
    the buttons, the pill and the bar that the survey review's steps added. One sitting in front of a live page, and
    whatever fails becomes an item. State: open.

### I. Housekeeping

45. **Branches on GitHub.** Eleven are merged. One, `feat/tank-sized-groups`, holds one commit marked unfinished that
    the Tile button overtook. State: waits for his word to delete.
46. **Finished worktrees** under `C:\Claude\ASV-worktrees`, all merged. State: waits for his word to remove.
47. **Drive D:** reads "Full Repair Needed", and the checkout there is behind GitHub. The repair is his. The checkout
    is brought up to date after it. State: waits.

## 6. Not the console's to do

- **The real link** refuses to actuate until the boat's control protocol is captured: a live session recorded
  between the boat and her existing control software.
- **Water trials** check the simulator against the boat: turn radius at speed, coasting, energy.
- **A receiver of his own** is the source that lasts in the water item 1 names, and the closest-approach advisory and
  the record of each encounter are parked until one is fitted.
- **Where the Ask-the-manuals model runs** is the helper's question, on a PC larger than this one.
- **The measured speed-up and turn rate** are parked until he says his logged sessions may be read.
- **The AIS contact.** Open Waters says it refuses a client that names none from 2027-02-01. None is set on this PC.
  `setx AIS_CONTACT` with a URL or an email address of his sets it.

## 7. What is asked of the operator

None of these stops the items above them in the order. Each unlocks the item named.

1. May a reply be posted on pull request 1 once item 10 has landed, and the pull request closed? (Item 10.)
2. May his recordings of 20 December, and his logged sessions, be read? (Item 19, and the measured speed-up.)
3. The words of the survey review's section 4.3: which one stands for each thing? (Item 23.)
4. Has the departure's first stage flown enough for its second to be built? (Item 37.)
5. Is the aisstream source taken out of the code? (Item 38.)
6. May the merged branches, the unfinished branch and the finished worktrees be deleted? (Items 45 and 46.)
7. The repair of drive D:, the AIS contact and a receiver are his to do. (Items 1 and 47, and section 6.)
8. The seven questions of `docs/console-guard-design-2027-01-02.md`, each with a recommendation. "Go with the
   recommendations" answers all of them. (Item 6.)
