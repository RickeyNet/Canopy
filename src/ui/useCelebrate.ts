import { useCallback, useRef } from "react";
import { celebrationFor } from "../core/celebrate";
import { reducer, type Action } from "../core/data";
import { celebrate } from "./fireworks";
import { useApp } from "./state";

/** When this run of the app started: a focus round that ran out before it isn't celebrated. */
const STARTED = new Date().toISOString();

/** `dispatch` for something the user did (or a running timer reached): celebrates what it completed. */
export function useCelebrate(): (a: Action) => void {
  const { data, dispatch } = useApp();
  // The newest data, also for the timer's interval and for two actions in one handler.
  const latest = useRef(data);
  latest.current = data;
  return useCallback((a: Action) => {
    const before = latest.current;
    const after = reducer(before, a);
    latest.current = after;
    dispatch(a);
    if (!after.settings.celebrate) return;
    const kind = celebrationFor(before, a, after, STARTED);
    if (kind) celebrate(kind);
  }, [dispatch]);
}
