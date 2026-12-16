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
from Seaholm looking east. Measured at 1440 x 900, device scale 1, Intel Iris Plus 655, live data of `main` at
a19d140e.

At the hero angle buildings fill 23.7 % of the frame: 9.2 % is Blender models, **13.4 % is plain blocks**.
One plain block, Waterline, owns 4.4 % of the frame by itself: more than any modelled tower (the largest,
Four Seasons Residences, owns 1.1 %).

## Job 0: ship what is already built (cheapest visible win)

Three downtown buildings were built in Blender on 2026-10-25/27, marked best in the build ledger, and never put
into the tiles. The app still draws them as plain blocks.

| Building | Map id | Hero | East | North | West | Status |
|---|---|---|---|---|---|---|
| **Waterline** (98 Red River St, ~315 m, the city's tallest) | w1195809570 | 4.42 % | 1.00 % | 0.62 % | 1.44 % | built 10-27, not in tiles, never scored |
| Sixth and Guadalupe | (in the build ledger) | - | - | - | - | built 10-25, not in tiles, never scored |
| San Antonio Garage | (in the build ledger) | - | - | - | - | built 10-27, not in tiles |

The job: run the tile build for these (`scripts/v2/build_tiles.mjs --only <slug>`, then
`scripts/v2/far_coat_all.py`, see CLAUDE.md "Speed"), then the far-copy scan, then show the owner the picture
beside the photograph. Done when:

```
node scripts/verify/v2-building-map.mjs OUT --views hero --require blender:waterline@hero>=3.5
```

passes (it FAILS today: Waterline owns 0 % of the hero view as a model), and the owner has seen it.

## Job list: plain blocks, by weighted screen share

Score = 2 x hero + east + north + west (percent of the frame). "Refs" = a private reference-photo folder exists
for it on the owner's Mac; "pkg" = a private build package exists.

| # | Building | Map id | Score | Hero | East | North | West | Refs | Pkg |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Waterline | w1195809570 | 11.91 | 4.42 | 1.00 | 0.62 | 1.44 | yes | yes (built, Job 0) |
| 2 | Austin Convention Center (city footprint, 274 x 318 m, 36 m; the real one closed in 2025 to be torn down and rebuilt: ask the owner before spending on it) | c655736 | 2.81 | 0.86 | 0.89 | 0.15 | 0.06 | | |
| 3 | Alexan Waterloo | w968963792 | 1.82 | 0.00 | 1.48 | 0.32 | 0.02 | yes | |
| 4 | Northshore | w516273083 | 1.52 | 0.46 | 0.00 | 0.00 | 0.60 | yes | |
| 5 | The Bowie | w844643554 | 1.42 | 0.08 | 0.04 | 0.00 | 1.23 | yes | |
| 6 | The Travis | w1155613520 | 1.41 | 0.65 | 0.00 | 0.00 | 0.12 | yes | |
| 7 | Lakeside Apartments | w134807223 | 1.37 | 0.57 | 0.17 | 0.00 | 0.05 | | |
| 8 | Gables Park Tower | w231125472 | 1.31 | 0.24 | 0.00 | 0.00 | 0.82 | | |
| 9 | Downright Austin (Renaissance hotel) | w92975894 | 1.27 | 0.00 | 1.08 | 0.15 | 0.04 | | |
| 10 | Spring | w198245856 | 1.26 | 0.20 | 0.00 | 0.00 | 0.87 | yes | |
| 11 | Four Seasons Hotel Austin | w134807221 | 1.25 | 0.56 | 0.04 | 0.00 | 0.09 | yes | yes |
| 12 | LINE Austin | w37417989 | 1.15 | 0.45 | 0.08 | 0.00 | 0.16 | | |
| 13 | Texas State Capitol | w25758443 | 1.08 | 0.06 | 0.00 | 0.80 | 0.15 | yes | |
| 14 | (no name in the map data; 122 m, 28 storeys, near 3rd St and San Antonio St, centre -97.74926, 30.26605) | w516273421 | 1.06 | 0.28 | 0.12 | 0.37 | 0.00 | | |
| 15 | Fifth & West Residences | w845186426 | 0.97 | 0.03 | 0.13 | 0.31 | 0.46 | | |
| 16 | Silicon Labs (200 W Cesar Chavez) | w55932532 | 0.77 | 0.27 | 0.00 | 0.00 | 0.23 | | |
| 17 | Hilton Garden Inn Downtown | w43957022 | 0.75 | 0.00 | 0.66 | 0.09 | 0.00 | yes | |
| 18 | Austin Central Library | w516271467 | 0.75 | 0.15 | 0.00 | 0.00 | 0.44 | | |
| 19 | Austin Proper | w743682754 | 0.72 | 0.11 | 0.00 | 0.00 | 0.49 | yes | yes (a 10-15 build failed) |
| 20 | Capitol Tower | w328644615 | 0.71 | 0.07 | 0.33 | 0.24 | 0.00 | yes | |
| 21 | Silicon Labs (400 W Cesar Chavez) | w55932520 | 0.66 | 0.23 | 0.00 | 0.00 | 0.20 | | |
| 22 | Third + Shoal | w379165956 | 0.63 | 0.00 | 0.00 | 0.13 | 0.50 | yes | |

Several unnamed city footprints in the north view (`f333e459...`, `9b70e300...`, `30ca19da...`) are the Capitol
complex's state buildings; run the script with `--names` and look at `north-map.png` to identify them.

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
rest of the frame changed (you broke something else). Two loads of the same code differ by exactly 0 pixels here,
so any change it reports is real. Today it fails for `waterline` (not a model) and for any built tower you did not
touch (no change), as it should.

Then:
1. The owner sees the sheets at full size, and the building beside its photograph. His eye decides
   (CLAUDE.md rules 10, 15, 16). The tool passes nothing on taste.
2. Nothing shimmers in motion (rule 15) and the far copy passes `scripts/verify/v2-far-scan.mjs`.
