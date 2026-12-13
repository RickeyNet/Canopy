/** The release list from GitHub. This one URL is the only GitHub address in the HTTP plugin's scope. */
import { fetch } from "@tauri-apps/plugin-http";
import { parseReleases, type Release } from "../core/releases";

const URL = "https://api.github.com/repos/RickeyNet/skilltree/releases";
const TIMEOUT_MS = 10_000;

/** Kept while the app is open: GitHub limits how often an address may ask. */
let cached: Release[] | null = null;

/** The latest releases' notes, empty when none is published. Throws when GitHub can't be reached. */
export async function fetchReleases(): Promise<Release[]> {
  if (cached) return cached;
  const res = await fetch(URL, { headers: { Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const releases = parseReleases(await res.json());
  if (releases.length) cached = releases;
  return releases;
}
