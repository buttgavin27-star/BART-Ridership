#!/usr/bin/env python3
"""Build the static dataset for the BART Ridership Explorer (PRD 5.2).

Reads Data/ridership_<year>/Ridership_<year><MM>.xlsx and writes:
    public/data/ridership.json         months, stations, monthly + yearly stats
    public/data/flows.json             yearly origin-destination flows
    public/data/station_crosswalk.csv  station code -> display name

Output goes to public/data/, not data/: on macOS "data" would resolve into the
raw "Data/" folder. Station code is the key everywhere. A month a station did
not report (missing file, or before the station opened) is null, never 0.

January 2018 ships only Weekday/Saturday/Sunday averages, no Total sheet. Its
ridership is reconstructed from those averages and flagged in meta; two
pre-pandemic Januaries calibrate it (the method reproduces months that do have
a Total sheet to within 0.1% at system level).
"""

import calendar
import csv
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from xlsx_lite import Workbook  # noqa: E402

import xlrd  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "Data")
OUT = os.path.join(ROOT, "public", "data")
YEARS = range(2018, 2027)

ESTIMATED_MONTHS = ["2018-01"]
CALIBRATION_MONTHS = ["2019-01", "2020-01"]  # pre-pandemic service levels

PROBLEMS = []


def fail(message):
    PROBLEMS.append(message)


def norm_code(value):
    """Cell value -> upper-case station code, or None if it is not one."""
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, float):
        if not value.is_integer():
            return None
        value = int(value)
    text = str(value).strip().upper()
    if not text:
        return None
    return text.zfill(2) if len(text) == 1 and text.isdigit() else text


def load_crosswalk():
    book = xlrd.open_workbook(os.path.join(DATA, "station-names.xlsx"))
    sheet = book.sheet_by_name("DAS Station Codes")
    pairs = []
    for r in range(sheet.nrows):
        code = norm_code(sheet.cell_value(r, 1))
        name = str(sheet.cell_value(r, 2)).strip()
        if code and name and name.lower() != "station name":
            pairs.append((code, name))
    if not pairs:
        raise SystemExit("station crosswalk is empty")
    return pairs


def header_row(grid, codes):
    """The OD header row is the early row holding the most station codes."""
    best, hits = 0, -1
    for i, row in enumerate(grid[:12]):
        found = sum(1 for cell in row[1:] if norm_code(cell) in codes)
        if found > hits:
            best, hits = i, found
    if hits < 10:
        raise ValueError("could not find the OD header row")
    return best


def read_sheet(grid, codes):
    """Return (entries, exits, od) summed over an OD matrix.

    Rows are exit stations, columns entry stations, so a station's exits are its
    row total and its entries are its column total. od[(exit, entry)] is the
    number of riders who got on at entry and off at exit.
    """
    header = header_row(grid, codes)
    columns = {}
    for j, cell in enumerate(grid[header][1:], start=1):
        code = norm_code(cell)
        if code in codes:
            columns[j] = code

    entries, exits, od = {}, {}, {}
    for row in grid[header + 1:]:
        station = norm_code(row[0]) if row else None
        if station not in codes:
            continue
        exits.setdefault(station, 0)
        for j, code in columns.items():
            value = row[j] if j < len(row) else None
            if value is None:
                continue
            if isinstance(value, bool) or not isinstance(value, (int, float)) or value < 0:
                raise ValueError("%r -> %r is not a count: %r" % (station, code, value))
            entries[code] = entries.get(code, 0) + value
            exits[station] += value
            if value:
                od[(station, code)] = od.get((station, code), 0) + value
    if not entries or not exits:
        raise ValueError("OD matrix has no station rows or columns")
    return entries, exits, od


def read_month(path, codes):
    """'total', 'weekday', 'saturday', 'sunday' -> (entries, exits) or absent."""
    book = Workbook(path)
    sheets = {}
    for kind in ("weekday", "saturday", "sunday", "total"):
        name = book.find_sheet(kind)  # by name: 2025 has one reordered workbook
        if name:
            sheets[kind] = read_sheet(book.sheet(name), codes)
    for kind in ("weekday", "saturday", "sunday"):
        if kind not in sheets:
            raise ValueError("%s has no %s sheet" % (os.path.basename(path), kind))
    return sheets


