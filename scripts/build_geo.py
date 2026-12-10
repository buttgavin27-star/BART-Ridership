#!/usr/bin/env python3
"""Build public/data/geo.json from BART's published GTFS feed.

Stations get their official lat/lon (stops.txt, parent stations) and every line
gets its real track alignment (shapes.txt), clipped to the stretch between the
stations we show and simplified for the browser.

    .venv/bin/python scripts/build_geo.py            # downloads the feed once
    .venv/bin/python scripts/build_geo.py --gtfs DIR # use an extracted feed
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import math
import os
import sys
import unicodedata
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FEED_URL = "https://www.bart.gov/dev/schedules/google_transit.zip"
CACHE = os.path.join(ROOT, "Data", "gtfs")
OUT = os.path.join(ROOT, "public", "data", "geo.json")

# Our line ids, the GTFS route short names that carry them, and their colours.
LINES = [
    ("red", "Red", "#e2231a", ["Red"]),
    ("orange", "Orange", "#f0a02a", ["Orange"]),
    ("yellow", "Yellow", "#f5d21f", ["Yellow"]),
    ("blue", "Blue", "#1c6ea4", ["Blue"]),
    ("green", "Green", "#3f8f47", ["Green"]),
    ("oak", "OAK", "#b0bec7", ["Grey"]),
]

# Our display name -> the official GTFS stop name, where they differ.
ALIASES = {
    "Berkeley": "Downtown Berkeley",
    "Civic Center": "Civic Center / UN Plaza",
    "16th Street Mission": "16th Street / Mission",
    "24th Street Mission": "24th Street / Mission",
    "Pleasant Hill": "Pleasant Hill / Contra Costa Centre",
    "North Concord": "North Concord / Martinez",
    "Pittsburg/Bay Point": "Pittsburg / Bay Point",
    "Bayfair": "Bay Fair",
    "Warm Springs": "Warm Springs / South Fremont",
    "Berryessa / North San José": "Berryessa / North San Jose",
    "West Dublin/Pleasanton": "West Dublin / Pleasanton",
    "Dublin/Pleasanton": "Dublin / Pleasanton",
}

# Simplification tolerance in degrees (~15 m). Enough for a 1200 px map.
TOLERANCE = 0.00015


def key(name: str) -> str:
    folded = unicodedata.normalize("NFKD", name)
    folded = "".join(ch for ch in folded if not unicodedata.combining(ch))
    return "".join(ch for ch in folded.lower() if ch.isalnum())


def load_feed(directory: str) -> None:
    if os.path.exists(os.path.join(directory, "stops.txt")):
        return
    os.makedirs(directory, exist_ok=True)
    print(f"Downloading GTFS feed from {FEED_URL} …")
    with urllib.request.urlopen(FEED_URL, timeout=120) as response:
        payload = response.read()
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        archive.extractall(directory)


def read_csv(directory: str, name: str) -> list[dict[str, str]]:
    with open(os.path.join(directory, name), newline="", encoding="utf-8-sig") as handle:
        return list(csv.DictReader(handle))


def metres(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Great-circle distance, good enough at Bay Area scale."""
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * 6_371_000 * math.asin(math.sqrt(h))


def point_to_segment(p, a, b) -> float:
    """Metres from p to segment ab, in a flat lat/lon frame around p."""
    scale = math.cos(math.radians(p[0])) * 111_320.0
    px, py = (p[1] - a[1]) * scale, (p[0] - a[0]) * 110_540.0
    bx, by = (b[1] - a[1]) * scale, (b[0] - a[0]) * 110_540.0
    length = bx * bx + by * by
    t = 0.0 if length == 0 else max(0.0, min(1.0, (px * bx + py * by) / length))
    return math.hypot(px - bx * t, py - by * t)


def distance_to_path(point, path) -> float:
    return min(point_to_segment(point, path[i], path[i + 1]) for i in range(len(path) - 1))


