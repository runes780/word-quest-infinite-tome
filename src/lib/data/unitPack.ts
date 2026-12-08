import type { Monster } from '@/store/gameStore';
import type {
    AssessmentRole,
    ContentReviewerStatus,
    RetentionProbeStage,
    TransferDistance
} from './learningEvidenceContract';
import {
    OBJECTIVE_CATALOG_VERSION,
    getLearningObjective,
    isKnownObjectiveId,
    type LearningObjectiveId,
    type SupportLevel
} from './learningObjectives';
import { ACTIONS_BY_FACET, type CognitiveAction, type ContextRelation, type EncounterRole, type LearningTaskContract, type TargetFacet } from './learningTaskContract';
import { validateInteractionPayload, type QuestionInteractionPayload } from './questionInteractions';
import { sanitizeDistractorFeedback, type DistractorFeedbackMap } from './distractorFeedback';
import { GRAMMAR_FORM_OBJECTIVE_IDS, questionStemLeaksAnswer } from './controlledContentPack';
import { isGremlinId, type GremlinId } from './gremlins';

/**
 * Reviewed Unit Pack (`.wqpack.json`) — a versioned, privacy-safe, static
 * lesson pack teachers author locally and students import with zero API key.
 *
 * Validation posture:
 *  - Pack-level violations (format, size, PII/secret keys, unreviewed
 *    measurement items) invalidate the whole pack with explicit errors.
 *  - Item-level problems that are safe to isolate (unknown objective, broken
 *    answer key, answer-leaking grammar stem, duplicate id) quarantine just
 *    that item so a teacher can see exactly what to fix.
 *  - A malformed `interactionPayload` degrades gracefully: the item is kept
 *    as a standard question and the payload is dropped, with a warning.
 *  - `distractorFeedback` (diagnostic coaching per wrong option) is rebuilt by
 *    `sanitizeDistractorFeedback`: entries that target the correct answer or a
 *    non-option are dropped with a warning and never reach a learner.
 * Nothing here touches Dexie, React, or the network.
 */

export const UNIT_PACK_FORMAT = 'word-quest-unit-pack' as const;
export const UNIT_PACK_VERSION = 1 as const;
export const MAX_UNIT_PACK_JSON_CHARS = 2 * 1024 * 1024;
export const MIN_PACK_ITEMS = 3;
export const MAX_PACK_ITEMS = 60;

export const UNIT_PACK_FILE_EXTENSION = '.wqpack.json';

const OPTION_COUNT = 4;
const MAX_QUESTION_CHARS = 500;
const MAX_OPTION_CHARS = 120;
const MAX_CONTEXT_CHARS = 600;
const MAX_EXPLANATION_CHARS = 400;
const MAX_HINT_CHARS = 200;
const MAX_TITLE_CHARS = 120;
const MAX_DESCRIPTION_CHARS = 500;
const ID_REGEX = /^[a-z0-9][a-z0-9-]{1,63}$/;

/** Keys that must never appear anywhere in a pack (matched case- and separator-insensitively). */
export const FORBIDDEN_PACK_KEYS: readonly string[] = [
    'apiKey',
    'studentName',
    'email',
    'phone',
    'schoolId',
    'classroomId',
    'password',
    'token',
    'secret',
    'accessToken',
    'refreshToken',
    'guardianPhone',
    'parentPhone',
    'studentEmail',
    'realName',
    'childName'
];
const FORBIDDEN_KEY_SET: ReadonlySet<string> = new Set(FORBIDDEN_PACK_KEYS.map((key) => key.toLowerCase().replace(/[^a-z0-9]/g, '')));

const REVIEWED_STATUSES: ReadonlySet<ContentReviewerStatus> = new Set([
    'system-reviewed',
    'educator-approved',
    'educator-edited'
]);
const AUTHORABLE_ROLES: ReadonlySet<AssessmentRole> = new Set(['practice', 'delayed-probe', 'transfer']);
const MEASUREMENT_ROLES: ReadonlySet<AssessmentRole> = new Set(['delayed-probe', 'transfer']);

export type UnitPackDifficulty = 'easy' | 'medium' | 'hard';
export type UnitPackQuestionMode = 'choice' | 'typing' | 'fill-blank';
export type UnitPackReviewerStatus = ContentReviewerStatus;

