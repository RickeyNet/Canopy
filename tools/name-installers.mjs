#!/usr/bin/env node
// Renames Tauri's installers to <App>-<version>-<os>-<arch>-installer.<ext>, their updater
// signatures (<installer>.sig) with them, and the macOS updater archive (macos/<App>.app.tar.gz)
// to <App>-<version>-macos-<arch>-update.app.tar.gz.
// Usage: node tools/name-installers.mjs [bundle folder ...]   (default: every release bundle under src-tauri/target)
import { existsSync, readFileSync, readdirSync, renameSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// The bundle subfolders that hold installers. In macos/ only the updater archive is renamed.
const FOLDERS = ["nsis", "msi", "dmg", "appimage", "deb", "rpm"];
const ARCH = { x64: "x64", amd64: "x64", x86_64: "x64", arm64: "arm64", aarch64: "arm64", x86: "x86" };

const APP = "(?<app>.+?)";
const VERSION = "(?<version>\\d+\\.\\d+\\.\\d+(?:[-+][0-9A-Za-z.]+)?)";
// What Tauri calls each installer, then the name this script gives it.
const PATTERNS = [
  ["windows", `${APP}_${VERSION}_(?<arch>x64|arm64|x86)-setup\\.(?<ext>exe)`],
  ["windows", `${APP}_${VERSION}_(?<arch>x64|arm64|x86)_[a-z]{2}-[A-Z]{2}\\.(?<ext>msi)`],
  ["macos", `${APP}_${VERSION}_(?<arch>x64|aarch64)\\.(?<ext>dmg)`],
  ["linux", `${APP}_${VERSION}_(?<arch>amd64|aarch64)\\.(?<ext>AppImage)`],
  ["linux", `${APP}_${VERSION}_(?<arch>amd64|arm64)\\.(?<ext>deb)`],
  ["linux", `${APP}-${VERSION}-\\d+\\.(?<arch>x86_64|aarch64)\\.(?<ext>rpm)`],
  [null, `${APP}-${VERSION}-(?<os>windows|macos|linux)-(?<arch>x64|arm64|x86)-installer\\.(?<ext>exe|msi|dmg|AppImage|deb|rpm)`],
].map(([os, source]) => [os, new RegExp(`^${source}$`)]);

/**
 * What to do with one file in an installer folder: `rename` it (to itself if it already has
 * its name), leave a `leftover` from a build of another app name or version, or `unknown`.
 */
export function classify(file, app, version) {
  if (file.endsWith(".sig")) {
    const what = classify(file.slice(0, -4), app, version);
    return what.kind === "rename" ? { kind: "rename", to: `${what.to}.sig` } : what;
  }
  for (const [os, pattern] of PATTERNS) {
    const g = file.match(pattern)?.groups;
    if (!g) continue;
    if (g.app !== app || g.version !== version) return { kind: "leftover" };
    return { kind: "rename", to: `${app}-${version}-${os ?? g.os}-${ARCH[g.arch]}-installer.${g.ext}` };
  }
  return { kind: "unknown" };
}

/** Like `classify`, for the macOS updater archive (and its .sig), which Tauri names after the app only. */
export function classifyMacUpdate(file, app, version, arch) {
  const sig = file.endsWith(".sig") ? ".sig" : "";
  const name = sig ? file.slice(0, -4) : file;
  if (!name.endsWith(".app.tar.gz")) return { kind: "skip" };
  const renamed = `${app}-${version}-macos-${arch}-update.app.tar.gz`;
  // Anything else is an archive of another app name, version or architecture.
  return name === `${app}.app.tar.gz` || name === renamed ? { kind: "rename", to: renamed + sig } : { kind: "leftover" };
}

/** The architecture a bundle folder was built for: `target/<triple>/release/bundle`, else this machine's. */
export function bundleArch(bundle, hostArch = process.arch) {
  const triple = basename(dirname(dirname(bundle)));
  if (triple.startsWith("aarch64-")) return "arm64";
  if (triple.startsWith("x86_64-")) return "x64";
  return ARCH[hostArch] ?? hostArch;
}

// Scripts and icons the bundlers leave beside the installers.
const isHelper = (name) => name.endsWith(".sh") || name.endsWith(".icns");

/** Rename the installers in these bundle folders. Nothing is renamed if any file is unknown. */
export function nameInstallers(bundles, app, version, log = console.log, hostArch = process.arch) {
  const renames = [];
  const unknown = [];
  let found = 0;
  const dirs = bundles.flatMap((b) => [...FOLDERS, "macos"].map((f) => ({ dir: join(b, f), mac: f === "macos", arch: bundleArch(b, hostArch) })));
  for (const { dir, mac, arch } of dirs.filter((d) => existsSync(d.dir))) {
    const targets = new Set();
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || isHelper(entry.name)) continue;
      const path = join(dir, entry.name);
      const what = mac ? classifyMacUpdate(entry.name, app, version, arch) : classify(entry.name, app, version);
      if (what.kind === "skip") continue;
      if (what.kind === "unknown") unknown.push(path);
      else if (what.kind === "leftover") log(`left alone (another build): ${path}`);
      else {
        found++;
        if (what.to === entry.name) continue;
        if (targets.has(what.to)) throw new Error(`Two installers in ${dir} would both be named ${what.to}`);
        targets.add(what.to);
        renames.push({ dir, from: entry.name, to: what.to });
      }
    }
  }
  if (unknown.length) throw new Error(`Unknown file among the installers:\n  ${unknown.join("\n  ")}`);
  if (!found) throw new Error(`No ${app} ${version} installers found. Run: npm run tauri build`);
  for (const { dir, from, to } of renames) {
    log(`${from} -> ${to}`);
    renameSync(join(dir, from), join(dir, to)); // replaces the same name from an earlier run
  }
  if (!renames.length) log("installers already named");
  return renames;
}

/** `target/release/bundle`, and `target/<triple>/release/bundle` from a `--target` build. */
function bundleFolders() {
  const target = join(root, "src-tauri", "target");
  if (!existsSync(target)) return [];
  const triples = readdirSync(target).map((n) => join(target, n, "release", "bundle"));
  return [join(target, "release", "bundle"), ...triples].filter((d) => existsSync(d));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { productName, version } = JSON.parse(readFileSync(join(root, "src-tauri", "tauri.conf.json"), "utf8"));
  const given = process.argv.slice(2);
  try {
    nameInstallers(given.length ? given : bundleFolders(), productName, version);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
