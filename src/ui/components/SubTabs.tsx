/** A tab's sub-tabs: a tablist with one tab stop; Left/Right, Home and End move and open. */
import { useRef, type KeyboardEvent } from "react";

export function SubTabs<T extends string>({ label, tabs, current, onSelect }: {
  label: string;
  tabs: [T, string][];
  current: T;
  onSelect: (id: T) => void;
}) {
  const refs = useRef(new Map<T, HTMLButtonElement>());
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const at = tabs.findIndex(([id]) => id === current);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const [id] = tabs[(to + tabs.length) % tabs.length];
    onSelect(id);
    refs.current.get(id)?.focus();
  };

  return (
    <div className="subtabs" role="tablist" aria-label={label} onKeyDown={onKey}>
      {tabs.map(([id, name]) => (
        <button key={id} id={`tab-${id}`} type="button" role="tab" className="subtab"
          ref={(el) => { if (el) refs.current.set(id, el); else refs.current.delete(id); }}
          aria-selected={id === current} aria-controls="subtab-panel" tabIndex={id === current ? 0 : -1}
          onClick={() => onSelect(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}
