import { useState } from "react";
import type { Screen } from "../../App";
import { aiChoice, CoachError, complete } from "../../platform/ai";
import { AI_MODELS } from "../../platform/claude";
import { OPENAI_COMPATIBLE } from "../../platform/openaiCompatible";
import { pickExportPath, pickImportPath } from "../../platform/tauriFs";
import { FOCUS_LIMITS, MAX_TEMPLATE } from "../../core/data";
import { EXERCISES, THEMES, WINDOW_FRAMES, isCertPack, type AiProvider, type AppData, type FocusSettings, type QuizTemplateKind } from "../../core/types";
import { ApiKeyField } from "../components/ApiKeyField";
import { CertPacksCard } from "../components/CertPacksCard";
import { storage, useApp } from "../state";
import { Tip } from "../components/Tip";
import { DatePicker } from "../components/DatePicker";
import { Select } from "../components/Select";
import { SubTabs } from "../components/SubTabs";
import type { Updates } from "../useUpdates";
import { UpdatesSection } from "./Help";

const TABS = { study: "Study", ai: "AI coach", focus: "Focus timer", appearance: "Appearance", data: "Data", updates: "Updates" } as const;
type SettingsTab = keyof typeof TABS;
import { QUIZ_TEMPLATES } from "../../core/aiContext";

const FOCUS_FIELDS: [keyof FocusSettings, string][] = [
  ["focusMin", "Focus minutes"], ["shortBreakMin", "Short break minutes"], ["longBreakMin", "Long break minutes"],
  ["roundsPerLong", "Rounds before a long break"],
];

const PROVIDERS: [AiProvider, string, string][] = [
  ["anthropic", "Anthropic (API key)",
    "Uses your own Anthropic API key, billed to your account. The key is kept in the OS keychain, never in your data file or exports."],
  ["claude-code", "Claude subscription (Claude Code)",
    "Uses your Claude Code plan limits, is slower to start, and is for personal use on this machine. Claude Code must be installed and signed in."],
  ["openai", "OpenAI (API key)",
    "Uses your own OpenAI API key, billed to your account. The key is kept in the OS keychain, never in your data file or exports."],
  ["xai", "xAI Grok (API key)",
    "Uses your own xAI API key, billed to your account. The key is kept in the OS keychain, never in your data file or exports."],
];

