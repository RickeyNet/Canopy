import { invoke } from "@tauri-apps/api/core";
import { isPermissionGranted, requestPermission } from "@tauri-apps/plugin-notification";
import type { Notice } from "../core/focus";

/**
 * Focus timer notifications. They are shown by a native clock (`schedule_notices` in src-tauri/src/lib.rs),
 * because the webview's timers are throttled while the window is minimised or behind other windows.
 * Each call replaces the whole plan: send [] on pause or stop.
 */
export function scheduleNotices(notices: Notice[]): Promise<void> {
  return invoke<void>("schedule_notices", {
    notices: notices.map((n) => ({ id: n.id, atMs: Date.parse(n.at), title: n.title, body: n.body })),
  });
}

/** Whether Windows lets Skilltree show notifications; asks once if it hasn't been decided. */
export async function ensureNotifyPermission(): Promise<boolean> {
  if (await isPermissionGranted()) return true;
  return (await requestPermission()) === "granted";
}

/** Whether notifications are allowed, without asking. */
export const notifyAllowed = (): Promise<boolean> => isPermissionGranted();
