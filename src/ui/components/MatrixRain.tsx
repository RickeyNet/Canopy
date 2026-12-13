import { useEffect, useRef, useState } from "react";
import type { Theme } from "../../core/types";

const GLYPHS = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉ0123456789ABCDEF<>/{}";
const CELL = 14;      // px per glyph column/row
const FRAME_MS = 90;  // ~11 fps: slow drift, well under 2% CPU on a small canvas

/** True while the OS asks for reduced motion; follows changes live. */
export function usePrefersReducedMotion(): boolean {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduce, setReduce] = useState(() => typeof matchMedia === "function" && matchMedia(query).matches);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia(query);
    const on = () => setReduce(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduce;
}

/**
 * Decorative falling-glyph canvas for the sidebar's empty space. Never placed behind readable text.
 * Draws only while visible: stops when the window is hidden and redraws nothing when unmounted.
 * The caller mounts it only when Settings → Background animation is on and reduced motion is off.
 */
export function MatrixRain({ theme }: { theme: Theme }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx) return;
    const css = getComputedStyle(document.documentElement);
    const accent = css.getPropertyValue("--accent").trim() || "#3ddc84";
    const bg = css.getPropertyValue("--surface").trim() || "#0f1512";
    const font = css.getPropertyValue("--font-mono").trim() || "monospace";

    let drops: number[] = [];
    let timer: number | undefined;

    const resize = () => {
      const w = Math.max(1, wrap.clientWidth);
      const h = Math.max(1, wrap.clientHeight);
      canvas.width = w;
      canvas.height = h;
      const cols = Math.ceil(w / CELL);
      drops = Array.from({ length: cols }, (_, i) => drops[i] ?? Math.floor(Math.random() * -(h / CELL)));
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
    };

    const draw = () => {
      const { width: w, height: h } = canvas;
      ctx.globalAlpha = 0.18; // fade previous frames into a short trail
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      ctx.fillStyle = accent;
      ctx.font = `12px ${font}`;
      for (let i = 0; i < drops.length; i++) {
        const y = drops[i] * CELL;
        if (y >= 0) ctx.fillText(GLYPHS[(Math.random() * GLYPHS.length) | 0], i * CELL, y);
        drops[i] = y > h && Math.random() > 0.96 ? 0 : drops[i] + 1;
      }
    };

    const start = () => {
      if (timer === undefined && !document.hidden) timer = window.setInterval(draw, FRAME_MS);
    };
    const stop = () => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [theme]); // re-read --accent and --surface when the theme changes

  return (
    <div className="rain" ref={wrapRef} aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  );
}
