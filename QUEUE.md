# QUEUE — Acer lane

> **History (checked 2026-12-16).** The Acer lane's queue, last active in October. Not a list of open work. Current
> state: top of `HANDOFF.md`; rules: `CLAUDE.md`.

## DONE 2026-09-29 - Four defects the owner saw on the live site

All four merged and live: names #342, roads #340, time switch + night windows
#343 (with the shadow-proxy slice fix CI asked for). Details in docs/journal/2026-09-p*.md (history moved out of HANDOFF.md on 2026-10-04; see docs/JOURNAL.md).

Sent to Astra (Codex) one at a time, to save the Claude lane's weekly limit.
Claude writes the briefs, checks the result in the real app, commits and merges.

1. **Building names flicker badly.** Astra task 025, `astra/label-flicker`.
2. **Road details do not show.** Astra task 026, `astra/road-details`.
   Check first if it happens only with a class schedule stored (the privacy
   guard fix is PR #340).
3. **Picking a different time of day freezes the app for 8-15 s** before the
   change shows. Astra task 027, `astra/timeofday-night`.
4. **Night windows still light in runs of 2-4 side by side** instead of one
   by one. Same task 027 (same code). First suspect: the random pick still
   uses a cell size from before the window grid became a pitch in metres.


## NEXT - Downtown night fidelity from owner photographs (2026-09-21)

After the active sky-fill/night pass, use the owner's two newly supplied late-night
rooftop photographs and the other owner photographs in the local reference folder
to improve downtown colour, lighting, and building geometry. Keep the original
app rendering as a baseline, match each reference camera as closely as the evidence
allows, and deliver substantial same-camera before/after screenshots. State any
remaining camera mismatch. Research public building dimensions and facade/roof
references where the comparison exposes inaccurate massing; validate footprint
identity and acquisition dates before applying lidar heights. Private photo links,
images, timestamps and exact viewpoints stay in the local reference folder.


## CAMPUS DETAIL PASS — SHIPPED 2026-08-27 (`docs/campus-detail-verdict.md`)

The three pieces (entrances, facades, walkways) were integrated, re-measured on
the merged tree by the ship lane, and merged. **The history had to be rebuilt to
merge them** — see C1. What is left over, in priority order:

### C1 — DONE, but know what happened: the piece branches could not be merged as-is

All three piece branches were stacked on `acer/img-rooms`, whose commit `2de2013`
copies a real five-digit registration `unique` out of Simeon's gitignored answer
key into `scripts/verify/schedimg.mjs`. Verified independently by this lane:
exactly one 5-digit literal added by that commit, exact match against
`scripts/verify/schedule-images/real/truth.json`. `main` did not contain it, so
**merging any piece branch was the act that would have put it on the public repo
permanently.**

The final *tree* is clean — a scan of all 818 tracked text files against 445
answer-key terms found one hit, and it is a float timestamp in
`shots/r/slidein/flight-log.json` that is already on `main` and untouched by this
round. So the fix was to replay the verified tree onto `origin/main` as fresh
commits and never merge the poisoned history. The final tree hash was asserted
equal to the verified one before pushing.

**Rule this leaves behind:** before merging any branch that descends from
`acer/img-rooms`, check `git merge-base --is-ancestor 2de2013 <branch>`. If it
returns true, replay the tree; do not merge.

### C2 — Point the existing snap stage at the 47 stranded components

`docs/walkways-widths.md` §8 shipped a table claiming no stranded island was
within 5 m of the routable network and the largest was 118 m out, and concluded
there was nothing to do. **That was wrong and is now corrected in the doc.** A
from-scratch decode of `data/walk_graph.json` plus brute-force haversine finds:

```
within  5 m:   4 islands,   913 m      (doc said 0)
within 10 m:  12 islands, 1,324 m      (doc said 3, 387 m)
largest island: 1,825 m of walkway, 19.00 m out   (doc said 118 m)
nearest island:   175 m of walkway,  2.45 m out
```

19 m is inside tolerances this codebase already uses (`DOOR_LINK_MAX_M` 30 m,
`UT_VIRTUAL_SNAP` 75 m). `bake_walk.py` already owns a snap stage (63 candidates,
8 accepted, components 59 → 48); its candidate radius simply never reaches these.
Job: widen or re-target that stage at the 47 components, re-run `walkmeter.mjs`
and confirm the record (2.0 m / −541.4 m / 38 of 38 / drift 0.00) does not move.
The long tail really is unmapped OSM geometry — do not invent it.

### C3 — Give windows a SHAPE, not just a count

The biggest remaining visual gap, and the one Simeon's original complaint is
really about. `js/facades.js` fixes repeat *pitch* only: every opening in the
city is a plain rectangle. Battle Hall's real facade is round-arched Palladian
windows with iron balconies; Gregory Gym is two tiers of arched clerestory
windows; the Main Building's base is an arcade. All of them now draw the right
number of rectangles.

Wanted: an arch primitive plus a per-building arched/square flag, sourced from
photographs the way `data/facade_grids.json`'s storey counts already are. This
will move a blind comparison further than any further work on counts.

### C4 — Recess and arcade entrances still cannot be drawn

34 of 98 photographed entrances are sheltered by a colonnade or a cantilevered
recessed floor. `bake_entrances.py` records the type and can only darken a flat
panel, because the wall is an extruded footprint and depth here is a colour, not
a distance. Needs real added/subtracted geometry. Bigger and more visible than
the canopy problem that was fixed.

### C5 — The atlas doubled; watch the sun slider

`MEASURED_MUL` took the facade atlas 5,250 KB to 10,050 KB. Cruise frames are
unaffected (no-op 0.8 ms both arms; cruise median 571 ms vs 580 ms, measured arm
marginally faster). But a full repaint when the time-of-day bucket changes went
323.6 ms to 780.8 ms of main-thread canvas. Not a cruise cost; it is a longer
hitch when the sun slider crosses an hour. `facade-perf.mjs` could not be run —
it needs a real GPU and this box rasterises in software at 0.9 fps. Someone with
a GPU should run it before the atlas grows again (mul 8 is priced at 4x this).

---

## PHOTO IMPORT — THE REAL-CORPUS QUEUE (2026-08-26, `docs/img-real-baseline.md`)

**Everything below is ordered by what was measured on seven real screenshots
Simeon took himself, not by what anyone expected.** The reader scores **16 of 95
on real images against 134 of 171 on the fifteen we invented** — and, worse,
**precision fell from 100.0% to 64.0%: 9 of its 25 predictions were wrong, and 4
of those were committed silently at full confidence.** Same extractor, same
scorer, same tree (`af93a32`, clean). Full write-up, including what the number
does *not* cover: `docs/img-real-baseline.md`.

**All seven real images are clean screenshots** — no camera, no angle, no dark
mode. The synthetic corpus scores **52/52, 100%** on that same condition. So this
is not "photographs are hard". It is that the fifteen images encode assumptions
the two real apps do not honour.

Two rules for whoever picks any of this up:

- **The images and their answer key are gitignored and stay that way.** Never
  `git add -f`, never copy into a tracked path, never paste a course, room or
  hour into a doc, a commit message or a PR body. Publishable output is derived
  numbers and structural shapes only.
- **Run one browser harness at a time.** Two of these driving headless Chrome at
  once pushes both past `chrome.mjs`'s 30-minute watchdog and kills them
  mid-corpus. That cost a full run while this was being measured.

---

### R0 — `acer/img-rooms` IS NOT MERGED, AND THE REASON IS A LEAK IN ITS HISTORY, NOT ITS SCORE

**The work is good and it is blocked anyway.** The reader goes **16 of 95 to 86
of 95 on the real corpus with zero wrong answers**, reproduced independently by
this lane on the branch tip. It does not merge, because one of its five commits
copies a literal out of Simeon's screenshots into a tracked file, and a merge
puts that commit on `main` permanently.

**The finding, with the line.** Commit `2de2013` ("Zero inventions on the real
corpus") added to `scripts/verify/schedimg.mjs:249`:

```
W('<CODE>', 0, 0), W('<NUM>,', 40, 0), W('<FIVE-DIGIT>', 90, 0), ...
```

The five-digit number in that fixture is an **exact `unique` value in
`scripts/verify/schedule-images/real/truth.json`** — a real registration number
off one of the seven images. The very next commit, `e3878dd`, silently replaced
the whole line with invented values (`scripts/verify/schedimg.mjs:932` in that
diff), which is the branch catching its own mistake. **It fixed the file. It did
not remove the commit.** `git merge-base --is-ancestor 2de2013 origin/main`
returns false; the commit is reachable only from this branch, so merging is the
act that would put it on `main`.

*How this lane established it, so the next one does not redo it.* Built a term
list of every `unique`, `building`, `room`, `instructor`, `instructorTruncated`
and `course` value in `truth.json` (237 terms), ran it over every added line and
every commit message in `origin/main..acer/img-rooms`, then for each hit asked
`git log --all -S<term>` which commits carry it and whether each is an ancestor
of `origin/main`. That last question is the whole test — a term already on
`main` is a separate problem, and a term only on the branch is this one.

**Provenance matters and it cleared two false alarms.** Two building-and-room
pairs long used as worked examples — one in `js/schedimg.js`, one in
`image-bench.mjs`'s own extractor contract — are also real pairs in the key. Both
were introduced **2026-08-24 and 2026-08-25** (`e855af3`, `82c0472`), while the
corpus itself only arrived **2026-08-26** (`b204a1d`). They cannot have been
copied from images that did not exist yet; they are coincidence, and `2de2013`
adding two more copies of one of them to `js/schedimg.js` comments is a developer
reusing the file's own example. The five-digit unique is the
opposite: added *after* the corpus landed, an exact key match, and reverted one
commit later. That is a copy.

**What it costs to fix, measured.** The branch is 5 commits; only `2de2013`
carries the literal, and the offending hunk is already superseded in-tree by
`e3878dd`. So the cheapest clean route is to **rebuild the branch as a single
commit of its final tree onto current `origin/main`** — the tree is already
clean, verified below — rather than an interactive rebase that has to be
re-verified hunk by hunk. `origin/main` has moved 7 commits ahead of the
merge-base (`2d548af`), and **the only files both sides touch are `HANDOFF.md`
and `docs/img-real-corpus.md` — both docs. There is no code conflict at all**:
`js/schedimg.js`, `js/schedconfirm.js` and `scripts/verify/schedimg.mjs` are
untouched on `main`.

**The rebuild is safe because the branch's own tree was measured, not assumed.**
Running the key over all five files the branch changes: `js/schedimg.js`,
`js/schedconfirm.js`, `scripts/verify/schedimg.mjs` and `HANDOFF.md` carry **zero**
key literals. Every hit — seven of them — is in `docs/img-real-corpus.md`, the
one file the branch is carrying `main`'s stale copy of, and §R0b is the fix for
it. **So the code is clean and only the history is not**, which is precisely why
replaying the final tree works and a hunk-by-hunk rebase is not needed.

Two things the rebuild has to get right, and neither is guessable from the diff:

- **Take `main`'s `docs/img-real-corpus.md`, not the branch's.** This lane
  scrubbed it further (§R0b), so the branch's copy is now the stale one.
- **Renumber the HANDOFF entries.** The branch calls them 195 and 196; `main`
  already has a *different* 196 (`acer/si-watch`). 198 onward is free.

**Do not force-push over the existing remote branch without Simeon's say-so.**
`origin/acer/img-rooms` is already pushed and `2de2013` is already on the public
remote, so the exposure is live *now* and deleting the remote branch is a
separate, larger decision than this queue entry — GitHub keeps unreachable
commits addressable for a while after a force-push, and the repo is public.

**Verified on the branch tip before it was blocked** (port 8937, `serve.py`,
`SCHEDIMG_BASE` set, one browser harness at a time): real corpus **86 of 95, 87
predictions, 0 wrong, 0 hallucinations**; `WAYFIND.on` still `false` at
`js/wayfind.js:88`; no NUL bytes in any changed file. The score is not in
question. The history is.

---

### R0b — A LEAK THE FIRST SCRUB MISSED IS LIVE ON `main` RIGHT NOW

Separate from the branch and more urgent than it. `docs/img-real-corpus.md` on
`main` — the current tree, what a visitor reads on GitHub today — still carried
**twelve exact literals from `truth.json`, across five different kinds**:

- **five `unique` values** — real registration numbers (lines 79, 80, 83, 89);
- **three `instructorTruncated` forms**, including a bare single initial that a
  length filter will skip straight past (lines 79, 80, 83);
- **two real `room` values** used as layout examples (lines 104, 116, 125);
- **the real non-class block title that names where Simeon works** (line 147);
- **the real student organisation he attends** (line 148).

The genuinely generic labels beside those last two — a meal, a study block — are
left alone deliberately: they carry no course, no room and no person.

Commit `eb80751` (and `96da857`, the same scrub applied to `main`) replaced the
course codes and the full surnames with invented ones and says in its own message
that "every example in the layout sections is now invented." **It was not.** The
registration numbers, the truncated initials, the rooms, the employer and the
club were all left exactly as photographed — the check that commit describes was
run over full names and over nothing else. Fixed in the tree by this lane; every
replacement invented and grepped against the key first, zero surviving matches.
**Still in history via `003aedf`**, an ancestor of `main`, which no tree-level fix
reaches.

**Five kinds, and the first scrub caught one.** That is the measurement worth
keeping, not the count of strings.

**And the good news, which is worth having in writing: that one file is the
whole of it.** Every tracked text file on `main` — `.md`, `.js`, `.mjs`, `.py`,
`.html`, `.css`, `.txt`, `.yml`, `.sh`, `.cmd` — was swept against the key's
high-signal fields. Outside `docs/img-real-corpus.md` there are five hits and
**all five already existed in the repo before the corpus arrived** (checked
against `b204a1d~1`): they are UT building names and older worked examples that
happen to share a surname with an instructor. Coincidences, not copies. **No
tracked image, crop or thumbnail of a schedule exists, and
`scripts/verify/schedule-images/real/` is still gitignored** — `git ls-files`
returns nothing under it.

**One thing nobody writing these docs seems to have known, and it raises the
stakes on all of it: `docs/` IS PUBLICLY SERVED BY THE DEPLOYED APP.** Vercel
publishes the repo statically, so
`https://flyover-utx.vercel.app/docs/img-real-corpus.md`, `/QUEUE.md` and
`/HANDOFF.md` all return **HTTP 200** to anyone. A doc in this repo is not merely
"in a public repo someone would have to browse to" — it is a URL on the app's own
domain. Re-checked after this commit: the served copy is the scrubbed one and
returns **zero** real registration numbers. Treat every file in `docs/` as
published output, because it is.

**The rule that would have caught all of this, stated so it is mechanical:** the
grep is over *every* literal a doc or fixture introduces — five-digit numbers,
one- and two-character truncations, room numbers and the name of a club or an
employer included — not over the ones that look like names. And it is run over
your own diff before you commit, not over the file afterwards.

---

### R1 — A COURSE CODE IS BEING COMMITTED AS A LOCATION, SILENTLY. Do this first.

**The only silent-wrong-answer defect on real images, and it is the exact
failure this feature promises not to have.** Three classes on one real image
were saved with a **real UT building** that is not theirs, at `needsConfirm:
false`, with no question and no chip — because the "building" was lifted out of
the course code printed on the block's own title line.

*Mechanism, with lines.* `locFromWords()` (`js/schedimg.js:1446`) walks a
block's words **left to right** and returns the **first** adjacent pair that
satisfies `plausibleLoc()` (`:1440`) — which accepts anything whose code is in
the register. A UT Registration Plus block's first line is the course code. When
a course's department prefix is also a building code, the title line wins before
the real location line is ever examined, and every downstream guard says yes:
the code is real, so `building.lexicon` scores it 1.00, so `neighbourDoubt()` is
never even reached. It fires four times on one real image; three of the four are
committed with no question at all.

*Why it is not a freak.* Checked against `data/ut_buildings.json` (198 codes),
**at least seven UT department prefixes are also real building codes** — a
one-line intersection, and re-run it rather than trusting this count, because
the exact set is what your fix has to survive. This is the same class of defect as
IMG0 — a real-but-wrong code committed in silence — reached by a different
route, and the IMG0 fix cannot see it.

*Measured cost:* 4 of the 9 wrong answers; **3 of the 4 silent ones**. **And they
reach the device.** Scored through the shipped UI with a student who answers no
question at all: **16 correct in, 16 correct out — the confirm screen threw
nothing good away — but 9 wrong in and 6 still landed.** Four of those six were
never flagged, so no question could have saved them. Refusal is not the missing
piece here; the reading is wrong before refusal is ever consulted.

*Fix direction (the owning lane calls it).* Cheapest candidates, in order of how
little they can break: reject a candidate whose room matches the course-number
grammar (`\d{3}[A-Z]?` with no dot) when a later line offers any alternative;
or skip the block's first text line when the block has more than one; or prefer
the **last** plausible pair rather than the first. Whatever lands,
`scripts/verify/schedimg.mjs` needs a case with a title line whose prefix is a
real building code, or the gate stays green over it.

### R2 — myUT's RULED BORDERS WELD EVERY CELL INTO ONE BLOB. 0 of 44 today.

**Read the "already ruled out" paragraph before you start, because the obvious
theory here is wrong and it was tested.**

`findBlocks()` (`js/schedimg.js:1592`) marks a pixel "on" if it is further than
`TUNE.grid.bgDistance` (58) from the page median, flood-fills neighbouring
on-pixels into components joining anything within `TUNE.grid.colourJoin` (42),
then keeps a component only if it is `minAreaFrac` of the page **and at least
`minFill` (0.72) of its own bounding box** — "a block is a rectangle".

A probe reimplementing that loop with counters, on the rectified pages:

```
                        on-pixels  components  too small  not a rectangle  KEPT
  UT Reg Plus image        19.7 %      6 294      6 279          1          14
  myUT, phone width        12.0 %     13 172     13 170          1           1
  myUT, desktop             6.1 %     10 353     10 350          2           1
  myUT, desktop (other)    12.0 %     14 180     14 178          2           0
```

14 kept on the UT Registration Plus page and **that image has exactly 14 class
blocks** — on that app the finder is exactly right, which is the control that
makes the rest of this trustworthy. On myUT it keeps at most one thing and that
thing is not a class.

**The failing step is `minFill`, not `bgDistance`.** myUT draws ruled borders
between its cells; the rules are further from white than the cells are, so they
are "on" at any threshold, every cell touches a rule, and `colourJoin` welds the
whole table into **one page-sized component** — bounding box 679×900 inside an
831×900 analysis image — with fill **0.06** against a required 0.72. It is
discarded and the individual cells were never separable to begin with.

*Already ruled out, do not redo it:* dropping `bgDistance` 58 → 24 makes the
cells "on" (on-pixels 12% → 39%) and the kept count does not move — still 1, 1,
0. Scored across the whole real corpus at 24 the result is **identical: 16/95,
25 predictions, 9 wrong, same seven per-image rows.** That constant is not the
lever.

*Measured cost:* 0 of 44 myUT meetings, and 2 of the 3 myUT images return
literally nothing — not one class, not one "couldn't read this" — because the
fallback that says "I can see classes here" (`js/schedimg.js:2341`) calls the
same `findBlocks()` and needs `minBlocksToMention` (2) rectangles to speak. A
student gets a blank screen and no reason from a page a person reads at a glance.

*Fix direction.* Not a constant — a **second segmentation path for ruled
tables**. The rules that defeat the flood fill are also what make this page easy:
a ruled table hands you its cell boundaries. Detect the horizontal and vertical
rules (solid = hour, dotted = half hour, and they must be measured in a column
with no blocks in it — blocks overprint them) and cut on them, instead of hunting
solid colour rectangles this app does not draw. Whatever lands, the synthetic
**134/171 at 100% precision** is the regression that must not move, and the UT
Registration Plus page must still come back with exactly 14.

*And it does not stand alone:* even with segmentation fixed, two of the three
myUT images still need R3. **M1 without R3 rescues one image; R3 without this
rescues none.**

### R3 — WITH NO WEEKDAY HEADER IN FRAME, THE DAY IS UNRECOVERABLE. 29 of 44.

`classifyLayout()` (`js/schedimg.js:1076`) decides a page is a week grid **only
by reading weekday words** — three that read cleanly, or two plus a column fit
(`fitDayColumns()`, `:1043`). There is no fallback to column position. Two of
the seven real images are scrolled or cropped so that **the day header row is
not on the picture at all**; one of them has no chrome whatsoever, just grid.
Both are classified `cards`, routed to a reader that looks for a day *word*
inside each cell, and both report "no day was readable" for every class whose
location the pipeline had already recognised internally.

**Neither R2 nor R3 rescues this app alone** — R2 gives back rectangles, R3
gives them a day, and one myUT image needs only R2 while two need both.

**This is NOT the item further down that is marked "do not build this — already
refuted by measurement".** That refutation is about clustering block x-centres
to rescue an *angled photo whose day headers already read*, and it stands. This
is the different case where the header row is not in the frame. The answer key's
human readers solved it the way the code cannot: count the equal columns between
the time gutter and the table's right border, prove there is no seventh, map
Mon–Sat.

*Measured cost:* 29 of the 95 scored meetings.

*Trap to design around, and it is a live one:* **the tinted column is a
today-highlight, not Saturday.** `docs/img-real-corpus.md` says myUT's Saturday
column is "usually empty, tinted pink". In one real image the tint is the sixth
column; in another it is the **fourth of six**, a weekday, with classes in it.
Anchoring on the tint assigns the wrong day to a whole image.

*Also true and useful here:* on both myUT images the **hour label sits about 18
px BELOW its own solid rule**, not on it, and solid rules are hours while dotted
rules are half hours. Read that backwards and every class shifts by exactly 30
minutes and still looks clean — a silent whole-image loss that will not present
as a bug. Measure the rules in a column with no blocks in it; blocks overprint
them.

### R4 — ON UT REGISTRATION PLUS THE ROOM LINE IS WHAT IS LOST, AND ONLY THE ROOM.

Good news framed as a queue item. On the three ordinary UT Registration Plus
images the reader **finds every block, puts it in the right day column, and
reads the right start and end off the hour ruler** — and then declines with "no
room was readable" or "a class is drawn here but none of its writing could be
read". Zero wrong answers across all three. It is one field short, not lost.

*Measured cost:* 23 of the 39 scored meetings on those three images, all as
honest declines.

*Untested hypothesis, and it must be measured before it is believed:* the blocks
it reads are the dark saturated fills and the ones it declines are the light
ones (amber, lime, yellow, cyan). Candidate levers, all A/B-able through
`SCHEDIMG_TUNE` with no code edit: `photo.grayMode` `min` vs `luma` (a light
fill with **dark** text is the case `min` collapses), `photo.stretchLo` /
`stretchHi`, `ocr.minWordConf` (26). Do not touch any of them without both
corpora in front of you.

Lower priority than R1–R3 because a decline costs a tap and a wrong room costs a
walk across campus.

### R5 — THE DENSE VARIANT DRIFTS EVERY TIME 15–45 MINUTES LATE.

On the one dense real image the times come out consistently late. In one case
the app **printed its own contradiction into the reason text** — that the
caption said one thing and the rectangle was drawn at another — and used the
rectangle anyway. That preference is backwards when the caption parses cleanly.
Also in that image: a block that prints its location line **twice**, identically
— a reader that pairs location lines will emit two meetings for one class.

*Measured cost:* 5 of the 9 wrong answers.

### R6 — THE ASYNC/OTHER STRIP GETS A DAY, A TIME AND A ROOM INVENTED.

UT Registration Plus puts unscheduled and asynchronous courses in a strip below
the grid with **no day, no time and no room anywhere on the page**. The reader
gave one of them all four. It flagged the building as unknown so the student
would be asked, but it was still returned. IMG5 in the old list ("the
ASYNC/OTHER row needs its own answer") is now evidenced rather than predicted.

*Measured cost:* 1 of the 9 wrong answers.

*Also measured, and it changes the free integrity check:* the header's **"N
HOURS" is semester credit hours, not meeting time** and will never reconcile
against a grid — only the "N COURSES" half is usable, and only in one direction.
Reading *more* distinct courses than the header claims proves a misread; reading
*fewer* may just mean that strip is scrolled horizontally, which it can be.

### R7 — TOOL BUG, TWO LINES: the shipped-import harness ignores `--dir`.

`img-import-extract.mjs:166` builds the image URL from a **hardcoded**
`/scripts/verify/schedule-images/` and never consults the `--dir` the bench was
given, so pointing it at the real corpus 404s all seven images and reports
`EXTRACTOR THREW` on every row. The shipped-import number in
`docs/img-real-baseline.md` §1 was obtained with a `_`-prefixed scratch copy
carrying that one path change, since deleted. Derive the URL from the corpus
directory and this becomes re-measurable by anyone. Whoever next opens that file
owns it.

### R8 — THE CORPUS GAP THAT IS NOW THE MOST VALUABLE ASK.

The seven real images contain **no camera photograph and no dark mode**. The
0-of-35 angled weakness is exactly as unmeasured as it was before this round, so
nothing from it may be quoted as "it works on real images". **The next thing to
ask Simeon for is one photograph, taken with a phone, of either app on a screen,
and one dark-mode screenshot.** Same privacy handling as these seven.

---

## ~~PHOTO-IMPORT GAUNTLET~~ — **MERGED 2026-08-25 night** (PR #228, `docs/img-verdict.md`)

**A student can photograph their class schedule and the app reads it on the
phone.** Four branches — `acer/img-bar`, `acer/img-extract`,
`acer/img-confidence`, `acer/img-integrate` — plus `acer/img-corpus`, which was
already on `main`. All merged, all deleted, locally and on the remote.

**`WAYFIND.on` is still `false`** (`js/wayfind.js:88`), confirmed after the merge
and in the production bundle. Nothing about this is visible to anyone who has
not typed `?walk=1`.

### The number, re-run by the ship lane on the merged tree

```
                                       all four fields right    precision
  the bar (docs/img-bar.md)              36 / 171   21.1%         16.1%
  SHIPPED, student answers nothing      131 / 171   76.6%        100.0%
  SHIPPED, student answers              134 / 171   78.4%        100.0%
```

clean **52/52** vs the bar's 14/52 · angled **23/49** vs 0/49 · dark **24/38**
vs 8/38 · crop **32/32** vs 14/32. **Zero false positives against the bar's
187.** `image-bench.mjs --selftest` ran first (171/171), and `image-bench.mjs`
and `scripts/verify/schedule-images/` have **zero diff against `main`** — the
scorer and the answer key were checked for tampering before either number was
believed.

### The three disqualifiers, which outranked the score

Checked with the repo's gates **and** with an instrument the ship lane wrote from
scratch, so a blind spot in a gate could not be inherited. Detail in
`docs/img-verdict.md` §1.

- **Nothing leaves the browser.** Two full imports through the real UI: 174 and
  168 requests, **zero with a body**; no host that was not already in use; 35
  needles taken from `truth.json` (the answer key, not the app's output), none
  found; a raw TCP sink outside every browser API never contacted. Both gates
  fire a positive control — the shipped guard **blocks** a deliberate leak of a
  real imported room, and with the guard disarmed both instruments see it.
- **No invented building, no invented time.** Precision **100.0%** on both full
  passes; 0 hallucinations, 0 three-of-four near misses. Refusal, not guessing,
  is the mechanism (`js/schedconfirm.js:1467`).
- **Cold load not slower.** `index.html` is **byte-identical to `main`**, so the
  4.9 MB engine cannot be on the load path by construction; 87 and 88 requests
  at page load, zero matching the engine. The real cost is `js/wayfind.js`
  growing **+22,598 bytes gzipped**, which is stated in `docs/img-verdict.md` §1
  rather than buried.

### The gates on the merged tree

`si-integration.mjs` **50/0**, two interleaved reps, identical both times ·
`walkmeter.mjs` **87.0 m / −393.7 m / 38 of 38**, unchanged · `img-import.mjs`
**67/0** · `schedimg.mjs` **26/0** · `schedconfirm.mjs` **101/0**.

**`si-integration.mjs` is 50/50 now, not 49/50.** The section above about the
one red gate is that round's record and stays as written, but it is out of date:
Simeon answered the two-doors question, `acer/si-onedoor` landed, and the gate
that was red on purpose is green. Nothing red was merged.

### Two refusals were honoured by reading them, not by counting them

`confidence` and `integrate` both arrived `exhausted: true` — neither won a
blind comparison. Both refusals were **right when written and both had been
overtaken by work that landed afterwards**: the confidence refusal was
"`needsConfirm` has zero consumers", which the integrate round wired
(`js/wayfind.js:10525` and `:12992`, plus a tappable chip proven by
`img-import.mjs` §8); the integrate refusal is the dropped-class recovery path,
which is now the top of "what is next" rather than a defect in what ships. **A
refusal is evidence, not a verdict** — reading only the boolean would have held
a good branch for a bug that no longer existed.

### Do not build this — it is already refuted by measurement

The extract critic recommended clustering event blocks' x-centres into day
columns, to rescue the angled week grids. **On image 06 the columns already
work**: `schedimg.mjs` prints `layout: grid`, ten blocks in the right columns,
and *"it still knows which day each of them is on, from the column — Mon Wed Tue
Thu"*. The blocker is caption legibility — `MA 6 106`, `ute 2.909`, `i208` —
not the column fit. See `docs/img-verdict.md` §3.

---

## NEXT ON THIS FEATURE — three items (IMG0 added 2026-08-26, `docs/img-independent-check.md`)

### ~~IMG0a~~ and ~~IMG0b~~ — **MERGED TO `main` 2026-08-26** (PR #229, `e58acc1`), `docs/img-lonely-class.md`

**Shipped, and verified by the ship lane from scratch before it merged** — not
on the three judges' say-so. Case B was re-measured with `main`'s own module
served side by side in the same page (`main` commits `NEZ` silently at 1.00,
`main`+fix asks at 0.68, case A byte-identical across the two), it generalises
to `PAI` `TSC` `MMS` `GHE` `ICB` alone, and a lone `WEL` — a real code with no
confusable neighbour — stays silent, so this is not "one class means a
question". Over-asking was re-measured by driving the shipped confirm screen for
all fifteen corpus images and stepping every question screen: **16 over 15
imports, identical with and without the fix, and none of the 16 is the new pair
question.** Gates on the merged tree: `schedconfirm.mjs` 108/0,
`image-bench.mjs` 131/171 at 100% precision, `si-integration.mjs` 50/0,
`img-import.mjs` 67/0. Picture:
`shots/img-confidence/lonely-class-question-phone.jpg`. Full write-up including
the run-bracketing discipline it forced: `docs/img-lonely-class.md` §11.

**One process finding worth more than the fix.** Two sessions were writing to
this one working directory at once. `HEAD` was reset out from under the ship
lane mid-pass, which removed the fix from the tree **while gates were running
against it** and produced a convincing false defect. Nothing was lost, but two
of the three judges independently reported the same phenomenon, so it is not a
one-off. **Bracket every long verification run with `git rev-parse HEAD` and a
`grep -c` for a token only the change under test contains, and have the harness
print the thing under test (`CONF.walk`) and not just the result.** A green gate
measured against the wrong tree is the exact failure `scripts/verify/README.md`
exists to prevent.

**IMG0a is fixed and measured on both sides.** `neighbourDoubt()` now reads the
walking graph through the rest of the **week** when the class is alone on its
day, and falls back to a standing confusable-pair doubt **only** where the
schedule has nothing at all to compare against. Cases B and C ask now (0.68 and
0.65); **case A is unchanged at 0.62 with its original reason text**, kept as
the control. The over-ask side did not move: **16 questions over the 15-image
corpus before and after — 1.07 per import, image for image identical** — the
answer key still asks **0 of 49** (§2e), and `image-bench.mjs` is **131 / 171,
100% precision, 0 false positives before and after**, by condition included,
both runs on the same machine this round. `schedconfirm.mjs` went 101/0 → 108/0
with a **one-class-day case added to §2c and the three-class day kept as the
control**, plus a `PAI`-alone over-ask control. The residual hole is unchanged
and still reported pair by pair: 5 of 13 pairs raise a question, `PAI/PAT` is
still honestly invisible.

**IMG0b done.** `docs/img-bar.md` §"downstream parsing" no longer claims both
sides got the same parser — it states that `wayfindParseSchedule` is the
**paste/text** producer and that the photo path is `js/schedimg.js`'s own
bounding-box geometry (`grep -c` is 0, re-checked). The 36 and the 131 both
stand. `docs/img-verdict.md`'s import request count now carries a "do not quote
this" note naming all four readings of it.

**Still open on this feature: IMG1, IMG2, IMG3 below.** The original IMG0 text
is kept verbatim underneath because it is the record of how it was found.

**IMG0 — THE ONE REAL DEFECT THE INDEPENDENT PASS FOUND. A real-but-wrong
building code is committed SILENTLY, at 1.00 confidence, whenever the misread
class is the only class on its day.** Found by the adversary lane, reproduced
from scratch by the verdict lane with a positive control. Not a mood — the A/B
is below and it re-runs in about two minutes.

*The mechanism, with line numbers.* `neighbourDoubt()`
(`js/schedconfirm.js:617`) is the **only** check that can tell a real code from
the *wrong* real code — the lexicon, the room grammar and the clock all answer
YES to `NEZ`, and `building.lexicon` scores it 1.00 on its own. It has two legs
and both go blind together:

- Leg 1, the venue check (`:626`), tests the register name against
  `CONF.venue.unlikely` (`:334` — GARAGE|PARKING|FOOD SERVICE|…). Stadiums,
  gyms and dorms are excluded **on purpose** (`:329-333`), and the comment there
  names NEZ as *"the case this whole check exists for"*. So it cannot fire here
  by design.
- Leg 2, the walk check, calls `adjacentLegs()` (`:566`), which `continue`s on
  `o.day !== cls.day`, then `:650` reads `if (!legs.length) return null;`.
  **No same-day neighbour → no legs → no doubt, no question, no crop.**

*Measured cost.* Against the real register and the real
`data/walk_graph.json` (`@2026-07-30T16:47:30Z`, 158 codes), driving the real
module in a real browser:

| case | shape | `ask` | `overall` |
|---|---|---|---|
| A (control) | `NEZ 1.306` with WEL before and GDC after, same day | **true**, *"MEZ is one stroke from NEZ and is 8 minutes closer to the classes either side of it"* | 0.62 |
| B | the identical `NEZ` reading, alone on Friday | **false** | **1.00** |
| C | B plus WEL on Mon and GDC on Wed | **false** | **1.00** |

`M.apply()` in B and C commits `{building:"NEZ", room:"1.306", day:"Fri",
needsConfirm:false}` — **803 m** from Mezes Hall (real graph: `metres 803.36`,
9–13 min), full confidence, no chip, no "why". A once-a-week discussion, lab or
seminar is one of the commonest schedule shapes there is. `MMS`/`NMS` is a
second real pair with identical exposure; 13 confusable pairs exist in the
209-code lexicon.

*Why every green gate missed it.* `scripts/verify/schedconfirm.mjs` §2c tests
this exact NEZ misread — but only ever inside a **three-class day**, i.e. only
case A. The benchmark cannot catch it either: every scored class in the corpus
has same-day company. **The gate is green over the hole.**

*Repro.* Fixture shape is `mk()` from `scripts/verify/schedconfirm.mjs:503`
(`conf.building=92`, `from.building='lexicon'`, `flags.knownCode=true`,
`candidates.building=['NEZ']`). Serve on any port, load `?walk=1`, then
`await import('/js/schedconfirm.js')`, `await M.prepare()`, and call
`M.review()` on a one-class day. **Keep case A in whatever you write — without
the control, a silent result is indistinguishable from a broken rig.**

*Fix direction (not decided, the owning lane calls it).* Something has to speak
when there are no legs — the cheapest candidate is a distance-from-the-rest-of-
the-week test, or treating "member of a confusable pair" as a small standing
doubt rather than one conditional on geometry. Whatever lands, `schedconfirm.mjs`
§2c needs a **one-class-day** case added or the gate stays green over it.

**IMG0b (docs, five minutes) — stop publishing two sentences.** (1)
`docs/img-bar.md:75-81` claims the bar and the feature got *"the same parser"*
(`window.wayfindParseSchedule`). They did not: `grep -n
"wayfindParseSchedule\|schedParseRows" js/schedimg.js` is **zero hits** — the
photo path runs its own bounding-box geometry pipeline, which is the main lever
between 36 and 131. Correct or drop the fairness framing; the 131 itself is
sound and was reproduced twice. (2) Nobody should quote the import
**request count** again — it reads 165 / 136 / 99 / 30 across four measurements
of the same image. Zero-bodies / zero-needles / zero-new-hosts is the claim.

**IMG1 — a class the import DROPPED needs a way back that is not
"re-photograph everything."** `applyGroup()` (`js/schedconfirm.js:1467`) refuses
a reading nothing believed and nobody confirmed, which is correct and is the
whole reason precision is 100%. But a refused class then has no day-view row and
no chip to tap, so the only recovery is deleting the schedule and starting over.
This is the population behind the 131-vs-134 gap and the whole of what a student
gets from images 06, 08 and 11.

**The fix:** keep a lightweight record of the refusal (course, day and time
only) instead of discarding it, and add one line to the result screen — *"3
classes from your photo couldn't be confirmed and weren't saved — add them?"* —
opening the existing `WF_FIX` sheet in a new-class mode. Every part it needs
already exists from the integrate round: the sheet, the building type-ahead that
names `WEL` back as "Robert A. Welch Hall" and refuses `ZZQ`, and `impPlace`.

**IMG2 (small, whoever next touches that file) — `schedconfirm.mjs` rewrites
five committed JPEGs in `shots/img-confidence/` every time it runs.** A lane
that runs the gate and commits will commit five byte-different screenshots for
no reason. Wants a `--shots` flag like the other gates have.

**IMG3 (small, and NOT reproduced by the verdict lane — from the adversary
lane's evidence) — a refusal can explain itself with a fact that is not true.**
Fed a hand-built mockup of the app's own screen (sky, ground, six grey
rectangles labelled with real UT codes, an HUD reading "Time of day 14:32"),
`wayfindImageExtract()` correctly saved **zero** classes — but the `unsure`
entry's `why` text read *"there are at least 8 classes drawn on this calendar,
but the writing inside them is too small or too blurred to read."* It is not a
calendar and nothing is drawn on it. Traced to `findBlocks()`'s generic
rectangle counter, which fires on any image the main pipeline read nothing from,
with no test that the image is calendar-shaped. Reproduced twice by that lane,
deterministic. **Bounded** — nothing reaches `classes[]` and the item shows in
the "couldn't read" section, so no wrong class is presented as read. But the
whole product promise is that it says true things about what it saw, and this
sentence invents both a category and a count. A cheap fix is to make the count
conditional on the layout classifier already having said `grid`.

**What is NOT queued, on purpose:** more OCR recall on the angled week grids.
`docs/img-extract.md` measured at 2x/3x/4x under four page-segmentation modes
that the weekday names are not in those JPEGs. Those three images are at the
legibility floor of the picture, and the honest failure they already produce
("10 classes are drawn here, the hour scale did not read") is the right product
behaviour. **The corpus is also entirely synthesized** — the highest-value next
measurement on this feature is not a better reader, it is one real photograph.

## ~~SCHEDULE IMPORT GAUNTLET~~ — **MERGED 2026-08-25 evening.** SI1, SI2, SI3, SI5, SI6 closed; SI4 half-closed and half is Simeon's (`docs/si-seams.md`, `docs/si-fold.md`, `docs/si-doors.md`)

**All five pieces plus the integration branch are on `main`.** The morning's
refusal was correct and it was acted on rather than re-argued: two builders
fixed the six defects, four fresh-context checkers went over the result with
their own scripts, and the ship lane re-ran the gate and `walkmeter.mjs` on the
tree **after** `main` was merged in, not on the branch in isolation.

**`si-integration.mjs`: 39/50 → 45/50 → 49/50.** Two interleaved reps on the
merged tree, identical both times. The one red gate is named below and is red on
purpose.

**`WAYFIND.on` is still `false`** (`js/wayfind.js:88`), confirmed after the merge
and in the shipped production bundle. Nothing about the walking feature is
visible to anyone who has not typed `?walk=1`.

### What closed

- **SI1 — the import screen calls the parser now.** `impRawRows()` is `async`
  and `await`s at `js/wayfind.js:12034`; the screen reports which decoder ran
  through `window.wayfindImportResult().decoder`. **2 of 7 → 5 of 7** placed on
  `manual-paste.txt`, the same five the parser lane places (`GDC MAI PAI RLP
  WEL`). The stand-in decoders survive as a real fallback for a parser throw.
- **SI2 — the day view shows YOUR classes.** The published object carries
  `events`, `#wf-day-btn` asks for the imported schedule first, and the
  `wayfind:schedule` listener that did not exist now does. The demo can only
  appear when nothing has ever been imported and carries an `EXAMPLE` badge in
  the header plus "sample data, not your schedule" in the footer. Verified on
  the merged tree: all four of `M 340L / RTF 305 / C S 439 / EE 460R` on screen
  and in time order; zero occurrences of `CMS 306M / C S 429 / BA 101S / J 310F`.
- **SI3 — the import is saved and the SHIPPED guard arms off it.**
  `WAYFIND.store.save()` is called at `js/wayfind.js:12844`. Reload keeps the
  schedule, Delete wipes it and it stays gone through a fresh load, and the
  egress guard now reads **watched=30, worker messages inspected=107, blocked=0**
  during a real import — it read `0/0` before. A live positive-control leak
  (fetch + sendBeacon + Worker) is caught by the shipped guard, by the gate's
  `ctx.route` capture and by a raw TCP sink outside every browser API; the guard
  re-arms afterwards. 17 schedule-derived needle strings, zero found in any
  captured request.
- **SI5 — one app, one answer.** The import screen's hard-coded twelve-row
  unreachable-buildings table is deleted; `impPlace()` asks `wayfindOffMap()`
  and `wayfindSearch()`, which cannot go stale because they ARE the router.
  SSW, HLB and GDC come back `ok`; the ten Pickle codes `offmap`, each with its
  own distance; nothing `nodoor`.
- **SI6 — one line, as predicted.** `js/wayfind.js:9314` is now
  `if (entry && !entry.offMap)`, so an off-map entry falls through to the branch
  that was already right. MER went from *"It is in the building list, but
  nothing is mapped to walk to"* to *"MER is 11.1 km north of campus — off this
  map · This map is main campus only."* **Consequence stated rather than
  buried:** the day view prints no building-name line for an off-map class (its
  own rule), so that row lost the words "Microelectronics & Engineering Research
  Center". Code, room, distance, direction and reason all remain, and the import
  screen names the building in full. The name is in `entry.display` if the
  day-view lane wants it back.
- **SI4, the measurable half.** Ceiling raised to the `84vh` the import screen
  already uses (`--wf-sheet-vh`, one line to move; the bottom edge does not
  move, so the joystick rule is intact) and the panel scrolls, with the close
  button sticky so the way out cannot scroll off. **Nothing imported:** sheet
  496 px, content 494 px, `overflow-y: auto`, nothing scrolls. **After a real
  import and a reload — the state where Delete matters:** content 548 px against
  523 px of phone, privacy line and Delete **on screen at rest**, map credit
  16 px below the edge, reachable with a 27 px swipe (confirmed both by
  scripted `scrollTop` and by a real `page.mouse.wheel`). The privacy defect —
  a student on a 390 px phone could not tap Delete — is closed.

### What did NOT close, and is not a bug

- **SI4's taste half. This is the one red gate, and it is Simeon's.**
  `the sheet offers ONE way to import a schedule, not two` — `#wf-day-btn`
  ("Import my class schedule", `SAY_D.open`, `js/wayfind.js:8680`) and
  `#wf-imp-entry` ("Import your class schedule", `SAY_IMP.entry`,
  `js/wayfind.js:11746`) are both still on the sheet, wording almost the same
  sentence, doing different things. **Nobody may collapse them without his
  answer** (CLAUDE.md rule 9). Picture: `shots/si/doors/two-doors-vs-one.jpg`.
  Argument: `docs/si-doors.md`, which recommends one door and did not apply it.
  **One door is worth 66 px**, four times the 16 px the map credit is short, so
  his answer closes the phone layout outright as a side effect. Read "49/50" as
  *one duplicate-UI question parked on a taste call*, not as one point of polish.

### Why merging at 49/50 was the right call, not "merging red"

The rule that forbids merging red forbids merging a **correctness** failure.
This gate is not one. The failing assertion asserts a design choice that
CLAUDE.md rule 9 reserves for Simeon, it is documented as red-on-purpose in two
places, and **the whole surface it describes is behind `WAYFIND.on = false`** —
gate section 9 confirms on the merged tree that `?clip=1`, `?autopilot=1`,
`?sliderdemo=1` and the plain page carry none of the walk or import UI, with
zero console errors on each. Nothing reaches a stranger. Leaving five closed
defects unmerged to wait on a taste question would have been the worse trade.

### One correction to this section's own earlier text, so the next lane is not sent in with a false premise

The SI1 bullet as originally written said the fixture to import is
`scripts/verify/schedule-fixtures/integration-tuesday.ics` and that
**GOV 312L, PHY 303L and MAI 220** were the three being dropped out of **seven**
classes. Those are two different fixtures conflated. `integration-tuesday.ics`
holds **six** `VEVENT`s and contains no MAI 220 at all (M 340L, RTF 305,
C S 439, EE 460R, GOV 312L, PHY 303L) — on it the result is 5 placed, 1
rejected, and the rejected one is MER 1.906, named and explained. The "7
classes / GOV 312L / PHY 303L / MAI 220" language describes `manual-paste.txt`,
and on that file GOV 312L, PHY 303L and a correctly-spelled MAI 220 all place
successfully; its two genuine failures are a typo'd `MAII 220` and a room-less
`PSY 301` line. The **2 of 7 → 5 of 7** headline is real and is measured on
`manual-paste.txt`; only the fixture name attached to it was wrong. Counted and
confirmed on the merged tree.

### Branches

`acer/si-gaps`, `acer/si-dayview`, `acer/si-parser`, `acer/si-ui`,
`acer/si-privacy` and `acer/si-combined` are all fully contained in `main` and
were deleted, locally and on the remote. The merge resolution, the gate
(`scripts/verify/si-integration.mjs`) and its fixture are on `main` now, so
nothing that was worth keeping lives only on a branch.

### The landmine, still root-caused and still worth reading

`js/wayfind.js` once presented a 14,519-insert / 12,685-delete diff on a
1,834-line change. The cause was not the line-ending setting alone: the file
carried a raw zero byte used as a dedup separator, git classifies any file
containing one as binary, and binary files are exempt from line-ending
normalisation — so the working copy was stored verbatim and every line read as
changed. It also made `grep` refuse the file. Fixed on `acer/si-combined` by
writing the escape instead (`js/wayfind.js:13258`); identical string value, file
is text again, diff went to a clean 1,834/0. **That is the only line of any
branch's code the merge altered.** This ship pass checked `git diff --stat` and
scanned for zero bytes before every commit; neither fired.

## ~~WALK GAUNTLET~~ — INTEGRATED AND MERGED 2026-08-24 (PR #223, `docs/walk-progress.md`)

All five walk lanes (`w-door`, `w-sidewalks`, `w-stairs`, `w-lit`, `w-ui`) plus
the baseline are merged to `main` and their branches deleted. **The number:
extra metres over the twenty class-to-class pairs the router makes worse went
795.3 m → 87.0 m, and the signed total +209.5 m → −393.7 m.** All 38 ends land
at the door UT publishes. `walkmeter.mjs` exit 0, self-check drift 0.00 m.

**`WAYFIND.on` is still `false` and was deliberately NOT flipped.** The routing
is ready and the gate is clean; what is missing is that `stairs` and `lit` were
never judged, and those two make the accessibility claims ("step-free", "no
mapped streetlight along this route"). A wrong distance costs a detour; a wrong
step-free claim strands someone. That is the open item before the switch.

Still open, and none of it blocks the merge:

- **W1. `stairs` and `lit` have no blind verdict — judge them before flipping
  `WAYFIND.on`.** `w-stairs`' only verdict is round 1 `oursWins=false`
  (`bdff3f8`, Citymapper bar unfetched); rounds 2–8 were never judged. `w-lit`
  was never judged at any round. For contrast, `w-ui` DOES have a real blind win
  (`06dd719` round 8, Citymapper's own frames shuffled and judged before the
  reveal), and `w-door`/`w-sidewalks` have independent verdicts against `main`
  but not blind ones. These two are the gap, and they are the two that make the
  accessibility claims.
- **W2. PHR→BIO is unmeasurable.** BIO's UT-verified door (286) carries empty
  node/cost arrays in `data/walk_graph.json` — never snapped to the path
  network. A bake gap for whoever owns `scripts/bake_walk.py`, not a router bug.
- **W3. Two pairs still meaningfully worse than their UT-door alternative:**
  `wag-gar +38 m`, `wel-pai +33 m`.
- **W4. 6 endpoints have no confident UT correction** (WEL, CAL ×2, CBA, UNB ×2,
  and the ambiguous RLP/UTA cases) and fall back to the app's own door.
- **W5. 11 UT buildings cannot be routed to at all** — 10 are at the Pickle
  campus 11 km north and off this map; SSW is not in UT's own register.
- **W6. The ribbon still floats 22 cm over a marked street crossing.**
  `WAYFIND.routeBaseM` = 0.22 m is right for paving and wrong over a `roadarea`
  crossing, which sits at z=0. The fix is a per-feature base in `ribbonPolys()`;
  `js/wayfind.js` is free now that all five lanes have landed.

## ~~GROUND CRAWL~~ — RE-JUDGED 2026-08-22, `g-blur` SHIPPED (`docs/ground-rejudge.md`)

The "38.27%, refused with 0.00pp on all three candidates" verdict above was
measured at a `street-drag` pose with **the camera buried inside a surface**
(`a80502c`, `docs/pose-audit.md`) — hiding all 55 ground/road layers there
changed only 2.4% of pixels, against 16% at the corrected pose, and the two
frames were visually identical. Every number in the old version of this entry
is void, not confirmed. See `shots/shimmer/posebug/`.

**Re-measured at the corrected pose** (`shimmer-poses.json`'s current
`street-drag`, subject-in-frame confirmed by eye): baseline crawl is **3.33%**,
not 38%. All three candidates DO move it, repeatably (0.00pp noise floor,
byte-identical repeat runs): `g-blur` **-0.34pp** (3.33→2.99%), `g-coarse`
**-0.27 to -0.29pp** (own noise ~0.02pp), `g-zoomfade` **-0.24pp**. And
hiding every layer `js/ground.js` owns now DOES move the number (3.3%→2.49%,
~25% reduction) — the "it isn't `js/ground.js` at all" conclusion was also an
artifact of the buried-camera pose.

**`g-blur`'s table is now ported into `js/ground.js` on `main`** — largest
effect of the three, cheapest mechanism (draws once at load, shared kernel),
eye-checked clean on the highest-risk surface (Speedway herringbone,
before/after indistinguishable). `g-coarse` and `g-zoomfade` are dominated
(smaller effect, real added cost or complexity) and NOT shipped; their
branches can be deleted. Full numbers, the isolation re-test, and the
reasoning: `docs/ground-rejudge.md`. The z-fight/coplanar hypothesis in the
old entry below was never run — still open, now lower priority since the
real number is 3%, not 38%.

<details><summary>Original (void) verdict, kept for the record</summary>

The `street-drag` low pass down Guadalupe measures 38.27% crawl and did not
move across two full rounds of window-shimmer fixes (`docs/shimmer-brief.md`).
The working theory was that this was `js/ground.js`'s own `fill-pattern`
ground/road texture aliasing — untested until this round.

Three candidates were built and all three refused, each with a zero measured
effect on the number: `acer/g-blur` (isotropic band-limit, 0.00pp), `acer/
g-coarse` (redraw coarser at source, 0.00pp + real +27% cold-load cost),
`acer/g-zoomfade` (fade at grazing pitch, 0.00pp, no regression). The actual
finding was said to be that it isn't `js/ground.js` at all — stripping every
layer that file owns left the crawl completely unchanged. **All of the above
was measured at the buried-camera pose and is void.** Full old writeup:
`docs/ground-verdict.md`, `docs/ground-cost.md`.

</details>

## POSE HYGIENE — five more files had the buried-camera bug, fixed 2026-08-22 (`acer/q-audit`)

`a80502c` fixed the buried-camera `street-drag` pose in `shimmer-poses.json`
but never propagated the fix to five sibling files that had copied the exact
same broken coordinates: `shimmer-poses-front2.json`,
`shimmer-poses-iso-drag.json`, `shots-drag-front2.json`,
`shots-street-only.json`, `shots-street-wall.json`. All five now carry the
verified pose. A static scan covered all 417 poses across 95 files for the
known bug signature (100%, no browser needed); a live browser pass visually
confirmed 27 of them before ~40 concurrent sibling Chrome processes made
finishing the rest impractical this round — the remaining ~390 are unverified
by eye, only by coordinate pattern. Full method: `docs/pose-audit.md`.

## Z1 — "buildings in downtown slide in from the horizon" — FIXED at the opening, honestly partial mid-flight (2026-08-22, `acer/f-z1`)

**The fix (`acer/f-z1`, js/app.js):** the two recorded reel flags
(`?autopilot=1`, `?timelapse=1`) no longer lift the veil on a flat 7 s
timeout — they hold it on the intro's own source gate (`introGate()` +
`gateHolds`, so `austin-outer` must actually report loaded over consecutive
polls) with a hard ceiling `AP_VEIL_MAX_MS = 24000` so a slow network can
never hold the screen forever. Measured before/after with interleaved reps
(`shots/f/z1/`, full write-up at the bottom of `docs/z1-slidein.md`):

- **Under load (2× CPU throttle, the state he reported it from), the old code
  lifted the veil with ZERO `austin-outer` tiles loaded** — all four opening
  sources missing, downtown literally empty land on camera
  (`shots/f/z1/before2x-f00s.png`). The gated build opens with 17 tiles
  including the coarse ancestors behind the veil, full skyline on frame one,
  both reps. Cost: ~5 s more veil under that load, ~0 s on a quiet machine
  (where MapLibre's `idle` event was already saving the shot by luck).
- **Honestly partial:** ~21 tiles still stream in per flight (last ~+38 s in),
  because they belong to viewports the camera has not reached yet — no veil
  short of ~46 s can pre-load them from js/app.js. But with the opening
  viewport's ancestors resident, those late arrivals refine buildings that
  are already standing instead of materialising them; frames read at
  0/2/4/10 s post-fix show no visible slide-in. If it is ever still visible
  on his phone recording, the remaining lever is per-source prefetch inside
  MapLibre territory, not reveal timing.
- Shot A contract re-verified: opens at AP_TOUR waypoint 0 exactly,
  forward-only, joystick nub driven; plain page / `?intro=0` / `?tour=1`
  timing untouched to the millisecond; no console errors anywhere.

The settling evidence below is kept as written — it is the reason the fix
went where it went.

### The settling pass (2026-08-22, `acer/r-slidein`) — kept for the record

**It is confirmed to be MapLibre streaming the `austin-outer` vector tile
source while the camera flies at it, spanning almost the entire ~45.6 s
flight, not a one-time startup burst.** Confirmed two independent ways on a
quiet machine: a timestamped tile-arrival log (first tile at t=7915ms, last
new tile at t=46213ms of the flight) correlated against the camera's own
pose, and a magenta-mask hide of every layer `js/outer.js` owns — the entire
downtown skyline vanishes and nothing else in frame moves a pixel, confirming
the appearing buildings are 100% this source's geometry. Screenshots of the
progressive densification: `shots/r/slidein/flight-*.png`. Full evidence:
`docs/z1-slidein.md`.

**No code changed — the fix is not reachable from this lane's files.** The
actual lever is raising the prewarm hold (`AP_PRIME_MS`) or otherwise
delaying the veil relative to `austin-outer` finishing load — both live in
`js/app.js`'s `reveal()`, not `js/outer.js`/`js/lod.js`/`js/tiles.js`.
`js/tiles.js`'s only lever (`TILES.maxzoom`) is shared across all five tiled
layers and too broad a blast radius to pull without evidence. **Whoever owns
`js/app.js` next: raise the prewarm hold past the ~46 s window (costs opening
delay) or accept this as what a tile-streamed skyline does at this camera
speed — both are legitimate, this settles which mechanism it is, not which
trade-off he wants.**

The paragraphs below are what was already known before this pass and were
not re-derived:

Reported 2026-08-21 watching `?autopilot=1`: *"buildings in downtown in shot A
start like sliding in from the horizon. Can we try infinite range?"*

**Not investigated — he needed the machine to record and this was dropped.** Do
not assume the answer; the sibling report in the same message ("the Tower has a
black rectangle") looked like a render-distance problem and turned out to be the
tile simplifier, so the obvious lever would have done nothing there either.

What is already known and should not be re-derived:
- `js/lod.js` is **altitude**-based, not horizontal-distance based, and it drops
  whole draw passes, never individual features. Its header documents why
  per-feature distance culling is impossible in this stack (`['within', poly]`
  culls 100% of a fill-extrusion layer — measured in `scripts/verify/lod-within.mjs`).
- Shot A flies at **119–216 m** against a fine-tier threshold of 495 m at
  cinematic, so **LOD is dropping nothing during this shot**. Measured at six
  points through the flight. Raising `renderDistance` cannot be the fix.
- `renderDistance: 1500` already means unlimited (`LOD.unlimitedAt`), so "infinite
  range" is a one-value change in `PRESETS` if it ever turns out to be the answer.
- **2026-08-22 (`acer/q-slidein`): still could not get a trustworthy visual
  verdict.** Structurally confirmed `map.isSourceLoaded('austin-outer')` never
  reaches true across a long tracked window even with the prewarm
  (`AP_PRIME_MS`) active — consistent with the tile-streaming theory below.
  But the session had ~10 sibling browsers running at once, and one timed run
  came back untrustworthy by this repo's own rule (a nominal ~40 s flight took
  71 s+ of wall time, and consecutive checkpoints landed on an identical
  frame) — not kept as evidence either way. Needs a re-run on a quiet machine.
  The likeliest levers, `AP_PRIME_MS` and the PMTiles `maxzoom`, live in
  `js/app.js` / `js/tiles.js`, outside `js/outer.js`/`js/lod.js` — no code
  changed.

Most likely candidates, in order, none confirmed: MapLibre streaming vector tiles
into the frustum as the camera advances (i.e. it is tile LOADING, and no range
setting fixes it); the `outer-*` layers' `minzoom` in `js/outer.js`; MapLibre's
own far plane at a flying pitch.

**Use the magenta mask (HANDOFF §48) to establish which layer the appearing
buildings belong to before concluding anything, and run it on a quiet machine —
this one has not yet had a trustworthy attempt.**


## ~~THE OPENING SMEAR~~ — FIXED 2026-08-22 (`acer/f-smear` diagnosed it, the ship lane applied it)

**It was never a depth fight at all.** `buildings-shadow` (js/shadows.js) is a
2D fill that paints over every pixel drawn before it, and js/outer.js inserts
the whole downtown ring BELOW it — so at the steep opening angle the campus
ground shadows, compressed into the horizon band, smeared their dark hulls
straight across the downtown towers. Proven positively: magenta on
`buildings-shadow` alone turned the entire tear magenta; magenta on every
extrusion family left it dark (`shots/f/smear/`, `docs/smear-fix.md`). Both
prior diagnoses (duplicate towers; depth-buffer precision) are disproven.
The fix is one `moveLayer`: the shadow fill now tucks itself beneath the
ring's lowest layer once the ring lands (js/shadows.js, constants
`RING_BOTTOM`/`TUCK_POLL_MS`/`TUCK_TRIES`). Re-verified independently by the
ship lane on the merged tree: tear gone at the exact settled pose
(`shots/f/ship/smear/`), shadows still draw, crown intact at z16.25, night
glow intact at p=0.92. Same defect class left open on purpose:
`buildings-ao` and `night-tower-pool-fill` also sit above the ring (faint,
never dominated a frame) — see `docs/smear-fix.md`.

<details><summary>Original diagnosis (Aug 17, superseded)</summary>

## THE OPENING SMEAR — DIAGNOSED, NOT FIXED, AND THE OLD AVOIDANCE WAS WRONG (morning of Aug 17, HANDOFF §168)

The dark band that tears across the downtown towers for about two seconds after
the title card lifts **is not the app still loading.** Every "not ready yet"
theory was tested against the live site and every one is wrong — it is not the
facade atlas, not a missing mipmap, not a coarse tile, not the lazy door load.
**It is the opening camera position.** The intro starts over downtown at a very
steep look-down, and at that angle two overlapping copies of the same downtown
towers stop being able to tell which is in front.

Proof: load the site with the intro switched off, leave it 25 seconds until
everything says finished, then move to that exact camera position — the tearing
is there, and it is there again after flying away and coming back. Two shots of
the same held frame differ by literally zero.

**So "give it a moment before you record" does nothing.** What works: use the
tour clip, which never goes near that angle; or start the recording three
seconds late, because by then the camera has tilted down on its own. And know
that tilting steeply back down over downtown by hand brings it straight back.

**Nothing was changed.** The real fix is either a rebuild of a data file or a
reframing of the opening shot, and neither is a thing to do on the morning of a
shoot with the site verified GO. Pictures: `shots/smear/`. Left open as **Y25**:
stop the outer-tower bake and the detailed buildings bake putting two copies of
the same downtown towers in the same place.

**Correction, 2026-08-22 (`acer/q-slidein`): it is NOT two duplicate copies of
the same downtown tower.** Re-reproduced with a fresh magenta mask on
outer-tower (`shots/q/slidein/smear-repro-*.jpg`). Hiding the `buildings-*`
family (core campus buildings) kills the tear AND un-hides a basemap "UT
Tower" label that had been occluded behind it — the near-camera occluder is
the real UT Tower / core campus geometry, ~2 km from the outer-ring downtown
tower it's fighting with. Confirmed by data: no `outer_ring.geojson` t=1
tower centroid falls inside the core `buildings.geojson` bbox (0 of 243), so
there is no literal duplicate footprint to filter out. This reads as ordinary
depth-buffer precision loss at extreme view distance under the steep,
near-horizontal opening angle (pitch 78 of 90) — the same class `js/outer.js`'s
own far-plane comment already names, not a duplicate-geometry bug. Y25 as
written ("stop the two bakes putting two copies... in the same place") is the
wrong fix — there is nothing to filter out of either bake without deleting a
real building. Still nothing changed; still needs either a reframe of
`INTRO.start` or a camera near/far clip change, both outside "don't touch it
on shoot morning."

</details>

---

## THE MORNING OF THE SHOOT — read `docs/aws/go-nogo.md`, the list is at the top

Overnight the three things the rehearsal admitted nobody had done were done, on
the live site: **the plain opening flight was watched end to end** (it is good;
the graphics warning it was supposed to throw did not appear once in five
loads), **six walking routes were actually typed and read** (they work, and one
of the frames is the best picture this project has made), and **every URL and
keystroke in the recording brief was re-driven** — five of its instructions had
gone stale and are now corrected in place.

**The two things worth knowing before you press record.** Put
`?preset=cinematic&drift=0` on every URL: without `drift=0` a shot you hold
turns itself 59 degrees in 75 seconds and slides the sun. And **make the browser
window taller than 16:9** — below that, pressing `R` gives you a nice sunset
picture with no UT Tower in it at all.

One new blemish, and it lasts two seconds: on the plain URL, the moment the
title card lifts, a dark smear lies across the downtown towers. It clears on its
own. Use the tour and you never see it.

## THE NIGHT OF AUG 16, IN PLAIN WORDS (morning report — full story in HANDOFF §161; last night's passes in §162-§167)

About twenty separate runs. Everything that passed is merged, `main` is
recordable, and nothing went in red.

**What you would notice if you opened it now.** The city is roughly **three
times faster in the frame** — at walking height it draws 167 frames in the time
it used to draw 98, and the slowest thing in the scene turned out to be the app
re-uploading the same window texture every frame for nothing. The **storey
bands** shipped on campus and West Campus: the walls above the doorways now read
as floors instead of a pegboard, and in blind tests against the live site both
walls **won**. The **ground has grain** when you stand on it. You can **type a
building and walk to it** — 135 of 198 buildings now have a route that puts you
**0.00 m from the door the app actually draws**. The **BOOST button moved** out
from under your steering thumb.

**One thing was tried and refused, on purpose.** The remaining wall defect is the
*vertical* barcode, and somebody built it as real geometry to see if that fixed
it. It did not, and the reason is arithmetic: a bay is 6–8 m wide and the stripe
is 0.12 m, so geometry can add a thing but it cannot subtract one. Real windows
stay the honest answer, and they are weeks of work, not days. Picture is in
`shots/facade/`.

**What broke and got caught.** The suite went from **25 gates green of 38 to 37
of 39** — after somebody noticed it had been *printing failures and then exiting
success*, so half the reds were invisible. The **idle screensaver was moving the
sun** underneath 38 different test scripts, which means a lot of past sky
readings were measuring the clock. The **sunset washed out to pale blue** at one
notch of the time slider — fixed. The **Moody Center had no visible door**,
because the rule that places doors was reading nine authored files and not the
one file the renderer actually draws. And a **lockfile had been gitignored**, so
no fresh worktree could install a browser to test with — which is why some of
this took longer than it should have.

**The messes, because the record is worth more than the score.** A commit that
called itself a lockfile change **silently reverted 37 files** — a full session
of measured work left `main` ninety seconds after arriving, and nothing in the
log said so; another lane caught it and put it back. The test *runner* was
manufacturing false reds: nine of ten failures in one pass were three browsers
fighting over one CPU, not the city. Several "defects" dissolved when somebody
actually stood in front of them — they were the camera, not the city. And a
performance number quoted all week turned out to be **cache temperature, not
code**.

**One gate is still red on `main` and it is red for a good reason.** See **Y24**
below: two front doors from two different buildings are being drawn in the same
doorway. Pictures: `shots/close/y24/`. **The CAUSE is now established and the
fix is written, measured and shipped OFF — see R3.** It is off because the
defect is invisible on camera and the fix is not.

**Still open, honestly.** Real windows (weeks). **460 of 656 doorways have never
been looked at.** 63 buildings still have no route. And the performance budget
is still missed on the outer ring, where the cost was measured to be **one query
call**, not the loop everyone wanted to optimise.

**The two-finger altitude gesture is NOT inverted, and that claim is now
withdrawn.** It was carried in this file and in `docs/mobile/` for weeks and
nobody had driven it. Driven at 393x852 with real touch events, two interleaved
reps each: **pinch closed CLIMBS, spread DESCENDS** — which is exactly what
every map does, because pinch-closed zooms out, zooming out moves the camera
further from the ground, and further from the ground is up. The doc treated
"away" and "lifts you" as opposites. **Do not invert it.** See R5 below.

---

## THE OVERNIGHT BLITZ, IN PLAIN WORDS (morning of Aug 16 — full story in HANDOFF §127, pictures in `shots/blitz/final/`)

Eight PRs merged overnight, nothing merged red, and the app is recordable
right now. What you'd notice: **you can type a building and walk to it**
(120 of 198 route, all 24 West Campus towers findable), **the Drag's upper
walls read as real masonry instead of a barcode**, **the ground has grain up
close**, **the app boots about three-quarters of a second faster** because the
door file now loads while you look at the city instead of before it appears,
and **`?clip=1&preset=cinematic` gives a clean chrome-free frame for the AWS
recording** (frame 01 in the final folder). Doorways on 57 buildings got their
era looks from UT's own occupancy register — judged blind against the old
build at seven poses: never worse, invisible from altitude. Still open, on
purpose: the windows-vs-storeys decision branch (PR #164) and the July docs
PR (#5). The two biggest unpaid bills are unchanged: nobody has measured the
frame cost of everything that landed (K1), and campus/West Campus walls still
need the Drag's close-range treatment (Y5's second half).

**UPDATE, later on Aug 16 (§131):** that second half is **DONE and merged** —
campus (#178) and West Campus (#179), both judged blind against the live site
and both WON. Walk the South Mall or Guadalupe now and the walls above the
doorways read as floors, not as a pegboard. **The remaining wall defect is the
VERTICAL barcode**, which is a shared-atlas problem in `js/facades.js` and is
written up as Y19. K1's frame cost is still unmeasured and still the top risk.

---

Rewritten 2026-08-04 from Simeon's fourth list. Everything above this in git
history is superseded. **The project has been submitted to the product manager.**

## The brief has changed — read this before anything

*"lets just not do those details for now. most of the timeframe u give for those
is spent me telling you things you got wrong and hand picking details for you to
add. i submitted this to the product manager so lets just focus on presentation
and performance now. so im gonna yap about things i want fixed instead of things
i want added"*

**PART G IS CLOSED.** Do not author more per-building facades. The judgement was
made and it was correct: the cost of that work is mostly HIM correcting it, which
is the opposite of what a submitted project needs.

**This round is FIXING, not ADDING.** Every item below is something already in
the scene that is wrong, or something about how the app presents itself. The few
that add geometry are there because a missing building reads as a bug (a stub
where the University Catholic Center should be), not because more detail is
wanted.

**And his standing instruction on verification, which is new and matters:**
*"dont just take my word for my recommendations, but also dont require hefty
verification to touch anything."* So: check that a thing is really what he says
it is before rebuilding around it, but do not build a measurement harness to
change a colour. Match the rigour to the risk.

---

## The traps that keep costing hours

1. **`python -m http.server` cannot test this site.** Use `scripts/serve.py`.
2. **A missing layer makes every metric look BETTER.** Verify with a picture.
3. **`node scripts/verify/harness-drift.mjs` before ANY pixel measurement**, and
   if you add a `<script>` it goes in BOTH `index.html` and `_harness.html`.
4. **`git pull` and confirm `0 0` against origin/main before you screenshot.**
5. **CAP CONCURRENCY AT THREE.** Eight agents froze the laptop for three hours.
6. **Do not run `git stash -u`** — it eats `scripts/verify/node_modules` and
   every script then dies with `Cannot find package 'playwright-core'`.

---

# PART K — AFTER THE FOURTH LIST. Run these once Part H/I/J have landed.

Ordered by what actually threatens the demo. **Mobile verification was #2 and is
CLOSED** — he tested on his phone 2026-08-04: *"i tested on my phone performance
is great and it looks amazing - only thing is the boost button is a bit off
visually but its great."* That removes the single biggest unknown in the project.

## K1. Measure performance and set a budget — JOBS 2 AND 3 DONE AND GATED 2026-08-16 (§143)

> ### GATED 2026-08-16 — read this before the list below, three of its numbers were the machine
>
> `docs/perf/measured.md` **§7** is the AFTER column, taken on the first quiet
> machine this project has had. HANDOFF **§141/§142/§143**, branch
> `acer/n6-boot`, merged.
>
> * **JOB 2 (facade atlas) — DONE.** 40.5–52.1 % of main-thread self time at
>   cruise → **1.9–3.0 %**. The 15–20 % below was LOW; the real figure was
>   38–52 %. `js/facades.js` `FACADE_ATLAS.RELEASE`.
> * **JOB 3 (`updateSky`) — DONE, and it was never the hog.** Measured with its
>   own CPU timer it is **0.69–2.5 ms per call**, not the 2–8 ms/frame §128
>   predicted. `window.__sky` now exists — that is `budget.md`'s G10.
> * **FRAME TIME, at last:** cruise best frame **47.8 → 15.2 ms**, walking at
>   night **27.6 → 10.8 ms**; frames per 3 s sweep 56 → 163 and 98 → 167. All 8
>   after-reps beat all 8 before-reps, no overlap.
> * **JOB 1 (boot) — PARTLY, and the number was wrong.** On an idle machine the
>   "2,744 ms task" is **702 ms** and the "7.07 s of blocking" is **2,236 ms**.
>   **Downtown is on the skyline at 6.1 s, not 24 s** — the 24 s was contention
>   plus the 10.5 s intro flight. The reorder in `js/outer.js` moved the worst
>   quiet rep 9,778 → 6,359 ms; the best case only moved 227 ms. `buildScene` is
>   still one synchronous block and is still `js/app.js`.
> * **JOB 5 (shader compile) — did NOT reproduce** at cruise (~0 %), but the
>   sweep started with programs already compiled. Probably a first-flight cost.
>   Still open, still needs the layer count.
>
> **Still not established:** anything under Simeon's real load, anything on a
> phone or a throttled CPU, and GC share went UP 0.5 → 2.2 %.

**The measuring half is DONE and the three documents exist** (HANDOFF §133,
branch `acer/n1-perf`):

| | owns |
|---|---|
| `docs/perf/payload.md` | bytes and node-side parse, off disk |
| `docs/perf/budget.md` | the frame budget, written by reading — a prediction |
| **`docs/perf/measured.md`** | **what a frame and a boot actually cost in Chrome** |

**The five things it found, in the order to fix them.** Nothing below was
fixed — every one of these files belonged to another lane the night it was
measured.

1. **Boot blocks the main thread for 7.07 s out of the first 8 s, and one
   single task is 2,744 ms.** This is Simeon's own complaint, photographed at
   `shots/perf/boot-downtown-*.png`: veil gone at ~5 s, city completely FLAT at
   8 s, campus built by 16 s, **downtown skyline not on screen until 24 s.**
   `payload.md` says JSON parsing is ~15–20 ms a file, so **the freeze is not
   parsing** — it is what happens after, in `addSource` and the atlas build.
2. **The facade atlas is 15–20 % of every moving frame** (`getImageData` +
   `patchUpdatedImages` + `getImage`), with the time of day held CONSTANT. That
   is new-combos-entering-view, not the tod repaint. `js/facades.js`.
3. **`updateSky` is 93 % of everything that runs on a camera move** and 6–9 % of
   all main-thread time. `budget.md` §128 predicted 2–8 ms and attached a
   falsifier; the falsifier is not met. One function, no throttle, no counter.
   `js/sky.js`.
4. **Y7 ~40 ms, Y15 ~150 ms** — see those entries, both restated with numbers.
5. **16 % of a cruise frame is `getProgramParameter`/`getShaderParameter`** —
   MapLibre compiling shaders mid-flight against 219 style layers.

**What is NOT established and must not be read as clean:** frame time (2–10×
rep noise on a machine at 91–100 % CPU — there is no fps number in the
document), total wire bytes, anything on a real phone or a throttled CPU, and
`js/shadows.js`'s 2,428-hull rebuild plus the 4/s tod tick, which need the
autoplay clock running. **"Autoplay while walking" is still the worst state the
app can be in and is still unmeasured.** Full list in `measured.md` §6.

**`scripts/verify/perf-budget.mjs` is RED on `main` and should stay red** — it
was watched failing on the real overrun and watched passing on the same build
with loosened thresholds, so it is known to work. Do not re-baseline it.

### The original entry, for the record

**Nobody has measured frame rate or load time in about thirty-five merges**, and
in that time the app has gained 3,015 road polygons (+445 KB on an untiled file),
thousands of trees, authored buildings, food trucks, garden beds and a new intro.

His laptop already showed the first symptom — the intro flying over ground whose
buildings had not arrived. That is a loading-budget failure surfacing as a visual
one, and it will not be the last.

**Unmeasured is worse than bad.** Get the numbers first:
- `scripts/verify/perf.mjs` — NOTE IT THROTTLES THE CPU 4x BY DEFAULT. Quote the
  setting with the number or the figure is about a crippled machine (CLAUDE.md
  rule 10).
- `scripts/verify/boot.mjs` — per-source load timing, and `NET=4g` / `NET=3g`.
- `scripts/verify/payload.mjs` — total bytes.
- Minimum of interleaved reps, never one reading.

Then decide what to cut, and only then cut it. **He has said three times that
render speed and fps still matter** even while asking for quality over
production speed.

## K2. The mobile boost button is visually off

*"only thing is the boost button is a bit off visually but its great."* Shipped
in PR #128 and never seen on a real device until now. Small, pure presentation.

## ~~K3. Finish DKR~~ — ALREADY FIXED, verified 2026-08-22 (`acer/q-dkr`)

Still the most-asked-for thing in the project. The Mac lane rebuilt the four
sides, the real heights and the 2021 entry towers, and PR #114 unblocked the two
faults it could not reach — but **the seating is still a stepped cone** until
`bake_stadium.py` emits real deck bases into the void that fix opened.

**The base/void fix is already shipped in both files.** 367 of 649 seat bands
in `data/stadium.geojson` carry a nonzero base, 32 void soffits exist, and
`js/app.js`'s stadium-seating layer already reads
`'fill-extrusion-base': ['coalesce', ['get','base'], 0]`. Re-baked
`stadium.geojson` from current `bake_stadium.py` against its frozen snapshot —
byte-identical (sha256 matches), so nothing is stale. Fresh screenshots from
every angle a visitor sees it (west/north/east/south close, nadir, golden
hour, night — `shots/q/dkr/`) all show a real multi-deck bowl with aisles,
orange chairback sections, both south entry towers, and the videoboard — not
a solid cone. No code change needed.

## ~~K4. A clean full sweep, and READ every frame~~ — DONE 2026-08-22 (`acer/f-sweep`, `docs/sweep-2026-08-22.md`)

38 frames — 12 poses × day/dusk/night plus both reel-shot modes — all taken
AND read by eye. The pose set is committed (`scripts/verify/sweep-poses.json`,
deterministic under SwiftShader, so future sweeps can diff against these).
Every merge from this week checked clean: both reel shots compose correctly,
no film grain, new intro ending holds at all three hours, Tower night glow
clean. The judge lane re-read the key frames and confirms the findings are
real pixels, not prose. **Three NEW open findings came out of it** (K7 below).

## ~~K7. What the first finished sweep FOUND~~ — JUDGED AND SHIPPED 2026-08-22/23 (four lanes, all merged; HANDOFF §180, judge frames `shots/k7/judge/`)

1. ~~**A day-pale sheet on the night horizon at the SPAWN pose**~~ — ISOLATED,
   NOT A RENDER DEFECT (`acer/k7-nighthorizon`, `docs/k7-nighthorizon.md`).
   The sheet is the outer ring caught MID-RETINT: the dusk→night recolour
   rebuilds per-tile paint asynchronously (~6 s under SwiftShader) and the
   sweep's capture landed inside that window. Reproduced on demand, ruled out
   five other mechanisms, and `night-pale.mjs` now refuses to count a scene
   still converging (two samples 900 ms apart must agree). Judge re-verified:
   settled spawn-night is clean (`shots/k7/judge/H1-spawn-night-settled-newsnapshot.png`),
   `night-pale.mjs spawn` runs green on the merged tree. Open request on
   record for `shot.mjs`'s settle to compare two captures — without it any
   pose captured right after an hour change can freeze this class again.
2. ~~**Far-ring vegetation outlines ignore the time of day**~~ — FIXED
   (`acer/k7-greenring`, `docs/k7-greenring.md`). Not ring geometry: the
   basemap `park` fill's authored constant mint `fill-outline-color`, which
   the hourly retint never touched. Isolated by magenta mask (that one paint
   property owned all 159 squiggle pixels). `js/outer.js` now copies the
   fill's own just-tinted colour onto the outline every retint; knob
   `OUTER.vegOutlineTint`. Judge re-verified with own frames: night squiggles
   159→0, day parks keep their legitimate green
   (`shots/k7/judge/H4-city-night-after-merge.png`, `H4-city-day-after-merge.png`).
3. ~~**Lens-flare ghost rings on buildings with the sun off-screen**~~ —
   FIXED (`acer/k7-flare`, `docs/k7-flare.md`). The gate tested the front
   HEMISPHERE (~75°) while the frame is ~42° wide, so a sun 300+ px off-screen
   still drew its ghost chain mid-frame. The disc-anchored elements now fade
   with the disc's distance outside the viewport; knob
   `FX_TUNE.FLARE.OFFSCREEN_SOFT`. Judge re-verified both ways: rings gone at
   westcampus-dusk, designed flare intact with the sun IN frame at H3
   (`shots/k7/judge/westcampus-dusk-after-merge.png`, `H3-tower-dusk-control.png`);
   `graphics.mjs` 27/27 on the merged tree. The day-frame rust streak is NOT
   this defect (flare changes zero pixels at that pose) and did not reproduce —
   still open, see K8.

The floating blob/cuboid family — IDENTIFIED OBJECT BY OBJECT, honest refusal
to fake a fix (`acer/k7-floater`, `docs/k7-floater.md`, no code changed): the
photographed sky teardrop in phone Shot A is a MapLibre tile-streaming
transient of the Sixth & Guadalupe supertall's top (heals when tiles land;
narrowed by the merged prewarm, fully closable only by the Z1 veil lever);
a slab+mast over downtown is TWO crown stacks baked 11 m / 3.8 m above their
shafts in `outer_ring.geojson` (owner `bake_outer.py` + retile — needs
tippecanoe, whole-family snap rule written and verified to touch exactly 2
towers city-wide); the green cuboid near Kinsolving is a well-formed creek
canopy crown standing alone at building scale (taste, owner `bake_ground.py`);
the pale night blob is the Bullock dome wearing the Capitol's floodlit night
colour over a dark museum (owner `bake_capitol.py`, one authored colour).
Judge re-verified Shot A at 390×844 with touch on the merged tree: no
teardrop at lift+1/5/10 s, both reel shots compose correctly, zero console
errors (`shots/k7/judge/reel-A-*.png`, `reel-B-lift20s.png`). Still on
record: giant near-camera labels + labels through buildings (engine
behaviour, pre-existing).

## K8. NEW from the K7 judging: the FX canvas freezes a stale red glow on an idle map after a time jump (pre-existing; owner `js/graphics.js`)

Jump the hour to night and let the map go idle: a red-only dome (~+14 R over
the whole upper sky, G/B untouched) hangs in the night sky until the NEXT
camera move, then vanishes. Isolated 2026-08-23 by hide-and-diff: hiding
`#fx-canvas` removes exactly it; `triggerRepaint()` alone does NOT heal it; a
1° bearing nudge does (`shots/k7/judge/stalefx-before-idle.png`,
`stalefx-after-camera-nudge.png`, `stalefx-fxcanvas-diff-x4.png` — the diff
shows bloom's city ghost plus the red dome). Reproduced byte-identical on
`main` WITHOUT any K7 code (sky-patch mean R 23.8 with fx, 9.6 without, both
trees) — pre-existing, not from this round. It is the "faint red-only additive
sky glow" `docs/k7-greenring.md` logged as unidentified, and it is why several
still captures this round (including the K4 sweep's) carry extra sky red: the
last FX frame painted during the transition outlives the transition on an
idle canvas. Two real consequences: any scripted still taken after a p jump
with no camera move can wear a phantom glow (the nighthorizon lane's
two-captures-agree gate will NOT catch it — the stale canvas is stable), and
a visitor who slides to night and holds still keeps it until they move. Fix
direction for the owner: when `renderFX` runs with rays/flare dead and bloom's
input dark, it already clears — the stale frame survives because nothing
requests that final paint after the map idles; request one repaint (or clear
the canvas) when the time-of-day transition completes. Rust-streak note from
K7 #3 likely this same class.

## K5. Downtown still reads cooler and greyer than campus — PARTIALLY FIXED 2026-08-22 (`acer/r-downtown`)

In any wide daytime frame the two halves of the city do not look like they are in
the same light. PR #117 established it was "undifferentiated, not dark" and fixed
the spread — that was real, and this is what is left after it.

**Honest refusal (`acer/q-downtown`): measured, and the gap is real but there
is no fix inside one file that doesn't break campus.** Same wide day frame:
downtown B-R -13.5 / sat 8.8% / luma 162.9 vs campus B-R -49.4 / sat 30.2% /
luma 136.5 — matches HANDOFF #74's numbers from three weeks earlier, so it
hasn't drifted. `js/graphics.js`'s `GRADE` is one CSS filter over the whole
canvas — it cannot warm downtown without also warming campus, and campus
already matches its own reference photo (measured under-warm, not over). The
real remaining gap is outside this lane: `js/facades.js:1341`
(`mix(wall,[46,58,74],0.62)` on tower glass) and `bake_outer_facades.py`'s
`AMBER_CANCEL`/`GOLDEN` knobs. HANDOFF #74 and PR #137 reached the same
verdict twice already; this is a third confirmation, not a new lead.

**Fixed the reachable part 2026-08-22 (`acer/r-downtown`).** Two prior lanes
were right that `js/graphics.js`'s `GRADE` can't be the lever — but neither
owned `js/outer.js`/`data/outer_tower_palette.json`, and HANDOFF #74's own
population read shows the blue-grey cast is narrower than "downtown": the
streetwall is already warm, it's specifically the 243 glass TOWER buckets
that are blue-dominant. `warmTowerBuckets()` now nudges only tower day/golden
wall+glass colour toward warm/saturated, luma-preserving, classified per-bucket
so it survives a re-bake; midrise and night colours untouched. Bounded on
purpose — real downtown glass measures genuinely blue in reference photos, so
this closes about a third of the gap, not all of it: downtown tower B-R
-2 → -14 (was -13.5 in the refusal above; different pose), campus stays
byte-identical both runs. One taste knob, `OUTER.towerWarmAmount` (0 reverts,
1 ships), per CLAUDE.md rule 11. Screenshots: `shots/r/downtown/wideday-*`.
Both reel shots re-checked, no regression. **Still open, correctly not
claimed here**: the majority of the remaining gap lives in
`js/facades.js:1341`'s glass mix ratio and `bake_outer_facades.py`'s
`AMBER_CANCEL` — outside `js/outer.js`'s ownership.

## ~~K6. The graphics menu is too wordy~~ — ALREADY FIXED, verified 2026-08-22 (`acer/q-chrome`)

*"add making the graphics menu less yap"* — 2026-08-04, correcting PR #128.

**This is a correction to the instruction that produced it.** The brief was
"rename every control in plain language and say what it DOES" and the result
explains too much. A settings menu should be scannable: a short label, and help
text only where a control genuinely needs it. Cut the prose.

**Already shipped in PR #128 and #136 (2026-08-04) — QUEUE.md was never
pruned after they landed.** `js/graphics.js` already renders scannable
Speed/Light groups with one-line descriptions instead of tooltips. Confirmed
live, not from the doc: screenshotted the open graphics menu and all three
reel flags (`?clip=1`, `?autopilot=1`, `?sliderdemo=1`) at mobile size —
`shots/q/chrome/`. No markup or CSS change made.

---

# PART H — GLITCHES. A flickering frame kills a demo; these come first.

## ~~H1. The Tower's night glow is wrong in five separate ways~~ — ALREADY FIXED, verified 2026-08-22 (`acer/q-towerglow`)

*"at night, UT tower finally glows but its weird - the bottom part of the
illuminated prism glitches with the nonlit part they overlap and movement
triggers a glitch similar to the window one. also the main prism gradient is too
severe it goes into basically black. and its a bit too red should be burnt
orange. The top is fine. Is there a way that this can actually be light instead
of a colored surface? the base around it is too dark."*

Five things, and the first is a bug while the rest are taste:

1. **The lit prism and the unlit prism OVERLAP at the bottom and z-fight**, and
   movement triggers it. Two coincident surfaces — the same class as the ground
   fight PR #78 solved with a rank ladder. Fix the geometry, do not nudge a
   colour.
2. **The gradient runs to near-black.** Floor it well above black.
3. **Too red — it should be BURNT ORANGE.** UT's is `#BF5700`. Sample what is
   actually being drawn before changing it.
4. **The top is fine.** Do not touch it.
5. **The base around the Tower is too dark.**

**And the real question he asked: "Is there a way that this can actually be light
instead of a colored surface?"** Answer it properly in the PR. MapLibre has one
global directional light and no point lights, so a genuine emissive source is not
available — but the honest options are worth naming: a bloom/glow sprite behind
the tower, a lit ground pool under it, or brighter neighbouring surfaces to imply
spill. Say what you chose and why.

**All five already shipped, HANDOFF §62/PR #124.** Re-verified live rather
than trusting the comments: (1) `unstackShaft()` in `js/tower.js` lifts the
shaft's base 15.0 → 20.2, deleting the 5.2 m overlap with the unlit prism —
confirmed via `window.__towerShaftBase`; geometry-level fix, not angle-
dependent. (2) `NIGHT.LEVELS.shaft` floors at 0.30, sampled shaft column stays
visible top to bottom, no near-black band. (3) Sampled hue runs ~25-28° down
the shaft, matching `#BF5700` (27.3°) — burnt orange, not red. (4) Top
untouched, reads correctly. (5) `NIGHT.BASE` washes the Main Building
roofline and `js/night.js`'s `TOWER_POOL` adds a lit ground pool plus
brighter neighbouring surfaces — the honest answer to "can this be light":
no point lights in MapLibre, so pool + spill is what's available, and both
are already in. No code change; `js/tower.js`/`js/night.js` byte-identical
to `origin/main`. Evidence: `shots/q/towerglow/`.

## ~~H2. The window-density flicker is STILL happening~~ — ALREADY FIXED 2026-08-04, verified 2026-08-22 (`acer/q-windowflicker`)

*"UTC still has the window glitching where it rapidly alternates between the less
and more dense window pattern on movement. same with buildings behind dobie. and
U24. they all happen from a distance i think. alot of other buildings have the
window glitching so find thos out. kinsolving is one of them. and san jac and
jester this problem was supposed to be fixed a while ago idk why its still buggy"*

PR #103 fixed the HOUR flipping (day pattern at night). **This is a different
bug: the DENSITY flips.** Two mip tiers of the same pattern have different window
densities, and at a distance the tile zoom oscillates between them frame to
frame, so the wall visibly switches rhythm.

Named: **UTC, the buildings behind Dobie, Union on 24th, Kinsolving, San Jacinto,
Jester.** "They all happen from a distance" is the strongest clue in the report.

**Read HANDOFF §46 before touching `js/facades.js`.** The fix there was "every
mip tier must hold the same hour". The rule this needs is stronger: **every mip
tier must be the same PATTERN, differing only in resolution** — if a coarser tier
is drawn with fewer windows rather than the same windows at lower resolution,
that difference IS the flicker.

Reproduce it in a script: park the camera where a named building is far, orbit or
dolly slightly, and sample its wall across frames.

**PR #103's fix was already correct, and this round explains what's left.**
`f0a8fdc` (same day) fixed the CONSEQUENCE — both mip tiers now draw the
identical window rhythm at the identical world scale, differing only in
texel resolution, so a tier flip no longer reads as a density change.
Verified: forced `buildings-3d` to each tier at the dobie-w pose named in the
report and diffed pixel-for-pixel — mean diff 0.58/255, only 6.2% of pixels
differ (edge/AA noise), Dobie Twenty21 and Callaway House visually
indistinguishable between forced tiers (`shots/q/windowflicker/`). The
underlying tile-zoom SELECTION still oscillates near a distance boundary
(confirmed against the MapLibre engine source — no hysteresis exists there,
and nothing added it) — that part of the original report is structurally
still true — but what it now flips between no longer looks like a bug. Did
not capture the selection oscillating live (timed out twice under sibling
contention); did not re-check Kinsolving/San Jacinto/Jester individually,
only Dobie/U24 plus the source-level proof that generalizes.

## ~~H3. The horizon line tilts the wrong way~~ — ALREADY FIXED (PR #125, 2026-08-04), motion-verified 2026-08-22 (`acer/q-horizontilt`)

*"the horizontal horizon line tilts in the opposite direction as the map horizon
when i move sideways make that the same direction"*

PR #116 turned `#fx-dof` off, so whatever tilts now is something else — probably
the sky canvas or a horizon band that takes the camera's roll with the wrong
sign. The flight controller banks into turns (`rollNow` in `js/controls.js`), so
the sign convention is knowable. One character, most likely.

**PR #125 already fixed this, but HANDOFF #63 flagged it as verified only at
a synthetic forced roll, "needs a sideways move."** This round supplied that:
real KeyD/KeyA strafing (no synthetic `setRoll`), edge rows read back with
`gl.readPixels` and compared against an independent pinhole-geometry
prediction. Measured delta tracks predicted delta to within ~1 px in both
bank directions (right-strafe: predicted 30.37 px vs measured 30 px;
left-strafe: predicted -23.44 px vs measured -24 px). No code change — full
numbers in `shots/q/horizontilt/measurements.md`.

## ~~H4. Asphalt bleeds into Speedway~~ — ALREADY FIXED 2026-08-04 (`92860e9`), verified 2026-08-22

*"some asphalt roads bleed into speedway"*. Fixed weeks before this QUEUE entry
was last touched, in commit `92860e9` ("a pedestrian mall is not a road") —
`scripts/bake_ground.py`'s ground rank ladder now exempts a `patharea` tagged
`u:'pedestrian'` from the carriageway cut in BOTH directions (the mall keeps
its footprint, the road stub is clipped to exclude the mall), already baked
into `data/ground.geojson`. Re-verified this pass by reading the wiring
(`resolve_ground_conflicts` and `widen_roads`'s `keep_out`, both live) and by
screenshot at the exact East 26th crossing the fix's own comment cites —
`shots/q/ground/h4-speedway-26th.png`, clean brick, no asphalt stub. Full
account: `docs/ground-rejudge.md` §3. Not re-checked at every one of the
city's 8 pedestrian-mall features, only Speedway.

## ~~H5. Roofs intersect badly where footprints have many corners~~ — FIXED on the 4 buildings that had it (2026-08-22, `acer/r-roofs`)

*"Jester roofs have some weird extrusions with the diagonals. specifically above
where it says J2. other buildings with alot of corners next to each other with
cornered roofs have this weird intersecting as well."*

A general rule, not a Jester bug. Find the class — a footprint with closely-spaced
corners generates roof facets that overshoot and stab through each other. Report
how many buildings share it.

**Confirmed and quantified 2026-08-22 (`acer/q-roofs`), still open.**
Photographed at Jester (`shots/q/roofs/jester-overhead-crop.png`) and ran
`coplanar.mjs` on `data/roofs.geojson`: 85 coplanar top-face pairs, matching
the recorded baseline exactly — not a new regression. All 85 cluster within
~250 m of the three Jester buildings (Center, West Hall, East Hall); zero
pairs anywhere else among ~100 pitched-roof buildings. **`js/roofs.js` only
draws the flat roofscape deck/clutter layer — the pitched hip-roof facets
come from `scripts/bake_roofs.py`**, which already has a resolver built for
exactly this failure mode (`untangle_facet`, `RESOLVE_SURFACES`, PR #74/#78)
that isn't catching this case. No file this lane owns can fix it. Whoever
picks this up next needs `bake_roofs.py`, not `js/roofs.js`.

**Fixed 2026-08-22 (`acer/r-roofs`), in `bake_roofs.py` as the last lane
scoped it.** The 85 `coplanar.mjs` pairs were not roof-facet noise (the
ordinary pitched-roof facets already have mitre/corner-clearance math and
came back 0 self-crossing) — they were three real bugs in the two AUTHORED
elevation generators (`facade_band_parts`, `gable_front_parts`), the only two
functions in this file with no such math, sized to the 4 buildings citywide
that use either: Jester Center/West Hall/East Hall (`facade_bands`, 72 of 85
pairs — a pier and the parapet frieze above it both capped at the literal
same float) and Gregory Gym (`gable_front`, 13 of 85 — a rake-edge moulding
and an inner pediment each sized without checking their own course/anchor).
`coplanar.mjs` on `data/roofs.geojson`: 85 → 6, all 6 Gregory Gym corbels
meant to sit against the surface they decorate (left alone on purpose, not a
residual bug). Before/after at Gregory Gym's gable: `shots/r/roofs/`. Not
re-tested: any other building gaining many-cornered roof parts in the future
would need the same class of fix re-applied; this closes the 4 that exist
today, not the general geometry rule.

---

# PART I — PRESENTATION. This is what the product manager sees.

## ~~I1. Sidewalks look like bathroom tiles~~ — ALREADY FIXED 2026-08-04 (PR #129, §67), verified 2026-08-22

*"sidewalks look like bathroom tiles. looks like its all one huge tile floor and
the sidewalks just reveal a portion of that one floor. make sidewalks look
better. At first it looked like tape now it looks like bathroom tiles i dont want
another silly analogy next."*

This was the third attempt, and it landed weeks before this QUEUE entry was
last touched: `js/ground.js`'s `pathSlabAngles`/`pathSlabPhase` pick a
pre-rotated joint-bar tile PER FEATURE off a baked per-region direction
(`scripts/bake_ground.py`'s `walk_direction_runs`), with the angle set chosen
so the phase is exactly periodic at every tile edge — no seam, no world-grid.
Confirmed "Landed" against real production frames in an earlier session
(cross-joints run perpendicular to each walk's own direction, not one tiled
floor) and re-checked this pass by reading the code and fresh screenshots at
South Mall and Speedway (`shots/q/ground/i1-southmall-along.png`,
`i1-speedway-eyelevel-baseline.png`) — no continuous grid. Full account:
`docs/ground-rejudge.md` §2. Not re-photographed at every walk in the city.

## ~~I2. The startup flythrough~~ — FIXED 2026-08-22 (`acer/q-flythrough`, merged PR #216)

*"make the start up fly through a more cinematic location - by that i mean
starting looking at the tower is night but then it goes to like the guad
buildings which are like whatever pick a better one. Maybe it could start flying
up from downtown and going into a large campus view. or not if thats bad on poor
devices just make a better one."*

The first thing anyone sees. His suggestion — rising from downtown into a wide
campus view — is a good one; if it costs too much on a weak device, pick another
and SAY why. It must not end on something forgettable.

**Screenshotted the old ending (not just read its code) and confirmed the
complaint verbatim** — the Tower was a small background sliver with ordinary
West Campus dorms filling the frame, despite the code's own comment claiming
otherwise. `start` and `crest` were already good (downtown towers, then the
Capitol opening onto the Forty Acres) — left untouched. **`INTRO.end` now
banks the camera ~180° over the second leg so it arrives facing back south:**
the Tower rising in front of the downtown skyline the flight just left,
campus filling the middle ground. Confirmed the bearing swing takes the short
way round and reads as one continuous sweep, not a snap. Confirmed harmless
to both reel shots — `autopilot=1`/`sliderdemo=1` never run the intro code
path at all (`doIntro = !doTour && !doSlider`). Blind side-by-side judgment
(judge pass, not this lane) preferred the new frame before knowing which was
which. Only soft caveat: at night the label layout is a little busier at the
new bearing (two building labels crowd each other) — MapLibre's own collision
layout, not a regression this branch introduced; worth a look if he ends up
disliking the new frame.

## ~~I3. The chrome: loading screen, slider, graphics menu~~ — ALREADY FIXED, verified 2026-08-22 (`acer/q-chrome`)

*"there should be an option to sprint on mobile. sprinting should increase my FOV
a bit. Make the loading screen look nicer. make the day night slider look nicer
and replace the sun and moon emoji. make the graphics menu more intuitive. the
light and lens sliders i dont understand execpt for distance blur. The preset
modes also dont make sense all i understand is performance and ultra. Put my
credentials Simeon Varghese on the loading screen."*

- **Mobile sprint** — there is a joystick; it needs a boost control.
- **Sprint raises FOV a bit.** `TUNE.FOV_KICK` already exists in
  `js/controls.js` and rides speed — check whether it is simply too small.
- **Loading screen**, and **"Simeon Varghese" credited on it.**
- **Day/night slider** — nicer, and the sun/moon emoji replaced with real marks.
- **The graphics menu is not intuitive.** He understands "Performance" and
  "Ultra" and nothing else. The light and lens sliders mean nothing to him except
  distance blur. **Rename everything in plain language and say what each one
  does.** A control nobody understands is worse than no control.

**Already shipped in PR #128 and #136 (2026-08-04) — QUEUE.md was never
pruned after they landed.** Confirmed live: `index.html`/`_harness.html`/
`style.css` already carry the loading screen (skyline silhouette, progress
bar, "Built by / Simeon Varghese" credit), the drawn sun/moon marks with a
day-to-night gradient slider (no emoji), and `js/graphics.js` already renders
scannable Speed/Light groups with one-line descriptions. `?autopilot=1`
screenshots show the mobile joystick with a BOOST control already present.
**Not separately re-confirmed: whether `TUNE.FOV_KICK` (sprint raising FOV)
is large enough to notice** — that one sub-item wasn't measured this pass.
Evidence: `shots/q/chrome/`.

## ~~I4. A recommendations box~~ — DELIVERS 2026-08-22 (`acer/f-feedback`, js/feedback.js)

*"add a recommendations box, have the message send to simeonvarg@outlook.com. or
tell me how to do this if thats a bad idea idk how to do that."*

The box itself shipped in PR #128 but its Send button stayed disabled waiting
for a form-service endpoint nobody ever created — a channel that had never
carried a message. Now, while no endpoint is configured, Send opens the
visitor's own mail app pre-filled and addressed (it never claims to "send"),
and a Copy button puts the address + message on the clipboard for machines
with no mail client. Judge-verified live: compose/copy/address all work on
the plain page, and the control is INVISIBLE in `.clip`, `.autopilot` and
`.sliderdemo`, photographed at 390x844 with touch, zero console errors
(`shots/f/ship/phone-*.png`).

**The stated trade:** the address lives in js/feedback.js split into two
constants (assembled at run time — plain-regex harvesters miss it, an
executing one gets it). **The upgrade path is still the form service** and
needs no code: create a Formspree/Web3Forms endpoint, fill
`FEEDBACK_ENDPOINT` in js/graphics.js, and the mail-app handoff steps aside
automatically — the address then leaves the page entirely. Do that whenever
you have five minutes.

---

# PART J — SCENE FIXES. Things that are there and wrong.

## ~~J1. Calhoun's middle prism should be roofed~~ — ALREADY FIXED 2026-08-04 (`2db5bae`, PR #130), never struck off

*"for calhoun u were right to not red roof the middle part - however the
horizontal prism in the middle should be roofed. So there should be 3 horizontal
roofed prisms, rn the top and bottom r roofed, the middle should be roofed, and
the areas between should stay as they are (not roofed)."*

Landed weeks ago in `scripts/bake_roofs.py` / `data/roofs.geojson` (HANDOFF
§69 — a per-wing roof classifier, not this bake's file), independently
re-confirmed the same day in a full-city photo sweep (§78: "three red-tiled
prisms, flat grey decks between them, exactly as asked"). **Re-verified a
third time this round**, live, on the running app: `Calhoun Hall`'s label
sits on the terracotta hipped bar with dormers, flanked by `Parlin Hall` and
`Homer Rainey Hall`'s own grey standing-seam roofs —
`shots/r/buildings/j1check-calhoun-nadir.png` and `-nadir2.png`. Was handed
to this lane's dispatch as unfinished; it was a stale entry, not a live bug.

## ~~J2. University Christian Church reads as an office block~~ — FIXED 2026-08-22 (`acer/r-buildings`)

*"University Christian church looks like an office building make its outline
better."* Its footprint or its massing is wrong — a church has a nave and usually
a tower.

Diagnosed in HANDOFF §68 (2026-08-04) and left unfixed for one specific
reason: `final_height` lives in `buildings.detailed.geojson`, and that lane
could only write `props`/`art`. Fixed now in `scripts/bake_detail.py` (a
named, one-line-overrulable override table — not a hand-edit of the output
file, which the next re-bake would silently wipe):
- Overture's `37.0 m` applied uniformly across the whole ~42x43 m footprint
  (a 9-storey office slab) dropped to `16.5 m` for the nave, matching the
  Aug-4 lane's own "~16 m" estimate.
- **Sourced, not guessed**: "Places of worship around UT" (Design Decadence,
  2012) — the Sanctuary "rises 62 feet [18.9 m] above University Avenue" and
  is the tower that "distinguishes the building along the streetscape." Added
  as a synthetic 8x8 m tower part, base 0 to 18.9 m, sited in the SW corner
  of the ring per HANDOFF §68's own siting (checked point-in-polygon against
  the real footprint — no OSM/Overture `building:part` exists for this
  building to adopt instead, so this is hand-authored, kept small on purpose).
- Roof recoloured to a weathered copper green — the same source names
  "copper roof and trim" specifically; wall colour untouched (already a close
  match to the source's "cream cut limestone").
Before/after: `shots/r/buildings/before-christian-air2.png` vs
`after-christian-air2.png` — the tower is now visible rising above the nave
roofline and the floor-band count is roughly halved.

## ~~J3. The University Catholic Center is a stub~~ — PARTIALLY FIXED 2026-08-22 (`acer/r-buildings`)

*"also that building between university christian church and dobie 21 is the
University Catholic Center. Its a very important building idk why it was just a
stub before. I think an earlier pass didn't have data on it and put construction
around it. Build the university catholic center"*

**Why it was a stub, already answered in HANDOFF §68 (2026-08-04):** nothing
was missing. The 42x45 m footprint is real (confirmed again this round
against satellite imagery — the real building has genuine roof massing and a
roof cross, not a shed) and the "construction" he saw was a real OSM
`landuse=construction` site next door (Mulva Hall) that a since-fixed
`bake_props.py` bug drew as a single 2x2 m toothpick — already resolved,
unrelated to this building. The one thing that lane could not touch: Overture's
raw `7.4 m`, unrealistically short for a building the source describes as
housing "a large chapel, a smaller...chapel, a conference room, kitchen,
library, and several offices and classrooms."

Raised to `12.8 m` in `scripts/bake_detail.py`, in the same override table as
J2. **Unlike J2, this is a documented ESTIMATE, not a sourced number** — no
height source was found for this specific building. 12.8 m was chosen because
it crosses `js/facades.js`'s `familyFor()` 12 m line from `'mr'` ("2-3 storey
walk-ups, shops") into `'mh'` ("4-7 storey campus halls"), the more
appropriate texture family for a multi-program institutional building. One
number, overrulable in one line. Before/after:
`shots/r/buildings/before-catholic-air2.png` vs `after-catholic-air2.png` —
visibly taller, still a plain box up close. **Not done:** the source
describes "half-stucco and half-stone" walls with "symmetrical windows on all
sides" — real facade materials, which is `js/facades.js` territory, not this
bake's.

## J4. The parking garage and the food trucks

*"theres what looks like (not sure) a parking garage diagonall across in that same
block. pretty sure there are food trucks in front of that parking garage almost
on 21st"* — he flags his own uncertainty, so CHECK before building.

*"add the food truck that is always in front of jester, and always in the PCL
area"* — these are certain.

## ~~J5. The South Mall and the lawns are washed out~~ — SHIPPED 2026-08-22 (`acer/f-lawns`, the lushness dial)

*"Make south mall more vibrant and saturated. Lawns like that throughout the
project should be more saturated."* A global taste value, parameterised.

Done as a saturation multiplier over the green band in js/ground.js:
`GROUND.lushSat` (1.45; 1.0 turns it off), `GROUND.lushLight` (0.97 — deeper,
not brighter), `GROUND.lushWeight` per class (mown lawns full, creek zones a
fraction, scrub barely — their colour separation is deliberate). Fades out
with the night blend so it cannot re-light the lawns after dark. The ship
lane judged it blind against dial-off on the merged tree: preferred the dial
at golden hour clearly and at midday mildly, and at p=0.92 the on/off frames
are pixel-identical (0.00% changed) — no night glow
(`shots/f/ship/lawns/blind-*.png`, branch A/Bs in `shots/f/lawns/`).
One-line overrule lives at js/ground.js `lushSat`.

## J6. The starred medians south of the fountain

*"the grass median on the road south of the fountain has cool designs add them
(the circles have stars on them)"*.

## J7. Two missing paved areas

*"theres a walkway - pavement area between guad and tower, south of flawn and
union. add that. also the area in front of UT tower looks bland - see whats here
and add it."* For the second, **look at what is actually there** before drawing.

## J8. Not enough trees on campus

*"theres not enough trees on campus. Make sure new trees are not collided with
buildings or on roads."* The in-surface rule from PR #76 already exists — extend
the count, keep the rule.

---

# PART L — the entrances are MERGED, and two buildings still need work

PR #145 is merged. §86's five defects are all closed and re-measured in pixels
in §89 of `HANDOFF.md` — PCL is at grade, the inscription is off by default and
does not leak, the poles and the plank are gone, the four eras render four
different glazings, and the night glass measures 2.4x to 3.4x its own frame's
median luma with a channel spread of 46–81 (§86 measured spread 16). The
before/after set a human should look at is `shots/entrances/final/`.

Two buildings are left. Both are one building each, both were already flagged
**[U]** in `docs/entrances/celebrated.md`, and neither was in §86's five.

**L1. Gates-Dell's main entrance is buried inside a hero block.** The door point
`-97.736684, 30.286256` is a **measured OSM `entrance=main` node** — the
best-documented entrance on the celebrated list — and it falls INSIDE a
`data/heroes.geojson` piece 28.7 m tall. So `scripts/bake_entrances.py` places
it correctly against `buildings.geojson`, where it is outside every footprint,
and then the hero pass draws a wall over the top of it. Measured: **0 entrance
pixels from all 16 camera bearings tried**, and a camera 46 m west at 39 m up is
inside the mass. Audited across the whole file, this is **1 of 584**. Fix in the
bake: read `data/heroes.geojson` the way §87 taught the plaza check to read
`ground.geojson`, and push a door that lands inside hero geometry out to the
hero's own wall (or drop it and say so in the run's print). Picture:
`shots/entrances/final/still-wrong-01-gates-dell-entrance-buried-inside-a-hero-block.jpg`.

**L2. The Texas Union's "main" portal opens into a courtyard.** The door at
`-97.740963, 30.286162` sits at the bottom of a deep notch in the Union's own
footprint facing **north**, away from the West Mall. The placement is not
broken — the notch is real and the door is properly on its wall — but that is
not the mall front, and the Union is one of the two buildings Simeon named for
carved inscriptions. `celebrated.md` §5.4 already says in bold *"Do not author
this portal until someone looks"*. Someone has now looked and it is wrong.
**This one needs a photograph before any code**: which elevation is the Union's
main door on, and is there lettering on it. Picture:
`shots/entrances/final/still-wrong-02-texas-union-main-door-is-in-a-courtyard-notch.jpg`.

**L3. The Main Building's south portal is not in its recess.** Not one of §86's
five, so it was never scoped, but `celebrated.md` §5.1 says in bold that the
portal sits in a **recessed centre bay flanked by two projecting wings** and
traces the OSM ring to prove it — "model the recess". The wall is flat. This is
the most-photographed portal on campus and it is the one thing in the frame a
person who has stood on the South Mall would notice.

**Do not re-derive the poses.** §89 solved them: door position from
`entrances.geojson` cross-checked against `celebrated.md`'s cited OSM nodes,
`zoom = log2(91_190_745 / D)` for a wanted standoff D at 1440x900, and a
magenta-mask pose search that asks the renderer whether the entrance is actually
on screen. Note the trap it found: **an edge-normal sign test flips on these
concave footprints** and will tell you ten entrances face backwards when a
point-in-polygon probe says zero do.

---

# PART W — WEST CAMPUS GROUND FLOOR. Written 2026-08-05 from the review in
# HANDOFF §93. **W1 and W2 are DONE and PR #147 is MERGED** (HANDOFF §94, §95).
# Everything from W3 down is still open, and none of it blocked the merge.

**~~W1.~~ DONE — `places-check.mjs` is 40 ok / 0 failed.** Not fixed the way
this entry proposed. The one-line re-copy would have been correct on the day and
stale on the next family, so assertion A now **derives** the catalogue from
`scripts/bake_places.py`'s own `band_props()`/`glow_props()` call sites: 11 call
sites → 10 families, set-equal to the data, no second list anywhere. Verified
independently outside the checker on the merged tree. **Run it from
`scripts/verify/`** — it resolves both the bake and `places.geojson` against
`process.cwd()`.

**~~W2.~~ DONE — `coplanar.mjs data/places.geojson` is back to 1**, the
awning/awning pair that pre-dates the pass. The pier's top face is now a bearing
seat 30 mm under the lintel's (`SF_HEAD_BEARING = 0.03`, a named constant in the
entry taste block): 194 `plPier` at 2.43, 133 `plHead` at 2.46. The lintel was
the wrong surface to move — its top is clamped to the host's glass head and
`places-check` asserts the sign band sits flush on it at 0.001 m. The look is
unchanged and was measured, not argued: `shots/wampus/merged/`.

**W3. `data/entrances.geojson` is now 6.38 MB raw / 396 KB gzipped, 14,242
features, loaded as a flat GeoJSON source.** (Was 5.44 MB / 11,890 — the
measured-era bake grew it, PR #166.) **HALF DONE (2026-08-16, §126): it no
longer loads at boot** — `ENT.defer` fetches it at first idle + 2 s, or when
the camera descends below 60 m, or on a 25 s ceiling; measured off the boot
path (city-up 10.85 -> 10.08 s min-of-3, `boot.mjs`, localhost) with
`?entdefer=0` as the one-build A/B lever and `window.__entDefer` as the
instrument. The TILING half is still open and now heavier: on a phone
connection 396 KB gz + a 683 ms main-thread parse still lands in one lump at
idle — tile it the way the note in `js/entrances.js` anticipates if that lump
ever shows up in a real profile.

**W4. Several West Campus towers have no lit windows after dark.** The Castilian
is the clearest: `shots/wampus/final/lobby-castilian-night.png` is a fully lit
lobby under a completely black 20-storey tower, with its neighbours dense with
lit windows in the same frame. Two more blocks in `guadalupe-24th-night.png`.
`js/westcampus.js` / `scripts/bake_westcampus.py`. Verify by picture, not by
reading the night colour expression — a pass this week already claimed glass was
lit because the expression said so and the pixels said flat grey.

**W5. A tenant can be labelled twice in one frame.**
`shots/wampus/final/guadalupe-street-day.png` shows "Chipotle" in white above
the sign band and again in brand red at awning level. `data/places.geojson` has
exactly one Chipotle label and `js/app.js` already strips the basemap's POIs, so
the duplicate is one of our own label layers drawing the same name. Find which,
then suppress it where `places-label` already names the tenant.

**W6. `zfight.mjs`'s `westcampus-day` pose flickers over 242 px at
[642,827,869,895] by day and nothing at night, and it is NOT the shopfronts.**
Same count and same box before and after the pier fix (§94 A/B'd it against the
old data file; §95 re-read it on the merged tree). Nothing in
`data/places.geojson` stands above 5 m and the cluster is a roof plane on a
podium at the bottom of frame. Mask:
`shots/wampus/blockers/zf-after-westcampus-day-flicker.png`. Related and also
untouched: `node scripts/verify/coplanar.mjs` on its DEFAULT file set reports
**85 overlaps in `data/roofs.geojson`**, worst 42 m² at 100 % shared. That file
is byte-identical on `main` and nobody owns the finding yet. Note the default
set does not include `places.geojson` or `entrances.geojson` — name them.

**~~W7.~~ DONE — and it turned out to be ALREADY SHIPPED; this entry was stale
(2026-08-16, §126/PR #166).** Gates-Dell's door was moved 22 m out to the
Speedway wall by `66699d9` before the blitz; a baseline bake on the exact
pre-blitz tree reproduced the committed geojson byte-for-byte, and the X4
pass verified the GDC centroid stayed byte-identical through the self-block
fix. The original entry follows for the record: a measured OSM
`entrance=main` node landed inside a 28.7 m hero piece and rendered 0 pixels
from all 16 bearings tried.

**~~W8.~~ RULED — author the secondary West Mall door; the courtyard door stays
as main (2026-08-15, HANDOFF §117, photographed).** The photographs:
`shots/blitz/w8-union-courtyard-door.png` and `-door-close.png` show the bake's
main door (eid 350, hinged-quad, bronze + limestone surround + steps) is
genuinely good and correctly placed in the east courtyard notch, facing north
toward the FAC courtyard. `w8-union-from-westmall.png` shows the cost: standing
on the West Mall at 1.7 m, **no way into the Union reads at all** — the south
elevation is a blank arcade wall. `w8-union-overhead.png` shows the geometry of
the problem in one frame. **The ruling:** the real Union has a public south
entrance up the steps from the West Mall; OSM simply has not mapped it, and the
south face is the building's public face. So the next entrances pass should
**add ONE authored secondary door on the south (West Mall) elevation, `src:
"authored"`, `role: "secondary"`, same recipe as the hero doors** — and leave
eid 350 exactly where it is, because the notch is honest and the composition is
the best-authored door on that block. On lettering: no carved inscription
renders on any Union elevation in these frames — if the inscription pass ever
reaches the Union, the mall face is where it belongs.

**W9. The Main Building's centre bay should be recessed and is flat** (PART L,
**L3**). `docs/entrances/celebrated.md` §5.1 traces the OSM ring to prove the
south portal sits in a recessed centre bay between two projecting wings, and
says in bold "model the recess". This is the most-photographed portal on campus
and the one thing a person who has stood on the South Mall would notice.

**~~W10.~~ DONE — all 24 are photographed, day and night** (HANDOFF §101).
Contact sheets: `shots/night/final/00-ALL-24-WEST-CAMPUS-LOBBIES-day.png` and
`-night.png`. **17 of 24 read as a real ground floor; the seven that do not are
W11–W16 below.** The pose list still is not in `scripts/verify/shots-*.json` —
the lane that owns that directory should take the recipe from §101 (door
centroid, outward normal signed two ways, eye 18 m, standoff `min(30, clear+8)`,
bearings confirmed by a magenta pose search).

---

# PART X — WHAT THE 24 LOBBY PHOTOGRAPHS FOUND. Written 2026-08-05 from
# HANDOFF §101. **Every one of these was found by looking, not by measuring.**

> **STATUS after HANDOFF §102-§104 (re-shot on `main` at `a8ae8ad`).** Of the
> seven: **one was a real defect and is fixed (X2)**; **two were never defects
> (X3, X5)**; **four are the 18 m camera floor wearing different costumes (X4
> in part, X5, X6, X7)** and are therefore blocked on **X1, which is Simeon's
> call and is still open.** Pictures for all of it:
> `shots/lobbies/final/`. Nothing below is closed by an execution decision that
> was his to make.

**~~X1.~~ DONE — the floor is 1.7 m and it holds (HANDOFF §105).** Simeon chose
walking height. `ALT_MIN` is 1.7, eight more constants had to move with it, and
three pre-existing bugs had to be fixed before it meant anything; the intro end
pose is identical to every digit and the controller never drives during the intro
or the tour. Pictures: `shots/eye/final/`. What it EXPOSED is Part Y below.
The original entry follows.

**X1 (original).** `js/controls.js:85` `ALT_MIN = 18`. Any scripted pose under 18 m of eye
height is treated as "the user is flying" and lifted back to 18 m within ~2 s —
so **there is no pedestrian view of this city, and there never has been.** The
"7.5 m of eye height" in HANDOFF §93 and the poses in §100 are the altitude at
the instant of the jump; every frame was taken from 18 m. 18 m is a fourth-floor
window. Six poses measured before and after in §101's table. **This is a taste
and scope decision, not an execution one:** lowering the floor is what lets a
flying user clip through a wall, so it goes to Simeon with a picture rather than
being decided in a lane.

**~~X2.~~ DONE — The Callaway House Austin's tower is lit** (HANDOFF §102,
re-verified §104). The family was `sn`, a stadium-concourse elevation with no
window grid, on a 17-storey residence; it is `tr` now and the brick colour is
untouched. In the four-tower night frame Callaway measures **7.41 % lit** against
21 Rio 8.65 %, Signature 1909 7.78 %, Ion Austin 6.92 % — inside its neighbours'
spread, from 0.04 % before. `shots/lobbies/final/01`–`06`.
**The guard has now been watched failing**: breaking 21 Rio, Callaway or Dobie
into an unlit family fails the bake by name and by metre, and editing
`js/facades.js`'s night constants fails it on the digest. All 24 principal tower
bands measure over 120 luma peak off the atlas; **no dark towers remain.**

**~~X3.~~ CLOSED — Grayson House is not transparent** (HANDOFF §103, re-shot
§104). §101's camera was standing **inside The Quarters Sterling House**, 24 m
south, and MapLibre does not draw the back of a fill-extrusion. Photographed at
**six** bearings on `main` it is a solid punched-window block with a brick base
and a coping: `shots/lobbies/final/20-X3-GRAYSON-AFTER-bearing-*.png`, and the
magenta silhouette `21-...` is one connected mass. `19-...` is the old frame for
comparison. **Nothing to fix.** The guard for the class —
`scripts/verify/westcampus-probe.mjs:60`, "nothing stands above `final_height`" —
is still dead in the page-setup regression the Mac lane owns.

**~~X4.~~ DONE — the march no longer tests a door against its own building
(2026-08-16, PR #166, HANDOFF §126).** A mass with IoU >= 0.90 against the
host footprint (`SELF_IOU`, threshold measured off a bimodal distribution:
1,391 < 0.5, six between, 57 >= 0.9) is excluded from that host's burial test
and clear-space march. Buried doors 7 -> 5; Sterling House and The Nine were
self-blocks and keep their placed doors; GDC's centroid byte-identical.
Judged in pixels at seven poses, never worse. Still unsettled from the
original entry: whether Cambridge's glazing is on that elevation (X8's probe).
The original entry follows for the record.

**X4 (original). Cambridge Tower's door is blocked by CAMBRIDGE TOWER, and the bug is in
the march, not the placement.** Not the AT&T Center and not the wrong wall — both
guesses are wrong. Measured (§104): the main-door group's 40 points sit **0.2 m
outside Cambridge Tower's own base ring** and the nearest *other* West Campus
footprint is **107 m** away. Marching outward in 30° steps against its own ring,
**six of twelve directions re-enter the host building within 1–3 m** because the
door sits in a re-entrant notch of its own plan; the other six are clear for
30 m. **`scripts/bake_entrances.py`'s clear-distance march must exclude the
footprint the door belongs to**, or every door in a notch reports 0 m. The
photograph agrees there is open ground:
`shots/lobbies/final/30-X4-CAMBRIDGE-TOWER-bearing-180.png`. Still unsettled:
whether the glazing is on that elevation — the probe that would answer it failed
(see X8).

**~~X5.~~ CLOSED — the trees are real and correctly placed** (HANDOFF §103).
Every canopy in front of 21 Rio and The Nine at West Campus is `src:"imagery"`,
the big one is an ordinary mature live oak by size, and its underside is 4.41 m
against a 2.44 m door head — **you walk under it**, if you could get under it.
Re-shot from a different bearing in §104 the 21 Rio frontage reads fine:
`shots/lobbies/final/60-X5-*`. **This is X1 in a costume.** The real finding
underneath it is separate and general: **crown radius and trunk diameter in
`data/trees.geojson` are drawn independently** — 31 % of 7,414 pairs have a
ratio over 40 where a real oak sits near 12–25, and 73 % of canopy centres have
no trunk within 2 m. `scripts/shape_trees.py` should derive one from the other.

**~~X6.~~ CLOSED — both CAN be framed; the shorter one is X1** (§104).
The Quarters Sterling House at bearing 180 reads as a real ground floor —
balcony bands, brick base with piers, pavement, glazed lobby and canopy:
`shots/lobbies/final/40-X6-sterling-house-bearing-180.png`. The Nine at Rio is
**12.2 m tall against an 18 m camera floor**, so every frame looks down onto its
roof; its facade is modelled and visible, you simply cannot stand in front of it.
`40-X6-nine-at-rio-*`.

**X7. The flat untextured colour field is the camera floor, and here is the
number.** Rambler is **14.4 m tall**; at the 18 m floor **84.8 % of the frame is
one exact colour** (`#bfae98`, its own roof slab). Move the same camera to 55 m
and the largest single-colour field is **15.6 %** — nothing in the model changed.
`shots/lobbies/final/50-X7-rambler-*`. **The queue's second example does not
reproduce**: Block on 25th East is 28.1 m, above the floor, and measures **2.1 %**
at the same pose. So X7 is **blocked on X1** for the framing complaint. What
survives it as a real, general note: **roof top faces carry no texture at all**,
citywide, and any downward view shows it.

**X8. A magenta mask on `entrances-glass` does not survive a camera move, and
that broke a probe in §104.** Painting the four entrance layers magenta once at
load and then walking eight bearings returned **0 pixels for all 24
measurements, including two control buildings that carry 11 and 12 `glass`
features**. `js/entrances.js:1298` re-applies `fill-extrusion-color` on the
time-of-day path, so the mask is repainted away. **Set the mask inside the
per-pose loop** (§103's version did, and worked). Related and already costly:
**a `#ff00ff` fill is multiplied by the night light** and comes back around
`#9911cc` at `p = 0.92`, so every `r > 170 && b > 170` test reads zero —
**measure silhouettes in day light**; the silhouette is geometry.

---

# PART Y — WHAT WALKING HEIGHT EXPOSED. Written 2026-08-05 from HANDOFF §105.
# **X1 IS DONE AND MERGED**: `ALT_MIN` is 1.7 m, the floor holds, the flyover is
# byte-identical, and every gate in §105 is green. Everything below is a defect
# that the 18 m floor had been HIDING, not one this pass introduced. They are in
# the order I would fix them, and the order is by how badly each one reads from a
# pavement rather than by how hard it is.

**Y1. Stars, the moon and clouds draw ON TOP of solid geometry. Fix this first.**
It is the only one of these that reads as a *bug* rather than as a style. In
`shots/eye/final/02-THE-TOWER-...-night.png` stars sit on the tree canopies and on
the brick wall at frame right; in `05-WEST-CAMPUS-lobby-at-eye-level-night.png`
they are scattered across a wall 1.5 m from the camera. Invisible at 18 m looking
down, unmissable at 1.7 m looking level. Almost certainly a draw-order/depth-test
question in `js/sky.js` rather than new art. **Verify by standing at 1.7 m facing
a wall at `p = 0.90` and asserting zero sky-coloured pixels inside the wall's
silhouette** — measure the silhouette in DAY light, per QUEUE X8, because a night
multiply moves every colour.

**Y2. The night street is unlit — not moody, unlit.**
`71-FAILURE-the-night-street-is-unlit.png`: the carriageway is ~45% of the frame
and near-black. One warm pool per lamp with real falloff onto the kerb and the
wall, a visible lamp head, and a night tint on the daylight-coloured shopfront
apron polygons (which currently stay fully bright in a black street). **Half the
reason to be at eye level at night is the street**, and there is not one. Data is
already there: 532 lamps in `data/props.geojson`.

**Y3. Trees: you walk through all 7,559 trunks, and 27.7% of crowns start below
2 m so you walk through the leaves too.** MapLibre back-face-culls
fill-extrusions, so entering a canopy makes it **vanish** rather than enclose you,
which reads as a rendering fault. Fix is **trunk-only** collision — a small
`R_TRUNK` (~0.6 m plus the trunk's own radius), stamped into the same field, and
gated below `ALT_GROUND` so the flyover pays nothing. **Do NOT put canopies in the
collision field**: a median crown is 4.27 m of radius against `R_CAM` 6 m and it
would wall off every tree-lined path on campus. Separately and already asked for
in §103: crown radius and trunk diameter in `data/trees.geojson` are drawn
independently, and 73% of canopy centres have no trunk within 2 m — visible at
eye level as canopies floating with nothing under them.

**Y4. Raise `ZOOM_MAX` so you can look down at your own feet, and it is a
`js/ground.js` job, not a `js/controls.js` one.** At 1.7 m the pose is only
expressible at pitch >= 84.7 deg (`dMin` = 18.48 m at 1440x900 / fov 58), so the
controller BLOCKS pitching down rather than letting the render silently pull the
eye back. `72-LIMIT-...` and `73-LIMIT-...` are the same spot at 1.7 m and at
12 m. **The library is not the obstacle** — measured on the vendored 5.24,
`setMaxZoom(22.5/23/24/25/26)` are all accepted and a `jumpTo` to z24.2 genuinely
arrives. The obstacle is `js/ground.js:349` `texGroundMaxZoom: 22`, a LAYER
maxzoom: above z22 the textured ground stops drawing, and z only passes 22 when
you pitch down at low altitude. So: give the ground a level that survives z25,
then set `ZOOM_MAX = 25` and `map.setMaxZoom(25.5)` in `js/controls.js` and the
pitch floor disappears on its own. Re-run `zfight` and `coplanar` afterwards —
nothing in this repo has ever been drawn above z21.5.

**Y5. Facade textures are authored for 200-900 m and do not survive close range.**
The wall at frame right in `01-THE-TOWER-...-day.png` is a pegboard of brown dots;
the upper storeys in `03-GUADALUPE-from-the-pavement-day.png` are vertical
barcode stripes. The modelled ground floor (584 doors, 24 lobbies, recessed
shopfronts) is excellent and it is a 3 m stripe under 40 m of that. Wants either a
close-range atlas tier or a mip/detail level that fades the fine grid out under
~15 m of camera distance and leaves base colour plus the real modelled openings.
This is the biggest piece of work on the list and the one with the highest ceiling.

**~~Y6.~~ DONE (HANDOFF §115).** Reproduced on `origin/main` `38fbeee` (sprint
FOV 65.00 against a 2.5–4.5 window — exactly `TUNE.FOV_KICK` 7, i.e. correct
behaviour, stale gate). The assertion now tests the mechanism `js/controls.js`
implements: cruise kick < 0.5 deg (the `FOV_KICK_FROM` half), sprint kick =
`TUNE.FOV_KICK` −0.6/+0.1 read live from `window.__fly.tune`, exact restore.
Guard proven: with the ramp broken in-page (`tune.FOV_KICK_FROM = 99`) exactly
the sprint assertion fails (kick 0.00), exit 1; clean reps 20/20 either side.
The original entry follows.

**Y6 (original). `motion-feel.mjs`'s FOV-kick assertion is stale, and it fails on `main`.**
It expects a 2.5-4.5 deg sprint kick and measures 7.00, which is exactly
`TUNE.FOV_KICK` — correct behaviour since `FOV_KICK_FROM` was introduced so that
the whole effect belongs to sprinting. **Reproduced on `origin/main`'s
`js/controls.js` under the same conditions, so it is not from the walking-height
pass.** Either widen the assertion to `TUNE.FOV_KICK +/- tolerance` read live from
`window.__fly.tune`, or decide the kick is too big and lower it — but a test that
has been red on `main` is a test nobody can use as a gate.

**Y7 — RESTATED 2026-08-16 AFTER BEING SPLIT FOR THE FIRST TIME (§158,
`docs/perf/y7-outer-scan.md`). STILL OPEN, AND THE THREE FIXES EVERYONE KEEPS
PROPOSING ARE THE WRONG THREE.** Nobody had ever measured which HALF of
`outerStamp()` is over budget. Split it — patching
`maplibregl.Map.prototype.querySourceFeatures` in an `addInitScript` so every
call is timed from the first — and in **three of four headed cruise reps the
worst scan the app has ever recorded IS a single `querySourceFeatures` call, to
within 0.2 ms** (38.3/38.2, 62.7/62.5, 55.1/54.9; the fourth 85.6/45.7).

So: **a spatial index, a per-frame cap and a movement gate are all proposals
about the STAMP LOOP, and the loop is not the problem.** It is already capped
(`OUTER_BUDGET_MS`), already resumable across frames (`outerPending`), already
gated (200 m / 1.5 s / x4 idle backoff) and already a sparse cell `Map`. The
clock even starts *before* the query (`controls.js:505`), so whenever the query
costs over 4 ms the loop is over budget on its first check and returns after one
64-feature batch. **At its cheapest counterbalanced minimum the query alone is
6.10 ms of the 8 ms budget.** No bounding of the loop reaches budget.

**And the comment at `controls.js:521` is measurably wrong.** It says the filter
"makes MapLibre drop the low-rise before it builds the feature objects".
Counterbalanced ABBA/BAAB, camera not moved so both arms see identical tiles, 16
timings per arm per rep, min of 4 reps: **filtered 6.1-10.9 ms -> 1,641 feats;
unfiltered 3.8-5.5 ms -> 8,680 feats.** Filtering is 1.6-2.5x MORE expensive.
**Keep the filter anyway** — the loop's own height reject over the unfiltered
list costs 17.1-23.7 ms, so filtered is ~6-11 ms end to end against ~21 ms. It is
worth ~15 ms per scan, for the opposite reason to the one written in the file.
Fix the comment when the file is next opened; it is what stops anyone looking at
the query.

**THE FIX, AND IT IS `js/controls.js` — NOT `js/outer.js`.** Move `t0` to after
the query so `OUTER_BUDGET_MS` bounds what it was written to bound, and stop
asking for the whole source: hang the stamp off the outer source's `data` event
and take `e.tile`, so an instalment sees one newly-loaded tile's features instead
of every loaded tile's, and the same building is never re-materialised on every
later scan. That is §109's own guess ("spread the query itself across frames by
tile") and it is the only one of the four ideas that touches the thing that
costs. **NOT BUILT, NOT MEASURED — do not quote a number for it.**

**Why the outer lane could not do it.** `js/outer.js` has no lever: the scan
reads only `window.TILES.layers.outer.layer` and the source id `'austin-outer'`
and never reads `window.OUTER`. The one thing `js/outer.js` controls that would
cut the query is how many outer tiles are loaded — i.e. the drawn skyline.
Shrinking the far horizon to make its collision scan cheaper trades a visible
defect for an invisible one, so nothing was changed and nothing should be.

**The gate is live in both directions, watched on the merged tree:**
`PB_OUTER_MS=8` FAIL 12.90 ms - `PB_OUTER_MS=4` FAIL 13.60 ms -
`PB_OUTER_MS=200` **ok** 20.70 ms. So it is not stuck red. **12.90 ms is the
lowest reading anyone has taken** (previous low 17.30), and it is still 1.6x
over. §143's claim stands and is better evidenced: there is no machine state in
which this scan comes in under budget.

**Rank it FOURTH still.** Original entries follow.

**Y7 — RE-MEASURED AGAIN 2026-08-16 ON A QUIET MACHINE (§143,
`docs/perf/measured.md` §7.6). STILL OPEN. The honest floor is ~17 ms, not
43.3 — that figure was contention, and it does not matter, because it is STILL
over budget.** `perf-budget.mjs` G3 on the merged tree read **17.30 ms** and
**19.90 ms** at 15–29 % CPU with 27–32 Chrome processes: the two lowest readings
anyone has ever taken of this scan, and both **2.2× over the 8 ms budget**. The
claim to carry forward is not a number, it is: **there is no machine state in
which the outer-ring scan comes in under budget** — 17.3, 18.6, 37.9, 40.1, 43.3
and 154 ms across four separate passes and every machine state tested. Still
`js/controls.js:475`, still not this lane's file. **Rank it FOURTH still** — but
note the two things that outranked it (the atlas and the sky) are now FIXED, so
Y7 is the top REMAINING frame cost. Y15 could not be measured a third time: every
walk rep ended at **altitude 23.8 m** (QUEUE Y16's silent lift, third sighting),
so the trunk field was gated off and the guard correctly printed no figure.

**Y7 — RE-MEASURED 2026-08-16 (§133, `docs/perf/measured.md` §3.2). STILL OPEN,
still ~40 ms, and now budgeted.** Driven three ways on the merged tree, minimum
of interleaved counterbalanced reps, machine at 91–100 % CPU with the load
printed beside every reading: **43.3 ms** worst instalment over a natural
1,500 m cruise at 420 m, **40.1 ms** over 200 m hops at 1.7 m, 27.2 ms on a
forced rescan after a teleport. §109's 37.9 ms reproduces and is if anything
optimistic. **It has never come in under its 8 ms budget on any machine state
anyone has tested.** `perf-budget.mjs` G3 fails on it every run. Not fixed —
`js/controls.js` belonged to another lane. **Rank it FOURTH**: the sky redraw
(every frame) and the facade atlas (every frame) each cost more per second than
this does, and both were found the same night. Original entry follows.

**Y7. The outer-ring scan's worst case is 37.9 ms and nothing budgets it.**
`querySourceFeatures` builds its whole feature list before returning, so
`OUTER_BUDGET_MS` cannot bound it. Crossing `ALT_GROUND` now forces a rescan at
`OUTER_MIN_H_GROUND` and takes the field from 1,336 features / 29,381 cells to
4,580 / 59,760; the AVERAGE did not move (6.13 -> 5.65 ms) but the worst case was
already two dropped frames before this pass and I did not chase it. Measure it
under sustained walking across a district boundary, and if it bites, spread the
query itself across frames by tile rather than asking for everything.

**Y8. The ground plane is now 40-55% of every frame and it is one flat colour**
with a soft ~5 m noise and a visible ~30 m repeat ring. Wants pedestrian-scale
paving joints, a gutter line, a smaller repeat, and thresholds/sills at the doors
the entrances pass placed (doors currently meet the pavement at a hard colour
seam with no step). **Kerbs are already correct** — right height, right profile,
they read at 1.7 m — so this is finishing a thing that works, not starting one.

**Y9. Labels are sized by zoom, not by distance in metres.** At eye level the
nearest label is a billboard and everything else is dust, and because the horizon
sits mid-frame every label in the city projects into one narrow band. Below some
eye height, show only what is within ~60 m and size by metres.

**~~Y10.~~ DRIVEN, RANKED, and FIVE OF SEVEN FIXED (PR #185 and PR #187,
HANDOFF §139 and §144).** The city has now been driven by thumb at 1.7 m,
twice: the survey is `docs/mobile/driving-at-eye-level.md`, the near-plane pass
is §139/§140, and the chrome pass — every item that lived in `style.css` — is
§144. **NOT A REAL IPHONE AND NOT REAL SAFARI** — Chromium in a phone costume
(393x852, dpr 3, `isMobile`, `hasTouch`, real CDP touch events). Touch handling,
layout and geometry are solid; frame rate, memory, battery and heat on Simeon's
actual phone are untested and unpredicted.

**Fixed: item 1, the vertical look.** At 1.7 m the whole pitch range is
3.58 deg, which at the authored 0.11 deg/px was 33 px of thumb, so every 150 px
swipe landed on the opposite stop and the other ~117 px moved nothing — it read
as a hang. `LOOK.PITCH_SPAN_PX = 300` in `js/controls.js` fits the sensitivity
to the range that exists and **can only ever slow the look down**
(`Math.min` against the authored value). Measured, real touch, 3 interleaved
reps each: stock lands on the 84.42 floor 3/3; fitted stops at 86.21 3/3, about
half the range, no stop hit. Above 18.47 m the authored value wins by
arithmetic, and a real 150 px mouse drag at 165 m gives dPitch −19.50 /
dYaw 330.00 identically with the fit on and off, 3/3 reps.

**Fixed: items 3, 4, 5 and 7 — the whole `style.css` set (PR #187, §144).**
Before/after frames, real touch at 393x852, day and night:
`shots/mobile/final2/`.
- **item 3, BOOST — Simeon's own complaint, twice, and now moved rather than
  redressed.** It was 60x44 with its nearest corner **53.0 px** from a 50 px
  ring, on the same side and the same thumb as the stick, the only rounded
  rectangle among controls that are all discs and pills, and **0.94x the frame
  median off / 1.74x on with its brightest pixel ON equal to the brightest
  pixel in the whole frame**. It is now a **64 px disc mirrored to the right
  edge**, wearing the joystick base's own wash and ring with the knob's amber
  as its mark. Separation **3.0 px -> 147 px**; left thumb steers, right thumb
  sprints. Off->on is now a colour change, not a flare: **chroma 73.9 -> 129.2
  by day, 4.2 -> 71.1 by night**, and luma actually FALLS by day (161.6 ->
  140.2) because amber is darker than limestone. Luma alone would have called
  that "no change" — see §144, it nearly did.
- **item 4** — the graphics sheet was 393x596 at y256, exactly 70.0% of the
  screen, with `elementFromPoint` returning `SPAN.gfx-group-note` at the
  stick's centre. It now stops at `--drive-clear` (186 px) with its top edge
  unmoved, and both drive controls hit-test to themselves with it open. The
  gear, the feedback button, the day/night play button and the time slider's
  drag band all went to **44 px on phone only** (desktop still 34/30/18).
- **item 5** — `?clip=1` is byte-for-byte the mode it was; **`?clip=1&drive=1`**
  is the opt-in that keeps the stick and BOOST and nothing else, so a phone can
  walk through a shot. The OpenStreetMap credit is present in both.
- **item 7** — `controls-hint` was 404.5 px wide at x = −5.8 on a 393 px
  screen, clipped at BOTH edges; now 362.5 px at x = 15.3, one line, inside the
  glass. Bought with `--hint-fs`, not with wrapping: the only row in the bottom
  third clear of both controls is that one, and a second line grows into them.

**~~Still open: item 6, and it is now the only one.~~ ITEM 6 IS CLOSED AS A
NON-DEFECT — see R5.** This paragraph is kept because it is the record of how
the claim was believed for a fortnight, and it was wrong. It read: *"The
two-finger altitude gesture goes the wrong way — pinching CLOSED lifts you,
against the universal map convention"*. **It does not go the wrong way.**
Pinch-closed = zoom out = away from the ground = up is what every map does; the
survey treated "away" and "lifts you" as opposites when for an altitude camera
they are the same direction. Driven twice, from two opposing gestures, and the
gain measured at exactly the finger-gap ratio (R5). `js/controls.js` was never
touched. The second half of the item — *"nothing on screen says which way or
marks you are back on the pavement"* — was never a lie, only a silence: the hint
states no direction, so it stays true either way.

**Still genuinely open from item 6: the double-tap-and-drag gesture is untested
by anybody** — `TAP_MS` is 280 ms and the smallest gap that instrument could
produce was 2,012 ms.

What still works and should not be spent time on: `collision.mjs` 8/8,
`movement.mjs` **14/14** (including the diagonal assertion that was straddling
its tolerance), `motion-feel.mjs` 20/20, zero page errors in every run.

**~~Y11.~~ DONE — nine frames shot at 1.7 m, p 0.55/0.62/0.70, three sites
(HANDOFF §117, `shots/blitz/y11-*.png`).** The dusk SKY at eye level is the
best thing in the frame set — the Tower against the p 0.62 gradient
(`y11-southmall-p062.png`) is the frame to show. What the transition breaks is
now Y17 (the ground plane does not ride the dusk clock) and Y18 (the
post-process canvas paints glow bands across facades). Both were found by these
frames and both are measured below.

**~~Y12.~~ FIXED, AND NARROWER THAN THE ENTRY CLAIMED (PR #185 merged
2026-08-16, HANDOFF §139).** `WALK_NEAR` in `js/app.js` scales the near plane
with altitude — 0.12 m at or below 2 m, MapLibre's own value at or above 40 m,
blended in log space — and it is a **strict no-op above 40 m**, proved rather
than asserted: `projectionMatrix` and `modelViewProjectionMatrix` bit-identical
with the hook on and off at all 12 flyover poses and all 5 `shots-places` poses,
on desktop AND phone, with two control probes at 1.7 m and 20 m that DIFF so the
test is not inert. Lowest non-control altitude in the whole flyover: 57.1 m.

**The gates it had to pass, on the merged tree:** `coplanar.mjs --gate` **exit 0,
"no file gained a coplanar pair"**; `zfight.mjs` on five eye-level poses run
twice, hook on and hook off, **every flicker percentage and every cluster
identical to the pixel and to the screen box** (southmall 0.023 %, drag-day
0.554 % / 7 clusters, drag-night 0.016 %, westcampus 1.078 % / 12 clusters,
mid20 0.550 %); `zfight` on `westcampus-day` **242 px @ [642,827,869,895] in
both arms, min of 3 interleaved reps** — the same box W6 has reported since §95.
Flyover pixels: 24 frames across two viewports, 23 byte-identical, the 24th
inside its own A/A noise floor.

**Two corrections to what this entry and §108 said, both found by looking:**
1. **The near plane is `t.nearZ / t.pixelsPerMeter`, not
   `(cameraToCenterDistance / 50) / pixelsPerMeter`.** The second is MapLibre's
   default *formula* and reads the same number whether the hook is on or off —
   it made a first run of this gate report "no change" everywhere. The real
   stock value on a phone at 1.7 m is **0.72 m at pitch 87 and 1.08 m at the
   88 deg cap**, not the 0.97 the drive doc recorded.
2. **A plain wall never vanished, and the "3 cm margin" was an artefact.** The
   collision field is a **6 m grid** (`CELL = 6`), so `roofAt(p, 0.5)` cannot
   locate a drawn face to better than metres. Driven into the Main Building
   block by real touch, the app stops you with the wall **fully drawn and
   solid**, and the before/after frames at that identical pose are **0 differing
   pixels against a 0-pixel A/A floor at every pitch from 84.5 to the 88 cap**:
   `shots/mobile/final/01-*`.

**So what it actually buys, measured, and it is narrow.** A/B sweeps with an A/A
floor at every step: at a South Mall live oak, **95.7 % of the frame at 1.0 m and
14.9 % at 1.5 m, nothing at 0.5 or 2.0 m** (`final/02-*`). But the joystick
**stops a walking user at 1.67 m from that trunk, where the A/B is 0 px**
(`final/03-*`), and on four real walks — South Mall, the Drag, West Campus,
Speedway, 24 poses — only one non-tree pose changed at all (the Drag, 0.34 %).
**The fix is correct and free; its visible benefit to someone walking is small.**

**What it does NOT fix, and this is the drive doc's own headline frame:** a crown
you are standing INSIDE cannot be recovered by any near plane, because its near
face is behind the eye. Every tree-lined path is still a corridor of poles at
1.7 m. That is now the open half and belongs to `js/trees.js`, not the transform.

**And the new cost, which is correct rendering rather than a bug:** pressed
against a surface you now get a featureless field instead of a view through it
(`final/04-*`). "Walk into a tree and the screen goes brown" is the next thing
someone should look at.

**~~Y13.~~ CLOSED — the disc is occluded by geometry, photographed and measured
(2026-08-15, HANDOFF §117).** Pose: eye 1.7 m at [-97.74575, 30.28640], bearing
112, pitch 85, p 0.92 — a West Campus tower square across the moon's screen
position, `skyFrame.sun` at (724,71) with `queryRenderedFeatures` returning
`buildings-3d` at that point. A 40x40 box around the disc position: **with the
wall present, mean luma 25.3, max 105.9 (a lit window), 0 px over luma 120;
with `buildings-3d/roof/ao` hidden at the same pose, 412 px over 120, max 194 —
the disc, exactly where it should be and nowhere else.** Frames:
`shots/blitz/y13-wc-moon-night.png` / `-nobldg.png` (plus a DKR pair muddied by
canopies under the disc; the WC pair is the proof). Instrument: composited
`page.screenshot()` per §109's rule, SwiftShader headless 1440x900,
`cancelGraphicsAutoDetect()`. One pose plus its own control, single rep — the
control failing loudly (412 px) is what makes one rep enough here. What the
frames DID catch is Y18 below.

**Y15 — REPLICATED ON A SECOND INDEPENDENT WALK, 2026-08-16 (§155). 63.3 ms
(Drag) and 52.0 ms (South Mall). Still open, still ~8x the budget.**
`walk-trunk.mjs 3` again, merged tree, quieter machine (chrome 26–35, node 2–3,
CPU 6–51 % with one sibling lane running, against §145's 90–100 %):

| site | walk worst | valid | hop worst | avg | duty |
|---|---:|---:|---:|---:|---:|
| the Drag | **63.3 ms** | 3/3 | 78.0 ms (2/3) | 10.38 ms | 0.86 % |
| South Mall | **52.0 ms** | 2/3 | 35.9 ms (2/3) | 8.45 ms | 0.93 % |

**7.9x and 6.5x over the 8 ms budget — about four and three dropped frames.**
Every walk phase covered its full 220 m at `maxAlt 1.7`, so the harness half of
Y16 holds on a second machine-state. Two things to read carefully: the figures
are LOWER than §145's 86.6/78.3 on a quieter machine, which is the expected
direction and means **neither run is a ceiling** — quote the range 52–87 ms, not
a single digit; and South Mall improved from 1/3 to 2/3 valid reps, so §145's
one-rep caveat is now two. The duty cycle also came in below §145's (0.86–0.93 %
against 1.31–1.41 %) but still above the 0.53 % budget. The fix is unchanged and
is still one change with Y7. History follows.

**Y15 — MEASURED FROM A WALK AT LAST, 2026-08-16 (§145). The worst incremental
trunk scan on a real walk is 86.6 ms, and the duty cycle is the worse number.**
`scripts/verify/walk-trunk.mjs 3`, steered walk at 1.7 m against a hop control,
3 interleaved counterbalanced reps, one page load each, minimum of the reps'
maxima, headless `gl:hardware`, no CPU throttle, **another lane running
`collision.mjs` at 90–100 % CPU for the drag reps**:

| site | walk worst | hop worst | avg | duty (budget 0.53 %) |
|---|---:|---:|---:|---:|
| the Drag | **86.6 ms** (3/3 valid) | 53.4 ms | 11.64 ms | **1.31 %** |
| South Mall | **78.3 ms** (1/3 valid) | 57.9 ms | 10.18 ms | **1.41 %** |

**10.8× over the 8 ms budget, about five dropped frames — not the fifty §109's
841.5 ms implied. Neither 841.5 nor 149.8 reproduced.** The new finding is the
duty cycle: a walk crosses `TRUNK_RESCAN_M` continuously and runs 90–101 scan
instalments in 85 s against the hop's 6–22, so **the walk is worse than the hop
on the metric that matters and better on the one that has always been quoted.**
Still open, still the same fix as Y7 (`querySourceFeatures` returns the whole
list before `TRUNK_BUDGET_MS` starts its clock). Do Y7 and Y15 as one change.
Caveat: South Mall rests on one valid rep. History follows.

**Y15 — RESTATED 2026-08-16 (§133, `docs/perf/measured.md` §3.3). 841.5 ms DID
NOT REPRODUCE. The honest worst case is 149.8 ms.** Still open, still 19× the
8 ms budget, still about nine dropped frames — but an order of magnitude below
the number that has been sitting in this file, and **it now comes from the
regime a real walk produces** (one 60 m `TRUNK_RESCAN_M` hop, 149.8 ms) rather
than from a teleport (89.9 ms). Minimum of three interleaved reps; the others
read 235.8 / 439.9 / 522.7 / 543.9 ms on a machine at 100 % CPU. Read §109's
841.5 ms as a stale upper bound from a different tree density.

**It had to be measured without a walk, and that is its own finding.** All three
`perf-budget.mjs` walk reps travelled their 120 m and **ended at altitude
23.8 m — the same digit every rep, so it is a mechanism, not noise.** Above
`TRUNK_ALT` (12 m) the trunk field switches off, so a lifted walk measures a
subsystem that is not running; the gate correctly marks G2/G4/G5b `INVALID` and
prints no figure. **QUEUE Y16's silent lift is now blocking a measurement as
well as a camera, and it is the prerequisite for ever closing Y15 properly.**
Not fixed — `js/controls.js` belonged to another lane. Original entry follows.

**Y15. The trunk field's worst incremental scan is 841.5 ms.** Measured in §109:
61 scans, 25.3 ms average, 2,976 trunks, **max 841.5 ms** — about fifty dropped
frames. That run teleported across West Campus ten times, which forces rescans a
real walk would not, so it is an upper bound rather than a typical cost. Same
shape as Y7 and the same fix (spread `querySourceFeatures` across frames by tile
rather than asking for everything). Measure it under a sustained walk first.

**~~Y16 (the harness half).~~ CLOSED 2026-08-16 (§143). THE HARNESS WALKS. The
23.8 m constant was the walk phase's own hard-coded start pose, and there is no
silent lift in the movement path.** `scripts/verify/walk-lift.mjs` traced the
camera frame by frame: `roofAt(-97.74170, 30.28950, 1 m)` is **8.6 m**, i.e.
`perf-budget.mjs` had always started its walk INSIDE A BUILDING, and the hard net
(`controls.js:1617`) ejected it on the first tick at **zero metres travelled** —
`8.6 + HARD_CLEAR(4) = 12.6` — then again once `rCam()` had lerped 1 → 6 m past
`ALT_GROUND`, because the wider probe sees the 19.8 m roof next door:
`19.8 + 4 = 23.8`. Deterministic start, deterministic digit. Fixed in
`scripts/verify/lib/walker.mjs` (refuse any start with `roofAt(p, 7 m) > 0`,
steer along open ground, drive only through key and pointer events, and return
the altitude of EVERY frame). **300 m walked on the Drag with `alt` min 1.7 and
max 1.7 across 3,940 frames.** Gate: `walk.mjs`, watched red at the old start in
the same run. NOTHING IN `js/controls.js` NEEDED TO CHANGE and none was changed.

**Y16 (the app half) — still open, and it is the `setPitch` sighting only.** At
1.7 m you cannot look down: driven through `setPitch` in §109 the pitch is
**granted and the eye is silently lifted** — asked 80 you get 4.23 m, asked 70
you get 8.34 m, asked 60 you get 12.19 m, asked 45 you get 17.23 m. Same verdict
as Y4 (`ZOOM_MAX` is still 21.5), but whoever picks Y4 up should know they are
removing a silent lift, not a block. §132's second "independent sighting through
the movement path" was **not** this — it was the start pose above, and that
sentence in §132 should be read as retracted.

**~~Y14.~~ CLOSED — both run against `origin/main` `38fbeee`, both at baseline
(HANDOFF §115).** `places-check.mjs` **PASS, 40 ok / 0 failed** (same as §95).
`zfight.mjs shots-places.json`: **7 poses no clusters; `westcampus-day` 242 px @
[642,827,869,895]** — the same count and the same box as §95/§101/§104, i.e. the
known QUEUE W6 cluster, unchanged. Nothing new to open. The original entry:
`zfight` needs a shots file as `argv[2]` and `VERIFY_URL`; `places-check` needs
`VERIFY_URL` and to be run from `scripts/verify/`; under CPU load the fly-drag
poses can come back `INVALID: the scene had not loaded` — rerun those poses,
do not read INVALID as clean.

**Y17. The ground plane does not ride the dusk clock at eye level.** Found by
the Y11 frames (HANDOFF §117), measured with a fixed 400x150 pavement box per
site (offline PNG decode, no instrument between the frame and the number).
Pavement mean luma across p 0.55 / 0.62 / 0.70: Guadalupe **128 / 141 / 101**,
West Campus **120 / 126 / 84**, South Mall **134 / 118 / 80** — at two of three
sites the pavement gets BRIGHTER through mid-dusk, and at p 0.70, with the sky
starlit (sky box 38) and the facades at night values (wall box 35–44), the
pavement still reads 80–101: **2.3–2.9x the luma of the wall it meets, in the
50–60 % of the frame the ground occupies at 1.7 m.** From the flyover this was
invisible; on the pavement it is the first wrong thing in every dusk frame.
Same family as §82 (three ramps rode the slider instead of the sun) — whatever
ramps the ground texture/fill never got the §82 treatment, or has a floor.
Frames: `shots/blitz/y11-*-p070.png` against their own p 0.55 siblings.

**Y23 — THE TWELVE ARE NOW READ AND FIXED. ELEVEN WERE THE INSTRUMENT; ONE IS A
REAL BUDGET AND STAYS RED ON PURPOSE. (Updated 2026-08-16, §160.)**

The table below is §155's original 25/38, kept because the classification in it
is what three passes then worked through. §158 diagnosed the six "real assertion
failures" and found all six were the ruler; §159 timed the five watchdog
casualties and found none of them hung; **§160 applied every correction and
watched each fixed gate go both ways.** Per-gate outcome:

| gate | §155 | §160 | the fix |
|---|---|---|---|
| `capitol-merge` | RED | **4/4** | reads `window.__capitolMerge`, counts the Capitol's OWN sources |
| `night-luma` | UNKNOWN (300 s) | **12/12** | `querySourceFeatures` given its `sourceLayer` — 36,364 trees, was 0 |
| `graphics` | 26/27 | **27/27** | `stillFlying` reported, not asserted (the test's own class) |
| `orbit-check` | 3/4 | **4/4** | 13 in-page samples of a moving bearing, not one `isEasing()` |
| `light-ae` | 7/8 | **8/8** | meter paced by FRAMES; lift bar relative to the spawn pose |
| `light-probe` | 8/9 | **9/9** | the load-time stopwatch split out of the precondition |
| `arts-check` | 27/28 | **28/28** | LBJ restated as undercroft-mean vs lit face; bar 1.70 from 1.37/1.98 |
| `lookup-check` | UNKNOWN | see §160 | 8.5 s deadline became a 45 s WAIT; new assertion that the seed landed |
| `movement` | UNKNOWN | see §160 | ramp AND window paced by sim time, in one `page.evaluate` |
| `field-bleed` | UNKNOWN | see §160 | `outside-north-70` corrected to `'some'`; `--only`/`--times` slicing |
| `perf-budget` | UNKNOWN | **STILL RED** | untouched. It is Y7 and Y15 and it is red on purpose |
| `coplanar` | RED | resolved | stale baseline, fixed at 1627 in §157 — but see **Y24**, main is at 1655 now |

**`run.mjs` had ONE ceiling for all 129 scripts and it was never measured against
any of them.** 300 s is its `--timeout` default; five gates need 400-2900 s. There
is now a per-script `CEILING_S` table with ~2x headroom over §159's measurements,
and `perf-budget` — the one gate whose entire subject is milliseconds — is in
`SERIAL_ONLY`, which it never was.

**The original entry follows.**

**Y23, as first written (§155). THE SUITE HAS A HEALTH TABLE NOW, AND IT IS 25
GREEN / 12 RED OF 38 GATES.** (2026-08-16, §155. Raw: `scripts/verify/out/gates*.json`.)

§149 measured "what crashes"; this measures "what passes", which is a different
question and the one nobody had answered. Scope is the **38 GATES** — every
script that prints a PASS/FAIL verdict AND has a path to a non-zero exit,
classified from source on every run by `inventory.mjs --gates` rather than from a
list. The other 100 files are tools, probes and shot lists: they photograph, they
do not assert, **and no verdict is claimed for them.** Budget 330 s each,
sequential, one browser, merged tree, one sibling lane running for part of it.

```
green 25   RED 12   (of 38 gates)
```

The twelve reds are three different things and must not be read as one number:

**A. FIVE GATES CANNOT FINISH INSIDE `chrome.mjs`'s 300 s WATCHDOG (exit 124).**
Their verdict is UNKNOWN, not red. Same class as `walk.mjs`, which was fixed
this pass after printing PASS on all three sites and then being SIGKILLed:

| gate | killed at | note |
|---|---:|---|
| `movement.mjs` | 316 s | README's FIRST gate — 14 camera assertions, unrunnable as documented |
| `lookup-check.mjs` | 303 s | |
| `field-bleed.mjs` | 302 s | |
| `perf-budget.mjs` | 306 s | 3 interleaved reps; it was always going to need more |
| `night-luma.mjs` | 300 s | retries on *"core did not settle"* and never converges — this one may be a real hang rather than slowness, and it is the one to look at first |

**B. SIX REAL ASSERTION FAILURES**, each with its own owner:

| gate | score | the failing assertion |
|---|---|---|
| `graphics.mjs` | 26/27 | slider is live while `.flying` but no pointer is down |
| `orbit-check.mjs` | 3/4 | the camera circles the landmark — bearing moved 40.0°, easing false |
| `arts-check.mjs` | 27/28 | LBJ sunlit travertine only **1.67x** its own undercroft (wants >2x) |
| `light-ae.mjs` | 7/8 | no pumping: settled gain spread < 0.02 wherever measurable |
| `light-probe.mjs` | 8/9 | ease starts before the probe window (**test precondition** — likely the ruler) |
| `capitol-merge.mjs` | — | `shots/capitol-merge.png` |

**C. `coplanar.mjs` — RED, then RE-BASELINED, and the interesting part is who
already knew.** Bare it is permanently red by design (README); `--gate` is the
verdict, and on arrival `--gate` was RED:

```
gate against baseline of 2026-08-16 (eps=0.01, frac=0.3):
    REGRESSED  entrances.geojson          1558 -> 1627
```

**+69 pairs**, from PR #191's 171 extra doors (+68) and PR #192's 25
relocations (+1). **The entrances lane had already measured all of it** — §151
and §152 both print the ledger, note that the added doors sit at 8.6 % and 6.7 %
coplanar rate against the file's own standing 10.9 %, i.e. *cleaner than the
file average*, and say in as many words: *"`coplanar-baseline.json` is your file
this round and this lane did not touch it"*, *"that is the number the
suite-repair lane should expect when it re-records the baseline."*

So this is a **lane-boundary handoff that was sitting unclaimed, not a missed
regression** — and the initial reading here nearly wrote it up as the latter,
which would have been unfair and wrong. Corrected before it shipped. The
baseline is re-recorded (**the diff is one line, `entrances.geojson: 1558 ->
1627`, and nothing else moved**) and `--gate` is green. That commit is the
record of what was accepted, which is the whole point of the pattern.

**What this table is NOT.** It is one reading per gate on a machine that was not
idle, and the six in B are single runs — enough to say "this gate is red", not
enough to say by how much. The ~100 non-gate scripts remain unmeasured on
purpose. And the 22 `*-perf` timing scripts were excluded by name: README says
their numbers are trustworthy *"only on an otherwise idle desktop"*, and a
sibling lane held a browser throughout.

**Y22. `sky.mjs` was RED about the sun and could not say so — and the thing
moving the sun was the screensaver, not `js/sky.js`. HARNESS HALF FIXED
2026-08-16 (§155); nothing in `js/` needs to change.**

Three separate things, and the order matters because the middle one nearly
became a false accusation against the lane that shipped the sky.

1. **`sky.mjs` printed `*FAIL` and exited 0.** On the merged tree it was
   reporting **10/12** — `setLight azimuth equals the shared sun azimuth` and
   its polar sibling both red, **worst mismatch 4.82°** against a 0.5° gate — on
   the sky rewritten hours earlier, and returning success to every caller.
   `collision.mjs` and `night-sky.mjs` were the same shape. §149 deleted
   `silhouette.mjs` partly for this exact defect and added no check.
2. **It was the ruler, not the sun.** `sunlight-probe.mjs` split the two
   hypotheses: with `force:true` on both sides the light agrees with the shared
   bodies to **0.00° at all eight sample hours**, so the light maths is exact.
   Tracing `setLight` caught the real writer — **two calls for one request, az
   118.8 then 120.88, with `__todCurrentP` left at 0.11 for a requested 0.1.**
3. **The second writer is `js/app.js`'s idle cinema.** After
   `DRIFT.idleMs = 25 s` of input silence it eases the bearing `13°`, breathes
   the zoom `0.05`, and creeps the hour by `DRIFT.pStep = 0.010` every 12 s leg.
   A scripted run sends no input, so the countdown never re-arms. **91 of 129
   page-loading scripts passed `?drift=0`; 38 did not** — `sky`, `dusk`,
   `banding`, `night-silhouette`, `graphics`, `movement`, `collision` and every
   `light-*`. All 38 do now, `drift-check.mjs` exempt by name because it is the
   guard ON the cinema (and still PASSES). **With the drift off, `sky.mjs` is
   12/12.**

`suite-lint.mjs` gains the two rules that would have caught 1 and 3, both
watched going red on a probe copy first. `sky.mjs --break` biases the setLight
azimuth +7° in the page: red, exit 1. **Nothing here is an app defect and no
`js/` file was touched.** What is worth one more look by whoever owns
`js/app.js`: the cinema is invisible to `window.applyTimeOfDay` wrappers because
`js/app.js:1960` calls the module-local binding, so a hook installed on `window`
never sees it. That cost an hour of attribution here and is the only part of
this that might deserve a code change.

**Y20 — CLOSED 2026-08-16 (§160). FIXED IN `js/sky.js`, PHOTOGRAPHED BEFORE AND
AFTER AT THE SAME TWO NOTCHES, AND THE ALLOWANCE IS OUT OF `dusk.mjs`.**

**The diagnosis below named the disc and the disc was not what moved.** At the
notch where `useMoon` flips, the sun's own visibility ramp is **0.000** and the
moon's is **0.020** — there is barely a disc on screen to see. What moved was
that the SUN's two horizon washes were painted in `haloCol`, the switched
colour:

```js
drawGlow(hzSun, 0.5*S*kWide, 0.15*S*kWide, glowASun, haloCol, WIDE);   // <- the bug
drawGlow(hzMoon, ...,                      glowAMoon, moonHalo, WIDE);
```

so the western afterglow, in place at unchanged alpha and unchanged position,
was repainted from warm `sunColour(sun.elev)` to the cool moon halo in a single
frame. The twilight rewrite gave the two washes independent SCHEDULES and left
their COLOURS on the boolean; this finishes the job. Each body's wash is now
painted in its own colour always, and the clouds — the one genuinely shared
colour, since they are lit by whatever is up — cross-fade on `wMoon/(wSun+wMoon)`,
the same two continuous weights the washes already ride.

Measured on the two ADJACENT QUANTISED notches the shipped slider produces,
force off, both arms driven in ONE build via `SKY_TUNE.HANDOVER.ON`
(`scripts/verify/y20-handover.mjs`; the flag is in `hourMemo`'s cache key so the
arms cannot share a memo — the first run of that A/B caught an OFF arm that
already carried half the fix):

```
  HANDOVER.ON = false   75/128 -> 76/128   |dR| 35  |dG| 33  |dB| 83   worst 83
  HANDOVER.ON = true    75/128 -> 76/128   |dR|  6  |dG|  6  |dB|  2   worst  6
```

`dusk.mjs`'s `KNOWN` list is now **empty** and it passes without it: worst step
**8** across all 60 transitions against `MAX_STEP` 26. `node dusk.mjs --break`
still goes red (42 at p=0.55, exit 1), so the gate did not simply stop looking.

Frames: `shots/reds/y20-before-q76.png` (pale blue smear where the sunset was)
and `shots/reds/y20-after-q76.png` (the warm band survives the notch). `q75` is
byte-identical between arms, as it should be.

**The disc's body switch is left as a boolean on purpose** — one element cannot
be in two places — and `y20-handover.mjs` asserts that it fires where both
visibility ramps are at zero, so a taste edit that moves either ramp goes red
rather than quietly reintroducing a pop.

**The original entry follows, unchanged, because its measurement was right and
only its attribution was off by one painter.**

**Y20, as recorded (§155). `js/sky.js:1420` — the sun/moon DISC still switches
body in ONE frame, and a person can see it.**

`y20-frames.mjs` closes the gap §149's number left open. `dusk.mjs` finds this
by sweeping with `force:true`, which bypasses `applyTimeOfDay`'s 1/128
quantisation — and **0.590 and 0.595 both round to 76/128**, so a forced sweep
could in principle have been reporting a discontinuity the shipped app never
draws. It is not. Measured across the two ADJACENT QUANTISED STEPS a real
slider produces, force OFF, i.e. the exact call `index.html` makes:

```
  75/128 = 0.58594   rgb 183, 81, 67   sunUp=false  moonElev -2.62   warm sunset glow
  76/128 = 0.59375   rgb 148,114,150   sunUp=false  moonElev -1.88   cold blue bloom
  per-channel |delta|  R35  G33  B83
```

**83 levels of blue in one notch of the shipped slider**, 3.2x `dusk.mjs`'s
MAX_STEP of 26, with no forcing anywhere. Frames: `shots/verify/y20-q75.png`
and `y20-q76.png` — the warm band along the western horizon is simply gone in
the second, one step later. (`y20-f590/f595.png` are the forced pair for
comparison; they are visually the same event.) The original entry follows and
is unchanged in substance.

**Y20, as first written (§149).**

```
const useMoon = !B.sunUp && B.moon.elev > -2;
```

The moon crosses −2 degrees between p=0.590 (elev −2.24) and p=0.595 (−1.76), so
in a single step `haloCol` goes from the warm `sunColour(elev)` to the cool
`[150,172,226]` and `bloomA0` from `0.26+0.22*golden` to a flat `0.30`.
`dusk.mjs` measured **83 levels of blue** at (0.70, 0.278) — the sky just above
the western horizon at pitch 78, bearing 250 — against a sweep median of 5 and a
p95 of 8. **Three reps, the same digit every time.**

Do not confuse this with the twilight rewrite: the TWO HORIZON WASHES ARE
CONTINUOUS and that fix holds. The disc was simply never given the two-schedule
treatment, and sky.js's own comment about the old switch *"flipping in one frame
at p=0.5925"* is describing a sibling of a bug still in the file. It is baselined
in `dusk.mjs` with a ceiling of 90 so the gate is not permanently red;
`node dusk.mjs --strict` ignores the allowance and goes red on it. **Owner: the
`js/sky.js` lane.** Delete the `KNOWN` entry in `dusk.mjs` when it is fixed —
the script prints a note if the allowance stops firing.

**R3. Y24's CAUSE, FOUND — and the fix is shipped OFF on purpose. NEW
2026-08-17 (§163). Full working: `docs/entrances/doorway-claim.md`, frames in
`shots/lastfix/`.**

**The march never asked what was already standing on the wall it landed on.**
Not "the door left its own building" — the bake's own log refutes that: **21 of
27 relocations land on a neighbour's footprint and most of them are good**, the
Moody Center's five included. What separates good from bad is that the good
landings are on **blank** masses and every bad one is on a mass that already
carries its own doors. Seven of the eight door pairs closer than 4 m on `main`
are two different buildings in one doorway; eid 345/621 is just the loudest.

`BURIED_DOOR_CLAIM` in `scripts/bake_entrances.py` is the fix: a live register
of door positions, and a relocation may not come to rest within
`BURIED_DOOR_CLEAR_M` (3.2 m) of another **building's** door. Measured with the
rule on: **`coplanar` 1655 -> 1623, gate GREEN, exit 0, four UNDER the 1627
baseline; all 32 removed pairs are cross-building collisions, resolved by id
with the new `coplanar.mjs --dump-pairs`; 656 groups kept; zero eid identity
drift.**

**IT IS SET `False`.** Turned on, eid 621 — Moncrief-Neuhaus's MAIN door —
travels 6.70 m and narrows from four leaves to one, and at bearing 249.9 a
glazed portal becomes a thin armature. Three of the four usable bearings get
*better*; that one gets worse. Meanwhile the defect being removed is
**invisible** — the front portal hides the back one and `zfight` found no
flicker at twelve poses. Trading an invisible defect for a visible change
across six door groups, five of which nobody has photographed, the night before
a recording, is the wrong way round. **To turn it on: set it `True`, re-bake,
re-bake the walk graph, and photograph eids 128, 164, 179, 287, 345, 346, 621
from two opposing bearings each.** Everything else is already measured.

**R4. TWO MORE DOUBLED DOORWAYS, AT 0.00 m, AND THEY ARE NOT RELOCATION'S
FAULT.** eids **165/288** and **166/289** — BEL and `6b5bbe97` — have door
groups at the *same coordinate*, differing only by base height (0.73 vs 0.77).
Identical in the 1627 file, on `main`, and in every arm of the R3 work, so no
relocation put them there: two adjacent buildings derive a door at the same
spot. On the Bellmont/DKR block. **Owner: the placement half of
`bake_entrances.py`,** and it wants the same treatment R3 got — establish the
cause before writing a rule.

**R5. THE PINCH IS NOT INVERTED. Y10 item 6 is CLOSED as a non-defect.**
Driven, not read: 393x852, real CDP touch events, two interleaved reps each —
pinch closed **+150.7 / +174.0 m**, spread **−50.9 / −174.0 m**. Pinch-closed
climbs, which is the map convention (closed = zoom out = away from the ground =
up). `docs/mobile/driving-at-eye-level.md` §6 has the convention backwards. The
hint text says "two fingers for altitude", states no direction, and stays true.
New instrument: `scripts/verify/pinch-alt.mjs`. **The magnitudes above are NOT
a finding** — `altUser` does not resync to a bare `map.jumpTo`, so only the
sign is established. The open question worth a pass is whether the gesture is
far too *sensitive*, which is nobody's finding yet.

**ANSWERED 2026-08-17 (§164, branch `acer/r4-pinch`). The gain is exactly
right, and the +150.7 m was never the gesture.** Re-driven on unmodified
shipping code with a reset that is *verified in a loop* rather than assumed,
at open ground (`-97.7280,30.2830`, roof 0 m inside `R_CAM` 6 m, so the hard
net provably cannot fire):

```
pinch CLOSED 260->60 px   alt 20 -> 86.667 m   4.333x   ideal 260/60 = 4.333x   (twice)
pinch OPEN   60->260 px   alt 300 -> 88.8 / 116.9 m     descends              (twice)
```

**4.333x against an ideal of 4.333x, to three decimals, twice.** The gesture is
a pure log-proportional map of the finger gap — pinch to twice the gap, halve
your altitude — which is exactly what a map does. It is not over-sensitive.
Direction re-confirmed on two opposing gestures, two reps each. **Y10 item 6
stays closed, and `js/controls.js` was not touched.**

The `+150.7 m` in the reading above is the collision system, not the pinch —
see R6. The gesture applied `sum(L) = 1.4663 -> 4.33x` at *every* site tested,
including the ones that ended 90x higher.

**R6. CLIMBING BESIDE A TALL BUILDING SNAPS YOU TO ITS ROOF. NEW 2026-08-17
(§164). NOT A PINCH BUG, NOT FIXED, AND DELIBERATELY NOT TOUCHED BEFORE THE
RECORDING.** This is what the caveated `+150.7 m` was all along.

Stand on the South Mall lawn (`-97.7394,30.2857`) at 1.70 m and raise altitude
by any means — pinch, `Q`, or the wheel. The gesture asks for 1.7 -> **7.367 m**
and gets it: instrumenting the tick shows `altUser` multiplied by exactly
`exp(1.4663)`. Then the eye reads **98 m**, and a moment later **125.222 m**.

The cause is in `js/controls.js` and it is the hard net doing its job:

```
rCam()  = lerp(R_CAM_GROUND 1 m, R_CAM 6 m, groundMix())   // groundMix hits 0 at ALT_GROUND 12 m
if (h > 0 && alt < h + HARD_CLEAR) { alt = altUser = h + HARD_CLEAR; }
```

At 1.70 m the probe radius is **1 m** and the lawn is empty — `roofAt(...,1) = 0`.
Climb past `ALT_GROUND` (12 m) and the radius lerps out to **6 m**, which now
contains the **94 m** Main Building — `roofAt(...,6) = 94` — so the net fires and
teleports the eye to `94 + HARD_CLEAR(4) = 98 m`, then higher as the radius keeps
opening. **Two clean sites**, and they bracket it: open ground
(`-97.7280,30.2830`, roof 0 inside 6 m) gives exactly **4.33x with no snap**;
the South Mall (roof 94 m inside 6 m) gives **73.66x**. A third site was driven
on the Drag but its start altitude was contaminated by the previous rep, so it
is not quoted.

**It is a safety guarantee — "never inside a building" — not a feel bug, and it
is one-way (it never drops you into a wall).** `collision.mjs` 8/8 passes on
this same tree, including *"flying into the tallest tower stops outside it"* —
that gate covers the HORIZONTAL approach, which brakes; this is the VERTICAL
ascent beside a building, which lifts. Different case, not a contradiction.

**Read, not driven:** the claim that `Q` and the wheel do this identically is
from the code — the net is in the tick, downstream of where `vertKey`,
`wheelLogAcc` and `touchLogAcc` are all folded into the same `L` — **and it was
not measured.** Only the pinch was driven. Whoever picks R6 up should drive `Q`
first and confirm it before quoting that sentence.

**FOR THE RECORDING:** if the camera ascends from street level *within ~6 m of
a tall building*, expect a jump to roof + 4 m rather than a smooth climb. Ascend
from open ground, or from above 12 m, and it does not happen. Not worth a code
change hours before a shoot; worth knowing which shot not to set up.

**Y24. `coplanar.mjs --gate` IS RED ON `origin/main` RIGHT NOW, AND IT IS NOT THE
GATE. NEW 2026-08-16 (§160). NOT MINE, NOT FIXED — the entrances lane owns it.**

```
gate against baseline of 2026-08-16 (eps=0.01, frac=0.3):
    REGRESSED  entrances.geojson          1627 -> 1655
```

Measured on `origin/main` `9ef34a1` with no local data changes at all — the
branch that found it (`acer/o5-reds`) touches `js/sky.js` and eleven files under
`scripts/verify/` and **nothing in `data/`, not `coplanar.mjs`, and not
`coplanar-baseline.json`**, so the 28 new pairs are on main as it stands.

The cause is the entrances re-bake in `c0a7d32` ("Merge origin/main into
acer/nb-relocated: re-bake entrances on the merged script"), which landed the new
`data/entrances.geojson` **without moving the baseline with it**. The README is
explicit that changing `coplanar-baseline.json` in a commit is the record of what
was accepted, so the re-bake either needed that record or needed these pairs
looked at.

The 28 are all in the door furniture, not the buildings — `step`, `transom` and
`canopy` tops, mostly at 80-100 % shared area over 4-29 m², several at identical
coordinates (e.g. `#7674 + #14330`, `#7675 + #14331`, `#7676 + #14332` all at
-97.73227,30.28253, 100 % shared). That reads like a door emitting a duplicate
step/transom stack after the relocation, which is a bake question rather than a
z-fighting question.

**I DID NOT FIX THIS AND DID NOT MOVE THE BASELINE.** `data/entrances.geojson`
and `scripts/bake_entrances.py` are the relocation lane's files, and accepting 28
of another lane's coplanar pairs on their behalf — at the end of a long night,
without looking at the doors — is exactly the silent acceptance the baseline file
exists to prevent. **Owner: the entrances lane.** Either re-bake without the
duplicates, or move the baseline to 1655 in a commit that says why.

### Y24 ADJUDICATED 2026-08-16 (§161): REFUSED. THE BASELINE STAYS AT 1627.

**Somebody stood in front of it. It is two front doors from two different
buildings drawn in the same doorway, and the gate was right to be red.**
Pictures: `shots/close/y24/`. Full working: HANDOFF §161.

1. **The numbers, re-measured on `origin/main` `ba9a0f5` from a throwaway
   worktree.** The gate reads **1627 -> 1655**, +28. `1558 -> 1614` is a stale
   local checkout, not a second opinion — that is `acer/aws-brief`, whose
   baseline file still says 1558. Quote the branch with the number.
2. **The +28 was resolved by id, not by assertion.** Exactly **11 eids** move
   between the two files (38, 138, 172, 194, 276, 281, 285, 345, 346, 391, 486 —
   measured on per-eid centroids, everything else is unmoved to within 1 mm), and
   with those 11 deleted **both files give 1605 pairs**. So the whole +28 does
   involve the 11. That much of §156's claim reproduces. (Its "988 both sides"
   does not reproduce at eps=0.01/frac=0.30; the number here is 1605.)
3. **But "inside the 11 relocated groups" is the wrong reading, and it is the
   reading that matters.** Of the 28, only **2** are a door overlapping its own
   furniture. **26 are eid 345 against eid 621 and eid 179 — door groups that did
   NOT move, on DIFFERENT buildings.** eid 345 is the South End Zone's secondary
   door; eid 621 is the Moncrief-Neuhaus Athletic Center's **main** door. The
   relocation carried 345 **5.96 m**, from 7.43 m away from 621 to **1.71 m**.
   The "delete the 11 and the counts match" test cannot see this, because
   deleting 345 also deletes its collisions with everything else.
4. **Photographed at 1.70 m of eye height from three bearings (232.2°, 249.9°,
   332.2°), and the doors were then drawn one at a time.** With every entrance
   layer filtered to one eid, **both** groups render a complete portal over the
   **same** rectangle:

   ```
   pose (eye 1.70 m)      eid 621 alone            eid 345 alone
   bearing 232.2       36,991 px @[501,196,834,458]   24,814 px @[577,196,834,458]
   bearing 249.9       38,686 px @[426,211,1042,539]  26,156 px @[480,211,968,539]
   bearing 332.2       14,210 px @[598,286,854,462]    4,660 px @[678,286,854,453]
   ```

   345's box is a subset of 621's at every bearing. In the shipped frame that is
   two canopies crossing, two step flights, two sets of rails and two glazing
   grids in one opening. `shots/close/y24/01-two-portals-one-doorway.png` is the
   three-arm figure; `05-before-after.png` is the same pose on the 1627 file
   beside today's, where the right-hand door simply leaves its own wall.
5. **`zfight.mjs` found NO flicker at 12 poses** (7 at walking height, 5 close in
   on the doubled canopy) — no cluster ≥ 220 px anywhere, `movedPct` 4.5–15.5 %
   so the discriminator was live. **Say that plainly: this pair is not a proven
   z-fight on this renderer.** It is refused anyway, because a coplanar guard
   that gets re-baselined over a duplicated front door has been turned into
   decoration, which is the fourth thing in this repo to fail that way.
6. **Noise floor first**, as always: the same file photographed twice through two
   browser launches is **0 pixels over 24** at all four poses (max 1–4). The
   relocation moves 1,614–43,091 px at those same poses.

**Owner: the entrances lane (`scripts/bake_entrances.py`, `data/entrances.geojson`).
The fix is a bake fix, not a baseline edit.** `_free_wall`'s edge walk is allowed
to march a door along a NEIGHBOUR's wall; §156 fixed the front-clearance half of
that and this is the other half showing. The rule needs to refuse a landing that
is inside another door group's footprint, or refuse to leave the host's own
walls. When it is re-baked, the gate should fall back to 1627 on its own; if a
residual remains, move the baseline in a commit that names the pairs.

**New instrument: `scripts/verify/doorstack.mjs`** — draws each eid alone at one
camera and reports what each is responsible for. `coplanar.mjs` cannot tell a
step tread capping its own cheek wall from two buildings' doors in one hole; this
can, and it is what turned this from an argument into a picture.

**Y21. `data/westcampus.geojson` — 11 vertical band gaps and overlaps across
three buildings.** The Standard, 2400 Nueces and Block on 25th East each show a
positive gap on the main stack (**+8.70 / +13.80 / +20.50 m**, `base -> crown`)
matched by an equal NEGATIVE one on the bays (`tower -> tower`). The signed
pairing is the tell — the bays' bands are offset from the main stack's by exactly
the crown height, which is a bake arithmetic error rather than noise. Found by
`westcampus-probe.mjs` on its first run since 90ad9d7 gutted it. Baselined at 11
and confined to those three names, so a twelfth gap or a fourth building fails
the gate. **Owner: the `scripts/bake_*.py` / `data/` lane.**

**Y18. The post-process canvas (`fx-canvas`, z 6 — bloom/god-rays) paints glow
bands across solid facades at eye level; it is composited over the whole frame
and depth-tests nothing.** Two independent catches in the §117 frames:
a red-brown band across the Drag facade at dusk (`y11-guadalupe-p070-ship.png`,
rows ~150–260, well above the horizon at 379), and a warm band across a West
Campus tower at full night p 0.92 (`y13-wc-moon-night.png`), i.e. this is not
§109's sky field — that pass is depth-tested and proved 0 px on walls — it is
`js/graphics.js`'s screen-space pass. A/B at the same pose: with
`GFX.bloom/godRays/flare = 0` the band is gone and the wall reads its honest
brown (`y11-guadalupe-p070-fxoff.png`); the pass moves **73.1 % of a 950x370
wall region by >8, max channel delta 32** (single rep each; the band's
presence/absence is visual and unambiguous, the percentage is one reading).
Related, unproven but written down: the same wall box measured 35 luma when
p 0.70 was reached via 0.55→0.62 in one session and 56 when jumped to directly
in a fresh one — auto-exposure path-dependence is the suspect, and it needs
interleaved reps before anyone treats frame-to-frame dusk numbers as stable.
The §109 star gate could not have seen any of this: its poses had the FX band
elsewhere and its assertion hunted sky colours, not warm washes. Fix belongs to
whoever owns `js/graphics.js`; the honest options are masking the fx pass below
the horizon against the depth of the scene, or gating bloom/rays off below
`ALT_GROUND`. Do not fix by turning the preset down and calling it done.

---

# PART Y — STATUS AFTER THE AUDIT (HANDOFF §109, 2026-08-06, verified on `main`)

```
Y1  stars/moon/clouds drawn through geometry ... DONE  (#160) and re-proved in §109
Y2  the night street ......................... DONE for the CARRIAGEWAY (#161).
                                                The PAVEMENT half is still blocked on
                                                scripts/verify/night-lights.mjs asserting
                                                a LAYER INDEX instead of an occlusion
                                                property — not this lane's file. See §107.
Y3  tree collision ........................... DONE  (#162). Trunks only; canopies
                                                deliberately not collided.
Y4  look down at your own feet ............... HALF. js/ground.js is ready
                                                (texGroundMaxZoom 22 -> 25). ZOOM_MAX is
                                                still 21.5, so the pitch floor stands and
                                                you still cannot look at your feet.
                                                Blocked behind Y8 by choice, and now also
                                                behind Y5 (see that doc's sequencing note).
Y5  facades at close range ................... DONE for all three districts.
                                                DRAG #167 (2026-08-15, §114/§121);
                                                CAMPUS #178 and WEST CAMPUS #179
                                                (2026-08-16, §129/§130, both judged
                                                blind against the live site in §131
                                                and both WON). Storey lines, no
                                                windows; candidate B (windows) stays
                                                alive on acer/facade-choice (PR #164)
                                                for the later job. WHAT IS LEFT is
                                                Y19 below — the VERTICAL half of the
                                                barcode, which is a js/facades.js
                                                tile problem and nobody owns it.
Y6  motion-feel FOV assertion ................ DONE (acer/blitz-verify, HANDOFF §115).
                                                Repaired to assert the MECHANISM: zero
                                                kick at cruise, TUNE.FOV_KICK (read live)
                                                at the sprint ceiling, exact restore.
                                                Watched failing on an injected fault.
Y7  outer-ring scan worst case ............... OPEN, now SPLIT (§158): the
    worst case IS the querySourceFeatures call, not the stamp loop; index/cap/
    gate all address the loop and cannot help. Fix is in js/controls.js.
    Previously (§133):
                                                43.3 ms natural cruise / 40.1 ms at
                                                1.7 m. Never under its 8 ms budget.
                                                Ranks FOURTH behind the sky redraw
                                                and the facade atlas.
Y8  the ground plane ......................... TEXTURE half DONE (#170, merged
                                                2026-08-15 after the gate re-proved the
                                                byte-identical-flyover claim: SHA-256
                                                equal with the layers on/off at cruise,
                                                magenta 625,928 px at feet / 0 at
                                                default and cruise — §120, §121).
                                                Daylight feature by measurement; night
                                                grain is nil by design. The GEOMETRY
                                                half (gutter line, door thresholds,
                                                smaller repeat ring) is still OPEN.
                                                PART Z's Z0 (texGroundMaxZoom 25
                                                rejected ground-base-texture on main)
                                                is CLOSED — 25 -> 24, PR #172, §123.
Y9  labels sized by zoom not metres .......... OPEN
Y10 touch at walking height .................. SIX OF SEVEN FIXED, SEVENTH WAS NOT
                                                A DEFECT. Item 1 (#185, §139);
                                                items 3/4/5/7, the whole style.css
                                                set, in §144. Item 2 is Y12 and
                                                closed. ITEM 6 CLOSED as a
                                                non-defect — the pinch was never
                                                inverted and its gain is exactly the
                                                finger-gap ratio (R5, §163+§164);
                                                the doc had the convention backwards.
                                                Still open: the double-tap-drag
                                                gesture is untested by anybody.
                                                NOT REAL iOS SAFARI, still.
Y11 dusk at eye level ........................ DONE (§117, shots/blitz/) — found Y17+Y18
Y12 the near plane ........................... DONE (#185, §139) and NARROWER than the
                                                entry claimed. Flyover matrices
                                                bit-identical, zfight identical on/off,
                                                coplanar --gate exit 0. A plain WALL
                                                never vanished (the 6 m collision grid,
                                                not a 3 cm margin); a trunk at 1.0 m did
                                                and now does not. The CANOPY you stand
                                                inside is still unfixable this way and
                                                is the open half — js/trees.js.
Y13 the moon behind a building ............... CLOSED (§117) — disc occluded, 0 px through wall
Y14 places-check / zfight not run ............ CLOSED (both at baseline on 38fbeee, §115)
Y15 trunk field worst scan ................... OPEN, MEASURED FROM A WALK (§145):
                                                86.6 ms worst (Drag, 3/3 reps),
                                                78.3 ms (South Mall, 1/3), against
                                                an 8 ms budget. 841.5 and 149.8 both
                                                failed to reproduce. The duty cycle
                                                is the real damage: 1.31-1.41 %
                                                against 0.53 %. Fix it with Y7.
Y16 the silent lift out of walking height .... HARNESS HALF CLOSED (§145): there was no
                                                silent lift. perf-budget's walk phase
                                                started INSIDE A BUILDING and the hard
                                                net ejected it at 0 m; 23.8 m is
                                                roofAt(that start, 6 m) + HARD_CLEAR.
                                                scripts/verify/lib/walker.mjs walks now
                                                — 300 m at 1.7 m, every frame proved.
                                                APP HALF STILL OPEN: the setPitch
                                                lift of §109, which is Y4's job.
Y17 ground plane ignores the dusk clock ...... NEW  (§117) — pavement 2.3-2.9x wall luma at p 0.70
Y18 fx-canvas paints glow bands on facades ... NEW  (§117) — dusk AND night, A/B proven
Y19 the VERTICAL half of the barcode ......... NEW  (§131) — Y5 is done, this is what
                                                Y5 did not touch. See below.
Y20 83 levels of blue in one notch of the
    slider .................................. DONE (§160) — FIXED, and it was not the
                                                disc. The SUN's own horizon washes were
                                                painted in the switched `haloCol`, so the
                                                western afterglow went warm to cool in one
                                                frame. 83 -> 6 on the two adjacent
                                                quantised notches, both arms in one build.
                                                dusk.mjs's KNOWN allowance DELETED and it
                                                passes with the list empty (worst step 8
                                                of 60 transitions vs MAX_STEP 26);
                                                `--break` still goes red. Frames:
                                                shots/reds/y20-{before,after}-q{75,76}.png
Y21 West Campus band gaps and overlaps ....... NEW  (§149) — 11 of them, on The Standard,
                                                2400 Nueces and Block on 25th East.
                                                Baselined in westcampus-probe.mjs. See
                                                below.
Y22 sky.mjs was red and could not say so ..... HARNESS HALF FIXED (§155). The red was
                                                js/app.js's idle cinema creeping the
                                                hour 0.010 every 12 s under a test that
                                                sends no input — not js/sky.js. 38 of
                                                129 scripts were missing ?drift=0; all
                                                pass it now. sky.mjs is 12/12 and can
                                                finally exit non-zero. Nothing in js/
                                                needs to change. See below.
Y23 the suite's own health table ............. NEW  (§155) — 25 green / 12 red of 38
                                                GATES. Five of the twelve are the 300 s
                                                watchdog (verdict UNKNOWN, incl.
                                                movement.mjs), six are real assertion
                                                failures, and one is coplanar --gate,
                                                whose entrances.geojson 1558 -> 1627
                                                was an unclaimed lane handoff and
                                                is now re-baselined. See below.
```

**The one-line verdict on the Drag at night:** it is genuinely better — no stars
on the brick, and a carriageway that went from 0.78x the frame median to 1.40x —
but **Y5 is what is still between it and good.** The shopfronts are excellent and
the 40 m of wall above them is a barcode, and that is the first thing your eye
goes to.

---

## N5. ~~`coplanar.mjs` cannot see the storey trim~~ — FIXED 2026-08-16 (§134),
## ~~and it found ten real coplanar pairs on the Drag~~ — N5a AND N5b BOTH
## FIXED 2026-08-16 (§135, branch `acer/n7-cornice`). N5c stands as a baseline.

The checker keyed on `h`/`height` and scanned a hardcoded list of eight files,
so it silently skipped **882 extrusion rings** — 640 in `campus_storeys.geojson`
(not in the list at all), 219 in `westcampus.geojson` and 23 in `drag.geojson`
(all `dbase`/`dh`). It printed "1144 features, no coplanar overlaps" on a file
holding 1363. The tool is rewritten: it scans every `data/*.geojson`, prints
`examined / flat / unreadable` on every file, fails hard on anything it cannot
interpret, and audits its own vocabulary against every `fill-extrusion-height`
and `fill-extrusion-base` expression in `js/*.js`. `--selftest` is eight
assertions that make it fail on purpose. **What it then found is below, and
§135 fixed both of them the same way: the trim moves, not the wall.**

### N5a. ~~Ten cornices on the Drag sit flush with the wall band they cap~~ — FIXED

`data/drag.geojson`, every `part:"cornice"` in the file — ten of them, one per
building. The cornice's `dh` lands **2 to 4 mm** under the top of the `upper`
wall band it rings, and the ring's footprint is **100 % inside** the wall's:

| wall | wall top | cornice | cornice `dh` | gap | shared |
|---|---|---|---|---|---|
| #26 | 15.500 | #30 | 15.498 | 2 mm | 1878 m² |
| #34 | 12.950 | #37 | 12.946 | 4 mm | 1446 m² |
| #47 | 8.650 | #49 | 8.650 | 0 mm | 661 m² |
| … | | | | | ~6,300 m² total |

2 mm is inside the depth-buffer quantum at any flying distance. `node
scripts/verify/coplanar.mjs data/drag.geojson` lists all ten.
**Owner: whoever owns `scripts/bake_drag.py`** — the fix is a lift in the bake,
not in the data, and `docs/` should say which way (cornice proud ABOVE the band
top, or band top pulled down to the cornice base). **Do not fix it by widening
`--eps`.**


**FIXED 2026-08-16, §135.** `scripts/bake_drag.py` gained `CORNICE_LIFT = 0.03`
and the cornice row now emits `corn[1] + CORNICE_LIFT`. **The trim moved, not
the wall** — a cornice caps a wall, so the stone sits ON the wall head, and the
size and the precedent are `scripts/bake_depth.py`'s `STEP_LIFT` ("two coplanar
top faces z-fight; 30 mm settles it"). Re-baked: **`drag.geojson` goes 10
coplanar pairs -> 0**, 124 features either side, geometry byte-identical,
byte size identical, and the only changed property in the whole file is `dh` on
those ten rings, each exactly +0.030. `storey_details()`'s docstring used to
claim outward offset made coplanarity impossible; it now says which face that
argument actually covers and which one it never did.

### N5b. ~~Fifty-five campus caps and cornices sit flush with their host~~ — FIXED

`data/campus_storeys.geojson`: all **40 `cap` + 15 `cornice`** rings have `dh`
**exactly equal** (0.0000 m) to their host's `final_height` in
`data/snapshots/2026-08-16/buildings.detailed.geojson`. The other 585 rings
(`course`, `base`) are clear by 0.2 m or more.

**`coplanar.mjs` cannot judge this and says so** — the host is a basemap
building replaced by `js/app.js`, so the two surfaces live in different
documents and the tool only ever pairs within one. This was measured by hand
against the snapshot the bake itself reads. It may well be invisible: the roof
**cap** layer runs from `final_height` upward and may cover the tie, and a
proud ring only overlaps the body on its inner edge. **That is a rendering
question, so the instrument is `zfight.mjs` at a campus roofline, not more
arithmetic.** `scripts/bake_campus_storeys.py` line 20 claims "Nothing
coplanar, nothing for the depth buffer to argue"; against its own host heights
that claim is not true, and somebody should either make it true or amend it.


**FIXED 2026-08-16, §135, and it is now a machine check.**
`scripts/bake_campus_storeys.py` gained `HOST_LIFT = 0.03` — `split_ends()`
ends the top piece at `y1 + HOST_LIFT`, and only the top moves, so the storey
span, the fitted pitch and every floor line are untouched. 40 `cap` + 15
`cornice` rings, each `dh` exactly +0.030; 640 features either side; geometry
byte-identical; nothing else in the file changed.

**The important half is the assertion.** `check_host_clearance()` re-reads each
host's `final_height` from the snapshot the bake already loads, runs BEFORE the
file is written, raises on any ring face within `HOST_EPS = 0.01` of the host's
ground or head, and prints `rings_checked / coplanar_with_host / worst_gap_m /
against` on every run — `640 / 0 / 0.03 / final_height in snapshots/2026-08-16`.
**Proved by making it fail**: with `HOST_LIFT` forced to 0 it raises and names
**55** faces, which is the hand count of §134 exactly. So the cross-document
tie `coplanar.mjs` structurally cannot see is now checked by the only thing
that can see it — the bake that reads both documents — and it re-runs when the
snapshot rolls. The header's "Nothing coplanar, nothing for the depth buffer to
argue about" is gone, replaced by what is true: outward offset clears the SIDE
faces and says nothing about the horizontal ones.

**Still not established: nobody has looked at it.** This pass was arithmetic and
bakes, no browser. `zfight.mjs` at a Drag cornice and at a campus roofline is
the confirmation nobody has run — see N5d.

### N5c. Numbers nobody had ever seen, now baselined

`scripts/verify/coplanar-baseline.json` records the per-file counts at
eps=0.01/frac=0.30 so `--gate` goes red only on a NEW pair. **`drag.geojson` was lowered 10 -> 0
in §135**; the gate is green and the total is 2,332. Previously
unmeasured files: `stadium` 313, `outer_ring` 179, `trees` 99, `art` 92,
`drag` 10 -> **0 after §135**, `capitol_parts` 2, and one each in `capitol_dome`, `ground`,
`heroes`. The recorded baselines held: **roofs 85 and places 1 are unchanged.**
`entrances` reads **1558**, not the recorded 1729 — the old number was computed
on `h` as if it were an absolute top when `js/entrances.js` paints
`['+',['get','base'],['get','h']]`, so 1729 was a count of coincident
*thicknesses*. Nobody has looked at whether any of these are visible.

### ~~N5d. Nobody has ever SEEN any of these 2,332 pairs, fixed or not~~ — LOOKED AT 2026-08-22 (`acer/f-coplanar`, `docs/coplanar-audit.md`)

**Somebody has now looked: none of the baselined pairs is a visible defect a
visitor can meet today.** The top 15 by shared area were photographed in the
RUNNING app with on-screen proof per frame (qRF members + hide-the-source
pixel change; `shots/f/coplanar/`). The two real doubled-geometry families
(DKR's second full-height wall, the Y24 doorway) are covered or buried on the
current build — deleting all 35 of the doorway's features changed 0.00% of
pixels at nine poses. The biggest-area families (outer plaza pads, tree
canopies) fight over identically-coloured faces. The instrument's value is as
a REGRESSION gate: chase a NEW pair against the baseline, not the stock.

**Bonus, same branch: the "Set maximum size exceeded" crash is fixed by
construction** — one bucket per item, pairs visited exactly once, no Set to
overflow. Reproduced on the old code (`data/trees.geojson --eps 0.05` dies at
the exact reported line), old vs new `--dump-pairs` byte-identical across the
full sweep, selftests 14/14 (new selftest 9 pins the pairing walk), `--gate`
still red on exactly the Y24 entrances regression. Judge re-ran all of it
independently on the merged tree. Still unrun: a `zfight.mjs` motion sweep at
those 15 poses, and night frames (emissive leak through the buried doorway
seam is the one theoretical residual).

---

## Y19. Y5 fixed the HORIZONTAL barcode. The VERTICAL one is still there, and it
## is a `js/facades.js` tile problem that nobody owns.

Three passes have now put horizontal structure back into the walls as
**geometry in metres** — the Drag (#167), campus (#178), West Campus (#179) —
and a gate judged each of them against the live site and each one won
(§121, §131). That closes Y5 as written.

What none of them could touch is the **other axis**. The West Campus builder
measured it on the base band under Dobie Twenty21 and wrote the number down:
**48.56 vertical edges per 100 px against 1.12 horizontal**, i.e. at eye level
that wall is a *vertical* barcode and always was. `facades-at-two-metres.md` §2
has the mechanism and the table: `drawWallMaterial`'s `WALL.STREAKS` and the
`WALL.PIER` pilaster pair are drawn **full tile height**, and the tile repeats
vertically, so family `mh` puts **17 full-height verticals in 2.06 m of wall —
one every 0.121 m** at walking height. It is the same screen-locked-repeat
defect, rotated 90 degrees.

**Why no lane has fixed it.** It lives in the shared facade atlas, which paints
downtown, the outer ring and the Capitol as well as campus, so it cannot be
changed for one district — PR #167's day/night tile swap worked only because
`js/drag.js` owns its own tile. Whoever takes it must either fade the verticals
out below a metres-per-repeat threshold (the honest analogue of what the storey
bands did), or give the districts that matter their own tile the way the Drag
has. **Do not fix it by making the pier lighter**; that is the "it looks
plausible" trap the reference playbook names.

Cheaper and also open, from the same pass: `WC_BASE_LINES` is a named constant,
default `False`, one line to flip — the West Campus base band was deliberately
left alone because the entrances and places passes already model 24 lobbies,
canopies, sign bands and shopfront reveals there in metres.

### THE VERTICAL AXIS WAS TRIED AS GEOMETRY AND IT WAS REFUSED (2026-08-16, §149 built it, §150 gated it, PR #189)

**Do not build it again.** The obvious cheap idea — Y5 fixed the horizontal
barcode with storey bands as geometry in metres, so rotate the recipe ninety
degrees and give the walls their structural **bays** (piers at 6–8 m) instead of
paying for real windows — was built on `acer/n12-vertical` and **judged blind
against live. It lost.** PR #189 is kept OPEN as the record with the losing
frames; it must not be merged.

**Why it cannot work, and this is structural rather than a tuning problem.** The
barcode is a **0.12 m** rhythm; a bay is a **6–8 m** rhythm. They do not
interact. Y5 got away with the horizontal case only because `SOFTEN` had already
smeared the tile's 1-texel horizontals into nothing, so a storey band had an
empty field to land on. **`WALL.STREAKS` and `WALL.PIER` are drawn full tile
height and are not smeared, so on this axis there is no empty field.** The piers
sit on top of the stripe and the stripe carries on between them. **Geometry can
add; it cannot subtract.**

**What the blind gate found** (six poses, salted, A/A floor first on both arms,
minimum of four interleaved counterbalanced reps, camera identical to six
decimals, pavement band 0 px, AE gain 1; the candidate arm was correctly
identified at all four poses where a difference was visible, so the test had
power):

| pose | floor LIVE / CAND | signal | verdict |
|---|---:|---:|---|
| South Mall, eye, day | 0 / 0 | 2,795 | not better |
| South Mall, eye, night | 10 / 10 | 957 | wash at best |
| Guadalupe, eye, day | 0 / 0 | 2,440 | **the only improvement** |
| Guadalupe, eye, night | 13 / 0 | 1,124 | indistinguishable |
| **Battle Hall, eye, day** | 5 / 0 | **9,930** | **WORSE** |
| cruise z16.2, day | 33,836 / 0 | 1,528 | under its own floor, no verdict |

**Battle Hall was the candidate's own claimed win and it is the clearest loss**
— the piers cut era-A limestone into an even grid of identical cells, the named
graph-paper failure, with the 0.12 m stripe still running inside every cell. The
single pose it improves is a Drag streetwall that `js/drag.js` draws from its own
tile and that **never carried the barcode**. `shots/vert/final/FINAL-01-VERDICT-battle-hall-day.png`
is the whole argument; `FINAL-06-what-changed.png` is every pixel it moves.

**The bar was to beat the banded wall, not the old barcode.** The storey walls
already won their own blind test (§121, §131). Extra geometry that ties buys
nothing and cost +542 KB — campus more than doubles, 450 KB → 993 KB.

**So Y19 stays open and still points at the tile, not at geometry.** Nothing
that can be baked will move a 0.12 m rhythm; the two routes above are unchanged
and both are `js/facades.js`. **Real windows — option (c) in
`docs/camera/facade-choice.md` — remains the honest answer** to "make this wall
read as a building", at the price already written there: ~190,000 openings,
~190 MB, and a loading strategy the app does not have. Bands-now-windows-later
was the right call and this pass does not change it.

**Performance did NOT veto this and was never going to** — worth saying so the
next lane does not re-litigate it. Two counterbalanced cruise reps put best
frame at **17.4–17.5 ms live against 17.6–17.9 ms cand**, warm median identical
at 35.2 ms, and the candidate **cannot reach the facade atlas at all**
(`js/facades.js` byte-identical to `main`, zero atlas tiles). It is not slow, it
is just worse.

**But §143's published atlas share is now OPEN, and this is the useful
by-product.** The share fell **3.67 → 0.43 → 0.14 → 0.02 %** in the order the
sweeps ran, *regardless of arm* — the first sweep after a pose change pays the
tile arrival and later ones do not. §149 read 7–22 %, §150 read 0.02–3.67 %,
§143 read 1.9–3.0 %: **the same quantity at different cache temperatures, so
none of them is a property of the code.** That explanation fits four readings in
run order and is **not itself tested** — nobody has deliberately varied cache
state and re-measured. Whoever re-takes the atlas figure must pin the cache
state or the number means nothing. The absolute frame numbers here (17.4 ms best
against §143's 15.2) are a machine carrying 27–36 Chrome processes, not a
regression.

---

> ## THE GRAPH WAS ROUTING INTO THE WALL ON NINE BUILDINGS, and eid 292 is not
> ## dark — the camera was on the wrong side of it — 2026-08-16, `acer/o5-regraph`
> ## (full write-up: `docs/walk/regraph.md`; pictures: `shots/regraph/`)
>
> **`data/walk_graph.json` IS RE-BAKED.** NB8's handover was picked up. It said
> the graph was stale by up to 9.61 m on eleven buildings; measured, that
> undersells it — **nine of the eleven stale arrival points sat INSIDE their own
> building's drawn footprint**, not beside the door. GSB 9.56 m, eid 281 8.12,
> MEZ 7.37, eid 276 7.31, BHD 6.48, SEZ 5.96 and 5.28, EDB 4.46, eid 194 4.10
> were all inside; only eid 391 (3.27 m) and Jester West (2.01 m) were in open
> air. A student asking for Mezes this morning was sent into the wall.
>
> * **All eleven now arrive at the door that is drawn: `->drawn` 0.00 m on every
>   one, zero wall crossings on every arrival leg.** Routed door-to-door from the
>   nearest of five real origins. Four of the eleven have no register code and
>   were routed to the door directly rather than pretending a code route exists.
> * **Frozen 19-pair regression PASS, 0 bad, walls 0 on all nineteen.** Two rows
>   moved and **neither is this re-bake**: `GRE>MNC` +1.6 % and `JES>MCA` −0.5 %
>   are the NB2 Moncrief/Moody relocations landing in a baseline frozen
>   2026-08-15, and `do_regress()` re-bakes in memory so it read those same two
>   numbers on `main` before this branch existed. **Not re-frozen — somebody
>   should decide which number is the truth.**
> * **19 of 19 bake gates green. Routable is 135 of 198**, printed by gate H, not
>   assumed. 656 doors, 158 codes, both unchanged.
> * **Arrival legs hold, two ways**: every door→anchor link in the graph (1,648
>   of them) crosses 0 buildings, and the-78's route-driven shape — 158 origins
>   into the 11 moved buildings, 1,738 completed routes — also crosses 0.
> * The whole diff is the eleven re-anchoring: +3 nodes, +3 edges, +3 anchor
>   splits, +117 bytes.
>
> **NB9 — eid 292 ON DKR IS NOT DARK, AND THIS IS THE SIXTH CAMERA ZERO THIS
> WEEK.** `relocated.md` Rank 2 recorded it dark from both bearings at 15 m and
> 22 m and blamed the stadium's authored wall. On the layer-toggle A/B it
> is nonzero from **both opposing bearings at walking height** against a per-pose
> noise floor of 0 — **1,341 pixels over 24 from the WSW at 18 m and 139 from the
> ENE at 18 m** — and the on/off pair shows the stoop and doorway appearing. (At
> 12 m both sides report `eyeAlt 67`: there is nowhere to stand that close.)
> **The aim was wrong, not the door.** The instrument shot along the BUILDING's
> outward normal — DKR's north wall faces about 337° — and the DOOR's own leaf
> normal is about 256°: it faces WSW, *along* the building into the service
> canyon, not out of it. 81° apart, so both "opposing" bearings were on the far
> side of the wall. **No fix was needed and none was made; `data/entrances.geojson`
> is byte-identical to `main`.**
>
> **NB10 — THE BURIED PROBE SWEEPS SIDEWAYS AND NEVER FORWARD, and it costs two
> doors.** `clear_buried()` sweeps `BURIED_SPAN_M` along the wall (the Red Zone
> taught it that) but samples ONE depth, `BURIED_TEST_OUT = 0.25 m`. It asks "is
> the leaf inside a mass", never "is anything standing in front of the leaf".
> Measured by adding a forward sweep at (0.25, 0.75, 1.5, 2.5) m: the arm with
> only `(0.25,)` reproduces `main`'s entrances file **byte-identical** (sha
> `64844e42f9e03da4…`), and the four-depth arm moves **exactly two doors** —
> **eid 90 Red McCombs Red Zone 5.09 m** and **eid 54 Hal C. Weaver Power Plant
> Expansion 3.55 m** — with buried found 30 → 32 and dropped 3 → 3 unchanged.
> **The change was REVERTED, deliberately.** Two moved doors need photographing
> from both bearings before they ship, that is a pass of its own, and eid 292 is
> not one of them so it bought nothing tonight. The blast radius is measured and
> tiny; whoever takes NB10 should re-apply the sweep and photograph 90 and 54.
>
> **FOR EVERY LANE: `scripts/verify/node_modules` IN THE MAIN CHECKOUT IS BROKEN
> AGAIN.** `playwright-core` is missing `index.mjs` and `index.js`, so every
> playwright-based script there dies with `ERR_MODULE_NOT_FOUND` before it opens
> a browser. Confirmed by importing it. **Not repaired from here** — a sibling
> may have been mid-run. Recovery is the documented one: `cd scripts/verify &&
> npm ci` (and `package-lock.json` is untracked, so a fresh worktree needs it
> copied in first).

---

> ## THE 25 RELOCATED DOORS WERE LOOKED AT — MAI never moved, three doors had
> ## been made invisible, and NB8 fixes them — 2026-08-16, `acer/nb-relocated`
> ## (full write-up: `docs/entrances/relocated.md`; pictures: `shots/relocated/`)
>
> **THE MAIN BUILDING'S SOUTH PORTAL DID NOT MOVE.** All seven MAI groups are
> byte-identical to the file that shipped before the buried rule changed, and the
> `moved MAI 1 m` line in the bake log appears with the new rule OFF as well as
> ON — it is the old GDC/MAI pair, not one of the 25. Checked against
> `celebrated.md` §5.1 point by point: 0.2 m from the measured OSM node, due
> south, the recessed centre bay is modelled, 4 leaves, transom, limestone
> surround, inscription band baked. Day and night match the committed frames.
>
> * **NB8, OPENED AND CLOSED IN THE SAME PASS. Three of the 25 relocations took a
>   VISIBLE door and made it invisible** — Engineering Discovery Building (5,432
>   changed px → 0), Brackenridge Hall (10,376 → 0) and one West Campus main door
>   (15,351 → 0). Measured by shooting the old file at its own old poses, both
>   bearings. `clear_buried()` was testing "4 m of clear space in front of the
>   door" against a union that omits the door's own building, so **solid host
>   building read as free space** and the march parked doors facing into their own
>   walls. Fixed: the front clearance now sees the host.
>   `BURIED_OWN_BLOCKS_FRONT = False` reverts it. After the fix those three read
>   4,453 / 31,770 / 15,567 px. 11 groups move, **none worse, eight better**, zero
>   identity drift, all bake gates unchanged.
> * **21 of the 25 were already correct** and every `0` on a single bearing was
>   the camera, exactly as `sweep.md` §3.4 predicted.
> * **`eid 292` (DKR) is dark and stays dark** — 0 px both bearings on `main` AND
>   on the pre-NB2 file. Its blocker is `js/stadium.js`'s authored wall. Not
>   caused by NB2 and not fixed here.
> * **The three dropped doors were walked to** (four bearings + a look-down) and
>   dropping was right: curved concourse walls on the DKR service belt with
>   roadway in front. Each drop line now prints its **coordinate** — it used to
>   read `DROPPED 2 on 568a1f55` for two doors **215 m apart**.
> * **HERO GATE GREEN.** `MAINr1 = MAINr2 = MAINr3`, one SHA-256 each. The fix vs
>   `main`: H1/H4/H5 identical bytes, H2/H6 at floor, H3 **47 px** in the far
>   bottom-left corner. `main` is recordable.
>
> **FOR THE SNAPSHOT LANE: `data/walk_graph.json` needs re-baking.** Eleven doors
> moved 2.04–9.61 m and this lane did not touch the graph. Largest: GSB 9.61 m,
> eid 281 8.09, MEZ 7.46, eid 276 7.35, BHD 6.62.
>
> **FOR THE SUITE-REPAIR LANE:** `coplanar.mjs` on this branch reads **1655**
> against the 1627 you re-baselined tonight. **All 28 of the difference are
> inside the 11 doors that moved** — delete those eids from both files and each
> gives 988 — and they are step treads and cheek walls sharing a top plane in one
> flight. Judged by looking: `shots/relocated/fix/zf-bhd.jpg`, no shimmer. The
> baseline is your file, so the number is written here rather than re-recorded.
>
> **FOR WHOEVER RE-RUNS THE NUMERIC AUDIT:** `sweep.md` §2 test 3 ("no group more
> than 6 m from its own footprint") now reads 4, and all four hosts are ids an
> authored pass CLAIMS — `austin-buildings` never draws those rings. Exclude the
> 73 claimed ids or the audit will report four defects that are not there.

---

> ## NB2 AND THE STALE GRAPH ARE CLOSED — 2026-08-16, branch `acer/nb2-buried`
> ## (full write-up: `docs/entrances/buried.md`; pictures: `shots/nb2/`)
>
> **THE MOODY CENTER HAS A VISIBLE DOOR.** Its main entrance went from **0
> changed pixels to 33,768** at 1.70 m of eye height on the same instrument.
>
> * **NB2 was a rule fault, and the rule is fixed rather than the six doors.**
>   `load_masses()` read nine AUTHORED files and never
>   `data/snapshots/<date>/buildings.detailed.geojson` — the thing
>   `austin-buildings` actually extrudes. Moody's five doors sit inside
>   `2b0f20a0`, an unnamed **21.3 m** Overture ring over the same arena that **no
>   pass claims**, so the buildings layer draws it in full over a 6.0 m door.
>   The audit now reads the drawn footprints too, minus every id an authored
>   pass claims. Buried doors found **5 → 30**, relocated **2 → 27**, dropped
>   **3 → 3**. Still 656 groups on 295 buildings, and **every eid keeps its
>   ref, name, era, src and role**; 25 groups moved 0.97–14.42 m onto a wall
>   that is drawn. `BURIED_DRAWN_FOOTPRINTS = False` reverts it in one line.
> * **The X4 self-block was the obvious suspect and it is innocent.** Narrowing
>   it to the march only was measured over all 656 doors before anything was
>   written: it catches 2 doors, neither of them Moody's.
> * **EER 381 WAS NEVER BROKEN.** Re-shot from the bake's own outward normal it
>   contributes **7,149 px** — a glazed door with a handrail. The sweep's "solid
>   orange field" is bearing B, where the eye lands inside EER's own authored
>   mass. Fifth apparent defect this month that was the camera. **NB2 is five
>   doors, not six.**
> * **THE STALE GRAPH IS RE-BAKED.** Measured exactly: `main` shipped the doors
>   of `9c94e14` with a graph baked against `c35f3f3`, so **5 groups on 4
>   buildings** were wrong by ANB 0.65 m, JHH 0.63 m, JHH 0.46 m, LFH 0.33 m,
>   GEB 0.10 m. Re-baked; **19 of 19 frozen pairs PASS**, 0 walls; the bake's
>   own 19 gates green; 135/198 routable unchanged. Two pairs moved and both are
>   the fix showing up: `GRE>MNC` +1.6 % (MNAC's door moved 1.56 m) and
>   `JES>MCA` −0.5 % (Moody's main door moved 12.06 m and now points at a door
>   you can see). All four buildings spot-checked from JES: 0 walls crossed.
> * **NB3 IS ANSWERED — the baseline is STALE, not a regression.** Numbers below.
> * **NB1 and NB4 are LEFT ALONE ON PURPOSE** and restated below for Simeon to
>   overrule in one line.
>
> **Opened by this pass: NB5** — the bake reads the `2026-08-04` snapshot while
> the app draws `manifest.latest` = `2026-08-16`. Identical for `2b0f20a0`, so it
> does not affect NB2, but the buried rule now depends on a footprint file that
> is not guaranteed to be the one on screen.

## NB. THE OLD DOORS WERE LOOKED AT — three things came back, none of them a blocker
## (2026-08-16, branch `acer/n13-olddoors`, merged. Full report: `docs/entrances/sweep.md`)

171 of the 656 shipped door groups were photographed one by one at walking
height, on 87 buildings, chosen by a sampling plan written down before the
results (`sweep.md` §1). With the 33 the n8 pass shot, **196 of 656 have now
been stood in front of — 30%.** All 656 went through a five-test numeric audit
first. Three items came back and all three are recorded here rather than fixed,
because none of them is this branch's and two are not this lane's file.

### NB1. Welch Hall is dated 1930 and wears a mid-century storefront on seven doors

`bake_entrances.py`'s `CELEBRATED` table pins `WEL` to `fam="C"`, which sits
ABOVE the register date test in the cascade, so the measured 1930 loses.
`celebrated.md` §2 demoted Welch out of tier 1 for a real reason — "the
building the public sees from Speedway is dominated by the large later
addition" — but that is an argument about FAME and the `fam` field is an
argument about ERA, and one table entry is carrying both.

**Not changed here, deliberately.** `celebrated.md` was written from
photographs and it wins. All seven doors are photographed
(`shots/olddoors/sheets/sheet-era-02.png`, `-07`, and the same cells in `sheetsB/`) and they are consistent and well
made; they sit on the addition, which is what the demotion note describes.

**What would settle it:** one photograph of Welch Hall's 1930 limestone front
(not the Speedway face). If that front carries a limestone portal, split the
`CELEBRATED` entry's two jobs — keep `tier=3`, drop `fam` and let the register
answer. That is a two-line change and it would move 7 doors from `midcentury`
to `cret`. The same split would want re-checking on PAC (4 groups), HRC (3,
sourced correct) and LBJ (2).

#### NB1 RESTATED FOR SIMEON — 2026-08-16, still NOT changed, deliberately.

**One line from you settles it.** The whole disagreement is that one
`CELEBRATED["WEL"]` entry is doing two different jobs: `tier` (how much this
portal is hand-authored) and `fam` (which era it wears). The demotion note
argues only the first — "the building the public sees from Speedway is dominated
by the large later addition" — and the register says 1930, which is family B.
All seven doors are photographed, consistent and well made, and they sit on the
addition, exactly as the note describes. `celebrated.md` was written from
photographs and by the hard rule it wins, so nothing was touched.

* say **"leave Welch alone"** and nothing happens; or
* say **"let the register decide Welch"** and the entry keeps `tier=3` and drops
  `fam` — two lines, and 7 doors move `midcentury → cret`. PAC (4) and LBJ (2)
  would then want the same look; HRC (3) is sourced correct and stays.

### NB2. Six doors render ZERO pixels because an authored mass stands over them
### — CLOSED 2026-08-16, and it was FIVE, not six. See the box at the top of NB.

**Confirmed from two independent bearings, twelve frames.**

**MCA 574–578, all five.** The only non-stadium centroids inside another
footprint in the whole 656 (`sweep.md` §2 test 5). Ten frames — five doors ×
two bearings, each crop centred on the door's own projected pixel — are
**blank wall**. Eight of the ten had no clean three-quarter angle at all and
fell through to head-on; head-on it is still blank wall.

**EER 381**, the Engineering Education and Research Center's `main`. Both
bearings are a solid orange field: the standing point is *inside* the
building's authored mass, so the door is too. EER never appeared in the buried
list because that test only knows OSM footprints and `js/heroes.js`'s mass is
not one.

Frames: `shots/olddoors/leads/B-MCA-eid577.png`, `B-MCA-eid578.png`,
`B-EER-eid381.png`, and rows 1–5 and 11 of `shots/olddoors/leads/leads.png`.

`bake_entrances.py` already owns this failure mode: `BURIED_MASS_FILES`
includes `moody` and the buried-door audit relocates a swallowed door. The
audit tests the LEAF PLANE against masses whose base is under
`BURIED_BASE_MAX` 2.0 m; Moody's own re-drawn mass and its plaza footprints
appear to be passing that test while still hiding the door.

**All six predate this branch** — byte-identical between `origin/main` and
`acer/n13-olddoors`, which changes only eids 202/203/210/457/585. Whoever picks
it up: run the bake with the buried-door count printed and check whether MCA
and EER appear in it AT ALL. If they do not, the TEST is what is wrong, not the
placement — and the fix is `BURIED_BASE_MAX` / the mass-exterior sampling, not
a per-building nudge.

### NB4. LBJ has the glazed entrance `celebrated.md` §5.10 explicitly forbids

The spec is unusually direct on this one building: *"Model the plaza podium and
the overhang; do not put a shopfront-style glazed entrance on a windowless
travertine wall. That is the specific failure mode here."* `LBJ-eid582` from
the second bearing shows a glazed door pair in a stone frame on the travertine
wall; `LBJ-eid583` shows another at the corner.

In fairness it is not a *shopfront* — it is a modest family-D pair — and
`celebrated.md` records LBJ's door side as `[U]`, so nothing measured says it
is in the wrong place. But it is the shape of thing the spec named, on the one
building where the spec named it, and LBJ is a **tier 1** portal. Frame:
`shots/olddoors/leads/B-LBJ-eid582.png`. Predates this branch.

#### NB4 RESTATED FOR SIMEON — 2026-08-16, still NOT changed, deliberately.

**One line from you settles it.** `celebrated.md` §5.10 names this failure mode
on this building, and `celebrated.md` was written from photographs, so by the
hard rule it wins and the door stays. But the rule cuts the other way too: the
door that is there is a modest family-D pair, not a shopfront, and
`celebrated.md` itself records LBJ's door side as `[U]` — **unknown** — so
nothing measured says the door is in the wrong place either. That is a taste
call about a measured spec, which makes it yours and not this lane's.

* say **"leave LBJ alone"** and nothing happens; or
* say **"no glass on the travertine"** and `CELEBRATED["LBJ"]` gets a solid
  family-B leaf on eids 582/583 — a one-table-entry change, no new geometry.

Look at `shots/olddoors/leads/B-LBJ-eid582.png` first.

### NB3. `coplanar.mjs`'s baseline is 56 pairs stale, and `origin/main` fails its own gate

Measured today, both arms, same machine, same run:

```
scripts/verify/coplanar.mjs --gate     baseline recorded 2026-08-16
  origin/main's data/entrances.geojson      1558 -> 1614   REGRESSED
  acer/n13-olddoors's                       1558 -> 1626   REGRESSED
```

**56 of the 68 are already on `main`.** The 12 that are this branch's are all
inside the five new family-V door groups and all of the kind
`reveal / surround` — measured directly on the two files, 18 → 32 coplanar
pairs within eids 202/203/210/457/585. A family-V surround band frames a
reveal slab and the two share a top height by construction. The walking-height
frames of ANB, JHH, LFH and GEB show no z-fighting on any surround.

`scripts/verify/` is the suite-repair lane's file this round, so the baseline
was NOT re-recorded here. **Somebody with that file should re-record it against
current `main` and say what moved**, because until then the gate cannot tell a
new regression from the stale 56.

#### NB3, ANSWERED — 2026-08-16, `acer/nb2-buried`. FOR THE SUITE-REPAIR LANE.

**The baseline is STALE. It is not a regression. Do re-record it.** The
accounting is exact and was measured by running `coplanar.mjs` on the
entrances file **as it stood at each commit**, not by reasoning:

```
node scripts/verify/coplanar.mjs <that commit's data/entrances.geojson>

  dee79d3  the commit the baseline was RECORDED at   14,242 pieces   1558 pairs
  c35f3f3  n8: fifteen buildings got doors           14,893 pieces   1614   (+56)
  9c94e14  family V                                  15,071 pieces   1626   (+12)
```

`1558` is exactly the baseline, so the recording point is confirmed. **Both
deltas are two intentional data commits that landed AFTER the baseline was
taken** — nothing regressed. The strongest evidence is the rate: the file's
standing rate is 1558/14,242 = **10.9 %** of pieces in a coplanar pair, and the
added doors came in at **8.6 %** (56/651) and **6.7 %** (12/178). The new doors
are *cleaner* than the file's own average.

**Re-record against current `main` and the number to expect is `1626`.**
Measured, not assumed: `acer/nb2-buried` moves 25 door groups without adding or
removing any, and it comes out at **1627** — **one pair** across 25 relocations,
on 15,069 pieces. Re-record after it merges and expect `1627`.

**Not done here on purpose:** `scripts/verify/coplanar-baseline.json` is your
file this round and this lane did not touch it.

**Separately, and it will bite you:**
`C:/Users/simip/Projects/austin-3d-explorer/scripts/verify/node_modules` **is
empty** on the shared checkout. `harness-drift.mjs` still passes (pure node),
but every playwright script there dies with
`Cannot find package 'playwright-core'`. That is QUEUE trap 6's signature — a
`git stash -u` eats it. This lane worked around it with a junction to another
worktree's copy rather than reinstalling into your file.

### ~~NB5. The bake reads one footprint snapshot and the app draws another~~ — CLOSED 2026-08-16, branch `acer/o1-snapshot`

**Closed with the numbers, and the answer was the good one: nothing on screen
was ever wrong.** Full working in `docs/data/snapshot-drift.md` (§7 is what was
done; §1–§6 is the measurement that decided it).

* **The two files NB5 named are byte-identical.** `2026-08-04` and
  `2026-08-16` `buildings.detailed.geojson` have the same md5: 2453 features,
  0 added, 0 removed, 0 geometry changed, 0 properties changed. Every one of
  the 656 door groups, the buried-door rule and the Moody Center finding were
  computed against exactly the bytes the renderer extrudes.
* **Five bakes now resolve the snapshot the way `js/app.js` does** —
  `bake_facades.snapshot_date()`, i.e. `data/manifest.json` → `latest`:
  `bake_entrances`, `bake_walk` (both reads), `bake_drag`, `bake_westcampus`;
  `bake_campus_storeys` already did.
* **All five re-run, twice — old pin then new pin — and every one reproduces
  its shipped output with the features BIT-IDENTICAL.** That includes `drag`
  and `westcampus`, whose input genuinely changed (`2026-07-30` → `2026-08-16`:
  0 geometry moved, only `wn` and `has_parts`, neither of which either bake
  reads). The only delta in any shipped file is two provenance keys.
* **Every output now carries its own provenance**, so this can never again be
  a question somebody has to spend a night answering:
  `"snapshot": "2026-08-16", "snapshot_source": "buildings.detailed.geojson"`.
* **`scripts/snapshot_parity.py`** compares those against the manifest in 1.8 s
  over all 42 data files, with three outcomes — PASS, STALE-BUT-EQUAL
  (advisory), FAIL. Watched failing on a forced `2026-07-30` stamp, on
  `2026-07-10` (correctly: *FOOTPRINTS MOVED*, naming all 7), and on a date
  with no directory. Then restored.
* **Gate:** `harness-drift` PASS, walk bake 19/19 green, coplanar entrances
  1627 before and 1627 after, five poses × two runs per arm with both arms
  waiting on `austin-entrances` — the two `balanced` poses byte-identical
  across builds, the three `cinematic` ones inside their own noise floor.

**The two things it left behind — both one-liners, both now visible to the check:**

#### ~~NB6.~~ CLOSED 2026-08-16 — and it was never a boot-cost item. The refusal was the only reason the Capitol looked lit. (PR on `acer/o3-palette`, HANDOFF §158, `docs/perf/nb6-palette.md`)

**Closed with numbers.** `data/facade_palette.json` now records `2026-08-16`,
the guard at `js/facades.js:818` passes, and every load reports
`facadePaletteSource() === "baked 2026-08-16"`. The app no longer ignores a file
the repo ships.

**The entry below was wrong about the important half.** It said "**Boot cost,
not pixels**" and that the fix was one line. Re-baking the date alone would have
**turned the floodlight off the Texas Capitol at night**: `js/capitol.js:180-182`
mutates the protected tone's `wn` to `CAPITOL.floodWall` *after* the file the
bake reads, so bucket 0 was `#1f1b23` (unlit granite) in the baked file and
`#d38e5e` (floodlit) in the browser's election. One bucket of fourteen, one
channel, invisible by day, and the whole point of the building after dark.
`js/facades.js` now re-applies every protected tone from the live spec on the
baked path, and `scripts/bake_facades.py` transcribes the override too.

**Verified on the merged tree** (worktree, port 8502, `harness-drift` PASS
first): all 30 palette buckets both arms hold are identical, bucket 0's `wn` is
`#d38e5e` in both; three of six poses byte-identical across arms, `capitol-night`
across-arm 883 px **below** its own 944 px noise floor, `city-day` differing by a
max of **3 of 255** against a noise floor of 4.

**The boot cost is real and it is ~1.2 ms** — `elect` MIN 5.10 ms vs `baked` MIN
3.90 ms, 5 loads per arm alternated, 7 reps per load, minimum within and across.
Reproduced the branch's own figure exactly. It is not why this was worth doing.

Original entry, kept because its error is the lesson:

#### NB6 (as filed). `data/facade_palette.json` records `2026-08-03`, so the baked palette is refused at boot

`js/facades.js:818` only accepts the baked palette when its recorded snapshot
equals `manifest.latest`. It does not, so the browser re-elects the palette at
every boot. `scripts/snapshot_parity.py` reports it as STALE-BUT-EQUAL on every
run. The fix is `python scripts/bake_facades.py`, which changes **one line** —
the palette and all 14 buckets come back byte-identical, proved by running it.
Not done here: it is `bake_facades.py`'s output file, another lane's bake, and
re-arming a boot path deserves its own before/after rather than being smuggled
in the night before a recording. **Boot cost, not pixels** — the fallback is
documented-safe at `js/facades.js:787-789`.

#### NB7. Nine more bakes still state a date, and one of them WRITES

Same one-line fix, other lanes' files: `bake_arts`, `bake_moody`, `bake_places`,
`bake_roofs`, `bake_stadium`, `bake_tower` (all `2026-07-30`), `bake_heroes`
(`2026-08-03`), plus `bake_capitol` / `bake_outer` argv defaults.

**`bake_detail.py:33` is the one that matters** and should be done first: its
argv default is `2026-07-10`, the *oldest* snapshot and the only one where
footprints genuinely moved (Jester 10.5 m, 11 buildings added, 1 removed, 7
rings changed) — and unlike every other script on this list, `bake_detail.py`
**writes** `buildings.detailed.geojson`. Typing `python scripts/bake_detail.py`
with no argument today would regenerate the city from a five-week-old
snapshot. That is the only pin in the repo that can do real damage, and only
by accident.

Each of those bakes should also gain the `"snapshot"` stamp, so
`snapshot_parity.py`'s "35 unstamped" count comes down. And whoever owns
`scripts/verify/` should `git mv scripts/snapshot_parity.py` into it — it was
written outside that directory only because a suite-repair lane owned it on the
night it was needed.

<details><summary>The original NB5 entry, for the record</summary>

Opened 2026-08-16 by `acer/nb2-buried`, which is what made it matter.

```
scripts/bake_entrances.py   SNAP = data/snapshots/2026-08-04/buildings.detailed.geojson
js/app.js                   activeDate = manifest.latest = 2026-08-16
```

The bake places doors against the **2026-08-04** footprints; `austin-buildings`
extrudes the **2026-08-16** ones. That was survivable while the buried rule only
looked at authored masses. **It is not obviously survivable now**, because NB2's
fix makes the rule test doors against the drawn footprint file — so the audit is
reasoning about a file that is not guaranteed to be the one on screen.

**It does not affect NB2's finding:** both snapshots carry `2b0f20a0` at the
same 21.3 m, and both have 2,453 features. Checked before the fix was written.

**What to do:** either point `SNAP` at `manifest.latest` and re-bake (and expect
door positions to move wherever the two snapshots disagree — that is a real
delta and wants its own before/after), or pin the app to the snapshot the bake
uses and say why. Do not leave them silently disagreeing.

</details>

### And the thing the sweep did NOT find, which is the useful half

No family is systematically wrong. Every era reads as its period at 1.7 m. No
door floats, none is more than 6 m off its own wall, 655 of 656 face outward,
and the one that does not is 0.16 m into a re-entrant notch. **460 of the 656
have still never been looked at** — they passed the numeric audit and nothing
more, and `sweep.md` §0 says so in those words.


## ~~Y5 IS WAITING ON A TASTE DECISION~~ — DECIDED AND SHIPPED (2026-08-15, §114/§121)

**The decision was delegated and executed per this section's own written
recommendation: storey lines, no windows.** PR #167 built them across the whole
Drag corridor, the gate judged it blind against the live site (day eye-level
WIN, night not worse, cruise 67 px) and merged it. What still stands from the
original entry: **PR #164 stays alive** — the windows candidate is the storey
candidate plus openings, and the queued windows job finishes from it. The
sequencing note about Y4 also stands. Original entry follows for the record.

## Y5, the original entry (2026-08-06, §112)

Both candidate walls exist and are photographed. The question left is the one
`docs/camera/facades-at-two-metres.md` §6 said is Simeon's and not ours: **how
close is the Drag meant to survive?**

Show him these two, in this order:

```
shots/facade/final/CHOOSE-the-drag-at-eye-level.png
shots/facade/final/CHOOSE-from-600m.png
docs/camera/facade-choice.md      <- half a page, plain English, with a recommendation
```

The recommendation on the page is **storey lines, not windows** — most of the win
for a twentieth of the work, and windows stay additive afterwards because the
windows candidate IS the storey-lines candidate plus openings.

**The code for both candidates lives on branch `acer/facade-choice` (PR #164),
which is a DECISION BRANCH and must not be merged as it stands.** It is three
files — `js/drag.js`, `scripts/bake_drag.py`, `data/drag.geojson` — scoped to one
block and inert without `?cand=`. Leave it alive: whichever wall he picks gets
finished from it rather than rebuilt.

**Sequencing that still stands:** Y4 (raise `ZOOM_MAX`) pushes `floor(zoom)` to
24-25 at walking height. Neither candidate cares — both are geometry and their
heights are in metres — but the shipping *texture* underneath them does, so Y5
should land before Y4 or Y4 must re-run the check.

---

## Not negotiable

1. **Never register a self-hosted GitHub runner.** Public repo.
2. **Never remove the watchdog or reaper in `scripts/verify/chrome.mjs`.**
3. **Never leave a browser or a server running.** `reap.mjs` and kill the server.
4. **Record every pass in `HANDOFF.md`** with the branch name.

# PART Z — WALK TO CLASS. Written 2026-08-15 from the skeptic pass in HANDOFF
# §116. **PR #169 MERGED 2026-08-16 after a second fresh-eyes pass re-ran every
# gate on the merged tree (HANDOFF §122): Z1-Z3 closed below, Z4 stays with the
# graph bake, Z5-Z9 stay open.** The original header said: the routes are
# right; four things the interface says or fails to draw are not.

**The one-line verdict.** The routing is the best-verified thing in this repo —
eighteen pairs driven in a real browser, every distance identical to the bake's
audited table, nothing routed through a building that OSM does not mark
`covered=yes`. What is not ready is the picture and the wording around it.

**~~Z0.~~ CLOSED — `texGroundMaxZoom` 25 → 24 (PR #172, 2026-08-16, HANDOFF
§123). The layer is in the style (219 layers, was 218), zero rejection lines on
load, magenta-masked 154,097 px at the eye pose (was 0), and cruise/default
stayed at the measured floor.** The original entry:

**Z0 — NOT THIS FEATURE, AND THE MOST URGENT LINE ON THIS PAGE.
`ground-base-texture` is rejected by MapLibre on `main` today.**
`js/ground.js:370` sets `texGroundMaxZoom: 25`; the style spec's maximum for
`maxzoom` is 24. So `addLayer` fails validation and the city-wide ground grain
layer — a `background` layer carrying `TEX_IMG.paving` — is never added. The
console says so on every single load:

```
MAP ERROR: layers.ground-base-texture.maxzoom: 25 is greater than the maximum value 24
MAP ERROR: Cannot style non-existing layer "ground-base-texture".   (x3)
```

`js/ground.js` is byte-identical between this branch and `origin/main`, so this
is on `main` now, and it is almost certainly the leftover of the Y4 half-fix
that raised `texGroundMaxZoom` from 22 to 25. **QUEUE Y8 says "the ground plane
is now 40-55 % of every frame and it is one flat colour" — this is at least part
of why.** It is one character (`25` → `24`) and it is not this lane's file.

---

**~~Z1.~~ CLOSED — the ghost is in the style, the stops are computed from
named constants, and its own pixels are photographed crossing a building
(2026-08-16, HANDOFF §122, merged in PR #169).** `ghostWidthExpr()` does the
clamp arithmetic in JavaScript and hands MapLibre the bare top-level
interpolate; driven on the merged tree it reads back exactly 15:1.65 /
21:27.30, the layer sits in the style, and the console is free of wayfind MAP
ERRORs on every load. The photograph nobody had: `shots/walk/gate2/
_z1-ghost-pixels-magenta.png` — the ghost layer toggled off at a fixed pose,
the 4,345 px that vanished painted magenta: dashes ON the dark building mass
along the BTL>PMA line, solid ribbon on the open walkway beside it. The
original entry: §114 recorded
"reports index -1 ... I ran out of time to find out why". The browser says it
outright, once per load:

```
MAP ERROR: layers.wayfind-ghost.paint.line-width:
           "zoom" expression may only be used as input to a top-level
           "step" or "interpolate" expression.
```

`js/wayfind.js:917` wraps `groundWidthExpr()` — which IS a zoom `interpolate` —
inside `['max', 1.5, ['*', 0.55, ...]]`. MapLibre rejects the layer at
validation, fires an error event rather than throwing, and skips it. So the
"solid on open ground, dashed through the wall" half of the occlusion design,
which the file's own header calls "the whole occlusion design", is absent: a
route that runs behind a building simply disappears.

**The fix is to do the arithmetic in JavaScript and leave a bare top-level
interpolate.** Measured at lat 30.2862, `routeWidthM` 1.6, `routeMinPx` 3,
`routeMaxPx` 90, ghost multiplier 0.55, floor 1.5:

```js
'line-width': ['interpolate', ['exponential', 2], ['zoom'], 15, 1.65, 21, 27.30]
```

Do not hardcode those two numbers — compute them from the constants, the same
way `groundWidthExpr` already does, and return the finished interpolate.
**Then photograph a route that passes behind a building**, because nobody ever
has.

**~~Z2.~~ CLOSED — From defaults to the routable building nearest the camera,
and the placeholder says exactly that (2026-08-16, HANDOFF §122, merged in
PR #169).** Placeholder `Nearest building to the view` (added to the honesty
doc §11 first), field pre-filled on open, and empty From + Enter now picks the
same default and routes — all three driven on the merged tree. The withdrawn
sentence `Where I am standing` renders nowhere. The original entry:
its placeholder was
`Where I am standing`. There is no `navigator.geolocation` anywhere in the file
and no camera-position default; leave From empty, press Enter on a valid To, and
**nothing happens at all** — `run()` returns on `!state.from`. `interface.md` §2
specifies a pre-filled `Here · near Speedway at 24th` taken from the camera, and
that is the flow in Simeon's own brief ("get a route from where you are").
Either build the camera default (it needs no permission and no prompt) or change
the placeholder to something true. Shipping the sentence without the feature is
the one failure `what-we-can-honestly-say.md` §9 names by hand.

**~~Z3 (client half).~~ CLOSED — every register code is findable and a dead
one answers honestly and clears the stale route (2026-08-16, HANDOFF §122,
merged in PR #169).** The register rides along with the graph fetch; `SMC`,
`NUR` and `UTA` each show greyed `not walkable yet`, Enter answers `<code> is
not walkable in this build yet`, and a route drawn immediately before is gone
from every wayfind source (113 strip features → 0, measured). **The graph
half — actually ROUTING those codes — is Z4's bake and stays open.** The
original entry: 85 of the 198 UT register codes returned NOTHING when typed,
including
`NUR`, `SMC`, `HDB`, `HLB`, `HTB`, `UTA`, `ACS`, `ANB`, `BMS`, `BMK`, `WMB` and
`WAT`. `walk_graph.json`'s `code` map holds 113 of 198; 111 are routable and 2
(`BIO`, `TSG`) are shown greyed with "no door mapped", which is the right
behaviour. The other 85 are not in the index at all, so the list is empty and,
as `interface.md` §1 says, **an empty list reads as "you typed it wrong" rather
than "we don't have it".** §114 asked for this as a schema change to
`scripts/bake_walk.py` and it is not done: add the remaining register codes with
an empty door list.

**~~Z4.~~ CLOSED (2026-08-16, HANDOFF 136 — all 24 towers route, verified by a second independent router on the shipped wire file). Original entry:** Six of the twenty-four West Campus towers are not in the graph at all —
**21 Rio, Skyloft Austin, The Quarters Sterling House, The Block, Pointe on Rio,
The Venue on Guadalupe**. All 24 are in `data/westcampus.geojson` with lobby
doors; `walk_graph.json`'s `wc` map has 18. Simeon's brief says "works with
wampus apartments too", and **§113's own audited table advertises a
`21 Rio > WEL` route that the shipped client cannot produce** — typing `21 Rio`
returns nothing. And it is not a hypothetical: **`21 Rio` and `Pointe on Rio` are
both LABELLED ON SCREEN** in the golden-hour hero frame
(`shots/walk/final/90-hero-unchanged-origin-main.png`). A student reads the name
off the city, types it, and gets an empty list. `scripts/bake_walk.py`.

**~~Z5.~~ CLOSED and MEASURED (2026-08-16, HANDOFF 137 + 138 — 0.0 setPaint/s and 0.0 render/s at walking height, tab-hidden and 14 s after drawing; was 7.8-9.7). Original entry:** A drawn route repaints the whole city fifteen times a second, forever.
`startPulse()` runs a `requestAnimationFrame` loop that calls
`setPaintProperty(..., 'line-gradient', ...)` at `pulseFps` 15 for as long as a
route is on screen. Every one of those marks the style dirty and forces a full
repaint of a scene that measures 3.7 fps on a software rasteriser and ~35 fps on
this laptop's GPU. Worse, the layer it animates (`wayfind-thread`) is faded to
zero opacity above `threadGoneZoom` 18.4, so **at walking height it repaints the
city for an effect nobody can see.** Nobody has measured the frame cost. Gate it
on the thread being visible at all, and measure it with `perf.mjs` before and
after (quote the 4x CPU throttle).

**~~Z6.~~ CLOSED (2026-08-16, HANDOFF 137 + 138 — the fit waits for the intro and frames the route at t=43.8 s, pitch 55). Original entry:** Not a defect, a gap: `?clip=1&from=JES&to=WEL&fit=1` is advertised in
§114 as the recordable URL, and every isolation run that produced it also
carried `intro=0`, which that URL does not. See §116 for what the camera
actually does when the intro is left running.

# PART Z, SECOND HALF — what the pictures found once they existed (same pass)

**Z6 is a defect, not a gap.** `?clip=1&from=JES&to=WEL&fit=1`, the URL §114
advertises as *"a recordable shot of a route with no chrome"*, loaded exactly as
written with the intro running: `fitBounds` lands at t=2 s, **the intro takes the
camera back at t=10 s**, and from t=16 s the frame is the intro's end pose
(z16.9, centre `[-97.7394, 30.2836]`, pitch 72, bearing 2), not the route's. The
route is still drawn — and at z16.9, below `threadFadeZoom` 17.2, the altitude
thread is at full opacity **on top of the buildings**, so it reads as a white line
laid across the rooftops and the tree canopies. Either put `intro=0` in the
advertised URL or make `?fit=1` wait for the intro to finish.
Frame: `shots/walk/final/13-the-advertised-recording-url-ends-on-the-intro-pose.png`.

**~~Z7.~~ CLOSED TWICE (2026-08-16, HANDOFF 137 for the width, 138 for the button it still sat under). Original entry:** On a phone the answer column is 197 px wide and can never be wider.
`#wf-pill` is `position:absolute; left:50%; transform:translateX(-50%)`, so its
shrink-to-fit available width is `100% - 50%` = 196.5 px on a 393 px screen and
the `max-width:calc(100vw - 32px)` in the `@media(max-width:640px)` block **never
binds**. Result: the headline wraps to two lines and `Show route` wraps inside
its own button. One line in the media block: `left:16px; right:16px;
transform:none`. Nothing collides with the existing controls — that was measured
box by box and is fine.

**~~Z8.~~ CLOSED (2026-08-16, HANDOFF 137 — sheet y324..634, stick y682..782, elementFromPoint returns the joystick). Original entry:** The open bottom sheet covers the joystick. At 393x852 the sheet takes the
bottom ~230 px and `#joystick-zone` sits at y 682-782, entirely inside it.
`docs/walk/interface.md` §4 says the joystick and the hint are hidden at this
width while searching; nothing in the shipped CSS does that.

**~~Z9.~~ CLOSED (2026-08-16, HANDOFF 137 — seven ranking cases green, the +N more row is out of the scroller). Original entry:** Typing a partial word still puts the wrong Jester first. §114 fixed the
exact code — `JES` returns `JES` — but `jest` returns **JCD Jester East Hall**
ahead of **JES Beauford H. Jester Center**, because the rung sorts routable-first
then shortest display name. Both are on screen so nobody is misrouted; it is
still the wrong first row. And in the same panel, `#wf-list`'s `max-height:196px`
cuts the `+ N more — keep typing` row in half so it collides with the hint line.
`shots/walk/final/09-typing-jest-shows-both-jesters.png`.

---

# PART Z — THE STATE OF IT, 2026-08-16, overnight (HANDOFF §136, §137, §138)

**Z0 CLOSED. Z1 CLOSED. Z2 CLOSED. Z3 CLOSED, both halves. Z4 CLOSED, both
halves. Z5 CLOSED. Z6 CLOSED. Z7 CLOSED. Z8 CLOSED. Z9 CLOSED.** Everything
above this line is kept for the record and every entry in it has been
answered; read this block for what is true now.

**Z3 / Z4 — closed, and the QUEUE was the last thing still saying otherwise.**
All 24 West Campus towers are in the graph and every one routes end to end
(§136 decoded the shipped wire file with a second, independent router: 21 Rio
843 m, Pointe on Rio 1,017 m, Quarters Sterling 925 m, Skyloft 718 m,
The Block 1,436 m, The Venue 1,140 m). Every name the search offers is
routable, and a register code the graph lacks answers `SMC is not walkable in
this build yet` rather than showing an empty list. **120 of 198 register codes
route**, on two independent measurements.

**Z5 — closed, and MEASURED, not read.** A drawn route no longer repaints the
city forever. Headed Chrome, real GPU (RTX 3050 Ti, D3D11), 4 s windows,
three interleaved reps, minimum reported, noise floor first, machine at
25-99 % CPU with three sibling workflows running:

```
condition                         BEFORE (main)      AFTER
                                setPaint/s render/s  setPaint/s render/s
no route (FLOOR)                    0.0      0.0        0.0      0.0
route, cruise, thread visible      11.2     26.7        8.7      8.9
route, WALKING, thread invisible    7.8      9.7        0.0      0.0
route, cruise, TAB HIDDEN           9.0      9.0        0.0      0.7
route, cruise, 14 s later           9.7     12.7        0.0      0.0
```

**Z6 — closed.** `?clip=1&from=JES&to=WEL&fit=1`, loaded exactly as the docs
write it with the intro left running, waits for the opening flight and then
frames the whole route: fit lands at t=43.8 s at `fitPitch` 55, whole bbox in
the viewport, 72 rendered route features, 13 chrome elements gone, OSM credit
still painting. `shots/walk/final2/6-the-recordable-url.png`.

**Z7 — closed TWICE.** The 197 px column became a 361 px full-width bar
(§137), and this pass found it still sitting **under `#fb-button`** on a
phone: `--wf-pill-top` 68 px is the row below ONE button and the phone block
stacks a second at `top:58px`. Measured bar y68..135 against button y58..92;
now 100 px, six real headlines all 361 px and all on one line, zero overlap.

**Z8 — closed.** Sheet y324..634, joystick y682..782, `elementFromPoint` at
the stick's centre returns the joystick and at BOOST's centre returns BOOST.
Touchable, not merely drawn.

**Z9 — closed.** `jest`, `jester`, `jes`, `welch`, `greg`, `burd`, `paint` all
rank the intended building first; exact `JES` is the only row; `jester east`
finds JCD by its displayed name; `+ 28 more` is whole, outside the scroller,
clear of the hint line.

### WHAT IS ACTUALLY LEFT, with numbers

**~~ZA.~~ CLOSED AND MERGED: 120 of 198 IS 135 on `main`, and 14 of the twenty
buildings a freshman actually needs (2026-08-16, HANDOFF §146 + §147 + §148,
branch `acer/n8-doors`, PR #184 — MERGED after all fifteen were photographed
from the pavement; the red hero gate was cleared by re-measurement, see §148).**
The shopping list below was worked, and **no door was drawn by hand**: the
entrance bake's hand-drawn `CAMPUS` rectangle was replaced by a scope test on
UT's own register, which admitted twelve buildings rather than the 125 the wide
rect would have. 27 new doors on 15 buildings, every one `src: derived`, so
every one says *"Entrances are on this side"* and none can say *"the main
entrance"*.

```
                                  before      after
routable UT register codes       120 / 198   135 / 198    (+15)
merged in as "not walkable yet"   78          63
door groups                      629         656   (651 attached, 99.2 %)
bake gates                                   19 of 19 green
--regress                                    19 of 19 PASS, every distance
                                             identical to the tenth of a metre
```

Newly routable: `NUR UTA WMB HDB HTB CDL JHH ANB LCH FDH SAG TRG GUG HCG E26`.
**None lost.** The freshman list (`docs/walk/the-78.md` §5) goes **0 of 20 to
14 of 20**.

**The check that matters for a door pass was driven, not argued.** A new door
creates exactly one part of a route — the *arrival leg*, the unmapped straight
line from the network to the door. From all 143 origins that routed on `main`,
to all 15 new buildings: **2,145 arrival legs, ZERO crossing a building**,
longest 29.2 m, all inside `DOOR_LINK_MAX_M`.

**What is still out of reach, and why — 63 codes.** `ACS` (the Autry C.
Stephens Engineering Discovery Building, **opening this semester**) has no
polygon, no label and no reference anywhere in this repository; the only route
in is digitising a footprint from outside, which is authoring a *building* and
needs its own pass. `HLB` and `SMC` (Dell Med) have real OSM ways in
`capitol_area.json` but **are not in the 2,453-footprint snapshot the app
renders**, so a door for them would stand in an empty field — refused on
purpose. `WAT` has no mapped approach within 22 m and is refused on purpose.
The remaining ~58 are the Facilities sheds, equipment storehouses, graduate
housing, the aquatic plant and the parking garages — buildings no undergraduate
has a class in. **All 63 answer `<code> is not walkable in this build yet`.**

**ZB. Fourteen edges of the base network run through a footprint. TWO OF THEM
HAVE NOW BEEN STOOD IN FRONT OF, and they are different problems (2026-08-16,
HANDOFF §148).**

* **The `-97.7380, 30.2809` cluster is IDENTIFIED and is NOT a defect.** It is
  not "four unnamed footprints" — it is **ten** identical unnamed footprints,
  each 64.5 m2 and exactly 8.0 m tall, ~9.1 m across, in a grid on the
  **Blanton Museum's plaza**. OSM way 1199982735 says so itself:
  `fixme=Northern portion of plaza incl. Moody Patio and Loggia stage need to
  be mapped`. They are the **Snohetta petal canopies** —
  `shots/walk/doors15/ZB-blanton-petal-cluster.png` shows stems flaring into
  circular canopies with the paths running underneath. The footways and the
  `highway=steps` pass beneath them **because you walk under them**. The
  "wall" is an artefact of extruding an open-air canopy as a solid volume.
  **`JES>UTA` and `GRE>UTA` `walls 5` needs no fix.**
* **`PCL>UTA`'s single wall is photographed and is NOT resolved.** Way
  1206168875 is 110.6 m long, **18.7 m of it inside the AT&T Center's 6,516 m2
  footprint**, and
  `shots/walk/doors15/ZB-att-sidewalk-into-footprint.png` shows the sidewalk
  **stopping dead against a solid brick wall** — no arcade visible in this
  scene. The likely real reading is a sidewalk under an overhang the footprint
  includes, but that is **unconfirmed**. Costs 0.8 m to avoid. Still open.

The rest is unchanged and still sized: `origin/main`'s own graph
carries **14 such edges**, found by `build_raw()` from `footways.json` alone
before any door exists. Two named ones:

* **`-97.7351, 30.2874`, beside EER** — one 13.9 m edge, 4.1 m inside an
  unnamed unclassed footprint (the original ZB, from Pointe on Rio > EER).
* **`-97.7380, 30.2809`** — a cluster of **four ~65 m² unnamed footprints**
  with five short edges through them, ways 571500827 and 1199982733-5, **one of
  them `highway=steps`**. This is what makes `JES>UTA` and `GRE>UTA` report
  `walls 5`. Four tiny adjacent structures with footpaths and a staircase drawn
  through them is the shape of a stair head or a gateway you walk between — or
  four buildings a sidewalk was drawn across. Nobody knows.
* and `PCL>UTA`'s single wall is **OSM way 1206168875**, tagged plainly
  `highway=footway, footway=sidewalk` — no `covered`, no `layer`, no `tunnel` —
  across the AT&T Center footprint. Avoiding it costs **0.8 m**.

**The obvious fix was priced and REFUSED.** Dropping all 14 leaves every one of
the 19 frozen pairs unmoved to two decimal places — and costs **`EER` 25.4 %**
of its route to WEL. So at least one of the fourteen is a real passage, and
deleting the set to buy a clean number is buying honesty with a disconnection,
the mirror of the move `graph.md` §3d refused. **The rate, measured both ways,
did not get worse when the new buildings landed:** among `main`'s own routable
codes 20 of 300 sampled pairs cross a footprint (6.7 %); among routes ending at
a newly routable building, 15 of 300 (5.0 %). Reading the OSM ways or standing
there is still the only way to resolve it.

**~~ZC.~~ CLOSED, on the same branch (2026-08-16, HANDOFF §142, PR #184).**
`avoidShown` no longer has `189` typed into it. 189 is the count of
`highway=steps` ways in the 2026-07-30 snapshot — a measurement of a file,
printed by a program that had stopped consulting the file, so the next Overpass
refresh would have moved the graph and left the sentence behind **looking
exactly as plausible as before**. It now reads `swEdges.size`, the same set
`edgeCost` prices at `Infinity` when the toggle is on, so the sentence
describes what the filter did. Counted today: still 189, so the rendered string
is byte-identical. `what-we-can-honestly-say.md` §11 carries the revision.
**In the same pass, `no door mapped` was removed** — it was the one rendered
string in `js/wayfind.js` living neither in `SAY` nor on §11's permitted list,
and gate S had already made it unreachable.

**~~ZC-NEW.~~ CLOSED — THE RED GATE WAS MEASUREMENT ERROR, AND PR #184 IS
MERGED (2026-08-16, HANDOFF §148).** Re-run with the graphics probe cancelled
and **both arms waited to `austin-entrances` loaded**, the H1 spawn pose gives
**0 px over 24, max delta 10** with both arms' own floors at 0. At threshold >2
the whole frame yields **2 changed pixels, in one cluster, sitting on an added
door piece — 0 unexplained.** The rig was **watched failing** at the Nursing
School door, where it reports 19,893 px. The 447 px below did not reproduce and
was never explained; the entrance file is lazy and the candidate's is 4.6 %
larger, so a fixed-timer shot catches the arms mid-load. Everything below this
line is kept as the record of what was believed at the time.

**ZC-NEW (superseded). THE GATES WERE RUN, AND ONE IS RED — PR #184 IS OPEN ON
A TASTE CALL, NOT A DEFECT.** The machine went quiet at 07:40 (13 chrome, 0
node, CPU 11 %) so the browser gates were taken after all, on port 8411.

```
harness-drift.mjs                      PASS   29 scripts = 29 scripts
bake gates                             19 of 19 green
--regress                              19 of 19 PASS, all walls 0
wfgate.mjs  behaviour + honesty DOM    34 pass, 0 fail
n8gate.mjs  this pass's own gates      14 pass, 0 fail
n8off.mjs   feature off + hero poses   inert PASS, H4 at floor, H1 RED
```

**The feature is still inert with no `?walk=1`:** zero wayfind layers, zero
sources, zero `#wf-*` DOM nodes, `WAYFIND.on === false`, zero fetches of
`walk_graph.json` or `ut_buildings.json` — measured on both arms.

**The hero spawn pose is NOT at the noise floor.** Four interleaved launches,
base arm serving `origin/main`'s `wayfind.js` + `walk_graph.json` +
`entrances.geojson`:

```
pose        own cross-launch floor    candidate vs origin/main
H4-city     over24 0                  over24 0, max delta 4   <- at the floor
H1-spawn    over24 0 on BOTH arms     over24 447, max 102, identical in both reps
```

447 px is 0.04 % of the frame and the magenta mask says what it is: **scattered
single doorway pieces on distant West Campus and campus-edge buildings**, a few
pixels each — the entrance half of the branch rendering, exactly as HANDOFF
§141 predicted. Nothing structural, nothing in the wrong place.

**FOR SIMEON, and it is the only thing on this branch that needs him.** The new
doorways are faintly visible from the spawn hero pose. Look at
`shots/walk/n8/1-hero-spawn-the-447-changed-pixels-in-magenta.png` and frames
2-5 (before/after crops on the historic core and the Dell Med block, which
nobody in this project had ever seen up close) and say whether the city should
carry them. **If yes, PR #184 merges as-is and 135 of 198 buildings become
walkable.** Everything else on it is green and the data half is final.

**ZD. Nothing in this feature has been on a real phone.** 393x852 in headless
Chrome is not an iPhone: no real touch, no real DPR behaviour, no Safari.

**~~ZE.~~ PARTLY CLOSED — somebody has now stood in front of 33 doors on 17
buildings (2026-08-16, HANDOFF §148).** Every door added by PR #184 was
photographed at walking height, three-quarter view, and read one by one: all 33
are on a real elevation, at a sane height (leaf 2.13/2.44 m; 4.30 m only on the
four garages, which is the vehicle opening), facing outward, and recognisable
as doors. Frames in `shots/walk/doors15/`.

**What is still open in ZE:** the check is still not photographic. No real
photograph of any facade was obtained and compared — the independent evidence
is street addresses and construction years (`UTA` 1616 Guadalupe with the Clay
Pit at 1601 opposite; `JHH` 1888 Victorian Italianate, matching the register).
**The 550-odd doors that predate PR #184 have still not been looked at**, and
the 76 m worst case (Norman Hackerman) is among them.

**And one taste call fell out of it, for Simeon.** Era comes from the register
year and everything pre-1945 lands on `utility`, so **`ANB` (1859), `JHH`
(1888) and `LCH` (1894) wear plain flush glazed doors on 19th-century masonry.**
Placement is right; the vocabulary is not period. One table to overrule.

**ZF. A taste call for Simeon, not a defect.** At cruise the route is a thread
lying over the rooftops (the ground ribbon is for walking height, and fades in
as you descend). Look at `shots/walk/final2/6-the-recordable-url.png` and say
whether that reads right for the recording.

**ZG. THE FEATURE IS STILL OFF FOR EVERY VISITOR AND THAT IS DELIBERATE.**
`WAYFIND.on` is one constant in `js/wayfind.js`. With no `?walk=1` there are
zero wayfind layers, sources, DOM nodes and globals, zero fetches of
`walk_graph.json` or `ut_buildings.json`, and six hero-class poses are at or
below their own cross-launch noise floor against `origin/main` (H1 byte-
identical). **Flipping it is Simeon's call and should wait for the AWS
recording.**

## S3. The horizon is a hard step, and nothing in the suite watches it — INVESTIGATED AND REFUSED 2026-08-17 (§165, `docs/aws/seam.md`)

The dress rehearsal's number-three finding, "the very wide has a hard seam drawn
across the sky", is **the horizon itself**, not an overlay. Measured against the
live site: the sky above the line is `horizon-color`, the ground below it only
gets `HAZE_TUNE.MAX` (0.58 at golden) of the way to `fogColour()`, and the
remaining 42% of raw tan is the step. **13.5–15 luma across one row, at every
pitch from 60 to 84 and every zoom from 13.9 to 16.5** — the same size in the
home frame as in the wide.

**It was NOT fixed and the refusal is deliberate.** Every knob that moves it
moves 98% of the frame; the one that closes it outright (`MAX` → 1.0) dissolves
downtown into fog (`shots/seam/wide-hazemax-1.0.jpg`). Both constants are named,
documented and calibrated against Simeon's own stated preference. The bar the
night before a shoot was "provably invisible everywhere else" and nothing here
can clear it.

**Three things are left for whoever picks this up:**

1. **Nothing gates this join.** `banding.mjs` samples the sky column from
   `hz - 0.14` to `hz - 0.01` — it deliberately stops 1% of frame height short
   of the horizon, so a future change to the fog could move this line and every
   gate would stay green. A one-row-step assertion at the predicted horizon row
   is cheap; `scripts/verify/seam-where.mjs` already computes it.
2. **The narrow fix was never built.** Ramping the ground quad's alpha toward 1
   only in the last rows before the horizon would close the step without
   touching the near field. It is an argument, not a measurement — nobody has
   rendered it. If it is ever tried, it is a `js/sky.js` shader change and needs
   sky/dusk/silhouette/banding plus the hero set at three hours.
3. **It is worst in daylight** (22.6 luma at the wide) and mildest at night
   (5.3 at the night Tower). Any judgement should be made at `p=0.18`, not at
   the sunset default.

---

## R6. The trees at eye level — DIAGNOSED AND REFUSED 2026-08-17 (§166, `docs/trees-at-eye-level.md`)

The go/no-go's number-two ranked finding was *"eye level is still the weakest
thing — blocky slab trees and the vertical stripe, avoidable by staying above
80 m"*. The stripe half is closed (Y19, refused as geometry). **The tree half is
now closed too, and nothing shipped.**

**What is actually wrong.** "Blocky" is three things and only one matters: at
walking height you are looking at the **flat, unshaded underside** of the canopy.
A crown is a stack of octagonal prisms with `fill-extrusion-base` set, so every
tier has a horizontal bottom face painted one uniform colour with no shading at
all. 74% of campus crowns start above 1.7 m, so a walker is under three quarters
of them. The crown gradient cannot help — it ramps over tier height, which you
read from the side or above, never from below. Secondary: 34% of tiers are more
than 4× wider than thick (wedding-cake read), every canopy is an 8-gon, 40% of
campus crowns have no trunk at all, and a trunk is an unrotated square.

**Where it stops mattering: 80 m.** The octagon corner is 100 px at eye level,
26 px at 12 m, 10 px at 30 m, **3.7 px at 80 m** and 1.5 px at 200 m. Arithmetic
and pictures agree. **80 m is the honest floor — not 30 m**, where the nearest
canopies still show flat tops and countable corners.

**Why nothing was built, and this is the part worth keeping:**

1. **The change is not reachable from a bake.** `js/app.js` reads
   `window.tileSource('trees')` first and only falls back to
   `data/trees.geojson` when the archives are missing. **The archives exist and
   are tracked** (`data/tiles/trees.pmtiles`, 5.8 MB). So editing the geojson or
   `shape_trees.py` changes **nothing on screen** — the bake succeeds, the diff
   looks real, local checks pass, and the served city keeps the old shapes.
   Rebuilding the archive needs `tippecanoe` (no Windows build) via
   `.github/workflows/build-tiles.yml`. **The failure mode is "nothing
   happened", silently, on the morning of a shoot.**
2. **`js/trees.js` does not exist.** The `trees-canopy` / `trees-trunk` layers
   live in `js/app.js` (~1370–1423), wired through `js/tiles.js`.
   `fill-extrusion-vertical-gradient` is already `false` **for a documented
   reason** — with real tiers it darkens the bottom of every tier, five shadows
   up one tree. There is no per-face colour in `fill-extrusion`, so an unshaded
   horizontal plane cannot be shaded at runtime at all.
3. **The gain is zero where he records**, and the blast radius is 59,884
   canopies in every frame from the ground to 900 m — including the 80 m and
   200 m frames that are currently *good*.

**Two things left for whoever picks this up:**

1. **Nothing in the suite asserts a trunk stop distance.** `collision.mjs`'s 8
   assertions are buildings, streets, the tallest tower and the joystick; the
   widely-repeated "you stop 1.3 m from a trunk" was folklore. Measured directly
   tonight: 2,747 trunks in the field, a walk closes 9.2 m and rests **1.01 m**
   from the trunk centre, never inside. `TRUNK_PAD` 0.9 + radius clamp 0.2–1.2
   predicts 1.1–2.1 m, so the behaviour matches the constants. **A real gate is
   cheap and does not exist** — any future tree bake would change trunk geometry
   and nothing would catch it.
2. **The real fix is real windows-grade work, not a constant.** More sides
   (`octagon()` hard-codes `range(8)` in `fetch_city_trees.py`), thicker tiers
   (`TIERS_BY_RADIUS` in `shape_trees.py`), or a genuinely shaded crown. All
   three are a bake **plus** a tile rebuild through CI, and all three would move
   the 80 m and 200 m frames that currently work. Not a night-before job.
