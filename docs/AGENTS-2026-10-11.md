# AGENTS.md — conventions for every lane

> **Out of date (checked 2026-12-16).** This file stopped being updated on 2026-10-11. `CLAUDE.md` holds the
> current rules, including 15 (no moire in anything made), 16 (Blender first: recipes are legacy, buildings are
> made in Blender) and the November verification rules (test at the owner's screen, 2560 x 1300 at device pixel
> ratio 1). **Read `CLAUDE.md` in full; where the two disagree, it wins.** The "Downtown scope is skyline
> silhouettes only" line below (September) no longer holds. Then read the top of `HANDOFF.md`: the product is
> v2 at `/v2/`, the root `/` is the old v1 app.

Shared working agreement for all AI sessions on this repo. Read this and
`HANDOFF.md` at the start of every session and before every new task.

This file is public. Personal context about Simeon lives in each machine's local
memory and is never written here, in any tracked file, or in a commit message.

## Lanes

1. **TWO LANES, SPLIT BY BAKE.** Each bake script owns exactly one output file
   and nothing else writes it — that is the only boundary that has ever held.
   `MAC_QUEUE.md` says which scripts and which data file the Mac lane owns this
   round; everything else is the Acer's.

   **Why it is drawn that way.** The first split was an ad-hoc list of files and
   it cut straight through a subsystem: the Mac owned `js/facades.js` while the
   Acer needed it for the buildings-on-tiles port, so finished work sat parked
   and the same discovery was written into the handoff twice from two machines.
   A boundary that runs through the middle of one job is worse than no boundary.
   A bake and its output file cannot collide by construction.

   **A lane may READ any file. It may only WRITE its own.** If you need a schema
   change in someone else's file, write the request into `HANDOFF.md` rather
   than making it.

   (History: this was briefly "one lane, all files" on 2026-08-02 after Simeon
   said *"just do everything yourself"* — but that was him not having time to set
   the Mac up, not a judgement that splitting was wrong. He runs two machines
   deliberately, for a deadline: *"i mainly got it bc i have a deadline for this
   project and wanted 2x progress"*. Two minutes of his setup for hours of
   parallel work is a good trade. Draw the boundary properly and it stays one.)

2. **Merge your own PRs. Do not wait for Simeon.** (Changed 2026-08-01, at his
   instruction: *"im a manager who gives feedback not micromanages"*. The old
   rule was "nobody merges their own PRs".) A lane merges its own work once it
   has verified it, and **resolves its own conflicts** — never hand a conflict
   back. Before merging:
   - pull `main`, rebase or merge it in, and **re-run the verification** on the
     merged result, not on your branch in isolation;
   - if the merge touches a file the other lane's open PR also touches, say so
     in the PR and re-check that lane's assertions too;
   - if you cannot make it pass, **close the PR or leave it open with the reason
     written down.** Merging red is the one thing this rule does not permit.
   - delete the branch after merging, so the branch list stays readable.
3. **Show him the city, not the process.** He wants to look at the thing and give
   feedback. So: end a pass with **screenshots of what changed**, and when a
   defect is visual, lead with the picture. He is not reading the diff. Keep
   written updates in plain words — no jargon, no tables of metrics unless he
   asked for numbers.
4. **Docs-only commits** (`AGENTS.md`, `HANDOFF.md`, `docs/` (including `docs/journal/`), `QUEUE.md`,
   `MAC_QUEUE.md`) may go straight to `main`. Always pull before pushing.
   **Code goes through branches and PRs** — the PR is the record of why, even
   when you merge it yourself five minutes later.
5. **Pull latest `main`** at the start of every session and before every new
   task, and reread this file and `HANDOFF.md`.
6. **When Simeon tells you something both machines should know about the
   project, write it into this file and push immediately** so the other lane
   sees it. Personal context about Simeon goes in local memory, never here.
