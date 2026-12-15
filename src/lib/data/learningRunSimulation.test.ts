import type { PracticePlan, PracticePlanStep, PracticePlanStepType } from './dailyPracticePlan';
import type { AssessmentRole } from './learningEvidenceContract';
import type { LearningObjectiveId } from './learningObjectives';
import { parseUnitPackJson, serializeUnitPack, type ReviewedUnitPack } from './unitPack';
import { getActiveUnitPack, setActiveUnitPack } from './learningRunAdapter';
import { GOLDEN_UNIT_PACK } from './goldenUnitPack';
import {
    LANTERN_MARKET_PACK,
    MOONLIT_OBSERVATORY_PACK,
    STARTER_UNIT_PACKS,
    WHISPERING_HARBOR_PACK
} from './starterUnitPacks';
import { simulateLearningRuns, simulateLearningRunsWithPack } from './learningRunSimulation';

const plan: PracticePlan = {
    planId: 'simulation-plan',
    title: 'Synthetic simulation',
    estimatedMinutes: 11,
    generatedAt: 100,
    rationale: 'Synthetic public-safe plan',
    evidence: [],
    steps: [
        {
            id: 'practice',
            type: 'practice',
            title: 'Practice',
            objectiveId: 'vocab_context_meaning',
            estimatedMinutes: 3,
            questionCount: 1,
            supportLevel: 2,
            attemptKind: 'practice',
            rationale: 'Synthetic',
            evidence: []
        },
        {
            id: 'review',
            type: 'review',
            title: 'Review',
            objectiveId: 'present_simple',
            estimatedMinutes: 3,
            questionCount: 1,
            supportLevel: 1,
            attemptKind: 'review',
            rationale: 'Synthetic',
            evidence: []
        },
        {
            id: 'transfer',
            type: 'transfer',
            title: 'Transfer',
            objectiveId: 'vocab_context_meaning',
            estimatedMinutes: 3,
            questionCount: 1,
            supportLevel: 0,
            attemptKind: 'transfer',
            assessmentRole: 'transfer',
            rationale: 'Synthetic',
            evidence: []
        }
    ]
};

describe('learning run simulation', () => {
    test('500 seeded runs complete without dead ends or lost recovery routes', () => {
        const report = simulateLearningRuns(plan, 500);

        expect(report.completedRuns).toBe(500);
        expect(report.deadEnds).toBe(0);
        expect(report.maxTransitions).toBeLessThanOrEqual(7);
        expect(report.maxEstimatedMinutes).toBeLessThanOrEqual(15);
        expect(report.errorsWithRepairRoute).toBe(report.eligibleErrors);
        expect(report.selectedSlotCounts[0]).toBeGreaterThan(0);
        expect(report.selectedSlotCounts[1]).toBeGreaterThan(0);
        expect(report.generatedNodeCounts.transfer).toBeGreaterThan(0);
        expect(report.selectedEncounterCounts.repair).toBeGreaterThan(0);
    });

    test('plans without eligible transfer never manufacture transfer nodes', () => {
        const report = simulateLearningRuns({
            ...plan,
            steps: plan.steps.filter((step) => step.type !== 'transfer')
        }, 200);

        expect(report.completedRuns).toBe(200);
        expect(report.generatedNodeCounts.transfer).toBe(0);
        expect(report.selectedEncounterCounts.transfer).toBe(0);
    });

    test('rejects unbounded simulation inputs', () => {
        expect(() => simulateLearningRuns(plan, 0)).toThrow('between 1 and 10,000');
        expect(() => simulateLearningRuns(plan, 10_001)).toThrow('between 1 and 10,000');
    });
});

// --- Starter packs active (Pedagogy V2 / P17) -----------------------------------

const STARTER_PACKS: ReadonlyArray<[string, ReviewedUnitPack]> = [
    ['Chapter 1 · Lost Clockwork Library', GOLDEN_UNIT_PACK],
    ['Chapter 2 · Moonlit Botanical Observatory', MOONLIT_OBSERVATORY_PACK],
    ['Chapter 3 · Harbor of Whispering Maps', WHISPERING_HARBOR_PACK],
    ['Chapter 4 · Lantern Market of Irregular Verbs', LANTERN_MARKET_PACK]
];

