import type { PracticePlan } from '@/lib/data/dailyPracticePlan';
import { createLearningRun, selectableLearningRunNodes } from '@/lib/data/learningRunEngine';
import type { LearningRunState } from '@/lib/data/learningRunEngine';
import { createPracticePlanRun, currentPracticePlanStep } from '@/lib/data/practicePlanRunner';
import type { GameState, Monster } from '@/store/types';
import {
    GAME_STATE_AUTOSAVE_DEBOUNCE_MS,
    buildEncounterSummary,
    buildRestoredSessionState,
    buildSessionCompleteEvent,
    buildSessionStartState,
    buildStudyActionCompletion,
    completeActiveEncounter,
    hasGameJustEnded,
    hydrateSessionMastery,
    loadSavedGameSession,
    prepareSessionQueue,
    restoreSavedSession,
    restoreSavedSessionQuestions,
    shouldAutosaveGameState,
    subscribeGameStateAutosave,
    summarizeRunMastery
} from '@/store/modules/sessionLifecycle';
import { saveGameStateSnapshot } from '@/store/modules/sessionRecovery';
import {
    getSkillMasteryMap,
    getRecentMistakeIntensity,
    getSkillReviewRiskMap,
    logSessionRecoveryEvent,
    seedSkillMasteryFromLearningEvents
} from '@/db/db';
import type { SkillMasteryRecord } from '@/db/db';

jest.mock('@/db/db', () => ({
    logSessionRecoveryEvent: jest.fn(async () => undefined),
    seedSkillMasteryFromLearningEvents: jest.fn(async () => 0),
    getSkillMasteryMap: jest.fn(async () => ({})),
    getSkillReviewRiskMap: jest.fn(async () => ({})),
    getRecentMistakeIntensity: jest.fn(async () => ({})),
    upsertStudyActionExecution: jest.fn(async () => undefined),
    logLearningEvent: jest.fn(async () => undefined)
}));

const baseQuestion = {
    id: 1,
    type: 'vocab' as const,
    question: 'apple',
    options: ['apple', 'banana', 'orange'],
    correct_index: 0,
    explanation: 'apple is correct',
    skillTag: 'vocab_core',
    difficulty: 'medium' as const,
    questionMode: 'choice' as const,
    correctAnswer: 'apple',
    learningObjectiveId: 'vocab_context_meaning',
    objectiveConfidence: 0.92,
    sourceContextSpan: 'The apple is red.',
    supportLevel: 3 as const,
    attemptKind: 'practice' as const
};

const revengeEntry = {
    id: 0,
    type: 'vocab' as const,
    question: 'legacy revenge question',
    options: ['a', 'b', 'c'],
    correct_index: 0,
    explanation: 'queued from an earlier report',
    skillTag: 'vocab_core',
    difficulty: 'easy' as const,
    questionMode: 'choice' as const,
    correctAnswer: 'a',
    sourceContextSpan: 'revenge'
};

const practicePlan: PracticePlan = {
    planId: 'daily_test',
    title: "Today's Learning Path",
    estimatedMinutes: 8,
    generatedAt: 100,
    rationale: 'test plan',
    evidence: [],
    steps: [
        {
            id: 'daily_review_vocab', type: 'review', title: 'Review vocabulary', objectiveId: 'vocab_context_meaning',
            skillTag: 'vocab_core', estimatedMinutes: 4, questionCount: 3, supportLevel: 3, attemptKind: 'review', rationale: '', evidence: []
        },
        {
            id: 'daily_transfer_vocab', type: 'transfer', title: 'Transfer vocabulary', objectiveId: 'vocab_context_meaning',
            skillTag: 'vocab_core', estimatedMinutes: 4, questionCount: 2, supportLevel: 0, attemptKind: 'transfer', rationale: '', evidence: []
        }
    ]
};

const masteryRecord = (state: SkillMasteryRecord['state']): SkillMasteryRecord => ({
    skillTag: 'vocab_core', score: 50, state, attempts: 2, correct: 1, lastReviewedAt: 1, updatedAt: 1
});

/** What a caller hands to `set`: a partial or an updater, in the narrow shape the helpers accept. */
type SetPayload = Partial<GameState> | ((state: GameState) => Partial<GameState>);

