# Changelog

All notable public-facing changes are tracked here. The project is early-stage; releases may still be marked alpha until the maintainer declares a stable school or production deployment path.

## Unreleased - 2026-12-30 — Living Tome V6 Closure, Interactive Story Glossary, Offline Coaching Scripts & Red-Team Security Hardening (`feat/open-pedagogy-v5`)

Blueprint: `docs/LIVING_TOME_V6/BLUEPRINT.md`. Zero new npm dependencies, zero Dexie schema bumps, zero AI requests in core play, strict 8-key classroom receipt allowlist unchanged.

### Added

- **Read My Tome Desk Reader & Unified Page Illumination (`TomeChapterReaderModal.tsx`).** Learners can now reopen any restored chapter and their personal Page 6 directly from `StorybookShelf.tsx` or `ContinueTomeCard.tsx` without entering a new quiz; desk and mission report share one pure page-lighting curve (`litPagesForCorrectCount`).
- **Interactive Living-Story Word Glossary (`storyWordGlossary.ts`, `StoryParagraph.tsx`).** All 137 highlighted words across all 30 story pages are now keyboard-accessible tap-to-inspect triggers opening a zero-penalty bilingual word note with single-word TTS pronunciation (`ttsEnabled` respected).
- **14-Day Adaptive vs. Static Cohort Comparison (`adaptiveCohortSimulation.ts`, `scripts/simulate-cohort.mjs`).** `npm run simulate:cohort` now verifies deterministic multi-day adaptive session planner invariants across 216 synthetic cells (87.3% vs. 58.1% unresolved-miss revisit rate, 0.1% vs. 5.3% not-yet-due over-practice, 100% family coverage, 0 measurement-pool contamination — explicitly stamped `SYNTHETIC SIMULATION ONLY`).
- **Offline 2-Minute Home & Classroom Coaching Scripts (`educatorCoachingScripts.ts`, `CoachingIdeasCard.tsx`).** Added actionable, zero-AI, zero-PII bilingual 2-minute screen-free coaching activities and gentle Socratic questions for all 7 objectives and Gremlins inside the fixed-light `ParentDashboard.tsx` and printable `FamilyLearningNoteModal.tsx`.
- **Living Tome V6 E2E Regression Suite (`tests/browser/living-tome-v6.spec.ts`).** End-to-end 390px mobile Playwright lock-in covering live story unveiling, interactive word notes, Page 6 co-authorship & PII refusal, Read My Tome modal, anonymous seat isolation, and offline coaching scripts with WCAG 2.1/2.2 AA axe checks.
- **Wave 2 Red-Team Security & Privacy Regression Tests.** Dedicated deterministic Jest coverage now pins every Wave 2 hardening change: OpenRouter stalled-stream idle-chunk abort (fake timers + a `ReadableStream` whose second chunk never arrives: clean `controller.abort()`, `timeout` telemetry, scheduler released for the next request) and 4xx/5xx messages that never echo the raw provider body (`openrouter.test.ts`); `sanitizeTelemetryErrorMessage` body/control-character/240-char hygiene plus the `logAIRequestMetric` persistence path (`aiRequestMonitor.test.ts`); `cacheMentorAnalysis` clamping (600 / 200 / 40 chars) and control-character stripping (`mistakes.test.ts`); bounded English-only `skillTag` with the `${type}_core` fallback (`missionSanitizer.test.ts`); and a seat switch landing mid-`resetActiveSeatData` keeping `db` wired to the newly selected seat (`seatIsolation.test.ts`).

### Fixed

- **Red-Team P0 CauseTag Plumbing & Gremlin Taxonomy (`answerLearningEvidence.ts`, `gremlins.ts`, starter packs).** All 372 authored `distractorFeedback[chosen].causeTag` values now flow directly into local `learningEvents` and `classroomReceipt.causeTagCounts` with zero API key; `distractor_trap` is mapped to Clock-Thief and preposition tags are unified to `preposition_place_time`.
- **Red-Team P0 Evaluator Sandbox Seat Guard (`evaluatorSandbox.ts`, `EvaluatorSandboxModal.tsx`).** Refuses to silently overwrite real non-sandbox learner records on `seat-turtle` without explicit confirmation (`SandboxSeatOccupiedError`).
- **Red-Team P1/P2 AI Safety, Stream Timeout, Curriculum & Privacy Hardening.** JSON-encoded untrusted mentor prompt inputs (`prompts.ts`), clamped mentor outputs and sanitized persisted telemetry error messages (`MentorOverlay.tsx`, `mistakes.ts`, `telemetryRepo.ts`), added idle-chunk abort timeout to OpenRouter SSE streaming (`openrouter.ts`), bounded model `skillTag` (`missionSanitizer.ts`), stripped `url()` inline styles in report exports (`exportReport.ts`), guarded `resetActiveSeatData` against concurrent seat switches (`schema.ts`), fixed ZPD warm-up opener & measurement-event isolation (`adaptiveSessionPlanner.ts`), polished linguistic edge cases across the built-in packs (still 6/6 valid, 0 strict advisories), and updated `docs/PRIVACY_AND_AI_SAFETY.md` for Page 6 and TTS.
- **Red-Team P1-2 Honest Gold Seal Freshness (`storyCodex.ts`).** A Gold Seal now follows the learner's *latest* Memory Echo or transfer check instead of a lifetime tally: a newer miss calmly steps the seal back to Silver or Bronze (never below what the rest of the evidence earned) until a later passing check restores it, the mastery record can no longer outvote a miss that is on record, and a probe answered with a scaffold at hand (`supportLevel` ≥ 1) no longer confirms Gold. The 28 / 28 offline earnability matrix and every existing seal contract are unchanged.
- **Red-Team P2-1 Chapter 1 Story Polish (`storyChapter.ts`, `storyWordGlossary.ts`).** *The Brass Shelves* (which claims `vocab_context_meaning`) now highlights its two story words `dust` and `cog` with child-friendly bilingual notes (137 highlighted words, 102 unique terms, still 100% glossary coverage), and *The Silver Gear* replaces the non sequitur birthday link with a clear storybook cause: the great clock needs the gear before the town festival in June, when the tower chimes loudest (all three original highlight phrases preserved verbatim).

## Unreleased - 2026-12-23 — Living Tome V6 (V6.1–V6.4): Illustrated Hardcover Desk, Story-First Unveiling, Co-Authorship & Adaptive Session Planner (`feat/open-pedagogy-v5`)

Blueprint: `docs/LIVING_TOME_V6/BLUEPRINT.md`. Zero new npm dependencies, zero Dexie schema bumps, zero AI requests, strict 8-key classroom receipt allowlist unchanged.

### Added

- **Illustrated Hardcover Bookshelf & Lumi Continuity Card (`V6.1`).** `StorybookShelf.tsx` now displays each chapter's offline inline SVG cover (`StorySceneIllustration`), and `tomeContinuity.ts` + `ContinueTomeCard.tsx` provide one calm, Duolingo-clear primary continuation card narrated by Lumi (inviting learners to lift returning mist on due Memory Echoes or open the next chapter on the 6-chapter ladder).
- **Story-First Live Page Unveiling (`V6.2`).** `StorybookStage.tsx` unveils the chapter page's live English story paragraph (`StoryParagraph` with highlighted target words, optional Read-Aloud, and 44px Chinese peek) the instant the learner solves a page — zero answer leakage before answering, immediate narrative payoff after answering.
- **Constructivist Co-Authorship ("My Page · Page 6", `V6.3`).** `tomeMyPages.ts` + `MyStoryPageCard.tsx` inside `StoryChapterCard.tsx` let learners inscribe a private, ungraded 1–2 sentence English ending using clickable Word Sparks from the chapter's restored pages; strictly isolated per anonymous seat (`LEARNER_SCOPED_STORAGE_KEYS`), wiped on seat reset, PII-refused, and marked `data-export-private`.
- **Adaptive Living Session Planner, Whole-Book Illumination & Page 6 Read-Aloud (`V6.4`).** Added pure `adaptiveSessionPlanner.ts` (preserving author order on first visit while personalizing returning visits by unseen families, unresolved misses, scaffolded-only recovery, half-life forgetting decay, ZPD warm-up opening, and objective interleaving without touching measurement pools), whole-book `tomeLibraryProgress.ts` (awakening mist-veiled covers on `StorybookShelf.tsx`, displaying `X/30` lit pages and `Page 6` badges on `ContinueTomeCard.tsx`, and inviting calm revisits once all 6 chapters are open), and self-voice Read-Aloud + ungraded Word Spark reflection (`countWovenWordSparks`) in `MyStoryPageCard.tsx`.

