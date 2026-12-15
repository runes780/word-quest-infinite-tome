import type { LearningRunState } from '@/lib/data/learningRunEngine';
import type { MasteryState, SkillMasteryRecord } from '@/db/db';
import type { GameState, MasteryCelebration, Monster, PlayerStats, StoreSet } from '@/store/types';
import {
    LEARNING_RUN_DUPLICATE_EVIDENCE_WINDOW_MS,
    applySkillMasteryResult,
    masteryBonusByState,
    notifyLearningEvidenceUpdated,
    persistAnswerLearningEvidence,
    planMasteryUpgradeReward
} from '@/store/modules/answerPersistence';
import { buildAnswerLearningEvidence, type AnswerLearningEvidence } from '@/store/modules/answerLearningEvidence';
import { applyProgressionReward } from '@/store/modules/economyRewards';
import {
    logLearningEvent,
    reviewCard,
    updateObjectiveMastery,
    updatePlayerProfile,
    updateSkillMastery
} from '@/db/db';
import { logMistake } from '@/lib/data/mistakes';
import { savePlayerStats } from '@/components/AchievementSystem';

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

jest.mock('@/lib/data/mistakes', () => ({ logMistake: jest.fn() }));

jest.mock('@/db/db', () => ({
    updatePlayerProfile: jest.fn(async () => ({ dailyStreak: 1 })),
    reviewCard: jest.fn(async () => undefined),
    logLearningEvent: jest.fn(async () => undefined),
    updateSkillMastery: jest.fn(),
    updateObjectiveMastery: jest.fn(async () => ({}))
}));

const baseQuestion: Monster = {
    id: 1,
    type: 'vocab',
    question: 'apple',
    options: ['apple', 'banana', 'orange'],
    correct_index: 0,
    explanation: 'apple is correct',
    skillTag: 'vocab_core',
    difficulty: 'medium',
    questionMode: 'choice',
    correctAnswer: 'apple',
    learningObjectiveId: 'vocab_context_meaning',
    objectiveConfidence: 0.92,
    sourceContextSpan: 'The apple is red.',
    supportLevel: 3,
    attemptKind: 'practice'
};

const practiceOnlyFormQuestion: Monster = {
    ...baseQuestion,
    id: 77,
    question: 'Read: "Mia was ___ about her gift." What is the word?',
    options: ['excited', 'quiet', 'small', 'late'],
    correctAnswer: 'excited',
    sourceContextSpan: 'Mia was excited about her gift.',
    supportLevel: 1,
    itemFamilyId: 'ltf_excited',
    learningTask: {
        schemaVersion: 1,
        targetFacet: 'vocab-form',
        cognitiveAction: 'retrieve-form',
        contextRelation: 'same-source',
        measurementEligibility: 'practice-only',
        encounterRole: 'skirmish'
    }
};

const activeRun = { runId: 'run_1', phase: 'encounter', selectedNodeId: 'node_1' } as unknown as LearningRunState;

const masteryRecord = (state: MasteryState, overrides: Partial<SkillMasteryRecord> = {}): SkillMasteryRecord => ({
    skillTag: 'vocab_core',
    score: state === 'mastered' ? 100 : 28,
    state,
    attempts: 1,
    correct: 1,
    lastReviewedAt: 1,
    updatedAt: 1,
    ...overrides
});

const evidenceFor = (question: Monster, result: 'correct' | 'wrong', isCritical = false): AnswerLearningEvidence =>
    buildAnswerLearningEvidence({
        question,
        selectedOption: result === 'correct' ? question.options[question.correct_index] : question.options[1],
        result,
        questionHash: 'hash_apple',
        responseLatencyMs: 900,
        source: 'battle',
        isCritical,
        priorAnswers: []
    });

const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
};

beforeEach(() => {
    // `clearAllMocks` keeps implementations, so re-establish the defaults any test may override.
    jest.clearAllMocks();
    jest.mocked(updateObjectiveMastery).mockResolvedValue({} as never);
    jest.mocked(logLearningEvent).mockResolvedValue(undefined);
    jest.mocked(reviewCard).mockResolvedValue({} as never);
    jest.mocked(updateSkillMastery).mockResolvedValue(masteryRecord('new'));
});