const SYNTHETIC_STEP = 'Synthetic public-safe simulation step';

/** Five minutes each, the largest step the engine keeps, so three stages add up to exactly the 15-minute bound. */
const MAX_STEP_MINUTES = 5;

/**
 * An Evidence Expedition plan shaped like a real daily plan for this pack: a practice step, a
 * scheduled no-hint delayed probe (with its family, equivalence group, and original context, as the
 * scheduler writes them), and a transfer step. Everything is derived from the pack's own items.
 */
function expeditionPlanFor(
    pack: ReviewedUnitPack,
    options: {
        transferObjective?: LearningObjectiveId;
        scheduledReview?: boolean;
        transfer?: boolean;
        /** Which of the pack's reviewed probes the no-hint probe step schedules. Defaults to the first. */
        probeStage?: 'day-1' | 'day-7';
    } = {}
): PracticePlan {
    const practice = pack.items.find((item) => item.assessmentRole === 'practice')!;
    const probe = pack.items.find((item) => item.assessmentRole === 'delayed-probe' && item.probeStage === options.probeStage)
        ?? pack.items.find((item) => item.assessmentRole === 'delayed-probe')!;
    const probeOrigin = pack.items.find((item) => item.assessmentRole === 'practice' && item.itemFamilyId === probe.itemFamilyId) ?? practice;
    const transferObjective = options.transferObjective
        ?? pack.items.find((item) => item.assessmentRole === 'transfer')!.learningObjectiveId;
    const step = (id: string, type: PracticePlanStepType, objectiveId: LearningObjectiveId, extra: Partial<PracticePlanStep>): PracticePlanStep => ({
        id,
        type,
        title: `${type} ${objectiveId}`,
        objectiveId,
        estimatedMinutes: MAX_STEP_MINUTES,
        questionCount: 1,
        supportLevel: 1,
        attemptKind: type === 'review' ? 'review' : type,
        assessmentRole: type === 'transfer' ? 'transfer' : type === 'review' ? undefined : 'practice',
        rationale: SYNTHETIC_STEP,
        evidence: [],
        ...extra
    });
    const steps: PracticePlanStep[] = [
        step('practice', 'practice', practice.learningObjectiveId, { skillTag: practice.skillTag, questionCount: 3 }),
        options.scheduledReview
            ? step('review', 'review', probe.learningObjectiveId, { supportLevel: 3 })
            : step('probe', 'review', probe.learningObjectiveId, {
                supportLevel: 0,
                assessmentRole: 'delayed-probe' as AssessmentRole,
                probeStage: probe.probeStage,
                itemFamilyId: probe.itemFamilyId,
                equivalenceGroup: probe.equivalenceGroup,
                originalContextId: probeOrigin.contextId
            })
    ];
    if (options.transfer !== false) steps.push(step('transfer', 'transfer', transferObjective, { supportLevel: 0 }));
    return {
        planId: `simulation-${pack.packId}`,
        title: 'Synthetic pack simulation',
        estimatedMinutes: steps.length * MAX_STEP_MINUTES,
        generatedAt: 100,
        rationale: 'Synthetic public-safe plan',
        evidence: [],
        steps
    };
}

/** An objective this pack practises but holds no reviewed transfer item for. */
function objectiveWithoutTransferItem(pack: ReviewedUnitPack): LearningObjectiveId {
    const objective = pack.items.find((item) =>
        item.assessmentRole === 'practice'
        && !pack.items.some((other) => other.assessmentRole === 'transfer' && other.learningObjectiveId === item.learningObjectiveId)
    );
    if (!objective) throw new Error(`${pack.packId} has no objective without a transfer item`);
    return objective.learningObjectiveId;
}

