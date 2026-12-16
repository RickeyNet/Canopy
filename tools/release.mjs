#!/usr/bin/env node
// Prepares a release for .github/workflows/release.yml: picks the version, writes it to every file
// tools/check-version.mjs reads (and the lock files), and moves the changelog's Unreleased section
// under it. It does no git or GitHub work.
// Usage: node tools/release.mjs <version or ""> <file with the published release tags> <notes out file>
// Prints the version. Nothing is written unless every step succeeds.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;
const TAG = /^v(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?$/;

/** Is the plain version newer than the tag's? A release is newer than its own pre-releases. */
function isNewer(version, tag) {
  const a = version.match(VERSION);
  const b = tag.match(TAG);
  for (let i = 1; i <= 3; i++) {
    const difference = Number(a[i]) - Number(b[i]);
    if (difference) return difference > 0;
  }
  return Boolean(b[4]);
}

/**
 * The version to release: the one asked for; with none, the current one if it is newer than every
 * published release, else the current one with its patch raised. It must be newer than every
 * published release; tags that are not versions are ignored.
 */
export function chooseVersion(input, current, publishedTags) {
  let version = input.trim().replace(/^v/, "");
  if (!version) {
    const m = current.match(VERSION);
    if (!m) throw new Error(`The current version "${current}" is not like 1.2.3, so enter a version`);
    const published = publishedTags.some((tag) => TAG.test(tag) && !isNewer(current, tag));
    version = published ? `${m[1]}.${m[2]}.${Number(m[3]) + 1}` : current;
  }
  if (!VERSION.test(version)) throw new Error(`"${version}" is not a version like 1.2.3`);
  const blocking = publishedTags.find((tag) => TAG.test(tag) && !isNewer(version, tag));
  if (blocking) throw new Error(`Version ${version} is not newer than the published release ${blocking}`);
  return version;
}

/**
 * Moves what is under "## Unreleased" to "## <version> - <date>". A version that already has a
 * section (an earlier run that was never published) keeps its notes and gains the new ones.
 */
export function releaseChangelog(text, version, date) {
  const [head, ...sections] = text.replace(/\r\n/g, "\n").split(/^(?=## )/m);
  const body = (section) => section.slice(section.indexOf("\n") + 1).trim();
  const title = (section) => section.split("\n", 1)[0].slice(3).trim();

  const unreleased = sections.findIndex((s) => title(s) === "Unreleased");
  if (unreleased < 0) throw new Error('CHANGELOG.md has no "## Unreleased" section');
  const added = body(sections[unreleased]);
  const earlier = sections.findIndex((s) => title(s) === version || title(s).startsWith(`${version} - `));
  const notes = [added, earlier < 0 ? "" : body(sections[earlier])].filter(Boolean).join("\n");
  if (!notes) {
    throw new Error(
      "CHANGELOG.md has nothing under Unreleased. Add what changed, or enter the version of an unpublished run to retry it",
    );
  }

  // A second dispatch builds the reviewed commit, even if the release PR merged on a later day.
  if (!added && earlier >= 0) return { changelog: text, notes };

  const released = `## ${version} - ${date}\n\n${notes}\n`;
  const rest = sections.filter((_, i) => i !== unreleased && i !== earlier);
  const all = [`## Unreleased\n`, released, ...rest.map((s) => `${s.trimEnd()}\n`)];
  return { changelog: head + all.join("\n"), notes };
}

/** Each file that holds the version, with the patterns whose first group ends where it starts. */
function versionPlaces(crate) {
  const json = /^( {2}"version"\s*:\s*")[^"]*/m;
  return {
    "package.json": [json],
    "package-lock.json": [json, /(""\s*:\s*\{\s*"name"\s*:\s*"[^"]*",\s*"version"\s*:\s*")[^"]*/],
    "src-tauri/tauri.conf.json": [json],
    // The first line-leading `version =` is the one under [package].
    "src-tauri/Cargo.toml": [/^(version\s*=\s*")[^"]*/m],
    "src-tauri/Cargo.lock": [new RegExp(`(\\nname = "${crate}"\\r?\\nversion = ")[^"]*`)],
  };
}

/** The texts of those files (by path) with the version set. Everything else is left as it was. */
export function setVersion(files, version) {
  const crate = files["src-tauri/Cargo.toml"].match(/^name\s*=\s*"([^"]+)"/m)?.[1];
  return Object.fromEntries(
    Object.entries(versionPlaces(crate)).map(([file, patterns]) => [
      file,
      patterns.reduce((text, pattern) => {
        if (!pattern.test(text)) throw new Error(`Found no version to change in ${file}`);
        return text.replace(pattern, (_, before) => before + version);
      }, files[file]),
    ]),
  );
}

/** Writes the release into the project at `dir` and returns its version and notes. */
export function prepareRelease({ dir = root, input, publishedTags, date }) {
  const read = (file) => readFileSync(join(dir, file), "utf8");
  const current = JSON.parse(read("package.json")).version;
  const version = chooseVersion(input, current, publishedTags);
  const { changelog, notes } = releaseChangelog(read("CHANGELOG.md"), version, date);
  const files = Object.fromEntries(Object.keys(versionPlaces("")).map((file) => [file, read(file)]));
  const written = { ...setVersion(files, version), "CHANGELOG.md": changelog };
  for (const [file, text] of Object.entries(written)) writeFileSync(join(dir, file), text);
  return { version, notes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [input, tagsFile, notesFile] = process.argv.slice(2);
  if (input === undefined || !tagsFile || !notesFile) {
    console.error('Usage: node tools/release.mjs <version or ""> <published tags file> <notes out file>');
    process.exit(1);
  }
  try {
    const { version, notes } = prepareRelease({
      input,
      publishedTags: readFileSync(tagsFile, "utf8").split(/\s+/).filter(Boolean),
      date: new Date().toISOString().slice(0, 10),
    });
    writeFileSync(notesFile, notes + "\n");
    console.log(version);
  } catch (e) {
    console.error(`::error::${e.message}`);
    process.exit(1);
  }
}