export interface UnitPackItem {
    /** Pack-local stable slug; duplicates are quarantined. */
    id: string;
    type: Monster['type'];
    question: string;
    options: string[];
    correctIndex: number;
    correctAnswer: string;
    explanation: string;
    hint?: string;
    skillTag?: string;
    difficulty: UnitPackDifficulty;
    questionMode: UnitPackQuestionMode;
    learningObjectiveId: LearningObjectiveId;
    assessmentRole: AssessmentRole;
    transferDistance: TransferDistance;
    reviewerStatus: ContentReviewerStatus;
    supportLevel: SupportLevel;
    attemptKind: 'practice' | 'review' | 'transfer';
    probeStage?: RetentionProbeStage;
    sourceContextSpan: string;
    itemFamilyId: string;
    contextId: string;
    equivalenceGroup?: string;
    interactionPayload?: QuestionInteractionPayload;
    /** Diagnostic coaching keyed by each wrong option's exact text (never the correct answer). */
    distractorFeedback?: DistractorFeedbackMap;
    gremlinId?: GremlinId;
}

export interface ReviewedUnitPack {
    format: typeof UNIT_PACK_FORMAT;
    version: typeof UNIT_PACK_VERSION;
    packId: string;
    title: string;
    titleZh?: string;
    description?: string;
    gradeBand?: string;
    createdAt: string;
    reviewerStatus: ContentReviewerStatus;
    items: UnitPackItem[];
}

export interface QuarantinedItem {
    index: number;
    itemId?: string;
    reason: string;
}

export interface UnitPackValidationResult {
    valid: boolean;
    /** Present only when `valid`. */
    pack?: ReviewedUnitPack;
    /** Pack-level problems that make the pack invalid. */
    errors: string[];
    /** Recoverable item-level fallbacks (e.g. a dropped malformed interaction payload). */
    warnings: string[];
    /** Items removed from the valid pack, with the reason. */
    quarantined: QuarantinedItem[];
}

export class UnitPackValidationError extends Error {
    readonly result: UnitPackValidationResult;

    constructor(result: UnitPackValidationResult) {
        super(`Invalid unit pack: ${result.errors.join('; ')}`);
        this.name = 'UnitPackValidationError';
        this.result = result;
    }
}

// --- Primitive guards ---

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBoundedText(value: unknown, maxChars: number): value is string {
    return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxChars;
}

function normalizeKey(value: string): string {
    return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findForbiddenKey(value: unknown, path = '$', seen = new Set<unknown>()): { path: string; key: string } | undefined {
    if (!value || typeof value !== 'object' || seen.has(value)) return undefined;
    seen.add(value);
    if (Array.isArray(value)) {
        for (let index = 0; index < value.length; index += 1) {
            const hit = findForbiddenKey(value[index], `${path}[${index}]`, seen);
            if (hit) return hit;
        }
        return undefined;
    }
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
        if (FORBIDDEN_KEY_SET.has(normalizeKey(key))) return { path, key };
        const hit = findForbiddenKey(nested, `${path}.${key}`, seen);
        if (hit) return hit;
    }
    return undefined;
}

function sanitizeOptions(value: unknown): string[] | undefined {
    if (!Array.isArray(value) || value.length !== OPTION_COUNT) return undefined;
    const options = value.map((option) => (typeof option === 'string' ? option.trim() : ''));
    if (options.some((option) => option.length === 0 || option.length > MAX_OPTION_CHARS)) return undefined;
    const unique = new Set(options.map((option) => option.toLowerCase()));
    if (unique.size !== OPTION_COUNT) return undefined;
    return options;
}

function resolveReviewerStatus(value: unknown, fallback: ContentReviewerStatus): ContentReviewerStatus | undefined {
    if (value === undefined) return fallback;
    if (value === 'unreviewed' || value === 'system-reviewed' || value === 'educator-approved' || value === 'educator-edited' || value === 'rejected') {
        return value;
    }
    return undefined;
}

// --- Item normalisation ---

interface NormalizedItem {
    item: UnitPackItem;
    warnings: string[];
}

