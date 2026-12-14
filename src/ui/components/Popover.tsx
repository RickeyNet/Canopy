/**
 * The popup under a field, shared by Select, Combobox and DatePicker. It is fixed to the window, so scroll containers
 * don't clip it, opens upwards or shifts sideways to stay inside the window, follows resize and scroll, and goes away
 * when focus leaves the field and the popup or the field is scrolled out of sight.
 */
import { useLayoutEffect, useRef, type FocusEvent, type HTMLAttributes, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";

const GAP = 2;
const MARGIN = 8;

type Options = {
  open: boolean;
  onDismiss: () => void;
  /** A list takes the field's width and scrolls past maxHeight; without this the popup keeps its own size. */
  list?: { minWidth: number; maxHeight: number };
  /** Also close when a scroll container, not only the window, hides the field. */
  hideWhenClipped?: boolean;
  /** Place again when this changes (the popup's content changed size). */
  watch?: unknown;
};

function hidden(anchor: HTMLElement, clipped?: boolean) {
  const r = anchor.getBoundingClientRect();
  if (!clipped) return r.bottom < 0 || r.top > window.innerHeight;
  for (let el = anchor.parentElement; el; el = el.parentElement) {
    if (getComputedStyle(el).overflowY === "visible") continue;
    const c = el.getBoundingClientRect();
    if (r.bottom <= c.top || r.top >= c.bottom) return true;
  }
  return false;
}

function place(anchor: HTMLElement, pop: HTMLElement, list: Options["list"]) {
  const r = anchor.getBoundingClientRect();
  // The window frame's title bar is off limits.
  const top = (parseFloat(getComputedStyle(anchor).getPropertyValue("--frame-top")) || 0) + MARGIN;
  const width = list ? Math.min(Math.max(r.width, list.minWidth), window.innerWidth - 2 * MARGIN) : pop.offsetWidth;
  if (list) pop.style.width = `${width}px`;
  pop.style.left = `${Math.max(MARGIN, Math.min(r.left, window.innerWidth - width - MARGIN))}px`;
  const below = window.innerHeight - MARGIN - r.bottom - GAP;
  const above = r.top - GAP - top;
  if (list) {
    const scrolled = pop.scrollTop;
    pop.style.maxHeight = "none";
    const wanted = Math.min(pop.scrollHeight + 2, list.maxHeight);
    const up = below < wanted && above > below;
    pop.style.maxHeight = `${Math.max(0, Math.min(list.maxHeight, up ? above : below))}px`;
    pop.style.top = up ? "auto" : `${r.bottom + GAP}px`;
    pop.style.bottom = up ? `${window.innerHeight - r.top + GAP}px` : "auto";
    pop.scrollTop = scrolled;
  } else {
    const height = pop.offsetHeight;
    const up = below < height && above > below;
    pop.style.top = `${Math.max(top, Math.min(up ? r.top - GAP - height : r.bottom + GAP, window.innerHeight - MARGIN - height))}px`;
  }
}

export function usePopover<A extends HTMLElement>({ open, onDismiss, list, hideWhenClipped, watch }: Options) {
  const anchor = useRef<A>(null);
  const pop = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      if (!anchor.current || !pop.current) return;
      if (hidden(anchor.current, hideWhenClipped)) return onDismiss();
      place(anchor.current, pop.current, list);
    };
    update();
    const onScroll = (e: Event) => { if (e.target !== pop.current) update(); };
    window.addEventListener("resize", update);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, watch]);

  /** Closes and puts focus back on the field. */
  function close() {
    onDismiss();
    anchor.current?.focus();
  }

  return {
    anchor,
    pop,
    // Inside a dialog the popup stays in it (screen readers ignore what's outside a modal); otherwise in the window
    // frame, which carries the scrollbar styling.
    host: open ? anchor.current?.closest('[role="dialog"], [role="alertdialog"], .frame') ?? document.body : null,
    close,
    /** Escape closes the popup only, not a dialog around it. */
    escape(e: KeyboardEvent) {
      e.preventDefault();
      e.stopPropagation();
      close();
    },
    /** For the field (or its wrapper): dismisses when focus goes anywhere but the field or the popup. */
    onBlur(e: FocusEvent) {
      const to = e.relatedTarget;
      if (to !== anchor.current && !pop.current?.contains(to)) onDismiss();
    },
  };
}

export function Popover({ field, as: Tag = "div", className, children, ...rest }: HTMLAttributes<HTMLElement> & {
  field: ReturnType<typeof usePopover<any>>; as?: "div" | "ul"; children: ReactNode;
}) {
  if (!field.host) return null;
  return createPortal(
    // Pressing in the popup (an option or its scrollbar) must not take focus from where it is.
    <Tag {...rest} className={`pop ${className ?? ""}`} ref={field.pop as Ref<any>}
      onMouseDown={(e) => e.preventDefault()} onClick={(e) => e.stopPropagation()}>{children}</Tag>,
    field.host,
  );
}
