import { useRef, useState } from "react";
import { matchReport, parseReportReply, parseReportText, REPORT_PROMPT, REPORT_SYSTEM, type ReportMatch, type ReportRead } from "../../core/scoreReport";
import type { AiProvider, CertPack } from "../../core/types";
import { aiChoice, CoachError, complete, type AiImage } from "../../platform/ai";
import { useApp } from "../state";

const PROVIDER_NAME: Record<AiProvider, string> = { anthropic: "Claude", "claude-code": "Claude Code", openai: "OpenAI", xai: "Grok" };

/** The providers' own limits are on the encoded size, which is a third larger. */
const MAX_IMAGE_BYTES = 3.75 * 1024 * 1024;

/**
 * Fills the practice-exam fields from a pasted score report, or from a screenshot read by the AI provider.
 * It only fills the form: nothing is saved until the session is, and nothing is sent until the button is pressed.
 */
export function ScoreReportImport({ pack, onFill }: { pack: CertPack; onFill: (match: ReportMatch) => void }) {
  const { data } = useApp();
  const [text, setText] = useState("");
  const [shot, setShot] = useState<{ url: string; image: AiImage } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [match, setMatch] = useState<ReportMatch | null>(null);
  /** Bumped by every new request or picture, so a late reply can't overwrite a newer choice. */
  const latest = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const provider = PROVIDER_NAME[data.settings.aiProvider];

  function begin() {
    setErr(null);
    setMatch(null);
    setBusy(false);
    return ++latest.current;
  }

  function apply(read: ReportRead) {
    const result = "error" in read ? read : matchReport(read, pack);
    if ("error" in result) return setErr(`${result.error} Nothing was filled.`);
    setMatch(result);
    onFill(result);
  }

  function choose(file: File | undefined) {
    if (!file) return;
    const id = begin();
    setShot(null);
    const mediaType = file.type;
    if (mediaType !== "image/png" && mediaType !== "image/jpeg") return setErr("Choose a PNG or JPEG image.");
    if (file.size > MAX_IMAGE_BYTES) return setErr("That image is over 3.75 MB. Crop it to the category list and try again.");
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      if (id === latest.current) setShot({ url, image: { mediaType, data: url.slice(url.indexOf(",") + 1) } });
    };
    reader.onerror = () => setErr("That file couldn't be read. Choose it again.");
    reader.readAsDataURL(file);
  }

  async function readShot() {
    if (!shot || busy) return;
    const id = begin();
    setBusy(true);
    try {
      const reply = await complete(REPORT_SYSTEM, REPORT_PROMPT, { ...aiChoice(data.settings), image: shot.image, timeoutMs: 90_000 });
      if (id === latest.current) apply(parseReportReply(reply));
    } catch (e) {
      if (id === latest.current) {
        setErr(`Couldn't read the screenshot: ${e instanceof CoachError ? e.message : "unexpected error"}. Try again, or paste the text instead.`);
      }
    } finally {
      if (id === latest.current) setBusy(false);
    }
  }

  const differing = match?.rows.filter((r) => r.nameDiffers).map((r) => r.number) ?? [];

  return (
    <fieldset
      className="exam"
      onPaste={(e) => {
        const image = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
        if (image) { e.preventDefault(); choose(image); }
      }}
    >
      <legend>Import score report</legend>
      <label>
        <span className="label">Report text (Boson's Category Breakdown)</span>
        <textarea rows={3} value={text} placeholder="1. Security Concepts  71%  31 Questions" onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="row">
        <button type="button" className="btn" onClick={() => { begin(); apply(parseReportText(text)); }}>Fill from text</button>
      </div>
      <label>
        <span className="label">Or a screenshot (choose a file, or press Ctrl+V in this box)</span>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {shot && (
        <>
          <img className="report-shot" src={shot.url} alt="Chosen score report screenshot" />
          <div className="row">
            {/* aria-disabled, not disabled: a disabled button drops focus out of the dialog. */}
            <button type="button" className="btn" aria-disabled={busy} onClick={readShot}>{busy ? "Reading screenshot…" : `Read screenshot with ${provider}`}</button>
            <button type="button" className="btn" onClick={() => { begin(); setShot(null); fileRef.current?.focus(); }}>Remove screenshot</button>
          </div>
          <div className="muted small">Pressing Read sends this image to {provider}, the AI provider chosen in Settings.</div>
        </>
      )}
      {err && <div className="banner error" role="alert">{err}</div>}
      {match && (
        <div role="status">
          <p>Filled the fields below. Check them, edit anything that's wrong, then save the session.</p>
          <table className="report-table">
            <thead>
              <tr><th scope="col">#</th><th scope="col">In the report</th><th scope="col">In {pack.name}</th><th scope="col">Score</th><th scope="col">Questions</th></tr>
            </thead>
            <tbody>
              {match.rows.map((r) => (
                <tr key={r.number}>
                  <td className="num">{r.number}</td>
                  <td>{r.name}</td>
                  <td>{r.domainName}{r.nameDiffers && <> <span className="pill">name differs</span></>}</td>
                  <td className="num">{r.pct}%</td>
                  <td className="num">{r.questions}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {differing.length > 0 && (
            <div className="banner warn">
              The names differ for {differing.length === 1 ? "category" : "categories"} {differing.join(", ")}. The scores were filled by number, so check that each pair is the same area.
            </div>
          )}
        </div>
      )}
    </fieldset>
  );
}