function normalizeItem(raw: unknown, index: number, packReviewerStatus: ContentReviewerStatus): NormalizedItem | { reason: string; itemId?: string } {
    if (!isPlainObject(raw)) return { reason: 'malformed-item' };
    const itemId = typeof raw.id === 'string' && ID_REGEX.test(raw.id) ? raw.id : undefined;
    if (!itemId) return { reason: 'invalid-item-id', itemId: typeof raw.id === 'string' ? raw.id : undefined };
    if (typeof raw.learningObjectiveId !== 'string' || !isKnownObjectiveId(raw.learningObjectiveId)) return { reason: 'unknown-objective', itemId };

    const type = raw.type === 'vocab' || raw.type === 'grammar' || raw.type === 'reading' ? raw.type : undefined;
    const questionMode = raw.questionMode === 'choice' || raw.questionMode === 'typing' || raw.questionMode === 'fill-blank' ? raw.questionMode : undefined;
    const difficulty = raw.difficulty === 'easy' || raw.difficulty === 'medium' || raw.difficulty === 'hard' ? raw.difficulty : undefined;
    if (!type || !questionMode || !difficulty) return { reason: 'invalid-item-enums', itemId };
    if (!isBoundedText(raw.question, MAX_QUESTION_CHARS)) return { reason: 'invalid-question', itemId };
    if (!isBoundedText(raw.correctAnswer, MAX_OPTION_CHARS)) return { reason: 'invalid-correct-answer', itemId };
    if (!isBoundedText(raw.explanation, MAX_EXPLANATION_CHARS)) return { reason: 'invalid-explanation', itemId };
    if (!isBoundedText(raw.sourceContextSpan, MAX_CONTEXT_CHARS)) return { reason: 'invalid-source-context', itemId };
    if (raw.hint !== undefined && !isBoundedText(raw.hint, MAX_HINT_CHARS)) return { reason: 'invalid-hint', itemId };

    const options = sanitizeOptions(raw.options);
    if (!options) return { reason: 'invalid-options', itemId };
    const correctAnswer = raw.correctAnswer.trim();
    const matchedIndex = typeof raw.correctIndex === 'number' && Number.isInteger(raw.correctIndex) && raw.correctIndex >= 0 && raw.correctIndex < options.length
        ? raw.correctIndex
        : options.findIndex((option) => option.toLowerCase() === correctAnswer.toLowerCase());
    const correctIndex = matchedIndex >= 0 && options[matchedIndex].toLowerCase() === correctAnswer.toLowerCase() ? matchedIndex : -1;
    if (correctIndex < 0) {
        return { reason: 'answer-key-mismatch', itemId };
    }

    // Diagnostic distractor coaching: integrity-guarded per option, so a teacher's slip
    // (feedback on the right answer, or on a word that is not an option) drops that
    // entry with a warning instead of misleading a learner or invalidating the pack.
    const distractorFeedback = sanitizeDistractorFeedback(raw.distractorFeedback, options, options[correctIndex]);

    const assessmentRole: AssessmentRole | undefined = raw.assessmentRole === undefined
        ? 'practice'
        : AUTHORABLE_ROLES.has(raw.assessmentRole as AssessmentRole) ? (raw.assessmentRole as AssessmentRole) : undefined;
    if (!assessmentRole) return { reason: 'invalid-assessment-role', itemId };

    const reviewerStatus = resolveReviewerStatus(raw.reviewerStatus, packReviewerStatus);
    if (!reviewerStatus || reviewerStatus === 'rejected') return { reason: 'invalid-reviewer-status', itemId };

    // Grammar-form stems must not print the answer (T01 anti-leakage contract).
    if (GRAMMAR_FORM_OBJECTIVE_IDS.includes(raw.learningObjectiveId) && questionStemLeaksAnswer(raw.question.trim(), correctAnswer)) {
        return { reason: 'answer-leaking-stem', itemId };
    }

    const warnings: string[] = [];
    let interactionPayload: QuestionInteractionPayload | undefined;
    if (raw.interactionPayload !== undefined) {
        interactionPayload = validateInteractionPayload(raw.interactionPayload);
        if (!interactionPayload) warnings.push(`item ${itemId}: malformed interactionPayload dropped`);
    }
    distractorFeedback.warnings.forEach((warning) => warnings.push(`item ${itemId}: ${warning}`));

    const gremlinId = raw.gremlinId !== undefined && isGremlinId(raw.gremlinId) ? raw.gremlinId : undefined;
    const isMeasurement = MEASUREMENT_ROLES.has(assessmentRole);
    const transferDistance: TransferDistance = assessmentRole === 'transfer'
        ? (raw.transferDistance === 'far' ? 'far' : 'near')
        : 'same-context';
    const probeStage: RetentionProbeStage | undefined = assessmentRole === 'delayed-probe'
        ? (raw.probeStage === 'day-7' ? 'day-7' : 'day-1')
        : undefined;
    const attemptKind: UnitPackItem['attemptKind'] = assessmentRole === 'transfer' ? 'transfer' : assessmentRole === 'delayed-probe' ? 'review' : 'practice';
    const supportLevel: SupportLevel = raw.supportLevel === 0 || raw.supportLevel === 1 || raw.supportLevel === 2 || raw.supportLevel === 3
        ? raw.supportLevel
        : (isMeasurement ? 0 : 1);

    const itemFamilyId = isBoundedText(raw.itemFamilyId, 80) ? raw.itemFamilyId.trim() : `family_${itemId}`;
    const contextId = isBoundedText(raw.contextId, 80) ? raw.contextId.trim() : `${itemFamilyId}_context`;

    const item: UnitPackItem = {
        id: itemId,
        type,
        question: raw.question.trim(),
        options,
        correctIndex,
        correctAnswer: options[correctIndex],
        explanation: raw.explanation.trim(),
        skillTag: isBoundedText(raw.skillTag, 80) ? raw.skillTag.trim() : `${raw.learningObjectiveId}:pack`,
        difficulty,
        questionMode,
        learningObjectiveId: raw.learningObjectiveId,
        assessmentRole,
        transferDistance,
        reviewerStatus,
        supportLevel,
        attemptKind,
        probeStage,
        sourceContextSpan: raw.sourceContextSpan.trim(),
        itemFamilyId,
        contextId,
        equivalenceGroup: isBoundedText(raw.equivalenceGroup, 80) ? raw.equivalenceGroup.trim() : undefined,
        interactionPayload,
        distractorFeedback: distractorFeedback.value,
        gremlinId
    };
    if (isBoundedText(raw.hint, MAX_HINT_CHARS)) item.hint = (raw.hint as string).trim();
    return { item, warnings };
}

