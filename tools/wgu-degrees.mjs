#!/usr/bin/env node
/**
 * Builds the bundled WGU degree packs (src/core/packs/wgu-*.json) from WGU's own documents, never memory:
 * - the Institutional Catalog PDF: the School of Technology's program list (table of contents), and each program's
 *   table (course codes, CUs, standard-path terms, total CUs, catalog version) under its "Bachelor/Master of Science, ..."
 *   heading, which is the pack's name;
 * - each program's Program Guidebook PDF (published date, area of study per course, certs a course aligns with);
 * - the online technology degrees page, checked against the catalog so a program on one and not the other stops the run.
 * Every School of Technology program in the catalog becomes a pack (one per specialization or track: each has its own
 * program code and table). Certificates have no program guide and are not degrees, so they are left out.
 * Needs `pdftotext` (poppler) and `curl` on PATH. Usage: node tools/wgu-degrees.mjs [YYYY-MM-DD retrieved, default today]
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SITE = "https://www.wgu.edu";
/** The catalog the codes come from: the newest on https://www.wgu.edu/about/institutional-catalog.html. */
const CATALOG = `${SITE}/content/dam/wgu-65-assets/western-governors/documents/institutional-catalog/2026/catalog-december-2026.pdf`;
const GUIDES = `${SITE}/content/dam/wgu-65-assets/western-governors/documents/program-guides/information-technology`;
/** The School of Technology's degree list on the website. */
const IT_DEGREES = `${SITE}/online-it-degrees.html`;
/**
 * Program code -> its page under /online-it-degrees/ (the page whose /program-guide.html links the guide PDF).
 * A catalog program missing here stops the run: add its page. MSCSHCI has no page of its own (the M.S. Computer
 * Science page names the specialization), so it points at that page.
 */
const PAGES = {
  BSAIE: "ai-engineering",
  BSAIIO: "ai-infrastructure-and-operations-bachelors-program",
  BSAISEC: "ai-security-bachelors-program",
  BSCNE: "cloud-network-engineering-bachelors-program/general",
  BSCNEAWS: "cloud-network-engineering-bachelors-program/aws",
  BSCNECIS: "cloud-network-engineering-bachelors-program/cisco",
  BSCNEAZR: "cloud-network-engineering-bachelors-program/azure",
  BSCS: "computer-science",
  MSCSUG: "computer-science/accelerated",
  BSCSIA: "cybersecurity-information-assurance-bachelors-program",
  BSDA: "data-analytics-bachelors-program",
  BSIT: "information-technology-bachelors-program",
  MSITUG: "accelerated-information-technology-bachelors-masters-program",
  BSSWE: "software-engineering-bachelors-program",
  MSSWEUG: "software-engineering-bachelors-program/accelerated",
  MSCSAIML: "computer-science-masters-program/artificial-intelligence-machine-learning",
  MSCSCS: "computer-science-masters-program/computing-systems",
  MSCSHCI: "computer-science-masters-program",
  MSCSIA: "cybersecurity-information-assurance-masters-program",
  MSDADS: "data-analytics-masters-program/data-science",
  MSDADE: "data-analytics-masters-program/data-engineering",
  MSDADPE: "data-analytics-masters-program/decision-process-engineering",
  MSIT: "information-technology-masters-program",
  MSITPM: "information-technology-masters-program/product-management",
  MSSWEAIE: "software-engineering-masters-program/ai-engineering",
  MSSWEDOE: "software-engineering-masters-program/devops-engineering",
  MSSWEDDD: "software-engineering-masters-program/domain-driven-design",
};
/** Certs a guide names -> the bundled cert packs that make them up (offered as "mark earned" when the course passes). */
const CERT_PACKS = {
  "CompTIA A+": ["aplus-220-1201", "aplus-220-1202"],
  "CompTIA Network+": ["netplus-n10-009"],
  "CompTIA Security+": ["secplus-sy0-801"],
  "CompTIA CySA+": ["cysa-cs0-004"],
  "CompTIA Pentest+": ["pentest-pt0-003"],
  "CompTIA PenTest+": ["pentest-pt0-003"],
  "CompTIA Data+": ["dataplus-da0-002"],
  "CompTIA Linux+": ["linuxplus-xk0-006"],
  "CompTIA Cloud+": ["cloudplus-cv0-004"],
  "CompTIA Server+": ["serverplus-sk0-005"],
  "CompTIA SecurityX": ["securityx-cas-005"],
  "AWS Certified Cloud Practitioner": ["aws-clf-c02"],
  "AWS Certified AI Practitioner": ["aws-aif-c01"],
  "AWS Certified Solutions Architect - Associate": ["aws-saa-c03"],
  "Cisco Certified Network Associate (CCNA)": ["ccna-200-301"],
  "CCNA": ["ccna-200-301"],
};

