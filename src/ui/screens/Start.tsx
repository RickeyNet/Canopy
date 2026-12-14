/** Learn > Start something: every cert, trophy, course and path that can be started. */
import type { Screen } from "../../App";
import { Catalog } from "../components/Catalog";
import { Tip } from "../components/Tip";

export function Start({ go }: { go: (s: Screen) => void }) {
  return (
    <div className="page">
      <header className="page-head">
        <h1>Start something</h1>
        <Tip id="catalog" />
      </header>
      <section className="card" aria-labelledby="catalog-h">
        <h2 id="catalog-h" className="sr-only">Catalog</h2>
        <Catalog go={go} />
      </section>
    </div>
  );
}