// --- Pack validation ---

export function validateUnitPack(raw: unknown): UnitPackValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    const quarantined: QuarantinedItem[] = [];

    if (!isPlainObject(raw)) {
        return { valid: false, errors: ['not-an-object'], warnings, quarantined };
    }
    if (raw.format !== UNIT_PACK_FORMAT) errors.push('unsupported-format');
    if (raw.version !== UNIT_PACK_VERSION) errors.push('unsupported-version');
    if (!isBoundedText(raw.packId, 64) || !ID_REGEX.test(raw.packId.trim())) errors.push('invalid-pack-id');
    if (!isBoundedText(raw.title, MAX_TITLE_CHARS)) errors.push('invalid-title');
    if (raw.titleZh !== undefined && !isBoundedText(raw.titleZh, MAX_TITLE_CHARS)) errors.push('invalid-title-zh');
    if (raw.description !== undefined && !isBoundedText(raw.description, MAX_DESCRIPTION_CHARS)) errors.push('invalid-description');
    if (!Array.isArray(raw.items)) {
        errors.push('items-not-an-array');
        return { valid: false, errors, warnings, quarantined };
    }
    if (raw.items.length < MIN_PACK_ITEMS) errors.push(`too-few-items:${raw.items.length}`);
    if (raw.items.length > MAX_PACK_ITEMS) errors.push(`too-many-items:${raw.items.length}`);

    const forbidden = findForbiddenKey(raw);
    if (forbidden) errors.push(`forbidden-key:${forbidden.key}@${forbidden.path}`);

    const packReviewerStatus = resolveReviewerStatus(raw.reviewerStatus, 'educator-edited');
    if (!packReviewerStatus || packReviewerStatus === 'rejected') errors.push('invalid-pack-reviewer-status');
    const reviewerStatus = packReviewerStatus && packReviewerStatus !== 'rejected' ? packReviewerStatus : 'educator-edited';

    // Measurement integrity is non-negotiable: an unreviewed delayed-probe or
    // transfer item anywhere in the pack invalid the whole pack.
    raw.items.forEach((item, index) => {
        if (!isPlainObject(item)) return;
        const role = item.assessmentRole as AssessmentRole | undefined;
        if (role && MEASUREMENT_ROLES.has(role)) {
            const status = resolveReviewerStatus(item.reviewerStatus, reviewerStatus);
            if (!status || !REVIEWED_STATUSES.has(status)) {
                errors.push(`unreviewed-measurement-item:${index}${typeof item.id === 'string' ? `:${item.id}` : ''}`);
            }
        }
    });

    if (errors.length > 0) return { valid: false, errors, warnings, quarantined };

    const items: UnitPackItem[] = [];
    const seenIds = new Set<string>();
    const seenContextIds = new Set<string>();
    raw.items.forEach((rawItem, index) => {
        const normalized = normalizeItem(rawItem, index, reviewerStatus);
        if ('reason' in normalized) {
            quarantined.push({ index, itemId: normalized.itemId, reason: normalized.reason });
            return;
        }
        if (seenIds.has(normalized.item.id)) {
            quarantined.push({ index, itemId: normalized.item.id, reason: 'duplicate-item-id' });
            return;
        }
        const contextKey = `${normalized.item.learningObjectiveId}:${normalized.item.contextId}`;
        if (seenContextIds.has(contextKey)) {
            // Same context can legitimately host two mechanics (e.g. spot-fix + sentence-build);
            // only flag it so probe selection knows these items are interchangeable.
            warnings.push(`item ${normalized.item.id}: shares contextId ${normalized.item.contextId} with an earlier item`);
        }
        seenIds.add(normalized.item.id);
        seenContextIds.add(contextKey);
        warnings.push(...normalized.warnings);
        items.push(normalized.item);
    });

    if (items.length < MIN_PACK_ITEMS) {
        errors.push(`too-few-valid-items:${items.length}`);
        return { valid: false, errors, warnings, quarantined };
    }

    const createdAt = typeof raw.createdAt === 'string' && !Number.isNaN(Date.parse(raw.createdAt)) ? raw.createdAt : new Date(0).toISOString();
    const pack: ReviewedUnitPack = {
        format: UNIT_PACK_FORMAT,
        version: UNIT_PACK_VERSION,
        packId: (raw.packId as string).trim(),
        title: (raw.title as string).trim(),
        reviewerStatus,
        createdAt,
        items,
        ...(isBoundedText(raw.titleZh, MAX_TITLE_CHARS) ? { titleZh: (raw.titleZh as string).trim() } : {}),
        ...(isBoundedText(raw.description, MAX_DESCRIPTION_CHARS) ? { description: (raw.description as string).trim() } : {}),
        ...(isBoundedText(raw.gradeBand, 64) ? { gradeBand: (raw.gradeBand as string).trim() } : {})
    };
    return { valid: true, pack, errors, warnings, quarantined };
}

