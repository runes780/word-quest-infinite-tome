import type { LearningEvent } from '@/db/db';
import { LEARNING_OBJECTIVES, normalizeCauseTag, objectiveTitle, type LearningObjectiveId } from './learningObjectives';
import { getGremlin, gremlinForCauseTag, gremlinName, type GremlinId, type UiLanguage } from './gremlins';
import { dateKeyFromTimestamp, isQualifyingAnswerEvent } from './storyCodex';

/**
 * Privacy-Safe Classroom Receipt (`word-quest-classroom-receipt`).
 *
 * A learner can export a strictly anonymised, per-day aggregate that a teacher
 * drops into the Class Heatmap. The allowlist is the whole contract: counts per
 * objective and evidence strength, a hint count, a canonical cause-tag tally,
 * a date bucket, and an optional pack id. No names, no question text, no source
 * material, no answers, no keys — by construction, not by filtering.
 */

export const CLASSROOM_RECEIPT_FORMAT = 'word-quest-classroom-receipt' as const;
export const CLASSROOM_RECEIPT_VERSION = 1 as const;
export const MAX_RECEIPT_JSON_CHARS = 64 * 1024;
/** Percentages are hidden for any cell (or receipt) with fewer attempts than this. */
export const PRIVACY_FLOOR = 3;

export type ReceiptEvidenceBucket = 'supported' | 'independent' | 'delayed' | 'transfer';

export interface ObjectiveReceiptCounts {
    supported: number;
    independent: number;
    delayed: number;
    transfer: number;
    correct: number;
    total: number;
}

export type ObjectiveReceiptTable = Record<LearningObjectiveId, ObjectiveReceiptCounts>;

export interface ClassroomReceipt {
    format: typeof CLASSROOM_RECEIPT_FORMAT;
    version: typeof CLASSROOM_RECEIPT_VERSION;
    /** Slug of the active unit pack when the learner used one; `null` otherwise. */
    packId: string | null;
    /** Local calendar day the counts belong to, YYYY-MM-DD. */
    dateBucket: string;
    totalAttempts: number;
    hintUsedCount: number;
    objectives: ObjectiveReceiptTable;
    /** Canonical cause tags only (≤ 32 chars, [a-z0-9_:]). */
    causeTagCounts: Record<string, number>;
}

const DATE_BUCKET_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const CAUSE_TAG_REGEX = /^[a-z0-9_:]{1,32}$/;
const PACK_ID_REGEX = /^[a-z0-9][a-z0-9-]{1,63}$/;
/** Pack ids are authored slugs; anything that smells like a credential is dropped, not recorded. */
const SUSPICIOUS_ID_REGEX = /(sk-|key|token|secret|password|bearer)/i;
/** Closed allowlist: a receipt may only tally cause tags the codebase itself defines. */
const ALLOWED_CAUSE_TAGS: ReadonlySet<string> = new Set([
    'tense_confusion',
    'vocab_meaning',
    'distractor_trap',
    'pronoun_reference',
    'inference_gap',
    'spelling_or_form',
    'collocation_mixup',
    'preposition',
    'preposition_place_time',
    'reading_detail',
    'detail'
]);
const RECEIPT_KEYS: ReadonlySet<string> = new Set([
    'format', 'version', 'packId', 'dateBucket', 'totalAttempts', 'hintUsedCount', 'objectives', 'causeTagCounts'
]);
const OBJECTIVE_KEYS: ReadonlySet<string> = new Set(LEARNING_OBJECTIVES.map((objective) => objective.objectiveId));
const COUNT_KEYS: ReadonlyArray<keyof ObjectiveReceiptCounts> = ['supported', 'independent', 'delayed', 'transfer', 'correct', 'total'];
const STRENGTH_TO_BUCKET: Record<string, ReceiptEvidenceBucket> = {
    supported: 'supported',
    independent: 'independent',
    'delayed-independent': 'delayed',
    'transfer-independent': 'transfer'
};

function emptyCounts(): ObjectiveReceiptCounts {
    return { supported: 0, independent: 0, delayed: 0, transfer: 0, correct: 0, total: 0 };
}

