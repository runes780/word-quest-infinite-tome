import type { PracticePlan, PracticePlanStep, PracticePlanStepType } from './dailyPracticePlan';
import type { AssessmentRole } from './learningEvidenceContract';
import type { LearningObjectiveId } from './learningObjectives';
import { parseUnitPackJson, serializeUnitPack, type ReviewedUnitPack, type UnitPackItem } from './unitPack';
import { getActiveUnitPack, setActiveUnitPack } from './learningRunAdapter';
import { GOLDEN_UNIT_PACK } from './goldenUnitPack';
import { LEARNING_OBJECTIVES } from './learningObjectives';
import {
    CLOUDBRIDGE_WEATHER_PACK,
    FORGOTTEN_LETTERS_PACK,
    LANTERN_MARKET_PACK,
    MOONLIT_OBSERVATORY_PACK,
    STARTER_UNIT_PACKS,
    WHISPERING_HARBOR_PACK
} from './starterUnitPacks';
import { simulateLearningRuns, simulateLearningRunsAcrossPacks, simulateLearningRunsWithPack } from './learningRunSimulation';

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
    ['Chapter 4 · Lantern Market of Irregular Verbs', LANTERN_MARKET_PACK],
    // Bridge Track (Classroom Ecosystem V4 / R05)
    ['Chapter 5 · Cloudbridge Weather Station', CLOUDBRIDGE_WEATHER_PACK],
    ['Chapter 6 · Archive of Forgotten Letters', FORGOTTEN_LETTERS_PACK]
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

// --- Cross-pack measurement resolution (Pedagogy V3 / Q01, Q11) --------------------

const LIBRARY: readonly ReviewedUnitPack[] = STARTER_UNIT_PACKS.map((meta) => meta.pack);
const MEASUREMENT_STAGES = ['day-1', 'day-7'] as const;
/**
 * The wall-clock budget for the whole 6-chapter × 2-stage × 500-seed cross-pack matrix (26 runs since the two
 * Bridge chapters of V4 / R05 joined the four Foundations chapters), determinism re-run included. A regression
 * guard against an order-of-magnitude slowdown of the selector or the routing loop (the matrix still takes well
 * under a tenth of this locally), not a benchmark.
 */
const CROSS_PACK_MATRIX_FAST_BUDGET_MS = 20_000;

function isReviewedItem(item: UnitPackItem): boolean {
    return item.reviewerStatus === 'system-reviewed' || item.reviewerStatus === 'educator-approved' || item.reviewerStatus === 'educator-edited';
}

/** Every reviewed measurement item of one role (and stage) in the library, in chapter order. */
function libraryMeasurementItems(role: 'delayed-probe' | 'transfer', stage?: 'day-1' | 'day-7'): Array<{ pack: ReviewedUnitPack; item: UnitPackItem }> {
    return LIBRARY.flatMap((pack) => pack.items
        .filter((item) => item.assessmentRole === role && isReviewedItem(item) && (role === 'transfer' || item.probeStage === stage))
        .map((item) => ({ pack, item })));
}

function practiceContextOf(itemFamilyId: string): string | undefined {
    return LIBRARY.flatMap((pack) => pack.items).find((item) => item.assessmentRole === 'practice' && item.itemFamilyId === itemFamilyId)?.contextId;
}

/**
 * An expedition whose measurement nodes the active chapter cannot carry by itself: the probe schedules a
 * family whose reviewed echo of that stage lives only in another chapter, and the transfer step targets an
 * objective the active chapter holds no reviewed transfer item for. Both ask for two items, so the node can
 * only be filled by reaching across chapters, and a second chapter's stand-in may ride along.
 */
