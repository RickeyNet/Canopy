---
name: add-cert-pack
description: Use when adding a certification or exam blueprint to Skilltree (e.g. a CCNP Security specialization like SISE/SVPN, CCNA, Security+), a coding course pack (boot.dev, freeCodeCamp, Mimo) or a college degree program (WGU), or updating a pack to a new blueprint version, course outline or catalog.
---

# Add or update a cert or course pack

The shipped packs are listed in `agent-index/generated/packs.md`. A pack is one exam blueprint; the user studies it on a
**track** (`CertTrack`, id = pack id) and progress is per track, so subtopic ids may repeat across packs.
A course pack (`kind: "course"`) is one coding course; see [Course packs](#course-packs).

## Custom pack (no code change)

For a pack only this user needs (their own course, a vendor exam not shipped yet). It is imported in the app, not
added to the repo; anything meant to ship follows the numbered steps below.

1. Settings → Packs → **Export** the closest pack as a starting file.
2. Edit the JSON: a new `id` (letters, numbers, dots, dashes, underscores; not a built-in id or one already
   imported), `name`, `examCode`, `domains` (weights above 0, summing to 100), `subtopics` (each in a listed domain,
   every domain with at least one), `officialUrl` (https), `retrieved`. `vendor` and `level` must be values the app
   knows (step 2 below). The same rule on sources applies: official documents only, never memory.
3. Settings → Packs → **Import pack**. Every problem is listed; fix them and import again.
4. Set it as the goal (Profile → Study another cert, or the setup page).

Imported packs are stored in `data.json` (`customPacks`), so backups and data export carry them, and show as
**Custom**. They can't be edited in place, and can only be deleted while no track or earned cert uses them, so
check the file before studying it. A new version of a pack in use needs a new id (a new track). If a later app
version ships a pack with the same id, the built-in one takes over. Checks: `checkPack` in
`src/core/packs/index.ts`, `tests/core/customPacks.test.ts`.

## Bundled cert pack

1. **Get the official topic list.** Fetch the vendor's current exam-topics PDF/page. Never write topics or
   weights from memory or third-party sites. If a fetch returns raw PDF bytes, Read the saved PDF file. If the
   document is gated (form, login, 403), stop and ask the user to save it to `docs/sources/<exam-code>.pdf`.
   Parse the text by script (`pdftotext -raw` or `-layout`), not by hand.
2. Create `src/core/packs/<id>.json` (id `<short>-<exam-code>`, like `sise-300-715`), shape = `CertPack` in
   `src/core/types.ts`:
   - `name`, `examCode`, `blueprintVersion` (the version the vendor prints; UI shows `v{blueprintVersion}`).
   - `vendor`: `"CompTIA" | "Cisco" | "AWS"` (add to `VENDORS` in `types.ts` for a new vendor).
   - `level`: `"foundational" | "associate" | "professional"`.
   - `scoreScale`: practice-exam scale (Cisco/Boson and AWS 1000, CompTIA 900); `passingScore` only when the
     vendor publishes one (Cisco doesn't).
   - `officialUrl` (https, the document you read) and `retrieved` (YYYY-MM-DD).
   - `renewal` (required for bundled packs, optional for custom ones; `validatePack` checks it): read the vendor's
     recertification policy page **by script**, never memory, and fill `validityYears` (`null` when it never expires),
     `ceCredits` (credits that renew it in one cycle), `renewedBy` (pack ids whose pass renews it fully: a higher cert
     the vendor says renews it), `renewedByHigher` (any higher-level cert of the vendor renews it, e.g. AWS
     Cloud Practitioner), `ceFrom` (pack id -> credits its pass grants, e.g. a Cisco concentration exam = 40), a
     one-line `note` on how to renew, `policyUrl`, `retrieved`. Policy pages read 2026-12-12: Cisco
     `cisco.com/site/us/en/learn/training-certifications/certifications/recertification/` (send `curl/8` as the user
     agent: a browser one gets 403) and its CE "qualifying options" page (CE per exam); CompTIA
     `comptia.org/en-us/resources/ce/learn/` (CEUs per cert, "renewing multiple certifications"); AWS
     `aws.amazon.com/certification/recertification/`; Palo Alto Networks the certification FAQ PDF (2 years, higher
     cert in the same track renews); HPE Aruba Networking `/tr/technical-certifications/keep-current` (strings from
     POST `/tr/api/resource/getStrings`) and the FAQ (POST `/tr/api/list/faqs`); Hack The Box each cert page ("no
     expiration date"). When a new pack renews older ones, add it to their `renewedBy` too.
   - `domains`: `{ id: "1", name, weight }`; weights must sum to 100.
   - `subtopics`: leaf items only, ids as the vendor numbers them (`"2.3"`), text verbatim. Vendor sub-bullets
     go in `details: string[]` (Cisco lettered items `2.3.a` without the letter; CompTIA bullets; AWS
     `"Knowledge of: ..."` / `"Skills in: ..."`). The quiz prompt sends them; the coach context does not.
   - `suggestedSources`: `{ name, kind, url }` for one-click add on Sources, at least one `practice-exam`.
     Cisco: Boson ExSim + CBT Nuggets; CompTIA: Professor Messer + Jason Dion; AWS: Tutorials Dojo, Adrian
     Cantrill, AWS Skill Builder; HPE Aruba Networking: the HPE training course, HPE Press study guide, HPE Press
     practice tests; Hack The Box: the HTB Academy job-role path (course) and HTB Labs (practice-exam). Names must be unique in the pack (`addSourceFromSuggestion` matches by name).
3. Register it in `src/core/packs/index.ts` (`PACKS`).
4. **Paths** (`src/core/paths.ts`): add it to `PATHS` (what to study after it, and as a target of the certs it
   follows), to `STARTING_CERTS` if it needs nothing earned first, and to `KNOWN_CERTS` (display name).
   Certs that make a combined cert go in `DERIVED`: `from` all required, `anyOf` at least one (SCOR + any
   CCNP Security concentration = CCNP Security, +500 XP trophy; a new concentration goes in
   `CCNP_SECURITY_CONCENTRATIONS`).
   A path target that isn't shipped yet shows as "coming later": give it a `KNOWN_CERTS` name.
5. Tests: `tests/core/renewal.test.ts` checks every bundled cert has a valid `renewal` (update its pack count) and
   holds a case per vendor rule; add one when a pack brings a new rule. In `tests/core/packs.test.ts`, `validatePack(loadPack(id))` is `[]`, domain count and weights, topic
   count per domain, and `details` where the document has sub-bullets. In `tests/core/paths.test.ts`, update the
   "ships exactly N packs" test and add a `suggestNext` case for the new pack.
6. Updating an existing pack's version: keep ids stable where topics carry over; removed ids leave old
   confidence events orphaned (harmless, ignored). Update `retrieved`. Mention topic changes to the user.
   A new exam code is a new pack id (a new track), not an edit: users keep their old progress.
7. `npm test`, `npx tsc --noEmit`, `npm run index` (refreshes `generated/packs.md`).

## Course packs

Shape = `CoursePack` in `src/core/types.ts`: no vendor, level, exam code, version or score scale.

1. **Read the outline from the platform only**: its own public page or official public repository, fetched by
   script. Never memory or third-party lists. If it can't be fetched (login, app-only, blocked), skip the course and
   add a manual check. Chapter names verbatim, platform's order, even odd ones (boot.dev's project courses have one
   chapter called "Placeholder").
   - **boot.dev**: the course page (`/courses/<slug>`) and path page (`/paths/backend?tech=python-golang`) embed
     JSON in `<script id="__NUXT_DATA__">` (a flat array; numbers inside objects and arrays are indexes into it,
     and `["Reactive", i]`-style wrappers point at `i`). Course: `data.<slug>.course.chapters[].title`. Path:
     `data.backend-python-golang.courses[]` (in order, with chapters).
   - **freeCodeCamp**: `github.com/freeCodeCamp/freeCodeCamp`, pinned to a commit.
     `curriculum/structure/superblocks/<superblock>.json` has `chapters[].modules[]`; names are in
     `client/i18n/locales/english/intro.json` under `<superblock>.chapters` / `.modules`. A part is an fcc chapter,
     a chapter is a module (never individual steps); skip `comingSoon`. The current certifications are those in
     `SuperBlockStage.Core` in `packages/shared/src/config/curriculum.ts`. Last read at commit `0916ba0e7aefd329cffdbd90a541bd1c2529123e`.
   - **Mimo**: the headings under "Learn Python in N easy steps" on `mimo.org/courses/learn-python`.
2. Create `src/core/packs/<id>.json` (`bootdev-<slug>`, `fcc-<name>`, `mimo-<slug>`):
   - `name`: `"<platform>: <course title>"` (lists show it without the platform beside it).
   - `platform`, `skills` (lower case; `python`, `go`, `typescript`, `javascript`, `react`, `html`, `css` are the
     skill tree's branches), `officialUrl` (the course page), `retrieved`.
   - `path`: `{ id, name, order }` only for courses in a path; `order` counts from 1.
   - `domains`: the course's parts with equal weights summing to 100 (one domain, weight 100, when it has none).
   - `subtopics`: chapters in course order (ids `"1"`, `"2"`, or `"<part>.<n>"` with parts).
   - `suggestedSources`: one `{ name, kind: "course", url }` pointing at the course page.
3. Register it in `src/core/packs/courses.ts` (path courses in path order). Courses don't go in `paths.ts`.
4. Tests: add `[id, chapters, first, last]` to `SOURCE` in `tests/core/coursePacks.test.ts`, checked against the
   source.
5. Updating a course: a track's ticks are stored by subtopic id, so keep each surviving chapter's id when chapters
   are added, removed or moved (ids need not stay consecutive). A new certification version (`v9` to `v10`) is a new
   pack id.
6. `npm test`, `npx tsc --noEmit`, `npm run index`.

## Degree packs

A degree pack (`kind: "degree"`, `DegreePack` in `src/core/types.ts`) is one college program: `school`, `name`,
`programCode`, `catalogVersion`, `catalogDate`, `totalCUs` (the courses' sum), `officialUrl` (the program guide),
`programUrl`, `catalogUrl`, `retrieved`, and `courses[]` of `{ code, title, cus, term, area, cert? }` in the guide's
standard-path order. It is **not** in the `Pack` union and not in `PACKS`: degree packs are registered in
`src/core/packs/degrees.ts` (`DEGREE_PACKS`), read with `isDegreePack` / `findDegree` / `listDegrees(data.customDegrees)`,
and checked by `validatePack` (which calls `degreeErrors`). Cert and course code never sees one.

1. **WGU**: run `node tools/wgu-degrees.mjs [retrieved-day]` (needs `pdftotext` and `curl`; wgu.edu answers Node's own
   fetch with 406). It reads WGU's own documents only:
   - the newest Institutional Catalog PDF (linked from `wgu.edu/about/institutional-catalog.html`; the tool names it
     in `CATALOG`): each program's table "CCN Course Number Course Description CUs Term" gives the course code, title,
     CUs and standard-path term, ending in `<CODE> <version> Total CUs: N`;
   - each program's Program Guidebook PDF (`/content/dam/wgu-65-assets/western-governors/documents/program-guides/information-technology/<CODE>.pdf`,
     linked from the program page's `/program-guide.html`): the header (`Program Code`, `Catalog Version`,
     `Published Date`), the "Areas of Study" section (a course's area = the heading line before its title; read from
     `pdftotext -layout`, as `-raw` puts some guides' sections out of order; guides print "Al" for "AI") and the
     "Certifications" section ("The course X has alignment with/to (the) Y"), and the "Standard Path for ..." table's
     "Total CUs N" (or, where a guide prints no total, the sum of its rows), which must equal the catalog table's.
   The programs are every table in the catalog's School of Technology section (paired with its table of contents);
   the pack name is the catalog's "Bachelor/Master of Science, ..." heading; each specialization or track has its own
   program code, table and guide, so each is its own pack. Certificates are left out (no program guide, not degrees).
   The guides have no course codes, so codes come from the catalog (`GUIDE_TITLES` maps the rare title the guide
   words differently). The B.S. Cybersecurity, B.S. AI Security and M.S. Cybersecurity guides have a Certifications
   section (read 2026-12-13). A cert maps to bundled cert packs through `CERT_PACKS` in the tool (`cert.packIds`);
   passing the course then *offers* `setEarned` for them, never silently. Quirks (2026-12-13): the MSCSUG guide PDF
   has no text layer (no areas of study); the M.S. Data Analytics guides have no published date (no `catalogDate`).
   A new WGU program: add its page to `PAGES` in the tool (the run stops on a catalog program it has no page for) and
   its JSON to `DEGREE_PACKS`. If a guide is gated, stop and ask the user to save the PDF to `docs/sources/<CODE>.pdf`.
2. Another school: read its own catalog or degree-plan page by script, never memory or third-party sites, and write
   the JSON the same way (`officialUrl` https).
3. Tests: `tests/core/degree.test.ts` checks each bundled program (`validatePack` is `[]`, course count, total CUs,
   catalog version, first and last rows, certs, the pack count, codes that carry over between programs). Update them with
   the numbers the tool prints. Onboarding and Profile list programs with `groupDegrees` (school, then `degreeLevel`
   read from the name, with a search box), so a new program needs no UI change.
4. A new catalog version keeps course codes, so tracks keep their states (`degreeTracksOf` drops states of codes a
   program no longer has). Mention removed or renamed courses to the user.
5. Custom degrees (any school) need no code change: Profile → Add a custom degree (or onboarding's degree step), a
   pasted list of `code, title, credits` per line (`core/customDegree.ts`). They are stored in `AppData.customDegrees`.
6. `npm test`, `npx tsc --noEmit`, `npm run index`.
