# Conventions and gotchas

## Rules

- **Commit only when the user explicitly asks for a commit. Push only when the user explicitly asks for a push.** If changes remain uncommitted, end the report with a suggested commit message.
- `src/core/**` is pure: no `@tauri-apps/*`, no `src/platform/**`, no React. It is what ports to mobile.
- Game state is derived. Never store XP, level, streak or quest completion; compute it from
  `entries`, `confidence` and `quests` so edits and deletes stay consistent.
- Work tasks: the next-task pick and per-task minutes are in `core/work.ts`; minutes are derived from completed work
  rounds. Neither projects nor tasks can be deleted; projects can be archived.
- **Cert expiry** (`core/renewal.ts`) is derived, never stored: `certExpiry` reads `EarnedCert.on`, `renewals`
  (Mark renewed days) and `ce` (logged CE credits) plus the pack's `renewal` block (`validityYears`, `null` = never
  expires; `ceCredits`; `renewedBy` / `renewedByHigher`; `ceFrom` credits per pack passed). Each renewal starts a new
  cycle from its day; another cert's pass or credits count only while the cert is active, a Mark renewed always.
  Renewals and CE credits pay **no** XP, and an expired cert keeps its trophy. `markGoalPassed` on an already-earned
  cert adds a renewal (the first earned day stays); `setEarned` keeps renewals and CE. Amber under `WARN_DAYS` (180),
  red when expired; Today's banner within `BANNER_DAYS` (90). Renewal rules come from each vendor's policy page,
  fetched by script (URLs in the packs' `renewal.policyUrl`), never memory.
- Achievements (`core/achievements.ts`) are derived on every render, never stored, and award **no** XP; `xp.ts` never
  imports them. The popup (`components/AchievementUnlocked.tsx`) announces only what unlocks while the app is open; each achievement's pixel creature is in `ui/achievementSprites.ts`.
- Confidence changes award **no** XP (anti-farming). XP comes from logged minutes, finished quests and
  trophies only.
- Onboarding progress: ratings are `ConfidenceEvent.baseline` (`computePace` doesn't count one made in the last week
  as a gain), and the latest practice exam is a 0-minute backfill entry (`xp.ts` pays a 0-minute entry no score bonus).
- **Tracks:** every entry, rating, quest and source carries `trackId`; subtopic ids (`"1.1"`) repeat across
  packs, so always filter by track (`trackEntries`, `trackSources`, `confidenceAt(data, trackId, ...)`).
  Core functions take the pack and track explicitly; never `data.tracks[0]`, and never assume one active track
  or that a track is a cert (`isCoursePack`). Screens about the viewed track use `useGoal()`.
  `editEntry` keeps an entry's original `trackId`; History lists only the viewed track's sessions.
- Imported packs live in `AppData.customPacks`, never in module state: look packs up with
  `loadPack(id, data.customPacks)` / `listPacks(data.customPacks)`. Without the second argument only bundled packs
  are found. `checkPack` guards import and load; `packDeleteBlock` guards delete.
- XP, level and streak are the user's, across all tracks. The daily per-type minute cap is shared by all
  tracks, and at most `MAX_QUESTS_XP_PER_DAY` (3) finished quests pay a day (`paidQuests`), since a track made
  active later in the day adds its quests then.
- Trophies: `trophyXp` = 500 per **distinct** earned pack plus each derived trophy (`DERIVED` in `paths.ts`).
  Toggling earned, or passing the same cert twice, never stacks. Earned certs don't pre-fill confidence.
  Courses are never "earned": `courseTrophyXp` = 250 per distinct course pack with a track whose every chapter is ticked.
- **Several active tracks (v4):** `Profile.activeTrackIds` (Today's order) and `viewTrackId` (the "Viewing" track:
  `activeTrack()` and `useGoal()` return it, cert or course; narrow with `isCoursePack`, or `useCertGoal()` for
  score charts). Today, the Log dialog and Focus take any active track from `useApp().active`; pass `trackId` to
  `openLog`, or it opens on `lastUsedTrack` (the last one logged). `markGoalPassed` earns the
  viewed cert and takes it off the active tracks (none left: the shell shows Setup/Profile); the track and its
  history stay. `setActiveGoal` reuses the pack's track and swaps it in for the viewed one (one active track:
  switching goals as before). `startCert` / `startCourse` / `startPath` add at the end of the active tracks.
