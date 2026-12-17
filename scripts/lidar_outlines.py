#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""lidar_outlines.py -- heights for the buildings put up since 2017, read off the 2021 airborne laser scan.

OWNS ONE OUTPUT FILE: data/outer/lidar_outlines.json. scripts/bake_east_massing.py reads it.

WHY. The outer blocks (bake_east_massing.py) take their heights from the City's 2017 footprints. What went up after
that (Mueller's garages and hospital wings, the East Riverside and Triangle apartments) has an OpenStreetMap outline
but, for most of it, no height, so it stayed flat photograph. OSM's own Austin heights are the City's 2017 import,
and Overture adds almost nothing (measured: 28), so the only true source is the laser scan.

THE SOURCE. StratMap 2021 Bexar & Travis Counties lidar (TxGIO, flown January to March 2021, licence CC0), one LAZ
file per tile (about 650 MB in the city) from the TxGIO data warehouse (public S3, no key). Coordinates are EPSG:6578,
NAD83(2011) Texas Central, US survey feet; heights NAVD88, US survey feet.

WHAT. The outlines are bake_east_massing.osm_candidates(): OSM outlines that 2017 City outlines cover less than half
of, outside the buildings the app already has, at least MIN_AREA_M2. For each:
    roof    the 90th percentile of the building-class points (class 6) inside the outline shrunk SHRINK_FT
            (walls and eaves do not vote), or of every first return where the scan classed under BLDG_SHARE of
            the outline as building (then `used` = "first" and the bake does not use it: trees, or not built yet);
    ground  the median of the ground-class points (class 2) in a band PAD_FT wide around the outline (from 2 m out);
    p90     roof minus ground, metres. Also p50, max, and the point counts.
Tiles are done one at a time (downloaded to --work, measured, deleted), biggest target area first, and the output
is saved after each tile, so a stopped run goes on where it stopped.

    Usage:  python scripts/lidar_outlines.py --work <a folder outside the repo, ~1.5 GB free> [--tiles N]
    Needs:  numpy, shapely>=2, pyproj, laspy, lazrs, pyshp
"""
import argparse
import collections
import io
import json
import os
import sys
import urllib.request
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake_east_massing as B  # noqa: E402

OUT = os.path.join(B.ROOT, "data", "outer", "lidar_outlines.json")
S3 = "https://tnris-data-warehouse.s3.us-east-1.amazonaws.com/LCD/collection/stratmap-2021-28cm-50cm-bexar-travis/"
INDEX = S3 + "assets/index/stratmap-2021-28cm-50cm-bexar-travis_index.zip"
LAZ = S3 + "items/lpc/stratmap-2021-28cm-bexar-travis_%s.laz"
FT = 0.3048006096012192
MIN_AREA_M2 = 100.0   # smaller is a shed or a house, which stays photo unless over 10 m (a 10 x 10 m building rarely is)
SHRINK_FT = 3.3       # 1 m in from the outline
PAD_FT = 50.0         # the ground band around the outline
BLDG_SHARE = 0.25     # under this share of building-class points the scan did not see a building there
MIN_POINTS = 30


def targets():
    frames = [("east", B.FRAME)] + list(B.MORE_FRAMES.items())
    city, seen = [], set()
    for name, fr in frames:
        for f in B.fetch_frame(fr):
            oid = f["attributes"].get("OBJECTID")
            rr = (f.get("geometry") or {}).get("rings") or []
            if rr and oid not in seen:
                seen.add(oid)
                city.append(max(rr, key=B.ring_area_m2))
    taken = B.taken_outlines()
    out = []
    for w, ring, (name, fr), cover in B.osm_candidates(frames, city):
        cx, cy = B.centroid(ring)
        # (until Dec 17 a centre west of I-35 in the east frame was skipped here; the bake stopped leaving those out that day)
        if B.inside(B.SOUTHBANK_FRAME, cx, cy) or taken(ring) or B.ring_area_m2(ring) < MIN_AREA_M2:
            continue
        out.append({"id": w["id"], "ring": ring, "a": B.ring_area_m2(ring)})
    return out


def tile_of(tgs):
    """TileID of the index tile holding each target's centre (the index is in Web Mercator)"""
    import pyproj
    import shapefile
    z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(INDEX, timeout=120).read()))
    name = [n for n in z.namelist() if n.endswith(".shp")][0][:-4]
    sf = shapefile.Reader(shp=io.BytesIO(z.read(name + ".shp")), dbf=io.BytesIO(z.read(name + ".dbf")))
    tiles = [(s.bbox, r["TileID"]) for s, r in zip(sf.shapes(), sf.records())]
    tr = pyproj.Transformer.from_crs(4326, 3857, always_xy=True)
    for t in tgs:
        x, y = tr.transform(*B.centroid(t["ring"]))
        t["tile"] = next((tid for bb, tid in tiles if bb[0] <= x <= bb[2] and bb[1] <= y <= bb[3]), None)


