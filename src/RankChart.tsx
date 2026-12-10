import { useMemo } from "react";
import { latestFullYear } from "./format";
import { allYears, randomColor } from "./metrics";
import type { ColorMode, Layout, Ridership } from "./types";

const WIDTH = 720;
const PAD = { top: 30, right: 176, bottom: 28, left: 32 };

/** Smallest gap between two station labels on the right, in viewBox units. */
const LABEL_GAP = 14;

/** Vertical room per extra station, and the smallest chart height. */
const ROW_GAP = 26;
const MIN_HEIGHT = 800;


interface Props {
  layout: Layout;
  data: Ridership;
  topN: number;
  onTopN: (value: number) => void;
  year: number;
  hovered: string | null;
  colorMode: ColorMode;
  onHover: (code: string | null) => void;
}

const TOP_CHOICES = [10, 15, 25];

/** Bump chart of station rank by year, linked to the map on hover. */
export default function RankChart({
  layout, data, topN, onTopN, year, hovered, colorMode, onHover,
}: Props) {
  const years = useMemo(() => allYears(data), [data]);
  const topChoices = [...new Set([...TOP_CHOICES, layout.stations.length])];
  // Station colours follow the BART lines, or a stable random palette.
  const colorOf = useMemo(() => {
    const byLine = new Map(layout.lines.map((line) => [line.id, line.color]));
    return new Map(layout.stations.map((station) => [
      station.code,
      colorMode === "off"
        ? "#8b95a1"
        : colorMode === "lines"
          ? byLine.get(station.lines[0]) ?? "#8b95a1"
          : randomColor(station.code),
    ]));
  }, [layout, colorMode]);
  const lineColorsById = useMemo(
    () => new Map(layout.lines.map((line) => [line.id, line.color])),
    [layout],
  );
  const focusYear = latestFullYear(data);
  const focusIndex = years.indexOf(focusYear);
  const height = Math.max(MIN_HEIGHT, PAD.top + PAD.bottom + (topN - 1) * ROW_GAP);

  const series = useMemo(() => layout.stations
    .map((station) => ({
      code: station.code,
      name: station.name,
      color: colorOf.get(station.code) ?? "#8b95a1",
      // One colour per line the station serves, for the multi-coloured stroke.
      lineColors: station.lines
        .map((id) => lineColorsById.get(id))
        .filter((color): color is string => Boolean(color)),
      ranks: years.map((entry) => data.yearly[station.code]?.[String(entry)]?.rank ?? null),
    }))
    .filter((entry) => entry.ranks.some((rank) => rank !== null))
    .sort((a, b) => (a.ranks[focusIndex] ?? 99) - (b.ranks[focusIndex] ?? 99))
    .slice(0, topN), [layout, data, years, topN, focusIndex, colorOf, lineColorsById]);

  const maxRank = Math.max(4, ...series.flatMap((entry) => entry.ranks.map((rank) => rank ?? 0)));

  const x = (index: number) => PAD.left
    + (index / Math.max(1, years.length - 1)) * (WIDTH - PAD.left - PAD.right);
  const y = (rank: number) => PAD.top
    + ((rank - 1) / Math.max(1, maxRank - 1)) * (height - PAD.top - PAD.bottom);

  const plotted = series.map((entry) => {
    const parts: string[] = [];
    entry.ranks.forEach((rank, index) => {
      if (rank === null) return;
      const previous = index > 0 ? entry.ranks[index - 1] : null;
      parts.push(`${previous === null ? "M" : "L"}${x(index).toFixed(1)},${y(rank).toFixed(1)}`);
    });
    const lastIndex = entry.ranks.reduce<number>(
      (acc, rank, index) => (rank === null ? acc : index),
      -1,
    );
    return {
      ...entry,
      path: parts.join(" "),
      lastIndex,
      lastRank: lastIndex >= 0 ? entry.ranks[lastIndex] : null,
    };
  });

  // Labels sit in a column on the right; nudge them apart so neighbouring
  // stations stay readable, then slide the block back inside the chart.
  const labelY = new Map<string, number>();
  const labels = plotted
    .filter((entry) => entry.lastRank !== null && entry.lastIndex >= 0)
    .map((entry) => ({ code: entry.code, y: y(entry.lastRank!) }))
    .sort((a, b) => a.y - b.y);
  let previousY = Number.NEGATIVE_INFINITY;
  for (const label of labels) {
    label.y = Math.max(label.y, previousY + LABEL_GAP);
    previousY = label.y;
    labelY.set(label.code, label.y);
  }
  const overflow = labels.length > 0 ? labels[labels.length - 1].y - (height - PAD.bottom) : 0;
  if (overflow > 0) {
    for (const label of labels) labelY.set(label.code, label.y - overflow);
  }

  const ticks = Array.from({ length: maxRank }, (_, index) => index + 1);

  return (
    <section className="rank" aria-labelledby="rank-heading">
      <div className="rank-head">
        <div>
          <h2 id="rank-heading">Rank by year</h2>
          <p className="legend-copy">
            Rank among all {layout.stations.length} stations by average monthly ridership.
            Hover a line to highlight that station on the map.
          </p>
        </div>
        <label className="rank-top">
          <span>Top</span>
          <select value={topN} onChange={(event) => onTopN(Number(event.target.value))}>
            {topChoices.map((choice) => (
              <option key={choice} value={choice}>
                {choice >= layout.stations.length ? "All" : choice}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="rank-scroll">
        <svg
          viewBox={`0 0 ${WIDTH} ${height}`}
          className="rank-chart"
          role="img"
          aria-label={`Station rank from ${years[0]} to ${years[years.length - 1]} for ${
            topN >= layout.stations.length ? `all ${layout.stations.length}` : `the top ${topN}`
          } stations. ${focusYear} is highlighted over ${year}.`}
        >
          <rect
            className="rank-focus"
            x={x(focusIndex) - 15}
            y={PAD.top - 6}
            width={30}
            height={height - PAD.top - PAD.bottom + 12}
          />
          {ticks.map((rank) => (
            <g key={rank}>
              <line className="rank-grid" x1={PAD.left} x2={WIDTH - PAD.right} y1={y(rank)} y2={y(rank)} />
              <text className="rank-axis" x={PAD.left - 8} y={y(rank) + 3.5} textAnchor="end">
                #{rank}
              </text>
            </g>
          ))}
          {years.map((entry, index) => (
            <text key={entry} className="rank-year" x={x(index)} y={PAD.top - 10} textAnchor="middle">
              {entry}
            </text>
          ))}

          {plotted.map((entry) => {
            const active = hovered === entry.code;
            const dim = hovered !== null && !active;
            const label = labelY.get(entry.code);
            const { lastRank } = entry;
            // A station on several BART lines gets one stripe per line.
            const strokes = colorMode === "lines" && entry.lineColors.length > 1
              ? entry.lineColors
              : [entry.color];
            const width = strokes.length > 1 ? (active ? 1.9 : 1.15) : (active ? 2.8 : 2);
            return (
              <g
                key={entry.code}
                onPointerEnter={() => onHover(entry.code)}
                onPointerLeave={() => onHover(null)}
              >
                <path d={entry.path} fill="none" className="rank-hit" />
                {strokes.map((stroke, index) => (
                  <path
                    key={`${stroke}-${index}`}
                    d={entry.path}
                    fill="none"
                    className="rank-line"
                    style={{
                      stroke,
                      strokeWidth: width,
                      transform: strokes.length > 1
                        ? `translateY(${(index - (strokes.length - 1) / 2) * 1.6}px)`
                        : undefined,
                    }}
                    data-active={active}
                    data-dim={dim}
                  />
                ))}
                {lastRank !== null && label !== undefined && entry.lastIndex >= 0 && (
                  <>
                    <line
                      className="rank-leader"
                      x1={x(entry.lastIndex) + 3}
                      x2={WIDTH - PAD.right + 6}
                      y1={y(lastRank)}
                      y2={label}
                      style={{ stroke: entry.color }}
                      data-dim={dim}
                    />
                    <text
                      className="rank-label"
                      x={WIDTH - PAD.right + 10}
                      y={label + 3.5}
                      data-active={active}
                      data-dim={dim}
                    >
                      {entry.name}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="legend-copy rank-note">
        2026 covers ten months, so its ranks rest on a shorter average.
      </p>
    </section>
  );
}
