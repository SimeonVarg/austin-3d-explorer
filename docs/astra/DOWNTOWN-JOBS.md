# Downtown jobs, ranked by what a visitor sees (measured 2026-12-16)

For the builder that rebuilds downtown (planned: GPT Astra 6.3, run by the owner). This page says which buildings
to do first and how a result is checked. It holds names and measurements only; the reference photographs and the
build packages are private and stay on the owner's Mac.

**The app is v2 (`/v2/`).** The root address still serves the older v1 app, but every Blender building, the water,
the ground photo and the speed work live in v2. Measure and build for v2.

## How this was measured

`scripts/verify/v2-building-map.mjs` loads v2 once, places four fixed downtown cameras and draws each frame a second
time with one flat colour per building, then counts the pixels each building owns. Green = drawn by a Blender model,
red = still a plain block (one window grid on every wall: the "default wall pattern").

![The owner's downtown angle, today](hero-now.jpg)
![The same frame: green = Blender model, red = plain block](hero-building-map.jpg)

The four cameras (`VIEWS` in the script): **hero** = the owner's favourite downtown angle, from the south shore
(weighted x2 below); **east** from Rainey Street looking west; **north** from the Capitol looking south; **west**
from Seaholm looking east. Measured at the owner's screen size, 2560 x 1300, device scale 1 (CLAUDE.md rule 10), Intel Iris Plus 655, live
data of `main` at a19d140e. A first pass at 1440 x 900 ranked differently: the wider frame brings the Rainey Street
towers in, so always measure at 2560 x 1300 (the scripts' default).

At the hero angle buildings fill 11.0 % of the frame: 3.0 % is Blender models, **8.0 % is plain blocks**.
One plain block, Waterline, owns 1.12 % of the frame by itself: about four times any modelled tower (the largest,
Four Seasons Residences, owns 0.27 %).

## Job 0: ship what is already built (cheapest visible win)

Three downtown buildings were built in Blender on 2026-10-25/27, marked best in the build ledger, and never put
into the tiles. The app still draws them as plain blocks.

| Building | Map id | Hero | East | North | West | Status |
|---|---|---|---|---|---|---|
| **Waterline** (98 Red River St, ~315 m, the city's tallest) | w1195809570 | 1.12 % | 0.75 % | 0.30 % | 0.59 % | built 10-27, not in tiles, never scored |
| Sixth and Guadalupe | (in the build ledger) | - | - | - | - | built 10-25, not in tiles, never scored |
| San Antonio Garage | (in the build ledger) | - | - | - | - | built 10-27, not in tiles |

The job: run the tile build for these (`scripts/v2/build_tiles.mjs --only <slug>`, then
`scripts/v2/far_coat_all.py`, see CLAUDE.md "Speed"), then the far-copy scan, then show the owner the picture
beside the photograph. Done when:

```
node scripts/verify/v2-building-map.mjs OUT --views hero --require 'blender:waterline@hero>=0.7'
```

passes (it FAILS today: Waterline owns 0 % of the hero view as a model; a trial tile of the existing build, not
shipped, owned 0.91 %), and the owner has seen it.

## Job list: plain blocks, by weighted screen share

Score = 2 x hero + east + north + west (percent of the 2560 x 1300 frame). "Refs" = a private reference-photo folder exists
for it on the owner's Mac; "pkg" = a private build package exists.

| # | Building | Map id | Score | Hero | East | North | West | Refs | Pkg |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Waterline | w1195809570 | 3.89 | 1.12 | 0.75 | 0.30 | 0.59 | yes | yes (built, Job 0) |
| 2 | (no name; south shore on E Riverside Dr, 44 m, 2015; in the hero foreground) | c506205 | 1.52 | 0.70 | 0.10 | 0.00 | 0.03 |  |  |
| 3 | 44 East | w971496027 | 0.91 | 0.39 | 0.08 | 0.00 | 0.04 | yes |  |
| 4 | Dell Seton Medical Center at the University of Texas | w516285446 | 0.81 | 0.02 | 0.55 | 0.18 | 0.04 | yes |  |
| 5 | 70 Rainey | w884211637 | 0.79 | 0.28 | 0.12 | 0.00 | 0.11 | yes |  |
| 6 | Paseo | w1125246153 | 0.77 | 0.19 | 0.28 | 0.00 | 0.10 | yes |  |
| 7 | Windsor on the Lake | w312335050 | 0.77 | 0.36 | 0.00 | 0.00 | 0.05 | yes |  |
| 8 | Austin Convention Center (being torn down and rebuilt since 2025: ask the owner first) | c655736 | 0.70 | 0.14 | 0.30 | 0.09 | 0.03 |  |  |
| 9 | (no name; just east of I-35 at Cesar Chavez, 41 m, 2019) | w753820992 | 0.65 | 0.15 | 0.26 | 0.05 | 0.04 |  |  |
| 10 | Alexan Waterloo | w968963792 | 0.62 | 0.07 | 0.31 | 0.12 | 0.04 | yes |  |
| 11 | Milago | w134786203 | 0.55 | 0.22 | 0.02 | 0.00 | 0.08 |  |  |
| 12 | Texas State Capitol | w25758443 | 0.53 | 0.04 | 0.16 | 0.22 | 0.06 | yes |  |
| 13 | (no name; east of I-35 near 12th St, 19 m, 2023) | c726431 | 0.52 | 0.01 | 0.37 | 0.10 | 0.02 |  |  |
| 14 | Spring | w198245856 | 0.52 | 0.08 | 0.00 | 0.11 | 0.25 | yes |  |
| 15 | Northshore | w516273083 | 0.50 | 0.16 | 0.00 | 0.00 | 0.18 | yes |  |
| 16 | The Bowie | w844643554 | 0.47 | 0.04 | 0.00 | 0.17 | 0.22 | yes |  |
| 17 | Innovation Tower | w975143663 | 0.39 | 0.03 | 0.21 | 0.09 | 0.03 |  |  |
| 18 | (no name; near 3rd St and San Antonio St, 122 m, 28 storeys) | w516273421 | 0.39 | 0.09 | 0.06 | 0.14 | 0.00 |  |  |
| 19 | (no name; east of I-35 near 7th St, 28 m, 2017) | c612370 | 0.38 | 0.06 | 0.21 | 0.04 | 0.02 |  |  |
| 20 | Gables Park Tower | w231125472 | 0.38 | 0.09 | 0.00 | 0.04 | 0.15 |  |  |
| 21 | Natiivo | w971496029 | 0.37 | 0.10 | 0.13 | 0.00 | 0.04 | yes |  |
| 22 | LINE | w37417989 | 0.34 | 0.12 | 0.03 | 0.00 | 0.07 |  |  |

Several unnamed city footprints in the north view (`f333e459...`, `9b70e300...`, `30ca19da...`) are the Capitol
complex's state buildings; run the script with `--names` and look at `north-map.png` to identify them.

**One job out of rank: #12, the Texas State Capitol.** Screen share undersells it. It is the city's best-known building,
the Explore menu sends visitors straight to it ("Texas Capitol - Dome and grounds"), and there v2 shows a grey block
with a stack of cylinders for a dome, in default walls, among state office buildings that are already Blender models.
The older v1 app had an authored Capitol (red granite, dome, wings: `js/capitol.js`, `data/capitol_parts.geojson`), so for
a visitor who knew v1 this is a step back. Its name is now drawn over the stand-in (branch `studio-a/labels-clear-ui`,
`LABELS.NAMED_PLACES` in `v2/labels.js`); a model named "Texas State Capitol" takes that name over by itself. It is a
decorated building: CLAUDE.md rule 16 sends those to the strongest builder, so the owner decides who builds it and when.
v1's shapes are a check on the plan sizes (wings, rotunda, dome drum), not a look to copy. Done when the model stands on
outline `w25758443`, the Explore view of it passes the photo audit (`docs/photo-audit.md`), and the owner has seen it.

## After downtown: the first still picture every visitor gets

Not downtown, and not a job for round 1. It is listed so whoever works after downtown starts at the most-seen frame.
The opening flight stops at `landing` (v2/main.js `INTRO.end`, north of campus looking south-southwest; view
`landing` in v2-map-lib.mjs). Measured 2026-12-16 with `v2-building-map.mjs --views landing`:

| screen | Blender | plain | plain blocks under 16 m tall |
|---|---|---|---|
| phone 390 x 844 @2 | 26.3 % | 28.3 % (118 buildings) | 60 buildings, 22.3 % of the frame |
| 2560 x 1300 @1 | 10.6 % | 7.0 % (98 buildings) | (the frame is two thirds sky and ground) |

![landing on a phone, frame and building map](landing-phone-map.jpg)

On a phone the whole bottom third is plain red in the map: small houses and low apartments, mostly unnamed footprints
of the City/Overture tables (`data/snapshots/2026-08-04/buildings.enriched.geojson` has the ids; most carry no name
or class). Largest named plain blocks: Speedway Garage (1.6 %), Chilling Station No. 5 (1.3 %). Sixty small
buildings are not sixty Blender builds: this is a rule job (CLAUDE.md rule 16, "rules, not photographs"). A first rule
is on branch `studio-a/pitched-roofs`: hipped roofs where the 2021 laser scan measured a pitched roof (about 790 small
houses city-wide). The scan says many of the landing's low apartments really have flat roofs, so their walls
(the plain window grid) are the larger remaining job.

## The Blender towers that are there

38 downtown buildings are Blender models. **None has been scored by the owner**, and about a third were placed
with a camera their own build notes call unproven. Re-building one of them is a second-round job: first ask the
owner which ones look wrong from the hero angle. Largest on screen: Block 185, Four Seasons Residences, The
Republic, The Austonian, W Austin, The Ashton, 111 Congress.

## What "done" means for any job here

Run the proof on your work (served locally with `python3 scripts/serve.py <port>`) against the live site:

```
VERIFY_URL=http://127.0.0.1:<port> node scripts/verify/v2-proof.mjs OUT --target <slug> --views hero,east,north,west
```

It writes a before | after sheet per view (whole frames, then the building close up at true pixel size) and fails when:
the building is not drawn by its model; its own pixels did not change (mean under 6 of 255); or more than 2 % of the
rest of the frame changed (you broke something else); or the view's frame got slower than 8 % + 1.5 ms over the
live site (SLOWER: both pages timed in alternating reps; it prints the frame's triangles beside it). Two loads of the
same code differ by exactly 0 pixels and about 0.5 ms here, so any change it reports is real. For scale, on a 2019
MacBook (Iris 655) at the hero camera all ~60 Blender buildings together cost 6-7 ms of a 28 ms frame: one tower
should cost well under a millisecond. If yours trips SLOWER, reduce the light copy (CLAUDE.md rule 16), do not loosen the limit. Today it fails for `waterline` (not a model) and for any built tower you did not
touch (no change), as it should.

Then:
1. The owner sees the sheets at full size, and the building beside its photograph. His eye decides
   (CLAUDE.md rules 10, 15, 16). The tool passes nothing on taste.
2. Nothing shimmers in motion (rule 15) and the far copy passes `scripts/verify/v2-far-scan.mjs`.