describe.each(STARTER_PACKS)('500-seed Evidence Expedition simulation with %s active', (_label, pack) => {
    beforeEach(() => {
        setActiveUnitPack(pack);
    });

    afterAll(() => {
        setActiveUnitPack(null);
    });

    test.each(['day-1', 'day-7'] as const)('every seeded run completes without dead ends, inside 15 minutes, deterministically, and serves reviewed pack items under their own roles (probe stage: %s)', (probeStage) => {
        expect(getActiveUnitPack()?.packId).toBe(pack.packId);
        const plan = expeditionPlanFor(pack, { probeStage });
        expect(plan.steps[1]).toEqual(expect.objectContaining({ assessmentRole: 'delayed-probe', probeStage }));
        const report = simulateLearningRunsWithPack(plan, pack, 500);

        // Deterministic: the same seeds reproduce the same routing and the same pack servings.
        expect(simulateLearningRunsWithPack(plan, pack, 500)).toEqual(report);

        // Routing is exactly the no-pack routing: an active pack changes what a node serves, never where the run goes.
        const { packId, gates, ...routing } = report;
        expect(packId).toBe(pack.packId);
        expect(routing).toEqual(simulateLearningRuns(plan, 500));
        expect(routing).toEqual(expect.objectContaining({
            seeds: 500,
            completedRuns: 500,
            deadEnds: 0,
            maxEstimatedMinutes: 15,
            minEstimatedMinutes: 15,
            selectedSlotCounts: [expect.any(Number), expect.any(Number)]
        }));
        expect(report.maxTransitions).toBeLessThanOrEqual(7);
        expect(report.maxEstimatedMinutes).toBeLessThanOrEqual(15);
        expect(report.errorsWithRepairRoute).toBe(report.eligibleErrors);
        expect(report.selectedSlotCounts[0]).toBeGreaterThan(0);
        expect(report.selectedSlotCounts[1]).toBeGreaterThan(0);

        // The pack really supplies the expedition: practice, probe, and transfer items were all served.
        expect(gates.nodesServingPackItems).toBeGreaterThan(0);
        expect(gates.packItemsByRole.practice).toBeGreaterThan(0);
        expect(gates.packItemsByRole['delayed-probe']).toBeGreaterThan(0);
        expect(gates.packItemsByRole.transfer).toBeGreaterThan(0);
        expect(gates.packItemsServed).toBe(gates.packItemsByRole.practice + gates.packItemsByRole['delayed-probe'] + gates.packItemsByRole.transfer);

        // Measurement and transfer gates: every item reached only a node it was reviewed for.
        expect(gates.roleMismatches).toBe(0);
        expect(gates.unreviewedMeasurementServed).toBe(0);
        expect(gates.sameContextTransferServed).toBe(0);
        expect(gates.probeMismatches).toBe(0);
        expect(gates.stepContractMismatches).toBe(0);
        expect(gates.transferNodesSelected).toBeGreaterThan(0);
        // Every transfer node the learner entered served a reviewed, fresh-context pack transfer item.
        expect(gates.transferNodesServingPackItems).toBe(gates.transferNodesSelected);
    });

    test('a transfer step for an objective the pack holds no reviewed transfer item for never promotes a practice item into the transfer node', () => {
        const report = simulateLearningRunsWithPack(expeditionPlanFor(pack, { transferObjective: objectiveWithoutTransferItem(pack) }), pack, 500);

        expect(report.completedRuns).toBe(500);
        expect(report.deadEnds).toBe(0);
        expect(report.maxEstimatedMinutes).toBeLessThanOrEqual(15);
        // The run still routes through its transfer node ...
        expect(report.generatedNodeCounts.transfer).toBeGreaterThan(0);
        expect(report.gates.transferNodesSelected).toBeGreaterThan(0);
        // ... but the pack supplies nothing for it, and no practice item is promoted to fill the gap.
        expect(report.gates.transferNodesServingPackItems).toBe(0);
        expect(report.gates.packItemsByRole.transfer).toBe(0);
        expect(report.gates.roleMismatches).toBe(0);
        expect(report.gates.stepContractMismatches).toBe(0);
        expect(report.gates.packItemsByRole.practice).toBeGreaterThan(0);
    });

    test('a plain scheduled review never draws a pack delayed-probe item: only an explicit no-hint probe step does', () => {
        const report = simulateLearningRunsWithPack(expeditionPlanFor(pack, { scheduledReview: true }), pack, 500);

        expect(report.completedRuns).toBe(500);
        expect(report.deadEnds).toBe(0);
        expect(report.generatedNodeCounts.review + report.selectedEncounterCounts.review).toBeGreaterThan(0);
        expect(report.gates.packItemsByRole['delayed-probe']).toBe(0);
        expect(report.gates.probeMismatches).toBe(0);
        expect(report.gates.stepContractMismatches).toBe(0);
        expect(report.gates.roleMismatches).toBe(0);
        expect(report.gates.unreviewedMeasurementServed).toBe(0);
    });

    test('rejects unbounded simulation inputs with a pack active', () => {
        expect(() => simulateLearningRunsWithPack(plan, pack, 0)).toThrow('between 1 and 10,000');
        expect(() => simulateLearningRunsWithPack(plan, pack, 10_001)).toThrow('between 1 and 10,000');
    });

    test('defence in depth: if the validator were bypassed, the node selector still refuses an unreviewed transfer item and a probe that reuses its practice context', () => {
        const origin = expeditionPlanFor(pack).steps[1].originalContextId!;
        const tampered: ReviewedUnitPack = {
            ...pack,
            items: pack.items.map((item) => {
                if (item.assessmentRole === 'transfer') return { ...item, reviewerStatus: 'unreviewed' as const };
                if (item.assessmentRole === 'delayed-probe') return { ...item, contextId: origin };
                return item;
            })
        };
        // The library itself never holds such a pack: the validator rejects it outright.
        expect(parseUnitPackJson(serializeUnitPack(tampered)).valid).toBe(false);

        const report = simulateLearningRunsWithPack(expeditionPlanFor(pack), tampered, 500);

        expect(report.completedRuns).toBe(500);
        expect(report.deadEnds).toBe(0);
        expect(report.gates.unreviewedMeasurementServed).toBe(0);
        expect(report.gates.probeMismatches).toBe(0);
        expect(report.gates.stepContractMismatches).toBe(0);
        expect(report.gates.roleMismatches).toBe(0);
        // Nothing that failed review reached a measurement node; practice items still flow.
        expect(report.gates.packItemsByRole.transfer).toBe(0);
        expect(report.gates.packItemsByRole['delayed-probe']).toBe(0);
        expect(report.gates.transferNodesServingPackItems).toBe(0);
        expect(report.gates.packItemsByRole.practice).toBeGreaterThan(0);
    });
});

