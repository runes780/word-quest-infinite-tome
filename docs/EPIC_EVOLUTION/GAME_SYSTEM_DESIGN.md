# Game-System Design: Evidence Expedition

Status: selected direction and vertical-slice specification

## Design thesis

A roguelite structure is useful only if run decisions alter the learning sequence. Word Quest will prototype route-building before deckbuilding.

The player is not choosing between “easy points” and “hard points.” They choose between forms of practice whose support, evidence value, and future consequences are visible.

## Run structure

### Vertical slice

1. **Stage 1 — Orientation**
   - Two evidence-derived nodes.
   - Typical choice: guided practice versus a lower-support challenge.
2. **Strategy choice**
   - Choose one of two route tools.
   - The choice changes later route offers.
3. **Stage 2 — Adaptation**
   - An error guarantees a repair option.
   - Stable performance can expose a lower-support challenge or due review.
4. **Stage 3 — Checkpoint**
   - A reviewed transfer node appears only when already eligible.
   - Otherwise the run ends with an honest same-context checkpoint or consolidation node.
5. **Evidence summary**
   - Reports observations by evidence class and one next-step forecast.

The map is deterministic for a seed and input plan. Uncertainty changes route offers, never answer correctness.

## Encounter taxonomy

| Type | Learning purpose | Typical support | Evidence boundary | Failure response |
| --- | --- | --- | --- | --- |
| Practice | Build or refresh a target | 2–3 | Supported performance | Keep/increase support |
| Review | Retrieve an FSRS-due item | Defined by card/plan | Scheduling evidence; not automatically delayed retention | Relearning/repair |
| Repair | Revisit an error with explanation or comparison | 2–3 | Supported recovery, never mastery | Preserve support; do not chain punishment |
| Challenge | Same-context independent retrieval | 0–1 | Independent retrieval if all contract gates pass | Offer repair |
| Transfer | Apply in reviewed fresh context | 0–1 | Near/far transfer only when context and review gates pass | Supported repair; not an ability verdict |
| Checkpoint | Mixed end-of-run observation | 1 by default | A run summary, not a mastery exam | Recommend next evidence |

## Route choice

Every selectable node must show:

- encounter type;
- learning objective;
- why it appeared;
- expected question count/time;
- support level;
- what the result can and cannot count as;
- how choosing it changes later offers when relevant.

A due review may be protected as one required stage, but learners can still choose its order or support route. The system must not offer complete avoidance of every weak objective while pretending the route is adaptive.

## Route strategies

The vertical slice uses route tools rather than a card deck:

### Reflection Kit

- Guarantees a supported repair/consolidation route later.
- Intended behavior: choose safety after uncertainty or error.
- Evidence effect: later supported attempts remain supported.
- Risk: learners may always choose maximum support.
- Guardrail: support can fade later, never during the same choice without evidence.

### Recall Compass

- Adds a lower-support same-context challenge later.
- Intended behavior: voluntarily test recall.
- Evidence effect: may create independent evidence if all existing gates pass.
- Risk: learners may choose it for perceived status.
- Guardrail: no extra currency, damage, or public prestige.

### Spacing Map

- Moves a due-review node to the final checkpoint when due evidence exists.
- Intended behavior: prioritize forgetting risk.
- Evidence effect: remains ordinary scheduled review unless it also meets the delayed-probe contract.
- Risk: review debt pressure.
- Guardrail: bounded review count and “return when ready” language.

Only two seeded offers appear in a run. Strategy selection changes later node definitions; it is not a decorative badge.

## Failure and recovery

In Evidence Expedition:

- wrong answers do not remove health, gold, XP, access, or prior evidence;
- a wrong answer records the answer normally;
- immediate feedback and existing in-question repair remain available;
- the next stage includes a visible supported repair option;
- high-confidence error is summarized as a useful recheck signal, not a severe failure;
- the run always reaches a summary.

Legacy battle missions retain their current combat rules during the slice, but they are not the target design.

## “Enemies” and bosses

Future enemy identity should represent a task constraint or misconception, for example:

- context distractor;
- tense cue conflict;
- pronoun-reference ambiguity;
- inference with competing clues.

The vertical slice uses encounter labels, not a new enemy taxonomy.

A future boss is a multi-step reviewed checkpoint across objectives. It is never proof of mastery, and it cannot be unlocked by currency. The existing boss shield/HP system is not adopted as the evidence model.

## Resources and rewards

Vertical slice:

- no new currency;
- no random loot;
- no loss of existing currency;
- the reward is route control, evidence clarity, and discovery of a useful next step.

Future acceptable meta-progression:

- unlocked learning strategies after educator review;
- discovered word families;
- narrative/cosmetic progress;
- learner-selected goals;
- accessibility preferences;
- reviewed content-pack access.

Future rejected meta-progression:

- permanent accuracy boosts;
- buying mastery;
- skipping due evidence through grind;
- chance-based paid rewards;
- punishment for missed days.

## Anti-farming

- Repeating a node never upgrades its evidence class.
- Evidence Expedition grants no XP, gold, achievement, streak, mastery-celebration, or completion payout.
- The same question hash remains observable in events but advances objective mastery at most once within 24 hours in run mode.
- Existing duplicate-evidence and per-kind/session reward caps continue to protect legacy modes.
- Seeds may repeat safely, but question/evidence identity prevents duplicate strong evidence.
- Simulations check bounded run length and reachable completion.

## Accessibility

- Minimum 44px route controls.
- No required drag, hover, audio, rapid response, or color-only distinction.
- Reduced motion disables decorative movement without hiding state.
- Future nodes remain readable but disabled.
- Node cards use short purpose/evidence copy.
- The map must fit 375px width without horizontal scrolling.
- Support choices are not framed as inferior.

## Safety and privacy

- Run state contains route/strategy IDs, aggregate outcomes, objective IDs, bounded support/timing fields, and whitelisted evidence identifiers needed to reload reviewed content.
- It contains no learner identity, raw study material, question text, or provider key.
- Plan objects are rebuilt through an explicit field allowlist before persistence; runtime-only or unexpected properties are discarded.
- Optional run metadata on local events is non-indexed and excluded from AI report prompts.
- Generated content is never promoted to transfer/delayed measurement without review.

## Experiment contract

| Mechanic | Intended behavior | Failure indicator | Test | Rollback |
| --- | --- | --- | --- | --- |
| Branching map | Learner chooses support/order knowingly | Choices do not change later state or are misunderstood | Deterministic engine tests; adult walkthrough | Fall back to linear daily plan |
| Error repair route | Learner investigates mistakes without shame | Error avoidance, confusion, or repeated forced repair | Outcome-transition tests; usability walkthrough | Keep existing immediate repair only |
| Route strategy | One decision shapes later offers | Strategy is chosen only for status or has no effect | State-diff tests across strategies | Remove strategy phase |
| Transfer gate | Fresh-context task appears only when justified | Unreviewed or same-context item labeled transfer | Contract and content-loader tests | Hide transfer node |
| Evidence summary | Learner/adult can explain what happened | Summary collapses evidence into one score | Summary tests and adult walkthrough | Reuse current mission evidence panels |

## Balance targets for the slice

- Exactly three completed encounter nodes.
- Two selectable choices on every open route stage.
- One strategy choice after encounter one.
- At least one safe completion path for every seed.
- Error path exposes repair.
- Transfer appears only when input plan contains an eligible transfer step.
- Estimated duration is derived from actual nodes and stays at or below 15 minutes.