def measure(laz, tgs):
    import numpy as np
    import laspy
    import pyproj
    from shapely import contains_xy
    from shapely.geometry import Polygon
    tr = pyproj.Transformer.from_crs(4326, 6578, always_xy=True)
    polys = []
    for t in tgs:
        xs, ys = tr.transform([p[0] for p in t["ring"]], [p[1] for p in t["ring"]])
        polys.append(Polygon(zip(xs, ys)).buffer(0))
    bbs = np.array([[p.bounds[0] - PAD_FT, p.bounds[1] - PAD_FT, p.bounds[2] + PAD_FT, p.bounds[3] + PAD_FT] for p in polys])
    C = 100.0   # keep only the points in 100 ft cells that touch a target's box
    x0, y0 = bbs[:, 0].min(), bbs[:, 1].min()
    nx, ny = int((bbs[:, 2].max() - x0) // C) + 2, int((bbs[:, 3].max() - y0) // C) + 2
    mask = np.zeros((nx, ny), bool)
    for b in bbs:
        mask[int((b[0] - x0) // C):int((b[2] - x0) // C) + 1, int((b[1] - y0) // C):int((b[3] - y0) // C) + 1] = True
    X, Y, Z, K, R = [], [], [], [], []
    with laspy.open(laz, laz_backend=laspy.LazBackend.LazrsParallel) as r:
        for ch in r.chunk_iterator(5_000_000):
            x, y = np.asarray(ch.x), np.asarray(ch.y)
            i, j = ((x - x0) // C).astype(int), ((y - y0) // C).astype(int)
            ok = (i >= 0) & (i < nx) & (j >= 0) & (j < ny)
            ok[ok] = mask[i[ok], j[ok]]
            cl = np.asarray(ch.classification)
            ok &= (cl != 7) & (cl != 18)            # low point, high noise
            X.append(x[ok]); Y.append(y[ok]); Z.append(np.asarray(ch.z)[ok]); K.append(cl[ok])
            R.append(np.asarray(ch.return_number)[ok] == 1)
    X, Y, Z, K, R = map(np.concatenate, (X, Y, Z, K, R))
    res = {}
    for t, P, b in zip(tgs, polys, bbs):
        s = (X >= b[0]) & (X <= b[2]) & (Y >= b[1]) & (Y <= b[3])
        x, y, z, k, first = X[s], Y[s], Z[s], K[s], R[s]
        inner = P.buffer(-SHRINK_FT)
        if inner.is_empty or inner.area < 0.3 * P.area:
            inner = P
        ins = contains_xy(inner, x, y)
        band = contains_xy(P.buffer(PAD_FT), x, y) & ~contains_xy(P.buffer(6.6), x, y)
        g, bl, fr = z[band & (k == 2)], z[ins & (k == 6)], z[ins & first]
        n_in = max(int(ins.sum()), 1)
        rec = {"tile": t["tile"], "n_bldg": int(bl.size), "n_first": int(fr.size), "n_ground": int(g.size),
               "bldg_share": round(bl.size / n_in, 2)}
        if g.size >= 20:
            gz = float(np.median(g))
            src = bl if bl.size >= MIN_POINTS and bl.size / n_in >= BLDG_SHARE else fr
            rec["used"] = "bldg" if src is bl else "first"
            if src.size >= MIN_POINTS:
                rec["p90"] = round((float(np.percentile(src, 90)) - gz) * FT, 2)
                rec["p50"] = round((float(np.percentile(src, 50)) - gz) * FT, 2)
                rec["max"] = round((float(src.max()) - gz) * FT, 2)
        res[str(t["id"])] = rec
    return res


def save(res):
    with open(OUT, "w", encoding="utf-8") as fo:
        json.dump({"note": "Roof heights (p90, metres above the ground around the outline) of OpenStreetMap outlines newer than "
                           "the City's 2017 footprints, from the 2021 laser scan. Written by scripts/lidar_outlines.py; read by "
                           "scripts/bake_east_massing.py (only rows with used = bldg).",
                   "source": "StratMap 2021 Bexar & Travis Counties lidar, TxGIO, CC0; outlines OpenStreetMap contributors (ODbL)",
                   "dials": {"MIN_AREA_M2": MIN_AREA_M2, "SHRINK_FT": SHRINK_FT, "PAD_FT": PAD_FT, "BLDG_SHARE": BLDG_SHARE},
                   "outlines": dict(sorted(res.items(), key=lambda kv: int(kv[0])))}, fo, separators=(",", ":"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", required=True, help="a folder outside the repo for one tile at a time")
    ap.add_argument("--tiles", type=int, default=0, help="stop after this many tiles (0 = all)")
    a = ap.parse_args()
    os.makedirs(a.work, exist_ok=True)
    res = json.load(open(OUT))["outlines"] if os.path.exists(OUT) else {}
    tgs = targets()
    tile_of(tgs)
    area = collections.Counter()
    for t in tgs:
        if t["tile"] and str(t["id"]) not in res:
            area[t["tile"]] += t["a"]
    todo = [tid for tid, _ in area.most_common()]
    print("%d outlines, %d measured, %d tiles to do" % (len(tgs), len(res), len(todo)))
    for n, tid in enumerate(todo):
        if a.tiles and n >= a.tiles:
            break
        path = os.path.join(a.work, "t_%s.laz" % tid)
        if not os.path.exists(path):
            urllib.request.urlretrieve(LAZ % tid, path + ".part")
            os.replace(path + ".part", path)
        res.update(measure(path, [t for t in tgs if t["tile"] == tid]))
        os.remove(path)
        save(res)
        print(tid, "done;", len(res), "outlines measured")
    save(res)


if __name__ == "__main__":
    main()
