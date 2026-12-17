#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""outer_roofs.py -- the roof colour of every plain block outside downtown, measured from the City's 2025 aerial.

    data/outer/east_massing.json + data/outer/southbank_massing.json  (the blocks)
    City of Austin 2025 aerial (the MapServer v2 already shows as the ground; /export, a box at a time)
        ->  data/outer/outer_roofs.json   (this script's ONE output)

WHY. Every block east of I-35, on the south bank and in the north/south/west frames had
the same plain roof (look.js BUILDING_ROOF). From the Lady Bird Lake camera and from any
aerial view those roofs are most of what is seen of them, and the houses left as photo
beside them show the real spread: white membrane, dark gravel, grey metal, red tile.

WHAT. For each block: the median colour of the photo's pixels inside its outline, shrunk
by INSET_M so walls, eaves and the ground beside them do not count. Stored as the photo's
own LINEAR colour (x 1000, integers): a measurement, not a look. The app (city-worker.js)
turns it into albedo with the SAME rule as the ground photo (street-look.js GROUND_LOOK:
x GAIN, TINT, SATURATION), so a block's roof matches the photo roofs round it and one
line still changes both. Skipped (plain roof kept): blocks taller than MAX_HEIGHT_M (the
photo is not a true ortho, so a tall roof is drawn beside its outline) and blocks with
fewer than MIN_PIXELS pixels left after the inset.

Source: City of Austin, Texas: 2025 aerial imagery (City of Austin Open Data Terms of Use; credit requested;
not endorsed by the City of Austin). The app fetches the output, not the source.

    Usage:  python scripts/outer_roofs.py [--cache DIR]     (needs numpy and pillow)
"""
import argparse
import json
import math
import os
import time
import urllib.request

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCES = [os.path.join(ROOT, "data", "outer", "east_massing.json"),
           os.path.join(ROOT, "data", "outer", "southbank_massing.json")]
OUT = os.path.join(ROOT, "data", "outer", "outer_roofs.json")
EXPORT = "https://maps.austintexas.gov/image/rest/services/MapTiled/AerialImagery_WebMercator/MapServer/export"
UA = {"User-Agent": "austin-3d-explorer bake (github.com/SimeonVarg/austin-3d-explorer)"}

M_PER_PX = 0.6          # ground metres per sampled pixel (web mercator metres are 1/cos(lat) of these; handled below)
CHUNK_PX = 1024         # one /export call
INSET_M = 1.5           # the outline shrunk by this much before sampling
MIN_PIXELS = 12
MAX_HEIGHT_M = 30.0
LAT_REF = 30.27         # the box grid is fixed (not taken from the data), so a cached box is always the same piece of ground
R = 6378137.0


def merc(lon, lat):
    return math.radians(lon) * R, math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * R


def srgb_to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def fetch(box, path):
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        return
    x0, y0, x1, y1 = box
    url = (f"{EXPORT}?bbox={x0},{y0},{x1},{y1}&bboxSR=3857&imageSR=3857&size={CHUNK_PX},{CHUNK_PX}"
           f"&format=png&f=image")
    for k in range(4):
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()
            if data[:4] == b"\x89PNG":
                open(path, "wb").write(data)
                return
        except Exception as e:  # noqa: BLE001 (the server is slow at times: try again)
            print("  retry", k + 1, e)
        time.sleep(3 * (k + 1))
    raise SystemExit("aerial export failed for " + path)


def measure(rows, cache):
    """{id: the aerial's median linear rgb x 1000 inside the inset outline} for rows {id, g: [outer ring lon/lat, ...], p90},
    and how many were too small. scripts/campus_roofs.py measures the campus file's buildings with it too."""
    k = 1 / math.cos(math.radians(LAT_REF))   # mercator metres per ground metre here
    mpp = M_PER_PX * k
    span = CHUNK_PX * mpp
    chunks = {}
    for r in rows:
        if r["p90"] > MAX_HEIGHT_M:
            continue
        pts = [merc(*p) for p in r["g"][0]]
        cx = sum(p[0] for p in pts) / len(pts)
        cy = sum(p[1] for p in pts) / len(pts)
        key = (math.floor(cx / span), math.floor(cy / span))
        chunks.setdefault(key, []).append((r, pts))
    print(len(rows), "blocks;", sum(len(v) for v in chunks.values()), "low enough;", len(chunks), "aerial boxes")

    out, n_small = {}, 0
    for i, ((ix, iy), items) in enumerate(sorted(chunks.items())):
        # the box is padded by a quarter so an outline that crosses its edge is still whole
        pad = span / 4
        x0, y0 = ix * span - pad, iy * span - pad
        x1, y1 = (ix + 1) * span + pad, (iy + 1) * span + pad
        path = os.path.join(cache, f"{x0:.1f}_{y0:.1f}_{x1:.1f}_{y1:.1f}.png")   # the box itself: a stale file can never be reused
        fetch((x0, y0, x1, y1), path)
        im = Image.open(path).convert("RGB")
        W, H = im.size
        lin = srgb_to_linear(np.asarray(im, dtype=np.float32) / 255.0)
        inset = max(1, round(INSET_M / M_PER_PX))
        for r, pts in items:
            P = [((x - x0) / (x1 - x0) * W, (y1 - y) / (y1 - y0) * H) for x, y in pts]
            c0, r0 = max(0, int(min(p[0] for p in P)) - 2), max(0, int(min(p[1] for p in P)) - 2)
            c1, r1 = min(W, int(max(p[0] for p in P)) + 3), min(H, int(max(p[1] for p in P)) + 3)
            if c1 - c0 < 3 or r1 - r0 < 3:
                n_small += 1
                continue
            mk = Image.new("L", (c1 - c0, r1 - r0), 0)
            ImageDraw.Draw(mk).polygon([(p[0] - c0, p[1] - r0) for p in P], fill=255)
            for _ in range(inset):
                mk = mk.filter(ImageFilter.MinFilter(3))
            m = np.asarray(mk) > 0
            if m.sum() < MIN_PIXELS:
                n_small += 1
                continue
            med = np.median(lin[r0:r1, c0:c1][m], axis=0)
            out[str(r["id"])] = [int(round(v * 1000)) for v in med]
        if i % 20 == 0:
            print(f"  {i + 1}/{len(chunks)} boxes, {len(out)} roofs")
    return out, n_small


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.path.join("/tmp", "outer_roofs_cache"))
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)

    rows = []
    for src in SOURCES:
        for r in json.load(open(src, encoding="utf-8"))["rows"]:
            if r.get("g") and r.get("p90"):
                rows.append(r)
    out, n_small = measure(rows, a.cache)
    L = np.array([0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] for v in out.values()]) / 1000
    doc = {
        "about": ("Roof colour of each plain block outside downtown (east_massing + southbank_massing ids): the median of the "
                  "City's 2025 aerial inside the outline (shrunk by %.1f m), as the photo's LINEAR rgb x 1000. The app makes "
                  "it albedo with the ground photo's own rule (street-look.js GROUND_LOOK). Written by scripts/outer_roofs.py."
                  % INSET_M),
        "source": "City of Austin, Texas: 2025 aerial imagery (6 inch). Not endorsed by the City of Austin.",
        "licence": "City of Austin Open Data Terms of Use: free and without restriction; credit requested",
        "max_height_m": MAX_HEIGHT_M,
        "roofs": out,
    }
    json.dump(doc, open(OUT, "w", encoding="utf-8"), separators=(",", ":"))
    print(len(out), "roofs written;", n_small, "too small; photo linear luminance 10/50/90 %:",
          np.percentile(L, [10, 50, 90]).round(3).tolist(), "->", OUT)


if __name__ == "__main__":
    main()
