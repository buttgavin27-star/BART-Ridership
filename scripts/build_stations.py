#!/usr/bin/env python3
"""Build public/data/stations.json: the schematic layout (PRD 5.2, milestone 2).

Stations sit on a 1360x1200 canvas. Every drawn track segment is horizontal,
vertical or exactly 45 degrees, with sharp corners and no curves. Each line
has its own explicit path so shared corridors keep parallel lanes and junctions
match the published BART map: Richmond and Antioch branches join the Oakland
trunk at MacArthur, green and blue follow the red and yellow lanes west of
West Oakland, the Dublin branch splits at Bay Fair, the Berryessa branch runs
south from Fremont, and the SFO/OAK extensions sit at the south end.

Run after editing the table:  .venv/bin/python scripts/build_stations.py
"""

import json
import math
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "data")

WIDTH, HEIGHT = 1360, 1200

# Ordered station paths, using the crosswalk codes from ridership.json.
PATHS = {
    "red": "RM EN EP NB BK AS MA 19 12 OW EM MT PL CC 16 24 GP BP DC CM SS SB SO MB".split(),
    "orange": "RM EN EP NB BK AS MA 19 12 LM FV CL SL BF HY SH UC FM WS ML BE".split(),
    "yellow": "AN PC WP NC CN PH WC LF OR RR MA 19 12 OW EM MT PL CC 16 24 GP BP DC CM SS SB SO".split(),
    "green": "BE ML WS FM UC SH HY BF SL CL FV LM OW EM MT PL CC 16 24 GP BP DC".split(),
    "blue": "ED WD CV BF SL CL FV LM OW EM MT PL CC 16 24 GP BP DC".split(),
    "oak": "CL OA".split(),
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

# Explicit per-line track geometry. Each list is drawn as a polyline; every
# segment must be horizontal (0 degrees), vertical (90 degrees) or 45 degrees.
LINE_PATHS = {
    # Richmond diagonal -> Oakland trunk -> West Oakland lane -> Market Street
    # diagonal -> SF trunk -> Peninsula diagonal -> Millbrae.
    "red": [
        (369, 96), (364, 96), (598, 330), (598, 500), (470, 500),
        (292, 678), (292, 902), (476, 1086),
    ],
    # Richmond diagonal -> Orange trunk -> Lake Merritt diagonal -> Fremont
    # vertical -> Berryessa.
    "orange": [
        (369, 96), (374, 96), (608, 330), (608, 518), (1000, 910),
        (1000, 1065), (995, 1065),
    ],
    # Antioch horizontal -> Concord diagonal -> Yellow trunk -> West Oakland
    # lane -> Market Street diagonal -> SF trunk -> SFO.
    "yellow": [
        (1250, 50), (904, 50), (618, 336), (618, 510), (474, 510),
        (302, 682), (302, 898), (449, 1045), (442, 1045),
    ],
    # Berryessa vertical -> Fremont diagonal -> Lake Merritt diagonal ->
    # West Oakland lane -> Market Street diagonal -> SF trunk -> Daly City.
    "green": [
        (995, 1065), (990, 1065), (990, 914), (606, 530), (482, 530),
        (322, 690), (322, 910), (307, 910),
    ],
    # Dublin branch -> Bay Fair diagonal -> Lake Merritt diagonal ->
    # West Oakland lane -> Market Street diagonal -> SF trunk -> Daly City.
    "blue": [
        (1185, 736), (840, 736), (624, 520), (478, 520), (312, 686),
        (312, 910), (307, 910),
    ],
    # Airport connector, one 45-degree segment down-left from Coliseum.
    "oak": [
        (732, 642), (640, 734),
    ],
}

# code: (x, y, label side). Stations on shared corridors sit at the centre of
# the lane bundle. All positions fit the 1360x1200 canvas.
POSITIONS = {
    # Richmond branch (red + orange), one 45-degree diagonal up-left from the
    # corner above MacArthur.
    "RM": (369, 96, "left"),
    "EN": (413, 140, "left"),
    "EP": (457, 184, "left"),
    "NB": (501, 228, "left"),
    "BK": (545, 272, "left"),
    "AS": (589, 316, "left"),
    # Oakland trunk: vertical through MacArthur, 19th and 12th.
    "MA": (608, 372, "right"),
    "19": (608, 426, "right"),
    "12": (608, 480, "right"),
    # West Oakland sits on the four-line horizontal corridor.
    "OW": (530, 515, "top"),
    # San Francisco: four lines diagonal down-left, then vertical down Market
    # Street, then the Peninsula diagonal down-right.
    "EM": (448, 543, "left"),
    "MT": (419, 572, "left"),
    "PL": (390, 601, "left"),
    "CC": (361, 630, "left"),
    "16": (307, 718, "left"),
    "24": (307, 766, "left"),
    "GP": (307, 814, "left"),
    "BP": (307, 862, "left"),
    "DC": (307, 910, "left"),
    "CM": (349, 952, "left"),
    "SS": (380, 983, "left"),
    "SB": (411, 1014, "left"),
    "SO": (442, 1045, "left"),
    "MB": (476, 1086, "left"),
    # Antioch branch: 45-degree diagonal down-left, then horizontal at the top.
    "CN": (871, 83, "right"),
    "PH": (828, 126, "right"),
    "WC": (785, 169, "right"),
    "LF": (742, 212, "right"),
    "OR": (699, 255, "right"),
    "RR": (656, 298, "right"),
    "NC": (948, 50, "top"),
    "WP": (1085, 50, "top"),
    "PC": (1170, 50, "bottom"),
    "AN": (1250, 50, "right"),
    # Lake Merritt to Fremont: one 45-degree diagonal, then vertical to Berryessa.
    "LM": (656, 566, "right"),
    "FV": (694, 604, "right"),
    "CL": (732, 642, "right"),
    "SL": (770, 680, "right"),
    "BF": (808, 718, "right"),
    "HY": (846, 756, "right"),
    "SH": (884, 794, "right"),
    "UC": (922, 832, "right"),
    "FM": (960, 870, "right"),
    "WS": (995, 955, "right"),
    "ML": (995, 1010, "right"),
    "BE": (995, 1065, "right"),
    # Dublin/Pleasanton branch: horizontal east from Bay Fair.
    "CV": (948, 736, "top"),
    "WD": (1076, 736, "top"),
    "ED": (1185, 736, "right"),
    # Airport connector.
    "OA": (640, 734, "bottom"),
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

    # Octilinear guard: every track segment must be 0, 45 or 90 degrees.
    for line, path in LINE_PATHS.items():
        for (x1, y1), (x2, y2) in zip(path, path[1:]):
            dx, dy = x2 - x1, y2 - y1
            if not (dx == 0 or dy == 0 or abs(dx) == abs(dy)):
                raise SystemExit("%s has a non-octilinear segment %s -> %s" % (line, (x1, y1), (x2, y2)))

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
            "lines": lines_of[code],
            "transfer": code in TRANSFERS,
        })

    points = [(s["x"], s["y"], s["code"]) for s in stations]
    for i, (x1, y1, a) in enumerate(points):
        for x2, y2, b in points[i + 1:]:
            if math.hypot(x1 - x2, y1 - y2) < MIN_GAP:
                raise SystemExit("%s and %s are %.0f px apart (min %d)"
                                 % (a, b, math.hypot(x1 - x2, y1 - y2), MIN_GAP))

    layout = {
        "width": WIDTH,
        "height": HEIGHT,
        "lines": [{"id": line, "name": LINE_META[line][0], "color": LINE_META[line][1],
                   "label": LINE_META[line][2],
                   "stations": [code for code in PATHS[line] if code in POSITIONS],
                   "path": [[x, y] for x, y in LINE_PATHS[line]]}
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