/** Applies a `set` updater or partial to a state object, the way zustand would. */
function applySet(state: GameState, partial: SetPayload): GameState {
    const next = typeof partial === 'function' ? partial(state) : partial;
    return { ...state, ...next };
}

const baseState = (overrides: Partial<GameState> = {}): GameState => ({
    questions: [], health: 3, maxHealth: 3, score: 0, currentIndex: 0, isGameOver: false, isVictory: false,
    playerStats: { level: 4, xp: 40, maxXp: 200, streak: 3, gold: 12 }, currentMonsterHp: 1, context: 'old', inventory: [],
    userAnswers: [], pendingRewards: [], showRewardScreen: false, skillStats: { vocab_core: { correct: 1, total: 1 } },
    revengeQueue: [revengeEntry], bossShieldProgress: 2, clarityEffect: null, knowledgeCards: [{ id: 'k1', skillTag: 'vocab_core', hint: 'hint', createdAt: 1 }],
    rootFragments: 3, sessionSource: 'srs', questionStartedAt: 1, masteryBySkill: { vocab_core: masteryRecord('learning') },
    reviewRiskBySkill: { vocab_core: 2 }, recentMistakeBySkill: { vocab_core: 1 }, masteryCelebrations: [], runObjectiveBonuses: [],
    activePracticePlanRun: null, activePracticePlanStepId: 'old_step', activeLearningRun: null, learningRunHydrated: false,
    addToRevengeQueue: jest.fn(), ...overrides
} as unknown as GameState);

