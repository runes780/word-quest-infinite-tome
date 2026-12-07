import {
    getActiveUnitPack,
    loadLearningRunNodeLaunch,
    selectUnitPackItemsForStep,
    setActiveUnitPack
} from './learningRunAdapter';
import {
    createLearningRun,
    selectLearningRunNode,
    selectableLearningRunNodes
} from './learningRunEngine';
import type { PracticePlan, PracticePlanStep } from './dailyPracticePlan';
import { GOLDEN_UNIT_PACK, goldenUnitPackMonsters } from './goldenUnitPack';

const plan: PracticePlan = {
    planId: 'safe-plan',
    title: 'Synthetic plan',
    estimatedMinutes: 9,
    generatedAt: 100,
    rationale: 'Synthetic public-safe plan',
    steps: [{
        id: 'practice-step',
        type: 'practice',
        title: 'Practice word meaning',
        objectiveId: 'vocab_context_meaning',
        skillTag: 'vocab_meaning',
        questionCount: 1,
        estimatedMinutes: 3,
        supportLevel: 2,
        attemptKind: 'practice',
        assessmentRole: 'practice',
        rationale: 'Synthetic controlled practice',
        evidence: []
    }],
    evidence: []
};

describe('learning run adapter', () => {
    it('launches only the selected node and tags questions without learner identity', async () => {
        const created = createLearningRun(plan, { seed: 'adapter', now: 100 });
        const node = selectableLearningRunNodes(created)[0];
        const selected = selectLearningRunNode(created, node.id, 110);

        const launch = await loadLearningRunNodeLaunch(selected, node.id);

        expect(launch.monsters.length).toBeGreaterThan(0);
        expect(launch.monsters[0]).toEqual(expect.objectContaining({
            learningRunId: selected.runId,
            learningRunNodeId: node.id,
            learningRunEncounterType: node.encounterType
        }));
        expect(launch.context).toContain(node.evidenceBoundary);
        expect(JSON.stringify(launch)).not.toMatch(/studentName|guardianEmail|schoolName/);
    });

    it('rejects an unselected node', async () => {
        const run = createLearningRun(plan, { seed: 'rejected', now: 100 });
        const node = selectableLearningRunNodes(run)[0];

        await expect(loadLearningRunNodeLaunch(run, node.id)).rejects.toThrow('not selected');
    });
});

