/**
 * The list of options in a popup, and its keys, shared by Select and Combobox. Focus stays on the field, which names
 * the active option with aria-activedescendant.
 */
import { useEffect, useRef } from "react";
import { Popover, type usePopover } from "./Popover";

export type ListOption = { value: string; label: string; disabled?: boolean };
export type ListGroup<O extends ListOption = ListOption> = { label: string; options: O[] };

export const optionId = (listId: string, index: number) => `${listId}-${index}`;

/** The option an arrow, Page, Home or End key moves to from `at` (-1 is none), or null for any other key. */
export function moveActive(key: string, at: number, options: ListOption[], wrap = false): number | null {
  const open = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
  if (!open.length) return null;
  const last = open.length - 1;
  if (key === "Home") return open[0];
  if (key === "End") return open[last];
  const step = key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : key === "PageDown" ? 10 : key === "PageUp" ? -10 : 0;
  if (!step) return null;
  if (at < 0) return step > 0 ? open[0] : open[last];
  const here = open.indexOf(at);
  const next = here + step;
  return open[wrap ? (next + open.length) % open.length : Math.max(0, Math.min(last, next))];
}

/**
 * The option that typed letters lead to: the next one starting with them. Letters typed quickly add up; one letter
 * pressed again goes to the next match.
 */
export function findTyped(typed: string, at: number, options: ListOption[]): number {
  const text = typed.toLowerCase();
  const one = [...text].every((c) => c === text[0]);
  const query = one ? text[0] : text;
  const from = one ? at + 1 : Math.max(at, 0);
  for (let n = 0; n < options.length; n++) {
    const i = (from + n) % options.length;
    if (!options[i].disabled && options[i].label.toLowerCase().startsWith(query)) return i;
  }
  return at;
}

export function useTypeAhead() {
  const typed = useRef("");
  const timer = useRef(0);
  return {
    /** Whether letters are still adding up, so that Space belongs to them. */
    typing: () => typed.current !== "",
    find(key: string, at: number, options: ListOption[]) {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => { typed.current = ""; }, 600);
      typed.current += key;
      return findTyped(typed.current, at, options);
    },
  };
}

export function Listbox<O extends ListOption>({ field, id, label, items, active, selected = active, className, onActive, onPick }: {
  field: ReturnType<typeof usePopover<any>>;
  id: string;
  label: string;
  items: (O | ListGroup<O>)[];
  /** Index among all options, groups flattened; -1 is none. */
  active: number;
  /** The option announced as selected, when that isn't the active one. */
  selected?: number;
  className?: string;
  onActive: (index: number) => void;
  onPick: (option: O) => void;
}) {
  useEffect(() => {
    if (active >= 0) document.getElementById(optionId(id, active))?.scrollIntoView({ block: "nearest" });
  }, [active, field.host]);

  let index = 0;
  const option = (o: O) => {
    const i = index++;
    return (
      <li key={o.value} id={optionId(id, i)} role="option" aria-selected={i === selected} aria-disabled={o.disabled || undefined}
        data-active={i === active || undefined} onMouseMove={() => !o.disabled && onActive(i)} onClick={() => !o.disabled && onPick(o)}>{o.label}</li>
    );
  };
  return (
    <Popover field={field} as="ul" className={`pop-list ${className ?? ""}`} role="listbox" id={id} aria-label={label}>
      {items.map((item, g) => ("options" in item ? (
        <li key={`group-${item.label}`} role="presentation" className="pop-group">
          <div id={`${id}-g${g}`} className="pop-group-label" role="presentation">{item.label}</div>
          <ul role="group" aria-labelledby={`${id}-g${g}`}>{item.options.map(option)}</ul>
        </li>
      ) : option(item)))}
    </Popover>
  );
}
