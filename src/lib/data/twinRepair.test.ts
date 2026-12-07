import type { Monster } from '@/store/gameStore';
import {
    MAX_SESSION_LENGTH_FOR_TWIN,
    MAX_TWIN_REPAIRS_PER_SESSION,
    TWIN_REPAIR_DELAY_STEPS,
    buildTwinRepairQuestion,
    countTwinRepairChecks,
    insertTwinRepairIntoQueue,
    isTwinRepairSchedulingAllowed,
    nextTwinRepairIdSeed,
    selectTwinRepairCandidate,
    skillTagPrefix,
    twinRepairQuestionId
} from './twinRepair';
import { goldenUnitPackMonsters } from './goldenUnitPack';
import { getControlledPracticePool } from './controlledContentPack';

type MonsterInput = Pick<Monster, 'id' | 'question' | 'options' | 'correctAnswer'> & Partial<Monster>;

const monster = (input: MonsterInput): Monster => ({
    type: 'grammar',
    correct_index: 0,
    explanation: 'Synthetic explanation.',
    skillTag: 'past_tense:regular_ed',
    difficulty: 'medium',
    questionMode: 'choice',
    learningObjectiveId: 'past_tense_basic',
    supportLevel: 1,
    attemptKind: 'practice',
    assessmentRole: 'practice',
    ...input
});

const golden = (id: string) => {
    const found = goldenUnitPackMonsters().find((item) => (item as { packItemId: string }).packItemId === id);
    if (!found) throw new Error(`missing golden item ${id}`);
    return found;
};

describe('twin repair constants', () => {
    test('export the bounded-session contract', () => {
        expect(MAX_TWIN_REPAIRS_PER_SESSION).toBe(2);
        expect(TWIN_REPAIR_DELAY_STEPS).toBe(2);
        expect(MAX_SESSION_LENGTH_FOR_TWIN).toBe(12);
    });
});

describe('skillTagPrefix', () => {
    test('uses the segment before the first colon, or the whole tag', () => {
        expect(skillTagPrefix('past_tense:regular_ed')).toBe('past_tense');
        expect(skillTagPrefix('vocab_core')).toBe('vocab_core');
        expect(skillTagPrefix(undefined)).toBe('');
    });
});

describe('selectTwinRepairCandidate measurement hygiene', () => {
    test('never consumes delayed-probe items even when they share the equivalence group', () => {
        const repaired = golden('past-visited-spot-fix');
        const pool = [golden('past-visited-day-1'), golden('past-visited-day-7')];

        expect(selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: [repaired], candidatePool: pool })).toBeNull();
    });

    test('never consumes a transfer item even when it shares the equivalence group and family', () => {
        const repaired = golden('past-went-spot-fix');
        const transfer = golden('past-went-transfer');
        expect(transfer.equivalenceGroup).toBe(repaired.equivalenceGroup);
        expect(transfer.itemFamilyId).toBe(repaired.itemFamilyId);

        expect(selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: [repaired], candidatePool: [transfer] })).toBeNull();
    });

    test('a practice-labelled item that claims a transfer attempt kind is still excluded (defence in depth)', () => {
        const repaired = monster({ id: 1, question: 'Repaired', options: ['visited', 'visits'], correctAnswer: 'visited', equivalenceGroup: 'equiv_a' });
        const sneaky = monster({
            id: 2,
            question: 'Sneaky',
            options: ['visited', 'visits'],
            correctAnswer: 'visited',
            equivalenceGroup: 'equiv_a',
            contextId: 'ctx_sneaky',
            assessmentRole: undefined,
            attemptKind: 'transfer'
        });

        expect(selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: [repaired], candidatePool: [sneaky] })).toBeNull();
    });

    test('skips repairs, twins, and bosses in the pool', () => {
        const repaired = monster({ id: 1, question: 'Repaired', options: ['visited', 'visits'], correctAnswer: 'visited', equivalenceGroup: 'equiv_a' });
        const variants = [
            monster({ id: 3, question: 'Repair twin', options: ['visited', 'visits'], correctAnswer: 'visited', equivalenceGroup: 'equiv_a', contextId: 'ctx_c', isImmediateRepair: true }),
            monster({ id: 4, question: 'Prior twin', options: ['visited', 'visits'], correctAnswer: 'visited', equivalenceGroup: 'equiv_a', contextId: 'ctx_d', isTwinRepairCheck: true }),
            monster({ id: 5, question: 'Boss', options: ['visited', 'visits'], correctAnswer: 'visited', equivalenceGroup: 'equiv_a', contextId: 'ctx_e', isBoss: true })
        ];

        expect(selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: [repaired], candidatePool: variants })).toBeNull();
    });

    test('falls back to a same-rule sibling instead of touching a measurement item', () => {
        const repaired = golden('past-went-spot-fix');
        // The only item sharing the went equivalence group is the transfer item; the
        // picker must step down to a same-objective practice sibling instead.
        const candidate = selectTwinRepairCandidate({
            repairedQuestion: repaired,
            sessionQuestions: [repaired],
            candidatePool: goldenUnitPackMonsters()
        });

        expect(candidate).not.toBeNull();
        expect((candidate as { packItemId?: string }).packItemId).toBe('past-visited-spot-fix');
        expect(candidate?.assessmentRole).toBe('practice');
        expect(candidate?.contextId).not.toBe(repaired.contextId);
    });
});

