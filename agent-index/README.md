# Canopy agent index

A map of the code for coding agents. Read this file first (it is short), then
only what your task needs. Grep `generated/`; do not read it whole.

## How to use it

1. Find your task in **Where to start**. Open the recipe it names.
2. To find *where* something is, grep `generated/` before opening source:
   `rg -n "computePace" agent-index/generated/`.
3. Read [conventions.md](conventions.md): the rules and gotchas that cost time.
4. Trust the code over the index when they disagree, and fix the index.
5. Before reporting: `npm test`, `npx tsc --noEmit`, `npm run index`.

## Canopy in one paragraph

Local-only Tauri 2 desktop app: a gamified **learning hub** for IT certs, coding courses (Python, Go,
TypeScript, JavaScript, React, HTML, CSS) and a **college degree** (every WGU School of Technology program
bundled, 15 bachelor's and 12 master's, one pack per track; any school as a custom degree) side by side. Bundled: cert packs, and course packs for boot.dev,
freeCodeCamp, Mimo and CBT Nuggets (see `generated/packs.md`); the user adds other courses from a pasted chapter list. First run
is a stepped onboarding with nothing preselected: vendors and course platforms pursued, certs held (trophies, +500 XP
each), certs being studied (zero or more), courses being taken, then where they are on each pick (ratings, latest practice exam, exam date, chapters done), one at a time and skippable.
**Several tracks are active at once**: Today shows a card for each, the **Viewing** select at the top of Learn picks the one
Blueprint, History and Sources show, and the Skill tree draws the courses and, per vendor, the certs (earned,
studying, suggested, not started). A cert track has
ratings, exam date and pace; a course track has ticked chapters and a +250 XP trophy when all are done. Every track
keeps its entries, ratings, quests and sources, so making one inactive loses nothing.
A degree is a third pack kind kept out of the cert/course `Pack` union: a `DegreeTrack` per program (course statuses,
six-month terms, target date), one pursued at a time (`profile.degreeId`), shown as Today's degree card, Learn > Degree,
a skill-tree branch and Profile's Degree card (switch programs: passed courses that carry over stay passed, the old
track is kept).
The sidebar has six tabs (`SCREENS` in `src/App.tsx`): Today, Focus, **Learn** (sub-tabs Skill tree, Start something, Degree, Blueprint,
Sources, History), **Work** (sub-tabs Tasks, Procedures, Personal), Profile, Settings.
React 19 + TypeScript + Vite UI. All rules
(XP, levels, streaks, quests, next-step ranking, exam pace, AI prompt context)
are pure TypeScript in `src/core/` with Vitest tests in `tests/`; nothing there
may import Tauri. `src/platform/` holds adapters: file storage with atomic
writes and 7 daily backups (`storage.ts` + `tauriFs.ts`), the API keys in the OS
keychain via Rust commands (`secrets.ts` -> `src-tauri/src/lib.rs`), and the AI
providers behind `ai.ts` (`claude.ts`: official SDK over Tauri's HTTP plugin;
`claudeCode.ts` -> `src-tauri/src/claude_code.rs`: the local `claude` CLI;
`openaiCompatible.ts`: OpenAI and xAI Grok through the `openai` SDK). UI state is
one `useReducer` in `src/ui/state.tsx`, autosaved 500 ms after each change;
screens about the viewed track read its pack and track from `useGoal()`; Today, the Log dialog and Focus take any
active track (`useApp().active`).
XP, level, streak and quest progress are **derived from the log on every
render**, never stored. Data: `%APPDATA%\com.skilltree.app\data.json`.

## Where to start

