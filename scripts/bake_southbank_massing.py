#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""bake_southbank_massing.py -- the south bank of Lady Bird Lake, as plain blocks.

    OpenStreetMap building outlines (Overpass, or --raw FILE)
    + City of Austin building footprints 2017, where OpenStreetMap has no outline
    + data/outer/downtown_scan_2m.png (the 2021 scan, 2 m cells, already in the repo)
        ->  data/outer/southbank_massing.json   (this script's ONE output)

WHY. v2 draws plain blocks only where data/outer/downtown_massing.json has them
(the City's downtown districts, which stop at the lake) and on campus. The
owner's favourite camera looks at downtown FROM the south bank, so the bottom
of that picture (the Hyatt, One Texas Center, the Long Center, the Palmer
Events Center, the houses along Barton Springs Road) was flat aerial photo with
no buildings at all. The scan PNG already covers that ground; only the outlines
were missing.

HOW. Each outline south of the lake and outside the downtown massing gets its
levels from the scan cells inside it: the cells' heights are sorted and cut
where they jump (the same dials as bake_downtown_massing.py: a gap of 2.5 m and
6 %), each level is the union of the cells at or above its height, its top is
the median of its cells. An outline the scan sees under 20 % of gets the OSM
height or levels if it has them, else it is left out (a carport, a demolished
house). The rows use downtown_massing.json's schema, so v2/city-worker.js reads
them with the same code.

OUTLINES OSM HAS LOST. OpenStreetMap drops a building once it is pulled down
(the Statesman building by the river bend) and never had some (a long white
block on Riverside). Both still stand in the City's 2025 ground photo, so they
showed as a flat white roof with no block. So each City 2017 outline that OSM
building outlines cover under 15 % of is a row too, with the SAME scan rule
and nothing else: no scan building under it in 2021 means it was gone, and it
is left out. BAKE_CACHE=<dir> keeps the City's answer for a rerun.

Sources: OpenStreetMap contributors (ODbL 1.0); City of Austin building
footprints 2017 (City of Austin open data); Bexar & Travis Counties Lidar
2021, TxGIO StratMap (CC0 1.0). The app fetches the output, not the inputs.

    Usage:  python scripts/bake_southbank_massing.py [--raw osm.json]
"""
import argparse
import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request

import numpy as np
from shapely.geometry import LineString, Polygon, box, mapping, shape
from shapely.ops import polygonize, unary_union

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCAN = os.path.join(ROOT, "data", "outer", "downtown_scan_2m.png")
DOWNTOWN = os.path.join(ROOT, "data", "outer", "downtown_massing.json")
DISTRICTS = os.path.join(ROOT, "data", "outer", "downtown_districts.json")
KEEP_MARGIN_DEG = 0.0012   # fetch_downtown_sources.py's margin: the downtown bake owns everything inside it
OUT = os.path.join(ROOT, "data", "outer", "southbank_massing.json")

# The frame: Lamar to I-35, from the lake's south shore down to where the scan
# PNG ends (30.2514). North of LAKE_LAT only the downtown massing is used.
FRAME = dict(minlon=-97.7640, minlat=30.2500, maxlon=-97.7320, maxlat=30.2640)
OVERPASS = "https://overpass-api.de/api/interpreter"
CITY_URL = ("https://services.arcgis.com/0L95CJ0VTaxqcmED/ArcGIS/rest/services/"
            "UTILITIESCOMMUNICATION_building_footprints_2017/FeatureServer/0/query")
UA = "austin-3d-explorer bake (github.com/SimeonVarg/austin-3d-explorer)"

# ── dials (lengths in metres, shares 0..1) ──
M = {
    "min_area_m2": 12.0,        # smaller is a kiosk or a mapping slip
    "cover_scan": 0.20,         # share of the outline's cells the scan sees as building
    "gap_min_m": 2.5,           # a jump in sorted cell heights this big starts a new level...
    "gap_frac": 0.06,           # ...or this share of the height, whichever is larger
    "level_min_area_m2": 16.0,  # a level smaller than this is a vent or a sign
    "level_min_share": 0.04,    # ...or than this share of the outline
    "max_levels": 4,
    "dup_share": 0.5,           # an outline this much covered by a downtown massing row is already drawn
    "simplify_m": 1.0,
    "storey_m": 3.5,            # for an OSM building:levels with no scan
    "city_osm_share": 0.15,     # a City 2017 outline OSM covers less than this share of is one OSM does not have (more: a slice of one OSM has)
}


def overpass_buildings():
    b = "%s,%s,%s,%s" % (FRAME["minlat"], FRAME["minlon"], FRAME["maxlat"], FRAME["maxlon"])
    q = '[out:json][timeout:180];(way["building"](%s);relation["building"](%s););out tags geom;' % (b, b)
    req = urllib.request.Request(OVERPASS, data=urllib.parse.urlencode({"data": q}).encode(),
                                 headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=240) as r:
        return json.loads(r.read())


def city_outlines():
    """Every City 2017 footprint touching FRAME (the service pages at 1,000), as shapely polygons in lon/lat."""
    cache = os.environ.get("BAKE_CACHE")
    path = cache and os.path.join(cache, "southbank_city_%(minlon).4f_%(minlat).4f_%(maxlon).4f_%(maxlat).4f.json" % FRAME)
    if path and os.path.exists(path):
        feats = json.load(open(path))
    else:
        feats, offset = [], 0
        while True:
            q = {"f": "json", "where": "1=1", "outFields": "OBJECTID", "returnGeometry": "true",
                 "geometry": json.dumps({"xmin": FRAME["minlon"], "ymin": FRAME["minlat"], "xmax": FRAME["maxlon"],
                                         "ymax": FRAME["maxlat"], "spatialReference": {"wkid": 4326}}),
                 "geometryType": "esriGeometryEnvelope", "inSR": "4326", "outSR": "4326",
                 "spatialRel": "esriSpatialRelIntersects", "resultRecordCount": "1000", "resultOffset": str(offset)}
            req = urllib.request.Request(CITY_URL + "?" + urllib.parse.urlencode(q), headers={"User-Agent": UA})
            for attempt in range(5):    # the service drops a connection now and then
                try:
                    d = json.loads(urllib.request.urlopen(req, timeout=120).read())
                    break
                except OSError:
                    if attempt == 4:
                        raise
                    time.sleep(5 * (attempt + 1))
            fs = d.get("features") or []
            feats += fs
            if not d.get("exceededTransferLimit") or not fs:
                break
            offset += len(fs)
        if path:
            json.dump(feats, open(path, "w"))
    out = []
    for ft in feats:
        rings = (ft.get("geometry") or {}).get("rings") or []
        if rings and len(rings[0]) >= 4:
            out.append((ft["attributes"]["OBJECTID"], Polygon(rings[0], [r for r in rings[1:] if len(r) >= 4])))
    return out


def osm_polygons(el):
    if el["type"] == "way":
        pts = [(p["lon"], p["lat"]) for p in el.get("geometry") or []]
        return [Polygon(pts)] if len(pts) >= 4 and pts[0] == pts[-1] else []
    outers, inners = [], []
    for m in el.get("members") or []:
        pts = [(p["lon"], p["lat"]) for p in m.get("geometry") or []]
        if len(pts) >= 2:
            (inners if m.get("role") == "inner" else outers).append(LineString(pts))
    polys = list(polygonize(unary_union(outers))) if outers else []
    holes = list(polygonize(unary_union(inners))) if inners else []
    return [Polygon(p.exterior.coords, [h.exterior.coords for h in holes if p.contains(h.representative_point())])
            for p in polys]


class Scan:
    """The 2 m scan PNG and its flat frame (metres east / north of the outer box's corner)."""

    def __init__(self):
        from PIL import Image
        im = Image.open(SCAN)
        self.f = json.loads(im.info["frame"])
        self.h = np.array(im).astype(np.float32) / 10.0   # metres above ground; 0 = not building
        self.ny, self.nx = self.h.shape

    def data_box_m(self):
        """(x0, y0, x1, y1) in metres: the box of cells that hold any building. The PNG's frame is bigger than the scan that
        was rasterised into it (no data north of 30.2813, south of 30.2541, east of -97.7318) and 0 means both 'no building'
        and 'no data', so a rule that reads 0 as 'pulled down' may only do so inside this box."""
        rows = np.where((self.h > 0).any(axis=1))[0]
        cols = np.where((self.h > 0).any(axis=0))[0]
        f, c = self.f, self.f["cell_m"]
        return (f["x0_m"] + cols.min() * c, f["y_top_m"] - (rows.max() + 1) * c,
                f["x0_m"] + (cols.max() + 1) * c, f["y_top_m"] - rows.min() * c)

    def to_m(self, lon, lat):
        f = self.f
        return (lon - f["origin_lon"]) * f["m_per_deg_lon"], (lat - f["origin_lat"]) * f["m_per_deg_lat"]

    def to_ll(self, x, y):
        f = self.f
        return x / f["m_per_deg_lon"] + f["origin_lon"], y / f["m_per_deg_lat"] + f["origin_lat"]

    def poly_m(self, p):
        tr = lambda ring: [self.to_m(x, y) for x, y in ring]
        return Polygon(tr(p.exterior.coords), [tr(i.coords) for i in p.interiors])

    def poly_ll(self, p):
        tr = lambda ring: [[round(u, 6), round(v, 6)] for u, v in (self.to_ll(x, y) for x, y in ring)]
        return [tr(p.exterior.coords)] + [tr(i.coords) for i in p.interiors]

    def cells(self, pm):
        """(row, col, height) of every cell whose centre is inside pm (a polygon in metres)."""
        import shapely
        f, c = self.f, self.f["cell_m"]
        x0, y0, x1, y1 = pm.bounds
        c0 = max(0, int((x0 - f["x0_m"]) // c)); c1 = min(self.nx - 1, int((x1 - f["x0_m"]) // c))
        r0 = max(0, int((f["y_top_m"] - y1) // c)); r1 = min(self.ny - 1, int((f["y_top_m"] - y0) // c))
        if c1 < c0 or r1 < r0:
            return None
        rr, cc = np.mgrid[r0:r1 + 1, c0:c1 + 1]
        xs = f["x0_m"] + (cc + 0.5) * c
        ys = f["y_top_m"] - (rr + 0.5) * c
        inside = shapely.contains_xy(pm, xs.ravel(), ys.ravel()).reshape(xs.shape)
        return rr[inside], cc[inside], self.h[rr[inside], cc[inside]]

    def cell_box(self, r, c):
        f, s = self.f, self.f["cell_m"]
        x = f["x0_m"] + c * s; y = f["y_top_m"] - (r + 1) * s
        return box(x, y, x + s, y + s)


def tiers(hs):
    """Sorted building-cell heights -> the lower bound of each level, highest last."""
    v = np.sort(hs)
    cuts = [float(v[0])]
    for a, b in zip(v[:-1], v[1:]):
        if b - a > max(M["gap_min_m"], M["gap_frac"] * b):
            cuts.append(float(b))
    return cuts


def levels_of(scan, pm):
    got = scan.cells(pm)
    if got is None or len(got[2]) == 0:
        return None, 0.0
    rr, cc, hh = got
    cov = float((hh > 0).mean())
    if cov < M["cover_scan"]:
        return None, cov
    b = hh > 0
    area = pm.area
    a_min = max(M["level_min_area_m2"], M["level_min_share"] * area)
    lv = []
    cuts = tiers(hh[b])[:M["max_levels"]]   # the last level takes every cell above it
    for i, lo in enumerate(cuts):
        sel = b & (hh >= lo)
        top = float(np.median(hh[b & (hh >= lo) & ((hh < cuts[i + 1]) if i + 1 < len(cuts) else True)]))
        if i == 0:
            lv.append([round(top, 1), None])
            continue
        shape_m = unary_union([scan.cell_box(r, c) for r, c in zip(rr[sel], cc[sel])])
        shape_m = shape_m.intersection(pm).simplify(M["simplify_m"]).buffer(0)
        parts = [g for g in getattr(shape_m, "geoms", [shape_m]) if g.geom_type == "Polygon" and g.area >= a_min]
        if not parts or top <= lv[-1][0] + 0.5:
            continue
        lv.append([round(top, 1), [scan.poly_ll(g) for g in parts]])
    return lv, cov


def osm_height(t):
    try:
        if "height" in t:
            return float(str(t["height"]).split()[0])
        if "building:levels" in t:
            return float(t["building:levels"]) * M["storey_m"]
    except ValueError:
        pass
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", help="an Overpass answer already on disk (same query as overpass_buildings)")
    a = ap.parse_args()
    osm = json.load(open(a.raw, encoding="utf-8")) if a.raw else overpass_buildings()
    scan = Scan()

    # what is already drawn: every downtown massing outline (the districts stop at the lake)
    dt = json.load(open(DOWNTOWN, encoding="utf-8"))
    drawn = []
    for r in dt["rows"]:
        if r.get("g"):
            try:
                drawn.append(scan.poly_m(shape({"type": "Polygon", "coordinates": r["g"]}).buffer(0)))
            except Exception:  # noqa: BLE001 -- a multipolygon row
                g = shape({"type": "MultiPolygon", "coordinates": r["g"]}).buffer(0)
                drawn += [scan.poly_m(q) for q in getattr(g, "geoms", [g])]
    dist = json.load(open(DISTRICTS, encoding="utf-8"))
    downtown = unary_union([shape(r["g"]) for r in dist["rows"]]).buffer(KEEP_MARGIN_DEG)
    from shapely.strtree import STRtree
    tree = STRtree(drawn)
    f = scan.f
    scan_box = box(f["x0_m"], f["y_top_m"] - scan.ny * f["cell_m"], f["x0_m"] + scan.nx * f["cell_m"], f["y_top_m"])

    rows, n_dup, n_noscan, n_small = [], 0, 0, 0
    osm_all = []    # every OSM building outline in metres, kept or not: the City pass adds only what OSM lacks
    for el in osm["elements"]:
        t = el.get("tags") or {}
        if "building" not in t or t.get("location") == "underground" or t.get("building") in ("roof", "carport"):
            continue
        for i, p in enumerate(osm_polygons(el)):
            p = p.buffer(0)
            if p.geom_type != "Polygon" or p.is_empty:
                continue
            osm_all.append(scan.poly_m(p))
            if downtown.contains(p.centroid):
                continue
            pm = scan.poly_m(p)
            if pm.area < M["min_area_m2"] or not scan_box.contains(pm.centroid):
                continue
            hit = [drawn[j] for j in tree.query(pm)]
            if any(q.intersection(pm).area > M["dup_share"] * pm.area for q in hit):
                n_dup += 1
                continue
            lv, cov = levels_of(scan, pm)
            oh = osm_height(t)
            if lv is None:
                if oh is None:
                    n_noscan += 1
                    continue
                lv, st = [[round(oh, 1), None]], "osm"
            else:
                st = "scan"
            rid = "%s%d%s" % (el["type"][0], el["id"], "" if i == 0 else ".%d" % i)
            rows.append({"id": rid, "st": st, "cov": round(cov, 2), "p90": lv[-1][0],
                         "g": scan.poly_ll(pm.simplify(0.3)), "lv": lv})

    # City 2017 outlines OSM does not have (pulled down since, or never mapped), on the scan alone
    osm_tree = STRtree(osm_all)
    n_city, n_city_gone = 0, 0
    for oid, p in city_outlines():
        p = p.buffer(0)
        if p.geom_type != "Polygon" or p.is_empty or downtown.contains(p.centroid):
            continue
        pm = scan.poly_m(p)
        if pm.area < M["min_area_m2"] or not scan_box.contains(pm.centroid):
            continue
        if sum(osm_all[j].intersection(pm).area for j in osm_tree.query(pm)) >= M["city_osm_share"] * pm.area:
            continue
        if any(q.intersection(pm).area > M["dup_share"] * pm.area for q in [drawn[j] for j in tree.query(pm)]):
            continue
        lv, cov = levels_of(scan, pm)
        if lv is None:
            n_city_gone += 1
            continue
        n_city += 1
        rows.append({"id": "c%d" % oid, "st": "city2017+scan", "cov": round(cov, 2), "p90": lv[-1][0],
                     "g": scan.poly_ll(pm.simplify(0.3)), "lv": lv})
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from bake_east_massing import tag_roofs, tag_garages, tag_floors, tag_types, tag_landuse, fetch_landuse
    n_roofs = tag_roofs(rows, osm["elements"])     # k: 'roof' where OSM maps a roof on posts (a petrol canopy: roof only in v2)
    # k: 'parking' where an OSM parking garage covers the outline (open decks in v2), k: 'retail' where a shop does (a storefront)
    n_garages, n_shops = tag_garages(rows, osm["elements"])
    n_types = tag_types(rows, osm["elements"])     # k: church / hall / civic where OSM says so (not apartment windows)
    # ...and where OSM does not, from the City's Land Use Inventory (the east bake's box holds this frame)
    n_landuse = tag_landuse(rows, fetch_landuse((-97.7750, 30.2250, -97.6950, 30.3250)))
    n_floors = tag_floors(rows, osm["elements"])   # fl: OSM floor count where it is believable (window rows in v2)
    # pulled down since: the rows data/outer/gone.json lists (looked at on the City's aerial; see bake_east_massing.py)
    gone = os.path.join(ROOT, "data", "outer", "gone.json")
    by_eye = set(json.load(open(gone, encoding="utf-8"))["ids"]["southbank"]) if os.path.exists(gone) else set()
    n_rows = len(rows)
    rows[:] = [r for r in rows if r["id"] not in by_eye]
    rows.sort(key=lambda r: r["id"])
    with open(OUT, "w", encoding="utf-8") as fo:
        json.dump({"note": "Plain blocks south of Lady Bird Lake, outside data/outer/downtown_massing.json. Written by "
                           "scripts/bake_southbank_massing.py; read by v2/city-worker.js like downtown_massing.json.",
                   "sources": {"outlines": "OpenStreetMap contributors (ODbL 1.0), fetched %s; City of Austin building footprints "
                                           "2017 where OSM has none"
                                           % osm.get("osm3s", {}).get("timestamp_osm_base"),
                               "scan": "Bexar & Travis Counties Lidar 2021 (TxGIO StratMap), CC0 1.0, through "
                                       "data/outer/downtown_scan_2m.png"},
                   "frame": FRAME, "dials": M,
                   "counts": {"rows": len(rows), "already_downtown": n_dup, "no_scan_no_height": n_noscan,
                              "city_only": n_city, "city_only_gone_by_2021": n_city_gone, "roofs": n_roofs, "garages": n_garages,
                              "shops": n_shops, "types": n_types, "landuse": n_landuse, "floors": n_floors,
                              "gone_by_eye": n_rows - len(rows)},
                   "rows": rows}, fo, separators=(",", ":"))
    print("%d rows (%d already downtown, %d with neither scan nor height; %d City-only outlines, %d of them gone by 2021 "
          "left out) -> %s (%d KB)" % (len(rows), n_dup, n_noscan, n_city + n_city_gone, n_city_gone, OUT,
                                       os.path.getsize(OUT) // 1024))


if __name__ == "__main__":
    main()