beforeEach(() => {
    // `clearAllMocks` keeps implementations, so re-establish the defaults any test may override.
    jest.clearAllMocks();
    jest.mocked(seedSkillMasteryFromLearningEvents).mockResolvedValue(0);
    jest.mocked(getSkillMasteryMap).mockResolvedValue({});
    jest.mocked(getSkillReviewRiskMap).mockResolvedValue({});
    jest.mocked(getRecentMistakeIntensity).mockResolvedValue({});
    localStorage.clear();
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => jest.restoreAllMocks());

describe('prepareSessionQueue', () => {
    test('puts the revenge queue first, tagged as revenge, then the incoming questions', () => {
        const queue = prepareSessionQueue({ questions: [baseQuestion], revengeEntries: [revengeEntry], source: 'battle' });

        expect(queue).toHaveLength(2);
        expect(queue[0]).toEqual(expect.objectContaining({
            question: 'legacy revenge question',
            sourceContextSpan: 'revenge',
            skillTag: 'vocab_core',
            hp: 1,
            id: expect.any(Number)
        }));
        expect(queue[0].id).not.toBe(0);
        // Revenge is served with one more step of support than its own level.
        expect(queue[0].supportLevel).toBe(3);
        expect(queue[1]).toEqual(expect.objectContaining({ id: 1, question: 'apple', sourceContextSpan: 'The apple is red.', supportLevel: 3 }));
    });

    test('stamps every item with the session source and fills the question defaults', () => {
        const queue = prepareSessionQueue({ questions: [baseQuestion], revengeEntries: [], source: 'srs' });

        expect(queue[0]).toEqual(expect.objectContaining({
            attemptKind: 'review',
            hp: 1,
            maxHp: 1,
            element: 'fire',
            sourceContextSpan: 'The apple is red.'
        }));
    });

    test('expands a boss gate into its three stages', () => {
        const boss = {
            ...baseQuestion, id: 10, isBoss: true, type: 'grammar' as const, question: 'Choose the past tense of go.',
            options: ['go', 'went', 'goes', 'going'], correct_index: 1, explanation: 'Went is the past tense.', skillTag: 'grammar:past_simple',
            difficulty: 'hard' as const, correctAnswer: 'went', learningObjectiveId: 'past_tense_basic', sourceContextSpan: 'Yesterday, I went to school.'
        };
        const queue = prepareSessionQueue({ questions: [boss], revengeEntries: [], source: 'battle' });

        expect(queue.map((question) => question.bossStage)).toEqual([1, 2, 3]);
        expect(queue.every((question) => question.isBoss && question.bossTotalStages === 3)).toBe(true);
    });
});

describe('buildSessionStartState', () => {
    test('resets the run but keeps cross-session progress', () => {
        const before = baseState();

        const next = buildSessionStartState({
            combined: [{ ...baseQuestion, hp: 3 }], context: 'new material', source: 'battle', practicePlanRun: null, includeRevengeQueue: true
        })(before);

        expect(next).toEqual(expect.objectContaining({
            questions: [expect.objectContaining({ hp: 3 })],
            health: 3,
            score: 0,
            currentIndex: 0,
            isGameOver: false,
            isVictory: false,
            playerStats: { level: 1, xp: 0, maxXp: 100, streak: 0, gold: 0 },
            currentMonsterHp: 3,
            context: 'new material',
            inventory: [],
            userAnswers: [],
            pendingRewards: [],
            showRewardScreen: false,
            skillStats: {},
            revengeQueue: [],
            bossShieldProgress: 0,
            clarityEffect: null,
            sessionSource: 'battle',
            masteryCelebrations: [],
            runObjectiveBonuses: [],
            activePracticePlanRun: null,
            activePracticePlanStepId: null,
            // Cross-session progress survives.
            knowledgeCards: before.knowledgeCards,
            rootFragments: 3,
            masteryBySkill: before.masteryBySkill,
            reviewRiskBySkill: before.reviewRiskBySkill,
            recentMistakeBySkill: before.recentMistakeBySkill
        }));
        expect(next.questionStartedAt).toBeGreaterThanOrEqual(0);
    });

    test('a learning-run node launch leaves the revenge queue in place', () => {
        const before = baseState();

        const next = buildSessionStartState({
            combined: [baseQuestion], context: 'Evidence Expedition', source: 'battle', practicePlanRun: null, includeRevengeQueue: false
        })(before);

        expect(next.revengeQueue).toEqual([revengeEntry]);
    });

    test('records the practice-plan run and its current step', () => {
        const run = createPracticePlanRun(practicePlan, 1000);

        const next = buildSessionStartState({
            combined: [baseQuestion], context: 'daily path', source: 'battle', practicePlanRun: run, includeRevengeQueue: true
        })(baseState());

        expect(next.activePracticePlanRun).toBe(run);
        expect(next.activePracticePlanStepId).toBe(currentPracticePlanStep(run)?.id);
    });

    test('defaults the first monster HP to 1 when the queue is empty', () => {
        expect(buildSessionStartState({ combined: [], context: '', source: 'battle', practicePlanRun: null, includeRevengeQueue: true })(baseState()).currentMonsterHp).toBe(1);
    });
});

describe('hydrateSessionMastery', () => {
    test('loads the per-skill maps, writes them and re-stamps the live queue', async () => {
        const mastered: SkillMasteryRecord = { skillTag: 'vocab_core', score: 100, state: 'mastered', attempts: 12, correct: 11, lastReviewedAt: 1, updatedAt: 1 };
        jest.mocked(getSkillMasteryMap).mockResolvedValue({ vocab_core: mastered });
        jest.mocked(getSkillReviewRiskMap).mockResolvedValue({ vocab_core: 3 });
        jest.mocked(getRecentMistakeIntensity).mockResolvedValue({ vocab_core: 2 });
        const sets: Array<SetPayload> = [];
        // A question that has not been given a support level yet takes it from the mastery map.
        const unstamped: Monster = { ...baseQuestion };
        delete unstamped.supportLevel;
        delete unstamped.attemptKind;
        let state = baseState({ questions: [unstamped] });

        hydrateSessionMastery({ questions: [baseQuestion], source: 'battle', set: (partial) => { sets.push(partial); state = applySet(state, partial); } });
        for (let tick = 0; tick < 10 && sets.length === 0; tick += 1) {
            await Promise.resolve();
        }

        expect(jest.mocked(seedSkillMasteryFromLearningEvents)).toHaveBeenCalledTimes(1);
        expect(getSkillMasteryMap).toHaveBeenCalledWith(['vocab_core']);
        expect(getSkillReviewRiskMap).toHaveBeenCalledWith(['vocab_core']);
        expect(getRecentMistakeIntensity).toHaveBeenCalledWith(['vocab_core']);
        expect(sets).toEqual([expect.any(Function)]);
        expect(state).toEqual(expect.objectContaining({
            masteryBySkill: { vocab_core: mastered },
            reviewRiskBySkill: { vocab_core: 3 },
            recentMistakeBySkill: { vocab_core: 2 }
        }));
        // A mastered skill is served at the lowest support level.
        expect(state.questions[0].supportLevel).toBe(0);
    });

    test('lands on the same microtask as the inline seed → Promise.all → set chain it replaced', async () => {
        // The live-store tests observe this timing through their `flush()` helpers, so the
        // helper must resolve in lockstep with the chain that used to live in startGame/resumeGame.
        const set = jest.fn();
        const reference = jest.fn();
        seedSkillMasteryFromLearningEvents()
            .then(() => Promise.all([getSkillMasteryMap(['vocab_core']), getSkillReviewRiskMap(['vocab_core']), getRecentMistakeIntensity(['vocab_core'])]))
            .then(reference)
            .catch(console.error);

        hydrateSessionMastery({ questions: [baseQuestion], source: 'battle', set });
        for (let tick = 0; tick < 10; tick += 1) {
            expect(set.mock.calls.length).toBe(reference.mock.calls.length);
            if (set.mock.calls.length > 0) break;
            await Promise.resolve();
        }

        expect(set).toHaveBeenCalledTimes(1);
        expect(reference).toHaveBeenCalledTimes(1);
    });

    test('swallows a failed load without rejecting', async () => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        jest.mocked(seedSkillMasteryFromLearningEvents).mockRejectedValueOnce(new Error('db closed'));
        const set = jest.fn();

        expect(() => hydrateSessionMastery({ questions: [baseQuestion], source: 'battle', set })).not.toThrow();
        for (let tick = 0; tick < 10; tick += 1) {
            await Promise.resolve();
        }

        expect(set).not.toHaveBeenCalled();
        expect(consoleError).toHaveBeenCalledWith(expect.objectContaining({ message: 'db closed' }));
    });
});