export function parseUnitPackJson(json: string): UnitPackValidationResult {
    if (typeof json !== 'string') return { valid: false, errors: ['not-a-string'], warnings: [], quarantined: [] };
    if (json.length > MAX_UNIT_PACK_JSON_CHARS) return { valid: false, errors: [`too-large:${json.length}`], warnings: [], quarantined: [] };
    let parsed: unknown;
    try {
        parsed = JSON.parse(json);
    } catch {
        return { valid: false, errors: ['invalid-json'], warnings: [], quarantined: [] };
    }
    return validateUnitPack(parsed);
}

export interface BuildReviewedUnitPackInput {
    packId: string;
    title: string;
    titleZh?: string;
    description?: string;
    gradeBand?: string;
    reviewerStatus?: ContentReviewerStatus;
    createdAt?: string;
    items: unknown[];
}

/** Builds, validates, and returns a pack; throws `UnitPackValidationError` when the result is not valid. */
export function buildReviewedUnitPack(input: BuildReviewedUnitPackInput): ReviewedUnitPack {
    const result = validateUnitPack({
        format: UNIT_PACK_FORMAT,
        version: UNIT_PACK_VERSION,
        packId: input.packId,
        title: input.title,
        titleZh: input.titleZh,
        description: input.description,
        gradeBand: input.gradeBand,
        reviewerStatus: input.reviewerStatus ?? 'educator-edited',
        createdAt: input.createdAt ?? new Date().toISOString(),
        items: input.items
    });
    if (!result.valid || !result.pack) throw new UnitPackValidationError(result);
    return result.pack;
}

