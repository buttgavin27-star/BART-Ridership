import { formatNumber } from "./format";
import type { CompareGrain, Layout } from "./types";

interface Props {
  layout: Layout;
  busiest: number;
  /** Flow mode changes what circle size means, so the size samples are hidden. */
  flowActive: boolean;
  grain: CompareGrain;
}

export default function Legend({ layout, busiest, flowActive, grain }: Props) {
  const samples = [busiest, busiest * 0.25, busiest * 0.02];

  return (
    <section className="legend">
      <h2>Lines</h2>
      <ul className="legend-lines">
        {layout.lines.map((line) => (
          <li key={line.id}>
            <span className="swatch" style={{ background: line.color }} />
            <span>
              <strong>{line.name}</strong>
              <em>{line.label}</em>
            </span>
          </li>
        ))}
      </ul>

      <h2>Circle area</h2>
      <p className="legend-copy">
        {flowActive
          ? "Circle area and shade show riders between the chosen station and this station: bigger and darker means more riders. Ringed stations are interchanges."
          : `Circle area is the selected ${grain === "month" ? "month’s" : "year’s"} ridership: the bigger the circle, the busier the station. Ringed stations are interchanges.`}
      </p>
      {!flowActive && (
        <ul className="legend-sizes">
          {samples.map((sample) => (
            <li key={sample}>
              <svg width={56} height={56} viewBox="0 0 56 56" aria-hidden="true">
                <circle cx={28} cy={28} r={Math.max(3, 20 * Math.sqrt(sample / busiest))}
                  className="station-dot" />
              </svg>
              <span>{formatNumber(sample)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
