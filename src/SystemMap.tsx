import { useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { formatMonth, formatNumber, formatPercent } from "./format";
import { flowColor, PIN_COLORS, randomColor } from "./metrics";
import type { ColorMode, FlowView, Layout, MapView, Ridership } from "./types";

const MAX_RADIUS = 20;
const MIN_RADIUS = 3;
const TRACK_GAP = 6;

/** Left-to-right order of the parallel tracks, as on the published map. */
const LANE: Record<string, number> = {
  red: 0,
  orange: 1,
  yellow: 2,
  blue: 3,
  green: 4,
  oak: 5,
};

interface Point {
  x: number;
  y: number;
}

/** Segment normal, always oriented the same way (upwards), so adjacent lines keep
 *  their order through a bend instead of swapping sides and crossing over. */
function normalOf(a: Point, b: Point): Point {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  if (dy > 0 || (dy === 0 && dx < 0)) {
    dx = -dx;
    dy = -dy;
  }
  const length = Math.hypot(dx, dy) || 1;
  return { x: -dy / length, y: dx / length };
}

/** Pie slice of a circle centred on the origin, for multi-line stations. */
function wedgePath(radius: number, index: number, count: number): string {
  const start = (index / count) * Math.PI * 2 - Math.PI / 2;
  const end = ((index + 1) / count) * Math.PI * 2 - Math.PI / 2;
  const x1 = Math.cos(start) * radius;
  const y1 = Math.sin(start) * radius;
  const x2 = Math.cos(end) * radius;
  const y2 = Math.sin(end) * radius;
  const large = end - start > Math.PI ? 1 : 0;
  return `M 0 0 L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

interface Props {
  layout: Layout;
  data: Ridership;
  view: MapView;
  pinned: string[];
  hovered: string | null;
  colorMode: ColorMode;
  /** Set when flow mode has a chosen station; sizes and shades the circles. */
  flow: FlowView | null;
  onHover: (code: string | null) => void;
  onPin: (code: string) => void;
}

export default function SystemMap({
  layout, data, view, pinned, hovered, colorMode, flow, onHover, onPin,
}: Props) {
  const [cursor, setCursor] = useState<{ code: string; x: number; y: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const byCode = useMemo(
    () => new Map(layout.stations.map((station) => [station.code, station])),
    [layout],
  );
  const lineById = useMemo(
    () => new Map(layout.lines.map((line) => [line.id, line])),
    [layout],
  );

  const fills = useMemo(() => {
    if (flow) {
      return new Map(layout.stations.map((station) => [
        station.code,
        station.code === flow.focus
          ? "#1f2933"
          : flowColor((flow.value[station.code] ?? 0) / flow.max),
      ]));
    }
    const byLine = new Map(layout.lines.map((line) => [line.id, line.color]));
    return new Map(layout.stations.map((station) => [
      station.code,
      colorMode === "off"
        ? "#ffffff"
        : colorMode === "lines"
          ? byLine.get(station.lines[0]) ?? "#ffffff"
          : randomColor(station.code),
    ]));
  }, [layout, colorMode, flow]);

  const pointer = (event: ReactMouseEvent) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
  };

  // Touches have no hover, so the first tap shows the tooltip and the second pins.
  const pointerType = useRef("mouse");
  const lastTouch = useRef<string | null>(null);

  /** Move focus to the next station in line order. */
  const focusNeighbour = (code: string, step: number) => {
    const nodes = Array.from(svgRef.current?.querySelectorAll<SVGGElement>(".station") ?? []);
    const index = nodes.findIndex((node) => node.dataset.code === code);
    if (index < 0) return;
    nodes[(index + step + nodes.length) % nodes.length]?.focus();
  };

  /** Spoken label: name, lines and the figures for the current frame. */
  const describe = (entry: Layout["stations"][number], lines: string) => {
    const spoken = [entry.name, `${lines} line${entry.lines.length > 1 ? "s" : ""}`];
    const stats = data.yearly[entry.code]?.[String(view.year)];
    const amount = view.value[entry.code];
    if (stats && amount !== null) {
      spoken.push(`${view.metric === "avg" ? "average monthly" : "total"} ridership ${formatNumber(amount)}`);
      if (stats.rank) spoken.push(`rank ${stats.rank} of ${layout.stations.length}`);
    } else {
      spoken.push("no data for this year");
    }
    const change = view.compare.change[entry.code];
    if (change !== null) spoken.push(`${formatPercent(change)} change from ${view.compare.a}`);
    if (flow && entry.code !== flow.focus) {
      spoken.push(`${formatNumber(flow.value[entry.code] ?? 0)} riders ${flow.mode === "out" ? "to" : "from"} ${byCode.get(flow.focus)?.name ?? flow.focus}`);
    }
    return spoken.join(", ");
  };

  // Which lines run through each drawn point, so a shared track can be split into
  // parallel bands. Bend points inherit the lines that use them.
  const laneAt = useMemo(() => {
    const lanes = new Map<string, string[]>();
    for (const line of layout.lines) {
      for (const [x, y] of line.path) {
        const key = `${x},${y}`;
        const ids = lanes.get(key) ?? [];
        if (!ids.includes(line.id)) ids.push(line.id);
        lanes.set(key, ids);
      }
    }
    for (const ids of lanes.values()) ids.sort((a, b) => (LANE[a] ?? 9) - (LANE[b] ?? 9));
    return lanes;
  }, [layout]);

  // One continuous polyline per line, offset sideways by its lane so shared track
  // runs as parallel bands and never crosses at a corner.
  const tracks = useMemo(() => layout.lines.map((line) => {
    const points = line.path.map(([x, y]) => ({ x, y }));
    const normals = points.map((point, i) => {
      const parts: Point[] = [];
      if (i > 0) parts.push(normalOf(points[i - 1], point));
      if (i < points.length - 1) parts.push(normalOf(point, points[i + 1]));
      const sum = parts.reduce((acc, part) => ({ x: acc.x + part.x, y: acc.y + part.y }),
        { x: 0, y: 0 });
      const length = Math.hypot(sum.x, sum.y) || 1;
      return { x: sum.x / length, y: sum.y / length };
    });
    const at = (i: number) => {
      const lane = laneAt.get(`${points[i].x},${points[i].y}`) ?? [line.id];
      const offset = (lane.indexOf(line.id) - (lane.length - 1) / 2) * TRACK_GAP;
      return `${points[i].x + normals[i].x * offset},${points[i].y + normals[i].y * offset}`;
    };
    return {
      line,
      points: line.path.map((_, i) => at(i)).join(" "),
    };
  }), [layout, laneAt]);

  const maxBasis = flow
    ? flow.max
    : Math.max(1, ...Object.values(view.value).map((entry) => entry ?? 0));
  const radius = (code: string) => {
    const basis = (flow ? flow.value[code] : view.value[code]) ?? 0;
    return basis > 0
      ? Math.max(MIN_RADIUS, MAX_RADIUS * Math.sqrt(basis / maxBasis))
      : MIN_RADIUS;
  };


  const station = hovered ? byCode.get(hovered) : undefined;
  const stats = hovered ? data.yearly[hovered]?.[String(view.year)] : undefined;
  const opened = hovered
    ? data.stations.find((entry) => entry.code === hovered)?.firstMonth
    : null;
  const change = hovered ? view.compare.change[hovered] ?? null : null;

  const anchor = useMemo(() => {
    const hoveredStation = hovered ? byCode.get(hovered) : undefined;
    if (!hovered || !hoveredStation) return null;
    if (cursor && cursor.code === hovered) return cursor;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const scale = rect.width / layout.width;
    return { code: hovered, x: hoveredStation.x * scale, y: hoveredStation.y * scale };
  }, [hovered, cursor, byCode, layout.width]);

  const metricLabel = view.metric === "avg"
    ? `avg monthly riders in ${view.year}`
    : `riders in ${view.year}`;

  return (
    <div className="map" ref={wrapRef}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="system-map"
        role="img"
        aria-label={`Schematic BART map, ${view.year} ridership by station, change from ${view.compare.a}`}
      >
        <path
          className="water"
          d="M430 620 L540 680 L600 780 L560 880 L470 830 L420 720 Z"
        />
        <g className="place-labels" aria-hidden="true">
          <text x={185} y={620}>SAN FRANCISCO</text>
          <text x={190} y={930}>PENINSULA</text>
          <text x={700} y={370}>OAKLAND</text>
          <text x={880} y={330}>EAST BAY</text>
          <text x={700} y={1080}>SAN JOSÉ</text>
        </g>

        <g className="tracks">
          {tracks.map(({ line, points }) => (
            <polyline
              key={line.id}
              points={points}
              fill="none"
              stroke={line.color}
              strokeWidth={6}
              strokeLinecap="butt"
              strokeLinejoin="miter"
            />
          ))}
        </g>

        <g className="stations">
          {layout.stations.map((entry) => {
            const r = radius(entry.code);
            const pinIndex = pinned.indexOf(entry.code);
            const dimmed = hovered !== null && hovered !== entry.code;
            const lines = entry.lines.map((id) => lineById.get(id)?.name).join(" · ");
            const palette = !flow && colorMode === "lines" && entry.lines.length > 1
              ? entry.lines
                .map((id) => lineById.get(id)?.color)
                .filter((color): color is string => Boolean(color))
              : [];
            return (
              <g
                key={entry.code}
                data-code={entry.code}
                className={`station${entry.transfer ? " is-transfer" : ""}`}
                opacity={dimmed ? 0.35 : 1}
                tabIndex={0}
                role="button"
                aria-pressed={pinIndex >= 0}
                aria-label={describe(entry, lines)}
                transform={`translate(${entry.x} ${entry.y})`}
                onPointerDown={(event) => { pointerType.current = event.pointerType; }}
                onClick={() => {
                  if (pointerType.current === "touch") {
                    if (lastTouch.current === entry.code) {
                      lastTouch.current = null;
                      onPin(entry.code);
                    } else {
                      lastTouch.current = entry.code;
                      onHover(entry.code);
                    }
                    return;
                  }
                  onPin(entry.code);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onPin(entry.code);
                    return;
                  }
                  const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
                    : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
                  if (step !== 0) {
                    event.preventDefault();
                    focusNeighbour(entry.code, step);
                    return;
                  }
                  if (event.key === "Home" || event.key === "End") {
                    event.preventDefault();
                    const nodes = Array.from(
                      svgRef.current?.querySelectorAll<SVGGElement>(".station") ?? [],
                    );
                    (event.key === "Home" ? nodes[0] : nodes[nodes.length - 1])?.focus();
                  }
                }}
                onMouseEnter={(event) => {
                  onHover(entry.code);
                  setCursor({ code: entry.code, ...pointer(event) });
                }}
                onMouseMove={(event) => setCursor({ code: entry.code, ...pointer(event) })}
                onMouseLeave={() => {
                  setCursor(null);
                  onHover(null);
                }}
                onFocus={() => onHover(entry.code)}
                onBlur={() => onHover(null)}
              >
                <circle r={Math.max(r + 4, 12)} fill="transparent" />
                {entry.transfer && <circle r={r + 4} className="transfer-ring" />}
                {flow?.focus === entry.code && <circle r={r + 7} className="flow-focus" />}
                {pinIndex >= 0 && (
                  <circle r={r + 5.5} className="pin-ring" stroke={PIN_COLORS[pinIndex]} />
                )}
                {palette.length > 1 ? (
                  <g>
                    {palette.map((color, slice) => (
                      <path key={color} d={wedgePath(r, slice, palette.length)} fill={color} />
                    ))}
                    <circle
                      r={r}
                      className="station-outline"
                      fill="none"
                      stroke="#2b3640"
                      strokeWidth={2}
                    />
                  </g>
                ) : (
                  <circle r={r} className="station-dot" style={{ fill: fills.get(entry.code) }} />
                )}
              </g>
            );
          })}
        </g>

        <g className="station-labels" aria-hidden="true">
          {layout.stations.map((entry) => {
            const r = radius(entry.code);
            return (
              <text
                key={entry.code}
                className="station-label"
                transform={`translate(${entry.x} ${entry.y})`}
                x={entry.labelSide === "left" ? -(r + 11)
                  : entry.labelSide === "right" ? r + 11 : 0}
                y={entry.labelSide === "top" ? -(r + 9)
                  : entry.labelSide === "bottom" ? r + 12 : 4}
                textAnchor={entry.labelSide === "left" ? "end"
                  : entry.labelSide === "right" ? "start" : "middle"}
              >
                {entry.name}
              </text>
            );
          })}
        </g>
      </svg>

      {hovered && station && anchor && (
        <div
          className="tooltip"
          style={{ left: anchor.x, top: anchor.y }}
          data-flip={anchor.x > (wrapRef.current?.clientWidth ?? 0) * 0.62 ? "true" : "false"}
        >
          <p className="tooltip-name">{station.name}</p>
          <p className="tooltip-lines">
            {station.lines.map((id) => lineById.get(id)?.name).join(" · ")} line
            {station.lines.length > 1 ? "s" : ""}
          </p>
          {flow && hovered !== flow.focus && (
            <p className="tooltip-flow">
              <strong>{formatNumber(flow.value[hovered] ?? 0)}</strong>
              {" "}{flow.mode === "out" ? "to" : "from"} {byCode.get(flow.focus)?.name ?? flow.focus}
            </p>
          )}
          <p className="tooltip-value">
            {stats ? formatNumber(view.metric === "avg" ? stats.avgMonthly : stats.total) : "No data"}
            <span> {metricLabel}</span>
          </p>
          <p className="tooltip-meta">
            {stats?.rank ? `Rank #${stats.rank} of ${layout.stations.length}` : "Not open"}
            {change !== null && ` · ${formatPercent(change)} vs ${view.compare.a}`}
          </p>
          {opened && opened !== data.meta.firstMonth && (
            <p className="tooltip-note">Opened {formatMonth(opened)}</p>
          )}
        </div>
      )}
    </div>
  );
}
