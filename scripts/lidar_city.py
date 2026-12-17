#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""lidar_city.py -- the 2021 laser scan's roof height for every 2017 City block of the outer massing.

OWNS ONE OUTPUT FILE: data/outer/lidar_city.json. scripts/bake_east_massing.py reads it.

WHY. The outer blocks' heights are the City's 2017 footprints' (ELEVATION - BASE_ELEVATION). Checked against the 2021 scan on
two tiles (355 blocks): the median block is 1.6 m lower in the scan (the City records the highest point, the scan's p90 is the
roof), NONE is more than 5 m taller in the scan, and 3 % are more than 5 m LOWER: flat roofs recorded too tall, small buildings
replaced by smaller ones, and big blocks that are a low podium with a taller part, drawn as one slab at the tall part's height.

WHAT. The targets are the rows of data/outer/east_massing.json with src "city" (ids e<OBJECTID>, stable from the City's data).
The measure is lidar_outlines.py's (roof = p90 of the building-class points inside the outline shrunk SHRINK_FT, ground = the
median of the ground points in a band around it), but the points are kept only for ground and building classes and indexed by
100 ft cell, so a tile with hundreds of outlines takes minutes, not an hour. The bake uses a row only where the scan saw a
building and its roof is UNIFORM (p50 at least UNIFORM of p90); a mixed-height block keeps the City's height until it is split
into levels.

    Usage:  python scripts/lidar_city.py --work <a folder outside the repo, ~1 GB free> [--tiles N] [--seed results.json]
    Needs:  numpy, shapely>=2, pyproj, laspy, lazrs, pyshp
