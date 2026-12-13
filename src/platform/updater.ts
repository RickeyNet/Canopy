/**
 * In-app updates from GitHub Releases through Tauri's updater plugin. The endpoint
 * (releases/latest/download/latest.json) and the public key that checks each download's
 * signature are in src-tauri/tauri.conf.json; the release workflow uploads latest.json.
 * Callers feed the events to `updateReducer` (src/core/update.ts).
 */
import { getVersion } from "@tauri-apps/api/app";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type DownloadEvent, type Update } from "@tauri-apps/plugin-updater";
import { checkFailureMessage, type UpdateEvent } from "../core/update";

const CHECK_TIMEOUT_MS = 20_000;

/** Map the plugin's download callback onto the core's events. */
export function downloadEvent(e: DownloadEvent): UpdateEvent {
  switch (e.event) {
    case "Started":
      return { type: "started", total: e.data.contentLength };
    case "Progress":
      return { type: "progress", bytes: e.data.chunkLength };
    case "Finished":
      return { type: "finished" };
  }
}

/** The update found by the last check, kept until it is installed or another check replaces it. */
let pending: Update | null = null;

async function forget(): Promise<void> {
  const old = pending;
  pending = null;
  await old?.close().catch(() => undefined);
}

/**
 * Ask GitHub Releases for a newer version. Emits `checked`, or `failed` when GitHub can't be
 * reached (or no release is published yet). Signatures are checked on download.
 */
export async function checkForUpdate(emit: (e: UpdateEvent) => void): Promise<void> {
  emit({ type: "check" });
  try {
    await forget();
    const update = await check({ timeout: CHECK_TIMEOUT_MS });
    pending = update;
    emit({
      type: "checked",
      currentVersion: update?.currentVersion ?? (await getVersion()),
      version: update?.version ?? null,
      notes: update?.body,
      date: update?.date,
    });
  } catch (e) {
    emit({ type: "failed", message: checkFailureMessage(e) });
  }
}

/**
 * Download and install the update the last check found. `beforeInstall` runs between the two, to
 * save the user's data: if it fails, nothing is installed. On Windows the installer closes the
 * app and opens the new version itself; elsewhere `installed` follows and `restartApp` runs it.
 */
export async function installUpdate(emit: (e: UpdateEvent) => void, beforeInstall: () => Promise<void>): Promise<void> {
  const update = pending;
  if (!update) {
    emit({ type: "failed", message: "Check for updates again, then install." });
    return;
  }
  emit({ type: "download" });
  try {
    await update.download((e) => emit(downloadEvent(e)));
    await beforeInstall();
    await update.install();
    pending = null;
    emit({ type: "installed" });
  } catch {
    emit({ type: "failed", message: "The update couldn't be installed. Your data is safe; try again later." });
  }
}

/** Restart into the installed version. */
export const restartApp = (): Promise<void> => relaunch();
