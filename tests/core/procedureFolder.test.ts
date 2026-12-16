import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { folderContents, folderPath } from "../../src/core/procedureFolder";
import { parseFolderFile, parseMarkdown } from "../../src/core/procedures";
import { readProcedureFolder } from "../../src/platform/procedureFolder";

const md = (text: string, path = "Vault/Work/Guide.md") => parseFolderFile({ kind: "md", text }, path);
const file = (webkitRelativePath: string, text: string) => Object.assign(new File([text], "file"), { webkitRelativePath });

describe("procedure folders", () => {
  it("only accepts visible, relative Markdown and Word paths with a root folder", () => {
    expect(folderPath("My vault/Work/Run.MARKDOWN")).toBe(true);
    for (const path of ["run.md", "Vault/.obsidian/templates/a.md", "Vault/.trash/a.md", "Vault/.hidden.md", "Vault/~$Draft.docx",
      "Vault/image.png", "Vault//a.md", "Vault/../a.md", "/absolute/a.md", "C:/private/a.md", "Vault\\a.md"]) {
      expect(folderPath(path)).toBe(false);
    }
  });

  it("recognizes Obsidian tasks, not front matter, nested tasks or code, and starts a fresh run", () => {
    const p = md("---\ntags: [work]\n---\n# Deploy\nBefore lunch.\n- [x] Build\n  - [ ] Nested\n* [ ] Publish\n```\n- [ ] Example\n```");
    expect(p.name).toBe("Deploy");
    expect(p.intro).toBe("Before lunch.");
    expect(p.steps.map((s) => s.title)).toEqual(["Build", "Publish"]);
    expect(p.steps[0]).toEqual({ title: "Build", body: "- [ ] Nested" });
    expect(p.asNote).toBeUndefined();
    expect(parseMarkdown("1. First\n   - [ ] nested\n2. Second", "x")!.steps).toHaveLength(2);
  });

  it("keeps ordinary notes readable, including headings, but recognizes runbook headings and numbered steps", () => {
    expect(md("# Meeting\n## Attendees\nSam\n## Discussion\nText").asNote).toBe(true);
    expect(md("Just text")).toMatchObject({ asNote: true, steps: [], source: { text: "Just text" } });
    expect(md("## Step 1: Prepare\n## Step 2: Finish").asNote).toBeUndefined();
    expect(md("## Prepare\n## Finish", "Vault/Runbooks/Release.md").asNote).toBeUndefined();
    expect(md("---\ntype: procedure\n---\n## Prepare\n## Finish").asNote).toBeUndefined();
    expect(md("---\ntype: note\n---\n1. First idea\n2. Second idea").asNote).toBe(true);
    expect(md("1. Prepare\n2. Finish")).toMatchObject({ name: "Guide", steps: [{ title: "Prepare" }, { title: "Finish" }] });
  });

  it("reads a mixed selection without losing good files to a failed read or importing duplicate paths", async () => {
    const word = readFileSync(new URL("../fixtures/numbered.docx", import.meta.url));
    const result = await readProcedureFolder([
      file("Vault/Old.md", "changed"), file("Vault/.obsidian/a.md", "hidden"), file("Vault/logo.png", ""),
      file("Vault/A/Run.md", "1. Go"), file("Vault/broken.docx", "not a zip"), file("Vault/B/Run.md", "Notes"),
      Object.assign(new File([new Uint8Array(word)], "Word.docx"), { webkitRelativePath: "Vault/Word.docx" }),
    ], new Set(["Vault/Old.md"]));
    expect(result).toMatchObject({ failed: 1, duplicates: 1, ignored: 2 });
    expect(result.files.map((p) => p.path)).toEqual(["Vault/A/Run.md", "Vault/B/Run.md", "Vault/Word.docx"]);
    expect(result.files[2].steps).toHaveLength(4);
    expect(folderContents(result.files, "Vault").folders).toEqual([{ name: "A", count: 1 }, { name: "B", count: 1 }]);
    expect(folderContents(result.files, "Vault").files).toEqual([result.files[2]]);
    expect(folderContents(result.files, "Vault/B").files).toEqual([result.files[1]]);
    const standalone = { ...result.files[0], path: undefined };
    expect(folderContents([standalone, ...result.files], "")).toEqual({ folders: [{ name: "Vault", count: 3 }], files: [standalone] });
  });
});
