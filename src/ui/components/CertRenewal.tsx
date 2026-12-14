import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useRef, useState } from "react";
import { MAX_CE_CREDITS } from "../../core/data";
import { expiryLabel, expiryTone, type CertExpiry } from "../../core/renewal";
import type { CertPack, EarnedCert } from "../../core/types";
import { useApp } from "../state";
import { DatePicker } from "./DatePicker";

/**
 * An earned cert's expiry on Profile: expires on / days left / never, CE progress, Log CE credits, Mark renewed
 * and the vendor's policy. Amber under WARN_DAYS, red once expired. Renewals and CE credits pay no XP.
 */
export function CertRenewal({ cert, pack, expiry }: { cert: EarnedCert; pack?: CertPack; expiry: CertExpiry }) {
  const [dialog, setDialog] = useState<"ce" | "renew" | null>(null);
  const tone = expiryTone(expiry);
  const r = pack?.renewal;
  const name = pack?.name ?? cert.packId;
  const expires = expiry.state === "active" || expiry.state === "expired";
  const pct = expiry.ceRequired ? Math.min(100, Math.round(((expiry.ceHave ?? 0) / expiry.ceRequired) * 100)) : 0;
  return (
    <div className="renewal">
      <div className={`small mono${tone ? ` ${tone}` : " muted"}`}>
        {expiryLabel(expiry)}
        {expiry.renewedVia && expiry.state === "active" && <span className="muted"> · renewed {expiry.since}</span>}
      </div>
      {expiry.ceRequired !== undefined && (
        <>
          <div className="bar" role="progressbar" aria-label={`CE credits toward renewing ${name}`} aria-valuemin={0} aria-valuemax={expiry.ceRequired} aria-valuenow={expiry.ceHave}>
            <span style={{ width: `${pct}%` }} />
          </div>
          <div className="muted small">{expiry.ceHave} / {expiry.ceRequired} CE credits this cycle · {expiry.ceRequired - (expiry.ceHave ?? 0)} to go</div>
        </>
      )}
      {r?.note && expires && <div className="muted small">{r.note}</div>}
      <div className="row">
        {r?.ceCredits !== undefined && (
          <button className="btn small" aria-label={`Log CE credits for ${name}`} onClick={() => setDialog("ce")}>Log CE credits</button>
        )}
        {r && r.validityYears !== null && (
          <button className="btn small" aria-label={`Mark ${name} renewed`} onClick={() => setDialog("renew")}>Mark renewed</button>
        )}
        {r && (
          <button type="button" className="link small" title={r.policyUrl} onClick={() => void openUrl(r.policyUrl)}>
            Read the renewal policy
          </button>
        )}
      </div>
      {dialog && <RenewalDialog kind={dialog} cert={cert} name={name} onClose={() => setDialog(null)} />}
    </div>
  );
}

function RenewalDialog({ kind, cert, name, onClose }: { kind: "ce" | "renew"; cert: EarnedCert; name: string; onClose: () => void }) {
  const { today, dispatch } = useApp();
  const [day, setDay] = useState(today);
  const [credits, setCredits] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  /** The history row whose Remove was pressed once: the second press removes it. */
  const [removing, setRemoving] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(document.activeElement);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("input")?.focus();
    const prev = returnFocus.current;
    return () => (prev as HTMLElement | null)?.focus?.();
  }, []);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    if (e.key === "Tab" && ref.current) {
      const f = ref.current.querySelectorAll<HTMLElement>("button, input");
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  const ce = kind === "ce";
  const history = ce
    ? (cert.ce ?? []).map((c, i) => ({ key: i, label: `${c.credits} CE credit${c.credits === 1 ? "" : "s"} on ${c.on}${c.note ? ` (${c.note})` : ""}` }))
    : (cert.renewals ?? []).map((d, i) => ({ key: i, label: `Renewed on ${d}` }));

  const save = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today) return setErr("Pick a day up to today.");
    if (ce) {
      const n = Number(credits);
      if (!credits.trim() || !Number.isFinite(n) || n <= 0 || n > MAX_CE_CREDITS) return setErr(`Enter credits from 0.5 to ${MAX_CE_CREDITS}.`);
      dispatch({ t: "logCe", packId: cert.packId, credit: { on: day, credits: n, ...(note.trim() ? { note: note.trim() } : {}) } });
    } else {
      dispatch({ t: "markRenewed", packId: cert.packId, on: day });
    }
    onClose();
  };
  const remove = (i: number) => {
    if (removing !== i) return setRemoving(i);
    if (ce) dispatch({ t: "deleteCe", packId: cert.packId, index: i });
    else dispatch({ t: "removeRenewal", packId: cert.packId, on: cert.renewals![i] });
    setRemoving(null);
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog small" role="dialog" aria-modal="true" aria-labelledby="renew-title" ref={ref} onKeyDown={onKey}>
        <h2 id="renew-title">{ce ? `Log CE credits for ${name}` : `Mark ${name} renewed`}</h2>
        <p className="muted small">
          {ce ? "Credits from a course, event or exam that the vendor counts toward renewal." : "You retook the exam or finished the vendor's renewal activity. A new cycle starts that day."} No XP: renewals keep a trophy, they don't add one.
        </p>
        <div className="renew-fields">
        <label>
          <span className="label">{ce ? "Earned on" : "Renewed on"}</span>
          <DatePicker min="1990-01-01" max={today} value={day} onChange={(v) => { setDay(v); setErr(null); }} />
        </label>
        {ce && (
          <>
            <label>
              <span className="label">Credits</span>
              <input type="number" min={0.5} max={MAX_CE_CREDITS} step={0.5} inputMode="decimal" value={credits} aria-invalid={!!err} onChange={(e) => { setCredits(e.target.value); setErr(null); }} />
            </label>
            <label>
              <span className="label">Note (optional)</span>
              <input type="text" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
          </>
        )}
        </div>
        {err && <p className="field-err" role="alert">{err}</p>}
        {history.length > 0 && (
          <>
            <div className="label">{ce ? "Logged credits" : "Renewals"}</div>
            <ul className="plain-list">
              {history.map((h) => (
                <li key={h.key} className="row">
                  <span className="grow small">{h.label}</span>
                  <button className="btn small danger" onClick={() => remove(h.key)}>
                    {removing === h.key ? `Confirm: remove ${h.label.toLowerCase()}` : "Remove"}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="actions">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={save}>{ce ? "Log credits" : "Mark renewed"}</button>
        </div>
      </div>
    </div>
  );
}
