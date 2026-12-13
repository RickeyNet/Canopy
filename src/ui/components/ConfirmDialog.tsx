/** A small focus-trapped dialog: Esc cancels, focus goes back where it was. */
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";

export function ConfirmDialog({ title, alert, wide, onCancel, children }: {
  title: string; alert?: boolean; wide?: boolean; onCancel: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(document.activeElement);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("input, button")?.focus();
    const prev = returnFocus.current;
    return () => (prev as HTMLElement | null)?.focus?.();
  }, []);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") onCancel();
    if (e.key === "Tab" && ref.current) {
      const f = ref.current.querySelectorAll<HTMLElement>("input, button");
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className={wide ? "dialog" : "dialog small"} role={alert ? "alertdialog" : "dialog"} aria-modal="true" aria-labelledby="confirm-title" ref={ref} onKeyDown={onKey}>
        <h2 id="confirm-title">{title}</h2>
        {children}
      </div>
    </div>
  );
}
