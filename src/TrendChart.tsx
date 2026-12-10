import { formatCompact } from "./format";

interface Series {
  name: string;
  color: string;
  values: (number | null)[];
}

interface Props {
  labels: string[];
  series: Series[];
}

const WIDTH = 300;
const HEIGHT = 140;
const PAD = 10;
const TOP = 18;

export default function TrendChart({ labels, series }: Props) {
  const values = series.flatMap((entry) => entry.values)
    .filter((value): value is number => value !== null);

  if (values.length === 0 || labels.length < 2) {
    return <p className="chart-empty">No data for this selection.</p>;
  }

  const max = Math.max(...values, 1);
  const x = (index: number) => PAD + (index / (labels.length - 1)) * (WIDTH - PAD * 2);
  const y = (value: number) => HEIGHT - PAD - (value / max) * (HEIGHT - PAD - TOP);

  const paths = series.map((entry) => {
    const parts: string[] = [];
    let open = false;
    entry.values.forEach((value, index) => {
      if (value === null) {
        open = false;
        return;
      }
      parts.push(`${open ? "L" : "M"}${x(index).toFixed(1)},${y(value).toFixed(1)}`);
      open = true;
    });
    return { ...entry, d: parts.join(" ") };
  });

  const ticks = [0, Math.floor((labels.length - 1) / 2), labels.length - 1];
  const tickLabel = (key: string) => key.slice(0, 4);

  return (
    <svg className="chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img"
      aria-label={`Trend for ${series.map((entry) => entry.name).join(", ")}`}>
      <line className="chart-grid" x1={PAD} y1={y(max)} x2={WIDTH - PAD} y2={y(max)} />
      <line className="chart-grid" x1={PAD} y1={y(0)} x2={WIDTH - PAD} y2={y(0)} />
      <text className="chart-max" x={PAD} y={TOP - 6}>{formatCompact(max)}</text>
      {paths.map((entry) => (
        <path key={entry.name} d={entry.d} fill="none" stroke={entry.color}
          strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {ticks.map((index) => (
        <text key={index} className="chart-tick"
          x={Math.min(Math.max(x(index), PAD + 12), WIDTH - PAD - 12)}
          y={HEIGHT - 1} textAnchor="middle">
          {tickLabel(labels[index])}
        </text>
      ))}
    </svg>
  );
}