describe('summarizeRunMastery', () => {
    const answer = (isCorrect: boolean) => ({ questionId: 1, questionText: 'q', userChoice: 'a', correctChoice: 'a', isCorrect });

    test('detects a perfect run and counts mastered vocab and grammar skills', () => {
        const summary = summarizeRunMastery(
            [answer(true), answer(true), answer(true)],
            {
                vocab_core: { correct: 3, total: 3 },
                grammar_past: { correct: 4, total: 5 },
                reading_detail: { correct: 5, total: 5 },
                vocab_weak: { correct: 1, total: 3 }
            }
        );

        expect(summary).toEqual({ totalAnswers: 3, totalCorrect: 3, isPerfect: true, vocabMastered: 1, grammarMastered: 1 });
    });

    test('needs at least three attempts at 80% and never calls an empty run perfect', () => {
        expect(summarizeRunMastery([], {})).toEqual({ totalAnswers: 0, totalCorrect: 0, isPerfect: false, vocabMastered: 0, grammarMastered: 0 });
        expect(summarizeRunMastery([answer(true), answer(false)], { vocab_core: { correct: 2, total: 2 }, grammar_x: { correct: 2, total: 3 } }))
            .toEqual({ totalAnswers: 2, totalCorrect: 1, isPerfect: false, vocabMastered: 0, grammarMastered: 0 });
    });
});

describe('buildEncounterSummary', () => {
    test('counts each evidence category for only the answers it is given', () => {
        const summary = buildEncounterSummary([
            { questionId: 1, questionText: 'q', userChoice: 'a', correctChoice: 'a', isCorrect: true, evidenceStrength: 'independent' },
            { questionId: 2, questionText: 'q', userChoice: 'a', correctChoice: 'a', isCorrect: true, evidenceStrength: 'supported', hintUsed: true },
            { questionId: 3, questionText: 'q', userChoice: 'a', correctChoice: 'a', isCorrect: true, evidenceStrength: 'delayed-independent' },
            { questionId: 4, questionText: 'q', userChoice: 'a', correctChoice: 'a', isCorrect: true, evidenceStrength: 'transfer-independent' },
            { questionId: 5, questionText: 'q', userChoice: 'a', correctChoice: 'a', isCorrect: false, isImmediateRepair: true },
            { questionId: 6, questionText: 'q', userChoice: 'a', correctChoice: 'a', isCorrect: false, selfConfidence: 'high', assessmentRole: 'immediate-repair' }
        ]);

        expect(summary).toEqual({
            correct: 4,
            total: 6,
            hintUses: 1,
            supportedAttempts: 1,
            independentAttempts: 1,
            delayedAttempts: 1,
            transferAttempts: 1,
            repairAttempts: 2,
            highConfidenceErrors: 1
        });
    });
});

