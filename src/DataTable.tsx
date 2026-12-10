import { formatNumber, formatPercent } from "./format";
import type { Layout, MapView, Ridership } from "./types";

interface Props {
  layout: Layout;
  data: Ridership;
  view: MapView;
}

/** The "View as table" alternative to the map: every station, same figures. */
export default function DataTable({ layout, data, view }: Props) {
  const lineName = (id: string) => layout.lines.find((line) => line.id === id)?.name ?? id;
  const compare = view.compare;
  const metricName = view.metric === "avg" ? "average monthly ridership" : "total ridership";

  const rows = layout.stations
    .map((station) => ({
      station,
      stats: data.yearly[station.code]?.[String(view.year)],
      from: compare.aValue[station.code],
      to: view.value[station.code],
      change: compare.change[station.code],
    }))
    .sort((a, b) => (a.stats?.rank ?? 999) - (b.stats?.rank ?? 999));

  return (
    <section className="data-table" aria-labelledby="data-table-heading">
      <div className="table-head">
        <h2 id="data-table-heading">Station table</h2>
        <span className="table-note">{compare.a} → {view.year}, {metricName}</span>
      </div>
      <div className="table-scroll">
        <table>
          <caption>
            {view.year} {metricName} by station, busiest first. Change is measured
            from {compare.a}; the map uses the same size and colour figures.
          </caption>
          <thead>
            <tr>
              <th scope="col">Station</th>
              <th scope="col">Lines</th>
              <th scope="col">{view.year}</th>
              <th scope="col">Rank</th>
              <th scope="col">{compare.a}</th>
              <th scope="col">Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ station, stats, from, to, change }) => (
              <tr key={station.code}>
                <th scope="row">{station.name}</th>
                <td>{station.lines.map(lineName).join(" · ")}</td>
                <td>{to === null ? "—" : formatNumber(to)}</td>
                <td>{stats?.rank ? `#${stats.rank}` : "—"}</td>
                <td>{from === null ? "—" : formatNumber(from)}</td>
                <td>{formatPercent(change)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
