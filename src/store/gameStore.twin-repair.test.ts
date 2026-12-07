import { useGameStore } from './gameStore';
import { logLearningEvent } from '@/db/db';
import { setActiveUnitPack } from '@/lib/data/learningRunAdapter';
import { buildReviewedUnitPack, unitPackToMonsters, type ReviewedUnitPack, type UnitPackMonster } from '@/lib/data/unitPack';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ID, goldenUnitPackMonsters } from '@/lib/data/goldenUnitPack';
import { CONTROLLED_CONTENT_ITEMS, CONTROLLED_CONTENT_PACK_ID, type ControlledContentItem } from '@/lib/data/controlledContentPack';
import { selectableLearningRunNodes } from '@/lib/data/learningRunEngine';
import type { PracticePlan } from '@/lib/data/dailyPracticePlan';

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
        objectiveId: 'past_tense_basic', score: 10, state: 'new', attempts: 1, correct: 0,
        attemptsByMode: { choice: 1, 'fill-blank': 0, typing: 0 }, transferAttempts: 0, transferCorrect: 0,
        hintCount: 0, hintRate: 0, lastReviewedAt: 1, nextReviewAt: 1, confidence: 0.1, updatedAt: 1
    })),
    upsertStudyActionExecution: jest.fn(async () => undefined),
    seedSkillMasteryFromLearningEvents: jest.fn(async () => 0),
    getSkillMasteryMap: jest.fn(async () => ({})),
    getSkillReviewRiskMap: jest.fn(async () => ({})),
    getRecentMistakeIntensity: jest.fn(async () => ({}))
}));

type Questions = ReturnType<typeof useGameStore.getState>['questions'];
type AnswerResult = ReturnType<ReturnType<typeof useGameStore.getState>['answerQuestion']>;

const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
};

const state = () => useGameStore.getState();
const current = () => {
    const snapshot = state();
    return snapshot.questions[snapshot.currentIndex];
};
const twinsIn = (questions: Questions) => questions.filter((question) => question.isTwinRepairCheck);
const packItemId = (question: { packItemId?: string }) => question.packItemId;
const golden = (id: string) => goldenUnitPackMonsters().find((monster) => (monster as UnitPackMonster).packItemId === id)!;
const controlled = (itemFamilyId: string) => CONTROLLED_CONTENT_ITEMS.find((item) => item.itemFamilyId === itemFamilyId && item.variantRole === 'practice') as ControlledContentItem;
const lastLearningEvent = () => jest.mocked(logLearningEvent).mock.calls.at(-1)?.[0];

/** Answer the current question correctly through the choice grid, then advance. */
function answerCurrentCorrectly(): AnswerResult {
    const question = current();
    const result = state().answerQuestion(question.correct_index);
    state().nextQuestion();
    return result;
}

/** Miss the current Spot & Fix item through the typing path, then advance to its repair. */
function missThroughTyping(wrongText: string): AnswerResult {
    const result = state().answerQuestion(-1, { userResponse: wrongText });
    state().nextQuestion();
    return result;
}

/** Miss the current choice item by picking a different option, then advance to its repair. */
function missThroughChoice(): AnswerResult {
    const question = current();
    const wrongIndex = (question.correct_index + 1) % question.options.length;
    const result = state().answerQuestion(wrongIndex);
    state().nextQuestion();
    return result;
}

/** Answer the current (immediate repair) question correctly. Returns the repair's index. */
function succeedAtRepair(): { repairIndex: number; result: AnswerResult } {
    const repairIndex = state().currentIndex;
    const repair = current();
    expect(repair.isImmediateRepair).toBe(true);
    return { repairIndex, result: state().answerQuestion(repair.correct_index) };
}

const practicePlan: PracticePlan = {
    planId: 'twin_run_plan',
    title: 'Twin Run Plan',
    estimatedMinutes: 8,
    generatedAt: 100,
    rationale: 'test plan',
    evidence: [],
    steps: [
        {
            id: 'practice_past',
            type: 'practice',
            title: 'Practice past tense',
            objectiveId: 'past_tense_basic',
            skillTag: 'past_tense:regular_ed',
            estimatedMinutes: 4,
            questionCount: 3,
            supportLevel: 1,
            attemptKind: 'practice',
            rationale: 'practice first',
            evidence: []
        },
        {
            id: 'transfer_past',
            type: 'transfer',
            title: 'Transfer past tense',
            objectiveId: 'past_tense_basic',
            skillTag: 'past_tense:regular_ed',
            estimatedMinutes: 4,
            questionCount: 2,
            supportLevel: 0,
            attemptKind: 'transfer',
            rationale: 'transfer second',
            evidence: []
        }
    ]
};

