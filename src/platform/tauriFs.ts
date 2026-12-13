import { BaseDirectory, exists, mkdir, readDir, readFile, readTextFile, remove, rename, writeTextFile } from "@tauri-apps/plugin-fs";
import { open, save } from "@tauri-apps/plugin-dialog";
import type { FsLike } from "./storage";

const isAbs = (p: string) => /^[a-zA-Z]:[\\/]/.test(p) || p.startsWith("/") || p.startsWith("\\\\");
const opt = (p: string) => (isAbs(p) ? undefined : { baseDir: BaseDirectory.AppData });

/** FsLike over the Tauri fs plugin: relative paths resolve under the app-data dir. */
export const tauriFs: FsLike = {
  readText: (p) => readTextFile(p, opt(p)),
  writeText: async (p, t) => {
    if (!isAbs(p)) await mkdir("", { baseDir: BaseDirectory.AppData, recursive: true });
    await writeTextFile(p, t, opt(p));
  },
  exists: (p) => exists(p, opt(p)),
  rename: (a, b) => rename(a, b, { oldPathBaseDir: BaseDirectory.AppData, newPathBaseDir: BaseDirectory.AppData }),
  remove: (p) => remove(p, opt(p)),
  mkdir: (p) => mkdir(p, { baseDir: BaseDirectory.AppData, recursive: true }),
  list: async (dir) => (await readDir(dir, { baseDir: BaseDirectory.AppData })).filter((e) => e.isFile).map((e) => e.name),
};

const filters = [{ name: "Skilltree data", extensions: ["json"] }];
export const pickExportPath = () => save({ defaultPath: "skilltree-export.json", filters });
export const pickImportPath = async () => {
  const p = await open({ multiple: false, directory: false, filters });
  return typeof p === "string" ? p : null;
};

const packFilters = [{ name: "Skilltree cert pack", extensions: ["json"] }];
export const pickPackExportPath = (id: string) => save({ defaultPath: `${id}.json`, filters: packFilters });
export const pickPackImportPath = async () => {
  const p = await open({ multiple: false, directory: false, filters: packFilters });
  return typeof p === "string" ? p : null;
};

export const pickProcedurePath = async () => {
  const p = await open({ multiple: false, directory: false, filters: [{ name: "Procedure (Markdown or Word)", extensions: ["md", "markdown", "docx"] }] });
  return typeof p === "string" ? p : null;
};
/** A file the user picked in the dialog (which grants access to it). */
export const readPickedBytes = (path: string) => readFile(path);
