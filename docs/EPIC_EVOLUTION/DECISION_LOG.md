# Epic Evolution Decision Log

## D001 — Preserve the stacked evidence work

Decision: branch the vertical slice from `agent/evidence-calibrated-pilot-readiness`, not from `main`.

Alternatives:

- start from `main`;
- wait for draft PRs #25/#27 to merge;
- rewrite the evidence model inside the new branch.

Evidence: PR #25 adds scaffold fading/transfer; PR #27 adds reviewed delayed evidence, objective registry, content review, and conservative migration. These are required foundations.

Risks: the new branch is stacked and cannot merge cleanly before its bases.  
Implementation consequence: publish as a dependent draft PR or rebase after #25/#27 merge.  
Validation: branch created; no existing work overwritten.

## D002 — Select a branching evidence expedition

Decision: prototype a map-based evidence-centered run.

Alternatives scored from 1 (weak) to 5 (strong):

| Direction | Learning | Replay | Accessibility | Privacy | Low implementation risk | Maintainability | Testability | Portfolio | Pilot readiness | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A. Improve the linear adaptive battle | 4 | 2 | 5 | 5 | 5 | 4 | 5 | 3 | 5 | 38 |
| B. Branching evidence expedition | 5 | 4 | 4 | 5 | 3 | 4 | 5 | 5 | 4 | **39** |
| C. Full learning deckbuilder | 3 | 5 | 2 | 4 | 1 | 2 | 2 | 5 | 1 | 25 |
| D. Open tutor/authoring sandbox | 4 | 2 | 3 | 3 | 2 | 3 | 3 | 4 | 3 | 27 |

Evidence:

- current plan/evidence/content systems already provide useful encounter inputs;
- the missing product layer is learner agency over sequence/support;
- research favors intrinsically integrated decisions and explicit evidence/task boundaries;
- full deckbuilding adds cognitive and combinatorial risk before authentic cards are proven.

Risks: the map may become a themed menu; choice may let learners avoid weak objectives.  
Implementation consequence: one due/needed objective can be protected, while support/order remain choices.  
Validation: implemented; 500-seed simulation and a complete three-stage browser flow pass. Human comprehension and motivation remain unvalidated.

## D003 — Route tools before cards

Decision: implement one mid-run route strategy, not an in-question card deck.

Alternatives:

- keep random blessings;
- add a collectible deck immediately;
- add no progression decision.

Evidence: current blessings mostly change XP, damage, health, gold, or hint chance; they do not create authentic English-learning decisions.

Risks: route strategy may still feel abstract.  
Implementation consequence: strategy must change later node definitions and evidence trade-offs.  
Validation: deterministic state-difference tests pass. Adversarial review caught and fixed a no-op Spacing Map case by moving due review to the final checkpoint.

## D004 — Errors cause recovery, not attrition

Decision: Evidence Expedition wrong answers do not reduce health or gold and cannot end the run.

Alternatives:

- retain normal battle damage;
- reduce but keep damage;
- remove all battle presentation now.

Evidence: adaptive scaffolding already treats errors as repair signals; resource loss sends a contradictory and potentially avoidant message.

Risks: reduced dramatic tension.  
Implementation consequence: tension comes from route/evidence decisions, while the existing renderer remains for the slice.  
Validation: store integration and browser tests confirm misses open repair without health, gold, streak, or run-ending loss.

## D005 — No new IndexedDB schema for the slice

Decision: store run state in a versioned, identity-free local snapshot and add only optional non-indexed event fields.

Alternatives:

- add a `learningRuns` Dexie table;
- keep run state entirely in memory;
- overload `practicePlanRuns`.

Evidence: the slice needs refresh recovery and observable state but does not yet justify a permanent analytics domain.

Risks: localStorage and IndexedDB recovery remain split.  
Implementation consequence: explicit future consolidation task; no migration required now.  
Validation: round-trip, TTL, future, malformed, unexpected-field, and impossible-transition tests pass; browser reload resumes the selected encounter.

## D006 — FSRS schedules; evidence classifies

Decision: do not use FSRS success as a delayed-retention or mastery label.

Alternatives:

- equate every due review with delayed retention;
- remove FSRS from runs;
- let run strategy alter FSRS ratings.

Evidence: Anki/FSRS depends on correct grading semantics, while Word Quest’s evidence contract contains support, review status, context, and assessment role unavailable to the scheduler alone.

