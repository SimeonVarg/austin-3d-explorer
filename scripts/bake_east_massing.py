#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""bake_east_massing.py -- East Austin and East Riverside (east of I-35), as plain blocks.

    City of Austin building footprints 2017 (ArcGIS feature service, the one
    scripts/bake_massing.py already reads; ELEVATION - BASE_ELEVATION = height)
        ->  data/outer/east_massing.json   (this script's ONE output)

WHY. v2 draws plain blocks only where data/outer/downtown_massing.json has them
(the downtown districts, which stop at I-35), on campus, and (studio-a/
south-bank-3d) on the south bank. Fly east over I-35 and every building is the
flat aerial photograph: warehouses, apartment blocks and churches lie on the
ground with tree crowns standing on them. The repo's 2 m scan PNG ends at
-97.729, so the heights come from the City's own 2017 footprints instead.

WHAT. Each outline in FRAME whose centre is outside the downtown districts (and
outside the south-bank bake's frame) and that has a height becomes one row in
downtown_massing.json's schema (one level, its top = the City's height). A house
(lower than SMALL_BELOW_M AND smaller than SMALL_AREA_M2, the south bank's
dials) is left out: a field of boxes read worse than the photograph's roofs.

KNOWN GAP. The footprints are from 2017: a building finished since then is not
in them and stays flat photo; one demolished since then may stand.

Source: City of Austin, building footprints 2017 (City of Austin open data).
The app fetches the output, not the source.

    Usage:  python scripts/bake_east_massing.py
"""
import json
import math
import os
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DISTRICTS = os.path.join(ROOT, "data", "outer", "downtown_districts.json")
OUT = os.path.join(ROOT, "data", "outer", "east_massing.json")
CITY_URL = ("https://services.arcgis.com/0L95CJ0VTaxqcmED/ArcGIS/rest/services/"
            "UTILITIESCOMMUNICATION_building_footprints_2017/FeatureServer/0/query")
UA = {"User-Agent": "austin-3d-explorer bake (github.com/SimeonVarg/austin-3d-explorer)"}
FT = 0.3048

# I-35 to Airport Blvd / Pleasant Valley, Oltorf (East Riverside, south of the lake) to 38th 1/2 St
FRAME = dict(minlon=-97.7450, minlat=30.2250, maxlon=-97.6950, maxlat=30.2950)
SOUTHBANK_FRAME = dict(minlon=-97.7640, minlat=30.2500, maxlon=-97.7320, maxlat=30.2640)   # bake_southbank_massing.py owns it
# I-35's east edge (data/roads.geojson, the I 35 ways: the largest longitude in each 0.005-degree band of latitude): a centre
# west of it is downtown's or campus's, never this bake's (north of downtown the highway bends east past the stadium)
I35_EAST = [[30.24, -97.73584], [30.245, -97.73455], [30.25, -97.73488], [30.255, -97.73616], [30.26, -97.73545], [30.265, -97.73386], [30.27, -97.73166], [30.275, -97.72975], [30.28, -97.72747], [30.285, -97.72409], [30.29, -97.72168], [30.295, -97.71763], [30.3, -97.71607]]
KEEP_MARGIN_DEG = 0.0012     # the downtown bake owns everything this close to its districts
TILE_DEG = 0.01

M = {
    "min_area_m2": 12.0,     # smaller is a kiosk or a mapping slip
    "min_height_m": 2.5,     # lower is a slab, a carport or a bad elevation
    "max_height_m": 120.0,   # nothing east of I-35 is taller in 2017; above is a bad elevation
    "SMALL_BELOW_M": 10.0,   # a house: lower than this ...
    "SMALL_AREA_M2": 400.0,  # ... AND smaller than this stays the photograph
}

LAT0 = 0.5 * (FRAME["minlat"] + FRAME["maxlat"])
M_LAT = 111320.0
M_LON = M_LAT * math.cos(math.radians(LAT0))


def ring_area_m2(r):
    s = 0.0
    for i in range(len(r) - 1):
        x0, y0 = r[i][0] * M_LON, r[i][1] * M_LAT
        x1, y1 = r[i + 1][0] * M_LON, r[i + 1][1] * M_LAT
        s += x0 * y1 - x1 * y0
    return abs(s) / 2


def centroid(r):
    xs = [p[0] for p in r[:-1]] or [r[0][0]]
    ys = [p[1] for p in r[:-1]] or [r[0][1]]
    return sum(xs) / len(xs), sum(ys) / len(ys)


def i35_lon(lat):
    t = I35_EAST
    if lat <= t[0][0]:
        return t[0][1]
    for (y0, x0), (y1, x1) in zip(t, t[1:]):
        if lat <= y1:
            return x0 + (x1 - x0) * (lat - y0) / (y1 - y0)
    return t[-1][1]


def inside(fr, x, y):
    return fr["minlon"] <= x <= fr["maxlon"] and fr["minlat"] <= y <= fr["maxlat"]


def point_in_ring(x, y, r):
    c = False
    j = len(r) - 1
    for i in range(len(r)):
        xi, yi = r[i]
        xj, yj = r[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi + 1e-30) + xi:
            c = not c
        j = i
    return c


def fetch(bbox):
    feats, offset = [], 0
    while True:
        p = {
            "f": "json", "where": "1=1", "outFields": "OBJECTID,ELEVATION,BASE_ELEVATION",
            "geometry": json.dumps({"xmin": bbox[0], "ymin": bbox[1], "xmax": bbox[2], "ymax": bbox[3],
                                    "spatialReference": {"wkid": 4326}}),
            "geometryType": "esriGeometryEnvelope", "inSR": "4326", "outSR": "4326",
            "spatialRel": "esriSpatialRelIntersects", "returnGeometry": "true",
            "resultRecordCount": "1000", "resultOffset": str(offset),
        }
        req = urllib.request.Request(CITY_URL + "?" + urllib.parse.urlencode(p), headers=UA)
        d = json.loads(urllib.request.urlopen(req, timeout=120).read())
        fs = d.get("features") or []
        feats.extend(fs)
        if not d.get("exceededTransferLimit") or not fs:
            return feats
        offset += len(fs)


def main():
    dist = json.load(open(DISTRICTS, encoding="utf-8"))
    # the downtown districts as plain rings, grown by the margin as a box test plus an inside test
    rings = []
    for r in dist["rows"]:
        g = r["g"]   # GeoJSON geometry
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        for poly in polys:
            rings.append(poly[0])
    dt_boxes = [(min(p[0] for p in r) - KEEP_MARGIN_DEG, min(p[1] for p in r) - KEEP_MARGIN_DEG,
                 max(p[0] for p in r) + KEEP_MARGIN_DEG, max(p[1] for p in r) + KEEP_MARGIN_DEG, r) for r in rings]

    def downtown(x, y):
        for x0, y0, x1, y1, r in dt_boxes:
            if x0 <= x <= x1 and y0 <= y <= y1:
                if point_in_ring(x, y, r):
                    return True
                # within the margin of the ring: any vertex that close
                if any(abs(p[0] - x) < KEEP_MARGIN_DEG and abs(p[1] - y) < KEEP_MARGIN_DEG for p in r):
                    return True
        return False

    seen, rows = set(), []
    n = dict(west_of_i35=0, features=0, no_height=0, too_small=0, house=0, downtown=0, southbank=0, outside=0)
    lon = FRAME["minlon"]
    while lon < FRAME["maxlon"]:
        lat = FRAME["minlat"]
        while lat < FRAME["maxlat"]:
            for f in fetch((lon, lat, min(lon + TILE_DEG, FRAME["maxlon"]), min(lat + TILE_DEG, FRAME["maxlat"]))):
                a = f["attributes"]
                oid = a.get("OBJECTID")
                if oid in seen:
                    continue
                seen.add(oid)
                n["features"] += 1
                rr = (f.get("geometry") or {}).get("rings") or []
                if not rr:
                    continue
                outer = max(rr, key=ring_area_m2)
                cx, cy = centroid(outer)
                if not inside(FRAME, cx, cy):
                    n["outside"] += 1
                    continue
                if cx <= i35_lon(cy):
                    n["west_of_i35"] += 1
                    continue
                if inside(SOUTHBANK_FRAME, cx, cy):
                    n["southbank"] += 1
                    continue
                if downtown(cx, cy):
                    n["downtown"] += 1
                    continue
                e, b = a.get("ELEVATION"), a.get("BASE_ELEVATION")
                if e is None or b is None:
                    n["no_height"] += 1
                    continue
                h = (e - b) * FT
                ar = ring_area_m2(outer)
                if ar < M["min_area_m2"] or h < M["min_height_m"] or h > M["max_height_m"]:
                    n["too_small"] += 1
                    continue
                if h < M["SMALL_BELOW_M"] and ar < M["SMALL_AREA_M2"]:
                    n["house"] += 1
                    continue
                g = [[[round(p[0], 6), round(p[1], 6)] for p in r] for r in rr]
                rows.append({"id": "e%d" % oid, "src": "city", "a": round(ar), "p90": round(h, 1),
                             "city_h": round(h, 1), "g": g, "lv": [[round(h, 1), None]]})
            lat += TILE_DEG
        lon += TILE_DEG
    rows.sort(key=lambda r: r["id"])
    with open(OUT, "w", encoding="utf-8") as fo:
        json.dump({"note": "Plain blocks east of I-35, outside data/outer/downtown_massing.json. Written by "
                           "scripts/bake_east_massing.py; read by v2/city-worker.js like downtown_massing.json.",
                   "sources": {"outlines_and_heights": "City of Austin building footprints 2017 (City of Austin open data)"},
                   "frame": FRAME, "dials": M, "counts": dict(n, rows=len(rows)), "rows": rows},
                  fo, separators=(",", ":"))
    print("%d rows; %s -> %s (%d KB)" % (len(rows), n, OUT, os.path.getsize(OUT) // 1024))


if __name__ == "__main__":
    main()