describe('completeActiveEncounter', () => {
    const activeEncounter = (): { run: LearningRunState; nodeId: string } => {
        const run = createLearningRun(practicePlan, { seed: 'encounter', now: 1000 });
        const node = selectableLearningRunNodes(run)[0];
        const selected = { ...run, phase: 'encounter' as const, selectedNodeId: node.id };
        return { run: selected as LearningRunState, nodeId: node.id };
    };

    test('closes the encounter with only its own node evidence', () => {
        const { run, nodeId } = activeEncounter();
        const own = { questionId: 1, questionText: 'q', userChoice: 'a', correctChoice: 'a', isCorrect: true, learningRunId: run.runId, learningRunNodeId: nodeId };
        const foreign = { ...own, questionId: 2, isCorrect: false, learningRunNodeId: 'other_node' };

        const completed = completeActiveEncounter({ activeLearningRun: run, userAnswers: [own, foreign, { ...own, questionId: 3, learningRunId: 'other_run' }] }, 5000);

        expect(completed).not.toBeNull();
        expect(completed).toEqual(expect.objectContaining({ phase: 'strategy', completedNodeIds: [nodeId] }));
        expect(completed?.results).toEqual([expect.objectContaining({ nodeId, correct: 1, total: 1 })]);
    });

    test('returns null when there is nothing to close', () => {
        const { run, nodeId } = activeEncounter();
        const own = { questionId: 1, questionText: 'q', userChoice: 'a', correctChoice: 'a', isCorrect: true, learningRunId: run.runId, learningRunNodeId: nodeId };

        expect(completeActiveEncounter({ activeLearningRun: null, userAnswers: [own] }, 5000)).toBeNull();
        expect(completeActiveEncounter({ activeLearningRun: { ...run, phase: 'route' } as LearningRunState, userAnswers: [own] }, 5000)).toBeNull();
        expect(completeActiveEncounter({ activeLearningRun: { ...run, selectedNodeId: null } as unknown as LearningRunState, userAnswers: [own] }, 5000)).toBeNull();
        expect(completeActiveEncounter({ activeLearningRun: run, userAnswers: [] }, 5000)).toBeNull();
    });
});

describe('buildStudyActionCompletion', () => {
    test('returns null for an ordinary session', () => {
        expect(buildStudyActionCompletion([baseQuestion])).toBeNull();
        expect(buildStudyActionCompletion([])).toBeNull();
    });

    test('marks the first source action completed, defaulting priority and estimated minutes', () => {
        expect(buildStudyActionCompletion([
            baseQuestion,
            { ...baseQuestion, id: 2, sourceActionId: 'targeted_pack', sourceActionPriority: 'urgent', sourceActionEstimatedMinutes: 8 }
        ])).toEqual({ actionId: 'targeted_pack', status: 'completed', priority: 'urgent', estimatedMinutes: 8 });

        expect(buildStudyActionCompletion([{ ...baseQuestion, sourceActionId: 'pack' }]))
            .toEqual({ actionId: 'pack', status: 'completed', priority: 'important', estimatedMinutes: 6 });
        expect(buildStudyActionCompletion(Array.from({ length: 10 }, (_, i) => ({ ...baseQuestion, id: i, sourceActionId: 'pack' }))))
            .toEqual(expect.objectContaining({ estimatedMinutes: 15 }));
    });
});