- **Course packs** (`kind: "course"`, `core/courses.ts`): `subtopics` are chapters in order, `domains` the course's
  parts with equal weights. A course track's progress is `chaptersDone` (chapter -> day); ticking pays no XP, has no
  confidence, exam date or pace, and "Done up to" / a path's earlier courses tick chapters without log entries.
  A path's next course: `nextInPath` (a finished course's card); in a list of every track use `pathOfferOn`, which
  offers it on one course only.
  Lessons of kind `optional-project` (Mimo) are never needed for a chapter and are done only when ticked themselves:
  use `requiredLessons`, and give `lessonDone` the lesson, not its id. Mimo packs are written by `tools/mimo-packs.mjs`.
  Course chapters never get `WEAK_BONUS`. Quests: 3 a day across the active tracks (`questSlots`), a course's
  chapter quest needs a session on that chapter that day.
- **Degrees** (`core/degree.ts`, `core/packs/degrees.ts`): `DegreePack` (`kind: "degree"`) is not a `Pack`: never put
  one in `PACKS`, `customPacks`, `listPacks` or `CertTrack`. Read with `isDegreePack`, `findDegree(id, data.customDegrees)`,
  `listDegrees`; `validatePack` takes any kind. Tracks are `AppData.degrees` (`DegreeTrack`: course code -> state,
  `"not-started"` never stored; terms of six months from `start`; `targetDate`), the pursued one is `profile.degreeId`.
  Progress, term progress, next course, on-time pace and `carryOver` are derived, never stored. Courses of two programs
  match by code, then exact title; `switchDegree` copies done courses to the new program's track (with `via` = the
  first code when it changes) and keeps the old track; nothing deletes a degree track. Passing a course whose guide
  names a cert only *offers* `setEarned` (`certOffers`, `CertOfferDialog`); the reducer never marks it. XP:
  `degreeTrophyXp` in `xp.ts`, 100 XP per 3 CUs per distinct passed course (school + `via ?? code`), never for
  transferred or in-progress courses, never stacking across tracks. A degree alone counts as "pursuing" in `App.tsx`
  (`DEGREE_ONLY` screens: Today, Learn > Degree) but has no log, quests or coach.
- **Custom courses** (`core/customCourse.ts`): a course pack in `customPacks`, built from a pasted chapter list. An edit
  (`updateCourse`) keeps a chapter's id while its name is unchanged and never reuses an id the data still points at, so
  ids are not positions (Blueprint numbers custom chapters by position). Only one-part custom courses are editable.
- Dates in core are local calendar days (`Day` = `"YYYY-MM-DD"`, `localDay()`). Use `daysBetween` / `addDays`
  from `core/dates.ts`, never millisecond math, as that breaks across DST.
- Timestamps (`at`) are ISO strings; compare with `Date.parse`, not string order.
- Backfill entries (`backfill: true`) count for coverage and XP, never for streaks, quests or daily caps.
  LogModal marks any session dated before yesterday as backfill, so backdating can't repair streaks.
- Anti-farming: the raise-weak quest needs the topic studied that day; it never makes a streak day on its
  own; the practice-exam bonus compares to the best previous score per source.
- Storage: saves are serialized (`AppStorage.save` chains); today's backup is written once (start-of-day
  state); the app flushes on window close (`onCloseRequested`, needs `core:window:allow-destroy`).
  If loading fails the app shows an error and never autosaves over the file.