describe('persistAnswerLearningEvidence', () => {
    test('a wrong answer logs the mistake and schedules an FSRS "again" review', () => {
        persistAnswerLearningEvidence(evidenceFor(baseQuestion, 'wrong'), { activeLearningRun: null, questionHash: 'hash_apple' });

        expect(logMistake).toHaveBeenCalledWith(expect.objectContaining({ questionId: 1, wrongAnswer: 'banana', correctAnswer: 'apple' }));
        expect(reviewCard).toHaveBeenCalledWith('hash_apple', 'again', expect.objectContaining({
            skillTag: 'vocab_core',
            learningObjectiveId: 'vocab_context_meaning',
            sourceContextSpan: 'The apple is red.'
        }));
    });

    test('a correct answer logs no mistake and reviews "good", or "easy" on a critical', () => {
        persistAnswerLearningEvidence(evidenceFor(baseQuestion, 'correct'), { activeLearningRun: null, questionHash: 'hash_apple' });
        expect(logMistake).not.toHaveBeenCalled();
        expect(reviewCard).toHaveBeenCalledWith('hash_apple', 'good', expect.any(Object));

        persistAnswerLearningEvidence(evidenceFor(baseQuestion, 'correct', true), { activeLearningRun: null, questionHash: 'hash_apple' });
        expect(reviewCard).toHaveBeenLastCalledWith('hash_apple', 'easy', expect.any(Object));
    });

    test('writes the objective aggregate before the observable answer event', async () => {
        const order: string[] = [];
        jest.mocked(updateObjectiveMastery).mockImplementation(async () => { order.push('objective'); return {} as never; });
        jest.mocked(logLearningEvent).mockImplementation(async () => { order.push('event'); });

        persistAnswerLearningEvidence(evidenceFor(baseQuestion, 'correct'), { activeLearningRun: null, questionHash: 'hash_apple' });
        await flush();

        expect(order).toEqual(['objective', 'event']);
        expect(updateObjectiveMastery).toHaveBeenCalledWith(expect.objectContaining({
            objectiveId: 'vocab_context_meaning',
            skillTag: 'vocab_core',
            result: 'correct',
            latencyMs: 900
        }));
        expect(updateObjectiveMastery).not.toHaveBeenCalledWith(expect.objectContaining({ dedupeWithinMs: expect.anything() }));
        expect(logLearningEvent).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'answer', result: 'correct', source: 'battle' }));
    });

    test('a learning run dedupes repeated evidence of the same item within one day', async () => {
        persistAnswerLearningEvidence(evidenceFor(baseQuestion, 'correct'), { activeLearningRun: activeRun, questionHash: 'hash_apple' });
        await flush();

        expect(updateObjectiveMastery).toHaveBeenCalledWith(expect.objectContaining({
            questionHash: 'hash_apple',
            dedupeWithinMs: LEARNING_RUN_DUPLICATE_EVIDENCE_WINDOW_MS
        }));
        expect(LEARNING_RUN_DUPLICATE_EVIDENCE_WINDOW_MS).toBe(24 * 60 * 60 * 1000);
    });

    test('practice-only form work is recorded as an event and a review, but never reaches mastery', async () => {
        const evidence = evidenceFor(practiceOnlyFormQuestion, 'correct');

        persistAnswerLearningEvidence(evidence, { activeLearningRun: null, questionHash: 'hash_apple' });
        await flush();

        expect(evidence.objectiveMastery).toBeUndefined();
        expect(updateObjectiveMastery).not.toHaveBeenCalled();
        expect(logLearningEvent).toHaveBeenCalledWith(expect.objectContaining({
            eventType: 'answer',
            learningTask: practiceOnlyFormQuestion.learningTask,
            evidenceStrength: 'supported'
        }));
        expect(reviewCard).toHaveBeenCalledWith(expect.any(String), 'good', expect.objectContaining({ learningTask: practiceOnlyFormQuestion.learningTask }));
    });

    test('the answer event is still written when the objective aggregate fails', async () => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        jest.mocked(updateObjectiveMastery).mockRejectedValue(new Error('indexeddb offline'));
        try {
            persistAnswerLearningEvidence(evidenceFor(baseQuestion, 'correct'), { activeLearningRun: null, questionHash: 'hash_apple' });
            await flush();

            expect(logLearningEvent).toHaveBeenCalledTimes(1);
            expect(consoleError).toHaveBeenCalledWith(expect.objectContaining({ message: 'indexeddb offline' }));
        } finally {
            consoleError.mockRestore();
        }
    });
});