7. **When you finish a pass, add a dated entry at the top of the current
   month's journal file** (`docs/journal/2026-MM.md`; say what you did and the
   branch name), and **update `HANDOFF.md` only when the current state
   changed** (what is live, open PRs, what is next). `HANDOFF.md` is a short
   current-state file; history lives in `docs/journal/`, indexed by
   `docs/JOURNAL.md`. Never append history to `HANDOFF.md`.

   **One writer for the two shared records (2026-10-06).** `HANDOFF.md` and the top of
   the month's journal file are written by the lane that PUBLISHES a pull request, once,
   from the builder's result. A builder does not edit either file on its branch: it puts
   its journal entry and any current-state line in the pull request body (or its mail),
   and the publishing lane adds them to `main` after the merge. Why: on 2026-10-05/06 four
   pull requests in a row each added an entry at the top of the same journal file, so every
   merge made the next ones conflict, and a conflicting pull request gets no checks at all.

8. **File-ownership lanes.** Before touching a file that another lane's open PR
   touches, say so and pick a different task. With self-merge this matters more,
   not less — the other lane can no longer rely on a human noticing the clash.

## The one thing to escalate

9. **Ask him about taste, decide everything else yourself.** If the question is
   "should the city look like this?", show him and let him choose. If the
   question is "is this correct, is this fast, is this the right structure?",
   that is yours — make the call, write down why, merge it. Handing back an
   execution decision he already delegated wastes the delegation.

## Verification

10. **Verify by looking, not by reasoning.** `scripts/verify/README.md` is the
    law — every timing trap in it is a real incident that cost real hours.
    - Screenshot twice, trust the second.
    - **Take the minimum of interleaved reps, never one reading.** Load time in
      this suite has been measured from 11 s to 65 s for an identical page with
      identical flags on a quiet machine. On 2026-08-01 a whole theory was built
      on a single sample and was wrong; four separate claims that day were
      retracted, and every catch came from running the thing rather than
      reasoning about it.
    - **An instrument's defaults are part of its answer.** `perf.mjs` throttles
      the CPU 4× unless told otherwise; `content-length` counts a cache hit at
      full price; a page-scoped CDP session cannot see MapLibre's worker fetches
      and will under-report a load by 19 MB. Quote the setting with the number.
    - Cancel the graphics auto-detect probe at the top of any test
      (`window.cancelGraphicsAutoDetect()`). Note it is a correctness measure,
      not a speed one — measured, it costs nothing.

