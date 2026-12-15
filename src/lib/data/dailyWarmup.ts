import type { LearningEvent, updateObjectiveMastery } from '@/db/db';
import { hashQuestion } from '@/db/db';
import type { Monster } from '@/store/gameStore';
import { getGremlin, gremlinForObjective, type GremlinProfile } from './gremlins';
import {
    buildLearningEvidenceMetadata,
    evidenceStrengthForAttempt,
    isIndependentEvidence,
    resolveAssessmentRole,
    type EvidenceStrength
} from './learningEvidenceContract';
import { isKnownObjectiveId, type LearningObjectiveId } from './learningObjectives';
import { applyTaskContractToEvidenceStrength, canUpdateObjectiveMastery } from './learningTaskContract';
import { getActiveUnitPack } from './learningRunAdapter';
import { buildMemoryEchoLaunch } from './retentionProbeResolver';
import { STARTER_UNIT_PACKS } from './starterUnitPacks';
import { unitPackToMonsters, type ReviewedUnitPack } from './unitPack';

/**
 * Daily Warm-Up & Memory Quest · Pedagogy V3 / Q04.
 *
 * The legacy `DailyChallenge` served ten generic fallback questions under a 60-second countdown:
 * the timer cut learners off mid-thought, rewarded blind guessing, and wrote `learningEvents` with
 * no objective, family, reviewer, or evidence metadata. This module is the calm replacement's
 * domain layer. It is pure and deterministic: no IndexedDB, storage, or window writes, and the only
 * clock read is the explicit `now` (or `Date.now()` default) of `buildDailyWarmupQueue`.
 *
 *   1. `buildDailyWarmupQueue` — six items (`DAILY_WARMUP_QUESTION_COUNT`): up to two due Memory
 *      Echoes (`buildMemoryEchoLaunch`, zero-support, reviewed `delayed-probe` items) come first,
 *      then reviewed `practice` items fill the rest from the active pack and the built-in starter
 *      chapters. A `dateKey`-seeded Fisher–Yates shuffle plus a seeded objective rotation keeps
 *      every day feeling fresh while a given date always builds the exact same queue. No family,
 *      context, or monster is ever repeated inside one queue, practice items spread across as many
 *      objectives as possible, and unreviewed or non-practice items are never served as practice.
 *
 *   2. `buildDailyWarmupAnswerEvent` — the exact `logLearningEvent` payload for one answer, with the
 *      full `buildLearningEvidenceMetadata` identity and an evidence strength that is *derived*
 *      through the canonical `evidenceStrengthForAttempt` + task-contract gate, never asserted:
 *      an unhinted Memory Echo is `delayed-independent`, an unhinted practice answer is
 *      `independent`, a hinted one is `supported`, and anything the contract refuses to credit
 *      (unreviewed probe, unknown objective, rejected content, practice-only task) stays `no-credit`
 *      or `supported` exactly as the battle would record it. Evidence is never inflated.
 *
 *   3. `buildDailyWarmupMasteryUpdate` — the matching `updateObjectiveMastery` input, so the
 *      `objectiveMastery` ledger (which the Gold Seal ledger reads for `delayedProbeCorrect`) stays
 *      consistent with the `learningEvents` the warm-up writes.
 */

/** A calm ~3-minute daily warm-up, not a frantic drill. */
export const DAILY_WARMUP_QUESTION_COUNT = 6;
/** At most this many due Memory Echoes ride along on one warm-up. */
export const DAILY_WARMUP_MAX_PROBES = 2;

const REVIEWED_STATUSES: ReadonlySet<string> = new Set(['system-reviewed', 'educator-approved', 'educator-edited']);

// --- Options & result types ------------------------------------------------------

export interface DailyWarmupQueueOptions {
    /** `YYYY-MM-DD`. Defaults to `dailyWarmupDateKey(now)`. Seeds the daily rotation. */
    dateKey?: string;
    /** Epoch ms. Defaults to `Date.now()`. Only used to resolve due probes and the default date key. */
    now?: number;
    /** Total items in the queue. Defaults to `DAILY_WARMUP_QUESTION_COUNT`. */
    count?: number;
    /** Most Memory Echoes to include. Defaults to `DAILY_WARMUP_MAX_PROBES` (clamped to `count`). */
    maxProbes?: number;
    /** `undefined` reads the active unit pack; `null` skips it. Mirrors the Memory Echo resolver. */
    activePack?: ReviewedUnitPack | null;
    /** Defaults to every built-in starter chapter. An empty array disables the tier. */
    starterPacks?: readonly ReviewedUnitPack[];
}

