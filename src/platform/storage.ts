import { defaultData, migrate } from "../core/data";
import { localDay } from "../core/dates";
import type { AppData } from "../core/types";

/** Minimal file API. Relative paths are under the app-data dir; absolute paths are used as-is. */
export interface FsLike {
  readText(path: string): Promise<string>;
  writeText(path: string, text: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  rename(from: string, to: string): Promise<void>;
  remove(path: string): Promise<void>;
  mkdir(path: string): Promise<void>;
  /** File names (not paths) directly inside dir. */
  list(dir: string): Promise<string[]>;
}

const DATA = "data.json";
const TMP = "data.tmp.json";
const BACKUPS = "backups";
const KEEP_BACKUPS = 7;

export class AppStorage {
  constructor(private fs: FsLike, private now: () => Date = () => new Date()) {}

  private async tryRead(path: string): Promise<AppData | undefined> {
    try {
      const text = await this.fs.readText(path);
      const raw: unknown = JSON.parse(text);
      const data = migrate(raw);
      // A failed copy must not make a good file look corrupt.
      const version = (raw as { schemaVersion?: unknown }).schemaVersion;
      if (path === DATA && (version === 1 || version === 2 || version === 3)) await this.keepOld(text, `pre-v${version + 1}-`).catch(() => {});
      return data;
    } catch {
      return undefined;
    }
  }

  /** An older file as it was, once, outside the daily rotation: a schema upgrade can always be undone. */
  private async keepOld(text: string, prefix: string): Promise<void> {
    await this.fs.mkdir(BACKUPS);
    if ((await this.fs.list(BACKUPS)).some((n) => n.startsWith(prefix))) return;
    const stamp = this.now().toISOString().replace(/[:.]/g, "-");
    await this.fs.writeText(`${BACKUPS}/${prefix}${stamp}.json`, text);
  }

  /** data.json -> newest valid backup -> defaults. A bad data.json is kept as data.corrupt-<ts>.json. */
  async load(): Promise<AppData> {
    if (!(await this.fs.exists(DATA))) {
      return (await this.newestBackup()) ?? defaultData();
    }
    const main = await this.tryRead(DATA);
    if (main) return main;
    const stamp = this.now().toISOString().replace(/[:.]/g, "-");
    await this.fs.writeText(`data.corrupt-${stamp}.json`, await this.fs.readText(DATA));
    return (await this.newestBackup()) ?? defaultData();
  }

  private async newestBackup(): Promise<AppData | undefined> {
    let names: string[] = [];
    try {
      names = (await this.fs.list(BACKUPS)).filter((n) => /^data-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().reverse();
    } catch {
      return undefined;
    }
    for (const n of names) {
      const d = await this.tryRead(`${BACKUPS}/${n}`);
      if (d) return d;
    }
    return undefined;
  }

  private chain: Promise<void> = Promise.resolve();

  /** Saves run one at a time, in call order, so two writes never race on data.tmp.json. */
  save(d: AppData): Promise<void> {
    const run = this.chain.then(() => this.write(d));
    this.chain = run.catch(() => {});
    return run;
  }

  private async write(d: AppData): Promise<void> {
    const text = JSON.stringify(d, null, 2);
    await this.fs.writeText(TMP, text);
    await this.fs.rename(TMP, DATA); // atomic replace (MoveFileEx REPLACE_EXISTING on Windows)
    // First save of the day only: the backup is the start-of-day state, so a bad edit today can be undone.
    const backup = `${BACKUPS}/data-${localDay(this.now())}.json`;
    await this.fs.mkdir(BACKUPS);
    if (!(await this.fs.exists(backup))) await this.fs.writeText(backup, text);
    const names = (await this.fs.list(BACKUPS)).sort();
    const prune = (prefix: string, keep: number) => names.filter((n) => n.startsWith(prefix)).slice(0, -keep);
    for (const old of [...prune("data-", KEEP_BACKUPS), ...prune("pre-import-", 5)]) {
      await this.fs.remove(`${BACKUPS}/${old}`);
    }
  }

  /** One-off copy kept outside the 7-day rotation, e.g. before an import replaces everything. */
  async snapshot(d: AppData, label: string): Promise<string> {
    const stamp = this.now().toISOString().replace(/[:.]/g, "-");
    const path = `${BACKUPS}/${label}-${stamp}.json`;
    await this.fs.mkdir(BACKUPS);
    await this.fs.writeText(path, JSON.stringify(d, null, 2));
    return path;
  }

  async exportTo(path: string, d: AppData): Promise<void> {
    await this.fs.writeText(path, JSON.stringify(d, null, 2));
  }

  async importFrom(path: string): Promise<AppData> {
    return migrate(JSON.parse(await this.fs.readText(path)));
  }
}
