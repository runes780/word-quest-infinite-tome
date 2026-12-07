import { act, renderHook } from '@testing-library/react';
import type { GameState, Monster } from '@/store/gameStore';
import { useBattleAnswerFlow } from './useBattleAnswerFlow';

const question: Monster = {
    id: 1,
    type: 'vocab',
    question: 'Choose apple.',
    options: ['apple', 'banana', 'orange', 'pear'],
    correct_index: 0,
    explanation: 'apple is correct',
    skillTag: 'vocab_core',
    difficulty: 'medium',
    questionMode: 'choice',
    correctAnswer: 'apple'
};

const correctResult: ReturnType<GameState['answerQuestion']> = {
    correct: true,
    explanation: 'apple is correct',
    damageDealt: 1,
    isCritical: false,
    isSuperEffective: false,
    progressReward: {
        kind: 'independent-success',
        xp: 12,
        gold: 6,
        counted: true
    },
    scaffoldDecision: {
        transition: 'hold',
        reason: 'collect-more-evidence',
        nextSupportLevel: 1,
        nextAttemptKind: 'practice',
        evidence: {
            recentAttempts: 1,
            recentCorrect: 1,
            recentHintUses: 0,
            consecutiveWrong: 0,
            consecutiveNoHintSuccessesAtLevel: 1,
            transferAttempts: 0,
            transferCorrect: 0
        }
    }
};

function setup(overrides: Partial<Parameters<typeof useBattleAnswerFlow>[0]> = {}) {
    const answerQuestion = jest.fn(() => correctResult);
    const recordHintUsed = jest.fn();
    const onAnswerRecorded = jest.fn();
    const markWrongFeedback = jest.fn();
    const triggerCorrectFeedback = jest.fn();
    const options: Parameters<typeof useBattleAnswerFlow>[0] = {
        currentQuestion: question,
        language: 'en',
        health: 3,
        masteryBySkill: {},
        reviewRiskBySkill: {},
        recentMistakeBySkill: {},
        answerQuestion,
        recordHintUsed,
        onAnswerRecorded,
        markWrongFeedback,
        triggerCorrectFeedback,
        ...overrides
    };

    return {
        ...renderHook(() => useBattleAnswerFlow(options)),
        answerQuestion,
        recordHintUsed,
        onAnswerRecorded,
        markWrongFeedback,
        triggerCorrectFeedback
    };
}

describe('useBattleAnswerFlow', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test('records one productive answer and forwards the store result to combat feedback', () => {
        const flow = setup();

        act(() => flow.result.current.handleTextQuestionAnswer(true, 'apple'));

        expect(flow.answerQuestion).toHaveBeenCalledWith(0, { userResponse: 'apple' });
        expect(flow.onAnswerRecorded).toHaveBeenCalledTimes(1);
        expect(flow.triggerCorrectFeedback).toHaveBeenCalledWith(correctResult);
        expect(flow.result.current.showResult).toBe(true);
        expect(flow.result.current.selectedOption).toBe(0);
        expect(flow.result.current.progressReward).toEqual(correctResult.progressReward);
    });

    test('records hint use only when opening the hint', () => {
        const flow = setup();

        act(() => flow.result.current.toggleHint());
        act(() => flow.result.current.toggleHint());

        expect(flow.recordHintUsed).toHaveBeenCalledTimes(1);
        expect(flow.result.current.showHint).toBe(false);
    });

    test('attaches opened hint use to the answer evidence', () => {
        const flow = setup();

        act(() => flow.result.current.toggleHint());
        act(() => flow.result.current.handleOptionClick(0));

        expect(flow.answerQuestion).toHaveBeenCalledWith(0, { hintUsed: true });
    });

    test('forwards optional confidence with the answer and clears it for the next question', () => {
        const flow = setup();

        act(() => flow.result.current.setSelfConfidence('high'));
        act(() => flow.result.current.handleOptionClick(0));

        expect(flow.answerQuestion).toHaveBeenCalledWith(0, { selfConfidence: 'high' });
        expect(flow.result.current.selfConfidence).toBe('high');

        act(() => flow.result.current.resetAnswerState());
        expect(flow.result.current.selfConfidence).toBeUndefined();
        expect(flow.result.current.progressReward).toBeNull();
    });

    test('opens mentor support after a high-value mistake and clears the timer on unmount', () => {
        const wrongResult = { ...correctResult, correct: false };
        const answerQuestion = jest.fn(() => wrongResult);
        const flow = setup({
            answerQuestion,
            masteryBySkill: {
                vocab_core: {
                    skillTag: 'vocab_core',
                    score: 0,
                    state: 'new',
                    attempts: 1,
                    correct: 0,
                    lastReviewedAt: 1,
                    updatedAt: 1
                }
            }
        });

        act(() => flow.result.current.handleOptionClick(1));
        act(() => jest.advanceTimersByTime(1500));

        expect(flow.markWrongFeedback).toHaveBeenCalledTimes(1);
        expect(flow.result.current.showMentor).toBe(true);

        flow.unmount();
        expect(() => jest.runAllTimers()).not.toThrow();
    });
});

