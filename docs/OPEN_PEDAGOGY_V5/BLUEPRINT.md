# Open Pedagogy Standards & Evaluator Sandbox V5 Blueprint (`feat/open-pedagogy-v5`)

> Stacked on `feat/classroom-ecosystem-v4` (V4 10/10 complete @ `3a3ba2a`: 162 Jest suites / 2,681 tests, 25 E2E passed, 0 lint warnings, 6 chapters / 124 reviewed items / 30 story pages / 28/28 offline Gold-Seal slots).
> Purpose: Turn **Word Quest: Infinite Tome** into an **open, interoperable pedagogy standard** that external teachers, curriculum authors, researchers, and OSS reviewers can validate via CLI, exchange via CSV/Anki safely, and evaluate end-to-end in 60 seconds with zero real student data.

## 6-Task Execution Queue (`S01`–`S06`)

| ID | Wave | Title | Core Outcome |
|---|---|---|---|
| **S01** | W1 · Open Standard | `.wqpack.json` v1 JSON Schema, Spec & Standalone CLI Validator (`npm run validate:pack`) | Formal Draft 2020-12 `schemas/wqpack.v1.schema.json`, concise `docs/WQPACK_SPEC.md`, and zero-dependency Node 24 CLI `scripts/validate-pack.mjs` (`npm run validate:pack`) validating built-in or external `.wqpack.json` packs against `parseUnitPackJson`, `inspectStudioItemForSignOff`, `detectPassagePrivacyWarning`, and `summarizeOfflineMeasurementCoverage`. |
| **S02** | W1 · Interop | Safe CSV & Anki-Compatible TSV Curriculum Interop inside Educator Studio | Pure `packInterop.ts` exporting & importing RFC-4180 CSV and Anki-compatible TSV decks strictly through `validateUnitPack`, `inspectStudioItemForSignOff`, OWASP CSV formula neutralization, and privacy warning checks (never auto-promoting unreviewed rows to measurement roles!) + clean Studio UI controls. |
| **S03** | W2 · 60-Second Evaluator | Interactive Synthetic Evaluator Sandbox (`/demo` Sandbox Drawer / `/sandbox` Entry) | One-click 100%-synthetic evaluator personas (*Day 1 Fresh Desk*, *Day 8 Ready for Gold Seal & 4-Week Digest*, *Classroom 12-Receipt Heatmap & IRB Cohort Export*) clearly stamped `SYNTHETIC DEMO DATA` and cleanly isolated so evaluators experience the entire 4-week loop in 60 seconds without overwriting a real learner's Default Desk. |
| **S04** | W2 · CI & Privacy Budgets | Automated Privacy, Standard & Bundle Budget Guard (`npm run audit:budgets`) | Zero-dependency `scripts/audit-budgets.mjs` verifying: zero unapproved external CDN/analytics/font URLs, strict 8-key `classroomReceipt` allowlist, SW cache policy parity, all 6 built-in chapters passing `validate:pack` & 28/28 Gold-Seal slots, and client JS bundle regression ceilings. |
| **S05** | W3 · Ecosystem Parity | Public `/project` V5 Showcase Parity & Community Pack Authoring Guide | Bring `/project` (`landingI18n.tsx`, `sections.tsx`) up to full V5 parity (PWA, offline QR, educator sign-off, 6 anonymous seats, passage drafter, 4-week digest & Family Note, IRB export, open `.wqpack.json` CLI & Sandbox) with full EN/ZH & WCAG AA, plus concise `CONTRIBUTING.md` pack-authoring guide. |
| **S06** | W3 · Grand Release Gate | V5 Playwright E2E Flows, Full Docs Sync & 9-Command Grand Release Gate | Add `tests/browser/open-pedagogy-v5.spec.ts` (390px, zero AI, full-page light & dark axe), sync all docs (`README`, `ROADMAP`, `TODO`, `CHANGELOG`, `TEACHER_PILOT_HANDBOOK`), and pass the complete 9-command grand release gate. |

## Non-Negotiable Guardrails

- Zero real student PII, zero unapproved external requests, zero new npm dependencies unless strictly justified, zero Dexie schema bumps, and strict honest research boundaries everywhere.