Risks: more concepts in the UI.  
Implementation consequence: node copy explains “scheduled review” separately from “delayed check.”  
Validation: contract, run-engine, summary, and no-eligible-transfer simulation tests pass.

## D007 — Remove build-time remote font dependency

Decision: use the already bundled Newsreader/Fontsource assets instead of `next/font/google`.

Alternatives:

- allow network during every build;
- vendor the Google response manually;
- keep the dependency until later.

Evidence: the baseline build failed in the network-restricted sandbox despite the app’s local-first promise.

Risks: minor typography differences.  
Implementation consequence: deterministic offline build.  
Validation: production build passes without a font download or network exception.

## D008 — Research and automated tests do not prove impact

Decision: describe all learning effects as design hypotheses until an approved study provides evidence.

Alternatives: infer effectiveness from citations, unit tests, engagement, or synthetic simulation.

Evidence: external studies use different learners, tasks, settings, and interventions. Repository tests validate behavior, not learning outcomes.

Risks: portfolio language is less promotional.  
Implementation consequence: reports and docs use “evidence observed,” “candidate,” and “experiment.”  
Validation: adversarial copy review replaced one-answer “Secured Objective” language, isolated the run report, and retained explicit non-impact claims.

## D009 — Isolate the experiment from legacy reward progression

Decision: Evidence Expedition records learning evidence and route progress but grants no XP, gold, streak, achievement, mastery-celebration, or completion payout.

Alternatives:

- retain existing evidence-calibrated currency rewards;
- add a new run currency;
- hide rewards visually while continuing to mutate them.

Evidence: hidden legacy payouts still create farming and conflicting progression semantics. The run summary already communicates the useful result without pretending that currency is mastery.

Risks: less short-term spectacle and no tested meta-progression reward.  
Implementation consequence: legacy reward behavior remains unchanged outside the experimental run; the run uses evidence and route adaptation only.  
Validation: store tests force a legacy mastery upgrade and confirm zero payout/celebration/profile mutation; the browser flow exposes no merchant or reward layer.

## D010 — Preserve duplicate events but deduplicate objective progression

Decision: in run mode, identical question hashes remain in the local event ledger but may advance objective mastery only once inside 24 hours.

Alternatives:

- delete duplicate events;
- count every replay;
- add a new schema/table for permanent evidence keys;
- prevent the same content from ever contributing again.

Evidence: the controlled pack can intentionally repeat an item across route stages. Counting every replay can inflate objective evidence, while deleting events destroys auditability and permanent deduplication would block legitimate spaced retrieval.

Risks: a 24-hour window is a conservative product rule, not a validated learning interval; concurrent writes remain a future hardening target.  
Implementation consequence: objective aggregation queries prior indexed question-hash events before appending the current event; no schema or index changes are required.  
Validation: database tests prove same-window non-advancement, retained duplicate events, and renewed eligibility after the window.

## D011 — Treat mobile accessibility as a release property

Decision: remove nonessential route-card movement and verify reduced motion, 44px targets, 375px portrait, 812x375 landscape, and 125% root text size in the browser flow.

Alternatives:

- rely on global motion configuration only;
- defer viewport and touch checks to a later polish milestone.

Evidence: route choice is the new core interaction; inaccessible choices invalidate the experiment before visual polish matters.

Risks: automated viewport checks do not substitute for assistive-technology or human usability walkthroughs.  
Implementation consequence: semantic buttons/sections, explicit labels, inline leave confirmation, language-aware copy, and no color-only route state.  
Validation: component tests and Playwright checks pass; adult and assistive-technology walkthroughs remain open.

## Final technical validation — 2026-07-27

| Command | Result |
| --- | --- |
| `npm.cmd run lint` | Passed, no warnings |
| `npm.cmd test` | 81 suites, 391 tests passed |
| `npm.cmd run test:eval` | 1 suite, 5 tests passed |
| `npm.cmd run test:sim` | 500-seed and 200-seed simulations; 3 tests passed |
| `npm.cmd run build` | Passed offline; 5 static routes generated |
| `npm.cmd run test:e2e` | 3 Chromium flows passed |

These results validate implementation behavior, safety boundaries, and deterministic system properties. They do not validate learner motivation, age appropriateness, retention, transfer, or educational impact.