export function emptyObjectiveTable(): ObjectiveReceiptTable {
    return LEARNING_OBJECTIVES.reduce((table, objective) => {
        table[objective.objectiveId] = emptyCounts();
        return table;
    }, {} as ObjectiveReceiptTable);
}

function isNonNegativeInteger(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function sanitizePackId(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!PACK_ID_REGEX.test(trimmed) || SUSPICIOUS_ID_REGEX.test(trimmed)) return null;
    return trimmed;
}

/** Canonical cause tag or `undefined` unless it is one of the tags this codebase defines. */
export function sanitizeCauseTag(value?: string | null): string | undefined {
    const normalized = normalizeCauseTag(value);
    if (!normalized || !CAUSE_TAG_REGEX.test(normalized)) return undefined;
    return ALLOWED_CAUSE_TAGS.has(normalized) ? normalized : undefined;
}

// --- Build -------------------------------------------------------------------

export function buildClassroomReceipt(input: {
    events?: readonly LearningEvent[] | null;
    packId?: string | null;
    dateBucket?: string;
    now?: number;
}): ClassroomReceipt {
    const now = typeof input.now === 'number' ? input.now : Date.now();
    const dateBucket = typeof input.dateBucket === 'string' && DATE_BUCKET_REGEX.test(input.dateBucket)
        ? input.dateBucket
        : dateKeyFromTimestamp(now);
    const objectives = emptyObjectiveTable();
    const causeTagCounts: Record<string, number> = {};
    let hintUsedCount = 0;

    (Array.isArray(input.events) ? input.events : []).forEach((event) => {
        if (!isQualifyingAnswerEvent(event)) return;
        if (dateKeyFromTimestamp(event.timestamp) !== dateBucket) return;
        const objectiveId = event.learningObjectiveId as LearningObjectiveId;
        if (!OBJECTIVE_KEYS.has(objectiveId)) return;
        const bucket = STRENGTH_TO_BUCKET[event.evidenceStrength as string];
        if (!bucket) return;

        const counts = objectives[objectiveId];
        counts[bucket] += 1;
        counts.total += 1;
        if (event.result === 'correct') counts.correct += 1;
        if (event.hintUsed) hintUsedCount += 1;

        if (event.result === 'wrong' && event.causeTag) {
            const tag = sanitizeCauseTag(event.causeTag);
            if (tag) causeTagCounts[tag] = (causeTagCounts[tag] ?? 0) + 1;
        }
    });

    const totalAttempts = Object.values(objectives).reduce((sum, counts) => sum + counts.total, 0);
    return {
        format: CLASSROOM_RECEIPT_FORMAT,
        version: CLASSROOM_RECEIPT_VERSION,
        packId: sanitizePackId(input.packId),
        dateBucket,
        totalAttempts,
        hintUsedCount,
        objectives,
        causeTagCounts
    };
}

// --- Validate ----------------------------------------------------------------

export function validateClassroomReceipt(raw: unknown): ClassroomReceipt | undefined {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
    const record = raw as Record<string, unknown>;
    if (Object.keys(record).some((key) => !RECEIPT_KEYS.has(key))) return undefined;
    if (record.format !== CLASSROOM_RECEIPT_FORMAT || record.version !== CLASSROOM_RECEIPT_VERSION) return undefined;
    if (typeof record.dateBucket !== 'string' || !DATE_BUCKET_REGEX.test(record.dateBucket)) return undefined;
    if (!isNonNegativeInteger(record.totalAttempts) || !isNonNegativeInteger(record.hintUsedCount)) return undefined;
    if (record.packId !== null && typeof record.packId !== 'string') return undefined;
    if (!record.objectives || typeof record.objectives !== 'object' || Array.isArray(record.objectives)) return undefined;
    if (!record.causeTagCounts || typeof record.causeTagCounts !== 'object' || Array.isArray(record.causeTagCounts)) return undefined;

    const objectives = emptyObjectiveTable();
    let recomputedTotal = 0;
    for (const [objectiveId, value] of Object.entries(record.objectives as Record<string, unknown>)) {
        if (!OBJECTIVE_KEYS.has(objectiveId) || !value || typeof value !== 'object') return undefined;
        const counts = value as Record<string, unknown>;
        if (Object.keys(counts).some((key) => !COUNT_KEYS.includes(key as keyof ObjectiveReceiptCounts))) return undefined;
        const parsed = emptyCounts();
        for (const key of COUNT_KEYS) {
            if (!isNonNegativeInteger(counts[key])) return undefined;
            parsed[key] = counts[key];
        }
        if (parsed.correct > parsed.total) return undefined;
        if (parsed.supported + parsed.independent + parsed.delayed + parsed.transfer !== parsed.total) return undefined;
        objectives[objectiveId as LearningObjectiveId] = parsed;
        recomputedTotal += parsed.total;
    }
    if (recomputedTotal !== record.totalAttempts) return undefined;

    const causeTagCounts: Record<string, number> = {};
    for (const [tag, value] of Object.entries(record.causeTagCounts as Record<string, unknown>)) {
        if (!ALLOWED_CAUSE_TAGS.has(tag) || !isNonNegativeInteger(value) || value === 0) return undefined;
        causeTagCounts[tag] = value;
    }

    return {
        format: CLASSROOM_RECEIPT_FORMAT,
        version: CLASSROOM_RECEIPT_VERSION,
        packId: sanitizePackId(record.packId),
        dateBucket: record.dateBucket,
        totalAttempts: record.totalAttempts,
        hintUsedCount: record.hintUsedCount,
        objectives,
        causeTagCounts
    };
}

