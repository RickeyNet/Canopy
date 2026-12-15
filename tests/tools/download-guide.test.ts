import { describe, expect, it } from "vitest";
import { classify } from "../../tools/name-installers.mjs";
import { downloadGuide, GUIDE_END, releaseBody, stripDownloadGuide } from "../../tools/download-guide.mjs";

const base = "https://github.com/RickeyNet/Canopy/releases/download/v0.1.0/";

describe("release download guide", () => {
  it("links one installer for each kind of computer", () => {
    const guide = downloadGuide({ app: "Canopy", version: "0.1.0", baseUrl: base });
    expect(guide).toContain(
      "| **Windows** 10 or 11 | [Canopy-0.1.0-windows-x64-installer.exe](https://github.com/RickeyNet/Canopy/releases/download/v0.1.0/Canopy-0.1.0-windows-x64-installer.exe) |",
    );
    expect(guide).toContain("Apple silicon (M1 or newer) | [Canopy-0.1.0-macos-arm64-installer.dmg]");
    expect(guide).toContain("Intel processor | [Canopy-0.1.0-macos-x64-installer.dmg]");
    for (const ext of ["AppImage", "deb", "rpm"]) expect(guide).toContain(`[Canopy-0.1.0-linux-x64-installer.${ext}]`);
    expect(guide.endsWith(GUIDE_END)).toBe(true);
  });

  it("links the names tools/name-installers.mjs gives the installers", () => {
    const built = [
      "Canopy_0.1.0_x64-setup.exe",
      "Canopy_0.1.0_aarch64.dmg",
      "Canopy_0.1.0_x64.dmg",
      "Canopy_0.1.0_amd64.AppImage",
      "Canopy_0.1.0_amd64.deb",
      "Canopy-0.1.0-1.x86_64.rpm",
    ];
    const guide = downloadGuide({ app: "Canopy", version: "0.1.0", baseUrl: base });
    for (const file of built) {
      const renamed = classify(file, "Canopy", "0.1.0");
      expect(renamed.kind).toBe("rename");
      expect(guide).toContain(`[${renamed.kind === "rename" ? renamed.to : ""}](${base}`);
    }
  });

  it("explains the first-launch warning only for platforms that aren't code signed", () => {
    const unsigned = downloadGuide({ app: "Canopy", version: "0.1.0", baseUrl: base });
    expect(unsigned).toContain("Run anyway");
    expect(unsigned).toContain("xattr -cr /Applications/Canopy.app");
    const signed = downloadGuide({ app: "Canopy", version: "0.1.0", baseUrl: base, windowsSigned: true, macosSigned: true });
    expect(signed).not.toContain("Run anyway");
    expect(signed).not.toContain("xattr");
    expect(signed).toContain("chmod +x");
  });

  it("gives the in-app updater back only the changelog notes", () => {
    const notes = "- **New name**: Skilltree is now **Canopy**.\n- Fixes.";
    const body = releaseBody(downloadGuide({ app: "Canopy", version: "0.1.0", baseUrl: base }), notes + "\n");
    expect(body).toContain("## What's new");
    expect(stripDownloadGuide(body)).toBe(notes);
    expect(stripDownloadGuide(body.replace(/\n/g, "\r\n"))).toBe(notes.replace(/\r\n/g, "\n"));
    expect(stripDownloadGuide(`${notes}\n`)).toBe(notes);
  });
});
