import { detectPassagePrivacyWarning, type PassagePrivacyReason } from './passagePackDrafter';
import { inspectStudioItemForSignOff, isBlockingSignOffCheck, type ItemQualityCheckId } from './educatorSignOff';
import type { ContentReviewerStatus } from './learningEvidenceContract';
import { LEARNING_OBJECTIVES } from './learningObjectives';
import { MEASUREMENT_SLOTS, summarizeOfflineMeasurementCoverage, type OfflineMeasurementCoverage } from './retentionProbeResolver';
import { STARTER_UNIT_PACKS } from './starterUnitPacks';
import { parseUnitPackJson, serializeUnitPack, type QuarantinedItem, type ReviewedUnitPack } from './unitPack';
import {
    escapeJsonPointerToken,
    UnsupportedJsonSchemaKeywordError,
    evaluateJsonSchemaSubset,
    type JsonSchema,
    type JsonSchemaIssue
} from '../jsonSchemaSubset';

/**
 * Pack Validation Report · Open Pedagogy Standards V5 / S01.
 *
 * The pure engine behind `npm run validate:pack` (and of the Jest audit of the built-in library).
 * One call audits a single `.wqpack.json` document through every gate a pack meets on its way to a
 * learner, and returns one deterministic report:
 *
 *  1. **Loader pass** — `parseUnitPackJson`: JSON syntax, format/version, 3–60 items, forbidden
 *     PII/secret keys, answer keys, answer-leaking grammar stems, malformed mechanic payloads,
 *     unreviewed measurement items, per-item quarantine.
 *  2. **Schema pass** (optional, the CLI always supplies it) — structural conformance to
 *     `schemas/wqpack.v1.schema.json` through the zero-dependency evaluator in `jsonSchemaSubset.ts`.
 *  3. **Sign-off pass** — `inspectStudioItemForSignOff` on every surviving item: three blocking
 *     audits (stem leak, hint leak, measurement context) and two advisory ones (bilingual
 *     distractor coaching, Gremlin tag).
 *  4. **Privacy pass** — `detectPassagePrivacyWarning` on every author- or learner-facing text
 *     field, so an e-mail address or phone number is named by its exact JSON Pointer.
 *  5. **Measurement pass** — `summarizeOfflineMeasurementCoverage` over the surviving items:
 *     filled `(objective, slot)` pairs out of 28 (7 objectives × practice / day-1 / day-7 / transfer).
 *
 * `valid` is strict on purpose — it is true only when the document imports with *every* item
 * intact, conforms to the schema, and no blocking sign-off audit fails — because the CLI promises
 * "schema validity and zero answer leaks". Advisory, privacy and loader-fallback findings are
 * warnings: they never veto (a privacy regex can false-positive on a school year, and coaching
 * coverage is an educator's judgement), but `--strict` turns any of them into a failure.
 *
 * Nothing here touches Dexie, React, the filesystem, or the network: the CLI reads files, this
 * module only sees strings. No timestamps, no randomness — the same input is the same report.
 */

export const PACK_VALIDATION_FORMAT = 'word-quest-pack-validation' as const;
export const PACK_VALIDATION_VERSION = 1 as const;
/** 7 canonical objectives × 4 measurement slots (practice, day-1, day-7, transfer). */
export const PACK_MEASUREMENT_SLOT_TOTAL: number = LEARNING_OBJECTIVES.length * MEASUREMENT_SLOTS.length;

export interface PackSignOffIssue {
    itemId: string;
    checkId: ItemQualityCheckId;
    /** Teacher-facing explanation from the sign-off engine. */
    detail: string;
}

export interface PackPrivacyWarning {
    /** RFC 6901 JSON Pointer of the text field inside the document. */
    path: string;
    /** Field name, e.g. `hint` or `interactionPayload.spokenText`. */
    field: string;
    reasons: PassagePrivacyReason[];
}

