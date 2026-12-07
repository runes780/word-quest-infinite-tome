import type { LearningEvent, ObjectiveMasteryRecord } from '@/db/db';
import {
    computeGremlinCatches,
    computeWeeklyLanterns,
    dateKeyFromTimestamp,
    deriveStoryCodex,
    distinctIndependentItemCount,
    isQualifyingAnswerEvent,
    isRepairSuccessEvent,
    sealTierForObjective
} from './storyCodex';
import { GREMLINS } from './gremlins';

let eventSequence = 0;

function answer(overrides: Partial<LearningEvent> & { learningObjectiveId: string; timestamp: number }): LearningEvent {
    eventSequence += 1;
    return {
        id: eventSequence,
        eventType: 'answer',
        result: 'correct',
        evidenceStrength: 'independent',
        supportLevel: 1,
        source: 'battle',
        ...overrides
    };
}

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 11, 2, 10, 0, 0, 0).getTime(); // Wed 2 Dec 2026, 10:00 local

function masteryFor(objectiveId: 'past_tense_basic', overrides: Partial<ObjectiveMasteryRecord> = {}): ObjectiveMasteryRecord {
    return {
        objectiveId,
        score: 50,
        state: 'learning',
        attempts: 3,
        correct: 2,
        attemptsByMode: { choice: 0, typing: 0, 'fill-blank': 0 },
        transferAttempts: 0,
        transferCorrect: 0,
        hintCount: 0,
        hintRate: 0,
        lastReviewedAt: NOW,
        nextReviewAt: NOW + DAY,
        confidence: 0.5,
        updatedAt: NOW,
        ...overrides
    };
}

describe('story codex evidence guards', () => {
    test('only answer events with a real evidence strength qualify', () => {
        expect(isQualifyingAnswerEvent(answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW }))).toBe(true);
        expect(isQualifyingAnswerEvent(answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, evidenceStrength: 'supported' }))).toBe(true);
        expect(isQualifyingAnswerEvent(answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, evidenceStrength: 'no-credit' }))).toBe(false);
        expect(isQualifyingAnswerEvent(answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, evidenceStrength: undefined }))).toBe(false);
        expect(isQualifyingAnswerEvent(answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, eventType: 'hint' }))).toBe(false);
    });

    test('a repair success is a correct answer on an immediate-repair attempt or one rewarded as repair-success', () => {
        expect(isRepairSuccessEvent(answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, assessmentRole: 'immediate-repair', evidenceStrength: 'supported' }))).toBe(true);
        expect(isRepairSuccessEvent(answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, progressRewardKind: 'repair-success' }))).toBe(true);
        expect(isRepairSuccessEvent(answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, assessmentRole: 'immediate-repair', result: 'wrong' }))).toBe(false);
        expect(isRepairSuccessEvent(answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW }))).toBe(false);
    });

    test('formats a local calendar date key', () => {
        expect(dateKeyFromTimestamp(new Date(2026, 11, 2, 0, 5).getTime())).toBe('2026-12-02');
        expect(dateKeyFromTimestamp(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05');
    });
});

describe('distinctIndependentItemCount', () => {
    const objective = 'past_tense_basic';
    const solo = (index: number, overrides: Partial<LearningEvent> = {}): LearningEvent =>
        answer({ learningObjectiveId: objective, timestamp: NOW + index, evidenceStrength: 'independent', ...overrides });

    test('counts nothing from an empty list or from events that carry no item identity', () => {
        expect(distinctIndependentItemCount([])).toBe(0);
        expect(distinctIndependentItemCount([solo(0), solo(1), solo(2)])).toBe(0);
        // A contextId alone names a passage, not an item, so it never counts.
        expect(distinctIndependentItemCount([solo(0, { contextId: 'story-1' }), solo(1, { contextId: 'story-2' })])).toBe(0);
    });

    test('collapses repeats of one question hash, one numeric id, or one item family into a single item', () => {
        expect(distinctIndependentItemCount(Array.from({ length: 25 }, (_, index) => solo(index, { questionHash: 'same' })))).toBe(1);
        expect(distinctIndependentItemCount(Array.from({ length: 25 }, (_, index) => solo(index, { questionId: 70_001 })))).toBe(1);
        // Two variants of one family carry different hashes but are still one item: itemFamilyId wins.
        expect(distinctIndependentItemCount([
            solo(0, { itemFamilyId: 'family-go-went', questionHash: 'variant-a' }),
            solo(1, { itemFamilyId: 'family-go-went', questionHash: 'variant-b' }),
            solo(2, { itemFamilyId: 'family-go-went', questionId: 70_001 })
        ])).toBe(1);
    });

    test('counts distinct families, or distinct pages when no family is recorded', () => {
        expect(distinctIndependentItemCount([solo(0, { itemFamilyId: 'family-a' }), solo(1, { itemFamilyId: 'family-b' })])).toBe(2);
        expect(distinctIndependentItemCount([solo(0, { questionHash: 'hash-a' }), solo(1, { questionHash: 'hash-b' })])).toBe(2);
        expect(distinctIndependentItemCount([solo(0, { questionId: 1 }), solo(1, { questionId: 2 })])).toBe(2);
    });

    test('only counts correct answers at an independent evidence strength', () => {
        expect(distinctIndependentItemCount([solo(0, { result: 'wrong', questionHash: 'q1' }), solo(1, { questionHash: 'q2' })])).toBe(1);
        expect(distinctIndependentItemCount([solo(0, { evidenceStrength: 'supported', questionHash: 'q1' })])).toBe(0);
        expect(distinctIndependentItemCount([solo(0, { eventType: 'hint', questionHash: 'q1' })])).toBe(0);
        expect(distinctIndependentItemCount([
            solo(0, { evidenceStrength: 'delayed-independent', questionHash: 'q1' }),
            solo(1, { evidenceStrength: 'transfer-independent', questionHash: 'q2' })
        ])).toBe(2);
    });
});

