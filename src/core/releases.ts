/** Release notes for the Help screen: what GitHub's releases list says, checked. Pure. */

export interface Release {
  version: string;
  title: string;
  /** Markdown, "" when the release has none. */
  notes: string;
  /** "YYYY-MM-DD", or "" when GitHub gave none. */
  date: string;
}

export const SHOWN_RELEASES = 3;

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** The newest published releases (no drafts or pre-releases) from GitHub's list, which is newest first. */
export function parseReleases(list: unknown, count = SHOWN_RELEASES): Release[] {
  if (!Array.isArray(list)) return [];
  const out: Release[] = [];
  for (const r of list as Record<string, unknown>[]) {
    if (out.length >= count) break;
    if (!r || typeof r !== "object" || r.draft || r.prerelease) continue;
    const version = text(r.tag_name).replace(/^v/, "");
    if (!version) continue;
    out.push({ version, title: text(r.name) || `Version ${version}`, notes: text(r.body), date: text(r.published_at).slice(0, 10) });
  }
  return out;
}
