#!/usr/bin/env node
// Fails unless a release tag matches the version in all three places it is written.
// Usage: node tools/check-version.mjs v0.1.0   (a suffix such as v0.1.0-test is allowed)
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The files whose version differs from the tag's, as "file has x". Empty means the tag is good. */
export function versionMismatches(tag, versions) {
  const wanted = tag.match(/^v(\d+\.\d+\.\d+)(-[0-9A-Za-z.-]+)?$/);
  if (!wanted) return [`"${tag}" is not a tag of the form v1.2.3 or v1.2.3-suffix`];
  return Object.entries(versions)
    .filter(([, version]) => version !== wanted[1] && `v${version}` !== tag)
    .map(([file, version]) => `${file} has ${version}`);
}

export function projectVersions() {
  const read = (file) => readFileSync(join(root, file), "utf8");
  return {
    "package.json": JSON.parse(read("package.json")).version,
    "src-tauri/tauri.conf.json": JSON.parse(read("src-tauri/tauri.conf.json")).version,
    // The first line-leading `version =` is the one under [package].
    "src-tauri/Cargo.toml": read("src-tauri/Cargo.toml").match(/^version\s*=\s*"([^"]+)"/m)?.[1],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const tag = process.argv[2] ?? "";
  const wrong = versionMismatches(tag, projectVersions());
  if (wrong.length) {
    console.error(`Tag ${tag} does not match the project version:\n  ${wrong.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`Tag ${tag} matches the project version`);
}