describe('planMasteryUpgradeReward', () => {
    test('pays the state bonus only for a real upgrade on a correct answer outside a learning run', () => {
        expect(planMasteryUpgradeReward({
            skillKey: 'vocab_core', previousState: 'new', nextState: 'learning', isCorrect: true, activeLearningRun: null, now: 1000
        })).toEqual({
            previousState: 'new',
            reward: masteryBonusByState.learning,
            celebration: {
                id: 'mastery_vocab_core_1000',
                skillTag: 'vocab_core',
                fromState: 'new',
                toState: 'learning',
                bonusXp: 8,
                bonusGold: 6,
                timestamp: 1000
            }
        });
    });

    test('pays nothing for a wrong answer, a downgrade or a flat state, or inside a learning run', () => {
        const base = { skillKey: 'vocab_core', nextState: 'mastered' as MasteryState, activeLearningRun: null, now: 1000 };
        const none = { reward: null, celebration: null };

        expect(planMasteryUpgradeReward({ ...base, previousState: 'learning', isCorrect: false })).toEqual({ ...none, previousState: 'learning' });
        expect(planMasteryUpgradeReward({ ...base, previousState: 'mastered', isCorrect: true })).toEqual({ ...none, previousState: 'mastered' });
        expect(planMasteryUpgradeReward({ ...base, previousState: 'consolidated', isCorrect: true, activeLearningRun: activeRun }))
            .toEqual({ ...none, previousState: 'consolidated' });
    });

    test('exposes a bonus for every mastery state a record can reach', () => {
        expect(Object.keys(masteryBonusByState).sort()).toEqual(['consolidated', 'learning', 'mastered', 'new']);
        expect(masteryBonusByState.new).toEqual({ xp: 0, gold: 0 });
    });
});

