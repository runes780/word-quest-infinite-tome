import type { LearningEvent } from '@/db/db';
import type { LearningObjectiveId } from './learningObjectives';
import type { QuestionInteractionPayload } from './questionInteractions';
import { selectSessionItems } from './unitPack';

/**
 * Adaptive Living Session Planner · Living Tome V6.4.
 *
 * Bridges cognitive learning science and storybook narrative craft in one pure,
 * deterministic, zero-AI algorithm:
 *
 * 1. **First-Visit Narrative Fidelity**: When the learner has no prior answer events
 *    touching this pack, the planner preserves the author's curated `selectSessionItems`
 *    order (Page 1 -> Page 5 story opening) so every first read unfolds as written.
 * 2. **Returning-Learner Adaptive Selection** (ACT-R / FSRS / Birdbrain-inspired):
 *    When prior local `learningEvents` exist for this pack, each candidate practice
 *    family receives an inspectable pedagogical priority score:
 *      - Unseen family boost (+120): explore new story pages before repeating seen ones.
 *      - Unresolved miss boost (+95): families whose latest attempt was wrong resurface
 *        for calm, zero-penalty retrieval repair.
 *      - Scaffolded-only boost (+70): families solved only with hints or supported
 *        scaffolding rise for independent retrieval.
 *      - Forgetting-curve decay (-40 recent cooldown -> +65 overdue): independently
 *        solved families follow an inspectable half-life curve (12h -> 36h -> 7d scaling
 *        with consecutive independent successes), preventing over-practising what was
 *        just solved minutes ago while gently reviving decaying memories.
 *      - Mechanic variety preservation: balances Spot & Fix, Evidence Highlight,
 *        Sentence Builder, and Listen First so sessions stay tactile and multi-modal.
 * 3. **ZPD Emotional & Cognitive Arc Ordering** (Vygotsky ZPD + Rohrer & Taylor Interleaving):
 *      - Opening Confidence Slot (Slot 1): opens with an approachable item for behavioral momentum rather
 *        than cold-starting on a hard error. Candidates are compared lexicographically by
 *        (1) memory-state friendliness — a family the learner already solved independently (`decaying-memory`,
 *        `recent-consolidation`) or has never met (`unseen`) opens; `needs-independent` waits; an
 *        `unresolved-miss` never opens while any non-miss candidate was selected; then (2) no free-input
 *        typing while a gentler mechanic exists (`questionMode === 'typing'` or `allowFreeInput`);
 *        then (3) `difficulty` (easy < medium < hard); then (4) the author's order. This matters because the
 *        built-in chapters author every item at `medium`, so difficulty alone used to collapse Slot 1
 *        onto the first chosen item, whatever its memory state.
 *      - Interleaved Core (Slots 2..N): avoids repeating the same `learningObjectiveId`
 *        (and secondarily the same interaction mechanic) back-to-back whenever alternatives
 *        exist, forcing discriminative retrieval instead of massed pattern-copying.
 *
 * Measurement-hygiene invariant: ONLY accepts `assessmentRole === 'practice'` (or unset)
 * items; `delayed-probe` and `transfer` items are always filtered out so measurement
 * pools are never consumed by free practice.
 */

export interface AdaptivePackItemLike {
    id?: string;
    itemFamilyId?: string;
    contextId?: string;
    learningObjectiveId?: LearningObjectiveId;
    difficulty?: 'easy' | 'medium' | 'hard';
    /** The pack item's answer mode. A `typing` item asks for free production, so it is a cold start to avoid in Slot 1. */
    questionMode?: 'choice' | 'typing' | 'fill-blank' | string;
    assessmentRole?: string;
    interactionPayload?: QuestionInteractionPayload;
}

export type AdaptiveSelectionReason =
    | 'unseen'
    | 'unresolved-miss'
    | 'needs-independent'
    | 'decaying-memory'
    | 'recent-consolidation';

export interface AdaptiveItemTrace {
    familyKey: string;
    reason: AdaptiveSelectionReason;
    priority: number;
}

export interface AdaptiveSessionPlan<T extends AdaptivePackItemLike> {
    items: T[];
    mode: 'authored' | 'adaptive';
    unseenCount: number;
    revisitCount: number;
    traces: AdaptiveItemTrace[];
}

