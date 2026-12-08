import type { LearningEvent } from '@/db/db';
import { LINGUISTIC_STRATEGY_IDS, type LinguisticStrategyId } from './linguisticStrategies';
import { STRATEGY_PRIVACY_FLOOR, deriveStrategyIndependence } from './strategyAnalytics';

const NOW = 1_700_000_000_000;
const MINUTE = 60_000;

function answer(overrides: Partial<LearningEvent> & { learningObjectiveId: string; timestamp: number }): LearningEvent {
    return {
        eventType: 'answer',
        result: 'correct',
        evidenceStrength: 'independent',
        supportLevel: 1,
        source: 'battle',
        ...overrides
    } as LearningEvent;
}

function withStrategy(strategyUsed: LinguisticStrategyId, overrides: Partial<LearningEvent> & { learningObjectiveId: string; timestamp: number }): LearningEvent {
    return answer({ result: 'wrong', evidenceStrength: 'supported', hintUsed: true, strategyUsed, ...overrides });
}

function withTwinCheck(overrides: Partial<LearningEvent> & { learningObjectiveId: string; timestamp: number }): LearningEvent {
    return answer({ isTwinRepairCheck: true, ...overrides });
}

function emptyByStrategy(): Record<LinguisticStrategyId, number> {
    return { 'time-lens': 0, 'subject-link': 0, 'eliminate-trap': 0, 'echo-read': 0 };
}