describe('sealTierForObjective', () => {
    const objective = 'past_tense_basic';

    test('stays locked without any qualifying attempt', () => {
        expect(sealTierForObjective(objective, [])).toBe('locked');
        expect(sealTierForObjective(objective, [answer({ learningObjectiveId: 'present_simple', timestamp: NOW })])).toBe('locked');
        expect(sealTierForObjective(objective, [answer({ learningObjectiveId: objective, timestamp: NOW, evidenceStrength: 'no-credit' })])).toBe('locked');
    });

    test('bronze for any supported or independent practice attempt, even wrong ones', () => {
        expect(sealTierForObjective(objective, [answer({ learningObjectiveId: objective, timestamp: NOW, evidenceStrength: 'supported', result: 'wrong' })])).toBe('bronze');
        expect(sealTierForObjective(objective, [answer({ learningObjectiveId: objective, timestamp: NOW, result: 'wrong' })])).toBe('bronze');
    });

    test('repeating one item 25 times never climbs past bronze: same hash, same family, or no identity at all', () => {
        const repeat = (overrides: (index: number) => Partial<LearningEvent>) =>
            Array.from({ length: 25 }, (_, index) => answer({ learningObjectiveId: objective, timestamp: NOW + index, result: 'correct', evidenceStrength: 'independent', ...overrides(index) }));
        expect(sealTierForObjective(objective, repeat(() => ({})))).toBe('bronze');
        expect(sealTierForObjective(objective, repeat(() => ({ questionHash: 'same' })))).toBe('bronze');
        // Variants of one family (different hashes, different ids) are still a single item.
        expect(sealTierForObjective(objective, repeat((index) => ({ itemFamilyId: 'family-1', questionHash: `variant-${index}`, questionId: 70_000 + index })))).toBe('bronze');
        // Anonymous events spread over several contexts cannot farm breadth either.
        expect(sealTierForObjective(objective, repeat((index) => ({ contextId: `story-${index}` })))).toBe('bronze');
    });

    test('silver needs independent recall plus a completed repair', () => {
        const independent = answer({ learningObjectiveId: objective, timestamp: NOW, evidenceStrength: 'independent' });
        const repair = answer({ learningObjectiveId: objective, timestamp: NOW + 1, evidenceStrength: 'supported', assessmentRole: 'immediate-repair' });
        expect(sealTierForObjective(objective, [independent])).toBe('bronze');
        expect(sealTierForObjective(objective, [repair])).toBe('bronze');
        expect(sealTierForObjective(objective, [independent, repair])).toBe('silver');
        // One distinct item plus a repair is enough; the repair itself need not be independent.
        expect(sealTierForObjective(objective, [
            { ...independent, itemFamilyId: 'family-a', questionHash: 'q-a' },
            { ...repair, itemFamilyId: 'family-b', questionHash: 'q-b' }
        ])).toBe('silver');
    });

    test('silver unlocks on breadth alone: two distinct items answered correctly on their own, with zero mistakes', () => {
        const byFamily = ['family-a', 'family-b'].map((itemFamilyId, index) =>
            answer({ learningObjectiveId: objective, timestamp: NOW + index, evidenceStrength: 'independent', itemFamilyId, questionHash: `q-${index}` }));
        expect(sealTierForObjective(objective, byFamily)).toBe('silver');

        const byHash = ['hash-a', 'hash-b'].map((questionHash, index) =>
            answer({ learningObjectiveId: objective, timestamp: NOW + index, evidenceStrength: 'independent', questionHash }));
        expect(sealTierForObjective(objective, byHash)).toBe('silver');

        const byId = [70_001, 70_002].map((questionId, index) =>
            answer({ learningObjectiveId: objective, timestamp: NOW + index, evidenceStrength: 'independent', questionId }));
        expect(sealTierForObjective(objective, byId)).toBe('silver');

        // A single distinct item is not breadth, even when repeated.
        expect(sealTierForObjective(objective, byHash.slice(0, 1))).toBe('bronze');
        expect(sealTierForObjective(objective, [byHash[0], byHash[0], byHash[0]])).toBe('bronze');
    });

    test('breadth never reaches gold on its own; gold still needs delayed or transfer evidence', () => {
        const threeDistinctSolo = ['a', 'b', 'c'].map((questionHash, index) =>
            answer({ learningObjectiveId: objective, timestamp: NOW + index, evidenceStrength: 'independent', itemFamilyId: `family-${questionHash}`, questionHash }));
        expect(sealTierForObjective(objective, threeDistinctSolo)).toBe('silver');
        expect(sealTierForObjective(objective, threeDistinctSolo, masteryFor(objective))).toBe('silver');
        expect(sealTierForObjective(objective, threeDistinctSolo, masteryFor(objective, { delayedProbeCorrect: 1 }))).toBe('gold');
    });

    test('gold needs genuine delayed or transfer evidence, from events or the mastery record', () => {
        const independent = answer({ learningObjectiveId: objective, timestamp: NOW, evidenceStrength: 'independent' });
        const delayed = answer({ learningObjectiveId: objective, timestamp: NOW + 1, evidenceStrength: 'delayed-independent', assessmentRole: 'delayed-probe' });
        const transfer = answer({ learningObjectiveId: objective, timestamp: NOW + 2, evidenceStrength: 'transfer-independent', assessmentRole: 'transfer' });
        expect(sealTierForObjective(objective, [independent, delayed])).toBe('gold');
        expect(sealTierForObjective(objective, [independent, transfer])).toBe('gold');
        // A wrong delayed probe is not retention evidence.
        expect(sealTierForObjective(objective, [independent, { ...delayed, result: 'wrong' }])).toBe('bronze');
        // Mastery record corroborates even when events were pruned.
        expect(sealTierForObjective(objective, [independent], masteryFor(objective, { delayedProbeCorrect: 1 }))).toBe('gold');
        expect(sealTierForObjective(objective, [independent], masteryFor(objective, { transferCorrect: 2 }))).toBe('gold');
        expect(sealTierForObjective(objective, [independent], masteryFor(objective))).toBe('bronze');
    });
});

