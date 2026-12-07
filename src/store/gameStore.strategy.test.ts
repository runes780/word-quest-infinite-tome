import { useGameStore } from './gameStore';
import { logLearningEvent, reviewCard, updateObjectiveMastery } from '@/db/db';
import { logMistake } from '@/lib/data/mistakes';
import type { Monster } from './gameStore';

jest.mock('@/components/InputSection', () => ({
    getCurrentBlessingEffect: jest.fn(() => null)
}));

jest.mock('@/lib/data/mistakes', () => ({
    logMistake: jest.fn()
}));

jest.mock('@/lib/data/practicePlanRunner', () => {
    const actual = jest.requireActual('@/lib/data/practicePlanRunner');
    return {
        ...actual,
        markPracticePlanRunStepComplete: jest.fn(async () => null)
    };
});

jest.mock('@/components/AchievementSystem', () => ({
    loadPlayerStats: jest.fn(() => ({
        totalCorrect: 0, totalWrong: 0, totalQuestions: 0, maxStreak: 0, currentStreak: 0, totalCriticals: 0,
        totalGoldEarned: 0, totalXpEarned: 0, bossesDefeated: 0, perfectRuns: 0, relicsOwned: 0, potionsUsed: 0,
        daysPlayed: 0, consecutiveDays: 0, vocabMastered: 0, grammarMastered: 0, fastAnswers: 0, hintsUsed: 0,
        revengeCleared: 0, levelsCompleted: 0
    })),
    savePlayerStats: jest.fn(),
    checkAchievements: jest.fn(() => [])
}));

jest.mock('@/db/db', () => ({
    updatePlayerProfile: jest.fn(async () => ({ dailyStreak: 1 })),
    reviewCard: jest.fn(async () => undefined),
    hashQuestion: jest.fn((text: string) => `hash_${text}`),
    logLearningEvent: jest.fn(async () => undefined),
    updateSkillMastery: jest.fn(async () => ({ skillTag: 'x', score: 10, state: 'new', attempts: 1, correct: 1, lastReviewedAt: 1, updatedAt: 1 })),
    updateObjectiveMastery: jest.fn(async () => ({
        objectiveId: 'past_tense_basic', score: 10, state: 'new', attempts: 1, correct: 1,
        attemptsByMode: { choice: 1, 'fill-blank': 0, typing: 0 }, transferAttempts: 0, transferCorrect: 0,
        hintCount: 0, hintRate: 0, lastReviewedAt: 1, nextReviewAt: 1, confidence: 0.1, updatedAt: 1
    })),
    upsertStudyActionExecution: jest.fn(async () => undefined),
    seedSkillMasteryFromLearningEvents: jest.fn(async () => 0),
    getSkillMasteryMap: jest.fn(async () => ({})),
    getSkillReviewRiskMap: jest.fn(async () => ({})),
    getRecentMistakeIntensity: jest.fn(async () => ({}))
}));

type AnswerResult = ReturnType<ReturnType<typeof useGameStore.getState>['answerQuestion']>;

/**
 * Synthetic past-tense item. Level-1 practice with a reviewed objective, so an unaided correct
 * answer is honest `independent` evidence and anything guided collapses to `supported`.
 */
const pastTenseQuestion: Monster = {
    id: 601,
    type: 'grammar',
    question: 'Yesterday, Mia ___ (visit) the library.',
    options: ['visited', 'visits', 'visit', 'visiting'],
    correct_index: 0,
    explanation: 'Yesterday signals the past, so visited is correct.',
    hint: 'Look for the time word.',
    skillTag: 'past_tense:regular_visited',
    difficulty: 'medium',
    questionMode: 'choice',
    correctAnswer: 'visited',
    learningObjectiveId: 'past_tense_basic',
    assessmentRole: 'practice',
    reviewerStatus: 'system-reviewed',
    supportLevel: 1,
    attemptKind: 'practice'
};

const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
};

