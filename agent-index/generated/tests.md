# Tests

Generated. Run all: `npm test`. One file: `npx vitest run <path>`.

## `tests/core/achievements.test.ts`

- **achievements**
  - all start locked on empty data, with unique ids
  - first entry: any logged session, backfill included
  - every domain: a logged topic in each domain of one track's pack
  - all confident: every subtopic's current rating is 4 or more
  - passing practice exam: a score at or above the pack's passing score
  - passing practice exam: stays locked when the pack publishes no passing score
  - first round: a completed focus round of any kind
  - 100 rounds: completed rounds only
  - 50 hours: minutes of completed rounds
  - 8 glasses of water: on one local day
  - first project done: a project with tasks, all of them done
  - 50 tasks done
  - no achievement changes total XP
- **newlyUnlocked**
  - lists what is unlocked now and wasn't seen before

## `tests/core/activity.test.ts`

- **dailyMinutes**
  - adds study entries of every track and completed work rounds per local day
  - leaves out backfill entries, as streaks do
  - leaves out unfinished and free rounds, and doesn't count a study round twice
  - picks the minutes of one mode
- **heatWeeks**
  - is 53 Sunday-first weeks ending with today's, with no future days
- **heatLevel**
  - steps at 1, 30, 60 and 120 minutes

## `tests/core/aiContext.test.ts`

- **buildCoachContext**
  - includes every domain and days to exam
  - excludes notes unless enabled
- **non-SCOR pack (Security+)**
  - coach context names the pack and every domain, none of SCOR's
  - practice-test prompt carries the pack, the topic and its sub-points

## `tests/core/catalog.test.ts`

- **matchesQuery**
  - matches every word in any order, case ignored; empty matches all
- **certCatalog**
  - groups certs by vendor in VENDORS order
  - marks studying, earned and available certs
  - puts CCNP Security under Cisco with how to earn it and its parts, SCOR first
  - says how to earn every derived trophy
  - calls a trophy earned once its parts are
  - narrows by search, keeping a trophy when one of its parts matches
- **courseCatalog**
  - groups courses and paths by platform and marks studying and finished courses
  - narrows by search

## `tests/core/celebrate.test.ts`

- **celebrationFor**
  - celebrates a logged session, but not an edit, delete, load or undo
  - celebrates a chapter tick and a passed cert, not an untick
  - celebrates a degree course moving to passed, not a new day on a passed one or another status
  - celebrates each procedure step, bigger for the last, not an uncheck
  - celebrates a task moving to done, and more when it was the project's last
  - celebrates a to-do being checked off, not a new, edited or unchecked one
  - celebrates a ticked lesson, and a chapter when it was the chapter's last; not unticks
  - celebrates a cert ticked as earned, not unticking it or changing its day
  - celebrates a finished focus round and an exercise done, not skips or rounds that ran out before the app started
  - uses the bigger quest show when the action finishes a daily quest
- **the celebrate setting**
  - carries over the old procedure-steps choice and drops the old name

## `tests/core/coursePacks.test.ts`

- **bundled course packs**
  - ships exactly these
  - has a lesson count for every Mimo pack
  - number a Mimo guided project's parts
  - list lessons only for freeCodeCamp and Mimo
  - record where and when they were read, and suggest the course page
  - make the four boot.dev paths, the Go path keeping its id
  - have a pack for every course in boot.dev's catalog
  - put the boot.dev courses in their paths, all but the single courses
  - ship a CBT Nuggets course only for an exam with a bundled cert pack, named after the course
  - tags the skills they teach

## `tests/core/courses.test.ts`

- **schema v4 migration**
  - makes the old active track the only active one and the one viewed, keeping everything else
  - a v3 file with no goal, or a goal whose track is gone, has no active track
  - repairs a v4 profile: unknown and repeated ids dropped, a viewed track that isn't active falls back
  - keeps a course track and its custom course, dropping only bad chapter ticks; a course is never 'earned'
- **pack validation for both kinds**
  - the test course and every bundled pack are valid
  - a cert still needs its cert fields
  - a course needs a known platform, skills, a whole path order and equal parts summing to 100
  - three equal parts may round to 33.34 + 33.33 + 33.33
  - a public platform's course needs an https URL; Mimo and Custom courses may have none
  - imports a course file as a clean copy, and refuses a junk kind
  - imports an older course file with one \
  - an imported course is saved, survives a reload and works as a track
- **course progress and next chapter**
  - counts ticked chapters and finds the first unticked one in order
  - tickChapter ticks, unticks and re-ticks; only known chapters of course tracks
- **Done up to**
  - ticks every chapter before and including it on that day, with no log entries and no XP
  - keeps earlier ticks' days, and none or an unknown chapter ticks nothing
  - starting a course again picks up its track and adds the new ticks
  - startCourse ignores cert and unknown packs
- **course paths**
  - lists a path's courses in path order
  - started on its third course: the first two are finished, earning their trophies once
  - without a course, starts the first unfinished one
  - finishing a course offers the next unfinished one in its path
  - lists that offer on one course only: the finished one closest before it
- **a course in several paths**
  - lists each path with its own courses in its own order
  - starting a path partway finishes only the courses before it in that path
  - offers the next course in the path the user follows: most tracked courses, a tie to the first listed
  - lists an offer on the finished course closest before it in the followed path
- **the course trophy**
  - pays COURSE_TROPHY_XP once when every chapter is ticked, and goes with an untick
  - two finished tracks of one course still pay once; a course can't be marked earned
