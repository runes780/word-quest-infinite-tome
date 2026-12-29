import type { LearningRunState } from '@/lib/data/learningRunEngine';
import type { LearningEventSource } from '@/db/db';
import type { GameState, Monster, PlayerStats, StoreGet, StoreSet } from '@/store/types';
import { goldenUnitPackMonsters } from '@/lib/data/goldenUnitPack';
import type { UnitPackMonster } from '@/lib/data/unitPack';
import {
    planCorrectAnswerTransition,
    planWrongAnswerTransition,
    readAnswerSubmissionContext,
    resolveAnswerIntent,
    submitAnswer,
    type AnswerSubmissionContext
} from '@/store/modules/answerSubmission';
import { normalizeBlessingModifiers } from '@/store/modules/combatResolution';
import { reorderQuestionsBySkill } from '@/store/modules/questionFlow';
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
    hashQuestion: jest.fn((text: string) => `hash_${text}`),
    logLearningEvent: jest.fn(async () => undefined),
    updateSkillMastery: jest.fn(async () => ({ skillTag: 'vocab_core', score: 10, state: 'new', attempts: 1, correct: 0, lastReviewedAt: 1, updatedAt: 1 })),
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
    hp: 1,
    maxHp: 1,
    element: 'fire',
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

const freshPlayerStats = (overrides: Partial<PlayerStats> = {}): PlayerStats => ({
    level: 1, xp: 0, maxXp: 100, streak: 0, gold: 0, ...overrides
});

const makeContext = (overrides: Partial<AnswerSubmissionContext> = {}): AnswerSubmissionContext => ({
    questions: [baseQuestion],
    currentIndex: 0,
    health: 3,
    maxHealth: 3,
    score: 0,
    playerStats: freshPlayerStats(),
    currentMonsterHp: 1,
    userAnswers: [],
    skillStats: {},
    bossShieldProgress: 0,
    inventory: [],
    questionStartedAt: 0,
    sessionSource: 'battle',
    masteryBySkill: {},
    reviewRiskBySkill: {},
    recentMistakeBySkill: {},
    activeLearningRun: null,
    ...overrides
});

const activeRun = { runId: 'run_1', phase: 'encounter', selectedNodeId: 'node_1' } as unknown as LearningRunState;
const noBlessing = normalizeBlessingModifiers(null);

/** A minimal store double: records every `set` in order and exposes `heal` like the combat slice. */
function createStore(initial: Partial<AnswerSubmissionContext> = {}) {
    const heal = jest.fn((amount: number) => {
        set((state) => ({ health: Math.min(state.health + amount, state.maxHealth) }));
    });
    let state = { ...makeContext(), ...initial, heal, addToRevengeQueue: jest.fn() } as unknown as GameState;
    const sets: Array<Partial<GameState>> = [];
    const set: StoreSet = (partial) => {
        const next = typeof partial === 'function' ? partial(state) : partial;
        sets.push(next);
        state = { ...state, ...next };
    };
    const get: StoreGet = () => state;
    return { get, set, sets, heal, current: () => state };
}

const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
};

