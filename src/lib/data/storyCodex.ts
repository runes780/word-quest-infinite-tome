import type { LearningEvent, ObjectiveMasteryRecord } from '@/db/db';
import { LEARNING_OBJECTIVES, type LearningObjectiveId } from './learningObjectives';
import { GREMLINS, gremlinForCauseTag, gremlinForObjective, type GremlinId } from './gremlins';

/**
 * Storybook Codex (see docs/GLM_EXECUTION_PACK/01_GAMIFICATION_AND_JOY_DESIGN.md, section 4).
 *
 * Purely cosmetic, evidence-honest collectibles derived from local data that
 * already exists (`learningEvents` + `objectiveMastery`). Nothing here is
 * persisted, nothing feeds back into mastery, and nothing can be farmed by
 * repeating an easy question: seals only rise on the evidence contract's own
 * strength values, Silver needs breadth (distinct items) or a real repair, and
 * Gremlin catches need a real repair success. Gold is never a lifetime badge:
 * it follows the learner's latest Memory Echo or transfer check, so a newer miss
 * calmly steps the seal back until retention is confirmed again.
 */
export type SealTier = 'locked' | 'bronze' | 'silver' | 'gold';

export interface SealEntry {
    objectiveId: LearningObjectiveId;
    tier: SealTier;
    title: string;
    titleZh: string;
    attempts: number;
    correct: number;
    independentCorrect: number;
    /** Distinct items (by `itemFamilyId`, else page identity) answered correctly on the learner's own. */
    distinctIndependentItems: number;
    repairCorrect: number;
    delayedOrTransferCorrect: number;
}

export interface LanternDay {
    /** Local calendar date, YYYY-MM-DD. */
    dateKey: string;
    /** 0 = Sunday … 6 = Saturday (local time). */
    weekdayIndex: number;
    active: boolean;
    attempts: number;
    correct: number;
}

export interface StoryCodexSummary {
    /** One entry per catalog objective, in catalog order. */
    seals: SealEntry[];
    sealsByObjective: Record<LearningObjectiveId, SealTier>;
    gremlinCatches: Record<GremlinId, number>;
    totalCatches: number;
    /** Seven days ending today (oldest first). `active` or `quiet`; never a penalty. */
    lanterns: LanternDay[];
    /** Distinct pages (items) answered correctly with real evidence. */
    restoredPages: number;
    generatedAt: number;
}

const LANTERN_DAYS = 7;

type QualifyingStrength = 'supported' | 'independent' | 'delayed-independent' | 'transfer-independent';

const QUALIFYING_STRENGTHS: ReadonlySet<string> = new Set<QualifyingStrength>([
    'supported',
    'independent',
    'delayed-independent',
    'transfer-independent'
]);
const INDEPENDENT_STRENGTHS: ReadonlySet<string> = new Set(['independent', 'delayed-independent', 'transfer-independent']);
const RETENTION_STRENGTHS: ReadonlySet<string> = new Set(['delayed-independent', 'transfer-independent']);
/** Roles that measure retention: a delayed Memory Echo or a fresh-context transfer check. */
const RETENTION_ROLES: ReadonlySet<string> = new Set(['delayed-probe', 'transfer']);

/** An answer that carries real evidence: not practice-only leakage, not no-credit. */
export function isQualifyingAnswerEvent(event: LearningEvent): boolean {
    return event.eventType === 'answer' && typeof event.evidenceStrength === 'string' && QUALIFYING_STRENGTHS.has(event.evidenceStrength);
}

/** A completed repair: the learner fixed a mistake they had just made. */
export function isRepairSuccessEvent(event: LearningEvent): boolean {
    return event.eventType === 'answer' &&
        event.result === 'correct' &&
        (event.assessmentRole === 'immediate-repair' || event.progressRewardKind === 'repair-success');
}

