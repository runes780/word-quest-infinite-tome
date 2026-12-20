import {
    getActiveUnitPack,
    loadLearningRunNodeLaunch,
    selectCrossPackItemsForStep,
    selectUnitPackItemsForStep,
    setActiveUnitPack
} from './learningRunAdapter';
import {
    createLearningRun,
    selectLearningRunNode,
    selectableLearningRunNodes
} from './learningRunEngine';
import type { PracticePlan, PracticePlanStep } from './dailyPracticePlan';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ID, goldenUnitPackMonsters } from './goldenUnitPack';
import { MOONLIT_OBSERVATORY_PACK, WHISPERING_HARBOR_PACK, WHISPERING_HARBOR_PACK_ID } from './starterUnitPacks';
import type { Monster } from '@/store/gameStore';
import type { UnitPackMonster } from './unitPack';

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

// --- Cross-pack measurement items (Pedagogy V3 / Q01) -----------------------------

describe('learning run adapter cross-pack measurement items', () => {
    const measurementStep = (overrides: Partial<PracticePlanStep>): PracticePlanStep => ({
        id: 'measurement-step',
        type: 'review',
        title: 'Measurement step',
        objectiveId: 'past_tense_basic',
        skillTag: 'past_tense',
        questionCount: 10,
        estimatedMinutes: 3,
        supportLevel: 0,
        attemptKind: 'review',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        rationale: 'Synthetic',
        evidence: [],
        ...overrides
    });

    const tookProbeStep = (overrides: Partial<PracticePlanStep> = {}): PracticePlanStep => measurementStep({
        itemFamilyId: 'family_past_irregular_took',
        equivalenceGroup: 'equiv_past_irregular_take_took',
        originalContextId: 'harbor_past_took_context_1',
        ...overrides
    });

    const packItemsOf = (monsters: readonly Monster[]): UnitPackMonster[] =>
        monsters.filter((monster): monster is UnitPackMonster => typeof (monster as UnitPackMonster).packItemId === 'string');

    beforeEach(() => {
        setActiveUnitPack(null);
    });

    afterAll(() => {
        setActiveUnitPack(null);
    });

    it('fills a delayed-probe node from the starter chapters when no pack is active, preferring the step’s own family', () => {
        const items = selectCrossPackItemsForStep(tookProbeStep(), { activePack: null });
        // Chapter 3 carries the `took` echo itself; Chapter 1's and the two Bridge chapters' other past-tense families fill the
        // remaining count in chapter order (V4 / R05).
        expect(items.map((item) => item.packItemId)).toEqual(['harbor-past-took-day-1', 'past-visited-day-1', 'cloudbridge-past-flew-day-1', 'archive-past-sent-day-1']);
        expect(items[0].contentPackId).toBe(WHISPERING_HARBOR_PACK_ID);
        expect(items[0].itemFamilyId).toBe('family_past_irregular_took');
        expect(items[1].itemFamilyId).toBe('family_past_irregular_took');
        expect(items[2].itemFamilyId).toBe('family_past_irregular_took');
        expect(items[3].itemFamilyId).toBe('family_past_irregular_took');
        items.forEach((item) => {
            expect(item).toEqual(expect.objectContaining({
                assessmentRole: 'delayed-probe',
                probeStage: 'day-1', supportLevel: 0,
                reviewerStatus: 'system-reviewed',
                learningObjectiveId: 'past_tense_basic'
            }));
            expect(item.contextId).not.toBe('harbor_past_took_context_1');
        });
    });

    it('never reuses the original context and tags a stand-in with the scheduled family so the answer closes the probe', () => {
        const visitedStep = measurementStep({
            itemFamilyId: 'family_past_regular_visited',
            equivalenceGroup: 'equiv_past_regular_ed',
            originalContextId: 'golden_past_visited_context_4'
        });
        const items = selectCrossPackItemsForStep(visitedStep, { activePack: null });
        // Chapter 1's probe sits in the forbidden context; Chapter 3's `took` probe and the Bridge chapters' `flew` / `sent` echoes stand in.
        expect(items.map((item) => item.packItemId)).toEqual(['harbor-past-took-day-1', 'cloudbridge-past-flew-day-1', 'archive-past-sent-day-1']);
        expect(items[0]).toEqual(expect.objectContaining({
            itemFamilyId: 'family_past_regular_visited',
            equivalenceGroup: 'equiv_past_regular_ed',
            contextId: 'harbor_past_took_context_3',
            question: WHISPERING_HARBOR_PACK.items.find((item) => item.id === 'harbor-past-took-day-1')?.question
        }));
    });

    it('puts the active pack first and fills the remaining count of a transfer node from the starter chapters', () => {
        const items = selectCrossPackItemsForStep(measurementStep({
            assessmentRole: 'transfer', attemptKind: 'transfer', type: 'transfer', probeStage: undefined, questionCount: 2
        }), { activePack: GOLDEN_UNIT_PACK });
        expect(items.map((item) => item.packItemId)).toEqual(['past-went-transfer', 'harbor-past-gave-transfer']);
        expect(items[0].contentPackId).toBe(GOLDEN_UNIT_PACK_ID);
        expect(items.every((item) => item.assessmentRole === 'transfer' && item.transferDistance === 'near' && item.supportLevel === 0)).toBe(true);
        expect(items[0].itemFamilyId).toBe('family_past_irregular_went');
        expect(items[1].itemFamilyId).toBe('family_past_irregular_gave');
    });

    it('never promotes practice items into measurement roles, keeps practice nodes on the active pack, and honours the limit', () => {
        // Only Chapter 4 authors a present-simple transfer (V3 / Q02): exactly that reviewed item fills the node.
        expect(selectCrossPackItemsForStep(measurementStep({ assessmentRole: 'transfer', attemptKind: 'transfer', type: 'transfer', probeStage: undefined, objectiveId: 'present_simple' }), { activePack: null }).map((item) => item.packItemId)).toEqual(['lantern-present-hangs-transfer']);
        // Chapters 4 and 5 author the present-simple day-7 probes: a day-1 probe is never served for a day-7 step.
        expect(selectCrossPackItemsForStep(measurementStep({ probeStage: 'day-7', objectiveId: 'present_simple' }), { activePack: null }).map((item) => item.packItemId)).toEqual(['lantern-present-lights-day-7', 'cloudbridge-present-records-day-7']);
        // Without Chapter 4 both steps still wait: nothing is promoted from practice to fill them.
        const firstThreeChapters = { activePack: null, starterPacks: [GOLDEN_UNIT_PACK, MOONLIT_OBSERVATORY_PACK, WHISPERING_HARBOR_PACK] };
        expect(selectCrossPackItemsForStep(measurementStep({ assessmentRole: 'transfer', attemptKind: 'transfer', type: 'transfer', probeStage: undefined, objectiveId: 'present_simple' }), firstThreeChapters)).toEqual([]);
        expect(selectCrossPackItemsForStep(measurementStep({ probeStage: 'day-7', objectiveId: 'present_simple' }), firstThreeChapters)).toEqual([]);
        // Practice nodes draw from the active pack only, exactly as before.
        expect(selectCrossPackItemsForStep(measurementStep({ assessmentRole: 'practice', attemptKind: 'practice', type: 'practice', probeStage: undefined }), { activePack: null })).toEqual([]);
        const practice = selectCrossPackItemsForStep(measurementStep({ assessmentRole: 'practice', attemptKind: 'practice', type: 'practice', probeStage: undefined, questionCount: 2 }), { activePack: GOLDEN_UNIT_PACK });
        expect(practice).toEqual(selectUnitPackItemsForStep(GOLDEN_UNIT_PACK, measurementStep({ assessmentRole: 'practice', attemptKind: 'practice', type: 'practice', probeStage: undefined, questionCount: 2 })));
        // Limits and disabled fallbacks.
        expect(selectCrossPackItemsForStep(tookProbeStep({ questionCount: 1 }), { activePack: null })).toHaveLength(1);
        expect(selectCrossPackItemsForStep(tookProbeStep(), { activePack: null, limit: 1 })).toHaveLength(1);
        expect(selectCrossPackItemsForStep(tookProbeStep(), { activePack: null, starterPacks: [] })).toEqual([]);
        expect(selectCrossPackItemsForStep({ ...tookProbeStep(), type: 'review', assessmentRole: undefined, probeStage: undefined }, { activePack: null })).toEqual([]);
    });

    it('skips unreviewed measurement items in a tampered active pack and does not re-scan that chapter from the library', () => {
        const tampered = {
            ...WHISPERING_HARBOR_PACK,
            items: WHISPERING_HARBOR_PACK.items.map((item) => (item.assessmentRole === 'delayed-probe' ? { ...item, reviewerStatus: 'unreviewed' as const } : item))
        };
        const items = selectCrossPackItemsForStep(tookProbeStep(), { activePack: tampered });
        // Harbor's unreviewed probe is refused; the stock Harbor chapter is skipped (same packId); Chapter 1 and the Bridge chapters stand in.
        expect(items.map((item) => item.packItemId)).toEqual(['past-visited-day-1', 'cloudbridge-past-flew-day-1', 'archive-past-sent-day-1']);
        expect(items[0].itemFamilyId).toBe('family_past_irregular_took');
        expect(items[0].reviewerStatus).toBe('system-reviewed');
    });

    it('defaults the fallback to the whole starter library when no starter packs are given', () => {
        const items = selectCrossPackItemsForStep(measurementStep({ objectiveId: 'present_simple', itemFamilyId: 'family_present_routine_waters', equivalenceGroup: 'equiv_present_routine_waters_s', originalContextId: 'observatory_present_waters_context_1' }), { activePack: null });
        // Chapter 2 owns the `waters` echo; Chapter 1's `walks` family fills the count in chapter order; Chapter 3 has no
        // present-simple probe, and Chapter 4's only present-simple probe is a day-7 one, so it stays out of a day-1 step.
        expect(items.map((item) => item.packItemId)).toEqual(['observatory-waters-day-1', 'present-walks-day-1']);
        // The same family's day-7 step is carried by Chapters 4 and 5, tagged with the scheduled family so the answer closes it.
        const day7 = selectCrossPackItemsForStep(measurementStep({ probeStage: 'day-7', objectiveId: 'present_simple', itemFamilyId: 'family_present_routine_waters', equivalenceGroup: 'equiv_present_routine_waters_s', originalContextId: 'observatory_present_waters_context_1' }), { activePack: null });
        expect(day7.map((item) => item.packItemId)).toEqual(['lantern-present-lights-day-7', 'cloudbridge-present-records-day-7']);
        expect(day7[0]).toEqual(expect.objectContaining({ itemFamilyId: 'family_present_routine_waters', equivalenceGroup: 'equiv_present_routine_waters_s', probeStage: 'day-7', supportLevel: 0 }));
        expect(items[0].contentPackId).toBe(MOONLIT_OBSERVATORY_PACK.packId);
    });

    it('launches a measurement node with cross-pack pack items when no pack is active', async () => {
        // A family the controlled pack also carries, so the standard launch never needs the database here;
        // Chapters 1 and 3 still own the reviewed pack probes that go first.
        const visitedStep = measurementStep({
            id: 'probe-step',
            title: 'Recall Past Tense',
            questionCount: 2,
            estimatedMinutes: 2,
            probeScheduledFor: 100,
            itemFamilyId: 'family_past_regular_visited',
            equivalenceGroup: 'equiv_past_regular_ed',
            originalContextId: 'golden_past_visited_context_1'
        });
        const probePlan: PracticePlan = { ...plan, planId: 'cross-pack-probe-plan', steps: [visitedStep] };
        const created = createLearningRun(probePlan, { seed: 'cross-pack', now: 100 });
        const node = selectableLearningRunNodes(created).find((candidate) => candidate.encounterType === 'review');
        if (!node) throw new Error('Expected a selectable review node carrying the probe step.');
        const selected = selectLearningRunNode(created, node.id, 110);

        const launch = await loadLearningRunNodeLaunch(selected, node.id);

        const packItems = packItemsOf(launch.monsters);
        expect(packItems.map((item) => item.packItemId)).toEqual(['past-visited-day-1', 'harbor-past-took-day-1']);
        expect(launch.monsters).toHaveLength(node.step.questionCount);
        launch.monsters.forEach((monster) => {
            expect(monster).toEqual(expect.objectContaining({
                learningRunId: selected.runId,
                learningRunNodeId: node.id,
                learningRunEncounterType: 'review',
                assessmentRole: 'delayed-probe',
                probeStage: 'day-1',
                supportLevel: 0
            }));
            expect(monster.contextId).not.toBe('golden_past_visited_context_1');
        });
        expect(packItems[0].itemFamilyId).toBe('family_past_regular_visited');
        expect(packItems[1].itemFamilyId).toBe('family_past_regular_visited');
        expect(launch.context).toContain(`Unit Pack: ${GOLDEN_UNIT_PACK.title} (1 reviewed item) + ${WHISPERING_HARBOR_PACK.title} (1 reviewed item)`);
        expect(launch.usedFallback).toBe(false);
        expect(JSON.stringify(launch)).not.toMatch(/studentName|guardianEmail|schoolName/);
    });
});
