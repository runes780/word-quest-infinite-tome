# Pedagogy & Mastery V3 Blueprint (`feat/pedagogy-mastery-v3`)

> Stacked on `feat/pedagogy-joy-v2` (PR #40 / V2 baseline at `5499810`).
> Purpose: Close the **retention & mastery loop**, eliminate every remaining legacy anti-pattern (60-second panic timer, synthetic `"Option 1"` fallback traps, single-pack probe blind spots), complete **100% offline 7-objective Gold Seal earnability**, decompose the last two large orchestration files (`gameStore.ts`, `MissionReport.tsx`), and bring the public showcase page up to V3 parity.

## Strategic Rationale (Pedagogy + Systems Craft)

V2 (`P01`–`P18`) transformed the core battle loop, Strategy Pouch, illustrated 3-chapter Storybook Shelf, Educator Pack Studio, Printable Worksheets, and TTS resilience. Auditing the remaining codebase revealed **five structural bottlenecks** where learner experience or evidence integrity still falls back to pre-V2 behavior:

1. **Delayed Retention Probes (`day-1` / `day-7`) are invisible to learners & fragmented across packs**: `buildDueRetentionProbes()` computes due 24h/7d Memory Echoes, but `learningRunAdapter.ts` only inspects a single active pack, not all starter packs have full `day-1` + `day-7` + `transfer` coverage for all 7 canonical objectives, and learners have no calm 1-tap **"Memory Echo Ready · Earn a Gold Seal"** entry on their desk or review hub.
2. **`DailyChallenge.tsx` still enforces a 60-second countdown timer**: Time pressure encourages blind clicking, corrupts `learningEvents`, and contradicts calm zero-penalty storybook design; it also serves plain `getBalancedFallbackQuestions` instead of authentic reviewed items with objective/Gremlin contracts.
3. **`MistakeNotebook.tsx` & `SRSDashboard.tsx` are pre-V2 islands**: `MistakeNotebook` still pads missing distractors with junk `"Option 1" / "Option 2"` strings and lacks Misconception Gremlin grouping or strategy tips; `SRSDashboard` surfaces raw XP bars instead of Memory Echo + FSRS spaced-review unity.
4. **Restored Story Chapters lack Sentence Read-Along & Chapter 4 Irregular/Retention Completion**: `StoryChapterCard.tsx` (950 lines) embeds all inline SVG art and lacks sentence-by-sentence highlighted read-along (`0.75×` slow-story pace) for reading fluency; adding Chapter 4 (*Lantern Market of Irregular Verbs*) completes all 7 objectives' offline `day-1` + `day-7` + `transfer` Gold-Seal matrix with zero API key.
5. **Remaining Code Health & Public Parity**: `src/store/gameStore.ts` (1,338 lines) and `src/components/MissionReport.tsx` (871 lines) are the last two large modules; `src/app/project/sections.tsx` still describes pre-V2 features.

## 12-Task Execution Queue (`Q01`–`Q12`)

| ID | Wave | Title | Core Outcome |
|---|---|---|---|
| **Q01** | W1 · Retention Loop | Cross-Pack Memory Echo Resolver | Pure `retentionProbeResolver.ts` scanning active pack + all `STARTER_UNIT_PACKS` + `controlledContentPack` for exact reviewed `day-1`/`day-7` probes (strict `contextId !== originalContextId`, zero promotion) + `learningRunAdapter.ts` multi-pack probe support. |
| **Q02** | W1 · Retention Loop | Chapter 4 (*Lantern Market*) & Complete 7-Objective Offline Gold-Seal Matrix | Author Chapter 4 (`starter-lantern-market`, ~18–20 synthetic items covering remaining irregular past verbs + every missing `day-1`/`day-7`/`transfer` objective slot across all 7 canonical objectives) + 5-page illustrated story chapter so **all 7 Gold Seals are 100% earnable offline**. |
| **Q03** | W1 · Retention Loop | Learner Desk "Memory Echo Ready" Card & `SRSDashboard` V3 Overhaul | Calm 1-tap Memory Echo CTA on Learner Desk (`InputSection`) when 24h/7d probes are due; upgrade `SRSDashboard.tsx` into a unified **Memory Echo & Spaced Review Hub** (Gremlin badges, `>=44px` close, Escape/focus-trap, `useReducedMotion`, WCAG AA light+dark). |
| **Q04** | W2 · Legacy Elimination | Untimed "Daily Warm-Up & Memory Quest" (`DailyChallenge` V3) | Remove punitive 60s countdown timer; source authentic reviewed items & due probes with full objective/evidence/Gremlin metadata; preserve `daily_sessions` & `learningEvents` contracts; full a11y + updated `DailyChallenge.test.tsx`. |
| **Q05** | W2 · Legacy Elimination | Bilingual "Gremlin Casebook" (`MistakeNotebook` V3) | Group mistakes by Misconception Gremlin, surface bilingual strategy tips & trap cues, eliminate `"Option 1/Option 2"` junk fallbacks, add 1-tap zero-AI Counter-Attack Practice per Gremlin group + full a11y + `MistakeNotebook.test.tsx`. |
| **Q06** | W2 · Fluency & Craft | Interactive Story Read-Along (`0.75×` Slow Story + Sentence Highlight) & `StorySceneArt.tsx` Extraction | Extract all 20 inline SVG scenes from `StoryChapterCard.tsx` (950 lines) into `src/components/story/StorySceneArt.tsx`; add sentence-by-sentence highlighted Read-Along + `0.75×` Slow Story rate + optional zero-penalty "Read Aloud Check" self-practice. |
| **Q07** | W3 · Educator & Architecture | Educator Studio 7-Objective Coverage Matrix & Multi-Chapter Inspector | Upgrade `EducatorPackStudio` with an at-a-glance **7-Objective Readiness Matrix** (`practice` / `day-1` / `day-7` / `transfer` completeness per pack & across starter library) before teacher export or worksheet printing. |
| **Q08** | W3 · Educator & Architecture | Decompose `src/store/gameStore.ts` (1,338 → <650 lines) | Extract session launch, learning-run transitions, and post-answer persistence helpers into focused `src/store/modules/*` with zero behavior change and 100% export parity. |
| **Q09** | W3 · Educator & Architecture | Decompose `src/components/MissionReport.tsx` (871 → <400 lines) | Extract pure report metrics/helpers and modular report cards with unit tests and zero regression on existing selectors or closure flows. |
| **Q10** | W4 · Public Parity & Verification | Update Public Showcase (`src/app/project/sections.tsx` & `landingI18n.tsx`) | Reflect V2/V3 capabilities (4 mechanics, M2 Strategy Pouch, Lumi & 6 Gremlins, 4 illustrated zero-key Storybook Chapters, Educator Studio & Printable Worksheets, 8-key anonymous Class Heatmap, honest research boundary) with EN/ZH parity & WCAG AA contrast. |
| **Q11** | W4 · Public Parity & Verification | Expand V3 Invariant Constitution & 4-Pack × 500-Seed Simulation | Extend `pedagogyInvariants.test.ts` & `learningRunSimulation.test.ts` to enforce 100% 7-objective offline Gold-Seal earnability across all 4 chapters, untimed Daily Warm-Up evidence honesty, Gremlin Casebook option integrity, and 4-pack × 500-seed simulation. |
| **Q12** | W4 · Public Parity & Verification | V3 Playwright E2E Flows, Docs Sync & Full 6-Command Release Gate | Add Playwright E2E specs (Memory Echo → Gold Seal, Untimed Daily Warm-Up, Gremlin Casebook, Read-Along, `/project` showcase axe), sync `README.md` / `ROADMAP.md` / `TODO.md` / `docs/TEACHER_PILOT_HANDBOOK.md`, and pass full 6-command gate. |

## Engineering & Safety Guardrails

- **Privacy & Synthetic Data**: Zero real student names, PII, or API keys; keep `classroomReceipt` strictly on its 8-key allowlist.
- **Schema Discipline**: Avoid Dexie schema version bumps unless truly needed; keep `src/db/schema.ts` untouched when optional non-indexed fields or pure selectors suffice.
- **Honest Research Boundary**: Never claim measured real-student learning gains from automated tests or simulations.
- **Per-Task Gate**: Every task passes focused Jest + `npm run lint` + `npm run build` (and full 6-command release gate on `Q12`) before committing and pushing to `origin/feat/pedagogy-mastery-v3`.
