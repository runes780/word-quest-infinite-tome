# Atomic Micro-Task Queue (T01 → T14)

> **Execution rule for GLM-5.4:** Complete **strictly ONE task per fresh session** (or commit + update `PROGRESS.json` + push immediately after EACH task before moving on). Never touch files outside `ALLOWED_FILES`. Maximum **3 repair attempts** per task; on 3rd failure, run `git reset --hard HEAD` + `git clean -fd -e docs/GLM_EXECUTION_PACK`, mark task `"blocked"` in `PROGRESS.json`, and stop.

---

## Wave 1: Authentic Language Mechanics (T01–T05)

### T01 — Fix Answer-Leaking Prompts in Controlled Content Pack & Expand Practice Variants
- **Depends on:** none
- **Goal:** Eliminate answer leakage in `src/lib/data/controlledContentPack.ts` (currently grammar stems print the answer verbatim inside the prompt, e.g., `Read: "Mia walks..." Complete: Mia ___`) and expand safe reviewed practice depth.
- **ALLOWED_FILES:**
  - `src/lib/data/controlledContentPack.ts`
  - `src/lib/data/controlledContentPack.test.ts`
- **FORBIDDEN_FILES:** `src/db/*`, `src/lib/data/learningEvidenceContract.ts`, `src/store/*`
- **Exact Implementation Spec:**
  1. Rewrite `present_simple`, `past_tense_basic`, and `preposition_place_time` prompts so the target answer is **never** printed verbatim in the question stem. Instead, supply a base form in parentheses or a clear time/subject cue (e.g., `Every morning, Mia ___ (walk) to the library.`, `Yesterday, Mia ___ (visit) the library.`).
  2. Keep `vocab_context_meaning`, `pronoun_reference`, `reading_detail`, and `reading_inference` natural, unambiguous, age-appropriate, and free of answer leakage.
  3. Add at least 2 additional reviewed `practice` families (total >= 9 reviewed families, keeping `day-1` and `day-7` probe contexts strictly separate from `practice` contexts).
  4. Add an automated anti-leakage regression test in `controlledContentPack.test.ts` verifying that for every grammar-form item (`present_simple`, `past_tense_basic`, `preposition_place_time`), the question stem does NOT contain the exact `correctAnswer` as a standalone word.
- **Gate:** `npm run lint && npm test -- --runInBand && npm run test:eval && npm run test:sim && npm run build`
- **Commit:** `fix(T01): eliminate answer leakage in controlled content pack and add anti-leakage tests`

---

### T02 — Add Optional Structured Interaction Payloads & Pure Validators (Data Layer Only)
- **Depends on:** `T01`
- **Goal:** Define versioned, strictly validated, backward-compatible interaction payloads for the 4 authentic language mechanics without touching Dexie schema or breaking existing questions.
- **ALLOWED_FILES:**
  - `src/lib/data/questionInteractions.ts` (new)
  - `src/lib/data/questionInteractions.test.ts` (new)
  - `src/store/gameStore.ts` (ONLY add `interactionPayload?: QuestionInteractionPayload;` to `Monster` and re-export type)
  - `src/lib/data/missionSanitizer.ts` (ONLY preserve validated `interactionPayload` when valid; drop malformed payloads safely)
  - `src/lib/data/missionSanitizer.test.ts`