describe('buildSessionCompleteEvent', () => {
    test('is a bare session_complete event without a learning run', () => {
        expect(buildSessionCompleteEvent({ activeLearningRun: null, sessionSource: 'srs' }))
            .toEqual({ eventType: 'session_complete', source: 'srs' });
    });

    test('is tagged with the active node and strategy when a learning run is active', () => {
        const run = createLearningRun(practicePlan, { seed: 'complete', now: 1000 });
        const node = selectableLearningRunNodes(run)[0];
        const selected = { ...run, phase: 'encounter' as const, selectedNodeId: node.id, selectedStrategyId: null } as unknown as LearningRunState;

        expect(buildSessionCompleteEvent({ activeLearningRun: selected, sessionSource: 'battle' })).toEqual({
            eventType: 'session_complete',
            learningRunId: run.runId,
            learningRunNodeId: node.id,
            learningRunEncounterType: node.encounterType,
            learningRunStrategyId: undefined,
            source: 'battle'
        });
    });
});

describe('restoreSavedSession', () => {
    const savedSnapshot = (overrides: Record<string, unknown> = {}) => ({
        health: 2, maxHealth: 3, score: 40, questions: [baseQuestion], currentIndex: 0,
        playerStats: { level: 2, xp: 10, maxXp: 120, streak: 1, gold: 5 }, currentMonsterHp: 1, context: 'saved material',
        inventory: [], skillStats: { vocab_core: { correct: 1, total: 2 } }, bossShieldProgress: 1, knowledgeCards: [], rootFragments: 1,
        sessionSource: 'srs', questionStartedAt: 123, savedAt: Date.now(), ...overrides
    });

    test('re-normalises the saved queue under the saved source', () => {
        const saved = savedSnapshot() as ReturnType<typeof loadSavedGameSession> & object;

        const [restored] = restoreSavedSessionQuestions(saved);

        expect(restored).toEqual(expect.objectContaining({ attemptKind: 'review', sourceContextSpan: 'The apple is red.', hp: 1 }));
    });

    test('rebuilds the session from the snapshot and starts the mastery maps empty', () => {
        const saved = savedSnapshot() as ReturnType<typeof loadSavedGameSession> & object;
        const restoredQuestions = restoreSavedSessionQuestions(saved);

        expect(buildRestoredSessionState(saved, restoredQuestions)).toEqual(expect.objectContaining({
            health: 2,
            maxHealth: 3,
            score: 40,
            questions: restoredQuestions,
            currentIndex: 0,
            isGameOver: false,
            isVictory: false,
            playerStats: { level: 2, xp: 10, maxXp: 120, streak: 1, gold: 5 },
            inventory: [],
            skillStats: { vocab_core: { correct: 1, total: 2 } },
            bossShieldProgress: 1,
            rootFragments: 1,
            userAnswers: [],
            pendingRewards: [],
            clarityEffect: null,
            sessionSource: 'srs',
            questionStartedAt: 123,
            masteryBySkill: {},
            reviewRiskBySkill: {},
            recentMistakeBySkill: {},
            masteryCelebrations: [],
            runObjectiveBonuses: []
        }));
    });

    test('restores into the store, rehydrates mastery and logs a success', async () => {
        saveGameStateSnapshot(savedSnapshot());
        const sets: Array<SetPayload> = [];
        let state = baseState();

        const resumed = restoreSavedSession({ set: (partial) => { sets.push(partial); state = applySet(state, partial); } });
        for (let tick = 0; tick < 10 && sets.length < 2; tick += 1) {
            await Promise.resolve();
        }
        expect(jest.mocked(seedSkillMasteryFromLearningEvents)).toHaveBeenCalledTimes(1);

        expect(resumed).toBe(true);
        expect(sets[0]).toEqual(expect.objectContaining({ health: 2, context: 'saved material', sessionSource: 'srs', userAnswers: [] }));
        expect(state).toEqual(expect.objectContaining({ health: 2, reviewRiskBySkill: {}, masteryBySkill: {} }));
        expect(jest.mocked(logSessionRecoveryEvent).mock.calls.map(([type]) => type)).toEqual(['attempt', 'success']);
        expect(jest.mocked(logSessionRecoveryEvent)).toHaveBeenCalledWith('success', { hasSave: true, savedAgeMs: expect.any(Number) });
    });

    test('refuses to resume without a usable save and logs the failure', () => {
        const set = jest.fn();

        expect(restoreSavedSession({ set })).toBe(false);
        expect(set).not.toHaveBeenCalled();
        expect(jest.mocked(logSessionRecoveryEvent).mock.calls.map(([type]) => type)).toEqual(['attempt', 'failure']);
        expect(jest.mocked(logSessionRecoveryEvent)).toHaveBeenCalledWith('failure', { hasSave: false, reason: 'missing_save', savedAgeMs: undefined });
    });

    test('treats a save with no questions as missing', () => {
        saveGameStateSnapshot(savedSnapshot({ questions: [] }));

        expect(restoreSavedSession({ set: jest.fn() })).toBe(false);
    });
});

