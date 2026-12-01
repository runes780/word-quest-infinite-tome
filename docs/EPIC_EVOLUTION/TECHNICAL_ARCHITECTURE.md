# Technical Architecture Plan

## Architecture decision

Add the smallest explicit run domain around existing evidence and encounter systems. Do not rewrite React, Dexie, Zustand, FSRS, or the question pipeline.

```mermaid
flowchart LR
    Evidence["Local due cards, mistakes, objective evidence"] --> Plan["Daily practice plan"]
    Plan --> Engine["Pure seeded learning-run engine"]
    Engine --> Map["Route map UI"]
    Map --> Adapter["Run node -> practice step adapter"]
    Adapter --> Loader["Reviewed/local encounter loader"]
    Loader --> Battle["Existing battle question renderer"]
    Battle --> Events["Existing learning evidence pipeline"]
    Events --> Engine
    Engine --> Summary["Run evidence summary"]
```

## Domain boundaries

### `learningRunEngine`

Pure TypeScript with no React, Zustand, Dexie, browser, time, or random-global dependency.

Responsibilities:

- seeded route generation;
- state-machine transitions;
- node eligibility and evidence-boundary labels;
- strategy offers and downstream effects;
- error-to-repair adaptation;
- completion summary;
- invariant/simulation helpers.

Inputs:

- `PracticePlan`;
- explicit seed;
- explicit `now`.

Outputs:

- serializable `LearningRunState`;
- route nodes containing `PracticePlanStep` payloads;
- aggregate `LearningRunSummary`.

### `learningRunAdapter`

Maps a selected run node to the existing `loadPracticePlanStepLaunch` API and attaches local-only run metadata to questions. It must not upgrade assessment role, reviewer status, context novelty, or evidence strength.

### Zustand integration

The store owns one optional `activeLearningRun` and thin actions:

- start;
- select node;
- choose strategy;
- complete encounter from the current session answers;
- return to map;
- finish/abandon.

The store does not generate maps itself.

### React integration

- `PlayableApp` chooses between setup, map, battle, and report.
- `LearningRunMap` renders state and launches a selected node.
- `MissionReport` advances the run and renders strategy/next-route/summary actions.
- Existing non-run flows remain functional during the experiment.

## State machine

```mermaid
stateDiagram-v2
    [*] --> route
    route --> encounter: select eligible node
    encounter --> strategy: complete first encounter
    strategy --> route: choose route strategy
    encounter --> route: complete middle encounter
    encounter --> complete: complete final encounter
    route --> abandoned: learner exits
    strategy --> abandoned: learner exits
    complete --> [*]: finish
```

Invalid transitions return the unchanged state or a typed error; they never guess.

## Deterministic seeds

- A default seed is derived from the local date and plan ID.
- Tests pass explicit seeds.
- The PRNG is implemented inside the pure module.
- Map randomness selects order/offers only.
- No answer, reward, evidence classification, or content-review decision is random.

## Evidence contract

Optional local fields:

- `learningRunId`;
- `learningRunNodeId`;
- `learningRunEncounterType`;
- `learningRunStrategyId`.

They are:

- attached to the selected questions by the adapter;
- copied into local answer events;
- non-indexed, so no Dexie migration is required;
- excluded from AI prompt payloads;
- absent from FSRS scheduling state unless explicitly needed later.

The existing fields remain authoritative:

- `assessmentRole`;
- `supportLevel`;
- `attemptKind`;
- `evidenceStrength`;
- `reviewerStatus`;
- `transferDistance`;
- `probeStage`.

Run metadata must never compute or override evidence strength.

## Persistence

The slice uses a dedicated, versioned localStorage snapshot for run state:

- 24-hour maximum age;
- validates version, phase, node IDs, and aggregate numbers;
- contains no raw question text or learner identity;
- cleared when the run is finished or abandoned;
- malformed/future snapshots are ignored safely.

No IndexedDB schema change is needed.

Later work should unify this with battle session recovery and restore `userAnswers` safely.

## Content loading

Priority:

1. reviewed due/probe/transfer content already selected by the daily plan;
2. reviewed controlled practice content;
3. existing safe targeted/fallback content.

The adapter can lower or raise support only within the node’s declared practice role. It cannot relabel fallback content as delayed retention or transfer.

## Simulation and tests

### Pure tests

- deterministic equality for equal seeds;
- meaningful variation across seeds;
- unique node IDs;
- exactly three completable stages;
- two live choices at each route state;
- strategy changes later route offers;
- an error exposes repair;
- transfer never appears without an eligible input step;
- run always reaches completion;
- summary evidence classes remain separate;
- invalid transitions are safe.

### Seed simulation

Run hundreds of synthetic seeds and assert:

- no impossible state;
- bounded node/question/time distribution;
- at least one completion path;
- no duplicate selected node;
- no transfer-gate violation;

### Integration tests

- store attaches run metadata to local learning events;
- run answers do not change health, XP, gold, streak, achievements, or mastery-celebration rewards;
- repeated run evidence with the same question hash remains logged but does not re-advance objective mastery inside 24 hours;
- mission completion advances the run once;
- prompt summaries exclude run metadata;
- persistence rejects malformed/expired/future state.

### UI/browser tests

- route purpose and evidence boundary are visible;
- future/locked nodes are not selectable;
- keyboard and touch targets work;
- 375x812 viewport has no horizontal overflow;
- reduced-motion mode preserves all state;
- offline start requires no provider.

## Observability

The slice can answer locally:

- which route and strategy were selected;
- encounter type and outcome;
- hint/support use;
- whether repair was offered/selected;
- which evidence classes were observed;
- whether the currently stored run completed.

Abandonment clears the ephemeral snapshot and is not yet retained as historical telemetry. The slice cannot answer whether learning improved. No remote telemetry is added.

## Rollback

The run feature is an orchestration layer. Rolling it back means:

1. remove the map entry CTA;
2. stop hydrating the local run snapshot;
3. return to the existing linear daily plan;
4. leave all existing learning events, FSRS cards, mastery data, and content intact.

No migration rollback is required because the slice adds no IndexedDB table or index.

## Planned removals after validation

If the slice is usable:

- stop learner-facing legacy skill-mastery celebrations;
- retire random blessings and punitive trade-offs;
- remove duplicate end-of-run generic rewards;
- consolidate daily challenge and SRS entry points into map node reasons;
- split the dashboard into evidence, next action, and system health boundaries.
