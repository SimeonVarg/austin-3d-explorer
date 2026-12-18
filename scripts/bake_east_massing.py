#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""bake_east_massing.py -- the city around downtown and campus, as plain blocks: East Austin and East Riverside
(east of I-35), and since then north (Hyde Park to 45th St), south (Bouldin, SoCo, S Lamar) and west (Clarksville).

    City of Austin building footprints 2017 (ArcGIS feature service, the one
    scripts/bake_massing.py already reads; ELEVATION - BASE_ELEVATION = height)
        ->  data/outer/east_massing.json   (this script's ONE output)

WHY. v2 draws plain blocks only where data/outer/downtown_massing.json has them
(the downtown districts, which stop at I-35), on campus, and (studio-a/
south-bank-3d) on the south bank. Fly east over I-35 and every building is the
flat aerial photograph: warehouses, apartment blocks and churches lie on the
ground with tree crowns standing on them. The repo's 2 m scan PNG ends at
-97.729, so the heights come from the City's own 2017 footprints instead.

WHAT. Each outline in FRAME or MORE_FRAMES whose centre is outside the downtown districts
(and outside the south-bank bake's frame) and that overlaps no building the app already has
(taken_outlines: campus, downtown and south-bank blocks) and that has a height becomes one row in
downtown_massing.json's schema (one level, its top = the City's height). A house
(lower than SMALL_BELOW_M AND smaller than SMALL_AREA_M2, the south bank's
dials) is left out: a field of boxes read worse than the photograph's roofs.

SINCE 2017. An OpenStreetMap outline that 2017 City outlines cover less than half of is
newer (or was missed then). Its height is the 2021 StratMap laser scan's (roof minus the
ground around it; data/outer/lidar_outlines.json, written by scripts/lidar_outlines.py),
where the scan classed it as a building; such a building also replaces the City rows it
mostly covers (they were pulled down to build it). Where OSM's height or floors say it is
much taller than the scan saw (LIDAR_UNFINISHED), it was still being built then and the tag
is used. Without a scan height, an outline no City
outline touches uses its OSM height or floor count (OSM's other Austin heights are the
City's own import). Overture Maps was tried (its 2026-12 release) and added only 28, so it
is not used.

KNOWN GAP. What was finished after the scan (spring 2021) and carries no OSM height stays
flat photo. A building demolished since 2017 stands unless data/outer/gone.json lists it (rows checked
by eye on the City's aerial where no OSM or Overture outline covers them; Dec 17: 74 left out).

Source: City of Austin, building footprints 2017 (City of Austin open data); OpenStreetMap contributors (ODbL);
StratMap 2021 Bexar & Travis lidar (TxGIO, CC0).
The app fetches the output, not the source.

    Usage:  python scripts/bake_east_massing.py
"""
import json
import math
import os
import re
import time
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
# The other sides, where every building was flat photo too (the same rule; nothing west of I-35 here is downtown's, the
# campus file's or the south bank's: a centre inside or overlapping one of their outlines is left to them, see taken()):
#   north = north of campus and downtown to 45th St (Hyde Park, North University, the Drag's north end, Hancock, Mueller's west)
#   south = Bouldin, South Congress, South Lamar, below the south-bank frame to Oltorf
#   west  = Clarksville and Old West Austin, west of downtown's districts to MoPac, and north to 45th St (Tarrytown's east edge)
MORE_FRAMES = {
    "north": dict(minlon=-97.7650, minlat=30.2810, maxlon=-97.7000, maxlat=30.3250),   # from the scan's north data edge (30.2813)
    "south": dict(minlon=-97.7750, minlat=30.2250, maxlon=-97.7350, maxlat=30.2545),   # up to the scan's south data edge (30.2541)
    "west": dict(minlon=-97.7750, minlat=30.2500, maxlon=-97.7560, maxlat=30.3250),   # to the north frame's top (until Dec 17 30.29: the corner by MoPac was nobody's)
}
CAMPUS = os.path.join(ROOT, "data", "snapshots", "2026-09-15", "buildings.detailed.geojson")
DOWNTOWN = os.path.join(ROOT, "data", "outer", "downtown_massing.json")
SOUTHBANK = os.path.join(ROOT, "data", "outer", "southbank_massing.json")
# The part of the south-bank frame bake_southbank_massing.py really measures: its frame cut to where its scan file
# (data/outer/downtown_scan_2m.png) reaches, west edge -97.75767, south edge 30.25143. Until Dec 17 this was its whole frame,
# (-97.7640, 30.2500 to -97.7320, 30.2640), and the strip it cannot measure (South Lamar's Gibson Flats and the Alamo
# Drafthouse; the blocks just north of 30.2514 on South Congress) was nobody's: flat photo. A centre in the thin seam is
# safe both ways: taken() drops an outline that overlaps one of the south bank's.
# Later on Dec 17: the scan file's frame is bigger than its DATA (no data north of 30.2813, south of 30.2541, east of -97.7318;
# 0 there reads as 'no building'), so the south edge moved up to the data edge, the north and south frames reach it, and the
# 'scan decides' rule below uses the data box. Before, the Dobie mall block on Guadalupe at 21st (a 2017 outline, standing in
# the 2025 aerial) was read as pulled down, and the south bank's blocks between 30.2515 and 30.2541 were nobody's.
REST_SHARE = 0.5        # rest_of(): the drawn outlines may cover at most this share of a taken outline
REST_GAP_M = 1.5        # ...and their edges are pushed out by this much before the rest is cut (no shared wall twice)
SOUTHBANK_FRAME = dict(minlon=-97.7577, minlat=30.2545, maxlon=-97.7320, maxlat=30.2640)   # bake_southbank_massing.py owns it
# I-35's east edge (data/roads.geojson, the I 35 ways: the largest longitude in each 0.005-degree band of latitude): a centre
# west of it is downtown's or campus's, never this bake's (north of downtown the highway bends east past the stadium)
I35_EAST = [[30.24, -97.73584], [30.245, -97.73455], [30.25, -97.73488], [30.255, -97.73616], [30.26, -97.73545], [30.265, -97.73386], [30.27, -97.73166], [30.275, -97.72975], [30.28, -97.72747], [30.285, -97.72409], [30.29, -97.72168], [30.295, -97.71763], [30.3, -97.71607]]
KEEP_MARGIN_DEG = 0.0012     # the downtown bake owns everything this close to its districts
TILE_DEG = 0.01
OVERPASS = "https://overpass-api.de/api/interpreter"
OSM_SLICES = 8      # Overpass is asked in this many bands of latitude
LIDAR = os.path.join(ROOT, "data", "outer", "lidar_outlines.json")   # scripts/lidar_outlines.py owns it
LIDAR_CITY = os.path.join(ROOT, "data", "outer", "lidar_city.json")   # scripts/lidar_city.py owns it
CITY_SCAN_DIFF_M = 5.0    # a 2017 City block whose 2021 scan roof differs by more than this takes the scan's height ...
CITY_SCAN_UNIFORM = 0.7   # ... where its roof is one height (scan p50 at least this share of p90; else it is a podium + tower)
PERMITS = os.path.join(ROOT, "data", "outer", "permit_floors.json")   # scripts/permit_floors.py owns it
GONE = os.path.join(ROOT, "data", "outer", "gone.json")   # written by hand: outlines that no longer stand (looked at)
LIDAR_UNFINISHED = 0.6   # a scan height under this share of the OSM height/floors = not finished when it was flown
OSM_STOREY_M = 3.3   # an OSM outline with floors and no height: this many metres a floor (+1 m of roof)

M = {
    "min_area_m2": 12.0,     # smaller is a kiosk or a mapping slip
    "min_height_m": 2.5,     # lower is a slab, a carport or a bad elevation
    "max_height_m": 120.0,   # nothing east of I-35 is taller in 2017; above is a bad elevation
    "SMALL_BELOW_M": 10.0,   # a house: lower than this ...
    "SMALL_AREA_M2": 400.0,  # ... AND smaller than this stays the photograph
    "REST_MIN_M2": 400.0,    # a taken outline's undrawn part stands only if at least this big (rest_of())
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
        for attempt in range(5):         # the service drops a connection now and then
            try:
                d = json.loads(urllib.request.urlopen(req, timeout=120).read())
                break
            except OSError:
                if attempt == 4:
                    raise
                time.sleep(5 * (attempt + 1))
        fs = d.get("features") or []
        feats.extend(fs)
        if not d.get("exceededTransferLimit") or not fs:
            return feats
        offset += len(fs)


def fetch_frame(fr):
    """Every footprint touching the frame, in TILE_DEG squares (the service pages at 1,000). BAKE_CACHE=<dir> keeps the
    raw answers, so a second run with other dials does not ask the City again."""
    cache = os.environ.get("BAKE_CACHE")
    out, lon = [], fr["minlon"]
    while lon < fr["maxlon"] - 1e-9:
        lat = fr["minlat"]
        while lat < fr["maxlat"] - 1e-9:
            box = (round(lon, 4), round(lat, 4), round(min(lon + TILE_DEG, fr["maxlon"]), 4), round(min(lat + TILE_DEG, fr["maxlat"]), 4))
            path = cache and os.path.join(cache, "fp_%s.json" % "_".join("%.4f" % v for v in box))
            if path and os.path.exists(path):
                fs = json.load(open(path))
            else:
                fs = fetch(box)
                if path:
                    json.dump(fs, open(path, "w"))
            out.extend(fs)
            lat += TILE_DEG
        lon += TILE_DEG
    return out


def osm_height(t):
    """metres: the height tag, else floors x OSM_STOREY_M (+ a roof). None = neither."""
    try:
        return float(str(t["height"]).split(";")[0].replace("m", "").strip())
    except (KeyError, ValueError):
        pass
    try:
        return float(str(t["building:levels"]).split(";")[0]) * OSM_STOREY_M + 1.0
    except (KeyError, ValueError):
        return None


def fetch_osm():
    """Every OpenStreetMap building way in the frames' box, with its outline and tags (ways only: the few relations in these
    frames are big old buildings the City already has). Asked in OSM_SLICES bands of latitude, each retried with backoff (the
    public server turns a big query away when it is busy)."""
    fr = [FRAME] + list(MORE_FRAMES.values())
    box = (min(f["minlat"] for f in fr), min(f["minlon"] for f in fr), max(f["maxlat"] for f in fr), max(f["maxlon"] for f in fr))
    cache = os.environ.get("BAKE_CACHE")
    path = cache and os.path.join(cache, "osm_all_%s.json" % "_".join("%.4f" % v for v in box))
    if path and os.path.exists(path):
        return json.load(open(path))
    els, step = {}, (box[2] - box[0]) / OSM_SLICES
    for k in range(OSM_SLICES):
        b = (box[0] + k * step, box[1], box[0] + (k + 1) * step, box[3])
        q = '[out:json][timeout:180];way["building"](%f,%f,%f,%f);out tags geom;' % b
        req = urllib.request.Request(OVERPASS, data=urllib.parse.urlencode({"data": q}).encode(), headers=UA)
        for wait in (5, 15, 40, 90, 180, None):
            try:
                for e in json.loads(urllib.request.urlopen(req, timeout=240).read())["elements"]:
                    els[e["id"]] = e
                break
            except (OSError, ValueError):
                if wait is None:
                    raise
                time.sleep(wait)
    els = list(els.values())
    if path:
        json.dump(els, open(path, "w"))
    return els


def osm_candidates(frames, city_rings):
    """The OpenStreetMap outlines that may be newer than the City's 2017 set: (way, ring, frame, cover), where cover is the
    share of the outline's area under 2017 City outlines. An outline at least half covered is the City's and is not listed."""
    from shapely.geometry import Polygon
    from shapely.strtree import STRtree
    city = []
    for r in city_rings:
        try:
            city.append(Polygon(r).buffer(0))
        except (ValueError, TypeError):
            pass
    tree = STRtree(city)
    out = []
    for w in fetch_osm():
        ring = [[p["lon"], p["lat"]] for p in w.get("geometry") or []]
        if len(ring) < 4 or ring[0] != ring[-1]:
            continue
        cx, cy = centroid(ring)
        fr = next(((k, f) for k, f in frames if inside(f, cx, cy)), None)
        if not fr:
            continue
        try:
            P = Polygon(ring).buffer(0)
        except (ValueError, TypeError):
            continue
        if P.is_empty:
            continue
        cover = sum(P.intersection(city[i]).area for i in tree.query(P)) / P.area
        if cover < 0.5:
            out.append((w, ring, fr, cover))
    return out


GARAGE_MIN_OVERLAP = 0.3   # a row is a garage when an OSM parking building covers this share of its outline


def is_parking(t):
    """An OSM building way's tags say it is a parking garage."""
    return t.get("building") in ("parking", "garage_multi", "carport_multi") or t.get("parking") in ("multi-storey", "multistorey") \
        or (t.get("amenity") == "parking" and "building" in t)


def is_shop(t):
    """An OSM building way's tags say it is a shop or a store (a strip of shops, a supermarket, a big box)."""
    return t.get("building") in ("retail", "supermarket", "kiosk") or bool(t.get("shop"))


# Not homes: the OSM building types that are not drawn as apartment window rows (k: 'church' tall windows in one high storey,
# k: 'hall' a warehouse's high window band, k: 'civic' a school's, office's or hospital's tall storeys and wide windows).
# A rule by size alone was tried first and dropped: of 55 OSM-typed outer blocks over 1,500 m2 and under 10 m, 15 are apartments.
CHURCH_TYPES = ("church", "chapel", "cathedral", "religious", "mosque", "synagogue", "temple")
HALL_TYPES = ("warehouse", "industrial", "manufacture", "hangar", "storage")
CIVIC_TYPES = ("school", "university", "college", "kindergarten", "government", "public", "civic", "hospital", "office",
               "commercial", "fire_station", "library")
CIVIC_AMENITIES = ("school", "college", "university", "hospital", "library", "townhall", "fire_station", "police")


CHURCH_MAX_M = 20.0   # a taller "church" is a tower or a campus of buildings (Hyde Park Baptist, 48 m): it keeps the windows of its height


def is_church(t):
    return t.get("building") in CHURCH_TYPES or t.get("amenity") == "place_of_worship"


def is_hall(t):
    return t.get("building") in HALL_TYPES


def is_civic(t):
    """Not where people sleep: a hotel typed 'commercial' and a college's residence hall typed 'university' stay homes."""
    if t.get("tourism") in ("hotel", "motel", "hostel", "apartment", "guest_house") or re.search(r"residen|dorm", t.get("name", ""), re.I):
        return False
    return t.get("building") in CIVIC_TYPES or t.get("amenity") in CIVIC_AMENITIES


# The City's Land Use Inventory (every parcel coded by its main buildings) types the blocks OpenStreetMap does not, with the same
# kinds. Scored against the OSM types on the blocks both have (2026-12-17): City office/government/educational/hospital/cultural
# -> 'civic' is a non-home 89 % of the time (61 % exactly civic; most misses are churches and garages, also not homes); City
# commercial -> 'retail' 74 % exactly (6 % homes); meeting and assembly -> 'church' 78 %. City warehousing/industrial -> a warehouse
# was right on 4 of 15 and is not used.
LANDUSE_URL = ("https://services.arcgis.com/0L95CJ0VTaxqcmED/ArcGIS/rest/services/PLANNINGCADASTRE_land_use_inventory/"
               "FeatureServer/0/query")
LANDUSE_KIND = {400: "civic", 620: "civic", 630: "civic", 640: "civic", 680: "civic", 300: "retail", 650: "church"}
LANDUSE_MIN_OVERLAP = 0.5   # the parcel must hold this share of the block's outline
RETAIL_MAX_M = 14.0         # a taller 'commercial' block is an office or a hotel: civic windows, not a shopfront


def fetch_landuse(box):
    """The Land Use Inventory parcels touching box (minlon, minlat, maxlon, maxlat) as GeoJSON features with LAND_USE, paged by
    2,000. BAKE_CACHE=<dir> keeps them."""
    cache = os.environ.get("BAKE_CACHE")
    path = cache and os.path.join(cache, "landuse_%s.json" % "_".join("%.4f" % v for v in box))
    if path and os.path.exists(path):
        return json.load(open(path))["features"]
    feats, off = [], 0
    while True:
        q = {"where": "1=1", "geometry": "%f,%f,%f,%f" % box, "geometryType": "esriGeometryEnvelope", "inSR": 4326,
             "spatialRel": "esriSpatialRelIntersects", "outFields": "LAND_USE,GENERAL_LAND_USE", "returnGeometry": "true",
             "outSR": 4326, "geometryPrecision": 6, "resultOffset": off, "resultRecordCount": 2000, "f": "geojson"}
        for wait in (5, 20, 60, None):
            try:
                d = json.loads(urllib.request.urlopen(LANDUSE_URL + "?" + urllib.parse.urlencode(q), timeout=120).read())
                break
            except (OSError, ValueError):
                if wait is None:
                    raise
                time.sleep(wait)
        fs = d.get("features", [])
        feats += fs
        off += len(fs)
        if len(fs) < 2000 and not d.get("properties", {}).get("exceededTransferLimit"):
            break
    if path:
        json.dump({"type": "FeatureCollection", "features": feats}, open(path, "w"))
    return feats


def tag_landuse(rows, parcels):
    """k: 'civic' / 'retail' / 'church' from the City's land use on the rows still untagged after the OSM tags (OSM first: it names
    the building, the City only the parcel). Returns {kind: how many}."""
    from shapely.geometry import Polygon, shape
    from shapely.strtree import STRtree
    polys, codes = [], []
    for f in parcels:
        code = LANDUSE_KIND.get((f.get("properties") or {}).get("LAND_USE"))
        if not code or not f.get("geometry"):
            continue
        try:
            g = shape(f["geometry"])
        except (ValueError, TypeError, AttributeError):
            continue
        if g.is_valid and g.area > 0:
            polys.append(g)
            codes.append(code)
    n = {"civic": 0, "retail": 0, "church": 0}
    if not polys:
        return n
    tree = STRtree(polys)
    for r in rows:
        if r.get("k"):
            continue
        p = Polygon(r["g"][0])
        if not p.is_valid or p.area <= 0:
            continue
        for i in tree.query(p):
            if polys[i].intersection(p).area >= LANDUSE_MIN_OVERLAP * p.area:
                k, h = codes[i], r.get("p90") or 0
                if (k == "retail" and h > RETAIL_MAX_M) or (k == "church" and h > CHURCH_MAX_M):
                    k = "civic"
                r["k"] = k
                n[k] += 1
                break
    return n


def tag_types(rows, osm):
    """k: 'hotel', 'church', 'hall', 'civic' on the untagged rows an OSM building of that type covers (after garages and shops, in this order).
    Returns {kind: how many}."""
    # a hotel (OSM tourism=hotel...) keeps the windows of its height: k 'hotel' has no class of its own in v2, and it keeps the
    # City's land use (its parcel is 'commercial') from giving it a shopfront or office windows
    n = {"hotel": tag_kind(rows, osm, lambda t: t.get("tourism") in ("hotel", "motel", "hostel"), "hotel"),
         "church": tag_kind(rows, osm, is_church, "church")}
    for r in rows:
        if r.get("k") == "church" and (r.get("p90") or 0) > CHURCH_MAX_M:
            del r["k"]
            n["church"] -= 1
    n["hall"], n["civic"] = tag_kind(rows, osm, is_hall, "hall"), tag_kind(rows, osm, is_civic, "civic")
    return n


def tag_kind(rows, osm, test, kind, share=GARAGE_MIN_OVERLAP):
    """k: kind on each untagged row whose outline an OpenStreetMap building that passes test covers by share or more.
    Returns how many."""
    from shapely.geometry import Polygon
    from shapely.strtree import STRtree
    polys = []
    for w in osm:
        g = w.get("geometry")
        if g and len(g) >= 4 and test(w.get("tags", {})):
            p = Polygon([(q["lon"], q["lat"]) for q in g])
            if p.is_valid and p.area > 0:
                polys.append(p)
    if not polys:
        return 0
    tree, n = STRtree(polys), 0
    for r in rows:
        if r.get("k"):
            continue
        p = Polygon(r["g"][0])
        if not p.is_valid or p.area <= 0:
            continue
        if any(polys[i].intersection(p).area >= share * p.area for i in tree.query(p)):
            r["k"] = kind
            n += 1
    return n


FLOORS_MIN_OVERLAP = 0.5      # a row takes an OSM building's floor count when that building covers this share of its outline
FLOORS_STOREY_M = (2.6, 6.0)  # ...and only when the row's height over that count is a believable storey (else the count is wrong)


def tag_floors(rows, osm):
    """fl: the floor count OpenStreetMap records (building:levels) on each row an OSM building with one covers by FLOORS_MIN_OVERLAP,
    when p90 / fl is a believable storey (v2/city-worker.js then draws that many window rows, not a count guessed from the height).
    Returns how many."""
    from shapely.geometry import Polygon
    from shapely.strtree import STRtree
    polys, levels = [], []
    for w in osm:
        g, lv = w.get("geometry"), w.get("tags", {}).get("building:levels")
        try:
            lv = int(float(lv))
        except (TypeError, ValueError):
            continue
        if g and len(g) >= 4 and lv >= 1:
            p = Polygon([(q["lon"], q["lat"]) for q in g])
            if p.is_valid and p.area > 0:
                polys.append(p); levels.append(lv)
    if not polys:
        return 0
    tree, n = STRtree(polys), 0
    for r in rows:
        p = Polygon(r["g"][0])
        if not p.is_valid or p.area <= 0 or not r.get("p90"):
            continue
        for i in tree.query(p):
            if polys[i].intersection(p).area >= FLOORS_MIN_OVERLAP * p.area:
                if FLOORS_STOREY_M[0] <= r["p90"] / levels[i] <= FLOORS_STOREY_M[1]:
                    r["fl"] = levels[i]
                    n += 1
                break
    return n


# A roof on posts (petrol station canopies, park shelters, solar car ports): OSM building=roof. Only a roof the map DESCRIBES
# (a height, or what it is for) counts out here: checked against the City's aerial on 2026-12-18, all 10 described roofs over
# outer rows are canopies, while the 3 bare ones (building=roof, layer=1, nothing else) cover whole buildings with rooftop units.
ROOF_MIN_SHARE = 0.6   # ...and it must cover this share of the row (a shop with a canopy over its forecourt stays a shop)
ROOF_SAYS = ("height", "amenity", "power", "shelter_type")


def is_described_roof(t):
    return t.get("building") == "roof" and any(t.get(k) for k in ROOF_SAYS)


def tag_roofs(rows, osm):
    """k: 'roof' on each row a described OSM roof on posts covers (v2/city-worker.js draws only the roof, with an underside).
    Runs before the garages and shops: a petrol station's shop tag also covers its canopy. Returns how many."""
    return tag_kind(rows, osm, is_described_roof, "roof", ROOF_MIN_SHARE)


def tag_garages(rows, osm=None):
    """k: 'parking' on each row an OpenStreetMap parking garage covers (v2/city-worker.js draws open garage decks, not apartment
    windows), then k: 'retail' on each row a shop or store covers (a storefront under a blank wall). Returns (garages, shops)."""
    osm = osm if osm is not None else fetch_osm()
    return tag_kind(rows, osm, is_parking, "parking"), tag_kind(rows, osm, is_shop, "retail")


def lidar_heights():
    """{OSM way id: metres} from data/outer/lidar_outlines.json (scripts/lidar_outlines.py): the 2021 scan's roof minus the
    ground around it, only where the scan classed most of the outline as building (else it was not built yet, or is trees)."""
    if not os.path.exists(LIDAR):
        return {}
    out = {}
    for k, v in json.load(open(LIDAR, encoding="utf-8"))["outlines"].items():
        if v.get("used") == "bldg" and v.get("p90") is not None:
            out[int(k)] = v["p90"]
    return out


def permit_height():
    """A function ring -> metres or None, from data/outer/permit_floors.json (scripts/permit_floors.py): the most floors among
    the City's new-building permits whose point lies inside the outline, x OSM_STOREY_M (+ a roof), as an OSM floor count."""
    if not os.path.exists(PERMITS):
        return lambda ring: None
    from shapely.geometry import Polygon, Point
    from shapely.strtree import STRtree
    pp = json.load(open(PERMITS, encoding="utf-8"))["permits"]
    pts = [Point(p[0], p[1]) for p in pp]
    tree = STRtree(pts)

    def h(ring):
        P = Polygon(ring).buffer(0)
        fl = [pp[i][2] for i in tree.query(P) if P.contains(pts[i])]
        return max(fl) * OSM_STOREY_M + 1.0 if fl else None
    return h


def taken_outlines():
    """A test: does this outline overlap a building the app already draws from another file (the campus outlines, downtown's
    and the south bank's blocks)? Overlap = its centre or a corner inside one of theirs, or the centre of one of theirs inside
    it. The city worker drops a row whose centre is inside a campus outline, but a City outline drawn a few metres off the
    campus one would stand beside it as a double."""
    rings = []
    for f in json.load(open(CAMPUS, encoding="utf-8"))["features"]:
        g = f.get("geometry")
        if g:
            for poly in (g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]):
                rings.append(poly[0])
    for path in (DOWNTOWN, SOUTHBANK):
        for r in json.load(open(path, encoding="utf-8")).get("rows", []):
            g = r.get("g")
            if not g:
                continue
            c = g["coordinates"] if isinstance(g, dict) else g
            polys = c if isinstance(c[0][0][0], list) else [c]
            for poly in polys:
                rings.append(poly[0])
    t = overlap_test(rings)
    t.rings = rings
    return t