describe('selectTwinRepairCandidate priority tiers', () => {
    const repaired = monster({
        id: 1,
        question: 'Yesterday, Mia ___ (visit) the library.',
        options: ['visited', 'visits', 'visit', 'visiting'],
        correctAnswer: 'visited',
        equivalenceGroup: 'equiv_past_regular_ed',
        contextId: 'ctx_repaired',
        itemFamilyId: 'family_visited'
    });
    const tier1 = monster({ id: 10, question: 'Tier one sibling', options: ['visited', 'visits'], correctAnswer: 'visited', equivalenceGroup: 'equiv_past_regular_ed', contextId: 'ctx_t1', skillTag: 'anything_else:entirely' });
    const tier2 = monster({ id: 20, question: 'Tier two sibling', options: ['played', 'plays'], correctAnswer: 'played', equivalenceGroup: 'equiv_past_regular_played_ed', contextId: 'ctx_t2', skillTag: 'past_tense:regular_played' });
    const tier3 = monster({ id: 30, question: 'Tier three sibling', options: ['went', 'goes'], correctAnswer: 'went', equivalenceGroup: 'equiv_past_irregular_go_went', contextId: 'ctx_t3', skillTag: 'irregular_past_went' });
    const foreign = monster({ id: 40, question: 'Other objective', options: ['walks', 'walk'], correctAnswer: 'walks', contextId: 'ctx_other', learningObjectiveId: 'present_simple', skillTag: 'present_simple:daily_routine' });

    test('prefers the exact equivalence group regardless of pool order', () => {
        const candidate = selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: [repaired], candidatePool: [foreign, tier3, tier2, tier1] });
        expect(candidate?.id).toBe(tier1.id);
    });

    test('falls back to the same objective + skillTag prefix when no equivalence sibling exists', () => {
        const candidate = selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: [repaired], candidatePool: [foreign, tier3, tier2] });
        expect(candidate?.id).toBe(tier2.id);
    });

    test('finally accepts any unused practice item for the same objective', () => {
        const candidate = selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: [repaired], candidatePool: [foreign, tier3] });
        expect(candidate?.id).toBe(tier3.id);
    });

    test('returns null when only other-objective items remain', () => {
        expect(selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: [repaired], candidatePool: [foreign] })).toBeNull();
        expect(selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: [repaired], candidatePool: [] })).toBeNull();
    });

    test('returns the first candidate of the best tier in deterministic pool order', () => {
        const tier1b = monster({ id: 11, question: 'Another tier one sibling', options: ['visited', 'visits'], correctAnswer: 'visited', equivalenceGroup: 'equiv_past_regular_ed', contextId: 'ctx_t1b' });
        const candidate = selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: [repaired], candidatePool: [tier1b, tier1] });
        expect(candidate?.id).toBe(tier1b.id);
    });

    test('with the golden pack, a used-up equivalence group steps down to the same-rule sibling', () => {
        const visited = golden('past-visited-spot-fix');
        const session = [visited, golden('past-visited-listen'), golden('past-visited-build')];
        const candidate = selectTwinRepairCandidate({ repairedQuestion: visited, sessionQuestions: session, candidatePool: goldenUnitPackMonsters() });

        expect((candidate as { packItemId?: string }).packItemId).toBe('past-played-spot-fix');
        expect(candidate?.skillTag).toBe('past_tense:regular_played');
    });
});