- **FORBIDDEN_FILES:** `src/db/db.ts`, `src/db/backup.ts`, `src/components/*`
- **Exact TypeScript Contract (`src/lib/data/questionInteractions.ts`):**
  ```ts
  export type QuestionInteractionKind =
      | 'evidence-highlight'
      | 'spot-fix'
      | 'sentence-build'
      | 'listen-first';

  export interface EvidenceHighlightPayload {
      kind: 'evidence-highlight';
      passageSegments: string[];      // 3..16 segments forming the short passage
      evidenceIndices: number[];      // >=1 valid indices pointing to proof clue(s)
      scaffoldCandidateIndices?: number[]; // optional subset shown when supportLevel >= 2
      followUpPrompt?: string;
  }

  export interface SpotFixPayload {
      kind: 'spot-fix';
      tokens: string[];               // 3..18 tokens forming the sentence with 1 bug
      bugIndex: number;               // index of the erroneous token
      correctFix: string;             // replacement word
      fixOptions: string[];           // 2..4 distinct options including correctFix
      clueIndex?: number;             // optional index of the grammar cue word (e.g., "Yesterday")
      gremlinId?: string;             // e.g. 'clock-thief' | 'echo-skip' | 'signpost'
  }

  export interface SentenceBuildPayload {
      kind: 'sentence-build';
      tiles: string[];                // 3..12 word/phrase tiles (shuffled display order)
      correctOrder: string[];         // exact sequence of tiles forming target sentence
      lockedPrefixCount?: number;     // used when supportLevel >= 2 (default 1)
  }

  export interface ListenFirstPayload {
      kind: 'listen-first';
      spokenText: string;             // text spoken via TTS
      transcriptHint: string;         // revealed only when learner requests text scaffold
      hideTextByDefault: boolean;     // true -> clicking reveal counts as hintUsed
  }

  export type QuestionInteractionPayload =
      | EvidenceHighlightPayload
      | SpotFixPayload
      | SentenceBuildPayload
      | ListenFirstPayload;
  ```
- **Required Functions & Tests:**
  - `validateInteractionPayload(payload: unknown): QuestionInteractionPayload | undefined` (strict bounds, index checks, non-empty strings, `fixOptions` contains `correctFix`, `tiles` permutation matches `correctOrder`).
  - `sanitizeInteractionPayload(payload: unknown)` returning `undefined` on malformed input so battle gracefully falls back to standard `choice`.
  - Unit tests covering valid + invalid edge cases for all 4 payload kinds + sanitizer passthrough/drop.
- **Gate:** `npm run lint && npm test -- --runInBand && npm run build`
- **Commit:** `feat(T02): add structured language interaction payloads and deterministic validators`

---

### T03 — Build "Evidence Highlight" Component & Integrate into BattleQuestionPanel
- **Depends on:** `T02`
- **Goal:** Ship interactive passage clue highlighting for reading detail, pronoun reference, and inference questions.
- **ALLOWED_FILES:**
  - `src/components/EvidenceHighlightQuestion.tsx` (new)
  - `src/components/EvidenceHighlightQuestion.test.tsx` (new)
  - `src/components/battle/BattleQuestionPanel.tsx`
  - `src/components/battle/BattleQuestionPanel.test.tsx`
  - `src/lib/translations.ts`
- **FORBIDDEN_FILES:** `src/db/*`, `src/lib/data/learningEvidenceContract.ts`
- **Exact Behavior Spec:**
  1. Renders `passageSegments` as interactive `<button>` chips (`min-h-[44px]`, full keyboard Tab/Enter, `aria-pressed`).
  2. When `supportLevel >= 2` and `scaffoldCandidateIndices` is provided, visually marks candidate clue chips with a subtle amber dashed outline + icon (never color-only).
  3. Step 1: Learner taps a passage segment.
     - If in `evidenceIndices`: highlights it as verified clue (emerald badge + checkmark) and unlocks the answer choices (Step 2) so learner completes the question via `onChoiceSelect`.
     - If not in `evidenceIndices`: shows gentle inline clue feedback (*"Try looking for a clue word in the story!" / "再看看故事里哪个词给了提示！"*), does NOT penalize HP or auto-fail; allows learner to keep finding the clue OR skip to choices (marking `onToggleHint` if they ask to reveal the clue).
  4. When `showResult` is true, highlights all `evidenceIndices` cleanly in the passage so the learner sees the proof.
  5. Mobile 375px wrap cleanly with zero horizontal overflow.
