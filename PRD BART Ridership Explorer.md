# PRD: BART Ridership Explorer

**Type:** Single-page web app (React) · **Data:** BART monthly station ridership, 2018–2026 · **Status:** Draft v1

## 1. Overview

BART Ridership Explorer is an interactive, single-page web app that presents BART station ridership on a schematic system map. Users hover over stations to see ridership at a glance, then select stations and years to compare how ridership has changed, including the pandemic drop and recovery. The map is the primary interface. Charts and panels support it rather than replace it.

## 2. Problem and Opportunity

The underlying data is 100+ monthly Excel files (origin-destination matrices) that are hard to browse. Existing analysis (a pandas notebook with a rank/bump chart) is static and only useful to the analyst. A map-based interface lets anyone answer questions like "How has Embarcadero recovered compared with Fruitvale?" without touching a spreadsheet.

## 3. Goals and Non-Goals

**Goals**

- Let users explore ridership spatially on a map laid out like the official BART system map.
- Make station-to-station and year-to-year comparison fast (under three interactions).
- Be visually polished, responsive and accessible.
- Ship as a static site with no backend.

**Non-Goals (v1)**

- Origin-destination flow visualization (the source files support it; it is a v2 candidate).
- Real-time or forecast data.
- User accounts, saving or server-side storage.
- Reproducing BART's official map artwork. The app uses its own schematic styled after the system map (see Risks).

## 4. Users and Use Cases

| User | Need |
| --- | --- |
| Data analyst (you) | Verify and present findings; spot anomalies |
| Transit enthusiast / commuter | See how their station compares and recovered |
| Journalist / planner / student | Pull a comparison and cite numbers |

Key scenarios:

1. Hover over a station to see its ridership for the selected year.
2. Scrub a year slider and watch the whole map change.
3. Pick two stations and compare them over time.
4. Compare two years (for example 2019 vs 2025) and see which stations gained or lost the most.

## 5. Data

### 5.1 Source and current shape

From the notebook, each monthly workbook (`bartData/ridership_{year}/Ridership_{year}{MM}.xlsx`) holds an origin-destination matrix. The processed table `all_totals` has one row per station per month:

`station, total_exits, total_entries, year, month, total_ridership` (ridership = entries + exits)

It currently has about 5,240 rows covering roughly 50 stations, February 2018 through October 2026. A station name lookup (`station-names.xls`) maps two-letter codes to names.

### 5.2 Required data preparation (in the notebook, before the app)

- **Export to static JSON/CSV** (for example `ridership.json`): keep the **station code** as the key alongside the display name, since names such as "Berkeley" differ from the map's "Downtown Berkeley".
- **Missing months:** January 2018 failed to load because its workbook uses different sheet names (`Weekday OD`, `Saturday OD`, `Sunday OD`), and Nov/Dec 2026 do not exist yet. Either fix the loader for January 2018 or flag the month as missing. The app must never treat missing as zero.
- **Partial years:** 2018 has 11 months and 2026 has 10. Yearly totals are not comparable across these years, so the app defaults to **average monthly ridership** and offers a toggle for total.
- **Station ID audit:** confirm every station on the map has data and flag stations that opened mid-period (for example Berryessa/North San José, Milpitas and Warm Springs) as "opened \[date\]" rather than "0 riders".
- **Precompute** per station-year: total, monthly average, rank, and change vs the comparison year. Keep monthly rows for trend charts. Expected payload is well under 1 MB.
- **Station layout file** (`stations.json`): for each station, its code, name, x/y position on the schematic, label side, line memberships and transfer flag.

### 5.3 Metrics available to the user

- Total ridership (entries + exits), entries, exits.
- Average monthly vs total for the period.
- Rank (1 = busiest) among all stations.
- Percent change vs another year, and percent of 2019 baseline ("recovery").

## 6. Functional Requirements

### 6.1 Interactive system map (P0)

- Render the system as an inline **SVG** with the five lines in BART colors (Red, Orange, Yellow, Green, Blue), station ticks and circles, transfer stations marked distinctly, and the bay and city labels (SAN FRANCISCO, EAST BAY, OAKLAND, PENINSULA, SAN JOSÉ) as light background context.
- Geometry follows the layout of the system map: the Transbay trunk through West Oakland, the SF Market Street trunk, the Richmond and Antioch branches meeting at MacArthur, the Dublin/Pleasanton and Berryessa branches, and the SFO/Millbrae and OAK airport extensions.
- Each station is a circle encoded by the selected metric: **area proportional to ridership**, plus an optional sequential color scale. A legend explains the encoding.
- Pan and zoom (mouse wheel, pinch, buttons) with a reset control.

### 6.2 Hover and focus (P0)

- Hovering (or keyboard-focusing) a station highlights it, dims the others and shows a tooltip with:
  - Station name and lines served
  - Ridership for the selected year/period and chosen metric
  - Rank (for example "#4 of 50")
  - Change vs comparison year (arrow and percent)
  - A small sparkline of the station's monthly trend
- The tooltip follows the cursor, stays inside the viewport and does not block the next hover target.
- On touch devices, tap shows the tooltip and a second tap selects.

### 6.3 Time controls (P0)

- **Year selector:** a slider/segmented control from 2018 to 2026 that updates the map with a smooth transition. A play button animates through the years.
- **Partial-year handling:** 2018 and 2026 show a "partial year" badge, and the default metric is monthly average.
- **Month filter (P1):** all year, or a single month or season, to look at seasonal patterns.

### 6.4 Compare stations (P0)

- Click a station to **pin** it. Up to 4 stations can be pinned, each with a distinct color ring on the map and a chip in the side panel.
- The compare panel shows a line chart of ridership over time (monthly or yearly) for the pinned stations, with a table of totals, rank and percent of 2019 baseline.
- Users can remove a pin with a click, or press Esc to clear all.

