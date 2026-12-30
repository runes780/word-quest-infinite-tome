# Word Quest: Infinite Tome

An AI-assisted, game-based vocabulary learning system with SRS, mastery analytics, and teacher/guardian-facing learning evidence.

[![CI](https://github.com/runes780/word-quest-infinite-tome/actions/workflows/ci.yml/badge.svg)](https://github.com/runes780/word-quest-infinite-tome/actions/workflows/ci.yml)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=fff)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?logo=tailwindcss&logoColor=fff)](https://tailwindcss.com/)
[![Jest](https://img.shields.io/badge/Jest-30-C21325?logo=jest&logoColor=fff)](https://jestjs.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

![Word Quest: Infinite Tome hero preview](docs/assets/hero.png)

Word Quest: Infinite Tome is an early-stage open-source AI+education project for English vocabulary learning. It explores how vocabulary practice can become motivating, adaptive, observable, and reviewable by combining a learning game loop with SRS/FSRS scheduling, mastery tracking, local learning-event data, and AI-assisted question generation.

Vocabulary learning is often repetitive for learners and hard for teachers or guardians to observe. This project treats each answer, hint, review, daily challenge, and mission completion as learning evidence. That evidence can drive review scheduling, mastery updates, targeted practice, and dashboard recommendations without requiring a production cloud service.

## Why This Project Matters

This repository is not a generic Next.js demo. It is a working prototype of reusable learning-game infrastructure for educators and self-learners:

- **Reusable learning-game patterns:** battle, review, daily challenge, reward, report, and targeted-practice loops are implemented as inspectable frontend code.
- **Transparent learning data:** `learningEvents`, FSRS cards, history, mistakes, mastery records, API metrics, and session-recovery events are stored locally with Dexie/IndexedDB.
- **Teacher/guardian-facing evidence:** the dashboard turns raw activity into due-review evidence, repeated-cause alerts, study actions, consistency checks, and exportable reports.
- **Local-first and offline-tolerant loop:** learning state, settings, question cache, recovery snapshots, and review data are stored locally first.
- **Responsible AI-assisted content generation:** AI generation is optional, prompt-constrained, sanitized, monitored, and backed by fallback/sample content. Generated educational content still needs human review.

The project is serious but early-stage. It does not claim school deployment, production users, downloads, or measured learning impact.

## Epic Evolution: Evidence Expedition

The current product direction is an experimental, evidence-centered learning roguelite. A three-stage **Evidence Expedition** now turns the local daily plan into visible route choices:

- two deterministic encounter choices per stage;
- an explicit strategy decision after the first encounter;
- errors that open supported repair instead of costing health or gold;
- no run-mode XP, gold, streak, achievement, or mastery-celebration farming;
- scheduled review and transfer nodes that retain their existing evidence gates;
- a final summary that keeps supported, independent, delayed, repair, and transfer observations separate.

The slice is deliberately smaller than a full deckbuilder. It tests whether meaningful route and support choices can make learning evidence part of the game itself before introducing a large card pool or more progression systems. AI remains optional and the route uses reviewed local content when offline.

Program artifacts:

- [current-state audit](docs/EPIC_EVOLUTION/CURRENT_STATE_AUDIT.md)
- [research and inspiration log](docs/EPIC_EVOLUTION/RESEARCH_AND_INSPIRATION.md)
- [product vision](docs/EPIC_EVOLUTION/PRODUCT_VISION.md)
- [game-system design](docs/EPIC_EVOLUTION/GAME_SYSTEM_DESIGN.md)
- [technical architecture](docs/EPIC_EVOLUTION/TECHNICAL_ARCHITECTURE.md)
- [milestone roadmap](docs/EPIC_EVOLUTION/MILESTONE_ROADMAP.md)
- [decision log](docs/EPIC_EVOLUTION/DECISION_LOG.md)

## EdTech Joy Studio: Authentic Mechanics, a Companion, and Zero-Cloud Packs

The `feat/edtech-joy-studio` branch turns the research prototype into a warmer, classroom-usable studio without touching the evidence contracts:

- **Four authentic language mechanics** replace copy-the-model prompts. *Evidence Highlight* (`locate-evidence`) asks the learner to tap the proof sentence before choices unlock; *Spot & Fix* (`transform-form`) catches a Misconception Gremlin's missing `-ed` / `-s` / `in·on·at`; *Sentence Builder* (`reconstruct`) assembles sentences from tap tiles; *Listen First* (`listen`) plays the target first and records a learner-requested transcript as a hint; when the device cannot play audio at all (no speech engine, an engine error, or a stall), the text is shown automatically and never counted as a hint, so broken classroom hardware cannot downgrade evidence. Every mechanic flows through the existing `onChoiceSelect` / `onTypingAnswer` → `learningEvents` pipeline, so evidence strength, repair, rewards, and mastery behave exactly as before. Revealing a clue is honestly recorded as `supported` evidence.
- **Lumi the Tome Sprite and six Misconception Gremlins** (`src/lib/data/gremlins.ts`, `TomeCompanion.tsx`) give mistakes a concrete, bilingual strategy instead of shame. Lumi praises the *strategy* ("You used the past-time word to lock the Clock-Thief out"), repair feedback is warm amber rather than punitive red, and decorative motion stops under `prefers-reduced-motion`. No heart loss, streak reset, loot boxes, speed bonuses, or leaderboards were added.
- **Story Codex and weekly lanterns** (`storyCodex.ts`, `StoryCodexModal.tsx`) are purely derived from existing `learningEvents` and `objectiveMastery`: Bronze (practice completed), Silver (independent recall on **two distinct items**, *or* independent recall plus a completed Gremlin repair), Gold (genuine delayed or transfer evidence). Repeating an easy question can never raise a seal — two variants of one item family count once, and an anonymous repeat counts not at all — and missed days stay quiet lanterns. Every Gremlin card unfolds into an interactive, bilingual **Anti-Gremlin Playbook** whose "Practice beating this Gremlin" button launches a targeted zero-AI session (see *Pedagogy & Joy V2* below).
- **`.wqpack.json` Reviewed Unit Packs** (`src/lib/data/unitPack.ts`) let teachers package a lesson and students import it with zero API key and zero account. The validator enforces a format/version, 3–60 items, a 2 MB cap, a recursive PII/secret-key denylist, measurement integrity (unreviewed delayed/transfer items invalidate the whole pack), per-item quarantine (unknown objective, answer-key mismatch, answer-leaking grammar stem), and a graceful fallback for malformed interaction payloads. Each converted item carries a task contract that locks its reviewed objective. The **Golden Upper-Primary Unit Pack** (`goldenUnitPack.ts`, "Lost Clockwork Library", 23 items across all seven objectives and all four mechanics) is validated on load and passes the generated-content evaluation. Its past-tense items teach both moves so learners never overgeneralize "just add -ed": regular verbs (`visit -> visited`) and high-frequency irregular verbs (`go -> went`, `see -> saw`), with the overgeneralized forms (`goed`, `seed`) planted as distractors and the Clock-Thief Gremlin's bilingual copy explaining the difference. Eight key trap items also carry **diagnostic distractor feedback** (`distractorFeedback`, `src/lib/data/distractorFeedback.ts`): a bilingual coaching tip per wrong option that names why *that* option tempted the learner (`goed` = slapping `-ed` on a shape-shifter, `in` vs `at` before a clock time), shown in Lumi's amber repair drawer only when that option was actually chosen. The validator rebuilds the map from an allowlist and drops any entry that targets the correct answer or a non-option, so wrong-answer coaching can never attach to the right answer; it rides the in-memory question through packs, sanitizing, and repair rounds but is never persisted or exported. The format is an **open standard**: a JSON Schema Draft 2020-12 document (`schemas/wqpack.v1.schema.json`), a concise spec with a validated example (`docs/WQPACK_SPEC.md`), and a zero-dependency Node CLI — `npm run validate:pack -- --builtin`, or pass one or more `.wqpack.json` paths (`--json` for CI, `--strict` to fail on any warning) — that checks schema conformance, the loader rules, the five educator sign-off audits, an e-mail/phone privacy scan and the 28-slot measurement coverage entirely on the author's machine.
- **Educator Pack Studio** (`EducatorPackStudio.tsx`) assembles a pack from the Golden Pack (any built-in chapter), locally approved questions, or — as its third source — **practice drafts generated from a pasted passage** (`PassageDraftPanel.tsx`): a deterministic, zero-AI, zero-network rule engine (`passagePackDrafter.ts`) turns an original or public-domain English paragraph (or one of two one-click synthetic samples) into candidate Spot & Fix, Sentence Builder, Evidence Highlight, and Listen First items, always `practice` / `educator-edited`, each one pre-screened by the pack validator and the sign-off audits so nothing that leaks an answer reaches the list; a live `role="alert"` names any email address or phone number in the passage. The drafts land in the ordinary item list, so a teacher edits, signs off, shares, prints, play-tests, and exports them exactly like any other item. It lets a teacher edit any item's stem, hint, explanation, per-wrong-option bilingual coaching, and reviewer status with live answer-leak checks (`StudioItemEditor.tsx`), downloads it, and prints a privacy-safe classroom worksheet with an optional story-chapter read-along and a Teacher Answer Key that is off by default and on its own page (`PrintableWorksheetModal.tsx`, pure builders in `printableWorksheet.ts`); **Class Heatmap** (`ClassroomSummaryPanel.tsx`) aggregates receipts. Both live behind tabs in the Guardian Dashboard next to the **Adult Three Questions** card (what was done independently, where clues helped, the one useful next 10-minute step, plus — derived on-device from the local-only strategy and twin-check tags by `strategyAnalytics.ts` — which Strategy Pouch tool was used most, whether the same objectives were later solved without a tool, and how many delayed Twin Verification Checks held, with the twin percentage hidden below three re-checks). The studio also hands a pack to a classroom with **zero server**: a `#wqpack=` share link and an offline QR code (`packShareBundle.ts`, `qrSvg.ts`, `PackSharePanel.tsx`). An untouched built-in chapter — or any subset of its items — becomes a ~60-character reference with a crisp QR code; an edited pack becomes a compressed link and the panel says plainly when it is too dense for a classroom camera. The URL fragment never leaves the browser, the QR code is drawn on the device, the learner desk imports the link through the same validator as a `.wqpack.json` file, and the worksheet can print a small QR stamp with no learner data on it.
- **Privacy-safe classroom receipts** (`classroomReceipt.ts`) are a strict **8-field allowlist** of top-level keys: `format`, `version`, `dateBucket`, `packId`, `totalAttempts`, `hintUsedCount`, `objectives` (counts per objective and evidence strength), and `causeTagCounts`. A mandatory sentinel regression test proves names, question text, source material, and keys never appear; percentages stay hidden below three attempts.

- **Universal accessibility studio (`R08`).** Three fixes with one root cause in common. (1) `src/app/globals.css` now declares Tailwind v4's class-based dark variant, `@custom-variant dark (&:where(.dark, .dark *):not([data-light-surface="true"], [data-light-surface="true"] *))`: before this, every `dark:` utility in the app followed the OS `prefers-color-scheme` instead of the `.dark` class the settings store toggles (the Q07 finding), and the variant now opts out inside a fixed-light island, while the light tokens are declared once for `:root` *and* `[data-light-surface="true"]` so the always-light Guardian Dashboard and the `/project` showcase keep the WCAG AA light `--primary` (7.05:1 on white, 6.74:1 on slate-50) instead of the dark theme's violet, which drops to about 4.4:1 on the dashboard's tinted slate chips (the figure R06 flagged). (2) An optional **Reading Comfort** mode (舒适阅读模式, off by default, Settings → Theme): a `.reading-comfort` class on `<html>` gives prose and the reading surfaces a 1.75 line height, 0.03em letter spacing, 0.12em word spacing, and a slightly larger floor for `text-sm` / `text-base`, using the local system sans (no web font) and narrow, unlayered rules that leave compact chrome untouched. It is presentation only: it never changes evidence, rewards, FSRS scheduling, or the AI request boundary, and it adds one presentational flag (`readingComfortMode`) to the existing `word-quest-settings` key. (3) Keyboard shortcuts across all four authentic mechanics, behind one shared guard (`keyboardShortcuts.ts` + `useMechanicKeyboardShortcuts`): Evidence Highlight `1`–`9` selects a sentence and `Enter` confirms it; Spot & Fix `1`–`9` picks the bug word and then the fix; Sentence Builder `1`–`9` places a tile, `Backspace` undoes, `Enter` checks once the sentence is complete; Listen-First `R` replays, `S` plays slower, and `1`–`9` presses a numbered answer option (the keys press the real buttons, so hidden and eliminated options stay unselectable). Shortcuts never fire inside an `<input>` / `<textarea>` / `<select>` / `contenteditable` (so the L0 free-typing Spot & Fix box is untouched), with `Ctrl` / `Cmd` / `Alt` held, on key auto-repeat, during IME composition, while a modal dialog is open, or once the question is answered.
**Honest research boundary.** These are design and engineering changes tested with synthetic data, unit tests, and Playwright flows. No claim of measured real-student gains is made; seals, Gremlins, and the companion are motivational scaffolding whose effect still needs an educator-led pilot.

## Pedagogy & Joy V2, Wave 1: Honest Strategy Tools, Diagnostic Coaching, and a Story Worth Restoring

Wave 1 (`P01`–`P09`, branch `feat/pedagogy-joy-v2`) deepens the studio without changing an evidence contract. Every addition is local, deterministic, and built from synthetic content; the blueprint and its invariants live in [`docs/PEDAGOGY_JOY_V2/BLUEPRINT.md`](docs/PEDAGOGY_JOY_V2/BLUEPRINT.md).

- **M2 Strategy Pouch (语言策略袋)** — `linguisticStrategies.ts`, `StrategyPouch.tsx`. Before answering, at most three transferable English-learning habits are offered: *Time Lens* (circle the time words), *Subject Link* (find who controls the verb or pronoun), *Eliminate One Trap* (cross out one provably wrong option and hear why it fails), and *Echo Read* (hear every option slotted into the sentence). The pure engine owns a leak guard: no tool ever prints the answer, `eliminate-trap` never crosses it out and always leaves two options, authored coaching that names the answer is redacted sentence by sentence before it is reused, and `echo-read` reads every option identically so listening can never give the answer away. Opening any tool is a guided clue: it is persisted as `strategyUsed` with `hintUsed: true`, and the store forces `supported` evidence everywhere, so a tool can never inflate a seal. When tools were on the table and the learner solved the item with the pouch shut, Lumi says so; an immediate repair, whose answer the drawer has just printed, never gets that praise. Because a tool counts as a hint, the existing adaptive scaffold honestly steps the next item of that objective up to support level 2.
- **Diagnostic distractor coaching and Twin Verification Checks** — `distractorFeedback.ts`, `twinRepair.ts`. A miss on an authored trap opens the warm amber drawer with the learner's own answer and a bilingual tip for *that* option (why `goed`, `visits`, or `in` tempted them). The immediate repair reruns the same mechanic with the clue visible; a successful repair then schedules a **Twin Verification Check** two pages later — an unused practice sibling of the same construct in a strictly different sentence, capped at two per session and drawn only from reviewed practice items, so probes and transfer items keep their fresh contexts. A twin is ordinary practice: it never claims delayed or transfer evidence, and re-exposing a target the learner already met keeps it `supported`.
- **Restored Storybook Chapter** — `storyChapter.ts`, `StoryChapterCard.tsx`. A chapter-backed pack ends its Mission Report with the five-page "Lost Clockwork Library" story the learner's own correct answers restored: inline SVG vignettes, ≥ 44px page tabs with roving tabindex and arrow keys, an optional Chinese peek that resets on every page, Listen/Stop narration that honours the TTS setting, and `data-export-private` so story text stays out of reports. Unrestored pages only say the fog is still there, and nothing here feeds back into mastery or rewards.
- **A calm learner desk** — Kid Focus Mode (儿童专注模式, off by default) folds the studio away in one tap; free-play pack sessions get the zero-penalty **Storybook Pack Restoration HUD** (chapter, live pages with amber repair sparks, a standing "no health or gold lost" reassurance) instead of hearts, score, and the Shop; and the full-page WCAG AA contrast debt on the legacy home, dashboard, and feedback surfaces is paid.
- **Real-browser lock-in** — `tests/browser/pedagogy-joy-v2.spec.ts` plays the waves on a 390px phone with zero AI requests. Wave 1 owns two flows: a Strategy Pouch session whose tool answer is `supported` while two distinct untouched items earn a zero-error Silver seal, and a full Golden Storybook Pack session that misses on purpose, reads the coaching, repairs, meets the Twin Verification Check on page 5, and finishes on the fully restored chapter. Waves 2–3 add three more (see the next section). Every screen the flows visit gets a full-page axe scan (serious/critical WCAG 2.1/2.2) and a no-horizontal-overflow check.

**Honest research boundary.** Wave 1 is design and engineering verified by unit tests and Playwright flows on synthetic packs. It does not claim measured real-student gains: whether strategy tools fade into independent habits (M2) and whether twin checks transfer are research hypotheses for the educator-led pilot, not results.

## Living Tome V6 · Complete (V6.1–V6.4 + Red-Team Hardening): Illustrated Bookshelf, Live Story Unveiling, Tap-to-Inspect Word Notes, Page 6 Co-Authorship & Adaptive Session Planner (`feat/open-pedagogy-v5`)

[Living Tome V6](docs/LIVING_TOME_V6/BLUEPRINT.md) surfaces the underlying learning-evidence engine as a calm, illustrated hardcover storybook — with zero new npm dependencies, zero Dexie schema bumps, zero AI requests in core play, strict 8-key `classroomReceipt` allowlist unchanged, and honest research boundaries unchanged:

- **Illustrated Bookshelf, Whole-Book Illumination & Lumi Continuity (`V6.1` + `V6.4`).** Every chapter on `StorybookShelf` displays its offline inline SVG cover (mist-veiled before opening, warm-lit once restored) with unified `0–5` page illumination (`tomeLibraryProgress.ts` sharing `litPagesForCorrectCount` with `storyChapter.ts`) and `Page 6` feather badges. `ContinueTomeCard` gives learners one calm Lumi-narrated next step (`0/30` → `30/30` pages lit) without red hearts, streak penalties, or leaderboards.
- **Story-First Live Page Unveiling & Tap-to-Inspect Word Notes (`V6.2` + Story Word Glossary).** Solving a page in `StorybookStage` immediately illuminates the illustration and unveils its live English story paragraph (zero pre-answer leakage) with optional Read-Aloud and a 44px Chinese peek. All 137 highlighted words across all 30 story pages (`storyWordGlossary.ts`) are keyboard-accessible inline triggers opening a zero-penalty bilingual word note with single-word TTS pronunciation.
- **Constructivist Co-Authorship ("My Page · Page 6") & Read My Tome Modal (`V6.3` + Closure).** After restoring pages, learners can write a private, ungraded 1–2 sentence English ending (`tomeMyPages.ts`, `MyStoryPageCard.tsx`) using clickable Word Sparks, play back their own sentence aloud when `ttsEnabled` is on, and reopen any restored chapter + Page 6 directly from the desk via `TomeChapterReaderModal` (`data-export-private="true"`, seat-scoped, PII-refused, never sent to AI).
- **True Montessori Quiet Kid Focus Desk & "My Living Tome Anthology" Keepsake (`V6` + Quiet Desk).** Kid Focus Mode (still OFF by default) is now bookstore-quiet: the Daily Flame streak / XP counter never appears on it, and `PracticePlanPanel` folds to a calm invitation that keeps only the `"Today's Learning Path"` name and one ≥ 44px `Start Evidence Expedition` button — the same zero-AI learning run, so the cold-start contract *"a zero-key learner in Focus Mode still reaches the expedition"* and the Kid Focus browser flow are unchanged. Once a page is lit or a Page 6 is written, `TomeAnthologyTrigger` opens `MyTomeAnthologyModal`: a read-only, `data-export-private`, focus-trapped, reduced-motion, AA dialog that lays out the whole restored book chapter by chapter (inline SVG scenes, English paragraphs with practised words underlined, the learner's Page 6 with its feather) from the pure `buildTomeAnthology` (`tomeAnthology.ts`: only lit pages `1..litPages` plus Page 6, honest `totalLitPages / authoredPagesCount / chaptersWithContentCount`, zero scores, grades, or names) and never a page still under mist. **"Print My Storybook Keepsake / 打印我的绘本纪念册"** mounts a dedicated, control-free, fixed-light sheet — the book plus the explicit notice *"Personal local storybook keepsake — no student name, no scores, never uploaded"* — hands it alone to `openNodePrintView`, and unmounts it; every Page 6 is re-bounded and re-checked for contact details before it can reach paper. `tests/browser/living-tome-quiet-desk.spec.ts` locks this in at 390px in light and dark — the quiet desk order, the dialog, the real print popup's content, whole-page axe (WCAG 2.1/2.2 AA), and zero overflow — with zero AI requests.
- **Adaptive Living Session Planner & 14-Day Multi-Day Cohort Comparison (`V6.4` + Closure).** `adaptiveSessionPlanner.ts` honors the author's narrative order on a learner's first visit to a chapter, then personalizes returning visits using local practice traces (unseen families → unresolved misses → scaffolded-only recovery → half-life forgetting cooldown, a ZPD warm-up opener avoiding cold-start misses/free typing, and objective interleaving — strictly excluding `delayed-probe` and `transfer` measurement pools). `npm run simulate:cohort` now appends a deterministic 14-day synthetic comparison (**Adaptive vs. Static**, clearly marked `SYNTHETIC SIMULATION ONLY`).
- **Offline 2-Minute Home & Classroom Coaching Scripts.** `educatorCoachingScripts.ts` + `CoachingIdeasCard.tsx` turn Guardian Dashboard & Family Learning Note signals into concrete screen-free 2-minute activities and gentle Socratic questions across all 7 objectives and Gremlins (EN/ZH, zero AI, zero PII, fixed-light AA compliant).
- **100% Bilingual Distractor Coaching (124 / 124, `0` Strict Advisories) & Red-Team Security Hardening.** All 124 built-in items carry bilingual `distractorFeedback` (`npm run validate:pack -- --builtin --strict` passes with **0 hard failures and 0 advisory warnings**; `MAX_ADVISORY_SIGN_OFF_CEILING === 0`). Authored `causeTag`s plumb directly into local `learningEvents` and receipts without an API key; Evaluator Sandbox guards real non-sandbox Turtle Seat records behind explicit confirmation; AI mentor prompts use JSON-encoded untrusted boundaries, clamped outputs, sanitized error telemetry, and OpenRouter stream idle-timeouts.

## Open Pedagogy Standards V5 · Complete (S01–S06): Open `.wqpack.json` v1 Standard, Safe Interop, Evaluator Sandbox & CI Budgets (`feat/open-pedagogy-v5`)

[Open Pedagogy Standards V5](docs/OPEN_PEDAGOGY_V5/BLUEPRINT.md) opens the curriculum standard and verification tooling for external teachers, curriculum authors, IRB reviewers, and OSS contributors — with zero new npm dependencies, zero Dexie schema bumps, zero AI requests, and zero real student data. Engineering is complete for `S01`–`S06` (`docs/OPEN_PEDAGOGY_V5/PROGRESS.json`).

- **Open `.wqpack.json` v1 JSON Schema, Spec & Standalone CLI (`S01`).** Draft 2020-12 [`schemas/wqpack.v1.schema.json`](schemas/wqpack.v1.schema.json), [`docs/WQPACK_SPEC.md`](docs/WQPACK_SPEC.md), pure validator engine (`packValidatorReport.ts`, `jsonSchemaSubset.ts`), and zero-dependency Node 24 CLI `npm run validate:pack` (`--builtin`, external file paths, `--json`, `--strict`) validating schema conformance, `parseUnitPackJson`, all five educator sign-off audits, e-mail/phone privacy checks, and 28/28 Gold-Seal slot coverage locally.
- **Safe RFC-4180 CSV & Anki-Compatible TSV Curriculum Interop (`S02`).** `packInterop.ts` + `PackInteropPanel.tsx` inside Educator Pack Studio export curriculum items to RFC-4180 CSV or Anki 2.1.54+ plain-text TSV (`#separator:tab`, `#html:false`) with OWASP formula neutralization, and import external CSV/TSV decks strictly as `practice · educator-edited` (structural anti-promotion: external rows can never auto-earn measurement roles or `educator-approved`), blocking any import containing an e-mail or phone number.
- **Interactive Synthetic Evaluator Sandbox (`S03`).** `evaluatorSandbox.ts` + `EvaluatorSandboxModal.tsx` (accessible from the desk footer or `/demo?sandbox=open`) offers three deterministic, 100%-synthetic personas (*Day 1 Fresh Desk*, *Day 8 Memory Echoes, Gold Seals & 4-Week Digest*, *Classroom 12-Receipt Heatmap & IRB Cohort Export*) isolated strictly to `seat-turtle` so `Default Desk` (`seat-default`) is never touched, stamped `SYNTHETIC DEMO DATA — ZERO REAL STUDENT RECORDS`, and forcing `dataOrigin: 'synthetic-simulation'` on sandbox cohort exports.
- **Automated Privacy, Standard & Bundle Budget CI Guard (`S04`).** `budgetAudit.ts` + `npm run audit:budgets` (`--json`, `--require-build`) enforces: (1) zero unapproved external URLs/trackers across non-test `src/` and `public/` text files, (2) strictly 8 top-level keys on `classroomReceipt` with hostile 9th-key rejection, (3) `public/sw.js` parity with `pwaPolicy.ts`, (4) all 6 built-in chapters passing `.wqpack.json` v1 with 0 hard failures, 28/28 Gold-Seal slots, and 0/0 advisory warnings (`MAX_ADVISORY_SIGN_OFF_CEILING === 0`), and (5) Next.js static JS chunk budgets.
- **Public `/project` V5 Showcase Parity & Community Pack-Authoring Guide (`S05`).** `/project` carries full V4/V5 facts in EN & ZH with a direct `/demo?sandbox=open` CTA; [`CONTRIBUTING.md`](CONTRIBUTING.md) documents community `.wqpack.json` pack authoring and the 9-command gate.
- **V5 Browser Lock-In & 9-Command Grand Release Gate (`S06`).** `tests/browser/open-pedagogy-v5.spec.ts` covers Evaluator Sandbox personas + light/dark axe, CSV/Anki Studio interop + PII refusal, and `/project` V5 parity + deep-link at 390px with zero AI traffic.

## Classroom Ecosystem V4 · Complete (R01–R10): An Offline-First, Zero-Server Classroom Kit (`feat/classroom-ecosystem-v4`)

[Classroom Ecosystem V4](docs/CLASSROOM_V4/BLUEPRINT.md) turns the pilot kit into something a shared classroom tablet can really run: it installs as an app, works offline, shares lesson packs without a server, keeps every learner on a shared device apart, and gives an educator a four-week view and an ethics-board-ready export. The blueprint and the task ledger (`R01`–`R10`, four waves) live in `docs/CLASSROOM_V4/`. Everything below is local, deterministic, built from synthetic content, and runs with zero AI requests; no measured real-student gains are claimed. Engineering is complete for `R01`–`R10`.

- **Offline-first PWA (`R01`).** `src/app/manifest.ts` (*Word Quest: Infinite Tome*, `start_url: /demo`, `display: standalone`) with two hand-authored SVG icons, and `public/sw.js`, a service worker that precaches `/demo`, `/project`, the manifest, the icons and the hashed app shell, then caches **only same-origin GET requests** — never `/api/*`, never a request with an `Authorization` header, never a URL whose query names a key, token or session, never an AI host. Its text names no external host, and `pwaPolicy.ts` executes the real worker in 99 tests. The learner desk's calm **Classroom Resilience** badge (`OfflineStatusBadge`) reports device state only: *Offline Ready · Local-first* once the worker is active, *Offline · All 6 chapters & reviews still work* when the network drops.
- **Zero-server share link and offline QR code (`R02`).** `/demo#wqpack=…` carries either a built-in chapter reference (`b:<id>`) or a compressed bundle (`u:` / `z:`, a zero-dependency raw-DEFLATE encoder) of a teacher's pack, and it is gated through the same `parseUnitPackJson` checks as a file import. The fragment is consumed once without reloading the desk; a tampered link raises an honest `role="alert"` and never poisons the receiver. The QR code is drawn as an SVG by a pure-TypeScript ISO/IEC 18004 encoder (versions 1–40, `qrSvg.ts`) — no QR service, no third party — in the `PackSharePanel` and as a stamp on the printable worksheet.
- **Step-by-step Educator Sign-Off Queue (`R03`).** `educatorSignOff.ts` checks every item with three blocking checks (the stem or hint prints the answer; a Memory Echo or Transfer item is not a valid independent measurement) and two advisory ones, and the **Educator Sign-Off Queue** shows one item at a time with its answer key, hint, explanation, bilingual coaching and check results. Approving is a per-item act — there is no "approve all", a saved edit revokes the approval, and a pack is stamped `educator-approved` only when *every* selected item carries one. Approvals are anonymous local workflow stamps: no name, email, school or device detail is stored or exported.
- **Six anonymous local seats (`R04`).** `seatProfiles.ts` is a fixed, bilingual catalog of six seats — **Default Desk, Owl, Fox, Otter, Robin, Turtle Seat** — with no free-text field of any kind, so a real name can never be stored. Every seat but the default owns its own IndexedDB database (`WordQuestDB__<seatId>`) and its own `localStorage` namespace through a transparent Dexie proxy in `schema.ts` with **zero schema-version bump**; the default seat keeps the legacy database, so existing installations, backups and tests see no change. The **Seat Switcher** on the desk hands over with one tap, and **Clear This Seat** removes only the active seat's records after an explicit confirmation, never another seat's, never the shared AI key, language or theme.
- **A six-chapter ladder on two tracks (`R05`).** Chapters 1–4 (*Foundations*, upper-primary) and Chapters 5–6 (*Bridge Track*, lower-secondary) — **124 reviewed items, 30 illustrated story pages, 28 / 28 offline Gold-Seal slots** (details in the next section).
- **Deterministic zero-key Passage-to-Pack Draft Assistant (`R06`).** A third Pack Studio source, **Draft from Passage**: an educator pastes an English passage (or picks one of two synthetic samples) and presses **Generate Local Draft (Zero AI)**; a rule engine drafts practice items across all four mechanics on the device. An e-mail or phone number in the passage raises a privacy alert and refuses the draft. Every draft arrives as `practice · educator-edited` and goes through the same sign-off queue as any other item.
- **Four-week Learning Rhythm and the printable Family Learning Note (`R07`).** `longitudinalTrajectory.ts` reads the last four rolling weeks of local answers into a semantic table (attempts, independent share, 24-hour echo, 7-day echo, repairs per week), hides a week's share below 3 attempts, names an honest trend (`rising` / `steady` / `more-support` / `insufficient`) only when two weeks are readable, and files the slips under their Gremlins. The **Family Learning Note** prints that digest on one page: week-level counts only, the anonymous seat label and never a name, an explicit *support summary — not a test score or formal assessment* disclaimer and a *Never includes* list, and a print view that carries the paper and none of the dialog.
- **Dark theme fixed, Reading Comfort, keyboard shortcuts (`R08`).** Tailwind v4 has no `dark` variant of its own; `@custom-variant dark` now follows the `.dark` class the settings store toggles instead of the OS, and it opts out inside the fixed-light islands (`[data-light-surface="true"]`: the Guardian Dashboard, the `/project` showcase). **Reading Comfort** (Settings) widens letter, word and line spacing on the reading surfaces — appearance only, never evidence, rewards or mastery. All four authentic mechanics take guarded keyboard shortcuts (digits `1`–`9` choose an option, a tile or a sentence; Sentence Builder takes `Backspace` and `Enter`; Listen First takes `R` to replay and `S` to play slower) that stay out of text fields and never override Ctrl / Cmd / Alt.
- **IRB-ready anonymous cohort export and a calibration CLI (`R09`).** A 17-column allowlisted CSV / JSONL export with two-level small-N suppression (nothing below 3 receipts) and `npm run simulate:cohort` (details in the R09 section below).
- **Real-browser lock-in and the accessibility audit (`R10`).** `tests/browser/classroom-ecosystem-v4.spec.ts` runs five flows on a 390px phone with zero AI requests: (1) the manifest, the worker and a real Cache Storage audit of what it cached; (2) a cold tablet loading a shared chapter from `#wqpack=` with no reload, a tampered link raising an honest alert, and a later valid link still importing; (3) the Passage Drafter, one approval in the sign-off queue with honest `1 / N` progress and zero PII fields, a share link a second tab imports, the `Clear all` state, and the cohort export locked below 3 receipts; (4) Bridge Track filtering, a seat hand-off whose Memory Echoes stay separate, Dark Theme + Reading Comfort on `<html>`, and a Guardian Dashboard that stays light and AA while the app is dark, through every educator tab and the dark-themed sign-off dialog; (5) the four-week digest from synthetic evidence and the printable Family Learning Note. **Every screen gets a whole-page axe scan**: the viewport first grows to the full height of the page or panel — axe only decides colour contrast and label-in-name for what is on screen — and a ratio axe measured but only filed as "incomplete" fails the run too.
- **What the audit found and fixed (`R10`), each with a focused unit test.** Settings: the AI model `<select>` had no accessible name (critical `select-name`), the API-key field was named only by its placeholder, and five `<label>` elements labelled nothing. Seat Switcher: seat buttons hid their visible text behind `aria-label` (WCAG 2.5.3). Guardian Dashboard: every KPI card, sidebar item and recommendation-row button was named by `aria-label` alone, hiding the visible text — the names now lead with the visible text. **The fixed-light island leaked in dark theme**: Tailwind emits its `--color-*` aliases on `:root` only and a custom property inherits as a finished colour, so every token utility inside the Pack Studio and the Class Heatmap painted dark-theme colours on the light panel — 128 text nodes below AA and both tab headings at 1:1, invisible; the island now re-declares the aliases (`globals.structure.test.ts` pins them to `@theme`). Status ink (`emerald-600`, `amber-600`, …) measured 3.0–3.7:1 on the light surfaces and moved to the 700 shades, recomputed from the real palette in `dashboardToneContrast.test.ts`; the approved sign-off pill measured 4.37:1 and moved to `emerald-800`; a deselected Pack Studio row dimmed its status chips to 2.9–3.4:1 through `opacity-70` and no longer dims.

**Honest research boundary and open gates.** V4 is design and engineering verified by unit tests, simulations and Playwright flows on synthetic content and synthetic learner records. It does not claim measured real-student gains, and the dashboard's counts are support evidence, never a judgement of a learner. Three gates stay open because they are human or external: educator approval of the built-in items (`system-reviewed` → `educator-approved`) before classroom use, a real iOS Safari hardware spot-check (including installing the app and running it offline from the home screen — the browser flows run on desktop Chromium), and an IRB / guardian-approved real-student pilot.

## Classroom Ecosystem V4 · R05: A Six-Chapter Curriculum Ladder on Two Tracks (`feat/classroom-ecosystem-v4`)

The built-in, zero-key storybook library grew from four chapters to **six**: the four **Foundations** chapters (upper-primary, Chapters 1–4) are now joined by a **Bridge Track** (`gradeBand: 'bridge'`, lower-secondary / CEFR A2 → B1) of two chapters authored in the same `buildReviewedUnitPack` mold — **Chapter 5 · *Cloudbridge Weather Station*** (`starter-cloudbridge-weather`, `cloudbridgeWeatherPack.ts`: `fly → flew`, `know → knew`, `keep → kept`, `tell → told` with their `-ed` traps) and **Chapter 6 · *Archive of Forgotten Letters*** (`starter-forgotten-letters`, `forgottenLettersPack.ts`: `send → sent`, `bring → brought`, pronouns across clauses and to a thing, three-sentence detail and inference passages). Each ships 20 reviewed items (14 practice with every mechanic at least three times, 6 measurement) and five illustrated story pages with five new inline SVG scenes, for **124 reviewed items and 30 illustrated pages** across the ladder. The **Storybook Shelf** gained a calm `role="group"` track filter — `All (5)` by default, `Foundations (Ch 2–4)`, `Bridge (Ch 5–6)`, three 44px `aria-pressed` toggles — and a bilingual track pill on every card (`Foundations` / `基础进阶`, `Bridge` / `初中衔接`). The offline Gold-Seal matrix stays **28 / 28** and the Foundations chapters alone still complete it: every Bridge measurement item lands in a slot a Foundations chapter already fills (a second family per slot, so a Bridge learner's same-family echoes are served from Bridge content), and removing any one Foundations chapter still opens a slot nothing else fills. Every one of the 124 items passes all blocking and advisory educator sign-off checks (`npm run validate:pack -- --builtin --strict`, 0 hard failures, 0 advisory warnings — 124/124 bilingual coaching coverage across Foundations Chapters 1–4 and Bridge Chapters 5–6); the invariant constitution now covers 124 items × 4 strategies × 2 languages (992 cells), 600 stressed twin-repair sessions, 30 Read-Along pages, and a 6-pack × 500-seed simulation. All content is synthetic and original; nothing resembles a real student, class, or textbook.

## Classroom Ecosystem V4 · R09: IRB-Ready Anonymous Cohort Export & Synthetic Calibration CLI (`feat/classroom-ecosystem-v4`)

Educators preparing an IRB-approved pilot get two tools, both zero-cloud and zero-dependency. **`src/lib/data/researchCohortExport.ts`** turns the anonymous receipts already loaded into the Class Heatmap into one strictly allowlisted cohort table (RFC 4180 CSV + newline-delimited JSONL, `word-quest-cohort-export` v1): one row per `(pack, objective)` carrying only aggregate counts, a `YYYY-MM-DD` day-bucket range, `dataOrigin` (`real-pilot-anonymous` | `synthetic-simulation`), and `notHighStakesAssessment: true`. Small-N suppression holds at two levels — nothing is written below `COHORT_MIN_RECEIPTS = 3` receipts, and every emitted row must aggregate at least three *contributing* receipts, so a pair only one or two learners attempted is withheld and counted rather than written. No names, student or device ids, e-mails, raw timestamps, question text, or cause tags have a column; CSV cells are neutralised against spreadsheet formula injection; the eight-key receipt allowlist is untouched. **`npm run simulate:cohort`** runs the deterministic seeded Evidence Expedition simulation across all six starter chapters (50 seeds each = 300 runs, `--seeds=<n>` to change, `--json` for machine-readable output) and prints a calibration table — completion, deadlocks, repair routes, Memory Echo / New Story Quest node resolution, measurement-gate violations, and 28/28 Gold-Seal slot completeness — stamped `synthetic: true` with an explicit *"does NOT represent real student learning outcomes"* disclaimer. It exits non-zero when an invariant fails, so CI can gate on it. It runs the TypeScript sources directly through a tiny Node loader hook (`scripts/lib/`) using the `typescript` already in `devDependencies` — no bundler, no ts-node, nothing new to install. See `docs/PRIVACY_AND_AI_SAFETY.md` for the full allowlist and the honest research boundary.

## Pedagogy & Mastery V3: Memory Echoes, an Untimed Warm-Up, a Bilingual Casebook, and a Complete Offline Gold-Seal Matrix (`feat/pedagogy-mastery-v3`, engineering complete Q01–Q12)

[Pedagogy & Mastery V3](docs/PEDAGOGY_V3/BLUEPRINT.md) closes the retention → Gold Seal loop offline and then rebuilds the learner-facing surfaces around it. The blueprint and the live task ledger live in `docs/PEDAGOGY_V3/`. Everything below is local, deterministic, built from synthetic content, and runs with zero AI requests; no measured real-student gains are claimed.

- **Cross-pack Memory Echo resolver (`Q01`).** `retentionProbeResolver.ts` turns every due 24-hour / 7-day Memory Echo into one ready-to-launch, reviewed, zero-support probe by scanning the active pack, every built-in chapter, and the controlled pack: same family first, exact role + stage + objective, never the original learning context, never a promoted practice item. Its `summarizeOfflineMeasurementCoverage()` audit found 13 `(objective, slot)` pairs with no reviewed content across the first three chapters.
- **Chapter 4 · *Lantern Market of Irregular Verbs* (`Q02`).** A fourth built-in chapter (`starter-lantern-market`, authored in `lanternMarketPack.ts` beside the shared `starterPackAuthoring.ts` primitives) with 25 reviewed items. Its 12 practice items teach four more shape-shifting verbs (`make → made`, `write → wrote`, `buy → bought`, `come → came`) with `maked / writed / buyed / comed` planted as traps and coached bilingually, a third-person `-s` routine (`lights`), the place preposition `between`, and reading detail / inference / pronoun reference / vocabulary in context (`dim`) across all four mechanics; its 13 measurement items are exactly the slots the audit was missing. Every Sentence Builder trap is a coached wrong option of its own Spot & Fix sibling, and the two Spot & Fix items stay out of the ten-page default session as Twin Verification Check siblings. A five-page illustrated story chapter (`lantern-arch`, `ink-stall`, `tea-stall`, `ribbon-bridge`, `midnight-glow`) restores the same way as the first three.
- **The offline Gold-Seal matrix is complete.** Across the four chapters (84 items, 20 illustrated pages) each of the seven canonical objectives holds at least one reviewed `practice`, `day-1`, `day-7`, and `transfer` item: `summarizeOfflineMeasurementCoverage()` reports `complete: true` and `missingSlots: []`, and the resolver suite walks every objective from one practice answer through both echoes to a Gold Seal with no pack active. The cross-pack invariant constitution now covers 84 items × 4 strategy tools × 2 languages (672 cells) and 400 stressed twin-repair sessions, and the 500-seed expedition simulation runs with each of the four starter packs active. The Storybook Shelf and the Pack Studio chapter pills list four chapters.
- **Pack Studio Measurement Readiness Matrix (`Q07`).** `StudioCoverageMatrix.tsx` (pure helpers in `studioCoverage.ts`) audits the studio's live selection — edited items in place, toggled-off items removed — and, because it delegates every count to `summarizeOfflineMeasurementCoverage()`, can never disagree with the resolver audit: a `This Pack` / `Full 4-Chapter Library` scope switch, a 7 × 4 semantic table (Practice, 24h Echo, 7d Echo, Transfer per objective, Gremlin badge beside each title, explicit `0` in every empty cell) in a keyboard-focusable scroll region, an honest summary badge (`28 / 28 · All 7 Gold Seals Ready Offline` for the library, the exact open-slot count otherwise), and a per-chapter breakdown with a one-tap **Inspect Chapter** that switches the studio. The library view replaces the chapter being edited in place (or layers a custom approved-questions pack beside the four chapters), so toggling off the one item that supplies a slot shows the library dropping to `27 / 28` instead of hiding the gap. It is a count of reviewed items, never a measure of student learning, adds no checkbox, and keeps every existing `data-testid` (new ids are `coverage-*`), so the Playwright Pack Studio flows, their 375px axe gate, and the 44px-target checks are untouched.
- **Memory Echo Ready card and the Memory Echo + FSRS Review Hub (`Q03`).** `MemoryEchoCard.tsx` sits on the learner desk (Kid Focus and Full mode) whenever a 24-hour or 7-day echo is due: it names both stages and the skills in both languages, says in words that no AI request is made, and one tap opens a zero-support `delayed-probe` sitting. `SRSDashboard.tsx` is now one Review Hub for Memory Echoes and FSRS reviews (WCAG AA, Escape and focus trap, reduced motion). The sitting is named from its items' own provenance (`starterChaptersInSession`), so a Memory Echo, Daily Warm-Up, or Counter-Attack session that draws from built-in chapters is labelled with that chapter's real bilingual title and restores its pages; an imported `.wqpack.json` keeps its context-line label.
- **Untimed Daily Warm-Up & Memory Quest (`Q04`).** The 60-second countdown is gone. `dailyWarmup.ts` builds a deterministic, date-seeded six-question warm-up that puts due Memory Echoes first and fills the rest with reviewed practice items; the learner's own **Next Question** tap is the only way forward, a Memory Echo offers no hint and records a correct answer as `delayed-independent`, a hinted practice answer is honestly `supported`, and every row carries the reviewed item's objective, family and `reviewerStatus`.
- **Bilingual Gremlin Casebook (`Q05`).** `MistakeNotebook.tsx` became the Gremlin Casebook: `gremlinCasebook.ts` files every local mistake under the Misconception Gremlin that owns it (an exact reviewed-stem match, then the record's own signals, then a calm `general` group), groups the cards newest first, and offers **Counter-Attack Practice**, a reviewed, zero-AI session for that Gremlin from the active chapter, then every built-in chapter. Never a junk `Option 1`: a record is rebuilt from its own authentic options, from the reviewed item with the same stem, or as free recall. Each Gremlin group carries a bilingual strategy tip, and a card shows the reviewed item's authored **Trap cue** for the very option the learner picked — for every record shape the battle writes, including one that kept its own options. Gremlin glyphs keep their hue as a decorative chip tint and stay in the foreground colour, because the raw Okabe-Ito accents are graphics colours that fail AA as text.
- **Story page Read-Along (`Q06`).** The 20 inline SVG scenes moved to `StorySceneArt.tsx`. A restored chapter offers **Read Page Along** (sentence-by-sentence with the current sentence highlighted), **1× Normal / 0.75× Slow Story**, and a per-page **Read Aloud ✓** self-check; nothing in it is scored or stored as evidence. On a device with no speech engine the button is disabled with *"Audio is not available on this device … Nothing is lost."*.
- **Focused modules (`Q08`, `Q09`).** `gameStore.ts` (1421 → 410 lines) became leaf `types.ts` plus `achievementBridge`, `answerPersistence`, `answerSubmission` and `sessionLifecycle` with an acyclic top-down graph and 100% export parity; `MissionReport.tsx` (926 → 275 lines) became `missionReportLogic.ts` plus five report cards with byte-identical rendered DOM across 25 scenarios.
- **Honest public showcase (`Q10`).** `/project` carries the V3 facts in English and 中文 (four mechanics, Strategy Pouch, six Gremlins, four chapters / 84 items / 28 offline Gold-Seal slots, the strict 8-key receipt allowlist, the honest *concept illustration* labels) with WCAG AA contrast, 44px CTAs, and reduced motion; every section whose reveals slide in from the side clips its own overflow, every list keeps its `<li>` children direct, and the language toggles lead their accessible names with the visible shorthand (WCAG 2.5.3).
- **The invariant constitution and the simulation (`Q11`).** `pedagogyInvariants.test.ts` grew to 60 tests (57 practice → day-1 → day-7 → Gold Seal walks, 730 Daily Warm-Up queues, six-Gremlin Casebook classification with a 500-record fuzzer, 20 Read-Along pages, the 8-key receipt allowlist) and `learningRunSimulation.test.ts` to 52 tests (four-pack cross-pack measurement, 500 seeds per pack).
- **Real-browser lock-in (`Q12`).** `tests/browser/pedagogy-mastery-v3.spec.ts` runs five flows on a 390px phone with zero AI requests, a full-page axe scan (serious/critical WCAG 2.1/2.2) and a no-overflow check on every screen: (1) a returning learner with two due echoes — the card, a zero-support sitting, `delayed-independent` evidence that advances mastery, two restored pages whose Read-Along falls back with zero penalty on a device with no speech engine, and two Gold seals while untouched objectives stay locked; (2) the untimed Daily Warm-Up — no countdown anywhere, manual Next only, an unhinted echo earning retention evidence and a hinted answer staying supported; (3) the Gremlin Casebook — bilingual strategy tips, the authored Trap cue for the picked option, no junk options, and a Counter-Attack session that records honest independent practice; (4) Chapter 4 from the Storybook Shelf and the Measurement Readiness Matrix at `13 / 28` in pack scope and `28 / 28` in library scope, re-counting live to `27 / 28` when the teacher unticks the one item that fills a slot, with the stale build cleared; (5) `/project` in English and 中文. Writing the spec found and fixed nine real issues across eight files: the Daily Warm-Up dialog and the Review Hub dialog each sitting under the fixed settings gear on a phone (WCAG 2.2 `target-size`; both now portal into `<body>`), Gold seal ink under AA contrast, sittings labelled by their context line instead of their chapter, the Trap cue never reaching a record that kept its own options, a Gremlin glyph under AA contrast, a sideways scroll on `/project` at 390px, a `<ul>` with non-`<li>` children, and language toggles whose names lacked their visible text. Every fix is paired with a focused unit test. The full gate also caught one stale assertion in the V2 spec: its shelf flow still counted three Pack Studio chapter pills after Q02 had made them four; it now asserts four and names Chapter 4.

**Honest research boundary.** V3 is design and engineering verified by unit tests, the invariant matrix, simulations, and Playwright flows on synthetic packs and synthetic learner records. Engineering is complete for `Q01`–`Q12`; three gates stay open because they are human or external: educator approval of the built-in items (`system-reviewed` → `educator-approved`), a real iOS Safari hardware spot-check of Listen First and Read-Along, and an IRB / guardian-approved real-student pilot. No measured real-student gains are claimed, and the dashboard's readiness counts are support evidence, never a judgement of a learner.

## Pedagogy & Joy V2, Waves 2 & 3: A Three-Chapter Curriculum, a Pilot Kit, and a Classroom-Ready Shell

Waves 2 and 3 (`P10`–`P18`, same branch and same blueprint) turn the Wave 1 mechanics into a two-week pilot kit. Everything below is local, deterministic, built from synthetic content, and runs with zero AI requests.

- **A three-chapter curriculum on the Storybook Shelf (59 items · 15 illustrated story pages).** Chapter 1 *Lost Clockwork Library* (past tense, 23 items) is joined by Chapter 2 *Moonlit Botanical Observatory* (present simple `-s`, `in / on / at / under`, reading detail; 18 items) and Chapter 3 *Harbor of Whispering Maps* (pronoun reference, inference, irregular past `found / took / gave` with `finded / taked / gaved` planted as traps; 18 items). Each chapter carries 14–17 practice items plus reviewed 24-hour / 7-day probes and fresh-context transfer items, and a five-page story with offline inline-SVG scenes. The **Storybook Shelf** on the home desk (also in Kid Focus Mode) launches any chapter with no API key; a session is ten pages, one item per content family, scarcest mechanic first.
- **Mechanic-as-scaffold ladder** (`P10`). **Sentence Builder** deals *trap tiles* — a coached wrong option from a sibling Spot & Fix item, interleaved deterministically, unmarked in the DOM, and hidden at support level 2 — so building a sentence takes real grammatical discrimination. **Spot & Fix** gains an **L0 free-production mode** (`allowFreeInput`): at support level 0 the learner types the fix from memory, and *Show choices (counts as a clue)* is an honest `hintUsed` fallback.
- **Strategy Independence and Twin-Repair analytics** (`P12`). `strategyAnalytics.ts` derives counts from the local-only `strategyUsed` / `isTwinRepairCheck` tags: which Strategy Pouch tool was used most, whether the same objectives were later solved without a tool (strictly later, fully unassisted), and how many delayed Twin Verification Checks held (percentage hidden below three). It is rendered in Adult Three Questions Q2; the classroom receipt allowlist is untouched.
- **Pack Studio v2: live editor and printable worksheet** (`P13`). A teacher edits an item's stem, hint, explanation, reviewer status, and one bilingual coaching tip per wrong option with live anti-leakage validation (`StudioItemEditor.tsx`): a grammar stem that prints its answer blocks saving. A collapsed, read-only **Learner Preview / 学生端预览** (Living Tome V6.5) shows the item as a learner meets it — mechanic and objective badges, the options with no answer marked, the hint, the explanation, and an amber **Preview Repair Coaching / 预览错因提示** sample for the first wrong option that will carry one, in the interface language — following the draft live, adding no input, saving nothing, and previewing only coaching the sanitizer would keep. The **Printable Classroom Worksheet** prints a student sheet with blank Name / Date lines and a Teacher Answer Key that is off by default and starts on its own page (`PrintableWorksheetModal.tsx`; pure builders in `printableWorksheet.ts`).
- **A modular, reviewable shell** (`P14`, `P15`). `ParentDashboard.tsx` (2,730 → 1,147 lines) and `InputSection.tsx` (1,260 → 495) are split into `dashboard/` and `input/` domain modules with every existing test and `data-testid` intact. The 2,610-line `src/db/db.ts` is a byte-identical split into `src/db/schema.ts` (the Dexie schema) plus four focused repositories under `src/db/repositories/`; `db.ts` stays a thin re-export barrel (113 → 113 exports, acyclic import graph).
- **iOS/WebKit-resilient TTS with a zero-penalty fallback** (`P16`). `tts.ts` re-checks the speech engine on every call, prefers installed offline voices, resumes a paused engine, tracks the active utterance, and reports an engine that never starts after 2.5 s; an English target is always spoken in English, even on a Chinese UI. When audio is unavailable, errors, or stalls, **Listen First** reveals the transcript by itself and never records a hint: broken classroom hardware cannot downgrade a learner's evidence.
- **A cross-pack pedagogical invariant constitution** (`P17`). `pedagogyInvariants.test.ts` is a 47-test matrix over all 59 items of all three chapters — zero answer leakage, distractor-feedback integrity, strategy leak guards across 472 item × tool × language cells, twin-repair bounds under 300 stressed sessions, Silver-seal fairness, story-page restoration, worksheet key isolation, and 8-key receipt sentinels — mutation-tested against 56 hand-broken rules. The 500-seed expedition simulation now runs with each of the three starter packs active.
- **The pilot kit** (`P18`). The bilingual **[Teacher Pilot Handbook](docs/TEACHER_PILOT_HANDBOOK.md)** (English + 中文) is a zero-jargon quickstart for a two-week zero-cloud pilot: the 15-minute educator review, a 3 × 10-minute weekly rhythm, how to read motivation signals separately from learning signals, how anonymous receipts reach the Class Heatmap, iPad / Safari audio notes, and an ethics checklist. The browser spec gains three more flows: trap tiles and L0 typing at 375px in light and dark, the Storybook Shelf and chapter export, and the pilot kit itself (the live editor blocking a leaking stem, the worksheet with its key off by default, a session with no speech engine recorded `independent` / `hintUsed: false`, and the Strategy Independence line appearing after a later solo session).

**Honest research boundary.** Waves 2 and 3 are design and engineering verified by unit tests, the invariant matrix, simulations, and Playwright flows on synthetic packs. Engineering is complete for `P01`–`P18`; three gates stay open because they are human or external: educator approval of the built-in items (`system-reviewed` → `educator-approved`), a real iOS Safari hardware spot-check of Listen First, and an ethics-approved real-student pilot. No measured real-student gains are claimed.

## Open Source Maintainer Support

This repository is prepared for open-source maintainer support and Codex-assisted maintenance workflows:

- [Codex for OSS application notes](docs/OPEN_SOURCE_APPLICATION.md) summarize the maintainer role, project qualification argument, API-credit use cases, and Codex Security review areas.
- [Teacher Pilot Handbook](docs/TEACHER_PILOT_HANDBOOK.md) is the bilingual (English + 中文), zero-jargon quickstart for a two-week zero-cloud, zero-API-key pilot with the three built-in storybook chapters: the 15-minute educator review, the 3 × 10-minute classroom rhythm, honest evidence reading, anonymous receipt collection, iPad / Safari audio notes, and the ethics checklist.
- [Privacy and AI safety](docs/PRIVACY_AND_AI_SAFETY.md) documents local learning-data boundaries, AI provider expectations, prompt-injection risks, API key handling, and report-export privacy.
- [Generated content evaluation](docs/GENERATED_CONTENT_EVAL.md) defines the seven-axis automated baseline, a ten-case multi-material/multi-difficulty offline matrix, per-axis regression trends, and required human review.
- [Codex workflows](docs/CODEX_WORKFLOWS.md) defines review, triage, release, and test-expansion prompts for safe maintainer automation.
- [Open-source issue backlog](docs/OPEN_SOURCE_ISSUE_BACKLOG.md) lists ready-to-create public issues for privacy hardening, tests, generated-content evaluation, release process, and refactoring.
- [Release checklist](docs/RELEASE_CHECKLIST.md) defines the verification, privacy, screenshot, and changelog gate before publishing a release.
- [Agent guidance](AGENTS.md) gives repo-specific rules for Codex and other coding agents.

These materials are intended to make maintenance work visible without claiming adoption metrics the project does not yet have.

## Core Features

| Feature | Current status | Notes |
| --- | --- | --- |
| Evidence Expedition | Implemented M1 vertical slice, experimental | A seeded pure state machine turns the local practice plan into three branching encounters, one route-strategy choice, error-triggered repair, refresh recovery, and an evidence-bounded summary. A 500-seed simulation and mobile Playwright flow test completion, recovery, transfer eligibility, and bounded length. |
| Game-based vocabulary battles | Implemented | Learners answer vocabulary, grammar, and reading questions through RPG-style battle encounters, rewards, mastery celebrations, and multiple question modes. |
| SRS / FSRS review loop | Implemented, evolving | `ts-fsrs` powers local review scheduling and answers “when should this item reappear?”. A normal SRS answer is not automatically labeled delayed-retention evidence. |
| Evidence-calibrated objective mastery | Implemented v2, experimental | Versioned registered objectives keep supported, independent, 24h/7d delayed, and fresh-context transfer evidence separate. Unknown objectives are quarantined; mastery requires qualified delayed and transfer evidence. |
| Metacognitive calibration | Implemented v1, experimental | Optional three-level confidence checks appear on diagnostic/transfer choice questions. High-confidence errors and low-confidence correct answers receive targeted feedback; aggregate counts remain local and do not affect score, rewards, FSRS, or mastery. |
| Learning-progress rewards | Implemented v2, experimental | Per-answer XP and gold are derived from calibrated evidence. Repair is encouraged but not counted as strong evidence; unreviewed measurement labels earn no strong-evidence reward. Duplicate questions and per-kind/session caps prevent farming. |
| Adaptive scaffold fading | Implemented v1, experimental | Support fades by one level only after two no-hint successes at the same objective and support level. Hint use and errors preserve or restore support; only pre-reviewed fresh-context items can become transfer checks, and every route change has an inspectable reason. |
| Learning Events | Implemented | Battle, SRS, and daily challenge flows log answer, hint, and session events into IndexedDB for analytics and task progress. |
| Daily Challenges / Questline | Partially implemented | Daily challenges and weekly learning tasks exist. Richer questline design remains on the roadmap. |
| Teacher / Guardian Dashboard | Implemented as local dashboard | The dashboard separates independent, delayed, and transfer evidence, hides objective percentages until enough qualified attempts exist, and provides a local AI-content approval/rejection queue. Approval makes an item eligible for measurement; it never means the learner mastered it. An Educator workspace adds tabs for the Pack Studio (live item editor and printable worksheet) and the Class Heatmap beside the Adult Three Questions card (which includes the on-device Strategy Independence and Twin-Repair Transfer counts). |
| EdTech Joy Studio | Implemented, experimental | Four authentic mechanics (Evidence Highlight, Spot & Fix, Sentence Builder, Listen First), Lumi the Tome Sprite, six Misconception Gremlins, the evidence-honest Story Codex, `.wqpack.json` Reviewed Unit Packs with the Golden Upper-Primary Pack, and privacy-safe classroom receipts. See the section above; no measured real-student gains are claimed. |
| Pedagogy & Joy V2 (Waves 1–3) | Implemented, experimental | Wave 1: M2 Strategy Pouch with honest `supported` evidence and a leak guard, diagnostic distractor coaching, immediate repair plus Twin Verification Checks, the Restored Storybook Chapter reader, Kid Focus Mode, the Storybook Pack HUD, and full-page WCAG AA contrast. Waves 2–3: a three-chapter Storybook Shelf curriculum (59 items, 15 illustrated pages), trap tiles and L0 free production, Strategy Independence analytics, the Pack Studio live editor and printable worksheet, modular dashboard / input / database repositories, iOS-resilient TTS with a zero-penalty fallback, a 47-test cross-pack invariant constitution, and the bilingual Teacher Pilot Handbook. See the sections above; no measured real-student gains are claimed, and educator approval, an iOS hardware spot-check, and an ethics-approved pilot remain open. |
| Pedagogy & Mastery V3 (`Q01`–`Q12`) | Implemented, experimental, on `feat/pedagogy-mastery-v3` | A cross-pack Memory Echo resolver for due 24h / 7d probes; Chapter 4 *Lantern Market of Irregular Verbs* (25 items, 5 illustrated pages), which completes the offline Gold-Seal matrix (four built-in chapters, 84 items, 20 story pages, and a reviewed `practice` / `day-1` / `day-7` / `transfer` item for every one of the seven canonical objectives with no API key); the learner-desk Memory Echo Ready card and the Memory Echo + FSRS Review Hub; the untimed Daily Warm-Up & Memory Quest; the bilingual Gremlin Casebook with Counter-Attack Practice; story-page Read-Along with a zero-penalty audio fallback; the Pack Studio Measurement Readiness Matrix; and an honest EN/ZH public showcase. See the section above and `docs/PEDAGOGY_V3/BLUEPRINT.md`; educator approval, an iOS Safari hardware spot-check, and an ethics-approved pilot remain open. |
| Classroom Ecosystem V4 (`R01`–`R10`) | Implemented, experimental, on `feat/classroom-ecosystem-v4` | An offline-first PWA (manifest, SVG icons, a same-origin-only service worker) with a calm Classroom Resilience badge; zero-server `#wqpack=` share links and offline SVG QR codes; a step-by-step Educator Sign-Off Queue (`system-reviewed` → `educator-approved`, zero PII, no "approve all"); six anonymous local seats on a shared tablet with zero schema bump; a six-chapter, two-track ladder (124 reviewed items, 30 illustrated story pages, 28 / 28 offline Gold-Seal slots); a deterministic zero-key Passage-to-Pack Draft Assistant; a four-week Learning Rhythm digest with a printable, name-free Family Learning Note; a fixed dark theme with Reading Comfort and keyboard shortcuts for all four mechanics; and an IRB-ready anonymous cohort export (17-column allowlist, small-N suppression) with `npm run simulate:cohort`. See the section above and `docs/CLASSROOM_V4/BLUEPRINT.md`; educator approval, an iOS Safari hardware spot-check (including offline install), and an ethics-approved pilot remain open. |
| AI-assisted question generation | Implemented, optional | A provider-neutral adapter supports DeepSeek, OpenRouter, and OpenAI maintainer experiments. The plan → generate → critique pipeline applies lexical grounding, source-span checks, answer-integrity and age-appropriateness gates, bounded repair, and safe local fallback packs. |
| Browser E2E | Implemented in CI | Playwright covers provider failure → fallback battle → report → IndexedDB → SRS, grounded local-material quests without an AI key, a 390px three-stage offline expedition with error repair, strategy selection, honest summary, and no horizontal overflow, plus the EdTech Joy Studio flows: importing a `.wqpack.json` at 375px and 390px and completing all four interactive mechanics with zero AI requests and ≥ 44px targets, a wrong answer rerunning the same mechanic as a repair round, Story Codex seals, the Adult Three Questions card, an exported + imported privacy-safe classroom receipt, Kid Focus Mode (a one-tap calm home desk), the Anti-Gremlin counter-attack launching a zero-AI practice session with the Storybook Pack HUD, and the five Pedagogy & Joy V2 flows (Strategy Pouch honesty ending in a zero-error Silver seal; a deliberate miss → distractor coaching → immediate repair → Twin Verification Check → fully restored storybook chapter on the Golden Pack; trap tiles and L0 free typing at 375px in light and dark; the Storybook Shelf and the Pack Studio chapter export; and the pilot kit: live editor, worksheet with the key off by default, zero-penalty audio fallback, and the Strategy Independence line), and the five Pedagogy & Mastery V3 flows (a returning learner's two due Memory Echoes becoming `delayed-independent` evidence and Gold seals with zero API key, plus the zero-penalty Read-Along fallback on a device with no speech engine; the untimed Daily Warm-Up with manual Next only and honest evidence; the bilingual Gremlin Casebook with its authored Trap cue and a zero-AI Counter-Attack session; Chapter 4 from the Storybook Shelf and the Measurement Readiness Matrix re-counting live from `28 / 28` to `27 / 28`; and the public `/project` showcase in English and 中文), with a whole-page axe scan (serious/critical WCAG 2.1/2.2, taken at the full height of every page and panel, plus any ratio axe measured but only filed as "incomplete") of every screen those flows visit. The Classroom Ecosystem V4 flows add the offline-first PWA with a real Cache Storage audit, the zero-server share link, the Passage Drafter with the sign-off queue and the locked cohort export, the shared-tablet seats with Dark Theme + Reading Comfort on a fixed-light dashboard, and the four-week digest with the printable Family Learning Note. |
| Offline recovery and local persistence | Implemented | The app is an installable, offline-first PWA: `public/sw.js` precaches the learner desk, the showcase, the manifest and the hashed app shell, and caches only same-origin GET requests that carry no credentials. Dexie/IndexedDB schema v16 stores learning evidence, task-contract snapshots, and local content reviews; six anonymous local seats share one device through separate databases with no schema change. Versioned backups transactionally cover every table; migration tests preserve older optional-field records, conservatively downgrade legacy unsupported mastery, and reject future/corrupt files before writes. A separate versioned, identity-minimized 24-hour run snapshot restores an interrupted expedition. No cloud sync is implemented. |
| API stability monitoring | Implemented locally | Provider request attempts, retries, rate-limit hits, latency, and success/error outcomes can be logged and shown in the dashboard. |

## Architecture Overview

```mermaid
flowchart TD
    Learner["Learner interaction"] --> Input["InputSection: study text, samples, settings"]
    Input --> AI["AI service layer: provider-neutral adapter"]
    AI --> Planner["Question planner"]
    Planner --> Generator["Plan-bound generator"]
    Generator --> Critic["Critic + deterministic quality gate"]
    Critic --> Sanitizer["Mission sanitizer and fallback questions"]
    Sanitizer --> Battle["Battle loop"]
    Input --> Run["Seeded Evidence Expedition"]
    Run --> Map["Branching route + strategy choice"]
    Map --> Battle
    Input --> Daily["Daily challenge"]
    Input --> SRS["SRS review dashboard"]

    Battle --> Events["learningEvents"]
    Daily --> Events
    SRS --> Events
    Battle --> FSRS["FSRS card scheduling"]
    SRS --> FSRS
    Events --> Mastery["Mastery engine"]
    FSRS --> Mastery
    Mastery --> Prioritization["Question prioritization"]
    Prioritization --> Battle

    Events --> Tasks["Weekly learning tasks"]
    Events --> History["Mission history and mistakes"]
    History --> Dashboard["Teacher / guardian dashboard"]
    FSRS --> Dashboard
    Mastery --> Dashboard
    Tasks --> Dashboard
    AI --> Metrics["API retry / rate-limit metrics"]
    Metrics --> Dashboard
    Dashboard --> Reports["Actionable reports and exports"]

    Persistence["Local persistence: IndexedDB + localStorage"] <--> Events
    Persistence <--> FSRS
    Persistence <--> Mastery
    Persistence <--> History
    Persistence <--> Dashboard
```

## Learning Loop

![Learning loop diagram](docs/assets/learning-loop.png)

1. The learner plays a battle, daily challenge, or SRS review.
2. Each answer, hint, and completed session is recorded as a learning event.
3. The mastery engine updates skill-level state and confidence.
4. FSRS schedules or updates review cards based on answer quality.
5. The system prioritizes the next tasks using mastery, review risk, and recent mistakes.
6. The teacher/guardian dashboard shows evidence, recommendations, and reportable progress.
7. The learner improves through targeted review and repeated practice.

## Screenshots / Visual Preview

Generated project visuals:

| Hero concept | Guardian dashboard concept | Learning-loop diagram |
| --- | --- | --- |
| ![Hero concept](docs/assets/hero.png) | ![Dashboard concept](docs/assets/dashboard-preview.png) | ![Learning loop](docs/assets/learning-loop.png) |

Real app screenshots from local Playwright runs:

| Battle question | Guardian dashboard | Mission report |
| --- | --- | --- |
| ![Battle preview](docs/assets/app-battle-preview.png) | ![Guardian dashboard screenshot](docs/assets/guardian-dashboard-screenshot.png) | ![Mission report screenshot](docs/assets/mission-report-screenshot.png) |

Additional image-generation prompts are documented in [docs/image-prompts.md](docs/image-prompts.md).

## Getting Started

Prerequisites:

- Node.js 24 LTS (see `.nvmrc`; supported range is `>=24 <27`)
- npm
- Optional: a DeepSeek, OpenRouter, or OpenAI API key for AI-generated missions

Install dependencies:

```bash
npm install
```

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Run quality checks:

```bash
npm run lint
npm test
npm run test:eval
npm run test:sim
npm run simulate:cohort
npm run validate:pack -- --builtin
npm run audit:budgets -- --require-build
npm run build
npm run test:e2e
```

The E2E command uses the repository-local Playwright CLI and starts this app's production
server on dedicated port `3100`; it never reuses another service already running there. If
the locked Playwright browser is missing after install or upgrade, run
`node ./node_modules/playwright/cli.js install chromium` once before the E2E gate.

AI-generated missions require a local API key entered through the app settings. OpenAI support is intended for maintainer experiments and uses the Responses API with `store: false`; the browser still sends the key directly, so use a restricted development key rather than a production or classroom credential. Do not commit API keys, real student data, or identifiable child information.

The settings panel can create and restore local IndexedDB backups. These JSON files contain full learning history, question text, mistakes, mastery, review state, and dashboard evidence and are not encrypted. Keep them in trusted storage and never attach a real learner backup to a public issue or pull request. API keys and other localStorage settings are deliberately excluded.

This project keeps `"private": true` in `package.json` because it is a Next.js application, not an npm package intended for publication. The GitHub repository itself is open source under the MIT License.

## Project Structure

```text
.
├── src/app/                    # Next.js App Router shell and global styles
├── src/components/             # Learning UI: battle, SRS, daily challenge, reports, dashboard
├── src/components/battle/      # Battle scene, HUD, question panel, endless-wave hook
├── src/db/                     # Dexie/IndexedDB schema (`schema.ts`) and focused repositories; `db.ts` is a thin re-export barrel
├── src/lib/ai/                 # Provider adapters, prompts, AI request metric logging
├── src/lib/data/               # Mission sanitizing, history, mistakes, study plans, consistency checks
├── src/store/                  # Zustand game/settings stores and domain modules
├── src/store/slices/           # Learning, combat, and economy state/action boundaries
├── tests/browser/              # Playwright learning main-flow regression
├── tests/fixtures/             # Public-safe synthetic learning fixtures
├── docs/assets/                # README visuals and screenshots
├── docs/PRIVACY_AND_AI_SAFETY.md
├── docs/GENERATED_CONTENT_EVAL.md
├── docs/CODEX_WORKFLOWS.md
├── docs/OPEN_SOURCE_APPLICATION.md
├── docs/RELEASE_CHECKLIST.md
├── docs/PEDAGOGY_JOY_V2/      # Pedagogy & Joy V2 blueprint and resumable progress ledger
├── docs/PEDAGOGY_V3/          # Pedagogy & Mastery V3 blueprint and task ledger (Q01–Q12)
├── docs/TEACHER_PILOT_HANDBOOK.md  # Bilingual (EN + 中文) zero-cloud, zero-API-key teacher pilot quickstart
├── ROADMAP.md                  # Product and engineering roadmap
├── CHANGELOG.md                # Public release and readiness notes
├── AGENTS.md                   # Coding-agent and maintainer workflow rules
└── TODO.md                     # Execution checklist
```

## Development Workflow

1. Run `npm install`, then `npm run dev` for local development.
2. Use `npm test` for unit and integration regression checks.
3. Use `npm run lint` before submitting changes.
4. Use `npm run build` to verify the Next.js production build.
5. Use `npm run test:e2e` after a production build for the isolated browser learning-flow gate on port `3100`.
6. Add focused tests when changing learning data logic, mastery state transitions, FSRS behavior, AI prompt contracts, or dashboard calculations.

Before opening or merging a pull request, run the full gate in this order: `npm run lint`, `npm test -- --runInBand`, `npm run test:eval`, `npm run test:sim`, `npm run simulate:cohort`, `npm run build`, `npm run test:e2e` (the last one starts the production build on port `3100`, so it needs a fresh `npm run build`). `npm run simulate:cohort` prints a calibration table from a seeded synthetic simulation; it verifies deterministic invariants and never represents real student learning.

When adding a feature:

- Keep learning behavior observable by logging the right `learningEvents`.
- Preserve event consistency across battle, SRS, and daily challenge sources.
- Update Dexie schema versions carefully when adding persisted fields.
- Avoid silently changing mastery thresholds, FSRS rating behavior, or reward rules without tests.
- Use generic fixtures only. Do not use real student names, screenshots, school data, or private learning records.

When updating learning data logic:

- Check that `history`, `learningEvents`, `playerProfile`, `skillMastery`, and dashboard summaries still agree.
- Add or update tests near the changed logic.
- Prefer small pure helpers for scheduling, mastery, rewards, and consistency checks.
- Re-run `npm test` and `npm run build`.

## Roadmap

The detailed roadmap lives in [ROADMAP.md](ROADMAP.md). Current public-facing priorities are:

- **Evidence-calibrated mastery:** evaluate the registered-objective, delayed-retention, transfer, and adult content-review contracts without treating pilot readiness as measured impact.
- **Pedagogy & Joy V2 pilot readiness:** engineering for `P01`–`P18` is complete. What remains is human or external — educator approval of the built-in items, a real iOS Safari hardware spot-check, and an ethics-approved real-student pilot (start from the [Teacher Pilot Handbook](docs/TEACHER_PILOT_HANDBOOK.md)).
- **Pedagogy & Mastery V3:** engineering complete for `Q01`–`Q12` on `feat/pedagogy-mastery-v3` (blueprint and ledger in [`docs/PEDAGOGY_V3/`](docs/PEDAGOGY_V3/BLUEPRINT.md), V3 → V5 overview in [`docs/GRAND_ROADMAP_V3_V5.md`](docs/GRAND_ROADMAP_V3_V5.md)). The retention loop is closed offline (cross-pack Memory Echo resolver, Chapter 4, the complete 7-objective Gold-Seal matrix) and the learner surfaces were rebuilt around it (Memory Echo Ready card, Review Hub, untimed Daily Warm-Up, Gremlin Casebook, Read-Along), with the Pack Studio Readiness Matrix, an honest EN/ZH showcase, and a five-flow browser spec. The same human and external gates as V2 stay open.
- **Classroom Ecosystem V4:** engineering complete for `R01`–`R10` on `feat/classroom-ecosystem-v4` (blueprint and ledger in [`docs/CLASSROOM_V4/`](docs/CLASSROOM_V4/BLUEPRINT.md)). The pilot kit now installs as an offline-first app, shares packs without a server, keeps up to six learners apart on one tablet, gives educators a step-by-step sign-off queue, a zero-key passage drafter, a four-week digest with a printable family note, and an IRB-ready cohort export. The same human and external gates stay open (educator approval, an iOS Safari hardware spot-check including offline install, an ethics-approved pilot).
- **Learning Questline:** evolve daily challenges and weekly tasks into clearer learning questlines with evidence and goal-based rewards.
- **Guardian Intelligence:** make dashboard recommendations more actionable, evidence-backed, and measurable through accepted/completed study actions.
- **Foundation for Scale:** keep splitting large UI/store modules, strengthen E2E coverage, improve local data consistency checks, and prepare clean seams for future account or sync features.

The implementation rationale, teacher walkthrough, preregistered pilot metrics, and explicit research boundary are documented in [M4: Evidence-Calibrated Pilot Readiness](docs/M4_EVIDENCE_CALIBRATED_PILOT.md).

## Responsible AI and Safety

- AI-generated questions should be reviewed before classroom use.
- Avoid sensitive student data in prompts, tests, issues, PRs, screenshots, and fixtures.
- Do not upload identifiable children's data to AI providers.
- Teachers and guardians remain responsible for final educational use.
- Local-first development is encouraged. Store only what the learning loop needs.
- API keys are entered locally for development and must never be committed.
- Treat dashboard analytics as learning support evidence, not as a high-stakes assessment system.

See [Privacy and AI safety](docs/PRIVACY_AND_AI_SAFETY.md) for the full contributor checklist.

## Contributing

Contributions are welcome if they improve learning value, reliability, maintainability, documentation, or safety. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

Please report vulnerabilities and privacy concerns through the process in [SECURITY.md](SECURITY.md). Do not open public issues with secrets, API keys, exploitable details, or real child/student data.

## License

Word Quest: Infinite Tome is released under the [MIT License](LICENSE).

## Maintainer Note

This project is maintained as an open AI+education learning-tooling experiment by a primary-school English teacher and independent developer.
