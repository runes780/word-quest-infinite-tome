# Word Quest Current-State Audit

Status: evidence-backed repository audit, 2026-07-27  
Audited branch: `agent/evidence-calibrated-pilot-readiness` at `04f0de0`, then isolated on `codex/epic-learning-run-vertical-slice`  
Open stacked work: draft PR #25 (`main` -> scaffold fading) and draft PR #27 (#25 -> evidence-calibrated pilot readiness)

## Executive judgment

Word Quest is not a shallow prototype. It already has an unusually careful local learning-data loop, safe AI fallbacks, reviewed content, FSRS scheduling, objective-level evidence contracts, adaptive scaffolding, and substantial automated coverage.

Its main weakness is product coherence. The learner sees a mostly linear question queue wrapped in battle effects, while daily challenge, SRS, quest tasks, mastery, rewards, blessings, relics, fragments, achievements, and dashboards operate as adjacent systems. The strongest part of the repository—the distinction between supported, independent, delayed, and transfer evidence—is not yet the main game mechanic.

The next milestone should not add another currency or dashboard panel. It should prove that route choice, support choice, mistakes, review timing, and evidence interpretation can form one short replayable run.

## Verification baseline

The following baseline was run before feature edits:

| Command | Result |
| --- | --- |
| `npm.cmd run lint` | Passed |
| `npm.cmd test -- --runInBand` | 75 suites, 360 tests passed |
| `npm.cmd run test:eval` | 1 suite, 5 tests passed |
| `npm.cmd run build` | Passed after allowing the configured Google Font request |
| `npm.cmd run test:e2e` | 2 Chromium flows passed after allowing browser launch |

The first sandboxed build failed only because `src/app/layout.tsx` fetches Playfair Display from Google at build time. The first sandboxed E2E run failed with `spawn EPERM`; the same tests passed outside the sandbox.

## Capability map: claims traced to code

| Capability | Actual status | Evidence |
| --- | --- | --- |
| Offline/local entry | Implemented | `InputSection.tsx` can start a bundled sample without an API key; `offline-onboarding.spec.ts` verifies a 375x812 cold start. |
| AI question generation | Implemented, optional | `questionPipeline.ts` performs plan -> generate -> critique -> bounded repair, then deterministic quality checks and fallback. |
| Content safety | Strong automated baseline, not human validity | `missionSanitizer.ts`, `questionQuality.ts`, `generatedContentEval.test.ts`, and local content review reject malformed or unsuitable structures. |
| Learning events | Implemented | Battle, SRS, and daily sources write to `learningEvents`; answer metadata is assembled in `answerLearningEvidence.ts`. |
| FSRS | Implemented for scheduling | `db.ts` stores and schedules cards with `ts-fsrs`; due-card priority is used by the daily plan. |
| Evidence-calibrated objective mastery | Implemented on the current stacked branch | `learningEvidenceContract.ts` separates supported, independent, delayed-independent, transfer-independent, and no-credit evidence. |
| Adaptive scaffold fading | Implemented | `adaptiveScaffolding.ts` requires repeated no-hint success before fading and routes errors to repair. |
| Delayed probes and transfer | Implemented conservatively | `retentionProbes.ts` and `controlledContentPack.ts` use reviewed equivalent items and distinct contexts. |
| Daily evidence-based plan | Implemented but linear | `dailyPracticePlan.ts` chooses review, practice, and transfer steps from due cards, mistakes, mastery, and tasks. |
| Run execution | Partially implemented | `practicePlanRunner.ts` executes steps in a fixed sequence; it has no route graph or run-level strategic state. |
| Battle | Implemented | `BattleInterface.tsx` and `gameStore.ts` provide questions, feedback, immediate repair, HP, damage, rewards, inventory, and reports. |
| Guardian evidence | Implemented but oversized | `ParentDashboard.tsx` aggregates evidence, actions, content review, reliability, and reports in one 2,500+ line component. |
| Backup and migration | Implemented | Dexie schema v15 and `backup.ts` cover all IndexedDB tables; migration and corrupt/future-backup tests exist. |
| Session recovery | Partial | Question position and combat state are saved, but `userAnswers` and practice/run context are not restored, so a resumed report can omit prior answers. |
| Accessibility | Meaningful baseline | Reduced motion, labeled controls, status messages, and 44px targets appear in core UI and tests; coverage is not comprehensive. |
| Real learning effectiveness | Not established | All evidence is repository behavior, synthetic fixtures, simulations, or adult-facing design rationale. No approved learner study exists. |