/**
 * Catalog title -> the guide's title, where the two name one course differently. The pack uses the guide's title
 * (the program's own current document); the code comes from the catalog row.
 */
const GUIDE_TITLES = {
  "Data Storytelling for Varied Audiences": "Data Storytelling for Diverse Audiences",
};

const pad = (n) => String(n).padStart(2, "0");
const now = new Date();
const retrieved = process.argv[2] ?? `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const dir = mkdtempSync(join(tmpdir(), "wgu-"));

/** Downloads with curl: wgu.edu answers Node's own fetch with HTTP 406. */
function download(url, file) {
  execFileSync("curl", ["-sSfL", "-A", "Mozilla/5.0", "-o", file, url]);
  return file;
}

function pdfText(url, name) {
  const file = download(url, join(dir, `${name}.pdf`));
  const text = (mode) => {
    execFileSync("pdftotext", ["-q", mode, file, join(dir, `${name}${mode}.txt`)]);
    // pdftotext writes Latin-1 here; the guides print "Al" for "AI" in places.
    return readFileSync(join(dir, `${name}${mode}.txt`), "latin1").replace(/\f/g, "").replace(/\bAl\b/g, "AI").split(/\r?\n/);
  };
  return { raw: text("-raw"), layout: text("-layout").map((l) => l.trim()).filter(Boolean) };
}

/** The School of Technology's programs, in catalog order: [{ code, version, total, name, start, end }]. */
function technologyPrograms(lines) {
  const from = lines.findIndex((l, i) => l === "School of Technology" && lines[i + 1] === "School of Technology Tenets:");
  const to = lines.findIndex((l, i) => i > from && l === "School of Education");
  if (from < 0 || to < 0) throw new Error("no School of Technology section in the catalog");
  const out = [];
  let after = from;
  for (let i = from; i < to; i++) {
    const m = lines[i].match(/^([A-Z]+) (\d{6}) Total CUs: (\d+)$/);
    if (!m) continue;
    const head = lines.slice(after, i).findIndex((l) => /^(Bachelor|Master) of Science, /.test(l));
    if (head < 0) throw new Error(`${m[1]}: no program heading before its table`);
    out.push({ code: m[1], version: m[2], total: +m[3], name: lines[after + head].trim(), start: after + head, end: i });
    after = i + 1;
  }
  // The table of contents names the same programs in the same order ("B.S. ..." / "M.S. ..." lines).
  const toc = [];
  for (let i = lines.indexOf("School of Technology Programs") + 1; !/^School of Education Programs/.test(lines[i]); i++) toc.push(lines[i]);
  if (toc.length !== out.length) throw new Error(`the catalog lists ${toc.length} technology programs but has ${out.length} tables`);
  out.forEach((p, i) => {
    const level = toc[i].slice(0, 4);
    if ((level === "B.S." && !p.name.startsWith("Bachelor")) || (level === "M.S." && !p.name.startsWith("Master"))) {
      throw new Error(`${p.code}: table of contents says "${toc[i]}", heading says "${p.name}"`);
    }
  });
  return out;
}

/** The catalog's table for one program: "CCN Course Number Course Description CUs Term" ... "<CODE> <version> Total CUs: N". */
function catalogTable(lines, prog) {
  let start = prog.end;
  while (!/^CCN Course Number Course Description CUs Term$/.test(lines[start])) start--;
  const rows = [];
  let open = null;
  for (const l of lines.slice(start + 1, prog.end)) {
    if (/Western Governors University .* \d+$/.test(l)) continue;
    let m = l.match(/^[A-Z]{3,4} \d{4} ([A-Z]\d{3}) (.+?) (\d+) (\d+)$/);
    if (m) { rows.push({ code: m[1], title: m[2], cus: +m[3], term: +m[4] }); open = null; continue; }
    m = l.match(/^[A-Z]{3,4} \d{4} ([A-Z]\d{3}) (.+)$/);
    if (m) { open = { code: m[1], title: m[2] }; continue; }
    m = l.match(/^(\d+) (\d+)$/);
    if (m && open) { rows.push({ ...open, cus: +m[1], term: +m[2] }); open = null; continue; }
    if (open) { open.title += ` ${l.trim()}`; continue; }
    throw new Error(`${prog.code}: unread catalog line "${l}"`);
  }
  const sum = rows.reduce((s, r) => s + r.cus, 0);
  if (sum !== prog.total) throw new Error(`${prog.code}: courses add up to ${sum} CUs, the catalog says ${prog.total}`);
  return rows;
}

/** Each course's area of study: the heading line just before the course's title in "Areas of Study". */
function areas(layout, titles) {
  const start = layout.findIndex((l) => /^Areas of Study ?for/.test(l));
  if (start < 0) return {};
  const out = {};
  let current;
  for (let i = start + 2; i < layout.length; i++) {
    const one = layout[i];
    const two = `${one} ${layout[i + 1] ?? ""}`;
    const title = titles.has(one) ? one : titles.has(two) ? two : undefined;
    if (!title || title in out) continue;
    const prev = layout[i - 1];
    if (!titles.has(prev) && !/[.:]$/.test(prev) && !/^\W/.test(prev) && prev.length < 60 && !/^\d+$/.test(prev)) current = prev;
    out[title] = current;
  }
  return out;
}

/**
 * The guide's "Standard Path for ..." table: its "Total CUs N" line (most guides) and the sum of its CUs column, read
 * from rows "Title   CUs   Term" (titles may wrap onto a line of their own; a lone term number is skipped).
 */
function standardPath(layout) {
  const start = layout.findIndex((l) => /^Standard Path for /.test(l));
  if (start < 0) return undefined;
  let stated, sum = 0, rows = 0;
  for (const l of layout.slice(start + 1)) {
    if (/^(Changes to Curriculum|Areas of Study|Prerequisites)/.test(l)) break;
    const t = l.match(/^Total CUs\s+(\d+)$/);
    if (t) { stated = +t[1]; break; }
    const m = l.match(/^(\S.*?)\s{2,}(\d{1,2})\s+(\d{1,2})$/);
    if (m && !/^\d+$/.test(m[1])) { rows++; sum += +m[2]; }
  }
  return { stated, sum, rows };
}

/** "The course(s) X (and Y) has/have alignment with/to (the) Z." under "Certain courses are aligned ...". */
function certs(raw, titles, code) {
  const at = raw.findIndex((l) => /^Certain courses are aligned/.test(l));
  if (at < 0) return {};
  const text = raw.slice(at).join(" ").replace(/\s+/g, " ");
  const out = {};
  const bullets = text.split("·").slice(1);
  for (const b of bullets) {
    const m = b.match(/^ ?The courses? (.+?) ha(?:s|ve) alignment (?:with|to) (?:the )?(.+?)\.(?= |$)/);
    if (!m) break; // the list has ended
    // "ITIL®1 Foundation": the 1 is a footnote mark.
    const name = m[2].replace(/®\d/, "®").trim();
    for (const t of titles.has(m[1]) ? [m[1]] : m[1].split(/,? and |, /)) {
      if (!titles.has(t)) throw new Error(`${code}: cert course "${t}" is not in the catalog table`);
      out[t] = name;
    }
  }
  return out;
}

const catalog = pdfText(CATALOG, "catalog");
const programs = technologyPrograms(catalog.raw);
const site = readFileSync(download(IT_DEGREES, join(dir, "it.html")), "utf8");
const unknown = programs.filter((p) => !PAGES[p.code]).map((p) => p.code);
if (unknown.length) throw new Error(`catalog programs with no page in PAGES: ${unknown.join(", ")}`);
for (const p of programs) {
  const top = PAGES[p.code].split("/")[0];
  if (!site.includes(`/online-it-degrees/${top}`)) throw new Error(`${p.code}: ${IT_DEGREES} does not link ${top}`);
}

const ids = [];
for (const p of programs) {
  const guideUrl = `${GUIDES}/${p.code}.pdf`;
  const guide = pdfText(guideUrl, p.code);
  const rows = catalogTable(catalog.raw, p).map((r) => ({ ...r, title: GUIDE_TITLES[r.title] ?? r.title }));
  const titles = new Set(rows.map((r) => r.title));
  const notes = [];
  // Most guides open with "Program Code: X Catalog Version: N Published Date: M/D/YYYY"; the M.S. Data Analytics ones don't.
  const head = guide.raw.join(" ").match(/Program Code:\s*(\S+)\s+Catalog Version:\s*(\d+)\s+Published Date:\s*(\d+)\/(\d+)\/(\d+)/);
  if (head && head[1] !== p.code) throw new Error(`${p.code}: the guide's header names ${head[1]}`);
  if (!head) notes.push("no published date in the guide");
  else if (head[2] !== p.version) notes.push(`guide catalog version ${head[2]}`);
  const textless = guide.raw.join("").trim() === "";
  const area = textless ? {} : areas(guide.layout, titles);
  const cert = textless ? {} : certs(guide.raw, titles, p.code);
  const path = textless ? undefined : standardPath(guide.layout);
  if (path) {
    const total = path.stated ?? path.sum;
    if (total !== p.total) throw new Error(`${p.code}: the guide's standard path has ${total} CUs, the catalog table ${p.total}`);
    // Rows are counted only where a title fits on its row's line, so a lower count is wrapping, not a missing course.
    if (path.rows > rows.length) throw new Error(`${p.code}: the guide's standard path has ${path.rows} courses, the catalog table ${rows.length}`);
    if (path.stated === undefined) notes.push(`guide states no total: its ${path.rows} standard-path rows add up to ${path.sum}`);
  } else if (!textless) throw new Error(`${p.code}: no standard path in the guide`);
  if (textless) notes.push("guide PDF has no text layer: no areas of study, total not checked");
  else {
    const missing = rows.filter((r) => !area[r.title]).map((r) => r.title);
    if (missing.length) throw new Error(`${p.code}: no area of study for ${missing.join(", ")}`);
  }
  const id = `wgu-${p.code.toLowerCase()}`;
  const pack = {
    kind: "degree",
    id,
    school: "Western Governors University",
    name: p.name,
    programCode: p.code,
    catalogVersion: p.version,
    ...(head ? { catalogDate: `${head[5]}-${pad(head[3])}-${pad(head[4])}` } : {}),
    totalCUs: p.total,
    officialUrl: guideUrl,
    programUrl: `${SITE}/online-it-degrees/${PAGES[p.code]}.html`,
    catalogUrl: CATALOG,
    retrieved,
    courses: rows.map((r) => ({
      code: r.code, title: r.title, cus: r.cus, term: r.term, ...(area[r.title] ? { area: area[r.title] } : {}),
      ...(cert[r.title] ? { cert: { name: cert[r.title], ...(CERT_PACKS[cert[r.title]] ? { packIds: CERT_PACKS[cert[r.title]] } : {}) } } : {}),
    })),
  };
  writeFileSync(new URL(`../src/core/packs/${id}.json`, import.meta.url), `${JSON.stringify(pack, null, 2)}\n`);
  ids.push(id);
  const certNames = Object.values(cert).map((n) => (CERT_PACKS[n] ? n : `${n} (no bundled pack)`));
  console.log(`${id}: ${pack.courses.length} courses, ${pack.totalCUs} CUs, catalog ${pack.catalogVersion}` +
    `${certNames.length ? `, certs: ${certNames.join("; ")}` : ""}${notes.length ? ` [${notes.join("; ")}]` : ""}`);
}
console.log(`\n${ids.length} programs. DEGREE_PACKS order: ${ids.join(", ")}`);
const stale = ids.filter((id) => !existsSync(new URL(`../src/core/packs/${id}.json`, import.meta.url)));
if (stale.length) throw new Error(`not written: ${stale.join(", ")}`);