export interface DailyWarmupQueue {
    dateKey: string;
    /** Memory Echoes first (most overdue first), then practice items. */
    items: Monster[];
    memoryEchoCount: number;
    practiceCount: number;
    /** Distinct objectives in queue order. */
    objectiveIds: LearningObjectiveId[];
}

export interface DailyWarmupAnswerParams {
    isCorrect: boolean;
    /** The exact option text the learner chose (a wrong option when `isCorrect` is false). */
    selectedAnswer: string;
    hintUsed: boolean;
    /** Wall-clock milliseconds the learner spent on the item before answering. */
    responseTimeMs: number;
}

/** The exact `logLearningEvent` payload for one warm-up answer (no `id`; `timestamp` is added on save). */
export type DailyWarmupAnswerEvent = Omit<LearningEvent, 'id' | 'timestamp'>;
export type DailyWarmupObjectiveMasteryUpdate = Parameters<typeof updateObjectiveMastery>[0];

export interface DailyWarmupEvidence {
    event: DailyWarmupAnswerEvent;
    /** `null` when the item's task contract marks it practice-only or misaligned with its objective. */
    mastery: DailyWarmupObjectiveMasteryUpdate | null;
    evidenceStrength: EvidenceStrength;
}

// --- Small deterministic helpers ---------------------------------------------------

function clampInteger(value: number | undefined, fallback: number, min: number, max: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, Math.floor(value)));
}

