#!/usr/bin/env python3
"""Build public/data/stations.json: the schematic layout (PRD 5.2, milestone 2).

Each station gets x/y on a 1200x1000 canvas, a label side, its line memberships
and a transfer flag. Coordinates are hand-placed to follow the system map's
topology (not its artwork): Market Street trunk, Transbay tube to Oakland, the
Richmond and Antioch branches off MacArthur, the Dublin and Berryessa branches
off Bay Fair, and the SFO and OAK airport extensions.

Every track run is a single straight line: horizontal, vertical or one constant
diagonal. Stations on a run share its exact slope, so a line never wobbles from
station to station, and corners are sharp turns at named corners or stations.

Transfer flags are hand-listed to match the published map: MacArthur, 12th
Street and Bay Fair. Stations that merely share a trunk are not flagged.

Run after editing the table:  .venv/bin/python scripts/build_stations.py
"""

import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "data")

WIDTH, HEIGHT = 1200, 1180

# Ordered station paths, using the crosswalk codes from ridership.json.
PATHS = {
    "red": "RM EN EP NB BK AS C1 MA 19 12 OW EM MT PL CC 16 24 GP BP DC CM SS SB SO MB".split(),
    "orange": "RM EN EP NB BK AS C1 MA 19 12 LM FV CL SL BF HY UC SH FM WS ML BE".split(),
    "yellow": "AN PC WP NC CN PH WC LF OR RR C1 MA 19 12 OW EM MT PL CC 16 24 GP BP DC CM SS SB SO".split(),
    # Green and Blue run Lake Merritt - West Oakland directly, so they pass the
    # Oakland trunk without calling at 12th Street or 19th Street.
    "green": "BE ML WS FM SH UC HY BF SL CL FV LM OW EM MT PL CC 16 24 GP BP DC".split(),
    "blue": "ED WD CV BF SL CL FV LM OW EM MT PL CC 16 24 GP BP DC".split(),
    "oak": "CL OA".split(),
}

# Bend points that are not stations. C1 is the corner above MacArthur where the
# Richmond and Antioch diagonals meet the vertical Oakland trunk.
WAYPOINTS = {
    "C1": (600, 300),
}

# Stations where routes branch and passengers change trains, per the published map.
TRANSFERS = {"MA", "12", "BF"}

LINE_META = {
    "red": ("Red", "#e2231a", "Richmond – Millbrae"),
    "orange": ("Orange", "#f0a02a", "Richmond – Berryessa"),
    "yellow": ("Yellow", "#f5d327", "Antioch – SFO"),
    "green": ("Green", "#4d9e4d", "Berryessa – Daly City"),
    "blue": ("Blue", "#1a7ab8", "Dublin/Pleasanton – Daly City"),
    "oak": ("OAK", "#9aa4ad", "Oakland Airport Connector"),
}