| Task | Read | Recipe |
|------|------|--------|
| Add a cert / exam blueprint or a course pack, or pack import/export | `src/core/packs/` (courses in `courses.ts`; the user's own in `src/core/customCourse.ts` + `CustomCourseDialog.tsx`), `src/ui/components/CertPacksCard.tsx`, `generated/packs.md` | [add-cert-pack](../.claude/skills/add-cert-pack/SKILL.md) |
| College degrees: degree packs, course statuses, terms, on-time pace, program comparison and switching, custom degrees | `src/core/degree.ts`, `src/core/packs/degrees.ts` (+ `wgu-*.json`, built by `tools/wgu-degrees.mjs`), `src/core/customDegree.ts`, `src/ui/screens/Degree.tsx`, `src/ui/components/{DegreeParts,DegreeCard,DegreeProfileCard,CustomDegreeDialog}.tsx`, `tests/core/degree.test.ts` | [add-cert-pack](../.claude/skills/add-cert-pack/SKILL.md) (Degree packs) |
| Cert paths, "suggested next", derived trophies (CCNP Security, CCNP Enterprise) | `src/core/paths.ts`, `tests/core/paths.test.ts` | [add-cert-pack](../.claude/skills/add-cert-pack/SKILL.md) (step 4) |
| Onboarding (first run, `Setup.tsx`), Profile, goal switching, "I passed", the Start something catalog | `src/core/onboarding.ts` (steps shown, what Start dispatches), `src/core/catalog.ts`, `src/ui/components/Catalog.tsx`, `src/ui/screens/{Setup,Profile,Start}.tsx`, `src/ui/components/ProgressStep.tsx`, `src/App.tsx`, actions `setEarned`/`setActiveGoal`/`startCert`/`markGoalPassed` | [add-screen](../.claude/skills/add-screen/SKILL.md) |
| Cert expiry and renewal (CE credits, Mark renewed, Today's banner, skill-tree status) | `src/core/renewal.ts`, `CertPack.renewal` in `src/core/types.ts`, `src/ui/components/CertRenewal.tsx`, actions `markRenewed`/`removeRenewal`/`logCe`/`deleteCe`, `tests/core/renewal.test.ts` | [add-cert-pack](../.claude/skills/add-cert-pack/SKILL.md) (renewal block) |
| Focus countdown and offline music | `src/ui/{focusRunner.ts,screens/Focus.tsx}`, `src/ui/components/{FocusClock,FocusMini,FocusMusicPlayer}.tsx`, `src/core/focusMusic.ts`, `public/music/`, credits in `docs/wiki/Focus-timer-and-work.md` | - |
| Personal (home to-dos; Work > Personal) | `src/core/personal.ts`, `src/ui/screens/Personal.tsx`, actions `upsertTodo`/`deleteTodo` | [add-screen](../.claude/skills/add-screen/SKILL.md) |
| Skill tree (Learn > Skill tree; `Skills.tsx`) | `src/core/skillTree.ts` (skill and vendor branches, cert path order and states, layout, arrow keys), `src/ui/screens/Skills.tsx`, `src/ui/components/CourseChaptersDialog.tsx` | [add-screen](../.claude/skills/add-screen/SKILL.md) |
| Change XP, levels, streak, quests, ranking or pace rules | `src/core/{xp,streak,quests,nextSteps}.ts`, `generated/tests.md` | [change-game-rules](../.claude/skills/change-game-rules/SKILL.md) |
| Add or change a screen, tab, sub-tab, modal or component | `src/ui/`, `src/App.tsx`, `src/ui/theme.css` | [add-screen](../.claude/skills/add-screen/SKILL.md) |
| Add a field to saved data | `src/core/types.ts`, `src/core/data.ts` (`migrate`, `reducer`), `generated/actions.md` | [change-game-rules](../.claude/skills/change-game-rules/SKILL.md) (data section) |
| AI coach prompts, model, errors | `src/core/aiContext.ts`, `src/platform/{ai,claude,claudeCode,openaiCompatible}.ts`, `src-tauri/src/claude_code.rs`, `src/ui/components/{CoachCard,QuizPanel}.tsx` | - |
| Practice tests (question checks, shuffle, answer/flag/submit, scoring, saved reviews, prompt templates) | `src/core/testSession.ts`, `quizPlan`/`practiceTestPrompt`/`QUIZ_TEMPLATES` in `src/core/aiContext.ts`, `src/ui/components/QuizPanel.tsx`, `tests/core/testSession.test.ts` | [change-game-rules](../.claude/skills/change-game-rules/SKILL.md) |
| Procedure import, folder browsing and runner (.md / .docx) | `src/core/{procedures,procedureFolder}.ts`, `src/platform/{docx,procedureFolder}.ts`, `src/ui/screens/Procedures.tsx`, `src/ui/components/ProcedureRunner.tsx` | - |
| Fireworks on completions | `src/core/celebrate.ts`, `src/ui/useCelebrate.ts`, `src/ui/fireworks.ts` | - |
| Degree plan import (PDF, .docx, .xlsx, CSV, text, photo -> review -> custom degree) | `src/core/degreeImport.ts` (parsers, AI reply checks, `buildImportedDegree`), `src/platform/planFile.ts` (pdf.js, JSZip), `src/ui/components/DegreePlanImport.tsx`, `tests/core/degreeImport.test.ts` | - |
| Exam readiness meter (estimate, band, certainty, topics holding it back, practice-exam suggestion, correction after an exam) | `src/core/readiness.ts`, `CertTrack.readinessCheck`, `recheck` in `src/core/data.ts`, `src/ui/components/Readiness.tsx`, `tests/core/readiness.test.ts`, `docs/wiki/Exam-readiness.md` | [change-game-rules](../.claude/skills/change-game-rules/SKILL.md) |
| Import a practice-exam score report (text or screenshot) | `src/core/scoreReport.ts`, `src/ui/components/ScoreReportImport.tsx` | - |
| Boson / CBT Nuggets / other study sources | `src/core/sources.ts`, `src/ui/screens/Sources.tsx` | - |
| Run the app and see a change working | - | [run-canopy](../.claude/skills/run-canopy/SKILL.md) |
| CI, releases, installer names, signing | `.github/workflows/{ci,release}.yml`, `tools/{release,name-installers,check-version}.mjs`, `DEVELOPMENT.md` "Building and releasing" | - |
| In-app updates (GitHub Releases, latest.json, updater key) | `src/core/update.ts` (state, version compare), `src/platform/updater.ts`, `tools/updater-json.mjs`, `src-tauri/tauri.updater.conf.json`, `DEVELOPMENT.md` "In-app updates" | - |
| Help screen, release notes, in-app wiki (`docs/wiki/`), issue forms | `src/ui/screens/Help.tsx`, `src/ui/useUpdates.ts`, `src/core/{wiki,releases}.ts`, `src/platform/releases.ts`, `CHANGELOG.md`, `tests/core/help.test.ts` | [add-screen](../.claude/skills/add-screen/SKILL.md) |
| Design intent, goals, non-goals | `docs/specs/design.md` (local only, gitignored) | - |

## Generated maps (grep these)

Written by `npm run index` (`tools/build-agent-index.mjs`); `npm run index -- --check` fails when stale.

| Path | Answers |
|------|---------|
| [generated/files.md](generated/files.md) | What each source file is for and what it exports, with line numbers |
| [generated/actions.md](generated/actions.md) | Every reducer action and which UI files dispatch it |
| [generated/tests.md](generated/tests.md) | Which test file covers which behavior |
| [generated/packs.md](generated/packs.md) | Bundled cert, course and degree packs, versions, topic, chapter and course counts |
