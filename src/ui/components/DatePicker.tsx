/**
 * A date field with a calendar in the app's own look. The value is "YYYY-MM-DD" or "" and can also be typed. Click,
 * Down or Up open the calendar; in it arrows move by day and week, PageUp/PageDown by month (with Shift, by year),
 * Enter picks and Escape closes (without closing a dialog around it).
 */
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { addDays, addMonths, clampDay, monthGrid, parseDay, today } from "../../core/dates";
import type { Day } from "../../core/types";
import { Popover, usePopover } from "./Popover";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const say = (d: Day, options: Intl.DateTimeFormatOptions) => {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(y, m - 1, dd, 12).toLocaleDateString("en-US", options);
};

type Props = {
  value: Day | "";
  /** A day inside min and max, or "" when a clearable field is emptied. */
  onChange: (value: Day | "") => void;
  min?: Day;
  max?: Day;
  /** For optional fields: emptying it is allowed, and the calendar offers Clear date. */
  clearable?: boolean;
  id?: string;
};

export function DatePicker({ value, onChange, min, max, clearable, id }: Props) {
  const [open, setOpen] = useState(false);
  /** The day the calendar's arrows are on; its month is the one shown. */
  const [cursor, setCursor] = useState<Day>(value || today());
  /** What is being typed, while it differs from the value. */
  const [draft, setDraft] = useState<string | null>(null);
  /** Set when the keyboard is to move into the grid once it is drawn. */
  const toGrid = useRef(false);
  const popId = useId();
  // Before the focus effect below: the calendar is placed before focus moves into it.
  const popover = usePopover<HTMLInputElement>({ open, onDismiss: () => setOpen(false) });
  const { anchor: input, pop } = popover;

  const inRange = (d: Day) => clampDay(d, min, max) === d;
  const read = (text: string): Day | "" | null => {
    if (!text.trim()) return clearable ? "" : null;
    const d = parseDay(text);
    return d && inRange(d) ? d : null;
  };
  const invalid = draft !== null && read(draft) === null;

  function show() {
    setCursor(clampDay((draft !== null && read(draft)) || value || today(), min, max));
    setOpen(true);
  }

  function choose(d: Day | "") {
    setDraft(null);
    popover.close();
    if (d !== value) onChange(d);
  }

  function type(text: string) {
    setDraft(text);
    // Only a complete date (or an emptied field) is passed on, so typing never saves a half-typed one.
    const next = read(text);
    if (next === null || (next !== "" && text.length !== 10)) return;
    if (next) setCursor(next);
    if (next !== value) onChange(next);
  }

  /** Leaving the field: a short form like 2026-1-5 is taken, anything unreadable gives way to the saved date. */
  function commit() {
    if (draft === null) return;
    const next = read(draft);
    setDraft(null);
    if (next !== null && next !== value) onChange(next);
  }

  function onInputKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      toGrid.current = true;
      if (open) pop.current?.querySelector<HTMLElement>('[data-day][tabindex="0"]')?.focus();
      else show();
    } else if (e.key === "Enter") {
      // An unreadable date must not submit the form with the old one.
      if (invalid) e.preventDefault();
      else commit();
      setOpen(false);
    } else if (e.key === "Escape") {
      if (open) popover.escape(e);
    } else if (e.key === "Tab") {
      // Gone before a dialog's focus trap looks for its first and last controls.
      if (open) flushSync(() => setOpen(false));
    }
  }

  function onPopKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      popover.escape(e);
    } else if (e.key === "Tab") {
      // Tab stays in the calendar; a dialog around it must not move focus too.
      e.stopPropagation();
      const f = e.currentTarget.querySelectorAll<HTMLElement>('button:not([tabindex="-1"])');
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }

  function onGridKey(e: KeyboardEvent) {
    const months = e.shiftKey ? 12 : 1;
    const next =
      e.key === "ArrowLeft" ? addDays(cursor, -1) : e.key === "ArrowRight" ? addDays(cursor, 1)
      : e.key === "ArrowUp" ? addDays(cursor, -7) : e.key === "ArrowDown" ? addDays(cursor, 7)
      : e.key === "PageUp" ? addMonths(cursor, -months) : e.key === "PageDown" ? addMonths(cursor, months)
      : null;
    if (!next) return;
    e.preventDefault();
    setCursor(clampDay(next, min, max));
  }

  // Day buttons are reused between months, so keyboard focus is moved onto the one the cursor is on.
  useLayoutEffect(() => {
    if (!open) { toGrid.current = false; return; }
    const at = document.activeElement;
    if (toGrid.current || (at instanceof HTMLElement && at.dataset.day && pop.current?.contains(at))) {
      toGrid.current = false;
      pop.current?.querySelector<HTMLElement>('[data-day][tabindex="0"]')?.focus();
    }
  }, [open, cursor]);

  const month = cursor.slice(0, 7);
  const days = open ? monthGrid(cursor) : [];
  const now = today();

  const step = (label: string, glyph: string, months: number) => {
    const off = months < 0 ? !!min && month <= min.slice(0, 7) : !!max && month >= max.slice(0, 7);
    return (
      <button type="button" className="btn small" aria-label={label} title={label} aria-disabled={off}
        onClick={() => !off && setCursor(clampDay(addMonths(cursor, months), min, max))}>{glyph}</button>
    );
  };

  return (
    <span className="date-picker"
      onBlur={(e) => {
        if (e.target === input.current) commit();
        popover.onBlur(e);
      }}>
      <input
        id={id}
        ref={input}
        role="combobox"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popId : undefined}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        placeholder="YYYY-MM-DD"
        maxLength={10}
        value={draft ?? value}
        onChange={(e) => type(e.target.value)}
        onClick={() => { if (!open) show(); }}
        onKeyDown={onInputKey}
      />
      <span className="pop-arrow" aria-hidden="true">▾</span>
      <Popover field={popover} className="date-pop" id={popId} role="dialog" aria-label="Choose date" onKeyDown={onPopKey}>
        <div className="date-head">
          {step("Previous year", "«", -12)}
          {step("Previous month", "‹", -1)}
          <span className="date-month" aria-live="polite">{say(cursor, { month: "long", year: "numeric" })}</span>
          {step("Next month", "›", 1)}
          {step("Next year", "»", 12)}
        </div>
        <table role="grid" aria-label={say(cursor, { month: "long", year: "numeric" })} onKeyDown={onGridKey}>
          <thead>
            <tr>{WEEKDAYS.map((w) => <th key={w} scope="col" abbr={w}>{w.slice(0, 2)}</th>)}</tr>
          </thead>
          <tbody>
            {[0, 1, 2, 3, 4, 5].map((week) => (
              <tr key={week}>
                {days.slice(week * 7, week * 7 + 7).map((d, i) => (
                  <td key={i} role="gridcell" aria-selected={d === value}>
                    <button type="button" data-day={d} tabIndex={d === cursor ? 0 : -1}
                      className={`date-day${d.slice(0, 7) === month ? "" : " other"}`}
                      aria-label={say(d, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
                      aria-current={d === now ? "date" : undefined}
                      aria-disabled={!inRange(d)}
                      onClick={() => inRange(d) && choose(d)}>{Number(d.slice(8))}</button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {clearable && value && (
          <div className="date-foot">
            <button type="button" className="btn small" onClick={() => choose("")}>Clear date</button>
          </div>
        )}
      </Popover>
    </span>
  );
}