# code: (x, y, label side). Each run below is one straight line at a constant
# slope, so the tracks meet at sharp corners instead of curving from station to
# station.
POSITIONS = {
    # Richmond branch: one slope-0.6 diagonal up to the corner above MacArthur
    "RM": (300, 120, "left"),
    "EN": (350, 150, "left"),
    "EP": (400, 180, "left"),
    "NB": (450, 210, "left"),
    "BK": (500, 240, "left"),
    "AS": (550, 270, "left"),
    # Oakland trunk: vertical from C1 through MacArthur to 12th Street
    "MA": (600, 350, "right"),
    "19": (600, 405, "right"),
    "12": (600, 460, "left"),
    # 12th Street to Embarcadero: one slope-0.5 diagonal through West Oakland
    "OW": (520, 500, "left"),
    "EM": (400, 560, "left"),
    # Market Street: near-vertical run, then a 45-degree Peninsula diagonal
    "MT": (392, 610, "right"),
    "PL": (384, 660, "right"),
    "CC": (376, 710, "right"),
    "16": (368, 760, "right"),
    "24": (360, 810, "right"),
    "GP": (352, 860, "right"),
    "BP": (344, 910, "right"),
    "DC": (336, 960, "right"),
    "CM": (372, 996, "right"),
    "SS": (408, 1032, "right"),
    "SB": (444, 1068, "right"),
    "SO": (480, 1104, "left"),
    "MB": (516, 1140, "bottom"),
    # Antioch branch: one slope-0.8 diagonal up to North Concord, then level
    "RR": (630, 276, "left"),
    "OR": (675, 240, "left"),
    "LF": (720, 204, "left"),
    "WC": (765, 168, "left"),
    "PH": (810, 132, "left"),
    "CN": (855, 96, "left"),
    "NC": (900, 60, "bottom"),
    "WP": (975, 60, "top"),
    "PC": (1050, 60, "bottom"),
    "AN": (1130, 60, "top"),
    # south-east trunk: one 45-degree diagonal, then straight down to Berryessa
    "LM": (655, 515, "right"),
    "FV": (710, 570, "right"),
    "CL": (765, 625, "left"),
    "SL": (820, 680, "right"),
    "BF": (875, 735, "left"),
    "HY": (930, 790, "right"),
    "UC": (985, 845, "right"),
    "SH": (1040, 900, "right"),
    "FM": (1095, 955, "right"),
    "WS": (1095, 1015, "right"),
    "ML": (1095, 1070, "right"),
    "BE": (1095, 1125, "bottom"),
    # Dublin/Pleasanton branch: level out of Bay Fair
    "CV": (935, 735, "bottom"),
    "WD": (1000, 735, "top"),
    "ED": (1070, 735, "right"),
    # airport connector
    "OA": (660, 730, "bottom"),
}

MIN_GAP = 40


def main():
    with open(os.path.join(OUT, "ridership.json")) as handle:
        names = {s["code"]: s["name"] for s in json.load(handle)["stations"]}

    missing = sorted(set(names) - set(POSITIONS))
    unknown = sorted(set(POSITIONS) - set(names))
    if missing or unknown:
        raise SystemExit("layout mismatch: missing %s, unknown %s" % (missing, unknown))

    used = {code for path in PATHS.values() for code in path if code in names}
    if used != set(names):
        raise SystemExit("stations not on any line: %s" % sorted(set(names) - used))

    lines_of = {code: [] for code in names}
    for line, path in PATHS.items():
        for code in path:
            if code in lines_of:
                lines_of[code].append(line)

    stations = []
    for code, (x, y, side) in POSITIONS.items():
        if not (20 <= x <= WIDTH - 20 and 20 <= y <= HEIGHT - 20):
            raise SystemExit("%s is outside the canvas" % code)
        stations.append({
            "code": code,
            "name": names[code],
            "x": x,
            "y": y,
            "labelSide": side,
            "lines": sorted(lines_of[code], key=list(PATHS).index),
            "transfer": code in TRANSFERS,
        })

    points = [(s["x"], s["y"], s["code"]) for s in stations]
    for i, (x1, y1, a) in enumerate(points):
        for x2, y2, b in points[i + 1:]:
            if math.hypot(x1 - x2, y1 - y2) < MIN_GAP:
                raise SystemExit("%s and %s are %.0f px apart (min %d)"
                                 % (a, b, math.hypot(x1 - x2, y1 - y2), MIN_GAP))

    def point(code):
        if code in POSITIONS:
            return [POSITIONS[code][0], POSITIONS[code][1]]
        return list(WAYPOINTS[code])

    layout = {
        "width": WIDTH,
        "height": HEIGHT,
        "lines": [{"id": line, "name": LINE_META[line][0], "color": LINE_META[line][1],
                   "label": LINE_META[line][2],
                   "stations": [code for code in PATHS[line] if code in POSITIONS],
                   "path": [point(code) for code in PATHS[line]]}
                  for line in PATHS],
        "stations": stations,
    }

    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "stations.json")
    with open(path, "w") as handle:
        json.dump(layout, handle, separators=(",", ":"))
        handle.write("\n")

    print("%d stations, %d lines, %.1f KB" % (len(stations), len(PATHS),
                                              os.path.getsize(path) / 1024.0))
    print("transfers: %s" % ", ".join(s["code"] for s in stations if s["transfer"]))
    print("opened mid-period: %s" % ", ".join(
        c for c in names if c in ("AN", "PC", "ML", "BE")))


if __name__ == "__main__":
    main()
