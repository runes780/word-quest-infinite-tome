# Pedagogy & Joy V2 — Architect Blueprint & High-Leverage Resumable Execution Plan

> Branch: `feat/pedagogy-joy-v2` (stacked on `feat/edtech-joy-studio-cleanup`, PR #39)
> Orchestrator / Architect / Gatekeeper: Gemini 4 Neon
> Engineering Worker: GLM-5.4 (`pi` / `zai-coding-cn/glm-5.4`, `thinking: high`)
> Resumability Protocol: One atomic high-leverage task per GLM delegation -> Architect diff review & gate verification -> git commit + push -> ledger update in `PROGRESS.json`. If GLM hits its 5-hour quota mid-task, resume seamlessly from the first non-`done` task in `PROGRESS.json`.

## Non-Negotiable Pedagogy, Privacy & Evidence Invariants

1. **Evidence Honesty**: Using any strategy tool or hint MUST record `hintUsed: true` and keep evidence `supported` (except device audio failure fallback, which must not punish the learner). No tool, collectible, or repeat attempt may ever inflate `independent`, `delayed-independent`, or `transfer-independent` evidence.
2. **Zero Dark Patterns**: No HP/gold loss on errors in Expedition/Pack runs, no streak resets, no timers, no leaderboards, no random loot inflation.
3. **Privacy-Safe Boundaries**: All new fields (`distractorFeedback`, `strategyUsed`, story chapter metadata) stay local or static pack content; classroom receipts stay strictly on the 9-field allowlist; no PII or secret keys.
4. **Backwards Compatibility**: Preserve existing E2E selectors (`Next Level`, existing test IDs/labels) and IndexedDB backup/migration compatibility.
5. **Honest Research Boundary**: All items remain synthetic; no claim of measured real-student gains.

---

## Wave 1 — Core Pedagogy & Joy V2 (`P01`–`P09`)

- **P01** *(done)*: Fix Story Codex Silver Seal fairness (`independentCorrect >= 2` on distinct items OR `independentCorrect >= 1 && repairCompleted`) + interactive bilingual Anti-Gremlin Playbook cards in `StoryCodexModal`.
- **P02** *(in progress)*: Irregular past verb support & anti-overgeneralization copy in `gremlins.ts` (`Clock-Thief` covers regular `-ed` + irregular shifts like `go -> went`, `see -> saw`) + 3 leak-free irregular past items in `goldenUnitPack.ts`.
- **P03**: Diagnostic distractor feedback contract (`distractorFeedback` validated/sanitized in `unitPack.ts` & `missionSanitizer.ts`, authored on key traps in `goldenUnitPack.ts`, rendered in Lumi's amber repair drawer in `BattleQuestionPanel.tsx`).
- **P04**: Twin-item delayed-in-session repair (`twinRepair.ts` + `gameStore.ts`): after immediate repair, schedule an unused isomorphic sibling from the same `equivalenceGroup` (distinct `contextId`) 2 steps later, capped at max 2 per session.
- **P05**: M2 In-question Linguistic Strategy Tools pure engine (`src/lib/data/linguisticStrategies.ts`): `time-lens`, `subject-link`, `eliminate-trap`, `echo-read` with deterministic availability, effects, bilingual labels, and honest `supported` evidence contract.
- **P06**: M2 Strategy Pouch UI (`src/components/battle/StrategyPouch.tsx`) wired into `BattleQuestionPanel`, `useBattleAnswerFlow`, and `gameStore` (local-only `strategyUsed` + `hintUsed: true` on use; independent strategy praise from Lumi when unused).
- **P07**: Restored Storybook Chapter Reader (`src/lib/data/storyChapter.ts` + `src/components/StoryChapterCard.tsx`) mounted in `MissionReport` / `LearningRunMap` summary so learners read & listen to the rescued "Lost Clockwork Library" story pages.
- **P08**: Dual-mode calm Learner Focus vs. Educator/AI Studio presentation polish (`InputSection.tsx`), cohesive Tome-restoration HUD in Expedition/Pack mode (`BattleInterface.tsx`), and fixing legacy WCAG contrast debt (`ParentDashboard` / home plan chips).
- **P09**: Browser E2E tests (`tests/browser/pedagogy-joy-v2.spec.ts`), docs sync (`CHANGELOG.md`, `ROADMAP.md`, `TODO.md`), and full 6-command Wave 1 release gate.

---

## Wave 2 — Deep Generation Effect, 3-Chapter Curriculum & Maintainability (`P10`–`P15`)

- **P10 — Mechanic-as-Scaffold Ladder & Free-Production L0 Mode**:
  - Add optional `distractorTile?: string` to `SentenceBuildPayload` (forces genuine syntactic discrimination at `supportLevel <= 1`).
  - Add L0 Free-Morphology Input mode to `SpotFixQuestion` (at `supportLevel === 0` with `allowFreeInput`, learner types the fix first; optional "Show choices" button honestly triggers `hintUsed: true`).
  - *Leverage*: Upgrades Word Quest from closed-set recognition to true constructive generation (Bjork's Generation Effect).
- **P11 — Two Additional Curriculum Storybook Packs + Storybook Shelf**:
  - Author Pack 2 (*"Moonlit Botanical Observatory"* — routines, prepositions, reading detail) and Pack 3 (*"Harbor of Whispering Maps"* — pronoun reference, inference, irregular past verbs), each with 18–20 leak-free items across all 4 mechanics, diagnostic distractors, delayed/transfer variants, and a 5-page coherent story chapter.
  - Add a clean Storybook Shelf selector so teachers/students without an API key immediately have a 3-chapter (~60+ item) curriculum library ready for a 2-week pilot.
- **P12 — Strategy Independence Analytics in Guardian/Educator Dashboard**:
  - Surface aggregate, privacy-safe **Strategy Independence** & **Twin-Repair Transfer** insights inside `AdultThreeQuestionsCard` (without broadening the 9-field `classroomReceipt` allowlist).
  - *Leverage*: Directly answers the M2 research hypothesis ("Do strategy tools fade into independent habits?").
- **P13 — Educator Pack Studio v2 (Quick Item Editor + Printable Worksheet)**:
  - Add live item/distractor editing with instant anti-leakage + `validateUnitPack` feedback in `EducatorPackStudio.tsx`, plus a clean `@media print` classroom worksheet/story-handout generator.
  - *Leverage*: Turns the studio from a viewer/selector into a real 3-minute zero-code teacher authoring tool.
- **P14 — Decompose `ParentDashboard.tsx` (2,581 lines) & `InputSection.tsx` (1,151 lines)**:
  - Extract pure domain sections/hooks while keeping every existing test, `data-testid`, and behavior 100% intact.
- **P15 — Decompose `src/db/db.ts` (2,358 lines) into Clean Repositories (`src/db/repositories/*`)**:
  - Keep schema & barrel exports in `src/db/db.ts` with zero breaking imports, improving long-term velocity and testability.

---

## Wave 3 — Real-Classroom Resilience, Invariant Stress Suite & Pilot Kit (`P16`–`P18`)

- **P16 — iOS/WebKit Audio & TTS Resilience Hardening (`tts.ts` + `ListenFirstQuestion.tsx`)**:
  - Async voice-loading readiness, speech stall watchdog, explicit playback states, and zero-penalty transcript fallback when device audio is unavailable (never penalizes `hintUsed` on hardware/browser TTS failure).
- **P17 — Comprehensive Pedagogical Invariant & Stress Test Suite (`pedagogyInvariants.test.ts` + 500-seed sim)**:
  - Automated cross-pack invariant matrix verifying all 3 starter packs, zero answer leakage, distractor feedback integrity, strategy-evidence honesty, twin-repair bounds, Silver seal fairness, and receipt sentinel privacy.
- **P18 — Final Wave 2+3 E2E, Teacher Pilot Handbook & Full 6-Command Release Gate**:
  - Add bilingual `docs/TEACHER_PILOT_HANDBOOK.md`, update `README.md` / `CHANGELOG.md` / `ROADMAP.md` / `TODO.md`, and pass the full 6-command gate (`lint`, `test`, `test:eval`, `test:sim`, `build`, `test:e2e`).
