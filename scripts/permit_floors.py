#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""permit_floors.py -- floor counts of the buildings put up after the 2021 laser scan, from the City's building permits.

OWNS ONE OUTPUT FILE: data/outer/permit_floors.json. scripts/bake_east_massing.py reads it.

WHY. A building newer than the City's 2017 footprints gets its height from the 2021 scan (lidar_outlines.py). What was
finished after spring 2021 (Mueller's newest blocks, East Riverside, the Eastside offices) has an OpenStreetMap outline
and, for most of it, no height or floor count, so it stays flat photograph. The City records the floors of every new
building in its permit.

THE SOURCE. City of Austin "Issued Construction Permits" (data.austintexas.gov 3syk-w9eu, public domain): building
permits (" BP") for new commercial and multi-family buildings ("work_class" New, "permit_class" C-...), issued since
ISSUED_SINCE, Final or Active, with a floor count and a point. Structures other than buildings (shade canopies, signs)
are left out. The bake uses a permit only where its point lies INSIDE an outline (a permit beside one is often the
neighbour's), and takes the most floors among the permits inside (a site's sheds and garages have their own, lower).

    Usage:  python scripts/permit_floors.py
"""
import json
import os
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "outer", "permit_floors.json")
URL = "https://data.austintexas.gov/resource/3syk-w9eu.json"
ISSUED_SINCE = "2018-06-01"
BOX = (-97.80, 30.20, -97.66, 30.36)   # lon/lat: every outer massing frame


def main():
    where = ("work_class='New' AND permit_class like 'C-%%' AND number_of_floors > 0 AND issue_date > '%s' "
             "AND latitude between %s and %s AND longitude between %s and %s"
             % (ISSUED_SINCE, BOX[1], BOX[3], BOX[0], BOX[2]))
    q = urllib.parse.urlencode({"$where": where, "$limit": 50000,
                                "$select": "permit_number,permit_class,number_of_floors,status_current,latitude,longitude"})
    with urllib.request.urlopen(URL + "?" + q, timeout=120) as r:
        rows = json.load(r)
    out = []
    for p in rows:
        if not p.get("permit_number", "").endswith(" BP") or p.get("status_current") not in ("Final", "Active"):
            continue
        if "Than Bldg" in p.get("permit_class", "") or not p.get("latitude"):
            continue
        out.append([round(float(p["longitude"]), 6), round(float(p["latitude"]), 6), int(float(p["number_of_floors"])),
                    p["permit_number"].replace(" BP", ""), p["status_current"][0]])
    out.sort(key=lambda p: p[3])
    with open(OUT, "w", encoding="utf-8") as fo:
        json.dump({"note": "New-building permits (lon, lat, floors, permit number, F = final / A = active) for "
                           "scripts/bake_east_massing.py. Written by scripts/permit_floors.py.",
                   "source": "City of Austin Issued Construction Permits (data.austintexas.gov 3syk-w9eu), public domain",
                   "issued_since": ISSUED_SINCE, "box": BOX, "permits": out}, fo, separators=(",", ":"))
    print("%d permits (of %d rows) -> %s" % (len(out), len(rows), OUT))


if __name__ == "__main__":
    main()