def day_counts(year, month):
    _, ndays = calendar.monthrange(year, month)
    kinds = [calendar.weekday(year, month, d) for d in range(1, ndays + 1)]
    return (sum(1 for k in kinds if k <= 4),
            sum(1 for k in kinds if k == 5),
            sum(1 for k in kinds if k == 6))


def weekday_ratio(sheets, year, month):
    """Effective regular weekdays in the month, divided by the calendar count.

    Day-type sheets average only regular days; the Total sheet counts every day,
    holidays included. Weekend terms use their real day counts and the weekday
    term is solved for, which lands on ~0.94 for a January with a holiday and on
    exactly 1.0 when holidays are already folded into the averages.
    """
    n_wd, n_sat, n_sun = day_counts(year, month)
    grand = sum(sheets["total"][0].values())
    weekday = sum(sheets["weekday"][0].values())
    weekend = (sum(sheets["saturday"][0].values()) * n_sat
               + sum(sheets["sunday"][0].values()) * n_sun)
    return (grand - weekend) / weekday / n_wd


def scale_daytypes(sheets, weekdays, year, month):
    """Rebuild monthly (entries, exits, od) from a weekday count and day-type sheets."""
    _, n_sat, n_sun = day_counts(year, month)
    weights = ((weekdays, "weekday"), (n_sat, "saturday"), (n_sun, "sunday"))
    rebuilt = []
    for i in (0, 1, 2):
        part = {}
        for weight, kind in weights:
            if not weight:
                continue
            for key, value in sheets[kind][i].items():
                part[key] = part.get(key, 0) + value * weight
        rebuilt.append(part)
    return tuple(rebuilt)


def find_months():
    months = {}
    for year in YEARS:
        for month in range(1, 13):
            path = os.path.join(DATA, "ridership_%d" % year,
                                "Ridership_%d%02d.xlsx" % (year, month))
            if os.path.exists(path):
                months["%d-%02d" % (year, month)] = path
    return dict(sorted(months.items()))


def build_series(months, sheets, stations):
    """monthly[code] = [[entries, exits] | null] aligned to months."""
    monthly, first_month = {}, {}
    for code in stations:
        series, opened = [], None
        for key in months:
            entries, exits, _ = sheets[key]["total"]
            entry, exit_ = entries.get(code), exits.get(code)
            if entry is None and exit_ is None:
                series.append(None)  # station not in this month's matrix
            elif not entry and not exit_:
                series.append(None if opened is None else [0, 0])
            else:
                opened = opened or key
                series.append([int(round(entry or 0)), int(round(exit_ or 0))])
        monthly[code] = series
        first_month[code] = opened
    return monthly, first_month


def build_flows(months, sheets):
    """flows[year][entry][exit] = riders who entered at entry and exited at exit."""
    flows = {}
    for key in months:
        per_entry = flows.setdefault(key[:4], {})
        for (exit_, entry), value in sheets[key]["total"][2].items():
            row = per_entry.setdefault(entry, {})
            row[exit_] = row.get(exit_, 0) + value
    return {year: {entry: {exit_: int(round(value)) for exit_, value in row.items() if value > 0}
                   for entry, row in per_entry.items()}
            for year, per_entry in flows.items()}