describe('selectTwinRepairCandidate rejects used or identical instances', () => {
    const repaired = monster({
        id: 1,
        question: 'Yesterday, Mia ___ (visit) the library.',
        options: ['visited', 'visits', 'visit', 'visiting'],
        correctAnswer: 'visited',
        equivalenceGroup: 'equiv_past_regular_ed',
        contextId: 'golden_past_visited_context_1',
        itemFamilyId: 'family_visited'
    });
    const sibling = (id: number, question: string, contextId: string, extra: Partial<Monster> = {}) =>
        monster({ id, question, contextId, options: ['visited', 'visits'], correctAnswer: 'visited', equivalenceGroup: 'equiv_past_regular_ed', ...extra });

    test('rejects a candidate that reuses the repaired contextId (normalized) even with a new stem', () => {
        const sameContext = sibling(2, 'A brand new stem.', '  Golden_Past_Visited_Context_1 ');
        expect(selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: [repaired], candidatePool: [sameContext] })).toBeNull();
    });

    test('rejects a candidate that repeats the repaired stem even with a new contextId', () => {
        const sameStem = sibling(3, '  yesterday, mia ___ (visit) the LIBRARY. ', 'ctx_new');
        expect(selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: [repaired], candidatePool: [sameStem] })).toBeNull();
    });

    test('rejects candidates already present anywhere in the session by contextId, stem, or packItemId', () => {
        const byContext = sibling(4, 'Unique stem A.', 'ctx_session_a');
        const byStem = sibling(5, 'Unique stem B.', 'ctx_session_b');
        const byPackItemId = { ...sibling(6, 'Unique stem C.', 'ctx_session_c'), packItemId: 'pack-item-c' };
        const session = [
            repaired,
            sibling(90, 'Some other stem.', 'CTX_SESSION_A'),
            sibling(91, 'unique stem b.', 'ctx_elsewhere'),
            { ...sibling(92, 'Yet another stem.', 'ctx_elsewhere_2'), packItemId: 'pack-item-c' }
        ];

        expect(selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: session, candidatePool: [byContext, byStem, byPackItemId] })).toBeNull();

        const fresh = sibling(7, 'Unique stem D.', 'ctx_fresh');
        expect(selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: session, candidatePool: [byContext, byStem, byPackItemId, fresh] })?.id).toBe(fresh.id);
    });
});