### 6.5 Compare years (P0)

- A "Compare years" mode takes Year A and Year B. The map then shows **change** instead of volume: diverging colors (growth vs decline) with a neutral midpoint, with circle size still representing the larger of the two.
- A ranked list of the biggest gainers and decliners sits beside the map. Hovering a list item highlights the station on the map and vice versa.
- A "vs 2019 (pre-pandemic)" preset gives one-click recovery analysis.

### 6.6 Rank view (P1)

- A bump chart of station rank by year (carried over from the notebook analysis), showing the top N (default 15) with a selector. Hovering a line highlights the station on the map.

### 6.7 Search, filter and sharing (P1)

- Search box to find a station and zoom to it.
- Filter by line (toggle Red/Orange/Yellow/Green/Blue) to fade other lines and stations.
- Shareable URL: state (year, mode, pinned stations, metric) is encoded in the query string so views can be linked.
- Export the current comparison as PNG or CSV.

### 6.8 Out-of-scope for v1 (P2)

Origin-destination flows (click a station to show where its riders go), weekday/weekend splits, and dark mode.

## 7. UX and Visual Design

- **Layout (desktop):** the map takes about 65% of the width. A right panel has the controls (year, metric, mode), the compare view and the ranked list. The tooltip floats over the map. The header carries the title and a short data note.
- **Layout (mobile):** the map goes full width, and the panel becomes a bottom sheet with a drag handle.
- **Style:** clean and editorial, with generous whitespace, one neutral base palette, and BART line colors reserved for the lines so they are not reused as data colors. Data color scales are colorblind-safe (for example viridis for volume, a blue-orange diverging scale for change).
- **Typography:** one sans-serif family, with tabular numerals for all figures.
- **Motion:** 200–300 ms eased transitions for size and color changes. Respect `prefers-reduced-motion`.
- **Empty and edge states:** stations with no data for a period show a hollow circle and "No data / not yet open". Loading uses a skeleton map.
- **Number formatting:** compact notation on the map ("1.2M"), full precision in tooltips and tables.

## 8. Accessibility

- WCAG 2.1 AA contrast for text and UI.
- All stations are keyboard focusable in line order, with visible focus rings. Enter pins a station, and arrow keys move to the next station along the line.
- ARIA labels on each station ("Embarcadero, 2019 average monthly ridership 270,000, rank 1").
- Information is never encoded by color alone: size, labels and icons back up color.
- A "View as table" toggle provides the same data in an accessible table.

## 9. Technical Approach

- **Stack:** React 18 with TypeScript, built with Vite. State lives in a small store (Zustand or `useReducer` plus context) and is synced to the URL.
- **Rendering:** the map is hand-built SVG driven by `stations.json`, with `d3-scale` and `d3-zoom` for scales and zoom, and `d3-interpolate` for color. Charts use Recharts or visx. Avoid a heavy mapping library, since this is a schematic and not a geographic map.
- **Data loading:** static JSON bundled with or fetched by the app once on load and held in memory. No backend.
- **Performance:** initial load under 2 seconds on broadband, interactions at 60 fps, and tooltip updates throttled with `requestAnimationFrame`. Memoize derived metrics per (year, metric, mode).
- **Testing:** unit tests for metric derivations (partial years, missing months, percent change), component tests for hover/pin/compare, and visual regression tests for the map.
- **Hosting:** static deploy (Vercel, Netlify, GitHub Pages).

### Suggested component structure

`App` → `Header`, `ControlPanel` (`YearControl`, `MetricToggle`, `ModeToggle`), `SystemMap` (`LineLayer`, `StationNode`, `Tooltip`, `Legend`), `ComparePanel` (`TrendChart`, `StatsTable`), `RankedList`, `BumpChart`.

## 10. Success Metrics

- A first-time user can name the busiest station for a given year within 15 seconds.
- A user can compare two stations across all years in 3 or fewer interactions.
- Numbers in the app match the notebook for every station-year (automated check against `grand_total`).
- Lighthouse accessibility score of 95 or higher; no layout break from 360 px to 1920 px width.

## 11. Risks and Mitigations

| Risk | Mitigation |
| --- | --- |
| The official BART map is a copyrighted, branded graphic | Draw an original schematic that follows the same topology and color convention, with a credit line that this is not an official BART product |
| Partial years (2018, 2026) mislead comparisons | Default to monthly average, show a visible partial-year badge |
| Missing or malformed months (for example January 2018) | Fix the loader, or surface the gap explicitly; never show a gap as zero |
| Station names and codes differ across years or from map labels | Key everything by station code with a verified crosswalk |
| Hand-placing about 50 stations is slow and fiddly | Build a small layout helper or debug overlay to nudge positions and export `stations.json` |

## 12. Milestones

1. **Data (week 1):** clean the notebook output, fix gaps, export `ridership.json` and the station crosswalk, add validation checks.
2. **Map (week 2):** SVG schematic, `stations.json` layout, size encoding, hover tooltip.
3. **Core interactions (week 3):** year control, pinning and the compare panel, years-compare mode.
4. **Polish (week 4):** accessibility pass, mobile layout, URL state, rank view, export.
5. **Launch:** QA against the notebook numbers, deploy, share.

## 13. Open Questions

- Is the primary metric "total ridership" (entries + exits, as in the notebook) or entries only? Entries avoid double counting a trip when summed system-wide.
- Should the data note mention that the source monthly files are BART's published origin-destination counts, and link to them?
- Is the audience public or internal? That affects tone, branding and how much methodology to show.
- Should v2 include origin-destination flows, given the data already supports them?
