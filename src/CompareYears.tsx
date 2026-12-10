import { formatPercent } from "./format";

interface Row {
  code: string;
  name: string;
  change: number | null;
}

interface Props {
  years: number[];
  compareYear: number;
  onChangeCompareYear: (year: number) => void;
  year: number;
  onChangeYear: (year: number) => void;
  rows: Row[];
  hovered: string | null;
  onHover: (code: string | null) => void;
}

const SHOWN = 5;

export default function CompareYears({
  years, compareYear, onChangeCompareYear, year, onChangeYear, rows, hovered, onHover,
}: Props) {
  const ranked = rows
    .filter((row): row is Row & { change: number } => row.change !== null)
    .sort((a, b) => b.change - a.change);
  const gains = ranked.filter((row) => row.change > 0).slice(0, SHOWN);
  const losses = ranked.filter((row) => row.change < 0).slice(-SHOWN).reverse();

  return (
    <section className="compare-years">
      <h2>Compare with</h2>
      <div className="compare-pickers">
        <label>
          <span>Baseline</span>
          <select
            value={compareYear}
            onChange={(event) => onChangeCompareYear(Number(event.target.value))}
          >
            {years.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
          </select>
        </label>
        <span className="arrow" aria-hidden="true">→</span>
        <label>
          <span>Year</span>
          <select
            value={year}
            onChange={(event) => onChangeYear(Number(event.target.value))}
          >
            {years.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
          </select>
        </label>
      </div>

      <h3>Gained most</h3>
      {gains.length === 0 && (
        <p className="legend-copy">No station gained riders from {compareYear} to {year}.</p>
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
        <p className="legend-copy">No station lost riders from {compareYear} to {year}.</p>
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
