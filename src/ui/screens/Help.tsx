/** Help (the ? button or F1): updates, release notes, links and the guide. */
import { useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { Release } from "../../core/releases";
import { downloadPercent, updateBusy, updateStatusText } from "../../core/update";
import { linkedPage, searchWiki } from "../../core/wiki";
import { fetchReleases } from "../../platform/releases";
import { Markdown } from "../components/Markdown";
import { SubTabs } from "../components/SubTabs";
import { Tip } from "../components/Tip";
import { useApp } from "../state";
import type { Updates } from "../useUpdates";
import { CHANGELOG, WIKI } from "../wiki";

export const HELP_SECTIONS = { updates: "Updates", notes: "Release notes", links: "Links", guide: "Guide" } as const;
export type HelpSection = keyof typeof HELP_SECTIONS;

const REPO = "https://github.com/RickeyNet/Canopy";
const LINKS: [string, string, string][] = [
  ["Open the GitHub repository", REPO, "Source code and downloads."],
  ["Report a bug", `${REPO}/issues/new?template=bug_report.yml`, "Needs a GitHub account. Have your version, system and steps ready."],
  ["Request a feature", `${REPO}/issues/new?template=feature_request.yml`, "Needs a GitHub account."],
  ["Browse issues", `${REPO}/issues`, "See what is already reported or asked for."],
  ["Open the wiki", `${REPO}/wiki`, "The guide on the web."],
];

export function Help({ section, onSection, updates }: { section: HelpSection; onSection: (s: HelpSection) => void; updates: Updates }) {
  return (
    <>
      <div className="subnav">
        <Tip id="help" />
        <SubTabs label="Help" tabs={Object.entries(HELP_SECTIONS) as [HelpSection, string][]} current={section} onSelect={onSection} />
      </div>
      <div id="subtab-panel" role="tabpanel" aria-labelledby={`tab-${section}`}>
        {section === "updates" && <UpdatesSection {...updates} />}
        {section === "notes" && <ReleaseNotes />}
        {section === "links" && <Links />}
        {section === "guide" && <Guide />}
      </div>
    </>
  );
}

/** The installed version, the update check and "Check on startup". Also Settings > Updates. */
export function UpdatesSection({ update, check, install, restart }: Updates) {
  const { data, dispatch } = useApp();
  const [version, setVersion] = useState("");
  useEffect(() => { getVersion().then(setVersion, () => setVersion("unknown")); }, []);
  const busy = updateBusy(update);
  const percent = downloadPercent(update);
  const failed = update.kind === "error";

  return (
    <div className="page">
      <header className="page-head">
        <h1>Updates</h1>
        <p className="muted">You have version <span className="num">{version}</span>.</p>
      </header>
      <section className="card">
        {/* Always rendered, so a screen reader hears each new state. */}
        <p role="status" className={failed ? "field-err update-status" : "update-status"}>{updateStatusText(update)}</p>
        {percent !== null && (
          <div className="bar" role="progressbar" aria-label="Download progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <span style={{ width: `${percent}%` }} />
          </div>
        )}
        {update.kind === "available" && update.notes && <Markdown text={update.notes} />}
        <div className="row">
          {update.kind === "available" && <button className="btn primary" onClick={install}>Download and install</button>}
          {update.kind === "ready" ? (
            <button className="btn primary" onClick={restart}>Restart Canopy</button>
          ) : (
            // aria-disabled, not disabled: a disabled button would drop keyboard focus.
            <button className="btn" aria-disabled={busy} onClick={() => { if (!busy) check(); }}>
              {update.kind === "checking" ? "Checking..." : failed ? "Try again" : "Check for updates"}
            </button>
          )}
        </div>
        {update.kind === "available" && <p className="muted small">Installing closes Canopy and opens the new version. Your data stays.</p>}
      </section>
      <section className="card">
        <label className="check-label">
          <input type="checkbox" checked={data.settings.checkUpdatesOnStart}
            onChange={(e) => dispatch({ t: "setSettings", s: { checkUpdatesOnStart: e.target.checked } })} />
          Check on startup
        </label>
        <p className="muted small">At most once a day. A new version only shows a banner; nothing is installed until you press the button.</p>
      </section>
    </div>
  );
}

function ReleaseNotes() {
  const [releases, setReleases] = useState<Release[] | "offline" | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setReleases(null);
    fetchReleases().then(
      (r) => live && setReleases(r),
      () => live && setReleases("offline"),
    );
    return () => { live = false; };
  }, [attempt]);
  const bundled = releases === "offline" || releases?.length === 0;

  return (
    <div className="page">
      <header className="page-head">
        <h1>Release notes</h1>
        <p className="muted">What changed in the latest versions.</p>
      </header>
      {releases === null && <p className="muted" role="status">Loading release notes...</p>}
      {bundled && (
        <>
          <div className="banner" role="status">
            {releases === "offline" ? "Couldn't load the notes from GitHub." : "No release is published yet."} These are the notes that came with this copy.
            {releases === "offline" && <> <button className="link" onClick={() => setAttempt(attempt + 1)}>Try again</button></>}
          </div>
          <section className="card"><Markdown text={CHANGELOG} /></section>
        </>
      )}
      {Array.isArray(releases) && releases.map((r) => (
        <section key={r.version} className="card">
          <h2>{r.title}</h2>
          <p className="muted small mono">{r.version}{r.date && ` · ${r.date}`}</p>
          <Markdown text={r.notes || "No notes for this version."} />
        </section>
      ))}
    </div>
  );
}

function Links() {
  return (
    <div className="page">
      <header className="page-head">
        <h1>Links</h1>
        <p className="muted">These open in your web browser.</p>
      </header>
      <section className="card">
        <ul className="plain-list">
          {LINKS.map(([label, url, note]) => (
            <li key={url}>
              <button type="button" className="link" title={url} onClick={() => void openUrl(url)}>{label}</button>
              <div className="muted small">{note}</div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Guide() {
  const [query, setQuery] = useState("");
  const [pageId, setPageId] = useState(WIKI[0]?.id);
  const article = useRef<HTMLElement>(null);
  const found = searchWiki(WIKI, query);
  // While searching, show the first match unless the open page is one.
  const page = found.find((p) => p.id === pageId) ?? found[0] ?? WIKI.find((p) => p.id === pageId);
  const follow = (href: string) => {
    const to = linkedPage(WIKI, href);
    return to && (() => {
      setQuery("");
      setPageId(to.id);
      article.current?.focus();
      article.current?.scrollIntoView();
    });
  };

  return (
    <div className="page">
      <header className="page-head">
        <h1>Guide</h1>
        <p className="muted">How Canopy works. It is built in, so it works offline.</p>
      </header>
      <div className="guide">
        <nav className="card guide-nav" aria-label="Guide pages">
          <label>
            <span className="label">Search the guide</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <p className="muted small" role="status">{query.trim() ? `${found.length} of ${WIKI.length} pages match` : ""}</p>
          <ul>
            {found.map((p) => (
              <li key={p.id}>
                <button type="button" className={`nav${p.id === page?.id ? " active" : ""}`} aria-current={p.id === page?.id ? "page" : undefined}
                  onClick={() => setPageId(p.id)}>{p.title}</button>
              </li>
            ))}
          </ul>
        </nav>
        <article className="card guide-page" ref={article} tabIndex={-1} aria-label={page?.title}>
          {query.trim() && !found.length && <p className="muted">No page mentions “{query.trim()}”. Try fewer words.</p>}
          {page && <Markdown key={page.id} text={page.text} follow={follow} />}
        </article>
      </div>
    </div>
  );
}