const HOUR_MS = 60 * 60 * 1000;
/** Half-life ladder (in hours) by consecutive independent successes on a family. */
const HALF_LIFE_HOURS_LADDER = [12, 36, 168] as const;

const INDEPENDENT_STRENGTHS: ReadonlySet<string> = new Set([
    'independent',
    'delayed-independent',
    'transfer-independent'
]);

function familyKeyOf(item: AdaptivePackItemLike, fallbackIndex: number): string {
    return item.itemFamilyId || item.id || `item-${fallbackIndex}`;
}

function mechanicOf(item: AdaptivePackItemLike): string {
    return item.interactionPayload?.kind ?? 'standard';
}

function isPracticeEligible(item: AdaptivePackItemLike): boolean {
    return !item.assessmentRole || item.assessmentRole === 'practice';
}

interface FamilyMemoryState {
    attempts: number;
    latestTimestamp: number;
    latestResult: 'correct' | 'wrong';
    latestWasIndependent: boolean;
    hasAnyIndependentSuccess: boolean;
    consecutiveIndependentSuccesses: number;
    lastIndependentAt: number | null;
}

function buildFamilyMemoryMap(
    items: readonly AdaptivePackItemLike[],
    events: readonly LearningEvent[]
): Map<string, FamilyMemoryState> {
    const packContexts = new Set<string>();
    const packFamilies = new Set<string>();
    for (const item of items) {
        if (item.contextId) packContexts.add(item.contextId);
        if (item.itemFamilyId) packFamilies.add(item.itemFamilyId);
    }

    // Match practice-only events belonging to this pack (by contextId when present, else itemFamilyId).
    // Red-Team P1-8: measurement events (`delayed-probe`, `transfer`) never drive or cool down
    // the free-practice queue, keeping assessment and practice pools strictly isolated.
    const relevant = events
        .filter((event) => {
            if (event.eventType !== 'answer') return false;
            if (event.assessmentRole === 'delayed-probe' || event.assessmentRole === 'transfer') return false;
            if (event.contextId && packContexts.has(event.contextId)) return true;
            if (!event.contextId && event.itemFamilyId && packFamilies.has(event.itemFamilyId)) return true;
            // Also include same-family pack events when contextId matches a sibling in the pack.
            if (event.itemFamilyId && packFamilies.has(event.itemFamilyId) && packContexts.size === 0) return true;
            return false;
        })
        .sort((a, b) => a.timestamp - b.timestamp);

    const map = new Map<string, FamilyMemoryState>();
    for (const event of relevant) {
        const key = event.itemFamilyId;
        if (!key) continue;
        const isCorrect = event.result === 'correct';
        const isIndependent = Boolean(
            isCorrect &&
            !event.hintUsed &&
            event.assessmentRole !== 'immediate-repair' &&
            typeof event.evidenceStrength === 'string' &&
            INDEPENDENT_STRENGTHS.has(event.evidenceStrength)
        );
        const existing = map.get(key);
        if (!existing) {
            map.set(key, {
                attempts: 1,
                latestTimestamp: event.timestamp,
                latestResult: isCorrect ? 'correct' : 'wrong',
                latestWasIndependent: isIndependent,
                hasAnyIndependentSuccess: isIndependent,
                consecutiveIndependentSuccesses: isIndependent ? 1 : 0,
                lastIndependentAt: isIndependent ? event.timestamp : null
            });
        } else {
            existing.attempts += 1;
            existing.latestTimestamp = event.timestamp;
            existing.latestResult = isCorrect ? 'correct' : 'wrong';
            existing.latestWasIndependent = isIndependent;
            if (isIndependent) {
                existing.hasAnyIndependentSuccess = true;
                existing.consecutiveIndependentSuccesses += 1;
                existing.lastIndependentAt = event.timestamp;
            } else if (!isCorrect) {
                existing.consecutiveIndependentSuccesses = 0;
            }
        }
    }
    return map;
}

/**
 * Computes an inspectable priority score and pedagogical reason for one practice family.
 * Higher priority rises earlier into a returning session.
 */
