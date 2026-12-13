import type { MouseEvent, ReactNode } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import icon from "../../../src-tauri/icons/32x32.png";

const Glyph = ({ children }: { children: ReactNode }) => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">{children}</svg>
);
const box = { fill: "none", stroke: "currentColor" };

/** The retro title bar. Dragging it moves the window and double-clicking maximises (Tauri's drag region). */
export function TitleBar({ maximized, focused }: { maximized: boolean; focused: boolean }) {
  const win = getCurrentWindow();
  const maxName = maximized ? "Restore" : "Maximise";
  // A mouse click doesn't keep focus, so no ring is left behind after minimising or maximising; keyboard use does.
  const run = (action: () => Promise<void>) => (e: MouseEvent<HTMLButtonElement>) => {
    if (e.detail > 0) e.currentTarget.blur();
    void action();
  };
  return (
    <header className={`titlebar${focused ? "" : " inactive"}`}>
      <div className="titlebar-name" data-tauri-drag-region>
        <img src={icon} alt="" width="16" height="16" />
        <span>Skilltree</span>
      </div>
      <button type="button" className="titlebar-btn" aria-label="Minimise window" title="Minimise" onClick={run(() => win.minimize())}>
        <Glyph><path d="M2 8h6v2H2z" /></Glyph>
      </button>
      <button type="button" className="titlebar-btn" aria-label={`${maxName} window`} title={maxName} onClick={run(() => win.toggleMaximize())}>
        <Glyph>
          {maximized
            ? <><path {...box} d="M4.5 3V1.5h6v6H9M1.5 4.5h6v6h-6z" /><path d="M4 1h7v2H4zM1 4h7v2H1z" /></>
            : <><path {...box} d="M1.5 1.5h9v9h-9z" /><path d="M1 1h10v3H1z" /></>}
        </Glyph>
      </button>
      <button type="button" className="titlebar-btn close" aria-label="Close window" title="Close (Alt+F4)" onClick={run(() => win.close())}>
        <Glyph><path d="M2 2h2l2 2 2-2h2v1L8 5v2l2 2v1H8L6 8l-2 2H2V9l2-2V5L2 3z" /></Glyph>
      </button>
    </header>
  );
}
