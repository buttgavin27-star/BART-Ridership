/**
 * Article view: replaces the map and control panel with observations.
 * Add the final text here inside <section className="article-section"> blocks.
 */
export default function Article() {
  return (
    <article className="article">
      <header className="article-head">
        <p className="article-kicker">Observations</p>
        <h2>How Covid-19 changed BART ridership</h2>
        <p className="article-dek">
          BART lost more than two-thirds of its riders in 2020. Years later, it still carries about
          half as many people as it did before the pandemic.
        </p>
      </header>

      <section className="article-section">
        <p>
          Covid-19 has drastically changed how we think of transportation. The World Health
          Organization announced Covid-19 as a pandemic on March 11th of 2020. From 2019 to 2020,
          BART ridership dropped by 72.5%. Despite the pandemic ending, the ridership has not
          returned to its original numbers, with 2026 having only 45% of 2019&rsquo;s ridership.
          Let&rsquo;s explore the data and see why this occurs.
        </p>
      </section>

      <section className="article-section">
        <h3>Before the pandemic</h3>
        <p>
          In 2018, overall ridership was around 19 million rides per month, or 238.7 million rides
          for the year. Embarcadero and San Francisco in general had the most riders. In 2019,
          Embarcadero led the system with 24.7 million rides, followed by Montgomery Street with
          23.7 million, Powell Street with 17.3 million, and Civic Center with 13.7 million. Those
          four downtown San Francisco stations alone made up almost one-third of all BART
          ridership.
        </p>
        <p>
          The rest of the top ten was spread across San Francisco and the East Bay: 16th Street
          Mission, 12th Street / Oakland City Center, 19th Street Oakland, 24th Street Mission,
          Berkeley, and Balboa Park. BART carried slightly fewer riders in 2019 than in 2018, but
          the system was steady at roughly 235 million rides a year.
        </p>
      </section>

      <section className="article-section">
        <h3>The drop</h3>
        <p>
          In 2020, ridership fell to 64.4 million rides, or 27.4% of the 2019 total. The worst year
          was 2021, with 49.2 million rides, only 20.9% of 2019. Every line lost most of its
          riders, and the drop was sharpest at the busiest San Francisco stations. Embarcadero
          kept 23.1% of its 2019 riders and Montgomery Street kept 23.9%. Some stations farther
          from downtown held on better: Richmond kept 39.2%, Antioch kept 35.2%, and San Leandro
          kept 33.9%.
        </p>
      </section>

      <section className="article-section">
        <h3>The slow recovery</h3>
        <p>
          Ridership has grown every year since 2021, but slowly. The system carried 35.0% of its
          2019 ridership in 2022, 40.5% in 2023, 43.1% in 2024, and 47.3% in 2025. That still
          leaves 2025 at 111.2 million rides, 52.7% below 2019.
        </p>
        <p>
          2026 covers only January through October, so its total of 107.2 million rides is 45.6% of
          2019&rsquo;s full-year total. The average month in 2026 carried 10.7 million rides, or
          54.7% of an average 2019 month, so the recovery is stronger than the partial-year total
          suggests. Still, no station had more riders in 2025 than it did in 2019.
        </p>
      </section>

      <section className="article-section">
        <h3>Who came back, and who did not</h3>
        <p>
          The recovery is uneven. In 2025, San Francisco International Airport kept the largest
          share of its 2019 riders at 72.3%, followed by Antioch at 66.4%, Richmond at 62.0%, and
          Pittsburg/Bay Point at 61.0%. Berkeley kept 59.2%, San Leandro 58.3%, and Daly City
          55.4%. Daly City moved into the top ten, while Balboa Park dropped out. Berkeley rose
          from ninth place in 2019 to fifth place in 2025.
        </p>
        <p>
          Other stations remain far behind. Warm Springs kept only 30.3% of its 2019 riders,
          Montgomery Street 34.9%, North Concord 35.7%, Millbrae 36.7%, and Pleasant Hill 37.7%.
          Embarcadero is still the busiest station, but its 10.6 million rides in 2025 were just
          42.7% of its 2019 total.
        </p>
        <p>
          The data cannot tell us exactly why ridership has not returned to its old level. It does
          show that the missing riders are not spread evenly. Downtown San Francisco and several
          commute stations are still far below 2019, while a few suburban stations and the airport
          have recovered much more of their riders.
        </p>
      </section>
    </article>
  );
}