export function scoreFamilyForAdaptiveSession(
    state: FamilyMemoryState | undefined,
    now: number
): { priority: number; reason: AdaptiveSelectionReason } {
    if (!state || state.attempts === 0) {
        return { priority: 120, reason: 'unseen' };
    }
    if (state.latestResult === 'wrong') {
        return { priority: 95, reason: 'unresolved-miss' };
    }
    if (!state.hasAnyIndependentSuccess || !state.latestWasIndependent) {
        return { priority: 70, reason: 'needs-independent' };
    }

    const ladderIndex = Math.min(
        HALF_LIFE_HOURS_LADDER.length - 1,
        Math.max(0, state.consecutiveIndependentSuccesses - 1)
    );
    const halfLifeMs = HALF_LIFE_HOURS_LADDER[ladderIndex] * HOUR_MS;
    const referenceAt = state.lastIndependentAt ?? state.latestTimestamp;
    // Red-Team P1-8: if the device clock moved backwards by more than 1h, do not trap the family
    // in permanent cooldown (`elapsed = 0`); treat it conservatively as one half-life elapsed.
    const rawDelta = now - referenceAt;
    const elapsedMs = rawDelta < -HOUR_MS ? halfLifeMs : Math.max(0, rawDelta);
    const decayRatio = elapsedMs / halfLifeMs;

    if (decayRatio < 0.25) {
        // Answered independently very recently: cool down so fresher/weaker items get room.
        return { priority: -40, reason: 'recent-consolidation' };
    }
    if (decayRatio < 0.75) {
        return { priority: Math.round(15 * decayRatio), reason: 'recent-consolidation' };
    }
    // Approaching or past half-life: smoothly rises up to +65.
    const decayScore = Math.min(65, Math.round(25 + Math.min(2, decayRatio - 0.75) * 20));
    return { priority: decayScore, reason: 'decaying-memory' };
}

function difficultyRank(difficulty?: 'easy' | 'medium' | 'hard'): number {
    if (difficulty === 'easy') return 0;
    if (difficulty === 'medium') return 1;
    if (difficulty === 'hard') return 2;
    return 1;
}

/** Lower opens first. See `openerFriendlinessRank`. */
const OPENER_FRIENDLINESS: Readonly<Record<AdaptiveSelectionReason, number>> = {
    'decaying-memory': 0,
    'recent-consolidation': 1,
    unseen: 2,
    'needs-independent': 3,
    'unresolved-miss': 4
};

/**
 * How friendly a candidate's memory state is as a cold open (lower opens first). A family the learner has
 * already answered independently is the surest warm-up; a family never met carries no failure history;
 * a family only ever solved with help may still be shaky; a family whose last attempt was a miss is the
 * one experience a session opener must avoid (behavioral momentum: start with a success, repair later).
 * An unknown reason ranks with `unseen`, so callers that predate the field keep their old ordering.
 */
function openerFriendlinessRank(reason: AdaptiveSelectionReason | undefined): number {
    return reason ? (OPENER_FRIENDLINESS[reason] ?? OPENER_FRIENDLINESS.unseen) : OPENER_FRIENDLINESS.unseen;
}

/** True when answering the item asks the learner to type the answer from memory (the highest-production mechanic). */
export function isFreeTypingItem(item: AdaptivePackItemLike): boolean {
    return item.questionMode === 'typing' || (item.interactionPayload?.kind === 'spot-fix' && item.interactionPayload.allowFreeInput === true);
}

/**
 * The planner's own view of every practice family in a pack right now: its inspectable priority and reason
 * under `scoreFamilyForAdaptiveSession`. Pure; lets a caller (the synthetic cohort comparison, a debug panel)
 * label what a session is about to serve without re-deriving memory states.
 */
export function scorePackFamilies<T extends AdaptivePackItemLike>(
    items: readonly T[],
    events: readonly LearningEvent[],
    now: number
): Map<string, { priority: number; reason: AdaptiveSelectionReason }> {
    const practiceOnly = items.filter(isPracticeEligible);
    const memory = buildFamilyMemoryMap(practiceOnly, events);
    const scored = new Map<string, { priority: number; reason: AdaptiveSelectionReason }>();
    practiceOnly.forEach((item, index) => {
        const key = familyKeyOf(item, index);
        if (!scored.has(key)) scored.set(key, scoreFamilyForAdaptiveSession(memory.get(key), now));
    });
    return scored;
}

