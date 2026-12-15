import type { ColorMode, CompareGrain, FlowMode, MapStyle, Metric, ViewMode } from "./types";

/** View state that can be shared in the query string. */
export interface UrlState {
  year?: number;
  metric?: Metric;
  pinned?: string[];
  compareYear?: number;
  grain?: CompareGrain;
  month?: number;
  compareMonth?: number;
  colours?: ColorMode;
  map?: MapStyle;
  view?: ViewMode;
  flow?: FlowMode;
  focus?: string;
}

const METRICS: Metric[] = ["avg", "total"];
const COLOR_MODES: ColorMode[] = ["lines", "random", "off"];
const STYLES: MapStyle[] = ["schematic", "geo"];
const VIEWS: ViewMode[] = ["map", "table", "chart", "article"];
const FLOW_MODES: FlowMode[] = ["out", "in", "off"];

function pick<T extends string>(value: string | null, allowed: T[]): T | undefined {
  if (!value) return undefined;
  return allowed.find((entry) => entry === value);
}

function readYear(value: string | null): number | undefined {
  if (!value) return undefined;
  const year = Number(value);
  return Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : undefined;
}

function readMonth(value: string | null): number | undefined {
  if (!value) return undefined;
  const month = Number(value);
  return Number.isInteger(month) && month >= 1 && month <= 12 ? month : undefined;
}

export function readUrlState(): UrlState {
  const params = new URLSearchParams(window.location.search);
  const pinned = (params.get("pin") ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, 4);
  return {
    year: readYear(params.get("y")),
    metric: pick(params.get("metric"), METRICS),
    pinned: pinned.length > 0 ? pinned : undefined,
    compareYear: readYear(params.get("a")),
    grain: params.get("g") === "month" ? "month" : undefined,
    month: readMonth(params.get("m")),
    compareMonth: readMonth(params.get("am")),
    colours: pick(params.get("c"), COLOR_MODES),
    map: pick(params.get("map"), STYLES),
    view: pick(params.get("v"), VIEWS),
    flow: pick(params.get("f"), FLOW_MODES),
    focus: (params.get("focus") ?? "").trim().slice(0, 4) || undefined,
  };
}

/** Replace the address bar without adding a history entry, so links stay shareable. */
export function writeUrlState(state: UrlState): void {
  const params = new URLSearchParams();
  if (state.year) params.set("y", String(state.year));
  if (state.metric && state.metric !== "avg") params.set("metric", state.metric);
  if (state.pinned && state.pinned.length > 0) params.set("pin", state.pinned.join(","));
  if (state.compareYear && state.compareYear !== 2019) params.set("a", String(state.compareYear));
  if (state.grain === "month") {
    params.set("g", "month");
    if (state.month) params.set("m", String(state.month));
    if (state.compareMonth) params.set("am", String(state.compareMonth));
  }
  if (state.colours && state.colours !== "off") params.set("c", state.colours);
  if (state.map && state.map !== "schematic") params.set("map", state.map);
  if (state.view && state.view !== "map") params.set("v", state.view);
  if (state.flow && state.flow !== "off") params.set("f", state.flow);
  if (state.focus && state.flow && state.flow !== "off") params.set("focus", state.focus);
  const query = params.toString();
  const next = `${window.location.pathname}${query ? `?${query}` : ""}`;
  if (next !== `${window.location.pathname}${window.location.search}`) {
    window.history.replaceState(null, "", next);
  }
}