export function serializeUnitPack(pack: ReviewedUnitPack): string {
    return JSON.stringify(pack, null, 2);
}

/** Deterministic 32-bit positive id so a pack item keeps the same numeric `Monster.id` on every import. */
export function stableItemId(packId: string, itemId: string): number {
    const source = `${packId}:${itemId}`;
    let hash = 5381;
    for (let index = 0; index < source.length; index += 1) {
        hash = ((hash << 5) + hash + source.charCodeAt(index)) | 0;
    }
    return Math.abs(hash) || 1;
}

/**
 * Picks the items for one learner-facing session: at most one item per content family
 * (a second exposure of the same target in one sitting is supported practice by the
 * task-contract rule, not new evidence), choosing greedily so the session touches as
 * many different interaction mechanics as possible before repeating one.
 */
export function selectSessionItems<T extends { itemFamilyId?: string; interactionPayload?: QuestionInteractionPayload }>(
    items: readonly T[],
    limit: number
): T[] {
    const byFamily = new Map<string, T[]>();
    items.forEach((item, index) => {
        const family = item.itemFamilyId || `item-${index}`;
        const list = byFamily.get(family) ?? [];
        list.push(item);
        byFamily.set(family, list);
    });
    const mechanicOf = (item: T) => item.interactionPayload?.kind ?? 'standard';
    const chosen: T[] = [];
    const chosenFamilies = new Set<string>();
    const mechanicCounts = new Map<string, number>();

    while (chosen.length < limit) {
        const candidates = Array.from(byFamily.entries())
            .filter(([family]) => !chosenFamilies.has(family))
            .flatMap(([, list]) => list);
        if (candidates.length === 0) break;
        // Consider every item of every remaining family: the one whose mechanic is scarcest so far
        // wins, then author order, so a family that owns both a Spot & Fix and a Sentence Builder
        // item can supply either.
        const best = candidates
            .map((item) => ({
                item,
                score: (mechanicCounts.get(mechanicOf(item)) ?? 0) * 1000 + items.indexOf(item)
            }))
            .reduce((leading, entry) => (entry.score < leading.score ? entry : leading));
        chosen.push(best.item);
        chosenFamilies.add(best.item.itemFamilyId || `item-${items.indexOf(best.item)}`);
        const mechanic = mechanicOf(best.item);
        mechanicCounts.set(mechanic, (mechanicCounts.get(mechanic) ?? 0) + 1);
    }
    return chosen;
}

// --- Task contract (locks the reviewed objective against stem-text re-inference) ---

const FACET_BY_OBJECTIVE_TYPE: Record<'form' | 'meaning' | 'reference' | 'detail' | 'inference', TargetFacet> = {
    form: 'grammar-form',
    meaning: 'vocab-meaning',
    reference: 'pronoun-reference',
    detail: 'reading-detail',
    inference: 'reading-inference'
};

function contractAction(facet: TargetFacet, kind: string | undefined, mode: UnitPackQuestionMode): CognitiveAction {
    const preferred: CognitiveAction[] = kind === 'evidence-highlight'
        ? ['locate-evidence', 'resolve-reference', 'infer', 'evaluate-fit']
        : kind === 'spot-fix'
            ? ['transform-form', 'evaluate-fit', 'recognize-meaning']
            : kind === 'sentence-build'
                ? ['reconstruct', 'transform-form', 'produce']
                : kind === 'listen-first'
                    ? ['retrieve-form', 'recognize-meaning', 'recognize-form']
                    : mode === 'choice'
                        ? ['recognize-form', 'recognize-meaning', 'resolve-reference', 'infer', 'locate-evidence']
                        : ['retrieve-form', 'locate-evidence', 'infer', 'resolve-reference', 'recognize-meaning'];
    const allowed = ACTIONS_BY_FACET[facet];
    return preferred.find((candidate) => allowed.has(candidate)) ?? Array.from(allowed)[0];
}

/**
 * Every reviewed pack item carries a task contract aligned with its objective, so the
 * store's objective canonicaliser locks the reviewed objective instead of re-inferring
 * it from generic mechanic instructions ("One word is wrong…").
 */
