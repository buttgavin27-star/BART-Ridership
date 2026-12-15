import type { Ridership } from "./types";

export const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const number = new Intl.NumberFormat("en-US");

export function formatNumber(value: number): string {
  return number.format(Math.round(value));
}

/** "2018-05" -> "May 2018". */
export function formatMonth(key: string): string {
  const [year, month] = key.split("-");
  return `${MONTH_NAMES[Number(month) - 1]} ${year}`;
}

/** 1 -> "Jan". */
export function monthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? "";
}

/** 2025 and 3 -> "2025-03". */
export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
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
