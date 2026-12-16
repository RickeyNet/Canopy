/** Read only files supplied by the directory picker, without granting filesystem access. */
import { newId } from "../core/data";
import { folderPath } from "../core/procedureFolder";
import { parseFolderFile } from "../core/procedures";
import type { Procedure, ProcedureSource } from "../core/types";
import { readDocxParts } from "./docx";

export async function readProcedureFolder(selection: File[], existing: Set<string>, progress?: (count: number) => void) {
  const files: Procedure[] = [];
  const importedAt = new Date().toISOString();
  const seen = new Set(existing);
  let failed = 0, ignored = 0, duplicates = 0;
  // Read sequentially so a large vault never unzips every Word document at once.
  for (const [i, file] of selection.entries()) {
    if (i % 25 === 0) progress?.(i);
    const path = file.webkitRelativePath;
    if (!folderPath(path)) { ignored++; continue; }
    if (seen.has(path)) { duplicates++; continue; }
    try {
      const source: ProcedureSource = /\.docx$/i.test(path)
        ? { kind: "docx", ...(await readDocxParts(new Uint8Array(await file.arrayBuffer()))) }
        : { kind: "md", text: await file.text() };
      files.push({ id: newId(), importedAt, ...parseFolderFile(source, path) });
      seen.add(path);
    } catch {
      // Errors can contain confidential text. Keep only the count and continue the batch.
      failed++;
    }
  }
  return { files, failed, ignored, duplicates };
}
