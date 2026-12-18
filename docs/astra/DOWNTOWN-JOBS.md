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

The four cameras (`VIEWS` in the script; a fifth, `opening`, is described under "The opening flight"): **hero** = the owner's favourite downtown angle, from the south shore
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

**Not every view can judge every building.** The app loads a Blender tile only within 2,600 m of the camera
(`TILES.LOAD_DISTANCE_M` in `v2/tiles.js`); beyond that every visitor sees the plain block, however good the model is.
From the north view (the Capitol) Waterline is out of that range, so a model of it can never show there. Both tools now
say so instead of failing: `NOT LOADED ... at north` (`v2-building-map.mjs`) or `CANNOT JUDGE` (`v2-proof.mjs`), exit
code 2. Read a 2 as "pick another view", never as a bad model and never as a pass. Widening the load range is an
app-wide speed trade, not part of a building job.
If the far band is in (branch `studio-a/far-band`: past 2,600 m a tile draws its small far copy out to 5,000 m), a new
tile needs its far copy (`scripts/v2/far_coat_all.py`) before it can show from far views; the tools then say which it is.

## Known export defect: bright tinted glass is clipped (small; a rule, not a building job)

Found by the first Astra run (2026-12-17) and traced in the code: `scripts/v2/blender_export_v2.py` (the line after
`if low.startswith('glass') or m.get('light_rig_glass'):`) writes a glass pane's base colour as its Blender colour / (1 -
`GLASS_METALLIC`) = x 40, then clamps EACH channel to [0.18, 1]. A pane brighter than 0.025 (linear) in a channel saturates there,
so its tint is lost in that channel, and a pane bright in all three leaves as white (only the sky reflection is left).

How much it matters, measured in the shipped tiles (`v2/tiles/t_*.glb`, near files, every material with `extras.v2_kind` not
plain; the colours are in the material's palette TEXTURE where the tile build merged them, not in its colour factor): of **252
glass colours, 9 are white** (8 tiles: The Republic / 360 Condominiums, Block 185, 100 Congress / The Ashton / W Austin, and five
West Campus tiles) and **6 more have one channel clipped**. The rest keep their tint (blue-grey, green, bronze). A fix that keeps the
hue (divide by the largest channel instead of clamping each) touches those 15 colours only; it needs a re-export of those tiles
and a look by the owner beside the photographs. Do it once, for all, not inside one tower's job.

(Corrected 2026-12-18: this page first said "33 of 47 glass materials are pure white". That count read only each material's colour
factor, which is 1 on every palette material because its colours sit in the texture. Checked by decoding the palettes.)
Side note from the same check: the tile build's glass part also holds the dark panes and stained glass (`isGlass` in
`scripts/v2/build_tiles.mjs` = any kind not plain), and the palette pass merges them into one material labelled `glass`;
their own metal and roughness survive in its texture, so they draw right by day, but anything in the app keyed on `v2_kind ===
'glass'` (the night windows in `v2/main.js`) also takes the dark panes.

## Towers finished after the 2021 scan are drawn as stubs (the biggest jobs; the screen-share list below ranks them LOW)

