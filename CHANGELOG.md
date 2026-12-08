# Changelog

All notable public-facing changes are tracked here. The project is early-stage; releases may still be marked alpha until the maintainer declares a stable school or production deployment path.

## Unreleased - 2026-12-08 — Pedagogy & Joy V2, P08 (`feat/pedagogy-joy-v2`, stacked on #39)

### Added

- Anti-Gremlin counter-attack: "Practice beating this Gremlin" in the Story Codex playbook now launches a real, zero-AI session of up to three reviewed `practice` items for that Gremlin's objectives (Golden Pack first; reviewed controlled content tops it up; no stem or context repeats). `gremlinPractice.ts` is pure and deterministic.
- Kid Focus Mode (儿童专注模式): a one-tap, ≥ 44px toggle on the home screen folds the material composer, OCR/attachments, AI mission controls, and sample missions away and leaves a calm storybook desk (Lumi, Today's Evidence Expedition, Golden Storybook Pack, Import Unit Pack, Story Codex). Presentation only, defaults to OFF, persisted with the other settings.
- Storybook Pack Restoration HUD: free-play `.wqpack.json` / Golden Pack sessions (outside an Evidence Expedition) show one calm header — chapter title, live story-page bar with amber repair sparks, `Page X / N`, and a standing reassurance — instead of hearts, level, score, merchant, inventory, and root fragments, which stay hidden for these sessions.

### Changed

- Unit Pack sessions are zero-punishment, like Evidence Expeditions: a miss opens a repair round and never costs health, gold, or the streak, so a pack session can no longer be lost. A session is classified by its authored items' pack provenance; a Twin Verification Check scheduled from an active pack mid-mission never re-classifies a standard mission.
- The browser accessibility gate now scans whole pages (home studio desk, Kid Focus desk, battle HUDs and feedback drawers, mission report, Story Codex, every guardian tab) instead of branch-owned selectors, and waits for entrance animations to settle before measuring.

### Fixed

- Legacy WCAG AA contrast debt: light-theme `--muted-foreground` is now 7.5:1 on white and 6.5:1 on `bg-secondary` (was 4.2:1 / 3.7:1); guardian dashboard labels use `text-slate-600`; the Continue button caption lost its `opacity-80` (3.7:1 in dark mode). Always-dark RPG surfaces (shop, rewards, inventory bar) and the always-light achievement toast use explicit slate ink instead of theme tokens, and the Story Codex Gremlin glyph uses theme ink. A token-level contrast test pins the arithmetic in both themes.
- The page no longer jumps to the top when a repair or Twin Verification Check is inserted right after an answer, which used to hide the feedback drawer the learner was reading.

## Unreleased - 2026-12-02 — EdTech Joy Studio follow-ups (`feat/edtech-joy-studio-followups`, stacked on #37)

### Added

- Browser accessibility gate: `@axe-core/playwright` scans every surface this branch owns (home shortcuts, battle mechanics and feedback drawer, educator tabs, Adult Three Questions, Pack Studio, Class Heatmap, Story Codex dialog) for serious/critical WCAG 2.1/2.2 violations; the zero-key import flow now runs at both 375px and 390px.
- A wrong-answer browser flow: a missed Evidence Highlight or Spot & Fix item queues a repair round that reruns the same mechanic with the clue scaffold visible and is recorded as `immediate-repair` / `supported` evidence.
- `selectSessionItems`: student sessions and Evidence Expedition nodes take at most one item per content family, choosing greedily across mechanics for variety.
- Live-store regression test for mechanic repairs (`gameStore.mechanic-repair.test.ts`) and a protective test that every controlled-pack stem re-infers its declared objective.

### Changed

- Mechanic items (Evidence Highlight, Spot & Fix, Sentence Builder, Listen First) now carry a self-contained standard stem; the interaction is only an alternate renderer, so the text-only SRS re-serve path stays answerable. The battle panel keeps that stem screen-reader-only while a mechanic renders.
- Objective inference from stems is bounded by the declared question type (grammar / vocab / reading); legacy behaviour is unchanged when no type is declared. The mission sanitizer uses the contract-aware canonicaliser so reviewed pack items keep their objective on every path.

### Fixed

- Pre-existing misclassification on the SRS / practice-plan re-serve path: "Which verb…" grammar stems were filed as reading detail, reading passages containing "was"/"did" as past tense, and a vocab stem with "was calm" as past tense.
- Repair rounds for mechanic items collapsed into text-only clozes and lost the renderer they needed.
- Serious contrast failures in the Adult Three Questions card, Pack Studio, and Class Heatmap; the heatmap's scrollable table is now keyboard-focusable.

### Known pre-existing debt (not introduced here, tracked for a follow-up)

- WCAG contrast debt on the legacy home Practice Plan step chips (`text-muted-foreground` on `bg-secondary`) and several `text-slate-500` labels in the guardian dashboard header. The new gate is scoped to branch-owned surfaces so this debt stays visible rather than hidden; a separate PR should fix the legacy styles and then widen the gate.
  - _Resolved in Pedagogy & Joy V2 / P08 (see above): the legacy styles are fixed and the gate now scans full pages._

## Unreleased - 2026-12-02 — EdTech Joy Studio cleanup (`feat/edtech-joy-studio-cleanup`, stacked on #38)

### Added

- Completed repair rounds now light a warm amber repair spark on the story-page progress bar (BattleInterface derives `pageStates` from each question's repair flag — the T07 follow-up that needed `BattleInterface` in scope).

### Changed

- The Spot & Fix Gremlin badge takes its name from the Gremlin registry, so it is bilingual instead of a Title Case slug.
- The facet/action coherence table is exported from `learningTaskContract.ts` and shared with the pack converter instead of being copied.

### Fixed

- Static prerender no longer depends on the build-machine locale: Node 21+ exposes a global `navigator` during prerender, so a zh-CN machine baked Chinese text into the generated `/demo` page and English browsers logged a React `#418` hydration mismatch. `detectPreferredLanguage` only consults `navigator` inside a real browser (node-environment regression test).
- The hydration observation recorded under the EdTech Joy Studio entry above is resolved by this change.

### Verification

- `npm run lint` · `npm test -- --runInBand` (104 suites, 780 tests) · `npm run test:eval` · `npm run test:sim` · `npm run build` · `npm run test:e2e` (8 passed); a Playwright console check confirms no hydration errors on `/demo` from a zh-CN build machine.

### Verification

- `npm run lint` · `npm test -- --runInBand` (103 suites, 778 tests) · `npm run test:eval` · `npm run test:sim` · `npm run build` · `npm run test:e2e` (8 passed)

## Unreleased - 2026-12-02 — EdTech Joy Studio (`feat/edtech-joy-studio`)

### Added

- Four authentic language mechanics that keep the existing evidence pipeline: Evidence Highlight (tap the proof sentence before choices unlock), Spot & Fix (catch a Gremlin's missing `-ed` / `-s` / `in·on·at`), Sentence Builder (tap tiles, prefix lock at support level 2), and Listen First (text reveal is recorded as a hint). Structured interaction payloads are validated by `questionInteractions.ts` and preserved by the mission sanitizer.
- Lumi the Tome Sprite (`TomeCompanion.tsx`, four calm moods) and six bilingual Misconception Gremlins (`gremlins.ts`) with colour-blind-safe accents; a segmented story-page progress bar and a warm amber repair drawer; a winding storybook trail with kid-friendly labels shown alongside the transparent evidence labels.
- Story Codex with Bronze/Silver/Gold seals derived purely from local evidence (cannot be farmed), Gremlin catch counts, and a seven-day lantern calendar that never penalises missed days.
- Versioned `.wqpack.json` Reviewed Unit Packs (`unitPack.ts`): allowlist rebuild, recursive PII/secret denylist, measurement-integrity rejection, per-item quarantine, graceful payload fallback, and a task contract that locks each reviewed objective. The Golden Upper-Primary Unit Pack ("Lost Clockwork Library", 20 synthetic items, all four mechanics, reviewed day-1/day-7/transfer variants) ships in `goldenUnitPack.ts`.
- Zero-key student import on the home screen (Import Unit Pack, Play the Golden Storybook Pack, Open Story Codex) that starts a local session with zero AI requests; the Evidence Expedition adapter draws pack items by exact objective and role.
- Educator Pack Studio (build and download a reviewed pack locally) and Class Heatmap (aggregate anonymous receipts, hidden percentages below three attempts, bilingual five-minute lesson focus, printable brief) behind Guardian Dashboard tabs, plus the Adult Three Questions card with a real zero-AI ten-minute step.
- Privacy-safe classroom receipts (`word-quest-classroom-receipt` v1) with a nine-field allowlist and a mandatory sentinel regression test.
- Playwright flow `edtech-joy-studio.spec.ts`: 390px import of a pack containing all four mechanics, ≥ 44px targets, no horizontal overflow, zero AI requests, persisted `learningEvents`, Story Codex seal, Adult Three Questions, and an exported + imported receipt with no sentinel text.

### Changed

- Grammar practice stems in the controlled content pack (and any imported pack) never print the inflected answer; the base form or a described cue is supplied instead, and an anti-leakage regression test guards every grammar-form item.
- Battle feedback uses emerald for success and warm amber for repair with a wrench icon and storybook heading; the Continue button is 48px and keeps the E2E-locked `Next Level` label.
- `ParentDashboard` keeps every existing section mounted inside the default Overview tab; Pack Studio and Class Heatmap mount on demand.

### Fixed

- Short word tiles in Spot & Fix and Sentence Builder now meet the 44px minimum width.
- Reviewed pack objectives are no longer re-inferred from generic mechanic instructions such as "One word is wrong…".
- Multi-file classroom receipt import copies the dropped `File` objects before clearing the input, so every valid receipt lands.

### Verification

- `npm run lint`
- `npm test -- --runInBand`
- `npm run test:eval`
- `npm run test:sim`
- `npm run build`
- `npm run test:e2e`

### Known pre-existing observation

- The statically prerendered `/demo` page renders with the settings store's fallback language while a browser with a saved `en` preference hydrates in English, so production logs a React hydration text mismatch (`#418`) and re-renders that tree on the client. This predates this branch, does not affect data or tests, and is recorded here for transparency.

## Unreleased - 2026-07-15

### Added

- Three-stage question generation (`plan -> generate -> critique`) with lexical grounding, source-span validation, bounded repair, and safe local fallback packs.
- Playwright browser E2E for provider failure, fallback mission completion, learning-evidence persistence, and SRS access; the test now runs in CI.
- Seven-axis generated-content evaluation covering structure, answer integrity, grounding, distractors, support, difficulty, and safety while retaining mandatory human review.
- Public-safe synthetic fixtures for prompt, browser, dashboard, mistake, and study-plan tests.
- Report-export threat model, field contract, contributor checklist, and privacy regression tests.

### Changed

- Guardian report exports now contain aggregate evidence and controlled objective categories instead of raw mission, question, mistake, task, or study-source text.
- Live provider tests accept credentials only through explicit environment variables and never inspect browser profiles or local storage.
- Standard missions remain finite; endless wave generation is disabled unless a future explicit mode enables it.

### Fixed

- Malformed planner and critic payloads now degrade safely without crashing or returning an empty mission.
- Deterministically rejected questions are replaced even when a critic passes or returns malformed output.
- Conflicting answer text/index pairs and explicit unsuitable primary-learning content are rejected.

### Verification

- `npm run lint`
- `npm test`
- `npm run build`
- `npm run test:e2e`

## v0.1.0-alpha - 2026-06-07

This OSS Readiness Baseline describes the current open-source application state used for maintainer-support review.

### Added

- Game-based vocabulary battle loop with multiple question modes.
- Local SRS/FSRS review flow powered by `ts-fsrs`.
- Learning event logging for battle, SRS, daily challenge, hints, and session outcomes.
- Mastery engine v1 with skill-level states: `new`, `learning`, `consolidated`, and `mastered`.
- Guardian/teacher-facing dashboard with learning history, weak skills, due-review evidence, study actions, consistency checks, API health, and session recovery status.
- Optional AI-assisted question generation with prompt contracts, mission sanitization, fallback questions, retry/rate-limit handling, and local API metrics.
- Local-first persistence using Dexie/IndexedDB, Zustand persistence, and localStorage recovery snapshots.
- README visuals, screenshots, architecture diagrams, issue templates, PR template, CI, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, and MIT license.

### Verified

- `npm run lint`
- `npm test`
- `npm run build`

### Known Limits

- No production school rollout, cloud sync, class roster management, or account system is claimed.
- No public usage, download, or measured learning-impact metrics are claimed yet.
- AI-generated educational content still requires human review before classroom use.
- The app is local-first and stores learning data in browser-local persistence.
- API keys are configured locally and must not be committed, shared in screenshots, or pasted into issues.

### OSS Maintenance Priorities

- Publish focused issues for tests, privacy hardening, Codex workflows, and first-time contributors.
- Continue splitting large store and UI modules into smaller learning, combat, economy, and reporting boundaries.
- Expand regression coverage for learning-event consistency, prompt contracts, dashboard calculations, and report exports.
- Document AI safety, privacy expectations, and release workflow more explicitly.
