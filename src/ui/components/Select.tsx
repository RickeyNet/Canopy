/**
 * A drop-down in the app's own look. Click, Space, Enter or the arrows open it; arrows, Page keys, Home, End and typing
 * move; Enter, Space or Tab pick; Escape closes (without closing a dialog around it).
 */
import { useId, useImperativeHandle, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";
import { Listbox, moveActive, optionId, useTypeAhead, type ListGroup } from "./Listbox";
import { usePopover } from "./Popover";

export type Choice<T extends string = string> = { value: T; label: string; disabled?: boolean };
export type Choices<T extends string = string> = (Choice<T> | ListGroup<Choice<T>>)[];

type Props<T extends string> = {
  value: T;
  /** Called only when a different option is picked. */
  onChange: (value: T) => void;
  options: Choices<T>;
  /** A visible label above the field. Without it, give aria-label. */
  label?: ReactNode;
  labelClassName?: string;
  "aria-label"?: string;
  /** On the outer element. */
  className?: string;
  /** As wide as the longest option, for places where the field doesn't fill its row. */
  fit?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  ref?: Ref<HTMLButtonElement>;
  /** Shown under the field, such as a hint. */
  children?: ReactNode;
};

export function Select<T extends string>({
  value, onChange, options, label, labelClassName = "label", "aria-label": ariaLabel, className, fit, disabled, autoFocus, ref, children,
}: Props<T>) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const id = useId();
  const typeAhead = useTypeAhead();
  const flat: Choice<T>[] = options.flatMap((o) => ("options" in o ? o.options : [o]));
  // A value that isn't among the options shows the first one that can be picked.
  const found = flat.findIndex((o) => o.value === value);
  const selected = found >= 0 ? found : flat.findIndex((o) => !o.disabled);
  const shown = open && !disabled && flat.length > 0;
  const at = shown && active < flat.length ? active : -1;
  const popover = usePopover<HTMLButtonElement>({
    open: shown, onDismiss: () => setOpen(false), list: { minWidth: 200, maxHeight: 320 }, hideWhenClipped: true, watch: flat.length,
  });
  useImperativeHandle(ref, () => popover.anchor.current!, []);

  function show(index = selected) {
    setActive(index);
    setOpen(true);
  }

  function choose(o: Choice<T> | undefined) {
    popover.close();
    if (o && !o.disabled && o.value !== flat[selected]?.value) onChange(o.value);
  }

  function onKey(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey) return;
    const letter = e.key.length === 1 && !e.altKey && (e.key !== " " || typeAhead.typing());
    if (letter) {
      e.preventDefault();
      show(typeAhead.find(e.key, shown ? at : selected, flat));
    } else if (!shown) {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown" || e.key === "ArrowUp") show();
      else if (e.key === "Home" || e.key === "End") show(moveActive(e.key, -1, flat) ?? selected);
      else return;
      e.preventDefault();
    } else if (e.key === "Enter" || e.key === " " || (e.key === "ArrowUp" && e.altKey)) {
      e.preventDefault();
      choose(flat[at]);
    } else if (e.key === "Escape") {
      popover.escape(e);
    } else if (e.key === "Tab") {
      // Picked and gone before focus moves on.
      flushSync(() => choose(flat[at]));
    } else {
      const next = moveActive(e.key, at, flat);
      if (next === null) return;
      e.preventDefault();
      setActive(next);
    }
  }

  const control = (
    <span className={`select${fit ? " fit" : ""}`}>
      <button
        type="button"
        ref={popover.anchor}
        className="select-btn"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={shown}
        aria-controls={shown ? id : undefined}
        aria-activedescendant={at >= 0 ? optionId(id, at) : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabel || !label ? undefined : `${id}-label`}
        disabled={disabled}
        autoFocus={autoFocus}
        // Not every web view focuses a button on click (the Mac one doesn't), and without focus an open list would
        // miss Escape and outside clicks. So the press moves no focus itself, and the click takes it.
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.currentTarget.focus();
          if (shown) setOpen(false);
          else show();
        }}
        onKeyDown={onKey}
        onBlur={popover.onBlur}
      >
        {flat[selected]?.label ?? " "}
      </button>
      <span className="pop-arrow" aria-hidden="true">▾</span>
      {fit && <span className="select-sizer" aria-hidden="true">{flat.map((o) => <span key={o.value}>{o.label}</span>)}</span>}
      <Listbox field={popover} id={id} className="select-list" items={options} active={at} selected={selected}
        label={ariaLabel ?? (typeof label === "string" ? label : "Options")} onActive={setActive} onPick={choose} />
    </span>
  );
  if (!label) return control;
  return (
    <div className={`field ${className ?? ""}`}>
      <span className={labelClassName} id={`${id}-label`} onClick={() => popover.anchor.current?.focus()}>{label}</span>
      {control}
      {children}
    </div>
  );
}
