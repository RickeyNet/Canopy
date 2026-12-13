/** Unzips a Word file into the XML parts core/procedures.ts reads. */
import JSZip from "jszip";
import type { DocxParts } from "../core/procedures";

export async function readDocxParts(bytes: Uint8Array): Promise<DocxParts> {
  const zip = await JSZip.loadAsync(bytes);
  const read = async (name: string) => zip.file(name)?.async("string");
  const document = await read("word/document.xml");
  if (!document) throw new Error("This is not a Word document");
  const [styles, numbering, rels] = await Promise.all(["word/styles.xml", "word/numbering.xml", "word/_rels/document.xml.rels"].map(read));
  return { document, ...(styles ? { styles } : {}), ...(numbering ? { numbering } : {}), ...(rels ? { rels } : {}) };
}