- **Tests:** Render segments, keyboard selection, high-support candidate hint rendering, clue discovery unlocks choices, result state highlights proof, existing `BattleQuestionPanel` tests remain 100% green.
- **Gate:** `npm run lint && npm test -- --runInBand && npm run build`
- **Commit:** `feat(T03): add EvidenceHighlightQuestion interaction for passage clue discovery`

---

### T04 — Build "Spot & Fix the Bug" Component (Misconception Gremlin Catcher)
- **Depends on:** `T02`
- **Goal:** Ship interactive sentence bug-spotting and grammar repair directly targeting real primary-school English errors.
- **ALLOWED_FILES:**
  - `src/components/SpotFixQuestion.tsx` (new)
  - `src/components/SpotFixQuestion.test.tsx` (new)
  - `src/components/battle/BattleQuestionPanel.tsx`
  - `src/components/battle/BattleQuestionPanel.test.tsx`
  - `src/lib/translations.ts`
- **FORBIDDEN_FILES:** `src/db/*`, `src/lib/data/learningEvidenceContract.ts`
- **Exact Behavior Spec:**
  1. Step 1 ("Spot the Gremlin's Bug"): Renders `tokens` as tappable `>= 44px` buttons.
     - When `supportLevel >= 2` and `clueIndex` is defined, displays a friendly "Clue!" badge on `tokens[clueIndex]` (e.g., `Yesterday`).
     - Tapping `bugIndex` opens Step 2 ("Fix it!"). Tapping another token gives warm feedback (*"That word looks fine! Check the verb or cue word." / "这个词没问题哦，再看看动词或线索词！"*).
  2. Step 2 ("Fix the Bug"): Shows `fixOptions` (`>= 44px` buttons). Clicking an option calls `onTypingAnswer(isCorrect, chosenFix)` (matching `correctFix` case-insensitively) so it flows seamlessly through the existing `useBattleAnswerFlow` → `answerQuestion` → `learningEvents` pipeline!
  3. On result, displays the corrected sentence with the fixed token highlighted and the clue token underlined.
- **Tests:** Spot wrong token feedback, spot bug token opens fix options, choosing correct/wrong fix invokes callback accurately, keyboard accessibility, existing tests green.
- **Gate:** `npm run lint && npm test -- --runInBand && npm run build`
- **Commit:** `feat(T04): add SpotFixQuestion interaction to catch grammar misconceptions`

---

### T05 — Build "Sentence Builder" & "Listen-First Retrieval" Components
- **Depends on:** `T02`
- **Goal:** Ship accessible click-to-assemble sentence construction and listen-first audio retrieval where revealing text is an explicit support scaffold.
- **ALLOWED_FILES:**
  - `src/components/SentenceBuilderQuestion.tsx` (new)
  - `src/components/SentenceBuilderQuestion.test.tsx` (new)
  - `src/components/ListenFirstQuestion.tsx` (new)
  - `src/components/ListenFirstQuestion.test.tsx` (new)
  - `src/components/battle/BattleQuestionPanel.tsx`
  - `src/components/battle/BattleQuestionPanel.test.tsx`
  - `src/lib/translations.ts`
- **FORBIDDEN_FILES:** `src/db/*`, `src/lib/data/learningEvidenceContract.ts`
- **Exact Behavior Spec:**
  1. **`SentenceBuilderQuestion`:**
     - No drag required (click tile to append to sentence tray; click placed tile or "Undo" to remove; full keyboard support; `>= 44px` tiles).
     - When `supportLevel >= 2`, pre-locks the first `lockedPrefixCount ?? 1` tiles in the tray with a subtle lock icon.
     - Submit compares assembled tile sequence with `correctOrder` (case/punctuation-normalized) and calls `onTypingAnswer(isCorrect, assembledSentence)`.
  2. **`ListenFirstQuestion`:**
     - Primary big `>= 48px` "Listen" button + "Play Slower" button using `speakText` from `src/lib/tts.ts` (graceful text fallback if speech synthesis is unavailable in browser/JSDOM).
     - Hides `transcriptHint` initially when `hideTextByDefault === true`.
     - Provides explicit **"Show Text Clue"** button; clicking it reveals `transcriptHint` AND invokes `onToggleHint()` (only once if `!showHint`) so the evidence engine honestly classifies the attempt as `supported`!
     - Learner answers via standard choices (`onChoiceSelect`) or fill-blank/typing underneath.
