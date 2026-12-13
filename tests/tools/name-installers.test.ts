import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { bundleArch, classify, classifyMacUpdate, nameInstallers } from "../../tools/name-installers.mjs";
import { updaterManifest } from "../../tools/updater-json.mjs";
import { projectVersions, versionMismatches } from "../../tools/check-version.mjs";

const to = (file: string) => classify(file, "Skilltree", "0.1.0");

describe("installer names", () => {
  it("names every installer Tauri builds", () => {
    const names = {
      "Skilltree_0.1.0_x64-setup.exe": "windows-x64-installer.exe",
      "Skilltree_0.1.0_x64_en-US.msi": "windows-x64-installer.msi",
      "Skilltree_0.1.0_aarch64.dmg": "macos-arm64-installer.dmg",
      "Skilltree_0.1.0_x64.dmg": "macos-x64-installer.dmg",
      "Skilltree_0.1.0_amd64.AppImage": "linux-x64-installer.AppImage",
      "Skilltree_0.1.0_amd64.deb": "linux-x64-installer.deb",
      "Skilltree-0.1.0-1.x86_64.rpm": "linux-x64-installer.rpm",
    };
    for (const [from, end] of Object.entries(names)) {
      expect(to(from)).toEqual({ kind: "rename", to: `Skilltree-0.1.0-${end}` });
      // A second run leaves the new name as it is.
      expect(to(`Skilltree-0.1.0-${end}`)).toEqual({ kind: "rename", to: `Skilltree-0.1.0-${end}` });
    }
  });

  it("renames an updater signature with its installer", () => {
    expect(to("Skilltree_0.1.0_x64-setup.exe.sig")).toEqual({ kind: "rename", to: "Skilltree-0.1.0-windows-x64-installer.exe.sig" });
    expect(to("Skilltree-0.1.0-linux-x64-installer.AppImage.sig")).toEqual({ kind: "rename", to: "Skilltree-0.1.0-linux-x64-installer.AppImage.sig" });
    expect(to("Skilltree_0.0.9_amd64.AppImage.sig").kind).toBe("leftover");
    expect(to("notes.txt.sig").kind).toBe("unknown");
  });

  it("names the macOS updater archive by the architecture it was built for", () => {
    const mac = (file: string, arch = "arm64") => classifyMacUpdate(file, "Skilltree", "0.1.0", arch);
    expect(mac("Skilltree.app.tar.gz")).toEqual({ kind: "rename", to: "Skilltree-0.1.0-macos-arm64-update.app.tar.gz" });
    expect(mac("Skilltree.app.tar.gz.sig", "x64")).toEqual({ kind: "rename", to: "Skilltree-0.1.0-macos-x64-update.app.tar.gz.sig" });
    expect(mac("Skilltree-0.1.0-macos-arm64-update.app.tar.gz").kind).toBe("rename");
    expect(mac("Skilltree-0.0.9-macos-arm64-update.app.tar.gz").kind).toBe("leftover");
    expect(mac("Skilltree.app").kind).toBe("skip");
    expect(bundleArch(join("target", "aarch64-apple-darwin", "release", "bundle"))).toBe("arm64");
    expect(bundleArch(join("target", "x86_64-apple-darwin", "release", "bundle"))).toBe("x64");
    expect(bundleArch(join("target", "release", "bundle"), "arm64")).toBe("arm64");
  });

  it("tells another build's installer from an unknown file", () => {
    expect(to("Questlog_0.1.0_x64-setup.exe").kind).toBe("leftover");
    expect(to("Skilltree_0.0.9_x64.dmg").kind).toBe("leftover");
    expect(to("Skilltree-0.0.9-windows-x64-installer.msi").kind).toBe("leftover");
    expect(to("Skilltree.exe").kind).toBe("unknown");
    expect(to("Skilltree_0.1.0_mips.deb").kind).toBe("unknown");
    expect(to("notes.txt").kind).toBe("unknown");
  });
});

