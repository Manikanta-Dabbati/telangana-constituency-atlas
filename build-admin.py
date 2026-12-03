import argparse
import json
import math
import re
import zipfile
from collections import defaultdict
from pathlib import Path

parser = argparse.ArgumentParser(description="Join Telangana LGD records to published boundary data.")
parser.add_argument("directory_bundle", type=Path, help="JSON with reg, regte, lgd, names, translit, mandaljson and vmeta")
parser.add_argument("village_zip", type=Path, help="NWDP Telangana village boundary GeoJSON ZIP")
parser.add_argument("output", type=Path)
args = parser.parse_args()
bundle = json.loads(args.directory_bundle.read_text(encoding="utf-8"))
regions = bundle["reg"]
districts = regions["districts"]
mandals = regions["mandals"]
villages = bundle["lgd"]["rows"]
mandal_by_code = {row["c"]: row for row in mandals}
village_by_code = {row[2]: row for row in villages}
assert len(mandal_by_code) == len(mandals) and len(village_by_code) == len(villages)

def normalize(name):
    return re.sub(r"[^a-z0-9]", "", name.lower())

# EPSG:7755 inverse Lambert conformal conic, two standard parallels.
ecc = math.sqrt(2 / 298.257223563 - (1 / 298.257223563) ** 2)

def conic_t(phi):
    sine = ecc * math.sin(phi)
    return math.tan(math.pi / 4 - phi / 2) / ((1 - sine) / (1 + sine)) ** (ecc / 2)

def conic_m(phi):
    return math.cos(phi) / math.sqrt(1 - (ecc * math.sin(phi)) ** 2)

p1, p2, p0 = map(math.radians, (12.472955, 35.1728044444444, 24))
n = math.log(conic_m(p1) / conic_m(p2)) / math.log(conic_t(p1) / conic_t(p2))
scale = 6378137 * conic_m(p1) / (n * conic_t(p1) ** n)
rho_origin = scale * conic_t(p0) ** n

def to_wgs84(x, y):
    x -= 4000000
    northing = rho_origin - (y - 4000000)
    t = (math.hypot(x, northing) / scale) ** (1 / n)
    phi = math.pi / 2 - 2 * math.atan(t)
    for _ in range(6):
        sine = ecc * math.sin(phi)
        phi = math.pi / 2 - 2 * math.atan(t * ((1 - sine) / (1 + sine)) ** (ecc / 2))
    return 80 + math.degrees(math.atan2(x, northing) / n), math.degrees(phi)

assert abs(to_wgs84(4000000, 4000000)[1] - 24) < 1e-9

def valid_polygons(geometry, transform):
    if geometry["type"] == "Polygon":
        parts = [geometry["coordinates"]]
    elif geometry["type"] == "MultiPolygon":
        parts = geometry["coordinates"]
    else:
        raise ValueError(geometry["type"])
    output = []
    for poly in parts:
        rings = []
        for ring in poly:
            points = [[round(x, 6), round(y, 6)] for x, y in (transform(*point[:2]) for point in ring)]
            if len({tuple(p) for p in points}) < 3 or points[0] != points[-1]:
                raise ValueError("Degenerate or unclosed boundary")
            if any(not (76 < x < 83 and 15 < y < 21) for x, y in points):
                raise ValueError("Coordinates outside Telangana region")
            rings.append(points)
        output.append(rings)
    if not output or any(not rings for rings in output):
        raise ValueError("Empty boundary")
    return output

def append_boundary(groups, code, geometry, transform=lambda x, y: (x, y)):
    try:
        groups[code].extend(valid_polygons(geometry, transform))
    except ValueError:
        return False
    return True

mandal_shapes = defaultdict(list)
for f in bundle["mandaljson"]["features"]:
    props = f["properties"]
    m = mandal_by_code.get(props["c"])
    if m and districts[m["d"]]["c"] == props["d"]:
        append_boundary(mandal_shapes, m["c"], f["geometry"])

village_shapes = defaultdict(list)
with zipfile.ZipFile(args.village_zip) as archive:
    source = [n for n in archive.namelist() if n.lower().endswith(".geojson")]
    assert len(source) == 1
    with archive.open(source[0]) as file:
        dataset = json.load(file)
        assert dataset["crs"]["properties"]["name"] == "urn:ogc:def:crs:EPSG::7755"
        village_features = dataset["features"]
for feature in village_features:
    props = feature["properties"]
    code_string = str(props["vlcode"]).strip()
    if not code_string.isdigit():
        continue
    code = int(code_string)
    record = village_by_code.get(code)
    if not record:
        continue
    name, mandal_index, *_ = record
    mandal = mandals[mandal_index]
    district = districts[mandal["d"]]
    compatible = str(mandal["c"]) == props["sdcode"] or str(district["c"]) == props["dtcode"]
    if compatible and normalize(name) == normalize(props["village"]):
        append_boundary(village_shapes, code, feature["geometry"], to_wgs84)

def shapes_for(pairs, shape_index):
    return {str(code): shape_index[code] for code in pairs if shape_index.get(code)}

local_names = bundle["names"]
transliterations = bundle["translit"]
mandal_names = bundle["regte"]["mandals"]
data = {
    "date": bundle["vmeta"]["generated_at"][:10],
    "districts": [[i["c"], i["n"]] for i in districts],
    "mandals": [[m["c"], m["n"], mandal_names.get(str(m["c"]), ""), districts[m["d"]]["c"]] for m in mandals],
    "villages": [[code, name, local_names.get(str(code)) or transliterations.get(str(code), ""),
                  mandals[m]["c"], str(code) in local_names] for name, m, code, *_ in villages],
    "mandalShapes": shapes_for(mandal_by_code, mandal_shapes),
    "villageShapes": shapes_for(village_by_code, village_shapes)
}
args.output.write_text("globalThis.TG_ADMIN = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
print(f"{len(data['mandalShapes']):,}/{len(mandals):,} mandal and {len(data['villageShapes']):,}/{len(villages):,} village boundary matches.")
