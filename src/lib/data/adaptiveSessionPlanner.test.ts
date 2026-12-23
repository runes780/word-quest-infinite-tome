import type { LearningEvent } from '@/db/db';
import { selectAdaptiveSessionItems, scoreFamilyForAdaptiveSession, type AdaptivePackItemLike } from './adaptiveSessionPlanner';
import { GOLDEN_UNIT_PACK } from './goldenUnitPack';
import { selectSessionItems } from './unitPack';

const HOUR_MS = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);

function makeItem(overrides: Partial<AdaptivePackItemLike> & { id: string; itemFamilyId: string }): AdaptivePackItemLike {
    return {
        contextId: `ctx_${overrides.id}`,
        learningObjectiveId: 'past_tense_basic',
        difficulty: 'medium',
        assessmentRole: 'practice',
        interactionPayload: undefined,
        ...overrides
    };
}

function makeEvent(overrides: Partial<LearningEvent>): LearningEvent {
    return {
        eventType: 'answer',
        source: 'battle',
        timestamp: NOW - 2 * HOUR_MS,
        result: 'correct',
        skillTag: 'past_tense:regular_ed',
        learningObjectiveId: 'past_tense_basic',
        evidenceStrength: 'independent',
        assessmentRole: 'practice',
        itemFamilyId: 'fam_1',
        contextId: 'ctx_1',
        ...overrides
    };
}