describe("renaming a bundle folder", () => {
  let bundle = "";
  const put = (folder: string, name: string, text = "") => {
    mkdirSync(join(bundle, folder), { recursive: true });
    writeFileSync(join(bundle, folder, name), text);
  };
  const make = () => (bundle = mkdtempSync(join(tmpdir(), "installers-")));
  afterEach(() => rmSync(bundle, { recursive: true, force: true }));

  it("renames the installers, replaces an earlier run and skips what is not one", () => {
    make();
    put("nsis", "Skilltree_0.1.0_x64-setup.exe", "new");
    put("nsis", "Skilltree-0.1.0-windows-x64-installer.exe", "old");
    put("nsis", "Questlog_0.1.0_x64-setup.exe");
    put("dmg", "bundle_dmg.sh");
    put("macos", "anything.txt");
    const log: string[] = [];
    nameInstallers([bundle], "Skilltree", "0.1.0", (line: string) => log.push(line));
    expect(readdirSync(join(bundle, "nsis")).sort()).toEqual([
      "Questlog_0.1.0_x64-setup.exe",
      "Skilltree-0.1.0-windows-x64-installer.exe",
    ]);
    expect(log).toContain("Skilltree_0.1.0_x64-setup.exe -> Skilltree-0.1.0-windows-x64-installer.exe");
  });

  it("renames updater signatures and the macOS archive beside the installers", () => {
    make();
    put("nsis", "Skilltree_0.1.0_x64-setup.exe");
    put("nsis", "Skilltree_0.1.0_x64-setup.exe.sig");
    put("macos", "Skilltree.app.tar.gz");
    put("macos", "Skilltree.app.tar.gz.sig");
    nameInstallers([bundle], "Skilltree", "0.1.0", () => {}, "x64");
    expect(readdirSync(join(bundle, "nsis")).sort()).toEqual([
      "Skilltree-0.1.0-windows-x64-installer.exe",
      "Skilltree-0.1.0-windows-x64-installer.exe.sig",
    ]);
    expect(readdirSync(join(bundle, "macos")).sort()).toEqual([
      "Skilltree-0.1.0-macos-x64-update.app.tar.gz",
      "Skilltree-0.1.0-macos-x64-update.app.tar.gz.sig",
    ]);
  });

  it("renames nothing when a file is unknown", () => {
    make();
    put("nsis", "Skilltree_0.1.0_x64-setup.exe");
    put("msi", "surprise.msi");
    expect(() => nameInstallers([bundle], "Skilltree", "0.1.0", () => {})).toThrow("surprise.msi");
    expect(readdirSync(join(bundle, "nsis"))).toEqual(["Skilltree_0.1.0_x64-setup.exe"]);
  });

  it("fails when there is nothing to name", () => {
    make();
    expect(() => nameInstallers([bundle], "Skilltree", "0.1.0", () => {})).toThrow("No Skilltree 0.1.0 installers");
  });
});

describe("updater manifest", () => {
  const base = "https://github.com/o/r/releases/download/v0.1.0";
  const manifest = (signatures: Record<string, string>) =>
    updaterManifest({ app: "Skilltree", version: "0.1.0", signatures, baseUrl: base, notes: "n", pubDate: "2026-12-13T00:00:00Z" });

  it("lists each platform and bundle, preferring the setup program on Windows", () => {
    const m = manifest({
      "Skilltree-0.1.0-windows-x64-installer.msi.sig": "MSI\n",
      "Skilltree-0.1.0-windows-x64-installer.exe.sig": "EXE",
      "Skilltree-0.1.0-macos-arm64-update.app.tar.gz.sig": "ARM",
      "Skilltree-0.1.0-macos-x64-update.app.tar.gz.sig": "INTEL",
      "Skilltree-0.1.0-linux-x64-installer.AppImage.sig": "APPIMAGE",
      "Skilltree-0.1.0-linux-x64-installer.deb.sig": "DEB",
      "Skilltree-0.0.9-linux-x64-installer.deb.sig": "OLD",
    });
    expect(m).toMatchObject({ version: "0.1.0", notes: "n", pub_date: "2026-12-13T00:00:00Z" });
    expect(Object.keys(m.platforms).sort()).toEqual([
      "darwin-aarch64", "darwin-aarch64-app", "darwin-x86_64", "darwin-x86_64-app",
      "linux-x86_64", "linux-x86_64-appimage", "linux-x86_64-deb",
      "windows-x86_64", "windows-x86_64-msi", "windows-x86_64-nsis",
    ]);
    expect(m.platforms["windows-x86_64"]).toEqual({ signature: "EXE", url: `${base}/Skilltree-0.1.0-windows-x64-installer.exe` });
    expect(m.platforms["windows-x86_64-msi"].signature).toBe("MSI");
    expect(m.platforms["darwin-aarch64"].url).toBe(`${base}/Skilltree-0.1.0-macos-arm64-update.app.tar.gz`);
    expect(m.platforms["linux-x86_64"].signature).toBe("APPIMAGE");
  });

  it("fails when no signature belongs to this version", () => {
    expect(() => manifest({ "Skilltree-0.0.9-linux-x64-installer.deb.sig": "OLD" })).toThrow("No updater signatures");
  });
});

describe("release tag", () => {
  const versions = { a: "0.1.0", b: "0.1.0" };

  it("accepts the project's version, with or without a suffix", () => {
    expect(versionMismatches("v0.1.0", versions)).toEqual([]);
    expect(versionMismatches("v0.1.0-test", versions)).toEqual([]);
  });

  it("names the files that differ and rejects other shapes", () => {
    expect(versionMismatches("v0.2.0", { a: "0.2.0", b: "0.1.0" })).toEqual(["b has 0.1.0"]);
    expect(versionMismatches("0.1.0", versions)).toHaveLength(1);
  });

  it("finds one version in all three project files", () => {
    const found = Object.values(projectVersions());
    expect(found).toHaveLength(3);
    expect(new Set(found).size).toBe(1);
  });
});