def overlap_test(rings):
    """taken(outline) for a list of rings: its centre or a corner inside one of them, or one's centre inside it."""
    G, grid = 0.002, {}
    for r in rings:
        xs, ys = [p[0] for p in r], [p[1] for p in r]
        item = (min(xs), min(ys), max(xs), max(ys), r, centroid(r))
        for i in range(int(math.floor(item[0] / G)), int(math.floor(item[2] / G)) + 1):
            for j in range(int(math.floor(item[1] / G)), int(math.floor(item[3] / G)) + 1):
                grid.setdefault((i, j), []).append(item)

    def taken(outer):
        xs, ys = [p[0] for p in outer], [p[1] for p in outer]
        x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
        cx, cy = centroid(outer)
        near = {}
        for i in range(int(math.floor(x0 / G)), int(math.floor(x1 / G)) + 1):
            for j in range(int(math.floor(y0 / G)), int(math.floor(y1 / G)) + 1):
                for it in grid.get((i, j), ()):
                    near[id(it)] = it
        for bx0, by0, bx1, by1, r, (rx, ry) in near.values():
            if bx1 < x0 or bx0 > x1 or by1 < y0 or by0 > y1:
                continue
            if point_in_ring(cx, cy, r) or point_in_ring(rx, ry, outer) or any(point_in_ring(p[0], p[1], r) for p in outer[:-1]):
                return True
        return False
    return taken


