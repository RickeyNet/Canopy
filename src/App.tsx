import { Component, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { AppProvider, useApp } from "./ui/state";
import { Today } from "./ui/screens/Today";
import { Blueprint } from "./ui/screens/Blueprint";
import { History } from "./ui/screens/History";
import { Sources } from "./ui/screens/Sources";
import { Settings } from "./ui/screens/Settings";
import { Profile } from "./ui/screens/Profile";
import { Setup } from "./ui/screens/Setup";
import { Focus } from "./ui/screens/Focus";
import { Work } from "./ui/screens/Work";
import { Personal } from "./ui/screens/Personal";
import { Procedures } from "./ui/screens/Procedures";
import { Skills } from "./ui/screens/Skills";
import { Start } from "./ui/screens/Start";
import { Degree } from "./ui/screens/Degree";
import { Help, type HelpSection } from "./ui/screens/Help";
import { useFocusRunner } from "./ui/focusRunner";
import { FocusMusicPlayer, useFocusStation } from "./ui/components/FocusMusicPlayer";
import { useWindowsPlayer } from "./ui/components/WindowsMediaControls";
import { useUpdates } from "./ui/useUpdates";
import { useWindowFrame, WindowFrame } from "./ui/components/WindowFrame";
import { AchievementUnlocked } from "./ui/components/AchievementUnlocked";
import { LogModal } from "./ui/components/LogModal";
import { Select } from "./ui/components/Select";
import { SubTabs } from "./ui/components/SubTabs";
import { Tip } from "./ui/components/Tip";
import { MatrixRain, usePrefersReducedMotion } from "./ui/components/MatrixRain";
import "./ui/theme.css";

/** The sidebar's tabs, in order. */
const SCREENS = { today: "Today", focus: "Focus", learn: "Learn", work: "Work", profile: "Profile", settings: "Settings" } as const;
type Tab = keyof typeof SCREENS;
/** The screens Learn and Work host as sub-tabs. */
const LEARN = { skills: "Skill tree", catalog: "Start something", degree: "Degree", blueprint: "Blueprint", sources: "Sources", history: "History" } as const;
const WORK = { tasks: "Tasks", procedures: "Procedures", personal: "Personal" } as const;
type LearnTab = keyof typeof LEARN;
type WorkTab = keyof typeof WORK;
/** A screen a link can open: a tab with no sub-tabs, or a sub-tab of Learn or Work. */
export type Screen = Exclude<Tab, "learn" | "work"> | LearnTab | WorkTab | "help";

// No goal yet: setup, Focus (work and free rounds), Work, the Skill tree, Start something, Profile, Settings (import/export)
// and Help are reachable.
const NO_GOAL: Screen[] = ["focus", "tasks", "procedures", "personal", "skills", "catalog", "profile", "settings", "help"];
/** A degree alone (no cert or course active) also opens Today and Learn > Degree. */
const DEGREE_ONLY: Screen[] = [...NO_GOAL, "today", "degree"];

function Shell() {
  const [screen, setScreen] = useState<Screen>("today");
  /** The sub-tab Learn and Work were last on. UI state only: a fresh start opens the first one. */
  const [learnTab, setLearnTab] = useState<LearnTab>("skills");
  const [workTab, setWorkTab] = useState<WorkTab>("tasks");
  /** Opens a screen: its tab, and its sub-tab if it is one. */
  const go = (s: Screen) => {
    if (s in LEARN) setLearnTab(s as LearnTab);
    if (s in WORK) setWorkTab(s as WorkTab);
    setScreen(s);
  };
  // Help is not a sidebar tab: the ? button and F1 open it.
  const tab = screen in LEARN ? "learn" : screen in WORK ? "work" : (screen as Tab | "help");
  const [helpSection, setHelpSection] = useState<HelpSection>("updates");
  /** The task "Start focus" was pressed on: the Focus screen opens with it chosen. */
  const [focusTask, setFocusTask] = useState<string>();
  const startFocus = (taskId: string) => { setFocusTask(taskId); setScreen("focus"); };
  /** The topic or chapter a track card's "Start focus" was pressed on. */
  const [focusStudy, setFocusStudy] = useState<{ trackId: string; subtopicId: string }>();
  const startStudy = (trackId: string, subtopicId: string) => { setFocusStudy({ trackId, subtopicId }); setScreen("focus"); };
  const { openLog, logOpen, level, streak, saveError, goal, degree, active, data, dispatch } = useApp();
  /** Something is being pursued: a cert or course track, or a degree. */
  const pursuing = !!goal || !!degree;
  const reachable = goal ? undefined : degree ? DEGREE_ONLY : NO_GOAL;
  const nav = (Object.keys(SCREENS) as Tab[]).filter((t) => pursuing || t !== "today");
  const showSetup = !!reachable && !reachable.includes(screen);
  // Without a goal only the Skill tree, Start something (and a pursued degree) have anything to show; Degree only with a degree.
  const learnTabs = (Object.entries(LEARN) as [LearnTab, string][])
    .filter(([id]) => (id === "degree" ? !!degree : !reachable || reachable.includes(id)));
  const openTab = (t: Tab) => {
    setFocusTask(undefined);
    setFocusStudy(undefined);
    go(t === "learn" ? (learnTabs.some(([id]) => id === learnTab) ? learnTab : "skills") : t === "work" ? workTab : t);
  };
  useFocusRunner();
  const station = useFocusStation();
  const remote = useWindowsPlayer();
  const updates = useUpdates();
  useWindowFrame(data.settings.windowFrame);
  // A layout effect, so the tokens are in place before the screen paints and before MatrixRain reads them.
  const { theme } = data.settings;
  useLayoutEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  // Decorative motion (matrix rain, blinking nav cursor): Settings toggle, and never under reduced motion.
  const reduceMotion = usePrefersReducedMotion();
  const anim = data.settings.backgroundAnimation && !reduceMotion;

  // F1 works even while typing; a dialog keeps the keyboard until it is closed.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "F1") return;
      e.preventDefault();
      if (!document.querySelector("[role=dialog], [role=alertdialog]")) setScreen("help");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, [role=combobox], [contenteditable]") || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector("[role=dialog], [role=alertdialog]")) return;
      if (e.key.toLowerCase() === "l" && !logOpen && goal) {
        e.preventDefault();
        openLog();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openLog, logOpen, goal]);

  return (
    <div className={`shell${anim ? " anim" : ""}`}>
      <nav className="sidebar" aria-label="Main">
        <div className="brand">Canopy</div>
        <div className="side-stats">
          <span>Lv {level.level} · {level.title}</span>
          <span>{streak.current} day streak</span>
        </div>
        {!pursuing && (
          <button className={`nav ${showSetup ? "active" : ""}`} aria-current={showSetup ? "page" : undefined} onClick={() => setScreen("today")}>
            Get started
          </button>
        )}
        {nav.map((t) => (
          <button key={t} className={`nav ${tab === t ? "active" : ""}`} aria-current={tab === t ? "page" : undefined} onClick={() => openTab(t)}>
            {SCREENS[t]}
          </button>
        ))}
        {anim && <MatrixRain theme={theme} />}
        <div className="side-foot">
          <div className="row foot-row">
            <button className="btn small grow" onClick={() => dispatch({ t: "setSettings", s: { showTips: !data.settings.showTips } })}>
              {data.settings.showTips ? "Hide tips" : "Show tips"}
            </button>
            <button className={`btn small help-btn${screen === "help" ? " on" : ""}`} aria-label="Help" title="Help (F1)"
              aria-keyshortcuts="F1" aria-current={screen === "help" ? "page" : undefined} onClick={() => setScreen("help")}>?</button>
          </div>
          {goal && (
            <button className="btn primary" onClick={() => openLog()}>
              Log session <kbd>L</kbd>
            </button>
          )}
        </div>
      </nav>
      <main className="main">
        <FocusMusicPlayer station={station} />
        {saveError && <div className="banner error" role="alert">{saveError}</div>}
        {updates.update.kind === "available" && screen !== "help" && (
          <div className="banner" role="status">
            Version {updates.update.version} is available.{" "}
            <button className="link" onClick={() => { setHelpSection("updates"); setScreen("help"); }}>See what's new</button>
          </div>
        )}
        {showSetup && <Setup />}
        {pursuing && screen === "today" && <Today go={go} startFocus={startFocus} startStudy={startStudy} />}
        {screen === "focus" && <Focus taskId={focusTask} study={focusStudy} station={station} remote={remote} />}
        {tab === "learn" && !showSetup && (
          <>
            <div className="subnav">
              <Tip id={goal ? "learn" : degree ? "learnDegree" : "learnStart"} />
              {goal && (
                <Select label="Viewing" className="goal-switch" fit
                  value={goal.track.id}
                  onChange={(v) => {
                    if (v === "__more") return go("profile");
                    dispatch({ t: "viewTrack", trackId: v });
                  }}
                  options={[...active.map(({ track, pack }) => ({ value: track.id, label: pack.name })), { value: "__more", label: "Manage tracks…" }]} />
              )}
              <SubTabs label="Learn" tabs={learnTabs} current={screen as LearnTab} onSelect={go} />
            </div>
            <div id="subtab-panel" role="tabpanel" aria-labelledby={`tab-${screen}`}>
              {screen === "skills" && <Skills go={go} />}
              {screen === "catalog" && <Start go={go} />}
              {degree && screen === "degree" && <Degree key={degree.track.id} go={go} />}
              {goal && screen === "blueprint" && <Blueprint key={goal.track.id} />}
              {goal && screen === "sources" && <Sources key={goal.track.id} />}
              {goal && screen === "history" && <History key={goal.track.id} />}
            </div>
          </>
        )}
        {tab === "work" && (
          <>
            <div className="subnav">
              <Tip id="work" />
              <SubTabs label="Work" tabs={Object.entries(WORK) as [WorkTab, string][]} current={screen as WorkTab} onSelect={go} />
            </div>
            <div id="subtab-panel" role="tabpanel" aria-labelledby={`tab-${screen}`}>
              {screen === "tasks" && <Work startFocus={startFocus} />}
              {screen === "personal" && <Personal />}
              {screen === "procedures" && <Procedures />}
            </div>
          </>
        )}
        {screen === "profile" && <Profile go={go} />}
        {screen === "settings" && <Settings go={go} updates={updates} />}
        {screen === "help" && <Help section={helpSection} onSection={setHelpSection} updates={updates} />}
      </main>
      {logOpen && goal && <LogModal />}
      <AchievementUnlocked />
    </div>
  );
}

/** Last-resort guard: a render error shows a message instead of a blank window. Autosave already ran. */
class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="loading" role="alert">
        <h1>Something went wrong on this screen</h1>
        <p className="mono">{this.state.error.message}</p>
        <p>Your saved data is safe. Restart Canopy; if it happens again, Settings → Export data and report the message above.</p>
        <button className="btn" onClick={() => this.setState({ error: null })}>Try again</button>
      </div>
    );
  }
}

export default function App() {
  return (
    <WindowFrame>
      <Boundary>
        <AppProvider>
          <Shell />
        </AppProvider>
      </Boundary>
    </WindowFrame>
  );
}