/** Local calendar key so a learner's "today" follows their own clock. */
export function dateKeyFromTimestamp(timestamp: number): string {
    const date = new Date(timestamp);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function startOfLocalDay(timestamp: number): Date {
    const date = new Date(timestamp);
    date.setHours(0, 0, 0, 0);
    return date;
}

function eventObjectiveId(event: LearningEvent): string | undefined {
    return typeof event.learningObjectiveId === 'string' ? event.learningObjectiveId : undefined;
}

function pageIdentity(event: LearningEvent): string | undefined {
    if (event.questionHash) return `hash:${event.questionHash}`;
    if (typeof event.questionId === 'number') return `id:${event.questionId}`;
    if (event.itemFamilyId && event.contextId) return `item:${event.itemFamilyId}:${event.contextId}`;
    return undefined;
}

/**
 * Identity of the item an independent answer was given on, or `undefined` when the
 * event carries no item identity at all. `itemFamilyId` wins so two variants of the
 * same family count once; otherwise the page identity (`questionHash` / `questionId`)
 * is used. A `contextId` alone names a passage, not an item, so it never counts.
 */
function independentItemIdentity(event: LearningEvent): string | undefined {
    if (event.itemFamilyId) return `family:${event.itemFamilyId}`;
    return pageIdentity(event);
}

/**
 * Counts the distinct items a learner has answered correctly on their own
 * (`independent`, `delayed-independent`, or `transfer-independent`).
 *
 * Anti-farming guard: repeating one question (same `questionHash`) or two variants
 * of one family (same `itemFamilyId`) still counts as a single item, and events with
 * no item identity never count, so anonymous repeats can never inflate this number.
 */
export function distinctIndependentItemCount(events: readonly LearningEvent[]): number {
    const identities = new Set<string>();
    events.forEach((event) => {
        if (event.eventType !== 'answer' || event.result !== 'correct') return;
        if (!INDEPENDENT_STRENGTHS.has(event.evidenceStrength as string)) return;
        const identity = independentItemIdentity(event);
        if (identity) identities.add(identity);
    });
    return identities.size;
}

/**
 * A retention or transfer *check* on the objective: an answer recorded as a delayed probe or a
 * transfer by role or by evidence strength. The latest such check decides whether Gold is still fresh.
 */
export function isRetentionCheckEvent(event: LearningEvent): boolean {
    return RETENTION_ROLES.has(event.assessmentRole as string) || RETENTION_STRENGTHS.has(event.evidenceStrength as string);
}

/**
 * A retention check that confirms Gold: answered correctly, recalled with no hint (`delayed-independent`
 * or `transfer-independent`), and at zero support whenever the event records a support level. A probe
 * answered with a scaffold at hand (`supportLevel` ≥ 1) is supported practice, not a clean confirmation.
 * Events recorded before `supportLevel` existed carry none and are judged on role and strength alone.
 */
export function isPassingRetentionCheck(event: LearningEvent): boolean {
    if (event.result !== 'correct') return false;
    if (!RETENTION_STRENGTHS.has(event.evidenceStrength as string)) return false;
    return event.supportLevel === undefined || event.supportLevel === 0;
}

function eventTimestamp(event: LearningEvent): number {
    return Number.isFinite(event.timestamp) ? event.timestamp : 0;
}

/**
 * True when the learner's most recent retention or transfer check was a miss (Red-Team P1-2 · freshness).
 *
 * Checks are ordered by `timestamp`, never by array order; if several land on the same instant, a miss
 * among them counts as the latest outcome. A check answered correctly but with a hint is *not* a miss:
 * it confirms nothing, so earlier passing evidence may still stand. No check on record is also not a miss.
 */
export function latestRetentionCheckFailed(retentionChecks: readonly LearningEvent[]): boolean {
    if (retentionChecks.length === 0) return false;
    let latestTimestamp = -Infinity;
    for (const event of retentionChecks) latestTimestamp = Math.max(latestTimestamp, eventTimestamp(event));
    return retentionChecks.some((event) => eventTimestamp(event) === latestTimestamp && event.result !== 'correct');
}

export function sealTierForObjective(
    objectiveId: LearningObjectiveId,
    events: readonly LearningEvent[],
    mastery?: ObjectiveMasteryRecord
): SealTier {
    const own = events.filter((event) => isQualifyingAnswerEvent(event) && eventObjectiveId(event) === objectiveId);
    if (own.length === 0) return 'locked';

    const correct = own.filter((event) => event.result === 'correct');
    const independentCorrect = correct.filter((event) => INDEPENDENT_STRENGTHS.has(event.evidenceStrength as string));
    const repairCompleted = own.some((event) => isRepairSuccessEvent(event));
    const distinctIndependentItems = distinctIndependentItemCount(independentCorrect);

    // Gold follows the learner's *latest* retention check, never a lifetime counter (Red-Team P1-2).
    // A passing delayed probe or fresh-context transfer earns Gold; a newer miss calmly steps the seal
    // back to Silver or Bronze until a later check confirms retention again. The mastery record may
    // corroborate retention when no check is on record (pruned or legacy events), but it is a lifetime
    // tally, so it is ignored as soon as the events show a newer miss.
    const retentionChecks = own.filter(isRetentionCheckEvent);
    const retentionFresh = !latestRetentionCheckFailed(retentionChecks);
    const retentionConfirmed = retentionChecks.some(isPassingRetentionCheck);
    const masteryConfirmsRetention = Boolean(mastery && ((mastery.delayedProbeCorrect ?? 0) > 0 || mastery.transferCorrect > 0));
    if (retentionFresh && (retentionConfirmed || masteryConfirmsRetention)) return 'gold';
    // Silver: breadth (two distinct items answered on their own, zero errors needed) OR depth (independent recall plus a completed Gremlin repair).
    if ((independentCorrect.length > 0 && repairCompleted) || distinctIndependentItems >= 2) return 'silver';
    // Bronze: completed supported or independent practice on the objective.
    return 'bronze';
}

export function computeGremlinCatches(events: readonly LearningEvent[]): Record<GremlinId, number> {
    const counts = Object.fromEntries(GREMLINS.map((gremlin) => [gremlin.id, 0])) as Record<GremlinId, number>;
    events.forEach((event) => {
        if (!isRepairSuccessEvent(event)) return;
        const gremlin = gremlinForObjective(eventObjectiveId(event)) ?? gremlinForCauseTag(event.causeTag);
        if (gremlin) counts[gremlin.id] += 1;
    });
    return counts;
}

export function computeWeeklyLanterns(events: readonly LearningEvent[], now: number): LanternDay[] {
    const today = startOfLocalDay(now);
    const buckets = new Map<string, LanternDay>();
    for (let offset = LANTERN_DAYS - 1; offset >= 0; offset -= 1) {
        // Calendar arithmetic (not 24h subtraction) so daylight-saving shifts never skip a day.
        const dayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
        const key = dateKeyFromTimestamp(dayStart.getTime());
        buckets.set(key, { dateKey: key, weekdayIndex: dayStart.getDay(), active: false, attempts: 0, correct: 0 });
    }
    events.forEach((event) => {
        if (!isQualifyingAnswerEvent(event)) return;
        const bucket = buckets.get(dateKeyFromTimestamp(event.timestamp));
        if (!bucket) return;
        bucket.attempts += 1;
        if (event.result === 'correct') bucket.correct += 1;
        bucket.active = true;
    });
    return Array.from(buckets.values());
}

export function deriveStoryCodex(input: {
    mastery?: readonly ObjectiveMasteryRecord[] | null;
    events?: readonly LearningEvent[] | null;
    now?: number;
} = {}): StoryCodexSummary {
    const events = Array.isArray(input.events) ? input.events : [];
    const masteryList = Array.isArray(input.mastery) ? input.mastery : [];
    const now = typeof input.now === 'number' ? input.now : Date.now();

    const seals: SealEntry[] = LEARNING_OBJECTIVES.map((objective) => {
        const own = events.filter((event) => isQualifyingAnswerEvent(event) && eventObjectiveId(event) === objective.objectiveId);
        const correct = own.filter((event) => event.result === 'correct');
        const mastery = masteryList.find((record) => record.objectiveId === objective.objectiveId);
        return {
            objectiveId: objective.objectiveId,
            tier: sealTierForObjective(objective.objectiveId, events, mastery),
            title: objective.title,
            titleZh: objective.titleZh,
            attempts: own.length,
            correct: correct.length,
            independentCorrect: correct.filter((event) => INDEPENDENT_STRENGTHS.has(event.evidenceStrength as string)).length,
            distinctIndependentItems: distinctIndependentItemCount(correct),
            repairCorrect: own.filter((event) => isRepairSuccessEvent(event)).length,
            delayedOrTransferCorrect: correct.filter((event) => RETENTION_STRENGTHS.has(event.evidenceStrength as string)).length
        };
    });

    const gremlinCatches = computeGremlinCatches(events);
    const restoredPages = new Set(
        events
            .filter((event) => isQualifyingAnswerEvent(event) && event.result === 'correct')
            .map(pageIdentity)
            .filter((identity): identity is string => Boolean(identity))
    ).size;

    return {
        seals,
        sealsByObjective: seals.reduce((acc, seal) => {
            acc[seal.objectiveId] = seal.tier;
            return acc;
        }, {} as Record<LearningObjectiveId, SealTier>),
        gremlinCatches,
        totalCatches: Object.values(gremlinCatches).reduce((sum, count) => sum + count, 0),
        lanterns: computeWeeklyLanterns(events, now),
        restoredPages,
        generatedAt: now
    };
}