function crossChapterExpeditionPlanFor(pack: ReviewedUnitPack, probeStage: 'day-1' | 'day-7'): PracticePlan {
    const echo = libraryMeasurementItems('delayed-probe', probeStage)
        .find(({ pack: owner, item }) => owner.packId !== pack.packId && !pack.items.some((own) => own.assessmentRole === 'delayed-probe' && own.probeStage === probeStage && own.learningObjectiveId === item.learningObjectiveId));
    const transfer = libraryMeasurementItems('transfer')
        .find(({ pack: owner, item }) => owner.packId !== pack.packId && !pack.items.some((own) => own.assessmentRole === 'transfer' && own.learningObjectiveId === item.learningObjectiveId));
    if (!echo || !transfer) throw new Error(`${pack.packId}: no cross-chapter echo or transfer to schedule`);
    const practice = pack.items.find((item) => item.assessmentRole === 'practice')!;
    const originalContextId = practiceContextOf(echo.item.itemFamilyId);
    if (!originalContextId) throw new Error(`${echo.item.id}: the echoed family has no practice context`);
    const step = (id: string, type: PracticePlanStepType, objectiveId: LearningObjectiveId, extra: Partial<PracticePlanStep>): PracticePlanStep => ({
        id,
        type,
        title: `${type} ${objectiveId}`,
        objectiveId,
        estimatedMinutes: MAX_STEP_MINUTES,
        questionCount: 2,
        supportLevel: 0,
        attemptKind: type === 'review' ? 'review' : type,
        assessmentRole: type === 'transfer' ? 'transfer' : type === 'review' ? 'delayed-probe' : 'practice',
        rationale: SYNTHETIC_STEP,
        evidence: [],
        ...extra
    });
    return {
        planId: `cross-chapter-${pack.packId}-${probeStage}`,
        title: 'Synthetic cross-chapter simulation',
        estimatedMinutes: 3 * MAX_STEP_MINUTES,
        generatedAt: 100,
        rationale: 'Synthetic public-safe plan',
        evidence: [],
        steps: [
            step('practice', 'practice', practice.learningObjectiveId, { skillTag: practice.skillTag, supportLevel: 1, questionCount: 3 }),
            step('probe', 'review', echo.item.learningObjectiveId, {
                probeStage,
                itemFamilyId: echo.item.itemFamilyId,
                equivalenceGroup: echo.item.equivalenceGroup,
                originalContextId
            }),
            step('transfer', 'transfer', transfer.item.learningObjectiveId, {})
        ]
    };
}

/** Every measurement gate that must read zero, named so a failure says which one leaked. */
const CROSS_PACK_ZERO_GATES = [
    'roleMismatches', 'unreviewedMeasurementServed', 'supportedMeasurementServed', 'probeStageMismatches',
    'originalContextServed', 'duplicateItemsWithinNode', 'duplicateContextsWithinNode', 'stepContractMismatches'
] as const;

type CrossPackReport = ReturnType<typeof simulateLearningRunsAcrossPacks>;

/** Every measurement gate reads zero, and routing is exactly the no-pack routing for the same plan and seeds. */
function expectCrossPackGatesClean(report: CrossPackReport, plan: PracticePlan): void {
    const { activePackId, crossPack, ...routing } = report;
    expect(activePackId === null || typeof activePackId === 'string').toBe(true);
    CROSS_PACK_ZERO_GATES.forEach((gate) => expect(crossPack[gate]).toBe(0));
    expect(routing).toEqual(simulateLearningRuns(plan, routing.seeds));
    expect(routing).toEqual(expect.objectContaining({ completedRuns: routing.seeds, deadEnds: 0 }));
}

/** True when some other chapter holds a reviewed item of the same objective, role, and stage the step could top a node up with. */
function libraryCanTopUp(pack: ReviewedUnitPack, step: PracticePlanStep): boolean {
    const role = step.assessmentRole;
    if (role !== 'delayed-probe' && role !== 'transfer') return false;
    return LIBRARY.some((owner) => owner.packId !== pack.packId && owner.items.some((item) =>
        item.assessmentRole === role
        && isReviewedItem(item)
        && item.learningObjectiveId === step.objectiveId
        && (role === 'transfer' || (item.probeStage === step.probeStage && item.contextId !== step.originalContextId))));
}