- **Tests:** Tile selection/removal/prefix lock/submit for SentenceBuilder; audio trigger, text-clue reveal calling `onToggleHint`, graceful fallback when TTS absent for ListenFirst.
- **Gate:** `npm run lint && npm test -- --runInBand && npm run build`
- **Commit:** `feat(T05): add SentenceBuilderQuestion and ListenFirstQuestion components`

---

## Wave 2: Ethical Duolingo-Grade Joy, Companion, Gremlins & Codex (T06–T08)

### T06 — Build Tome Sprite Companion ("Lumi") & Misconception Gremlin Registry
- **Depends on:** `T01`
- **Goal:** Create the warm, inline-SVG Tome Sprite companion (`Lumi`) and the 6 playful Misconception Gremlins as pure, offline-safe, reduced-motion-friendly UI modules.
- **ALLOWED_FILES:**
  - `src/lib/data/gremlins.ts` (new)
  - `src/lib/data/gremlins.test.ts` (new)
  - `src/components/TomeCompanion.tsx` (new)
  - `src/components/TomeCompanion.test.tsx` (new)
  - `src/lib/translations.ts`
- **FORBIDDEN_FILES:** `src/db/*`, `src/store/*`
- **Exact Spec (Follow `01_GAMIFICATION_AND_JOY_DESIGN.md`):**
  1. `gremlins.ts`: Maps `learningObjectiveId` / `causeTag` / `gremlinId` to the 6 Gremlins (`clock-thief`, `echo-skip`, `signpost`, `mirror-trick`, `fog-clue`, `word-swap`) with bilingual names, playful descriptions, strategy tips, and color-blind-safe accent tokens.
  2. `TomeCompanion.tsx`: Inline SVG mascot with 4 moods (`curious | celebrating | encouraging | proud`) + concise speech bubble. Uses `useReducedMotion()` from `framer-motion` so decorative bobbing stops cleanly under reduced motion.
  3. Unit tests verifying all 7 registered objectives resolve to a Gremlin, bilingual copy exists, and `TomeCompanion` renders accessible status text across all 4 moods.
- **Gate:** `npm run lint && npm test -- --runInBand && npm run build`
- **Commit:** `feat(T06): add TomeCompanion mascot and Misconception Gremlin registry`

---

### T07 — Upgrade Battle Feel (Segmented Story Progress Bar + Duolingo-Style Feedback Drawer + Lumi/Gremlin Integration)
- **Depends on:** `T03`, `T04`, `T05`, `T06`
- **Goal:** Give the core question loop crisp Duolingo-grade tactile clarity, warm feedback, and joyful pacing while preserving 100% of existing battle & evidence tests.
- **ALLOWED_FILES:**
  - `src/components/battle/BattleQuestionPanel.tsx`
  - `src/components/battle/BattleQuestionPanel.test.tsx`
  - `src/components/battle/BattleHud.tsx`
  - `src/components/battle/BattleHud.test.tsx`
  - `src/lib/translations.ts`
