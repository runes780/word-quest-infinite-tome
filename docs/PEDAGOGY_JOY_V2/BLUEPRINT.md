# Pedagogy & Joy V2 — Architect Blueprint & High-Leverage Resumable Execution Plan

> Branch: `feat/pedagogy-joy-v2` (stacked on `feat/edtech-joy-studio-cleanup`, PR #39)
> Orchestrator / Architect / Gatekeeper: Gemini 4 Neon
> Engineering Worker: GLM-5.4 (`pi` / `zai-coding-cn/glm-5.4`, `thinking: high`)
> Resumability Protocol: One atomic high-leverage task per GLM delegation -> Architect diff review & gate verification -> git commit + push -> ledger update in `PROGRESS.json`. If GLM hits its 5-hour quota mid-task, resume seamlessly from the first non-`done` task in `PROGRESS.json`.
> Status (2026-12-09): **Waves 1, 2 and 3 (`P01`–`P18`) are engineering-complete.** Three gates remain open and are human or external by nature: educator approval of the built-in items (`system-reviewed` -> `educator-approved`), a real iOS Safari hardware spot-check of Listen First, and an ethics-approved real-student pilot. The teacher-facing entry point is `docs/TEACHER_PILOT_HANDBOOK.md`.

## Non-Negotiable Pedagogy, Privacy & Evidence Invariants

1. **Evidence Honesty**: Using any strategy tool or hint MUST record `hintUsed: true` and keep evidence `supported` (except device audio failure fallback, which must not punish the learner). No tool, collectible, or repeat attempt may ever inflate `independent`, `delayed-independent`, or `transfer-independent` evidence.
2. **Zero Dark Patterns**: No HP/gold loss on errors in Expedition/Pack runs, no streak resets, no timers, no leaderboards, no random loot inflation.
3. **Privacy-Safe Boundaries**: All new fields (`distractorFeedback`, `strategyUsed`, story chapter metadata) stay local or static pack content; classroom receipts stay strictly on the 8-field allowlist (`format`, `version`, `dateBucket`, `packId`, `totalAttempts`, `hintUsedCount`, `objectives`, `causeTagCounts` — the format never changed; earlier notes that said "9" miscounted the per-objective counts as a separate field); no PII or secret keys.
4. **Backwards Compatibility**: Preserve existing E2E selectors (`Next Level`, existing test IDs/labels) and IndexedDB backup/migration compatibility.
5. **Honest Research Boundary**: All items remain synthetic; no claim of measured real-student gains.

---

## Wave 1 — Core Pedagogy & Joy V2 (`P01`–`P09`, Completed)

- **P01–P09** *(all done & gated: 115 suites / 1,051 tests, 12/12 Playwright E2E with full-page axe)*: Silver seal fairness + Anti-Gremlin Playbook, irregular past verbs, diagnostic distractor feedback, twin-item delayed repair, M2 linguistic strategy engine + StrategyPouch UI + honest telemetry, 5-page Restored Storybook Chapter reader, Kid Focus Mode + cohesive Storybook Pack HUD + full-page WCAG AA contrast, and Wave 1 E2E/docs sync.

---

## Wave 2 — Deep Generation Effect, 3-Chapter Curriculum & Maintainability (`P10`–`P15`, Completed)

- **P10 — Mechanic-as-Scaffold Ladder & Free-Production L0 Mode** *(done)*:
  - Sentence Builder deals `distractorTiles?: string[]` (a coached wrong option of a sibling Spot & Fix item, interleaved deterministically, unmarked in the DOM, hidden at `supportLevel >= 2`), forcing genuine syntactic discrimination.
  - Spot & Fix gained an L0 Free-Morphology Input mode (`allowFreeInput`): at `supportLevel === 0` the learner types the fix from memory; the optional "Show choices (counts as a clue)" button honestly triggers `hintUsed: true`.
  - *Leverage*: Upgrades Word Quest from closed-set recognition to true constructive generation (Bjork's Generation Effect).
- **P11 — Two Additional Curriculum Storybook Packs + Storybook Shelf** *(done)*:
  - Authored Pack 2 (*"Moonlit Botanical Observatory"* — routines, prepositions, reading detail) and Pack 3 (*"Harbor of Whispering Maps"* — pronoun reference, inference, irregular past verbs `found / took / gave`), 18 leak-free items each across all 4 mechanics, diagnostic distractors, delayed/transfer variants, and a 5-page coherent story chapter each.
  - With chapter 1 that is a three-chapter, 59-item, 15-illustrated-page library on a clean Storybook Shelf, ready for a 2-week pilot with no API key.
- **P12 — Strategy Independence Analytics in Guardian/Educator Dashboard** *(done)*:
  - Aggregate, privacy-safe **Strategy Independence** & **Twin-Repair Transfer** insights inside `AdultThreeQuestionsCard` Q2 (pure `strategyAnalytics.ts`; the 8-field `classroomReceipt` allowlist is untouched).
  - *Leverage*: Directly answers the M2 research hypothesis ("Do strategy tools fade into independent habits?").
- **P13 — Educator Pack Studio v2 (Quick Item Editor + Printable Worksheet)** *(done)*:
  - Live item/distractor editing with instant anti-leakage + `validateUnitPack`-aligned feedback in `StudioItemEditor.tsx`, plus a clean `@media print` classroom worksheet/story-handout generator (`PrintableWorksheetModal.tsx`, pure builders in `printableWorksheet.ts`) whose Teacher Answer Key is off by default.
  - *Leverage*: Turns the studio from a viewer/selector into a real 3-minute zero-code teacher authoring tool.
- **P14 — Decompose `ParentDashboard.tsx` & `InputSection.tsx`** *(done)*:
  - Extracted pure domain sections/hooks into `dashboard/` and `input/` (ParentDashboard 2,730 -> 1,147 lines; InputSection 1,260 -> 495 lines) while keeping every existing test, `data-testid`, and behavior 100% intact.
- **P15 — Decompose `src/db/db.ts` into Clean Repositories (`src/db/repositories/*`)** *(done)*:
  - Byte-identical split of the 2,610-line `db.ts`: the Dexie schema now lives in `src/db/schema.ts` with four focused repositories under `src/db/repositories/`; `src/db/db.ts` is a thin re-export barrel (51 lines, 113 -> 113 exports, acyclic import graph), so no import breaks.

---

## Wave 3 — Real-Classroom Resilience, Invariant Stress Suite & Pilot Kit (`P16`–`P18`, Completed)

- **P16 — iOS/WebKit Audio & TTS Resilience Hardening (`tts.ts` + `ListenFirstQuestion.tsx`)** *(done)*:
  - Live engine check on every call, offline-voice preference, paused-engine resume, active-utterance tracking, a 2.5 s stall watchdog, explicit playback states, and zero-penalty transcript fallback when device audio is unavailable (unsupported / error / stalled): never penalizes `hintUsed` on hardware/browser TTS failure. English targets are spoken in English on a zh UI.
- **P17 — Comprehensive Pedagogical Invariant & Stress Test Suite (`pedagogyInvariants.test.ts` + 500-seed sim)** *(done)*:
  - A 47-test cross-pack invariant matrix over all 59 items of the three starter packs: zero answer leakage, distractor feedback integrity, 472 strategy leak-guard cells, twin-repair bounds across 300 stressed sessions, Silver seal fairness, 15 story pages, worksheet key isolation, and 8-key receipt sentinels; mutation-tested against 56 hand-broken rules. The 500-seed simulation runs with each starter pack active.
- **P18 — Final Wave 2+3 E2E, Teacher Pilot Handbook & Full 6-Command Release Gate** *(done)*:
  - Bilingual `docs/TEACHER_PILOT_HANDBOOK.md` (EN + 中文), README / CHANGELOG / ROADMAP / TODO sync, the "9-field" -> "8-field" receipt reconciliation, a fifth browser flow (live editor + printable worksheet + zero-penalty audio fallback + Strategy Independence), and the full 6-command gate (`lint`, `test`, `test:eval`, `test:sim`, `build`, `test:e2e`) on the final tree: 122 suites / 1,316 tests, eval 5, sim 22, lint 0 / 0, build 0 warnings, Playwright 15/15.
