import type { LearningEvent } from '@/db/db';
import {
    isFreeTypingItem,
    orderSessionForZpdFlow,
    selectAdaptiveSessionItems,
    scoreFamilyForAdaptiveSession,
    type AdaptivePackItemLike,
    type AdaptiveSelectionReason
} from './adaptiveSessionPlanner';
import { GOLDEN_UNIT_PACK } from './goldenUnitPack';
import { STARTER_UNIT_PACKS } from './starterUnitPacks';
import { selectSessionItems, type UnitPackItem } from './unitPack';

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

// -------------------------------------------------------------------------------------------------------
// Living Tome V6 closure · Slot 1 warm-up on memory state (the built-in chapters author every item `medium`)
// -------------------------------------------------------------------------------------------------------

describe('orderSessionForZpdFlow · Slot 1 opener', () => {
    const entry = (
        id: string,
        reason: AdaptiveSelectionReason | undefined,
        overrides: Partial<AdaptivePackItemLike> = {},
        priority = 0
    ) => ({
        item: makeItem({ id, itemFamilyId: `fam_${id}`, difficulty: 'medium', ...overrides }),
        priority,
        // The numeric id doubles as the author position, so tie-breaks read straight off the test.
        originalIndex: Number(id),
        reason
    });

    test('an unresolved miss never opens while any non-miss candidate was selected, even at medium difficulty and lowest index', () => {
        const ordered = orderSessionForZpdFlow([
            entry('0', 'unresolved-miss', {}, 95),
            entry('1', 'unseen', {}, 120),
            entry('2', 'needs-independent', {}, 70),
            entry('3', 'unresolved-miss', {}, 95)
        ]);
        expect(ordered.map((item) => item.id)[0]).toBe('1');
        // The misses are still practised this session — just never as the cold open.
        expect(ordered.map((item) => item.id).slice(1).sort()).toEqual(['0', '2', '3']);
    });

    test('ranks memory friendliness decaying-memory < recent-consolidation < unseen < needs-independent < unresolved-miss before anything else', () => {
        expect(orderSessionForZpdFlow([
            entry('0', 'unseen'),
            entry('1', 'decaying-memory'),
            entry('2', 'needs-independent')
        ])[0].id).toBe('1');
        expect(orderSessionForZpdFlow([
            entry('0', 'unseen'),
            entry('1', 'recent-consolidation'),
            entry('2', 'decaying-memory')
        ])[0].id).toBe('2');
        expect(orderSessionForZpdFlow([
            entry('0', 'needs-independent'),
            entry('1', 'unseen'),
            entry('2', 'unresolved-miss')
        ])[0].id).toBe('1');
        expect(orderSessionForZpdFlow([
            entry('0', 'unresolved-miss'),
            entry('1', 'needs-independent')
        ])[0].id).toBe('1');
    });

    test('avoids cold-starting on free-input typing while a gentler mechanic exists in the same memory tier', () => {
        expect(orderSessionForZpdFlow([
            entry('0', 'unseen', { questionMode: 'typing' }),
            entry('1', 'unseen', { questionMode: 'choice' })
        ])[0].id).toBe('1');
        // An L0 Spot & Fix that opens on a clean typing box counts as free typing too.
        expect(orderSessionForZpdFlow([
            entry('0', 'unseen', { questionMode: 'choice', interactionPayload: { kind: 'spot-fix', tokens: ['a', 'b', 'c'], bugIndex: 1, correctFix: 'x', fixOptions: ['x', 'y'], allowFreeInput: true } }),
            entry('1', 'unseen', { questionMode: 'choice', interactionPayload: { kind: 'spot-fix', tokens: ['a', 'b', 'c'], bugIndex: 1, correctFix: 'x', fixOptions: ['x', 'y'] } })
        ])[0].id).toBe('1');
        // Nothing gentler exists in the tier: the typing item still opens (a miss never jumps ahead of it).
        expect(orderSessionForZpdFlow([
            entry('0', 'unseen', { questionMode: 'typing' }),
            entry('1', 'unresolved-miss', { questionMode: 'choice' })
        ])[0].id).toBe('0');
    });

    test('memory friendliness outranks the typing avoidance: an unseen typing item opens before a shakier choice item', () => {
        expect(orderSessionForZpdFlow([
            entry('0', 'needs-independent', { questionMode: 'choice' }),
            entry('1', 'unseen', { questionMode: 'typing' })
        ])[0].id).toBe('1');
    });

    test('then difficulty (easy < medium < hard), then the author order', () => {
        expect(orderSessionForZpdFlow([
            entry('0', 'unseen', { difficulty: 'hard' }),
            entry('1', 'unseen', { difficulty: 'easy' }),
            entry('2', 'unseen', { difficulty: 'medium' })
        ])[0].id).toBe('1');
        expect(orderSessionForZpdFlow([
            entry('5', 'unseen', { questionMode: 'typing' }),
            entry('3', 'unseen', { questionMode: 'typing' }),
            entry('4', 'unseen', { questionMode: 'typing' })
        ])[0].id).toBe('3');
    });

    test('a single miss, or a set of nothing but misses, still opens (there is no gentler candidate to prefer)', () => {
        expect(orderSessionForZpdFlow([entry('0', 'unresolved-miss')]).map((item) => item.id)).toEqual(['0']);
        expect(orderSessionForZpdFlow([
            entry('0', 'unresolved-miss', { questionMode: 'typing' }),
            entry('1', 'unresolved-miss', { questionMode: 'choice' })
        ])[0].id).toBe('1');
    });

    test('entries without a reason (callers that predate the field) keep the difficulty-then-author-order opener', () => {
        expect(orderSessionForZpdFlow([
            entry('0', undefined, { difficulty: 'medium' }),
            entry('1', undefined, { difficulty: 'easy' })
        ])[0].id).toBe('1');
        expect(orderSessionForZpdFlow([
            entry('2', undefined),
            entry('1', undefined)
        ])[0].id).toBe('1');
    });

    test('isFreeTypingItem reads the mode and the L0 Spot & Fix ladder', () => {
        expect(isFreeTypingItem(makeItem({ id: 'a', itemFamilyId: 'f', questionMode: 'typing' }))).toBe(true);
        expect(isFreeTypingItem(makeItem({ id: 'a', itemFamilyId: 'f', questionMode: 'fill-blank' }))).toBe(false);
        expect(isFreeTypingItem(makeItem({ id: 'a', itemFamilyId: 'f', questionMode: 'choice' }))).toBe(false);
        expect(isFreeTypingItem(makeItem({ id: 'a', itemFamilyId: 'f', questionMode: 'choice', interactionPayload: { kind: 'spot-fix', tokens: ['a', 'b', 'c'], bugIndex: 1, correctFix: 'x', fixOptions: ['x', 'y'], allowFreeInput: true } }))).toBe(true);
        expect(isFreeTypingItem(makeItem({ id: 'a', itemFamilyId: 'f', questionMode: 'choice', interactionPayload: { kind: 'spot-fix', tokens: ['a', 'b', 'c'], bugIndex: 1, correctFix: 'x', fixOptions: ['x', 'y'], allowFreeInput: false } }))).toBe(false);
    });
});

