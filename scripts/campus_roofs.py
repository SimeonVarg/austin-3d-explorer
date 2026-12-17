#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""campus_roofs.py -- the roof colour of the campus file's plain buildings, measured from the City's 2025 aerial.

    data/snapshots/2026-09-15/buildings.detailed.geojson   (the campus file the v2 city worker draws its plain buildings from)
    City of Austin 2025 aerial (scripts/outer_roofs.py's measure: the same fetch, inset and median)
        ->  data/campus_roofs.json   (this script's ONE output)

WHY. The opening flight ends north of campus (v2/main.js INTRO.end); on a phone the bottom third of that first still picture
is these buildings' roofs, and they drew pastel lilac, pink and peach: the worker gave each the HUE of its surveyed roof colour
('rd') at the plain roof's brightness. Set beside the aerial (24 of them in the landing area, 2026-12-17) the rd swatches are
often the wrong colour too: green on grey shingle, brown on white membrane. The outer blocks already take the aerial's own
colour (outer_roofs.json); this gives the campus file's buildings the same, so one rule (street-look.js GROUND_LOOK, via
city-worker.js photoRoof) colours every plain roof and the ground photo beside it.

Skipped (rd kept): taller than outer_roofs.MAX_HEIGHT_M (the photo is not a true ortho, so a tall roof lies beside its outline)
and outlines with too few pixels after the inset.

Source: City of Austin, Texas: 2025 aerial imagery (City of Austin Open Data Terms of Use; credit requested; not endorsed by
the City of Austin). The app fetches the output, not the source.

    Usage:  python scripts/campus_roofs.py [--cache DIR]     (needs numpy and pillow)
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import outer_roofs as O  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCE = os.path.join(ROOT, "data", "snapshots", "2026-09-15", "buildings.detailed.geojson")   # v2/city-worker.js SOURCES.campus
OUT = os.path.join(ROOT, "data", "campus_roofs.json")
DEFAULT_HEIGHT_M = 9    # city-worker.js DEFAULT_HEIGHT_M: an outline with no height


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.path.join("/tmp", "outer_roofs_cache"))
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    rows = []
    for f in json.load(open(SOURCE, encoding="utf-8"))["features"]:
        g, p = f.get("geometry"), f.get("properties") or {}
        if not g or p.get("id") is None:
            continue
        ring = g["coordinates"][0] if g["type"] == "Polygon" else g["coordinates"][0][0]
        rows.append({"id": p["id"], "g": [ring], "p90": p.get("final_height") or DEFAULT_HEIGHT_M})
    out, n_small = O.measure(rows, a.cache)
    doc = {
        "about": ("Roof colour of each plain building of the campus file (buildings.detailed.geojson ids): the median of the City's "
                  "2025 aerial inside the outline (shrunk by %.1f m), as the photo's LINEAR rgb x 1000, like data/outer/outer_roofs.json. "
                  "Written by scripts/campus_roofs.py; read by v2/city-worker.js (LOOK.CAMPUS_ROOFS)." % O.INSET_M),
        "source": "City of Austin, Texas: 2025 aerial imagery (6 inch). Not endorsed by the City of Austin.",
        "licence": "City of Austin Open Data Terms of Use: free and without restriction; credit requested",
        "max_height_m": O.MAX_HEIGHT_M,
        "roofs": out,
    }
    json.dump(doc, open(OUT, "w", encoding="utf-8"), separators=(",", ":"))
    print(len(out), "roofs written;", n_small, "too small ->", OUT)


if __name__ == "__main__":
    main()
