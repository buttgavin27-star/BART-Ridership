export type LabelSide = "left" | "right" | "top" | "bottom";
export type Metric = "avg" | "total";
/** Compare whole years, or one month inside each year. */
export type CompareGrain = "year" | "month";
/** How stations are coloured on the map and in the rank chart. */
export type ColorMode = "lines" | "random" | "off";

/** Which panel fills the stage. */
export type ViewMode = "map" | "table" | "chart" | "article";

/** Flow mode: off, riders leaving a station, or riders arriving at it. */
export type FlowMode = "off" | "out" | "in";

export interface Line {
  id: string;
  name: string;
  color: string;
  label: string;
  /** Stations the line calls at, in order. */
  stations: string[];
  /** Drawing geometry, including non-station bend points. */
  path: [number, number][];
}

export interface Station {
  code: string;
  name: string;
  x: number;
  y: number;
  labelSide: LabelSide;
  lines: string[];
  transfer: boolean;
}

export interface Layout {
  width: number;
  height: number;
  lines: Line[];
  stations: Station[];
}

export type MapStyle = "schematic" | "geo";

/** Geographic view: official station coordinates and real track alignments. */
export interface GeoLayout {
  stations: Record<string, [number, number]>;
  lines: { id: string; color: string; points: [number, number][] }[];
}

export interface YearStats {
  months: number;
  entries: number;
  exits: number;
  total: number;
  avgMonthly: number;
  estimated: boolean;
  rank?: number;
  pctOf2019: number | null;
}

export interface Ridership {
  meta: {
    months: number;
    firstMonth: string;
    lastMonth: string;
    missingMonths: string[];
    partialYears: { year: number; months: number }[];
    estimatedMonths: string[];
    stations: number;
    metric: string;
    rankBy: string;
  };
  months: string[];
  stations: { code: string; name: string; firstMonth: string | null }[];
  monthly: Record<string, ([number, number] | null)[]>;
  yearly: Record<string, Record<string, YearStats>>;
}

/** Yearly origin-destination counts: years[year][entry][exit] = riders. */
export interface FlowData {
  meta: { metric: string; layout: string; monthsByYear: Record<string, number> };
  years: Record<string, Record<string, Record<string, number>>>;
}

/** Riders travelling between one chosen station and every other station. */
export interface FlowView {
  mode: "out" | "in";
  focus: string;
  value: Record<string, number>;
  total: number;
  max: number;
}

export interface CompareView {
  /** Display label of the baseline period: "2019" or "Jan 2019". */
  a: string;
  /** Display label of the current period: "2025" or "Mar 2025". */
  b: string;
  aValue: Record<string, number | null>;
  bValue: Record<string, number | null>;
  change: Record<string, number | null>;
}

/** Everything the map needs to encode one frame. */
export interface MapView {
  metric: Metric;
  year: number;
  grain: CompareGrain;
  /** "2025" or "Mar 2025". */
  periodLabel: string;
  /** "average monthly ridership", "total ridership" or "ridership". */
  valueName: string;
  /** Short label for tooltips, e.g. "avg monthly riders in 2025". */
  valueNote: string;
  value: Record<string, number | null>;
  rank: Record<string, number | null>;
  compare: CompareView;
}
