import type { ColorMode, CompareGrain, FlowMode, Metric } from "./types";

interface Props {
  years: number[];
  year: number;
  onYear: (year: number) => void;
  playing: boolean;
  onTogglePlay: () => void;
  metric: Metric;
  onMetric: (metric: Metric) => void;
  colorMode: ColorMode;
  onColorMode: (mode: ColorMode) => void;
  flowMode: FlowMode;
  onFlowMode: (mode: FlowMode) => void;
  partialMonths: number | null;
  grain: CompareGrain;
  onGrain: (grain: CompareGrain) => void;
}

export default function Controls({
  years, year, onYear, playing, onTogglePlay, metric, onMetric,
  colorMode, onColorMode, flowMode, onFlowMode, partialMonths, grain, onGrain,
}: Props) {
  const monthMode = grain === "month";
  return (
    <section className="controls" aria-label="Map controls">
      <div className="year-row">
        <span className="year-value">{year}</span>
        <button type="button" className="play" onClick={onTogglePlay}
          aria-label={playing ? "Pause" : "Play through the years"}>
          {playing ? "❚❚" : "▶"}
        </button>
        {partialMonths !== null && (
          <span className="badge">{partialMonths} of 12 months</span>
        )}
      </div>

      <input
        type="range"
        min={0}
        max={years.length - 1}
        step={1}
        value={Math.max(0, years.indexOf(year))}
        onChange={(event) => onYear(years[Number(event.target.value)])}
        aria-label="Year"
      />
      <div className="year-ticks" aria-hidden="true">
        {years.map((entry) => <span key={entry}>{String(entry).slice(2)}</span>)}
      </div>

      <div className="segmented triple metric" role="group" aria-label="Ridership period">
        <button type="button" aria-pressed={!monthMode && metric === "avg"}
          onClick={() => { if (monthMode) onGrain("year"); onMetric("avg"); }}>
          Avg monthly
        </button>
        <button type="button" aria-pressed={!monthMode && metric === "total"}
          onClick={() => { if (monthMode) onGrain("year"); onMetric("total"); }}>
          Year total
        </button>
        <button type="button" aria-pressed={monthMode} onClick={() => onGrain("month")}>
          One month
        </button>
      </div>

      <span className="control-label" id="color-label">Color</span>
      <div className="segmented triple" role="group" aria-labelledby="color-label">
        {(["off", "random", "lines"] as ColorMode[]).map((entry) => (
          <button key={entry} type="button" aria-pressed={colorMode === entry}
            onClick={() => onColorMode(entry)}>
            {entry === "off" ? "None" : entry === "random" ? "Random" : "Lines"}
          </button>
        ))}
      </div>

      <span className="control-label" id="flow-label">Flow</span>
      <div className="segmented triple" role="group" aria-labelledby="flow-label">
        {(["off", "out", "in"] as FlowMode[]).map((entry) => (
          <button key={entry} type="button" aria-pressed={flowMode === entry}
            onClick={() => onFlowMode(entry)}>
            {entry === "off" ? "No flow" : entry === "out" ? "Outflow" : "Inflow"}
          </button>
        ))}
      </div>
    </section>
  );
}