/** One comparable opener key per candidate: memory friendliness, then free typing, then difficulty, then author order. */
function openerKey(entry: ZpdFlowEntry<AdaptivePackItemLike>): [number, number, number, number] {
    return [
        openerFriendlinessRank(entry.reason),
        isFreeTypingItem(entry.item) ? 1 : 0,
        difficultyRank(entry.item.difficulty),
        entry.originalIndex
    ];
}

function openerKeyIsBetter(candidate: [number, number, number, number], best: [number, number, number, number]): boolean {
    for (let index = 0; index < candidate.length; index += 1) {
        if (candidate[index] !== best[index]) return candidate[index] < best[index];
    }
    return false;
}

export interface ZpdFlowEntry<T> {
    item: T;
    priority: number;
    originalIndex: number;
    /** The family's pedagogical reason; when present it decides Slot 1 before difficulty does. */
    reason?: AdaptiveSelectionReason;
}

/**
 * Orders a selected set of returning-session items along a ZPD + Interleaving arc:
 *  - Slot 1: the approachable confidence opener — friendliest memory state, no free typing while a gentler
 *    mechanic exists, then `easy` over `medium` over `hard`, then author order — for behavioral momentum.
 *  - Slots 2..N: greedy interleaving that avoids consecutive identical `learningObjectiveId`
 *    (primary) and avoids consecutive identical interaction mechanics (secondary), while
 *    keeping higher-priority learning targets in the middle focus peak.
 */
export function orderSessionForZpdFlow<T extends AdaptivePackItemLike>(
    selected: ReadonlyArray<ZpdFlowEntry<T>>
): T[] {
    if (selected.length <= 1) return selected.map((entry) => entry.item);

    const remaining = [...selected];

    // Slot 1: pick the most approachable item by the lexicographic opener key (see `openerKey`).
    let openerIdx = 0;
    let openerKeyBest = openerKey(remaining[0]);
    for (let i = 1; i < remaining.length; i += 1) {
        const candidateKey = openerKey(remaining[i]);
        if (openerKeyIsBetter(candidateKey, openerKeyBest)) {
            openerIdx = i;
            openerKeyBest = candidateKey;
        }
    }

    const ordered = [remaining.splice(openerIdx, 1)[0]];

    while (remaining.length > 0) {
        const previous = ordered[ordered.length - 1].item;
        const prevObjective = previous.learningObjectiveId;
        const prevMechanic = mechanicOf(previous);

        let bestIdx = 0;
        let bestScore = Number.NEGATIVE_INFINITY;
        for (let i = 0; i < remaining.length; i += 1) {
            const candidate = remaining[i];
            const differentObjective = !prevObjective || candidate.item.learningObjectiveId !== prevObjective;
            const differentMechanic = mechanicOf(candidate.item) !== prevMechanic;
            // Interleaving objectives dominates (+1000), mechanic diversity next (+200),
            // then pedagogical priority, then stable original order.
            const score =
                (differentObjective ? 1000 : 0) +
                (differentMechanic ? 200 : 0) +
                candidate.priority -
                candidate.originalIndex * 0.001;
            if (score > bestScore) {
                bestScore = score;
                bestIdx = i;
            }
        }
        ordered.push(remaining.splice(bestIdx, 1)[0]);
    }

    return ordered.map((entry) => entry.item);
}

/**
 * Selects and orders practice items for one storybook session.
 *
 * - Brand-new learner on this pack (0 matching local events): returns the exact curated
 *   `selectSessionItems` author order (`mode: 'authored'`).
 * - Returning learner on this pack: selects up to `limit` distinct families weighted by
 *   unseen status, unresolved misses, scaffolded-only recovery, forgetting-curve decay,
 *   and mechanic variety, then orders them along a ZPD warm-up + interleaved arc (`mode: 'adaptive'`).
 *   `traces[0]` is always the opener, so a caller (or test) can read straight off the plan why Slot 1 opened.
 */
