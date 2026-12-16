# -*- coding: utf-8 -*-
"""Find CONTINUOUS canopy in nadir aerial imagery: the woods detect_canopy.py cannot see.

WHY THIS EXISTS. detect_canopy.py finds a crown by how much greener, darker and rougher it is than its own 9-14 m
neighbourhood. That is right for a street tree over a lawn, and blind inside a wood: in the band of live oaks and
pecans along Lady Bird Lake every pixel's neighbourhood is more of the same canopy, so nothing stands out and the
detector returned about one crown per 400 m2 of solid wood (checked by eye on the photograph, 2026-12-16). Drawn in
the app, that band was a lawn with a few trees on it.

WHAT THIS DOES. An ABSOLUTE test, no neighbourhood: a pixel is canopy when it is green (excess green over EXG_MIN)
and rough (local luma variance over VAR_MIN; mown grass is green and smooth, water and roofs are not green). Measured
on the 2026-12-16 Esri photograph at z19, 30 x 30 px samples:

    canopy   exg 0.088-0.095   variance 0.0078-0.0094
    lawn     exg 0.122         variance 0.0019
    water    exg 0.021         variance 0.0000
    roof     exg 0.017         variance 0.0029

Then a lattice of CELL_M cells: a cell that is at least FILL_MIN canopy gets one point. Points carry "mass": 1 and
the radius of a crown that meets its neighbours; scripts/add_lakeshore_trees.py plants them AFTER the detected crowns
and only where no tree stands within reach, so a measured crown always wins.

    POSITION  factual to the cell (CELL_M), off the photograph; jittered inside it by a hash, never random
    RADIUS    MODELLED: the cell's spacing, so a wood reads as a wood
    HEIGHT    MODELLED from the radius by species habit, downstream

    python scripts/detect_canopy_mass.py --bbox W,S,E,N --prefix lakeshore   [--debug PNG]
"""
import argparse
import hashlib
import json
import math
import os
import sys

import numpy as np
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import detect_canopy as dc  # noqa: E402
from fetch_canopy_grid import chunks, prefetch  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "canopy_detected.json")

EXG_MIN = 0.05        # excess green: canopy 0.09, water 0.02, roofs 0.02
VAR_MIN = 0.004       # luma variance over TEXTURE_WIN_M: canopy 0.008, mown lawn 0.002
TEXTURE_WIN_M = 1.6   # the same window detect_canopy.py uses
CLOSE_ITER = 2        # morphological closing: the dark gaps between crowns of one wood are still the wood
CELL_M = 9.0          # lattice spacing; a backdrop crown is about this wide
FILL_MIN = 0.55       # share of a cell that must be canopy
RADIUS_K = 0.62       # crown radius as a share of CELL_M: neighbours just meet
JITTER = 0.25         # each point moves this share of a cell off the centre


def det01(key):
    return int.from_bytes(hashlib.md5(key.encode()).digest()[:4], "big") / 0xFFFFFFFF


def canopy_mask(rgb, mpp):
    R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    exg = (2 * G - R - B) / (R + G + B + 1e-6)
    luma = 0.2126 * R + 0.7152 * G + 0.0722 * B
    win = max(1, int(round(TEXTURE_WIN_M / mpp)))
    m1 = dc.box_mean(luma, win)
    var = np.clip(dc.box_mean(luma * luma, win) - m1 * m1, 0, None)
    return ndimage.binary_closing((exg > EXG_MIN) & (var > VAR_MIN), iterations=CLOSE_ITER)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bbox", required=True, help="W,S,E,N")
    ap.add_argument("--zoom", type=int, default=19)
    ap.add_argument("--prefix", required=True)
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--out", default=OUT)
    a = ap.parse_args()
    W, S, E, N = (float(v) for v in a.bbox.split(","))
    lat0 = (S + N) / 2
    dlon = CELL_M / (111320.0 * math.cos(math.radians(lat0)))
    dlat = CELL_M / 111320.0
    ncol, nrow = int((E - W) / dlon), int((N - S) / dlat)

    # One lattice over the whole box, so the chunks (which overlap) agree on every cell; a cell belongs to the chunk
    # whose core holds its centre.
    pts = {}
    for tag, cb in chunks((W, S, E, N)):
        prefetch(cb, a.zoom, a.workers)
        rgb, x0, y0, T = dc.mosaic(cb, a.zoom)
        mpp = 156543.03392 * math.cos(math.radians(lat0)) / (2 ** a.zoom)
        mask = canopy_mask(rgb, mpp)
        H, Wd = mask.shape
        for r in range(nrow):
            la0, la1 = S + r * dlat, S + (r + 1) * dlat
            if la1 < cb[1] or la0 > cb[3]:
                continue
            for c in range(ncol):
                if (r, c) in pts:
                    continue
                lo0, lo1 = W + c * dlon, W + (c + 1) * dlon
                if lo1 < cb[0] or lo0 > cb[2]:
                    continue
                xa, ya = dc.tile_xy_f(lo0, la1, a.zoom)
                xb, yb = dc.tile_xy_f(lo1, la0, a.zoom)
                px0, py0 = int((xa - x0) * T), int((ya - y0) * T)
                px1, py1 = int((xb - x0) * T), int((yb - y0) * T)
                if px0 < 0 or py0 < 0 or px1 > Wd or py1 > H:
                    continue        # not whole in this chunk's mosaic; a neighbour has it
                if mask[py0:py1, px0:px1].mean() < FILL_MIN:
                    pts[(r, c)] = None
                    continue
                k = "%d:%d" % (r, c)
                lon = lo0 + dlon * (0.5 + JITTER * (2 * det01(k + "x") - 1))
                lat = la0 + dlat * (0.5 + JITTER * (2 * det01(k + "y") - 1))
                rr = CELL_M * RADIUS_K * (0.85 + 0.3 * det01(k + "r"))
                pts[(r, c)] = {"lon": round(lon, 6), "lat": round(lat, 6), "r": round(rr, 2), "mass": 1}
        sys.stderr.write("%s: %d cells so far, %d canopy\n" % (tag, len(pts), sum(1 for v in pts.values() if v)))

    trees = [v for _, v in sorted(pts.items()) if v]
    prev = json.load(open(a.out, encoding="utf-8")) if os.path.exists(a.out) else {}
    prev[a.prefix + "_mass"] = {"bbox": [W, S, E, N], "zoom": a.zoom, "cell_m": CELL_M, "count": len(trees),
                                "trees": trees}
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(prev, f, separators=(",", ":"))
    print(json.dumps({"tag": a.prefix + "_mass", "cells": ncol * nrow, "canopy_cells": len(trees)}))


if __name__ == "__main__":
    main()
