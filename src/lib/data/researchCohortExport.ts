import { validateClassroomReceipt, type ClassroomReceipt } from './classroomReceipt';
import { LEARNING_OBJECTIVES, type LearningObjectiveId } from './learningObjectives';

/**
 * IRB-Ready Anonymous Research Cohort Export (`word-quest-cohort-export` v1) · Classroom Ecosystem V4 / R09.
 *
 * Turns a set of validated anonymous `ClassroomReceipt` objects (the same files the Class Heatmap
 * ingests) into one strictly allowlisted cohort table for an IRB-approved pilot or a research partner.
 * The allowlist is the whole contract, exactly like the receipt itself: one row per
 * `(packId, objectiveId)` carrying only aggregate counts, a `YYYY-MM-DD` day-bucket range, and
 * explicit provenance. No names, no device or student ids, no e-mails, no raw timestamps, no
 * question text, no per-student row — by construction, never by filtering.
 *
 * Small-N suppression (`COHORT_MIN_RECEIPTS = 3`) guards both levels:
 *
 *  - the whole export is withheld until at least 3 valid receipts are present; and
 *  - every emitted row aggregates at least 3 *contributing* receipts. A row backed by one or two
 *    receipts is one or two students' data, so it is withheld and only counted
 *    (`withheldRowCount`), never written.
 *
 * Everything here is pure and deterministic: no DOM, no IndexedDB, no clock reads, and the same
 * receipts always produce byte-identical CSV and JSONL regardless of input order.
 */

export const RESEARCH_EXPORT_FORMAT = 'word-quest-cohort-export' as const;
export const RESEARCH_EXPORT_VERSION = 1 as const;
/** Minimum number of anonymous receipts before any cohort table is produced (small-N re-identification guard). */
export const COHORT_MIN_RECEIPTS = 3;

/** Where the exported counts came from. `synthetic-simulation` output must never be presented as learner data. */
export type ResearchDataOrigin = 'real-pilot-anonymous' | 'synthetic-simulation';

/**
 * The exact, fixed column list of the CSV export. Nothing outside this list is ever serialised,
 * and every row object carries exactly these keys.
 */
export const COHORT_CSV_COLUMNS = [
    'exportFormat',
    'exportVersion',
    'dataOrigin',
    'packId',
    'objectiveId',
    'dateBucketStart',
    'dateBucketEnd',
    'receiptCount',
    'totalAttempts',
    'correctCount',
    'supportedCount',
    'independentCount',
    'delayedCount',
    'transferCount',
    'cohortReceiptCount',
    'cohortHintRate',
    'notHighStakesAssessment'
] as const;

export type CohortCsvColumn = (typeof COHORT_CSV_COLUMNS)[number];

export interface CohortObjectiveRow {
    exportFormat: typeof RESEARCH_EXPORT_FORMAT;
    exportVersion: typeof RESEARCH_EXPORT_VERSION;
    dataOrigin: ResearchDataOrigin;
    /** Slug of the unit pack the contributing receipts were earned in; `null` (empty CSV cell) when none was active. */
    packId: string | null;
    objectiveId: LearningObjectiveId;
    /** Earliest local calendar day (`YYYY-MM-DD`) among the contributing receipts. */
    dateBucketStart: string;
    /** Latest local calendar day (`YYYY-MM-DD`) among the contributing receipts. */
    dateBucketEnd: string;
    /** Receipts with at least one attempt on this objective. Always `>= COHORT_MIN_RECEIPTS` on an emitted row. */
    receiptCount: number;
    totalAttempts: number;
    correctCount: number;
    supportedCount: number;
    independentCount: number;
    delayedCount: number;
    transferCount: number;
    /** Valid receipts in the whole export (every row says how big the cohort is). */
    cohortReceiptCount: number;
    /**
     * Hint uses ÷ attempts across the whole export, rounded to 4 decimals. Hints are counted per
     * receipt, not per objective, so this is a cohort figure repeated on every row. `null` (empty
     * cell) when the cohort made fewer than `COHORT_MIN_RECEIPTS` attempts.
     */
    cohortHintRate: number | null;
    notHighStakesAssessment: true;
}

/** Compile-time proof that the CSV column list and the row shape are the same set of keys. */
export type CohortColumnsMatchRow = CohortCsvColumn extends keyof CohortObjectiveRow
    ? keyof CohortObjectiveRow extends CohortCsvColumn
        ? true
        : never
    : never;
export const COHORT_COLUMNS_MATCH_ROW: CohortColumnsMatchRow = true;

