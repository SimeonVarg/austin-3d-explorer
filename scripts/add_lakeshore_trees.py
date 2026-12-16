#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""add_lakeshore_trees.py - plant the trees of Lady Bird Lake's banks inside the downtown box.

    data/canopy_detected.json (tags lakeshore_*)  ->  data/trees.geojson (src 'shore', appended)

    Two kinds of input: single crowns (scripts/detect_canopy.py via fetch_canopy_grid.py) and canopy-mass cells
    (scripts/detect_canopy_mass.py) for the solid woods the crown detector cannot see into.

WHY. The downtown-over-the-lake view (the owner's favourite angle) looks across the south bank: the Butler Trail,
Auditorium Shores, the old Statesman site. In life that bank is a continuous band of live oaks and pecans. In the app
it was a flat green strip with no tree on it, because every tree source stops at a box:
  * the outer city's laser-scan trees (data/outer_trees.bin) skip outer_homes_lib.DOWNTOWN (-97.758..-97.728,
    30.256..30.277), "where the trees are another lane's";
  * the City's tree inventory surveys streets, and almost none of the bank;
  * the crowns read off the aerial photograph (scripts/detect_canopy.py) had only ever been run on campus.
So the bank was nobody's. This reads crowns off the aerial photograph there, the same detector and the same truth
model as campus (POSITION and RADIUS from the photo, HEIGHT modelled from the radius by species habit), and appends
them to data/trees.geojson shaped exactly as scripts/shape_trees.py shapes a backdrop crown.

WHY APPEND AND NOT RE-RUN THE PIPELINE. Neither fetch_city_trees.py nor shape_trees.py reproduces today's
trees.geojson (measured 2026-12-16: a re-run on unchanged inputs rewrites 67,124 of 67,426 features), so a full
re-run would change the whole city to add one bank. This touches nothing but its own trees: every feature it writes
carries src 'shore', a re-run removes those first, and every other byte of the file is kept.

    python scripts/fetch_canopy_grid.py --bbox=-97.756,30.2555,-97.733,30.2650 --prefix lakeshore   # once, network
    python scripts/detect_canopy_mass.py --bbox=-97.756,30.2555,-97.733,30.2650 --prefix lakeshore   # once, network
    python scripts/add_lakeshore_trees.py [--dry]
