import { useEffect, useMemo, useRef, useState } from "react";
import {
  Map as MapLibreMap, NavigationControl, Popup, setWorkerUrl,
  type GeoJSONSource, type MapLayerMouseEvent,
} from "maplibre-gl";
// MapLibre works out its worker URL at runtime, which the bundler cannot follow,
// so point it at the worker file Vite emits.
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { Feature, FeatureCollection, Point } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
import { formatMonth, formatNumber, formatPercent } from "./format";
import { flowColor, PIN_COLORS, randomColor } from "./metrics";
import type { ColorMode, FlowView, GeoLayout, Layout, MapView, Ridership } from "./types";

const MAX_RADIUS = 20;
const MIN_RADIUS = 3;
/** Station names are only worth showing once the map is zoomed in. */
const LABEL_ZOOM = 11;

setWorkerUrl(maplibreWorkerUrl);

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const ATTRIBUTION = "OpenFreeMap © OpenMapTiles © OpenStreetMap";

/** Parallel bands, as on the published map: lines share track, so nudge each one
 *  sideways by its own few pixels instead of painting over its neighbours. */
const LANE_OFFSET: Record<string, number> = {
  red: -8,
  orange: -4,
  yellow: 0,
  blue: 4,
  green: 8,
  oak: 0,
};

interface StationProps {
  code: string;
  name: string;
  radius: number;
  ring: number;
  fill: string;
  opacity: number;
  transfer: boolean;
  pin: string;
  pinRadius: number;
  focus: boolean;
  focusRadius: number;
}

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

function radiusFor(basis: number, maxBasis: number): number {
  return basis > 0
    ? Math.max(MIN_RADIUS, MAX_RADIUS * Math.sqrt(basis / maxBasis))
    : MIN_RADIUS;
}

interface Props {
  layout: Layout;
  geo: GeoLayout;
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

export default function GeoMap({
  layout, geo, data, view, pinned, hovered, colorMode, flow, onHover, onPin,
}: Props) {
  const holderRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const [ready, setReady] = useState(false);
  const [painted, setPainted] = useState(false);
  // Map handlers are bound once, so they read the latest callbacks here.
  const callbacks = useRef({ onHover, onPin });
  callbacks.current = { onHover, onPin };

  const byCode = useMemo(() => new Map(layout.stations.map((s) => [s.code, s])), [layout]);
  const lineById = useMemo(() => new Map(layout.lines.map((l) => [l.id, l])), [layout]);
  const fills = useMemo(() => {
    const byLine = new Map(layout.lines.map((line) => [line.id, line.color]));
    return new Map(layout.stations.map((station) => [
      station.code,
      colorMode === "off"
        ? "#ffffff"
        : colorMode === "lines"
          ? byLine.get(station.lines[0]) ?? "#ffffff"
          : randomColor(station.code),
    ]));
  }, [layout, colorMode]);

  const linesGeo = useMemo<FeatureCollection>(() => ({
    type: "FeatureCollection",
    features: geo.lines.map((line) => ({
      type: "Feature",
      properties: { color: line.color, offset: LANE_OFFSET[line.id] ?? 0 },
      geometry: {
        type: "LineString",
        coordinates: line.points.map(([lat, lon]) => [lon, lat]),
      },
    })),
  }), [geo]);

  // Build the map once per data set.
  useEffect(() => {
    const holder = holderRef.current;
    if (!holder || mapRef.current) return;
    const points = layout.stations
      .map((station) => geo.stations[station.code])
      .filter(Boolean) as [number, number][];
    const lons = points.map((point) => point[1]);
    const lats = points.map((point) => point[0]);

    const map = new MapLibreMap({
      container: holder,
      style: STYLE_URL,
      bounds: [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]],
      fitBoundsOptions: { padding: 30 },
      minZoom: 9,
      maxZoom: 15,
      // Keep the drawing buffer so the PNG export can read the canvas.
      canvasContextAttributes: { preserveDrawingBuffer: true },
      attributionControl: { compact: true, customAttribution: ATTRIBUTION },
    });
    map.scrollZoom.disable();
    map.addControl(new NavigationControl({ showCompass: false }), "top-left");
    map.on("error", (event) => console.error("maplibre", event.error));
    // The map can keep fetching glyphs long after the first paint, so treat
    // "idle" as a hint and fall back to a timer.
    const timer = window.setTimeout(() => setPainted(true), 6000);
    map.once("idle", () => setPainted(true));

    // "load" waits for the first full render (glyphs included); "style.load" fires as
    // soon as the basemap style is parsed, which is all the overlays need.
    map.on("style.load", () => {
      if (map.getSource("stations")) return;
      map.addSource("lines", { type: "geojson", data: linesGeo });
      map.addLayer({
        id: "lines",
        type: "line",
        source: "lines",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": 3,
          "line-offset": ["get", "offset"],
          "line-opacity": 0.95,
        },
      });

      map.addSource("stations", { type: "geojson", data: EMPTY });
      map.addLayer({
        id: "transfer-rings",
        type: "circle",
        source: "stations",
        filter: ["==", ["get", "transfer"], true],
        paint: {
          "circle-radius": ["get", "ring"],
          "circle-color": "rgba(0,0,0,0)",
          "circle-stroke-color": "#2b3640",
          "circle-stroke-width": 1.2,
          "circle-opacity": ["get", "opacity"],
        },
      });
      map.addLayer({
        id: "station-pins",
        type: "circle",
        source: "stations",
        filter: ["!=", ["get", "pin"], ""],
        paint: {
          "circle-radius": ["get", "pinRadius"],
          "circle-color": "rgba(0,0,0,0)",
          "circle-stroke-color": ["get", "pin"],
          "circle-stroke-width": 2.5,
        },
      });
      map.addLayer({
        id: "flow-focus",
        type: "circle",
        source: "stations",
        filter: ["==", ["get", "focus"], true],
        paint: {
          "circle-radius": ["get", "focusRadius"],
          "circle-color": "rgba(0,0,0,0)",
          "circle-stroke-color": "#1f2933",
          "circle-stroke-width": 2.5,
        },
      });
      map.addLayer({
        id: "stations",
        type: "circle",
        source: "stations",
        paint: {
          "circle-radius": ["get", "radius"],
          "circle-color": ["get", "fill"],
          "circle-opacity": ["get", "opacity"],
          "circle-stroke-color": "#2b3640",
          "circle-stroke-width": 1.5,
          "circle-stroke-opacity": ["get", "opacity"],
        },
      });
      map.addLayer({
        id: "station-labels",
        type: "symbol",
        source: "stations",
        minzoom: LABEL_ZOOM,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Noto Sans Regular"],
          "text-size": 11,
          "text-offset": [0.8, 0],
          "text-anchor": "left",
        },
        paint: {
          "text-color": "#3b4650",
          "text-halo-color": "#ffffff",
          "text-halo-width": 2,
        },
      });

      map.on("mouseenter", "stations", () => { holder.style.cursor = "pointer"; });
      map.on("mouseleave", "stations", () => {
        holder.style.cursor = "";
        callbacks.current.onHover(null);
      });
      map.on("mousemove", "stations", (event: MapLayerMouseEvent) => {
        const code = event.features?.[0]?.properties?.code;
        if (typeof code === "string") callbacks.current.onHover(code);
      });
      map.on("click", "stations", (event: MapLayerMouseEvent) => {
        const code = event.features?.[0]?.properties?.code;
        if (typeof code === "string") callbacks.current.onPin(code);
      });
      setReady(true);
    });

