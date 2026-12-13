/**
 * In-app updates as the shell holds them, so a check or download carries on while the user moves
 * around. Checking on opening only fills the state (the shell shows a banner); installing is
 * always a click.
 */
import { useEffect, useReducer, useRef } from "react";
import { UPDATE_IDLE, updateCheckDue, updateReducer, type UpdateState } from "../core/update";
import { checkForUpdate, installUpdate, restartApp } from "../platform/updater";
import { storage, useApp } from "./state";

export interface Updates {
  update: UpdateState;
  check: () => void;
  /** Downloads, installs and restarts into the found version. */
  install: () => void;
  /** For an installed version whose restart didn't happen. */
  restart: () => void;
}

export function useUpdates(): Updates {
  const { data, today, dispatch } = useApp();
  const [update, emit] = useReducer(updateReducer, UPDATE_IDLE);
  const busy = useRef(false);
  const latest = useRef(data);
  latest.current = data;

  async function once(work: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    try {
      await work();
    } finally {
      busy.current = false;
    }
  }
  const restart = () => void restartApp().catch(() => undefined);
  const check = () => void once(() => checkForUpdate(emit));
  const install = () => void once(async () => {
    let installed = false;
    // The installer may close the app without a warning, so save what autosave hasn't yet.
    await installUpdate((e) => { installed ||= e.type === "installed"; emit(e); }, () => storage.save(latest.current));
    if (installed) restart();
  });

  const started = useRef(false);
  useEffect(() => {
    if (started.current || !updateCheckDue(data.settings, today)) return;
    started.current = true;
    dispatch({ t: "setSettings", s: { lastUpdateCheck: today } });
    check();
  }, []);

  return { update, check, install, restart };
}