/** A small teacher-authored pack: the visited family has a spare sibling, the others do not. */
function buildSovereigntyPack(): ReviewedUnitPack {
    return buildReviewedUnitPack({
        packId: 'sovereign-pack',
        title: 'Sovereign Twin Pack',
        reviewerStatus: 'educator-approved',
        items: [
            {
                id: 'sovereign-visited-a',
                type: 'grammar',
                question: 'Yesterday, Ben ___ (visit) the zoo. Choose the correct past-tense verb.',
                options: ['visited', 'visits', 'visit', 'visiting'],
                correctAnswer: 'visited',
                correctIndex: 0,
                explanation: 'Yesterday signals the past, so visited is correct.',
                skillTag: 'past_tense:regular_visited',
                difficulty: 'medium',
                questionMode: 'choice',
                learningObjectiveId: 'past_tense_basic',
                assessmentRole: 'practice',
                supportLevel: 1,
                sourceContextSpan: 'Yesterday, Ben visited the zoo.',
                itemFamilyId: 'family_sovereign_visited',
                contextId: 'sovereign_visited_ctx_1',
                equivalenceGroup: 'equiv_sovereign_visited'
            },
            {
                id: 'sovereign-visited-b',
                type: 'grammar',
                question: 'Last week, Amy ___ (visit) her grandma. Choose the correct past-tense verb.',
                options: ['visited', 'visits', 'visit', 'visiting'],
                correctAnswer: 'visited',
                correctIndex: 0,
                explanation: 'Last week signals the past, so visited is correct.',
                skillTag: 'past_tense:regular_visited',
                difficulty: 'medium',
                questionMode: 'choice',
                learningObjectiveId: 'past_tense_basic',
                assessmentRole: 'practice',
                supportLevel: 1,
                sourceContextSpan: 'Last week, Amy visited her grandma.',
                itemFamilyId: 'family_sovereign_visited',
                contextId: 'sovereign_visited_ctx_2',
                equivalenceGroup: 'equiv_sovereign_visited'
            },
            {
                id: 'sovereign-walks',
                type: 'grammar',
                question: 'Every day, Tom ___ (walk) to school. Choose the correct verb form.',
                options: ['walks', 'walk', 'walked', 'walking'],
                correctAnswer: 'walks',
                correctIndex: 0,
                explanation: 'Tom is one person in a daily routine, so walks is correct.',
                skillTag: 'present_simple:daily_walk',
                difficulty: 'medium',
                questionMode: 'choice',
                learningObjectiveId: 'present_simple',
                assessmentRole: 'practice',
                supportLevel: 1,
                sourceContextSpan: 'Every day, Tom walks to school.',
                itemFamilyId: 'family_sovereign_walks',
                contextId: 'sovereign_walks_ctx_1',
                equivalenceGroup: 'equiv_sovereign_walks'
            },
            {
                id: 'sovereign-at',
                type: 'grammar',
                question: 'The bell rings ___ eight o’clock. Choose the preposition for the clock time.',
                options: ['at', 'in', 'on', 'under'],
                correctAnswer: 'at',
                correctIndex: 0,
                explanation: 'Use at before a clock time.',
                skillTag: 'preposition_time:at',
                difficulty: 'medium',
                questionMode: 'choice',
                learningObjectiveId: 'preposition_place_time',
                assessmentRole: 'practice',
                supportLevel: 1,
                sourceContextSpan: 'The bell rings at eight o’clock.',
                itemFamilyId: 'family_sovereign_at',
                contextId: 'sovereign_at_ctx_1',
                equivalenceGroup: 'equiv_sovereign_at'
            },
            {
                id: 'sovereign-owl',
                type: 'reading',
                question: 'Read: "The paper owl sat on the shelf." Where did the paper owl sit?',
                options: ['on the shelf', 'on the desk', 'by the door', 'under the bed'],
                correctAnswer: 'on the shelf',
                correctIndex: 0,
                explanation: 'The sentence directly states the owl sat on the shelf.',
                skillTag: 'reading_detail:location',
                difficulty: 'medium',
                questionMode: 'choice',
                learningObjectiveId: 'reading_detail',
                assessmentRole: 'practice',
                supportLevel: 1,
                sourceContextSpan: 'The paper owl sat on the shelf.',
                itemFamilyId: 'family_sovereign_owl',
                contextId: 'sovereign_owl_ctx_1',
                equivalenceGroup: 'equiv_sovereign_owl'
            }
        ]
    });
}

beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    setActiveUnitPack(null);
    useGameStore.getState().resetGame();
});

afterEach(() => {
    setActiveUnitPack(null);
});

describe('twin verification checks through the live store (active Golden Pack)', () => {
    test('wrong answer -> immediate repair -> a correct repair queues a Twin Verification Check two steps later', async () => {
        setActiveUnitPack(GOLDEN_UNIT_PACK);
        const visited = golden('past-visited-spot-fix');
        state().startGame(
            [visited, golden('infer-passage-evidence'), golden('detail-owl-evidence'), golden('pronoun-she-evidence')],
            'Unit Pack: golden', 'battle', null, { includeRevengeQueue: false }
        );
        await flush();

        // Spot & Fix miss through the typing path.
        const wrong = missThroughTyping('visits');
        await flush();
        expect(wrong.correct).toBe(false);
        expect(wrong.repairQueued).toBe(true);
        expect(wrong.twinRepairQueued).toBeUndefined();

        const repair = current();
        expect(state().currentIndex).toBe(1);
        expect(repair.isImmediateRepair).toBe(true);
        // The repair keeps the construct identity so the twin picker knows what to verify and what to avoid.
        expect(repair).toEqual(expect.objectContaining({
            equivalenceGroup: 'equiv_past_regular_ed',
            itemFamilyId: 'family_past_regular_visited',
            contextId: 'golden_past_visited_context_1'
        }));
        expect(twinsIn(state().questions)).toHaveLength(0);

        const { repairIndex, result } = succeedAtRepair();
        await flush();
        expect(result.correct).toBe(true);
        expect(result.twinRepairQueued).toBe(true);

        const after = state();
        expect(after.questions).toHaveLength(6);
        const twin = after.questions[repairIndex + 1 + 2];
        expect(after.questions[repairIndex + 1].isTwinRepairCheck).toBeUndefined();
        expect(after.questions[repairIndex + 2].isTwinRepairCheck).toBeUndefined();
        expect(twin.isTwinRepairCheck).toBe(true);
        expect(packItemId(twin)).toBe('past-visited-listen');
        expect(twin).toEqual(expect.objectContaining({
            isImmediateRepair: false,
            assessmentRole: 'practice',
            attemptKind: 'practice',
            supportLevel: 1,
            learningObjectiveId: 'past_tense_basic',
            equivalenceGroup: 'equiv_past_regular_ed',
            itemFamilyId: 'family_past_regular_visited',
            contextId: 'golden_past_visited_context_2',
            repairedFromContextId: 'golden_past_visited_context_1',
            contentPackId: GOLDEN_UNIT_PACK_ID
        }));
        expect(twin.interactionPayload?.kind).toBe('listen-first');
        expect(twin.id).not.toBe(golden('past-visited-listen').id);
        expect(new Set(after.questions.map((question) => question.id)).size).toBe(6);
        // Measurement items are never touched.
        expect(after.questions.some((question) => question.assessmentRole === 'delayed-probe' || question.assessmentRole === 'transfer')).toBe(false);
        expect(twinsIn(after.questions)).toHaveLength(1);
    });

    test('the twin stays anchored two steps later while other answers re-sort the tail; completing it records honest evidence and never chains', async () => {
        setActiveUnitPack(GOLDEN_UNIT_PACK);
        const visited = golden('past-visited-spot-fix');
        state().startGame(
            [visited, golden('infer-passage-evidence'), golden('detail-owl-evidence'), golden('pronoun-she-evidence'), golden('vocab-polished-listen')],
            'Unit Pack: golden', 'battle', null, { includeRevengeQueue: false }
        );
        await flush();

        missThroughTyping('visits');
        await flush();
        const { repairIndex, result } = succeedAtRepair();
        await flush();
        expect(result.twinRepairQueued).toBe(true);
        const twinId = state().questions[repairIndex + 3].id;
        state().nextQuestion();

        // Two other questions come and go; each answer re-sorts the tail by priority.
        expect(answerCurrentCorrectly().twinRepairQueued).toBeUndefined();
        await flush();
        expect(answerCurrentCorrectly().twinRepairQueued).toBeUndefined();
        await flush();

        expect(state().currentIndex).toBe(repairIndex + 3);
        const twin = current();
        expect(twin.id).toBe(twinId);
        expect(twin.isTwinRepairCheck).toBe(true);

        const completed = state().answerQuestion(twin.correct_index);
        await flush();
        expect(completed.correct).toBe(true);
        expect(completed.twinRepairQueued).toBeUndefined();
        expect(twinsIn(state().questions)).toHaveLength(1);

        const event = lastLearningEvent();
        expect(event).toEqual(expect.objectContaining({
            eventType: 'answer',
            result: 'correct',
            questionId: twin.id,
            assessmentRole: 'practice',
            attemptKind: 'practice',
            supportLevel: 1,
            hintUsed: false,
            itemFamilyId: 'family_past_regular_visited'
        }));
        // Honest evidence: this twin re-exposes a target the learner already saw this session
        // (the original miss and the repair share its family), so the existing same-target
        // exposure policy keeps it at `supported`. It is never inflated into a probe claim.
        expect(event?.evidenceStrength).toBe('supported');
        expect(['delayed-independent', 'transfer-independent']).not.toContain(event?.evidenceStrength);
    });

    test('a same-rule sibling in a new word earns independent evidence (never delayed- or transfer-independent)', async () => {
        setActiveUnitPack(GOLDEN_UNIT_PACK);
        const visited = golden('past-visited-spot-fix');
        // Every visited sibling is already in the session, so the picker steps down to the
        // same-rule `played` sibling: a target the learner has not been exposed to.
        state().startGame(
            [visited, golden('past-visited-listen'), golden('past-visited-build'), golden('infer-passage-evidence'), golden('detail-owl-evidence')],
            'Unit Pack: golden', 'battle', null, { includeRevengeQueue: false }
        );
        await flush();

        missThroughTyping('visits');
        await flush();
        const { repairIndex, result } = succeedAtRepair();
        await flush();
        expect(result.twinRepairQueued).toBe(true);

        const queued = state().questions[repairIndex + 3];
        expect(queued.isTwinRepairCheck).toBe(true);
        expect(packItemId(queued)).toBe('past-played-spot-fix');
        expect(queued.itemFamilyId).toBe('family_past_regular_played');

        state().nextQuestion();
        answerCurrentCorrectly();
        await flush();
        answerCurrentCorrectly();
        await flush();
        expect(state().currentIndex).toBe(repairIndex + 3);
        expect(current().id).toBe(queued.id);

        // Typing path: useBattleAnswerFlow resolves the typed fix and passes the correct index when it matches.
        const typed = state().answerQuestion(queued.correct_index, { userResponse: 'played' });
        await flush();
        expect(typed.correct).toBe(true);
        expect(typed.twinRepairQueued).toBeUndefined();
        expect(twinsIn(state().questions)).toHaveLength(1);

        const event = lastLearningEvent();
        expect(event).toEqual(expect.objectContaining({
            assessmentRole: 'practice',
            attemptKind: 'practice',
            supportLevel: 1,
            hintUsed: false,
            evidenceStrength: 'independent',
            itemFamilyId: 'family_past_regular_played'
        }));
        expect(['delayed-independent', 'transfer-independent']).not.toContain(event?.evidenceStrength);
    });

    test('the per-session cap of two twin checks holds across three misses and repairs', async () => {
        setActiveUnitPack(GOLDEN_UNIT_PACK);
        state().startGame(
            [
                golden('past-visited-spot-fix'),
                golden('present-walks-spot-fix'),
                golden('past-played-spot-fix'),
                golden('prep-at-spot-fix'),
                golden('past-went-spot-fix')
            ],
            'Unit Pack: golden', 'battle', null, { includeRevengeQueue: false }
        );
        await flush();

        // Miss 1 -> repair -> twin #1
        missThroughTyping('visits');
        await flush();
        expect(succeedAtRepair().result.twinRepairQueued).toBe(true);
        await flush();
        expect(twinsIn(state().questions)).toHaveLength(1);

        // Miss 2 -> repair -> twin #2
        state().nextQuestion();
        expect(missThroughTyping('walk').repairQueued).toBe(true);
        await flush();
        expect(succeedAtRepair().result.twinRepairQueued).toBe(true);
        await flush();
        expect(twinsIn(state().questions)).toHaveLength(2);

        // Miss 3 -> repair -> the cap refuses a third twin (health restored so the session continues).
        state().nextQuestion();
        state().heal(3);
        expect(missThroughTyping('play').repairQueued).toBe(true);
        await flush();
        expect(state().questions.length).toBeLessThan(12);
        const third = succeedAtRepair().result;
        await flush();

        expect(third.correct).toBe(true);
        expect(third.twinRepairQueued).toBeUndefined();
        expect(twinsIn(state().questions)).toHaveLength(2);
        // An unused same-rule sibling for the third construct still exists in the pack and
        // stayed out of the session: only the cap stopped it.
        expect(state().questions.some((question) => packItemId(question) === 'past-saw-spot-fix')).toBe(false);
        expect(golden('past-saw-spot-fix').assessmentRole).toBe('practice');
    });

    test('no twin is scheduled once the session has reached the length bound', async () => {
        setActiveUnitPack(GOLDEN_UNIT_PACK);
        const practice = goldenUnitPackMonsters().filter((item) => item.assessmentRole === 'practice').slice(0, 11);
        state().startGame(practice, 'Unit Pack: golden', 'battle', null, { includeRevengeQueue: false });
        await flush();

        missThroughTyping('visits');
        await flush();
        expect(state().questions).toHaveLength(12);
        const result = succeedAtRepair().result;
        await flush();

        expect(result.correct).toBe(true);
        expect(result.twinRepairQueued).toBeUndefined();
        expect(twinsIn(state().questions)).toHaveLength(0);
    });

    test('an active learning run never receives twin checks even though a sibling exists in the active pack', async () => {
        setActiveUnitPack(GOLDEN_UNIT_PACK);
        const visited = golden('past-visited-spot-fix');
        const run = state().startLearningRun(practicePlan, { seed: 'twin-run', now: 1000 });
        const node = selectableLearningRunNodes(run)[0];
        state().selectLearningRunNode(node.id, 1010);
        state().startGame(
            [
                { ...visited, learningRunId: run.runId, learningRunNodeId: node.id, learningRunEncounterType: node.encounterType },
                golden('infer-passage-evidence')
            ],
            'Evidence Expedition', 'battle', null, { includeRevengeQueue: false }
        );
        await flush();
        expect(state().activeLearningRun?.runId).toBe(run.runId);

        missThroughTyping('visits');
        await flush();
        const { result } = succeedAtRepair();
        await flush();

        expect(result.correct).toBe(true);
        expect(result.twinRepairQueued).toBeUndefined();
        expect(twinsIn(state().questions)).toHaveLength(0);
        expect(state().questions).toHaveLength(3);
    });
});

