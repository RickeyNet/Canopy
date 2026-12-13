import { describe, expect, it } from "vitest";
import { AppStorage, type FsLike } from "../../src/platform/storage";
import { defaultData, reducer } from "../../src/core/data";

class MemFs implements FsLike {
  files = new Map<string, string>();
  async readText(p: string) {
    const v = this.files.get(p);
    if (v === undefined) throw new Error(`ENOENT ${p}`);
    return v;
  }
  async writeText(p: string, s: string) { this.files.set(p, s); }
  async exists(p: string) { return this.files.has(p); }
  async rename(a: string, b: string) { this.files.set(b, await this.readText(a)); this.files.delete(a); }
  async remove(p: string) { this.files.delete(p); }
  async mkdir() {}
  async list(dir: string) {
    return [...this.files.keys()].filter((k) => k.startsWith(dir + "/")).map((k) => k.slice(dir.length + 1));
  }
}

const sample = () => reducer(defaultData(), { t: "setTrack", track: { id: "scor", packId: "scor-350-701", targetConfidence: 4, examDate: "2026-12-26" } });

describe("AppStorage", () => {
  it("missing file -> defaults", async () => {
    expect(await new AppStorage(new MemFs()).load()).toEqual(defaultData());
  });

  it("save then load round-trips via atomic rename", async () => {
    const fs = new MemFs();
    const s = new AppStorage(fs, () => new Date(2026, 11, 11));
    await s.save(sample());
    expect(fs.files.has("data.tmp.json")).toBe(false);
    expect((await s.load()).tracks[0].examDate).toBe("2026-12-26");
  });

  it("corrupt data.json -> newest valid backup, corrupt file kept", async () => {
    const fs = new MemFs();
    const s = new AppStorage(fs, () => new Date(2026, 11, 11));
    await s.save(sample());
    fs.files.set("data.json", "{ half writ");
    const d = await s.load();
    expect(d.tracks[0].examDate).toBe("2026-12-26");
    expect([...fs.files.keys()].some((k) => k.startsWith("data.corrupt-"))).toBe(true);
  });

  it("corrupt everything -> defaults, nothing deleted", async () => {
    const fs = new MemFs();
    fs.files.set("data.json", "garbage");
    fs.files.set("backups/data-2026-12-10.json", "also garbage");
    expect(await new AppStorage(fs).load()).toEqual(defaultData());
    expect(fs.files.has("backups/data-2026-12-10.json")).toBe(true);
  });

  it("keeps 7 newest daily backups", async () => {
    const fs = new MemFs();
    for (let i = 1; i <= 9; i++) await new AppStorage(fs, () => new Date(2026, 11, i)).save(sample());
    const backups = (await fs.list("backups")).sort();
    expect(backups).toHaveLength(7);
    expect(backups[0]).toBe("data-2026-12-03.json");
  });

  it("today's backup is written once, so a bad edit can be undone from it", async () => {
    const fs = new MemFs();
    const s = new AppStorage(fs, () => new Date(2026, 11, 11, 9));
    await s.save(sample());
    await s.save(defaultData());
    const backup = JSON.parse(fs.files.get("backups/data-2026-12-11.json")!);
    expect(backup.tracks[0].examDate).toBe("2026-12-26");
  });

  it("concurrent saves are serialized and the last one wins", async () => {
    const fs = new MemFs();
    const s = new AppStorage(fs);
    const a = { ...sample(), entries: [] };
    const b = reducer(sample(), { t: "setSettings", s: { lastMinutes: 99 } });
    await Promise.all([s.save(a), s.save(b)]);
    expect(JSON.parse(fs.files.get("data.json")!).settings.lastMinutes).toBe(99);
  });

  it("export/import round-trip with no API key in output", async () => {
    const fs = new MemFs();
    const s = new AppStorage(fs);
    await s.exportTo("C:/x/export.json", sample());
    expect(fs.files.get("C:/x/export.json")!.toLowerCase()).not.toContain("apikey");
    expect(await s.importFrom("C:/x/export.json")).toEqual(sample());
  });

  it("keeps a copy of a v1 file before migrating it, so the upgrade can be undone", async () => {
    const fs = new MemFs();
    const v1 = JSON.stringify({ schemaVersion: 1, entries: [] });
    fs.files.set("data.json", v1);
    const s = new AppStorage(fs, () => new Date(2026, 11, 11));
    const d = await s.load();
    expect(d.schemaVersion).toBe(4);
    const copies = [...fs.files.keys()].filter((k) => k.startsWith("backups/pre-v2-"));
    expect(copies).toHaveLength(1);
    expect(fs.files.get(copies[0])).toBe(v1);
    // Kept outside the daily rotation and written once.
    await s.load();
    for (let i = 1; i <= 10; i++) await new AppStorage(fs, () => new Date(2026, 11, 11 + i)).save(d);
    expect([...fs.files.keys()].filter((k) => k.startsWith("backups/pre-v2-"))).toEqual(copies);
  });

  it("keeps a copy of a v2 file before migrating it to v3", async () => {
    const fs = new MemFs();
    const v2 = JSON.stringify({ schemaVersion: 2, entries: [] });
    fs.files.set("data.json", v2);
    const s = new AppStorage(fs, () => new Date(2026, 11, 11));
    await s.load();
    await s.load();
    const copies = [...fs.files.keys()].filter((k) => k.startsWith("backups/pre-v"));
    expect(copies).toHaveLength(1);
    expect(copies[0]).toMatch(/^backups\/pre-v3-/);
    expect(fs.files.get(copies[0])).toBe(v2);
  });
});
