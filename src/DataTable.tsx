import { formatNumber, formatPercent } from "./format";
import type { Layout, MapView } from "./types";

interface Props {
  layout: Layout;
  view: MapView;
}

/** The "View as table" alternative to the map: every station, same figures. */
export default function DataTable({ layout, view }: Props) {
  const lineName = (id: string) => layout.lines.find((line) => line.id === id)?.name ?? id;
  const compare = view.compare;

  const rows = layout.stations
    .map((station) => ({
      station,
      rank: view.rank[station.code] ?? null,
      from: compare.aValue[station.code],
      to: view.value[station.code],
      change: compare.change[station.code],
    }))
    .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));

  return (
    <section className="data-table" aria-labelledby="data-table-heading">
      <div className="table-head">
        <h2 id="data-table-heading">Station table</h2>
        <span className="table-note">{compare.a} → {view.periodLabel}, {view.valueName}</span>
      </div>
      <div className="table-scroll">
        <table>
          <caption>
            {view.periodLabel} {view.valueName} by station, busiest first. Change is measured
            from {compare.a}; the map uses the same size and colour figures.
          </caption>
          <thead>
            <tr>
              <th scope="col">Station</th>
              <th scope="col">Lines</th>
              <th scope="col">{view.periodLabel}</th>
              <th scope="col">Rank</th>
              <th scope="col">{compare.a}</th>
              <th scope="col">Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ station, rank, from, to, change }) => (
              <tr key={station.code}>
                <th scope="row">{station.name}</th>
                <td>{station.lines.map(lineName).join(" · ")}</td>
                <td>{to === null ? "—" : formatNumber(to)}</td>
                <td>{rank ? `#${rank}` : "—"}</td>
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
