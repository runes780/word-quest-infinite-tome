# Word Quest: Infinite Tome — Grand Strategic Roadmap (V3 → V5)

> Date: 2026-12-16
> Baseline: Pedagogy & Joy V2 (`feat/pedagogy-joy-v2` @ `5499810`, 122 suites / 1,316 tests / 15 E2E / 0 lint warnings)
> North Star: Turn **Word Quest: Infinite Tome** into a **reference-grade, local-first, zero-cloud-lock-in AI+Education learning & authoring studio** where learners earn verifiable long-term mastery calmly, teachers author/verify/share curriculum packs in minutes without servers or student PII, and researchers can inspect every pedagogical invariant.

---

## Stage A · V3 — Mastery Loop Closure & Zero-Legacy Integrity (`feat/pedagogy-mastery-v3`, `Q01`–`Q12`)

*Theme: Close the 24h/7d retention → Gold Seal loop offline, eliminate every pre-V2 anti-pattern, and decompose the last large files.*

- **Wave 1 · Retention Loop (`Q01`–`Q03`)**
  - `Q01`: Cross-pack Memory Echo (`day-1`/`day-7`) resolver (`retentionProbeResolver.ts`) + multi-pack measurement support in `learningRunAdapter.ts`.
  - `Q02`: **Chapter 4 (*Lantern Market of Irregular Verbs*)** + complete **7-objective offline Gold-Seal matrix** (all 7 canonical objectives have reviewed `practice` + `day-1` + `day-7` + `transfer` offline, zero API key).
  - `Q03`: Learner Desk 1-tap **"Memory Echo Ready · Earn a Gold Seal"** launch card + **`SRSDashboard` V3** unified Memory Echo & Spaced Review Hub.
- **Wave 2 · Legacy Elimination & Fluency (`Q04`–`Q06`)**
  - `Q04`: Replace 60s countdown `DailyChallenge.tsx` with untimed **Daily Warm-Up & Memory Quest** (authentic reviewed items, Gremlins, honest evidence, zero timer penalty).
  - `Q05`: Upgrade `MistakeNotebook.tsx` into bilingual **Gremlin Casebook** (grouped by Misconception Gremlin, strategy tips, zero `"Option 1"` fallback traps, 1-tap zero-AI Counter-Attack Practice).
  - `Q06`: Extract `StorySceneArt.tsx` (20 SVG scenes) + **Interactive Story Read-Along** (sentence-by-sentence highlight, `0.75×` Slow Story TTS, zero-penalty Read-Aloud check).
- **Wave 3 · Educator Readiness & Architecture (`Q07`–`Q09`)**
  - `Q07`: `EducatorPackStudio` **7-Objective Measurement Readiness Matrix** & multi-chapter inspector.
  - `Q08`: Decompose `src/store/gameStore.ts` (1,338 → <650 lines) into focused `src/store/modules/*`.
  - `Q09`: Decompose `src/components/MissionReport.tsx` (871 → <400 lines) into pure metrics + modular cards.
- **Wave 4 · Public Parity & Verification (`Q10`–`Q12`)**
  - `Q10`: Public `/project` showcase overhaul to V3 parity (EN/ZH + WCAG AA).
  - `Q11`: Expand `pedagogyInvariants.test.ts` + 4-pack × 500-seed simulation enforcing 100% 7-objective offline Gold-Seal earnability.
  - `Q12`: V3 Playwright E2E flows + docs sync + full 6-command release gate.

Detail blueprint & live ledger: [`docs/PEDAGOGY_V3/BLUEPRINT.md`](./PEDAGOGY_V3/BLUEPRINT.md), [`docs/PEDAGOGY_V3/PROGRESS.json`](./PEDAGOGY_V3/PROGRESS.json).

---

## Stage B · V4 — Zero-Cloud Classroom Ecosystem & Multi-Grade Studio (`feat/classroom-ecosystem-v4`, `R01`–`R10`)

*Theme: Bridge the gap from single-device learning app to real classroom & multi-child home adoption with zero cloud accounts.*