export type CohortExportIneligibilityReason = 'below-minimum-cohort' | 'no-row-meets-minimum';

export interface AnonymousCohortExport {
    format: typeof RESEARCH_EXPORT_FORMAT;
    version: typeof RESEARCH_EXPORT_VERSION;
    /** True only when at least one allowlisted row could be emitted. */
    eligible: boolean;
    /** `null` when eligible; otherwise the honest reason nothing was written. */
    reason: CohortExportIneligibilityReason | null;
    minReceipts: number;
    /** Receipts that passed `validateClassroomReceipt`. */
    validReceiptCount: number;
    /** Inputs that failed re-validation (tampered, malformed, or carrying extra keys). Never trusted, never exported. */
    droppedReceiptCount: number;
    /** `(packId, objectiveId)` rows with 1–2 contributing receipts: withheld, only counted. */
    withheldRowCount: number;
    /** Day-bucket range of the whole cohort, or `null` with no valid receipts. */
    dateBucketStart: string | null;
    dateBucketEnd: string | null;
    rows: CohortObjectiveRow[];
    /** RFC 4180 CSV with the allowlisted header, or `''` when nothing is eligible. */
    csv: string;
    /** One JSON object per line (each carrying `dataOrigin` and `notHighStakesAssessment`), or `''`. */
    jsonl: string;
}

export interface BuildAnonymousCohortExportOptions {
    /** Defaults to `'real-pilot-anonymous'`. Pass `'synthetic-simulation'` for any synthetic cohort. */
    dataOrigin?: ResearchDataOrigin;
}

// --- CSV -----------------------------------------------------------------------