"""
import argparse
import collections
import json
import os
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_east_massing as B  # noqa: E402
import lidar_outlines as L  # noqa: E402

OUT = os.path.join(B.ROOT, "data", "outer", "lidar_city.json")
FT = L.FT
SHRINK_FT = L.SHRINK_FT
PAD_FT = L.PAD_FT
CELL_FT = 100.0
MIN_POINTS = L.MIN_POINTS


def targets():
    rows = json.load(open(B.OUT, encoding="utf-8"))["rows"]
    return [{"id": r["id"], "ring": r["g"][0], "a": r["a"]} for r in rows if r["src"] in ("city", "city21")]


def measure(laz, tgs):
    import numpy as np
    import laspy
    import pyproj
    from shapely.geometry import Polygon
    from shapely import contains_xy
    tile = tgs[0]["tile"]
    tr = pyproj.Transformer.from_crs(4326, 6578, always_xy=True)
    polys = []
    for t in tgs:
        xs, ys = tr.transform([p[0] for p in t["ring"]], [p[1] for p in t["ring"]])
        polys.append(Polygon(zip(xs, ys)).buffer(0))
    bbs = np.array([[p.bounds[0] - PAD_FT, p.bounds[1] - PAD_FT, p.bounds[2] + PAD_FT, p.bounds[3] + PAD_FT] for p in polys])
    x0, y0, C = bbs[:, 0].min(), bbs[:, 1].min(), CELL_FT
    nx, ny = int((bbs[:, 2].max() - x0) // C) + 2, int((bbs[:, 3].max() - y0) // C) + 2
    mask = np.zeros((nx, ny), bool)
    for b in bbs:
        mask[int((b[0] - x0) // C):int((b[2] - x0) // C) + 1, int((b[1] - y0) // C):int((b[3] - y0) // C) + 1] = True
    X, Y, Z, K = [], [], [], []
    with laspy.open(laz, laz_backend=laspy.LazBackend.LazrsParallel) as r:
        for ch in r.chunk_iterator(5_000_000):
            cl = np.asarray(ch.classification)
            ok = (cl == 2) | (cl == 6)
            x, y = np.asarray(ch.x)[ok], np.asarray(ch.y)[ok]
            i, j = ((x - x0) // C).astype(int), ((y - y0) // C).astype(int)
            m = (i >= 0) & (i < nx) & (j >= 0) & (j < ny)
            m[m] = mask[i[m], j[m]]
            X.append(x[m]); Y.append(y[m]); Z.append(np.asarray(ch.z)[ok][m]); K.append(cl[ok][m])
    X, Y, Z, K = map(np.concatenate, (X, Y, Z, K))
    cell = ((X - x0) // C).astype(np.int64) * ny + ((Y - y0) // C).astype(np.int64)
    o = np.argsort(cell, kind="stable")
    X, Y, Z, K, cell = X[o], Y[o], Z[o], K[o], cell[o]
    res = {}
    for t, P, b in zip(tgs, polys, bbs):
        idx = []
        for i in range(int((b[0] - x0) // C), int((b[2] - x0) // C) + 1):
            lo, hi = np.searchsorted(cell, [i * ny + int((b[1] - y0) // C), i * ny + int((b[3] - y0) // C) + 1])
            idx.append(np.arange(lo, hi))
        s = np.concatenate(idx)
        x, y, z, k = X[s], Y[s], Z[s], K[s]
        inner = P.buffer(-SHRINK_FT)
        if inner.is_empty or inner.area < 0.3 * P.area:
            inner = P
        ins = contains_xy(inner, x, y)
        ring = contains_xy(P.buffer(PAD_FT), x, y) & ~contains_xy(P.buffer(6.6), x, y)
        g, bl = z[ring & (k == 2)], z[ins & (k == 6)]
        rec = {"tile": tile, "n_bldg": int(bl.size), "n_ground": int(g.size)}
        if g.size >= 20 and bl.size >= MIN_POINTS:
            gz = float(np.median(g))
            rec["p90"] = round((float(np.percentile(bl, 90)) - gz) * FT, 2)
            rec["p50"] = round((float(np.percentile(bl, 50)) - gz) * FT, 2)
        res[t["id"]] = rec
    return res


def save(res):
    with open(OUT, "w", encoding="utf-8") as fo:
        json.dump({"note": "Roof heights (p90, p50: metres above the ground around the outline) of the outer massing's 2017 City "
                           "blocks, from the 2021 laser scan. Written by scripts/lidar_city.py; read by scripts/bake_east_massing.py.",
                   "source": "StratMap 2021 Bexar & Travis Counties lidar, TxGIO, CC0; outlines City of Austin building footprints 2017",
                   "dials": {"SHRINK_FT": SHRINK_FT, "PAD_FT": PAD_FT, "MIN_POINTS": MIN_POINTS},
                   "tiles_done": sorted({v["tile"] for v in res.values()}),
                   "blocks": dict(sorted(res.items()))}, fo, separators=(",", ":"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", required=True, help="a folder outside the repo for one tile at a time")
    ap.add_argument("--tiles", type=int, default=0, help="stop after this many tiles (0 = all)")
    ap.add_argument("--seed", default=None, help="a results file of the same measure (id -> record) to start from")
    a = ap.parse_args()
    os.makedirs(a.work, exist_ok=True)
    res = json.load(open(OUT))["blocks"] if os.path.exists(OUT) else {}
    if a.seed:
        for k, v in json.load(open(a.seed)).items():
            res.setdefault(k, {f: v[f] for f in ("tile", "n_bldg", "n_ground", "p90", "p50") if f in v})
    tgs = targets()
    L.tile_of(tgs)
    count = collections.Counter(t["tile"] for t in tgs if t["tile"] and t["id"] not in res)
    todo = [tid for tid, _ in count.most_common()]
    print("%d blocks, %d measured, %d tiles to do" % (len(tgs), len(res), len(todo)))
    for n, tid in enumerate(todo):
        if a.tiles and n >= a.tiles:
            break
        path = os.path.join(a.work, "c_%s.laz" % tid)
        if not os.path.exists(path):
            urllib.request.urlretrieve(L.LAZ % tid, path + ".part")
            os.replace(path + ".part", path)
        res.update(measure(path, [t for t in tgs if t["tile"] == tid]))
        os.remove(path)
        save(res)
        print(tid, "done;", len(res), "blocks measured")
    save(res)


if __name__ == "__main__":
    main()