describe.each(STARTER_PACKS)('500-seed cross-pack Evidence Expedition simulation with %s active', (_label, pack) => {
    afterEach(() => {
        setActiveUnitPack(null);
    });

    test.each(MEASUREMENT_STAGES)('every measurement node the chapter cannot carry itself is resolved from another chapter: reviewed, zero-support, distinct-context, deterministic, no dead ends (probe stage: %s)', (probeStage) => {
        // A stale imported pack must never leak into the simulation: the cross-pack selector is driven by the explicit argument alone.
        setActiveUnitPack(pack === GOLDEN_UNIT_PACK ? LANTERN_MARKET_PACK : GOLDEN_UNIT_PACK);
        const expedition = crossChapterExpeditionPlanFor(pack, probeStage);
        expect(expedition.steps[1]).toEqual(expect.objectContaining({ assessmentRole: 'delayed-probe', probeStage, questionCount: 2 }));
        const report = simulateLearningRunsAcrossPacks(expedition, pack, 500);
        setActiveUnitPack(null);

        // Deterministic: the same seeds reproduce the same routing, the same servings, and the same served-item sequence hash.
        expect(simulateLearningRunsAcrossPacks(expedition, pack, 500)).toEqual(report);

        // Routing is the no-pack routing.
        const { activePackId, crossPack, ...routing } = report;
        expect(activePackId).toBe(pack.packId);
        expect(routing).toEqual(simulateLearningRuns(expedition, 500));
        expect(routing).toEqual(expect.objectContaining({ seeds: 500, completedRuns: 500, deadEnds: 0 }));
        expect(report.maxTransitions).toBeLessThanOrEqual(7);
        expect(report.maxEstimatedMinutes).toBeLessThanOrEqual(15);
        expect(report.errorsWithRepairRoute).toBe(report.eligibleErrors);

        // Both measurement node kinds were entered and every one of them was resolved by the cross-pack selector ...
        expect(crossPack.measurementNodesSelected).toBeGreaterThan(0);
        expect(crossPack.probeNodesSelected).toBeGreaterThan(0);
        expect(crossPack.transferNodesSelected).toBeGreaterThan(0);
        expect(crossPack.measurementNodesSelected).toBe(crossPack.probeNodesSelected + crossPack.transferNodesSelected);
        expect(crossPack.measurementNodesResolved).toBe(crossPack.measurementNodesSelected);
        expect(crossPack.probeNodesResolved).toBe(crossPack.probeNodesSelected);
        expect(crossPack.transferNodesResolved).toBe(crossPack.transferNodesSelected);
        expect(crossPack.measurementItemsByRole['delayed-probe']).toBeGreaterThan(0);
        expect(crossPack.measurementItemsByRole.transfer).toBeGreaterThan(0);
        expect(crossPack.measurementItemsServed).toBe(crossPack.measurementItemsByRole['delayed-probe'] + crossPack.measurementItemsByRole.transfer);
        // ... and every item really came from another chapter, because this chapter authors none of them.
        expect(crossPack.itemsFromActivePack).toBe(0);
        expect(crossPack.itemsFromOtherChapters).toBe(crossPack.measurementItemsServed);
        expect(crossPack.crossChapterNodes).toBe(crossPack.measurementNodesSelected);
        expect(crossPack.servedSequenceHash).not.toBe(2166136261);

        expectCrossPackGatesClean(report, expedition);
    });

    test.each(MEASUREMENT_STAGES)('the chapter\'s own reviewed echo is served first and the remaining count is filled from the library exactly when another chapter holds a matching reviewed item (probe stage: %s)', (probeStage) => {
        // Two items per measurement node: the chapter's own same-family item, plus a reviewed stand-in from another chapter
        // whenever the library has one of the same objective, role, and stage (Chapter 4's vocab echo has no rival anywhere).
        const expedition = expeditionPlanFor(pack, { probeStage });
        const wide: PracticePlan = { ...expedition, steps: expedition.steps.map((step) => step.assessmentRole === 'practice' ? step : { ...step, questionCount: 2 }) };
        const topUpExpected = wide.steps.some((step) => libraryCanTopUp(pack, step));
        const report = simulateLearningRunsAcrossPacks(wide, pack, 500);

        expect(simulateLearningRunsAcrossPacks(wide, pack, 500)).toEqual(report);
        expect(report.crossPack.measurementNodesResolved).toBe(report.crossPack.measurementNodesSelected);
        expect(report.crossPack.itemsFromActivePack).toBeGreaterThan(0);
        if (topUpExpected) {
            expect(report.crossPack.itemsFromOtherChapters).toBeGreaterThan(0);
            expect(report.crossPack.multiChapterNodes).toBeGreaterThan(0);
        } else {
            expect(report.crossPack.itemsFromOtherChapters).toBe(0);
            expect(report.crossPack.multiChapterNodes).toBe(0);
        }
        expect(report.crossPack.itemsFromActivePack + report.crossPack.itemsFromOtherChapters).toBe(report.crossPack.measurementItemsServed);
        expectCrossPackGatesClean(report, wide);
    });
});

/** A one-step expedition whose only step is the given measurement step, so every measurement node it generates asks for exactly that. */
function singleMeasurementPlan(step: PracticePlanStep): PracticePlan {
    return { ...plan, planId: `slot-${step.id}`, estimatedMinutes: MAX_STEP_MINUTES, steps: [step] };
}

