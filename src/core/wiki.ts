/** The in-app guide: the pages in docs/wiki (the same files as the GitHub wiki), their order and search. Pure. */

export interface WikiPage {
  /** File name without ".md": the page's address in the GitHub wiki, so pages link to each other by it. */
  id: string;
  title: string;
  text: string;
}

/** The page list's order. A page not named here goes last. */
export const WIKI_ORDER = [
  "Home", "Getting-started", "Tabs-explained", "Logging-study-XP-streaks-and-quests", "Certs-paths-and-expiry", "Exam-readiness",
  "Courses-and-the-skill-tree", "College-degree", "Focus-timer-and-work", "Procedures", "AI-coach-setup", "Backups-import-and-export",
  "Updating", "FAQ-and-troubleshooting",
];

/** Pages from files keyed by path. A page's title is its first "# " heading, else its file name. */
export function wikiPages(files: Record<string, string>): WikiPage[] {
  const rank = (id: string) => (WIKI_ORDER.includes(id) ? WIKI_ORDER.indexOf(id) : WIKI_ORDER.length);
  return Object.entries(files)
    .map(([path, text]) => {
      const id = path.split("/").pop()!.replace(/\.md$/, "");
      return { id, title: /^# (.+)$/m.exec(text)?.[1].trim() ?? id.replace(/-/g, " "), text };
    })
    .sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));
}

/** The page a link in a page points at ("Updating", "Updating#anything"), if it is one. */
export function linkedPage(pages: WikiPage[], href: string): WikiPage | undefined {
  const id = href.split("#")[0].replace(/\.md$/, "");
  return pages.find((p) => p.id === id);
}

/** Markdown marks and link addresses removed, so search reads what the page shows. */
const plain = (s: string) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*`#|>]/g, "").replace(/\s+/g, " ").trim();

/** Pages holding every word of `query`, those with it in the title first. An empty query keeps them all. */
export function searchWiki(pages: WikiPage[], query: string): WikiPage[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return pages;
  const has = (s: string) => words.every((w) => s.toLowerCase().includes(w));
  const found = pages.filter((p) => has(`${p.title} ${plain(p.text)}`));
  return [...found.filter((p) => has(p.title)), ...found.filter((p) => !has(p.title))];
}