describe('resolveAnswerIntent', () => {
    test('derives the attempt identity from the submitted option', () => {
        const intent = resolveAnswerIntent(makeContext(), 0, { responseLatencyMs: 900, selfConfidence: 'high' }, noBlessing);

        expect(intent).toEqual(expect.objectContaining({
            isCorrect: true,
            answerResult: 'correct',
            skillKey: 'vocab_core',
            selectedOption: 'apple',
            questionHash: 'hash_apple',
            updatedSkillStats: { vocab_core: { correct: 1, total: 1 } },
            effectiveHintUsed: false,
            isZeroPenaltySession: false,
            countsTowardMastery: true
        }));
        expect(intent.progressReward).toEqual({ kind: 'supported-practice', xp: 8, gold: 4, counted: true });
    });

    test('falls back to the typed response when the option index is out of range', () => {
        const intent = resolveAnswerIntent(makeContext(), -1, { userResponse: 'aple' }, noBlessing);

        expect(intent.isCorrect).toBe(false);
        expect(intent.answerResult).toBe('wrong');
        expect(intent.selectedOption).toBe('aple');
        expect(intent.progressReward).toBeNull();
    });

    test('measures latency from the question start unless the caller supplies it', () => {
        jest.spyOn(Date, 'now').mockReturnValue(10_000);
        try {
            expect(resolveAnswerIntent(makeContext({ questionStartedAt: 9_250 }), 0, undefined, noBlessing).responseLatencyMs).toBe(750);
            expect(resolveAnswerIntent(makeContext({ questionStartedAt: 9_250 }), 0, { responseLatencyMs: 100 }, noBlessing).responseLatencyMs).toBe(100);
            expect(resolveAnswerIntent(makeContext({ questionStartedAt: 20_000 }), 0, undefined, noBlessing).responseLatencyMs).toBe(0);
        } finally {
            jest.restoreAllMocks();
        }
    });

    test('a Strategy Pouch tool forces hintUsed so evidence can never read as independent', () => {
        const intent = resolveAnswerIntent(makeContext(), 0, { strategyUsed: 'eliminate-trap' }, noBlessing);

        expect(intent.effectiveHintUsed).toBe(true);
        expect(intent.strategyUsed).toBe('eliminate-trap');
    });

    test('applies the blessing multipliers only to a counted learning reward', () => {
        const blessed = normalizeBlessingModifiers({ xpMultiplier: 2, goldMultiplier: 2 });

        expect(resolveAnswerIntent(makeContext(), 0, undefined, blessed).progressReward).toEqual({
            kind: 'supported-practice',
            xp: 16,
            gold: 8,
            counted: true
        });
        // An uncounted reward (a wrong answer) is passed through untouched.
        expect(resolveAnswerIntent(makeContext(), 1, undefined, blessed).progressReward).toBeNull();
    });

    test('a learning-run encounter never plans a progress reward and is zero-penalty', () => {
        const intent = resolveAnswerIntent(makeContext({ activeLearningRun: activeRun }), 0, undefined, noBlessing);

        expect(intent.progressReward).toBeNull();
        expect(intent.isZeroPenaltySession).toBe(true);
    });
});

describe('planCorrectAnswerTransition', () => {
    beforeEach(() => {
        // Not super-effective (needs > 0.8), so the score gain is deterministic.
        jest.spyOn(Math, 'random').mockReturnValue(0.5);
    });

    afterEach(() => jest.restoreAllMocks());

    const planFor = (ctx: AnswerSubmissionContext, meta: Parameters<typeof resolveAnswerIntent>[2] = undefined, blessing = noBlessing) => {
        const intent = resolveAnswerIntent(ctx, 0, meta, blessing);
        const reordered = reorderQuestionsBySkill(ctx.questions, ctx.currentIndex, intent.updatedSkillStats, ctx.masteryBySkill, ctx.reviewRiskBySkill, ctx.recentMistakeBySkill);
        return planCorrectAnswerTransition(ctx, intent, blessing, reordered);
    };

    test('adds the score, evidence rewards and streak, and decays the recent-mistake intensity', () => {
        const transition = planFor(makeContext({ recentMistakeBySkill: { vocab_core: 2 } }));

        expect(transition.combat.scoreGain).toBe(10);
        expect(transition.levelUp).toBe(false);
        expect(transition.xpGain).toBe(8);
        expect(transition.goldGain).toBe(4);
        expect(transition.newStreak).toBe(1);
        expect(transition.nextState).toEqual(expect.objectContaining({
            score: 10,
            currentMonsterHp: 0,
            playerStats: { level: 1, xp: 8, maxXp: 100, streak: 1, gold: 4 },
            skillStats: { vocab_core: { correct: 1, total: 1 } },
            recentMistakeBySkill: { vocab_core: 1 }
        }));
        expect(transition.twinRepairQueued).toBe(false);
    });

    test('never lets the recent-mistake intensity drop below zero', () => {
        expect(planFor(makeContext({ recentMistakeBySkill: { vocab_core: 0 } })).nextState.recentMistakeBySkill).toEqual({ vocab_core: 0 });
    });

    test('levels up exactly once per answer and carries the overflow (one step, not a loop)', () => {
        const transition = planFor(makeContext({ playerStats: freshPlayerStats({ xp: 95, maxXp: 100, level: 3 }) }));

        expect(transition.levelUp).toBe(true);
        expect(transition.nextState.playerStats).toEqual({ level: 4, xp: 3, maxXp: 120, streak: 1, gold: 4 });

        // Even when the overflow would clear the next threshold, only one level is granted.
        const overflowing = planFor(makeContext({ playerStats: freshPlayerStats({ xp: 1, maxXp: 2 }) }));
        expect(overflowing.levelUp).toBe(true);
        expect(overflowing.nextState.playerStats).toEqual(expect.objectContaining({ level: 2, xp: 7, maxXp: 2 }));
    });

    test('reports a defeated boss only once the combo breaks its shield', () => {
        const boss = { ...baseQuestion, isBoss: true, hp: 1, maxHp: 1 };

        const broken = planFor(makeContext({ questions: [boss], bossShieldProgress: 1 }));
        expect(broken.combat.damageDealt).toBe(1);
        expect(broken.nextState.currentMonsterHp).toBe(0);
        expect(broken.bossDefeated).toBe(true);

        const held = planFor(makeContext({ questions: [boss], bossShieldProgress: 0 }));
        expect(held.combat.damageDealt).toBe(0);
        expect(held.bossDefeated).toBe(false);
        expect(held.nextState.bossShieldProgress).toBe(1);
    });

    test('a learning-run encounter keeps the streak and pays nothing', () => {
        const transition = planFor(makeContext({ activeLearningRun: activeRun, playerStats: freshPlayerStats({ streak: 4, gold: 20 }) }));

        expect(transition.newStreak).toBe(4);
        expect(transition.xpGain).toBe(0);
        expect(transition.goldGain).toBe(0);
        expect(transition.nextState.playerStats).toEqual({ level: 1, xp: 0, maxXp: 100, streak: 4, gold: 20 });
    });
});