describe('gremlin catches', () => {
    test('counts repair successes per owning Gremlin and ignores unrelated correct answers', () => {
        const counts = computeGremlinCatches([
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, assessmentRole: 'immediate-repair', evidenceStrength: 'supported' }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 1, assessmentRole: 'immediate-repair', evidenceStrength: 'supported' }),
            answer({ learningObjectiveId: 'present_simple', timestamp: NOW + 2, progressRewardKind: 'repair-success' }),
            answer({ learningObjectiveId: 'present_simple', timestamp: NOW + 3, result: 'wrong', assessmentRole: 'immediate-repair' }),
            answer({ learningObjectiveId: 'reading_detail', timestamp: NOW + 4 }),
            answer({ learningObjectiveId: undefined, timestamp: NOW + 5, causeTag: 'vocab_meaning', assessmentRole: 'immediate-repair' })
        ]);
        expect(Object.keys(counts)).toEqual(GREMLINS.map((gremlin) => gremlin.id));
        expect(counts['clock-thief']).toBe(2);
        expect(counts['echo-skip']).toBe(1);
        expect(counts['word-swap']).toBe(1);
        expect(counts['fog-clue']).toBe(0);
    });
});

describe('computeWeeklyLanterns', () => {
    test('returns seven local days ending today; active days are lit, quiet days carry no penalty', () => {
        const lanterns = computeWeeklyLanterns([
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW - DAY, result: 'wrong', evidenceStrength: 'supported' }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW - 10 * DAY }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW - DAY, evidenceStrength: 'no-credit' })
        ], NOW);

        expect(lanterns).toHaveLength(7);
        expect(lanterns[6].dateKey).toBe('2026-12-02');
        expect(lanterns[0].dateKey).toBe('2026-11-26');
        expect(lanterns[6]).toEqual(expect.objectContaining({ active: true, attempts: 1, correct: 1 }));
        expect(lanterns[5]).toEqual(expect.objectContaining({ active: true, attempts: 1, correct: 0 }));
        expect(lanterns.slice(0, 5).every((day) => day.active === false && day.attempts === 0)).toBe(true);
        expect(lanterns.map((day) => day.weekdayIndex)).toEqual([4, 5, 6, 0, 1, 2, 3]);
    });

    test('an empty history still yields seven quiet lanterns', () => {
        const lanterns = computeWeeklyLanterns([], NOW);
        expect(lanterns).toHaveLength(7);
        expect(lanterns.every((day) => day.active === false)).toBe(true);
    });
});