export function serializeClassroomReceipt(receipt: ClassroomReceipt): string {
    return JSON.stringify(receipt, null, 2);
}

export interface ParsedClassroomReceipt {
    receipt?: ClassroomReceipt;
    error?: 'too-large' | 'invalid-json' | 'invalid-receipt';
}

export function parseClassroomReceiptJson(json: string): ParsedClassroomReceipt {
    if (typeof json !== 'string') return { error: 'invalid-json' };
    if (json.length > MAX_RECEIPT_JSON_CHARS) return { error: 'too-large' };
    let parsed: unknown;
    try {
        parsed = JSON.parse(json);
    } catch {
        return { error: 'invalid-json' };
    }
    const receipt = validateClassroomReceipt(parsed);
    return receipt ? { receipt } : { error: 'invalid-receipt' };
}

// --- Aggregate ---------------------------------------------------------------

export interface ObjectiveAggregate {
    objectiveId: LearningObjectiveId;
    title: string;
    titleZh: string;
    supported: number;
    independent: number;
    delayed: number;
    transfer: number;
    correct: number;
    total: number;
    /** Accuracy 0..1, or `null` when `total < PRIVACY_FLOOR` (hidden). */
    accuracy: number | null;
}

export interface GremlinAggregate {
    gremlinId: GremlinId;
    count: number;
}

export interface ClassroomAggregate {
    receiptCount: number;
    totalAttempts: number;
    /** Hint rate 0..1 or `null` when hidden. */
    hintRate: number | null;
    objectives: ObjectiveAggregate[];
    /** Weakest first; only objectives with visible accuracy. */
    weakestObjectives: ObjectiveAggregate[];
    /** Objectives with too little evidence to show a percentage. */
    hiddenObjectives: ObjectiveAggregate[];
    topGremlins: GremlinAggregate[];
    dateBuckets: string[];
}

