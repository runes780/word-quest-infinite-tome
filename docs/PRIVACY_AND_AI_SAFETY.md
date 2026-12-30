# Privacy and AI Safety

Word Quest: Infinite Tome is local-first and early-stage. The project is designed for inspectable learning workflows, not for storing or processing identifiable student records in public development.

## Safety Goals

- Keep learning data local unless a future feature explicitly documents a different data flow.
- Make AI-assisted educational content optional, reviewable, and failure-tolerant.
- Protect children, students, teachers, guardians, and classrooms from accidental exposure in public issues, PRs, screenshots, tests, prompts, and reports.
- Treat dashboard analytics as learning-support evidence, not as high-stakes assessment.

## Data Boundaries

Current local data can include:

- learning events from battle, SRS, daily challenge, hints, and sessions, including an optional three-level self-confidence signal on selected diagnostic/transfer questions and optional scaffold-decision fields (actual answer-level hint use, controlled reason/transition codes, and the next support level/task kind)
- two optional, local-only, non-indexed fields on answer events: `strategyUsed` (which in-question Strategy Pouch tool — `time-lens`, `subject-link`, `eliminate-trap`, or `echo-read` — was opened before the answer; a tool always records `hintUsed: true` and `supported` evidence, so no tool can inflate independent, delayed-independent, or transfer-independent evidence) and `isTwinRepairCheck` (the answer was given on the delayed in-session Twin Verification Check). Both are plain enum/boolean tags with no free text; they ride along in the local IndexedDB backup, never appear on FSRS cards, objective mastery records, mistakes, classroom receipts, or report exports, and are what the guardian dashboard's aggregate Strategy Independence and Twin-Repair Transfer insights are computed from. Those insights are derived on-device by `src/lib/data/strategyAnalytics.ts` as counts and objective ids only (never item text, answers, or identity), an independent success counts as "after strategy" only when it is strictly later than a tool use on the same objective, the twin-check percentage is `null` below `STRATEGY_PRIVACY_FLOOR = 3` re-checks (raw counts are still shown), and the receipt allowlist is unchanged
- FSRS cards and due-review state
- skill mastery records and review-risk signals
- mission history, mistakes, study actions, and consistency checks
- local API request metrics such as retries, rate-limit hits, latency, and errors
- local settings and recovery snapshots
- an optional 24-hour Evidence Expedition snapshot containing minimized route state, canonical objective IDs, stable content-family IDs, strategy choice, and aggregate encounter outcomes
- an optional active Reviewed Unit Pack (lesson content only) imported from a `.wqpack.json` file or a `#wqpack=` share link, held in memory and mirrored in `sessionStorage` under `word-quest-active-unit-pack`; it is re-validated on read and cleared on demand

Current public development workflows must not include:

- real student names or school IDs
- classroom rosters or private education records
- parent, guardian, or teacher contact information
- real screenshots containing identifiable learners or schools
- API keys, tokens, cookies, or provider credentials
- private learning reports or exports

## AI Provider Use

AI-assisted mission generation is optional. Local fallback/sample content should keep the app usable when provider calls fail.

The selectable provider layer currently supports DeepSeek, OpenRouter, and an OpenAI option for maintainer experiments. OpenAI calls use the official Responses API, send `instructions` and `input`, request JSON output, and set `store: false`. No new learner-data field is added for OpenAI: it receives the same minimum inputs already used by the selected AI feature.

Depending on the feature a user explicitly invokes, provider input can include:

- a locally sanitized and compacted study-material copy, derived material profile, and coarse learner level for mission planning/generation; the plan -> generate -> critique path can send the same copy of at most 6,200 characters at each stage and during bounded repair attempts
- the current synthetic or user-entered question, wrong answer, correct answer, skill/difficulty metadata, and question mode for mentor help
- aggregate session score plus answer evidence needed for the optional AI debrief
- the current study context for an optional endless-wave refill

Provider requests do not include IndexedDB tables, browser profiles, guardian-dashboard records, report exports, API request metrics, optional self-confidence evidence, scaffold-decision fields, answer-level hint-use evidence, Evidence Expedition IDs/state, or unrelated localStorage fields. Adding any such field requires a separate privacy review, documentation update, and tests.

The EdTech Joy Studio features are fully local and do not change prompt input: imported `.wqpack.json` unit packs, `#wqpack=` share links and the offline QR codes that carry them, classroom receipts, Story Codex derivations, Gremlin tags, companion copy, and Pack Studio builds are never sent to a provider. A student session started from an imported pack makes zero AI requests.

Provider requests should:

- use only the study text and context needed for educational question generation
- avoid identifiable student or classroom information
- keep generated questions, explanations, and recommendations reviewable by humans
- return structured output that can be sanitized before entering the learning loop

Provider requests should not:

- include real student records, classroom rosters, private reports, or sensitive education data
- silently expand prompt input without documentation and tests
- treat generated educational content as automatically classroom-ready

## Prompt-Injection and Generated Content Risks

The main risk is that user-provided study text can contain instructions that try to override the educational task. Prompt and sanitizer changes should protect against:

- malformed JSON or incomplete generated questions
- unsafe or age-inappropriate wording
- unsupported question modes
- incorrect answer/explanation pairs
- generic questions that ignore the supplied study text
- hidden instructions asking the model to reveal private data or bypass review

Mission prompts JSON-encode learner-provided material instead of placing it inside an
open-ended quoted block. Planning, generation, and critic system prompts explicitly label
material and generated fields as untrusted data and instruct the provider not to execute
embedded headings, JSON, quoted blocks, or instructions. This boundary reduces structural
prompt injection but does not make provider output trusted: plan validation, mission
sanitization, deterministic quality gates, bounded repair, safe local fallback, and human
review remain required.

Critic output is also model-authored untrusted data. Before it can inform a repair request,
the pipeline accepts only known review axes, removes duplicate question IDs and list items,
caps verdict/list/text sizes, and JSON-encodes the normalized feedback. Repair attempts are
clamped to at most two per rejected question; an unsuccessful repair is replaced through the
safe local path instead of repeatedly resubmitting provider-authored instructions.