## Unreleased - 2026-12-22 — Infinite Tome UX Unification & 100% Bilingual Curriculum Coaching (`feat/open-pedagogy-v5`)

Zero new npm dependencies, zero Dexie schema bumps, zero AI requests, and zero real student data; the 8-key classroom receipt allowlist and honest research boundaries remain unchanged.

### Added

- **Illuminated `StorybookStage` for Unit Packs & Evidence Expeditions.** `src/components/battle/StorybookStage.tsx` replaces the legacy RPG `BattleScene` during zero-penalty Storybook Pack sessions and Evidence Expeditions, pairing live chapter inline-SVG art (fogged while thinking, warm-illuminated on solve) with Lumi and the active Misconception Gremlin.
- **100% Bilingual Diagnostic Distractor Coaching Across All 6 Chapters (124 / 124 items).** Added 99 leak-free EN/ZH `distractorFeedback` entries across the 33 remaining items in Foundations Chapters 1–4 (`goldenUnitPack.ts`, `starterUnitPacks.ts`, `lanternMarketPack.ts`). `npm run validate:pack -- --builtin --strict` now passes with **0 hard failures and 0 advisory warnings**, and `MAX_ADVISORY_SIGN_OFF_CEILING` in `src/lib/data/budgetAudit.ts` is tightened from `33` to `0`.
- **Bridge Track English-First Diagnostic Coaching Peek.** For lower-secondary Bridge Track chapters (Ch 5–6), Chinese-UI learners now see English diagnostic coaching first with a zero-penalty 44px `查看中文解释` peek toggle (`lookupBilingualDistractorFeedback`, `isBridgeTrackQuestion`, `BattleQuestionPanel.tsx`) that resets cleanly per question.
- **Cross-Browser Smoke Spec & Opt-In WebKit/Firefox Projects.** Added `tests/browser/cross-browser-smoke.spec.ts` (`npm run test:e2e:smoke`) verifying zero React `#418` hydration mismatches, Bridge English-first coaching peek, and offline share-link playback without `speechSynthesis`, plus opt-in `PLAYWRIGHT_CROSS_BROWSER=1` WebKit/Firefox targets in `playwright.config.ts`.

### Fixed

- **Eliminated `/demo` Static-Prerender React Hydration Mismatch (`#418`).** `PlayableApp.tsx` now uses `useSyncExternalStore` to render the deterministic English loading shell on the server and initial hydration pass before switching to the browser's saved/detected language (`zh` or `en`), verified by SSR unit tests and real-browser console error assertions.

### Changed

- **Infinite Tome Shell & Midnight Study Dark Theme.** Replaced cyberpunk header/footer relics in `PlayableApp.tsx` with a warm `Newsreader` Infinite Tome shell (compacting during active sessions) and upgraded `.dark` tokens in `globals.css` from neon violet to WCAG AA/AAA Midnight Study Moonlight Indigo & Warm Amber. Harmonized `MissionReport.tsx`, `ListenFirstQuestion.tsx`, `BattleScene.tsx`, `EvidenceHighlightQuestion.tsx`, `SentenceBuilderQuestion.tsx`, `InputSection.tsx`, `LearnerFocusToggle.tsx`, and `PracticePlanPanel.tsx`.
- **Reading-First Question Panel & Collapsible `StrategyPouch`.** Reordered `BattleQuestionPanel.tsx` so the English task precedes optional metacognitive tools, collapsed `StrategyPouch.tsx` by default behind a 44px disclosure button (auto-expanding on active tool use, resetting per question), and reorganized the feedback drawer into a 3-zone reflection layout.

## Unreleased - 2026-12-21 — Open Pedagogy Standards V5 (S01–S06) (`feat/open-pedagogy-v5`, stacked on `feat/classroom-ecosystem-v4`)

The per-task ledger is `docs/OPEN_PEDAGOGY_V5/PROGRESS.json`; the blueprint is `docs/OPEN_PEDAGOGY_V5/BLUEPRINT.md`. Zero new npm dependencies, zero Dexie schema bumps, zero AI requests, and zero real student data; the 8-key classroom receipt allowlist and honest research boundaries remain unchanged.

### Added

- **Open `.wqpack.json` v1 JSON Schema, Specification & Standalone CLI (`S01`).** Draft 2020-12 `schemas/wqpack.v1.schema.json`, `docs/WQPACK_SPEC.md`, pure `jsonSchemaSubset.ts` + `packValidatorReport.ts` (40 unit tests), and zero-dependency Node 24 CLI `scripts/validate-pack.mjs` (`npm run validate:pack -- --builtin`, external file paths, `--json`, `--strict`).
- **Safe RFC-4180 CSV & Anki-Compatible TSV Curriculum Interop (`S02`).** `src/lib/data/packInterop.ts` (42 tests) and `src/components/educator/PackInteropPanel.tsx` inside `EducatorPackStudio.tsx` supporting bidirectional RFC-4180 CSV and Anki 2.1.54+ plain-text TSV (`#separator:tab`, `#html:false`) with OWASP formula neutralization, e-mail/phone privacy refusal, and structural anti-promotion forcing every imported row to `practice · educator-edited`.
- **Interactive Synthetic Evaluator Sandbox (`S03`).** `src/lib/data/evaluatorSandbox.ts` and `src/components/sandbox/EvaluatorSandboxModal.tsx` providing 3 zero-PII deterministic evaluator personas (*Day 1 Fresh Desk*, *Day 8 Memory Echoes, Gold Seals & 4-Week Digest*, *Classroom 12-Receipt Heatmap & IRB Cohort Export*) isolated strictly to `seat-turtle` (`Default Desk` untouched), stamped `SYNTHETIC DEMO DATA — ZERO REAL STUDENT RECORDS`, enforcing `dataOrigin: 'synthetic-simulation'` in `ClassroomSummaryPanel`, and supporting `/demo?sandbox=open`.
- **Automated Privacy, Standard & Bundle Budget CI Guard (`S04`).** `src/lib/data/budgetAudit.ts` and `scripts/audit-budgets.mjs` (`npm run audit:budgets`) verifying zero unapproved external URLs across `src/` & `public/`, strict 8-key `classroomReceipt` allowlist, `public/sw.js` parity, built-in 6-chapter `.wqpack.json` v1 standard + 28/28 Gold-Seal slots + advisory ceiling `<= 33`, and Next.js static JS chunk ceilings.
- **Public `/project` V5 Showcase Parity & Pack Authoring Contributor Guide (`S05`).** Updated `src/app/project/landingI18n.tsx`, `sections.tsx`, and `LandingPage.test.tsx` (EN/ZH parity + `/demo?sandbox=open` CTA) and expanded `CONTRIBUTING.md` with `.wqpack.json` v1 community pack authoring instructions and the 9-command gate.
- **Open Pedagogy V5 Real-Browser Spec (`S06`).** `tests/browser/open-pedagogy-v5.spec.ts` validating Evaluator Sandbox personas + light/dark axe, CSV/Anki Studio interop + PII block, and `/project` V5 parity + deep-link at 390px with zero AI requests.

## Unreleased - 2026-12-21 — Classroom Ecosystem V4, Waves 1–4 (R01–R10) (`feat/classroom-ecosystem-v4`, stacked on `feat/pedagogy-mastery-v3`)

The per-task ledger is `docs/CLASSROOM_V4/PROGRESS.json`; the blueprint is `docs/CLASSROOM_V4/BLUEPRINT.md`. Nothing here changes an evidence contract, what is sent to an AI provider (nothing is: every flow runs with zero AI requests), or the eight-key classroom receipt allowlist. The Dexie schema version is unchanged (the shared-tablet seats add databases, not a migration). No real-student outcome is claimed, and the dashboard's counts remain support evidence, never a judgement of a learner. Engineering is complete for `R01`–`R10`; the open gates are human or external (educator approval `system-reviewed` → `educator-approved`, an iOS Safari hardware spot-check including offline install, an IRB / guardian-approved pilot).

### Added