export function aggregateClassroomReceipts(receipts: readonly ClassroomReceipt[]): ClassroomAggregate {
    const objectives: ObjectiveAggregate[] = LEARNING_OBJECTIVES.map((objective) => ({
        objectiveId: objective.objectiveId,
        title: objective.title,
        titleZh: objective.titleZh,
        supported: 0,
        independent: 0,
        delayed: 0,
        transfer: 0,
        correct: 0,
        total: 0,
        accuracy: null
    }));
    const byObjective = new Map(objectives.map((entry) => [entry.objectiveId, entry]));
    const gremlinCounts: Record<GremlinId, number> = {
        'clock-thief': 0, 'echo-skip': 0, 'signpost': 0, 'mirror-trick': 0, 'fog-clue': 0, 'word-swap': 0
    };
    let totalAttempts = 0;
    let hintUsedCount = 0;
    const dateBuckets = new Set<string>();

    receipts.forEach((receipt) => {
        totalAttempts += receipt.totalAttempts;
        hintUsedCount += receipt.hintUsedCount;
        dateBuckets.add(receipt.dateBucket);
        (Object.keys(receipt.objectives) as LearningObjectiveId[]).forEach((objectiveId) => {
            const counts = receipt.objectives[objectiveId];
            const aggregate = byObjective.get(objectiveId);
            if (!aggregate || !counts) return;
            aggregate.supported += counts.supported;
            aggregate.independent += counts.independent;
            aggregate.delayed += counts.delayed;
            aggregate.transfer += counts.transfer;
            aggregate.correct += counts.correct;
            aggregate.total += counts.total;
        });
        Object.entries(receipt.causeTagCounts).forEach(([tag, count]) => {
            const gremlin = gremlinForCauseTag(tag);
            if (gremlin) gremlinCounts[gremlin.id] += count;
        });
    });

    objectives.forEach((entry) => {
        entry.accuracy = entry.total >= PRIVACY_FLOOR ? entry.correct / entry.total : null;
    });

    const weakestObjectives = objectives
        .filter((entry) => entry.accuracy !== null)
        .sort((a, b) => (a.accuracy as number) - (b.accuracy as number) || b.total - a.total);
    const hiddenObjectives = objectives.filter((entry) => entry.accuracy === null && entry.total > 0);
    const topGremlins = (Object.keys(gremlinCounts) as GremlinId[])
        .map((gremlinId) => ({ gremlinId, count: gremlinCounts[gremlinId] }))
        .filter((entry) => entry.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 3);

    return {
        receiptCount: receipts.length,
        totalAttempts,
        hintRate: totalAttempts >= PRIVACY_FLOOR ? hintUsedCount / totalAttempts : null,
        objectives,
        weakestObjectives,
        hiddenObjectives,
        topGremlins,
        dateBuckets: Array.from(dateBuckets).sort()
    };
}

function percent(value: number): string {
    return `${Math.round(value * 100)}%`;
}

/** Concise, bilingual "Next 5-Minute Lesson Focus" grounded only in aggregate counts. */
export function formatLessonFocus(aggregate: ClassroomAggregate, language: UiLanguage = 'en'): string {
    const isZh = language === 'zh';
    const receipts = aggregate.receiptCount;
    if (receipts === 0) {
        return isZh
            ? '还没有课堂回执。先导入学生导出的匿名回执，再查看班级热力图。'
            : 'No class receipts yet. Import the anonymous receipts your students exported to see the class heatmap.';
    }
    const weakest = aggregate.weakestObjectives[0];
    const topGremlin = aggregate.topGremlins[0];
    const topGremlinProfile = topGremlin ? getGremlin(topGremlin.gremlinId) : undefined;

    const parts: string[] = [];
    if (weakest) {
        parts.push(isZh
            ? `下一步 5 分钟：复习「${weakest.titleZh}」（班级正确率 ${percent(weakest.accuracy as number)}，${weakest.total} 次作答）。`
            : `Next 5 minutes: revisit ${weakest.title} (class accuracy ${percent(weakest.accuracy as number)} across ${weakest.total} attempts).`);
    } else {
        parts.push(isZh
            ? '下一步 5 分钟：先让每位学生完成至少 3 次独立作答，班级百分比才会上线。'
            : 'Next 5 minutes: have every learner complete at least 3 independent attempts so class percentages can appear.');
    }
    if (topGremlinProfile) {
        parts.push(isZh
            ? `最常见的捣蛋鬼是${gremlinName(topGremlinProfile, language)}（${topGremlin.count} 次失误），安排一轮对应的排雷修复。`
            : `The most common Gremlin is the ${gremlinName(topGremlinProfile, language)} (${topGremlin.count} slips); run one matching Spot & Fix round.`);
    }
    if (aggregate.hintRate !== null && aggregate.hintRate > 0.4) {
        parts.push(isZh
            ? `提示使用率偏高（${percent(aggregate.hintRate)}），先用寻证热身再撤掉提示。`
            : `Hint use is high (${percent(aggregate.hintRate)}); warm up with Evidence Highlight before fading clues.`);
    }
    return parts.join(isZh ? '' : ' ');
}

/** Human-readable objective label for tables and briefs. */
export function receiptObjectiveLabel(objectiveId: LearningObjectiveId, language: UiLanguage = 'en'): string {
    return objectiveTitle(objectiveId, language);
}