- **FORBIDDEN_FILES:** `src/db/*`, `src/store/gameStore.ts`, `src/lib/data/learningEvidenceContract.ts`
- **Exact Spec:**
  1. Add a clean segmented **Story-Page Progress Bar** in `BattleHud` (each question is a page segment; completed pages glow emerald; repair questions add a warm amber repair pip instead of penalizing).
  2. Integrate `TomeCompanion` + Gremlin badge cleanly into `BattleQuestionPanel` (compact on 375px mobile, zero horizontal overflow).
  3. Upgrade the post-answer feedback area into a clear, high-contrast **Feedback Drawer** (emerald for success, warm amber for repair—never harsh punitive framing), showing: Lumi's specific strategy praise/encouragement, exact answer + why + transferable tip, and a large `>= 48px` primary Continue button.
  4. Keep all existing test IDs, labels, confidence calibration cues, scaffold decision messages, and progress reward cues intact so zero regressions occur.
- **Gate:** `npm run lint && npm test -- --runInBand && npm run build`
- **Commit:** `feat(T07): add storybook progress bar, companion feedback drawer, and Gremlin badges`

---

### T08 — Upgrade Winding Adventure Path Map & Build Evidence-Honest Storybook Codex + Gentle Weekly Lantern Calendar
- **Depends on:** `T06`
- **Goal:** Transform `LearningRunMap` into an inviting winding storybook trail with kid-friendly copy, and add a collectible **Storybook Codex** (derived purely from existing local evidence—unfarmable!) + gentle 7-day lantern calendar.
- **ALLOWED_FILES:**
  - `src/lib/data/storyCodex.ts` (new)
  - `src/lib/data/storyCodex.test.ts` (new)
  - `src/components/StoryCodexModal.tsx` (new)
  - `src/components/StoryCodexModal.test.tsx` (new)
  - `src/components/LearningRunMap.tsx`
  - `src/components/LearningRunMap.test.tsx`
  - `src/lib/translations.ts`
- **FORBIDDEN_FILES:** `src/db/db.ts`, `src/db/backup.ts`, `src/lib/data/learningRunEngine.ts` (do NOT alter run state-machine invariants!)
- **Exact Spec:**
  1. `storyCodex.ts`: Pure derivation from `ObjectiveMasteryRecord[]` + `LearningEvent[]`:
     - Computes each objective's collectible seal tier: `locked` -> `bronze` (any supported/independent attempt) -> `silver` (independent success + repair completed) -> `gold` (genuine `delayed-independent` OR `transfer-independent` evidence!).
     - Computes 6 Gremlin Catch counts and a 7-day gentle lantern calendar (`active` vs `quiet`—never red X or streak-loss penalty).
  2. `StoryCodexModal.tsx`: Clean visual gallery of unlocked seals, caught Gremlins, and weekly lantern calendar; accessible dialog with Escape/Close and `>= 44px` controls.
  3. `LearningRunMap.tsx`: Render the 3 stages along a gentle winding visual trail with friendly node icons, Lumi's route guidance, and kid-friendly labels (`Clue Warm-Up`, `Solo Challenge`, `Bug Fixer`, `Memory Echo`, `New Story Quest`, `Clue Lantern`, `Solo Compass`, `Memory Map`) while still keeping clear honest evidence-boundary explanations so existing `LearningRunMap.test.tsx` and mobile E2E tests pass!
- **Gate:** `npm run lint && npm test -- --runInBand && npm run test:sim && npm run build`
- **Commit:** `feat(T08): add winding storybook map polish, evidence-honest Story Codex, and weekly lanterns`

---

## Wave 3: Zero-Cloud Educator Studio, `.wqpack.json`, Golden Pack & Classroom Receipt (T09–T12)

### T09 — Implement Versioned Reviewed Unit Pack Protocol (`.wqpack.json`)
- **Depends on:** `T02`
- **Goal:** Create the pure, privacy-safe, versioned static unit pack format so teachers can package reviewed lessons and share them with students who have zero API key.
- **ALLOWED_FILES:**
  - `src/lib/data/unitPack.ts` (new)
  - `src/lib/data/unitPack.test.ts` (new)
