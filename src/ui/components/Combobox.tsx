/**
 * Text input with suggestions, in the app's own look: type anything, or pick from the list. Down/Up open it and move,
 * Enter picks, Escape closes (without closing a dialog around it). The popup and its list are Popover and Listbox.
 */
import { useId, useState, type InputHTMLAttributes, type KeyboardEvent } from "react";
import { Listbox, moveActive, optionId } from "./Listbox";
import { usePopover } from "./Popover";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "list" | "role"> & {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  /** Names the suggestion list for screen readers. */
  listLabel: string;
};

export function Combobox({ value, onChange, options, listLabel, onClick, onBlur, onKeyDown, ...rest }: Props) {
  const [open, setOpen] = useState(false);
  /** Typing narrows the list; opening it shows everything, so a filled field can still be changed. */
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(-1);
  const id = useId();

  const query = typed ? value.trim().toLowerCase() : "";
  const all = [...new Set(options)];
  const matches = all.filter((o) => o.toLowerCase().includes(query));
  // A list holding only what's already in the field has nothing to offer.
  const shown = open && matches.length > 0 && !(typed && matches.length === 1 && matches[0] === value);
  const at = shown && active < matches.length ? active : -1;
  const items = matches.map((o) => ({ value: o, label: o }));
  const popover = usePopover<HTMLInputElement>({
    open: shown, onDismiss: close, list: { minWidth: 200, maxHeight: 220 }, hideWhenClipped: true, watch: matches.length,
  });

  function show(index = -1) {
    setTyped(false);
    setActive(index);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setActive(-1);
  }

  function pick(option: string) {
    onChange(option);
    close();
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(e);
    if (e.defaultPrevented || e.nativeEvent.isComposing || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const down = e.key === "ArrowDown";
      e.preventDefault();
      if (!shown) {
        if (all.length) show(e.altKey ? -1 : down ? 0 : all.length - 1);
        return;
      }
      setActive(moveActive(e.key, at, items, true) ?? -1);
    } else if (e.key === "Enter") {
      // With nothing highlighted, Enter keeps what was typed and goes on to the form.
      if (at >= 0) { e.preventDefault(); pick(matches[at]); }
      else close();
    } else if (e.key === "Escape") {
      if (shown) popover.escape(e);
    } else if (e.key === "Tab") {
      close();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") {
      setActive(-1);
    }
  }

  return (
    <span className="combo">
      <input
        {...rest}
        ref={popover.anchor}
        className="combo-input"
        role="combobox"
        aria-expanded={shown}
        aria-controls={shown ? id : undefined}
        aria-autocomplete="list"
        aria-activedescendant={at >= 0 ? optionId(id, at) : undefined}
        autoComplete="off"
        value={value}
        onChange={(e) => { onChange(e.target.value); setTyped(true); setActive(-1); setOpen(true); }}
        onClick={(e) => { onClick?.(e); if (!open) show(); }}
        onBlur={(e) => { onBlur?.(e); popover.onBlur(e); }}
        onKeyDown={onKey}
      />
      {all.length > 0 && <span className="pop-arrow" aria-hidden="true">▾</span>}
      <Listbox field={popover} id={id} label={listLabel} items={items} active={at} onActive={setActive} onPick={(o) => pick(o.value)} />
    </span>
  );
}
