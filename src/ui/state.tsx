import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { achievements } from "../core/achievements";
import { activePack, activeTrack, activeTracks, defaultData, reducer, type Action } from "../core/data";
import { today as todayFn } from "../core/dates";
import { activeDegree } from "../core/degree";
import { loadPack } from "../core/packs";
import { questDoneOn } from "../core/quests";
import { computeStreak } from "../core/streak";
import { isCertPack, type AppData, type CertPack, type CertTrack, type LogEntry, type Pack } from "../core/types";
import { levelFor, levelTitle, totalXp, xpByEntry } from "../core/xp";
import { AppStorage } from "../platform/storage";
import { tauriFs } from "../platform/tauriFs";

export const storage = new AppStorage(tauriFs);

export type LogPrefill = Partial<LogEntry> & { editing?: boolean };

/** A studied track with its pack. */
export interface Studied {
  track: CertTrack;
  pack: Pack;
}
/** The viewed track ("Viewing"): Blueprint, History, Sources and the coach show it. A cert or a course. */
export type Goal = Studied;

function goalOf(data: AppData): Goal | null {
  const track = activeTrack(data);
  const pack = activePack(data);
  return track && pack ? { track, pack } : null;
}

function useDerived(data: AppData, today: string) {
  return useMemo(() => {
    // XP, level and streak are the user's, across every track.
    const xp = totalXp(data);
    return {
      goal: goalOf(data),
      /** The degree being pursued and its program (Today's degree card, Learn > Degree), or undefined. */
      degree: activeDegree(data),
      /** Every active track, in Today's order. */
      active: activeTracks(data).map((track): Studied => ({ track, pack: loadPack(track.packId, data.customPacks) })),
      xpMap: xpByEntry(data),
      xp,
      level: { ...levelFor(xp), title: levelTitle(levelFor(xp).level) },
      streak: computeStreak(data, today, questDoneOn(data)),
      achievements: achievements(data, today),
    };
  }, [data, today]);
}

type Ctx = ReturnType<typeof useDerived> & {
  data: AppData;
  today: string;
  dispatch: (a: Action) => void;
  logOpen: LogPrefill | null;
  openLog: (prefill?: LogPrefill) => void;
  closeLog: () => void;
  saveError: string | null;
};

const AppCtx = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
}

/** For screens that only render with an active track (the shell shows setup otherwise). */
export function useGoal(): Ctx & Goal {
  const c = useApp();
  if (!c.goal) throw new Error("No active goal: set one first");
  return { ...c, ...c.goal };
}

/** For the exam-only parts (score charts): render them only when the viewed pack is a cert. */
export function useCertGoal(): Ctx & { track: CertTrack; pack: CertPack } {
  const c = useGoal();
  const { pack } = c;
  if (!isCertPack(pack)) throw new Error("The viewed track isn't a cert");
  return { ...c, pack };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, dispatch] = useReducer(reducer, undefined, defaultData);
  const [loaded, setLoaded] = useState(false);
  const [today, setToday] = useState(todayFn());
  const [logOpen, setLogOpen] = useState<LogPrefill | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const [loadError, setLoadError] = useState<string | null>(null);
  const latest = useRef(data);
  latest.current = data;

  // Load once: StrictMode runs this effect twice in dev, and a second load would replace the data after
  // today's quests were added to it.
  const loading = useRef(false);
  useEffect(() => {
    if (loading.current) return;
    loading.current = true;
    storage.load().then(
      (d) => {
        dispatch({ t: "replaceAll", data: d });
        setLoaded(true);
      },
      // Never mark loaded on failure: autosave would overwrite the real file with defaults.
      (e) => setLoadError(e instanceof Error ? e.message : String(e)),
    );
  }, []);

  // Flush the pending autosave before the window closes.
  useEffect(() => {
    if (!loaded) return;
    let un: (() => void) | undefined;
    getCurrentWindow()
      .onCloseRequested(async () => {
        window.clearTimeout(timer.current);
        await storage.save(latest.current).catch(() => {});
      })
      .then((f) => (un = f));
    return () => un?.();
  }, [loaded]);

  // Roll over to a new day while the app stays open.
  useEffect(() => {
    const id = window.setInterval(() => setToday(todayFn()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Today's quests, spread over the active tracks; re-checked when the active tracks change.
  // Exam dates too: setting one within two weeks re-plans the day around that cert (core/quests.ts `planDay`).
  const activeKey = data.profile.activeTrackIds.map((id) => `${id}@${data.tracks.find((t) => t.id === id)?.examDate ?? ""}`).join("|");
  useEffect(() => {
    if (loaded && activeKey) dispatch({ t: "ensureQuests", today });
  }, [loaded, today, activeKey]);

  // Debounced autosave.
  useEffect(() => {
    if (!loaded) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      storage.save(data).then(
        () => setSaveError(null),
        (e) => setSaveError(`Couldn't save your data: ${e instanceof Error ? e.message : String(e)}. Your changes are kept in memory; try Export in Settings > Data.`),
      );
    }, 500);
  }, [data, loaded]);

  const derived = useDerived(data, today);
  const openLog = useCallback((p: LogPrefill = {}) => setLogOpen(p), []);
  const closeLog = useCallback(() => setLogOpen(null), []);

  if (loadError) {
    return (
      <div className="loading" role="alert">
        <h1>Canopy couldn't open your data</h1>
        <p>{loadError}</p>
        <p>Your file hasn't been changed. Close any program that may be locking it (sync tools, antivirus), then restart Canopy.
          Data folder: %APPDATA%\com.skilltree.app</p>
      </div>
    );
  }
  if (!loaded) return <div className="loading">Loading your progress</div>;
  return (
    <AppCtx.Provider value={{ ...derived, data, today, dispatch, logOpen, openLog, closeLog, saveError }}>
      {children}
    </AppCtx.Provider>
  );
}