describe('selectAdaptiveSessionItems · Slot 1 on the six real built-in chapters', () => {
    type FamilyState = 'unseen' | 'miss' | 'hinted' | 'recent' | 'decaying';

    const practiceOf = (packIndex: number): UnitPackItem[] =>
        STARTER_UNIT_PACKS[packIndex].pack.items.filter((item) => item.assessmentRole === 'practice');

    /** One item per distinct practice family, in author order (the adaptive planner's candidate set). */
    const familyRepresentatives = (packIndex: number): UnitPackItem[] => {
        const seen = new Set<string>();
        return practiceOf(packIndex).filter((item) => (seen.has(item.itemFamilyId) ? false : Boolean(seen.add(item.itemFamilyId))));
    };

    const eventFor = (item: UnitPackItem, state: FamilyState, idx: number): LearningEvent => {
        const base = {
            source: 'battle' as const,
            skillTag: item.skillTag,
            learningObjectiveId: item.learningObjectiveId,
            assessmentRole: 'practice' as const,
            itemFamilyId: item.itemFamilyId,
            contextId: item.contextId
        };
        switch (state) {
            case 'miss':
                return { ...base, eventType: 'answer', timestamp: NOW - 2 * HOUR_MS, result: 'wrong', evidenceStrength: 'supported' };
            case 'hinted':
                return { ...base, eventType: 'answer', timestamp: NOW - 2 * HOUR_MS, result: 'correct', hintUsed: true, evidenceStrength: 'supported' };
            case 'recent':
                return { ...base, eventType: 'answer', timestamp: NOW - 1 * HOUR_MS, result: 'correct', hintUsed: false, evidenceStrength: 'independent' };
            case 'decaying':
                return { ...base, eventType: 'answer', timestamp: NOW - 3 * 24 * HOUR_MS, result: 'correct', hintUsed: false, evidenceStrength: 'independent' };
            default:
                return { ...base, eventType: 'answer', timestamp: NOW - idx, result: 'correct', evidenceStrength: 'independent' };
        }
    };

    const FRIENDLINESS: Record<AdaptiveSelectionReason, number> = {
        'decaying-memory': 0,
        'recent-consolidation': 1,
        unseen: 2,
        'needs-independent': 3,
        'unresolved-miss': 4
    };

    /** Independent oracle: the opener must be the lexicographic minimum of (tier, free typing, difficulty, author index). */
    const openerKeyOf = (item: UnitPackItem, reason: AdaptiveSelectionReason): [number, number, number, number] => [
        FRIENDLINESS[reason],
        isFreeTypingItem(item) ? 1 : 0,
        item.difficulty === 'easy' ? 0 : item.difficulty === 'hard' ? 2 : 1,
        practiceOf(STARTER_UNIT_PACKS.findIndex((meta) => meta.pack.items.includes(item))).indexOf(item)
    ];

    /** Numeric lexicographic compare (a string compare would rank `10` before `9`). */
    const keyLess = (a: [number, number, number, number], b: [number, number, number, number]): boolean => {
        for (let index = 0; index < a.length; index += 1) {
            if (a[index] !== b[index]) return a[index] < b[index];
        }
        return false;
    };

    test('every built-in chapter authors all practice items at medium difficulty, which is why the old opener collapsed onto index 0', () => {
        STARTER_UNIT_PACKS.forEach((meta) => {
            const practice = meta.pack.items.filter((item) => item.assessmentRole === 'practice');
            expect(practice.length).toBeGreaterThan(0);
            practice.forEach((item) => expect(item.difficulty).toBe('medium'));
        });
    });

    test('a wrong answer on the first family never becomes the cold open on the next visit to any of the six chapters', () => {
        STARTER_UNIT_PACKS.forEach((meta, packIndex) => {
            const practice = practiceOf(packIndex);
            const events = [eventFor(practice[0], 'miss', 0)];
            const plan = selectAdaptiveSessionItems({ items: meta.pack.items, limit: 10, events, now: NOW });

            expect(plan.mode).toBe('adaptive');
            expect(plan.traces[0].reason).not.toBe('unresolved-miss');
            expect(plan.items[0].itemFamilyId).not.toBe(practice[0].itemFamilyId);
            // Whatever else is chosen, the opener is never the family that was just answered wrong.
            const missedTraces = plan.traces.filter((trace) => trace.reason === 'unresolved-miss');
            expect(missedTraces.every((trace) => trace !== plan.traces[0])).toBe(true);
        });
    });

    test('the day after a first session with a miss on page 1, every chapter revisits that miss — and never opens on it', () => {
        STARTER_UNIT_PACKS.forEach((meta, packIndex) => {
            const practice = practiceOf(packIndex);
            // Day 1: the authored ten pages; page 1 answered wrong, the other nine independently correct, a day ago.
            const firstSession = selectSessionItems(practice, 10);
            const events = firstSession.map((item, idx) => eventFor(item, idx === 0 ? 'miss' : 'decaying', idx));
            const plan = selectAdaptiveSessionItems({ items: meta.pack.items, limit: 10, events, now: NOW });

            expect(plan.mode).toBe('adaptive');
            expect(plan.traces.map((trace) => trace.reason)).toContain('unresolved-miss');
            expect(plan.items.some((item) => item.itemFamilyId === practice[0].itemFamilyId)).toBe(true);
            expect(plan.traces[0].reason).not.toBe('unresolved-miss');
            expect(plan.items[0].itemFamilyId).not.toBe(practice[0].itemFamilyId);
            // A family the learner already answered independently is the warm-up; the miss waits for the core.
            expect(plan.traces[0].reason).toBe('decaying-memory');
        });
    });

    test('every practice family of every chapter is all-medium, so a missed first family used to open by originalIndex — now it never does', () => {
        STARTER_UNIT_PACKS.forEach((meta, packIndex) => {
            const reps = familyRepresentatives(packIndex);
            // Every family missed except the last two: the opener must come from those two.
            const events = reps.slice(0, -2).map((item, idx) => eventFor(item, 'miss', idx));
            const plan = selectAdaptiveSessionItems({ items: meta.pack.items, limit: 10, events, now: NOW });
            const openerFamily = plan.items[0].itemFamilyId;
            expect(reps.slice(-2).map((item) => item.itemFamilyId)).toContain(openerFamily);
            expect(plan.traces[0].reason).toBe('unseen');
        });
    });

    test('a seeded sweep of returning-learner memory states always opens on the lexicographically friendliest selected item', () => {
        // Deterministic LCG so the sweep is byte-identical on every run.
        let seed = 0x5eed1234;
        const next = (): number => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 0x1_0000_0000;
        };
        const STATES: FamilyState[] = ['unseen', 'miss', 'hinted', 'recent', 'decaying'];
        let scenarios = 0;
        let openersOnAMiss = 0;

        STARTER_UNIT_PACKS.forEach((meta, packIndex) => {
            const reps = familyRepresentatives(packIndex);
            for (let round = 0; round < 60; round += 1) {
                const events: LearningEvent[] = [];
                reps.forEach((item, idx) => {
                    const state = STATES[Math.floor(next() * STATES.length)];
                    if (state !== 'unseen') events.push(eventFor(item, state, idx));
                });
                const plan = selectAdaptiveSessionItems({ items: meta.pack.items, limit: 10, events: events.length ? events : [eventFor(reps[0], 'recent', 0)], now: NOW });
                expect(plan.mode).toBe('adaptive');
                expect(plan.items.length).toBeGreaterThan(1);
                expect(plan.traces).toHaveLength(plan.items.length);
                scenarios += 1;

                const keys = plan.items.map((item, idx) => openerKeyOf(item, plan.traces[idx].reason));
                const minKey = keys.reduce((best, key) => (keyLess(key, best) ? key : best));
                expect(keyLess(keys[0], minKey) || keys[0].join() === minKey.join()).toBe(true);

                const anyNonMiss = plan.traces.some((trace) => trace.reason !== 'unresolved-miss');
                if (anyNonMiss && plan.traces[0].reason === 'unresolved-miss') openersOnAMiss += 1;
                // Measurement pools stay untouched on every scenario.
                expect(plan.items.every((item) => item.assessmentRole === 'practice')).toBe(true);
            }
        });
        expect(scenarios).toBe(360);
        expect(openersOnAMiss).toBe(0);
    });

    test('first-visit narrative fidelity is untouched: events from other packs still read as a first visit', () => {
        const practice = GOLDEN_UNIT_PACK.items.filter((item) => item.assessmentRole === 'practice');
        const expected = selectSessionItems(practice, 10);
        const otherPack = practiceOf(1);
        const plan = selectAdaptiveSessionItems({
            items: GOLDEN_UNIT_PACK.items,
            limit: 10,
            events: [eventFor(otherPack[0], 'miss', 0), eventFor(otherPack[1], 'decaying', 1)],
            now: NOW
        });
        expect(plan.mode).toBe('authored');
        expect(plan.items.map((item) => item.id)).toEqual(expected.map((item) => item.id));
        expect(plan.traces.every((trace) => trace.reason === 'unseen')).toBe(true);
    });

    test('Red-Team P1-8: measurement events (delayed-probe/transfer) never cool down practice families, and a backwards clock recovers gracefully', () => {
        const items: AdaptivePackItemLike[] = [
            makeItem({ id: 'p1', itemFamilyId: 'fam_1', contextId: 'ctx_p1' }),
            makeItem({ id: 'p2', itemFamilyId: 'fam_2', contextId: 'ctx_p2' })
        ];

        // A delayed-probe event on fam_1 must NOT trigger returning-mode cooldown on practice fam_1.
        const probeOnlyPlan = selectAdaptiveSessionItems({
            items,
            limit: 2,
            events: [makeEvent({ itemFamilyId: 'fam_1', contextId: 'ctx_p1', assessmentRole: 'delayed-probe', evidenceStrength: 'delayed-independent' })],
            now: NOW
        });
        expect(probeOnlyPlan.mode).toBe('authored');

        // A device clock moved backwards (> 1h earlier than lastIndependentAt) does not trap the item in cooldown.
        const futureTimestamp = NOW + 6 * HOUR_MS;
        const backwardsClock = scoreFamilyForAdaptiveSession({
            attempts: 1,
            latestTimestamp: futureTimestamp,
            latestResult: 'correct',
            latestWasIndependent: true,
            hasAnyIndependentSuccess: true,
            consecutiveIndependentSuccesses: 1,
            lastIndependentAt: futureTimestamp
        }, NOW);
        expect(backwardsClock.reason).toBe('decaying-memory');
        expect(backwardsClock.priority).toBeGreaterThan(0);
    });
});
