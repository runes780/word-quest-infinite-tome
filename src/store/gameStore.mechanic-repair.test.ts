import { useGameStore, type Monster } from './gameStore';
import { goldenUnitPackMonsters } from '@/lib/data/goldenUnitPack';
import { setActiveUnitPack } from '@/lib/data/learningRunAdapter';
import { logLearningEvent } from '@/db/db';
import { getCurrentBlessingEffect } from '@/components/InputSection';

// The blessing accessor is mocked so a test can dial in a punishing blessing for the zero-penalty checks.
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

describe('unit pack sessions are zero-penalty (Pedagogy V2 / P08)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        localStorage.clear();
        setActiveUnitPack(null);
        jest.mocked(getCurrentBlessingEffect).mockReturnValue(null);
        useGameStore.getState().resetGame();
    });

    afterEach(() => {
        setActiveUnitPack(null);
        jest.mocked(getCurrentBlessingEffect).mockReturnValue(null);
    });

    const goldenPractice = () => goldenUnitPackMonsters().filter((monster) => monster.assessmentRole === 'practice');
    const wrongIndexFor = () => {
        const question = useGameStore.getState().questions[useGameStore.getState().currentIndex];
        return question.options.findIndex((_, index) => index !== question.correct_index);
    };

    test('a wrong answer in a Golden Pack session costs no health, no gold, and no streak, and still opens a repair round', async () => {
        useGameStore.getState().startGame([mechanic('infer-passage-evidence'), mechanic('past-visited-spot-fix')], 'Unit Pack: golden', 'battle', null, { includeRevengeQueue: false });
        useGameStore.setState({
            playerStats: { ...useGameStore.getState().playerStats, gold: 25, streak: 2 }
        });
        const before = useGameStore.getState();

        const result = useGameStore.getState().answerQuestion(1);
        await flush();

        expect(result.correct).toBe(false);
        expect(result.repairQueued).toBe(true);
        const after = useGameStore.getState();
        expect(after.health).toBe(before.health);
        expect(after.isGameOver).toBe(false);
        expect(after.playerStats.gold).toBe(25);
        expect(after.playerStats.streak).toBe(2);
        expect(after.questions[after.currentIndex + 1].isImmediateRepair).toBe(true);
        // The miss is still recorded honestly as a wrong answer.
        expect(logLearningEvent).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'answer', result: 'wrong' }));
    });

    test('even a punishing blessing cannot take health or gold in a pack session', async () => {
        jest.mocked(getCurrentBlessingEffect).mockReturnValue({ damageTaken: 5, goldPenalty: 20 });
        useGameStore.getState().startGame(goldenPractice().slice(0, 3), 'Unit Pack: golden', 'battle', null, { includeRevengeQueue: false });
        useGameStore.setState({
            playerStats: { ...useGameStore.getState().playerStats, gold: 25, streak: 2 }
        });

        useGameStore.getState().answerQuestion(wrongIndexFor());
        await flush();

        const after = useGameStore.getState();
        expect(after.health).toBe(3);
        expect(after.isGameOver).toBe(false);
        expect(after.playerStats.gold).toBe(25);
        expect(after.playerStats.streak).toBe(2);
    });

    test('three misses in a row never end a pack session', async () => {
        useGameStore.getState().startGame(goldenPractice().slice(0, 3), 'Unit Pack: golden', 'battle', null, { includeRevengeQueue: false });

        for (let attempt = 0; attempt < 3; attempt += 1) {
            useGameStore.getState().answerQuestion(wrongIndexFor());
            await flush();
            useGameStore.getState().nextQuestion();
        }

        const after = useGameStore.getState();
        expect(after.health).toBe(3);
        expect(after.isGameOver).toBe(false);
        expect(after.playerStats.streak).toBe(0);
    });

    test('a standard mission with the same content keeps the legacy penalty rule', async () => {
        jest.mocked(getCurrentBlessingEffect).mockReturnValue({ damageTaken: 1, goldPenalty: 10 });
        useGameStore.getState().startGame(
            goldenPractice().slice(0, 3).map(stripPackProvenance),
            'Custom Mission',
            'battle',
            null,
            { includeRevengeQueue: false }
        );
        useGameStore.setState({
            playerStats: { ...useGameStore.getState().playerStats, gold: 25, streak: 2 }
        });

        useGameStore.getState().answerQuestion(wrongIndexFor());
        await flush();

        const after = useGameStore.getState();
        expect(after.health).toBe(2);
        expect(after.playerStats.gold).toBe(15);
        expect(after.playerStats.streak).toBe(0);
    });

    test('a Twin Verification Check drawn from an active pack does not switch a standard mission to zero penalty', async () => {
        const [first, second, sibling] = goldenPractice();
        useGameStore.getState().startGame(
            [stripPackProvenance(first), stripPackProvenance(second)],
            'Custom Mission',
            'battle',
            null,
            { includeRevengeQueue: false }
        );
        // After a successful repair the store schedules a twin from the active pack; such a twin
        // carries pack provenance but must not re-classify the mission halfway through.
        const twin = { ...sibling, id: 2_000_001, isTwinRepairCheck: true, isImmediateRepair: false };
        useGameStore.setState({ questions: [...useGameStore.getState().questions, twin] });
        useGameStore.setState({
            playerStats: { ...useGameStore.getState().playerStats, gold: 25, streak: 2 }
        });

        useGameStore.getState().answerQuestion(wrongIndexFor());
        await flush();

        const after = useGameStore.getState();
        expect(after.health).toBe(2);
        expect(after.playerStats.streak).toBe(0);
    });
});

/** The same reviewed content without its pack provenance, i.e. what a standard mission would hold. */
function stripPackProvenance<T extends Monster>(monster: T): Monster {
    const copy: Monster = { ...monster };
    delete (copy as { packItemId?: string }).packItemId;
    delete (copy as { contentPackId?: string }).contentPackId;
    delete (copy as { contentPackVersion?: number }).contentPackVersion;
    return copy;
}
