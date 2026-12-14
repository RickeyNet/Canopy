/** A titled group that opens and closes from its heading: onboarding's course platforms and the catalog's groups. */
import type { ReactNode } from "react";

export function CollapsibleGroup({ id, title, meta, open, onToggle, level = 3, children }: {
  /** The body's element id, for aria-controls. */
  id: string;
  title: ReactNode;
  /** Short counts to the right of the title. */
  meta?: ReactNode;
  open: boolean;
  onToggle: () => void;
  /** The heading level of the toggle (h3 by default). */
  level?: 3 | 4;
  children: ReactNode;
}) {
  const H = level === 4 ? "h4" : "h3";
  return (
    <section className="course-group">
      <H>
        <button type="button" className="domain-head" aria-expanded={open} aria-controls={id} onClick={onToggle}>
          <span className="chev" aria-hidden="true">{open ? "▾" : "▸"}</span>
          <span className="grow">{title}</span>
          {meta !== undefined && <span className="muted small">{meta}</span>}
        </button>
      </H>
      {open && <div id={id} className="course-body">{children}</div>}
    </section>
  );
}

/** An element id made from a group's name. */
export const groupId = (prefix: string, name: string) => `${prefix}-${name.replace(/\W+/g, "-")}`;