describe('teacher pack sovereignty', () => {
    test('a custom 4-item pack with no unused sibling queues zero twin checks even though other packs could supply one', async () => {
        // The active pack IS the four-item session: once every item is in play, the pack holds no sibling.
        const full = buildSovereigntyPack();
        const pack: ReviewedUnitPack = { ...full, items: full.items.filter((item) => item.id !== 'sovereign-visited-b') };
        setActiveUnitPack(pack);
        state().startGame(unitPackToMonsters(pack), 'Unit Pack: Sovereign', 'battle', null, { includeRevengeQueue: false });
        await flush();

        // Golden and controlled content both hold same-rule siblings; none may be injected.
        expect(golden('past-visited-spot-fix').learningObjectiveId).toBe('past_tense_basic');
        expect(controlled('family_past_regular_visited').learningObjectiveId).toBe('past_tense_basic');

        expect(missThroughChoice().repairQueued).toBe(true);
        await flush();
        const { result } = succeedAtRepair();
        await flush();

        expect(result.correct).toBe(true);
        expect(result.twinRepairQueued).toBeUndefined();
        expect(twinsIn(state().questions)).toHaveLength(0);
        expect(state().questions.every((question) => !question.contentPackId || question.contentPackId === 'sovereign-pack')).toBe(true);
        expect(state().questions).toHaveLength(5);
    });

    test('when the active pack holds an unused sibling, the twin comes from that pack only', async () => {
        const pack = buildSovereigntyPack();
        setActiveUnitPack(pack);
        state().startGame(
            unitPackToMonsters({ ...pack, items: pack.items.filter((item) => item.id !== 'sovereign-visited-b') }),
            'Unit Pack: Sovereign', 'battle', null, { includeRevengeQueue: false }
        );
        await flush();

        missThroughChoice();
        await flush();
        const { repairIndex, result } = succeedAtRepair();
        await flush();

        expect(result.twinRepairQueued).toBe(true);
        const twin = state().questions[repairIndex + 3];
        expect(twin.isTwinRepairCheck).toBe(true);
        expect(packItemId(twin)).toBe('sovereign-visited-b');
        expect(twin).toEqual(expect.objectContaining({
            contentPackId: 'sovereign-pack',
            contextId: 'sovereign_visited_ctx_2',
            repairedFromContextId: 'sovereign_visited_ctx_1',
            supportLevel: 1,
            assessmentRole: 'practice',
            equivalenceGroup: 'equiv_sovereign_visited'
        }));
        expect(state().questions).toHaveLength(6);
    });
});