describe('planWrongAnswerTransition', () => {
    const planFor = (ctx: AnswerSubmissionContext, blessing = noBlessing) => {
        const intent = resolveAnswerIntent(ctx, 1, undefined, blessing);
        const reordered = reorderQuestionsBySkill(ctx.questions, ctx.currentIndex, intent.updatedSkillStats, ctx.masteryBySkill, ctx.reviewRiskBySkill, ctx.recentMistakeBySkill);
        return planWrongAnswerTransition(ctx, intent, blessing, reordered);
    };

    test('queues an immediate repair directly after the missed question and applies the miss penalty', () => {
        const second = { ...baseQuestion, id: 2, question: 'pear', options: ['pear', 'kiwi', 'plum'], correctAnswer: 'pear' };
        const transition = planFor(makeContext({ questions: [baseQuestion, second], playerStats: freshPlayerStats({ streak: 5, gold: 9 }), recentMistakeBySkill: {} }));

        expect(transition.repairQueued).toBe(true);
        expect(transition.nextState.questions).toHaveLength(3);
        expect(transition.nextState.questions[1]).toEqual(expect.objectContaining({
            isImmediateRepair: true,
            skillTag: 'vocab_core',
            sourceContextSpan: 'The apple is red.',
            attemptKind: 'practice'
        }));
        expect(transition.nextState.questions[1].supportLevel).toBeGreaterThanOrEqual(2);
        expect(transition.nextState.questions[2]).toEqual(second);
        expect(transition.nextState.health).toBe(2);
        expect(transition.nextState.isGameOver).toBe(false);
        expect(transition.nextState.playerStats).toEqual({ level: 1, xp: 0, maxXp: 100, streak: 0, gold: 9 });
        expect(transition.nextState.recentMistakeBySkill).toEqual({ vocab_core: 1 });
    });

    test('does not queue a repair for a boss miss, a repair miss, or a miss that ends the game', () => {
        expect(planFor(makeContext({ questions: [{ ...baseQuestion, isBoss: true }] })).repairQueued).toBe(false);
        expect(planFor(makeContext({ questions: [{ ...baseQuestion, isImmediateRepair: true }] })).repairQueued).toBe(false);

        const fatal = planFor(makeContext({ health: 1 }));
        expect(fatal.repairQueued).toBe(false);
        expect(fatal.nextState.health).toBe(0);
        expect(fatal.nextState.isGameOver).toBe(true);
    });

    test('an ordinary battle takes the blessing damage and gold penalty', () => {
        const transition = planFor(makeContext({ playerStats: freshPlayerStats({ gold: 30 }) }), normalizeBlessingModifiers({ damageTaken: 2, goldPenalty: 10 }));

        expect(transition.nextState.health).toBe(1);
        expect(transition.nextState.playerStats.gold).toBe(20);
    });

    test('a zero-penalty session takes no health or gold and keeps its streak, whatever the blessing says', () => {
        const transition = planFor(
            makeContext({ activeLearningRun: activeRun, playerStats: freshPlayerStats({ gold: 30, streak: 3 }) }),
            normalizeBlessingModifiers({ damageTaken: 3, goldPenalty: 10 })
        );

        expect(transition.nextState.health).toBe(3);
        expect(transition.nextState.isGameOver).toBe(false);
        expect(transition.nextState.playerStats).toEqual({ level: 1, xp: 0, maxXp: 100, streak: 3, gold: 30 });
        expect(transition.repairQueued).toBe(true);
    });
});