describe('buildTwinRepairQuestion', () => {
    const candidate = golden('past-visited-listen');
    const repaired = golden('past-visited-spot-fix');

    test('sets the twin contract: practice role, level-1 support, never a repair or measurement claim', () => {
        const twin = buildTwinRepairQuestion(candidate, repaired, 1);

        expect(twin.isTwinRepairCheck).toBe(true);
        expect(twin.isImmediateRepair).toBe(false);
        expect(twin.assessmentRole).toBe('practice');
        expect(twin.attemptKind).toBe('practice');
        expect(twin.supportLevel).toBe(1);
        expect(twin.repairedFromContextId).toBe(repaired.contextId);
        expect(twin.transferDistance).not.toBe('far');
    });

    test('preserves the reviewed content and construct identity, with the practice encounter role', () => {
        const twin = buildTwinRepairQuestion(candidate, repaired, 1);

        expect(twin.question).toBe(candidate.question);
        expect(twin.options).toEqual(candidate.options);
        expect(twin.correctAnswer).toBe(candidate.correctAnswer);
        expect(twin.interactionPayload).toEqual(candidate.interactionPayload);
        expect(twin.distractorFeedback).toEqual(candidate.distractorFeedback);
        expect(twin.learningObjectiveId).toBe(candidate.learningObjectiveId);
        expect(twin.equivalenceGroup).toBe(candidate.equivalenceGroup);
        expect(twin.itemFamilyId).toBe(candidate.itemFamilyId);
        expect(twin.contextId).toBe(candidate.contextId);
        expect(twin.learningTask).toEqual({ ...candidate.learningTask, encounterRole: 'skirmish' });
        expect(twin.contextId).not.toBe(repaired.contextId);
    });

    test('a candidate without a task contract stays without one', () => {
        const plain = monster({ id: 70_010, question: 'Plain controlled item', options: ['visited', 'visits'], correctAnswer: 'visited' });
        expect(buildTwinRepairQuestion(plain, plain, 1).learningTask).toBeUndefined();
    });

    test('uses a collision-safe id at or above the twin base plus the seed', () => {
        expect(buildTwinRepairQuestion(candidate, repaired, 3).id).toBe(twinRepairQuestionId(candidate.id, 3));
        expect(buildTwinRepairQuestion({ ...candidate, id: 70_010 }, repaired, 2).id).toBe(2_000_002);
        expect(buildTwinRepairQuestion({ ...candidate, id: 0 }, repaired, 1).id).toBe(2_000_001);
        expect(buildTwinRepairQuestion(candidate, repaired, 7).id).not.toBe(candidate.id);
    });

    test('never mutates the candidate', () => {
        const snapshot = JSON.stringify(candidate);
        buildTwinRepairQuestion(candidate, repaired, 1);
        expect(JSON.stringify(candidate)).toBe(snapshot);
        expect(candidate.isTwinRepairCheck).toBeUndefined();
    });

    test('nextTwinRepairIdSeed steps past ids already in the session', () => {
        const plain = monster({ id: 70_010, question: 'Plain', options: ['visited', 'visits'], correctAnswer: 'visited' });
        const taken = monster({ id: 2_000_001, question: 'Takes the first seed', options: ['visited', 'visits'], correctAnswer: 'visited' });

        expect(nextTwinRepairIdSeed([plain], plain)).toBe(1);
        expect(nextTwinRepairIdSeed([taken], plain)).toBe(2);
        expect(nextTwinRepairIdSeed([taken, { ...taken, id: 2_000_002 }], plain, 1)).toBe(3);
    });
});

describe('insertTwinRepairIntoQueue', () => {
    const item = (id: number, extra: Partial<Monster> = {}) => monster({ id, question: `Item ${id}`, options: ['visited', 'visits'], correctAnswer: 'visited', ...extra });
    const twin = item(99, { isTwinRepairCheck: true });

    test('inserts the twin two steps after the repaired question so two other questions sit in between', () => {
        const queue = [item(1), item(2), item(3), item(4), item(5)];
        const next = insertTwinRepairIntoQueue(queue, 1, twin);

        expect(next.map((question) => question.id)).toEqual([1, 2, 3, 4, 99, 5]);
        expect(next[1].id).toBe(2);
        expect(next[2].isTwinRepairCheck).toBeUndefined();
        expect(next[3].isTwinRepairCheck).toBeUndefined();
        expect(next[4].isTwinRepairCheck).toBe(true);
        expect(queue).toHaveLength(5);
    });

    test('lands at the end when fewer than two questions remain', () => {
        expect(insertTwinRepairIntoQueue([item(1), item(2), item(3)], 1, twin).map((question) => question.id)).toEqual([1, 2, 3, 99]);
        expect(insertTwinRepairIntoQueue([item(1), item(2)], 1, twin).map((question) => question.id)).toEqual([1, 2, 99]);
        expect(insertTwinRepairIntoQueue([item(1), item(2), item(3), item(4)], 1, twin).map((question) => question.id)).toEqual([1, 2, 3, 4, 99]);
    });

    test('honours a custom delay and never inserts before the repaired question', () => {
        const queue = [item(1), item(2), item(3), item(4), item(5)];
        expect(insertTwinRepairIntoQueue(queue, 1, twin, 0).map((question) => question.id)).toEqual([1, 2, 99, 3, 4, 5]);
        expect(insertTwinRepairIntoQueue(queue, 1, twin, 10).map((question) => question.id)).toEqual([1, 2, 3, 4, 5, 99]);
        expect(insertTwinRepairIntoQueue(queue, -5, twin).map((question) => question.id)).toEqual([99, 1, 2, 3, 4, 5]);
        expect(TWIN_REPAIR_DELAY_STEPS).toBe(2);
    });
});