describe('autosave', () => {
    const active = baseState({ questions: [baseQuestion, { ...baseQuestion, id: 2 }], currentIndex: 1 });

    test('saves only an active game whose meaningful progress changed', () => {
        expect(shouldAutosaveGameState(active, active)).toBe(false);
        expect(shouldAutosaveGameState({ ...active, currentIndex: 2 }, active)).toBe(true);
        expect(shouldAutosaveGameState({ ...active, health: 2 }, active)).toBe(true);
        expect(shouldAutosaveGameState({ ...active, score: 10 }, active)).toBe(true);
        // The inventory is compared by reference: the same array is not a change, a new one is.
        expect(shouldAutosaveGameState({ ...active, inventory: active.inventory }, active)).toBe(false);
        expect(shouldAutosaveGameState({ ...active, inventory: [] }, active)).toBe(true);
        expect(shouldAutosaveGameState({ ...active, userAnswers: [{ questionId: 1, questionText: 'q', userChoice: 'a', correctChoice: 'a', isCorrect: true }] }, active)).toBe(false);
        expect(shouldAutosaveGameState({ ...active, questions: [] }, active)).toBe(false);
        expect(shouldAutosaveGameState({ ...active, isGameOver: true }, active)).toBe(false);
        expect(shouldAutosaveGameState({ ...active, isVictory: true }, active)).toBe(false);
    });

    test('detects only the transition into a finished game', () => {
        expect(hasGameJustEnded({ ...active, isGameOver: true }, active)).toBe(true);
        expect(hasGameJustEnded({ ...active, isVictory: true }, active)).toBe(true);
        expect(hasGameJustEnded({ ...active, isGameOver: true }, { ...active, isGameOver: true })).toBe(false);
        expect(hasGameJustEnded(active, active)).toBe(false);
    });

    test('debounces a burst of updates into one snapshot write', () => {
        jest.useFakeTimers();
        try {
            let listener: (state: GameState, prevState: GameState) => void = () => undefined;
            const subscribe = jest.fn((l: typeof listener) => { listener = l; return () => undefined; });
            subscribeGameStateAutosave({ subscribe } as never);

            listener({ ...active, score: 10 }, active);
            listener({ ...active, score: 20 }, { ...active, score: 10 });
            jest.advanceTimersByTime(GAME_STATE_AUTOSAVE_DEBOUNCE_MS - 1);
            expect(localStorage.getItem('word-quest-game-state')).toBeNull();
            jest.advanceTimersByTime(1);

            const saved = JSON.parse(localStorage.getItem('word-quest-game-state') || 'null');
            expect(saved).toEqual(expect.objectContaining({ score: 20, currentIndex: 1, context: 'old' }));
        } finally {
            jest.useRealTimers();
        }
    });

    test('drops the saved snapshot exactly when the game ends and stops on unsubscribe', () => {
        jest.useFakeTimers();
        try {
            let listener: (state: GameState, prevState: GameState) => void = () => undefined;
            const unsubscribe = jest.fn();
            subscribeGameStateAutosave({ subscribe: (l: typeof listener) => { listener = l; return unsubscribe; } } as never);
            localStorage.setItem('word-quest-game-state', '{}');

            listener({ ...active, isGameOver: true }, active);
            expect(localStorage.getItem('word-quest-game-state')).toBeNull();

            listener(active, active);
            listener(active, active);
            jest.advanceTimersByTime(GAME_STATE_AUTOSAVE_DEBOUNCE_MS);
            expect(localStorage.getItem('word-quest-game-state')).toBeNull();
            expect(unsubscribe).not.toHaveBeenCalled();
        } finally {
            jest.useRealTimers();
        }
    });
});