describe('deriveStoryCodex', () => {
    test('builds a complete codex from synthetic learner data', () => {
        const codex = deriveStoryCodex({
            now: NOW,
            mastery: [masteryFor('past_tense_basic')],
            events: [
                answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, evidenceStrength: 'independent', questionHash: 'q-a' }),
                answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, evidenceStrength: 'supported', assessmentRole: 'immediate-repair', questionHash: 'q-b' }),
                answer({ learningObjectiveId: 'vocab_context_meaning', timestamp: NOW, evidenceStrength: 'supported', result: 'wrong', questionHash: 'q-c' }),
                answer({ learningObjectiveId: 'reading_detail', timestamp: NOW, evidenceStrength: 'no-credit', questionHash: 'q-d' })
            ]
        });

        expect(codex.seals).toHaveLength(7);
        expect(codex.seals.map((seal) => seal.objectiveId)).toContain('reading_inference');
        expect(codex.sealsByObjective['past_tense_basic']).toBe('silver');
        expect(codex.sealsByObjective['vocab_context_meaning']).toBe('bronze');
        expect(codex.sealsByObjective['reading_detail']).toBe('locked');
        const pastTense = codex.seals.find((seal) => seal.objectiveId === 'past_tense_basic')!;
        expect(pastTense).toEqual(expect.objectContaining({ attempts: 2, correct: 2, independentCorrect: 1, distinctIndependentItems: 1, repairCorrect: 1, delayedOrTransferCorrect: 0 }));
        expect(codex.gremlinCatches['clock-thief']).toBe(1);
        expect(codex.totalCatches).toBe(1);
        expect(codex.restoredPages).toBe(2);
        expect(codex.lanterns).toHaveLength(7);
        expect(codex.generatedAt).toBe(NOW);
    });

    test('counts the same page answered correctly twice only once', () => {
        const codex = deriveStoryCodex({
            now: NOW,
            events: [
                answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, questionHash: 'same' }),
                answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 1, questionHash: 'same' }),
                answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 2, questionId: 70_001 })
            ]
        });
        expect(codex.restoredPages).toBe(2);
    });

    test('reports distinct solo items per seal and lifts Silver on breadth while repeats stay Bronze', () => {
        const codex = deriveStoryCodex({
            now: NOW,
            events: [
                // Two different items answered on their own, no mistake ever made -> Silver on breadth.
                answer({ learningObjectiveId: 'present_simple', timestamp: NOW, questionHash: 's-1', itemFamilyId: 'family-s-1' }),
                answer({ learningObjectiveId: 'present_simple', timestamp: NOW + 1, questionHash: 's-2', itemFamilyId: 'family-s-2' }),
                // One item re-answered 25 times (distinct hashes per variant, same family) -> still one item -> Bronze.
                ...Array.from({ length: 25 }, (_, index) =>
                    answer({ learningObjectiveId: 'vocab_context_meaning', timestamp: NOW + 2 + index, questionHash: `v-${index}`, itemFamilyId: 'family-v' }))
            ]
        });
        const presentSimple = codex.seals.find((seal) => seal.objectiveId === 'present_simple')!;
        expect(presentSimple).toEqual(expect.objectContaining({ tier: 'silver', attempts: 2, correct: 2, independentCorrect: 2, distinctIndependentItems: 2, repairCorrect: 0 }));
        const vocab = codex.seals.find((seal) => seal.objectiveId === 'vocab_context_meaning')!;
        expect(vocab).toEqual(expect.objectContaining({ tier: 'bronze', attempts: 25, correct: 25, independentCorrect: 25, distinctIndependentItems: 1, repairCorrect: 0 }));
        // Every seal carries the field, including untouched objectives.
        expect(codex.seals.find((seal) => seal.objectiveId === 'reading_detail')).toEqual(expect.objectContaining({ tier: 'locked', distinctIndependentItems: 0 }));
    });

    test('degrades safely with missing inputs', () => {
        const codex = deriveStoryCodex({ mastery: null, events: null });
        expect(codex.seals.every((seal) => seal.tier === 'locked')).toBe(true);
        expect(codex.totalCatches).toBe(0);
        expect(codex.restoredPages).toBe(0);
        expect(codex.lanterns).toHaveLength(7);
        expect(typeof codex.generatedAt).toBe('number');
    });
});