const state = () => useGameStore.getState();
const answerEvents = () => jest.mocked(logLearningEvent).mock.calls.map(([event]) => event).filter((event) => event.eventType === 'answer');
const lastAnswerEvent = () => answerEvents().at(-1);

function start(questions: Monster[] = [pastTenseQuestion, { ...pastTenseQuestion, id: 602 }]) {
    state().resetGame();
    state().startGame(questions, 'Strategy Pouch Mission', 'battle');
}

describe('gameStore · Strategy Pouch honest telemetry (P06)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        localStorage.clear();
    });

    test('an unaided correct answer is independent evidence with no strategy or twin-check fields', async () => {
        start();
        const result: AnswerResult = state().answerQuestion(0);
        await flush();

        expect(result.correct).toBe(true);
        expect(lastAnswerEvent()).toEqual(expect.objectContaining({
            eventType: 'answer',
            result: 'correct',
            hintUsed: false,
            evidenceStrength: 'independent'
        }));
        expect(lastAnswerEvent()).not.toHaveProperty('strategyUsed');
        expect(lastAnswerEvent()).not.toHaveProperty('isTwinRepairCheck');
        expect(state().userAnswers[0]).toEqual(expect.objectContaining({ evidenceStrength: 'independent' }));
        expect(state().userAnswers[0]).not.toHaveProperty('hintUsed');
        expect(result.progressReward?.kind).toBe('independent-success');
    });

    test('a correct answer after opening a strategy is forced to hintUsed + supported and persists strategyUsed on the local event', async () => {
        start();
        const result: AnswerResult = state().answerQuestion(0, { strategyUsed: 'time-lens' });
        await flush();

        // Local-only telemetry on the learning event (never indexed, never exported).
        expect(lastAnswerEvent()).toEqual(expect.objectContaining({
            eventType: 'answer',
            result: 'correct',
            strategyUsed: 'time-lens',
            hintUsed: true,
            evidenceStrength: 'supported'
        }));
        expect(lastAnswerEvent()?.evidenceStrength).not.toBe('independent');

        // The same honesty everywhere the answer is consumed.
        expect(state().userAnswers[0]).toEqual(expect.objectContaining({
            evidenceStrength: 'supported',
            hintUsed: true
        }));
        expect(state().userAnswers[0]).not.toHaveProperty('strategyUsed');
        expect(updateObjectiveMastery).toHaveBeenCalledWith(expect.objectContaining({ hintUsed: true, result: 'correct' }));
        expect(result.progressReward?.kind).toBe('supported-practice');
        // A guided answer does not fade support for the next item.
        expect(result.scaffoldDecision.reason).toBe('hint-dependence');
    });

    test('defense in depth: a caller that forgets hintUsed cannot smuggle a strategy in as independent evidence', async () => {
        start();
        const result: AnswerResult = state().answerQuestion(0, { hintUsed: false, strategyUsed: 'echo-read' });
        await flush();

        expect(lastAnswerEvent()).toEqual(expect.objectContaining({ hintUsed: true, evidenceStrength: 'supported', strategyUsed: 'echo-read' }));
        expect(state().userAnswers[0]).toEqual(expect.objectContaining({ evidenceStrength: 'supported', hintUsed: true }));
        expect(result.progressReward?.kind).toBe('supported-practice');
        expect(result.scaffoldDecision.reason).toBe('hint-dependence');
    });

    test('a strategy on a delayed-probe or transfer attempt can never become delayed- or transfer-independent evidence', async () => {
        start();
        state().answerQuestion(0, { strategyUsed: 'eliminate-trap' });
        await flush();
        state().nextQuestion();

        promoteCurrentItemToTransfer();
        const result: AnswerResult = state().answerQuestion(0, { strategyUsed: 'subject-link' });
        await flush();

        expect(lastAnswerEvent()).toEqual(expect.objectContaining({ evidenceStrength: 'supported', strategyUsed: 'subject-link', hintUsed: true }));
        expect(['independent', 'delayed-independent', 'transfer-independent']).not.toContain(lastAnswerEvent()?.evidenceStrength);
        expect(result.progressReward?.kind).not.toBe('transfer-success');
    });

    test('a wrong answer after a strategy is still supported evidence and keeps strategyUsed, without touching the mistake record', async () => {
        start();
        state().answerQuestion(1, { strategyUsed: 'eliminate-trap' });
        await flush();

        expect(lastAnswerEvent()).toEqual(expect.objectContaining({ result: 'wrong', evidenceStrength: 'supported', hintUsed: true, strategyUsed: 'eliminate-trap' }));
        expect(logMistake).toHaveBeenCalledTimes(1);
        const mistake = jest.mocked(logMistake).mock.calls[0][0];
        expect(mistake).not.toHaveProperty('strategyUsed');
        expect(mistake).not.toHaveProperty('hintUsed');
    });

    test('a Twin Verification Check persists isTwinRepairCheck: true on the local event, alone and combined with a strategy', async () => {
        const twinQuestion: Monster = {
            ...pastTenseQuestion,
            id: 603,
            isTwinRepairCheck: true,
            repairedFromContextId: 'ctx_original'
        };
        start([pastTenseQuestion, twinQuestion]);

        state().answerQuestion(0);
        await flush();
        expect(lastAnswerEvent()).not.toHaveProperty('isTwinRepairCheck');

        state().nextQuestion();
        expect(state().questions[state().currentIndex]).toMatchObject({ id: twinQuestion.id, isTwinRepairCheck: true });
        state().answerQuestion(0);
        await flush();

        expect(lastAnswerEvent()).toEqual(expect.objectContaining({ isTwinRepairCheck: true, evidenceStrength: 'independent', hintUsed: false }));
        expect(lastAnswerEvent()).not.toHaveProperty('strategyUsed');

        // P12 computes both metrics from the same real events: a twin check answered with a tool.
        start([pastTenseQuestion, twinQuestion]);
        state().nextQuestion();
        state().answerQuestion(0, { strategyUsed: 'time-lens' });
        await flush();
        expect(lastAnswerEvent()).toEqual(expect.objectContaining({
            isTwinRepairCheck: true,
            strategyUsed: 'time-lens',
            hintUsed: true,
            evidenceStrength: 'supported'
        }));
    });

    test('strategy and twin-check fields stay off the FSRS card, the objective mastery updater, and the scaffold decision', async () => {
        start();
        state().answerQuestion(0, { strategyUsed: 'time-lens' });
        await flush();

        const [, , questionData] = jest.mocked(reviewCard).mock.calls.at(-1) as unknown as [string, string, Record<string, unknown>];
        expect(questionData).not.toHaveProperty('strategyUsed');
        expect(questionData).not.toHaveProperty('isTwinRepairCheck');
        expect(questionData).not.toHaveProperty('hintUsed');

        const masteryInput = jest.mocked(updateObjectiveMastery).mock.calls.at(-1)?.[0];
        expect(masteryInput).not.toHaveProperty('strategyUsed');
        expect(masteryInput).not.toHaveProperty('isTwinRepairCheck');
        expect(masteryInput).toHaveProperty('hintUsed', true);
    });

    test('the standalone hint event from recordHintUsed is unchanged by strategy telemetry', async () => {
        start();
        state().recordHintUsed();
        await flush();

        const hintEvent = jest.mocked(logLearningEvent).mock.calls.at(-1)?.[0];
        expect(hintEvent).toEqual(expect.objectContaining({ eventType: 'hint', hintUsed: true, questionId: pastTenseQuestion.id }));
        expect(hintEvent).not.toHaveProperty('strategyUsed');
    });
});

/** Re-labels the current item as a reviewed transfer probe so the delayed/transfer evidence paths are exercised. */
function promoteCurrentItemToTransfer() {
    useGameStore.setState((previous) => ({
        questions: previous.questions.map((question, index) => index === previous.currentIndex
            ? {
                ...question,
                assessmentRole: 'transfer',
                transferDistance: 'near',
                attemptKind: 'transfer',
                supportLevel: 0
            }
            : question)
    }));
}