const FORMULA_LEAD = /^\s*[=+\-@]/;
const CONTROL_LEAD = /^[\t\r\n]/;
const NEEDS_QUOTES = /[",\r\n]/;

/**
 * One CSV cell: `null` / `undefined` become empty, booleans and numbers are printed, and strings
 * are neutralised against spreadsheet formula injection (a leading `=`, `+`, `-`, `@`, tab, or CR
 * gets a single-quote prefix, OWASP guidance) before RFC 4180 quoting. Every allowlisted column is
 * a slug, a day bucket, or a non-negative integer, so the neutraliser is defence in depth.
 */
export function csvCell(value: string | number | boolean | null | undefined): string {
    if (value === null || value === undefined) return '';
    let text = typeof value === 'string' ? value : String(value);
    if (CONTROL_LEAD.test(text) || FORMULA_LEAD.test(text)) text = `'${text}`;
    return NEEDS_QUOTES.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function cohortRowsToCsv(rows: readonly CohortObjectiveRow[]): string {
    const lines = [COHORT_CSV_COLUMNS.join(',')];
    rows.forEach((row) => {
        lines.push(COHORT_CSV_COLUMNS.map((column) => csvCell(row[column])).join(','));
    });
    return `${lines.join('\r\n')}\r\n`;
}

export function cohortRowsToJsonl(rows: readonly CohortObjectiveRow[]): string {
    return rows.map((row) => JSON.stringify(row)).join('\n');
}

// --- Build ---------------------------------------------------------------------

interface RowGroup {
    packId: string | null;
    objectiveId: LearningObjectiveId;
    receipts: ClassroomReceipt[];
}

function round4(value: number): number {
    return Math.round(value * 10_000) / 10_000;
}

function packSortKey(packId: string | null): string {
    return packId ?? '';
}

/** Plain code-unit comparison (no locale), so the row order is identical in every environment. */
function compareText(a: string, b: string): number {
    return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Builds the allowlisted cohort export from receipts that may come from anywhere (uploaded files,
 * state, a synthetic run). Every input is re-validated through `validateClassroomReceipt`, so a
 * tampered object — including one with hostile extra keys — is dropped rather than trusted.
 */
export function buildAnonymousCohortExport(
    receipts: readonly ClassroomReceipt[],
    options: BuildAnonymousCohortExportOptions = {}
): AnonymousCohortExport {
    const dataOrigin: ResearchDataOrigin = options.dataOrigin === 'synthetic-simulation' ? 'synthetic-simulation' : 'real-pilot-anonymous';
    const input: readonly unknown[] = Array.isArray(receipts) ? receipts : [];
    const valid: ClassroomReceipt[] = [];
    input.forEach((entry) => {
        const receipt = validateClassroomReceipt(entry);
        if (receipt) valid.push(receipt);
    });

    const buckets = valid.map((receipt) => receipt.dateBucket).sort();
    const cohortAttempts = valid.reduce((sum, receipt) => sum + receipt.totalAttempts, 0);
    const cohortHints = valid.reduce((sum, receipt) => sum + receipt.hintUsedCount, 0);
    const cohortHintRate = cohortAttempts >= COHORT_MIN_RECEIPTS ? round4(cohortHints / cohortAttempts) : null;
    const base = {
        format: RESEARCH_EXPORT_FORMAT,
        version: RESEARCH_EXPORT_VERSION,
        minReceipts: COHORT_MIN_RECEIPTS,
        validReceiptCount: valid.length,
        droppedReceiptCount: input.length - valid.length,
        dateBucketStart: buckets[0] ?? null,
        dateBucketEnd: buckets[buckets.length - 1] ?? null
    };

    if (valid.length < COHORT_MIN_RECEIPTS) {
        return {
            ...base,
            eligible: false,
            reason: 'below-minimum-cohort',
            withheldRowCount: 0,
            rows: [],
            csv: '',
            jsonl: ''
        };
    }

    const groups = new Map<string, RowGroup>();
    valid.forEach((receipt) => {
        LEARNING_OBJECTIVES.forEach((objective) => {
            if (receipt.objectives[objective.objectiveId].total <= 0) return;
            const key = `${receipt.packId ?? ''}\u0000${objective.objectiveId}`;
            let group = groups.get(key);
            if (!group) {
                group = { packId: receipt.packId, objectiveId: objective.objectiveId, receipts: [] };
                groups.set(key, group);
            }
            group.receipts.push(receipt);
        });
    });

    const objectiveOrder = new Map(LEARNING_OBJECTIVES.map((objective, index) => [objective.objectiveId, index]));
    const ordered = Array.from(groups.values()).sort((a, b) =>
        compareText(packSortKey(a.packId), packSortKey(b.packId))
        || (objectiveOrder.get(a.objectiveId) ?? 0) - (objectiveOrder.get(b.objectiveId) ?? 0));

    const rows: CohortObjectiveRow[] = [];
    let withheldRowCount = 0;
    ordered.forEach((group) => {
        if (group.receipts.length < COHORT_MIN_RECEIPTS) {
            withheldRowCount += 1;
            return;
        }
        const counts = { supported: 0, independent: 0, delayed: 0, transfer: 0, correct: 0, total: 0 };
        const rowBuckets: string[] = [];
        group.receipts.forEach((receipt) => {
            const entry = receipt.objectives[group.objectiveId];
            counts.supported += entry.supported;
            counts.independent += entry.independent;
            counts.delayed += entry.delayed;
            counts.transfer += entry.transfer;
            counts.correct += entry.correct;
            counts.total += entry.total;
            rowBuckets.push(receipt.dateBucket);
        });
        rowBuckets.sort();
        rows.push({
            exportFormat: RESEARCH_EXPORT_FORMAT,
            exportVersion: RESEARCH_EXPORT_VERSION,
            dataOrigin,
            packId: group.packId,
            objectiveId: group.objectiveId,
            dateBucketStart: rowBuckets[0],
            dateBucketEnd: rowBuckets[rowBuckets.length - 1],
            receiptCount: group.receipts.length,
            totalAttempts: counts.total,
            correctCount: counts.correct,
            supportedCount: counts.supported,
            independentCount: counts.independent,
            delayedCount: counts.delayed,
            transferCount: counts.transfer,
            cohortReceiptCount: valid.length,
            cohortHintRate,
            notHighStakesAssessment: true
        });
    });

    if (rows.length === 0) {
        return {
            ...base,
            eligible: false,
            reason: 'no-row-meets-minimum',
            withheldRowCount,
            rows: [],
            csv: '',
            jsonl: ''
        };
    }

    return {
        ...base,
        eligible: true,
        reason: null,
        withheldRowCount,
        rows,
        csv: cohortRowsToCsv(rows),
        jsonl: `${cohortRowsToJsonl(rows)}\n`
    };
}

/** `cohort-export-2026-12-02` for one day, `cohort-export-2026-11-30_2026-12-02` for a range; no learner identity. */
export function cohortExportFileName(exported: Pick<AnonymousCohortExport, 'dateBucketStart' | 'dateBucketEnd'>, extension: 'csv' | 'jsonl'): string {
    const start = exported.dateBucketStart ?? 'no-date';
    const range = exported.dateBucketEnd && exported.dateBucketEnd !== start ? `${start}_${exported.dateBucketEnd}` : start;
    return `cohort-export-${range}.${extension}`;
}
