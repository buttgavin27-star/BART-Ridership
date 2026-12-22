import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import Article from "./Article";
import CompareYears from "./CompareYears";
import Controls from "./Controls";
import DataTable from "./DataTable";
import FlowPanel from "./FlowPanel";
import { flowView } from "./flow";
import Legend from "./Legend";
import PinnedPanel from "./PinnedPanel";
import RankChart from "./RankChart";
import SystemMap from "./SystemMap";
import { download, downloadDataUrl, svgToPng, toCsv } from "./exportFile";
import { formatMonth, latestFullYear, monthKey } from "./format";
import { allYears, monthValue, percentChange, stationValue, PIN_COLORS } from "./metrics";
import { readUrlState, writeUrlState } from "./urlState";
import type {
  ColorMode, CompareGrain, CompareView, FlowData, FlowMode, FlowView, GeoLayout, Layout, MapStyle,
  MapView, Metric, Ridership, ViewMode,
} from "./types";

// The geographic map pulls in MapLibre, so it only loads when it is opened.
const GeoMap = lazy(() => import("./GeoMap"));

/** Closest month that exists for the year, so missing months are never shown as zero. */
function nearestMonth(options: number[], desired: number): number {
  if (options.length === 0 || options.includes(desired)) return desired;
  return options.reduce((best, entry) => (
    Math.abs(entry - desired) < Math.abs(best - desired) ? entry : best
  ), options[0]);
}