/** FNV-1a 32-bit, the same stable hash the evidence contract uses for identities. */
function fnv1a(text: string): number {
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

/** mulberry32: a tiny seeded PRNG so a `dateKey` always yields the same permutation. */
function seededRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function seededShuffle<T>(items: readonly T[], seed: string): T[] {
    const result = [...items];
    const random = seededRandom(fnv1a(seed));
    for (let index = result.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(random() * (index + 1));
        [result[index], result[swap]] = [result[swap], result[index]];
    }
    return result;
}

function unique<T>(values: readonly T[]): T[] {
    const seen = new Set<T>();
    const result: T[] = [];
    values.forEach((value) => {
        if (seen.has(value)) return;
        seen.add(value);
        result.push(value);
    });
    return result;
}

/**
 * `YYYY-MM-DD` for the warm-up day. Deliberately the same UTC-ISO derivation the legacy daily
 * challenge used for its localStorage `date`, so an existing `word-quest-daily-challenge` record
 * written before V3 still matches today.
 */
export function dailyWarmupDateKey(now: number = Date.now()): string {
    const time = Number.isFinite(now) ? now : Date.now();
    return new Date(time).toISOString().split('T')[0];
}

// --- Memory Echo helpers -----------------------------------------------------------

/** True for a zero-support, scheduled retention check (never a practice or transfer item). */
export function isMemoryEchoItem(item: Pick<Monster, 'assessmentRole'>): boolean {
    return item.assessmentRole === 'delayed-probe';
}

/**
 * The Misconception Gremlin behind an item: the authored `gremlinId` when the pack names one,
 * otherwise the Gremlin responsible for the item's objective. `undefined` when neither exists, so
 * a caller never invents a villain.
 */
export function dailyWarmupGremlin(item: Pick<Monster, 'learningObjectiveId'> & { gremlinId?: string }): GremlinProfile | undefined {
    return getGremlin(item.gremlinId) ?? gremlinForObjective(item.learningObjectiveId);
}

// --- Queue builder -----------------------------------------------------------------

function resolveActivePack(options: DailyWarmupQueueOptions): ReviewedUnitPack | null {
    if (options.activePack === undefined) return getActiveUnitPack();
    return options.activePack ?? null;
}

function defaultStarterPacks(): ReviewedUnitPack[] {
    return STARTER_UNIT_PACKS.map((meta) => meta.pack);
}

/** Active pack first, then the starter library, deduplicated by `packId` (an educator's edited copy of a chapter is never shadowed by the stock one). */
function practiceSourcePacks(options: DailyWarmupQueueOptions): ReviewedUnitPack[] {
    const active = resolveActivePack(options);
    const starters = options.starterPacks ?? defaultStarterPacks();
    const seenPackIds = new Set<string>();
    const packs: ReviewedUnitPack[] = [];
    [active, ...starters].forEach((pack) => {
        if (!pack || seenPackIds.has(pack.packId)) return;
        seenPackIds.add(pack.packId);
        packs.push(pack);
    });
    return packs;
}

function isReviewedPracticeItem(item: Monster): boolean {
    return item.assessmentRole === 'practice' && REVIEWED_STATUSES.has(item.reviewerStatus ?? '');
}

function familyKey(item: Monster): string {
    return item.itemFamilyId || `monster:${item.id}`;
}

function contextKey(item: Monster): string {
    return item.contextId || `monster:${item.id}`;
}

/** Tracks every family, context, and monster already in one queue so nothing repeats. */
class QueueUniqueness {
    readonly families = new Set<string>();
    readonly contexts = new Set<string>();
    readonly ids = new Set<number>();

    accepts(item: Monster): boolean {
        return !this.families.has(familyKey(item)) && !this.contexts.has(contextKey(item)) && !this.ids.has(item.id);
    }

    add(item: Monster): void {
        this.families.add(familyKey(item));
        this.contexts.add(contextKey(item));
        this.ids.add(item.id);
    }
}

/**
 * Builds today's calm warm-up: due Memory Echoes first (at most `maxProbes`, each one a reviewed,
 * zero-support `delayed-probe` from `buildMemoryEchoLaunch`), then reviewed `practice` items up to
 * `count`. Pure and deterministic for a given `(events, options)` pair; `dateKey` seeds both the
 * shuffle of the practice pool and the rotation of the objective round-robin, so two different days
 * serve different items in a different order while the same day always rebuilds the same queue.
 *
 * Guarantees: distinct `itemFamilyId`, `contextId`, and monster across the whole queue; practice
 * items cover as many objectives as possible with the objectives already measured by a Memory Echo
 * served last; only reviewed `practice` items are ever served as practice (never a probe, a
 * transfer item, or unreviewed content).
 */
export function buildDailyWarmupQueue(events: LearningEvent[], options: DailyWarmupQueueOptions = {}): DailyWarmupQueue {
    const now = typeof options.now === 'number' && Number.isFinite(options.now) ? options.now : Date.now();
    const dateKey = typeof options.dateKey === 'string' && options.dateKey.trim()
        ? options.dateKey.trim()
        : dailyWarmupDateKey(now);
    const count = clampInteger(options.count, DAILY_WARMUP_QUESTION_COUNT, 0, DAILY_WARMUP_QUESTION_COUNT * 4);
    const maxProbes = Math.min(count, clampInteger(options.maxProbes, DAILY_WARMUP_MAX_PROBES, 0, DAILY_WARMUP_MAX_PROBES * 4));
    const uniqueness = new QueueUniqueness();

    // Step 1 · due Memory Echoes (most overdue first), kept distinct by family, context, and monster.
    const launch = buildMemoryEchoLaunch(Array.isArray(events) ? events : [], {
        now,
        limit: maxProbes,
        activePack: options.activePack,
        starterPacks: options.starterPacks
    });
    const probes: Monster[] = [];
    for (const monster of launch.monsters) {
        if (probes.length >= maxProbes) break;
        if (!uniqueness.accepts(monster)) continue;
        uniqueness.add(monster);
        probes.push(monster);
    }

    // Step 2 · reviewed practice items from the active pack + starter chapters, shuffled by the day.
    const practiceLimit = count - probes.length;
    const pool = practiceSourcePacks(options)
        .flatMap((pack) => unitPackToMonsters(pack))
        .filter(isReviewedPracticeItem);
    const shuffled = seededShuffle(pool, `daily-warmup:${dateKey}`);

    const byObjective = new Map<string, Monster[]>();
    shuffled.forEach((monster) => {
        const key = monster.learningObjectiveId || 'unclassified';
        const list = byObjective.get(key) ?? [];
        list.push(monster);
        byObjective.set(key, list);
    });

    // Rotate the objective order by the day, then serve objectives a Memory Echo already measures
    // last so the practice slots widen the day's skill coverage as much as the pool allows.
    const objectives = Array.from(byObjective.keys());
    const rotation = objectives.length > 0 ? fnv1a(`daily-warmup:objectives:${dateKey}`) % objectives.length : 0;
    const rotated = objectives.slice(rotation).concat(objectives.slice(0, rotation));
    const measuredByProbe = new Set(probes.map((probe) => probe.learningObjectiveId || 'unclassified'));
    const objectiveOrder = rotated.filter((objective) => !measuredByProbe.has(objective)).concat(rotated.filter((objective) => measuredByProbe.has(objective)));

    const practice: Monster[] = [];
    let progressed = true;
    while (practice.length < practiceLimit && progressed) {
        progressed = false;
        for (const objective of objectiveOrder) {
            if (practice.length >= practiceLimit) break;
            const candidates = byObjective.get(objective) ?? [];
            const nextIndex = candidates.findIndex((monster) => uniqueness.accepts(monster));
            if (nextIndex === -1) continue;
            const [chosen] = candidates.splice(nextIndex, 1);
            uniqueness.add(chosen);
            practice.push(chosen);
            progressed = true;
        }
    }

    const items = [...probes, ...practice];
    return {
        dateKey,
        items,
        memoryEchoCount: probes.length,
        practiceCount: practice.length,
        objectiveIds: unique(items.map((item) => item.learningObjectiveId).filter(isKnownObjectiveId))
    };
}

// --- Evidence builder ----------------------------------------------------------------

function sanitizeLatencyMs(responseTimeMs: number): number {
    if (typeof responseTimeMs !== 'number' || !Number.isFinite(responseTimeMs)) return 0;
    return Math.max(0, Math.round(responseTimeMs));
}

/**
 * Everything one warm-up answer writes or claims, derived once so the persisted event, the
 * objective-mastery update, and the learner-facing feedback never disagree:
 *
 *   - Memory Echo (`delayed-probe`) answered without a hint → `delayed-independent`
 *   - practice answered without a hint → `independent`
 *   - practice answered after a hint → `supported`
 *
 * The strength is computed by the canonical `evidenceStrengthForAttempt` and then gated by the
 * item's task contract, so a hinted probe, an unreviewed probe, a rejected item, an unknown
 * objective, or a practice-only task is recorded exactly as the battle would record it — never
 * inflated. The warm-up is a four-option choice interaction, so `mode` is honestly `'choice'`.
 */
export function buildDailyWarmupEvidence(item: Monster, params: DailyWarmupAnswerParams): DailyWarmupEvidence {
    const hintUsed = params.hintUsed === true;
    const latencyMs = sanitizeLatencyMs(params.responseTimeMs);
    const result = params.isCorrect ? 'correct' : 'wrong';
    const assessmentRole = resolveAssessmentRole({
        assessmentRole: item.assessmentRole,
        attemptKind: item.attemptKind,
        isImmediateRepair: item.isImmediateRepair
    });
    const metadata = buildLearningEvidenceMetadata({ ...item, assessmentRole });
    const evidenceStrength = applyTaskContractToEvidenceStrength(
        evidenceStrengthForAttempt({
            learningObjectiveId: item.learningObjectiveId,
            ...metadata,
            supportLevel: item.supportLevel,
            hintUsed
        }),
        item
    );

    const event: DailyWarmupAnswerEvent = {
        eventType: 'answer',
        source: 'daily',
        questionId: item.id,
        questionHash: hashQuestion(item.question),
        skillTag: item.skillTag,
        learningObjectiveId: item.learningObjectiveId,
        objectiveConfidence: item.objectiveConfidence,
        ...metadata,
        evidenceStrength,
        ...(item.learningTask ? { learningTask: item.learningTask } : {}),
        sourceContextSpan: item.sourceContextSpan,
        attemptKind: item.attemptKind,
        supportLevel: item.supportLevel,
        causeTag: item.causeTag,
        // The warm-up always presents the four options as a choice, whatever the authored mode was.
        mode: 'choice',
        result,
        hintUsed,
        latencyMs
    };

    const mastery: DailyWarmupObjectiveMasteryUpdate | null = canUpdateObjectiveMastery(item)
        ? {
            objectiveId: item.learningObjectiveId,
            skillTag: item.skillTag,
            type: item.type,
            question: item.question,
            result,
            mode: 'choice',
            attemptKind: item.attemptKind,
            supportLevel: item.supportLevel,
            hintUsed,
            latencyMs,
            evidenceStrength,
            assessmentRole: metadata.assessmentRole,
            reviewerStatus: metadata.reviewerStatus,
            objectiveClassificationStatus: metadata.objectiveClassificationStatus
        }
        : null;

    return { event, mastery, evidenceStrength };
}

/** The exact `logLearningEvent` payload for one warm-up answer (see `buildDailyWarmupEvidence`). */
export function buildDailyWarmupAnswerEvent(item: Monster, params: DailyWarmupAnswerParams): DailyWarmupAnswerEvent {
    return buildDailyWarmupEvidence(item, params).event;
}

/** The `updateObjectiveMastery` input matching `buildDailyWarmupAnswerEvent`, or `null` when the item is not objective evidence. */
export function buildDailyWarmupMasteryUpdate(item: Monster, params: DailyWarmupAnswerParams): DailyWarmupObjectiveMasteryUpdate | null {
    return buildDailyWarmupEvidence(item, params).mastery;
}

/** Convenience for callers that only need the strength the UI may claim for an answer. */
export function dailyWarmupEvidenceStrength(item: Monster, params: DailyWarmupAnswerParams): EvidenceStrength {
    return buildDailyWarmupEvidence(item, params).evidenceStrength;
}

// --- Session summary ----------------------------------------------------------------

/** One answered warm-up item, as the component records it in memory for the self-paced summary. */
export interface DailyWarmupAnswerRecord {
    item: Monster;
    isCorrect: boolean;
    hintUsed: boolean;
    responseTimeMs: number;
    evidenceStrength: EvidenceStrength;
}

export interface DailyWarmupObjectiveSlice {
    objectiveId: string;
    correct: number;
    total: number;
}

export interface DailyWarmupSummary {
    score: number;
    correct: number;
    total: number;
    /** Keyed by `skillTag`, the shape `logMissionHistory` stores on the history record. */
    skillStats: Record<string, { correct: number; total: number }>;
    /** Per-objective totals in first-answer order, for the learner-facing summary. */
    byObjective: DailyWarmupObjectiveSlice[];
    /** Memory Echoes answered correctly with independent evidence / Memory Echoes answered. */
    memoryEchoCorrect: number;
    memoryEchoTotal: number;
}

/**
 * Running totals for a warm-up. Points keep the legacy reward rule (10 per correct answer, +2 per
 * consecutive correct answer beyond the first) so XP continuity is unchanged; the difference is
 * that nothing about *time* feeds the score anymore. A Memory Echo counts as retained only when it
 * was answered correctly with independent evidence.
 */
export function summarizeDailyWarmupAnswers(answers: readonly DailyWarmupAnswerRecord[]): DailyWarmupSummary {
    let score = 0;
    let correct = 0;
    let streak = 0;
    let memoryEchoCorrect = 0;
    let memoryEchoTotal = 0;
    const skillStats: Record<string, { correct: number; total: number }> = {};
    const byObjective = new Map<string, DailyWarmupObjectiveSlice>();
    answers.forEach((answer) => {
        const skillKey = answer.item.skillTag || `${answer.item.type}_daily`;
        const skill = skillStats[skillKey] ?? { correct: 0, total: 0 };
        skill.total += 1;
        const objectiveKey = answer.item.learningObjectiveId || 'unclassified';
        const objective = byObjective.get(objectiveKey) ?? { objectiveId: objectiveKey, correct: 0, total: 0 };
        objective.total += 1;
        if (answer.isCorrect) {
            correct += 1;
            streak += 1;
            score += 10 + (streak > 1 ? streak * 2 : 0);
            skill.correct += 1;
            objective.correct += 1;
        } else {
            streak = 0;
        }
        skillStats[skillKey] = skill;
        byObjective.set(objectiveKey, objective);
        if (isMemoryEchoItem(answer.item)) {
            memoryEchoTotal += 1;
            if (answer.isCorrect && isIndependentEvidence(answer.evidenceStrength)) memoryEchoCorrect += 1;
        }
    });
    return {
        score,
        correct,
        total: answers.length,
        skillStats,
        byObjective: Array.from(byObjective.values()),
        memoryEchoCorrect,
        memoryEchoTotal
    };
}