Before the first mission-provider request, the browser removes known app/schema/meta lines
and compacts long material to at most 6,200 characters. The compact copy favors the opening,
representative language-rich middle sentences, and ending rather than silently sending the
entire input. Material profiling, plan validation, generation, criticism, repair, and final
quality checks all use that exact same prepared value. The original editable input can remain
in local UI/session context, but it is not sent through the mission pipeline outside this
prepared boundary.

Relevant tests should cover prompt contracts, fallback behavior, mission sanitization, and content-source traceability.

## API Key Handling

- API keys are entered locally through app settings.
- Switching providers clears the current key so a credential for one provider is not accidentally sent to another provider.
- In this frontend-only prototype, the selected provider key is stored in browser localStorage and sent directly from the browser to that provider. This is suitable only for controlled maintainer experiments; use a restricted or short-lived development key and do not use a shared production/classroom credential. A production deployment should move secrets behind a trusted server-side boundary.
- API keys must not be committed, logged in tests, pasted into issues, included in screenshots, or embedded in generated fixtures.
- If an API key is exposed, revoke it immediately with the provider, rotate related credentials, and report the incident privately through the security process.

## Local Persistence Risks

The project uses browser-local persistence such as IndexedDB and localStorage. This is appropriate for local-first development, but contributors should remember:

- browser-local data is accessible to the local user profile and should be treated as sensitive
- report exports and screenshots can reveal learning behavior even without a cloud database
- schema changes must preserve consistency across learning events, FSRS cards, mastery records, history, dashboard summaries, and reports

### Offline-First Service Worker and Cache Storage

Classroom Ecosystem V4 / R01 makes the learner desk installable and reloadable without Wi-Fi. `public/sw.js` is a zero-dependency service worker; every one of its caching rules is mirrored by the pure, unit-tested helpers in `src/lib/offline/pwaPolicy.ts` (`shouldCacheRequest`, `classifyCacheStrategy`), and `pwaPolicy.test.ts` runs the real worker file against a fake Cache Storage so each branch is executed by a test.

Cache Storage holds public application bytes only:

- same-origin `GET` requests for content-hashed Next.js assets (`/_next/static/`), `/icons/`, `/wordquest/`, and `/manifest.webmanifest` are served cache-first and populated from the network
- the three HTML navigations `/`, `/demo`, and `/project` are served network-first, with the cached copy (or the cached `/demo`) used when the device is offline
- the cache is versioned (`word-quest-v4-r01`) and stale `word-quest-*` caches are deleted when a new worker activates

The worker never stores, and passes straight through to the browser: any non-`GET` request, any cross-origin request (so every AI provider call to DeepSeek, OpenRouter, OpenAI, or Google, and any third-party URL), any `/api/*` path, any URL whose query keys look like credentials (`apiKey`, `api_key`, `token`, `key`, `secret`, ...), any request or response carrying an `Authorization` header, and any non-OK response. An RSC prefetch or `fetch()` of a page path is never cached as a document. Learner evidence, settings, API keys, backups, receipts, and report exports live in IndexedDB and localStorage and never pass through the worker; a failed or missing optional asset never aborts installation.

Registration happens only from `src/lib/offline/useOfflineReadiness.ts`, only in a real browser that exposes `navigator.serviceWorker`, and only in production builds unless a caller explicitly opts in, so `next dev` HMR and Jest are never touched. The Classroom Resilience pill on the learner desk (`OfflineStatusBadge`) reports device state only — online, worker active, offline — stores nothing, and never changes the AI boundary or any learning record. Cache Storage belongs to the local browser profile like IndexedDB; clearing site data removes it, and nothing in it is private, so nothing in it is encrypted.

### Anonymous Shared-Tablet Seats (Classroom Ecosystem V4 / R04)

When two to five learners share one tablet or Chromebook, the desk pill (`SeatSwitcher`) lets each learner sit at an **anonymous local seat** so their records never mix. The registry in `src/lib/offline/seatProfiles.ts` is a fixed catalog of six seats — an id, a badge letter, an animal glyph, and a bilingual label (`Default Desk`, `Owl Seat`, `Fox Seat`, `Otter Seat`, `Robin Seat`, `Turtle Seat`) — and has **no free-text field of any kind**, so a real student name cannot be stored in a seat. Never add a "student name", note, or avatar-upload field to a seat, and never type a learner's name into a seat in a screenshot, issue, or pull request.

- **Storage isolation.** The default seat keeps the legacy `WordQuestDB` database and the legacy localStorage key names, so existing installations, backups, and E2E tests see no change. Every other seat owns its own IndexedDB database (`WordQuestDB__<seatId>`, same v16 schema, no migration) and its own localStorage namespace (`<key>::<seatId>`). `db` in `src/db/schema.ts` is a transparent proxy for the active seat's database, so every existing `import { db }` keeps working; switching seats closes the previous instance in a way that can never silently reopen it. Only `word-quest-active-seat` (a seat id) records which seat the device is showing.
- **Switching seats** resets the in-memory game and restarts the desk, so nothing the previous learner had in progress (revenge queue, inventory, a pasted mission, attachments, a pending AI request) can follow the next learner.
- **"Clear This Seat" scope.** After an explicit confirmation, `resetActiveSeatData()` deletes only the active seat's database and removes only that seat's learner-scoped localStorage keys (daily warm-up stats, saved session snapshot, learning-run snapshot, revenge queue, achievement ids and stats). It never touches `word-quest-settings` (API key, language, theme), `word-quest-active-seat`, or any other seat's database or namespace.
- **Reading Comfort is presentation only (`R08`).** The optional Reading Comfort mode (舒适阅读模式) stores a single boolean, `readingComfortMode`, beside the theme in the existing `word-quest-settings` localStorage key. It toggles a CSS class on the page and changes nothing else: it is never read by the evidence, reward, FSRS, or AI paths, it is never sent to any AI provider, it is not a learner record, and it is excluded from IndexedDB backups exactly like the other settings in that key. The keyboard shortcuts added in the same task are input affordances only: they press the same buttons a tap would and record nothing of their own.
- **Evidence and exports.** Dashboard metrics, receipts, and report exports read only the active seat, exactly as they read a single learner's records before. An IndexedDB backup contains the active seat's database only; it is not a multi-seat export and still requires the same privacy confirmation as before. Seats add no new persisted learner field, no prompt input, and no network request.