describe('cross-pack measurement resolution with no pack active and under tampering', () => {
    afterEach(() => {
        setActiveUnitPack(null);
    });

    test.each(MEASUREMENT_STAGES)('with no pack active at all, the library carries every measurement node of an expedition (probe stage: %s)', (probeStage) => {
        setActiveUnitPack(LANTERN_MARKET_PACK);
        const expedition = crossChapterExpeditionPlanFor(GOLDEN_UNIT_PACK, probeStage);
        const report = simulateLearningRunsAcrossPacks(expedition, null, 500);
        setActiveUnitPack(null);

        expect(report.activePackId).toBeNull();
        expect(simulateLearningRunsAcrossPacks(expedition, null, 500)).toEqual(report);
        expect(report.crossPack.measurementNodesResolved).toBe(report.crossPack.measurementNodesSelected);
        expect(report.crossPack.probeNodesResolved).toBe(report.crossPack.probeNodesSelected);
        expect(report.crossPack.transferNodesResolved).toBe(report.crossPack.transferNodesSelected);
        expect(report.crossPack.itemsFromActivePack).toBe(0);
        expect(report.crossPack.itemsFromOtherChapters).toBe(report.crossPack.measurementItemsServed);
        expect(report.crossPack.itemsFromOtherChapters).toBeGreaterThan(0);
        expect(report.crossPack.crossChapterNodes).toBe(report.crossPack.measurementNodesSelected);
        expectCrossPackGatesClean(report, expedition);
    });

    test('all 21 offline measurement slots (7 objectives × day-1 / day-7 / transfer) resolve from the library alone on 500 seeds each: reviewed, zero-support, distinct-context, zero promotion', () => {
        const slots: Array<{ objectiveId: LearningObjectiveId; role: 'delayed-probe' | 'transfer'; stage?: 'day-1' | 'day-7' }> = LEARNING_OBJECTIVES.flatMap((objective) => [
            { objectiveId: objective.objectiveId, role: 'delayed-probe' as const, stage: 'day-1' as const },
            { objectiveId: objective.objectiveId, role: 'delayed-probe' as const, stage: 'day-7' as const },
            { objectiveId: objective.objectiveId, role: 'transfer' as const }
        ]);
        expect(slots).toHaveLength(21);
        const step = (slot: (typeof slots)[number]): PracticePlanStep => ({
            id: `${slot.role}-${slot.stage ?? 'x'}-${slot.objectiveId}`,
            type: slot.role === 'transfer' ? 'transfer' : 'review',
            title: `${slot.role} ${slot.objectiveId}`,
            objectiveId: slot.objectiveId,
            estimatedMinutes: MAX_STEP_MINUTES,
            questionCount: 3,
            supportLevel: 0,
            attemptKind: slot.role === 'transfer' ? 'transfer' : 'review',
            assessmentRole: slot.role,
            probeStage: slot.role === 'transfer' ? undefined : slot.stage,
            rationale: SYNTHETIC_STEP,
            evidence: []
        });

        // Determinism of the loop and the selector is pinned once for the whole matrix below; this sweep pins coverage.
        slots.forEach((slot) => {
            const carriers = libraryMeasurementItems(slot.role, slot.stage);
            expect(carriers.length).toBeGreaterThanOrEqual(1);
            const expedition = singleMeasurementPlan(step(slot));
            const report = simulateLearningRunsAcrossPacks(expedition, null, 500);

            expect(report.crossPack.measurementNodesSelected).toBeGreaterThan(0);
            expect(report.crossPack.servedSequenceHash).not.toBe(2166136261);
            expect(report.crossPack.measurementNodesResolved).toBe(report.crossPack.measurementNodesSelected);
            expect(report.crossPack.measurementItemsServed).toBeGreaterThan(0);
            expect(report.crossPack.measurementItemsByRole[slot.role]).toBe(report.crossPack.measurementItemsServed);
            expect(report.crossPack.measurementItemsByRole[slot.role === 'transfer' ? 'delayed-probe' : 'transfer']).toBe(0);
            expect(report.crossPack.itemsFromActivePack).toBe(0);
            // Never more items than the library holds reviewed for the slot, and never fewer than one per resolved node.
            expect(report.crossPack.measurementItemsServed).toBeLessThanOrEqual(report.crossPack.measurementNodesSelected * Math.min(3, carriers.length));
            expectCrossPackGatesClean(report, expedition);
        });
    });

    test.each(STARTER_PACKS)('defence in depth: an unreviewed or rejected active copy of %s is never served; other chapters carry what they can and the rest waits', (_label, pack) => {
        const tampered: ReviewedUnitPack = {
            ...pack,
            items: pack.items.map((item) => {
                if (item.assessmentRole === 'delayed-probe') return { ...item, reviewerStatus: 'unreviewed' as const };
                if (item.assessmentRole === 'transfer') return { ...item, reviewerStatus: 'rejected' as const };
                return item;
            })
        };
        // The library itself never holds such a pack: the validator rejects it outright.
        expect(parseUnitPackJson(serializeUnitPack(tampered)).valid).toBe(false);

        const wide: PracticePlan = { ...expeditionPlanFor(pack), steps: expeditionPlanFor(pack).steps.map((step) => step.assessmentRole === 'practice' ? step : { ...step, questionCount: 2 }) };
        const carriableElsewhere = (role: 'delayed-probe' | 'transfer'): boolean => wide.steps
            .filter((step) => step.assessmentRole === role)
            .every((step) => libraryCanTopUp(pack, step));
        const report = simulateLearningRunsAcrossPacks(wide, tampered, 500);

        expect(report.activePackId).toBe(pack.packId);
        expect(report.completedRuns).toBe(500);
        expect(report.deadEnds).toBe(0);
        // Nothing that failed review reached a measurement node ...
        expect(report.crossPack.unreviewedMeasurementServed).toBe(0);
        expect(report.crossPack.itemsFromActivePack).toBe(0);
        expect(report.crossPack.roleMismatches).toBe(0);
        // ... other chapters carried every node they hold reviewed content for, and a node nobody can carry waits instead of being promoted into.
        expect(report.crossPack.probeNodesResolved).toBe(carriableElsewhere('delayed-probe') ? report.crossPack.probeNodesSelected : 0);
        expect(report.crossPack.transferNodesResolved).toBe(carriableElsewhere('transfer') ? report.crossPack.transferNodesSelected : 0);
        expect(report.crossPack.itemsFromOtherChapters).toBe(report.crossPack.measurementItemsServed);
        expectCrossPackGatesClean(report, wide);
    });
});

