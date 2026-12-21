# Contributing to Word Quest: Infinite Tome

Thanks for helping improve an open AI+education learning-tooling experiment.

## Project Vision

Word Quest: Infinite Tome explores how vocabulary learning can become more motivating, adaptive, observable, and reviewable through game loops, SRS/FSRS scheduling, mastery analytics, learning events, and teacher/guardian-facing evidence.

Good contributions make the learning loop clearer, safer, more reliable, more testable, or easier for educators and independent learners to reuse.

## Set Up Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Run checks before opening a PR:

```bash
npm run lint
npm test
npm run test:eval
npm run test:sim
npm run simulate:cohort
npm run validate:pack -- --builtin
npm run audit:budgets
npm run build
npm run test:e2e
```

## Authoring & Contributing `.wqpack.json` v1 Community Lesson Packs

Teachers, curriculum authors, and open-source contributors can author reviewed lesson packs with **zero API key and zero backend**:

1. **Read the open standard:** see [docs/WQPACK_SPEC.md](docs/WQPACK_SPEC.md) and the normative JSON Schema Draft 2020-12 at [schemas/wqpack.v1.schema.json](schemas/wqpack.v1.schema.json).
2. **Author locally (three ways):**
   - Edit or adapt a chapter inside **Guardian Dashboard → Pack Studio** and export `.wqpack.json`,
   - Import an RFC-4180 CSV or Anki-compatible TSV deck into Pack Studio (all external rows safely enter as `practice · educator-edited` and never auto-promote to measurement roles or `educator-approved`), or
   - Author JSON directly using canonical fields and synthetic, original classroom examples.
3. **Validate before opening a PR:**
   ```bash
   npm run validate:pack -- path/to/your-pack.wqpack.json
   npm run validate:pack -- path/to/your-pack.wqpack.json --strict
   npm run audit:budgets
   ```
   - Zero hard failures (`parseUnitPackJson`, schema validation, blocking sign-off leak checks, and measurement integrity) are mandatory.
   - Use `--strict` to surface optional advisory checks (such as bilingual `distractorFeedback` coaching for every wrong option) and e-mail/phone privacy warnings.
   - Never include real student names, school names, teacher contact details, API keys, or copyrighted textbook scans.

## Propose Issues

Use GitHub issues for bugs, feature ideas, educational content problems, and documentation gaps.

Before posting:

- Search existing issues.
- Explain the learning scenario and expected behavior.
- Include screenshots only if they contain no real student data.
- Never include API keys, secrets, identifiable children, school records, or private learning data.

## Submit Pull Requests

1. Keep the PR focused on one problem.
2. Explain the learning or maintenance value.
3. Add or update tests when changing learning logic, persistence, AI prompts, scheduling, mastery, rewards, reports, or dashboards.
4. Update documentation when behavior or setup changes.
5. Run `npm run lint`, `npm test`, and `npm run build`.

For report or screenshot changes, also verify that the exported artifact contains only aggregate evidence and controlled learning-objective categories. Raw study text, questions, answers, mission/task titles, and mistake evidence must remain local and must be covered by a synthetic regression test.

## Coding Style

- Follow the existing TypeScript, React, and Zustand patterns.
- Prefer small pure helpers for learning-domain calculations.
- Keep persisted schema changes explicit in `src/db/schema.ts` (with migration/compatibility tests; `src/db/db.ts` is a thin re-export barrel).
- Avoid broad refactors unless they directly support the change.
- Use readable names for learning concepts: event source, skill tag, mastery state, review risk, action evidence.

## Testing Expectations

Add focused tests for:

- `learningEvents` consistency across battle, SRS, and daily challenge flows
- mastery state transitions and priority logic
- FSRS review updates
- dashboard snapshots and recommendation calculations
- AI prompt contracts and mission sanitization
- offline/session recovery behavior

When fixing a bug, prefer a regression test that fails before the fix and passes after it.

## Documentation Expectations

Update the README, roadmap, TODO, or inline documentation when a change affects:

- setup commands
- learning-loop behavior
- data persistence
- AI provider behavior
- privacy or safety expectations
- contribution workflow

## Educational Feature Rules

- Do not optimize only for engagement. The feature should support learning evidence, review quality, or learner motivation without hiding educational tradeoffs.
- Avoid punitive mechanics for low mastery or repeated mistakes.
- Keep recommendations actionable and evidence-backed.
- Treat dashboard metrics as support signals, not high-stakes assessment.

## AI-Generated Content Rules

- AI-generated questions should be reviewed before classroom use.
- Prompts and tests must use synthetic or generic examples.
- Do not send identifiable children, school rosters, private records, or sensitive student data to an AI provider.
- Keep fallback behavior graceful when API calls fail, time out, or hit rate limits.

See [docs/PRIVACY_AND_AI_SAFETY.md](docs/PRIVACY_AND_AI_SAFETY.md) for the full privacy and AI safety checklist.

Use [docs/GENERATED_CONTENT_EVAL.md](docs/GENERATED_CONTENT_EVAL.md) when changing prompts, question generation, hints, explanations, distractors, or mission sanitization.

## Codex and Agentic Contributions

Agentic coding tools are welcome when they follow the repository rules in [AGENTS.md](AGENTS.md). Codex-specific review, triage, release, and test-expansion prompts are documented in [docs/CODEX_WORKFLOWS.md](docs/CODEX_WORKFLOWS.md).

## Privacy Rule

No real student private data in issues, PRs, screenshots, fixtures, generated prompts, logs, or example exports.
