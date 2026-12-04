"""Import the published Telangana parliamentary KML with 2024 ECI names and numbers."""
import argparse
import json
import xml.etree.ElementTree as ET
from pathlib import Path

SEATS = [
    ("Adilabad", "ఆదిలాబాద్", "ST"), ("Peddapalle", "పెద్దపల్లి", "SC"),
    ("Karimnagar", "కరీంనగర్", "GEN"), ("Nizamabad", "నిజామాబాద్", "GEN"),
    ("Zahirabad", "జహీరాబాద్", "GEN"), ("Medak", "మెదక్", "GEN"),
    ("Malkajgiri", "మల్కాజిగిరి", "GEN"), ("Secunderabad", "సికింద్రాబాద్", "GEN"),
    ("Hyderabad", "హైదరాబాద్", "GEN"), ("Chevella", "చేవెళ్ల", "GEN"),
    ("Mahbubnagar", "మహబూబ్‌నగర్", "GEN"), ("Nagarkurnool", "నాగర్‌కర్నూల్", "SC"),
    ("Nalgonda", "నల్గొండ", "GEN"), ("Bhongir", "భువనగిరి", "GEN"),
    ("Warangal", "వరంగల్", "SC"), ("Mahabubabad", "మహబూబాబాద్", "ST"),
    ("Khammam", "ఖమ్మం", "GEN"),
]

def ring(boundary):
    points = [list(map(float, position.split(",")[:2]))
              for position in boundary.findtext(".//{*}coordinates").split()]
    if len(points) < 4 or points[0] != points[-1] or any(
        not (77 <= x <= 82 and 15 <= y <= 21) for x,y in points
    ):
        raise ValueError("Invalid Telangana parliamentary ring")
    return points

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kml", type=Path)
    parser.add_argument("--output", type=Path, default=Path(__file__).parent / "dist/data/parliament.js")
    args = parser.parse_args()
    features = []
    for placemark in ET.parse(args.kml).findall(".//{*}Placemark"):
        source = {item.get("name"):item.text for item in placemark.findall(".//{*}SimpleData")}
        seat = int(source["pc_no"])
        en, te, category = SEATS[seat-1]
        expected_name = en.upper() + (f"({category})" if category != "GEN" else "")
        if source["st_code"] != "36" or source["pc_name"].replace(" ", "") != expected_name:
            raise ValueError(f"Seat {seat} does not match the reference")
        polygons = []
        for poly in placemark.findall(".//{*}Polygon"):
            polygons.append([ring(poly.find("{*}outerBoundaryIs")),
                             *(ring(hole) for hole in poly.findall("{*}innerBoundaryIs"))])
        if not polygons:
            raise ValueError(f"Seat {seat} has no polygon")
        features.append({"type":"Feature","properties":{"id":seat,"en":en,"te":te,"category":category},
                         "geometry":{"type":"MultiPolygon","coordinates":polygons}})
    features.sort(key=lambda feature:feature["properties"]["id"])
    if [feature["properties"]["id"] for feature in features] != list(range(1,18)):
        raise ValueError("Expected one parliamentary feature per seat from 1 through 17")
    data = {"type":"FeatureCollection","features":features}
    args.output.write_text("globalThis.TG_PARLIAMENT = "+json.dumps(data,ensure_ascii=False,separators=(",",":"))+";\n",encoding="utf-8")

if __name__ == "__main__":
    main()