- `migrate()` filters malformed records (unknown pack, entry type, bad dates). Add a validator when you add a field.
  Prefer repairing a field over dropping a record that owns history (a track with a bad `examDate` keeps
  the track). v1 files (SCOR only) migrate with SCOR active; v1 entries/sources with no known track
  are re-homed onto it. v2 files gain the v3 lists and settings. v2/v3 `activeTrackId` becomes `activeTrackIds: [id]` and
  `viewTrackId` (v4). Storage keeps the original once as `backups/pre-v2-<ts>.json` (from v1), `pre-v3-<ts>.json`
  (from v2) or `pre-v4-<ts>.json` (from v3).
- Settings are repaired by `settingsOf` on load and on `setSettings`; focus ranges are `FOCUS_LIMITS`.
  Nested settings change through `setFocus`, `setExercise` and `setAiModel`.
- Focus timer: state lives in `AppData.focusRun` and changes only through `focusTimer` (reducer runs `runCommand`
  on the current state) and `answerPrompt`. Round-end notifications come from the Rust clock (`schedule_notices`
  in `lib.rs`, fed by `useFocusRunner`), never from webview timers, which are throttled while minimised.
- In-app updates: the updater plugin reads `latest.json` from the newest **published** release (drafts and
  pre-releases are invisible). `release.yml` signs with the `TAURI_SIGNING_PRIVATE_KEY` secret and writes `latest.json`
  itself (`tools/updater-json.mjs`) from the renamed `.sig` files; local builds make no update files. Never commit the
  private key; changing `plugins.updater.pubkey` strands every installed copy.
- Releases are manual only (`release.yml`, Run workflow on the default branch). `tools/release.mjs` prepares all
  five version files and moves the changelog's `## Unreleased` section; keep that heading. Changes open a release PR.
  Merge it after checks, then start a new run to tag and build the reviewed commit. CI never builds a release.
- API keys never touch `AppData`, exports or logs. They live in the OS keychain, one entry per provider
  (`<provider>-api-key`, `src-tauri/src/lib.rs`).
- AI calls go through `complete` in `src/platform/ai.ts`, never a provider module directly. A new provider adds a
  case there and in `aiReady`, plus a row in Settings' `PROVIDERS`; errors are `CoachError` with a shared `kind`.
- OpenAI and Grok share `src/platform/openaiCompatible.ts` (model lists, base URLs, Responses API, error mapping).
  Vendor error text never reaches the message: it can quote part of the key. xAI answers a wrong key with HTTP 400.
- Claude subscription: `src-tauri/src/claude_code.rs` runs `claude -p` (prompt on stdin, no tools, `--safe-mode`,
  temp folder, 120 s). Never `--bare`: it skips the subscription sign-in.
- A prompt may carry one picture (`complete`'s `image`; Claude Code takes it as a `stream-json` message on stdin).
  Send one only when the user presses a button that names the provider.
- Degree plan import (`core/degreeImport.ts`): text from every format and AI replies share `finishRows`'s checks; an AI
  reading of a file's text flags codes not in that text. Files are read in the webview from `<input type="file">` (no fs
  scope) by `platform/planFile.ts` (pdf.js with no font/cMap URLs, so nothing is fetched); only the text is kept, in the
  pack's `sourceNote` (`MAX_SOURCE_NOTE`). Term headings become `term` numbers, every heading the `area`; `elective` is
  a `DegreeCourse` flag. Custom degrees export/import through Settings → Packs (`readAnyPackFile`, `checkDegreeFile`).
- Score-report import (`core/scoreReport.ts`): pasted text and AI replies share one set of checks; categories match
  domains by number, never by name. `LogEntry.score` from a report is on the pack's `scoreScale`.
- Exam readiness (`core/readiness.ts`) is derived on every render (ratings, quiz entries weighted by `LogEntry.questions`
  and recency, the latest practice exam per domain, by domain weight). Only `CertTrack.readinessCheck` is stored: the
  reducer rewrites it (`recheck`) when a practice exam is added, edited or deleted, from the latest scored one
  (`latestCheck`); its `offset` shifts ratings and quiz accuracy, within `MAX_OFFSET`. Today's cert card shows it and
  "Confidence N% of target" (the old pace readiness); the coach context has both.