- **quests across active tracks**
  - 3 a day in all: one per track in Today's order, round-robin
  - with 5 tracks, three get one each and the turn moves on every day so all get quests
  - one active cert track gets its three usual quests, as before
  - two tracks: 2 and 1; three: one each; five: three of them; quests are added once a day
  - switching goals mid-day gives the new track its quests and keeps the old ones
  - a cert within two weeks of its exam takes the whole day, with targets that grow as the exam nears
  - setting an exam date mid-day re-plans the day, keeping quests already started
  - a course's quests: a chapter needs a session on it that day, so Done-up-to ticks never count
- **active and viewed tracks**
  - viewTrack picks an active track; setActiveTracks orders them and keeps a still-active view
  - setActiveGoal swaps the viewed track for the new one and leaves other active tracks alone
  - markGoalPassed takes the passed cert off the active tracks and views the next one; a course can't be passed
- **AI context for a course track**
  - names the course, platform, skills, chapters done and next, and the log; never confidence or exam pace
  - names the path and says when the course is finished
  - the coach and quiz prompts speak of a course, not an exam

## `tests/core/customCourse.test.ts`

- **parsing the pasted chapter list**
  - takes one chapter per line, trims them and drops blank lines
  - names each repeated chapter once, ignoring capitals and spacing
  - asks for at least one chapter
- **skills**
  - joins the picked ones with the typed ones, lower case and once each
  - refuses a course with no skill, and a skill that can't be a tag
- **building a custom course**
  - is a valid one-part course on every platform, with chapters in order
  - asks for a name and reports it together with the other problems
  - gets an id no other pack has, whatever the name
  - is saved in customPacks, survives a reload, and its exported file imports again
- **editing a custom course**
  - keeps the ticks of chapters whose names are unchanged, wherever they move
  - drops the tick of a renamed chapter and never gives its id to another
  - does not reuse an id that a logged session still points at
  - counts the ticked chapters an edit would lose
  - keeps the pack id when renamed
  - only changes a custom course that is already there, and only to a valid one
  - is offered for one-part custom courses only
- **deleting a custom course**
  - is blocked while a track uses it and allowed before it is started

## `tests/core/customPacks.test.ts`

- **pack import validation**
  - accepts an exported pack with a new id and name, byte order mark or not
  - keeps only known fields
  - rejects bad weights
  - rejects duplicate domain and topic ids
  - shows an id clash together with the weight and duplicate errors
  - rejects a bundled id
  - rejects the id of a custom pack already imported
  - reports every problem at once, in words, without throwing
  - rejects ids that are not plain, and bad suggested sources
  - every bundled pack passes the import checks apart from its id
- **custom packs in saved data**
  - old data has none
  - are listed and found beside the bundled ones
  - are not added twice or over a bundled id
  - work as a goal and survive a reload with their track and trophy
  - drops a saved pack that is broken or takes a bundled id
- **deleting a custom pack**
  - is allowed when nothing uses it
  - is refused while a track uses it, naming the track
  - is refused while marked as earned
  - is refused for a bundled pack

## `tests/core/data.test.ts`

- **data**
  - imports a folder once, keeps note and run state on reload, and removes only the chosen subtree
  - defaults: no goal, no tracks, no sources
  - migrates a v1 file to the current version with SCOR as the active goal and nothing earned
  - v1 file with missing fields still gets the SCOR track and its seeded sources
  - shows tips by default, keeps them hidden once turned off and repairs a bad value
  - background animation defaults on, keeps an explicit off, and repairs a non-boolean
  - migrate rejects garbage and unknown versions
  - migrate drops malformed records instead of crashing later
  - v2 migrate drops unknown earned packs, bad dates and a dangling active goal
  - reducer add/edit/delete entries keeps derived XP consistent
  - addEntry remembers last type and minutes
  - ensureQuests adds today's quests once per track
  - addEntries replaces entries with the same id (re-running a backfill)
  - setTrack updates a track, or adds it when missing
- **goals and earned certs**
  - setActiveGoal creates the track once and switching back loses nothing
  - setActiveGoal ignores unknown packs
  - setEarned adds, updates and removes an earned cert; unknown packs are ignored
  - earned certs award trophy XP once, derived, and toggling can't farm it
  - markGoalPassed earns the active goal, clears it and keeps its track and history
  - addSourceFromSuggestion adds the pack's suggested source to the track, once
  - v1 migration keeps entries and sources whose track id is missing or unknown, on the SCOR track
  - v1 migration keeps the user's track id when it isn't \
  - migrate keeps a track with a bad exam date or missing target, dropping only the bad field
  - editEntry never moves an entry to another track
  - passing, re-studying and passing again, or toggling earned, never awards a trophy twice
  - replaceAll with duplicate earned certs still counts each trophy once
- **schema v3**
  - migrates a v2 file to v3: history kept, empty lists, Design defaults, aiModel moved
  - a v3 file round-trips with its projects, tasks, sessions and breaks
  - an unknown theme or provider falls back to the default, on load and on change
  - a file from before the window frame setting gets the retro frame; a chosen or bad value is handled
  - remembers focus music and volume, defaulting to silence for unknown tracks
  - keeps timer following opt-in and remembers the choice without saving playback
  - remembers Windows media and only keeps valid, unique Spotify playlist shortcuts
  - repairs bad focus, exercise and model settings
  - drops unusable work records and repairs the rest
  - upsertProject adds, renames and archives; a blank name is ignored
  - upsertTask adds, edits and moves; needs a title and a known project
  - addFocusSession records a round once per id and leaves XP to the log
  - addBreak appends done and skipped prompts; an invalid one is ignored
  - setFocus changes only the given numbers, clamped to their ranges
  - setExercise changes one exercise's reps or switch
  - setAiModel keeps a model per provider, so switching back loses nothing
