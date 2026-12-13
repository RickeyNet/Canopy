---
name: add-screen
description: Use when adding or changing a Skilltree screen, dialog, card or component in src/ui.
---

# Add or change UI

1. Screens live in `src/ui/screens/`, registered in `src/App.tsx`: a sidebar tab in `SCREENS`, or a sub-tab in
   `LEARN` / `WORK` (order = object order).
2. Read state and derived values from `src/ui/state.tsx`. `useApp()`: `data`, `goal` (the viewed `{track, pack}`, null when no
   track is active), `active` (every active track, Today's order), `xp`, `level`, `streak`, `xpMap`, `today`,
   `dispatch`, `openLog(prefill)` (give it a `trackId`). Screens about the viewed track use `useGoal()`, which adds
   `track` and `pack`, a cert or a course (the shell only renders them when a track is active). Compute pace and
   ranking where they are shown.
   Pass `track.id` to core functions and put it on new confidence events.
   Need a new derived value? Add it to `useDerived` and compute it with a pure function in `src/core/` (tested).
3. Change data only through `dispatch(action)`; see `agent-index/generated/actions.md`.
4. Styling ("terminal, but readable"): `src/ui/theme.css` tokens only: `--s1..--s6` spacing, `--bg`,
   `--surface`, `--surface-2`, `--border` (hairlines), `--border-strong` (edges of inputs and toggles, >= 3:1),
   `--text`, `--muted`, `--accent` (set by the theme), `--link`, `--good` (= accent), `--warn` (amber/yellow), `--bad` (red),
   `--font-sans`, `--font-mono`. Every text/background pair must meet WCAG AA (4.5:1; the pairs are listed at
   the top of `theme.css`); body text stays `--text`, never the accent. Check every theme.
   - `--accent` only for XP, progress bars, focus, primary buttons, active nav and links. Amber/red only
     for warnings and errors. No gradients on surfaces, no glass, no extra glow: glow is reserved for the XP bar
     (`.bar.xp-bar`) and the XP gain (`.xp-pop`).
   - Monospace for numbers, ids, labels, XP, times and headings (`.mono`, `.num`, `.label`, `h1-h3` already
     are); the sans stack for sentences and topic text. Weights 400/500/600 only; no text under 12px.
   - Status tags are `.pill`, which renders as `[UPPERCASE]` brackets (no rounded pill). Page titles get the
     `>_` prompt from `.page-head h1` automatically.
   - Decorative motion (matrix rain `MatrixRain.tsx`, the blinking nav cursor) only under the shell's `.anim`
     class: Settings "Background animation" on and no `prefers-reduced-motion`. Never put it behind text.
   Reuse `.card`, `.btn`, `.btn.primary`, `.btn.danger`, `.pill`, `.bar`, `.form-row`, `.banner`, `.overlay` + `.dialog`.
5. UX rules: every input has a visible `<span class="label">`; buttons start with a verb; destructive actions
   confirm in a dialog naming the item; dialogs trap focus, close on Esc and restore focus (copy `LogModal.tsx`);
   keyboard shortcuts ignore typing in inputs (see `App.tsx`).
6. `npx tsc --noEmit`, then see it running: `.claude/skills/run-skilltree/SKILL.md`. Then `npm run index`.