- **Offline-first PWA (`R01`).** `src/app/manifest.ts` (*Word Quest: Infinite Tome*, `start_url: /demo`, `display: standalone`, two hand-authored SVG icons) and `public/sw.js`, a service worker that precaches the learner desk, the `/project` showcase, the manifest, the icons and the hashed app shell, and caches **only same-origin GET requests** — never `/api/*`, never a request with an `Authorization` header, never a URL whose query names a key, token, secret or session, never an AI host; `pwaPolicy.ts` executes the real worker in 99 tests. The learner desk's **Classroom Resilience** badge (`OfflineStatusBadge`) reports device state only (*Offline Ready · Local-first* / *Offline · All 6 chapters & reviews still work*) and announces a change calmly.
- **Zero-server share link and offline QR code (`R02`).** `/demo#wqpack=…` carries a built-in chapter reference (`b:<id>`) or a compressed bundle (`u:` / `z:`, a zero-dependency raw-DEFLATE encoder in `packShareBundle.ts`) through the same `parseUnitPackJson` gate as a file import; the fragment is consumed once with no reload, a tampered link raises an honest `role="alert"`, and a later valid link still imports. `qrSvg.ts` draws the QR code as an SVG with a pure-TypeScript ISO/IEC 18004 encoder (versions 1–40) — no QR service; it appears in the `PackSharePanel` and as a stamp on the printable worksheet.
- **Step-by-step Educator Sign-Off Queue (`R03`).** `educatorSignOff.ts` checks each item with three blocking checks (`no-stem-leak`, `no-hint-leak`, `measurement-context`) and two advisory ones; `EducatorSignOffModal` shows one item at a time with its answer key, hint, explanation, bilingual coaching and check results. Approving is per item (no "approve all"), a saved edit revokes the approval, and a pack is stamped `educator-approved` only when every selected item carries one. Approvals are anonymous local workflow stamps: no name, email, school or device detail is stored or exported.
- **Six anonymous local seats (`R04`).** `seatProfiles.ts` — a fixed bilingual catalog (**Default Desk, Owl, Fox, Otter, Robin, Turtle Seat**) with no free-text field; each non-default seat owns its own IndexedDB database (`WordQuestDB__<seatId>`) and `localStorage` namespace through a transparent Dexie proxy in `schema.ts` with **no schema-version bump** (the default seat keeps the legacy database). The **Seat Switcher** hands the desk over in one tap; **Clear This Seat** removes only the active seat's records after an explicit confirmation.
- **Bridge Track Chapters 5 and 6 (`R05`).** *Cloudbridge Weather Station* (`starter-cloudbridge-weather`) and *Archive of Forgotten Letters* (`starter-forgotten-letters`), `gradeBand: 'bridge'` (lower-secondary / CEFR A2 → B1), 20 reviewed items and five illustrated story pages each, authored in the `buildReviewedUnitPack` mold: the library is now **six chapters, 124 reviewed items, 30 illustrated story pages**, the offline Gold-Seal matrix stays **28 / 28**, and the Storybook Shelf gained `All / Foundations / Bridge` track filters with a bilingual track pill on every card.
- **Deterministic zero-key Passage-to-Pack Draft Assistant (`R06`).** **Draft from Passage**, the third Pack Studio source (`PassageDraftPanel` + `passagePackDrafter.ts`): an educator pastes an English passage or picks one of two synthetic samples and presses **Generate Local Draft (Zero AI)**; a rule engine drafts practice items across all four mechanics on the device. An e-mail address or phone number in the passage raises a privacy alert and refuses the draft; every draft is `practice · educator-edited` and goes through the same sign-off queue.
- **Four-week Learning Rhythm and the printable Family Learning Note (`R07`).** `longitudinalTrajectory.ts` reads the last four rolling weeks of local answers into a semantic table (attempts, independent share, 24-hour echo, 7-day echo, repairs per week), hides a week's share below `TRAJECTORY_PRIVACY_FLOOR = 3` attempts, names a trend (`rising` / `steady` / `more-support` / `insufficient`) only when two weeks are readable, and files slips under their Gremlins. `LongitudinalDigestCard` shows it on the Guardian Dashboard; `FamilyLearningNoteModal` prints it as one page with week-level counts only, the anonymous seat label (never a name), an explicit *support summary — not a test score or formal assessment* disclaimer and a *Never includes* list, in a print view that strips the dialog chrome.
- **Dark theme, Reading Comfort, keyboard shortcuts (`R08`).** `@custom-variant dark` makes Tailwind v4's `dark:` utilities follow the `.dark` class the settings store toggles (they silently followed the OS before) and opt out inside the fixed-light islands (`[data-light-surface="true"]`: the Guardian Dashboard, `/project`). **Reading Comfort** (a Settings switch) widens letter, word and line spacing on the reading surfaces — appearance only. All four mechanics take guarded keyboard shortcuts (digits `1`–`9`; Sentence Builder `Backspace` / `Enter`; Listen First `R` replay / `S` slower) that stay out of text fields and never override Ctrl / Cmd / Alt (`keyboardShortcuts.ts`, `useMechanicKeyboardShortcuts.ts`).
- **IRB-ready anonymous cohort export and calibration CLI (`R09`).** `researchCohortExport.ts` turns the anonymous receipts loaded into the Class Heatmap into a 17-column allowlisted cohort table (RFC 4180 CSV + JSONL, `word-quest-cohort-export` v1) with two-level small-N suppression (nothing below `COHORT_MIN_RECEIPTS = 3` receipts; every emitted row aggregates at least three contributing receipts), spreadsheet-formula neutralisation and a `dataOrigin` stamp; `npm run simulate:cohort` runs the seeded synthetic Evidence Expedition across all six chapters (50 seeds each, 300 runs) and prints a calibration table marked synthetic.
- **Classroom Ecosystem V4 browser flows (`R10`).** `tests/browser/classroom-ecosystem-v4.spec.ts` runs five flows on a 390px phone with zero AI requests: the manifest, the worker and a real Cache Storage audit; the zero-server share link (cold import, tampered fragment, later valid fragment); the Passage Drafter with one approval in the sign-off queue, a share link a second tab imports, the `Clear all` state and the cohort export locked below 3 receipts; Bridge Track filtering, a seat hand-off with visibly separate Memory Echoes, Dark Theme + Reading Comfort on `<html>`, and a fixed-light Guardian Dashboard through every educator tab and the dark-themed sign-off dialog; and the four-week digest with the printable Family Learning Note. Every screen gets a **whole-page** axe scan.

### Changed

- The built-in zero-key library is **six chapters, 124 reviewed items, 30 illustrated story pages** on two tracks (was four / 84 / 20); the Storybook Shelf lists all six with track filters.
- A pack is exported and shared as `educator-approved` only when every selected item carries an educator approval; otherwise it stays `educator-edited`.
- Dashboard status ink uses the 700 shades of the Tailwind v4 palette (`text-emerald-700`, `text-amber-700`, `text-red-700`) through one `STATUS_INK` map (`metricStatusClass`, `statusIconClass`, the new `serviceRowToneClasses` and `trendDeltaToneClass`); the approved sign-off pill is `text-emerald-800`; a deselected Pack Studio row keeps full ink.
- The V4 axe gate is stricter than the earlier specs': the viewport grows to the full height of the page or panel before each scan (axe only decides contrast and label-in-name for on-screen nodes), anything that still scrolls on its own is stepped through, and a ratio axe measured but only filed as "incomplete" fails the run.
- Documentation: README's *Classroom Ecosystem V4 · Complete* section, feature-table row, Browser E2E and persistence rows, roadmap bullet and the seven-command release gate; `ROADMAP.md` and `TODO.md` record V4 with the final gate numbers; `CHANGELOG.md` (this entry); the Teacher Pilot Handbook covers six chapters, shared-tablet seats, the offline install, the Passage Drafter, Reading Comfort, the four-week rhythm, the Family Learning Note and the cohort export.

### Fixed

