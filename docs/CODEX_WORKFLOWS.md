# Codex Workflows for OSS Maintenance

This document defines how Codex should help maintain Word Quest: Infinite Tome. The goal is to reduce real maintainer load while preserving educational quality, privacy, and testability.

## Good Codex Tasks

Codex is well-suited for:

- issue triage and reproduction planning
- focused regression-test generation
- pull-request review for privacy, AI safety, and learning-data consistency
- release-note and changelog drafting from merged changes
- documentation updates when setup, AI provider behavior, or privacy assumptions change
- prompt contract audits and generated-content rubric design
- refactoring large modules into smaller learning, combat, economy, reporting, or persistence units

Codex should not be used to process real student private data or generate public examples from private classroom material.

## Standard Review Prompt

Use this when asking Codex to review a PR:

```text
Review this PR for Word Quest: Infinite Tome. Prioritize bugs, privacy risks, learning-data inconsistencies, unsafe AI prompt/data-flow changes, missing tests, and behavior regressions. Check battle/SRS/daily/report consistency, IndexedDB/localStorage schema changes, generated-content sanitization, and dashboard evidence assumptions. Do not focus on cosmetic preferences unless they hide a functional or accessibility problem.
```

## Standard Issue Triage Prompt

Use this when asking Codex to triage an issue:

```text
Triage this Word Quest issue. Identify the affected learning flow, privacy risk, likely files, reproduction steps using only synthetic data, expected tests, and whether this should be a bug, content issue, privacy issue, documentation issue, or feature request.
```

## Standard Release Prompt

Use this when preparing release notes:

```text
Draft release notes for Word Quest from the recent commits. Group changes by learning loop, SRS/FSRS, mastery, guardian dashboard, AI safety, persistence/recovery, tests, docs, and known limitations. Do not claim production deployment, user metrics, school rollout, or measured learning impact unless the repo contains explicit evidence.
```

## Standard Test Expansion Prompt

Use this when strengthening tests:

```text
Add focused tests for the changed Word Quest behavior. Prefer tests close to the domain logic. Cover learningEvents consistency, FSRS/mastery transitions, prompt contracts, mission sanitization, dashboard calculations, report export assumptions, and fallback behavior. Use synthetic fixtures only.
```

## Security and Privacy Review Areas

Codex Security or security-focused Codex reviews should inspect:

- API key storage, logging, and accidental exposure paths
- prompt injection through study text or generated content
- IndexedDB/localStorage persistence and schema migration behavior
- report export and screenshot privacy risks
- generated educational content suitability and human-review requirements
- dependency vulnerabilities with practical impact
- learning-event or dashboard tampering risks in local-only flows
- `.wqpack.json` unit packs: recursive PII/secret-key denylist, measurement-integrity rejection of unreviewed delayed/transfer items, per-item quarantine, the task contract that locks each reviewed objective, and the diagnostic `distractorFeedback` contract (allowlisted, correct-answer and non-option entries dropped, 240-character tip cap; `src/lib/data/unitPack.ts`, `src/lib/data/distractorFeedback.ts`; sentinel tests in `unitPack.test.ts` and `distractorFeedback.test.ts`)
- classroom receipts: strict eight-field allowlist of top-level keys (`format`, `version`, `dateBucket`, `packId`, `totalAttempts`, `hintUsedCount`, `objectives`, `causeTagCounts`), canonical cause-tag allowlist, hidden percentages below three attempts, confirmation-gated learner export (`src/lib/data/classroomReceipt.ts`; sentinel regression test)
- AI prompt input must stay unchanged by packs, receipts, Story Codex derivations, or Gremlin/companion copy — any new prompt field needs a privacy review and tests

## Maintainer Automation Backlog

These are appropriate API-credit-supported maintenance tasks:

1. Generate issue reproduction plans and test outlines for new bug reports.
2. Produce first-pass PR review notes before maintainer review.
3. Draft changelog entries from merged commits.
4. Generate synthetic fixture sets for prompt and dashboard tests.
5. Build generated-content evaluation rubrics for vocabulary, grammar, and reading tasks.
6. Audit data-flow changes against `docs/PRIVACY_AND_AI_SAFETY.md`.
7. Suggest small refactors when files become too large for reliable review.

## Verification Gate

Before Codex marks work ready, it must report the exact verification commands run. The expected full check sequence is:

```bash
npm run lint

npm test
npm run test:eval
npm run build
npm run test:e2e
```

For Evidence Expedition changes, also run `npm run test:sim`; it executes the seeded run-balance and impossible-state gate. For changes to receipts, the Class Heatmap, the starter library, or the research cohort export, also run `npm run simulate:cohort` (add `-- --json` for machine-readable output): it simulates all six chapters and exits non-zero if a pedagogical invariant fails, and its report is a SYNTHETIC SIMULATION that must never be cited as a learning-outcome claim. For any change to the interactive mechanics (Evidence Highlight, Spot & Fix, Sentence Builder, Listen First), unit packs, receipts, or educator panels, keep `tests/browser/edtech-joy-studio.spec.ts` green: it covers the 375px/390px zero-key import flow, all four mechanics with zero AI requests, a wrong answer repaired through the same mechanic, Story Codex → Adult Three Questions → receipt export/import, Kid Focus Mode, the Anti-Gremlin counter-attack, and a FULL-PAGE axe scan (serious/critical WCAG 2.1/2.2) of every screen those flows visit. The gate waits about 1.2 s before each scan so framer-motion opacity entrances have finished; a half-faded panel is reported as a contrast failure that no learner sees. Add any new home/battle/dashboard surface to that gate rather than re-scoping it. Time-dependent tests must inject their clock (`buildLocalClassroomReceipt({ now })`) because CI runs in UTC. The repository uses Node 24 LTS from `.nvmrc`. GitHub-authored actions are pinned to immutable full commit SHAs, the workflow token has `contents: read` only, duplicate branch/PR runs are cancelled, and the quality job has a bounded timeout. Dependabot checks pinned GitHub Actions weekly.