- **FORBIDDEN_FILES:** `src/db/*`, `src/components/*`
- **Exact Contract (`src/lib/data/unitPack.ts`):**
  - `UNIT_PACK_FORMAT = 'word-quest-unit-pack'`, `UNIT_PACK_VERSION = 1`.
  - Limits: `MAX_UNIT_PACK_JSON_CHARS = 2 * 1024 * 1024`, `MIN_PACK_ITEMS = 3`, `MAX_PACK_ITEMS = 60`.
  - Forbidden key denylist (recursive check): rejects any pack containing keys like `apiKey`, `studentName`, `email`, `phone`, `schoolId`, `classroomId`, `password`, `token`.
  - Measurement integrity rule: rejects any item whose `assessmentRole` is `'delayed-probe'` or `'transfer'` unless `reviewerStatus` is `'system-reviewed' | 'educator-approved' | 'educator-edited'`.
  - Validates `interactionPayload` via `validateInteractionPayload` (from `T02`) and `learningObjectiveId` via `isKnownObjectiveId`.
  - Exports: `validateUnitPack(raw: unknown)`, `parseUnitPackJson(json: string)`, `buildReviewedUnitPack(...)`, `unitPackToMonsters(pack)`.
- **Tests:** Valid round-trip, oversized reject, forbidden PII/secret key reject, unreviewed transfer reject, malformed interaction payload graceful fallback, unknown objective quarantine.
- **Gate:** `npm run lint && npm test -- --runInBand && npm run build`
- **Commit:** `feat(T09): add versioned .wqpack.json unit pack validator and converter`

---

### T10 — Author the "Golden Upper-Primary Unit Pack" & Wire Pack Support into Evidence Expedition
- **Depends on:** `T01`, `T06`, `T09`
- **Goal:** Ship one deeply crafted, teacher-grade public-domain/synthetic unit pack (*"Lost Clockwork Library: Past Tense & Story Clues"*, 20 reviewed items) showcasing all 4 new interactive mechanics + Gremlins + independent `practice` / `day-1` / `day-7` / `transfer` items, and allow Evidence Expedition to launch from an imported or golden unit pack.
- **ALLOWED_FILES:**
  - `src/lib/data/goldenUnitPack.ts` (new)
  - `src/lib/data/goldenUnitPack.test.ts` (new)
  - `src/lib/data/learningRunAdapter.ts`
  - `src/lib/data/learningRunAdapter.test.ts`
