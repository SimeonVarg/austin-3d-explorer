# -*- coding: utf-8 -*-
"""Measure the colour of built-up ground (SURF.lot in js/ground.js) off the
City of Austin's aerial, against the roads around it.

Built-up ground is what OSM maps only as a landuse blanket
(landuse=commercial / retail / industrial) with nothing finer inside: the land
round shops, offices and works. It drew as the bare base tone, which at sunset
is tan, across whole blocks of the south bank of Lady Bird Lake.

For every such polygon in data/osm_cache/landuse_downtown.json this asks the
City's aerial service for an image of its box, masks the polygon, takes OUT the
mapped buildings (roofs are not ground) and the mapped parking lots (already
drawn as lots), and averages what is left. Two controls are taken the same way
in the same imagery: the parking lots inside those blocks, and a sample of
asphalt road surfaces from data/ground.geojson nearby.

What matters is the RATIO to the roads, not the raw colour: the app's palette
is stylised, so the rule is "built ground = the app's road colour times this
ratio" (LOT_LIFT), which keeps the relationship true at every hour.

Result on 2026-12-16 (83 blocks, 186 lots, 40 road pieces):
    built ground  rgb(141,137,133)   parking lots rgb(142,138,134)
    roads         rgb(115,113,106)   ratio 1.23 / 1.22 / 1.25

Needs network access, numpy, pillow and shapely.
Usage:  python scripts/sample_built_ground.py [scratch_dir]
"""
import json
import os
import random
import sys
import urllib.request

import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import Polygon, shape
from shapely.strtree import STRtree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "data", "osm_cache")
SCRATCH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, ".aerial-sample")
URL = ("https://maps.austintexas.gov/image/rest/services/MapTiled/AerialImagery_WebMercator/"
       "MapServer/export?bbox={},{},{},{}&bboxSR=4326&imageSR=4326&size={},{}&format=png&f=image")
BUILT = ("commercial", "retail", "industrial")
KX, KY = 96e3, 111e3          # metres per degree here (lon, lat)
PX_M = 0.6                    # metres per image pixel asked for


def elements(key):
    d = json.load(open(os.path.join(CACHE, key + ".json")))
    return d["elements"] if isinstance(d, dict) else d


def way_poly(e):
    g = e.get("geometry")
    if e.get("type") != "way" or not g or len(g) < 4:
        return None
    p = Polygon([(q["lon"], q["lat"]) for q in g])
    return p if p.is_valid and p.area > 0 else None


def image_of(name, bounds):
    x0, y0, x1, y1 = bounds
    w = min(512, max(64, int((x1 - x0) * KX / PX_M)))
    h = max(32, min(512, int(w * (y1 - y0) * KY / ((x1 - x0) * KX))))
    fn = os.path.join(SCRATCH, name + ".png")
    if not os.path.exists(fn):
        open(fn, "wb").write(urllib.request.urlopen(URL.format(x0, y0, x1, y1, w, h), timeout=30).read())
    return np.asarray(Image.open(fn).convert("RGB")).astype(float)


def mask(shape_wh, bounds, keep, cut=()):
    w, h = shape_wh
    x0, y0, x1, y1 = bounds
    px = lambda g: [((x - x0) / (x1 - x0) * w, (y1 - y) / (y1 - y0) * h) for x, y in g.exterior.coords]
    m = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(m)
    d.polygon(px(keep), fill=1)
    for c in cut:
        if c.geom_type == "Polygon":
            d.polygon(px(c), fill=0)
    return np.asarray(m) > 0


def main():
    os.makedirs(SCRATCH, exist_ok=True)
    blocks = [p for p in (way_poly(e) for e in elements("landuse_downtown")
                          if (e.get("tags") or {}).get("landuse") in BUILT) if p is not None]
    rows = json.load(open(os.path.join(CACHE, "downtown_buildings.json")))["rows"]
    bldg = [Polygon(r["g"][0]).buffer(0) for r in rows if r.get("g") and len(r["g"][0]) > 3]
    lots = [p for p in (way_poly(e) for e in elements("parking_downtown")) if p is not None]
    tb, tl = STRtree(bldg), STRtree(lots)
    pick = lambda tree, arr, P: [arr[i] if isinstance(i, (int, np.integer)) else i for i in tree.query(P)]

    ground, lot_ctrl = [], []
    for i, P in enumerate(blocks):
        if P.area * KX * KY < 3000:
            continue
        try:
            im = image_of(f"built_{i}", P.bounds)
        except Exception as ex:
            print("skip", i, ex)
            continue
        h, w = im.shape[:2]
        near_l = [q for q in pick(tl, lots, P) if q.intersects(P)]
        near_b = [q for q in pick(tb, bldg, P) if q.intersects(P)]
        m = mask((w, h), P.bounds, P, near_b + near_l)
        if m.sum() > 200:
            ground.append(im[m].mean(0))
        for q in near_l:
            mq = mask((w, h), P.bounds, q)
            if mq.sum() > 200:
                lot_ctrl.append(im[mq].mean(0))

    random.seed(1)
    g = json.load(open(os.path.join(ROOT, "data", "ground.geojson")))
    roads = [f for f in g["features"] if f["properties"].get("k") == "roadarea"
             and f["properties"].get("s") == "asphalt"
             and f["properties"].get("c") in ("primary", "secondary", "tertiary", "residential")]
    roads = [shape(f["geometry"]) for f in roads]
    roads = [r for r in roads if r.geom_type == "Polygon" and -97.775 < r.centroid.x < -97.72
             and 30.244 < r.centroid.y < 30.263 and r.area * KX * KY >= 300]
    random.shuffle(roads)
    road_ctrl = []
    for i, R in enumerate(roads[:40]):
        try:
            im = image_of(f"road_{i}", R.bounds)
        except Exception:
            continue
        h, w = im.shape[:2]
        m = mask((w, h), R.bounds, R)
        if m.sum() > 100:
            road_ctrl.append(im[m].mean(0))

    G, L, R = (np.array(v).mean(0) for v in (ground, lot_ctrl, road_ctrl))
    print(f"built ground  {len(ground)} blocks  rgb({G[0]:.0f},{G[1]:.0f},{G[2]:.0f})")
    print(f"parking lots  {len(lot_ctrl)}         rgb({L[0]:.0f},{L[1]:.0f},{L[2]:.0f})")
    print(f"roads         {len(road_ctrl)} pieces  rgb({R[0]:.0f},{R[1]:.0f},{R[2]:.0f})")
    print("LOT_LIFT      [" + ", ".join(f"{v:.2f}" for v in G / R) + "]")


if __name__ == "__main__":
    main()
