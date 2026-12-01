# External Research and Inspiration Log

Status: source review completed 2026-07-27  
Rule: mechanisms may inspire Word Quest; protected names, art, characters, layouts, prose, and distinctive card content will not be copied.

## Research method

Sources were selected when they could answer one of four design questions:

1. How should evidence, tasks, and claims remain aligned?
2. How should review, retrieval, scaffolding, and transfer be sequenced?
3. How can an offline educational system stay understandable to an adult?
4. Which roguelite structures create meaningful, readable choices without importing punitive or gambling-like design?

Research supports hypotheses. It does not prove that Word Quest produces the same outcomes.

## Educational systems

| Reference | Problem and mechanism | Transfer to Word Quest | What fails if copied | Risk | Decision |
| --- | --- | --- | --- | --- | --- |
| [Oppia documentation](https://oppia.github.io/) and [lesson branching guidance](https://oppia-lesson-creator-documentation.readthedocs.io/en/latest/creators/lesson-design-tools.html) | Authored answer groups branch to targeted feedback and misconception repair. | Model repair encounters as bounded branches with an unknown-error fallback. | Large authored graphs become expensive and are not a game by themselves. | One error can be overdiagnosed as a stable misconception. | Implement the bounded-branch principle. |
| [Kolibri user guide](https://kolibri.readthedocs.io/en/latest/) | Offline content channels, local learner activity, coach views, and later synchronization support low-connectivity settings. | Preserve local content packs, local evidence, versioning, and concise adult actions. | Classroom servers, accounts, roles, and channel distribution are beyond current scope. | Activity and quiz scores can masquerade as learning. | Implement architecture principles; reject scope expansion. |
| [Moodle analytics guidance](https://docs.moodle.org/502/en/Using_analytics) | Separates targets, indicators, predictions, notifications, and actions; models require local evaluation. | Separate raw events, evidence summaries, recommendations, and adult actions. | Predictive infrastructure is unjustified without representative data. | Child labels, false precision, self-fulfilling risk classifications. | Implement the schema distinction; reject learner-risk prediction. |
| [Anki FSRS manual](https://docs.ankiweb.net/deck-options.html#fsrs) and [FSRS project](https://github.com/open-spaced-repetition/fsrs4anki) | Schedules recall around a retention/workload trade-off and depends on correct grade semantics. | Use FSRS to decide when an item is due and cap review burden. | A due-card success does not model support, comprehension, or transfer. | Backlog pressure and corrupted schedules if grades mean the wrong thing. | Keep FSRS as scheduler only. |
| [ETS Evidence-Centered Design](https://www.ets.org/research/policy_research_reports/publications/chapter/2006/hreb.html) | Separates proficiency, evidence, task, and assembly/pedagogical models. | Every encounter states the claim, observable, task condition, allowed support, and response. | Full psychometric machinery would overengineer an early prototype. | Formal-looking scores can imply unearned validity. | Implement a minimal explicit contract. |
| [Original Bayesian Knowledge Tracing](https://act-r.psy.cmu.edu/?post_type=publications&p=14344) and [2023 survey](https://doi.org/10.1145/3569576) | Updates a latent knowledge state from prior, learning, guess, and slip parameters. | Encourages small objective boundaries and uncertainty. | Binary knowledge and fixed parameters are weak for contextual English use. | Scaffolded answers and guesses can inflate estimates. | Simulation-only future experiment; do not replace the evidence ledger. |

## Learning mechanisms

| Reference | Mechanism | Useful transfer | Direct-copy failure / risk | Decision |
| --- | --- | --- | --- | --- |
| [Roediger & Karpicke, 2006](https://www.psychologicalscience.org/journals/psychological-science/j.1467-9280.2006.01693.x/) | Retrieval can improve delayed retention more than repeated study. | Ask before revealing; distinguish immediate performance from later recall. | College prose studies do not prove child English outcomes; constant testing can create anxiety. | Implement low-stakes retrieval before feedback. |
| [Cepeda et al., 2006](https://pubmed.ncbi.nlm.nih.gov/16719566/) and [Cepeda et al., 2008](https://pubmed.ncbi.nlm.nih.gov/19076480/) | Spacing benefits depend on the practice and target retention intervals. | Put bounded due review into runs and protect later probes. | There is no universal interval; overdue work must not become coercive debt. | Implement scheduling, caps, and non-punitive return language. |
| [Butler, 2010](https://pubmed.ncbi.nlm.nih.gov/20804289/) | Retrieval can support later application, but transfer conditions matter. | Keep same-context, near-transfer, and far-transfer evidence distinct. | Rewording alone is not transfer. | Preserve strict transfer taxonomy. |
| [Assistance dilemma](https://pact.cs.cmu.edu/pubs/Koedinger%20Aleven%2007.pdf) and [scaffold fading study](https://public.websites.umich.edu/~krajcik/Papers/McNeill_et_al_JLS_2006.pdf) | Learning can suffer from too much or too little help; support can fade after stable success. | Let learners choose support while reducing the strength of the current evidence, not their progress. | Fixed fading ignores task, learner, disability, and language differences. | Implement adaptive, reversible fading. |
| [Butler, Karpicke & Roediger, 2008](https://pubmed.ncbi.nlm.nih.gov/18605878/) | Feedback can correct low-confidence correct responses and confidently held errors. | Sample optional confidence on substantive items and route high-confidence errors to careful repair. | Repeated confidence prompts become friction or performance theater. | Keep selective, private, and non-scored. |
| [Habgood & Ainsworth, 2011](https://eric.ed.gov/?id=EJ922627) | Learning integrated into the core mechanic can outperform an extrinsic quiz wrapper in the studied game. | A strategy choice must change how the learner reasons and how evidence is interpreted. | A small math-game study is not universal proof. | Use as a falsification rule, not an impact claim. |
| [Ryan & Deci, 2000](https://www.selfdeterminationtheory.org/SDT/documents/2000_RyanDeci_SDT.pdf) and [Deci et al., 1999](https://selfdeterminationtheory.org/wp-content/uploads/2014/04/1999_DeciKoestnerRyan_Meta.pdf) | Autonomy and competence support self-directed motivation; expected tangible rewards can undermine it. | Use meaningful route choice, readable growth, and return-when-ready forecasts. | Autonomy is not unlimited choice, and all feedback rewards are not harmful. | Reject punitive streaks and variable-ratio rewards. |

## Game-system references

| Reference | Mechanism worth studying | Transfer | What is rejected |
| --- | --- | --- | --- |
| [Slay the Spire official description](https://www.nintendo.com/store/products/slay-the-spire-switch/) and [Mega Crit balance talk](https://www.gdcvault.com/play/1025731/-Slay-the-Spire-Metrics%EF%BB%BF) | Branching routes, bounded uncertainty, run-built synergies, visible encounter types, elites/bosses, iterative balance. | Seeded route offers, readable trade-offs, short runs, simulation, and run-level adaptation. | Copied content, large card pools, HP attrition as learning punishment, random loot, or loss of learning evidence on defeat. |
| [Into the Breach postmortem](https://media.gdcvault.com/gdc2019/presentations/Into%20the%20Breach%20Postmortem%20Final.pdf) | Low numbers, telegraphed consequences, short sessions, deterministic player turns. | Show learning purpose, support, evidence boundary, and downstream effect before a route choice. | Hiding mandatory work behind fake choice or letting learners avoid every weak objective. |
| [Hades FAQ](https://www.supergiantgames.com/blog/hades-faq/) and [God Mode update](https://www.supergiantgames.com/blog/delve-into-the-welcome-to-hell-update/) | Setbacks advance story/context; optional assistance reduces barriers. | Errors should reveal repair options and persist insight, not erase progress. | Large authored narrative or permanent power that invalidates evidence. |
| [Darkest Dungeon postmortem](https://www.gdcvault.com/play/1023435/Darkest-Dungeon-A-Design) | Persistent stress and costly attrition create tension. | Useful as a negative reference. | Wrong answers as injury, stress, lost possessions, or degraded persistent characters. |

## Language-product reference

[Duolingo half-life regression](https://research.duolingo.com/papers/settles.acl16.pdf) shows one way to predict vocabulary forgetting from large review histories. It is relevant only as a future local simulation reference. Word Quest does not have the sample size to fit such a model, and engagement lift must not be confused with learning impact.

Decision: reject engagement optimization and remote child-data collection. Revisit local parameter fitting only after sufficient consented evidence exists.

## Resulting design implications

1. Build an **evidence-centered learning roguelite experiment**, not a wholesale deckbuilder.
2. Seed the map and keep answer evaluation deterministic.
3. Let prior local evidence determine which objectives and due reviews are eligible, while the learner chooses order/support trade-offs.
4. Make an error open supported repair; do not remove health, gold, streak, or evidence.
5. Keep strategy inventory tiny. A strategy survives only if it changes the learning process or route.
6. Keep FSRS timing separate from mastery.
7. Require reviewed content and context change before presenting a transfer opportunity.
8. Report observations, not verdicts.
9. Cap review burden and avoid missed-day debt.
10. Preserve educator review and local-first storage.

## Falsification gates

Reject or redesign the roguelite direction if any of the following remains true after the vertical slice:

- Removing the English task leaves essentially the same strategy game.
- Route choices do not change support, sequence, or later encounters.
- Learners can farm rewards without producing new learning evidence.
- A mistake feels primarily like punishment.
- The map creates more reading/cognitive load than useful agency.
- Transfer labels can be earned from unreviewed or same-context items.
- An adult cannot explain what happened from a one-screen summary.
