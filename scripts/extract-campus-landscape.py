"""Extract the Bang Mod campus landscape from the OpenStreetMap 0.6 bbox XML.

Download https://api.openstreetmap.org/api/0.6/map?bbox=100.488,13.646,100.499,13.658
and pass the XML path as the first argument. The output is ODbL map data.
"""
import json
import math
import random
import sys
import xml.etree.ElementTree as ET
from pathlib import Path


def tags(element):
    return {tag.get("k"): tag.get("v") for tag in element.findall("tag")}


def inside(point, ring):
    x, y = point
    return sum((a[1] > y) != (b[1] > y) and
               x < a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])
               for a, b in zip(ring, ring[1:])) % 2 == 1


X_METRES = 111320 * math.cos(math.radians(13.652))
Y_METRES = 110650


def near(point, line, metres):
    x, y = point
    if not (min(p[0] for p in line) - metres / X_METRES <= x <= max(p[0] for p in line) + metres / X_METRES
            and min(p[1] for p in line) - metres / Y_METRES <= y <= max(p[1] for p in line) + metres / Y_METRES):
        return False
    for a, b in zip(line, line[1:]):
        ax, ay = (a[0] - x) * X_METRES, (a[1] - y) * Y_METRES
        dx, dy = (b[0] - a[0]) * X_METRES, (b[1] - a[1]) * Y_METRES
        length_squared = dx * dx + dy * dy
        fraction = min(1, max(0, -(ax * dx + ay * dy) / length_squared)) if length_squared else 0
        if math.hypot(ax + dx * fraction, ay + dy * fraction) <= metres:
            return True
    return False


def feature(element, kind, shape, coordinates, **extra):
    osm_id = f"{element.tag}/{element.get('id')}"
    return {"type": "Feature", "id": osm_id, "properties": {
        "kind": kind, "osm": osm_id, "version": int(element.get("version")), **extra
    }, "geometry": {"type": shape, "coordinates": coordinates}}


def extract(root):
    nodes = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in root.findall("node")}
    ways = [(way, tags(way), [nodes[nd.get("ref")] for nd in way.findall("nd") if nd.get("ref") in nodes]) for way in root.findall("way")]
    campus, _, boundary = next(w for w in ways if w[0].get("id") == "420312611" and w[1].get("amenity") == "university")
    if len(boundary) < 4 or boundary[0] != boundary[-1]:
        raise ValueError("The OSM campus boundary must be a closed way")
    result = [feature(campus, "boundary", "Polygon", [boundary])]
    roads = []
    obstacles = []
    green = []
    for way, props, points in ways:
        if len(points) < 2:
            continue
        polygon = len(points) >= 4 and points[0] == points[-1]
        on_campus = any(inside(point, boundary) for point in points)
        if "highway" in props:
            roads.append((points, 3 if props["highway"] in ("footway", "path", "steps", "cycleway") else 6))
        leisure = props.get("leisure")
        parking = props.get("amenity") == "parking"
        water = ("water" in props or props.get("natural") == "water" or leisure == "swimming_pool")
        building = "building" in props or "building:part" in props
        if polygon and (building or water or parking or leisure in ("pitch", "track")):
            obstacles.append(points)
        if polygon and on_campus and parking:
            result.append(feature(way, "parking", "Polygon", [points]))
        if polygon and on_campus and (leisure == "park" or props.get("landuse") in ("grass", "park")
                                      or props.get("natural") in ("wood", "grassland")):
            green.append((way, points))

    def clear(point):
        return (inside(point, boundary) and not near(point, boundary, 3.5)
                and not any(inside(point, ring) or near(point, ring, 3.5) for ring in obstacles)
                and not any(near(point, line, clearance) for line, clearance in roads))

    trees = []
    for node in root.findall("node"):
        if tags(node).get("natural") == "tree":
            point = nodes[node.get("id")]
            if clear(point):
                trees.append(point)
                result.append(feature(node, "tree", "Point", point, placement="osm-tree"))

    for way, ring in green:
        result.append(feature(way, "green", "Polygon", [ring]))
        if any(inside(point, ring) for point in trees):
            continue
        rng = random.Random(int(way.get("id")))
        west, east = min(p[0] for p in ring), max(p[0] for p in ring)
        south, north = min(p[1] for p in ring), max(p[1] for p in ring)
        count = 0
        for _ in range(200):
            point = (rng.uniform(west, east), rng.uniform(south, north))
            if (inside(point, ring) and not near(point, ring, 3.5)
                    and clear(point) and all(math.hypot((point[0] - x) * X_METRES, (point[1] - y) * Y_METRES) >= 9 for x, y in trees)):
                trees.append(point)
                tree = feature(way, "tree", "Point", [round(p, 7) for p in point], placement="illustration")
                tree["id"] += f"-tree-{count}"
                result.append(tree)
                count += 1
                if count >= 30:
                    break
    return {"type": "FeatureCollection", "features": result}


if __name__ == "__main__":
    result = extract(ET.parse(sys.argv[1]).getroot())
    dest = Path(__file__).resolve().parents[1] / "data" / "campus-landscape.geojson"
    dest.write_text(json.dumps(result, separators=(",", ":")) + "\n", encoding="utf-8")
