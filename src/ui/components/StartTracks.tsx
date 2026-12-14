/** Profile's card for adding a track: the same catalog as Learn > Start something. */
import type { Screen } from "../../App";
import { Catalog } from "./Catalog";

export function StartTracks({ go }: { go: (s: Screen) => void }) {
  return (
    <section className="card" aria-labelledby="start-h">
      <h2 id="start-h">Start something</h2>
      <p className="muted small">Study another cert, start a course or follow a path. It joins your active tracks; a cert you studied before picks up where you left off.</p>
      <Catalog go={go} />
    </section>
  );
}
