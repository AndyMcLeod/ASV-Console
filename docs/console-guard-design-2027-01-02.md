# A guard in the console: the design, and what is the operator's to decide

2027-01-02. Item 6 of [the plan of 2027-01-01](outstanding-plan-2027-01-01.md), and item 16 of the plan of
21 December. Nothing here is built. It says what protects her today, where that stops, what is recommended, and the
seven choices that are the operator's.

## What protects her today

The clearance guard, the speed governor and the answers to traffic all run in the page: the one browser tab that is in
charge. The console is the program that talks to the vessel. It does three things of its own:

- It hears from the tab in charge every 2 s. After 10 s of silence the tab counts as not running its guard.
- After 45 s with no tab reporting, it pauses her and waits for the operator to press Resume. The time is in each
  vessel file (`planning.supervisor_lost_s`).
- It refuses a command from a tab that is not in charge, except Stop, Pause and E-STOP.

## Where that stops

**Up to 45 s with nothing watching the water.** She keeps her last ordered speed for all of it. The governor is gone
too, so a turn planned at low speed is entered at the speed of the line before it.

| Hull | Speed | Distance made in 45 s |
|---|---|---|
| The small-class boat | 3.0 kn, survey | 69 m |
| The small-class boat | 6.0 kn, high | 139 m |
| The 7.7 m diesel hull | 7.0 kn, survey | 162 m |
| The 7.7 m diesel hull | 10.0 kn, high | 231 m |

In open water that is nothing. In a harbor with a 5 m buffer it is most of the way across.

**A tab that is planning.** A route search runs in a worker, apart from the page's own work, so the guard goes on. Where
the worker is not there the search runs in the page. The tab then says it is busy, for 60 s at most, and for that time
neither the guard nor the stand-down is running.

**A tab that reports and does not guard.** Two were found and mended on 1 and 2 January: a damaged chart shape, and a
throw in the drawing. The report is sent after the guard has run, so a guard that throws stops the report. Another
fault of that kind would be found by the 45 s, and by nothing sooner.

## The three ways to do it

**A. Move the whole guard into the console.** The guard's rules are 1,149 lines and the traffic's 1,003. The page's own
part, with the way round a contact and the way back, is some 3,000 more, and it stands on a route planner of 6,138.
All of it would be written again in Python, and proven again. Until the page's copy was taken out there would be two
guards to keep the same. It is months of work, and the planner would be far slower in Python.

**B. A second, hidden browser run by the console.** It would run the page's own code, so nothing is written twice. But
it dies of what kills the first one. In the Honolulu run the PC had run out of memory, and a second browser would have
asked for more. It also makes the console depend on a browser it can start and watch.

**C. A floor in the console.** A small guard that can only slow her and pause her. It never turns her, plans nothing,
and is not the page's guard made small. It looks at the same keep-outs, and it asks one question: if she carries on as
she is going, does she reach one?

**C is recommended.** It closes the gap above with the least new code. It can only take way off, so a fault in it costs
a pause and not a collision. The page's guard stays as it is, and stays the better of the two.

## What the floor would do

1. **The page hands the console its keep-outs.** The console cannot make its own. Its grid of the chart has cells of
   about 100 m, which is right for planning a passage and no use against a 5 m buffer. The page already has the model it
   guards with. It would send the part within 1 km of the route and of the vessel, when either changes, with the buffer
   and the water level it was made for. The console would keep it in memory and put the vessel's name on it, so a model
   made for another hull is never used.
2. **The console looks once a second**, on a thread of its own and never on the telemetry loop. It carries her along
   the route aboard, and along her course where she has none, for 45 s. Measured on this PC with 12,000 edges near
   her: about 20 ms a look.
3. **It acts only while no tab is guarding**: no report for 10 s, or a tab that says it is busy. At once it orders her
   slowest speed making way. If the look then says she reaches a keep-out inside the time she needs to stop, it pauses
   her. The stand-down at 45 s stays as it is.
4. **It always looks, and records what it would have done.** That is how it is compared with the page's guard before it
   is trusted with more.
5. **It never starts her, and never raises her speed.** A tab that comes back finds her slow or paused. The page's
   governor puts the plan's speed back, and a pause waits for Resume, as the stand-down's does.

With C, the 162 m of the survey hull above is 36 m at its survey speed and then 72 m at its low speed of 4.0 kn, with
the water looked at throughout.

## The stages

Each is an item of the plan by itself, with its checks and its own commit, because each changes what she does.

| Stage | What lands | What it changes for her |
|---|---|---|
| 1 | At 10 s of silence she is slowed to her slowest speed making way | A lost tab slows her before it stops her |
| 2 | The page hands over the keep-outs; the console looks, and only records | Nothing |
| 3 | The console pauses her where the look says she reaches a keep-out with no tab guarding | A pause, sooner than 45 s |
| 4 | The same for traffic, from the vessels the console already holds | A pause for a contact |
| 5 | The record of stage 2 is read, and whether it should also act beside a working tab is decided | To be decided then |

Stage 1 is small and is worth most. It needs no model.

## What is the operator's to decide

Each has a recommendation. Where the answer is yes to all of them, "go with the recommendations" is enough.

1. **A floor, or the whole guard?** Recommended: the floor (C).
2. **Slow her at 10 s of silence?** A tab that freezes for 10 s in the middle of a survey line would then slow her for
   a moment, and the line would hold a slow stretch. Recommended: yes. The page's longest stall measured on a plan of
   his was 4.1 s.
3. **Should it act while a tab says it is busy planning?** Recommended: yes, in the same way. It is the same gap.
4. **What does it do in front of a keep-out?** Recommended: pause her, as the stand-down does. A hold would be a new
   motion ordered with nobody watching the water.
5. **Does the stand-down stay at 45 s?** Recommended: yes. The floor sees what is on the chart and nothing else.
6. **Does it answer to traffic as well (stage 4)?** Recommended: yes, after the charted part has been flown.
7. **Should it ever act beside a tab that is working?** Recommended: not yet. Two guards that disagree would each undo
   the other. Decide it on stage 2's record.

## What it would not do

- It would not find a way round anything, or bring her back to her line.
- It would not see what the page's model does not hold. A model that was never built is not handed over, and the console
  would say that it has none.
- It would not help where the console itself has stopped. On the vessel the last protection is her own: the loss of the
  link stops the motors, and the RC transmitter is master.
- The real link refuses to act until the vessel's control protocol is captured, so all of this is for the simulator
  until then. The same calls would serve the real link.
