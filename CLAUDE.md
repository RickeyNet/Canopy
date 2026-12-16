# Canopy

Read `agent-index/README.md` first: it maps tasks to files and recipes. Grep
`agent-index/generated/` to find code before opening files. Rules and gotchas:
`agent-index/conventions.md`.

- Commit only when the user explicitly asks for a commit. Push only when the user explicitly asks for a push.
- `src/core/` stays pure TypeScript (no Tauri/React imports) and every rule change there gets a Vitest test.
- Before reporting: `npm test`, `npx tsc --noEmit`, then `npm run index` to refresh the generated maps.