- **FORBIDDEN_FILES:** `src/db/*`, `src/lib/data/learningEvidenceContract.ts`
- **Exact Spec:**
  1. 20 completely synthetic, original, age-appropriate items spanning `past_tense_basic`, `present_simple`, `preposition_place_time`, `pronoun_reference`, `reading_detail`, `reading_inference`, `vocab_context_meaning`.
  2. Must include at least 4 `evidence-highlight`, 4 `spot-fix`, 3 `sentence-build`, 3 `listen-first`, plus reviewed `day-1`, `day-7`, and `transfer` variants with strictly distinct contexts.
  3. Zero answer leakage in any grammar stem; passes `validateUnitPack` and `evaluateGeneratedQuestion` safety/integrity checks.
  4. `learningRunAdapter.ts`: Support optional imported `unitPack` items (prioritizing pack items matching the node's objective & role without ever upgrading unreviewed items to transfer/delayed).
- **Gate:** `npm run lint && npm test -- --runInBand && npm run test:eval && npm run test:sim && npm run build`
- **Commit:** `feat(T10): add Golden Upper-Primary Unit Pack across all 4 interactive mechanics`

---

### T11 — Build Educator Pack Studio & Zero-Key Student Pack Import Flow
- **Depends on:** `T08`, `T09`, `T10`
- **Goal:** Let teachers create/preview/export `.wqpack.json` locally and let students import a `.wqpack.json` (or launch the Golden Storybook Pack) directly from `InputSection` with zero API key.
- **ALLOWED_FILES:**
  - `src/components/educator/EducatorPackStudio.tsx` (new)
  - `src/components/educator/EducatorPackStudio.test.tsx` (new)
  - `src/components/InputSection.tsx`
  - `src/components/InputSection.test.tsx`
  - `src/lib/translations.ts`
- **FORBIDDEN_FILES:** `src/db/db.ts`, `src/db/backup.ts`
- **Exact Spec:**
  1. `EducatorPackStudio.tsx`: Lets an educator inspect items in the Golden Pack or local approved `contentReviews`, toggle items on/off, preview interaction kind & Gremlin tag, edit pack title/grade band, and download a validated `.wqpack.json` (with visible privacy reminder).
  2. `InputSection.tsx`:
     - Add a clean, accessible **"Import Unit Pack (.wqpack.json)"** button + **"Open Story Codex"** shortcut alongside the local expedition CTA.
     - Importing a valid pack displays its title/item count and launches a local session immediately with **zero AI requests**. Invalid packs show a clear, friendly error without crashing.
     - Keep ALL existing `InputSection.test.tsx` tests green!
- **Gate:** `npm run lint && npm test -- --runInBand && npm run build`
- **Commit:** `feat(T11): add EducatorPackStudio and zero-key student .wqpack.json import`

---

### T12 — Build Privacy-Safe Classroom Receipt & Teacher Class Heatmap Panel
- **Depends on:** `T09`
- **Goal:** Enable zero-cloud classroom diagnostics: learners export a strictly anonymized aggregate receipt; teachers drop multiple receipts locally to view class-wide weak objectives, top Gremlin misconceptions, and a 5-minute next-lesson teaching brief.
- **ALLOWED_FILES:**
  - `src/lib/data/classroomReceipt.ts` (new)
  - `src/lib/data/classroomReceipt.test.ts` (new)
  - `src/components/educator/ClassroomSummaryPanel.tsx` (new)
  - `src/components/educator/ClassroomSummaryPanel.test.tsx` (new)
  - `src/lib/translations.ts`
- **FORBIDDEN_FILES:** `src/db/db.ts`, `src/db/backup.ts`, `src/lib/ai/*`
- **Exact Contract (`src/lib/data/classroomReceipt.ts`):**
  - `CLASSROOM_RECEIPT_FORMAT = 'word-quest-classroom-receipt'`, `CLASSROOM_RECEIPT_VERSION = 1`.
  - Allowlisted fields ONLY: `format`, `version`, `packId`, `dateBucket` (`YYYY-MM-DD`), `totalAttempts`, `hintUsedCount`, `objectives: Record<LearningObjectiveId, { supported: number; independent: number; delayed: number; transfer: number; correct: number; total: number }>`, `causeTagCounts: Record<string, number>` (canonical tags only, max 32 chars, alphanumeric/underscore/colon).
  - **Mandatory Privacy Regression Test:** Seed synthetic learner data containing sentinel strings (`"SENTINEL_STUDENT_NAME"`, `"SENTINEL_QUESTION_TEXT"`, `"SENTINEL_SOURCE_MATERIAL"`, `"sk-sentinel-key"`). Assert `JSON.stringify(receipt)` contains **NONE** of them!
  - `aggregateClassroomReceipts(receipts[])`: Merges N valid receipts into class-wide objective rates (hiding % when `total < 3`), top 3 Gremlin misconceptions, and a concise bilingual "Next 5-Minute Lesson Focus" summary.
  - `ClassroomSummaryPanel.tsx`: Multi-file JSON drop/upload + class heatmap + printable teaching brief (with mandatory privacy confirmation before exporting learner receipt).
- **Gate:** `npm run lint && npm test -- --runInBand && npm run build`
- **Commit:** `feat(T12): add privacy-minimized classroom receipt and local class heatmap aggregator`

---

## Wave 4: Educator Workspace Integration, Polish & Full E2E Gate (T13–T14)

### T13 — Extract "Adult Three Questions Card" & Mount Studio + Class Heatmap Tabs in ParentDashboard
- **Depends on:** `T11`, `T12`
- **Goal:** Make the Teacher/Guardian Dashboard immediately scannable in 10 seconds via an "Adult Three Questions" summary card and clean tabs for Evidence / Pack Studio / Class Heatmap, without breaking any existing `ParentDashboard.test.tsx` assertions.
- **ALLOWED_FILES:**
  - `src/components/educator/AdultThreeQuestionsCard.tsx` (new)
  - `src/components/educator/AdultThreeQuestionsCard.test.tsx` (new)
  - `src/components/ParentDashboard.tsx` (lightweight mounting only — keep existing sections & test selectors intact!)
  - `src/components/ParentDashboard.test.tsx`
  - `src/lib/translations.ts`
- **FORBIDDEN_FILES:** `src/db/db.ts`, `src/db/backup.ts`, `src/lib/exportReport.ts`
- **Exact Spec:**
  1. `AdultThreeQuestionsCard.tsx` clearly answers:
     - Q1: **What did the learner do independently?** (counts + qualified objectives, never raw XP/streaks)
     - Q2: **Where did clues or repair help?** (supported attempts, hint rate, top Gremlin cause)
     - Q3: **What is the one useful next 10-minute step?** (single concrete recommendation + button to launch or export receipt)
  2. Mount clean accessible tabs (`role="tablist"`) inside `ParentDashboard.tsx`: **Overview** (default, keeps all existing DOM visible so existing tests stay 100% green), **Pack Studio** (`EducatorPackStudio`), and **Class Heatmap** (`ClassroomSummaryPanel`).
  3. Mark sensitive local review controls with `data-export-private="true"` per `PRIVACY_AND_AI_SAFETY.md`.
- **Gate:** `npm run lint && npm test -- --runInBand && npm run build`
- **Commit:** `feat(T13): add AdultThreeQuestionsCard and mount Educator Studio & Class Heatmap tabs`

---

### T14 — Full End-to-End Playwright Coverage, Documentation Sync & Complete Release Gate
- **Depends on:** `T07`, `T08`, `T10`, `T11`, `T12`, `T13`
- **Goal:** Lock the entire revolutionary workflow with Playwright browser E2E tests (desktop + 390px mobile) and update repository documentation honestly.
- **ALLOWED_FILES:**
  - `tests/browser/edtech-joy-studio.spec.ts` (new)
  - `README.md`
  - `docs/PRIVACY_AND_AI_SAFETY.md`
  - `CHANGELOG.md`
- **FORBIDDEN_FILES:** `src/db/db.ts`, `src/db/backup.ts`
- **Exact E2E Test Flows (`tests/browser/edtech-joy-studio.spec.ts`):**
  1. **Zero-Key Unit Pack + New Interactions (390x812 mobile):** Import a synthetic `.wqpack.json` fixture containing `evidence-highlight`, `spot-fix`, `sentence-build`, and `listen-first` items -> verify zero horizontal overflow (`scrollWidth <= clientWidth`), verify `>= 44px` interactive targets, complete all 4 interactions with zero AI network requests, verify Lumi feedback drawer appears and `learningEvents` persist in IndexedDB.
  2. **Story Codex + Privacy-Safe Classroom Receipt:** Open Story Codex to verify unlocked seal -> open Educator Dashboard -> verify Adult Three Questions Card -> export/import two synthetic receipts in Class Heatmap -> verify aggregated weak-objective view renders and zero sentinel raw text appears in receipt JSON.
- **Docs Update:** Document `.wqpack.json`, `classroomReceipt` privacy allowlist, 4 new interactive mechanics, Tome Companion/Gremlins, and honest research boundary (still no claim of measured real-student gains).
- **Full 6-Command Release Gate:**
  ```bash
  npm run lint
  npm test -- --runInBand
  npm run test:eval
  npm run test:sim
  npm run build
  npm run test:e2e
  ```
- **Commit:** `test(T14): add E2E browser coverage for interactive mechanics, unit packs, and class receipts`
