import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { WindowFrame as Frame } from "../../core/types";
import { applyWindowFrame } from "../../platform/windowFrame";
import { TitleBar } from "./TitleBar";

const SetFrame = createContext<(f: Frame) => void>(() => {});

/** Tells the window which frame the saved setting asks for. */
export function useWindowFrame(frame: Frame) {
  const set = useContext(SetFrame);
  useLayoutEffect(() => set(frame), [set, frame]);
}

/**
 * Wraps the whole app, loading and error screens included, so the window always has a way to be closed.
 * The window starts undecorated (tauri.conf.json), so the retro frame shows until the setting is loaded.
 */
export function WindowFrame({ children }: { children: ReactNode }) {
  const [frame, setFrame] = useState<Frame>();
  const [maximized, setMaximized] = useState(false);
  const [pageFocused, setPageFocused] = useState(false);
  const [windowFocused, setWindowFocused] = useState(false);
  const retro = frame !== "standard";

  useEffect(() => {
    if (frame) void applyWindowFrame(frame);
  }, [frame]);

  useEffect(() => {
    const win = getCurrentWindow();
    const read = () => void win.isMaximized().then(setMaximized);
    read();
    const resized = win.onResized(read);
    return () => void resized.then((stop) => stop());
  }, []);

  // Focused means the window or the webview inside it has the keyboard. Tauri reports false while the webview
  // has it, and the webview knows nothing when only the window has it (as right after launch), so ask both.
  useEffect(() => {
    const win = getCurrentWindow();
    const update = () => setPageFocused(document.hasFocus());
    update();
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    void win.isFocused().then(setWindowFocused);
    const changed = win.onFocusChanged((e) => setWindowFocused(e.payload));
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
      void changed.then((stop) => stop());
    };
  }, []);

  return (
    <SetFrame.Provider value={setFrame}>
      <div className={`frame${retro ? " retro" : ""}${maximized ? " maximized" : ""}`}>
        {retro && <TitleBar maximized={maximized} focused={pageFocused || windowFocused} />}
        <div className="frame-body">{children}</div>
      </div>
    </SetFrame.Provider>
  );
}