export function taskContractForPackItem(item: UnitPackItem): LearningTaskContract {
    const objectiveType = getLearningObjective(item.learningObjectiveId)?.type ?? 'form';
    const facet = FACET_BY_OBJECTIVE_TYPE[objectiveType];
    const contextRelation: ContextRelation = item.assessmentRole === 'transfer'
        ? 'novel-source'
        : item.assessmentRole === 'delayed-probe'
            ? 'varied-source'
            : 'same-source';
    const encounterRole: EncounterRole = item.assessmentRole === 'transfer'
        ? 'boss'
        : item.assessmentRole === 'delayed-probe'
            ? 'scout'
            : 'skirmish';
    return {
        schemaVersion: 1,
        targetFacet: facet,
        cognitiveAction: contractAction(facet, item.interactionPayload?.kind, item.questionMode),
        contextRelation,
        measurementEligibility: 'objective-evidence',
        encounterRole
    };
}

/** A battle-ready monster that remembers which pack item it came from. */
export interface UnitPackMonster extends Monster {
    packItemId: string;
    contentPackId: string;
    contentPackVersion: number;
    gremlinId?: GremlinId;
}

/** Pack provenance a `Monster` carries at runtime. Not part of the base `Monster` type. */
export interface UnitPackProvenance {
    packId?: string;
    packItemId?: string;
}

/** True when the question was authored as a Reviewed Unit Pack item (`.wqpack.json` or the Golden Pack). */
export function hasUnitPackProvenance(question: Monster): boolean {
    const candidate = question as UnitPackProvenance;
    return Boolean(candidate.packItemId || candidate.packId);
}

/**
 * True for a free-play Unit Pack session: at least one authored session item was born from a
 * Reviewed Unit Pack and no Evidence Expedition (`activeLearningRun`) owns the session.
 * Expedition nodes draw pack items too, but they keep their own encounter banner and their own
 * zero-penalty rule, so they are never classified here.
 *
 * Twin Verification Checks (P04) are scheduled mid-session from whichever reviewed pool is
 * active (the pack *or* the controlled content). A twin that happens to come from a pack must
 * not re-classify a standard mission as a pack session halfway through (the HUD would swap and
 * the penalty rule would change mid-run), so twins are ignored for classification. A genuine
 * pack session always keeps its original pack items in the queue, so it is still detected.
 */
export function isUnitPackSession(questions: readonly Monster[], hasActiveLearningRun: boolean): boolean {
    if (hasActiveLearningRun) return false;
    return questions.some((question) => !question.isTwinRepairCheck && hasUnitPackProvenance(question));
}

/** Converts a validated pack into battle-ready monsters without touching persistence. */
export function unitPackToMonsters(pack: ReviewedUnitPack): UnitPackMonster[] {
    return pack.items.map((item) => {
        const monster: UnitPackMonster = {
            id: stableItemId(pack.packId, item.id),
            type: item.type,
            question: item.question,
            options: [...item.options],
            correct_index: item.correctIndex,
            explanation: item.explanation,
            skillTag: item.skillTag ?? `${item.learningObjectiveId}:pack`,
            difficulty: item.difficulty,
            questionMode: item.questionMode,
            correctAnswer: item.correctAnswer,
            learningObjectiveId: item.learningObjectiveId,
            objectiveConfidence: 1,
            objectiveCatalogVersion: OBJECTIVE_CATALOG_VERSION,
            objectiveClassificationStatus: 'canonical',
            evidenceContractVersion: 1,
            itemFamilyId: item.itemFamilyId,
            contextId: item.contextId,
            equivalenceGroup: item.equivalenceGroup,
            assessmentRole: item.assessmentRole,
            transferDistance: item.transferDistance,
            reviewerStatus: item.reviewerStatus,
            supportLevel: item.supportLevel,
            attemptKind: item.attemptKind,
            probeStage: item.probeStage,
            sourceContextSpan: item.sourceContextSpan,
            interactionPayload: item.interactionPayload,
            distractorFeedback: item.distractorFeedback,
            learningTask: taskContractForPackItem(item),
            packItemId: item.id,
            contentPackId: pack.packId,
            contentPackVersion: pack.version
        };
        if (item.hint) monster.hint = item.hint;
        if (item.gremlinId) monster.gremlinId = item.gremlinId;
        return monster;
    });
}