export interface PackValidationReport {
    /** Where the document came from: `builtin/<packId>` or the path the caller passed. */
    sourceLabel: string;
    /** True only when every hard gate passed (see the module note). */
    valid: boolean;
    packId?: string;
    title?: string;
    /** Items that survived validation (0 when the pack itself was rejected). */
    itemCount: number;
    /** Pack-level loader errors, e.g. `invalid-json`, `unsupported-version`, `unreviewed-measurement-item:3:foo`. */
    errors: string[];
    /** Structural JSON Schema violations as `<json-pointer>: <message>`; empty when no schema was supplied. */
    schemaErrors: string[];
    /** Recoverable loader fallbacks: a dropped malformed payload, dropped coaching entries, a shared context. */
    warnings: string[];
    /** Items the loader removed, with the reason (answer-leaking stem, broken key, …). */
    quarantined: QuarantinedItem[];
    blockingSignOffIssues: PackSignOffIssue[];
    advisorySignOffWarnings: PackSignOffIssue[];
    privacyWarnings: PackPrivacyWarning[];
    /** Coverage of this pack alone (all zeros when the pack was rejected). */
    measurement: OfflineMeasurementCoverage;
    filledMeasurementSlots: number;
    totalMeasurementSlots: number;
    reviewerStatus?: ContentReviewerStatus;
    /** Whether a schema was supplied and evaluated. */
    schemaChecked: boolean;
}

export interface PackValidationOptions {
    /** The parsed `schemas/wqpack.v1.schema.json`; when omitted the schema pass is skipped. */
    schema?: JsonSchema;
}

export interface PackValidationInput {
    rawJson: string;
    sourceLabel: string;
}

export interface PackValidationRun {
    /** True when at least one report was produced and every report is valid. */
    valid: boolean;
    reports: PackValidationReport[];
    /** Coverage across every surviving pack of the run (the 28/28 library audit for `--builtin`). */
    coverage: OfflineMeasurementCoverage;
    /** Advisories + privacy + loader fallbacks, summed over every report. */
    warningCount: number;
}

export interface PackValidationVerdict {
    passed: boolean;
    valid: boolean;
    hardFailureCount: number;
    warningCount: number;
    strict: boolean;
}

// --- Privacy pass ------------------------------------------------------------------------------

const PACK_TEXT_FIELDS = ['title', 'titleZh', 'description'] as const;
const ITEM_TEXT_FIELDS = ['question', 'hint', 'explanation', 'sourceContextSpan', 'correctAnswer'] as const;
/** Text-carrying fields of each mechanic payload (`questionInteractions.ts`). */
const PAYLOAD_TEXT_FIELDS: Readonly<Record<string, readonly string[]>> = {
    'evidence-highlight': ['passageSegments', 'followUpPrompt'],
    'spot-fix': ['tokens', 'correctFix', 'fixOptions'],
    'sentence-build': ['tiles', 'correctOrder', 'distractorTiles'],
    'listen-first': ['spokenText', 'transcriptHint']
};

