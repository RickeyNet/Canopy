/** Folder imports use only the picker-relative path. Derive directories from their files. */
import type { Procedure } from "./types";

export function folderPath(path: string): boolean {
  const parts = path.split("/");
  return parts.length >= 2 && parts.every((s) => s && !s.startsWith(".") && !/[\\:\0]/.test(s))
    && !parts[parts.length - 1].startsWith("~$") && /\.(?:md|markdown|docx)$/i.test(path);
}

/** One level at a time, even for large vaults. Standalone procedures stay at the root in import order. */
export function folderContents(procedures: Procedure[], folder: string) {
  const prefix = folder ? `${folder}/` : "";
  const counts = new Map<string, number>();
  const files: Procedure[] = [];
  for (const p of procedures) {
    const path = p.path ?? "";
    if (!path.startsWith(prefix)) continue;
    const slash = path.indexOf("/", prefix.length);
    if (slash < 0) files.push(p);
    else {
      const name = path.slice(prefix.length, slash);
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  const folders = Array.from(counts, ([name, count]) => ({ name, count }));
  folders.sort((a, b) => a.name.localeCompare(b.name));
  if (folder) files.sort((a, b) => a.path!.localeCompare(b.path!));
  return { folders, files };
}
