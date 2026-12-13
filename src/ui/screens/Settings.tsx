import { useState } from "react";
import type { Screen } from "../../App";
import { aiChoice, CoachError, complete } from "../../platform/ai";
import { AI_MODELS } from "../../platform/claude";
import { OPENAI_COMPATIBLE } from "../../platform/openaiCompatible";
import { pickExportPath, pickImportPath } from "../../platform/tauriFs";
import { FOCUS_LIMITS } from "../../core/data";
import { EXERCISES, THEMES, WINDOW_FRAMES, isCertPack, type AiProvider, type AppData, type FocusSettings } from "../../core/types";
import { ApiKeyField } from "../components/ApiKeyField";
import { CertPacksCard } from "../components/CertPacksCard";
import { storage, useApp } from "../state";
import { Tip } from "../components/Tip";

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

export function Settings({ go }: { go: (s: Screen) => void }) {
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
    <div className="page">
      <header className="page-head">
        <h1>Settings</h1>
        <Tip id="settings" />
      </header>

      {track && goal && isCertPack(goal.pack) && <section className="card">
        <h2>Exam: {goal.pack.name}</h2>
        <div className="form-row">
          <label>
            <span className="label">Exam date</span>
            <input type="date" min={today} value={track.examDate ?? ""} onChange={(e) => dispatch({ t: "setTrack", track: { ...track, examDate: e.target.value || undefined } })} />
          </label>
          <label>
            <span className="label">Target confidence per topic</span>
            <select value={track.targetConfidence} onChange={(e) => dispatch({ t: "setTrack", track: { ...track, targetConfidence: Number(e.target.value) } })}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
            </select>
          </label>
        </div>
        <button className="link" onClick={() => go("sources")}>Manage study sources (Boson, CBT Nuggets…)</button>
      </section>}

      <section className="card">
        <h2>AI coach</h2>
        <div className="form-row">
          <label>
            <span className="label">AI provider</span>
            <select value={provider} disabled={testing} onChange={(e) => { setTestMsg(null); dispatch({ t: "setSettings", s: { aiProvider: e.target.value as AiProvider } }); }}>
              {PROVIDERS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        </div>
        <p className="muted small">Optional. {note}</p>
        {provider !== "claude-code" && <ApiKeyField key={provider} provider={provider} onChange={() => setTestMsg(null)} />}
        <div className="form-row">
          <label>
            <span className="label">Model</span>
            <select value={model || models[0].id} onChange={(e) => chooseModel(e.target.value)}>
              {provider === "claude-code" && <option value="">Claude Code's default</option>}
              {models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              {customModel && <option value={customModel}>{customModel} (other)</option>}
            </select>
          </label>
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
      </section>

      <section className="card">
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
      </section>

      <section className="card">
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
        <p className="muted small">Full-window fireworks when you finish something: a logged session, a focus round, a task, a break exercise, a chapter, a daily quest, a procedure step or a passed cert. When Windows asks apps to reduce motion, a brief glow instead.</p>
      </section>

      <CertPacksCard />

      <section className="card">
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
            catch (e) { setIoMsg(`That file couldn't be read as Skilltree data (${e instanceof Error ? e.message : e}). Nothing was changed.`); }
          }}>Import data</button>
        </div>
        {ioMsg && <div className="banner" role="status">{ioMsg}</div>}
      </section>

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
  );
}