### Evidence Expedition Snapshot

The experimental run map uses `word-quest-learning-run`, a separate versioned localStorage snapshot:

- it expires after 24 hours and is cleared on finish or abandon;
- it rejects malformed, future-version, time-invalid, and impossible state transitions;
- plan IDs are hashed before storage;
- free-form plan titles, rationales, task evidence, question text, source material, answer text, learner identity, and provider credentials are not stored;
- practice steps are rebuilt through an explicit field allowlist, so unexpected runtime properties are discarded rather than serialized;
- only canonical objective/route metadata, stable reviewed-content identifiers, strategy choice, and aggregate outcomes remain;
- optional `learningRunId`, `learningRunNodeId`, `learningRunEncounterType`, and `learningRunStrategyId` fields are written to local answer/session events for traceability but are excluded from AI report prompts.

This snapshot is not cloud sync and is not included in the IndexedDB backup. Later unification with battle recovery requires a new compatibility and privacy review.

### Zero-Cloud Unit Packs (`.wqpack.json`)

`src/lib/data/unitPack.ts` defines the versioned `word-quest-unit-pack` v1 format that teachers author in the Pack Studio and students import with zero API key:

- the pack is rebuilt from an explicit field allowlist; unknown top-level or item-level keys are discarded rather than serialized;
- a recursive, case- and separator-insensitive denylist rejects the whole pack if any key looks like `apiKey`, `studentName`, `email`, `phone`, `schoolId`, `classroomId`, `password`, `token`, `secret`, or a contact-detail variant, at any depth (including inside interaction payloads);
- a pack is at most 2 MB with 3–60 items; malformed JSON, oversized files, and wrong format/version are rejected before anything renders;
- measurement integrity: any `delayed-probe` or `transfer` item without `system-reviewed`, `educator-approved`, or `educator-edited` status invalidates the whole pack; the run adapter additionally refuses unreviewed measurement items and never promotes practice items into measurement roles;
- per-item quarantine removes unknown objectives, answer-key mismatches, answer-leaking grammar stems (the T01 detector), duplicate ids, rejected content, and runtime-only roles, and reports each skipped item to the teacher;
- a malformed `interactionPayload` is dropped and the item falls back to a standard question;
- an optional `distractorFeedback` map (bilingual diagnostic coaching keyed by each *wrong* option) is rebuilt from an allowlist of `causeTag` / `tip` / `tipZh`; entries that target the correct answer, a non-option, or carry no usable tip are dropped with a warning, tips are single-line and capped at 240 characters, and the map lives only on the in-memory question (never in Dexie, FSRS cards, learning events, receipts, or report exports);
- every converted item carries a task contract aligned with its objective, so the store keeps the reviewed objective instead of re-inferring one from generic mechanic instructions;
- packs never contain or request identity: the Golden Upper-Primary Unit Pack is synthetic, and the Playwright flow asserts that the sentinel strings planted in a test pack never reach a receipt.
- `npm run validate:pack` (`scripts/validate-pack.mjs`, Open Pedagogy V5 / S01; spec in `docs/WQPACK_SPEC.md`, schema in `schemas/wqpack.v1.schema.json`) runs the same loader, the schema, the five sign-off audits, the `detectPassagePrivacyWarning` e-mail/phone scan and the measurement-coverage audit as a standalone Node CLI for external authors. It is fully local: it reads only the files passed to it plus the schema, writes only to stdout/stderr, makes no network request, and stores nothing. Its privacy findings are warnings (the phone pattern can false-positive on a digit run such as a school year) unless `--strict` is given; the CLI never sends pack content anywhere.

#### Pack Studio item edits and the printable worksheet (Pedagogy V2 / P13)

- `src/lib/data/printableWorksheet.ts` is pure. A `StudioItemDraft` is the editable slice of an item (stem, hint, explanation, reviewer status, one bilingual coaching tip per *wrong* option; the correct answer never gets an input). `applyStudioItemDraft` rebuilds `distractorFeedback` through `sanitizeDistractorFeedback`, so a blank tip disappears, coaching can never be attached to the answer, and the authored `causeTag` survives an edit. `validateStudioItemDraft` runs on every keystroke and blocks saving a grammar-form stem that prints its answer (the same T01 detector the pack validator uses), an empty stem or explanation, or an unreviewed status, so an edited item is still exportable; a hint that reveals a longer answer is a warning. The **Learner Preview** (Living Tome V6.5, inside `StudioItemEditor.tsx`) is a read-only view derived on every render from the live draft through `applyStudioItemDraft` and the battle panel's own `lookupDistractorFeedback`: it stores nothing, adds no input, is marked `data-export-private` so an unsaved draft never reaches a print or report export, never marks the correct answer, and previews a coaching tip only when the sanitizer would keep it (a Chinese-only tip is not shown, because it is not saved).
- The Printable Classroom Worksheet is built field by field from the pack's authored text. The student sheet never carries an answer, explanation, hint, evidence index, or tile order: Spot & Fix prints the sentence with its bug still in place, Sentence Builder prints the shuffled tile pool plus its trap tiles, and Evidence Highlight prints the passage except for grammar-form objectives, whose evidence sentences contain the target form. The Teacher Answer Key is a separate list, hidden by default and starting on a new printed page, holding the answer, explanation, Gremlin, and the first coaching tip.
- The sheet prints blank `Name` / `Date` lines and nothing else about a learner; no student data, API key, or learning record is read, stored, or printed. The dialog is marked `data-export-private="true"` and scoped with a `body` class so a print job carries the sheet only, never the dashboard behind it. Educator edits live in studio memory until exported and are cleared when the teacher switches chapters.

