# Word Quest: Infinite Tome — Master Engineering Blueprint for GLM-5.4

> **Role split:** This document locks all architectural, educational, gamification, and privacy decisions. The coding agent (GLM-5.4) is responsible for **strict, high-quality implementation, thorough unit/E2E tests, and atomic git commits** without changing product direction or weakening invariants.

---

## 1. Product Transformation Goal

Elevate **Word Quest: Infinite Tome** from a strong but fragmented research prototype into a **joyful, classroom-usable, evidence-honest EdTech studio**:

1. **Kids genuinely love playing it (Ethical Duolingo-grade Joy + Game Feel):**
   - Replace dry, clinical UI and cluttered legacy RPG noise with a **warm, tactile storybook-repair adventure** (*"Restore the Infinite Tome"*).
   - Introduce a friendly non-guilt **Tome Sprite companion**, adorable **Misconception Gremlins** (turning real grammar/reading mistakes into fun bugs to fix), **Duolingo-style winding adventure path & bite-sized pacing**, **tactile micro-celebrations**, and a **Story Page & Word-Family Collectible Codex**—all respecting `reduced-motion` and zero punitive dark patterns.
2. **Tasks drive real language acquisition (Not copy-paste multiple choice):**
   - Eliminate answer-leaking prompts in `controlledContentPack.ts`.
   - Ship **4 authentic interactive language mechanics** aligned with `learningTaskContract.ts`:
     1. **Evidence Highlight** (`locate-evidence` — tap proof clues in the passage)
     2. **Spot & Fix the Bug** (`transform-form` / `evaluate-fit` — catch & fix Misconception Gremlins)
     3. **Sentence Builder** (`reconstruct` — tap word tiles to assemble target sentences)
     4. **Listen-First Retrieval** (`listen` — hear first, text is an explicit support scaffold)
3. **Real practical value for teachers & families (Zero-Cloud Educator Studio):**
   - Ship a versioned **`.wqpack.json` Reviewed Unit Pack** format + a **Golden Upper-Primary Unit Pack** (20 reviewed items across all 4 new mechanics).
   - Let teachers build/review/export `.wqpack.json` locally and let students import & play **with zero API key and zero account**.
   - Ship a **Privacy-Safe Classroom Receipt** (`word-quest-classroom-receipt`) so teachers can aggregate a class's weak objectives and top mistake causes locally with **zero cloud database and zero student PII**.

---

## 2. Hard Invariants ("Three Locks, Two Bans")

Every single task (`T01`–`T14`) MUST obey these rules without exception:

### The Three Locks
1. **Lock Evidence & Privacy Contracts:**
   - Never weaken `evidenceStrengthForAttempt`, `applyTaskContractToEvidenceStrength`, or `validateBackupPayload`.
   - `practice-only` tasks must NEVER update objective mastery, legacy skill mastery, or `wordsLearned`.
   - Classroom receipts and exported reports must NEVER contain student names, school IDs, raw study material, question text, options, answers, mistake text, or API keys.
   - AI prompts must NEVER include `learningRun*`, `selfConfidence`, `contentReviews`, `classroomReceipt`, or IndexedDB tables.
   - Do NOT modify `src/db/db.ts` Dexie schema version (`v16`) or `src/db/backup.ts` unless a task explicitly lists them in `ALLOWED_FILES` (none of `T01`–`T14` require a DB schema bump—all new metadata fits cleanly as optional fields or dedicated localStorage/file formats).
2. **Lock File Scope:**
   - Only modify or create files explicitly listed in the current task's `ALLOWED_FILES`.
   - Never refactor unrelated files outside the current task scope.
3. **Lock Quality Gates & Honesty:**
   - Never weaken or delete existing test assertions to make tests pass.
   - Never use `git commit --no-verify`, `@ts-ignore`, or broad `eslint-disable`.
   - Every UI interaction MUST support:
     - `>= 44px` touch targets (WCAG 2.2)
     - Full keyboard operability (no drag-only requirements)
     - `prefers-reduced-motion` safety (no required motion to read state)
     - `375px` / `390px` mobile width with **zero horizontal overflow**
     - Bilingual `en` + `zh` copy via `src/lib/translations.ts` or clean bilingual helpers.

### The Two Bans
1. **No Dark Patterns:** Never add health/heart loss in Evidence Expedition, punitive streak reset guilt, random loot boxes, paid/grindable accuracy boosts, speed-pressure bonuses, or leaderboards.
2. **No Infinite Loops / Context Burn:** Maximum **3 fix attempts** per micro-task. If gates still fail after attempt 3:
   - Run `git reset --hard HEAD` and `git clean -fd` (do NOT delete `docs/GLM_EXECUTION_PACK/`).
   - Record exact failure output in `docs/GLM_EXECUTION_PACK/PROGRESS.json` with `"status": "blocked"`.
   - Stop cleanly so the next session or human maintainer can inspect without wasting quota.

---

## 3. Git & Branch Protocol

- Work on a dedicated feature branch: `feat/edtech-joy-studio` (branched from `main`).
- Each completed micro-task MUST produce **exactly 1 clean atomic commit** with message format:
  - `feat(T01): ...` / `fix(T01): ...`
- After committing, immediately update `docs/GLM_EXECUTION_PACK/PROGRESS.json` (include the commit SHA) in the same commit or an immediate amend, and push to `origin feat/edtech-joy-studio` (per `AGENTS.md`: never leave work only on one machine).
- Do NOT merge into `main` automatically; open/update a Draft PR when ready or leave clean commits on `feat/edtech-joy-studio` for human review.

---

## 4. Mandatory Verification Gate Per Task

Before committing ANY task `T01`–`T13`:
```bash
npm run lint
npm test -- --runInBand
npm run build
```

For `T01`, `T07`, `T14` (or any task touching content/run engine/E2E), ALSO run:
```bash
npm run test:eval
npm run test:sim
```

For `T14` (Final E2E & Release Gate), run the complete 6-command gate:
```bash
npm run lint
npm test -- --runInBand
npm run test:eval
npm run test:sim
npm run build
npm run test:e2e
```
