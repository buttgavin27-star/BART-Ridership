import { formatNumber, formatPercent, monthName } from "./format";
import type { CompareGrain } from "./types";

interface Row {
  code: string;
  name: string;
  change: number | null;
}

interface Overall {
  baseline: number | null;
  current: number | null;
  change: number | null;
}

interface Props {
  years: number[];
  compareYear: number;
  onChangeCompareYear: (year: number) => void;
  year: number;
  onChangeYear: (year: number) => void;
  grain: CompareGrain;
  month: number;
  compareMonth: number;
  onMonth: (month: number) => void;
  onCompareMonth: (month: number) => void;
  monthsByYear: Record<number, number[]>;
  rows: Row[];
  overall: Overall;
  hovered: string | null;
  onHover: (code: string | null) => void;
}

const SHOWN = 5;

export default function CompareYears({
  years, compareYear, onChangeCompareYear, year, onChangeYear,
  grain, month, compareMonth, onMonth, onCompareMonth, monthsByYear,
  rows, overall, hovered, onHover,
}: Props) {
  const ranked = rows
    .filter((row): row is Row & { change: number } => row.change !== null)
    .sort((a, b) => b.change - a.change);
  const gains = ranked.filter((row) => row.change > 0).slice(0, SHOWN);
  const losses = ranked.filter((row) => row.change < 0).slice(-SHOWN).reverse();
  const monthMode = grain === "month";
  const baselineLabel = monthMode ? `${monthName(compareMonth)} ${compareYear}` : String(compareYear);
  const currentLabel = monthMode ? `${monthName(month)} ${year}` : String(year);

  return (
    <section className="compare-years">
      <h2>Compare with</h2>
      <div className="compare-pickers">
        <div className="compare-side">
          <span className="compare-caption">Baseline</span>
          <div className="compare-selects">
            {monthMode && (
              <select className="month" aria-label="Baseline month" value={compareMonth}
                onChange={(event) => onCompareMonth(Number(event.target.value))}>
                {(monthsByYear[compareYear] ?? []).map((entry) => (
                  <option key={entry} value={entry}>{monthName(entry)}</option>
                ))}
              </select>
            )}
            <select aria-label="Baseline year" value={compareYear}
              onChange={(event) => onChangeCompareYear(Number(event.target.value))}>
              {years.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
            </select>
          </div>
        </div>
        <span className="arrow" aria-hidden="true">→</span>
        <div className="compare-side">
          <span className="compare-caption">{monthMode ? "Current" : "Year"}</span>
          <div className="compare-selects">
            {monthMode && (
              <select className="month" aria-label="Month" value={month}
                onChange={(event) => onMonth(Number(event.target.value))}>
                {(monthsByYear[year] ?? []).map((entry) => (
                  <option key={entry} value={entry}>{monthName(entry)}</option>
                ))}
              </select>
            )}
            <select aria-label="Year" value={year}
              onChange={(event) => onChangeYear(Number(event.target.value))}>
              {years.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="overall">
        <div className="overall-head">
          <h3>Overall ridership</h3>
          <span className={`ranked-value ${overall.change !== null && overall.change > 0 ? "up" : overall.change !== null && overall.change < 0 ? "down" : ""}`}>
            {formatPercent(overall.change)}
          </span>
        </div>
        <div className="overall-values">
          <span>{overall.baseline === null ? "—" : formatNumber(overall.baseline)}</span>
          <span className="arrow" aria-hidden="true">→</span>
          <span>{overall.current === null ? "—" : formatNumber(overall.current)}</span>
        </div>
      </div>

      <h3>Gained most</h3>
      {gains.length === 0 && (
        <p className="legend-copy">No station gained riders from {baselineLabel} to {currentLabel}.</p>
      )}
      <ul className="ranked">
        {gains.map((row) => (
          <li key={row.code}>
            <button type="button" data-active={hovered === row.code}
              onMouseEnter={() => onHover(row.code)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(row.code)}
              onBlur={() => onHover(null)}>
              <span className="ranked-name">{row.name}</span>
              <span className="ranked-value up">{formatPercent(row.change)}</span>
            </button>
          </li>
        ))}
      </ul>

      <h3>Lost most</h3>
      {losses.length === 0 && (
        <p className="legend-copy">No station lost riders from {baselineLabel} to {currentLabel}.</p>
      )}
      <ul className="ranked">
        {losses.map((row) => (
          <li key={row.code}>
            <button type="button" data-active={hovered === row.code}
              onMouseEnter={() => onHover(row.code)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(row.code)}
              onBlur={() => onHover(null)}>
              <span className="ranked-name">{row.name}</span>
              <span className="ranked-value down">{formatPercent(row.change)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
