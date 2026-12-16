# Developing Canopy

Canopy is a Tauri 2 app: React 19, TypeScript and Vite for the interface, with a small Rust shell in `src-tauri/`.
The rules (XP, streaks, quests, readiness) are plain TypeScript in `src/core/`. `agent-index/README.md` maps the code.

## Run it

You need Node.js, Rust and [Tauri's prerequisites](https://tauri.app/start/prerequisites/) for your system.

```sh
npm ci
npm run tauri dev
```

This opens the same data as an installed copy. To try things on an empty profile, give it another identifier in a JSON
file, such as `{"identifier":"com.canopy.demo"}`, and run `npm run tauri dev -- --config <file>`. The README's
screenshots (`docs/images/`) were taken that way, with made-up data.

Before sending a change, run `npm test`, `npx tsc --noEmit` and `npm run index`.

## Building and releasing

Build installers for the system you are on, then give them their release names:

```sh
npm ci
npm run tauri build
npm run name-installers
```

Names are `<App>-<version>-<os>-<arch>-installer.<ext>`, from `productName` and `version` in
`src-tauri/tauri.conf.json`, for example `Canopy-0.1.0-windows-x64-installer.exe` (also `.msi`),
`Canopy-0.1.0-macos-arm64-installer.dmg`, `Canopy-0.1.0-macos-x64-installer.dmg` and
`Canopy-0.1.0-linux-x64-installer.AppImage` (also `.deb` and `.rpm`). The files are renamed in place under
`src-tauri/target/`. Installers of another version or app name are left alone; any other unknown file there stops
the script.

### Releasing on GitHub

`.github/workflows/ci.yml` tests pull requests and pushes to `main`; it never releases. Release runs only by hand
from the default branch (`main`). It never pushes commits directly to `main` or merges its own PR.

**One-time setup:** in **Settings > Actions > General > Workflow permissions**, enable **Allow GitHub Actions to
create and approve pull requests**. The workflow uses `GITHUB_TOKEN` to create PRs, not approve them. Leave the
required reviews and CodeQL rules enabled. Allow the workflow to push `release/*` branches and version tags.

1. Write the release notes under **Unreleased** in `CHANGELOG.md`. Choose **Actions > Release > Run workflow** on
   `main`. Enter a **version** like `0.2.0`, newer than the published releases. Blank uses the version in the files
   if unpublished, or raises its patch (0.1.0 becomes 0.1.1).
2. If any version file or the changelog needs updating, the workflow opens a PR from `release/vX.Y.Z` and stops.
   The run summary links to the PR (or the existing open PR for that version). No tag, build or draft is made.
   Select **Approve workflows to run** on the PR if GitHub prompts, wait for CI and CodeQL, then review and merge.
3. Start a **new** Release run on `main` with the same version, not a re-run of the old commit. With no file
   changes needed, the workflow tags the reviewed commit and builds the Windows, macOS and Linux installers.
   Only this run's **publish** choice matters: unticked leaves a draft; ticked publishes after all builds and the
   updater succeed. If the version and notes were already prepared by a merged PR, only this run is needed.

Secrets (repository **Settings > Secrets and variables > Actions**): `TAURI_SIGNING_PRIVATE_KEY` is required, and
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD` too if the key has a password (see below). The code-signing secrets listed in
`release.yml` are optional.

The release page opens with a **Download** table (`tools/download-guide.mjs`) linking the one installer each kind of
computer needs, then the changelog section under "What's new".

**Drafts are invisible to the updater:** installed copies see a release only once it is published.

If PR creation fails after pushing the branch, fix the permissions and try again. The workflow reuses an identical
branch but won't overwrite different work. For a transient build failure use **Re-run failed jobs**. After merging
a fix, start a new run with the same unpublished version. If there are new notes, merge the new release PR first.
When rebuilding a draft, the workflow replaces it and moves its tag. It won't replace a published release.

### In-app updates

Installed copies update themselves from this repository's Releases: the app reads
`https://github.com/RickeyNet/Canopy/releases/latest/download/latest.json`, which `release.yml` attaches to each
release together with a signature (`.sig`) for every installer and a `<App>-<version>-macos-<arch>-update.app.tar.gz` for macOS.

- **A draft is invisible to the app.** `releases/latest` only points at published releases, so an update reaches
  users once the release is published, never while it is a draft. Pre-releases are skipped too.
- The release notes shown in the app are the version's changelog section, as it was when the workflow ran.
- Updates are signed. The public key is `plugins.updater.pubkey` in `src-tauri/tauri.conf.json`; the private key
  lives outside the repository (made with `npx tauri signer generate -w ~/.tauri/skilltree.key`). Put the contents
  of the private key file in the repository secret `TAURI_SIGNING_PRIVATE_KEY` (and its password, if it has one, in
  `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`); the Release workflow stops without the key.
- **Back the private key up.** If it is lost, installed copies can never update again: a new key means everyone
  reinstalls by hand.
- A local `npm run tauri build` makes no update files and needs no key. CI adds them with
  `--config src-tauri/tauri.updater.conf.json`.

### Help, changelog and wiki

The app's Help screen (F1) shows the pages in `docs/wiki/` (bundled at build time) and, when GitHub can't be reached
or nothing is published, `CHANGELOG.md`. Add user-facing changes to the changelog.

The GitHub wiki is a separate repository. Turn the wiki on in the repository settings and save one page there once,
then copy the files over:

```sh
git clone https://github.com/RickeyNet/Canopy.wiki.git ../canopy.wiki
cp docs/wiki/*.md ../canopy.wiki/
cd ../canopy.wiki && git add -A && git commit -m "Update the wiki" && git push
```

### Unsigned builds

The Windows and macOS installers are not code signed yet (the signing steps in `release.yml` stay off until their
certificate secrets exist), so the first launch is blocked:

- **Windows:** SmartScreen shows "Windows protected your PC". Choose **More info**, then **Run anyway**.
- **macOS:** it says Canopy is damaged, or that Apple could not verify it. Drag the app to Applications, then run
  `xattr -cr /Applications/Canopy.app` in Terminal and open it again.
- **Linux:** no warning. Make the AppImage executable (`chmod +x`) before running it.

On Linux, saved API keys last only until the computer restarts (they are kept in the kernel keyring).

## Recommended IDE setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)