The plain blocks take their height from the 2021 laser scan. A tower that was a building site then is drawn at the site's
height today, so a 200 m tower shows as a 6-15 m block, covers almost no screen, and sits near the bottom of the ranked list
below even though the real one dominates the skyline. `data/outer/downtown_massing.json` already marks them `"st": "late"`
(a public height far above the scan); six more are marked `partial` because the scan saw only a building site
(found by comparing every `partial`/`none` row with its public heights). None of them has a Blender model in `v2/tiles/manifest.json` (2026-12-18). Drawn = what
the app draws today (the row's `p90`); public = OpenStreetMap `osm_h`, else the City's `city_h` with its year. Check each
height against your own reference before you build (OpenStreetMap heights are sometimes a plan): a model at the wrong height
is a new defect from every camera.

| Tower | Map id | Drawn (m) | Public (m) | Notes |
|---|---|---|---|---|
| ATX Tower | w55932534 | 6.5 | 205.7 (OSM) | City 38.5 in 2023 (then rising) |
| Modern Austin Residences | w1124723253 | 12.6 | 200.6 (OSM) | in Astra's eight (Dec 17) |
| 415 Colorado | w328631279 | 10.7 | 195.1 (OSM) | |
| 44 East | w971496027 | 93.9 | 174.7 (OSM) | in Astra's eight; its garage neighbour w971496030 carried a 94 m phantom wall, see below |
| Hanover Republic Square | w850669088 | 88.7 | 157.3 (OSM) | |
| The Waller | w972240013 | 7.3 | 112.5 (City 2023) | |
| Hyatt Centric Congress Avenue | w328526440 | 52.7 | 105.5 (OSM) | |
| Innovation Tower | w975143663 | 38.4 | 82.8 (City 2023) | |
| 700 River | w1124723254 | 9.3 | 152.4 (OSM; City 52.8 in 2023) | marked `partial`, not `late`: the scan saw a site |
| Vesper ATX | w971496026 | 14.6 | 138.3 (City 2023) | `partial`; Rainey Street, beside 44 East |
| The Linden | w381834145 | 12.3 | 101.0 (City 2023) | `partial` |
| Horizon Bank | w955955068 | 22.8 | 70.5 (City 2023) | `partial` |
| 1121 at Symphony Square | w1055885073 | 7.4 | 39.2 (City 2023) | `partial` |
| Texas Bankers Association | w112834458 | 10.0 | 38.1 (City 2023) | `partial` |

Already modelled, so no stub on screen: Block 185 (w961789209) and Hanover Brazos Street (w55932516). Left out: Valhalla and
Seaholm Intake Building 2 (small), and the Heman Marion Sweatt Courthouse (w516187643, a 1931 building: its OSM 62.8 m is
more likely a wrong tag than a new tower; the scan's own max there is 42.9 m).

**A rebuilt tower can uncover a phantom wall next to it.** The scan laid tower wall points on the next outline, and the bake
made them a thin upper level of the smaller building, hidden inside the old tower's wall until the tower is replaced by a
model of another shape (it happened at The Independent, and at 44 East's garage, 94 m over a 27 m roof). Branch
`studio-a/phantom-slivers` removes that whole class by rule (and the street trees read as roofs on Rainey Street); merge it
before judging a rebuilt tower's neighbours, and `node scripts/verify/v2-scan-tops.mjs` proves it.

## The opening flight: what EVERY visitor sees first (measured 2026-12-18)

v2 opens with a 12.6 s flight (`INTRO` in `v2/main.js`) that starts over the lake looking north into downtown, rises, then
runs north to campus. Every visitor gets it, and the first seconds are downtown at about this angle:

![First second of the opening flight; below, green = Blender model, red = plain block](flight-start-map.jpg)

The white tower on the right is **Waterline as a plain block: the single largest thing on screen when the city first
appears** (4.6 % of the frame, more than any modelled tower; 1.78 % of the whole flight). That makes Job 0 the first job twice over.

Measured with `v2-building-map.mjs OUT --views flight --flight 8 --min-tall 25` (8 poses at the middles of equal slices
of the flight, each settled and mapped like a fixed view; main a19d140e, 2560 x 1300 at scale 1, Iris Plus 655). Mean =
share of the flight's screen time; peak = the largest single pose (s = seconds into the flight).

| Building | Map id | Mean % | Peak % (at) | Tall (m) |
|---|---|---|---|---|
| Waterline | w1195809570 | 1.78 | 4.56 (0.8 s) | 315 |
| Austin Convention Center (being rebuilt: ask the owner first) | c655736 | 0.54 | 1.06 (2.4 s) | 30 |
| Paseo | w1125246153 | 0.44 | 1.91 (0.8 s) | 173 |
| Northshore | w516273083 | 0.28 | 0.57 (0.8 s) | 123 |
| LINE | w37417989 | 0.22 | 0.46 (0.8 s) | 41 |
| The Quincy | w960185446 | 0.22 | 0.67 (0.8 s) | 112 |
| 70 Rainey | w884211637 | 0.22 | 1.41 (0.8 s) | 126 |
| (no name; east of I-35 at Cesar Chavez) | w753820992 | 0.22 | 0.41 (2.4 s) | 40 |
| Four Seasons Hotel Austin | w134807221 | 0.21 | 0.51 (0.8 s) | 38 |
| (no name; near 3rd St and San Antonio St) | w516273421 | 0.20 | 0.35 (2.4 s) | 122 |
| AMLI on 2nd | w52143469 | 0.19 | 0.34 (2.4 s) | 62 |
| Silicon Labs Building, 200 W Cesar Chavez | w55932532 | 0.18 | 0.33 (2.4 s) | 30 |
| Silicon Labs Building, 400 W Cesar Chavez | w55932520 | 0.16 | 0.30 (0.8 s) | 30 |
| The Shore | w135049624 | 0.15 | 0.82 (0.8 s) | 78 |

**Windsor on the Lake, Milago and 44 East own 0 % of the app's flight.** The first Astra run (2026-12-17) measured
its OWN private film (another camera path, along East Avenue) and moved Windsor and Milago up its list. That holds for that film only:
in the flight a visitor gets, the Rainey Street blocks beside Waterline are what shows (Paseo, 70 Rainey, The Quincy, The Shore).
Rank by the app's cameras, and re-measure with `--views flight` whenever `INTRO` changes.

Build packages were written on 2026-12-18 (private, on the owner's Mac) for the flight's next towers, **Paseo** (two photographs, outline =
the site only) and **70 Rainey** (one photograph plus the laser scan's outline at each height step), and for the ranked list's rows that had
photographs and no package: the Texas State Capitol (with the Library of Congress measured drawings: the strongest brief on the list), Dell Seton Medical Center, 44 East, Alexan Waterloo, Spring, Northshore, The Bowie, Natiivo (the Pkg column). Every row of the list that has photographs now has a package, except Waterline (built already). Windsor on the Lake's "Refs: yes" is a notes file only: it has no photograph. Each has a GATE.md that says how strong it is. **The Quincy** has one too: a public
photograph of it was found the same night (Wikimedia Commons). Earth 3D views of the far sides would still help every one of them.
The Shore and LINE have no reference photographs at all. Four Seasons Hotel Austin and AMLI on 2nd (both in the flight's top rows) have had build packages since 2026-10-15
that were never built: their gates said FIX (the map outline holds the garage and base, not the tower); on 2026-12-18 the
laser scan's outline at tower height was added to both, which is the fix those gates asked for.

The first pose has its own view, `opening` (the flight 0.8 s in, taken from the app itself, so it follows `INTRO`). Both tools take it:
prove a rebuilt building there too (`v2-proof.mjs OUT --target waterline --views hero,opening`), since it is the first picture of
the city every visitor gets. A model's flight share can also be required
(`--require 'blender:waterline@flight>=1.2'`; it fails today: Waterline owns 0 % of the flight as a model).

## A rule job, not a building: downtown car parks wear apartment windows

On a phone (390 x 844) the opening flight starts deeper inside downtown, and the largest plain block in its first picture is
a 9-storey car park (w134807226, 3.1 % of the frame), drawn with the same apartment window grid as everything else.
It is one of **55 downtown plain blocks that an OpenStreetMap parking garage covers** (30 % of the outline or more, the
same test the outer districts use; 23 of them 20 m or taller): the Convention Center garages on 2nd and 5th Streets, the
State garages N, P, Q and R, Brazos, Trinity, Guadalupe, Chase Tower, 700 Lavaca, the Capitol Visitors garage...
Counted 2026-12-18 from the OpenStreetMap buildings and `data/outer/downtown_massing.json` on main a19d140e.

The outer districts already have the rule (branch `studio-a/outer-garages`: the bake marks such a row `k: 'parking'` and
`v2/city-worker.js` draws open garage decks between thin columns over a parapet). Downtown needs only the same tag in its
bake, so one change fixes all 55 at once: a much cheaper job than one tower, and it reaches every view. **Trap, checked:**
the 30 % test also catches towers that stand ON a garage base (The Whitley, 59 m, and Lavaca Plaza, 42 m, are in the 55).
Tag only rows not much taller than the garage itself (its `building:levels` x 3 m), and look at every tagged row on the
City aerial before shipping (the outer roof rule found 3 wrong of 13 that way).

## Job list: plain blocks, by weighted screen share

Score = 2 x hero + east + north + west (percent of the 2560 x 1300 frame). Flight = mean share over the opening flight (not in the score; see "The opening flight" above; 0 = not among the 200 largest buildings of any of its 8 poses). "Refs" = a private reference-photo folder exists
for it on the owner's Mac; "pkg" = a private build package exists.

| # | Building | Map id | Score | Hero | East | North | West | Flight | Refs | Pkg |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Waterline | w1195809570 | 3.89 | 1.12 | 0.75 | 0.30 | 0.59 | 1.78 | yes | yes (built, Job 0) |
| 2 | (no name; south shore on E Riverside Dr, 44 m, 2015; in the hero foreground) | c506205 | 1.52 | 0.70 | 0.10 | 0.00 | 0.03 | 0 |  |  |
| 3 | 44 East | w971496027 | 0.91 | 0.39 | 0.08 | 0.00 | 0.04 | 0 | yes | yes (12-18; 1 small photo) |
| 4 | Dell Seton Medical Center at the University of Texas | w516285446 | 0.81 | 0.02 | 0.55 | 0.18 | 0.04 | 0.09 | yes | yes (12-18; 5 photos) |
| 5 | 70 Rainey | w884211637 | 0.79 | 0.28 | 0.12 | 0.00 | 0.11 | 0.21 | yes | yes (12-18; 1 photo + scan levels) |
| 6 | Paseo | w1125246153 | 0.77 | 0.19 | 0.28 | 0.00 | 0.10 | 0.44 | yes | yes (12-18; 2 photos) |
| 7 | Windsor on the Lake | w312335050 | 0.77 | 0.36 | 0.00 | 0.00 | 0.05 | 0 | yes |  |
| 8 | Austin Convention Center (being torn down and rebuilt since 2025: ask the owner first) | c655736 | 0.70 | 0.14 | 0.30 | 0.09 | 0.03 | 0.54 |  |  |
| 9 | (no name; just east of I-35 at Cesar Chavez, 41 m, 2019) | w753820992 | 0.65 | 0.15 | 0.26 | 0.05 | 0.04 | 0.21 |  |  |
| 10 | Alexan Waterloo | w968963792 | 0.62 | 0.07 | 0.31 | 0.12 | 0.04 | 0.12 | yes | yes (12-18; 3 photos) |
| 11 | Milago | w134786203 | 0.55 | 0.22 | 0.02 | 0.00 | 0.08 | 0 |  |  |
| 12 | Texas State Capitol | w25758443 | 0.53 | 0.04 | 0.16 | 0.22 | 0.06 | 0.11 | yes | yes (12-18; 22 photos + 26 measured drawings) |
| 13 | (no name; east of I-35 near 12th St, 19 m, 2023) | c726431 | 0.52 | 0.01 | 0.37 | 0.10 | 0.02 | 0.06 |  |  |
| 14 | Spring | w198245856 | 0.52 | 0.08 | 0.00 | 0.11 | 0.25 | 0.09 | yes | yes (12-18; 7 photos) |
| 15 | Northshore | w516273083 | 0.50 | 0.16 | 0.00 | 0.00 | 0.18 | 0.28 | yes | yes (12-18; 1 photo + scan levels) |
| 16 | The Bowie | w844643554 | 0.47 | 0.04 | 0.00 | 0.17 | 0.22 | 0.12 | yes | yes (12-18; 5 photos) |
| 17 | Innovation Tower | w975143663 | 0.39 | 0.03 | 0.21 | 0.09 | 0.03 | 0.04 |  |  |
| 18 | (no name; near 3rd St and San Antonio St, 122 m, 28 storeys) | w516273421 | 0.39 | 0.09 | 0.06 | 0.14 | 0.00 | 0.20 |  |  |
| 19 | (no name; east of I-35 near 7th St, 28 m, 2017) | c612370 | 0.38 | 0.06 | 0.21 | 0.04 | 0.02 | 0.07 |  |  |
| 20 | Gables Park Tower | w231125472 | 0.38 | 0.09 | 0.00 | 0.04 | 0.15 | 0.04 |  |  |
| 21 | Natiivo | w971496029 | 0.37 | 0.10 | 0.13 | 0.00 | 0.04 | 0 | yes | yes (12-18; 1 photo) |
| 22 | LINE | w37417989 | 0.34 | 0.12 | 0.03 | 0.00 | 0.07 | 0.22 |  |  |

**If you re-rank, leave the low blocks out: `--min-tall 30`.** This table is from `main` at a19d140e. Several ready
branches (`studio-a/south-bank-3d`, `east-3d`, `north-3d`) raise the flat blocks outside downtown into 3D. With them
merged the hero foreground fills with low plain blocks: plain blocks go from 8.0 % to 18.4 % of the hero frame, and
two thirds of the list's score (50 of 76) is blocks under 40 m, mostly 10-25 m south-bank and East Austin buildings
that push in at #2, #4, #5 (measured 2026-12-17, all ready branches together). Those are jobs for the outer-block
rules (`studio-a/outer-walls`, `outer-roofs`), not for a Blender build. So run
`v2-building-map.mjs OUT --min-tall 30` (each plain row in the json carries `tall`, its height in m): with the low blocks
out, the rows above keep their order (Waterline first), and a few 40-60 m blocks the branches raised join in between
(e484505, o1012577968: 47 m each). Look at `hero-map.png` before you take one of those on.

Several unnamed city footprints in the north view (`f333e459...`, `9b70e300...`, `30ca19da...`) are the Capitol
complex's state buildings; run the script with `--names` and look at `north-map.png` to identify them.

**One job out of rank: #12, the Texas State Capitol.** Screen share undersells it. It is the city's best-known building,
the Explore menu sends visitors straight to it ("Texas Capitol - Dome and grounds"), and there v2 shows a grey block
with a stack of cylinders for a dome, in default walls, among state office buildings that are already Blender models.
The older v1 app had an authored Capitol (red granite, dome, wings: `js/capitol.js`, `data/capitol_parts.geojson`), so for
a visitor who knew v1 this is a step back. Its name is now drawn over the stand-in (branch `studio-a/labels-clear-ui`,
`LABELS.NAMED_PLACES` in `v2/labels.js`); a model named "Texas State Capitol" takes that name over by itself. It is a
decorated building: CLAUDE.md rule 16 sends those to the strongest builder, so the owner decides who builds it and when.
It is also in every phone visitor's opening flight: on a 390 x 844 screen the flight passes straight over it, and it is the
second-largest plain block of that flight (0.71 % mean, 1.2 % peak at 7.3 s; only a 66 m block is larger), seen as a pink drum with a flat
roof (measured 2026-12-18, `VIEW_W=390 VIEW_H=844 VIEW_DPR=2 v2-building-map.mjs OUT --views flight --flight 6`).
v1's shapes are a check on the plan sizes (wings, rotunda, dome drum), not a look to copy. Done when the model stands on
outline `w25758443`, the Explore view of it passes the photo audit (`docs/photo-audit.md`), and the owner has seen it.

## Small job: 19 downtown plain blocks that no longer stand (no taste, about 15 minutes)

`data/outer/downtown_massing.json` draws these 2017 City outlines as blocks, but the City's 2025 aerial shows a car park, an empty
lot, a lawn or a building site there. Found 2026-12-17 the way the outer blocks' list was (`data/outer/gone.json` on branch
`studio-a/outer-garages`): every downtown row from a City outline that no OpenStreetMap or Overture outline covers (59) was
looked at on an aerial crop with its outline drawn; only plainly open ground is listed. The two that matter on screen are the
first two (a 4,220 m2 block by Red River and a 1,242 m2 one east of Congress; positions in the table); the rest are sheds and kiosks.

| Row id | Height (m) | Area (m2) | Lon, lat |
|---|---|---|---|
| `c550711` | 12.3 | 4220 | -97.73258, 30.28064 |
| `c506528` | 17.5 | 1242 | -97.73909, 30.26622 |
| `c528667` | 7.9 | 445 | -97.74157, 30.27798 |
| `c653152` | 4.6 | 265 | -97.74908, 30.27638 |
| `c506230` | 6.7 | 210 | -97.73773, 30.26376 |
| `c732493` | 7.2 | 167 | -97.74972, 30.27496 |
| `c611429` | 6.9 | 117 | -97.73759, 30.26369 |
| `c720406` | 4.5 | 93 | -97.73866, 30.26617 |
| `c624564` | 4.6 | 83 | -97.73747, 30.26366 |
| `c594572` | - | 68 | -97.73771, 30.25621 |
| `c485196` | 4.0 | 65 | -97.7378, 30.25587 |
| `c512851` | 4.2 | 64 | -97.73571, 30.27937 |
| `c575846` | 4.1 | 62 | -97.73575, 30.27944 |
| `c588260` | 3.2 | 62 | -97.7364, 30.27659 |
| `c639844` | - | 61 | -97.73678, 30.27639 |
| `c573687` | - | 54 | -97.73821, 30.26813 |
| `c675864` | - | 47 | -97.74973, 30.27157 |
| `c573683` | - | 46 | -97.73795, 30.25629 |
| `c505495` | 3.6 | 43 | -97.74898, 30.27653 |

The job: let `scripts/bake_downtown_massing.py` read the `"downtown"` key of `data/outer/gone.json` (it holds these 19 ids already; the outer bakes read
`"east"` and `"southbank"` the same way) and leave these rows out; rebake; check that only these rows left. This is a fix of the
data, not of a facade, so it may be done by whoever owns that bake; it is listed here because downtown is Astra's round.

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