describe('submitAnswer', () => {
    beforeEach(() => {
        // `clearAllMocks` keeps implementations, so re-establish the defaults any test may override.
        jest.clearAllMocks();
        jest.mocked(logMistake).mockImplementation(() => undefined as never);
        jest.mocked(reviewCard).mockResolvedValue({} as never);
        jest.mocked(updateObjectiveMastery).mockResolvedValue({} as never);
        jest.mocked(logLearningEvent).mockResolvedValue(undefined);
        // Not super-effective (needs > 0.8), so the score gain is deterministic.
        jest.spyOn(Math, 'random').mockReturnValue(0.5);
    });

    afterEach(() => jest.restoreAllMocks());

    test('records the answer before combat so every later reader sees the attempt', () => {
        const store = createStore();

        const result = submitAnswer({ ...store, readBlessingEffect: () => null }, 0, { responseLatencyMs: 700, selfConfidence: 'high' });

        expect(result.correct).toBe(true);
        expect(result.explanation).toBe('apple is correct');
        expect(store.sets[0]).toEqual(expect.objectContaining({
            userAnswers: [expect.objectContaining({ questionId: 1, userChoice: 'apple', isCorrect: true, selfConfidence: 'high', questionHash: 'hash_apple' })]
        }));
        expect(store.sets[0]).not.toHaveProperty('score');
        expect(store.sets[1]).toEqual(expect.objectContaining({ score: 10, playerStats: expect.objectContaining({ xp: 8, gold: 4, streak: 1 }) }));
    });

    test('reads a fresh context snapshot from the store', () => {
        const store = createStore({ score: 42, sessionSource: 'srs' as LearningEventSource });

        const ctx = readAnswerSubmissionContext(store.get());

        expect(ctx.score).toBe(42);
        expect(ctx.sessionSource).toBe('srs');
        expect(ctx.questions).toBe(store.get().questions);
    });

    test('full-heals on level-up before the stats update lands', () => {
        const store = createStore({ health: 1, playerStats: freshPlayerStats({ xp: 1, maxXp: 2 }) });

        submitAnswer({ ...store, readBlessingEffect: () => null }, 0, { responseLatencyMs: 700 });

        expect(store.sets[1]).toEqual({ health: 3 });
        expect(store.sets[2]).toEqual(expect.objectContaining({ playerStats: expect.objectContaining({ level: 2 }) }));
        expect(store.current().health).toBe(3);
    });

    test('an ordinary battle tracks achievements and updates the profile with mastery credit', async () => {
        const store = createStore();

        submitAnswer({ ...store, readBlessingEffect: () => null }, 0, { responseLatencyMs: 700 });
        await flush();

        expect(savePlayerStats).toHaveBeenCalled();
        expect(updatePlayerProfile).toHaveBeenCalledWith(expect.objectContaining({
            totalXp: 8, totalGold: 4, dailyXpEarned: 8, wordsLearned: 1
        }));
        expect(updateObjectiveMastery).toHaveBeenCalledTimes(1);
        expect(updateObjectiveMastery).not.toHaveBeenCalledWith(expect.objectContaining({ dedupeWithinMs: expect.anything() }));
        expect(updateSkillMastery).toHaveBeenCalledWith('vocab_core', 'correct');
    });

    test('practice-only form work keeps the game reward but claims no mastery', () => {
        const store = createStore({ questions: [practiceOnlyFormQuestion] });

        const result = submitAnswer({ ...store, readBlessingEffect: () => null }, practiceOnlyFormQuestion.correct_index, { responseLatencyMs: 700 });

        expect(result.progressReward).toEqual(expect.objectContaining({ counted: true }));
        expect(updatePlayerProfile).toHaveBeenCalledWith(expect.objectContaining({ wordsLearned: 0 }));
        expect(updateObjectiveMastery).not.toHaveBeenCalled();
        expect(updateSkillMastery).not.toHaveBeenCalled();
    });

    test('a learning-run encounter skips achievements and the profile, and never reads the blessing', () => {
        const readBlessingEffect = jest.fn(() => ({ xpMultiplier: 5 }));
        const store = createStore({ activeLearningRun: activeRun, playerStats: freshPlayerStats({ streak: 2 }) });

        submitAnswer({ ...store, readBlessingEffect }, 0, { responseLatencyMs: 700 });

        expect(readBlessingEffect).not.toHaveBeenCalled();
        expect(savePlayerStats).not.toHaveBeenCalled();
        expect(updatePlayerProfile).not.toHaveBeenCalled();
        expect(updateObjectiveMastery).toHaveBeenCalledWith(expect.objectContaining({
            questionHash: 'hash_apple',
            dedupeWithinMs: 24 * 60 * 60 * 1000
        }));
        expect(store.current().playerStats).toEqual(expect.objectContaining({ streak: 2, xp: 0, gold: 0 }));
    });

    test('persists a wrong answer as a mistake, an FSRS "again" review and objective evidence in that order', async () => {
        const order: string[] = [];
        jest.mocked(logMistake).mockImplementation(() => { order.push('mistake'); return undefined as never; });
        jest.mocked(reviewCard).mockImplementation(async () => { order.push('review'); return {} as never; });
        jest.mocked(updateObjectiveMastery).mockImplementation(async () => { order.push('objective'); return {} as never; });
        jest.mocked(logLearningEvent).mockImplementation(async () => { order.push('event'); });
        const store = createStore();

        const result = submitAnswer({ ...store, readBlessingEffect: () => null }, 1, { responseLatencyMs: 700 });
        await flush();

        expect(result.correct).toBe(false);
        expect(result.repairQueued).toBe(true);
        expect(result.feedbackFocus).toBe('immediate_repair');
        expect(logMistake).toHaveBeenCalledWith(expect.objectContaining({ wrongAnswer: 'banana', correctAnswer: 'apple', skillTag: 'vocab_core' }));
        expect(reviewCard).toHaveBeenCalledWith('hash_apple', 'again', expect.objectContaining({ skillTag: 'vocab_core' }));
        expect(updateSkillMastery).toHaveBeenCalledWith('vocab_core', 'wrong');
        expect(order).toEqual(['mistake', 'review', 'objective', 'event']);
    });

    test('a Golden Pack miss carries its authored trap tag onto the session answer and the learning event with no mentor call (P0-1)', async () => {
        const went = goldenUnitPackMonsters().find((monster) => (monster as UnitPackMonster).packItemId === 'past-went-spot-fix') as Monster;
        expect(went.causeTag).toBeUndefined();
        const store = createStore({ questions: [went] });

        const result = submitAnswer({ ...store, readBlessingEffect: () => null }, went.options.indexOf('goed'), { responseLatencyMs: 700 });
        await flush();

        expect(result.correct).toBe(false);
        expect(store.sets[0]).toEqual(expect.objectContaining({
            userAnswers: [expect.objectContaining({ userChoice: 'goed', isCorrect: false, causeTag: 'distractor_trap' })]
        }));
        expect(logLearningEvent).toHaveBeenCalledTimes(1);
        expect(logLearningEvent).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'answer', result: 'wrong', causeTag: 'distractor_trap' }));
        // The mentor path is untouched: only the plain mistake is written, exactly as before.
        expect(logMistake).toHaveBeenCalledWith(expect.objectContaining({ wrongAnswer: 'goed', correctAnswer: 'went' }));
    });

    test('twinRepairQueued is present only when a twin was actually scheduled', () => {
        const store = createStore();

        const result = submitAnswer({ ...store, readBlessingEffect: () => null }, 0, { responseLatencyMs: 700 });

        expect(result.correct).toBe(true);
        expect('twinRepairQueued' in result).toBe(false);
        expect(result.feedbackFocus).toBeUndefined();
    });

    test('heals on the blessing streak threshold using the live store state', () => {
        const noHeal = createStore({ health: 2 });
        submitAnswer({ ...noHeal, readBlessingEffect: () => ({ shieldOnStreak: 2, healOnCorrect: 1 }) }, 0, { responseLatencyMs: 700 });
        expect(noHeal.heal).not.toHaveBeenCalled();
        expect(noHeal.current().health).toBe(2);

        const heals = createStore({ health: 2, playerStats: freshPlayerStats({ streak: 1 }) });
        submitAnswer({ ...heals, readBlessingEffect: () => ({ shieldOnStreak: 2, healOnCorrect: 1 }) }, 0, { responseLatencyMs: 700 });
        expect(heals.heal).toHaveBeenCalledWith(1);
        expect(heals.current().health).toBe(3);
    });

    test('Vampire Fangs heals once on a critical hit', () => {
        const withRelic = createStore({ health: 2, playerStats: freshPlayerStats({ streak: 2 }), inventory: [{ id: 'fangs', type: 'relic_vampire', name: 'Vampire Fangs', description: '', cost: 0, icon: '' }] });
        submitAnswer({ ...withRelic, readBlessingEffect: () => null }, 0, { responseLatencyMs: 700 });
        expect(withRelic.heal).toHaveBeenCalledWith(1);

        const withoutRelic = createStore({ health: 2, playerStats: freshPlayerStats({ streak: 2 }) });
        submitAnswer({ ...withoutRelic, readBlessingEffect: () => null }, 0, { responseLatencyMs: 700 });
        expect(withoutRelic.heal).not.toHaveBeenCalled();
    });
});