def simplify(points: list[tuple[float, float]], tolerance: float) -> list[tuple[float, float]]:
    """Ramer-Douglas-Peucker, iterative to stay clear of the recursion limit."""
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        start, end = stack.pop()
        worst, index = 0.0, -1
        for i in range(start + 1, end):
            gap = point_to_segment(points[i], points[start], points[end])
            if gap > worst:
                worst, index = gap, i
        if index >= 0 and worst > tolerance * 110_540.0:
            keep[index] = True
            stack.append((start, index))
            stack.append((index, end))
    return [point for point, kept in zip(points, keep) if kept]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--gtfs", default=CACHE, help="directory holding an extracted GTFS feed")
    args = parser.parse_args()
    load_feed(args.gtfs)

    layout = json.load(open(os.path.join(ROOT, "public", "data", "stations.json")))
    stations = layout["stations"]

    # 1. Station coordinates. GTFS lists one row per platform; the parent row
    # (location_type 1) has the station itself.
    parents: dict[str, tuple[float, float]] = {}
    for row in read_csv(args.gtfs, "stops.txt"):
        if row["location_type"] == "1":
            parents.setdefault(key(row["stop_name"]), (float(row["stop_lat"]), float(row["stop_lon"])))

    coords: dict[str, tuple[float, float]] = {}
    aliases: list[str] = []
    for station in stations:
        name = ALIASES.get(station["name"], station["name"])
        target = key(name)
        if target in parents:
            coords[station["code"]] = parents[target]
            if name != station["name"]:
                aliases.append(f"{station['name']} -> {name}")
            continue
        matches = [other for other in parents if target in other or other in target]
        if len(matches) != 1:
            print(f"Could not place {station['name']!r}: {len(matches)} candidates {matches}")
            return 1
        coords[station["code"]] = parents[matches[0]]
        aliases.append(f"{station['name']} -> {matches[0]}")

    # 2. Real track alignment: shapes + trips + routes.
    shapes: dict[str, list[tuple[float, float]]] = {}
    for row in read_csv(args.gtfs, "shapes.txt"):
        shapes.setdefault(row["shape_id"], []).append(
            (int(row["shape_pt_sequence"]), float(row["shape_pt_lat"]), float(row["shape_pt_lon"]))
        )
    paths = {sid: [(lat, lon) for _, lat, lon in sorted(points)] for sid, points in shapes.items() if points}

    route_names = {
        row["route_id"]: row["route_short_name"].split("-")[0]
        for row in read_csv(args.gtfs, "routes.txt")
    }
    shapes_by_name: dict[str, set[str]] = {}
    for row in read_csv(args.gtfs, "trips.txt"):
        shape_id = row["shape_id"]
        if shape_id in paths:
            shapes_by_name.setdefault(route_names.get(row["route_id"], ""), set()).add(shape_id)

    by_code = {station["code"]: station for station in stations}
    out_lines = []
    for line_id, name, colour, route_prefixes in LINES:
        line = next(entry for entry in layout["lines"] if entry["id"] == line_id)
        candidates = [
            paths[shape_id]
            for prefix in route_prefixes
            for shape_id in shapes_by_name.get(prefix, ())
        ]
        if not candidates:
            print(f"No shapes for {name}")
            return 1
        # The longest variant is the full corridor end to end.
        full = max(
            candidates,
            key=lambda path: sum(metres(path[i], path[i + 1]) for i in range(len(path) - 1)),
        )

        first = coords[line["stations"][0]]
        last = coords[line["stations"][-1]]
        start = min(range(len(full)), key=lambda i: metres(full[i], first))
        end = min(range(len(full)), key=lambda i: metres(full[i], last))
        trimmed = full[start:end + 1] if start < end else list(reversed(full[end:start + 1]))

        for code in line["stations"]:
            gap = distance_to_path(coords[code], trimmed)
            if gap > 300:
                print(f"{by_code[code]['name']} sits {gap:.0f} m from the {name} track")
                return 1

        out_lines.append({
            "id": line_id,
            "color": colour,
            "points": [[round(lat, 5), round(lon, 5)] for lat, lon in simplify(trimmed, TOLERANCE)],
        })
        print(f"{name:7s} {len(trimmed):5d} -> {len(out_lines[-1]['points']):5d} points")

    payload = {
        "stations": {code: [round(lat, 5), round(lon, 5)] for code, (lat, lon) in coords.items()},
        "lines": out_lines,
    }
    with open(OUT, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, separators=(",", ":"))

    size = os.path.getsize(OUT) / 1024
    print(f"\nWrote {OUT} ({size:.1f} KB, {len(coords)} stations, {len(out_lines)} lines)")
    if aliases:
        print("Matched by name similarity:")
        for alias in aliases:
            print(f"  {alias}")
    print("All checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
