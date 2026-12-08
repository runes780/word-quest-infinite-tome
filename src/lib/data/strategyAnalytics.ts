import type { LearningEvent } from '@/db/db';
import type { LearningObjectiveId } from './learningObjectives';
import { LINGUISTIC_STRATEGY_IDS, isLinguisticStrategyId, type LinguisticStrategyId } from './linguisticStrategies';
import { isQualifyingAnswerEvent } from './storyCodex';

/**
 * Strategy Independence & Twin-Repair Transfer analytics (Epic Evolution M2 · Pedagogy V2 / P12).
 *
 * Turns the two local-only, non-indexed telemetry fields that P04/P06 wired onto
 * `LearningEvent` (`strategyUsed`, `isTwinRepairCheck`) into scannable support
 * evidence for the Adult Three Questions card, so a teacher or guardian can read:
 *
 *   - Which Strategy Pouch tools the learner opened, and whether they later solved
 *     the SAME objective independently (no hint, no tool) afterwards.
 *   - After a repaired mistake, whether the rule held on the delayed Twin
 *     Verification Check (a new sentence).
 *
 * Invariants:
 *  - Pure: no React, no Dexie runtime. `LearningEvent` is a type-only import.
 *  - Counts only: no question text, answers, or learner identity enter this module,
 *    and nothing here is ever sent to an AI provider or written to a receipt/export.
 *  - Low-sample protection: any rate (`twinTransferRate`) is `null` below
 *    `STRATEGY_PRIVACY_FLOOR` attempts; callers show raw counts instead.
 *  - Support evidence, never an assessment judgement: nothing here feeds mastery,
 *    rewards, FSRS, or review scheduling.
 */

/** Rates built from fewer than this many attempts are hidden (noisy, and privacy-protective). */
export const STRATEGY_PRIVACY_FLOOR = 3;

export interface StrategyIndependenceSummary {
    /** Qualifying answer events that record a registered Strategy Pouch tool. */
    strategyUsedCount: number;
    /** Per-tool counts for every registered strategy, in registry (`LINGUISTIC_STRATEGY_IDS`) order. */
    byStrategy: Record<LinguisticStrategyId, number>;
    /** Most-used tool; ties resolve in registry order. `null` when no tool was used. */
    topStrategy: { id: LinguisticStrategyId; count: number } | null;
    /**
     * Unassisted independent successes (`independent` / `delayed-independent` /
     * `transfer-independent`, correct, no hint, no tool) on an objective where a tool
     * had already been used on that same objective at a strictly earlier timestamp.
     */
    independentAfterStrategyCount: number;
    /** Distinct objectives with such a progression, in order of first qualifying success. */
    independentAfterStrategyObjectives: LearningObjectiveId[];
    /** Qualifying answer events given on a delayed Twin Verification Check. */
    twinChecksAttempted: number;
    /** The subset of those answered correctly. */
    twinChecksCorrect: number;
    /** `twinChecksCorrect / twinChecksAttempted`, or `null` below `STRATEGY_PRIVACY_FLOOR` attempts. */
    twinTransferRate: number | null;
}

const INDEPENDENT_STRENGTHS: ReadonlySet<string> = new Set(['independent', 'delayed-independent', 'transfer-independent']);

function emptyByStrategy(): Record<LinguisticStrategyId, number> {
    const counts = {} as Record<LinguisticStrategyId, number>;
    for (const id of LINGUISTIC_STRATEGY_IDS) counts[id] = 0;
    return counts;
}

/**
 * `Array.isArray` narrows a `readonly T[]` to an `any[]` intersection (element type
 * `any`), so this guard keeps the element type precise for the rest of the derivation.
 */
function isLearningEventList(value: unknown): value is readonly LearningEvent[] {
    return Array.isArray(value);
}

/**
 * Chronological (oldest first). Ties keep the caller's relative order unless both
 * events carry a local row id, which Dexie assigns in insertion order.
 */
function compareChronologically(a: LearningEvent, b: LearningEvent): number {
    if (a.timestamp !== b.timestamp) return a.timestamp < b.timestamp ? -1 : 1;
    const aId = typeof a.id === 'number' ? a.id : null;
    const bId = typeof b.id === 'number' ? b.id : null;
    if (aId !== null && bId !== null && aId !== bId) return aId < bId ? -1 : 1;
    return 0;
}

/**
 * Derives Strategy Independence and Twin-Repair Transfer counts from raw learning
 * events. Pure and total: `null`/`undefined`/non-array input yields an all-zero
 * summary, the input array is never mutated, and events may arrive in any order
 * (`loadRecentLearningEvents()` returns newest-first).
 */
export function deriveStrategyIndependence(
    events: readonly LearningEvent[] | null | undefined
): StrategyIndependenceSummary {
    const byStrategy = emptyByStrategy();
    let strategyUsedCount = 0;
    let independentAfterStrategyCount = 0;
    let twinChecksAttempted = 0;
    let twinChecksCorrect = 0;
    const firstStrategyTimestampByObjective = new Map<LearningObjectiveId, number>();
    const independentAfterStrategyObjectives = new Set<LearningObjectiveId>();

    // `.filter` copies, so the sort never touches the caller's array.
    const answers = (isLearningEventList(events) ? events : [])
        .filter((event) => isQualifyingAnswerEvent(event))
        .sort(compareChronologically);

    for (const event of answers) {
        const objectiveId = event.learningObjectiveId as LearningObjectiveId | undefined;

        if (isLinguisticStrategyId(event.strategyUsed)) {
            strategyUsedCount += 1;
            byStrategy[event.strategyUsed] += 1;
            if (objectiveId) {
                const first = firstStrategyTimestampByObjective.get(objectiveId);
                if (first === undefined || event.timestamp < first) firstStrategyTimestampByObjective.set(objectiveId, event.timestamp);
            }
        }

        if (event.isTwinRepairCheck === true) {
            twinChecksAttempted += 1;
            if (event.result === 'correct') twinChecksCorrect += 1;
        }

        // Only a strictly later, fully unassisted success on the same objective counts as
        // "after strategy": an independent answer given before any tool was opened is not
        // progression, and neither is a hinted/supported or tool-assisted answer.
        if (
            event.result === 'correct' &&
            objectiveId &&
            event.evidenceStrength !== undefined &&
            INDEPENDENT_STRENGTHS.has(event.evidenceStrength) &&
            !event.hintUsed &&
            !event.strategyUsed
        ) {
            const firstStrategyTimestamp = firstStrategyTimestampByObjective.get(objectiveId);
            if (firstStrategyTimestamp !== undefined && event.timestamp > firstStrategyTimestamp) {
                independentAfterStrategyCount += 1;
                independentAfterStrategyObjectives.add(objectiveId);
            }
        }
    }

    let topStrategy: StrategyIndependenceSummary['topStrategy'] = null;
    for (const id of LINGUISTIC_STRATEGY_IDS) {
        const count = byStrategy[id];
        if (count > 0 && (topStrategy === null || count > topStrategy.count)) topStrategy = { id, count };
    }

    return {
        strategyUsedCount,
        byStrategy,
        topStrategy,
        independentAfterStrategyCount,
        independentAfterStrategyObjectives: Array.from(independentAfterStrategyObjectives),
        twinChecksAttempted,
        twinChecksCorrect,
        twinTransferRate: twinChecksAttempted >= STRATEGY_PRIVACY_FLOOR ? twinChecksCorrect / twinChecksAttempted : null
    };
}
