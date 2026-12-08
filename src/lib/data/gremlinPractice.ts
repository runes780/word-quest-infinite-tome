import type { Monster } from '@/store/gameStore';
import type { LearningObjectiveId } from './learningObjectives';
import { selectSessionItems, unitPackToMonsters, type ReviewedUnitPack } from './unitPack';
import { getControlledPracticePool } from './controlledContentPack';
import { GOLDEN_UNIT_PACK } from './goldenUnitPack';

/**
 * Anti-Gremlin counter-attack practice (Pedagogy V2 / P08).
 *
 * Closes the loop the Story Codex opens: "Counter-attack this Gremlin" launches a
 * short, targeted, zero-AI practice session for that Gremlin's objectives.
 *
 * Invariants:
 *  - Only `practice` items are ever selected. Delayed probes and transfer items keep
 *    their fresh contexts for scheduled measurement, exactly like a pack session.
 *  - The Golden Pack is the first source (reviewed, showcase mechanics). When it has
 *    fewer than three practice items for the Gremlin's objectives, the reviewed
 *    controlled practice pool tops the session up, never duplicating a stem.
 *  - Deterministic: same Gremlin, same session. No randomness, no AI, no storage.
 *  - At most one item per content family *within each source*. The controlled top-up may
 *    share a family with a Golden Pack item (a strictly different context of the same
 *    target); the task contract records that second exposure as supported practice, never
 *    as new evidence, and no stem or context ever repeats inside one session.
 *
 * Everything here is pure: no React, Dexie, or network access.
 */

export const GREMLIN_PRACTICE_ITEM_LIMIT = 3;

export interface GremlinPracticeSelection {
    /** Battle-ready monsters for the session, Golden Pack items first. */
    monsters: Monster[];
    /** How many items came from the Golden Pack (0 when the controlled pool supplied everything). */
    goldenPackCount: number;
    /** How many items came from the reviewed controlled practice pool. */
    fallbackCount: number;
}

export interface SelectGremlinPracticeItemsOptions {
    /** Defaults to the Golden Pack. */
    pack?: ReviewedUnitPack;
    /** Defaults to the reviewed controlled practice pool. */
    fallbackPool?: readonly Monster[];
    /** Defaults to `GREMLIN_PRACTICE_ITEM_LIMIT`. */
    limit?: number;
}

const stemKey = (item: Monster): string => (item.question ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** A usable counter-attack item: an explicit practice role for one of the Gremlin's objectives. */
const targetsObjectives = (item: Monster, objectiveIds: ReadonlySet<string>): boolean =>
    item.assessmentRole === 'practice' &&
    typeof item.learningObjectiveId === 'string' &&
    objectiveIds.has(item.learningObjectiveId);

/**
 * Picks up to `limit` practice items for the Gremlin's objectives. The Golden Pack is
 * used first; the controlled pool fills the remaining seats without repeating a stem.
 */
export function selectGremlinPracticeItems(
    objectiveIds: readonly LearningObjectiveId[],
    options: SelectGremlinPracticeItemsOptions = {}
): GremlinPracticeSelection {
    const limit = Math.max(0, Math.floor(options.limit ?? GREMLIN_PRACTICE_ITEM_LIMIT));
    const targets = new Set<string>(objectiveIds);
    if (limit === 0 || targets.size === 0) {
        return { monsters: [], goldenPackCount: 0, fallbackCount: 0 };
    }

    const packMonsters = unitPackToMonsters(options.pack ?? GOLDEN_UNIT_PACK).filter((item) => targetsObjectives(item, targets));
    const fromPack = selectSessionItems(packMonsters, limit);

    const remaining = limit - fromPack.length;
    const seenStems = new Set(fromPack.map(stemKey));
    const seenContexts = new Set(fromPack.map((item) => (item.contextId ?? '').trim()));
    const fallbackCandidates = (options.fallbackPool ?? getControlledPracticePool())
        .filter((item) => targetsObjectives(item, targets))
        .filter((item) => !seenStems.has(stemKey(item)) && !seenContexts.has((item.contextId ?? '').trim()));
    const fallback = remaining > 0 ? selectSessionItems(fallbackCandidates, remaining) : [];

    return {
        monsters: [...fromPack, ...fallback],
        goldenPackCount: fromPack.length,
        fallbackCount: fallback.length
    };
}