describe('controlled content fallback when no pack is active', () => {
    test('draws an unused controlled practice sibling and records independent evidence, never a probe claim', async () => {
        const visited = controlled('family_past_regular_visited');
        state().startGame(
            [
                visited,
                controlled('family_pronoun_subject_person'),
                controlled('family_reading_explicit_location'),
                controlled('family_inference_weather_umbrella')
            ],
            'Daily Plan', 'battle', null, { includeRevengeQueue: false }
        );
        await flush();

        missThroughChoice();
        await flush();
        expect(current().contextId).toBe(visited.contextId);
        const { repairIndex, result } = succeedAtRepair();
        await flush();

        expect(result.twinRepairQueued).toBe(true);
        const twin = state().questions[repairIndex + 3];
        expect(twin.isTwinRepairCheck).toBe(true);
        expect((twin as ControlledContentItem).variantRole).toBe('practice');
        expect(twin).toEqual(expect.objectContaining({
            contentPackId: CONTROLLED_CONTENT_PACK_ID,
            assessmentRole: 'practice',
            attemptKind: 'practice',
            supportLevel: 1,
            learningObjectiveId: 'past_tense_basic',
            itemFamilyId: 'family_past_regular_played',
            repairedFromContextId: visited.contextId
        }));
        expect(twin.contextId).not.toBe(visited.contextId);
        expect(state().questions.some((question) => question.assessmentRole === 'delayed-probe')).toBe(false);

        state().nextQuestion();
        answerCurrentCorrectly();
        await flush();
        answerCurrentCorrectly();
        await flush();
        expect(state().currentIndex).toBe(repairIndex + 3);
        expect(current().id).toBe(twin.id);

        const completed = state().answerQuestion(twin.correct_index);
        await flush();
        expect(completed.correct).toBe(true);
        expect(completed.twinRepairQueued).toBeUndefined();
        expect(twinsIn(state().questions)).toHaveLength(1);

        const event = lastLearningEvent();
        expect(event).toEqual(expect.objectContaining({
            assessmentRole: 'practice',
            attemptKind: 'practice',
            supportLevel: 1,
            hintUsed: false,
            evidenceStrength: 'independent'
        }));
        expect(['delayed-independent', 'transfer-independent']).not.toContain(event?.evidenceStrength);
    });

    test('a hint on the twin keeps its evidence supported (no inflation)', async () => {
        const visited = controlled('family_past_regular_visited');
        state().startGame(
            [
                visited,
                controlled('family_pronoun_subject_person'),
                controlled('family_reading_explicit_location'),
                controlled('family_inference_weather_umbrella')
            ],
            'Daily Plan', 'battle', null, { includeRevengeQueue: false }
        );
        await flush();

        missThroughChoice();
        await flush();
        succeedAtRepair();
        await flush();
        state().nextQuestion();
        answerCurrentCorrectly();
        await flush();
        answerCurrentCorrectly();
        await flush();
        const twin = current();
        expect(twin.isTwinRepairCheck).toBe(true);

        state().answerQuestion(twin.correct_index, { hintUsed: true });
        await flush();
        expect(lastLearningEvent()).toEqual(expect.objectContaining({
            hintUsed: true,
            evidenceStrength: 'supported',
            assessmentRole: 'practice'
        }));
    });
});