export default function App() {
  const [initial] = useState(readUrlState);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [geo, setGeo] = useState<GeoLayout | null>(null);
  const [data, setData] = useState<Ridership | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mapStyle, setMapStyle] = useState<MapStyle>(initial.map ?? "schematic");
  const [pickedYear, setPickedYear] = useState<number | null>(initial.year ?? null);
  const [metric, setMetric] = useState<Metric>(initial.metric ?? "avg");
  const [colorMode, setColorMode] = useState<ColorMode>(initial.colours ?? "off");
  const [flowMode, setFlowMode] = useState<FlowMode>(initial.flow ?? "off");
  const [focus, setFocus] = useState<string | null>(initial.focus ?? null);
  const [flows, setFlows] = useState<FlowData | null>(null);
  const [flowError, setFlowError] = useState(false);
  const [pinned, setPinned] = useState<string[]>(initial.pinned ?? []);
  const [compareYear, setCompareYear] = useState(initial.compareYear ?? 2019);
  const [compareGrain, setCompareGrain] = useState<CompareGrain>(initial.grain ?? "year");
  const [month, setMonth] = useState(initial.month ?? 12);
  const [compareMonth, setCompareMonth] = useState(initial.compareMonth ?? 12);
  const [hovered, setHovered] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [rankTop, setRankTop] = useState(15);
  const [viewMode, setViewMode] = useState<ViewMode>(initial.view ?? "map");
  const [sheetOpen, setSheetOpen] = useState(false);
  const mapHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([
      fetch("/data/stations.json").then((response) => response.json()),
      fetch("/data/geo.json").then((response) => response.json()),
      fetch("/data/ridership.json").then((response) => response.json()),
    ])
      .then(([nextLayout, nextGeo, nextData]: [Layout, GeoLayout, Ridership]) => {
        setLayout(nextLayout);
        setGeo(nextGeo);
        setData(nextData);
      })
      .catch((reason: unknown) => setError(String(reason)));
  }, []);

  // Station-to-station flows are a bigger file, so load them only when needed.
  useEffect(() => {
    if (flowMode === "off" || flows || flowError) return;
    let live = true;
    fetch("/data/flows.json")
      .then((response) => response.json())
      .then((next: FlowData) => { if (live) setFlows(next); })
      .catch((reason: unknown) => {
        console.error("flows", reason);
        if (live) setFlowError(true);
      });
    return () => { live = false; };
  }, [flowMode, flows, flowError]);

  const years = useMemo(() => (data ? allYears(data) : []), [data]);
  const year = pickedYear ?? (data ? latestFullYear(data) : null);
  const monthsByYear = useMemo(() => {
    const map: Record<number, number[]> = {};
    if (!data) return map;
    for (const key of data.months) {
      const [entryYear, entryMonth] = key.split("-").map(Number);
      (map[entryYear] ??= []).push(entryMonth);
    }
    return map;
  }, [data]);

  // A shared link may name a year that is not in the data.
  useEffect(() => {
    if (years.length > 0 && pickedYear !== null && !years.includes(pickedYear)) {
      setPickedYear(null);
    }
  }, [years, pickedYear]);

  useEffect(() => {
    if (years.length > 0 && !years.includes(compareYear)) {
      setCompareYear(years.includes(2019) ? 2019 : years[0]);
    }
  }, [years, compareYear]);

  // A month comparison needs a month that exists in the chosen year.
  useEffect(() => {
    if (!data || compareGrain !== "month" || year === null) return;
    const nextMonth = nearestMonth(monthsByYear[year] ?? [], month);
    if (nextMonth !== month) setMonth(nextMonth);
    const nextCompareMonth = nearestMonth(monthsByYear[compareYear] ?? [], compareMonth);
    if (nextCompareMonth !== compareMonth) setCompareMonth(nextCompareMonth);
  }, [data, compareGrain, year, compareYear, month, compareMonth, monthsByYear]);

  // A shared link may name stations that are not on the map.
  useEffect(() => {
    if (!layout) return;
    setPinned((current) => current
      .filter((code) => layout.stations.some((station) => station.code === code))
      .slice(0, 4));
  }, [layout]);

  // Keep the address bar in step with the view so it can be shared.
  useEffect(() => {
    writeUrlState({
      year: pickedYear ?? undefined,
      metric,
      pinned,
      compareYear,
      grain: compareGrain,
      month: compareGrain === "month" ? month : undefined,
      compareMonth: compareGrain === "month" ? compareMonth : undefined,
      colours: colorMode,
      map: mapStyle,
      view: viewMode,
      flow: flowMode,
      focus: focus ?? undefined,
    });
  }, [pickedYear, metric, pinned, compareYear, compareGrain, month, compareMonth, colorMode, mapStyle, viewMode, flowMode, focus]);

  useEffect(() => {
    if (!playing || years.length === 0 || year === null) return;
    const timer = window.setInterval(() => {
      const index = years.indexOf(year);
      setPickedYear(years[(index + 1) % years.length]);
    }, 1100);
    return () => window.clearInterval(timer);
  }, [playing, years, year]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPinned([]);
        setFocus(null);
        setPlaying(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (error) {
    return <p className="status">Could not load the ridership data: {error}</p>;
  }
  if (!layout || !geo || !data || year === null) {
    return <p className="status">Loading BART ridership…</p>;
  }

  const names = new Map(layout.stations.map((station) => [station.code, station.name]));
  const lineName = (id: string) => layout.lines.find((line) => line.id === id)?.name ?? id;
  const monthMode = compareGrain === "month";
  const currentMonthKey = monthMode ? monthKey(year, month) : null;
  const baselineMonthKey = monthMode ? monthKey(compareYear, compareMonth) : null;
  const value: Record<string, number | null> = {};
  const aValue: Record<string, number | null> = {};
  const change: Record<string, number | null> = {};
  for (const station of layout.stations) {
    value[station.code] = monthMode && currentMonthKey
      ? monthValue(data, station.code, currentMonthKey)
      : stationValue(data, station.code, year, metric);
    aValue[station.code] = monthMode && baselineMonthKey
      ? monthValue(data, station.code, baselineMonthKey)
      : stationValue(data, station.code, compareYear, metric);
    change[station.code] = percentChange(aValue[station.code], value[station.code]);
  }
  const rank: Record<string, number | null> = {};
  for (const station of layout.stations) rank[station.code] = null;
  if (monthMode) {
    const ordered = layout.stations
      .map((station) => ({ code: station.code, amount: value[station.code] }))
      .filter((entry): entry is { code: string; amount: number } => entry.amount !== null)
      .sort((a, b) => b.amount - a.amount);
    ordered.forEach((entry, index) => { rank[entry.code] = index + 1; });
  } else {
    for (const station of layout.stations) {
      rank[station.code] = data.yearly[station.code]?.[String(year)]?.rank ?? null;
    }
  }
  const periodLabel = monthMode && currentMonthKey ? formatMonth(currentMonthKey) : String(year);
  const baselineLabel = monthMode && baselineMonthKey ? formatMonth(baselineMonthKey) : String(compareYear);
  const valueName = monthMode ? "ridership"
    : metric === "avg" ? "average monthly ridership" : "total ridership";
  const valueNote = monthMode ? `riders in ${periodLabel}`
    : metric === "avg" ? `avg monthly riders in ${year}` : `riders in ${year}`;
  const compare: CompareView = {
    a: baselineLabel, b: periodLabel, aValue, bValue: value, change,
  };
  const view: MapView = {
    metric, year, grain: compareGrain, periodLabel, valueName, valueNote, value, rank, compare,
  };
  const flow: FlowView | null = flows ? flowView(flows, year, metric, flowMode, focus) : null;
  const focusName = focus ? names.get(focus) ?? focus : null;
  const busiest = Math.max(1, ...Object.values(value).map((entry) => entry ?? 0));
  const partial = data.meta.partialYears.find((entry) => entry.year === year) ?? null;
  const pinColor = (code: string) => PIN_COLORS[pinned.indexOf(code)] ?? PIN_COLORS[0];
  const changeGrain = (next: CompareGrain) => {
    if (next === "month") {
      const currentOptions = monthsByYear[year] ?? [];
      const preferred = currentOptions.length
        ? currentOptions[currentOptions.length - 1] : month;
      setMonth(preferred);
      setCompareMonth(nearestMonth(monthsByYear[compareYear] ?? [], preferred));
    }
    setCompareGrain(next);
  };
  const pickStation = (code: string) => {
    if (flowMode !== "off") {
      setFocus((current) => (current === code ? null : code));
      return;
    }
    setPinned((current) => (
      current.includes(code)
        ? current.filter((entry) => entry !== code)
        : current.length >= 4 ? current : [...current, code]
    ));
  };

  const ranked = layout.stations.map((station) => ({
    code: station.code,
    name: station.name,
    change: change[station.code] ?? null,
  }));
  const sumValues = (values: Record<string, number | null>) => {
    let total = 0;
    let count = 0;
    for (const entry of Object.values(values)) {
      if (entry !== null) {
        total += entry;
        count += 1;
      }
    }
    return count > 0 ? total : null;
  };
  const overallBaseline = sumValues(aValue);
  const overallCurrent = sumValues(value);
  const overall = {
    baseline: overallBaseline,
    current: overallCurrent,
    change: percentChange(overallBaseline, overallCurrent),
  };

  const exportBase = monthMode && baselineMonthKey && currentMonthKey
    ? `${baselineMonthKey}-to-${currentMonthKey}`
    : `${compareYear}-to-${year}`;

  const exportCsv = () => {
    const rows: (string | number | null)[][] = [[
      "Station", "Code", "Lines", `${view.periodLabel} ${view.valueName}`, "Rank",
      `${view.compare.a} ${view.valueName}`, "Change %", "Change riders",
    ]];
    const ordered = [...layout.stations].sort((a, b) => (
      (view.rank[a.code] ?? 999) - (view.rank[b.code] ?? 999)
    ));
    for (const station of ordered) {
      const from = aValue[station.code] ?? null;
      const to = value[station.code] ?? null;
      const delta = change[station.code];
      rows.push([
        station.name,
        station.code,
        station.lines.map(lineName).join(" / "),
        to === null ? null : Math.round(to),
        view.rank[station.code] ?? null,
        from === null ? null : Math.round(from),
        delta === null ? null : delta.toFixed(1),
        from === null || to === null ? null : Math.round(to - from),
      ]);
    }
    download(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }),
      `bart-${exportBase}-change.csv`);
  };

  const exportPng = async () => {
    const host = mapHostRef.current;
    if (!host) return;
    const svg = host.querySelector<SVGSVGElement>("svg.system-map");
    const canvas = host.querySelector<HTMLCanvasElement>("canvas.maplibregl-canvas");
    try {
      if (svg) {
        await svgToPng(svg, `bart-${exportBase}.png`);
      } else if (canvas) {
        downloadDataUrl(canvas.toDataURL("image/png"), `bart-${exportBase}.png`);
      }
    } catch (reason) {
      console.error("export", reason);
    }
  };

  const toolbar = (
    <div className="map-toolbar">
      <div className="segmented small map-switch" role="group" aria-label="View">
        <button type="button" aria-pressed={viewMode === "map"}
          onClick={() => setViewMode("map")}>Map</button>
        <button type="button" aria-pressed={viewMode === "table"}
          onClick={() => setViewMode("table")}>Table</button>
        <button type="button" aria-pressed={viewMode === "chart"}
          onClick={() => setViewMode("chart")}>Chart</button>
        <button type="button" aria-pressed={viewMode === "article"}
          onClick={() => setViewMode("article")}>Article</button>
      </div>
      {viewMode === "map" && (
        <div className="segmented small map-switch" role="group" aria-label="Map style">
          <button type="button" aria-pressed={mapStyle === "schematic"}
            onClick={() => setMapStyle("schematic")}>Schematic</button>
          <button type="button" aria-pressed={mapStyle === "geo"}
            onClick={() => setMapStyle("geo")}>Geographic</button>
        </div>
      )}
    </div>
  );

  if (viewMode === "article") {
    return (
      <div className="page">
        <header className="masthead">
          <h1>BART Ridership Explorer</h1>
        </header>
        <main className="article-stage">
          {toolbar}
          <Article />
        </main>
        <footer className="note">
          Source: BART monthly origin-destination counts. {" "}
          {data.meta.estimatedMonths.length > 0
            && `January 2018 is reconstructed from the published day-type averages. `}
          Independent project, not affiliated with BART.
        </footer>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="masthead">
        <h1>BART Ridership Explorer</h1>
      </header>

      <main className="stage">
        <div className="map-stack" ref={mapHostRef}>
          {toolbar}

          {viewMode === "chart" ? (
            <RankChart
              layout={layout}
              data={data}
              topN={rankTop}
              onTopN={setRankTop}
              year={year}
              hovered={hovered}
              colorMode={colorMode}
              onHover={setHovered}
            />
          ) : viewMode === "table" ? (
            <DataTable layout={layout} view={view} />
          ) : mapStyle === "schematic" ? (
            <SystemMap
              layout={layout}
              data={data}
              view={view}
              pinned={pinned}
              hovered={hovered}
              colorMode={colorMode}
              flow={flow}
              onHover={setHovered}
              onPin={pickStation}
            />
          ) : (
            <Suspense fallback={<div className="map geo-map"><div className="geo-canvas" /></div>}>
              <GeoMap
                layout={layout}
                geo={geo}
                data={data}
                view={view}
                pinned={pinned}
                hovered={hovered}
                colorMode={colorMode}
                flow={flow}
                onHover={setHovered}
                onPin={pickStation}
              />
            </Suspense>
          )}
        </div>

        <aside className={`panel${sheetOpen ? " is-open" : ""}`} aria-label="Controls and details">
          <button
            type="button"
            className="sheet-handle"
            aria-expanded={sheetOpen}
            onClick={() => setSheetOpen((current) => !current)}
          >
            <span className="grip" aria-hidden="true" />
            {sheetOpen ? "Hide controls" : "Show controls"}
          </button>

          <Controls
            years={years}
            year={year}
            onYear={(next) => { setPickedYear(next); }}
            playing={playing}
            onTogglePlay={() => setPlaying((current) => !current)}
            metric={metric}
            onMetric={setMetric}
            colorMode={colorMode}
            onColorMode={setColorMode}
            flowMode={flowMode}
            onFlowMode={(next) => {
              setFlowMode(next);
              if (next === "off") setFocus(null);
            }}
            partialMonths={partial ? partial.months : null}
            grain={compareGrain}
            onGrain={changeGrain}
          />

          <FlowPanel
            flow={flow}
            flowMode={flowMode}
            focusName={focusName}
            loading={!flows && !flowError}
            error={flowError}
            year={year}
            metric={metric}
            nameOf={(code) => names.get(code) ?? code}
            onHover={setHovered}
            onPick={(code) => setFocus(code)}
            onClear={() => setFocus(null)}
          />

          <CompareYears
            years={years}
            compareYear={compareYear}
            onChangeCompareYear={setCompareYear}
            year={year}
            onChangeYear={setPickedYear}
            grain={compareGrain}
            month={month}
            compareMonth={compareMonth}
            onMonth={setMonth}
            onCompareMonth={setCompareMonth}
            monthsByYear={monthsByYear}
            rows={ranked}
            overall={overall}
            hovered={hovered}
            onHover={setHovered}
          />

          <PinnedPanel
            data={data}
            pinned={pinned}
            color={pinColor}
            nameOf={(code) => names.get(code) ?? code}
            onRemove={(code) => setPinned((current) => current.filter((entry) => entry !== code))}
            onClear={() => setPinned([])}
            onHover={setHovered}
            metric={metric}
            year={year}
            view={view}
          />

          <Legend layout={layout} busiest={busiest} flowActive={flowMode !== "off"} grain={compareGrain} />

          <section className="exports">
            <h2>Export</h2>
            <div className="export-row">
              <button type="button" onClick={exportPng} disabled={viewMode !== "map"}>
                Map PNG
              </button>
              <button type="button" onClick={exportCsv}>Data CSV</button>
            </div>
            <p className="legend-copy">
              PNG captures the map you are looking at. CSV lists every station for
              the current selection.
            </p>
          </section>
        </aside>
      </main>

      <footer className="note">
        Source: BART monthly origin-destination counts. {" "}
        {data.meta.estimatedMonths.length > 0
          && `January 2018 is reconstructed from the published day-type averages. `}
        Independent project, not affiliated with BART.
      </footer>
    </div>
  );
}