describe('deriveStrategyIndependence', () => {
    test('exports a privacy floor of 3 and exposes the privacy floor to callers', () => {
        expect(STRATEGY_PRIVACY_FLOOR).toBe(3);
    });

    test('returns an all-zero summary for empty, null, undefined, and non-array input', () => {
        const expected = {
            strategyUsedCount: 0,
            byStrategy: emptyByStrategy(),
            topStrategy: null,
            independentAfterStrategyCount: 0,
            independentAfterStrategyObjectives: [],
            twinChecksAttempted: 0,
            twinChecksCorrect: 0,
            twinTransferRate: null
        };
        expect(deriveStrategyIndependence([])).toEqual(expected);
        expect(deriveStrategyIndependence(null)).toEqual(expected);
        expect(deriveStrategyIndependence(undefined)).toEqual(expected);
        expect(deriveStrategyIndependence('nope' as unknown as LearningEvent[])).toEqual(expected);
    });

    test('lists every registered strategy in registry order with zero counts', () => {
        const summary = deriveStrategyIndependence([]);
        expect(Object.keys(summary.byStrategy)).toEqual([...LINGUISTIC_STRATEGY_IDS]);
        expect(Object.values(summary.byStrategy)).toEqual([0, 0, 0, 0]);
    });

    test('ignores non-qualifying events even when they carry strategy or twin-check tags', () => {
        const summary = deriveStrategyIndependence([
            { eventType: 'hint', source: 'battle', timestamp: NOW, learningObjectiveId: 'past_tense_basic', strategyUsed: 'time-lens', isTwinRepairCheck: true } as LearningEvent,
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, evidenceStrength: 'no-credit', strategyUsed: 'time-lens', isTwinRepairCheck: true }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 1, evidenceStrength: undefined }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 2, eventType: 'session_complete' })
        ]);
        expect(summary).toEqual(expect.objectContaining({
            strategyUsedCount: 0,
            topStrategy: null,
            independentAfterStrategyCount: 0,
            twinChecksAttempted: 0,
            twinChecksCorrect: 0,
            twinTransferRate: null
        }));
    });

    test('ignores strategy tags that are not registered strategy ids', () => {
        const summary = deriveStrategyIndependence([
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, evidenceStrength: 'supported', hintUsed: true, strategyUsed: 'bogus-tool' as unknown as LinguisticStrategyId }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + MINUTE })
        ]);
        expect(summary.strategyUsedCount).toBe(0);
        expect(summary.topStrategy).toBeNull();
        // Without a real earlier tool use the later independent answer is not an "after strategy" success.
        expect(summary.independentAfterStrategyCount).toBe(0);
    });

    test('sorts chronologically without mutating the input, so newest-first (reversed) arrays derive the same summary', () => {
        const ascending = [
            withStrategy('time-lens', { learningObjectiveId: 'past_tense_basic', timestamp: NOW }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + MINUTE }),
            withTwinCheck({ learningObjectiveId: 'present_simple', timestamp: NOW + 2 * MINUTE, result: 'wrong', evidenceStrength: 'supported' }),
            withTwinCheck({ learningObjectiveId: 'present_simple', timestamp: NOW + 3 * MINUTE }),
            withTwinCheck({ learningObjectiveId: 'reading_detail', timestamp: NOW + 4 * MINUTE, evidenceStrength: 'transfer-independent' })
        ];
        const descending = [...ascending].reverse();
        const scrambled = [ascending[3], ascending[0], ascending[4], ascending[2], ascending[1]];
        const snapshot = [...descending];

        const expected = deriveStrategyIndependence(ascending);
        expect(expected).toEqual(expect.objectContaining({
            strategyUsedCount: 1,
            independentAfterStrategyCount: 1,
            independentAfterStrategyObjectives: ['past_tense_basic'],
            twinChecksAttempted: 3,
            twinChecksCorrect: 2,
            twinTransferRate: 2 / 3
        }));
        expect(deriveStrategyIndependence(descending)).toEqual(expected);
        expect(deriveStrategyIndependence(scrambled)).toEqual(expected);
        // The caller's array is left exactly as it was handed over.
        expect(descending).toEqual(snapshot);
    });

    test('counts byStrategy accurately and breaks top-strategy ties in registry order', () => {
        const events = [
            withStrategy('echo-read', { learningObjectiveId: 'past_tense_basic', timestamp: NOW }),
            withStrategy('time-lens', { learningObjectiveId: 'past_tense_basic', timestamp: NOW + MINUTE }),
            withStrategy('time-lens', { learningObjectiveId: 'present_simple', timestamp: NOW + 2 * MINUTE, result: 'correct' }),
            withStrategy('subject-link', { learningObjectiveId: 'present_simple', timestamp: NOW + 3 * MINUTE }),
            withStrategy('eliminate-trap', { learningObjectiveId: 'reading_detail', timestamp: NOW + 4 * MINUTE })
        ];
        const summary = deriveStrategyIndependence(events);
        expect(summary.strategyUsedCount).toBe(5);
        expect(summary.byStrategy).toEqual({ 'time-lens': 2, 'subject-link': 1, 'eliminate-trap': 1, 'echo-read': 1 });
        expect(summary.topStrategy).toEqual({ id: 'time-lens', count: 2 });

        // time-lens and echo-read tie at 2: the earlier registry entry wins, deterministically.
        const tied = deriveStrategyIndependence([...events, withStrategy('echo-read', { learningObjectiveId: 'reading_inference', timestamp: NOW + 5 * MINUTE })]);
        expect(tied.strategyUsedCount).toBe(6);
        expect(tied.topStrategy).toEqual({ id: 'time-lens', count: 2 });

        const laterToolLeads = deriveStrategyIndependence([...events, withStrategy('echo-read', { learningObjectiveId: 'reading_inference', timestamp: NOW + 5 * MINUTE }), withStrategy('echo-read', { learningObjectiveId: 'reading_inference', timestamp: NOW + 6 * MINUTE })]);
        expect(laterToolLeads.topStrategy).toEqual({ id: 'echo-read', count: 3 });
    });

    test('counts an independent success only when it comes strictly after a strategy use on the same objective', () => {
        const summary = deriveStrategyIndependence([
            // Independent BEFORE any tool on this objective: not "after strategy".
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW }),
            withStrategy('time-lens', { learningObjectiveId: 'past_tense_basic', timestamp: NOW + MINUTE }),
            // Same timestamp as the tool use: not strictly later, so not counted.
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + MINUTE }),
            // Independent AFTER the tool on the SAME objective: counted (delayed and transfer evidence too).
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 2 * MINUTE }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 3 * MINUTE, evidenceStrength: 'delayed-independent', assessmentRole: 'delayed-probe' }),
            // Independent on a DIFFERENT objective that never saw a tool: not counted.
            answer({ learningObjectiveId: 'reading_detail', timestamp: NOW + 4 * MINUTE }),
            // Supported / hinted / tool-assisted answers after the tool: not counted.
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 5 * MINUTE, evidenceStrength: 'supported', hintUsed: true }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 6 * MINUTE, evidenceStrength: 'supported', strategyUsed: 'echo-read' }),
            // A wrong unassisted answer after the tool: not a success.
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 7 * MINUTE, result: 'wrong' })
        ]);
        expect(summary.strategyUsedCount).toBe(2);
        expect(summary.independentAfterStrategyCount).toBe(2);
        expect(summary.independentAfterStrategyObjectives).toEqual(['past_tense_basic']);
    });

    test('does not count independent answers on an objective whose only tool use came later', () => {
        const summary = deriveStrategyIndependence([
            answer({ learningObjectiveId: 'present_simple', timestamp: NOW }),
            answer({ learningObjectiveId: 'present_simple', timestamp: NOW + MINUTE }),
            withStrategy('subject-link', { learningObjectiveId: 'present_simple', timestamp: NOW + 2 * MINUTE })
        ]);
        expect(summary.strategyUsedCount).toBe(1);
        expect(summary.independentAfterStrategyCount).toBe(0);
        expect(summary.independentAfterStrategyObjectives).toEqual([]);
    });

    test('lists objectives showing strategy-to-independence progression in order of first qualifying success', () => {
        const summary = deriveStrategyIndependence([
            withStrategy('time-lens', { learningObjectiveId: 'past_tense_basic', timestamp: NOW }),
            withStrategy('eliminate-trap', { learningObjectiveId: 'reading_inference', timestamp: NOW + MINUTE }),
            withStrategy('subject-link', { learningObjectiveId: 'present_simple', timestamp: NOW + 2 * MINUTE }),
            answer({ learningObjectiveId: 'present_simple', timestamp: NOW + 3 * MINUTE }),
            answer({ learningObjectiveId: 'reading_inference', timestamp: NOW + 4 * MINUTE }),
            answer({ learningObjectiveId: 'present_simple', timestamp: NOW + 5 * MINUTE }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 6 * MINUTE })
        ]);
        expect(summary.independentAfterStrategyCount).toBe(4);
        expect(summary.independentAfterStrategyObjectives).toEqual(['present_simple', 'reading_inference', 'past_tense_basic']);
    });

    test('skips the per-objective progression check for events without a learning objective', () => {
        const summary = deriveStrategyIndependence([
            { ...withStrategy('time-lens', { learningObjectiveId: 'past_tense_basic', timestamp: NOW }), learningObjectiveId: undefined },
            { ...answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + MINUTE }), learningObjectiveId: undefined }
        ]);
        expect(summary.strategyUsedCount).toBe(1);
        expect(summary.independentAfterStrategyCount).toBe(0);
        expect(summary.independentAfterStrategyObjectives).toEqual([]);
    });

    test('hides the twin transfer rate below 3 attempts and returns the exact ratio from 3 attempts on', () => {
        expect(deriveStrategyIndependence([]).twinTransferRate).toBeNull();

        const one = deriveStrategyIndependence([withTwinCheck({ learningObjectiveId: 'past_tense_basic', timestamp: NOW })]);
        expect(one.twinChecksAttempted).toBe(1);
        expect(one.twinChecksCorrect).toBe(1);
        expect(one.twinTransferRate).toBeNull();

        const two = deriveStrategyIndependence([
            withTwinCheck({ learningObjectiveId: 'past_tense_basic', timestamp: NOW }),
            withTwinCheck({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + MINUTE, result: 'wrong', evidenceStrength: 'supported', hintUsed: true })
        ]);
        expect(two.twinChecksAttempted).toBe(2);
        expect(two.twinChecksCorrect).toBe(1);
        expect(two.twinTransferRate).toBeNull();

        const three = deriveStrategyIndependence([
            withTwinCheck({ learningObjectiveId: 'past_tense_basic', timestamp: NOW }),
            withTwinCheck({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + MINUTE, result: 'wrong', evidenceStrength: 'supported', hintUsed: true }),
            withTwinCheck({ learningObjectiveId: 'present_simple', timestamp: NOW + 2 * MINUTE, evidenceStrength: 'delayed-independent' })
        ]);
        expect(three.twinChecksAttempted).toBe(3);
        expect(three.twinChecksCorrect).toBe(2);
        expect(three.twinTransferRate).toBeCloseTo(2 / 3);

        const four = deriveStrategyIndependence([
            ...Array.from({ length: 3 }, (_, index) => withTwinCheck({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + index * MINUTE, result: 'wrong', evidenceStrength: 'supported', hintUsed: true })),
            withTwinCheck({ learningObjectiveId: 'present_simple', timestamp: NOW + 4 * MINUTE })
        ]);
        expect(four.twinChecksAttempted).toBe(4);
        expect(four.twinChecksCorrect).toBe(1);
        expect(four.twinTransferRate).toBe(0.25);
    });

    test('twin checks flagged false or missing are never counted, and twin checks never affect strategy counts', () => {
        const summary = deriveStrategyIndependence([
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, isTwinRepairCheck: false }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + MINUTE }),
            withTwinCheck({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 2 * MINUTE })
        ]);
        expect(summary.twinChecksAttempted).toBe(1);
        expect(summary.twinChecksCorrect).toBe(1);
        expect(summary.strategyUsedCount).toBe(0);
        expect(summary.independentAfterStrategyCount).toBe(0);
    });

    test('produces only counts and objective ids: no question text, answers, or learner identity', () => {
        const summary = deriveStrategyIndependence([
            withStrategy('time-lens', { learningObjectiveId: 'past_tense_basic', timestamp: NOW, questionHash: 'SENTINEL_HASH', causeTag: 'past tense' }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + MINUTE, questionId: 42, latencyMs: 1234, selfConfidence: 'high' }),
            withTwinCheck({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 2 * MINUTE })
        ]);
        const serialized = JSON.stringify(summary);
        expect(serialized).not.toContain('SENTINEL');
        expect(serialized).not.toContain('42');
        expect(serialized).not.toContain('1234');
        expect(Object.keys(summary).sort()).toEqual([
            'byStrategy',
            'independentAfterStrategyCount',
            'independentAfterStrategyObjectives',
            'strategyUsedCount',
            'topStrategy',
            'twinChecksAttempted',
            'twinChecksCorrect',
            'twinTransferRate'
        ]);
    });
});