## Genuine strengths to preserve

1. **Evidence boundaries.** `evidenceStrengthForAttempt` prevents hints, high support, unreviewed transfer, and unknown objectives from silently becoming strong mastery evidence.
2. **Safe local fallback.** A learner can begin without AI, and provider failure degrades to reviewed local content.
3. **Traceable learning loop.** Answer construction aligns learning events, FSRS cards, objective mastery, mistakes, and session summaries.
4. **Conservative migration.** Schema v15 downgrades legacy unsupported `mastered` records and keeps old backups readable.
5. **Reviewed delayed/transfer content.** Fresh-context evidence is not manufactured by relabeling an ordinary question.
6. **Focused pure helpers.** Scaffolding, reward classification, question planning, content review, and retention probes are independently testable.
7. **Honest research boundary.** Documentation repeatedly states that automated tests do not prove learner impact.

## Architectural liabilities

### Two competing mastery systems

`objectiveMastery` is evidence calibrated, while legacy `skillMastery` updates on every right or wrong answer. Battle prioritization and mastery celebrations still consume the legacy model. A learner can therefore receive a “mastery” celebration and currency from a signal that the objective model correctly treats as supported or insufficient.

Recommendation: make objective evidence the only learner-facing mastery authority. Retain `skillMastery` temporarily as a compatibility aggregate, rename it in UI to performance trend, then remove its reward path.

### Oversized orchestration modules

- `src/db/db.ts`: over 2,200 lines and combines schema, tasks, metrics, mastery, profiles, and FSRS.
- `src/components/ParentDashboard.tsx`: over 2,500 lines.
- `src/store/gameStore.ts`: over 1,000 lines despite partial slicing.
- `src/components/InputSection.tsx`: over 800 lines and combines attachments, AI generation, onboarding, plans, modals, and launch orchestration.

Recommendation: extract only when a product boundary is proven. The first useful boundary is a pure learning-run engine, not a general framework rewrite.

### State recovery is incomplete

`sessionRecovery.ts` saves combat position but not prior answers, active practice-plan state, or a run graph. Resume can preserve the screen while losing the session evidence needed for an accurate end summary.

Recommendation: persist the new run state separately as a small versioned, identity-free local snapshot; later repair the legacy battle snapshot in a focused compatibility change.

### Build is not fully offline

`layout.tsx` uses `next/font/google` while Fontsource packages are already bundled in `globals.css`.

Recommendation: use the bundled Newsreader font and remove the build-time network dependency.

## Gameplay and UX liabilities

### Linear queue with decorative combat

Most learner decisions are answer selection, optional hint, or opening a modal. Route, encounter order, and recovery are largely determined by the system. Damage and monster HP rarely alter the learning strategy.

### Reward-system sprawl

The repository contains XP, gold, levels, score, streak, health, potions, relics, root fragments, knowledge cards, blessings, achievements, daily flame state, weekly tasks, and mastery bonuses. Several reward paths overlap or reward session behavior rather than a distinct learning decision.

The blessing pool includes speed bonuses, doubled damage on mistakes, gold loss on streak break, and automatic hint reveal. These conflict with the product’s evidence model and child-safe motivation goals.

Recommendation: do not extend blessings/relics. Prototype small route-shaping learning strategies that change support or recovery, never correctness or mastery.

### Mistakes are both useful evidence and punishment

The adaptive system correctly inserts repair after an error, but the battle layer also removes health and may remove gold. This sends two contradictory messages.

Recommendation: in the selected learning-run mode, errors should open a recovery route and never end the run or remove accumulated resources.

### Competing session modes

Daily challenge, SRS review, custom AI mission, local quest, today’s plan, revenge queue, and guardian-launched actions are separate entry points. They share events but do not feel like one run.

Recommendation: the map becomes the orchestration surface. SRS and mistakes become visible encounter reasons rather than separate product worlds.

### Content depth does not match plan estimates

The controlled pack has one immediate-practice item per objective plus reserved day-1/day-7 variants. A plan may request three questions but receive one controlled practice item. This makes time and coverage estimates optimistic.

Recommendation: the vertical slice must report actual node/question counts. Expand reviewed practice variants only after the loop proves useful.

## Learning-science risks

1. Legacy skill mastery and achievements may overstate learning despite the calibrated objective model.
2. Same-session FSRS review must not be labeled delayed retention.
3. A differently worded item is not automatically transfer; current reviewed content rules must remain authoritative.
4. Speed, streak, damage, and currency can bias behavior toward guessing or avoiding help.
5. Confidence is useful for feedback but must remain optional, private, and non-scored.
6. Synthetic tests validate contracts, not age appropriateness across cultures or actual learning gains.