describe('learning run adapter with an active unit pack', () => {
    const pastPracticePlan: PracticePlan = {
        ...plan,
        planId: 'past-plan',
        steps: [{
            ...plan.steps[0],
            id: 'past-practice',
            title: 'Practice past tense',
            objectiveId: 'past_tense_basic',
            skillTag: 'past_tense',
            questionCount: 3,
            supportLevel: 2
        }]
    };

    const step = (overrides: Partial<PracticePlanStep>): PracticePlanStep => ({
        ...plan.steps[0],
        id: 'step',
        title: 'Step',
        objectiveId: 'past_tense_basic',
        skillTag: 'past_tense',
        questionCount: 2,
        estimatedMinutes: 3,
        supportLevel: 0,
        attemptKind: 'review',
        rationale: 'Synthetic',
        evidence: [],
        ...overrides
    });

    beforeEach(() => {
        setActiveUnitPack(null);
    });

    afterAll(() => {
        setActiveUnitPack(null);
    });

    it('keeps the standard launch when no pack is active', async () => {
        expect(getActiveUnitPack()).toBeNull();
        const created = createLearningRun(pastPracticePlan, { seed: 'no-pack', now: 100 });
        const node = selectableLearningRunNodes(created)[0];
        const selected = selectLearningRunNode(created, node.id, 110);

        const launch = await loadLearningRunNodeLaunch(selected, node.id);

        expect(launch.context).not.toContain('Unit Pack:');
        launch.monsters.forEach((monster) => {
            expect(monster.interactionPayload).toBeUndefined();
        });
    });

    it('puts matching pack items first, tags them for the run, applies the node support level, and still fills the count', async () => {
        setActiveUnitPack(GOLDEN_UNIT_PACK);
        const created = createLearningRun(pastPracticePlan, { seed: 'with-pack', now: 100 });
        const node = selectableLearningRunNodes(created)[0];
        const selected = selectLearningRunNode(created, node.id, 110);

        const launch = await loadLearningRunNodeLaunch(selected, node.id);

        const packItemIds = new Set(goldenUnitPackMonsters().map((monster) => monster.id));
        const packMonsters = launch.monsters.filter((monster) => packItemIds.has(monster.id));
        const practicePackItems = goldenUnitPackMonsters().filter((monster) => monster.learningObjectiveId === node.step.objectiveId && monster.assessmentRole === node.step.assessmentRole);

        expect(practicePackItems.length).toBeGreaterThan(0);
        // One item per content family per node, then the standard launch fills the node's count.
        const distinctFamilies = new Set(practicePackItems.map((item) => item.itemFamilyId)).size;
        expect(packMonsters.length).toBe(Math.min(distinctFamilies, node.step.questionCount));
        expect(new Set(packMonsters.map((monster) => monster.itemFamilyId)).size).toBe(packMonsters.length);
        launch.monsters.slice(0, packMonsters.length).forEach((monster, index) => {
            expect(monster.id).toBe(practicePackItems[index].id);
            expect(monster.learningObjectiveId).toBe(node.step.objectiveId);
            expect(monster.assessmentRole).toBe('practice');
            expect(monster.supportLevel).toBe(node.step.supportLevel);
            expect(monster.interactionPayload?.kind).toBeTruthy();
            expect(monster).toEqual(expect.objectContaining({
                learningRunId: selected.runId,
                learningRunNodeId: node.id,
                learningRunEncounterType: node.encounterType
            }));
        });
        expect(launch.monsters).toHaveLength(node.step.questionCount);
        expect(launch.context).toContain(`Unit Pack: ${GOLDEN_UNIT_PACK.title}`);
        expect(launch.usedFallback).toBe(false);
        expect(JSON.stringify(launch)).not.toMatch(/studentName|guardianEmail|schoolName/);
    });

    it('selects delayed probes only for the matching stage and never the original context', () => {
        const original = goldenUnitPackMonsters().find((monster) => monster.contextId === 'golden_past_visited_context_1')!;
        const probeStep = step({
            assessmentRole: 'delayed-probe',
            probeStage: 'day-1',
            attemptKind: 'review',
            originalContextId: original.contextId as string,
            questionCount: 10
        });

        const probes = selectUnitPackItemsForStep(GOLDEN_UNIT_PACK, probeStep);

        expect(probes.length).toBeGreaterThan(0);
        probes.forEach((probe) => {
            expect(probe.assessmentRole).toBe('delayed-probe');
            expect(probe.probeStage).toBe('day-1');
            expect(probe.contextId).not.toBe(original.contextId);
            expect(['system-reviewed', 'educator-approved', 'educator-edited']).toContain(probe.reviewerStatus);
        });

        const day7 = selectUnitPackItemsForStep(GOLDEN_UNIT_PACK, step({ assessmentRole: 'delayed-probe', probeStage: 'day-7', attemptKind: 'review', questionCount: 10 }));
        expect(day7.map((probe) => probe.packItemId)).toEqual(['past-visited-day-7']);
    });

    it('never promotes practice items into transfer or delayed roles, and skips measurement items without a reviewed status', () => {
        const transferStep = step({ assessmentRole: 'transfer', attemptKind: 'transfer', questionCount: 10, objectiveId: 'reading_detail' });
        const transfers = selectUnitPackItemsForStep(GOLDEN_UNIT_PACK, transferStep);
        expect(transfers.map((item) => item.packItemId)).toEqual(['detail-gear-transfer']);
        expect(transfers.every((item) => item.assessmentRole === 'transfer' && item.transferDistance === 'near')).toBe(true);

        const unreviewed = {
            ...GOLDEN_UNIT_PACK,
            items: GOLDEN_UNIT_PACK.items.map((item) => item.assessmentRole === 'transfer' ? { ...item, reviewerStatus: 'unreviewed' as const } : item)
        };
        expect(selectUnitPackItemsForStep(unreviewed, transferStep)).toEqual([]);

        const reviewStep = step({ type: 'review', assessmentRole: undefined, attemptKind: 'review' });
        expect(selectUnitPackItemsForStep(GOLDEN_UNIT_PACK, reviewStep)).toEqual([]);
    });

    it('serves the reviewed irregular-past transfer item for a past-tense transfer node while its practice siblings stay practice', () => {
        const transfers = selectUnitPackItemsForStep(GOLDEN_UNIT_PACK, step({ assessmentRole: 'transfer', attemptKind: 'transfer', questionCount: 10, objectiveId: 'past_tense_basic' }));
        expect(transfers.map((item) => item.packItemId)).toEqual(['past-went-transfer']);
        expect(transfers[0]).toEqual(expect.objectContaining({
            assessmentRole: 'transfer',
            transferDistance: 'near',
            reviewerStatus: 'system-reviewed',
            supportLevel: 0,
            itemFamilyId: 'family_past_irregular_went',
            contextId: 'golden_past_went_context_2',
            equivalenceGroup: 'equiv_past_irregular_go_went'
        }));

        // The go -> went / see -> saw practice items are offered once per family for a past-tense practice node.
        const practice = selectUnitPackItemsForStep(GOLDEN_UNIT_PACK, step({ assessmentRole: 'practice', attemptKind: 'practice', questionCount: 10, objectiveId: 'past_tense_basic' }));
        expect(practice.map((item) => item.packItemId)).toEqual(expect.arrayContaining(['past-went-spot-fix', 'past-saw-spot-fix']));
        expect(practice.every((item) => item.assessmentRole === 'practice')).toBe(true);
        expect(practice.find((item) => item.packItemId === 'past-went-spot-fix')?.contextId).toBe('golden_past_went_context_1');
    });

    it('honours the question count limit and ignores objectives the pack does not cover', () => {
        const limited = selectUnitPackItemsForStep(GOLDEN_UNIT_PACK, step({ assessmentRole: 'practice', attemptKind: 'practice', questionCount: 1 }), 1);
        expect(limited).toHaveLength(1);
        expect(selectUnitPackItemsForStep(GOLDEN_UNIT_PACK, step({ assessmentRole: 'practice', attemptKind: 'practice', objectiveId: 'reading_inference' })).length)
            .toBe(GOLDEN_UNIT_PACK.items.filter((item) => item.learningObjectiveId === 'reading_inference' && item.assessmentRole === 'practice').length);
    });

    it('persists the active pack in sessionStorage, re-validates it on read, and clears on demand', () => {
        setActiveUnitPack(GOLDEN_UNIT_PACK);
        expect(window.sessionStorage.getItem('word-quest-active-unit-pack')).toContain(GOLDEN_UNIT_PACK.packId);

        // Simulate a reload: drop the in-memory copy, keep storage.
        window.sessionStorage.setItem('word-quest-active-unit-pack', JSON.stringify(GOLDEN_UNIT_PACK));
        jest.resetModules();
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const fresh = require('./learningRunAdapter') as typeof import('./learningRunAdapter');
        expect(fresh.getActiveUnitPack()?.packId).toBe(GOLDEN_UNIT_PACK.packId);

        window.sessionStorage.setItem('word-quest-active-unit-pack', '{"format":"tampered"}');
        jest.resetModules();
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const tampered = require('./learningRunAdapter') as typeof import('./learningRunAdapter');
        expect(tampered.getActiveUnitPack()).toBeNull();

        setActiveUnitPack(null);
        expect(window.sessionStorage.getItem('word-quest-active-unit-pack')).toBeNull();
        expect(getActiveUnitPack()).toBeNull();
    });
});
