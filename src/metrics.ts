import type { Metric, Ridership } from "./types";

export const PIN_COLORS = ["#6d28d9", "#0f766e", "#be185d", "#b45309"];

/** A stable pseudo-random colour for a station, so a station keeps its colour. */
export function randomColor(code: string): string {
  let seed = 0;
  for (let index = 0; index < code.length; index += 1) {
    seed = (seed * 131 + code.charCodeAt(index) * 17) % 3600;
  }
  return `hsl(${((seed * 137.508) % 360).toFixed(0)} 68% 46%)`;
}

/** Shade for flow mode: pale for a weak flow, dark orange for the strongest. */
export function flowColor(share: number): string {
  const weight = Math.sqrt(Math.min(1, Math.max(0, share)));
  return `hsl(24 85% ${(90 - 48 * weight).toFixed(0)}%)`;
}

export interface TrendPoint {
  label: string;
  value: number;
}

export function allYears(data: Ridership): number[] {
  return [...new Set(data.months.map((key) => Number(key.slice(0, 4))))];
}

/** Value for one station-year, or null when the station did not report it. */
export function stationValue(
  data: Ridership,
  code: string,
  year: number,
  metric: Metric,
): number | null {
  const stats = data.yearly[code]?.[String(year)];
  if (!stats) return null;
  return metric === "avg" ? stats.avgMonthly : stats.total;
}

/** Total riders (entries + exits) for one station in one month, or null. */
export function monthValue(data: Ridership, code: string, month: string): number | null {
  const index = data.months.indexOf(month);
  if (index < 0) return null;
  const pair = data.monthly[code]?.[index];
  return pair ? pair[0] + pair[1] : null;
}

export function percentChange(from: number | null, to: number | null): number | null {
  if (from === null || to === null || from <= 0) return null;
  return ((to - from) / from) * 100;
}

/** Monthly totals (entries + exits) or the yearly series for one station. */
export function trend(
  data: Ridership,
  code: string,
  kind: "monthly" | "yearly",
  metric: Metric,
): (number | null)[] {
  if (kind === "monthly") {
    return data.months.map((_, index) => {
      const pair = data.monthly[code]?.[index];
      return pair ? pair[0] + pair[1] : null;
    });
  }
  return allYears(data).map((year) => stationValue(data, code, year, metric));
}

