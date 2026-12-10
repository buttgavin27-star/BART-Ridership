import { formatNumber } from "./format";
import type { Layout } from "./types";

interface Props {
  layout: Layout;
  busiest: number;
}

export default function Legend({ layout, busiest }: Props) {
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
        Circle area is the selected year&rsquo;s ridership: the bigger the circle,
        the busier the station. Ringed stations are interchanges.
      </p>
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
    </section>
  );
}