describe('isTwinRepairSchedulingAllowed', () => {
    const repair = monster({ id: 1, question: 'Repair', options: ['visited', 'visits'], correctAnswer: 'visited', isImmediateRepair: true });
    const plain = monster({ id: 2, question: 'Plain', options: ['visited', 'visits'], correctAnswer: 'visited' });
    const twin = monster({ id: 3, question: 'Twin', options: ['visited', 'visits'], correctAnswer: 'visited', isTwinRepairCheck: true });
    const filler = (count: number) => Array.from({ length: count }, (_, index) => monster({ id: 100 + index, question: `Filler ${index}`, options: ['visited', 'visits'], correctAnswer: 'visited' }));

    test('allows scheduling right after a successful immediate repair inside the bounds', () => {
        expect(isTwinRepairSchedulingAllowed({ currentQuestion: repair, questions: [plain, repair, ...filler(3)], hasActiveLearningRun: false })).toBe(true);
    });

    test('never schedules inside a learning run', () => {
        expect(isTwinRepairSchedulingAllowed({ currentQuestion: repair, questions: [plain, repair], hasActiveLearningRun: true })).toBe(false);
    });

    test('never schedules from a plain question or from a twin (no chaining)', () => {
        expect(isTwinRepairSchedulingAllowed({ currentQuestion: plain, questions: [plain], hasActiveLearningRun: false })).toBe(false);
        expect(isTwinRepairSchedulingAllowed({ currentQuestion: twin, questions: [twin], hasActiveLearningRun: false })).toBe(false);
        expect(isTwinRepairSchedulingAllowed({ currentQuestion: { ...twin, isImmediateRepair: true }, questions: [twin], hasActiveLearningRun: false })).toBe(false);
    });

    test('caps twin checks per session and bounds the total session length', () => {
        const oneTwin = [...filler(3), twin, repair];
        expect(isTwinRepairSchedulingAllowed({ currentQuestion: repair, questions: oneTwin, hasActiveLearningRun: false })).toBe(true);

        const twoTwins = [...filler(3), twin, { ...twin, id: 4 }, repair];
        expect(countTwinRepairChecks(twoTwins)).toBe(MAX_TWIN_REPAIRS_PER_SESSION);
        expect(isTwinRepairSchedulingAllowed({ currentQuestion: repair, questions: twoTwins, hasActiveLearningRun: false })).toBe(false);

        const justUnder = [...filler(MAX_SESSION_LENGTH_FOR_TWIN - 2), repair];
        expect(justUnder).toHaveLength(MAX_SESSION_LENGTH_FOR_TWIN - 1);
        expect(isTwinRepairSchedulingAllowed({ currentQuestion: repair, questions: justUnder, hasActiveLearningRun: false })).toBe(true);

        const atLimit = [...filler(MAX_SESSION_LENGTH_FOR_TWIN - 1), repair];
        expect(atLimit).toHaveLength(MAX_SESSION_LENGTH_FOR_TWIN);
        expect(isTwinRepairSchedulingAllowed({ currentQuestion: repair, questions: atLimit, hasActiveLearningRun: false })).toBe(false);
    });
});

describe('controlled content pool as the no-pack fallback', () => {
    test('contains only reviewed practice items, so probes are never candidates', () => {
        const pool = getControlledPracticePool();
        expect(pool.length).toBeGreaterThan(0);
        expect(pool.every((item) => item.assessmentRole === 'practice' && item.variantRole === 'practice')).toBe(true);
        expect(pool.some((item) => item.probeStage)).toBe(false);
    });

    test('picks a same-rule sibling with a new context for a controlled-content repair', () => {
        const pool = getControlledPracticePool();
        const repaired = pool.find((item) => item.itemFamilyId === 'family_past_regular_visited')!;
        const candidate = selectTwinRepairCandidate({ repairedQuestion: repaired, sessionQuestions: [repaired], candidatePool: pool });

        expect(candidate).not.toBeNull();
        expect(candidate?.learningObjectiveId).toBe('past_tense_basic');
        expect(candidate?.contextId).not.toBe(repaired.contextId);
        expect(candidate?.itemFamilyId).not.toBe(repaired.itemFamilyId);
        expect(candidate?.assessmentRole).toBe('practice');
    });
});