describe('useBattleAnswerFlow Strategy Pouch (P06)', () => {
    // 'Yesterday, Mia ___ (visit) the library.' · time-lens, eliminate-trap, echo-read are offered.
    const strategyQuestion: Monster = {
        ...question,
        id: 7,
        type: 'grammar',
        question: 'Yesterday, Mia ___ (visit) the library.',
        options: ['visited', 'visits', 'visit', 'visiting'],
        correct_index: 0,
        correctAnswer: 'visited',
        learningObjectiveId: 'past_tense_basic'
    };

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test('opening a tool records the hint once, keeps the first tool as strategyUsed, and forwards hintUsed + strategyUsed with a choice answer', () => {
        const flow = setup({ currentQuestion: strategyQuestion });

        act(() => flow.result.current.handleUseStrategy('time-lens'));
        expect(flow.recordHintUsed).toHaveBeenCalledTimes(1);
        expect(flow.result.current.strategyUsed).toBe('time-lens');
        expect(flow.result.current.strategyResult?.strategyId).toBe('time-lens');

        // A second tool is still one hint per question; the first tool stays recorded for telemetry.
        act(() => flow.result.current.handleUseStrategy('echo-read'));
        expect(flow.recordHintUsed).toHaveBeenCalledTimes(1);
        expect(flow.result.current.strategyUsed).toBe('time-lens');
        expect(flow.result.current.strategyResult?.strategyId).toBe('echo-read');

        // Opening the standard hint afterwards does not double-count the same guided attempt.
        act(() => flow.result.current.toggleHint());
        expect(flow.recordHintUsed).toHaveBeenCalledTimes(1);
        expect(flow.result.current.showHint).toBe(true);

        act(() => flow.result.current.handleOptionClick(0));
        expect(flow.answerQuestion).toHaveBeenCalledWith(0, { hintUsed: true, strategyUsed: 'time-lens' });
    });

    test('typing and voice answers carry the strategy too', () => {
        const flow = setup({ currentQuestion: strategyQuestion });
        act(() => flow.result.current.handleUseStrategy('time-lens'));

        act(() => flow.result.current.handleTextQuestionAnswer(true, 'visited'));
        expect(flow.answerQuestion).toHaveBeenLastCalledWith(0, { userResponse: 'visited', hintUsed: true, strategyUsed: 'time-lens' });

        act(() => flow.result.current.handleVoiceAnswer(true, 'visited'));
        expect(flow.answerQuestion).toHaveBeenLastCalledWith(0, { userResponse: 'visited', hintUsed: true, strategyUsed: 'time-lens' });
    });

    test('eliminate-trap accumulates crossed-out options (never the answer) and stops once two remain', () => {
        const flow = setup({ currentQuestion: strategyQuestion });

        act(() => flow.result.current.handleUseStrategy('eliminate-trap'));
        expect(flow.result.current.eliminatedOptions).toHaveLength(1);
        const first = flow.result.current.eliminatedOptions[0];
        expect(first).not.toBe('visited');

        act(() => flow.result.current.handleUseStrategy('eliminate-trap'));
        expect(flow.result.current.eliminatedOptions).toHaveLength(2);
        expect(flow.result.current.eliminatedOptions).toContain(first);
        expect(flow.result.current.eliminatedOptions).not.toContain('visited');

        // A third would leave a single option, i.e. the answer: the engine refuses and nothing changes.
        act(() => flow.result.current.handleUseStrategy('eliminate-trap'));
        expect(flow.result.current.eliminatedOptions).toHaveLength(2);
        expect(flow.recordHintUsed).toHaveBeenCalledTimes(1);
    });

    test('a tool that cannot honestly run here records nothing', () => {
        const flow = setup({ currentQuestion: strategyQuestion });
        // subject-link is not offered for past-tense items, so the engine returns null.
        act(() => flow.result.current.handleUseStrategy('subject-link'));
        expect(flow.recordHintUsed).not.toHaveBeenCalled();
        expect(flow.result.current.strategyUsed).toBeNull();
        expect(flow.result.current.strategyResult).toBeNull();

        act(() => flow.result.current.handleOptionClick(0));
        expect(flow.answerQuestion).toHaveBeenCalledWith(0, undefined);
    });

    test('ignores tool use once the result is shown', () => {
        const flow = setup({ currentQuestion: strategyQuestion });
        act(() => flow.result.current.handleOptionClick(0));
        act(() => flow.result.current.handleUseStrategy('time-lens'));
        expect(flow.recordHintUsed).not.toHaveBeenCalled();
        expect(flow.result.current.strategyUsed).toBeNull();
    });

    test('resetAnswerState clears every tool for the next item', () => {
        const flow = setup({ currentQuestion: strategyQuestion });
        act(() => flow.result.current.handleUseStrategy('eliminate-trap'));
        expect(flow.result.current.strategyUsed).toBe('eliminate-trap');
        expect(flow.result.current.eliminatedOptions.length).toBeGreaterThan(0);

        act(() => flow.result.current.resetAnswerState());
        expect(flow.result.current.strategyUsed).toBeNull();
        expect(flow.result.current.strategyResult).toBeNull();
        expect(flow.result.current.eliminatedOptions).toEqual([]);
    });

    test('resets tool state when the host moves to another item without calling resetAnswerState', () => {
        const answerQuestion = jest.fn(() => correctResult);
        const options = {
            language: 'en' as const,
            health: 3,
            masteryBySkill: {},
            reviewRiskBySkill: {},
            recentMistakeBySkill: {},
            answerQuestion,
            recordHintUsed: jest.fn(),
            onAnswerRecorded: jest.fn(),
            markWrongFeedback: jest.fn(),
            triggerCorrectFeedback: jest.fn()
        };
        const { result, rerender } = renderHook(
            ({ currentQuestion }: { currentQuestion: Monster }) => useBattleAnswerFlow({ ...options, currentQuestion }),
            { initialProps: { currentQuestion: strategyQuestion } }
        );

        act(() => result.current.handleUseStrategy('eliminate-trap'));
        expect(result.current.strategyUsed).toBe('eliminate-trap');
        expect(result.current.eliminatedOptions.length).toBeGreaterThan(0);

        rerender({ currentQuestion: { ...question, id: 99 } });
        expect(result.current.strategyUsed).toBeNull();
        expect(result.current.strategyResult).toBeNull();
        expect(result.current.eliminatedOptions).toEqual([]);

        act(() => result.current.handleOptionClick(0));
        expect(answerQuestion).toHaveBeenCalledWith(0, undefined);
    });
});
