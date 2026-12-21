# `.wqpack.json` v1 — Open Pack Specification

A **Reviewed Unit Pack** is a versioned, privacy-safe, static lesson pack: one JSON file a teacher authors locally and a learner imports with zero API key and zero account. This page is the practical specification of the file format for external teachers, curriculum authors and open-source contributors.

- **Machine-readable schema (normative):** [`schemas/wqpack.v1.schema.json`](../schemas/wqpack.v1.schema.json) — JSON Schema Draft 2020-12.
- **Normative loader:** `src/lib/data/unitPack.ts` (`parseUnitPackJson`). It enforces everything the schema cannot express (see [§12](#12-schema-vs-loader-who-enforces-what)).
- **Validator CLI:** `npm run validate:pack` (see [§13](#13-validator-cli)).
- Where this document and the schema disagree, the schema and the loader win — please open an issue.

Everything in a pack is **synthetic, generic or public-domain**. A pack never carries a real student's name, a class or school identifier, a contact detail, a device identifier or a secret (see [§11](#11-privacy-zero-pii)).

## 1. File and size

| Rule | Value |
|---|---|
| File name | `*.wqpack.json` (the extension is a convention; the CLI accepts any path) |
| Encoding | UTF-8, one JSON object |
| Size cap | 2 MB (`MAX_UNIT_PACK_JSON_CHARS`) |
| Items | 3 – 60 per pack |

## 2. Canonical form

The schema describes the **canonical form**: exactly what the app writes when a teacher downloads a pack (`serializeUnitPack`) and what round-trips through import, share links and the Educator Pack Studio. **Write this form.** It is fully explicit, so every consumer can rely on every field being present.

The in-app loader is deliberately more forgiving and fills defaults for a handful of fields (table below). A pack that relies on those defaults still imports, but `npm run validate:pack` reports each missing field as a *schema violation* — add it explicitly rather than relying on the shortcut.

| Field | Loader behaviour when omitted (not canonical) |
|---|---|
| `assessmentRole` | `practice` |
| item `reviewerStatus` | the pack's `reviewerStatus` |
| `transferDistance` | recomputed from the role: `far` only for a transfer item that says `far`, `near` for any other transfer item, `same-context` otherwise |
| `probeStage` | `day-1` for a delayed-probe item that does not say `day-7`; dropped for every other role |
| `supportLevel` | `0` for measurement items, `1` otherwise |
| `attemptKind` | recomputed from the role |
| `skillTag` | `<learningObjectiveId>:pack` |
| `itemFamilyId` | `family_<id>` |
| `contextId` | `<itemFamilyId>_context` |
| `correctIndex` | the option equal to `correctAnswer` (case-insensitive) |
| pack `reviewerStatus` | `educator-edited` |
| pack `createdAt` | the Unix epoch when unparseable — never rely on this |

Unknown keys at the pack or item level are discarded on import (never serialised); the schema rejects them. An unknown `gremlinId` is dropped on import; the schema rejects it. A malformed `interactionPayload` is dropped with a warning and the item falls back to a standard question; the schema rejects it.

## 3. Top-level fields

| Field | Type | Required | Rules |
|---|---|---|---|
| `format` | string | **yes** | constant `"word-quest-unit-pack"` |
| `version` | integer | **yes** | constant `1` |
| `packId` | string | **yes** | `^[a-z0-9][a-z0-9-]{1,63}$` — 2–64 lowercase letters, digits or hyphens, starting with a letter or digit. It is the pack's reference in `#wqpack=` share links: never change it for a published pack. |
| `title` | string | **yes** | 1–120 characters, English |
| `titleZh` | string | no | 1–120 characters, Simplified Chinese |
| `description` | string | no | 1–500 characters |
| `gradeBand` | string | no | 1–64 characters, free text; the built-in chapters use `upper-primary` (Foundations) and `bridge` (lower-secondary, CEFR A2 → B1) |
| `createdAt` | string | **yes** | RFC 3339 date-time, e.g. `"2026-01-05T09:00:00.000Z"` (what `new Date().toISOString()` emits) |
| `reviewerStatus` | string | **yes** | `unreviewed` · `system-reviewed` · `educator-approved` · `educator-edited` — never `rejected`. Also the default for items without their own status. |
| `items` | array | **yes** | 3–60 items, in author order (author order matters: a session takes one item per content family in this order) |

## 4. Item fields

| Field | Type | Required | Rules |
|---|---|---|---|
| `id` | string | **yes** | same slug rule as `packId`; unique inside the pack (duplicates are quarantined) |
| `type` | string | **yes** | `vocab` · `grammar` · `reading` |
| `question` | string | **yes** | 1–500 characters. For a grammar-form objective it must **not** print the answer ([§9](#9-zero-leak-grammar-rules)). |
| `options` | string[4] | **yes** | exactly four distinct options (case-insensitively), each 1–120 characters |
| `correctIndex` | integer | **yes** | 0–3; `options[correctIndex]` must equal `correctAnswer` (case-insensitive) or the item is quarantined (`answer-key-mismatch`) |
| `correctAnswer` | string | **yes** | exact text of the correct option, 1–120 characters |
| `explanation` | string | **yes** | 1–400 characters; name the clue that makes the answer right |
| `hint` | string | no | 1–200 characters; must not print the answer (a **blocking** sign-off check) |
| `skillTag` | string | **yes** | ≤80 characters, fine-grained tag such as `past_tense:regular_ed` |
| `difficulty` | string | **yes** | `easy` · `medium` · `hard` |
| `questionMode` | string | **yes** | `choice` · `typing` · `fill-blank` — how the standard text-only form is answered |
| `learningObjectiveId` | string | **yes** | one of the [seven canonical objectives](#5-the-seven-canonical-learning-objectives); anything else is quarantined (`unknown-objective`) |
| `assessmentRole` | string | **yes** | `practice` · `delayed-probe` · `transfer` ([§10](#10-measurement-roles-and-the-28-slots)). `instruction` and `immediate-repair` are runtime-only and cannot be authored. |
| `transferDistance` | string | **yes** | `near` or `far` for a transfer item; `same-context` for every other role |
| `reviewerStatus` | string | **yes** | as the pack field. A delayed-probe or transfer item **must** be `system-reviewed`, `educator-approved` or `educator-edited`. |
| `supportLevel` | integer | **yes** | 0–3. Measurement items must be `0` (independent) to count as evidence. |
| `attemptKind` | string | **yes** | derived from the role: practice → `practice`, delayed-probe → `review`, transfer → `transfer` |
| `probeStage` | string | delayed-probe only | `day-1` (24 h Memory Echo) · `day-7` (7-day Memory Echo). Must be absent for every other role. |
| `sourceContextSpan` | string | **yes** | 1–600 characters: the grounding sentence or passage the item is drawn from. It contains the real answer and is used for review and repair clozes — never as a stem. |
| `itemFamilyId` | string | **yes** | ≤80 characters: the content family (items testing the same target). A session serves at most one item per family. |
| `contextId` | string | **yes** | ≤80 characters: the context anchor. A measurement item needs a non-empty, distinct context to count as evidence. |
| `equivalenceGroup` | string | no | ≤80 characters: items that test the same target the same way |
| `interactionPayload` | object | no | one of the [four mechanic payloads](#7-the-four-interaction-payloads) |
| `distractorFeedback` | object | no | [diagnostic coaching](#8-distractor-coaching-distractorfeedback) keyed by wrong-option text |
| `gremlinId` | string | no | one of the [six Gremlins](#6-the-six-misconception-gremlins). When absent, the objective's own Gremlin is used. |

## 5. The seven canonical learning objectives

| `learningObjectiveId` | Title | 标题 | Domain | Type | Gremlin | Recommended modes |
|---|---|---|---|---|---|---|
| `present_simple` | Present Simple | 一般现在时 | grammar | form (**zero-leak stem**) | Echo-Skip | choice, fill-blank, typing |
| `past_tense_basic` | Basic Past Tense | 基础过去时 | grammar | form (**zero-leak stem**) | Clock-Thief | choice, fill-blank, typing |
| `vocab_context_meaning` | Vocabulary in Context | 语境词义 | vocab | meaning | Word-Swap | choice, fill-blank, typing |
| `pronoun_reference` | Pronoun Reference | 代词指代 | reading | reference | Mirror-Trick | choice, fill-blank |
| `preposition_place_time` | Place and Time Prepositions | 时间/地点介词 | grammar | form (**zero-leak stem**) | Signpost | choice, fill-blank, typing |
| `reading_detail` | Reading for Details | 阅读细节 | reading | detail | Fog-Clue | choice, fill-blank |
| `reading_inference` | Reading Inference | 阅读推断 | reading | inference | Fog-Clue | choice, fill-blank, typing |

The catalog lives in `src/lib/data/learningObjectives.ts` (`OBJECTIVE_CATALOG_VERSION = 2`). Every converted item also carries a task contract aligned with its objective, so the app never re-infers the objective from the stem text.

## 6. The six Misconception Gremlins

Each Gremlin is a playful character that embodies one real primary-school misconception, so a mistake becomes "the Clock-Thief tricked me" instead of "I am bad at English".

| `gremlinId` | Name | 名称 | Glyph | Objective(s) |
|---|---|---|---|---|
| `clock-thief` | Clock-Thief Gremlin | 时光偷词怪 | `-ed` | `past_tense_basic` |
| `echo-skip` | Echo-Skip Gremlin | 漏音小淘气 | `-s` | `present_simple` |
| `signpost` | Signpost Gremlin | 迷路路标怪 | in/on/at | `preposition_place_time` |
| `mirror-trick` | Mirror-Trick Gremlin | 影子指代怪 | he/she/it | `pronoun_reference` |
| `fog-clue` | Fog-Clue Gremlin | 迷雾线索怪 | `?` | `reading_detail`, `reading_inference` |
| `word-swap` | Word-Swap Gremlin | 换词恶作剧怪 | A↔B | `vocab_context_meaning` |

Registry: `src/lib/data/gremlins.ts` (`GREMLINS`). An item's Gremlin is its own `gremlinId`, else the `gremlinId` of its Spot & Fix payload, else the objective's Gremlin. Every objective has one, so the advisory *Gremlin tag* audit fails only on an unknown id — which the schema already rejects.

## 7. The four interaction payloads

`interactionPayload.kind` selects one mechanic. The standard `question` / `options` key stays valid as the text-only fallback (SRS re-serves, print, accessibility), so a payload is an **alternate renderer**, never a replacement for a self-contained stem. Definitions and bounds: `src/lib/data/questionInteractions.ts`.

| `kind` | Mechanic | Required fields | Optional fields |
|---|---|---|---|
| `evidence-highlight` | Evidence Highlight — tap the proof clue in a passage | `passageSegments` (3–16 strings ≤240), `evidenceIndices` (≥1 unique indices into the segments) | `scaffoldCandidateIndices` (must include every evidence index), `followUpPrompt` (≤200) |
| `spot-fix` | Spot & Fix — catch and fix a Gremlin in a sentence with exactly one bug | `tokens` (3–18 strings ≤240), `bugIndex` (< `tokens.length`), `correctFix` (≤40, different from the buggy token), `fixOptions` (2–4 distinct strings ≤40, one equal to `correctFix`) | `clueIndex` (≠ `bugIndex`), `gremlinId` (one of the six), `allowFreeInput` (boolean) |
| `sentence-build` | Sentence Builder — tap tiles to assemble the sentence | `tiles` (3–12 strings ≤40, shuffled), `correctOrder` (same length as `tiles`; an exact permutation of it) | `lockedPrefixCount` (≤ `tiles − 1`), `distractorTiles` (1–2 strings ≤40, each different from every tile, case- and punctuation-insensitively) |
| `listen-first` | Listen First — hear first; text is an explicit scaffold | `spokenText` (≤400), `transcriptHint` (≤400), `hideTextByDefault` (boolean) | — |

Payload text is English: non-empty, no control characters (tab, line feed and carriage return are allowed), no CJK characters.

## 8. Distractor coaching (`distractorFeedback`)

Generic feedback explains the answer; diagnostic coaching explains why **the chosen wrong option** tempted the learner (`goed` = slapping `-ed` on a shape-shifter). The map is keyed by the exact text of a **wrong** option:

```json
"distractorFeedback": {
  "goed": { "causeTag": "tense_confusion", "tip": "Go is irregular: it shape-shifts to went, never goed.", "tipZh": "go 是不规则动词：变成 went，绝不是 goed。" }
}
```

| Rule | Source |
|---|---|
| Keys must be wrong options. An entry keyed by the correct answer or by a non-option is **dropped with a warning** on import and never reaches a learner. | loader (`sanitizeDistractorFeedback`) |
| Entry shape: `tip` (required, ≤240, single line), `tipZh` (optional), `causeTag` (optional, ≤64). No other keys. | schema |
| The UI falls back to `tip` when `tipZh` is absent. | app |
| Every wrong option should carry **both** `tip` and `tipZh` — the advisory *bilingual coaching* audit reports each uncoached option. | sign-off (advisory) |
| Coaching lives on the in-memory question only: it is never persisted, exported to a report, or written into a receipt. | privacy |

## 9. Zero-leak grammar rules

A stem that prints its answer measures copy-recognition, not production. Two deterministic detectors (the T01 contract, `questionStemLeaksAnswer`): the answer appearing as a standalone word, case-insensitive.

| Rule | Level | Consequence |
|---|---|---|
| For `present_simple`, `past_tense_basic` and `preposition_place_time` the **stem must not contain the answer** (`GRAMMAR_FORM_OBJECTIVE_IDS`). Give the base form in parentheses — `Every morning, Mia ___ (walk) to the library.` — or a clue only. | loader | item quarantined (`answer-leaking-stem`) |
| For any `grammar`-type item the stem must not contain the answer. | sign-off | **blocking** (`no-stem-leak`) |
| The **hint** must not contain the answer, for any objective. Point to the clue instead: `Find the past-time word first.` | sign-off | **blocking** (`no-hint-leak`) |
| `sourceContextSpan` *does* contain the answer by design; it is never shown as a stem. | — | — |
| A Spot & Fix sentence shows the **buggy** token; `correctFix` is the answer and must differ from it. | loader | payload rejected |
| Sentence Builder trap tiles (`distractorTiles`) must never be a word the sentence needs. | loader | payload rejected |

## 10. Measurement roles and the 28 slots

| `assessmentRole` | What it is | Extra requirements |
|---|---|---|
| `practice` | a supported learning item (default) | `transferDistance: "same-context"`, no `probeStage` |
| `delayed-probe` | a **Memory Echo**: the same family re-served 24 h or 7 days later | `probeStage: "day-1"` or `"day-7"`, `transferDistance: "same-context"`, **reviewed**, `supportLevel: 0` to count |
| `transfer` | a **New Story Quest**: the objective in a novel context | `transferDistance: "near"` or `"far"`, no `probeStage`, **reviewed**, `supportLevel: 0` to count |

Gates, in order of severity:

1. **Reviewed measurement items are non-negotiable.** Any delayed-probe or transfer item whose status is `unreviewed` (or `rejected`) invalidates the **whole pack** (`unreviewed-measurement-item:<index>:<id>`). The schema rejects it too. Nothing ever auto-promotes a practice item into a measurement role.
2. **Independent evidence.** A measurement item with `supportLevel` ≠ 0, an empty `contextId`, or a missing/invalid stage or distance fails the **blocking** `measurement-context` audit: it cannot be approved, and `npm run validate:pack` reports it as a hard failure.
3. **Coverage.** Seven objectives × four slots (`practice`, `day-1`, `day-7`, `transfer`) = **28 slots**. `summarizeOfflineMeasurementCoverage` reports, per objective, how many reviewed items fill each slot and which slots are empty. A Gold Seal needs every slot filled; the six built-in chapters together fill **28 / 28**. Coverage is **support evidence, not a high-stakes judgement** of a learner.

## 11. Privacy: zero PII

- Use synthetic, generic or public-domain content only. No real student names, school or class identifiers, parent or guardian contact details, e-mails, phone numbers, API keys, device identifiers, private screenshots or learning reports.
- **Key denylist (loader, whole pack rejected):** any key that looks like — case- and separator-insensitively, at any depth — `apiKey`, `studentName`, `email`, `phone`, `schoolId`, `classroomId`, `password`, `token`, `secret`, `accessToken`, `refreshToken`, `guardianPhone`, `parentPhone`, `studentEmail`, `realName`, `childName`.
- **Text scan (CLI):** every author- or learner-facing text field is scanned for e-mail addresses and phone-number shapes (`detectPassagePrivacyWarning`) and each hit is reported with its JSON Pointer. It is a **warning**, never a hard error, because the pattern can false-positive on a digit run such as a school year; `--strict` turns it into a failure. Fix every hit anyway.
- The CLI runs entirely on your machine: it reads only the files you pass plus the schema, and writes only to stdout and stderr.

## 12. Schema vs loader: who enforces what

The schema is structural and can be checked by any Draft 2020-12 validator (VS Code, CI). These rules need the loader and are enforced by `npm run validate:pack` and by import:

options distinct case-insensitively · `correctIndex` ↔ `correctAnswer` agreement · coaching keys must be wrong options · evidence indices in range and candidates ⊇ evidence · `fixOptions` contains `correctFix` and the fix differs from the bug · `correctOrder` is a permutation of `tiles` · trap tiles differ from every tile · clue index ≠ bug index · answer-leaking stems · forbidden keys at any depth · reviewed measurement items · `rejected` items and runtime-only roles quarantined · duplicates quarantined · item count after quarantine ≥ 3.

## 13. Validator CLI

```bash
npm run validate:pack -- --builtin                         # all 6 built-in chapters + combined 28/28 coverage
npm run validate:pack -- path/to/pack.wqpack.json [more…]  # one or more external packs
npm run validate:pack -- --builtin extra.wqpack.json       # both, in that order
npm run validate:pack -- … --json                          # machine-readable JSON for CI
npm run validate:pack -- … --strict                        # also fail on any warning
npm run validate:pack -- --help                            # usage, exit 0
```

Zero new npm dependencies: the CLI imports the app's TypeScript sources directly through the Node loader hook in `scripts/lib/` (Node ≥ 24, the `typescript` already in `devDependencies`). What one run checks, per pack:

| Pass | Checks | Fails the run? |
|---|---|---|
| Schema | structural conformance to `schemas/wqpack.v1.schema.json` | **yes** |
| Loader | `parseUnitPackJson`: JSON syntax, format/version, 3–60 items, forbidden keys, answer keys, answer-leaking stems, reviewed measurement items; **every quarantined item** | **yes** |
| Sign-off | the five educator audits: `no-stem-leak`, `no-hint-leak`, `measurement-context` | **yes** (blocking) |
| Sign-off | `distractor-coaching` (bilingual tip on every wrong option), `gremlin-tagged` | only with `--strict` |
| Privacy | e-mail / phone shapes in every text field | only with `--strict` |
| Loader fallbacks | dropped malformed payload, dropped coaching entry, shared `contextId` | only with `--strict` |
| Measurement | filled `(objective, slot)` pairs out of 28, per pack and combined | reported |

A pack is `valid` only when it imports with every item intact, conforms to the schema and has no blocking sign-off issue. Exit codes: **0** every pack valid (and zero warnings under `--strict`) · **1** validation failure · **2** usage error or unreadable file. `--json` prints `{ format, version, schema, strict, passed, valid, hardFailureCount, warningCount, packCount, coverage, reports[] }` with no timestamp, so the output is deterministic and diffable in CI.

Editor validation (VS Code, `.vscode/settings.json`):

```jsonc
{
  "json.schemas": [
    { "fileMatch": ["*.wqpack.json"], "url": "./schemas/wqpack.v1.schema.json" }
  ]
}
```

## 14. Minimal valid example (synthetic)

Three items — the minimum — covering a standard choice item with coaching, a Spot & Fix item and a reviewed, independent Memory Echo. Every person and event is invented. Save as `example.wqpack.json` and run `npm run validate:pack -- example.wqpack.json --strict` (exit 0).

```json
{
  "format": "word-quest-unit-pack",
  "version": 1,
  "packId": "example-synthetic-lesson",
  "title": "Weekend Past Tense: A Minimal Example",
  "titleZh": "周末过去时：最小示例",
  "description": "A synthetic three-item example for the .wqpack.json v1 specification. Every person and event is invented.",
  "gradeBand": "upper-primary",
  "createdAt": "2026-01-05T09:00:00.000Z",
  "reviewerStatus": "educator-approved",
  "items": [
    {
      "id": "past-visit-choice",
      "type": "grammar",
      "question": "Yesterday, Mia ___ (visit) the museum. Choose the correct past-tense verb.",
      "options": ["visited", "visits", "visit", "visiting"],
      "correctIndex": 0,
      "correctAnswer": "visited",
      "explanation": "Yesterday signals the past, so the verb needs its -ed back.",
      "hint": "Find the past-time word first.",
      "skillTag": "past_tense:regular_ed",
      "difficulty": "easy",
      "questionMode": "choice",
      "learningObjectiveId": "past_tense_basic",
      "assessmentRole": "practice",
      "transferDistance": "same-context",
      "reviewerStatus": "educator-approved",
      "supportLevel": 1,
      "attemptKind": "practice",
      "sourceContextSpan": "Yesterday, Mia visited the museum.",
      "itemFamilyId": "family_past_regular_visit",
      "contextId": "example_past_visit_context",
      "gremlinId": "clock-thief",
      "distractorFeedback": {
        "visits": {
          "causeTag": "tense_confusion",
          "tip": "Visits is the present habit form (Mia visits every day). Yesterday points to the past.",
          "tipZh": "visits 表示日常习惯的现在时（Mia visits every day）。Yesterday 指向过去。"
        },
        "visit": {
          "causeTag": "tense_confusion",
          "tip": "Visit is the base form. Yesterday is a past-time clue, so the verb needs -ed.",
          "tipZh": "visit 是动词原形。Yesterday 是过去时间线索，动词要加 -ed。"
        },
        "visiting": {
          "causeTag": "tense_confusion",
          "tip": "Visiting shows an action happening now (is visiting). Yesterday means it already finished.",
          "tipZh": "visiting 表示正在进行的动作（is visiting）。Yesterday 说明动作已经完成。"
        }
      }
    },
    {
      "id": "present-walk-spot-fix",
      "type": "grammar",
      "question": "Every morning, Leo ___ (walk) to the park. Choose the correct verb form.",
      "options": ["walks", "walk", "walked", "walking"],
      "correctIndex": 0,
      "correctAnswer": "walks",
      "explanation": "Leo is one person (he), so a routine in the present simple needs an -s verb.",
      "hint": "Who does the action: one person, or more than one?",
      "skillTag": "present_simple:daily_routine",
      "difficulty": "easy",
      "questionMode": "typing",
      "learningObjectiveId": "present_simple",
      "assessmentRole": "practice",
      "transferDistance": "same-context",
      "reviewerStatus": "educator-approved",
      "supportLevel": 1,
      "attemptKind": "practice",
      "sourceContextSpan": "Every morning, Leo walks to the park.",
      "itemFamilyId": "family_present_routine_walk",
      "contextId": "example_present_walk_context",
      "gremlinId": "echo-skip",
      "interactionPayload": {
        "kind": "spot-fix",
        "tokens": ["Every", "morning", "Leo", "walk", "to", "the", "park", "."],
        "bugIndex": 3,
        "correctFix": "walks",
        "fixOptions": ["walks", "walk", "walked"],
        "clueIndex": 1,
        "gremlinId": "echo-skip"
      },
      "distractorFeedback": {
        "walk": {
          "causeTag": "spelling_or_form",
          "tip": "Walk is the base form, used with I, you, we and they. Leo is he, so the routine verb needs -s.",
          "tipZh": "walk 是动词原形，和 I、you、we、they 连用。Leo 是 he，日常习惯里的动词要加 -s。"
        },
        "walked": {
          "causeTag": "tense_confusion",
          "tip": "Walked is the past. Every morning describes a routine that is still true, so use the present.",
          "tipZh": "walked 是过去式。Every morning 描述现在仍然存在的习惯，要用一般现在时。"
        },
        "walking": {
          "causeTag": "spelling_or_form",
          "tip": "Walking needs is or was in front of it (is walking). The sentence has neither, so it cannot be the main verb.",
          "tipZh": "walking 前面需要 is 或 was（is walking）。这句话里都没有，所以它不能作主要动词。"
        }
      }
    },
    {
      "id": "past-play-day-1",
      "type": "grammar",
      "question": "Last Saturday, Mia ___ (play) chess with her grandpa. Choose the correct past-tense verb.",
      "options": ["played", "plays", "play", "playing"],
      "correctIndex": 0,
      "correctAnswer": "played",
      "explanation": "Last Saturday signals the past, so the verb needs its -ed back.",
      "skillTag": "past_tense:regular_ed",
      "difficulty": "medium",
      "questionMode": "choice",
      "learningObjectiveId": "past_tense_basic",
      "assessmentRole": "delayed-probe",
      "transferDistance": "same-context",
      "reviewerStatus": "educator-approved",
      "supportLevel": 0,
      "attemptKind": "review",
      "probeStage": "day-1",
      "sourceContextSpan": "Last Saturday, Mia played chess with her grandpa.",
      "itemFamilyId": "family_past_regular_play",
      "contextId": "example_past_play_context",
      "gremlinId": "clock-thief",
      "distractorFeedback": {
        "plays": {
          "causeTag": "tense_confusion",
          "tip": "Plays is the present habit form. Last Saturday is finished, so the verb needs -ed.",
          "tipZh": "plays 表示日常习惯的现在时。Last Saturday 已经结束，动词要加 -ed。"
        },
        "play": {
          "causeTag": "tense_confusion",
          "tip": "Play is the base form. A finished Saturday needs the past form.",
          "tipZh": "play 是动词原形。已经结束的周六需要过去式。"
        },
        "playing": {
          "causeTag": "tense_confusion",
          "tip": "Playing needs was in front of it (was playing). The sentence has only one verb, so it must carry the past itself.",
          "tipZh": "playing 前面需要 was（was playing）。这句话只有一个动词，所以它自己要表示过去。"
        }
      }
    }
  ]
}
```

## 15. CSV & Anki TSV interop (Educator Pack Studio · Open Pedagogy V5 / S02)

Any studio selection exports to a spreadsheet or an Anki deck, and an external CSV or Anki TSV imports back into the studio for editing, sign-off, printing, `#wqpack=` sharing and `.wqpack.json` download. Pure, zero-AI, zero-network engine: `src/lib/data/packInterop.ts`.

**CSV** — RFC 4180 (quoted fields, `""` escapes, embedded newlines, CRLF or LF, optional UTF-8 BOM). The header is matched case-insensitively and trimmed (`Learning Objective ID` → `learningObjectiveId`). Columns, in this order:

```
id,type,learningObjectiveId,question,optionA,optionB,optionC,optionD,correctAnswer,hint,explanation,difficulty,questionMode,skillTag
```

`hint` and `skillTag` are optional columns; every other column is required. Unknown columns are ignored, except a column that claims `assessmentRole`, `reviewerStatus`, `transferDistance`, `probeStage`, `supportLevel` or `attemptKind` (ignored with a warning) or one named like contact details or a secret (`email`, `phone`, `studentName`, `apiKey`… — the file is refused).

**Anki TSV** — Anki 2.1.54+ native directives, one RFC-quoted card per line, plain text only:

```
#separator:tab
#html:false
#columns:Front	Back	Tags
"<stem>\nA) …\nB) …\nC) …\nD) …\nHint: …"	"Answer: <correctAnswer>\nExplanation: <explanation>"	word-quest objective::<id> type::<type> difficulty::<difficulty>
```

A tab-separated table headed by the CSV columns above imports as well. Cards carry no `id`, `skillTag` or `questionMode`, so those are regenerated on import (`anki-<stem-slug>`, `<objective>:pack`, `choice`).

**Guardrails on import (non-negotiable):**

| Rule | Behaviour |
|---|---|
| Never auto-promote | every row becomes `assessmentRole: practice`, `transferDistance: same-context`, `attemptKind: practice`, `reviewerStatus: educator-edited`, `supportLevel: 1` — whatever the file claims; a claim is ignored with a bilingual warning |
| Zero-PII privacy block | `detectPassagePrivacyWarning` on `question`, the four options, `correctAnswer`, `hint`, `explanation`, `skillTag`; **one** e-mail or phone number refuses the whole import (`ok: false`, `items: []`) naming the row, column and match |
| Canonical validation | `validateUnitPack` (unknown objective, duplicate id, answer-key mismatch, answer-leaking stem, length bounds) **and** the blocking `inspectStudioItemForSignOff` audits (stem leak, hint leak); rejected rows are listed with a bilingual reason, advisories (no bilingual coaching yet) are counted |
| Bounds | ≤ 1,000,000 characters, 3–60 rows |

**On export:** every cell that starts with `=`, `+`, `-`, `@` (after optional spaces) or with a tab / CR gets a `'` prefix (OWASP spreadsheet-formula neutralisation), and import reverses exactly that prefix, so a Word-Quest export round-trips byte-for-byte through both formats. Exports carry curriculum items only — never a status, a measurement role, or any student data. A synthetic 4-item sample (`SYNTHETIC_SAMPLE_CSV`) is built into the studio for a one-click trial.