- **saved focus timer**
  - a v2 file, or a v3 file saved before the timer was kept, starts idle with no prompt
  - keeps a running round and its prompt across a save and load
  - turns a malformed round into idle, keeping the round count, and drops bad prompt items

## `tests/core/dates.test.ts`

- **date picker days**
  - reads typed dates and rejects ones that don't exist
  - keeps a day inside its bounds
  - lays a month out in six weeks from Sunday

## `tests/core/degree.test.ts`

- **WGU degree packs (from WGU's catalog and program guides)**
  - ships 27 degree packs: every School of Technology program, 15 bachelor's and 12 master's
  - keeps course codes identical across programs, so shared courses carry over between bachelor's packs
  - names the certs the M.S. Cybersecurity and B.S. AI Security guides align courses with
  - reads a program's level from its name, and groups and searches programs by school and level
  - matches the catalog's first and last rows
  - names the certs the Cybersecurity guide aligns courses with, linked to bundled cert packs
  - is a third pack kind: never a cert or a course
- **progress, terms and pace**
  - counts CUs done (passed and transferred), remaining and percent
  - a WGU term is six months; the current term and its progress
  - next course: in progress in the current term, else the term's first not started, else the guide's first
  - on-time pace: CUs per term to finish by the target date
- **program change comparison**
  - Cybersecurity's first term carries to Computer Science and Software Engineering by code, then title
  - matches an exact title when the codes differ, and never matches one course twice
- **degree actions**
  - startDegree makes the track once, with nothing pre-filled, and pursues it
  - setDegreeCourse sets or clears a state; passing a course never marks its cert earned
  - terms and the target date
  - switchDegree keeps the old track and carries passed courses (and the terms' courses the new program has) to it
  - setActiveDegree pursues a kept track or none, deleting nothing
- **custom degrees**
  - reads code, title, credits per line, by tabs or commas; a title may hold commas
  - builds a valid degree pack that works like a bundled one
- **migrate: degree fields**
  - an older file without degree fields loads with none
  - keeps valid tracks, repairs bad course states, days and terms, and drops unknown programs

## `tests/core/degreeImport.test.ts`

- **parsePlanText: line lists**
  - reads codes, titles, credits, term headings, electives and the program total
  - reads WGU-style codes with competency units, and flags what it can't read
  - doesn't read years or headings as course codes
  - offers the AI reading when few courses were found
- **parsePlanText: table text (PDF columns, Word tables)**
  - reads tab-separated cells, takes a term cell as the group and skips prerequisite cells
- **CSV and spreadsheets**
  - parses quoted CSV cells with commas, quotes and semicolon or tab separators
  - reads columns by their header names, with headings and electives
  - joins subject and number columns, and takes single-cell rows as headings
  - reads a table with no header row line by line
  - reads a spreadsheet's shared strings, inline strings and numbers
- **docxPlanText and pdfLines**
  - reads Word paragraphs and table rows (cells separated by tabs)
  - joins PDF text pieces into lines, top to bottom, with tabs across column gaps
- **parsePlanReply: the AI reading goes through the same checks**
  - flags codes not in the file's text, odd values and missing codes, and drops empty rows
  - doesn't check codes against text for a picture, and refuses replies without courses
  - puts the plan text in the prompt, cut to a limit
- **review helpers**
  - sums credits and says when the stated total differs
  - moves rows up and down within the list
  - re-checks edited rows
- **buildImportedDegree**
  - makes a valid degree pack: term numbers from term headings, every heading as the area, electives kept
  - names every problem with the rows
  - cuts a long source text to the pack's limit
  - saves, survives a reload, starts as a track, exports and imports again
  - compares against another program by code, then by title

## `tests/core/focus.test.ts`

- **focus round state machine**
  - starts a focus round that ends focusMin later, only from idle
  - does nothing before endsAt, then finishes the round, breaks and returns to idle
  - gives a long break after round 4, and again after round 8
  - a pause of 3 min moves endsAt by 3 min and adds no focus time
  - pauses and resumes a break too
  - completes a round that ended while the app was closed at endsAt
  - resumes a round that is still running after a restart
  - skipping focus starts a short break without counting or completing the round
  - skipping a break returns to idle
  - stopping records the time focused up to the pause and keeps the round count
  - a click that arrives after the time ran out finishes the round instead
- **break prompts**
  - rotates through the enabled exercises in order, with their reps
  - skips disabled exercises, including the one done last
  - asks for water alone when every exercise is off
  - forces water in after 60 focus minutes without a water prompt
  - always includes water in a long break
- **today's totals**
  - sums completed study and work minutes, done reps and glasses for that day
- **finished rounds**
  - a study round logs a read entry linked to its session
  - a 25-min study round earns the same XP and streak as a hand-logged read entry
  - work and free rounds add no XP and don't change the streak
  - an unfinished study round logs nothing
  - a round that ended more than a day ago is logged as backfill, like a late hand-logged entry
- **running the timer on saved data**
  - a finished study round saves its session, its log entry and the break prompt in one step
  - a tick that arrives twice changes nothing the second time; replaying a step can't pay twice
  - start, pause, resume, skip and stop run on the saved state
  - a dev test round uses the lengths given with the command
  - Did it and Skip record one break per prompt item and clear the prompt
  - a prompt left unanswered is skipped when the next break starts, so the rotation moves on
  - plans the break notification at endsAt and 'Back to it' when the break ends
  - plans nothing while idle or paused; the long-break notice asks for water too
  - writes prompts the way the notification shows them

## `tests/core/focusMusic.test.ts`

- **music following the timer**
  - only supplies a playback deadline for a running focus round
- **Spotify playlist shortcuts**
  - strips tracking parameters and locale prefixes
- **focus music stations**
  - ships each track as a distinct local audio file
  - avoids consecutive artists when another is available
  - lets a listener pick a track without putting already played songs back in the queue

## `tests/core/help.test.ts`

- **check on startup**
  - is on by default and repaired when it isn't a boolean
  - is due at most once a day, and never when off
  - tells a missing release from being offline
- **parseReleases**
  - keeps the newest published releases
  - reads nothing from an answer that isn't a list, and fills gaps
- **guide**
  - has every page, in order
  - links only to pages that exist or to the web
  - finds pages holding every word, title matches first

## `tests/core/hub.test.ts`

- **startCert: a second cert beside the active tracks**
  - adds the cert at the end of the active tracks and leaves the viewed one alone
  - picks an inactive track back up and views it when nothing else is active
  - ignores courses and unknown packs
- **passing an active cert that isn't the viewed one**
  - earns that cert and keeps the viewed track
  - ignores an unknown track
- **last logged track**
  - is remembered when a session is added, not when one is edited
  - is absent in older files and dropped when it isn't text
- **lastUsedTrack**
  - is the last logged track while active, else the viewed one
- **lastTicked**
  - is the latest ticked chapter, ties going to the later one in course order
- **coursePaths**
  - lists each path once with its courses in order
- **the daily plan prompt**
  - asks about chapters for a course and keeps the exam wording for a cert

## `tests/core/lessons.test.ts`

- **course lessons**
  - the fcc and Mimo packs list lessons; other courses don't
  - a pack's lessons need unique ids, a title, a kind and whole steps; import keeps them
  - ticking a lesson counts it; the last open one ticks its chapter
  - a whole course ticked lesson by lesson (and c3 as a chapter) is finished
  - a ticked chapter shows its lessons done; unticking one lesson unticks the chapter and keeps the others
  - unticking a chapter unticks its lessons
  - the lesson in progress is the first not done; its step is saved, clamped, and dropped once it is done
- **lesson XP**
  - pays LESSON_XP per lesson ticked live, once, and nothing for ticks without live
  - a ticked chapter pays nothing for its lessons
  - pays at most MAX_LESSONS_XP_PER_DAY lessons a day
- **saved lessons**
  - an old data.json without lessons loads unchanged
  - lesson ticks and the step survive a reload; bad ones are dropped, not the track
- **onboarding lessons**
  - lists the lessons of the chapter the user is on, with the first open one in progress
  - Start ticks the earlier chapters, the ticked lessons and the step, with no XP
  - a step said for a lesson later ticked is not saved; Skip drops the lessons
  - an fcc course in progress offers its chapter's lessons
- **optional projects**
  - a chapter is done without them, and they stay open until ticked
  - ticking or unticking one leaves its chapter alone
  - unticking a lesson or the chapter keeps their own ticks
  - onboarding doesn't call one the lesson in progress

## `tests/core/nextSteps.test.ts`

- **confidence**
  - latest event wins; default 0
  - lastStudied includes backfill
- **rankSubtopics**
  - weak unstudied topic outranks a strong one
  - low practice-exam domain score raises priority
- **computePace**
  - no date
  - exam passed
  - exam today has no NaN/Infinity
  - all at target: gap 0, readiness 1
  - gap is weighted: everything at 0 with target 4 is 400

## `tests/core/onboarding.test.ts`

- **onboarding: nothing is picked by default**
  - starts empty on a fresh file and can't start
  - keeps earned certs after 'I passed' and chooses their vendor, but studies nothing
  - offers every vendor and platform that has a pack, in list order
- **onboardingSteps**
  - shows only the first and last step until something is chosen
  - shows cert steps for a vendor and the course step for a platform
  - skips the studying step when every cert of the vendor is held
  - offers the Palo Alto Networks packs once that vendor is chosen
  - offers the HPE Aruba Networking packs once that vendor is chosen
  - offers every CompTIA pack once CompTIA is chosen
  - limits each list to the chosen vendors and platforms
- **startActions**
  - makes the first studied cert the goal, starts the rest with their exam dates, then the courses
  - starts with courses only
  - ignores picks from a vendor or platform that was unchosen, and held certs
- **startCert with an exam date**
  - sets the exam day on a new or existing track
- **onboarding: college degree**
  - offers the degree step once the school is picked, and compare once a course is done
  - 'Another school' shows the degree step, with the custom degrees of schools that have no bundled program
  - a degree alone can start: Start makes its track with the ticked courses, nothing else
  - marks a cert earned beside a passed course only when the user chose to

## `tests/core/onboardingCourses.test.ts`

- **onboarding courses: states**
  - starts not started, and a course holds one state at a time
  - only asks about courses in progress; completed ones are listed apart
  - can't start on completed courses alone, and shows no progress step for them
  - starts a completed course like a path's earlier course: all ticked, not active
- **onboarding courses: the chapter you're on**
  - leaves that chapter open and counts the earlier ones done
  - ticks nothing on the first chapter, or with none picked
  - opens a chapter ticked by hand before; skipping forgets it
  - loads a plan of the old shape: 'Done up to' means on the chapter after it
- **onboarding courses: platforms and paths**
  - groups by platform with counts, and splits the followed path from single courses
  - offers a path's earlier courses only once a course is marked, and marks them only when asked

## `tests/core/onboardingProgress.test.ts`

- **onboarding progress step**
  - walks the picked certs, then courses, and only when something is picked
  - applies a domain rating to every topic, with topic ratings over it
  - rates the track, logs the exam as backfill and pays no XP
  - pays no improvement bonus for the onboarding score, even over an older one
  - leaves a skipped track at zero
  - works for a custom course
  - asks for a full, sensible practice-exam result or none

## `tests/core/openTests.test.ts`

- **unfinished practice tests**
  - are kept with their answers across a save and reload, and survive leaving
  - saving again replaces the earlier copy; submitting or discarding removes it
  - keeps the newest MAX_OPEN_TESTS, and a file without any has none
  - time away between sittings isn't study time

## `tests/core/packs.test.ts`

- **packs**
  - bundled SCOR pack is valid
  - bundled Security+ SY0-801 pack matches CompTIA's V8 objectives
  - CompTIA details keep the PDF's nesting, tables and numbered steps
  - bundled CCNA Automation 200-901 v1.1 pack matches Cisco's exam topics
  - bundled CCNA 200-301 v2.0 pack matches Cisco's v2.0 exam topics
  - bundled ENCOR 350-401 v1.2 pack matches Cisco's v1.2 exam topics
  - bundled SNCF 300-710 v1.2 pack matches Cisco's v1.2 exam topics
  - bundled SISE 300-715 v1.2 pack matches Cisco's v1.2 exam topics
  - bundled SSCA 300-740 v2.0 pack matches Cisco's v2.0 exam topics
  - bundled SDSI 300-745 v1.0 pack matches Cisco's v1.0 exam topics
  - bundled AWS CLF-C02 pack matches the official exam guide v1.0
  - bundled AWS SAA-C03 pack matches the official exam guide v1.1
  - Microsoft packs keep the study guides' wording and say how the weights were worked out
  - AWS packs keep the guides' wording: knowledge and skills where the guide splits them
  - Palo Alto Networks packs keep the datasheets' wording
  - HPE Aruba Networking packs keep the datacards' wording
  - SCOR v2.0 is Cisco's newest and its PDF has no lettered sub-items
  - ENARSI folds the PDF's third-level items into their lettered parent; misnumbered PDF rows keep Cisco's order
  - flags bad weights, unknown domains and duplicate ids
  - SCOR has the multi-cert pack fields
  - flags bad vendor, level, URL, date, passing score and details
  - unknown pack throws
- **dates**
  - localDay uses local calendar day
  - daysBetween

## `tests/core/paths.test.ts`

- **suggestNext**
  - nothing earned: the starting certs
  - follows the paths and never suggests an earned cert
  - CompTIA: one A+ core suggests the other core and Network+
  - CompTIA: Security+, CySA+ and PenTest+ lead to SecurityX; the infrastructure certs lead on
  - marks certs not in the catalog as coming later, after shipped ones
  - HPE Aruba Networking: each Associate leads to its track's Professional
  - Hack The Box: CJCA leads to CPTS, then CAPE and CWEE; CWES leads to CWEE
  - AWS: foundational to the role's Associate, then Professional; the specialty follows an Associate
  - Microsoft: Azure Fundamentals to the Associates; the Experts need the Azure Administrator Associate
  - Microsoft data and AI: each Fundamentals to its Associates; the AI Expert needs the Apps and Agents Developer
  - a fully walked path suggests nothing
- **derivedTrophies**
  - SCOR + SNCF = CCNP Security
  - a derived trophy adds its own XP
- **catalog and paths (every shipped pack)**
  - ships exactly ninety-two cert packs
  - every path id is a shipped pack or has a known name
  - every shipped pack can be reached from nothing earned
  - has an expected row for every shipped pack
  - merges paths from several earned certs without duplicates
  - earned with an earned date behaves the same
- **CCNP Security trophy**
  - needs SCOR and a concentration, in any order, alongside other certs
  - every shipped concentration counts towards the trophy
  - several concentrations still make one trophy worth one bonus
  - other cert pairs give no trophy
  - counts once even if a cert is listed twice
  - once earned, the path suggests only the other concentrations
- **CCNP Enterprise trophy**
  - every concentration is a shipped pack; the trophy pays one +500 XP bonus however many are earned
  - Enterprise concentrations don't make CCNP Security, nor Security ones CCNP Enterprise
  - once earned, the path suggests only the other concentrations
- **CompTIA A+ trophy**
  - needs both A+ cores, in either order
  - both cores are shipped packs and the trophy pays one bonus
  - A+ and CCNP Security trophies stack

## `tests/core/personal.test.ts`

- **personal to-dos**
  - adds, edits, ticks and deletes, for no XP
  - lists open ones by due day, undated last, and done ones latest first
  - loads older files with none, and repairs a bad date

## `tests/core/procedureFolder.test.ts`

- **procedure folders**
  - only accepts visible, relative Markdown and Word paths with a root folder
  - recognizes Obsidian tasks, not front matter, nested tasks or code, and starts a fresh run
  - keeps ordinary notes readable, including headings, but recognizes runbook headings and numbered steps
  - reads a mixed selection without losing good files to a failed read or importing duplicate paths

## `tests/core/procedures.test.ts`

- **markdown procedures**
  - takes top-level numbered items as steps, with everything under them
  - uses ## and ### headings when nothing is numbered
  - finds no steps in prose, bullets or code
  - uses the file name without a # heading, keeps nested numbers inside their step, and reads CRLF
  - names a step that opens with code
  - reads inline Markdown as plain words
- **Word procedures**
  - takes numbered paragraphs as steps, keeping bullets, code, tables and links
  - uses Heading 2/3 when nothing is numbered
  - finds no steps in a file without numbers or Heading 2/3
  - rejects a file that isn't a Word document
  - reads direct numbering, lettered sub-steps and deletions from plain XML
- **procedure runs**
  - saves each check with its time, and when the run started and finished
  - ignores a repeated check, so the first time stays
  - reset clears the checks and run times but not the last run date
  - moves on to the next unchecked step, wrapping back to skipped ones
  - renames and deletes
  - earns no XP, changes no entries and never reaches the AI coach
- **saved data**
  - loads a file from before procedures with none, and celebrations on
  - repairs or drops malformed procedures

## `tests/core/quests.test.ts`

- **quests**
  - generates 3 quests with two different domains
  - domain-minutes completes from entries and un-completes on delete
  - domain-lab needs 20 lab minutes in its domain
  - raise-weak needs a raise from <=2 today on a topic studied today
  - raise-weak can't be farmed by re-rating without studying
  - only study quests make a streak day
  - only the quest's own track counts (subtopic ids repeat across certs)
- **quests on a non-SCOR track**
  - use the track's own pack domains and ids
  - a SCOR session does not progress a Security+ quest

## `tests/core/readiness.test.ts`

- **readiness bands and certainty**
  - bands at 60 and 75
  - certainty from the share of evidence
  - with no evidence is a guess: 25%, not ready, low certainty and a wide margin
- **topic mastery**
  - a rating alone can't reach Likely ready, and is low certainty
  - trusts quiz accuracy more the more questions it is from
  - weights recent quizzes over old ones
  - reads a quiz's question count from the saved test when the entry has none
  - mixes in the latest practice exam's domain score, which fades with age
- **readiness**
  - weights topics by their domain's exam weight
  - a full recent practice exam with quizzes gives high certainty and a narrow margin
  - names the 3 topics costing the most points
  - only counts another track's evidence on that track
- **examPct**
  - is the score on the pack's scale, else the domain scores by weight
- **practice-exam check**
  - logging a practice exam stores predicted, actual and the offset on the track
  - the offset corrects later ratings and quizzes
  - a later exam's prediction uses the earlier exam's correction
  - editing or deleting the exam rewrites or removes the check; other sessions leave it
  - an exam with no result stores nothing
  - migrate keeps a good check and drops a malformed one
- **practice-exam suggestion**
  - suggests one when the estimate reaches about 75%, from the pack's Boson ExSim, with the import steps
  - not below it, nor when the last exam already scored 75% or was days ago
  - gives general steps for a source that isn't Boson
- **coach context**
  - gives the coach the readiness number

## `tests/core/renewal.test.ts`

- **renewal blocks on bundled packs**
  - every bundled cert pack has a valid renewal block read from the vendor's policy
  - validity per vendor: Cisco, CompTIA, AWS and HPE Aruba 3 years, Palo Alto Networks 2, Microsoft 1 (Fundamentals never), Hack The Box never
  - CE credits per cert as the vendors publish them
  - validatePack reports a bad renewal block; a custom pack may leave it out
  - an imported pack keeps a valid renewal block and is refused with a bad one
- **certExpiry**
  - adds whole years; Feb 29 falls back to Feb 28
  - Cisco: a CCNA earned 3+ years ago is expired
  - Cisco: passing a Professional exam while CCNA is active renews it from that day
  - Cisco: a Professional exam passed after CCNA lapsed doesn't bring it back
  - Cisco: two concentration exams (40 CE each) renew SCOR at 80; one leaves 40 to go
  - Cisco: SDSI counts as a concentration: 40 CE toward SCOR, and passing it renews the other concentrations
  - Cisco: CCNP Enterprise concentrations give 40 CE toward ENCOR (and SCOR), renew each other and renew CCNA
  - Cisco: logged CE credits renew once they reach the cert's total; credits from before the cycle don't count
  - CompTIA: a higher cert renews lower ones it fully renews, not the other way round
  - CompTIA: renewing the higher cert (Mark renewed) renews the lower ones too; Data+ is renewed by nothing else
  - AWS: Cloud Practitioner is renewed by any Associate or Professional; an Associate by its listed Professional
  - AWS: a Professional renews the certs AWS lists for it; the Security specialty renews nothing else
  - Palo Alto Networks: two years; a higher cert in the same track renews the lower ones, another track doesn't
  - HPE Aruba Networking: the Professional renews the Associate in its track only
  - Microsoft: role-based and specialty certs last 1 year and renew by the free assessment; Fundamentals never expire
  - Hack The Box: never expires
  - Mark renewed starts a new cycle, even after the cert lapsed; a renewal dated after today is ignored
  - no earned day or no renewal block: no expiry
  - amber under 180 days, a banner within 90; expired certs get no banner
- **renewal saved data**
  - markRenewed, removeRenewal, logCe and deleteCe change one earned cert; unknown certs and bad input are ignored
  - renewals and CE credits pay no XP
  - a new earned day keeps renewals and CE; passing an earned cert again adds a renewal
  - migrate keeps the earned cert and repairs bad renewals and CE credits

## `tests/core/scoreReport.test.ts`

- **parseReportText**
  - reads the transcribed Category Breakdown, ignoring the tab names
  - reads one line per category, Windows line ends and stray spacing
  - reads everything copied as one long line
  - keeps digits and periods that belong to a name
  - takes an overall score only when the report states one
  - says so when there are no categories at all
- **parseReportReply**
  - reads the asked-for JSON, bare or fenced in prose
  - accepts numbers written as strings and a stated overall score
- **matchReport**
  - fills SCOR's six domains by number and works out the question-weighted overall
  - flags only the names that differ
  - ignores case, punctuation and & when comparing names
  - uses the report's own overall score when it has one
  - rejects a report that lacks one of the cert's domains, such as a paste cut off between categories
  - keeps one decimal on a 100-point scale
  - rejects a category the cert has no domain for

## `tests/core/setupDraft.test.ts`

- **getting started draft**
  - survives a save and reload
  - is dropped by Start studying
  - is ignored when malformed, and an unknown step goes back to the start
  - is absent from older files

## `tests/core/skillTree.test.ts`

- **skillBranches**
  - has a branch for every skill, a bough per course on it, and no certs
  - adds up a skill's minutes over its courses, counting a two-skill course for both
- **layoutSkillTree**
  - keeps every position when a chapter is ticked and unticked
  - draws a two-skill course on both branches, each with its own nodes
  - gives a skill with no course a sapling
  - wraps leaves inside the width without overlaps, at any width
- **moveInTree**
  - walks the reading order with Left and Right and stops at the ends
  - moves between rows with Up and Down, keeping the column
  - jumps between skills with PageUp and PageDown and ignores other keys
- **certBranches**
  - has a branch per vendor in VENDORS order, with every catalog cert once under its own vendor
  - orders each vendor's certs along the paths, with derived trophies as capstones after their parts
  - orders depth-first: SCOR, then its concentrations, then ENCOR and its concentrations
  - walks from starting certs first, then from certs no path reaches
  - marks certs earned, active, suggested or not started, earned first
  - earns a capstone only once all its parts are earned, counting the parts
  - measures progress as topics at the target confidence, and lights domains done and next
- **layoutSkillTree with certs**
  - leaves the course part unchanged and adds vendor branches after it
  - gives only active certs domain leaves, and indents certs by their path depth
  - keeps every node inside the width without overlapping leaves, at any width
  - moves with the arrows into and between vendor branches
- **the degree branch**
  - is the pursued degree: a bough per area of study, a leaf per course, after every other branch
  - lights done courses and the next one

## `tests/core/sources.test.ts`

- **sources**
  - latestDomainScores takes newest score per domain
  - backfillCourse makes one backfill video entry per section
  - suggestConfidence bands
- **examChart**
  - lines up overall and per-domain scores by attempt, oldest first, with gaps as null
  - is empty with no attempts and has no passing line when the pack has none
  - lineRuns breaks the line at attempts without a score
- **trackSources**
  - returns only the sources of the given track
- **trackEntries**
  - returns only the track's entries

## `tests/core/streak.test.ts`

- **computeStreak**
  - consecutive days
  - midnight boundary counts two days
  - under 15 minutes and backfill don't count
  - quest completion makes a day active
  - a freeze covers one missed day
  - two missed days break the streak
  - a typo year far in the past doesn't hang
  - today not yet active keeps yesterday's chain

## `tests/core/testSession.test.ts`

- **test session moves**
  - starts at question 1 with nothing answered or flagged
  - answers the shown question and ignores a bad choice
  - next, back and jump stay within the test
  - flags and unflags
  - submit freezes answers and flags and goes back to question 1
- **score**
  - overall, per subtopic and per domain
  - wrong ones include unanswered
  - logs one quiz entry per topic, its score, minutes split to add up
  - a test under a minute still logs one minute; nothing before submit
- **AI questions**
  - keeps a complete question, aligned whyWrong, right answer slot empty
  - accepts letters, an array of 3 and an array of 4 for whyWrong
  - drops incomplete questions
  - drops a stem repeated in the reply and topics outside the plan
  - shuffling carries each whyWrong with its choice and moves the answer
  - the right answer lands on different letters
  - parses a reply in prose or a fence, and reports an unusable one
- **saved tests**
  - finishTest logs the entries, keeps the session for review and its stems
  - ignores a session that wasn't submitted
  - keeps only the last sessions and stems
  - old data.json loads with no tests; a saved session round-trips
  - repairs saved sessions: drops bad questions and unsubmitted ones
  - prompt templates: blank ones fall back to the built-in, long ones are cut
- **practice-test prompts**
  - mixed plan: the weakest topics, rank and domain weight, adding up to the count
  - course plan: only chapters done and the next one
  - prompt has the topics, levels, sub-points, recent stems to avoid and the reply format
  - a user template without placeholders still gets the topics and the format
  - explain more carries the question, choices, the right answer and the user's

## `tests/core/update.test.ts`

- **compareVersions**
  - orders major, minor and patch numerically
  - puts a pre-release before its release and orders pre-releases
  - ignores build metadata and rejects what is not a version
- **updateReducer**
  - reports the latest version when nothing newer is offered
  - offers a newer version, downloads with progress, then waits for a restart
  - has no percentage when the size is unknown
  - records where a failure happened, and a new check starts over
  - ignores events that don't fit the current state

## `tests/core/work.test.ts`

- **next work task**
  - picks the earliest-due doing task, even when a todo task is due sooner
  - falls back to the earliest-due todo task
  - puts tasks without a due date after dated ones, keeping list order among equals
  - prefers an undated doing task over a dated todo task
  - skips done tasks and archived projects
- **focus minutes per task**
  - adds up the completed work rounds of each task
  - leaves out skipped or stopped rounds and other kinds of round

## `tests/core/xp.test.ts`

- **entryXp**
  - applies type multiplier
  - weak-topic bonus
  - daily cap per type
  - backfill ignores cap
  - practice-exam improvement bonus capped at 50
- **totalXp**
  - applies cap across same-day entries and drops when entries are deleted
  - weak bonus uses confidence at entry time, not now
  - score bonus compares to best previous score, so alternating scores can't farm it
  - confidence changes alone give no XP
- **levelFor**
  - level curve
- **quest XP across tracks**
  - pays for at most MAX_QUESTS_XP_PER_DAY finished quests a day, whatever the number of tracks
  - the cap is per day
- **degreeTrophyXp**
  - pays 100 XP per 3 CUs for each passed course, none for transferred or in progress
  - counts a course once, however many programs it is passed in (a program switch never stacks)

## `tests/platform/ai.test.ts`

- **Claude Code provider**
  - builds a quiz from the CLI's reply, sending prompt and system to the Rust command without reading any key
  - asks for a longer wait when the caller needs one (a practice test)
  - passes a chosen model on
  - sends a picture to the Rust command and gets the report back
  - keeps the CLI's own words for other failures
  - needs no key to be ready
- **Anthropic API-key provider**
  - calls the API with the saved Anthropic key, the chosen model and the caller's timeout
  - hands a picture to the API
  - tries a typed key without reading the saved one
  - says no key when none is saved

## `tests/platform/claude.test.ts`

  - sends a screenshot with the prompt and checks the reply
  - sends a prompt without a picture as plain text

## `tests/platform/notify.test.ts`

- **notify**
  - hands the planned notices to the native clock with their times in Unix ms
  - cancels by sending an empty plan
  - asks for permission only when it isn't granted yet

## `tests/platform/openaiCompatible.test.ts`

  - writes a coach brief with its own saved key, default model and vendor URL
  - sends a screenshot with the prompt and checks the reply
  - builds a quiz on a typed model id
  - is ready only with a saved key
  - reports no connection
  - reports a refusal and an empty reply
  - reports a timeout

## `tests/platform/storage.test.ts`

- **AppStorage**
  - missing file -> defaults
  - save then load round-trips via atomic rename
  - corrupt data.json -> newest valid backup, corrupt file kept
  - corrupt everything -> defaults, nothing deleted
  - keeps 7 newest daily backups
  - today's backup is written once, so a bad edit can be undone from it
  - concurrent saves are serialized and the last one wins
  - export/import round-trip with no API key in output
  - keeps a copy of a v1 file before migrating it, so the upgrade can be undone
  - keeps a copy of a v2 file before migrating it to v3

## `tests/platform/windowsMedia.test.ts`

  - sends controls only to the chosen session and serializes timer changes even after a failure

## `tests/tools/download-guide.test.ts`

- **release download guide**
  - links one installer for each kind of computer
  - links the names tools/name-installers.mjs gives the installers
  - explains the first-launch warning only for platforms that aren't code signed
  - gives the in-app updater back only the changelog notes

## `tests/tools/name-installers.test.ts`

- **installer names**
  - names every installer Tauri builds
  - renames an updater signature with its installer
  - names the macOS updater archive by the architecture it was built for
  - tells another build's installer from an unknown file
- **renaming a bundle folder**
  - renames the installers, replaces an earlier run and skips what is not one
  - renames updater signatures and the macOS archive beside the installers
  - renames nothing when a file is unknown
  - fails when there is nothing to name
- **updater manifest**
  - lists each platform and bundle, preferring the setup program on Windows
  - fails when no signature belongs to this version
  - reads the version literally, so a build suffix only matches itself
- **release tag**
  - accepts the project's version, with or without a suffix
  - names the files that differ and rejects other shapes
  - finds one version in all three project files

## `tests/tools/release.test.ts`

- **release version**
  - with none asked for, releases the current version if it is unpublished, else raises its patch
  - takes the version asked for
  - must be newer than every published release
  - refuses anything that is not a plain version
- **release changelog**
  - moves Unreleased under the version and date
  - can retry a version that was never published
  - refuses an empty or missing Unreleased section
- **preparing a release**
  - writes the version to all the project's files and nothing else
  - builds from the merged version and notes without changing any reviewed file
  - writes nothing when the version is refused

## `tests/ui/achievementSprites.test.ts`

- **achievement creatures**
  - every achievement has its own creature
  - each is 16x16 in palette colours

## `tests/ui/nativeControls.test.ts`

- **native dropdowns and date fields**
  - src/ui uses Select, Combobox and DatePicker instead
