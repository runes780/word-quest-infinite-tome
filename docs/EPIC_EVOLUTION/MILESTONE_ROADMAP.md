# Evidence Expedition Milestone Roadmap

This roadmap supersedes feature-volume planning for the epic evolution program. Milestones are ordered by evidence and dependency.

## M0 — Adversarial baseline

Learner-visible outcome: none; this is a safety gate.

Technical outcome:

- repository/PR/branch audit;
- full baseline checks;
- capability, debt, research, vision, game-system, and architecture documents;
- explicit removal/deprecation list.

Acceptance:

- claims trace to code/tests;
- baseline commands and failures are recorded;
- no private learner data is used.

Failure conditions:

- documentation repeats roadmap claims without code evidence;
- active stacked PR work is duplicated or overwritten.

Privacy review: confirm all fixtures and screenshots are synthetic/public-safe.  
Rollback: documentation-only changes can be removed independently.

## M1 — Deterministic Evidence Expedition vertical slice

Implementation status: technically complete and verified on `codex/epic-learning-run-vertical-slice` on 2026-07-27. Human usability and learning-effect validation remain open gates.

Learner-visible outcome:

- a three-stage branching local run;
- visible node purpose/support/evidence boundary;
- one route strategy;
- error-triggered recovery route;
- end-of-run evidence summary;
- no run-mode punishment for wrong answers.

Technical outcome:

- pure seeded run engine;
- run-to-existing-encounter adapter;
- thin store and UI integration;
- versioned identity-free local run snapshot;
- local-only event metadata;
- offline font build.

Acceptance tests:

- same seed/input yields same route;
- route/strategy/outcome alter later choices;
- every seed has a complete path;
- transfer is absent without an eligible transfer plan step;
- supported, independent, delayed, repair, and transfer summary counts remain distinct;
- wrong answer does not reduce health or gold in this mode;
- lint, unit, eval, build, and Playwright gates pass;
- 375px viewport has no horizontal overflow.

Failure conditions:

- map acts only as navigation;
- strategy does not change state;
- evidence is broadened;
- a run can dead-end;
- setup or core play requires a provider.

Privacy review:

- run snapshot contains no raw material, question text, identity, or key;
- new fields remain local and are excluded from prompts/exports unless explicitly reviewed.

Documentation changes:

- README entry;
- root roadmap/TODO pointers;
- architecture and decision-log validation status.

Rollback:

- remove/disable the run CTA and clear the run snapshot;
- retain existing daily plan and all learning data.

## M2 — Strategy-mechanic lab

Learner-visible outcome:

- two to four authentic English-learning strategies used before answering, such as context clue, morphology check, elimination with explanation, or compare examples.

Technical outcome:

- small rule engine for strategy availability/effect;
- explicit `strategyUsed`, evidence consequence, and accessibility fallback;
- educator-reviewable strategy definitions as data.

Acceptance tests:

- using a strategy visibly changes task processing;
- strategy use never upgrades evidence;
- hints remain available even when strategy budget is empty;
- no strategy is a decorative damage/XP multiplier;
- cognitive-load walkthrough passes.

Failure conditions:

- removing the English item leaves the same game;
- optimal play means always pressing one strategy;
- help becomes a scarce punishment.

Privacy review: strategy telemetry stays local and aggregate.  
Rollback: retain route strategies from M1; remove in-question strategies.

## M3 — Content and encounter depth

Learner-visible outcome:

- four to six encounters per run;
- reviewed practice variety;
- misconception-specific repair;
- one eligible multi-step checkpoint.

Technical outcome:

- versioned encounter/content definitions;
- expanded reviewed practice families;
- coverage checker for objective, context, and variant reuse;
- deterministic balance simulation.

Acceptance tests:

- no reserved delayed-probe context is consumed as ordinary immediate practice;
- node estimates reflect actual question counts;
- content coverage and duplicate checks pass;
- fallback never becomes measurement content.

Failure conditions:

- repetition relies on cosmetic rewording;
- authoring/review load is unsustainable;
- run length exceeds the target distribution.

Privacy review: only synthetic/public/maintainer-created reviewed content.  
Rollback: revert to the M1 controlled pack.

## M4 — Coherent progression and legacy removal

Learner-visible outcome:

- one understandable progress model;
- cosmetic/narrative discovery separated from learning evidence;
- no punitive streak or contradictory mastery celebration.

Technical outcome:

- objective mastery becomes the sole mastery authority;
- legacy skill mastery becomes a compatibility aggregate, then is removed;
- blessings/relic multipliers and duplicate currencies are retired or isolated to legacy mode;
- daily/SRS/revenge entry points become map reasons.

Acceptance tests:

- supported success cannot trigger a mastery claim;
- no reward can change FSRS/mastery classification;
- no missed-day loss;
- migration/compatibility tests cover removed persisted fields.

Failure conditions:

- two progress models remain learner-facing;
- currency becomes the reason to choose easier evidence.

Privacy review: reports remain aggregate and minimized.  
Rollback: compatibility adapter restores old fields without losing evidence.

## M5 — Adult summary and authoring

Learner-visible outcome: clearer adult support, not more learner surveillance.

Technical outcome:

- dashboard reduced to evidence, one next action, and system/content health;
- reviewable encounter/content authoring;
- local action follow-through;
- privacy-minimized export.

Acceptance tests:

- adult can identify independent work, support use, and next action in one screen;
- no high-stakes labels or ranking;
- rejected content cannot enter measurement;
- export contains no raw private material by default.

Failure conditions:

- dashboard remains a wall of metrics;
- recommendations are untraceable;
- exports expose question/material history unnecessarily.

Privacy review: formal export threat model and deletion walkthrough.  
Rollback: retain current dashboard behind compatibility route.

## M6 — Pilot-readiness validation, not a pilot

Learner-visible outcome: stable candidate build for approved adult walkthroughs.

Technical outcome:

- accessibility, offline, recovery, reduced-motion, and device matrix;
- preregistered synthetic/adult-walkthrough metrics;
- release and incident procedures.

Acceptance tests:

- all release gates pass repeatedly;
- adult and accessibility walkthrough findings are resolved or documented;
- no claim of learning impact is made.

Failure conditions:

- pressure to infer efficacy from automated tests;
- pilot begins without consent, withdrawal, minimization, deletion, and safety approval.

Privacy review: separate human decision required before any real learner data.  
Rollback: remain a local research prototype.