"""
import json
import math
import os
import sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_city_trees import (HABIT, M_LAT, WATER_NEAR_M, det01, latest_buildings, octagon,  # noqa: E402
                              species_for, water_index)
from outer_homes_lib import DOWNTOWN, in_box as in_box_wsen  # noqa: E402
import shape_trees as st  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TREES = os.path.join(ROOT, "data", "trees.geojson")
DETECTED = os.path.join(ROOT, "data", "canopy_detected.json")

TAG_PREFIX = "lakeshore_"
SRC = "shore"
# Only inside the downtown box: outside it the laser-scan grid already plants every canopy cell, and a crown from
# both would stand twice.
BOX = DOWNTOWN
R_CAP_M = 11.0           # same cap fetch_city_trees puts on an imagery crown: a wider blob is a canopy mass
SELF_DEDUPE_M = 4.0      # chunks overlap by 30 m, so the sweep finds a seam crown twice
CLEAR_OF_DRAWN_M = 5.0   # a crown this close to a tree the app already draws is that tree
MASS_CLEAR_M = 7.0       # a canopy-mass point (detect_canopy_mass.py, 9 m cells) is planted only this far from any tree
GRID_M = 8.0             # bucket size of the nearness test; must be >= every radius above


def centre(f):
    ring = f["geometry"]["coordinates"][0][:-1]
    return sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)


def main():
    dry = "--dry" in sys.argv
    det = json.load(open(DETECTED, encoding="utf-8"))
    raw = [t for k, b in sorted(det.items()) if k.startswith(TAG_PREFIX) for t in b["trees"]]
    if not raw:
        raise SystemExit("no %s* crowns in %s: run fetch_canopy_grid.py first (see the docstring)" % (TAG_PREFIX, DETECTED))

    gj = json.load(open(TREES, encoding="utf-8"))
    was = len(gj["features"])
    keep = [f for f in gj["features"] if f["properties"].get("src") != SRC]
    print("trees.geojson: %d features, %d from a previous run of this script" % (was, was - len(keep)))

    class Near(object):
        """Is any point within r metres? A bucket grid of GRID_M cells, so any r up to GRID_M is one 3x3 scan."""

        def __init__(self, points=()):
            self.d = (GRID_M / (M_LAT * math.cos(math.radians(30.26))), GRID_M / M_LAT)
            self.g = defaultdict(list)
            for lon, lat in points:
                self.add(lon, lat)

        def key(self, lon, lat):
            return int(lon / self.d[0]), int(lat / self.d[1])

        def add(self, lon, lat):
            self.g[self.key(lon, lat)].append((lon, lat))

        def near(self, lon, lat, r_m):
            cx, cy = self.key(lon, lat)
            kx = M_LAT * math.cos(math.radians(lat))
            return any(math.hypot((ol - lon) * kx, (oa - lat) * M_LAT) < r_m
                       for dx in (-1, 0, 1) for dy in (-1, 0, 1) for ol, oa in self.g.get((cx + dx, cy + dy), ()))

    drawn = Near(centre(f) for f in keep if f["properties"].get("kind") == "canopy")

    snap = os.path.join(ROOT, "data", "snapshots")
    latest = sorted(d for d in os.listdir(snap) if os.path.isdir(os.path.join(snap, d)))[-1]
    B = json.load(open(os.path.join(snap, latest, "buildings.detailed.geojson"), encoding="utf-8"))["features"]
    S = st.build_surfaces(B)
    bld = latest_buildings()
    wat = water_index()

    stats = defaultdict(int)
    stats["detected_crowns"] = sum(1 for t in raw if not t.get("mass"))
    stats["canopy_mass_cells"] = sum(1 for t in raw if t.get("mass"))
    # measured crowns first, biggest first (the seam dedupe keeps the better-measured copy); then the canopy-mass
    # points, which only fill where no tree stands
    raw.sort(key=lambda t: (1 if t.get("mass") else 0, -float(t["r"]), t["lon"], t["lat"]))
    mine = []
    planted = Near()
    for t in raw:
        lon, lat = float(t["lon"]), float(t["lat"])
        mass = bool(t.get("mass"))
        if not in_box_wsen(lon, lat, BOX):
            stats["outside_downtown_box"] += 1
            continue
        if planted.near(lon, lat, MASS_CLEAR_M if mass else SELF_DEDUPE_M):
            stats["mass_beside_a_crown" if mass else "seam_duplicate"] += 1
            continue
        if not mass:
            planted.add(lon, lat)
        if drawn.near(lon, lat, MASS_CLEAR_M if mass else CLEAR_OF_DRAWN_M):
            stats["already_drawn"] += 1
            continue
        if bld is not None and bld.contains(lon, lat):
            stats["on_building"] += 1
            continue
        if wat.contains(lon, lat):
            stats["on_water"] += 1
            continue
        dropped = [label for label, drop in S.hits(lon, lat) if drop]
        if dropped:
            stats["on_" + dropped[0].replace(" ", "_").replace("/", "_")] += 1
            continue
        if mass:
            planted.add(lon, lat)
        r_m = min(float(t["r"]), R_CAP_M)
        key = species_for(lon, lat, r_m, wat.near(lon, lat, WATER_NEAR_M))
        leaf, Ah, H0, mH, slo, shi = HABIT[key]
        h_m = max(4.0, min(mH, Ah * r_m + H0))
        mine.append((lon, lat, r_m, h_m, leaf, key))
        stats["planted_from_mass" if mass else "planted_from_crowns"] += 1
    stats["planted"] = len(mine)

    # keep-order: the same importance formula and the same quantile fetch_city_trees uses, ranked among these
    # trees only, so a graphics preset draws the same share of them as of every other zone.
    order = sorted(range(len(mine)), key=lambda i: (
        -(0.68 * max(0.0, min(1.0, (mine[i][2] - 1.8) / 9.0)) + 0.32 * det01(mine[i][0], mine[i][1], "dens")), i))
    rank = [0.0] * len(mine)
    for pos, i in enumerate(order):
        rank[i] = round(pos / max(1, len(mine) - 1), 4)

    out = []
    tiers = defaultdict(int)
    for i, (lon, lat, r_m, h_m, leaf, key) in enumerate(mine):
        slo, shi = HABIT[key][4:6]
        squash = slo + det01(lon, lat, "sq") * (shi - slo)
        rot = det01(lon, lat, "rot") * 45.0
        lift = 0.16 if key in ("crape", "magnolia") else (0.34 if key in ("pecan", "cypress") else 0.28)
        base = round(h_m * (lift + det01(lon, lat, "b") * 0.08), 2)
        ring = octagon(lon, lat, r_m, squash, rot)
        p = {"kind": "canopy", "h": round(h_m, 2), "base": base, "d": rank[i], "leaf": leaf, "sp": key,
             "src": SRC, "r0": round(r_m, 2), "j": st.jitter(lon, lat)}
        # tiered as shape_trees.py tiers a backdrop crown (outside its core box)
        n = st.tiers_for(r_m, True)
        span = h_m - base
        if span < st.MIN_SPLIT_H or n <= 1:
            p["tf"] = 0.5
            out.append({"type": "Feature", "properties": p, "geometry": {"type": "Polygon", "coordinates": [ring]}})
            tiers[1] += 1
            continue
        prof = st.PROFILES.get(key, st.PROFILES[st.DEFAULT_PROFILE])
        for k in range(n):
            t0, t1 = k / n, (k + 1) / n
            mid = (t0 + t1) / 2
            q = dict(p, base=round(base + span * t0, 2), h=round(base + span * t1, 2), tf=round(mid, st.TIER_FRACTION_DP))
            out.append({"type": "Feature", "properties": q, "geometry": {
                "type": "Polygon", "coordinates": [st.shaped(ring, st.profile_at(prof, mid), st.TIER_TWIST_DEG * k, lat)]}})
        tiers[n] += 1

    print(json.dumps(dict(stats), indent=1))
    print("crowns by tier count: %s; features added: %d" % (dict(sorted(tiers.items())), len(out)))
    if dry:
        return
    gj["features"] = keep + out
    with open(TREES, "w", encoding="utf-8") as fh:
        json.dump(gj, fh, separators=(",", ":"))
    print("written %s (%.2f MB). Trees are tiled: main's data workflow rebuilds data/tiles/trees.pmtiles." % (
        TREES, os.path.getsize(TREES) / 1e6))


if __name__ == "__main__":
    main()