describe('the 6-chapter × 500-seed cross-pack matrix', () => {
    afterEach(() => {
        setActiveUnitPack(null);
    });

    /** Every 500-seed cross-pack simulation this suite runs, in a fixed order: the fast-and-deterministic subject. */
    function runMatrix(): CrossPackReport[] {
        const reports: CrossPackReport[] = [];
        STARTER_PACKS.forEach(([, pack]) => {
            MEASUREMENT_STAGES.forEach((probeStage) => {
                reports.push(simulateLearningRunsAcrossPacks(crossChapterExpeditionPlanFor(pack, probeStage), pack, 500));
                const own = expeditionPlanFor(pack, { probeStage });
                reports.push(simulateLearningRunsAcrossPacks({ ...own, steps: own.steps.map((step) => step.assessmentRole === 'practice' ? step : { ...step, questionCount: 2 }) }, pack, 500));
            });
        });
        MEASUREMENT_STAGES.forEach((probeStage) => {
            reports.push(simulateLearningRunsAcrossPacks(crossChapterExpeditionPlanFor(GOLDEN_UNIT_PACK, probeStage), null, 500));
        });
        return reports;
    }

    test('stays fast and is 100% deterministic across all 6 chapters × 500 seeds', () => {
        const startedAt = Date.now();
        const first = runMatrix();
        const elapsedMs = Date.now() - startedAt;
        const second = runMatrix();

        // Deterministic: 26 simulations × 500 seeds = 13,000 runs reproduce every routing total, every gate, and the exact served-item sequence.
        expect(first).toHaveLength(26);
        expect(first.every((report) => report.seeds === 500 && report.completedRuns === 500 && report.deadEnds === 0)).toBe(true);
        expect(second).toEqual(first);
        expect(second.map((report) => report.crossPack.servedSequenceHash)).toEqual(first.map((report) => report.crossPack.servedSequenceHash));
        expect(new Set(first.map((report) => report.crossPack.servedSequenceHash)).size).toBeGreaterThan(1);
        // Fast: the whole matrix, determinism re-run included, fits the budget with a wide margin.
        expect(Date.now() - startedAt).toBeLessThanOrEqual(2 * CROSS_PACK_MATRIX_FAST_BUDGET_MS);
        expect(elapsedMs).toBeLessThanOrEqual(CROSS_PACK_MATRIX_FAST_BUDGET_MS);
    }, 120_000);
});
