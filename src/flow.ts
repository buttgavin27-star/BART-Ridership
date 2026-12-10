import type { FlowData, FlowMode, FlowView, Metric } from "./types";

/**
 * Riders between the chosen station and every other station in one year.
 *
 * "out" counts riders who enter at the station, keyed by where they get off.
 * "in" counts riders who exit at the station, keyed by where they got on.
 */
export function flowView(
  flows: FlowData,
  year: number,
  metric: Metric,
  mode: FlowMode,
  focus: string | null,
): FlowView | null {
  if (mode === "off" || !focus) return null;
  const matrix = flows.years[String(year)];
  if (!matrix) return null;
  const scale = metric === "avg" ? 1 / (flows.meta.monthsByYear[String(year)] ?? 12) : 1;

  const value: Record<string, number> = {};
  let total = 0;
  if (mode === "out") {
    for (const [to, count] of Object.entries(matrix[focus] ?? {})) {
      if (count > 0) value[to] = count * scale;
      total += count * scale;
    }
  } else {
    for (const [from, row] of Object.entries(matrix)) {
      const count = row[focus] ?? 0;
      if (count > 0) value[from] = count * scale;
      total += count * scale;
    }
  }
  value[focus] = 0; // no one rides from a station to itself
  return {
    mode,
    focus,
    value,
    total,
    max: Math.max(1, ...Object.values(value)),
  };
}
