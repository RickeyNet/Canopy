#!/usr/bin/env node
// Writes latest.json, the file the in-app updater reads from the newest published release, from the
// updater signatures (.sig) of the renamed installers (tools/name-installers.mjs).
// Usage: node tools/updater-json.mjs <folder with the .sig files> <download URL of the release> <out file> [notes file]
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const OS = { windows: "windows", macos: "darwin", linux: "linux" };
const ARCH = { x64: "x86_64", arm64: "aarch64", x86: "i686" };
const BUNDLE = { "installer.exe": "nsis", "installer.msi": "msi", "update.app.tar.gz": "app", "installer.AppImage": "appimage", "installer.deb": "deb", "installer.rpm": "rpm" };
// Which bundle answers for "<os>-<arch>" when the app doesn't say how it was installed.
const PREFERRED = ["nsis", "msi", "app", "appimage", "deb", "rpm"];

/** Escapes every character that has a meaning in a regular expression. */
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The updater manifest. `signatures` maps each .sig file name to its contents; files of another
 * app or version are ignored. Platform keys are "<os>-<arch>-<bundle>", plus "<os>-<arch>" for
 * the preferred bundle of each, as Tauri's updater looks them up.
 */
export function updaterManifest({ app, version, signatures, baseUrl, notes = "", pubDate }) {
  const pattern = new RegExp(
    `^${escapeRegExp(app)}-${escapeRegExp(version)}-(windows|macos|linux)-(x64|arm64|x86)-(${Object.keys(BUNDLE).map(escapeRegExp).join("|")})\\.sig$`,
  );
  const found = [];
  for (const [file, signature] of Object.entries(signatures)) {
    const m = file.match(pattern);
    if (!m) continue;
    found.push({ target: `${OS[m[1]]}-${ARCH[m[2]]}`, bundle: BUNDLE[m[3]], url: `${baseUrl.replace(/\/+$/, "")}/${file.slice(0, -4)}`, signature: signature.trim() });
  }
  if (!found.length) throw new Error(`No updater signatures for ${app} ${version}`);
  const rank = (b) => PREFERRED.indexOf(b);
  found.sort((a, b) => a.target.localeCompare(b.target) || rank(a.bundle) - rank(b.bundle));
  const platforms = {};
  for (const f of found) {
    platforms[`${f.target}-${f.bundle}`] = { signature: f.signature, url: f.url };
    platforms[f.target] ??= { signature: f.signature, url: f.url };
  }
  return { version, notes, pub_date: pubDate, platforms };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [folder, baseUrl, out, notesFile] = process.argv.slice(2);
  if (!folder || !baseUrl || !out) {
    console.error("Usage: node tools/updater-json.mjs <sig folder> <download URL> <out file> [notes file]");
    process.exit(1);
  }
  const { productName, version } = JSON.parse(readFileSync(join(root, "src-tauri", "tauri.conf.json"), "utf8"));
  const signatures = Object.fromEntries(
    readdirSync(folder).filter((f) => f.endsWith(".sig")).map((f) => [f, readFileSync(join(folder, f), "utf8")]),
  );
  try {
    const manifest = updaterManifest({
      app: productName,
      version,
      signatures,
      baseUrl,
      notes: notesFile ? readFileSync(notesFile, "utf8").trim() : "",
      pubDate: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    });
    writeFileSync(out, JSON.stringify(manifest, null, 2) + "\n");
    console.log(`${out}: ${Object.keys(manifest.platforms).join(", ")}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
