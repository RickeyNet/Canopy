import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCoachContext } from "../../src/core/aiContext";
import { defaultData, migrate, reducer } from "../../src/core/data";
import { docxToMarkdown, nextUnchecked, parseMarkdown, parseSource, plainText, progress } from "../../src/core/procedures";
import type { AppData, Procedure } from "../../src/core/types";
import { readDocxParts } from "../../src/platform/docx";
import { totalXp } from "../../src/core/xp";
import { mkData, pack, track } from "./fixtures";

const file = (name: string) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url));
const md = (name: string) => parseMarkdown(file(name).toString("utf8"), "fallback");
const docx = async (name: string) => parseSource({ kind: "docx", ...(await readDocxParts(file(name))) }, "fallback");

describe("markdown procedures", () => {
  it("takes top-level numbered items as steps, with everything under them", () => {
    const p = md("numbered.md")!;
    expect(p.name).toBe("Rotate the storage key");
    expect(p.intro).toBe("You need **Contributor** on the subscription.");
    expect(p.steps.map((s) => s.title)).toEqual([
      "Sign in to the portal", "Run the rotation command:", "Check the result, which the docs wrap onto two lines.", "Tell the team",
    ]);
    expect(p.steps[0].body).toBe("- Use your admin account.");
    expect(p.steps[1].body).toBe("```bash\n# 1. this is a comment, not a step\n1. neither is this\naz storage account keys renew --key primary\n```");
    expect(p.steps[2].body).toBe("| Setting | Value |\n| --- | --- |\n| Retention | 30 days |");
    expect(p.steps[3].body).toBe("## Clean up\n\n````md\n```\n1. nested fence\n```\n````");
  });

  it("uses ## and ### headings when nothing is numbered", () => {
    const p = md("headings.md")!;
    expect(p.intro).toBe("Only during the change window.");
    expect(p.steps.map((s) => s.title)).toEqual(["Cordon the node", "Evict the pods", "Reboot"]);
    expect(p.steps[0].body).toBe("```sh\n## not a heading\nkubectl cordon node-1\n```");
    expect(p.steps[1].body).toBe("- watch until none are left");
  });

  it("finds no steps in prose, bullets or code", () => {
    expect(md("nosteps.md")).toBeNull();
    expect(parseMarkdown("", "x")).toBeNull();
  });

  it("uses the file name without a # heading, keeps nested numbers inside their step, and reads CRLF", () => {
    const p = parseMarkdown("1. One\r\n   1. sub\r\n  2. sloppy sub\r\n2) Two\r\n", "runbook")!;
    expect(p.name).toBe("runbook");
    expect(p.steps.map((s) => s.title)).toEqual(["One", "Two"]);
    expect(p.steps[0].body).toContain("1. sub");
    expect(p.steps[0].body).toContain("2. sloppy sub");
  });

  it("names a step that opens with code", () => {
    const p = parseMarkdown("1. ```\n   az login\n   ```\n2. Done", "x")!;
    expect(p.steps[0]).toEqual({ title: "Step 1", body: "```\naz login\n```" });
    expect(p.steps[1].title).toBe("Done");
  });

  it("reads inline Markdown as plain words", () => {
    expect(plainText("Run `az *login*` on **prod** \\<vm\\> [docs](https://x.y) my_vm_name")).toBe("Run az *login* on prod <vm> docs my_vm_name");
  });
});

describe("Word procedures", () => {
  it("takes numbered paragraphs as steps, keeping bullets, code, tables and links", async () => {
    const p = (await docx("numbered.docx"))!;
    expect(p.name).toBe("Rotate the storage key");
    expect(p.intro).toBe("You need Contributor on the subscription.");
    expect(p.steps.map((s) => plainText(s.title))).toEqual([
      "Sign in to the portal", "Run the rotation command", "Check the result", "Tell the team in the runbook",
    ]);
    expect(p.steps[0].body).toBe("- Use your \\<admin\\> account, not \\*your\\* daily one.");
    expect(p.steps[1].body).toBe("```\naz storage account keys renew `\n  --key primary\n```");
    expect(p.steps[2].body).toContain("The new key has today's date.");
    expect(p.steps[2].body).toContain("| Setting | Value |\n| --- | --- |\n| Retention | 30 \\| days |");
    expect(p.steps[3].body).toBe("## Clean up");
    expect(p.steps[3].title).toContain("[runbook](<https://example.com/runbook>)");
  });

  it("uses Heading 2/3 when nothing is numbered", async () => {
    const p = (await docx("headings.docx"))!;
    expect(p.name).toBe("Drain a node");
    expect(p.steps.map((s) => s.title)).toEqual(["Cordon the node", "Evict the pods", "Reboot"]);
    expect(p.steps[0].body).toBe("```\nkubectl cordon node-1\n```");
    expect(p.steps[1].body).toBe("- Watch until none are left.");
  });

  it("finds no steps in a file without numbers or Heading 2/3", async () => {
    expect(await docx("nosteps.docx")).toBeNull();
  });

  it("rejects a file that isn't a Word document", async () => {
    await expect(readDocxParts(new TextEncoder().encode("1. not a zip"))).rejects.toThrow();
  });

  it("reads direct numbering, lettered sub-steps and deletions from plain XML", () => {
    const p = (text: string, numId: number, extra = "") =>
      `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numId}"/></w:numPr></w:pPr><w:r><w:t>${text}</w:t></w:r>${extra}</w:p>`;
    const lvl = (id: number, fmt: string) =>
      `<w:abstractNum w:abstractNumId="${id}"><w:lvl w:ilvl="0"><w:numFmt w:val="${fmt}"/></w:lvl></w:abstractNum><w:num w:numId="${id}"><w:abstractNumId w:val="${id}"/></w:num>`;
    const out = docxToMarkdown({
      document: `<w:document><w:body>${p("One &amp; only", 1, "<w:del><w:r><w:delText>gone</w:delText></w:r></w:del>")}${p("first part", 2)}${p("Two", 1)}</w:body></w:document>`,
      numbering: `<w:numbering>${lvl(1, "decimal")}${lvl(2, "lowerLetter")}</w:numbering>`,
    });
    expect(out).toBe("1. One \\& only\n   1. first part\n1. Two");
  });
});