- Practice tests (`core/testSession.ts`): the AI writes questions only; `validateQuestions` drops any without 4 distinct
  choices, a valid answer, an explanation and a `whyWrong` per wrong choice, and shuffles choices (whyWrong moves with
  its choice). Submit dispatches `finishTest`: one quiz entry per topic (`quizEntries`), the session kept in
  `testHistory` (last `MAX_TEST_HISTORY`, History's Review test) and its stems in `recentStems[trackId]` (left out of the
  next prompt). Prompt templates live in `QUIZ_TEMPLATES` (`aiContext.ts`); the user's edits in `settings.quizTemplates`;
  the reply format is always appended. Claude Code takes a longer `timeoutMs` (up to 600 s) for these.
- AI is optional. Every AI failure is caught as `CoachError` and shown on the coach card and quiz panel (and by Test connection in Settings) only.
- Default model `claude-opus-5-5`; Settings offers Sonnet 5.5 / Haiku 5.5. Opus/Sonnet send
  `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`); Haiku does not support it.
- Look: "terminal, but readable" (CP-13). All colours, fonts and spacing are tokens in `src/ui/theme.css`;
  the WCAG AA contrast of each text pair is in its header comment, per theme, so re-measure when you change a colour.
  Nine themes (`THEMES` in core/types): each `data-theme` block sets the same colour tokens; App puts
  `settings.theme` on the root element, and canvas code that reads tokens must redraw when it changes.
  Links use `--link` (the accent except in netrunner and synthwave; ghost underlines them via `--link-line`).
  `daylight` is light: anything that darkens or lightens (scrim, shadow, hover, rain) is a token, never a literal.
  One `--accent` per theme; `--good` aliases it; amber `--warn` / red `--bad` only for warnings and errors.
  Monospace (`--font-mono`) for numbers, labels and headings, sans for sentences. `.pill` = `[BRACKETED]` tag.
- Window frame: `settings.windowFrame` ("retro" default / "standard"). The window starts undecorated with no shadow
  (`tauri.conf.json`), square corners come from `set_square_corners` in `lib.rs`, and `components/WindowFrame.tsx`
  wraps the whole app (loading and error screens too) and calls `platform/windowFrame.ts`. Frame colours are
  `color-mix()` tokens in `theme.css`; anything `position: fixed` must stay below `--frame-top`. Tauri's `isFocused`
  and `onFocusChanged` report false while the webview has the keyboard, so focus is read from both.
- Dropdowns, comboboxes and dates use `Select`, `Combobox` and `DatePicker` on the shared `Popover`
  (`components/`; lists also share `Listbox`), never a native `<select>`, `<datalist>` or date input
  (`tests/ui/nativeControls.test.ts`). A dialog's Tab trap must skip disabled buttons (`button:not(:disabled)`).
- Date fields use `components/DatePicker.tsx` (value `YYYY-MM-DD` or `""`, `clearable` for optional ones), never a native date input.
- Charts are hand-written SVG (no chart library), shaped by pure core functions (`examChart`, `lineRuns`):
  theme tokens only, one series per chart in `--accent`, one tab stop with arrow keys between points, and a table
  with the same numbers (`components/ScoreTrend.tsx`).
- The activity heatmap (`core/activity.ts`, `components/ActivityHeatmap.tsx`) counts every track: study minutes
  are non-backfill entries (study focus rounds log one, so never add study sessions too), work minutes completed
  work rounds. Its `.heat-0..4` steps mix `--accent` into `--surface`.
- Decorative motion (matrix rain, blinking cursor) runs only when the shell has `.anim`:
  `settings.backgroundAnimation` (default true, repaired to true if not a boolean) and no
  `prefers-reduced-motion`. The rain sits in the sidebar's empty space, ~11 fps, paused while the window is hidden.
