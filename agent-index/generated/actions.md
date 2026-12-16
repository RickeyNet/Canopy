# Reducer actions

Generated. Defined in `src/core/data.ts` (`reducer`). Dispatched from:

| Action | Dispatched in |
|---|---|
| `addEntry` | `src/ui/components/LogModal.tsx` |
| `editEntry` | `src/ui/components/LogModal.tsx` |
| `deleteEntry` | `src/ui/screens/History.tsx` |
| `addEntries` | `src/ui/screens/Sources.tsx` |
| `setConfidence` | `src/ui/components/LogModal.tsx`, `src/ui/components/QuizPanel.tsx`, `src/ui/screens/Blueprint.tsx` |
| `upsertSource` | `src/ui/screens/Sources.tsx` |
| `deleteSource` | `src/ui/screens/Sources.tsx` |
| `setTrack` | `src/ui/screens/Settings.tsx` |
| `setSettings` | `src/ui/components/FocusMusicPlayer.tsx`, `src/ui/components/SpotifyShortcuts.tsx`, `src/ui/screens/Help.tsx`, `src/ui/screens/Settings.tsx`, `src/ui/useUpdates.ts` |
| `ensureQuests` | `src/ui/state.tsx` |
| `setEarned` | `src/ui/components/DegreeParts.tsx`, `src/ui/screens/Profile.tsx` |
| `markRenewed` | `src/ui/components/CertRenewal.tsx` |
| `removeRenewal` | `src/ui/components/CertRenewal.tsx` |
| `logCe` | `src/ui/components/CertRenewal.tsx` |
| `deleteCe` | `src/ui/components/CertRenewal.tsx` |
| `setActiveGoal` | `src/ui/screens/GoalPlaceholder.tsx` |
| `markGoalPassed` | `src/ui/screens/Profile.tsx` |
| `startCert` | `src/ui/components/Catalog.tsx`, `src/ui/screens/Profile.tsx` |
| `startCourse` | `src/ui/components/Catalog.tsx`, `src/ui/components/TrackCards.tsx`, `src/ui/screens/Profile.tsx` |
| `startPath` | `src/ui/components/Catalog.tsx` |
| `finishCourse` | (core only) |
| `tickChapter` | `src/ui/components/CourseChaptersDialog.tsx`, `src/ui/components/TrackCards.tsx`, `src/ui/screens/Blueprint.tsx` |
| `tickLesson` | `src/ui/screens/Blueprint.tsx` |
| `setLessonStep` | `src/ui/screens/Blueprint.tsx` |
| `setActiveTracks` | `src/ui/screens/Profile.tsx` |
| `viewTrack` | `src/ui/components/Catalog.tsx`, `src/ui/screens/Skills.tsx`, `src/ui/screens/Today.tsx` |
| `addSourceFromSuggestion` | `src/ui/screens/Sources.tsx` |
| `upsertProject` | `src/ui/screens/Work.tsx` |
| `upsertTask` | `src/ui/screens/Work.tsx` |
| `upsertTodo` | `src/ui/screens/Personal.tsx` |
| `deleteTodo` | `src/ui/screens/Personal.tsx` |
| `addFocusSession` | (core only) |
| `addBreak` | (core only) |
| `setFocus` | `src/ui/screens/Settings.tsx` |
| `setExercise` | `src/ui/screens/Settings.tsx` |
| `setAiModel` | `src/ui/screens/Settings.tsx` |
| `focusTimer` | `src/ui/components/FocusMini.tsx`, `src/ui/focusRunner.ts`, `src/ui/screens/Focus.tsx` |
| `answerPrompt` | `src/ui/components/FocusMini.tsx`, `src/ui/screens/Focus.tsx` |
| `addPack` | `src/ui/components/CertPacksCard.tsx` |
| `updateCourse` | (core only) |
| `deletePack` | `src/ui/components/CertPacksCard.tsx` |
| `startDegree` | `src/ui/components/DegreeProfileCard.tsx` |
| `setDegreeCourse` | `src/ui/screens/Degree.tsx` |
| `upsertDegreeTerm` | `src/ui/screens/Degree.tsx` |
| `deleteDegreeTerm` | `src/ui/screens/Degree.tsx` |
| `setDegreeTarget` | `src/ui/screens/Degree.tsx` |
| `switchDegree` | `src/ui/components/DegreeProfileCard.tsx` |
| `setActiveDegree` | `src/ui/components/DegreeProfileCard.tsx` |
| `addDegreePack` | `src/ui/components/CertPacksCard.tsx`, `src/ui/components/CustomDegreeDialog.tsx`, `src/ui/components/DegreePlanImport.tsx` |
| `addProcedure` | `src/ui/screens/Procedures.tsx` |
| `addProcedureFolder` | `src/ui/screens/Procedures.tsx` |
| `deleteProcedureFolder` | `src/ui/screens/Procedures.tsx` |
| `toggleProcedureView` | `src/ui/components/ProcedureRunner.tsx`, `src/ui/screens/Procedures.tsx` |
| `renameProcedure` | `src/ui/screens/Procedures.tsx` |
| `deleteProcedure` | `src/ui/screens/Procedures.tsx` |
| `checkStep` | `src/ui/components/ProcedureRunner.tsx` |
| `resetProcedure` | `src/ui/components/ProcedureRunner.tsx` |
| `finishTest` | `src/ui/components/QuizPanel.tsx` |
| `saveSetupDraft` | `src/ui/screens/Setup.tsx` |
| `saveOpenTest` | `src/ui/components/QuizPanel.tsx` |
| `discardOpenTest` | `src/ui/components/QuizPanel.tsx` |
| `replaceAll` | `src/ui/screens/Settings.tsx`, `src/ui/state.tsx` |