    mapRef.current = map;
    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      popupRef.current = null;
      setReady(false);
      setPainted(false);
    };
  }, [geo, layout, linesGeo]);

  // Re-encode the frame: circle size, colour, dimming and pins.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    const maxBasis = flow
      ? flow.max
      : Math.max(1, ...Object.values(view.value).map((entry) => entry ?? 0));

    const features: Feature<Point, StationProps>[] = [];
    for (const station of layout.stations) {
      const latlng = geo.stations[station.code];
      if (!latlng) continue;
      const basis = (flow ? flow.value[station.code] : view.value[station.code]) ?? 0;
      const radius = radiusFor(basis, maxBasis);
      const pinIndex = pinned.indexOf(station.code);
      features.push({
        type: "Feature",
        properties: {
          code: station.code,
          name: station.name,
          radius,
          ring: radius + 3,
          fill: flow
            ? station.code === flow.focus
              ? "#1f2933"
              : flowColor((flow.value[station.code] ?? 0) / flow.max)
            : fills.get(station.code) ?? "#ffffff",
          opacity: hovered !== null && hovered !== station.code ? 0.3 : 1,
          transfer: station.transfer,
          pin: pinIndex >= 0 ? PIN_COLORS[pinIndex] ?? PIN_COLORS[0] : "",
          pinRadius: radius + 5.5,
          focus: flow?.focus === station.code,
          focusRadius: radius + 7,
        },
        geometry: { type: "Point", coordinates: [latlng[1], latlng[0]] },
      });
    }
    (map.getSource("stations") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features,
    });

    // The hover card, built from the same figures as the schematic tooltip.
    const popup = popupRef.current
      ?? (popupRef.current = new Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 14,
        className: "geo-tip",
      }));
    const latlng = hovered ? geo.stations[hovered] : undefined;
    const station = hovered ? byCode.get(hovered) : undefined;
    if (!hovered || !latlng || !station) {
      popup.remove();
      return;
    }
    const stats = data.yearly[hovered]?.[String(view.year)];
    const opened = data.stations.find((entry) => entry.code === hovered)?.firstMonth ?? null;
    const lines = station.lines.map((id) => lineById.get(id)?.name).join(" · ");
    const metricLabel = view.metric === "avg"
      ? `avg monthly riders in ${view.year}`
      : `riders in ${view.year}`;
    const change = view.compare.change[hovered] ?? null;
    const flowLine = flow && hovered !== flow.focus
      ? `<p class="tooltip-flow"><strong>${formatNumber(flow.value[hovered] ?? 0)}</strong> ${
        flow.mode === "out" ? "to" : "from"} ${byCode.get(flow.focus)?.name ?? flow.focus}</p>`
      : "";
    const value = `<p class="tooltip-value">${stats
      ? formatNumber(view.metric === "avg" ? stats.avgMonthly : stats.total)
      : "No data"}<span> ${metricLabel}</span></p>
      <p class="tooltip-meta">${stats?.rank
      ? `Rank #${stats.rank} of ${layout.stations.length}` : "Not open"}${
      change !== null ? ` · ${formatPercent(change)} vs ${view.compare.a}` : ""}</p>`;
    popup
      .setLngLat([latlng[1], latlng[0]])
      .setHTML(`<p class="tooltip-name">${station.name}</p>
        <p class="tooltip-lines">${lines} line${station.lines.length > 1 ? "s" : ""}</p>
        ${flowLine}${value}${opened && opened !== data.meta.firstMonth
        ? `<p class="tooltip-note">Opened ${formatMonth(opened)}</p>` : ""}`)
      .addTo(map);
  }, [ready, view, pinned, hovered, layout, geo, data, byCode, lineById, fills, flow]);

  return (
    <div className="map geo-map">
      <div className="geo-canvas" ref={holderRef} />
      {!painted && <p className="geo-loading">Loading map…</p>}
    </div>
  );
}