def build_yearly(months, monthly, stations):
    years = {year: [i for i, key in enumerate(months) if key.startswith(str(year))]
             for year in YEARS}
    yearly = {}
    for code in stations:
        per_year = {}
        for year, indexes in years.items():
            rows = [monthly[code][i] for i in indexes if monthly[code][i] is not None]
            if not rows:
                continue
            entries = sum(row[0] for row in rows)
            exits = sum(row[1] for row in rows)
            total = entries + exits
            per_year[str(year)] = {
                "months": len(rows),
                "entries": entries,
                "exits": exits,
                "total": total,
                "avgMonthly": round(total / len(rows), 1),
                "estimated": any(months[i] in ESTIMATED_MONTHS for i in indexes
                                 if monthly[code][i] is not None),
            }
        yearly[code] = per_year

    for year in YEARS:
        ranked = sorted((c for c in stations if str(year) in yearly[c]),
                        key=lambda c: (-yearly[c][str(year)]["avgMonthly"], c))
        for position, code in enumerate(ranked, start=1):
            yearly[code][str(year)]["rank"] = position

    for code in stations:  # recovery relative to the pre-pandemic baseline
        baseline = yearly[code].get("2019", {}).get("avgMonthly")
        for stats in yearly[code].values():
            stats["pctOf2019"] = (round(stats["avgMonthly"] / baseline * 100, 1)
                                  if baseline else None)
    return yearly


def validate(months, sheets, monthly, stations, first_month, json_path, flows, flow_path):
    print("Validation")
    print("==========")
    print("- months: %d (%s .. %s)" % (len(months), months[0], months[-1]))
    if len(months) != 106:
        fail("expected 106 months, parsed %d" % len(months))

    expected_missing = ["2026-11", "2026-12"]
    missing = ["%d-%02d" % (y, m) for y in YEARS for m in range(1, 13)
               if "%d-%02d" % (y, m) not in months]
    if missing != expected_missing:
        fail("missing months %s, expected %s" % (missing, expected_missing))

    for code in stations:
        if first_month[code] is None:
            fail("%s has no ridership in any month" % code)
        if len(monthly[code]) != len(months):
            fail("%s series is not aligned to months" % code)

    for key in months:
        entries, exits, _ = sheets[key]["total"]
        if abs(sum(entries.values()) - sum(exits.values())) > 1.0:
            fail("%s: entries and exits totals differ" % key)
        opened = [c for c in stations if first_month[c] and first_month[c] <= key]
        absent = [c for c in opened if c not in entries]
        if absent:
            fail("%s: open station(s) missing from the matrix: %s" % (key, absent))

    # 2019-01 Total sheet, Richmond row -> Downtown Berkeley column.
    grid = Workbook(os.path.join(DATA, "ridership_2019", "Ridership_201901.xlsx"))
    rows = grid.sheet(grid.find_sheet("total"))
    header = header_row(rows, set(stations))
    column = next(j for j, c in enumerate(rows[header]) if j and norm_code(c) == "BK")
    row = next(i for i, r in enumerate(rows) if i > header and r and norm_code(r[0]) == "RM")
    if rows[row][column] != 8789:
        fail("spot check: 2019-01 RM -> BK is %r, expected 8789" % (rows[row][column],))
    else:
        print("- spot check 2019-01 RM -> BK = 8,789 OK")

    # Every yearly flow column must add up to that station's entries, and the
    # yearly flow table must add up to the yearly ridership total.
    for year, per_entry in flows.items():
        indexes = [i for i, key in enumerate(months) if key.startswith(year)]
        annual = sum(sum(row.values()) for row in per_entry.values())
        # One trip is one flow, but ridership counts it twice (an entry and an exit).
        expected = sum(monthly[c][i][0]
                       for c in stations for i in indexes if monthly[c][i] is not None)
        if abs(annual - expected) > max(40, expected * 0.001):
            fail("%s: flow total %d does not match ridership total %d" % (year, annual, expected))
        for code in stations:
            entering = sum(per_entry.get(code, {}).values())
            leaving = sum(row.get(code, 0) for row in per_entry.values())
            entries = sum(monthly[code][i][0] for i in indexes if monthly[code][i] is not None)
            exits = sum(monthly[code][i][1] for i in indexes if monthly[code][i] is not None)
            if abs(entering - entries) > max(10, entries * 0.002):
                fail("%s: flow entries for %s are %d, expected about %d"
                     % (year, code, entering, entries))
            if abs(leaving - exits) > max(10, exits * 0.002):
                fail("%s: flow exits for %s are %d, expected about %d"
                     % (year, code, leaving, exits))

    size = os.path.getsize(json_path) / 1024.0
    print("- payload: %.1f KB" % size)
    if size >= 1024:
        fail("ridership.json is %.1f KB (limit 1 MB)" % size)

    flow_size = os.path.getsize(flow_path) / 1024.0
    print("- flows payload: %.1f KB" % flow_size)
    if flow_size >= 2048:
        fail("flows.json is %.1f KB (limit 2 MB)" % flow_size)

    if PROBLEMS:
        print("\nFAILURES")
        for problem in PROBLEMS:
            print("- %s" % problem)
        raise SystemExit(1)
    print("\nAll checks passed.")