def replaced_rows(ring, rows):
    """ids of the City rows whose outline lies at least half inside this outline, or whose vertex mean does"""
    from shapely.geometry import Polygon
    P = Polygon(ring).buffer(0)
    out = set()
    x0, y0, x1, y1 = P.bounds
    for r in rows:
        if r["src"] not in ("city", "city21"):
            continue
        g = r["g"][0]
        if max(p[0] for p in g) < x0 or min(p[0] for p in g) > x1 or max(p[1] for p in g) < y0 or min(p[1] for p in g) > y1:
            continue
        try:
            Q = Polygon(r["g"][0]).buffer(0)
        except (ValueError, TypeError):
            continue
        if point_in_ring(*centroid(g), ring) or (Q.area > 0 and P.intersection(Q).area >= 0.5 * Q.area):
            out.add(r["id"])
    return out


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

    taken = taken_outlines()

    seen, rows, city_rings = set(), [], []
    n = dict(west_gone=0, west_scan=0, features=0, no_height=0, too_small=0, house=0, downtown=0, southbank=0, outside=0, taken=0,
             scan_corrected=0, taken_rest=0, scan_height=0)
    scan = json.load(open(LIDAR_CITY, encoding="utf-8"))["blocks"] if os.path.exists(LIDAR_CITY) else {}
    frames = [("east", FRAME)] + list(MORE_FRAMES.items())

    # West of I-35 nothing is left out for being west of I-35 any more. Until Dec 17 the east frame dropped such a centre as
    # downtown's or campus's, and since every outline was judged only in the first frame that holds it, that also dropped it
    # from the south and north frames: the blocks between downtown's districts and I-35 (Waterloo Park, the medical district),
    # South Congress below the south bank and the blocks round campus that the campus file does not have were nobody's.
    # downtown() and taken() still give downtown's and campus's own outlines to them, and a Blender model hides any plain block
    # it stands over. Where the repo's 2 m scan reaches (data/outer/downtown_scan_2m.png, to -97.729), such an outline takes
    # its levels from the 2021 scan, the south bank's rule: no scan building under it in 2021 = gone (the old Brackenridge
    # hospital on Red River is a 52 m 2017 outline and a vacant lot in the scan). Only in the strip no other frame holds:
    # the north, south and west frames keep the City heights, as all their neighbours do.
    import bake_southbank_massing as SB
    from shapely.geometry import Polygon as _Poly
    sb_scan = SB.Scan()
    _box = sb_scan.data_box_m()   # where the scan has data (its PNG frame is bigger: 0 there is 'no data', not 'no building')

    def scan_levels(cx, cy, outer):
        """None = not this rule's (east of I-35, or the scan does not reach); else (levels or None if gone, cover)"""
        if cx > i35_lon(cy) or any(inside(f, cx, cy) for f in MORE_FRAMES.values()):
            return None              # east of I-35, or a frame of its own (the City heights, as all its neighbours)
        if not all(_box[0] + 4 <= x <= _box[2] - 4 and _box[1] + 4 <= y <= _box[3] - 4
                   for x, y in (sb_scan.to_m(*p) for p in outer)):
            return None              # the scan must hold the whole outline: cut cells at its edge read as "gone"
        try:
            pm = sb_scan.poly_m(_Poly(outer).buffer(0))
        except (ValueError, TypeError, AttributeError):
            return None
        return SB.levels_of(sb_scan, pm)

    # A big outline that only touches a building another file draws (taken() is true for a shared corner) loses all of it: a
    # 10,000 m2 City block on South 1st by Barton Springs Road lay flat under two small south-bank buildings at its corner.
    # Where the drawn ones cover less than REST_SHARE of it, the part they do not cover (less a REST_GAP_M seam, so no wall
    # is drawn twice) stands at its own height. Never in downtown's districts (their bake judges those).
    from shapely.strtree import STRtree
    from shapely.ops import unary_union
    _drawn = []
    for r in taken.rings:
        try:
            q = sb_scan.poly_m(_Poly(r)).buffer(0)
        except (ValueError, TypeError, AttributeError):
            continue
        if q.area > 1:
            _drawn.append(q)
    _tree = STRtree(_drawn)

    def rest_of(outer):
        """[[ring], ...] (lon/lat) of the outline less every drawn outline it touches, or None"""
        try:
            pm = sb_scan.poly_m(_Poly(outer)).buffer(0)
        except (ValueError, TypeError, AttributeError):
            return None
        near = [_drawn[i] for i in _tree.query(pm)]
        if not near or pm.area < M["REST_MIN_M2"]:
            return None
        cut = unary_union([q.buffer(REST_GAP_M) for q in near])
        if cut.intersection(pm).area > REST_SHARE * pm.area:
            return None
        rest = pm.difference(cut)
        parts = [g for g in getattr(rest, "geoms", [rest]) if g.geom_type == "Polygon" and g.area >= M["REST_MIN_M2"]]
        if not parts:
            return None
        big = max(parts, key=lambda g: g.area)
        return [sb_scan.poly_ll(big.simplify(0.3))[0]]

    # downtown's bake measures its districts in the same scan file, so it can only judge a centre inside the scan's DATA. Two of
    # its districts reach past it (Rainey Street runs down to the lake below 30.2541, the north ones pass 30.2813): until Dec 17 a
    # centre there was left to downtown, which has no unit for it, and was nobody's (a 47 m 2017 City block on the lake by I-35, below Rainey Street).
    def downtown_judges(x, y):
        if not downtown(x, y):
            return False
        mx, my = sb_scan.to_m(x, y)
        return _box[0] + 4 <= mx <= _box[2] - 4 and _box[1] + 4 <= my <= _box[3] - 4

    def keep(name, fr, cx, cy, outer, h):
        """None = a row; else the reason it is left out (the same rules for both sources)"""
        if inside(SOUTHBANK_FRAME, cx, cy):
            return "southbank"
        if downtown_judges(cx, cy):
            return "downtown"
        if taken(outer):
            return "taken"
        if h is None:
            return "no_height"
        ar = ring_area_m2(outer)
        if ar < M["min_area_m2"] or h < M["min_height_m"] or h > M["max_height_m"]:
            return "too_small"
        if h < M["SMALL_BELOW_M"] and ar < M["SMALL_AREA_M2"]:
            return "house"
        return None

    def row(rid, src, rr, h):
        g = [[[round(p[0], 6), round(p[1], 6)] for p in r] for r in rr]
        return {"id": rid, "src": src, "a": round(ring_area_m2(rr[0])), "p90": round(h, 1),
                (src + "_h"): round(h, 1), "g": g, "lv": [[round(h, 1), None]]}

    def scan_row(rid, rr, lv):
        g = [[[round(p[0], 6), round(p[1], 6)] for p in r] for r in rr]
        return {"id": rid, "src": "scan21", "a": round(ring_area_m2(rr[0])), "p90": lv[-1][0], "g": g, "lv": lv}

    for name, fr in frames:
        for f in fetch_frame(fr):
            a = f["attributes"]
            oid = a.get("OBJECTID")
            if oid in seen:
                continue
            rr = (f.get("geometry") or {}).get("rings") or []
            if not rr:
                continue
            outer = max(rr, key=ring_area_m2)
            cx, cy = centroid(outer)
            if not inside(fr, cx, cy):
                continue                      # another frame's (or nobody's): counted there
            seen.add(oid)
            n["features"] += 1
            city_rings.append(outer)
            e, b = a.get("ELEVATION"), a.get("BASE_ELEVATION")
            h, src = (None if e is None or b is None else (e - b) * FT), "city"
            sc = scan.get("e%d" % oid)
            if h is not None and sc and sc.get("p90") is not None and sc["p50"] >= CITY_SCAN_UNIFORM * sc["p90"] \
                    and abs(sc["p90"] - h) > CITY_SCAN_DIFF_M:
                h, src = sc["p90"], "city21"      # the 2021 scan's roof (the 2017 height was off, or it was rebuilt lower)
                n["scan_corrected"] += 1
            elif h is None and sc and sc.get("p90") is not None \
                    and sc["p50"] >= CITY_SCAN_UNIFORM * sc["p90"]:
                h, src = sc["p90"], "city21"      # no 2017 height at all (33 outlines over 400 m2): the 2021 scan's roof
                #                                   (a p90 exists only where the scan classed enough points inside as building)
                n["scan_height"] += 1
            why = keep(name, fr, cx, cy, outer, h)
            if why == "taken" and h is not None and M["min_height_m"] <= h <= M["max_height_m"] and not downtown_judges(cx, cy):
                part = rest_of(outer)
                if part:
                    n["taken_rest"] += 1
                    rows.append(row("e%d" % oid, src, part, h))
                    continue
            if why:
                n[why] += 1
                continue
            sl = scan_levels(cx, cy, outer)
            if sl is not None:
                if not sl[0]:
                    n["west_gone"] += 1          # west of I-35, no building in the 2021 scan: pulled down
                    continue
                n["west_scan"] += 1
                rows.append(scan_row("e%d" % oid, [outer] + [r for r in rr if r is not outer], sl[0]))
                continue
            rows.append(row("e%d" % oid, src, [outer] + [r for r in rr if r is not outer], h))

    # Buildings finished since 2017: an OpenStreetMap outline that 2017 City outlines cover less than half of. Its height is
    # the 2021 laser scan's where the scan saw a building there (data/outer/lidar_outlines.json), else the OSM height or floor
    # count if no City outline touches it at all (a partly covered outline with only a tag is not trusted over the City's).
    # A lidar building also takes the place of the City rows it mostly covers: they were pulled down to build it. Finished after
    # the scan, with no OSM height: the floors of a City new-building permit inside the outline (data/outer/permit_floors.json),
    # trusted like the scan (it stands even where a 2017 City outline touches it, and replaces the City rows it mostly covers).
    lid = lidar_heights()
    permit = permit_height()
    city_has = overlap_test(city_rings)
    o = dict(features=0, lidar=0, tag=0, replaced=0, city_has=0, no_height=0, too_small=0, house=0, downtown=0, southbank=0,
             west_gone=0, west_scan=0, taken=0, permit=0)
    gone = set()
    for w, ring, fr, cover in osm_candidates(frames, city_rings):
        o["features"] += 1
        h, src = lid.get(w["id"]), "lidar21"
        tag = osm_height(w.get("tags") or {})
        src_tag = "osm"
        if tag is None:
            tag, src_tag = permit(ring), "permit"   # finished after the scan: the floors its permit gives
        if h is not None and tag is not None and h < LIDAR_UNFINISHED * tag:
            h = None                   # still being built in spring 2021 (the tag is newer than the flight)
        if h is None and src_tag == "permit" and tag is not None:
            h, src = tag, "permit"         # a new-building permit since 2017 inside it: the City outline it touches was pulled down
        if h is None:
            if city_has(ring):
                o["city_has"] += 1
                continue
            h, src = tag, src_tag
        cx, cy = centroid(ring)
        why = keep(fr[0], fr[1], cx, cy, ring, h)
        if why:
            o[why] += 1
            continue
        sl = scan_levels(cx, cy, ring)
        if sl is not None:
            if not sl[0]:
                o["west_gone"] += 1
                continue
            o["west_scan"] += 1
            if cover > 0:
                gone |= replaced_rows(ring, rows)
            rows.append(scan_row("o%d" % w["id"], [ring], sl[0]))
            continue
        o[{"lidar21": "lidar", "osm": "tag"}.get(src, src)] += 1
        if src in ("lidar21", "permit") and cover > 0:
            gone |= replaced_rows(ring, rows)
        rows.append(row("o%d" % w["id"], src, [ring], h))
    if gone:
        rows[:] = [r for r in rows if r["id"] not in gone]
    o["replaced"] = len(gone)
    n["osm"] = o
    # Pulled down since 2017 or 2021: the rows data/outer/gone.json lists, each looked at on the City's aerial (no data separates
    # them: OSM never had most of these outlines, and the 2021 scan saw them standing). One stood on an empty lot by Dobie Twenty21
    # in the app's opening view.
    by_eye = set(json.load(open(GONE, encoding="utf-8"))["ids"]["east"]) if os.path.exists(GONE) else set()
    n_rows = len(rows)
    rows[:] = [r for r in rows if r["id"] not in by_eye]
    n["gone_by_eye"] = n_rows - len(rows)
    osm_all = fetch_osm()
    n["roofs"] = tag_roofs(rows, osm_all)
    n["garages"], n["shops"] = tag_garages(rows, osm_all)
    n["types"] = tag_types(rows, osm_all)
    fr = [FRAME] + list(MORE_FRAMES.values())
    n["landuse"] = tag_landuse(rows, fetch_landuse((min(f["minlon"] for f in fr), min(f["minlat"] for f in fr),
                                                    max(f["maxlon"] for f in fr), max(f["maxlat"] for f in fr))))
    n["floors"] = tag_floors(rows, osm_all)
    rows.sort(key=lambda r: r["id"])
    with open(OUT, "w", encoding="utf-8") as fo:
        json.dump({"note": "Plain blocks around downtown and campus (east of I-35, north, south and west), outside the buildings the app already has. Written by "
                           "scripts/bake_east_massing.py; read by v2/city-worker.js like downtown_massing.json.",
                   "sources": {"outlines_and_heights": "City of Austin building footprints 2017 (City of Austin open data)",
                               "since_2017": "OpenStreetMap contributors (ODbL), outlines; heights from StratMap 2021 lidar (TxGIO, CC0) "
                                             "or the OSM height / building:levels, or the floors of the City's building permit "
                                             "(City of Austin Issued Construction Permits, public domain)",
                               "kinds": "OpenStreetMap building types (ODbL); where OSM has none, the City of Austin Land Use "
                                        "Inventory Detailed (Planning and Development Review, City of Austin open data)"},
                   "frame": FRAME, "more_frames": MORE_FRAMES, "dials": M, "counts": dict(n, rows=len(rows)), "rows": rows},
                  fo, separators=(",", ":"))
    print("%d rows; %s -> %s (%d KB)" % (len(rows), n, OUT, os.path.getsize(OUT) // 1024))


if __name__ == "__main__":
    main()