export interface PackTextSlot {
    path: string;
    field: string;
    text: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Every author- or learner-facing string in a parsed pack document, in document order, with its
 * JSON Pointer. Slugs, enums and ids are deliberately left out: a digit run inside an id is not a
 * contact detail, and a false privacy alarm would teach authors to ignore the real ones.
 */
export function collectPackTextSlots(raw: unknown): PackTextSlot[] {
    const slots: PackTextSlot[] = [];
    if (!isPlainObject(raw)) return slots;
    const push = (path: string, field: string, value: unknown): void => {
        if (typeof value === 'string' && value.length > 0) slots.push({ path, field, text: value });
    };
    PACK_TEXT_FIELDS.forEach((field) => push(`/${field}`, field, raw[field]));
    if (!Array.isArray(raw.items)) return slots;
    raw.items.forEach((item, index) => {
        if (!isPlainObject(item)) return;
        const base = `/items/${index}`;
        ITEM_TEXT_FIELDS.forEach((field) => push(`${base}/${field}`, field, item[field]));
        if (Array.isArray(item.options)) item.options.forEach((option, optionIndex) => push(`${base}/options/${optionIndex}`, 'options', option));
        if (isPlainObject(item.distractorFeedback)) {
            Object.entries(item.distractorFeedback).forEach(([optionText, entry]) => {
                if (!isPlainObject(entry)) return;
                const entryPath = `${base}/distractorFeedback/${escapeJsonPointerToken(optionText)}`;
                push(`${entryPath}/tip`, 'distractorFeedback.tip', entry.tip);
                push(`${entryPath}/tipZh`, 'distractorFeedback.tipZh', entry.tipZh);
            });
        }
        const payload = item.interactionPayload;
        if (!isPlainObject(payload) || typeof payload.kind !== 'string') return;
        const fields = PAYLOAD_TEXT_FIELDS[payload.kind] ?? [];
        fields.forEach((field) => {
            const value = payload[field];
            if (Array.isArray(value)) value.forEach((entry, valueIndex) => push(`${base}/interactionPayload/${field}/${valueIndex}`, `interactionPayload.${field}`, entry));
            else push(`${base}/interactionPayload/${field}`, `interactionPayload.${field}`, value);
        });
    });
    return slots;
}

function scanPrivacy(raw: unknown): PackPrivacyWarning[] {
    const warnings: PackPrivacyWarning[] = [];
    collectPackTextSlots(raw).forEach((slot) => {
        const detection = detectPassagePrivacyWarning(slot.text);
        if (detection.hasWarning) warnings.push({ path: slot.path, field: slot.field, reasons: [...detection.reasons] });
    });
    return warnings;
}

// --- Schema pass -------------------------------------------------------------------------------

function formatSchemaIssue(issue: JsonSchemaIssue): string {
    return `${issue.path || '/'}: ${issue.message}`;
}

// --- Single-pack audit -------------------------------------------------------------------------

interface PackAudit {
    report: PackValidationReport;
    pack?: ReviewedUnitPack;
}

function auditPack(rawJson: string, sourceLabel: string, options: PackValidationOptions): PackAudit {
    const result = parseUnitPackJson(rawJson);

    let parsed: unknown;
    try {
        parsed = JSON.parse(rawJson);
    } catch {
        parsed = undefined;
    }

    const schemaErrors: string[] = [];
    if (options.schema !== undefined && parsed !== undefined) {
        try {
            evaluateJsonSchemaSubset(parsed, options.schema).forEach((issue) => schemaErrors.push(formatSchemaIssue(issue)));
        } catch (error) {
            if (!(error instanceof UnsupportedJsonSchemaKeywordError)) throw error;
            schemaErrors.push(`schema-unsupported-keyword:${error.keyword}@${error.schemaPath}`);
        }
    }

    const privacyWarnings = scanPrivacy(parsed);

    const blockingSignOffIssues: PackSignOffIssue[] = [];
    const advisorySignOffWarnings: PackSignOffIssue[] = [];
    const pack = result.pack;
    pack?.items.forEach((item) => {
        inspectStudioItemForSignOff(item).checks.forEach((check) => {
            if (check.passed) return;
            const issue: PackSignOffIssue = { itemId: item.id, checkId: check.id, detail: check.detail };
            (isBlockingSignOffCheck(check.id) ? blockingSignOffIssues : advisorySignOffWarnings).push(issue);
        });
    });

    const measurement = summarizeOfflineMeasurementCoverage(pack ? [pack] : []);
    const packId = pack?.packId ?? (isPlainObject(parsed) && typeof parsed.packId === 'string' ? parsed.packId : undefined);
    const title = pack?.title ?? (isPlainObject(parsed) && typeof parsed.title === 'string' ? parsed.title : undefined);
    const valid = Boolean(pack)
        && schemaErrors.length === 0
        && result.quarantined.length === 0
        && blockingSignOffIssues.length === 0;

    const report: PackValidationReport = {
        sourceLabel,
        valid,
        ...(packId !== undefined ? { packId } : {}),
        ...(title !== undefined ? { title } : {}),
        itemCount: pack?.items.length ?? 0,
        errors: [...result.errors],
        schemaErrors,
        warnings: [...result.warnings],
        quarantined: result.quarantined.map((entry) => ({ ...entry })),
        blockingSignOffIssues,
        advisorySignOffWarnings,
        privacyWarnings,
        measurement,
        filledMeasurementSlots: PACK_MEASUREMENT_SLOT_TOTAL - measurement.missingSlots.length,
        totalMeasurementSlots: PACK_MEASUREMENT_SLOT_TOTAL,
        ...(pack ? { reviewerStatus: pack.reviewerStatus } : {}),
        schemaChecked: options.schema !== undefined
    };
    return { report, pack };
}

// --- Public API --------------------------------------------------------------------------------

/** Audits one `.wqpack.json` document. Pure and deterministic. */
export function validatePackDocument(rawJson: string, sourceLabel: string, options: PackValidationOptions = {}): PackValidationReport {
    return auditPack(rawJson, sourceLabel, options).report;
}

/** Audits several documents and the combined measurement coverage of every surviving pack. */
export function validatePackDocuments(inputs: readonly PackValidationInput[], options: PackValidationOptions = {}): PackValidationRun {
    const audits = inputs.map((input) => auditPack(input.rawJson, input.sourceLabel, options));
    const reports = audits.map((audit) => audit.report);
    const coverage = summarizeOfflineMeasurementCoverage(audits.flatMap((audit) => (audit.pack ? [audit.pack] : [])));
    const warningCount = reports.reduce((sum, report) => sum + report.warnings.length + report.advisorySignOffWarnings.length + report.privacyWarnings.length, 0);
    return { valid: reports.length > 0 && reports.every((report) => report.valid), reports, coverage, warningCount };
}

/** Label of a built-in chapter in the reports: `builtin/<packId>`. */
export function builtinPackLabel(packId: string): string {
    return `builtin/${packId}`;
}

/** The six built-in chapters exactly as a teacher downloads them (`serializeUnitPack`), in chapter order. */
export function builtinStarterPackInputs(): PackValidationInput[] {
    return STARTER_UNIT_PACKS.map((meta) => ({ rawJson: serializeUnitPack(meta.pack), sourceLabel: builtinPackLabel(meta.pack.packId) }));
}

/** Audits every built-in chapter individually and the combined 28/28 library coverage. */
export function validateBuiltinStarterLibrary(options: PackValidationOptions = {}): { valid: boolean; reports: PackValidationReport[]; libraryCoverage: OfflineMeasurementCoverage } {
    const run = validatePackDocuments(builtinStarterPackInputs(), options);
    return { valid: run.valid, reports: run.reports, libraryCoverage: run.coverage };
}

/** The exit-code rule of the CLI, as one pure function: hard failures always fail, warnings fail only under `strict`. */
export function summarizePackValidation(reports: readonly PackValidationReport[], options: { strict?: boolean } = {}): PackValidationVerdict {
    const valid = reports.length > 0 && reports.every((report) => report.valid);
    const hardFailureCount = reports.reduce(
        (sum, report) => sum + report.errors.length + report.schemaErrors.length + report.quarantined.length + report.blockingSignOffIssues.length,
        0
    );
    const warningCount = reports.reduce(
        (sum, report) => sum + report.warnings.length + report.advisorySignOffWarnings.length + report.privacyWarnings.length,
        0
    );
    const strict = options.strict === true;
    return { passed: valid && (!strict || warningCount === 0), valid, hardFailureCount, warningCount, strict };
}

// --- Markdown ----------------------------------------------------------------------------------

const LOADER_ERROR_HINTS: Readonly<Record<string, string>> = {
    'not-a-string': 'The pack must be a JSON string.',
    'invalid-json': 'The file is not valid JSON.',
    'not-an-object': 'The top-level value must be a single JSON object.',
    'unsupported-format': '"format" must be "word-quest-unit-pack".',
    'unsupported-version': '"version" must be 1.',
    'invalid-pack-id': '"packId" must be 2–64 lowercase letters, digits or hyphens.',
    'invalid-title': '"title" must be 1–120 characters.',
    'invalid-title-zh': '"titleZh" must be 1–120 characters when present.',
    'invalid-description': '"description" must be 1–500 characters when present.',
    'items-not-an-array': '"items" must be an array.',
    'invalid-pack-reviewer-status': '"reviewerStatus" must be unreviewed, system-reviewed, educator-approved or educator-edited.',
    'too-few-valid-items': 'Fewer than 3 items survived validation; fix the quarantined items below.'
};

const LOADER_ERROR_PREFIX_HINTS: ReadonlyArray<readonly [string, string]> = [
    ['too-large', 'The file is larger than the 2 MB cap.'],
    ['too-few-items', 'A pack needs at least 3 items.'],
    ['too-many-items', 'A pack has at most 60 items.'],
    ['forbidden-key', 'Packs never carry contact details or secrets; remove this key.'],
    ['unreviewed-measurement-item', 'A Memory Echo (delayed-probe) or Transfer item must be system-reviewed, educator-approved or educator-edited.']
];

const QUARANTINE_HINTS: Readonly<Record<string, string>> = {
    'malformed-item': 'The entry is not a JSON object.',
    'invalid-item-id': '"id" must be a 2–64 character lowercase slug.',
    'unknown-objective': '"learningObjectiveId" must be one of the seven canonical objectives.',
    'invalid-item-enums': '"type", "questionMode" and "difficulty" must use the allowed values.',
    'invalid-question': '"question" must be 1–500 characters.',
    'invalid-correct-answer': '"correctAnswer" must be 1–120 characters.',
    'invalid-explanation': '"explanation" must be 1–400 characters.',
    'invalid-source-context': '"sourceContextSpan" must be 1–600 characters.',
    'invalid-hint': '"hint" must be 1–200 characters when present.',
    'invalid-options': '"options" must hold exactly four distinct non-empty strings of at most 120 characters.',
    'answer-key-mismatch': '"correctIndex" and "correctAnswer" must name the same option.',
    'invalid-assessment-role': '"assessmentRole" must be practice, delayed-probe or transfer.',
    'invalid-reviewer-status': '"reviewerStatus" is invalid or "rejected".',
    'answer-leaking-stem': 'The grammar-form stem prints its own answer; give the base form in parentheses or a clue instead.',
    'duplicate-item-id': 'Two items share this id; ids must be unique inside a pack.'
};

/** Teacher-facing explanation of a loader error code, or `undefined` when the code is unknown. */
export function hintForLoaderError(code: string): string | undefined {
    if (Object.prototype.hasOwnProperty.call(LOADER_ERROR_HINTS, code)) return LOADER_ERROR_HINTS[code];
    const prefix = LOADER_ERROR_PREFIX_HINTS.find(([candidate]) => code.startsWith(`${candidate}:`));
    return prefix ? prefix[1] : undefined;
}

export function hintForQuarantineReason(reason: string): string | undefined {
    return Object.prototype.hasOwnProperty.call(QUARANTINE_HINTS, reason) ? QUARANTINE_HINTS[reason] : undefined;
}

function withHint(code: string, hint: string | undefined): string {
    return hint ? `\`${code}\` — ${hint}` : `\`${code}\``;
}

function bulletList(lines: string[]): string[] {
    return lines.map((line) => `  - ${line}`);
}

/** Lists at most `limit` entries, then `+N more`, so a sparse pack does not print a 25-slot wall. */
function shortList(entries: readonly string[], limit = 6): string {
    return entries.length > limit ? `${entries.slice(0, limit).join(', ')}, +${entries.length - limit} more` : entries.join(', ');
}

function coverageRows(coverage: OfflineMeasurementCoverage): string[] {
    const header = '| Objective | practice | day-1 | day-7 | transfer | missing |';
    const rows = coverage.objectives.map((entry) => `| ${entry.title} (\`${entry.objectiveId}\`) | ${entry.counts.practice} | ${entry.counts['day-1']} | ${entry.counts['day-7']} | ${entry.counts.transfer} | ${entry.missingSlots.length === 0 ? '—' : entry.missingSlots.join(', ')} |`);
    const totals = coverage.totals;
    return [
        header,
        '|---|---|---|---|---|---|',
        ...rows,
        `| **Totals** | ${totals.practice} | ${totals['day-1']} | ${totals['day-7']} | ${totals.transfer} | ${coverage.missingSlots.length === 0 ? '—' : shortList(coverage.missingSlots.map((slot) => `${slot.objectiveId}/${slot.slot}`))} |`
    ];
}

/**
 * Renders one deterministic Markdown report. The first block is the run summary (counts, combined
 * coverage, verdict); then one section per pack listing only the categories that have findings.
 */
export function formatPackValidationMarkdown(
    reports: readonly PackValidationReport[],
    libraryCoverage?: OfflineMeasurementCoverage,
    options: { strict?: boolean } = {}
): string {
    const verdict = summarizePackValidation(reports, options);
    const validCount = reports.filter((report) => report.valid).length;
    const lines: string[] = ['# Pack Validation Report', ''];
    lines.push(`- packs: ${reports.length} · valid: ${validCount} · invalid: ${reports.length - validCount}`);
    lines.push(`- hard failures: loader errors ${reports.reduce((sum, r) => sum + r.errors.length, 0)} · schema ${reports.reduce((sum, r) => sum + r.schemaErrors.length, 0)} · quarantined items ${reports.reduce((sum, r) => sum + r.quarantined.length, 0)} · blocking sign-off ${reports.reduce((sum, r) => sum + r.blockingSignOffIssues.length, 0)}`);
    lines.push(`- warnings: advisory sign-off ${reports.reduce((sum, r) => sum + r.advisorySignOffWarnings.length, 0)} · privacy ${reports.reduce((sum, r) => sum + r.privacyWarnings.length, 0)} · loader fallback ${reports.reduce((sum, r) => sum + r.warnings.length, 0)}`);
    if (libraryCoverage) {
        const filled = PACK_MEASUREMENT_SLOT_TOTAL - libraryCoverage.missingSlots.length;
        lines.push(`- combined measurement slots: ${filled} / ${PACK_MEASUREMENT_SLOT_TOTAL} (${libraryCoverage.complete ? 'complete' : `missing ${shortList(libraryCoverage.missingSlots.map((slot) => `${slot.objectiveId}/${slot.slot}`))}`}) across ${libraryCoverage.packCount} pack(s)`);
    }
    const result = verdict.passed
        ? `PASS${verdict.strict ? ' (--strict)' : ''}`
        : verdict.valid
            ? `FAIL — ${verdict.warningCount} warning(s) under --strict`
            : `FAIL — ${verdict.hardFailureCount} hard failure(s)${verdict.strict && verdict.warningCount > 0 ? `, ${verdict.warningCount} warning(s) under --strict` : ''}`;
    lines.push(`- result: ${result}`);
    lines.push('');

    reports.forEach((report) => {
        lines.push(`## ${report.valid ? '✓ PASS' : '✗ FAIL'} · ${report.sourceLabel}`);
        if (report.title) lines.push(`- title: ${report.title}`);
        lines.push(`- items: ${report.itemCount}${report.reviewerStatus ? ` · reviewer: ${report.reviewerStatus}` : ''} · measurement slots: ${report.filledMeasurementSlots} / ${report.totalMeasurementSlots}`);
        if (report.errors.length > 0) lines.push(`- loader errors (${report.errors.length})`, ...bulletList(report.errors.map((code) => withHint(code, hintForLoaderError(code)))));
        if (report.schemaErrors.length > 0) lines.push(`- schema violations (${report.schemaErrors.length})`, ...bulletList(report.schemaErrors.map((entry) => `\`${entry}\``)));
        if (report.quarantined.length > 0) {
            lines.push(`- quarantined items (${report.quarantined.length})`, ...bulletList(report.quarantined.map((entry) => withHint(`#${entry.index}${entry.itemId ? ` ${entry.itemId}` : ''}: ${entry.reason}`, hintForQuarantineReason(entry.reason)))));
        }
        if (report.blockingSignOffIssues.length > 0) {
            lines.push(`- blocking sign-off (${report.blockingSignOffIssues.length})`, ...bulletList(report.blockingSignOffIssues.map((issue) => `\`${issue.itemId}\` ${issue.checkId} — ${issue.detail}`)));
        }
        if (report.advisorySignOffWarnings.length > 0) {
            lines.push(`- advisory sign-off (${report.advisorySignOffWarnings.length})`, ...bulletList(report.advisorySignOffWarnings.map((issue) => `\`${issue.itemId}\` ${issue.checkId} — ${issue.detail}`)));
        }
        if (report.privacyWarnings.length > 0) {
            lines.push(`- privacy (${report.privacyWarnings.length})`, ...bulletList(report.privacyWarnings.map((warning) => `\`${warning.path}\` (${warning.field}): ${warning.reasons.join(', ')}`)));
        }
        if (report.warnings.length > 0) lines.push(`- loader fallbacks (${report.warnings.length})`, ...bulletList(report.warnings));
        lines.push('');
    });

    if (libraryCoverage) {
        lines.push('## Combined measurement coverage', '', 'Reviewed items per canonical objective and slot; a Gold Seal needs every slot filled.', '', ...coverageRows(libraryCoverage), '');
    }
    return `${lines.join('\n').trimEnd()}\n`;
}
