import { useState } from "react";
import TrendChart from "./TrendChart";
import { allYears, trend } from "./metrics";
import { formatNumber, formatPercent } from "./format";
import type { MapView, Metric, Ridership } from "./types";

interface Props {
  data: Ridership;
  pinned: string[];
  color: (code: string) => string;
  nameOf: (code: string) => string;
  onRemove: (code: string) => void;
  onClear: () => void;
  onHover: (code: string | null) => void;
  metric: Metric;
  year: number;
  view: MapView;
}

export default function PinnedPanel({
  data, pinned, color, nameOf, onRemove, onClear, onHover, metric, year, view,
}: Props) {
  const [kind, setKind] = useState<"monthly" | "yearly">("monthly");

  if (pinned.length === 0) {
    return (
      <section className="pinned pinned-empty">
        <h2>Compare stations</h2>
        <p className="legend-copy">
          Click a station on the map to pin it. Pin up to four to compare their
          trend and totals, or press Esc to clear.
        </p>
      </section>
    );
  }

  const monthMode = view.grain === "month";
  const labels = kind === "monthly" ? data.months : allYears(data).map(String);
  const series = pinned.map((code) => ({
    name: nameOf(code),
    color: color(code),
    values: trend(data, code, kind, metric),
  }));

  return (
    <section className="pinned">
      <div className="pinned-head">
        <h2>Compare stations</h2>
        <button type="button" className="link" onClick={onClear}>Clear</button>
      </div>

      <ul className="chips">
        {pinned.map((code) => (
          <li key={code}>
            <button type="button" onClick={() => onRemove(code)}
              onMouseEnter={() => onHover(code)} onMouseLeave={() => onHover(null)}
              aria-label={`Remove ${nameOf(code)}`}>
              <i style={{ background: color(code) }} />
              {nameOf(code)}
              <span aria-hidden="true">×</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="segmented small" role="group" aria-label="Trend interval">
        <button type="button" aria-pressed={kind === "monthly"}
          onClick={() => setKind("monthly")}>Monthly</button>
        <button type="button" aria-pressed={kind === "yearly"}
          onClick={() => setKind("yearly")}>Yearly</button>
      </div>

      <TrendChart labels={labels} series={series} />

      <table className="stats">
        <thead>
          <tr>
            <th scope="col">Station</th>
            <th scope="col">{monthMode ? view.periodLabel : year}</th>
            <th scope="col">Rank</th>
            <th scope="col">{monthMode ? `Vs ${view.compare.a}` : "Vs 2019"}</th>
          </tr>
        </thead>
        <tbody>
          {pinned.map((code) => {
            const stats = data.yearly[code]?.[String(year)];
            const amount = monthMode
              ? view.value[code] ?? null
              : stats ? (metric === "avg" ? stats.avgMonthly : stats.total) : null;
            const rank = monthMode ? view.rank[code] ?? null : stats?.rank ?? null;
            const pct = monthMode ? view.compare.change[code] ?? null : stats?.pctOf2019 ?? null;
            return (
              <tr key={code}>
                <th scope="row"><i style={{ background: color(code) }} />{nameOf(code)}</th>
                <td>{amount === null ? "—" : formatNumber(amount)}</td>
                <td>{rank ? `#${rank}` : "—"}</td>
                <td>{pct === null ? "—" : monthMode ? formatPercent(pct) : `${pct.toFixed(1)}%`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="legend-copy">
        {monthMode
          ? `${view.periodLabel} ridership. Percentages compare with ${view.compare.a}.`
          : `${metric === "avg" ? "Average monthly ridership" : "Total ridership"} in ${year}. Percentages compare with the 2019 pre-pandemic average.`}
      </p>
    </section>
  );
}
