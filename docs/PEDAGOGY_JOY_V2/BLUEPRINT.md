# Pedagogy & Joy V2 — Architect Blueprint & Resumable Execution Plan

> Branch: `feat/pedagogy-joy-v2` (stacked on `feat/edtech-joy-studio-cleanup`, PR #39)
> Orchestrator / Architect / Gatekeeper: Gemini 4 Neon
> Engineering Worker: GLM-5.4 (`pi` / `zai-coding-cn/glm-5.4`)
> Resumability Protocol: One atomic task per GLM delegation -> Architect review & gate verification -> git commit + push -> ledger update in `PROGRESS.json`. If GLM hits its 5-hour quota mid-task, resume from the first non-`done` task in `PROGRESS.json`.

## Non-Negotiable Pedagogy, Privacy & Evidence Invariants

1. **Evidence Honesty**: Using any strategy tool or hint MUST record `hintUsed: true` and keep evidence `supported`. No tool, collectible, or repeat attempt may ever inflate `independent`, `delayed-independent`, or `transfer-independent` evidence.
2. **Zero Dark Patterns**: No HP/gold loss on errors in Expedition/Pack runs, no streak resets, no timers, no leaderboards, no random loot inflation.
3. **Privacy-Safe Boundaries**: All new fields (`distractorFeedback`, `strategyUsed`, story chapter metadata) stay local or static pack content; classroom receipts stay strictly on the 9-field allowlist; no PII or secret keys.
4. **Backwards Compatibility**: Do not break existing E2E selectors (`Next Level`, existing test IDs/labels) or IndexedDB backup/migration compatibility.
5. **Honest Research Boundary**: All items remain synthetic; no claim of measured real-student gains.

## Task Queue (P01–P09)

- **P01**: Fix Story Codex Silver Seal fairness (`independentCorrect >= 2` on distinct items OR `independentCorrect >= 1 && repairCompleted`) + interactive bilingual Anti-Gremlin Playbook cards in `StoryCodexModal`.
- **P02**: Irregular past verb support & anti-overgeneralization copy in `gremlins.ts` (`Clock-Thief` covers regular `-ed` + irregular verb shifts like `go -> went`, `see -> saw`) + 3 leak-free irregular past items in `goldenUnitPack.ts`.
- **P03**: Diagnostic distractor feedback contract (`distractorFeedback` validated/sanitized in `unitPack.ts` & `missionSanitizer.ts`, authored on key traps in `goldenUnitPack.ts`, rendered in Lumi's amber repair drawer in `BattleQuestionPanel.tsx`).
- **P04**: Twin-item delayed-in-session repair (`twinRepair.ts` + `gameStore.ts`): after immediate repair, schedule an unused isomorphic sibling from the same `equivalenceGroup` (distinct `contextId`) 2 steps later, capped at max 2 per session.
- **P05**: M2 In-question Linguistic Strategy Tools pure engine (`src/lib/data/linguisticStrategies.ts`): `time-lens`, `subject-link`, `eliminate-trap`, `echo-read` with deterministic availability, effects, bilingual labels, and honest `supported` evidence contract.
- **P06**: M2 Strategy Pouch UI (`src/components/battle/StrategyPouch.tsx`) wired into `BattleQuestionPanel`, `useBattleAnswerFlow`, and `gameStore` (local-only `strategyUsed` + `hintUsed: true` on use; independent strategy praise from Lumi when unused).
- **P07**: Restored Storybook Chapter Reader (`src/lib/data/storyChapter.ts` + `src/components/StoryChapterCard.tsx`) mounted in `MissionReport` / `LearningRunMap` summary so learners read & listen to the rescued "Lost Clockwork Library" story pages.
- **P08**: Dual-mode calm Learner Focus vs. Educator/AI Studio presentation polish (`InputSection.tsx`), cohesive Tome-restoration HUD in Expedition/Pack mode (`BattleInterface.tsx`), and fixing legacy WCAG contrast debt (`ParentDashboard` / home plan chips).
- **P09**: Browser E2E tests (`tests/browser/pedagogy-joy-v2.spec.ts`), docs sync (`CHANGELOG.md`, `ROADMAP.md`, `TODO.md`), and full 6-command release gate.
