import { useState } from "react";
import { formatNumber } from "./format";
import { flowColor } from "./metrics";
import type { FlowMode, FlowView, Metric } from "./types";

interface Props {
  flow: FlowView | null;
  flowMode: FlowMode;
  focusName: string | null;
  loading: boolean;
  error: boolean;
  year: number;
  metric: Metric;
  nameOf: (code: string) => string;
  onHover: (code: string | null) => void;
  onPick: (code: string) => void;
  onClear: () => void;
}

export default function FlowPanel({
  flow, flowMode, focusName, loading, error, year, metric, nameOf, onHover, onPick, onClear,
}: Props) {
  const [showAll, setShowAll] = useState(false);

  if (flowMode === "off") return null;
  const outflow = flowMode === "out";

  if (error) {
    return (
      <section className="flow-panel">
        <h2>Flows</h2>
        <p className="legend-copy">Could not load the station-to-station flow data.</p>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="flow-panel">
        <h2>Flows</h2>
        <p className="legend-copy">Loading station-to-station flows…</p>
      </section>
    );
  }

  if (!focusName) {
    return (
      <section className="flow-panel">
        <h2>Flows</h2>
        <p className="legend-copy">
          Click a station on the map to see {outflow ? "where its riders get off" : "where its riders got on"}.
        </p>
      </section>
    );
  }

  const rows = Object.entries(flow?.value ?? {})
    .filter(([code, value]) => code !== flow?.focus && value > 0)
    .sort((a, b) => b[1] - a[1]);
  const shown = showAll ? rows : rows.slice(0, 10);

  return (
    <section className="flow-panel">
      <div className="pinned-head">
        <h2>{outflow ? "Where riders go" : "Where riders come from"}</h2>
        <button type="button" className="link" onClick={onClear}>Clear</button>
      </div>

      <p className="legend-copy">
        {outflow
          ? `Riders who enter at ${focusName} in ${year}, and the stations they get off at.`
          : `Riders who exit at ${focusName} in ${year}, and the stations they entered at.`}
      </p>

      <p className="flow-total">
        {formatNumber(flow?.total ?? 0)}
        <span>{metric === "avg" ? " avg monthly riders" : ` riders in ${year}`}</span>
      </p>

      {rows.length === 0 ? (
        <p className="legend-copy">No flows recorded for {focusName} in {year}.</p>
      ) : (
        <ul className="flow-list">
          {shown.map(([code, value]) => {
            const share = flow && flow.total > 0 ? (value / flow.total) * 100 : 0;
            return (
              <li key={code}>
                <button
                  type="button"
                  onClick={() => onPick(code)}
                  onMouseEnter={() => onHover(code)}
                  onMouseLeave={() => onHover(null)}
                  aria-label={`${nameOf(code)}, ${formatNumber(value)} riders, ${share.toFixed(1)} percent`}
                >
                  <span className="flow-name">{nameOf(code)}</span>
                  <span className="flow-bar">
                    <i
                      style={{
                        width: `${Math.max(2, (value / (flow?.max ?? 1)) * 100)}%`,
                        background: flowColor(value / (flow?.max ?? 1)),
                      }}
                    />
                  </span>
                  <span className="flow-value">
                    {formatNumber(value)}
                    <em>{share.toFixed(0)}%</em>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {rows.length > 10 && (
        <button type="button" className="link" onClick={() => setShowAll((current) => !current)}>
          {showAll ? "Show top 10" : `Show all ${rows.length} stations`}
        </button>
      )}

      <p className="legend-copy">
        Circle size and shade show these riders. Click a station to focus it.
      </p>
    </section>
  );
}