export function selectAdaptiveSessionItems<T extends AdaptivePackItemLike>(input: {
    items: readonly T[];
    limit: number;
    events?: readonly LearningEvent[];
    now?: number;
}): AdaptiveSessionPlan<T> {
    const practiceOnly = input.items.filter(isPracticeEligible);
    const limit = Math.max(0, Math.floor(input.limit));
    if (practiceOnly.length === 0 || limit === 0) {
        return { items: [], mode: 'authored', unseenCount: 0, revisitCount: 0, traces: [] };
    }

    const events = Array.isArray(input.events) ? input.events : [];
    const now = typeof input.now === 'number' ? input.now : Date.now();
    const memoryByFamily = buildFamilyMemoryMap(practiceOnly, events);

    // First read of this chapter on this seat: honor the author's curated narrative order.
    if (memoryByFamily.size === 0) {
        const authored = selectSessionItems(practiceOnly, limit);
        return {
            items: authored,
            mode: 'authored',
            unseenCount: authored.length,
            revisitCount: 0,
            traces: authored.map((item, index) => ({
                familyKey: familyKeyOf(item, index),
                reason: 'unseen' as const,
                priority: 120
            }))
        };
    }

    // Group items by family so at most one item per family enters the sitting (evidence-contract rule).
    const byFamily = new Map<string, Array<{ item: T; originalIndex: number }>>();
    practiceOnly.forEach((item, index) => {
        const key = familyKeyOf(item, index);
        const list = byFamily.get(key) ?? [];
        list.push({ item, originalIndex: index });
        byFamily.set(key, list);
    });

    const chosen: Array<{ item: T; familyKey: string; priority: number; reason: AdaptiveSelectionReason; originalIndex: number }> = [];
    const chosenFamilies = new Set<string>();
    const mechanicCounts = new Map<string, number>();

    while (chosen.length < limit) {
        let bestCandidate: {
            item: T;
            familyKey: string;
            priority: number;
            reason: AdaptiveSelectionReason;
            originalIndex: number;
            combinedScore: number;
        } | null = null;

        for (const [familyKey, entries] of byFamily.entries()) {
            if (chosenFamilies.has(familyKey)) continue;
            const { priority, reason } = scoreFamilyForAdaptiveSession(memoryByFamily.get(familyKey), now);
            for (const entry of entries) {
                const mechanic = mechanicOf(entry.item);
                const mechanicPenalty = (mechanicCounts.get(mechanic) ?? 0) * 35;
                // Pedagogical need drives family choice; mechanic penalty preserves multi-modal variety
                // without overriding urgent unseen/missed families.
                const combinedScore = priority - mechanicPenalty - entry.originalIndex * 0.001;
                if (!bestCandidate || combinedScore > bestCandidate.combinedScore) {
                    bestCandidate = {
                        item: entry.item,
                        familyKey,
                        priority,
                        reason,
                        originalIndex: entry.originalIndex,
                        combinedScore
                    };
                }
            }
        }

        if (!bestCandidate) break;
        chosen.push({
            item: bestCandidate.item,
            familyKey: bestCandidate.familyKey,
            priority: bestCandidate.priority,
            reason: bestCandidate.reason,
            originalIndex: bestCandidate.originalIndex
        });
        chosenFamilies.add(bestCandidate.familyKey);
        const mechanic = mechanicOf(bestCandidate.item);
        mechanicCounts.set(mechanic, (mechanicCounts.get(mechanic) ?? 0) + 1);
    }

    const ordered = orderSessionForZpdFlow(chosen);
    const traceByItem = new Map(chosen.map((entry) => [entry.item, entry]));
    const traces: AdaptiveItemTrace[] = ordered.map((item, idx) => {
        const meta = traceByItem.get(item);
        return {
            familyKey: meta?.familyKey ?? familyKeyOf(item, idx),
            reason: meta?.reason ?? 'unseen',
            priority: meta?.priority ?? 0
        };
    });

    const unseenCount = traces.filter((trace) => trace.reason === 'unseen').length;
    return {
        items: ordered,
        mode: 'adaptive',
        unseenCount,
        revisitCount: traces.length - unseenCount,
        traces
    };
}
