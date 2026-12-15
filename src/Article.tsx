/**
 * Article view: replaces the map and control panel with observations.
 * Add the final text here inside <section className="article-section"> blocks.
 */
export default function Article() {
  return (
    <article className="article">
      <header className="article-head">
        <p className="article-kicker">Observations</p>
        <h2>BART ridership observations</h2>
        <p className="article-dek">Draft notes will appear here.</p>
      </header>

      <section className="article-section">
        <h3>Section title</h3>
        <p>Write your observations here.</p>
      </section>
    </article>
  );
}
