/**
 * Procedure runner: parsing (Markdown, and Word XML turned into Markdown) and run progress.
 * Procedure contents are work material: never send them to an AI provider, never log them, never execute them.
 */
import type { Procedure, ProcedureSource, ProcedureStep } from "./types";
import { folderPath } from "./procedureFolder";

export interface ParsedProcedure {
  name: string;
  /** Text before the first step (prerequisites and the like). */
  intro: string;
  steps: ProcedureStep[];
}

const FENCE_OPEN = /^\s*(?:(?:[-*+]|\d{1,9}[.)])\s+)?(`{3,}|~{3,})/;
const ITEM = /^( {0,3})(\d{1,9}[.)]|[-*+](?= +\[[ xX]\] +))( +|$)(.*)$/;
const HEADING = /^( {0,3})(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
/** A line that starts a block of its own, so it isn't the wrapped rest of a step title. */
const BLOCK_START = /^\s*(?:[-*+]\s|\d{1,9}[.)]\s|`{3}|~{3}|\||>|#{1,6}\s|<|[-=*_]{3,}\s*$)/;

/** Which lines sit inside a fenced code block (the fence lines themselves included, bar an opening list marker). */
function fencedLines(lines: string[]): boolean[] {
  let fence = "";
  return lines.map((line) => {
    if (fence) {
      const close = line.trim();
      if (close.startsWith(fence) && close === close[0].repeat(close.length)) fence = "";
      return true;
    }
    const open = FENCE_OPEN.exec(line);
    if (open) fence = open[1];
    // "1. ```" is both a list item and a fence opener: it must still count as an item.
    return !!open && !/^\s*(?:[-*+]|\d)/.test(line);
  });
}

const indentOf = (line: string) => line.length - line.trimStart().length;
const dedent = (line: string, by: number) => line.slice(Math.min(by, indentOf(line)));
/** Join lines, without blank lines at either end. */
const block = (lines: string[]) => lines.join("\n").replace(/^(?:[ \t]*\n)+/, "").trimEnd();

/**
 * Top-level numbered items and checklist tasks are steps; a file with none uses each ## / ### heading instead.
 * Everything under a step belongs to it. The first # heading is the name. Null when there are no steps.
 */
export function parseMarkdown(text: string, fallbackName: string): ParsedProcedure | null {
  const { parsed } = parseDocument(text, fallbackName);
  return parsed.steps.length ? parsed : null;
}

function parseDocument(text: string, fallbackName: string) {
  let lines = text.replace(/^﻿/, "").split(/\r\n?|\n/).map((l) => l.replace(/^\t+/, (t) => "    ".repeat(t.length)));
  let type: string | undefined;
  if (lines[0] === "---") {
    const end = lines.indexOf("---", 1);
    if (end > 0) {
      // Read just a simple top-level Obsidian property, not arbitrary YAML.
      const frontMatter = lines.slice(1, end).join("\n");
      type = /^type:[ \t]*["']?(procedure|runbook|sop|note)["']?[ \t]*$/im.exec(frontMatter)?.[1].toLowerCase();
      lines = lines.slice(end + 1);
    }
  }
  let code = fencedLines(lines);
  let name = fallbackName;
  const h1 = lines.findIndex((l, i) => !code[i] && HEADING.exec(l)?.[2] === "#" && !!HEADING.exec(l)![3]);
  if (h1 >= 0) {
    name = plainText(HEADING.exec(lines[h1])![3]) || fallbackName;
    lines = lines.filter((_, i) => i !== h1);
    code = code.filter((_, i) => i !== h1);
  }
  const items = lines.map((l, i) => (code[i] ? null : ITEM.exec(l)));
  // Deeper than the outermost numbered item (bar " 9." lining up with "10.") means a sub-list.
  const outer = items.reduce((min, m) => m ? Math.min(min, m[1].length) : min, Infinity);
  const listed = outer !== Infinity;
  const steps = listed ? numberedSteps(lines, code, items, outer) : headingSteps(lines, code);
  return { type, listed, parsed: { name, ...steps } };
}

function numberedSteps(lines: string[], code: boolean[], items: (RegExpExecArray | null)[], outer: number) {
  const steps: ProcedureStep[] = [];
  let intro: string[] = [];
  /** Lines of the current step's body, and the column its content starts at. */
  let body: string[] | null = null;
  let column = 0;
  /** A heading between items ends the step: it and what follows introduce the next one. */
  let section: string[] = [];
  let lead = "";
  const close = () => {
    if (body) steps[steps.length - 1].body = [lead, block(body)].filter(Boolean).join("\n\n");
  };
  for (let i = 0; i < lines.length; i++) {
    const m = items[i];
    if (m && m[1].length <= outer + 1) {
      close();
      const [, indent, marker, space, rest] = m;
      column = indent.length + marker.length + (space.length > 4 || !space ? 1 : space.length);
      let title = rest.replace(/^\[[ xX]\]\s+/, "").replace(/^#{1,6}\s+/, "").trim();
      lead = block(section);
      body = [];
      section = [];
      if (!title || /^(?:`{3}|~{3}|\||>)/.test(title)) {
        if (title) body.push(title);
        title = `Step ${steps.length + 1}`;
      } else {
        while (i + 1 < lines.length && lines[i + 1].trim() && !code[i + 1] && !BLOCK_START.test(lines[i + 1])) title += ` ${lines[++i].trim()}`;
      }
      steps.push({ title, body: "" });
    } else if (!body) {
      intro.push(lines[i]);
    } else if (section.length || (!code[i] && HEADING.test(lines[i]) && indentOf(lines[i]) < column)) {
      section.push(lines[i]);
    } else {
      body.push(dedent(lines[i], column));
    }
  }
  if (body && section.length) body.push("", ...section);
  close();
  return { intro: block(intro), steps };
}

function headingSteps(lines: string[], code: boolean[]) {
  const steps: ProcedureStep[] = [];
  const intro: string[] = [];
  let body = intro;
  const bodies: string[][] = [];
  lines.forEach((line, i) => {
    const h = code[i] ? null : HEADING.exec(line);
    if (h && (h[2] === "##" || h[2] === "###") && h[3]) {
      steps.push({ title: h[3], body: "" });
      body = [];
      bodies.push(body);
    } else body.push(line);
  });
  steps.forEach((s, i) => (s.body = block(bodies[i])));
  return { intro: block(intro), steps };
}

/** Inline Markdown as plain words, for names, labels and the collapsed line. */
export function plainText(md: string): string {
  const kept: string[] = [];
  const keep = (s: string) => `\u0000${kept.push(s) - 1}\u0000`;
  return md
    .replace(/(`+)\s?(.*?)\s?\1/g, (_, __, c: string) => keep(c))
    .replace(/\\([!-/:-@[-`{-~])/g, (_, c: string) => keep(c))
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|~~)(?=\S)(.*?\S)\1/g, "$2")
    .replace(/(^|[^\w*])[*_](?=\S)(.*?\S)[*_](?![\w*])/g, "$1$2")
    .replace(/\u0000(\d+)\u0000/g, (_, n: string) => kept[Number(n)])
    .trim();
}

// ---- Word (.docx) ----

/** The XML parts of a .docx that carry its text. Kept as imported, so a parser fix can re-read them. */
export type DocxParts = Omit<Extract<ProcedureSource, { kind: "docx" }>, "kind">;

interface Node {
  tag: string;
  attrs: Record<string, string>;
  kids: (Node | string)[];
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e: string) =>
    e[0] !== "#" ? ENTITIES[e] : String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))));

const XML_TOKEN = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/)?([^\s/>!?]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/)?>|([^<]+)/g;

/** Just enough XML for Word's parts: elements, attributes and text. */
function parseXml(xml: string): Node {
  const root: Node = { tag: "", attrs: {}, kids: [] };
  const open = [root];
  for (const [, closing, tag, attrs, selfClosing, text] of xml.matchAll(XML_TOKEN)) {
    const top = open[open.length - 1];
    if (text !== undefined) top.kids.push(decode(text));
    else if (closing) {
      if (open.length > 1) open.pop();
    } else if (tag) {
      const node: Node = { tag, attrs: {}, kids: [] };
      for (const [, k, a, b] of (attrs ?? "").matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.attrs[k] = decode(a ?? b);
      top.kids.push(node);
      if (!selfClosing) open.push(node);
    }
  }
  return root;
}

const kids = (n: Node | undefined, tag?: string): Node[] =>
  (n?.kids ?? []).filter((k): k is Node => typeof k !== "string" && (!tag || k.tag === tag));
const kid = (n: Node | undefined, ...path: string[]) => path.reduce<Node | undefined>((at, tag) => kids(at, tag)[0], n);
const val = (n: Node | undefined, ...path: string[]) => kid(n, ...path)?.attrs["w:val"];
const all = (n: Node, tag: string): Node[] => kids(n).flatMap((k) => (k.tag === tag ? [k] : all(k, tag)));

const MONO_FONT = /consolas|courier|cascadia|lucida console|source code|menlo|monaco|mono/i;
const CODE_STYLE = /code|preformatted|verbatim|macro|console/i;
const monoRun = (rPr: Node | undefined) => MONO_FONT.test(kid(rPr, "w:rFonts")?.attrs["w:ascii"] ?? "");

interface Style {
  name: string;
  basedOn?: string;
  numId?: string;
  ilvl?: string;
  mono: boolean;
}

function stylesOf(xml: string | undefined): Map<string, Style> {
  const out = new Map<string, Style>();
  if (!xml) return out;
  for (const s of all(parseXml(xml), "w:style")) {
    out.set(s.attrs["w:styleId"], {
      name: val(s, "w:name") ?? "",
      basedOn: val(s, "w:basedOn"),
      numId: val(s, "w:pPr", "w:numPr", "w:numId"),
      ilvl: val(s, "w:pPr", "w:numPr", "w:ilvl"),
      mono: monoRun(kid(s, "w:rPr")),
    });
  }
  return out;
}

/** `numId:ilvl` -> number format ("decimal", "bullet", ...). */
function formatsOf(xml: string | undefined): Map<string, string> {
  const out = new Map<string, string>();
  if (!xml) return out;
  const root = parseXml(xml);
  const abstract = new Map(all(root, "w:abstractNum").map((a) => [a.attrs["w:abstractNumId"], kids(a, "w:lvl")]));
  for (const num of all(root, "w:num")) {
    for (const lvl of abstract.get(val(num, "w:abstractNumId") ?? "") ?? []) {
      out.set(`${num.attrs["w:numId"]}:${lvl.attrs["w:ilvl"]}`, val(lvl, "w:numFmt") ?? "decimal");
    }
  }
  return out;
}

/** A piece of a paragraph with one formatting. */
interface Run {
  text: string;
  code: boolean;
  bold: boolean;
  href?: string;
}

function runsOf(node: Node, links: Map<string, string>, styles: Map<string, Style>, href?: string): Run[] {
  return kids(node).flatMap((n): Run[] => {
    switch (n.tag) {
      case "w:r": {
        const rPr = kid(n, "w:rPr");
        const style = styles.get(val(rPr, "w:rStyle") ?? "");
        const code = monoRun(rPr) || !!style?.mono || CODE_STYLE.test(style?.name ?? "");
        const b = kid(rPr, "w:b");
        const bold = !!b && !["0", "false"].includes(b.attrs["w:val"]);
        const text = kids(n).map((k) => {
          if (k.tag === "w:t") return k.kids.filter((x) => typeof x === "string").join("");
          if (k.tag === "w:tab") return "\t";
          if (k.tag === "w:br" || k.tag === "w:cr") return "\n";
          if (k.tag === "w:noBreakHyphen") return "-";
          if (k.tag === "w:drawing" || k.tag === "w:pict" || k.tag === "w:object") return "(image not imported)";
          return "";
        }).join("");
        return text ? [{ text, code, bold, href }] : [];
      }
      case "w:hyperlink":
        return runsOf(n, links, styles, links.get(n.attrs["r:id"] ?? ""));
      case "w:ins":
      case "w:moveTo":
      case "w:smartTag":
      case "w:fldSimple":
      case "w:sdt":
      case "w:sdtContent":
        return runsOf(n, links, styles, href);
      case "mc:AlternateContent":
        return runsOf(kid(n, "mc:Choice") ?? n, links, styles, href);
      default:
        return []; // properties, deletions, bookmarks
    }
  });
}

/** Word text is literal: nothing in it may turn into Markdown formatting. */
const escapeMd = (s: string) => s.replace(/[\\`*_[\]<>|~&]/g, "\\$&");
const escapeLineStart = (s: string) => s.replace(/^(\s*)([#+=-])/, "$1\\$2").replace(/^(\s*\d{1,9})([.)])(\s|$)/, "$1\\$2$3");

function inlineCode(s: string): string {
  const longest = Math.max(0, ...(s.match(/`+/g) ?? []).map((t) => t.length));
  const fence = "`".repeat(longest + 1);
  return longest ? `${fence} ${s} ${fence}` : `${fence}${s}${fence}`;
}

function inlineMarkdown(runs: Run[]): string {
  const merged: Run[] = [];
  for (const r of runs) {
    const last = merged[merged.length - 1];
    if (last && last.code === r.code && last.bold === r.bold && last.href === r.href) last.text += r.text;
    else merged.push({ ...r });
  }
  return merged.map((r) => {
    const [, before, core, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(r.text)!;
    if (!core) return r.text;
    let out = r.code ? inlineCode(core) : escapeMd(core);
    // Markdown only closes bold cleanly next to a letter or digit, so leave other cases plain.
    if (r.bold && !r.code && /^[\p{L}\p{N}].*[\p{L}\p{N}.:!?]$|^[\p{L}\p{N}]$/u.test(core)) out = `**${out}**`;
    if (r.href && /^(https?:|mailto:)/i.test(r.href)) out = `[${out}](<${r.href.replace(/[<>\s]/g, encodeURIComponent)}>)`;
    return before + out + after;
  }).join("");
}

type Piece =
  | { kind: "heading"; level: number; text: string }
  | { kind: "item"; level: number; ordered: boolean; decimal: boolean; text: string }
  | { kind: "para"; text: string }
  | { kind: "code"; text: string }
  | { kind: "table"; rows: string[][] };

function docxPieces(parts: DocxParts): Piece[] {
  const styles = stylesOf(parts.styles);
  const formats = formatsOf(parts.numbering);
  const links = new Map<string, string>();
  if (parts.rels) {
    for (const r of all(parseXml(parts.rels), "Relationship")) {
      if (r.attrs.TargetMode === "External") links.set(r.attrs.Id, r.attrs.Target);
    }
  }
  const chain = (id: string | undefined) => {
    const out: Style[] = [];
    for (let s = styles.get(id ?? ""); s && out.length < 10; s = styles.get(s.basedOn ?? "")) out.push(s);
    return out;
  };

  function paragraph(p: Node): Piece | null {
    const pPr = kid(p, "w:pPr");
    const styleId = val(pPr, "w:pStyle");
    const inherited = chain(styleId);
    const styleName = inherited[0]?.name || styleId || "";
    if (/^toc\s*(\d|heading)/i.test(styleName)) return null;
    const runs = runsOf(p, links, styles);
    const raw = runs.map((r) => r.text).join("");
    const codeStyle = inherited.some((s) => s.mono || CODE_STYLE.test(s.name));
    const heading = /^(?:heading\s*([1-6])|title)$/i.exec(styleName);
    if (heading) {
      const text = escapeMd(raw.replace(/\s+/g, " ").trim());
      return text ? { kind: "heading", level: Number(heading[1] ?? 1), text } : null;
    }
    const numId = val(pPr, "w:numPr", "w:numId") ?? inherited.find((s) => s.numId)?.numId;
    const level = Number(val(pPr, "w:numPr", "w:ilvl") ?? inherited.find((s) => s.ilvl)?.ilvl ?? 0);
    const format = numId && numId !== "0" ? formats.get(`${numId}:${level}`) ?? "decimal" : "none";
    if (format !== "none") {
      if (!raw.trim()) return null;
      const all = codeStyle ? runs.map((r) => ({ ...r, code: true })) : runs;
      return { kind: "item", level, ordered: format !== "bullet", decimal: format.startsWith("decimal"), text: inlineMarkdown(all).trim() };
    }
    if (codeStyle || (raw.trim() && runs.every((r) => r.code || !r.text.trim()))) return { kind: "code", text: raw };
    return raw.trim() ? { kind: "para", text: inlineMarkdown(runs).trim() } : null;
  }

  function body(node: Node): Piece[] {
    return kids(node).flatMap((n): Piece[] => {
      if (n.tag === "w:p") return [paragraph(n)].filter((x) => x !== null);
      if (n.tag === "w:sdt" || n.tag === "w:sdtContent" || n.tag === "w:ins" || n.tag === "w:customXml") return body(n);
      if (n.tag !== "w:tbl") return [];
      const rows = kids(n, "w:tr").map((tr) => kids(tr, "w:tc"));
      // A one-cell table is how many documents box a command: read it as ordinary paragraphs.
      if (rows.length === 1 && rows[0].length === 1) return body(rows[0][0]);
      const text = (tc: Node) => all(tc, "w:p").map((p) => inlineMarkdown(runsOf(p, links, styles)).replace(/\s+/g, " ").trim()).filter(Boolean).join(" ");
      return [{ kind: "table", rows: rows.map((r) => r.map(text)) }];
    });
  }

  return body(kid(parseXml(parts.document), "w:document", "w:body") ?? { tag: "", attrs: {}, kids: [] });
}

/** Word's numbered paragraphs and Heading styles as Markdown, so both formats follow one rule. */
export function docxToMarkdown(parts: DocxParts): string {
  const pieces = docxPieces(parts);
  // "a) b)" lists are sub-steps wherever the document also numbers 1, 2, 3.
  const decimals = pieces.some((p) => p.kind === "item" && p.level === 0 && p.decimal);
  let out = "";
  let inStep = false;
  let previous: Piece["kind"] | null = null;
  let code: string[] = [];
  const add = (kind: Piece["kind"], text: string) => {
    out += out ? (kind === "item" && previous === "item" ? "\n" : "\n\n") + text : text;
    previous = kind;
  };
  const indent = () => (inStep ? "   " : "");
  const flushCode = () => {
    const text = code.join("\n").replace(/^\n+|\n+$/g, "");
    code = [];
    if (!text) return;
    const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((t) => t.length));
    const fence = "`".repeat(longest + 1);
    add("code", [fence, ...text.split("\n"), fence].map((l) => indent() + l).join("\n"));
  };
  for (const p of pieces) {
    if (p.kind === "code") {
      code.push(p.text);
      continue;
    }
    flushCode();
    if (p.kind === "heading") {
      inStep = false;
      add("heading", `${"#".repeat(p.level)} ${p.text}`);
    } else if (p.kind === "item") {
      const [first, ...rest] = p.text.split("\n");
      const step = p.ordered && p.level === 0 && (p.decimal || !decimals);
      if (step) {
        inStep = true;
        add("item", `1. ${first}`);
      } else {
        const depth = p.ordered ? Math.max(0, p.level - 1) : p.level;
        add("item", `${indent()}${"   ".repeat(depth)}${p.ordered ? "1." : "-"} ${first}`);
      }
      if (rest.length) add("para", rest.map((l) => indent() + escapeLineStart(l)).join("\\\n"));
    } else if (p.kind === "para") {
      add("para", p.text.split("\n").map((l) => indent() + escapeLineStart(l)).join("\\\n"));
    } else {
      const width = Math.max(1, ...p.rows.map((r) => r.length));
      const row = (cells: string[]) => `${indent()}| ${Array.from({ length: width }, (_, i) => cells[i] ?? "").join(" | ")} |`;
      const [head = [], ...rest] = p.rows;
      add("table", [row(head), row(Array(width).fill("---")), ...rest.map(row)].join("\n"));
    }
  }
  flushCode();
  return out;
}

export const sourceMarkdown = (source: ProcedureSource) => source.kind === "md" ? source.text : docxToMarkdown(source);

export function parseSource(source: ProcedureSource, fallbackName: string): ParsedProcedure | null {
  return parseMarkdown(sourceMarkdown(source), fallbackName);
}

/** Ordinary notes often have section headings. Require a runbook cue to default those to the runner. */
export function parseFolderFile(source: ProcedureSource, path: string) {
  const fallback = path.split("/").pop()!.replace(/\.[^.]+$/, "");
  const { type, listed, parsed } = parseDocument(sourceMarkdown(source), fallback);
  const runbook = type ? type !== "note" : listed
    || /\b(?:procedures?|runbooks?|sops?|how[ -]to|checklists?)\b/i.test(`${path} ${parsed.name}`)
    || parsed.steps.some((s) => /^step\s+\d/i.test(plainText(s.title)));
  // A plain note needs just its source, not a second copy of the text in intro.
  if (!parsed.steps.length) parsed.intro = "";
  const asNote = !parsed.steps.length || !runbook;
  return { source, path, ...parsed, ...(asNote ? { asNote: true as const } : {}) };
}

// ---- Runs ----

export function progress(p: Procedure): { done: number; total: number; /** First unchecked step, or -1. */ next: number } {
  return { done: p.steps.filter((s) => s.checkedAt).length, total: p.steps.length, next: p.steps.findIndex((s) => !s.checkedAt) };
}

/** The unchecked step to move to after `from`: the next one down, else the first one left. -1 when all are done. */
export function nextUnchecked(steps: ProcedureStep[], from: number): number {
  const after = steps.findIndex((s, i) => i > from && !s.checkedAt);
  return after >= 0 ? after : steps.findIndex((s) => !s.checkedAt);
}

/** Check or uncheck one step, keeping the run's start, finish and last-run times. */
export function setStep(p: Procedure, index: number, checked: boolean, at: string): Procedure {
  const step = p.steps[index];
  if (!step || !!step.checkedAt === checked) return p;
  const steps = p.steps.map((s, i) => (i !== index ? s : checked ? { ...s, checkedAt: at } : { title: s.title, body: s.body }));
  const { finishedAt: _, ...rest } = p;
  const startedAt = p.startedAt ?? (checked ? at : undefined);
  return {
    ...rest,
    steps,
    lastRunAt: at,
    ...(startedAt ? { startedAt } : {}),
    ...(steps.every((s) => s.checkedAt) ? { finishedAt: at } : {}),
  };
}

/** Uncheck everything. The last run date stays. */
export function resetRun(p: Procedure): Procedure {
  const { startedAt: _, finishedAt: __, ...rest } = p;
  return { ...rest, steps: p.steps.map(({ title, body }) => ({ title, body })) };
}

// ---- Saved data ----

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";
const str = (v: unknown) => (typeof v === "string" ? v : "");
const time = <K extends string>(key: K, v: unknown) =>
  (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? { [key]: v } : {}) as Partial<Record<K, string>>;

function sourceOf(v: unknown): ProcedureSource {
  if (isObj(v) && v.kind === "docx" && typeof v.document === "string") {
    const extra = Object.fromEntries((["styles", "numbering", "rels"] as const).filter((k) => typeof v[k] === "string").map((k) => [k, v[k]]));
    return { kind: "docx", document: v.document, ...extra };
  }
  return { kind: "md", text: isObj(v) ? str(v.text) : "" };
}

/** Standalone procedures need steps. Folder notes may have only their source. */
export function proceduresOf(v: unknown): Procedure[] {
  const seen = new Set<string>();
  return (Array.isArray(v) ? v : []).flatMap((p): Procedure[] => {
    if (!isObj(p) || typeof p.id !== "string" || seen.has(p.id) || !Array.isArray(p.steps)) return [];
    const steps = p.steps.filter(isObj).map((s, i) => ({ title: str(s.title) || `Step ${i + 1}`, body: str(s.body), ...time("checkedAt", s.checkedAt) }));
    const path = str(p.path);
    const inFolder = folderPath(path);
    if (!steps.length && !(inFolder && p.asNote === true && isObj(p.source))) return [];
    seen.add(p.id);
    return [{
      id: p.id,
      ...(inFolder ? { path } : {}),
      ...(inFolder && p.asNote === true ? { asNote: true } : {}),
      name: str(p.name).trim() || "Untitled procedure",
      importedAt: str(p.importedAt),
      source: sourceOf(p.source),
      intro: str(p.intro),
      steps,
      ...time("startedAt", p.startedAt),
      ...time("finishedAt", p.finishedAt),
      ...time("lastRunAt", p.lastRunAt),
    }];
  });
}
