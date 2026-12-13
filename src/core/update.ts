/**
 * In-app updates: the state the Help screen shows while checking GitHub Releases for a newer
 * version, downloading it and installing it. Pure: the updater plugin is driven from
 * src/platform/updater.ts, which turns its callbacks into `UpdateEvent`s for `updateReducer`.
 */

export type UpdateState =
  | { kind: "idle" }
  | { kind: "checking" }
  /** No newer release than the running version. */
  | { kind: "current"; version: string }
  | { kind: "available"; version: string; currentVersion: string; notes?: string; date?: string }
  /** `total` is null when the server sent no size. */
  | { kind: "downloading"; version: string; received: number; total: number | null }
  | { kind: "installing"; version: string }
  /** Installed; the app must restart to run it. */
  | { kind: "ready"; version: string }
  | { kind: "error"; during: "check" | "install"; message: string };

export type UpdateEvent =
  | { type: "check" }
  /** The check answered. `version` is what the server offers, null when it offers nothing. */
  | { type: "checked"; currentVersion: string; version: string | null; notes?: string; date?: string }
  | { type: "download" }
  | { type: "started"; total?: number }
  | { type: "progress"; bytes: number }
  | { type: "finished" }
  | { type: "installed" }
  | { type: "failed"; message: string };

export const UPDATE_IDLE: UpdateState = { kind: "idle" };

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * Compare two semantic versions ("1.2.3", "v1.2.3-beta.2"): negative when `a` is older, 0 when
 * equal, positive when newer. A pre-release is older than its release; build metadata is ignored.
 * Returns null when either is not a version.
 */
export function compareVersions(a: string, b: string): number | null {
  const ma = VERSION.exec(a.trim());
  const mb = VERSION.exec(b.trim());
  if (!ma || !mb) return null;
  for (let i = 1; i <= 3; i++) {
    const d = Number(ma[i]) - Number(mb[i]);
    if (d) return Math.sign(d);
  }
  const pa = ma[4];
  const pb = mb[4];
  if (pa === pb) return 0;
  if (pa === undefined) return 1;
  if (pb === undefined) return -1;
  const xs = pa.split(".");
  const ys = pb.split(".");
  for (let i = 0; i < Math.max(xs.length, ys.length); i++) {
    const x = xs[i];
    const y = ys[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const nx = /^\d+$/.test(x);
    const ny = /^\d+$/.test(y);
    if (nx && ny) return Math.sign(Number(x) - Number(y));
    if (nx) return -1; // numeric identifiers sort before alphanumeric ones
    if (ny) return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

/** Whether `candidate` is a newer version than `current`. Unreadable versions are never newer. */
export const isNewer = (candidate: string, current: string): boolean => (compareVersions(candidate, current) ?? 0) > 0;

/** Whether a check or install is running, so the button that starts one is disabled. */
export const updateBusy = (s: UpdateState): boolean =>
  s.kind === "checking" || s.kind === "downloading" || s.kind === "installing";

export function updateReducer(s: UpdateState, e: UpdateEvent): UpdateState {
  switch (e.type) {
    case "check":
      return updateBusy(s) ? s : { kind: "checking" };
    case "checked":
      if (s.kind !== "checking") return s;
      if (e.version === null || !isNewer(e.version, e.currentVersion)) return { kind: "current", version: e.currentVersion };
      return { kind: "available", version: e.version, currentVersion: e.currentVersion, notes: e.notes, date: e.date };
    case "download":
      return s.kind === "available" ? { kind: "downloading", version: s.version, received: 0, total: null } : s;
    case "started":
      return s.kind === "downloading" ? { ...s, received: 0, total: e.total && e.total > 0 ? e.total : null } : s;
    case "progress":
      return s.kind === "downloading" ? { ...s, received: s.received + Math.max(0, e.bytes) } : s;
    case "finished":
      return s.kind === "downloading" ? { kind: "installing", version: s.version } : s;
    case "installed":
      return s.kind === "downloading" || s.kind === "installing" ? { kind: "ready", version: s.version } : s;
    case "failed":
      if (s.kind === "checking") return { kind: "error", during: "check", message: e.message };
      if (s.kind === "downloading" || s.kind === "installing") return { kind: "error", during: "install", message: e.message };
      return s;
  }
}

/** Download progress, 0-100, or null when unknown (no size from the server) or not downloading. */
export function downloadPercent(s: UpdateState): number | null {
  if (s.kind !== "downloading" || s.total === null) return null;
  return Math.min(100, Math.floor((s.received / s.total) * 100));
}

/** One line for the Help screen. */
export function updateStatusText(s: UpdateState): string {
  switch (s.kind) {
    case "idle":
      return "";
    case "checking":
      return "Checking for updates…";
    case "current":
      return `You're on the latest version (${s.version}).`;
    case "available":
      return `Version ${s.version} is available (you have ${s.currentVersion}).`;
    case "downloading": {
      const pct = downloadPercent(s);
      return pct === null ? `Downloading ${s.version}…` : `Downloading ${s.version}… ${pct}%`;
    }
    case "installing":
      return `Installing ${s.version}…`;
    case "ready":
      return `Skilltree ${s.version} is installed. Restart to use it.`;
    case "error":
      return s.message;
  }
}

/** Whether opening the app should look for a new version: the setting is on and it hasn't today. */
export const updateCheckDue = (s: { checkUpdatesOnStart: boolean; lastUpdateCheck?: string }, today: string): boolean =>
  s.checkUpdatesOnStart && s.lastUpdateCheck !== today;

/**
 * A failed check in plain words. The updater plugin says "valid release JSON" when GitHub answered
 * but had no update file to give (no published release yet); anything else didn't get through.
 */
export function checkFailureMessage(error: unknown): string {
  return /valid release json/i.test(String(error))
    ? "There is no published release to update to yet. Try again later."
    : "Couldn't check for updates. Check your internet connection and try again.";
}