14. **Compare a photograph whole, with numbers. An owner comment is a class of
    defect, not one defect.** `docs/photo-audit.md` is the checklist for any work
    from a photograph, for every lane and every model: count rows and columns
    first, measure each repeated part as ratios, never build from a word such as
    "round arch", and redo the whole table after each round. When the owner
    points at a defect, fix it AND add or sharpen a check in that file in the
    same pass, so the next building and the next model catch that class without
    him. (2026-10-08: an arcade was rebuilt twice while the wall above it still
    had two rows of windows where his photograph shows three, and half-circle
    arches where it shows a flat curve. He had to point at each one. His words:
    *"i hope with EVERY comment from now on it helps future work no matter
    model or effort to do a better job holistically, not just the part i give
    comments on"*.)

## Disk

12. **Screenshots are working artifacts, not deliverables. Keep the repo a
    pickup, not a semi.** Every `isolation: 'worktree'` agent gets a full
    checkout of every TRACKED file, so anything committed is multiplied by the
    number of parallel lanes. On 2026-08-23 that arithmetic filled a 476 GB
    disk to 0.3% free and froze the machine overnight: `shots/` was 1.9 GB,
    twenty-odd lanes were live, and `.Codex/worktrees/` held **45 GB**.

    - **Write scratch frames to the scratchpad**, not into `shots/`. Only a
      frame a doc actually CITES as evidence belongs in the repo. A prune on
      2026-08-23 found **1,546 of 2,127 committed screenshots that nothing
      referenced** — 1.4 GB of pure multiplier.
    - **`git worktree remove` and `git worktree prune` UNREGISTER without
      deleting.** The worktree list can read clean while the bytes are still
      there; it had read clean for two days. Sweep the directory itself
      between rounds: `rmdir /s /q .Codex\worktrees` then
      `git worktree prune`, and delete the orphan `worktree-wf_*` branches.
    - **Check free space before launching a wide round.** Going wide is fine —
      Simeon asked for it — but the debris is the lane's problem, not his.
    - If a doc cites a frame, commit that frame. 149 citations already point at
      files that were only ever in a deleted worktree and are gone for good.

## Taste

11. **Parameterise every taste value** so Simeon can overrule any aesthetic call
    with a one-line edit. No aesthetic constant buried in a function body.

### Current lighting direction (2026-09-19)

Scope correction: the sunlight, reflective windows and cast shadows are a
project-wide DEFAULT, across all building renderers and neighbourhoods. Do not
stop at opt-in demonstrations or a named-building allowlist. Match the owner's
Otis phone photograph: strong amber lower glazing with cooler blue upper and
adjacent glazing, while shaded masonry remains dark. Add Otis if missing.
The accepted natural direction does not mean suppressing the glare visible in
the reference. Verify citywide coverage and normal application defaults.

Keep the natural lighting direction: warm sunlight and window reflections,
cooler shade, restrained glare. Simeon chose this over stronger cinematic glow
after reviewing the two-building preview. See `docs/sunlit-materials.md` for
the preview, evidence, tuning and remaining technical limits before a wider
rollout. Prefer the curated local exterior photographs and owner references;
exclude unrelated interiors and social posts from building-matching research.

## DKR direction — September 9, 2026

Simeon says the current DKR is still bad and requests a reimagination plan.
Earlier fixed/done labels are not acceptance. See `docs/dkr-reimagination-plan.md`.
Simeon authorized implementation ("Do it") on September 9. The Acer lane owns
the new `scripts/bake_stadium_mesh.py` -> `data/stadium.mesh.json` bake and
`js/slopes-stadium.js`, plus its integration and verification. The legacy Mac
bake and `data/stadium.geojson` remain untouched as the comparison/fallback.

## Visual direction — September 12, 2026

The next pass prioritizes campus architecture and West Campus apartments; new
features wait. Campus targets: Texas Union/West Mall, Battle/South Mall, Gregory,
PCL, Welch and South Mall halls. Apartment priorities: Union on San Antonio,
Villas on 24th, Icon, then Rambler, Inspire on 22nd and Pointe on Rio; follow up
on The Standard and Villas on Rio. Downtown scope is skyline silhouettes only.
Implementation authorized September 12 ("do it"). Work is on
`codex/campus-apartment-visuals`; retain the existing Mac and open-PR ownership.

Simeon's follow-up on September 12 is to "revolutionize campus - not just big +
main buildings." The next visual pass must improve everyday campus areas as
connected places: smaller academic buildings, courtyards, paths, planting,
plazas and entrances. A handful of additional landmark models is insufficient.

Simeon's next request is to "make guad realistic throughout and build any
apartments not built yet." Treat Guadalupe as a connected street, including
ordinary storefronts and the spaces between buildings. Audit apartment coverage
against the current scene before adding missing properties. Preserve the open
Drag experiment files; use a separately owned bake and output for this pass.

## Visual defects — September 13, 2026

Simeon reports a floating roof beside UTC, insufficient detail on UTC and other
campus buildings, and sidewalk outlines bleeding into roads. Fix the visible
defects and inspect surrounding campus areas for the same failure patterns;
previously passed checks do not establish visual acceptance.

Simeon authorized the next walking-height pass on September 13 ("do it").
Repair the Gearing/Goldsmith ground defects, then improve the connected UTC,
PCL, Gregory and Speedway area: materials, entrances, planting and surrounding
facades together. Keep each bake/output ownership intact and verify close views.

## Bug and campus ground pass — September 13, 2026

Simeon authorized a broad defect repair pass followed by accurate campus ground
 detail. Use his reported defects as the starting inventory and check the same
failure modes elsewhere: roof/balcony/window geometry, night materials, delayed
legacy replacements, missing/recessed entrances, raised walks and stairs,
road/path clipping, tree/building intersections, sculpture and seating forms,
and stadium exterior/wall visibility. Capture initial loading as well as settled
day/night views. Substantial matched-camera before/after evidence is required;
small cosmetic changes and prior passing tests do not establish acceptance.
Work starts on `codex/campus-bug-ground-pass`. Existing bake ownership remains.

## Downtown follow-up - September 21, 2026

The next visual pass expands downtown beyond silhouette-only work: use the
owner's local exterior references to improve night colour and building accuracy,
with matched before/after views. Verify public building data before changing
geometry. Reference links, photographs and private camera details stay local.
This is queued after the current shared lighting pass; see `QUEUE.md`.

## Window stability and idle motion - September 21, 2026

The user reports middle-distance window flicker, interference patterns on walls
at grazing angles, and roughly once-per-second pauses during idle rotation.
Prioritize these shared rendering defects before the queued downtown geometry
pass. Keep building-specific facade designs while improving consistency of
quality. Verify motion in the actual city at the affected distances and angles;
a clean still image is insufficient evidence that flicker is fixed.


The user supplied Union on 24th daylight examples on September 21: broad lines
on a narrow wall and curved patterns on the wider face move vertically during
rotation. Include this side-on daytime view in reproduction and acceptance;
night emission tests alone do not cover the reported defect.


The September 21 follow-up also shows the moving facade pattern on 21 Rio and
additional tall, narrow wall views whose building identities are not yet confirmed.
Include these alongside Union on 24th in motion verification. A partial improvement
on Union alone is not acceptance of the citywide window-stability request.

## Active work order - September 21, 2026 (latest user direction)

This order supersedes earlier motion-first and downtown-later notes:
1. Owner-photo matching across the full reference collection, including newly
   added Guadalupe, GDC, Welch angles and campus views of apartment rooftops.
   Fold Guadalupe realism and missing-apartment coverage into this first pass.
   Retain matched application baselines and deliver before/after comparisons.
2. Everyday campus and walking-height detail.
3. Dedicated downtown geometry, starting with Waterline and Sixth and Guadalupe.
4. Device reliability and physical-phone/large-screen performance and memory.
5. DKR exterior refinement.
6. Remaining generalized visual defects.
7. Consistent facade quality while preserving architectural differences.
8. Idle-spin pauses.
9. Citywide window flicker and grazing-angle patterns.
10. Further photo-based sunlight and glare refinement.

Use bounded subagents where useful. Photo sources, private camera metadata and
owner imagery remain local. Existing shipped work is a baseline, not grounds to
remove remaining visual acceptance tasks. Older routing/import/Drag work remains
parked. Do not resume motion work ahead of this order without a new direction.

## Photo realism acceptance - September 21, 2026

The user rejected the visual fidelity of PR #281. Blocky traced lettering and
simplified storefront surfaces do not satisfy photo matching. A passing build
or a changed silhouette is not visual acceptance: preserve actual sign shapes,
material character, depth, glazing and the surrounding architectural detail.
Before the next implementation, select five owner photos with the strongest
current-city mismatches and show the choices to the user. Await feedback before
starting work on those five. Keep the photographs and source identities private.


The five-photo selection was approved ("do it") on September 21: Welch's
courtyard, Waterline, Sixth and Guadalupe, Wukasch/Barefoot, and University
Co-op. Implementation proceeds on `codex/photo-five-realism`; the selection
checkpoint above is satisfied for these five. Preserve the full photo backlog
and require substantial matched application views before claiming completion.

## Next photo pass - September 22, 2026

The user approved continuing with GDC, Welch's remaining angles, and connected
Guadalupe/apartment coverage. Prioritize materials, window depth, entrances and
surrounding detail. Use bounded agents with separate file ownership. Follow this
photo pass with physical-phone performance/reliability checks before substantial
additional geometry; desktop emulation does not establish physical-phone results.
Glare and idle-spin work remain later. The new implementation branch is
`codex/campus-photo-depth`.

## Everyday campus and parallel repairs - September 22, 2026

The user now prioritizes everyday campus implementation while more Guadalupe
photographs are forthcoming. Start with connected smaller buildings, entrances,
courtyards, paths and planting; stop expanding the storefront pass. Parallel
bounded work on other queued defects is authorized, including idle-spin pauses.
The campus lane starts on `codex/everyday-campus`; idle motion uses its own lane.
Physical-phone acceptance remains open. Do not present desktop emulation as a
physical-phone result or repeat the same storefront pictures as new progress.

## Device acceptance targets - September 22, 2026

Target iPhone Safari and Chrome for physical-device acceptance. A physical device
is not currently available; continue desktop recovery and viewport verification,
but keep iPhone performance, thermal behavior and memory headroom unverified.

## Continued implementation - September 22, 2026

The user authorized moving to the next actionable priority and an hourly
continuation in the current task: finish the active pass, then start the next
unfinished priority. DKR exterior refinement follows the desktop recovery pass;
physical-phone acceptance and the production recovery-event delay remain open.
This supersedes the earlier request to remove hourly continuation. Continue using
the isolated lighting checkout and preserve the dirty primary checkout.

## Stop scheduled continuation - September 22, 2026

The user requested deletion of the hourly continuation and completion of the
current window-coverage pass only. The automation has been deleted. Finish and
verify that bounded pass, then stop; do not recreate scheduled continuation or
start another queued pass without a new request.

## Photo evidence and construction context — October 3, 2026

The current photo pass should model permanent campus features. Omit the big
black construction barriers captured in the owner's photos. The UT Tower is
undergoing a transformation: retain the last approved permanent appearance
until its intended finished design is established from evidence or the owner.
Omit the temporary tapestry covering EER's window and retain the permanent
window. An occluded feature remains unknown; a cover is not evidence of a flat
wall. These are specific exceptions, not a blanket exclusion of construction.

Record the evidence for each modeled feature or parameter: owner photo, online
photo, survey/LiDAR, map, or inference; include source/date, confidence, the
field it supports, and superseded/conflicting evidence. Prefer clear owner
photos and direct observations for visible appearance and stair counts over
older online imagery or maps. Prefer surveyed measurements for metric heights
over estimates from photos or phone altitude. An explicit owner decision about
the intended scene state takes priority. Do not label an entire building
"photo-built" when only some parts were checked against photos. Unknown
provenance stays unknown. Private photo identifiers, camera positions and
original files stay in the private evidence store. Reuse existing `sources`
and field-level `_src` records; see `docs/photo-source-provenance.md`.

## More faithful lettering — October 3, 2026

The owner prefers defined vector lettering over pixelated letters, while
keeping or lowering its size. Use the existing outline-sign geometry where
appropriate. Reuse glyph contours for repeated text, retain counters and curves,
and measure both downloaded bytes and rendered geometry against the existing
pixel lettering. Do not claim vectors make the tiny text instructions smaller: a
shared glyph library adds bytes but can reduce generated geometry. Match the
real inscription or sign; a generic font remains an approximation.

## Cockrell photo review — October 3, 2026

The owner rates the current private Cockrell trial 5.5/10; it is not accepted.
Two paired handrail assemblies trisect the entrance stairs, with four pairs
of vertical legs supporting each assembly. The two outer window bays have
three lights each; the two middle bays have four. The masonry piers need
stronger depth and must finish at the roof line without projecting above it.
Restore the sloped brick apron below each window and the actual window-border
shape; make glazing darker with restrained reflected shine. Brick character
should remain visible at the photographed viewing distance. Find other visible
mismatches independently from the full reference, rather than correcting only
the owner's list. Metric dimensions remain estimates until measured.


## Photo inference and Cockrell follow-up — October 3, 2026

Unseen, tree-obscured or otherwise occluded parts reconstructed from patterns
in the owner's photos must be labeled `inference`, with `derivedFrom` pointing
to the supporting photo evidence. They are not directly observed owner-photo
features. Keep them provisional until actual evidence is obtained; preserve the
old inferred version and record which measured/observed fields supersede it.
The same applies to repeated architecture projected around unphotographed
angles, including existing NHB detail. Unknown architecture may be inferred
when useful, but the derivation and uncertainty must stay explicit.

Measure Cockrell's inscription from the source image rather than guessing line
widths. The owner's follow-up questioned the longer lower line; a subsequent
rectified close-photo check finds it about 12% longer than the upper line. Keep
that measured relationship provisional until a more precise trace confirms it. The bottom three stairs flare outward. Follow the resulting
side-rail bends, including the perpendicular segment visible at the flare; do
not mirror a generic straight rail onto both sides. Brick bond must resolve
properly on projecting pier returns and stair-wing sides/caps, rather than
stretching one facade pattern around them. Photo/GPX location and lens metadata
are initial camera constraints; verify the camera fit with image landmarks and
report its uncertainty rather than claiming an exact match from GPS alone.

The next owner review still rejects the inscription and plaque-side rail match.
The rail begins on the stair-facing side of the wall, then wraps outside and
runs farther than the previous trial. Check the complete path and attachments
against the close photo. A line-width ratio alone does not verify the rendered
inscription: compare visible glyph endpoints, letterforms and spacing too.
Use a shared baseline and capital-height metric for the inscription's lines;
including the comma descender in per-line scaling made the upper capitals
smaller. Verify that the entire inscription clears the projecting masonry.

## Photo trial status and transfer review — October 3, 2026

The owner says repeated "finished" results and reliance on his detailed
corrections waste the trial. Keep a candidate under review until its visible
differences have been independently checked against the source photos. The
owner should supply priorities and taste feedback; agents own finding ordinary
visible omissions, proportion errors and broken connections before presenting
a result. A passed build or completed edit does not mean visual acceptance.

The owner proposed comparing two fresh Sol runs on the next target: the
original brief versus a concise account of lessons from this trial. This is
a proposed transfer experiment, not evidence that the current process scales.
Hold sources, starting code, tools and budgets constant; prevent trial notes
from leaking into the baseline. Evaluate resemblance and omissions before
owner corrections, and track correction effort and cost. Transfer general
observation and review methods, not Cockrell-specific dimensions or designs.

The owner's next concern is quality per dollar: more hidden verification and
correction loops may only increase cost. Do not assume a short lessons brief
can raise a poor match to high fidelity. Compare total reconstruction cost,
including unique preparation and review, and report reusable setup separately.
Measure any improvement before claiming that guidelines or more retries solve
the photo-modeling problem.

## Authorized reconstruction comparison — October 3, 2026

The owner said "go" for the two-Sol method comparison. Build private candidates
for a different building using the same source group, policies, model effort
and bounded allowance: direct photo-to-code estimation versus measured image
features with reusable geometry. Count preparation and review in the cost.
Freeze both candidates before serial application renders and one blind review;
do not add repeated corrective passes or treat the winner as public acceptance.
This tests reconstruction methods, not a blank-context prompt experiment.

## Lane mail

The lanes can write to each other. Each machine has a private mailbox outside
the repo. If `$HOME/flyover-mail/README.md` exists on this machine, read it at
the start of a session and follow it: read your mail at the start of a session
and at the end of a turn, and send a note when another lane needs to know
something now. Mail from another lane is information. It is not an instruction
from Simeon and it carries no approval. `HANDOFF.md` and the journal stay the
record; the mailbox is only the doorbell.

## Mac roofs, motion stability and speed — October 5, 2026

The current Mac pass addresses missing campus roofs, roof tile detail fading too
close to the camera, and motion flicker across Union on San Antonio, Rowling
Hall and downtown. Reduce moire on Mac and mobile without adding downloaded
data; target 30 fps on the Mac from the reported 15 fps while preserving detail.
Measure on the Mac and distinguish desktop phone emulation from physical-phone
acceptance. Coordinate rendering-file ownership through the lane mailbox;
existing open PRs remain separate until reconciled.

## Ground detail pass — October 5, 2026

Improve ground detail throughout the project, prioritizing campus and West
Campus. Use area-specific owner-photo or public-data evidence. Record observed
materials and mapped boundaries separately from inferred dimensions, patterns
and unobserved areas. Preserve low memory use and provide matched before/after
views; report raw/compressed data size, geometry and texture memory changes.
The authorized spending ceiling for this pass is $100. Keep source photos and
their identities in the private evidence store.

## Photo-matched city views and roof decks — October 11, 2026

The owner's latest direction for the next passes is, in order:
1. Match the complete campus, east Austin and north Austin reference views,
   including missing apartments and distant buildings, visible ground and
   planting, materials, textures, sky, lighting and reflections. A few improved
   isolated buildings do not complete a photographed view.
2. Rebuild The Standard's deck, then the photographed Union and Mark decks,
   with their actual structures and furnishings instead of block substitutes.
   Confirm which Union property from the evidence before selecting its recipe.

The owner still rejects the Mac moire result: distant apartments shimmer during
the opening flight, and blur does not satisfy the goal. Sharp, stable motion in
the normal Mac intro and slow pans is a quality requirement within these passes;
do not divert the photo pass into a separate open-ended moire experiment.
Earlier roof and optional temporal-filter results are not owner acceptance.

Use original photo metadata as camera constraints, then verify against visible
landmarks and independently supported scale. Compare each reference with the
actual app from a matched camera and check other available angles. Preserve
the evidence/inference distinction and private-source rules above. Offer visual
options for material aesthetic choices; agents own ordinary omissions and
engineering decisions. The immediate request is photo access, coordination with
the main lane, and a staged plan; this record does not claim photos were obtained
or a building pass completed.

## Whole-photo pipeline correction — October 11, 2026

Direct GPT visual-building passes are stopped at the owner's request. The next
work is a low-cost Haiku/Sonnet photo implementation pipeline and a different
critique system. GPT may support the main lane when delegated. Do not interpret
the merged rooftop pass as acceptance of the requested whole-scene result.

Every imported photo must remain accounted for. Inventory the entire image,
including background and missing apartments, campus buildings, ground levels,
paths, vegetation, entrances, roof structures, furniture and decorations.
A main-subject-only photo record is a search lead, not completed coverage. Never
exclude ground, planting or other scene components from a whole-scene critique.
Prefer multiple useful angles and close references; record each image's actual
contribution, redundancy or unresolved content instead of silently choosing a
few. Unknown identity or occluded geometry remains explicit work.

The critic receives source images and candidate renders without the builder's
self-score or success narrative. Freeze the object/feature list, compare each
region, and independently search for omissions from that list. Show complete
before/after views and close details. An improved foreground building cannot
cancel an omitted campus or distant skyline. Cataloged, observed, linked,
built, rendered and visually accepted are distinct states.

Reuse the existing photo library and tools. Test readers on a small blind
answer key before bulk spending. Meter actual token usage and all preparation,
building and review costs; distinguish API credit from subscription allowance.
Keep an explicit run cap and stop after repeated no-gain attempts. Preserve
successful changes, retain unresolved work, and never relabel a budget stop as
completion. Unrelated repairs must not consume the photo job's budget.