- **`R01` — True Offline-First PWA & Classroom Resilience**: Web App Manifest, safe offline asset caching, and calm local-only connectivity badge so school tablets/Chromebooks work with Wi-Fi disabled.
- **`R02` — Zero-Server QR / Compressed Local Pack Sharing**: Compress reviewed `.wqpack.json` bundles into scannable QR / shareable local payload links (strictly validated on import, zero external relay server) + QR stamp on printable worksheets.
- **`R03` — Educator Sign-Off & Pack Review Queue (`system-reviewed` → `educator-approved`)**: Step-by-step teacher review workflow inside `EducatorPackStudio` showing leak-check, distractor coaching, and Gremlin tags per item, letting educators approve items & stamp packs as `educator-approved` (closing the human verification workflow gap).
- **`R04` — Anonymous Multi-Seat Local Profiles (Shared Tablet Mode)**: Privacy-first local seats (`Seat 1 / Owl`, `Seat 2 / Fox` — zero real names required, anti-PII reminder) with clean Dexie isolation & 1-tap classroom reset for shared tablets and siblings.
- **`R05` — Curriculum Ladder Expansion (Chapters 5 & 6 · Bridge Track)**: Author Chapter 5 (*Cloudbridge Weather Station*) and Chapter 6 (*Archive of Forgotten Letters*) with grade/track filtering on `StorybookShelf` (6 chapters, ~115 reviewed zero-key items, 30 illustrated story pages).
- **`R06` — Deterministic Passage-to-Pack Draft Assistant (Zero-Key + Optional BYOK)**: Teachers paste a short original/public-domain passage and generate candidate Evidence / Spot-Fix / Sentence-Builder / Listen-First items locally (zero API key rule engine, or optional BYOK AI), routed strictly through `StudioItemEditor` validation gates.
- **`R07` — Longitudinal 4-Week Mastery Digest & Printable Family Learning Note**: Pure 4-week trajectory engine (strategy-independence fade, `day-1 → day-7` retention stability, Gremlin mastery timeline) + calm printable 1-page Family Learning Note (evidence-bounded, never high-stakes grades).
- **`R08` — Universal Accessibility & Reading Comfort Studio**: High-legibility dyslexia-friendly typography/spacing preset, full keyboard navigation across all 4 authentic mechanics, and cross-browser accessibility hardening.
- **`R09` — IRB-Ready Anonymous Research Export & Cohort Calibration CLI**: Strictly allowlisted anonymous JSONL/CSV cohort export (zero PII) + deterministic `simulate:cohort` calibration report clearly labeled synthetic.
- **`R10` — V4 Full E2E, Privacy/Security Audit & 6-Command Release Gate**.

---

## Stage C · V5 — Open Pedagogy Standards & Instant Evaluator Sandbox (`feat/open-pedagogy-v5`, `S01`–`S06`)

*Theme: Make the project an open community standard that educators, OSS contributors, and reviewers can evaluate in 60 seconds.*

- **`S01` — `.wqpack.json` Open JSON Schema & Standalone Validator CLI (`npm run validate:pack`)**: Published schema + CLI validator so external teachers and PR contributors can validate packs in CI.
- **`S02` — Interop Bridges (CSV / QTI-lite / Anki Safe Import & Export)**: Safe conversion routed strictly through `validateUnitPack` & `evaluateGeneratedQuestion` (rejecting leaks and unreviewed promotion).
- **`S03` — Interactive Evaluator Sandbox (`/demo`)**: One-click synthetic personas (*Day 1 New Learner*, *Day 8 Ready for Gold Seal*, *Classroom 12-Receipt Heatmap*) running 100% locally in-memory so evaluators experience the entire 2-week learning loop in 2 minutes without touching real user data.
- **`S04` — Visual & Performance Budget CI Guards**: Automated bundle-size check, zero-unapproved-external-request guard, and multi-viewport visual/axe checks.
- **`S05` — Multi-Language UI Architecture Audit & Educator Documentation Portal**.
- **`S06` — V5 Release Candidate Verification & Maintainer Handoff**.

---

## Long-Running Quota-Aware Execution Protocol

1. **Orchestrator / Implementer Split**: Architecture, specs, diff review, release gates, and git hygiene run in the orchestrator; implementation tasks run atomically on `pi / zai-coding-cn/glm-5.4` (`thinking: high`).
2. **Checkpoint Every Task**: Every task is reviewed, tested (`jest` + `lint` + `build`), committed, logged in `PROGRESS.json`, and pushed to remote immediately.
3. **5-Hour Rate-Limit Auto-Resume (`429 code 1308`)**: On any rate-limit hit, inspect and preserve valid working-tree files, update `PROGRESS.json`, parse the exact reset timestamp, and schedule a durable one-shot wakeup (`schedule_task`, `bindToCurrentThread: true`, reset time + 2 min) to continue autonomously across windows until quota exhaustion or roadmap completion.