describe('the transfer gate across the whole starter library', () => {
    afterEach(() => {
        setActiveUnitPack(null);
    });

    test('a plan without a transfer step never manufactures a transfer node, and no pack transfer item is ever served', () => {
        expect(STARTER_PACKS.map(([, pack]) => pack.packId)).toEqual(STARTER_UNIT_PACKS.map((meta) => meta.pack.packId));
        STARTER_PACKS.forEach(([, pack]) => {
            // Every pack owns reviewed transfer items, so a leak would be visible if the gate failed.
            expect(pack.items.some((item) => item.assessmentRole === 'transfer' && item.reviewerStatus === 'system-reviewed')).toBe(true);
            setActiveUnitPack(pack);
            const report = simulateLearningRunsWithPack(expeditionPlanFor(pack, { transfer: false }), pack, 500);

            expect(report.completedRuns).toBe(500);
            expect(report.deadEnds).toBe(0);
            expect(report.maxEstimatedMinutes).toBeLessThanOrEqual(15);
            expect(report.generatedNodeCounts.transfer).toBe(0);
            expect(report.selectedEncounterCounts.transfer).toBe(0);
            expect(report.gates.transferNodesSelected).toBe(0);
            expect(report.gates.packItemsByRole.transfer).toBe(0);
            expect(report.gates.roleMismatches).toBe(0);
            expect(report.gates.stepContractMismatches).toBe(0);
        });
    });
});