describe('applySkillMasteryResult', () => {
    const freshPlayerStats: PlayerStats = { level: 1, xp: 0, maxXp: 100, streak: 0, gold: 0 };

    function createStore(initial: Partial<GameState> = {}) {
        let state = {
            masteryBySkill: { vocab_core: masteryRecord('new') },
            masteryCelebrations: [],
            playerStats: freshPlayerStats,
            ...initial
        } as unknown as GameState;
        const sets: Array<Partial<GameState>> = [];
        const set: StoreSet = (partial) => {
            const next = typeof partial === 'function' ? partial(state) : partial;
            sets.push(next);
            state = { ...state, ...next };
        };
        return { set, sets, current: () => state };
    }

    test('is a no-op for practice-only form work, which never reaches the mastery updater', async () => {
        const store = createStore();

        applySkillMasteryResult(evidenceFor(practiceOnlyFormQuestion, 'correct'), {
            skillKey: 'vocab_core', isCorrect: true, activeLearningRun: null, masteryBySkill: {}, set: store.set
        });
        await flush();

        expect(updateSkillMastery).not.toHaveBeenCalled();
        expect(store.sets).toEqual([]);
        expect(updatePlayerProfile).not.toHaveBeenCalled();
    });

    test('writes the returned record back and, on an upgrade, grants the bonus and a celebration', async () => {
        jest.mocked(updateSkillMastery).mockResolvedValue(masteryRecord('mastered', { attempts: 8, correct: 8 }));
        const store = createStore();

        applySkillMasteryResult(evidenceFor(baseQuestion, 'correct'), {
            skillKey: 'vocab_core',
            isCorrect: true,
            activeLearningRun: null,
            masteryBySkill: { vocab_core: masteryRecord('consolidated') },
            set: store.set
        });
        await flush();

        expect(updateSkillMastery).toHaveBeenCalledWith('vocab_core', 'correct');
        const celebration: MasteryCelebration = {
            id: expect.stringMatching(/^mastery_vocab_core_\d+$/),
            skillTag: 'vocab_core',
            fromState: 'consolidated',
            toState: 'mastered',
            bonusXp: 24,
            bonusGold: 20,
            timestamp: expect.any(Number)
        };
        expect(store.sets).toEqual([{
            masteryBySkill: { vocab_core: masteryRecord('mastered', { attempts: 8, correct: 8 }) },
            playerStats: applyProgressionReward(freshPlayerStats, 24, 20),
            masteryCelebrations: [celebration]
        }]);
        expect(store.current().playerStats).toEqual(expect.objectContaining({ xp: 24, gold: 20 }));
        expect(savePlayerStats).toHaveBeenCalledWith(expect.objectContaining({ totalXpEarned: 24, totalGoldEarned: 20 }));
        expect(updatePlayerProfile).toHaveBeenCalledWith({ totalXp: 24, totalGold: 20, dailyXpEarned: 24 });
    });

    test('only writes the record when nothing was upgraded', async () => {
        jest.mocked(updateSkillMastery).mockResolvedValue(masteryRecord('learning', { attempts: 2, correct: 1 }));
        const store = createStore();

        applySkillMasteryResult(evidenceFor(baseQuestion, 'wrong'), {
            skillKey: 'vocab_core', isCorrect: false, activeLearningRun: null, masteryBySkill: { vocab_core: masteryRecord('learning') }, set: store.set
        });
        await flush();

        expect(updateSkillMastery).toHaveBeenCalledWith('vocab_core', 'wrong');
        expect(store.sets).toEqual([{ masteryBySkill: { vocab_core: masteryRecord('learning', { attempts: 2, correct: 1 }) } }]);
        expect(store.current().masteryCelebrations).toEqual([]);
        expect(updatePlayerProfile).not.toHaveBeenCalled();
    });

    test('treats a skill without a record as "new", so its first step up is rewarded', async () => {
        jest.mocked(updateSkillMastery).mockResolvedValue(masteryRecord('learning'));
        const store = createStore();

        applySkillMasteryResult(evidenceFor(baseQuestion, 'correct'), {
            skillKey: 'vocab_core', isCorrect: true, activeLearningRun: null, masteryBySkill: {}, set: store.set
        });
        await flush();

        expect(store.current().masteryCelebrations).toEqual([
            expect.objectContaining({ skillTag: 'vocab_core', fromState: 'new', toState: 'learning', bonusXp: 8, bonusGold: 6 })
        ]);
        expect(updatePlayerProfile).toHaveBeenCalledWith({ totalXp: 8, totalGold: 6, dailyXpEarned: 8 });
    });

    test('a learning run records the upgrade but pays no bonus', async () => {
        jest.mocked(updateSkillMastery).mockResolvedValue(masteryRecord('mastered'));
        const store = createStore();

        applySkillMasteryResult(evidenceFor(baseQuestion, 'correct'), {
            skillKey: 'vocab_core', isCorrect: true, activeLearningRun: activeRun, masteryBySkill: { vocab_core: masteryRecord('new') }, set: store.set
        });
        await flush();

        expect(store.sets).toEqual([{ masteryBySkill: { vocab_core: masteryRecord('mastered') } }]);
        expect(store.current().masteryCelebrations).toEqual([]);
        expect(savePlayerStats).not.toHaveBeenCalled();
        expect(updatePlayerProfile).not.toHaveBeenCalled();
    });
});

describe('notifyLearningEvidenceUpdated', () => {
    test('broadcasts the local evidence-updated event', () => {
        const listener = jest.fn();
        window.addEventListener('wordquest:learning-evidence-updated', listener);

        notifyLearningEvidenceUpdated();

        expect(listener).toHaveBeenCalledTimes(1);
        window.removeEventListener('wordquest:learning-evidence-updated', listener);
    });
});
