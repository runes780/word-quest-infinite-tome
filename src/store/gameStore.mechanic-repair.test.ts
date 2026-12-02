import { useGameStore } from './gameStore';
import { goldenUnitPackMonsters } from '@/lib/data/goldenUnitPack';
import { logLearningEvent } from '@/db/db';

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
    updateSkillMastery: jest.fn(async () => ({ skillTag: 'x', score: 10, state: 'new', attempts: 1, correct: 0, lastReviewedAt: 1, updatedAt: 1 })),
    updateObjectiveMastery: jest.fn(async () => ({
        objectiveId: 'reading_inference', score: 10, state: 'new', attempts: 1, correct: 0,
        attemptsByMode: { choice: 1, 'fill-blank': 0, typing: 0 }, transferAttempts: 0, transferCorrect: 0,
        hintCount: 0, hintRate: 0, lastReviewedAt: 1, nextReviewAt: 1, confidence: 0.1, updatedAt: 1
    })),
    upsertStudyActionExecution: jest.fn(async () => undefined),
    seedSkillMasteryFromLearningEvents: jest.fn(async () => 0),
    getSkillMasteryMap: jest.fn(async () => ({})),
    getSkillReviewRiskMap: jest.fn(async () => ({})),
    getRecentMistakeIntensity: jest.fn(async () => ({}))
}));

const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
};

const mechanic = (id: string) => goldenUnitPackMonsters().find((monster) => (monster as { packItemId: string }).packItemId === id)!;

describe('mechanic items through the live store (wrong answer -> repair round)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        localStorage.clear();
        useGameStore.getState().resetGame();
    });

    test('the queued repair keeps the interaction payload, the mechanic question mode, and the locked objective', async () => {
        const evidence = mechanic('infer-passage-evidence');
        const spotFix = mechanic('past-visited-spot-fix');
        useGameStore.getState().startGame([evidence, spotFix], 'Unit Pack: golden', 'battle', null, { includeRevengeQueue: false });

        const afterStart = useGameStore.getState();
        expect(afterStart.questions[0].interactionPayload?.kind).toBe('evidence-highlight');
        expect(afterStart.questions[0].questionMode).toBe('choice');

        // 'It is lunchtime.' is option index 1 for the evidence item -> wrong.
        const result = useGameStore.getState().answerQuestion(1);
        await flush();

        expect(result.correct).toBe(false);
        const after = useGameStore.getState();
        const repair = after.questions[after.currentIndex + 1];
        console.log('REPAIR', JSON.stringify({
            hasPayload: Boolean(repair?.interactionPayload),
            kind: repair?.interactionPayload?.kind,
            mode: repair?.questionMode,
            isRepair: repair?.isImmediateRepair,
            objective: repair?.learningObjectiveId,
            question: repair?.question
        }));
        expect(repair).toBeTruthy();
        expect(repair.isImmediateRepair).toBe(true);
        expect(repair.interactionPayload).toEqual(evidence.interactionPayload);
        expect(repair.questionMode).toBe('choice');
        expect(repair.learningObjectiveId).toBe('reading_inference');
        expect(logLearningEvent).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'answer', result: 'wrong', learningObjectiveId: 'reading_inference' }));
    });
});

describe('mechanic items through the live store (typing answer -> repair round)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        localStorage.clear();
        useGameStore.getState().resetGame();
    });

    test('a wrong Spot & Fix fix queues a repair that still carries the tokens', async () => {
        const spotFix = mechanic('past-visited-spot-fix');
        const build = mechanic('present-walks-build');
        useGameStore.getState().startGame([spotFix, build], 'Unit Pack: golden', 'battle', null, { includeRevengeQueue: false });

        // Typing path: useBattleAnswerFlow calls answerQuestion(-1, { userResponse }) for a wrong free-text fix.
        const result = useGameStore.getState().answerQuestion(-1, { userResponse: 'visits' });
        await flush();

        expect(result.correct).toBe(false);
        const after = useGameStore.getState();
        const repair = after.questions[after.currentIndex + 1];
        console.log('TYPING_REPAIR', JSON.stringify({
            count: after.questions.length,
            health: after.health,
            nextKind: repair?.interactionPayload?.kind,
            isRepair: repair?.isImmediateRepair,
            question: repair?.question
        }));
        expect(after.questions.length).toBe(3);
        expect(repair.isImmediateRepair).toBe(true);
        expect(repair.interactionPayload?.kind).toBe('spot-fix');
    });
});