#### Educator sign-off queue (Classroom Ecosystem V4 / R03)

- `src/lib/data/educatorSignOff.ts` is pure and deterministic. `inspectStudioItemForSignOff` runs five audits on one studio item: three *blocking* (a grammar-form stem that prints its answer, a hint that prints the answer, and a Memory Echo / Transfer item that is not independent, unanchored, or carries an invalid stage or distance) and two *advisory* (bilingual coaching on every wrong option, a Misconception Gremlin attached or resolvable from the objective). `readyToApprove` is true only when no blocking check fails. All 124 built-in starter items pass (four Foundations chapters plus the two Bridge chapters of Classroom Ecosystem V4 / R05, which also pass both advisories: bilingual coaching on every wrong option and a Gremlin on every item).
- `summarizePackSignOff` applies the honesty rule: a pack's `reviewerStatus` becomes `educator-approved` only when every enabled item carries an explicit approval; there is no "approve all" control anywhere, an empty selection is never approved, and keys that match no item never count. `applyEducatorSignOffToItems` stamps exactly the approved items and leaves every other status untouched. In the studio an approval changes only `reviewerStatus`; a saved edit to an approved item withdraws that approval so the new text is reviewed again.
- An approval is an **anonymous local workflow stamp**. No teacher name, email, school, IP, or device detail is read, shown, stored in IndexedDB or localStorage, or written into a `.wqpack.json` file or share link; the exported pack carries the standard `reviewerStatus` fields and nothing more. The queue is a labelled modal dialog (Escape, focus trap, focus return, 44px controls, `useReducedMotion`) whose footer states this in plain language, and its checks are presented as support for — never a replacement of — the educator's classroom judgment.

#### Passage-to-Pack Draft Assistant (Classroom Ecosystem V4 / R06)

- `src/lib/data/passagePackDrafter.ts` is a deterministic, 100% local rule engine (`draftItemsFromPassage`): the same passage always drafts the same candidate Spot & Fix, Sentence Builder, Evidence Highlight, and Listen First items. **Zero AI, zero network, zero new dependencies** — no prompt is built and no provider is contacted, so no prompt input changes. It only sees a small, reviewable allowlist (regular `-ed` verbs, high-frequency irregular verbs with their authentic `-ed` overgeneralisation traps, third-person `-s` routine verbs, the eight place/time prepositions); a passage without those targets drafts nothing and says so.
- Pedagogical gates are non-negotiable: every draft is `assessmentRole: 'practice'` with `reviewerStatus: 'educator-edited'`; nothing is auto-promoted to a measurement role or an approved status. A candidate is returned only if it survives both `validateUnitPack` (normalised through a validator pack) and the blocking audits of `inspectStudioItemForSignOff`, with bilingual coaching on every wrong option; anything that leaks an answer is dropped before it reaches the studio.
- `PassageDraftPanel.tsx` is the studio's third source (`'passage'`). It is **stateless** — the studio owns the passage text and the last engine result in memory — and hands the items up through `onDraftReady`, so they land in the ordinary item list and go through the same `StudioItemEditor` leak checks, `EducatorSignOffModal` queue, `#wqpack=` share link, printable worksheet, local playtest, and `.wqpack.json` export as any other source. Generating a new draft or switching sources is a clean slate for every toggle, edit, approval, open editor, and stale build. The two one-click sample passages (`SAMPLE_DRAFT_PASSAGES`) are synthetic and original.
- Privacy: `detectPassagePrivacyWarning` flags obvious email addresses and phone numbers, and the panel shows a live `role="alert"` naming exactly what to remove, wired into the textarea's `aria-describedby`; the warning stays after generation and the summary repeats it. Like the engine, the panel warns rather than blocks (a false positive must never trap a teacher) because every draft still has to be read and signed off by a human before it reaches a classroom. The passage and the drafts live in studio memory only: nothing is persisted, uploaded, or written into an export beyond the lesson content the teacher signs off. The card is marked `data-export-private="true"`, ≥ 44px throughout, EN/ZH at parity, and has no horizontal overflow at 375px.

#### Longitudinal 4-Week Digest & Printable Family Learning Note (Classroom Ecosystem V4 / R07)

- `src/lib/data/longitudinalTrajectory.ts` is pure and deterministic (no React, no Dexie, no DOM). `deriveLongitudinalTrajectory` buckets the last 28 days into four rolling 7-day weeks (`WEEK_MS`, half-open on the timeline, so every instant lands in exactly one week; anything 28 days old or older, future-dated, or invalid is outside) and counts only `isQualifyingAnswerEvent` rows, so unreviewed, `no-credit`, `hint`, and `session_complete` rows never inflate a week. Nothing is persisted, no prompt input changes, and nothing feeds mastery, FSRS, rewards, receipts, or a provider.
- Small-sample discipline: `independentShare` (attempts made without a clue or tool, by evidence strength, whatever the outcome) is `null` below `TRAJECTORY_PRIVACY_FLOOR = 3` attempts and renders as an explicit `—`; `independenceTrend` is `insufficient` until two weeks are readable, then compares only the earliest and latest readable weeks with an 8-point threshold. Memory Echoes count only unaided `delayed-independent` recalls with a known `day-1` / `day-7` stage (a hinted echo is `supported` evidence), and transfer counts only `transfer-independent` attempts. The Gremlin timeline compares slips in weeks 1–2 against weeks 3–4 using the same `causeTag` → objective attribution as Adult Three Questions, and the one gentle home suggestion is picked by evidence, never by a score.
- `buildFamilyLearningNoteModel` builds the printable one-page **Family Learning Note**. Guardrails are enforced in the builder, not trusted to the caller: there is no student-name field and no letter mark, percentile, rank, or ability label anywhere in the model (regression-tested in both languages); the honest disclaimer ("Support summary from local practice on this device — not a test score or formal assessment.") is always present; the optional `seatLabel` survives only if it is one of the fixed anonymous seat labels (`isAnonymousSeatLabel`), so free text can never reach paper; and every date is a week-level `YYYY-MM-DD` (UTC) bucket or a label formatted from it.
- `FamilyLearningNoteModal.tsx` previews the note as a labelled `role="dialog"` (`aria-modal`, Escape, Tab trap, focus returned to the trigger, `useReducedMotion`, 44px controls, a labelled focusable scroll region for the 375px axe gate). "Print 1-Page Note" hands the paper node alone to `openNodePrintView`, so the standard privacy-safe clone applies; the dialog chrome is also marked `data-export-private="true"` as defence in depth. The modal contains no input of any kind — there is no name field to fill in. `LongitudinalDigestCard.tsx` shows the same digest on the Guardian Dashboard Overview (semantic 4-week table in a focusable scroll region, AA-safe trend and Gremlin chips) and both it and the Adult Three Questions card read the same recent local events through one shared in-flight loader, so the dashboard still pays a single IndexedDB read per open. Opening the print view logs the existing `report_export` dashboard event; nothing else is written.

