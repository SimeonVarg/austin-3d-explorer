#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""outer_pitched.py -- which plain blocks outside downtown have a pitched roof.

    data/outer/east_massing.json + data/outer/southbank_massing.json  (the blocks)
    data/outer/outer_roofs.json                                        (their roof colour from the City's 2025 aerial)
    City of Austin Land Use Inventory (parcels; the bake's own fetch, BAKE_CACHE=<dir> keeps it)
        ->  data/outer/outer_pitched.json   (this script's ONE output: the ids)

WHY. From the Lady Bird Lake camera the south bank and East Austin are thousands of flat-topped boxes, but most of them are
houses and garden apartments under shingle roofs. The campus blocks got pitched roofs from the scan's own roof reading; these
blocks have no such reading (scripts/lidar_city.py keeps only p90 and p50).

HOW IT WAS FITTED (2026-12-17; 130 blocks read by eye in the City's 2025 aerial, blind to the numbers, in four sheets):
  - the scan's p90 - p50 spread barely tells them apart: 0.9-2.4 m was pitched 19 of 23 times on a holdout, but 77 % of the
    small blocks are pitched anyway and under 0.9 m they still were 70 % of the time. Not used.
  - the ROOF COLOUR does: white membrane is flat. Blocks up to 450 m2 darker than MAX_ROOF_LUM: pitched 75 of 83 times, and
    75 of the 78 pitched roofs pass.
  - larger blocks (to MAX_AREA_M2) darker than MAX_ROOF_LUM: pitched 16 of 21; the flat ones were mixed use, industry and
    institutions. On parcels the City calls RESIDENTIAL (codes 100-299): 10 of 11. So a large block needs that land use too.
The app then draws only outlines its shape rules accept (look.js PITCHED: a rectangle, or right-angled with few wings).

    Usage:  BAKE_CACHE=<dir> python scripts/outer_pitched.py     (needs shapely)
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_east_massing as B  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCES = [os.path.join(ROOT, "data", "outer", "east_massing.json"),
           os.path.join(ROOT, "data", "outer", "southbank_massing.json")]
ROOFS = os.path.join(ROOT, "data", "outer", "outer_roofs.json")
OUT = os.path.join(ROOT, "data", "outer", "outer_pitched.json")

MAX_ROOF_LUM = 450        # the roof's aerial colour (outer_roofs.json, photo linear rgb x 1000): at or above = white membrane = flat
SMALL_M2 = 450            # up to this, the colour decides alone
MAX_AREA_M2 = 3000        # above SMALL_M2, also a residential parcel; above this, flat (a big block's dark roof is gravel)
MAX_HEIGHT_M = 25         # one level only, and no taller than this
RESIDENTIAL = range(100, 300)   # City land use: single family .. group quarters, retirement
FLAT_KINDS = {"parking", "retail"}   # the bake's tags that are flat by nature (decks, shop boxes)


def lum(c):
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def main():
    from shapely.geometry import Polygon, shape
    from shapely.strtree import STRtree
    roofs = json.load(open(ROOFS, encoding="utf-8"))["roofs"]
    rows = [r for src in SOURCES for r in json.load(open(src, encoding="utf-8"))["rows"]]
    fr = [B.FRAME] + list(B.MORE_FRAMES.values())
    box = (min(f["minlon"] for f in fr), min(f["minlat"] for f in fr), max(f["maxlon"] for f in fr), max(f["maxlat"] for f in fr))
    polys, codes = [], []
    for f in B.fetch_landuse(box):
        code = (f.get("properties") or {}).get("LAND_USE")
        if code in RESIDENTIAL and f.get("geometry"):
            try:
                g = shape(f["geometry"])
            except (ValueError, TypeError, AttributeError):
                continue
            if g.is_valid and g.area > 0:
                polys.append(g)
                codes.append(code)
    tree = STRtree(polys)

    def residential(r):
        p = Polygon(r["g"][0])
        return p.is_valid and p.area > 0 and any(polys[i].intersection(p).area >= B.LANDUSE_MIN_OVERLAP * p.area for i in tree.query(p))

    ids, n = [], {"small": 0, "large_residential": 0, "white": 0, "large_other": 0}
    for r in rows:
        c, lv = roofs.get(str(r["id"])), r.get("lv") or []
        if not c or len(lv) != 1 or lv[0][0] > MAX_HEIGHT_M or r.get("k") in FLAT_KINDS or not r.get("g"):
            continue
        a = r.get("a") or 0
        if lum(c) >= MAX_ROOF_LUM:
            n["white"] += 1
        elif a <= SMALL_M2:
            ids.append(str(r["id"]))
            n["small"] += 1
        elif a <= MAX_AREA_M2 and not r.get("k") and residential(r):
            ids.append(str(r["id"]))
            n["large_residential"] += 1
        else:
            n["large_other"] += 1
    doc = {"about": "The plain blocks outside downtown (east_massing + southbank_massing ids) whose roof is pitched: a roof darker than "
                    "white membrane in the City's 2025 aerial, and for a block over %d m2 also a residential parcel in the City's Land "
                    "Use Inventory. Written by scripts/outer_pitched.py; read by v2/city-worker.js (look.js PITCHED.OUTER)." % SMALL_M2,
           "sources": "City of Austin, Texas: 2025 aerial imagery (via outer_roofs.json); City of Austin Land Use Inventory "
                      "(City of Austin open data). Not endorsed by the City of Austin.",
           "dials": {"MAX_ROOF_LUM": MAX_ROOF_LUM, "SMALL_M2": SMALL_M2, "MAX_AREA_M2": MAX_AREA_M2, "MAX_HEIGHT_M": MAX_HEIGHT_M},
           "counts": n, "ids": sorted(ids)}
    json.dump(doc, open(OUT, "w", encoding="utf-8"), separators=(",", ":"))
    print(n, "->", OUT)


if __name__ == "__main__":
    main()