const AT = "2026-12-12T10:00:00.000Z";
const LATER = "2026-12-12T10:05:00.000Z";

function withProcedure(): AppData {
  const source = { kind: "md" as const, text: "1. a\n2. b\n3. SECRET-HOST" };
  const procedure: Procedure = { id: "p1", importedAt: AT, source, ...parseSource(source, "Runbook")! };
  return reducer(mkData(), { t: "addProcedure", procedure });
}
const check = (d: AppData, index: number, checked = true, at = AT) => reducer(d, { t: "checkStep", id: "p1", index, checked, at });

describe("procedure runs", () => {
  it("saves each check with its time, and when the run started and finished", () => {
    let d = check(withProcedure(), 0);
    expect(d.procedures[0]).toMatchObject({ startedAt: AT, lastRunAt: AT });
    expect(progress(d.procedures[0])).toEqual({ done: 1, total: 3, next: 1 });
    d = check(check(d, 1), 2, true, LATER);
    expect(d.procedures[0]).toMatchObject({ startedAt: AT, finishedAt: LATER });
    expect(d.procedures[0].steps[2].checkedAt).toBe(LATER);
    expect(progress(d.procedures[0]).next).toBe(-1);
    // Survives a save and a restart.
    expect(migrate(JSON.parse(JSON.stringify(d))).procedures).toEqual(d.procedures);

    d = check(d, 1, false, LATER);
    expect(d.procedures[0].finishedAt).toBeUndefined();
    expect(d.procedures[0].steps[1].checkedAt).toBeUndefined();
    expect(d.procedures[0].startedAt).toBe(AT);
  });

  it("ignores a repeated check, so the first time stays", () => {
    const d = check(withProcedure(), 0);
    expect(check(d, 0, true, LATER).procedures[0]).toBe(d.procedures[0]);
  });

  it("reset clears the checks and run times but not the last run date", () => {
    const d = reducer(check(withProcedure(), 0), { t: "resetProcedure", id: "p1" });
    expect(progress(d.procedures[0])).toEqual({ done: 0, total: 3, next: 0 });
    expect(d.procedures[0].startedAt).toBeUndefined();
    expect(d.procedures[0].lastRunAt).toBe(AT);
  });

  it("moves on to the next unchecked step, wrapping back to skipped ones", () => {
    const steps = [{ title: "a", body: "" }, { title: "b", body: "", checkedAt: AT }, { title: "c", body: "", checkedAt: AT }];
    expect(nextUnchecked(steps, 2)).toBe(0);
    expect(nextUnchecked(steps.map((s) => ({ ...s, checkedAt: AT })), 0)).toBe(-1);
  });

  it("renames and deletes", () => {
    const d = reducer(withProcedure(), { t: "renameProcedure", id: "p1", name: "  New  " });
    expect(d.procedures[0].name).toBe("New");
    expect(reducer(d, { t: "renameProcedure", id: "p1", name: " " }).procedures[0].name).toBe("New");
    expect(reducer(d, { t: "deleteProcedure", id: "p1" }).procedures).toEqual([]);
  });

  it("earns no XP, changes no entries and never reaches the AI coach", () => {
    const before = withProcedure();
    const d = check(check(check(before, 0), 1), 2);
    expect(totalXp(d)).toBe(totalXp(before));
    expect(d.entries).toEqual(before.entries);
    expect(JSON.stringify(buildCoachContext(d, pack, track, "2026-12-12"))).not.toContain("SECRET-HOST");
  });
});

describe("saved data", () => {
  it("loads a file from before procedures with none, and celebrations on", () => {
    const { procedures: _, ...old } = defaultData();
    const { celebrate: __, ...settings } = old.settings;
    for (const schemaVersion of [1, 2, 3]) {
      const m = migrate({ ...old, schemaVersion, settings });
      expect(m.procedures).toEqual([]);
      expect(m.settings.celebrate).toBe(true);
    }
  });

  it("repairs or drops malformed procedures", () => {
    const m = migrate({
      ...defaultData(),
      procedures: [null, { id: "x", steps: [] }, { id: "y", name: "", steps: [{ title: "", checkedAt: "nope" }] }],
      settings: { celebrate: "yes" },
    });
    expect(m.procedures).toEqual([{ id: "y", name: "Untitled procedure", importedAt: "", source: { kind: "md", text: "" }, intro: "", steps: [{ title: "Step 1", body: "" }] }]);
    expect(m.settings.celebrate).toBe(true);
  });
});