/** Settings, one tab at a time: study, AI coach, focus timer, appearance, data and updates. */
export function Settings({ go, updates }: { go: (s: Screen) => void; updates: Updates }) {
  const [tab, setTab] = useState<SettingsTab>("study");
  const { data, goal, dispatch, today } = useApp();
  const track = goal?.track;
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [ioMsg, setIoMsg] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<AppData | null>(null);

  async function testConnection() {
    setTesting(true);
    setTestMsg("Testing connection…");
    try {
      await complete("Reply with OK.", "OK?", aiChoice(data.settings));
      setTestMsg("Connection works.");
    } catch (e) {
      setTestMsg(`Connection failed: ${e instanceof CoachError ? e.message : String(e)}.`);
    } finally {
      setTesting(false);
    }
  }

  const provider = data.settings.aiProvider;
  const note = PROVIDERS.find(([id]) => id === provider)?.[2];
  const compatible = provider === "openai" || provider === "xai" ? OPENAI_COMPATIBLE[provider] : null;
  const models = compatible?.models ?? AI_MODELS;
  const model = data.settings.aiModels[provider];
  // A typed id that isn't in the list (OpenAI and Grok only).
  const customModel = compatible && model && !models.some((m) => m.id === model) ? model : "";
  const chooseModel = (value: string) => { setTestMsg(null); dispatch({ t: "setAiModel", provider, model: value }); };

  return (
    <>
      <div className="subnav">
        <Tip id="settings" />
        <SubTabs label="Settings" tabs={Object.entries(TABS) as [SettingsTab, string][]} current={tab} onSelect={setTab} />
      </div>
      <div id="subtab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
      {tab === "updates" ? <UpdatesSection {...updates} /> : (
    <div className="page">
      <header className="page-head">
        <h1>{TABS[tab]}</h1>
      </header>

      {tab === "study" && !(track && goal && isCertPack(goal.pack)) && (
        <p className="muted">Exam settings show here while the cert you're viewing has an exam.</p>
      )}
      {tab === "study" && track && goal && isCertPack(goal.pack) && <section className="card">
        <h2>Exam: {goal.pack.name}</h2>
        <div className="form-row">
          <label>
            <span className="label">Exam date</span>
            <DatePicker clearable min={today} value={track.examDate ?? ""} onChange={(day) => dispatch({ t: "setTrack", track: { ...track, examDate: day || undefined } })} />
          </label>
          <Select label="Target confidence per topic" value={String(track.targetConfidence)}
            onChange={(v) => dispatch({ t: "setTrack", track: { ...track, targetConfidence: Number(v) } })}
            options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n} / 5` }))} />
        </div>
        <button className="link" onClick={() => go("sources")}>Manage study sources (Boson, CBT Nuggets…)</button>
      </section>}

      {tab === "ai" && <section className="card">
        <h2>AI coach</h2>
        <div className="form-row">
          <Select label="AI provider" value={provider} disabled={testing}
            onChange={(v) => { setTestMsg(null); dispatch({ t: "setSettings", s: { aiProvider: v as AiProvider } }); }}
            options={PROVIDERS.map(([id, label]) => ({ value: id, label }))} />
        </div>
        <p className="muted small">Optional. {note}</p>
        {provider !== "claude-code" && <ApiKeyField key={provider} provider={provider} onChange={() => setTestMsg(null)} />}
        <div className="form-row">
          <Select label="Model" value={model || models[0].id} onChange={chooseModel}
            options={[
              ...(provider === "claude-code" ? [{ value: "", label: "Claude Code's default" }] : []),
              ...models.map((m) => ({ value: m.id, label: m.label })),
              ...(customModel ? [{ value: customModel, label: `${customModel} (other)` }] : []),
            ]} />
          {compatible && <label>
            <span className="label">Other model id</span>
            {/* Saved on blur. Emptying a custom id goes back to the default; leaving it empty changes nothing. */}
            <input key={`${provider}-${customModel}`} defaultValue={customModel} spellCheck={false}
              onBlur={(e) => e.target.value.trim() !== customModel && chooseModel(e.target.value)} />
          </label>}
          <label className="check-label">
            <input type="checkbox" checked={data.settings.aiIncludeNotes} onChange={(e) => dispatch({ t: "setSettings", s: { aiIncludeNotes: e.target.checked } })} />
            Send my session notes to the coach
          </label>
          <button className="btn" disabled={testing} onClick={testConnection}>Test connection</button>
        </div>
        {testMsg && <div className="banner" role="status">{testMsg}</div>}
        <h3>Practice-test prompts</h3>
        <p className="muted small">
          What the AI is asked when it writes a practice test. Placeholders: <code>{"{count}"}</code> questions,{" "}
          <code>{"{subject}"}</code> the exam or course, <code>{"{topics}"}</code> the topics with their question counts,{" "}
          <code>{"{avoid}"}</code> recently asked questions. The reply format is always added by the app.
        </p>
        <TemplateField kind="cert" label="Prompt for cert topics" />
        <TemplateField kind="course" label="Prompt for course chapters" />
      </section>}

      {tab === "focus" && <section className="card">
        <h2>Focus timer</h2>
        <div className="form-row">
          {FOCUS_FIELDS.map(([k, label]) => (
            <label key={k}>
              <span className="label">{label} ({FOCUS_LIMITS[k][0]}–{FOCUS_LIMITS[k][1]})</span>
              {/* Saved on blur: the value is clamped to its range, and the key resets the field to the saved number. */}
              <input type="number" min={FOCUS_LIMITS[k][0]} max={FOCUS_LIMITS[k][1]} key={`${k}-${data.settings.focus[k]}`}
                defaultValue={data.settings.focus[k]}
                onBlur={(e) => e.target.value !== "" && dispatch({ t: "setFocus", focus: { [k]: Number(e.target.value) } })} />
            </label>
          ))}
        </div>
        <h3>Break exercises</h3>
        <p className="muted small">Breaks take turns through the ones that are on. A glass of water joins every long break, and any break after an hour of focus without one.</p>
        <div className="form-row">
          {EXERCISES.map((x) => (
            <fieldset key={x} className="setup-group">
              <legend>{x[0].toUpperCase() + x.slice(1)}</legend>
              <label className="check-label">
                <input type="checkbox" checked={data.settings.exercises[x].enabled}
                  onChange={(e) => dispatch({ t: "setExercise", exercise: x, enabled: e.target.checked })} />
                Ask for {x}
              </label>
              <label>
                <span className="label">Reps</span>
                <input type="number" min={1} max={999} key={`${x}-${data.settings.exercises[x].reps}`}
                  defaultValue={data.settings.exercises[x].reps}
                  onBlur={(e) => e.target.value !== "" && dispatch({ t: "setExercise", exercise: x, reps: Number(e.target.value) })} />
              </label>
            </fieldset>
          ))}
        </div>
      </section>}

      {tab === "appearance" && <section className="card">
        <h2>Appearance</h2>
        <fieldset className="setup-group theme-picker">
          <legend>Theme</legend>
          <div className="row">
            {THEMES.map((t) => (
              <label key={t} className="check-label">
                <input type="radio" name="theme" value={t} checked={data.settings.theme === t}
                  onChange={() => dispatch({ t: "setSettings", s: { theme: t } })} />
                <span className="swatch" data-theme={t} aria-hidden="true"><span /><span /><span /></span>
                {t[0].toUpperCase() + t.slice(1)}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="setup-group theme-picker">
          <legend>Window frame</legend>
          <div className="row">
            {WINDOW_FRAMES.map((f) => (
              <label key={f} className="check-label">
                <input type="radio" name="window-frame" value={f} checked={data.settings.windowFrame === f}
                  onChange={() => dispatch({ t: "setSettings", s: { windowFrame: f } })} />
                {f === "retro" ? "Retro" : "Windows standard"}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="check-label">
          <input type="checkbox" checked={data.settings.backgroundAnimation} onChange={(e) => dispatch({ t: "setSettings", s: { backgroundAnimation: e.target.checked } })} />
          Background animation
        </label>
        <p className="muted small">Falling-glyph rain in the sidebar and a blinking cursor on the current page. Always off when Windows asks apps to reduce motion.</p>
        <label className="check-label">
          <input type="checkbox" checked={data.settings.celebrate} onChange={(e) => dispatch({ t: "setSettings", s: { celebrate: e.target.checked } })} />
          Celebrate completions
        </label>
        <p className="muted small">Full-window fireworks when you check something off: a logged session, a focus round, a task or to-do, a break exercise, a lesson or chapter, a daily quest, a procedure step, an earned cert or an unlocked achievement. When Windows asks apps to reduce motion, a brief glow instead.</p>
      </section>}

      {tab === "study" && <CertPacksCard />}

      {tab === "data" && <section className="card">
        <h2>Your data</h2>
        <p className="muted small">Saved automatically, with a daily backup kept for 7 days. Export a copy to move to another computer.</p>
        <div className="row">
          <button className="btn" onClick={async () => {
            const p = await pickExportPath();
            if (!p) return;
            try { await storage.exportTo(p, data); setIoMsg(`Exported to ${p}`); }
            catch (e) { setIoMsg(`Export failed: ${String(e)}. Try a different folder.`); }
          }}>Export data</button>
          <button className="btn" onClick={async () => {
            const p = await pickImportPath();
            if (!p) return;
            try { setPendingImport(await storage.importFrom(p)); }
            catch (e) { setIoMsg(`That file couldn't be read as Canopy data (${e instanceof Error ? e.message : e}). Nothing was changed.`); }
          }}>Import data</button>
        </div>
        {ioMsg && <div className="banner" role="status">{ioMsg}</div>}
      </section>}

      {pendingImport && (
        <div className="overlay">
          <div className="dialog small" role="alertdialog" aria-modal="true" aria-labelledby="imp-title">
            <h2 id="imp-title">Replace all current data?</h2>
            <p>The file has {pendingImport.entries.length} sessions. Your current {data.entries.length} sessions will be replaced; a copy is saved to the backups folder first.</p>
            <div className="actions">
              <button className="btn" autoFocus onClick={() => setPendingImport(null)}>Cancel</button>
              <button className="btn danger" onClick={async () => {
                try {
                  const snap = await storage.snapshot(data, "pre-import");
                  dispatch({ t: "replaceAll", data: pendingImport });
                  setIoMsg(`Import complete. Your previous data is saved as ${snap}.`);
                } catch (e) {
                  setIoMsg(`Couldn't save a copy of your current data first (${String(e)}), so nothing was imported.`);
                }
                setPendingImport(null);
              }}>Replace data</button>
            </div>
          </div>
        </div>
      )}
    </div>
      )}
      </div>
    </>
  );
}

/** One editable practice-test prompt template, saved on blur; Reset to default goes back to the built-in one. */
function TemplateField({ kind, label }: { kind: QuizTemplateKind; label: string }) {
  const { data, dispatch } = useApp();
  const own = data.settings.quizTemplates[kind];
  const value = own ?? QUIZ_TEMPLATES[kind];
  const save = (text: string | undefined) => {
    const next = { ...data.settings.quizTemplates };
    if (text === undefined || text.trim() === "" || text === QUIZ_TEMPLATES[kind]) delete next[kind];
    else next[kind] = text;
    dispatch({ t: "setSettings", s: { quizTemplates: next } });
  };
  return (
    <div className="template-field">
      <label>
        <span className="label">{label}{own !== undefined ? " (yours)" : " (built-in)"}</span>
        {/* The key resets the field to the saved text after Reset to default. */}
        <textarea key={`${kind}-${value}`} rows={6} maxLength={MAX_TEMPLATE} defaultValue={value} spellCheck={false}
          onBlur={(e) => e.target.value !== value && save(e.target.value)} />
      </label>
      <button className="btn small" disabled={own === undefined} onClick={() => save(undefined)}>Reset to default</button>
    </div>
  );
}
