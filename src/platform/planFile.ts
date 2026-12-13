/**
 * Reads a degree plan file the user picked into text (or a picture for the AI reading), all on this computer: PDF text
 * through pdf.js (no fonts or maps fetched), Word and Excel files unzipped with JSZip, CSV and text as they are. The
 * file itself is not kept anywhere; core/degreeImport.ts parses what this returns.
 */
import JSZip from "jszip";
import { csvCells, docxPlanText, pdfLines, xlsxCells, type PdfItem } from "../core/degreeImport";
import type { AiImage } from "./aiImage";

export type PlanFile =
  /** Text with lines and tab-separated cells, read by `parsePlanText`. */
  | { kind: "text"; text: string }
  /** A table's cells (CSV, TSV, a spreadsheet), read by `parsePlanTable`; `text` is the same cells as lines. */
  | { kind: "table"; cells: string[][]; text: string }
  | { kind: "image"; image: AiImage; url: string };

/** The providers' own limits are on the encoded size, which is a third larger. */
export const MAX_IMAGE_BYTES = 3.75 * 1024 * 1024;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

export const PLAN_ACCEPT = ".pdf,.docx,.xlsx,.csv,.tsv,.txt,.md,.png,.jpg,.jpeg";

const ext = (name: string) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";

function decode(bytes: ArrayBuffer): string {
  return new TextDecoder("utf-8").decode(bytes).replace(/^﻿/, "");
}

async function pdfText(bytes: ArrayBuffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  // No URLs for fonts, character maps or colour profiles: nothing is fetched while reading the text.
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: false, useWorkerFetch: false });
  try {
    const doc = await task.promise;
    const pages: PdfItem[][] = [];
    for (let n = 1; n <= Math.min(doc.numPages, 60); n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      pages.push(content.items.flatMap((it) => ("str" in it ? [{
        str: it.str, x: Number(it.transform[4]), y: Number(it.transform[5]), w: it.width, h: it.height || Math.abs(Number(it.transform[3])) || 10,
      }] : [])));
    }
    return pdfLines(pages);
  } finally {
    await task.destroy();
  }
}

async function docxText(bytes: ArrayBuffer): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  const document = await zip.file("word/document.xml")?.async("string");
  if (!document) throw new Error("this is not a Word document");
  return docxPlanText(document);
}

async function xlsxTable(bytes: ArrayBuffer): Promise<string[][]> {
  const zip = await JSZip.loadAsync(bytes);
  const sheetNames = Object.keys(zip.files)
    .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
    .sort((a, b) => Number(/\d+/.exec(a.slice(14))?.[0]) - Number(/\d+/.exec(b.slice(14))?.[0]));
  if (!sheetNames.length) throw new Error("this is not an Excel workbook");
  const sharedStrings = await zip.file("xl/sharedStrings.xml")?.async("string");
  const sheets = await Promise.all(sheetNames.map((n) => zip.file(n)!.async("string")));
  return xlsxCells({ ...(sharedStrings ? { sharedStrings } : {}), sheets });
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("the file couldn't be read"));
    reader.readAsDataURL(file);
  });
}

const asTable = (cells: string[][]): PlanFile => ({ kind: "table", cells, text: cells.map((r) => r.join("\t")).join("\n") });

/** The plan in a picked or dropped file. Throws an Error whose message says what's wrong, in words for the user. */
export async function readPlanFile(file: File): Promise<PlanFile> {
  const e = ext(file.name);
  if (file.size > MAX_FILE_BYTES) throw new Error("that file is over 25 MB");
  if (e === "png" || e === "jpg" || e === "jpeg" || file.type === "image/png" || file.type === "image/jpeg") {
    if (file.size > MAX_IMAGE_BYTES) throw new Error("that picture is over 3.75 MB; crop it to the course list");
    const url = await readAsDataUrl(file);
    const mediaType = e === "png" || file.type === "image/png" ? "image/png" : "image/jpeg";
    return { kind: "image", url, image: { mediaType, data: url.slice(url.indexOf(",") + 1) } };
  }
  const bytes = await file.arrayBuffer();
  switch (e) {
    case "pdf": return { kind: "text", text: await pdfText(bytes) };
    case "docx": return { kind: "text", text: await docxText(bytes) };
    case "xlsx": return asTable(await xlsxTable(bytes));
    case "csv": case "tsv": return asTable(csvCells(decode(bytes)));
    case "txt": case "md": case "": return { kind: "text", text: decode(bytes) };
    default: throw new Error(`.${e} files can't be read; use a PDF, Word, Excel, CSV, text file or a PNG or JPEG picture`);
  }
}
