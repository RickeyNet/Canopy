#!/usr/bin/env node
// The "Download" section at the top of a GitHub release: which installer each kind of computer needs,
// linked straight to it, what to do the first time an unsigned build is opened, and which files to
// ignore. The rest of the release body is the version's changelog section, which the in-app updater
// shows on its own: `strip` takes the guide back off.
// Usage: node tools/download-guide.mjs write <download URL of the release> <notes file> <out file>
//        node tools/download-guide.mjs strip <release body file> <out file>
//   write reads WINDOWS_SIGNED and MACOS_SIGNED ("true" when that platform's installer is code signed).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Ends the guide in the release body. Everything after it is the changelog section. */
export const GUIDE_END = "<!-- end of download guide -->";

/** The download guide, in Markdown, ending with GUIDE_END. File names follow tools/name-installers.mjs. */
export function downloadGuide({ app, version, baseUrl, windowsSigned = false, macosSigned = false }) {
  const base = baseUrl.replace(/\/+$/, "");
  const link = (os, arch, ext) => {
    const file = `${app}-${version}-${os}-${arch}-installer.${ext}`;
    return `[${file}](${base}/${file})`;
  };
  const lines = [
    "## Download",
    "",
    "Pick the one file for your computer:",
    "",
    "| Your computer | Download |",
    "| --- | --- |",
    `| **Windows** 10 or 11 | ${link("windows", "x64", "exe")} |`,
    `| **Mac** with Apple silicon (M1 or newer) | ${link("macos", "arm64", "dmg")} |`,
    `| **Mac** with an Intel processor | ${link("macos", "x64", "dmg")} |`,
    `| **Linux**, any distribution | ${link("linux", "x64", "AppImage")} |`,
    `| **Linux**, Debian or Ubuntu | ${link("linux", "x64", "deb")} |`,
    `| **Linux**, Fedora or openSUSE | ${link("linux", "x64", "rpm")} |`,
    "",
    "Not sure which Mac you have? Open the Apple menu > **About This Mac**: *Chip: Apple M…* is Apple silicon, *Processor: Intel* is Intel.",
    "",
  ];
  const firstLaunch = [];
  if (!windowsSigned) {
    firstLaunch.push('- **Windows:** if it says "Windows protected your PC", choose **More info**, then **Run anyway**.');
  }
  if (!macosSigned) {
    firstLaunch.push(
      `- **Mac:** if it says ${app} is damaged or can't be verified, drag it to Applications, run \`xattr -cr /Applications/${app}.app\` in Terminal, then open it again.`,
    );
  }
  firstLaunch.push("- **Linux AppImage:** make it executable first (`chmod +x`, or Properties > Allow executing).");
  lines.push("**The first time you open it:**", "", ...firstLaunch, "");
  lines.push(
    `Already have ${app}? It updates itself: you don't need to download anything.`,
    "",
    `The other files (\`.msi\`, \`.sig\`, \`.tar.gz\`, \`latest.json\`) are for IT-managed Windows installs and ${app}'s own updater. You can ignore them.`,
    "",
    GUIDE_END,
  );
  return lines.join("\n");
}

/** The release body: the guide, then the changelog notes under "What's new". */
export function releaseBody(guide, notes) {
  return `${guide}\n\n## What's new\n\n${notes.trim()}\n`;
}

/** The changelog notes from a release body, without the guide and its heading. A body without the guide is returned as it is. */
export function stripDownloadGuide(body) {
  const text = body.replace(/\r\n/g, "\n");
  const end = text.indexOf(GUIDE_END);
  if (end < 0) return text.trim();
  return text
    .slice(end + GUIDE_END.length)
    .trim()
    .replace(/^## What's new\n+/, "")
    .trim();
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [mode, ...args] = process.argv.slice(2);
  try {
    if (mode === "write" && args.length === 3) {
      const [baseUrl, notesFile, out] = args;
      const { productName: app, version } = JSON.parse(readFileSync(join(root, "src-tauri", "tauri.conf.json"), "utf8"));
      const guide = downloadGuide({
        app,
        version,
        baseUrl,
        windowsSigned: process.env.WINDOWS_SIGNED === "true",
        macosSigned: process.env.MACOS_SIGNED === "true",
      });
      writeFileSync(out, releaseBody(guide, readFileSync(notesFile, "utf8")));
    } else if (mode === "strip" && args.length === 2) {
      const [bodyFile, out] = args;
      writeFileSync(out, stripDownloadGuide(readFileSync(bodyFile, "utf8")) + "\n");
    } else {
      console.error(
        "Usage: node tools/download-guide.mjs write <download URL> <notes file> <out file>\n" +
          "       node tools/download-guide.mjs strip <release body file> <out file>",
      );
      process.exit(1);
    }
  } catch (e) {
    console.error(`::error::${e.message}`);
    process.exit(1);
  }
}
