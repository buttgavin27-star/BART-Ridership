import type { Ridership } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const number = new Intl.NumberFormat("en-US");

export function formatNumber(value: number): string {
  return number.format(Math.round(value));
}

/** "2018-05" -> "May 2018". */
export function formatMonth(key: string): string {
  const [year, month] = key.split("-");
  return `${MONTHS[Number(month) - 1]} ${year}`;
}

/** "880,341" -> "880k", "1,234,567" -> "1.2M". */
export function formatCompact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(Math.round(value));
}

export function formatPercent(value: number | null): string {
  if (value === null) return "no data";
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
}

/** Latest year with all twelve months, so averages stay comparable. */
export function latestFullYear(data: Ridership): number {
  const partial = new Set(data.meta.partialYears.map((entry) => entry.year));
  const years = Object.keys(data.yearly[data.stations[0].code]).map(Number);
  return Math.max(...years.filter((year) => !partial.has(year)));
}