def main():
    crosswalk = load_crosswalk()
    codes = {code for code, _ in crosswalk}
    names = dict(crosswalk)
    stations = [code for code, _ in crosswalk]

    paths = find_months()
    months = list(paths)
    sheets = {}
    for key, path in paths.items():
        try:
            sheets[key] = read_month(path, codes)
        except ValueError as error:
            raise SystemExit("%s: %s" % (key, error))

    # Only January 2018 lacks a Total sheet, so the calibration months are read
    # once here and the estimate is built from day-type averages.
    ratio = sum(weekday_ratio(sheets[key], int(key[:4]), int(key[5:]))
                for key in CALIBRATION_MONTHS) / len(CALIBRATION_MONTHS)
    if not 0.9 <= ratio <= 1.0:
        fail("calibration weekday ratio %.4f is implausible" % ratio)
    for key in ESTIMATED_MONTHS:
        year, month = int(key[:4]), int(key[5:])
        sheets[key]["total"] = scale_daytypes(sheets[key], ratio * day_counts(year, month)[0],
                                              year, month)

    monthly, first_month = build_series(months, sheets, stations)
    yearly = build_yearly(months, monthly, stations)
    flows = build_flows(months, sheets)

    partial = [{"year": y, "months": sum(1 for m in months if m.startswith(str(y)))}
               for y in YEARS
               if sum(1 for m in months if m.startswith(str(y))) != 12]
    missing = ["%d-%02d" % (y, m) for y in YEARS for m in range(1, 13)
               if "%d-%02d" % (y, m) not in months]
    payload = {
        "meta": {
            "months": len(months),
            "firstMonth": months[0],
            "lastMonth": months[-1],
            "missingMonths": missing,
            "partialYears": partial,
            "estimatedMonths": ESTIMATED_MONTHS,
            "stations": len(stations),
            "metric": "total_ridership = total_entries + total_exits",
            "rankBy": "average monthly total_ridership",
        },
        "months": months,
        "stations": [{"code": c, "name": names[c], "firstMonth": first_month[c]}
                     for c in stations],
        "monthly": monthly,
        "yearly": yearly,
    }

    os.makedirs(OUT, exist_ok=True)
    json_path = os.path.join(OUT, "ridership.json")
    with open(json_path, "w") as handle:
        json.dump(payload, handle, separators=(",", ":"))
        handle.write("\n")

    months_by_year = {}
    for key in months:
        months_by_year[key[:4]] = months_by_year.get(key[:4], 0) + 1
    flow_path = os.path.join(OUT, "flows.json")
    with open(flow_path, "w") as handle:
        json.dump({
            "meta": {
                "metric": "riders per year between two stations",
                "layout": "years[year][entry][exit] = riders",
                "monthsByYear": months_by_year,
            },
            "years": flows,
        }, handle, separators=(",", ":"))
        handle.write("\n")

    with open(os.path.join(OUT, "station_crosswalk.csv"), "w", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["station_code", "station_name", "first_month"])
        for station in payload["stations"]:
            writer.writerow([station["code"], station["name"], station["firstMonth"] or ""])

    validate(months, sheets, monthly, stations, first_month, json_path, flows, flow_path)


if __name__ == "__main__":
    main()