- Procedures (`core/procedures.ts`, `screens/Procedures.tsx`, `components/ProcedureRunner.tsx`) are work material:
  never put them in an AI prompt, a log or an error message, never execute anything in them, and they earn no XP.
  `.docx` is turned into Markdown so both formats share one step rule; `source` keeps the imported text/XML for
  re-parsing. Render their Markdown only through `components/Markdown.tsx` (no raw HTML, images or in-window links).
- Fireworks (`settings.celebrate`): `core/celebrate.ts` says which actions celebrate and how big; `ui/fireworks.ts`
  draws one full-window show at a time (a glow under reduced motion). A UI action that completes something is sent
  with `useCelebrate()` instead of `dispatch`; the reducer never fires, and load, import, undo, edit and delete
  don't celebrate. A project has no done state: moving its last open task to done counts as completing it.
- Tips: the how-to line under each tab and sub-tab title is `components/Tip.tsx`, all wording in `ui/tips.ts`, shown
  while `settings.showTips` (sidebar "Hide tips" / "Show tips"). A new tab or sub-tab gets one.
- Copy: verb-first buttons ("Log session", "Delete session"), no "OK/Submit". Destructive actions confirm
  in a dialog that names the thing.

- Starting tracks: Learn > Start something (`screens/Start.tsx`) and Profile (`components/StartTracks.tsx`) both render
  `components/Catalog.tsx` (groups from `core/catalog.ts`, trophy how-to text in `TROPHY_HOW` in `paths.ts`); its start
  dialogs (`StartCertDialog`, also the skill tree's) are the only ones. Collapsible groups are `components/CollapsibleGroup.tsx`.
- Skill tree certs (`certBranches` in `core/skillTree.ts`): a branch per `VENDORS` entry, certs in breadth-first
  `PATHS` order from `STARTING_CERTS`, `DERIVED` trophies as capstones last. State: earned > active (an active track)
  > suggested (`suggestNext`, shipped) > not started; progress = topics at the track's target confidence. Only active
  certs get domain leaves, so cert positions move when a cert is started (course positions never do).
- Navigation (`src/App.tsx`): `Screen` is what a link opens (`go(s)`), a tab or a Learn/Work sub-tab (`LEARN`, `WORK`;
  Skill tree is `"skills"`, the Work screen is `"tasks"`). Each tab's last sub-tab is React state, never saved data.
  Without a goal only the screens in `NO_GOAL` render (others show Setup) and Learn lists only Skill tree and Start something.
  Sub-tabs are `components/SubTabs.tsx`; labels are nouns.

## Gotchas

- **Renaming IDs loses data.** The Tauri `identifier` (`com.skilltree.app`) names the data folder and
  `KEY_SERVICE = "skilltree"` (`src-tauri/src/lib.rs`) names the keychain entry; changing either orphans saved data
  and API keys, so both keep the old "skilltree" names after the rename to Canopy. App icons are generated from `public/canopy.svg` with `npx tauri icon public/canopy.svg`
  (then delete the `android/`, `ios/` and `64x64.png` outputs).

- **cargo isn't on PATH in new shells** after the rustup install: prefix
  `$env:Path += ";$env:USERPROFILE\.cargo\bin"` (PowerShell).
- `keyring` is pinned to v3: v4 renamed its feature flags.
- Tauri fs access is scoped to `$APPDATA` in `src-tauri/capabilities/default.json`. Export/import paths
  come from the dialog plugin, which grants scope for the picked file. Don't widen fs scope to `**`.
- HTTP plugin is allowed only for `https://api.anthropic.com/*`, `https://api.openai.com/*`, `https://api.x.ai/*` and
  `https://api.github.com/repos/RickeyNet/Canopy/releases` (release notes; no query string needed).
- Help (`screens/Help.tsx`) is not a sidebar tab: the sidebar's ? button or F1. Its guide bundles `docs/wiki/*.md`
  (the one part of `docs/` that git keeps; page order in `core/wiki.ts`, links between pages by file name) and its
  offline release notes are the root `CHANGELOG.md`. Update both when behaviour they describe changes.
- Today's quests are generated once and stored (`ensureQuests`), so label changes in `generateQuests`
  show from the next day.
- Vite warns the bundle is >500 kB (Anthropic SDK). Harmless for a desktop app.
- The SCOR pack is blueprint **v2.0** (Cisco PDF dated 2026-01). v1.1 content (e.g. the old Content
  Security domain) is not in it.
- Cisco exam-topic PDF URLs don't follow one pattern (CCNA `200-301_CCNA_v2.0_Exam_Topics_PDF.pdf`,
  ENCOR `350-401-ENCORE-v1.2.pdf`); a missing file returns 403, not 404.
