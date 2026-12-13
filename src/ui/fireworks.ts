/**
 * Full-window fireworks in the current theme's colours, or a still glow under reduced motion. They never take input,
 * stay below the title bar and remove themselves. Only one show runs at a time.
 */
import { SHOWS, type Celebration, type Show } from "../core/celebrate";

const TOKENS = ["--accent", "--link", "--warn", "--text"];
const GLOW_MS = 1200;
/** Share of each rocket's life spent climbing. */
const RISE = 0.3;

let running: { el: HTMLElement; bursts: number } | undefined;
let waiting: Celebration | undefined;

export function celebrate(kind: Celebration): void {
  // Nothing draws while the window is hidden (a round can end then): keep the biggest for when it shows again.
  if (document.hidden) {
    if (!waiting) document.addEventListener("visibilitychange", playWaiting);
    if (!waiting || SHOWS[kind].bursts > SHOWS[waiting].bursts) waiting = kind;
    return;
  }
  const show = SHOWS[kind];
  // Rapid completions don't stack: the running show covers them unless this one is bigger.
  if (running?.el.isConnected && running.bursts >= show.bursts) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    // Procedure steps and the done banner glow themselves (ProcedureRunner).
    if (kind !== "step" && kind !== "procedure") glow(show);
  } else fireworks(show);
}

function playWaiting(): void {
  if (document.hidden) return;
  document.removeEventListener("visibilitychange", playWaiting);
  const kind = waiting;
  waiting = undefined;
  if (kind) celebrate(kind);
}

/** Put the layer on screen in place of any running one, and take it away after `ms`. */
function mount(el: HTMLElement, bursts: number, ms: number): void {
  running?.el.remove();
  running = { el, bursts };
  el.setAttribute("aria-hidden", "true");
  // Inside the window frame, so `--frame-top` applies.
  (document.querySelector(".frame") ?? document.body).appendChild(el);
  window.setTimeout(() => el.remove(), ms);
}

function glow(show: Show): void {
  const el = document.createElement("div");
  el.className = "firework firework-glow";
  mount(el, show.bursts, GLOW_MS);
}

function fireworks(show: Show): void {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.className = "firework";
  // Frames stop while the window is hidden, so a timeout removes it too.
  mount(canvas, show.bursts, show.ms + 200);
  const { width, height } = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.scale(scale, scale);
  // Read on every show, so a theme change applies straight away.
  const style = getComputedStyle(document.documentElement);
  const colours = TOKENS.map((t) => style.getPropertyValue(t).trim()).filter(Boolean);
  const reach = Math.max(width / 5, height / 3);
  // Rockets take evenly spaced columns, in shuffled order, so the bursts cover the whole window.
  const columns = Array.from({ length: show.bursts }, (_, i) => i).sort(() => Math.random() - 0.5);
  const life = show.ms * 0.7;
  const rockets = columns.map((column, i) => {
    const x = ((column + 0.2 + Math.random() * 0.6) / show.bursts) * width;
    const y = height * (i % 2 ? 0.45 + Math.random() * 0.2 : 0.15 + Math.random() * 0.2);
    return {
      x, y, from: x + (Math.random() - 0.5) * width * 0.1, delay: (i / show.bursts) * (show.ms - life),
      sparks: Array.from({ length: show.sparks }, (_, j) => {
        const angle = Math.random() * Math.PI * 2;
        const far = reach * (0.3 + Math.random() * 0.7);
        return { dx: Math.cos(angle) * far, dy: Math.sin(angle) * far, colour: colours[(column + (j % 2)) % colours.length] };
      }),
    };
  });
  const line = (colour: string, from: [number, number], to: [number, number]) => {
    ctx.strokeStyle = colour;
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.lineTo(...to);
    ctx.stroke();
  };
  const start = performance.now();
  const frame = (now: number) => {
    const elapsed = now - start;
    if (elapsed >= show.ms || !canvas.isConnected) return canvas.remove();
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    for (const r of rockets) {
      const t = (elapsed - r.delay) / life;
      if (t < 0 || t > 1) continue;
      if (t < RISE) {
        // Climbing from the bottom edge, slowing towards the top.
        const at = (u: number): [number, number] => {
          const eased = 1 - (1 - u) * (1 - u);
          return [r.from + (r.x - r.from) * eased, height + (r.y - height) * eased];
        };
        const u = t / RISE;
        ctx.globalAlpha = 1;
        line(colours[0], at(Math.max(0, u - 0.18)), at(u));
        continue;
      }
      const u = (t - RISE) / (1 - RISE);
      ctx.globalAlpha = 1 - u * u;
      for (const s of r.sparks) {
        const at = (v: number): [number, number] => {
          const out = 1 - (1 - v) ** 3;
          return [r.x + s.dx * out, r.y + s.dy * out + height * 0.15 * v * v];
        };
        line(s.colour, at(Math.max(0, u - 0.1)), at(u));
      }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