describe('adaptiveSessionPlanner · Living Tome V6.4', () => {
    it('preserves exact curated selectSessionItems order on a brand-new seat (first-visit narrative fidelity)', () => {
        const practice = GOLDEN_UNIT_PACK.items.filter((item) => item.assessmentRole === 'practice');
        const expected = selectSessionItems(practice, 10);
        const plan = selectAdaptiveSessionItems({
            items: GOLDEN_UNIT_PACK.items,
            limit: 10,
            events: [],
            now: NOW
        });

        expect(plan.mode).toBe('authored');
        expect(plan.items.map((item) => item.id)).toEqual(expected.map((item) => item.id));
        expect(plan.unseenCount).toBe(expected.length);
        expect(plan.revisitCount).toBe(0);
    });

    it('never pulls delayed-probe or transfer measurement items into a free session', () => {
        const items: AdaptivePackItemLike[] = [
            makeItem({ id: 'p1', itemFamilyId: 'fam_1', assessmentRole: 'practice' }),
            makeItem({ id: 'probe_1', itemFamilyId: 'fam_probe', assessmentRole: 'delayed-probe' }),
            makeItem({ id: 'transfer_1', itemFamilyId: 'fam_transfer', assessmentRole: 'transfer' })
        ];
        const plan = selectAdaptiveSessionItems({
            items,
            limit: 5,
            events: [makeEvent({ itemFamilyId: 'fam_1', contextId: 'ctx_p1' })],
            now: NOW
        });

        expect(plan.items.map((item) => item.id)).toEqual(['p1']);
    });

    it('prioritizes unseen families, unresolved misses, and decaying memories over just-mastered families', () => {
        const items: AdaptivePackItemLike[] = [
            makeItem({ id: 'recent_ok', itemFamilyId: 'fam_recent', contextId: 'ctx_recent', difficulty: 'easy' }),
            makeItem({ id: 'missed', itemFamilyId: 'fam_missed', contextId: 'ctx_missed', difficulty: 'medium' }),
            makeItem({ id: 'hinted', itemFamilyId: 'fam_hinted', contextId: 'ctx_hinted', difficulty: 'medium' }),
            makeItem({ id: 'decaying', itemFamilyId: 'fam_decay', contextId: 'ctx_decay', difficulty: 'easy' }),
            makeItem({ id: 'unseen', itemFamilyId: 'fam_unseen', contextId: 'ctx_unseen', difficulty: 'easy' })
        ];

        const events: LearningEvent[] = [
            // Answered independently 1 hour ago -> should cool down (-40)
            makeEvent({ itemFamilyId: 'fam_recent', contextId: 'ctx_recent', timestamp: NOW - 1 * HOUR_MS, result: 'correct', evidenceStrength: 'independent' }),
            // Missed 2 hours ago -> unresolved miss (+95)
            makeEvent({ itemFamilyId: 'fam_missed', contextId: 'ctx_missed', timestamp: NOW - 2 * HOUR_MS, result: 'wrong', evidenceStrength: 'supported' }),
            // Solved with hint 2 hours ago -> needs independent (+70)
            makeEvent({ itemFamilyId: 'fam_hinted', contextId: 'ctx_hinted', timestamp: NOW - 2 * HOUR_MS, result: 'correct', hintUsed: true, evidenceStrength: 'supported' }),
            // Solved independently 30 hours ago -> past 12h half-life -> decaying (+55..65)
            makeEvent({ itemFamilyId: 'fam_decay', contextId: 'ctx_decay', timestamp: NOW - 30 * HOUR_MS, result: 'correct', evidenceStrength: 'independent' })
        ];

        // Limit 4 should drop `recent_ok` and keep unseen, missed, hinted, and decaying.
        const plan = selectAdaptiveSessionItems({ items, limit: 4, events, now: NOW });
        const ids = plan.items.map((item) => item.id);

        expect(plan.mode).toBe('adaptive');
        expect(ids).toContain('unseen');
        expect(ids).toContain('missed');
        expect(ids).toContain('hinted');
        expect(ids).toContain('decaying');
        expect(ids).not.toContain('recent_ok');
        expect(plan.unseenCount).toBe(1);
        expect(plan.revisitCount).toBe(3);
    });

    it('opens returning sessions with an approachable ZPD warm-up and interleaves learning objectives', () => {
        const items: AdaptivePackItemLike[] = [
            makeItem({ id: 'hard_past_1', itemFamilyId: 'fam_hp1', contextId: 'ctx_hp1', learningObjectiveId: 'past_tense_basic', difficulty: 'hard' }),
            makeItem({ id: 'med_past_2', itemFamilyId: 'fam_mp2', contextId: 'ctx_mp2', learningObjectiveId: 'past_tense_basic', difficulty: 'medium' }),
            makeItem({ id: 'easy_prep', itemFamilyId: 'fam_ep', contextId: 'ctx_ep', learningObjectiveId: 'preposition_place_time', difficulty: 'easy' }),
            makeItem({ id: 'med_pron', itemFamilyId: 'fam_mpr', contextId: 'ctx_mpr', learningObjectiveId: 'pronoun_reference', difficulty: 'medium' })
        ];

        const events: LearningEvent[] = [
            makeEvent({ itemFamilyId: 'fam_hp1', contextId: 'ctx_hp1', result: 'wrong', evidenceStrength: 'supported' })
        ];

        const plan = selectAdaptiveSessionItems({ items, limit: 4, events, now: NOW });

        // Slot 1 must be the approachable `easy` item, never the `hard` item.
        expect(plan.items[0].id).toBe('easy_prep');
        // Adjacent items should not repeat `past_tense_basic` back-to-back.
        for (let i = 1; i < plan.items.length; i += 1) {
            expect(plan.items[i].learningObjectiveId).not.toBe(plan.items[i - 1].learningObjectiveId);
        }
    });

    it('lengthens half-life after consecutive independent successes so mastered items stay calm longer', () => {
        const afterOne = scoreFamilyForAdaptiveSession({
            attempts: 1,
            latestTimestamp: NOW - 18 * HOUR_MS,
            latestResult: 'correct',
            latestWasIndependent: true,
            hasAnyIndependentSuccess: true,
            consecutiveIndependentSuccesses: 1,
            lastIndependentAt: NOW - 18 * HOUR_MS
        }, NOW);

        const afterThree = scoreFamilyForAdaptiveSession({
            attempts: 3,
            latestTimestamp: NOW - 18 * HOUR_MS,
            latestResult: 'correct',
            latestWasIndependent: true,
            hasAnyIndependentSuccess: true,
            consecutiveIndependentSuccesses: 3,
            lastIndependentAt: NOW - 18 * HOUR_MS
        }, NOW);

        expect(afterOne.reason).toBe('decaying-memory');
        expect(afterThree.reason).toBe('recent-consolidation');
        expect(afterOne.priority).toBeGreaterThan(afterThree.priority);
    });
});