## Evidence and test limitations

- At the audit baseline, browser coverage had two happy-path flows and no full map/run, recovery, reduced-motion, or offline-build test.
- No representative learner data, pilot outcomes, or validated item calibration exists.
- Deterministic content tests do not test motivation, confusion, or cognitive load.
- Dashboard acceptance metrics measure use of the dashboard, not better teaching decisions.
- Generated-content evaluation covers structure and safety baselines, not automatic trustworthiness.

## Preserve, rewrite, remove

| Action | Systems |
| --- | --- |
| Preserve | Objective registry, evidence contract, reviewed content, FSRS scheduler, scaffold fading, local events, safe AI fallback, backup/migration discipline, reduced-motion support. |
| Wrap behind the run engine | Daily practice plan, controlled content loader, battle renderer, mission report, mistake repair, SRS due-card selection. |
| Rewrite incrementally | Session orchestration, recovery snapshot, learner-facing progress language, guardian information architecture. |
| Deprecate | Legacy skill “mastery” celebrations, punitive streak framing, random blessings, generic relic/currency multipliers. |
| Do not build yet | Cloud accounts/sync, predictive risk scores, large card pools, social comparison, real-child telemetry, AI-autonomous content publishing. |

## Smallest coherent proof

Build one deterministic, local-first “Evidence Expedition”:

- three route stages with visible encounter purpose and evidence boundary;
- practice/review/repair/challenge/transfer/checkpoint node definitions;
- one mid-run route strategy that materially changes later choices;
- a repair option after an error;
- transfer only when the existing reviewed/evidence gate allows it;
- no health or gold loss inside this mode;
- an end summary that separates supported, independent, delayed, repair, and transfer observations;
- seeded simulations plus mobile browser coverage.

This slice is valuable even if the roguelite hypothesis is later rejected, because it establishes a pure run boundary and makes evidence sequencing testable.

## Post-audit M1 delta

The vertical slice now provides working evidence for the proposed boundary:

- a pure, seeded, three-stage route state machine with structural invariant validation;
- two visible choices at every route stage and one strategy choice that changes later nodes;
- error-triggered immediate repair plus a visible next-stage repair option;
- transfer nodes only when the input plan already contains an eligible transfer step;
- a versioned 24-hour local snapshot rebuilt from an explicit field allowlist;
- run IDs on local answer, hint, and session-complete events, excluded from provider prompts;
- an encounter-specific report and final summary that separate supported, independent, delayed, repair, and transfer observations;
- no run-mode health, XP, gold, streak, achievement, mastery-celebration, or completion payout;
- 24-hour same-question objective-mastery deduplication while duplicate events remain auditable;
- mobile browser coverage for reload recovery, reduced motion, 44px targets, portrait, landscape, 125% text, error recovery, all three stages, and horizontal overflow;
- an offline production build using bundled font assets.

Final technical verification:

| Command | Result |
| --- | --- |
| `npm.cmd run lint` | Passed |
| `npm.cmd test` | 81 suites, 391 tests passed |
| `npm.cmd run test:eval` | 5 tests passed |
| `npm.cmd run test:sim` | 3 tests passed, including 500 seeded runs |
| `npm.cmd run build` | Passed without a font/network dependency |
| `npm.cmd run test:e2e` | 3 Chromium flows passed |

## Remaining liabilities after M1

1. Strategy choices demonstrably change state, but no human evidence yet shows that learners understand or value the trade-offs.
2. The run still wraps the legacy battle question renderer; legacy score/damage calculations continue internally even though their reward and punishment surfaces are suppressed in run mode.
3. Refresh recovery restores route selection but restarts the selected encounter; it does not restore partially completed answers.
4. Abandonment clears the ephemeral route snapshot and is not retained as historical run telemetry.
5. The controlled content pack is too small to establish replayability or broad age/cultural suitability.
6. Legacy `skillMastery` continues as a compatibility aggregate. Its celebration/reward output is blocked in run mode, but repository-wide consolidation onto objective evidence remains unfinished.
7. Automated checks cannot establish usability, motivation, retention, transfer, accessibility with real assistive technology, or learning impact.

M2 must not expand cards, relics, or meta-progression until an adult walkthrough can explain each route/strategy choice and identify the resulting evidence boundary without coaching.