- CCNP Enterprise concentration PDFs (read 2026-12-13): ENAUTO's current one is `300-435-ENAUTO_v2.0.pdf` (the older
  `-v1.1` still answers 200). Some PDFs misnumber rows (ENSDWI prints 3.5 apart from its text, ENSLD puts
  telemetry's 5.4.a/b under 5.3): keep the PDF's row order and check `pdftotext -layout`. Boson sells an ExSim only
  for ENARSI; the others' practice exam is the one in the CBT Nuggets course.
- CompTIA cert pages link the objectives PDF only for some exams. All of them are in CompTIA's public "Exam
  Objectives" library: POST `{"page_size":200,"collection_guids":["b9074fb6207711f08b1d2e4ad712ca04"]}` to
  `https://lecbyo.collections.cmp.optimizely.com/api/library-collection/b9074fb6207711f08b1d2e4ad712ca04/assets`
  (skip `DRAFT` files); that lists language folders, so add `"parent_folder_guid":"2a70b8b8b73211efa5af0e74405497f0"`
  for the English PDFs. The library also holds retired and not-yet-launched codes: the code on the cert's comptia.org
  page is the current one. Their bullets nest up to five levels and the glyphs differ per PDF (`-enc UTF-8`); parse
  `pdftotext -raw` and read weights with `-table`. pdftotext drops some PDFs' non-breaking hyphen
  ("Softwaredefined"), and a few bullets are split over two lines in the PDF itself: compare with `-layout`.
- HPE Aruba Networking exam objectives have no PDF: the datacard page (`certification-learning.hpe.com/tr/datacard/exam/<code>`)
  is a script-built page whose "download" makes a PDF in the browser. Its data is HPE's own API: POST
  `{"id":"HPE6-A85","language":null,"isEmployee":false}` to `https://certification-learning.hpe.com/tr/api/published/exam`
  (`objectives[].sectionObjectives` HTML, `percentOf`, `passingScore`, `launchDate`); `/tr/api/published/certification`
  gives a cert's exams and recommended course. Current exam codes: POST to `/tr/api/exams/list` (Networking technology
  `3addabae-547b-4ae6-98fa-f2af1efc24ba`). The packs' version is the datacard's launch month (HPE prints none).
- Hack The Box publishes no objectives document or weights: each cert page
  (`academy.hackthebox.com/preview/certifications/htb-certified-<name>`, no login) lists the required job-role-path
  modules (`module__card-title`), and each module's `/course/preview/<module>` page (links are on the
  `/path/preview/<path>` page) lists its sections (`span.section-title`). Packs: domain = module, topic = section,
  equal whole-number weights with the remainder on the first modules, version = the year the page shows.
- A new scroll container (`overflow: auto`) must be added to the `position: relative` list near the top of
  `theme.css`. Otherwise `.sr-only` labels inside it are placed against the page and stretch it past the window,
  which shows a second, unstyled scrollbar. `html, body` are `overflow: hidden` as a backstop.
- `GoalPlaceholder.tsx` is unused since Setup replaced it (left in place).
