import { useEffect, useState } from "react";
import { CoachError, complete } from "../../platform/ai";
import { OPENAI_COMPATIBLE } from "../../platform/openaiCompatible";
import { deleteApiKey, getApiKey, setApiKey, type KeyProvider } from "../../platform/secrets";

// Keys are tested on a cheap model so a key without access to the chosen model still saves.
const TEST: Record<KeyProvider, { model: string; hint: string }> = {
  anthropic: { model: "claude-haiku-5-5", hint: "sk-ant-…" },
  openai: { model: OPENAI_COMPATIBLE.openai.testModel, hint: OPENAI_COMPATIBLE.openai.keyHint },
  xai: { model: OPENAI_COMPATIBLE.xai.testModel, hint: OPENAI_COMPATIBLE.xai.keyHint },
};

/** One provider's API key. Render it with `key={provider}` so a typed key never carries over to another provider. */
export function ApiKeyField({ provider, onChange }: { provider: KeyProvider; onChange: () => void }) {
  const [hasKey, setHasKey] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [keyMsg, setKeyMsg] = useState<string | null>(null);

  useEffect(() => { getApiKey(provider).then((k) => setHasKey(!!k), () => setHasKey(false)); }, [provider]);

  async function saveKey() {
    const k = keyInput.trim();
    if (!k) return;
    onChange();
    setKeyMsg("Checking key…");
    try {
      await complete("Reply with OK.", "OK?", { provider, model: TEST[provider].model, apiKey: k, timeoutMs: 20_000 });
      await setApiKey(provider, k);
      setHasKey(true);
      setKeyInput("");
      setKeyMsg("Key works and is saved to Windows Credential Manager.");
    } catch (e) {
      setKeyMsg(`Key not saved: ${e instanceof CoachError ? e.message : String(e)}.`);
    }
  }

  async function removeKey() {
    onChange();
    try {
      await deleteApiKey(provider);
      setHasKey(false);
      setKeyMsg("Key removed.");
    } catch (e) {
      setKeyMsg(`Couldn't remove the key: ${String(e)}. You can delete "skilltree" in Windows Credential Manager.`);
    }
  }

  return (
    <>
      <div className="form-row">
        <label className="grow">
          <span className="label">API key {hasKey && "(saved)"}</span>
          <input type="password" autoComplete="off" value={keyInput} placeholder={hasKey ? "••••••••  enter a new key to replace" : TEST[provider].hint} onChange={(e) => setKeyInput(e.target.value)} />
        </label>
        <button className="btn primary" disabled={!keyInput.trim()} onClick={saveKey}>Test and save key</button>
        {hasKey && <button className="btn danger" onClick={removeKey}>Remove key</button>}
      </div>
      {keyMsg && <div className="banner" role="status">{keyMsg}</div>}
    </>
  );
}