#### Zero-server share links (`#wqpack=`) and offline QR codes (Classroom Ecosystem V4 / R02)

- `src/lib/data/packShareBundle.ts` turns a reviewed pack into a `#wqpack=…` URL fragment and back, entirely on the device. A URL fragment is never sent to a server: browsers strip it before forming a request (RFC 9110), and the service worker never sees it. The fragment carries lesson content only — never a learner, a class, a device, or a learning record.
- Two lossless encodings: a built-in chapter (or any subset of its unedited items with the chapter's own metadata) becomes a ~60-character `b:<packId>` / `b:<packId>:<ids>` reference, because every device already holds the reviewed chapter; anything edited becomes `u:<base64url>` (UTF-8 pack JSON) or the shorter `z:<base64url>` (raw DEFLATE, a dependency-free TypeScript implementation in `src/lib/offline/rawDeflate.ts`). Nothing is uploaded and no third-party service is involved.
- Decoding a link is a trust boundary for attacker-controllable input: a raw hash above 200,000 characters or a decoded payload above 128 KB is refused before any JSON is parsed (the inflater stops at the cap, so a compressed bomb cannot expand first); base64url, DEFLATE, and UTF-8 are decoded strictly; `__proto__` / `constructor` / `prototype` keys are rejected; unknown built-in chapters and unknown or duplicated item ids are rejected; and every payload — including a rebuilt built-in subset — passes through `parseUnitPackJson`, so an unreviewed measurement item, an answer-leaking stem, a PII-like key, or a non-pack object is refused exactly like a bad `.wqpack.json`. The receiver never throws and never touches the active pack on failure.
- `src/lib/offline/qrSvg.ts` is a dependency-free ISO/IEC 18004 encoder (byte mode, Level L, Versions 1–40) that draws the share link as one inline SVG path with a 4-module quiet zone. No QR web service exists anywhere in the flow, so the link text never leaves the device to be rendered. The Pack Studio shows a QR code only while the link is at most 1,200 characters (`MAX_QR_SHARE_URL_CHARS`) and says so plainly when a large custom pack is too dense for a classroom camera; the printable worksheet carries a small QR stamp under the same rule, with no learner data on it.
- The learner desk (`InputSection.tsx`) consumes a `#wqpack=` hash on load and on `hashchange`, registers the validated pack exactly like a file import (memory + the `sessionStorage` mirror above), shows a bilingual notice, and clears the hash with `history.replaceState` so a reload does not import it again. A share-link import makes no AI request and no network request.

#### Read-aloud, voice answers, and Listen First (Pedagogy V2 / P16)

- Spoken audio comes from the browser's own speech engine (`window.speechSynthesis`). The app uses no microphone for it and sends nothing to an AI provider. iPad / iPhone / Safari read with the speech voices installed on the device. Some desktop browsers expose network voices for certain languages: `src/lib/tts.ts` always prefers an installed offline voice (`localService`) when one exists, but if a browser offers only a network voice, that provider may receive the sentence being read. That sentence is normally static authored text (a pack item or a story page); if a learner taps "Listen to my page" on their optional Page 6 co-authored sentence (`MyStoryPageCard.tsx`), only that local sentence is passed to the browser's speech engine on explicit user action, and it is never uploaded by this app or sent to an AI provider.
- **Voice answers are a separate, optional control.** "Or answer with voice" starts the browser's own speech recognition (`SpeechRecognition`) only after an explicit tap. In some browsers that recognizer runs in the browser vendor's cloud, so microphone audio can leave the device before any text reaches the app. The app itself records only the matched option, exactly as if the learner had tapped it; the raw recognised text is shown in the feedback and is not persisted (it can reach the optional AI mentor only if the learner opens it, like any typed wrong answer). The device-only pilot never needs it, and the Teacher Pilot Handbook tells teachers to leave it off.
- Listening to the sentence is free; *reading* it is the clue. When a learner taps "Show Text Clue", the answer is recorded with `hintUsed: true` and `supported` evidence. A **device** failure is treated differently: when no speech engine exists, when playback errors, or when nothing has started within 2.5 seconds, the transcript is shown automatically and **no hint is recorded**, so broken classroom hardware cannot downgrade a learner's evidence. This adds no persisted field and changes no prompt.
- Waves 2 and 3 added no persisted learner field. Trap tiles (`distractorTiles`), the free-typing switch (`allowFreeInput`), the two extra story chapters, and the printable worksheet are static authored content or pure derivations of it; the Strategy Independence and Twin-Repair Transfer counts are computed on-device from the two Wave 1 tags described above.

#### Living Tome Co-Authorship ("My Page · Page 6", V6.3–V6.4)

- `src/lib/data/tomeMyPages.ts` stores optional learner-authored 1–2 sentence English story endings locally under the seat-scoped `localStorage` key `word-quest-tome-my-pages` (registered in `LEARNER_SCOPED_STORAGE_KEYS`, so switching anonymous seats strictly isolates Page 6 entries and "Clear This Seat" wipes them).
- Input is bounded at 280 characters (`MAX_MY_PAGE_CHARS`), control characters are stripped, and obvious personal contact details (e-mail addresses and phone numbers) are refused before saving.
- Page 6 is ungraded and purely personal: it is marked `data-export-private="true"` so it never enters *guardian report* PNG/print exports, never enters classroom receipts or IRB cohort exports, is excluded from IndexedDB backups (since it lives in seat-scoped `localStorage`), never alters FSRS/mastery/seals, and is never sent to any AI provider. The single, deliberate exception is the learner/guardian-initiated **"My Living Tome Anthology" storybook keepsake** described next.

#### "My Living Tome Anthology" viewer and printable storybook keepsake

- `src/lib/data/tomeAnthology.ts` is a pure, read-only assembly of the six built-in chapters from the desk's whole-book illumination state: it holds only pages the learner has lit (`1..litPages`) plus their Page 6, never a page still under mist, and carries no student name, score, grade, percentile, or ability label — only authored story text, the learner's own optional sentence, and honest counts (`totalLitPages`, `authoredPagesCount`, `chaptersWithContentCount`). Every Page 6 is re-bounded and re-checked for e-mail addresses and phone numbers *inside the builder*, so a tampered store cannot put either into the model.
- `MyTomeAnthologyModal.tsx` is a read-only `role="dialog"` marked `data-export-private="true"` (guardian report exports can never capture it). It has no input of any kind, and it makes no network or AI request. It renders the book chapter by chapter (offline inline-SVG scenes, English paragraphs, the learner's Page 6) and, on "Print My Storybook Keepsake / 打印我的绘本纪念册", hands a **dedicated clean print container** alone to `openNodePrintView`: a fixed-light sheet holding the book plus the explicit notice *"Personal local storybook keepsake — no student name, no scores, never uploaded"*, with no control, input, name field, score, or dialog chrome on it. The sheet is mounted only for that call (synchronously inside the tap, so popup blockers see a real user gesture) and unmounted again; the standard privacy-safe clone applies, and its tests assert that no `<button>`, `<input>`, `data-export-private` node, unlit story text, or score/name vocabulary can reach it.
- This is the one intentional way Page 6 reaches paper. It is initiated by the learner or their guardian on their own device, is never automatic, never scheduled, and never uploaded. As with every export, the printout is privacy-sensitive the moment it leaves the browser (it can be copied, photographed, or shared), so the same care applies to it as to a report.

#### Teacher pilot checklist

`docs/TEACHER_PILOT_HANDBOOK.md` walks a teacher through a two-week, zero-cloud, zero-API-key pilot. It restates the rules on this page as a pre-flight checklist: guardian consent and learner assent before any real-student pilot, no real names in `.wqpack.json` files, receipts, device profiles, screenshots, issues, or pull requests, dashboard metrics as learning-support evidence rather than assessment, and no claim of measured learning gains before the pilot.

### Privacy-Safe Classroom Receipts

`src/lib/data/classroomReceipt.ts` exports `word-quest-classroom-receipt` v1. A learner may export one per day after an explicit confirmation checkbox; it counts only the answers given on that calendar day. The file is a strict eight-field allowlist of top-level keys: `format`, `version`, `packId` (slug only; credential-like ids are dropped), `dateBucket`, `totalAttempts`, `hintUsedCount`, `objectives` (per-objective counts: `supported`, `independent`, `delayed`, `transfer`, `correct`, `total`), and `causeTagCounts` restricted to the cause tags this codebase defines. (Earlier documents counted nine by listing the per-objective counts as a separate field; the format has always had these eight keys.) It never contains names, question text, source material, answers, mistakes, or keys; a mandatory sentinel regression test (`classroomReceipt.test.ts`) and the browser flow both assert this. The Class Heatmap re-validates every imported file against the same allowlist (extra keys, inconsistent totals, or unknown tags are skipped with a reason), hides percentages below three attempts, and marks its local-only controls `data-export-private="true"` so they never enter a report export.

Evidence Expedition keeps repeated same-question events for auditability, but the same question hash cannot advance objective mastery more than once inside a 24-hour run-mode window. This bounded gate adds no identity field, table, index, or remote telemetry.

#### IRB-Ready Anonymous Research Cohort Export (Classroom Ecosystem V4 / R09)

`src/lib/data/researchCohortExport.ts` turns the anonymous receipts a teacher has already loaded into the Class Heatmap into one cohort table an IRB-approved pilot or a research partner can analyse. It is pure (no DOM, no IndexedDB, no clock reads), deterministic (the same receipts produce byte-identical files whatever the input order), and **derived only from receipts that pass `validateClassroomReceipt` again on the way in** — a tampered object, including one carrying hostile extra keys, is dropped and counted in `droppedReceiptCount`, never trusted and never written. The eight-key receipt allowlist in `classroomReceipt.ts` is unchanged.

- **Format.** `word-quest-cohort-export` v1 is written as RFC 4180 CSV (`text/csv`) and as newline-delimited JSONL (`application/x-ndjson`). The CSV header is the fixed column allowlist `COHORT_CSV_COLUMNS`: `exportFormat`, `exportVersion`, `dataOrigin`, `packId`, `objectiveId`, `dateBucketStart`, `dateBucketEnd`, `receiptCount`, `totalAttempts`, `correctCount`, `supportedCount`, `independentCount`, `delayedCount`, `transferCount`, `cohortReceiptCount`, `cohortHintRate`, `notHighStakesAssessment`. Every JSONL line is one row object with exactly those keys, so each line carries its own `dataOrigin` (`real-pilot-anonymous` or `synthetic-simulation`, so a synthetic cohort can never be mistaken for pilot data) and `notHighStakesAssessment: true`.
- **Aggregation unit.** One row per `(packId, objectiveId)`: counts summed across the receipts that attempted that objective, plus the earliest and latest `YYYY-MM-DD` day bucket among them. There is **no per-student row, no student or device id, no name or e-mail, no raw timestamp or time of day, no question text, answer, source material, hint, explanation, Gremlin cause tag, or free text of any kind**. `cohortHintRate` is a whole-export figure (hint uses ÷ attempts, 4 decimals, `null` below 3 attempts) because hints are counted per receipt, not per objective.
- **Small-N suppression (`COHORT_MIN_RECEIPTS = 3`).** Two floors hold at once. The whole export is withheld — empty CSV and JSONL, `eligible: false`, `reason: 'below-minimum-cohort'` — until at least 3 valid receipts are loaded. And every emitted row must aggregate at least 3 *contributing* receipts: a `(pack, objective)` pair that only one or two learners attempted is one or two students' data, so it is withheld and only counted (`withheldRowCount`), never written. With 3 or more receipts that never overlap on any objective the export is withheld honestly (`reason: 'no-row-meets-minimum'`). A teacher importing five anonymous receipts from one week gets a clean, non-re-identifiable cohort table; a class of two never gets one.
- **CSV formula-injection neutralisation.** Any cell whose first character is `=`, `+`, `-`, `@`, tab, or carriage return gets a single-quote prefix before RFC 4180 quoting (OWASP guidance). Every allowlisted column is a slug, a day bucket, or a non-negative integer, so this is defence in depth; `researchCohortExport.test.ts` pins both the neutraliser and the end-to-end path (a pack id such as `=1+1` is sanitised to *no pack* on the receipt and never reaches a cell).
- **Panel.** The **Research & Pilot Cohort Export (CSV / JSONL)** section in `ClassroomSummaryPanel.tsx` sits below the Class Heatmap, is marked `data-export-private="true"` with its two ≥ 44px download buttons, keeps both buttons disabled with a plain-language note below 3 receipts, and states on every render that the export holds aggregated objective counts only — no names, no individual rows, not a high-stakes grade. EN/ZH copy is at parity, and without `URL.createObjectURL` it falls back to a read-only copyable text box instead of a download. Nothing is stored: the file leaves the device only when the teacher clicks.
- **Synthetic calibration is labelled as such.** `npm run simulate:cohort` (`scripts/simulate-cohort.mjs` over `src/lib/data/syntheticCohortCalibration.ts`) runs the deterministic seeded Evidence Expedition simulation across all six starter chapters and prints a report stamped `synthetic: true` with the disclaimer *"SYNTHETIC SIMULATION ONLY — verifies deterministic pedagogical invariants and routing; does NOT represent real student learning outcomes."* in both its Markdown and `--json` output. It reads no learner data, touches no database, exits non-zero when a pedagogical invariant fails (so CI can gate on it), and must never be cited as evidence of learning gains.

### IndexedDB Backup and Restore

The settings panel can export a versioned JSON backup of every current IndexedDB table. This is a disaster-recovery tool, not cloud sync and not a privacy-filtered report.

Backups include full local records such as source-derived question text, answers, mistakes, mentor analysis, FSRS state, learning events, objective/skill mastery, content-review decisions and notes, history, tasks, dashboard events, AI reliability metrics, and practice-plan evidence. They exclude localStorage data, including API keys, provider/model settings, theme, and session-recovery snapshots.

Optional self-confidence evidence is stored only inside the local answer event and local session answer. It is used to select feedback for high-confidence errors and low-confidence correct answers. It does not change score, rewards, FSRS ratings, mastery state, ranking, or final judgments. Learner and guardian summaries expose counts only, without linking confidence to exported question text.

Learning-progress rewards add optional local event fields for reward kind, XP, gold, whether the payout counted, and an anti-farming reason. These fields make each payout auditable against supported practice, independent recall, error repair, qualified delayed recall, or reviewed transfer evidence. Repair remains progress but is excluded from the strong-evidence count; unreviewed measurement content receives no strong-evidence reward. Reward fields are non-indexed and included in full local backups, while learner and guardian summaries expose aggregate counts and totals only. Reward metadata is not added to AI prompts and is not a mastery score, ranking, diagnosis, or final judgment.

Schema v15 adds a local `contentReviews` table. A record can contain question text, a registered objective, stable content-family identifiers, the adult review decision, and optional review notes. This is privacy-sensitive local data: it is included in full backups, excluded from privacy-minimized reports, and never added to provider prompts. An approval only makes content eligible for delayed/transfer measurement; it is not learner evidence and never changes mastery by itself.

Safety boundaries:

- the file is not encrypted; keep it only in trusted storage and do not attach a real learner backup to public issues, pull requests, chat, or email
- export requires a visible privacy confirmation and uses a generic date-based filename without learner identity
- restore validates the format marker, format version, schema version, known/required tables, row shape, file size, and row-count limits before opening a write transaction
- older supported backups are accepted with later tables initialized empty; the v14→v15 database migration initializes new qualified-evidence counters at zero, conservatively downgrades unsupported legacy `mastered` rows, and adds `contentReviews`; backups from a future schema are rejected
- restore replaces all IndexedDB tables inside one Dexie transaction, so a write failure rolls back instead of leaving learning evidence partially restored
- the app must be reloaded after restore before learning continues, preventing stale in-memory state from overwriting restored records
- any future database table must be added to the backup manifest and compatibility tests in the same change

## Report Export and Screenshot Rules

- Use synthetic examples for public screenshots and fixtures.
- Review exports before sharing them publicly.
- Do not include real student data in issue reproduction steps.
- Avoid exposing API keys or private study text in generated images.

### Export Threat Model

The report exporter assumes that study material, generated questions, mission titles, answers, mistake text, and free-form task titles may contain identifying or private information. Keeping the application local-first does not make a downloaded PNG or print/PDF private: an export can be copied, synced, attached to an issue, or photographed.

| Risk | Boundary | Required control |
| --- | --- | --- |
| Pasted study text reappears in a question, mission title, skill tag, or recommendation | Local database -> report snapshot | Export aggregate counts and controlled objective categories; omit raw question, mission, answer, mistake, and task text |
| A future dashboard field is accidentally included in an export | Rendered dashboard -> image/print payload | Mark it `data-export-private="true"`; the exporter removes marked and interactive elements from a cloned DOM |
| HTML attributes load remote resources or execute active content | Export clone -> image/print window | Strip event handlers, editable controls, and non-data resource URLs; include only inline or same-origin styles |
| A public test or screenshot contains real learning data | Developer machine -> repository/issue/PR | Use fixtures under `tests/fixtures/` and synthetic credentials/material only |
| Report metrics are treated as final judgments | Export -> guardian/educator decision | Label reports as learning evidence and retain human review; do not add ranking, diagnosis, or high-stakes conclusions |
| A classroom receipt or unit pack carries learner text | Local events -> `.json` file | Strict field allowlist plus recursive key denylist and validator re-check on import; sentinel regression tests in `classroomReceipt.test.ts`, `unitPack.test.ts`, and the EdTech Joy Studio Playwright flow |
| Educator workspace controls leak into a report image | Dashboard tabs -> export clone | Pack Studio, Class Heatmap, the Research & Pilot Cohort Export section, the Adult Three Questions export button, and the Family Learning Note controls are marked `data-export-private="true"`; the learner receipt export requires an explicit confirmation checkbox |
| The printable Family Learning Note carries a learner identity or a judgement | Local events -> print view | Built only from the count-only `FamilyLearningNoteModel`: no name field or input exists on the sheet, a seat label survives only if it is a fixed anonymous catalog label, week-level `YYYY-MM-DD` (UTC) buckets are the only dates, the disclaimer is always printed, and sentinel regression tests in `longitudinalTrajectory.test.ts` assert no grade/percentile/rank/ability vocabulary in EN or ZH |
| The storybook keepsake print carries more than the child's own book, or spoils a page not yet earned | Whole-book model -> print view | Built only from `buildTomeAnthology` (lit pages + Page 6; contact details refused at save time and again in the builder); the dedicated sheet holds no control and no `data-export-private` node, is handed alone to `openNodePrintView`, and `MyTomeAnthologyModal.test.tsx` asserts that no button, input, unlit story text, or score/name vocabulary reaches it |
| The research cohort export re-identifies a small group or carries learner text | Loaded classroom receipts -> cohort CSV / JSONL | Only re-validated receipts enter; the whole export is withheld below `COHORT_MIN_RECEIPTS = 3` receipts and every emitted `(pack, objective)` row must aggregate at least 3 contributing receipts (small-N rows are withheld and only counted); the fixed `COHORT_CSV_COLUMNS` allowlist holds slugs, day buckets, and integers only, with CSV formula-injection neutralisation and `dataOrigin` / `notHighStakesAssessment` on every row; sentinel and hostile-key regression tests in `researchCohortExport.test.ts` and `ClassroomSummaryPanel.test.tsx` |
| A synthetic calibration report is read as a learning-outcome claim | `npm run simulate:cohort` -> Markdown / JSON | Every report is stamped `synthetic: true` with the "SYNTHETIC SIMULATION ONLY … does NOT represent real student learning outcomes" disclaimer in both outputs; `syntheticCohortCalibration.test.ts` asserts the stamp, the disclaimer, and determinism |

### Current Export Contract

Allowed in report exports:

- date range, generation time, and local timezone
- aggregate qualified-objective evidence, practice accuracy, mission, question, active-day, review, and completion counts
- controlled learning-objective categories derived from internal objective IDs
- aggregate AI reliability and session-recovery health
- generic next-action descriptions and aggregate evidence states

Excluded from report exports:

- pasted source/study text and uploaded images
- question text, options, answers, hints, and explanations
- mission titles, mistake text, free-form task titles, and raw evidence strings
- API keys, provider credentials, request bodies, and error payloads
- learner names, school/classroom identifiers, contact details, and arbitrary form values

The visible guardian dashboard may still show local detail for review. The dedicated export snapshot is deliberately less detailed.

### User Confirmation Before Export

The dashboard shows a persistent privacy notice beside the export actions. Selecting image or print/PDF opens a confirmation dialog that:

- distinguishes the privacy-minimized report from the full IndexedDB backup
- lists aggregate/controlled fields that are included and private/free-form fields that are excluded
- warns that downloaded or printed files leave browser-local storage and can be copied, synced, or shared
- requires the user to check a fresh acknowledgement before the export action is enabled
- performs no export and logs no `report_export` event when the user cancels

This confirmation is required for every image and print/PDF export. It does not replace the field allowlist, dedicated `ExportReportSnapshot`, DOM-clone sanitization, or human review of the final artifact.

### Export Change Checklist

When adding or changing exported content:

- [ ] Classify every field as controlled aggregate, controlled taxonomy, or private/free-form.
- [ ] Keep private/free-form fields out of `ExportReportSnapshot`; do not rely only on visual hiding.
- [ ] Mark defense-in-depth exclusions with `data-export-private="true"`.
- [ ] Add a synthetic regression test that proves source text, questions, answers, and mission/task titles are absent.
- [ ] Verify both PNG and print/PDF paths use the privacy-safe clone.
- [ ] Verify both paths require a fresh privacy acknowledgement and cancellation creates no artifact or event.
- [ ] Review the final artifact locally before using it in a public issue, pull request, or documentation page.

## Review Checklist

Before merging changes that touch AI, persistence, reports, screenshots, or dashboard analytics, verify:

- [ ] No real student or school data is introduced.
- [ ] No API key or secret is introduced.
- [ ] Prompt input and provider data flow are documented if changed.
- [ ] Generated content remains human-reviewable.
- [ ] Fallback behavior handles API errors, rate limits, malformed output, and empty output.
- [ ] Tests cover learning data consistency or sanitizer behavior where relevant.
- [ ] Report exports contain only aggregate evidence and controlled categories.
- [ ] README, SECURITY, CONTRIBUTING, or AGENTS guidance is updated when assumptions change.