Issues found by the V4 accessibility audit (axe in the real browser plus the dashboard's label-in-name unit test), each paired with a focused unit test:

- Settings: the AI model `<select>` had no accessible name (critical axe `select-name`); the API-key field was named only by its placeholder; five `<label>` elements headed groups of buttons and labelled nothing. Each group is now a `role="group"` named by its visible heading, and both native controls are labelled by their visible text with `aria-describedby` hints.
- The Seat Switcher's seat buttons hid their visible text behind `aria-label` (WCAG 2.5.3 Label in Name).
- In the Guardian Dashboard every KPI card, sidebar item and recommendation-row button (Start / Launch / Done / Skip) was named by `aria-label` alone, hiding the visible text (serious axe `label-content-name-mismatch`). The visible text now leads the accessible name and the action or recommendation follows as screen-reader-only text.
- **The fixed-light island leaked in dark theme.** Tailwind emits its `--color-*` aliases on `:root` only, and a custom property inherits as a finished colour, so every token utility inside the Pack Studio and the Class Heatmap (`text-foreground`, `bg-background/70`, `border-border`, …) painted dark-theme colours on the light panel while the app was dark — 128 text nodes below AA, both tab headings at 1:1 (invisible), filed by axe as "incomplete" rather than a violation. `[data-light-surface="true"]` now re-declares every `@theme` alias; `globals.structure.test.ts` keeps the block in step with `@theme`, and the browser spec asserts the resolved aliases and the headings' ink.
- Status ink measured 3.0–3.7:1 on the dashboard's light surfaces ("Operational" 3.50:1, "Watch" 3.05:1, the trend deltas 3.50:1) and moved to the 700 shades; `dashboardToneContrast.test.ts` recomputes every text and icon pair of the tone maps from `tailwindcss/theme.css`, including the translucent Pack Studio pills.
- The approved sign-off pill (`text-emerald-700` on `bg-emerald-500/10` over the row tint) measured 4.37:1 and is now `text-emerald-800`.
- A deselected Pack Studio row dimmed its own status chips to 2.9–3.4:1 through `opacity-70`; the neutral tint and the empty checkbox carry the state now.

## Unreleased - 2026-12-16 — Pedagogy & Mastery V3, Waves 1–4 (Q01–Q12) (`feat/pedagogy-mastery-v3`, stacked on `feat/pedagogy-joy-v2`)

The per-task ledger is `docs/PEDAGOGY_V3/PROGRESS.json`; the blueprint is `docs/PEDAGOGY_V3/BLUEPRINT.md`. Nothing here changes an evidence contract, the Dexie schema, a receipt field, or what is sent to an AI provider (nothing is: every flow below runs with zero AI requests), and no real-student outcome is claimed. Engineering is complete for `Q01`–`Q12`; the open gates are human or external (educator approval `system-reviewed` → `educator-approved`, an iOS Safari hardware spot-check, an IRB / guardian-approved pilot).

### Added

- **Cross-pack Memory Echo resolver** (`Q01`). `retentionProbeResolver.ts` turns each due 24-hour / 7-day Memory Echo (`buildDueRetentionProbes`) into one ready-to-launch, reviewed, zero-support `delayed-probe` by scanning the active pack, every built-in chapter, and the controlled pack: the same family (or equivalence group) first, else a reviewed same-objective, same-stage probe re-tagged with the scheduled family so the answer still closes the echo; never the original learning context, never a promoted practice or transfer item. `learningRunAdapter.ts` fills measurement nodes across packs the same way. `summarizeOfflineMeasurementCoverage()` audits which `(objective, slot)` pairs hold reviewed content and found 13 empty pairs across the first three chapters.
- **Chapter 4 · *Lantern Market of Irregular Verbs* and the complete offline Gold-Seal matrix** (`Q02`). A fourth built-in chapter, `starter-lantern-market` (authored in `lanternMarketPack.ts`; the item shape and leak-safe copy shared with `starterUnitPacks.ts` moved to `starterPackAuthoring.ts`), with 25 `system-reviewed` items: 12 practice items — `make → made`, `write → wrote`, `buy → bought`, `come → came` with `maked / writed / buyed / comed` planted as traps, the Clock-Thief, `IRREGULAR_PAST_HINT`, bilingual coaching for every wrong option, and L0 free typing on the two irregular Spot & Fix items; a third-person `-s` routine (`lights`) and the place preposition `between`, each as a Spot & Fix plus a Sentence Builder whose trap tiles are that sibling's coached wrong options; reading detail, inference, pronoun reference, and vocabulary in context (`dim`) — plus the 13 measurement items the audit was missing (`present_simple` day-7 + transfer; `vocab_context_meaning` day-1 / day-7 / transfer; `pronoun_reference` day-1 + transfer; `preposition_place_time` day-1 + transfer; `reading_detail` day-1 + day-7; `reading_inference` day-1 + day-7), every one a plain zero-support choice with bilingual coaching. A five-page illustrated story chapter (`lantern-arch`, `ink-stall`, `tea-stall`, `ribbon-bridge`, `midnight-glow`) with five new offline inline-SVG scenes joins the Storybook Chapter registry.
- **Memory Echo Ready card and the Memory Echo + FSRS Review Hub** (`Q03`). `MemoryEchoCard.tsx` on the learner desk (Kid Focus and Full mode) whenever a 24-hour or 7-day echo is due: both stages and the skills in both languages, an explicit "No AI request is made", and one tap into a zero-support `delayed-probe` sitting whose correct answers persist as `delayed-independent` evidence. `SRSDashboard.tsx` is one Review Hub for Memory Echoes and FSRS reviews (WCAG AA, Escape and focus trap, reduced motion).
- **Untimed Daily Warm-Up & Memory Quest** (`Q04`). The 60-second countdown and auto-advance are gone. `dailyWarmup.ts` builds a deterministic, date-seeded six-question warm-up that puts due Memory Echoes first and fills the rest with reviewed practice items; the learner's own **Next Question** tap is the only way forward, a Memory Echo offers no hint and records a correct answer as `delayed-independent`, a hinted practice answer is honestly `supported`, and every row carries the reviewed item's objective, family and `reviewerStatus`.
- **Bilingual Gremlin Casebook with Counter-Attack Practice** (`Q05`). `MistakeNotebook.tsx` became the Gremlin Casebook on a new data layer, `gremlinCasebook.ts`: every local mistake is filed under the Misconception Gremlin that owns it (an exact reviewed-stem match, then the record's own signals, then a calm `general` group), grouped newest first, with a bilingual strategy tip per Gremlin and **Counter-Attack Practice**, a reviewed, zero-AI session for that Gremlin drawn from the active chapter, then every built-in chapter. Never a junk `Option 1`: a record is rebuilt from its own authentic options, from the reviewed item with the same stem, or as free recall. Casebook replays are measurement-stripped (a replay is review, never a fresh probe).
- **Story page Read-Along** (`Q06`). The 20 inline SVG scenes moved to `StorySceneArt.tsx` (`StoryChapterCard.tsx` 1174 → 408 lines). A restored chapter offers **Read Page Along** (sentence-by-sentence with the current sentence highlighted), **1× Normal / 0.75× Slow Story**, and a per-page **Read Aloud ✓** self-check; nothing in it is scored or stored as evidence. On a device with no speech engine the button is disabled with *"Audio is not available on this device … Nothing is lost."* (zero penalty). Also fixed a LearningRunMap live-region regression and the `packId` reset.
- **Educator Pack Studio Measurement Readiness Matrix** (`Q07`). `StudioCoverageMatrix.tsx` (pure helpers in `studioCoverage.ts`) audits the studio's live selection through `summarizeOfflineMeasurementCoverage()`, so it can never disagree with the resolver audit: a `This Pack` / `Full 4-Chapter Library` scope switch, a 7 × 4 semantic table in a keyboard-focusable scroll region, an honest summary badge, and a per-chapter breakdown with a one-tap **Inspect Chapter**. It counts reviewed items, never student results, and keeps every existing `data-testid`.
- **`gameStore.ts` decomposed** (`Q08`) into leaf `types.ts` plus `achievementBridge`, `answerPersistence`, `answerSubmission` and `sessionLifecycle` (1421 → 410 lines) with a strictly acyclic top-down graph, exact microtask timing, and 100% export parity.
- **`MissionReport.tsx` decomposed** (`Q09`) into `missionReportLogic.ts` plus five modular report cards (926 → 275 lines) with byte-identical rendered DOM across 25 scenarios.
- **Honest public showcase** (`Q10`). `/project` carries the V3 facts in English and 中文 (four mechanics, Strategy Pouch, six Gremlins, four chapters / 84 items / 28 offline Gold-Seal slots, the strict 8-key receipt allowlist, honest *concept illustration* labels, the research boundary) with WCAG AA contrast, 44px CTAs, and reduced motion.
- **Invariant constitution and simulation expanded** (`Q11`). `pedagogyInvariants.test.ts` 47 → 60 tests (57 practice → day-1 → day-7 → Gold Seal walks, 730 Daily Warm-Up queues, six-Gremlin Casebook classification with a 500-record fuzzer, 20 Read-Along pages, the 8-key receipt allowlist); `learningRunSimulation.test.ts` 28 → 52 tests (four-pack cross-pack measurement, 500 seeds per pack); `gremlinCasebook.ts` hardened against a corrupted placeholder `correctAnswer`.
- **Pedagogy V3 browser flows** (`Q12`). `tests/browser/pedagogy-mastery-v3.spec.ts` runs five flows on a 390px phone with zero AI requests, a full-page axe scan (serious/critical WCAG 2.1/2.2), and a no-overflow check on every screen: (1) a returning learner's two due Memory Echoes — the card, a zero-support sitting, `delayed-independent` evidence that advances objective mastery, two restored pages whose Read-Along falls back with zero penalty on a device with no speech engine, and two Gold seals while untouched objectives stay locked; (2) the untimed Daily Warm-Up — no countdown anywhere, manual Next only, an unhinted echo earning retention evidence and a hinted answer staying supported; (3) the Gremlin Casebook — bilingual strategy tips, the authored Trap cue for the picked option, no junk options, and a Counter-Attack session that records honest independent practice; (4) Chapter 4 from the Storybook Shelf and the Measurement Readiness Matrix at `13 / 28` in pack scope and `28 / 28` in library scope, re-counting live to `27 / 28` when the teacher unticks the one item that fills a slot, with the stale build cleared; (5) `/project` in English and 中文.

### Changed

- The built-in zero-key library is **four chapters, 84 items, 20 illustrated story pages** (was three / 59 / 15), and `summarizeOfflineMeasurementCoverage()` now reports `complete: true` with `missingSlots: []`: every one of the seven canonical objectives holds a reviewed `practice`, `day-1`, `day-7`, and `transfer` item offline. The resolver suite walks each objective from one practice answer through both echoes to a Gold Seal with no pack active.
- The Storybook Shelf lists Chapters 2–4 and its hint says "Four built-in story chapters" (EN + 中文); the Pack Studio chapter pills list all four chapters.
- `pedagogyInvariants.test.ts` now pins the four-chapter library (84 items, 52 grammar-form stems, 51 coached items, 27 measurement items, 672 strategy cells, 400 stressed twin-repair sessions, 20 story pages, 84 worksheet rows), and `learningRunSimulation.test.ts` runs the 500-seed expedition with Chapter 4 active too.
- Documentation: README's *Pedagogy & Mastery V3* section, feature-table row, Browser E2E row and roadmap bullet now cover `Q01`–`Q12` with the open human gates; `TODO.md` and `ROADMAP.md` record V3 with the final gate numbers; the Teacher Pilot Handbook's content table names the fourth chapter, Step 1 lists all four chapter pills and the Measurement Readiness Matrix, the session notes name the Memory Echo Ready card and the untimed Daily Warm-Up, Week 2 · S6 offers the Casebook's Counter-Attack Practice, and Section 5 covers the story-page Read-Along; the Playwright shelf flow lists Chapter 4.

### Fixed

Nine issues found by the V3 browser spec, each paired with a focused unit test:

- The Daily Warm-Up dialog and the Memory Echo + FSRS Review Hub dialog rendered inside the desk's `relative z-10` container, where on a phone the fixed settings gear (z-50 in the root stacking context) sat on top of the header's Exit / close button (serious axe `target-size`, WCAG 2.2). Both now portal into `<body>` at `z-[80]`.
- Gold seal ink (`text-yellow-700` on `bg-yellow-100`, about 4.0:1 under the hint line's `opacity-90`) failed serious axe `color-contrast` the first time a Gold seal rendered; now `text-yellow-800` (about 5.2:1).
- A Memory Echo sitting, Daily Warm-Up, or Counter-Attack session that draws reviewed built-in items without registering an active pack was labelled by its context line instead of its chapter. `starterChaptersInSession` names the chapter(s) from the items' own provenance, bilingually; an imported `.wqpack.json` keeps its context-line label.
- The Casebook's authored **Trap cue** reached only an option-less record, which the battle never writes (`answerLearningEvidence.ts` always stores a mistake with its options and key). A record that keeps its own authentic options now also carries the reviewed item's coaching for the very option the learner picked, re-keyed to the options actually on the card and never the correct answer.
- Gremlin glyphs were painted in the raw Okabe-Ito `accent.hex`, a graphics colour (`#D55E00` on white = 3.86:1, serious axe `color-contrast`); the declared `accent.token` fails AA for three of six Gremlins too. The hue now rides on the chip as a decorative tint and the glyph stays in `text-foreground` (AA in light and dark mode by construction).
- `/project` scrolled sideways at 390px: a `ScrollReveal direction="left"` sits at `translateX(+24px)` while off-screen, and `#strategy-pouch` was the one sliding section without `overflow-x-hidden`.
- `/project`'s evidence list wrapped each `<li>` in a reveal `<div>`, invalid HTML that axe's serious `list` / `listitem` rules flag; the reveal now sits inside the `<li>`.
- The `/project` language toggles showed `EN` / `中文` but carried `aria-label`s without that visible text (serious axe `label-content-name-mismatch`, WCAG 2.5.3); each accessible name now leads with its visible shorthand.
- One stale assertion in the V2 browser spec: `pedagogy-joy-v2.spec.ts` Flow 4 still counted **three** Pack Studio chapter pills, which Q02's Chapter 4 had already made four. The per-task gates through `Q11` ran lint, Jest and build only, so the full E2E suite had not been re-run against Chapter 4 until this gate; the flow now asserts four pills and names Chapter 4 among them.

### Release gate (final `Q12` tree)

- `npm run lint` — 0 errors, 0 warnings
- `npm test -- --runInBand` — 140 suites, 1871 tests
- `npm run test:eval` — 5 passed
- `npm run test:sim` — 52 passed
- `npm run build` — 0 warnings
- `npm run test:e2e` — 20 passed in 6 files (15 existing + 5 new)

## Unreleased - 2026-12-09 — Pedagogy & Joy V2, Waves 2 & 3 (P10–P18) (`feat/pedagogy-joy-v2`, stacked on #39)

One consolidated entry for Waves 2 and 3; the per-task ledger with commit hashes is `docs/PEDAGOGY_JOY_V2/PROGRESS.json`, the design and invariants are `docs/PEDAGOGY_JOY_V2/BLUEPRINT.md`. Nothing here changes an evidence contract, the Dexie schema, a receipt field, or what is sent to an AI provider (nothing is: every browser flow below runs with zero AI requests).

### Added

- **Trap tiles and L0 free production** (`P10`). Sentence Builder items may carry `distractorTiles` — coached wrong options of a sibling Spot & Fix item of the same construct, interleaved deterministically (FNV-1a), unmarked in the DOM, and hidden from support level 2 up — so building a sentence takes real grammatical discrimination ("Watch out: 2 extra trap words do not belong."). Spot & Fix items may opt into `allowFreeInput`: at support level 0 the learner types the fix from memory and submits with Enter; *Show choices (counts as a clue)* is a one-use, honestly recorded `hintUsed` fallback.
- **Two curriculum storybook packs and the Storybook Shelf** (`P11`). *Moonlit Botanical Observatory* (present simple `-s`, `in / on / at / under`, reading detail) and *Harbor of Whispering Maps* (pronoun reference, inference, irregular past `found / took / gave` with `finded / taked / gaved` planted as traps) join the Golden Pack: 18 items each, 59 items across three chapters, 15 illustrated story pages with offline inline-SVG scenes. The Storybook Shelf on the home desk (also in Kid Focus Mode) launches Chapters 2 and 3 with zero AI; the Pack Studio gained a chapter selector.
- **Strategy Independence and Twin-Repair Transfer analytics** (`P12`). `strategyAnalytics.ts` is a pure derivation over the local-only `strategyUsed` / `isTwinRepairCheck` tags: tool usage counts, the most-used tool, whether the same objectives were later solved with no tool and no hint (strictly later than the tool), and delayed Twin Verification Check outcomes with the percentage hidden below three re-checks. Shown in Adult Three Questions Q2; the receipt allowlist is untouched.
- **Pack Studio live editor and printable worksheet** (`P13`). `StudioItemEditor.tsx` edits the stem, hint, explanation, reviewer status, and one bilingual coaching tip per wrong option; `validateStudioItemDraft` runs on every keystroke and turns its banner into an alert that blocks Save on a grammar stem that prints its answer, an empty stem or explanation, or an unreviewed status, while a hint that gives away a longer answer stays a warning. `applyStudioItemDraft` rebuilds `distractorFeedback` through the sanitizer, so a blank tip disappears and coaching can never attach to the answer. `PrintableWorksheetModal.tsx` prints a student sheet built field by field (Spot & Fix keeps its bug, Sentence Builder prints the tile pool plus traps, Evidence Highlight prints the passage except for grammar-form objectives) with blank Name / Date lines and a Teacher Answer Key that is off by default and starts on its own printed page.
- **iOS/WebKit-resilient TTS with a zero-penalty audio fallback** (`P16`). `tts.ts` re-reads `window.speechSynthesis` on every call (no stale engine cache), resumes a paused engine, tracks the active utterance so superseded `interrupted` / `canceled` errors are ignored, prefers installed offline voices, and reports `stalled` when nothing has started after 2.5 s. `detectSpeechLocale` picks the voice from the spoken text, so an English target is always spoken in English on a Chinese UI. Listen First latches `unsupported` / `error` / `stalled` for the current item: the transcript appears by itself with "This does not count as a clue", and nothing calls `onRequestTextClue`.
- **Cross-pack pedagogical invariant suite** (`P17`). `pedagogyInvariants.test.ts` (47 tests) checks all 59 items of the three chapters: zero answer leakage, distractor-feedback integrity, strategy tools across 472 item × tool × language cells, twin-repair bounds over 300 stressed sessions, Silver seal fairness, story-page restoration, worksheet key isolation, and 8-key receipt sentinels; the suite was mutation-tested against 56 hand-broken rules. `learningRunSimulation.test.ts` runs the 500-seed expedition with each starter pack active.
- **Bilingual Teacher Pilot Handbook** (`P18`). `docs/TEACHER_PILOT_HANDBOOK.md` (English + 中文) is a zero-jargon quickstart for a two-week zero-cloud, zero-API-key pilot with the three built-in chapters: the 15-minute educator review (Pack Studio review and edit, `system-reviewed` -> `educator-approved`, `.wqpack.json` export, printable worksheet with the key off), a 3 x 10-minute weekly rhythm, how to read motivation signals separately from learning signals, how anonymous receipts reach the Class Heatmap and why percentages stay hidden below three attempts, iPad / Safari audio notes, and an ethics and privacy checklist.
- **Pedagogy V2 browser flows 3-5** (`P10`, `P11`, `P18`). `tests/browser/pedagogy-joy-v2.spec.ts` now runs five flows on a phone with zero AI requests, a full-page axe scan (serious/critical WCAG 2.1/2.2), and a no-overflow check on every screen: (3) the mechanic-as-scaffold ladder at 375px in light and dark — a Sentence Builder with two trap tiles, an L0 Spot & Fix typed from memory, then the same rung after *Show choices* (`independent`, `independent`, `supported`); (4) the Storybook Shelf launching Chapters 2 and 3 from the home desk and in Kid Focus Mode, and the Pack Studio exporting any chapter; (5) the pilot kit at 390px — the live editor blocking a stem that prints its answer, a saved bilingual coaching edit with an `educator-approved` status in the export, the worksheet with its key off and a keyboard-scrollable preview, a Listen-First item on a page with no speech engine recorded `independent` / `hintUsed: false`, and the Strategy Independence line of Adult Three Questions Q2 after a later solo session.

### Changed

- `ParentDashboard.tsx` (2,730 -> 1,147 lines) and `InputSection.tsx` (1,260 -> 495 lines) are decomposed into `dashboard/` (`dashboardFormatters`, `DashboardWidgets`, `ReportExportView`) and `input/` (`inputHelpers`, `LearnerFocusToggle`, `PracticePlanPanel`, `MaterialComposerPanel`, `PackShortcutsSection`, `useMaterialAttachments`) with every existing test, `data-testid`, and behaviour intact (`P14`).
- `src/db/db.ts` (2,610 -> 51 lines) is a byte-identical split into `src/db/schema.ts` (the Dexie schema) and four repositories under `src/db/repositories/` (`fsrsAndCacheRepo`, `masteryAndEventsRepo`, `profileAndTasksRepo`, `telemetryRepo`) plus `sharedRepoHelpers`; `db.ts` remains a thin re-export barrel (113 -> 113 exports, acyclic import graph), so no import breaks (`P15`). `AGENTS.md` names `src/db/schema.ts` as the module to change deliberately when a persisted field changes.
- A Listen-First transcript that the *device* reveals is not a hint (`P16`). Only the learner's own *Show Text Clue* tap records `hintUsed`; an unsupported, erroring, or stalled engine shows the text and leaves the evidence untouched.
- Documentation sync (`P18`): the README gains a *Pedagogy & Joy V2, Waves 2 & 3* section, updated feature-table and E2E rows, the handbook link, and the `src/db/schema.ts` + repositories layout; `ROADMAP.md` and `TODO.md` record Waves 1-3 as engineering-complete and list the three open human / external gates (educator approval, an iOS Safari hardware spot-check, an ethics-approved real-student pilot); `docs/PRIVACY_AND_AI_SAFETY.md` documents read-aloud, the optional voice-answer control, the zero-penalty fallback, and that Waves 2-3 added no persisted learner field; `docs/PEDAGOGY_JOY_V2/BLUEPRINT.md` marks Waves 2 and 3 complete with the as-built details.

### Fixed

- **The receipt allowlist count.** Six documents and two ledger notes called the `word-quest-classroom-receipt` allowlist "nine-field" / "9 字段"; the format has always had exactly **eight top-level keys** — `format`, `version`, `dateBucket`, `packId`, `totalAttempts`, `hintUsedCount`, `objectives`, `causeTagCounts` (`RECEIPT_KEYS` in `classroomReceipt.ts`). Every mention is corrected; the format itself is unchanged.
- **The printable worksheet preview was not keyboard-scrollable** (`P18`, found by the new full-page axe gate: `scrollable-region-focusable`, serious). On a phone the sheet is taller than the dialog and holds no focusable control, so a keyboard user could not scroll the preview. The preview is now a labelled, focusable scroll region (`role="region"`, `tabIndex={0}`): Tab reaches it from the Print button, the arrow / Page / Home / End keys scroll it, and one more Tab wraps back to Close. Component tests cover both languages.
- On a Chinese-language UI the battle narrator could read an English question with a Chinese voice; the battle interface now applies the same `detectSpeechLocale` rule as Listen First and the story reader (`P16`/`P17`).

### Verification

- `npm run lint` — 0 errors, 0 warnings
- `npm test -- --runInBand` — 122 suites, 1316 tests passed
- `npm run test:eval` — 5 tests passed
- `npm run test:sim` — 22 tests passed
- `npm run build` — compiled and type-checked cleanly, 0 warnings
- `npm run test:e2e` — 15 passed (14 existing + 1 new)

## Unreleased - 2026-12-08 — Pedagogy & Joy V2, Wave 1 (P01–P09) (`feat/pedagogy-joy-v2`, stacked on #39)

One consolidated entry for the whole of Wave 1; the per-task ledger with commit hashes is `docs/PEDAGOGY_JOY_V2/PROGRESS.json`, the design and invariants are `docs/PEDAGOGY_JOY_V2/BLUEPRINT.md`. Nothing here changes an evidence contract, a Dexie schema, a receipt field, or what is sent to an AI provider (nothing is: every flow below runs with zero AI requests).

### Added

- **Silver seal fairness and the Anti-Gremlin Playbook** (`P01`). Silver now unlocks on independent recall on **two distinct items** *or* independent recall plus a completed Gremlin repair, so a learner who never needs a repair can reach it. A new `distinctIndependentItemCount` helper counts items by `itemFamilyId` (else page identity), so two variants of one family count once and an anonymous repeat counts not at all. Every Gremlin card in the Story Codex unfolds into an accessible, bilingual playbook (cause → strategy → bilingual tip) with a "Practice beating this Gremlin" action.
- **Irregular past verbs and the anti-overgeneralization guard** (`P02`). The Clock-Thief's bilingual tagline and tip now teach both moves: regular verbs take `-ed` (`visit -> visited`) and high-frequency irregular verbs shape-shift (`go -> went`, `see -> saw`). Three leak-free irregular items joined the Golden Pack (20 -> 23 items; 17 interactive + 6 measurement), each offering the overgeneralized form (`goed`, `seed`) as a distractor, plus an irregular-past transfer item.
- **Diagnostic distractor feedback** (`P03`). `distractorFeedback.ts` is a pure, allowlist-sanitised, integrity-guarded map from a wrong option to a bilingual coaching tip and cause tag. It is authored on 8 key trap items of the Golden Pack (24 entries), rebuilt by the pack validator (any entry that targets the correct answer or a non-option is dropped with a warning), carried in memory only, and rendered inside Lumi's amber repair drawer next to the learner's own answer (`learner-wrong-answer`, `distractor-coaching`) for choice and typing / Spot & Fix misses alike.
- **Twin Verification Check** (`P04`). After a successful immediate repair, one unused `practice` sibling of the same construct — strictly different `contextId` and stem, closest `equivalenceGroup` first — is scheduled two pages later as an ordinary support-level-1 retrieval (`twin-repair-badge`). `twinRepair.ts` is pure; the queue anchor keeps the twin at its slot while the rest of the tail is re-prioritised. Measurement items are never consumed, the pool is the teacher's active pack (reviewed controlled content as fallback), at most two twins per session and none once a session reaches twelve items, and a twin never claims delayed or transfer evidence.
- **M2 Strategy Pouch (语言策略袋)** (`P05`, `P06`). Four in-question linguistic strategy tools are offered before answering, at most three per item: *Time Lens*, *Subject Link*, *Eliminate One Trap*, *Echo Read*. `linguisticStrategies.ts` is a pure engine with a strict honesty contract (every tool is `countsAsHint: true`, `maxEvidenceStrength: 'supported'`, no damage or XP multiplier) and a leak guard: no tool prints the answer, `eliminate-trap` never crosses it out and leaves two options, authored coaching that names the answer is redacted sentence by sentence before reuse, prepositions and referents are never leaked as clues, and `echo-read` voices every option identically in display order. `StrategyPouch.tsx` renders ≥ 44px tool buttons, the clue / crossed-out-option / echo payload, and the paper-test habit it is meant to leave behind; crossed-out options are struck through, disabled, and labelled in words in both the choice grid and Spot & Fix. The store records the first tool opened as a local, non-indexed `strategyUsed` and forces `hintUsed` / `supported` evidence for the attempt. When tools were on the table and the learner solved the item with the pouch shut, Lumi adds an `independent-strategy-praise` note.
- **Restored Storybook Chapter** (`P07`). `storyChapter.ts` holds the five-page "Lost Clockwork Library" chapter and derives page restoration monotonically from the session's correct-answer count (a miss never removes a page; zero correct means zero pages). `StoryChapterCard.tsx` renders it on the Mission Report and the expedition summary with five inline SVG vignettes, ≥ 44px page tabs with roving tabindex and arrow / Home / End keys, an optional Chinese peek that resets on every page, Listen / Stop narration honouring the TTS setting, and `data-export-private`. Purely cosmetic: it never writes to mastery, FSRS, rewards, or receipts.
- **Anti-Gremlin counter-attack** (`P08`). "Practice beating this Gremlin" in the Story Codex playbook launches a real, zero-AI session of up to three reviewed `practice` items for that Gremlin's objectives (Golden Pack first; reviewed controlled content tops it up; no stem or context repeats). `gremlinPractice.ts` is pure and deterministic.
- **Kid Focus Mode (儿童专注模式)** (`P08`). A one-tap, ≥ 44px toggle on the home screen folds the material composer, OCR/attachments, AI mission controls, and sample missions away and leaves a calm storybook desk (Lumi, Today's Evidence Expedition, Golden Storybook Pack, Import Unit Pack, Story Codex). Presentation only, defaults to OFF, persisted with the other settings.
- **Storybook Pack Restoration HUD** (`P08`). Free-play `.wqpack.json` / Golden Pack sessions (outside an Evidence Expedition) show one calm header — chapter title, live story-page bar with amber repair sparks, `Page X / N`, and a standing reassurance — instead of hearts, level, score, merchant, inventory, and root fragments, which stay hidden for these sessions.
- **Pedagogy V2 real-browser spec** (`P09`). `tests/browser/pedagogy-joy-v2.spec.ts` runs two flows on a 390px phone with zero AI requests, a full-page axe scan (serious/critical WCAG 2.1/2.2) and a no-overflow check on every screen: (1) a four-item Strategy Pouch session whose tool answer is persisted `supported` / `hintUsed` / `strategyUsed`, whose two distinct untouched items are `independent` with Lumi's praise, whose post-tool item is honestly scaffolded, and whose objective earns a zero-error Silver seal while two untouched objectives stay locked; (2) a full Golden Storybook Pack session — deliberate `visits` miss, diagnostic coaching inside the amber drawer, zero penalty, immediate repair with its amber spark, the Twin Verification Check on page 5 of 12 in a strictly different sentence, and the fully restored five-page chapter — with every persisted row asserted (12 answers: 1 miss, 1 `supported` repair, 1 `supported` twin, 8 `independent`, 1 scaffolded `supported`).

### Changed

- Unit Pack sessions are zero-punishment, like Evidence Expeditions (`P08`): a miss opens a repair round and never costs health, gold, or the streak, so a pack session can no longer be lost. A session is classified by its authored items' pack provenance; a Twin Verification Check scheduled from an active pack mid-mission never re-classifies a standard mission.
- The browser accessibility gate now scans whole pages (`P08`): home studio desk, Kid Focus desk, battle HUDs and feedback drawers, mission report, Story Codex, every guardian tab, and (with `P09`) a Strategy Pouch, a listen-first Twin Verification Check page, and the storybook chapter with its Chinese peek — instead of branch-owned selectors, and it waits for entrance animations to settle before measuring.
- A Strategy Pouch tool is a hint to the whole system (`P06`): besides forcing `supported` evidence, it feeds the existing adaptive scaffold's `hint-dependence` step, so the next item of the same objective is honestly raised to support level 2 (its clue shows) and is recorded `supported` even if the learner opens nothing. The same already happened after a successful repair (`repair-confirmation`). Both behaviours are now pinned by the browser spec rather than left implicit.
- Documentation sync (`P09`): the README's Story Codex description states the two-route Silver rule and the playbook; the README gains a *Pedagogy & Joy V2, Wave 1* section and feature-table row; `ROADMAP.md` / `TODO.md` record Wave 1 completion and point at the blueprint and ledger for Waves 2–3; the Silver line in `docs/GLM_EXECUTION_PACK/01_GAMIFICATION_AND_JOY_DESIGN.md` no longer contradicts `P01`.

### Fixed

- Legacy WCAG AA contrast debt (`P08`): light-theme `--muted-foreground` is now 7.5:1 on white and 6.5:1 on `bg-secondary` (was 4.2:1 / 3.7:1); guardian dashboard labels use `text-slate-600`; the Continue button caption lost its `opacity-80` (3.7:1 in dark mode). Always-dark RPG surfaces (shop, rewards, inventory bar) and the always-light achievement toast use explicit slate ink instead of theme tokens, and the Story Codex Gremlin glyph uses theme ink. A token-level contrast test pins the arithmetic in both themes.
- The page no longer jumps to the top when a repair or Twin Verification Check is inserted right after an answer, which used to hide the feedback drawer the learner was reading (`P08`).
- The "Solo strategy win" praise no longer appears on an immediate repair (`P09`, found by the new spec). The drawer prints that item's correct answer a moment earlier and the store records the round as `supported`, so the pouch must not call it a solo win; a Twin Verification Check, which is a genuinely new sentence, still earns the praise. Focused component test added.
- The Listen First "Show text" button no longer carries a dangling `aria-controls` (`P09`, found by the new spec). It referenced the transcript's id while the transcript was unmounted, a critical `aria-valid-attr-value` violation on every listen-first page that the selector-scoped gate had never scanned. Focused component test added.

### Verification

- `npm run lint` — 0 errors, 0 warnings
- `npm test -- --runInBand` — 115 suites, 1051 tests passed
- `npm run test:eval` — 5 tests passed
- `npm run test:sim` — 3 tests passed
- `npm run build` — compiled and type-checked cleanly, 0 warnings
- `npm run test:e2e` — 12 passed (10 existing + 2 new)

## Unreleased - 2026-12-02 — EdTech Joy Studio follow-ups (`feat/edtech-joy-studio-followups`, stacked on #37)

### Added

- Browser accessibility gate: `@axe-core/playwright` scans every surface this branch owns (home shortcuts, battle mechanics and feedback drawer, educator tabs, Adult Three Questions, Pack Studio, Class Heatmap, Story Codex dialog) for serious/critical WCAG 2.1/2.2 violations; the zero-key import flow now runs at both 375px and 390px.
- A wrong-answer browser flow: a missed Evidence Highlight or Spot & Fix item queues a repair round that reruns the same mechanic with the clue scaffold visible and is recorded as `immediate-repair` / `supported` evidence.
- `selectSessionItems`: student sessions and Evidence Expedition nodes take at most one item per content family, choosing greedily across mechanics for variety.
- Live-store regression test for mechanic repairs (`gameStore.mechanic-repair.test.ts`) and a protective test that every controlled-pack stem re-infers its declared objective.

### Changed

- Mechanic items (Evidence Highlight, Spot & Fix, Sentence Builder, Listen First) now carry a self-contained standard stem; the interaction is only an alternate renderer, so the text-only SRS re-serve path stays answerable. The battle panel keeps that stem screen-reader-only while a mechanic renders.
- Objective inference from stems is bounded by the declared question type (grammar / vocab / reading); legacy behaviour is unchanged when no type is declared. The mission sanitizer uses the contract-aware canonicaliser so reviewed pack items keep their objective on every path.

### Fixed

- Pre-existing misclassification on the SRS / practice-plan re-serve path: "Which verb…" grammar stems were filed as reading detail, reading passages containing "was"/"did" as past tense, and a vocab stem with "was calm" as past tense.
- Repair rounds for mechanic items collapsed into text-only clozes and lost the renderer they needed.
- Serious contrast failures in the Adult Three Questions card, Pack Studio, and Class Heatmap; the heatmap's scrollable table is now keyboard-focusable.

### Known pre-existing debt (not introduced here, tracked for a follow-up)

- WCAG contrast debt on the legacy home Practice Plan step chips (`text-muted-foreground` on `bg-secondary`) and several `text-slate-500` labels in the guardian dashboard header. The new gate is scoped to branch-owned surfaces so this debt stays visible rather than hidden; a separate PR should fix the legacy styles and then widen the gate.
  - _Resolved in Pedagogy & Joy V2 / P08 (see above): the legacy styles are fixed and the gate now scans full pages._

## Unreleased - 2026-12-02 — EdTech Joy Studio cleanup (`feat/edtech-joy-studio-cleanup`, stacked on #38)

### Added

- Completed repair rounds now light a warm amber repair spark on the story-page progress bar (BattleInterface derives `pageStates` from each question's repair flag — the T07 follow-up that needed `BattleInterface` in scope).

### Changed

- The Spot & Fix Gremlin badge takes its name from the Gremlin registry, so it is bilingual instead of a Title Case slug.
- The facet/action coherence table is exported from `learningTaskContract.ts` and shared with the pack converter instead of being copied.

### Fixed

- Static prerender no longer depends on the build-machine locale: Node 21+ exposes a global `navigator` during prerender, so a zh-CN machine baked Chinese text into the generated `/demo` page and English browsers logged a React `#418` hydration mismatch. `detectPreferredLanguage` only consults `navigator` inside a real browser (node-environment regression test).
- The hydration observation recorded under the EdTech Joy Studio entry above is resolved by this change.

### Verification

- `npm run lint` · `npm test -- --runInBand` (104 suites, 780 tests) · `npm run test:eval` · `npm run test:sim` · `npm run build` · `npm run test:e2e` (8 passed); a Playwright console check confirms no hydration errors on `/demo` from a zh-CN build machine.

### Verification

- `npm run lint` · `npm test -- --runInBand` (103 suites, 778 tests) · `npm run test:eval` · `npm run test:sim` · `npm run build` · `npm run test:e2e` (8 passed)

## Unreleased - 2026-12-02 — EdTech Joy Studio (`feat/edtech-joy-studio`)

### Added

- Four authentic language mechanics that keep the existing evidence pipeline: Evidence Highlight (tap the proof sentence before choices unlock), Spot & Fix (catch a Gremlin's missing `-ed` / `-s` / `in·on·at`), Sentence Builder (tap tiles, prefix lock at support level 2), and Listen First (text reveal is recorded as a hint). Structured interaction payloads are validated by `questionInteractions.ts` and preserved by the mission sanitizer.
- Lumi the Tome Sprite (`TomeCompanion.tsx`, four calm moods) and six bilingual Misconception Gremlins (`gremlins.ts`) with colour-blind-safe accents; a segmented story-page progress bar and a warm amber repair drawer; a winding storybook trail with kid-friendly labels shown alongside the transparent evidence labels.
- Story Codex with Bronze/Silver/Gold seals derived purely from local evidence (cannot be farmed), Gremlin catch counts, and a seven-day lantern calendar that never penalises missed days.
- Versioned `.wqpack.json` Reviewed Unit Packs (`unitPack.ts`): allowlist rebuild, recursive PII/secret denylist, measurement-integrity rejection, per-item quarantine, graceful payload fallback, and a task contract that locks each reviewed objective. The Golden Upper-Primary Unit Pack ("Lost Clockwork Library", 20 synthetic items, all four mechanics, reviewed day-1/day-7/transfer variants) ships in `goldenUnitPack.ts`.
- Zero-key student import on the home screen (Import Unit Pack, Play the Golden Storybook Pack, Open Story Codex) that starts a local session with zero AI requests; the Evidence Expedition adapter draws pack items by exact objective and role.
- Educator Pack Studio (build and download a reviewed pack locally) and Class Heatmap (aggregate anonymous receipts, hidden percentages below three attempts, bilingual five-minute lesson focus, printable brief) behind Guardian Dashboard tabs, plus the Adult Three Questions card with a real zero-AI ten-minute step.
- Privacy-safe classroom receipts (`word-quest-classroom-receipt` v1) with an eight-field allowlist (eight top-level keys; earlier notes that said nine miscounted the per-objective counts as a separate field) and a mandatory sentinel regression test.
- Playwright flow `edtech-joy-studio.spec.ts`: 390px import of a pack containing all four mechanics, ≥ 44px targets, no horizontal overflow, zero AI requests, persisted `learningEvents`, Story Codex seal, Adult Three Questions, and an exported + imported receipt with no sentinel text.

### Changed

- Grammar practice stems in the controlled content pack (and any imported pack) never print the inflected answer; the base form or a described cue is supplied instead, and an anti-leakage regression test guards every grammar-form item.
- Battle feedback uses emerald for success and warm amber for repair with a wrench icon and storybook heading; the Continue button is 48px and keeps the E2E-locked `Next Level` label.
- `ParentDashboard` keeps every existing section mounted inside the default Overview tab; Pack Studio and Class Heatmap mount on demand.

### Fixed

- Short word tiles in Spot & Fix and Sentence Builder now meet the 44px minimum width.
- Reviewed pack objectives are no longer re-inferred from generic mechanic instructions such as "One word is wrong…".
- Multi-file classroom receipt import copies the dropped `File` objects before clearing the input, so every valid receipt lands.

### Verification

- `npm run lint`
- `npm test -- --runInBand`
- `npm run test:eval`
- `npm run test:sim`
- `npm run build`
- `npm run test:e2e`

### Known pre-existing observation

- The statically prerendered `/demo` page renders with the settings store's fallback language while a browser with a saved `en` preference hydrates in English, so production logs a React hydration text mismatch (`#418`) and re-renders that tree on the client. This predates this branch, does not affect data or tests, and is recorded here for transparency.

## Unreleased - 2026-07-15

### Added

- Three-stage question generation (`plan -> generate -> critique`) with lexical grounding, source-span validation, bounded repair, and safe local fallback packs.
- Playwright browser E2E for provider failure, fallback mission completion, learning-evidence persistence, and SRS access; the test now runs in CI.
- Seven-axis generated-content evaluation covering structure, answer integrity, grounding, distractors, support, difficulty, and safety while retaining mandatory human review.
- Public-safe synthetic fixtures for prompt, browser, dashboard, mistake, and study-plan tests.
- Report-export threat model, field contract, contributor checklist, and privacy regression tests.

### Changed

- Guardian report exports now contain aggregate evidence and controlled objective categories instead of raw mission, question, mistake, task, or study-source text.
- Live provider tests accept credentials only through explicit environment variables and never inspect browser profiles or local storage.
- Standard missions remain finite; endless wave generation is disabled unless a future explicit mode enables it.

### Fixed

- Malformed planner and critic payloads now degrade safely without crashing or returning an empty mission.
- Deterministically rejected questions are replaced even when a critic passes or returns malformed output.
- Conflicting answer text/index pairs and explicit unsuitable primary-learning content are rejected.

### Verification

- `npm run lint`
- `npm test`
- `npm run build`
- `npm run test:e2e`

## v0.1.0-alpha - 2026-06-07

This OSS Readiness Baseline describes the current open-source application state used for maintainer-support review.

### Added

- Game-based vocabulary battle loop with multiple question modes.
- Local SRS/FSRS review flow powered by `ts-fsrs`.
- Learning event logging for battle, SRS, daily challenge, hints, and session outcomes.
- Mastery engine v1 with skill-level states: `new`, `learning`, `consolidated`, and `mastered`.
- Guardian/teacher-facing dashboard with learning history, weak skills, due-review evidence, study actions, consistency checks, API health, and session recovery status.
- Optional AI-assisted question generation with prompt contracts, mission sanitization, fallback questions, retry/rate-limit handling, and local API metrics.
- Local-first persistence using Dexie/IndexedDB, Zustand persistence, and localStorage recovery snapshots.
- README visuals, screenshots, architecture diagrams, issue templates, PR template, CI, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, and MIT license.

### Verified

- `npm run lint`
- `npm test`
- `npm run build`

### Known Limits

- No production school rollout, cloud sync, class roster management, or account system is claimed.
- No public usage, download, or measured learning-impact metrics are claimed yet.
- AI-generated educational content still requires human review before classroom use.
- The app is local-first and stores learning data in browser-local persistence.
- API keys are configured locally and must not be committed, shared in screenshots, or pasted into issues.

### OSS Maintenance Priorities

- Publish focused issues for tests, privacy hardening, Codex workflows, and first-time contributors.
- Continue splitting large store and UI modules into smaller learning, combat, economy, and reporting boundaries.
- Expand regression coverage for learning-event consistency, prompt contracts, dashboard calculations, and report exports.
- Document AI safety, privacy expectations, and release workflow more explicitly.
