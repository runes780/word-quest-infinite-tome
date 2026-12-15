import type { PracticePlan, PracticePlanStep } from './dailyPracticePlan';
import {
    chooseLearningRunStrategy,
    completeLearningRunEncounter,
    createLearningRun,
    learningRunProgress,
    selectLearningRunNode,
    selectableLearningRunNodes,
    type LearningRunEncounterType,
    type LearningRunNode,
    type LearningRunState
} from './learningRunEngine';
import { selectCrossPackItemsForStep, selectUnitPackItemsForStep } from './learningRunAdapter';
import type { ReviewedUnitPack, UnitPackMonster } from './unitPack';

export interface LearningRunSimulationReport {
    seeds: number;
    completedRuns: number;
    deadEnds: number;
    maxTransitions: number;
    minEstimatedMinutes: number;
    maxEstimatedMinutes: number;
    eligibleErrors: number;
    errorsWithRepairRoute: number;
    generatedNodeCounts: Record<LearningRunEncounterType, number>;
    selectedEncounterCounts: Record<LearningRunEncounterType, number>;
    selectedSlotCounts: [number, number];
}

/** Roles a pack item can be served under on an expedition node. */
export type PackNodeRole = 'practice' | 'delayed-probe' | 'transfer';
/** The two measurement roles a cross-pack node may be filled under (never `practice`). */
export type CrossPackMeasurementRole = 'delayed-probe' | 'transfer';

/**
 * Measurement and transfer gates observed while a reviewed unit pack is active (Pedagogy V2 / P17).
 * Every `*Served` / `*Mismatches` counter that reads "always 0" is a gate: a non-zero value means a
 * pack item reached a node it was never reviewed for.
 */
export interface LearningRunPackGateReport {
    /** Encounter nodes the learner entered that served at least one reviewed pack item. */
    nodesServingPackItems: number;
    packItemsServed: number;
    packItemsByRole: Record<PackNodeRole, number>;
    /** Pack items served on a node whose step role differs from the item's authored role (a practice item promoted into a measurement node, or the reverse). Always 0. */
    roleMismatches: number;
    /** Measurement items served without a reviewed status. Always 0. */
    unreviewedMeasurementServed: number;
    /** Transfer items served from the same context they were practised in. Always 0. */
    sameContextTransferServed: number;
    /** Delayed probes served for another probe stage, or for the very context they were practised in. Always 0. */
    probeMismatches: number;
    /**
     * Nodes whose step contradicts their encounter type: a transfer node whose step is not a transfer
     * (type or role), a transfer label on any other node, or a probe label off a review node. The
     * launch fills a node by `step.type`, so a drifted label would serve the wrong kind of item. Always 0.
     */
    stepContractMismatches: number;
    /** Transfer nodes the learner entered. */
    transferNodesSelected: number;
    /** Transfer nodes among those that served a reviewed pack transfer item. */
    transferNodesServingPackItems: number;
}

export interface LearningRunPackSimulationReport extends LearningRunSimulationReport {
    packId: string;
    gates: LearningRunPackGateReport;
}

/**
 * Cross-pack measurement gates observed while a learning run resolves its `delayed-probe` and `transfer` nodes
 * through the V3 cross-pack selector (Pedagogy V3 / Q01, pinned by Q11). Every `*Served` / `*Mismatches`
 * counter that reads "always 0" is a gate: a non-zero value means a node served an item it was never
 * reviewed, staged, or contextualised for.
 */
export interface LearningRunCrossPackGateReport {
    /** Measurement nodes (`delayed-probe` or `transfer` steps) the learner entered. */
    measurementNodesSelected: number;
    probeNodesSelected: number;
    transferNodesSelected: number;
    /** Measurement nodes for which the cross-pack selector returned at least one reviewed item. */
    measurementNodesResolved: number;
    probeNodesResolved: number;
    transferNodesResolved: number;
    /** Measurement items the cross-pack selector served, summed over every node. */
    measurementItemsServed: number;
    measurementItemsByRole: Record<CrossPackMeasurementRole, number>;
    /** Served measurement items that came from the active pack. */
    itemsFromActivePack: number;
    /** Served measurement items from a built-in chapter other than the active one (every item when no pack is active). */
    itemsFromOtherChapters: number;
    /** Measurement nodes where at least one served item came from a chapter other than the active one. */
    crossChapterNodes: number;
    /** Measurement nodes whose served items came from more than one chapter at once. */
    multiChapterNodes: number;
    /** Served measurement items whose authored role differs from the node's measurement role. Always 0. */
    roleMismatches: number;
    /** Measurement items served without a reviewed status. Always 0. */
    unreviewedMeasurementServed: number;
    /** Measurement items served above support level 0. Always 0. */
    supportedMeasurementServed: number;
    /** Delayed probes served for another stage than the node asked for. Always 0. */
    probeStageMismatches: number;
    /** Delayed probes served in the very context the family was practised in. Always 0. */
    originalContextServed: number;
    /** Nodes that served the same monster twice. Always 0. */
    duplicateItemsWithinNode: number;
    /** Nodes that served two items sharing one context. Always 0. */
    duplicateContextsWithinNode: number;
    /** Nodes whose step contradicts their encounter type (see `LearningRunPackGateReport.stepContractMismatches`). Always 0. */
    stepContractMismatches: number;
    /**
     * FNV-1a over every served measurement item id in encounter order, seed by seed. Two simulations of the
     * same plan, pack, and seeds must produce the same hash, so determinism is judged on the exact sequence of
     * served items, not only on the totals above.
     */
    servedSequenceHash: number;
}

export interface LearningRunCrossPackSimulationReport extends LearningRunSimulationReport {
    /** `null` when the simulation ran with no active pack (the pure starter-library path). */
    activePackId: string | null;
    crossPack: LearningRunCrossPackGateReport;
}

function emptyEncounterCounts(): Record<LearningRunEncounterType, number> {
    return {
        practice: 0,
        review: 0,
        repair: 0,
        challenge: 0,
        transfer: 0,
        checkpoint: 0
    };
}

const REVIEWED_STATUSES: ReadonlySet<string> = new Set(['system-reviewed', 'educator-approved', 'educator-edited']);

/** Same role the adapter selects pack items for: the node's declared assessment role, else its type. */
function packRoleForStep(step: PracticePlanStep): PackNodeRole | 'review' {
    if (step.assessmentRole === 'delayed-probe' || step.assessmentRole === 'transfer' || step.assessmentRole === 'practice') return step.assessmentRole;
    if (step.type === 'transfer') return 'transfer';
    if (step.type === 'review') return 'review';
    return 'practice';
}

/** The measurement role a node asks for, or `undefined` for practice and plain review nodes. */
function measurementRoleForStep(step: PracticePlanStep): CrossPackMeasurementRole | undefined {
    const role = packRoleForStep(step);
    return role === 'delayed-probe' || role === 'transfer' ? role : undefined;
}

/**
 * How many ways a node's step contradicts its encounter type: a transfer node whose step is not a transfer
 * (type or role), a transfer label on any other node, a probe label off a review node, or a review node whose
 * step is not a review. The launch fills a node by `step.type`, so a drifted label would serve the wrong kind
 * of item.
 */
function stepContractMismatchesFor(node: LearningRunNode, step: PracticePlanStep): number {
    let mismatches = 0;
    if (node.encounterType === 'transfer') {
        if (step.type !== 'transfer' || step.assessmentRole !== 'transfer') mismatches += 1;
    } else {
        if (step.type === 'transfer' || step.assessmentRole === 'transfer') mismatches += 1;
        if (node.encounterType !== 'review' && step.assessmentRole === 'delayed-probe') mismatches += 1;
    }
    if (node.encounterType === 'review' && step.type !== 'review') mismatches += 1;
    return mismatches;
}

const FNV_OFFSET_BASIS = 2166136261;

/** FNV-1a over `text`, continuing from `hash`. */
function fnv1a(hash: number, text: string): number {
    let value = hash;
    for (let index = 0; index < text.length; index += 1) {
        value ^= text.charCodeAt(index);
        value = Math.imul(value, 16777619);
    }
    return value >>> 0;
}

/**
 * Runs the seeded routing loop, calling `onEncounter` for every node the simulated learner enters
 * (before its result is recorded). The observer cannot change the run.
 */
function simulateLearningRunsInternal(
    plan: PracticePlan,
    seeds: number,
    onEncounter?: (run: LearningRunState, node: LearningRunNode) => void
): LearningRunSimulationReport {
    const generatedNodeCounts = emptyEncounterCounts();
    const selectedEncounterCounts = emptyEncounterCounts();
    const selectedSlotCounts: [number, number] = [0, 0];
    let completedRuns = 0;
    let deadEnds = 0;
    let maxTransitions = 0;
    let minEstimatedMinutes = Number.POSITIVE_INFINITY;
    let maxEstimatedMinutes = 0;
    let eligibleErrors = 0;
    let errorsWithRepairRoute = 0;

    for (let seed = 0; seed < seeds; seed += 1) {
        let run = createLearningRun(plan, { seed, now: 1_000 });
        run.stages.flatMap((stage) => stage.nodes).forEach((node) => {
            generatedNodeCounts[node.encounterType] += 1;
        });
        let transitions = 0;

        while (run.phase !== 'complete' && transitions < 12) {
            if (run.phase === 'route') {
                const choices = selectableLearningRunNodes(run);
                if (choices.length !== 2) {
                    deadEnds += 1;
                    break;
                }
                const slot = (seed + run.currentStage) % 2;
                const selected = choices[slot];
                selectedSlotCounts[slot] += 1;
                selectedEncounterCounts[selected.encounterType] += 1;
                run = selectLearningRunNode(run, selected.id, 1_100 + transitions);
            } else if (run.phase === 'strategy') {
                const strategyId = run.strategyOfferIds[(seed + run.currentStage) % run.strategyOfferIds.length];
                if (!strategyId) {
                    deadEnds += 1;
                    break;
                }
                run = chooseLearningRunStrategy(run, strategyId, 1_100 + transitions);
            } else if (run.phase === 'encounter') {
                if (onEncounter) {
                    const node = run.stages[run.currentStage]?.nodes.find((candidate) => candidate.id === run.selectedNodeId);
                    if (node) onEncounter(run, node);
                }
                const stageBefore = run.currentStage;
                const willMiss = (seed + run.completedNodeIds.length) % 4 === 0;
                run = completeLearningRunEncounter(run, {
                    correct: willMiss ? 0 : 1,
                    total: 1,
                    hintUses: 0,
                    supportedAttempts: willMiss ? 1 : 0,
                    independentAttempts: willMiss ? 0 : 1,
                    delayedAttempts: 0,
                    transferAttempts: 0,
                    repairAttempts: 0,
                    highConfidenceErrors: willMiss && seed % 2 === 0 ? 1 : 0
                }, 1_100 + transitions);
                if (willMiss && stageBefore < run.stages.length - 1) {
                    eligibleErrors += 1;
                    if (run.stages[stageBefore + 1].nodes.some((node) => node.encounterType === 'repair')) {
                        errorsWithRepairRoute += 1;
                    }
                }
            } else {
                deadEnds += 1;
                break;
            }
            transitions += 1;
        }

        maxTransitions = Math.max(maxTransitions, transitions);
        if (run.phase === 'complete') {
            completedRuns += 1;
            const minutes = learningRunProgress(run).estimatedMinutes;
            minEstimatedMinutes = Math.min(minEstimatedMinutes, minutes);
            maxEstimatedMinutes = Math.max(maxEstimatedMinutes, minutes);
        } else if (transitions >= 12) {
            deadEnds += 1;
        }
    }

    return {
        seeds,
        completedRuns,
        deadEnds,
        maxTransitions,
        minEstimatedMinutes: Number.isFinite(minEstimatedMinutes) ? minEstimatedMinutes : 0,
        maxEstimatedMinutes,
        eligibleErrors,
        errorsWithRepairRoute,
        generatedNodeCounts,
        selectedEncounterCounts,
        selectedSlotCounts
    };
}

function assertSeedCount(seeds: number): void {
    if (!Number.isInteger(seeds) || seeds < 1 || seeds > 10_000) {
        throw new Error('Simulation seed count must be an integer between 1 and 10,000.');
    }
}

export function simulateLearningRuns(
    plan: PracticePlan,
    seeds = 500
): LearningRunSimulationReport {
    assertSeedCount(seeds);
    return simulateLearningRunsInternal(plan, seeds);
}

/**
 * Same seeded routing loop with a reviewed unit pack active: every node the simulated learner enters
 * draws its pack items through the adapter's real selector, and the measurement and transfer gates are
 * tallied. The routing report is identical to `simulateLearningRuns` for the same plan and seeds (a pack
 * never changes routing), so any difference is a gate reading, not a routing change.
 */
export function simulateLearningRunsWithPack(
    plan: PracticePlan,
    pack: ReviewedUnitPack,
    seeds = 500
): LearningRunPackSimulationReport {
    assertSeedCount(seeds);
    const gates: LearningRunPackGateReport = {
        nodesServingPackItems: 0,
        packItemsServed: 0,
        packItemsByRole: { practice: 0, 'delayed-probe': 0, transfer: 0 },
        roleMismatches: 0,
        unreviewedMeasurementServed: 0,
        sameContextTransferServed: 0,
        probeMismatches: 0,
        stepContractMismatches: 0,
        transferNodesSelected: 0,
        transferNodesServingPackItems: 0
    };

    const report = simulateLearningRunsInternal(plan, seeds, (_run, node) => {
        const step = node.step;
        // The node and its step must agree on what kind of encounter this is, whoever ends up filling it.
        if (node.encounterType === 'transfer') gates.transferNodesSelected += 1;
        gates.stepContractMismatches += stepContractMismatchesFor(node, step);
        const items: UnitPackMonster[] = selectUnitPackItemsForStep(pack, step);
        if (items.length === 0) return;
        gates.nodesServingPackItems += 1;
        if (node.encounterType === 'transfer') gates.transferNodesServingPackItems += 1;

        const expectedRole = packRoleForStep(step);
        items.forEach((item) => {
            gates.packItemsServed += 1;
            if (item.assessmentRole === 'practice' || item.assessmentRole === 'delayed-probe' || item.assessmentRole === 'transfer') {
                gates.packItemsByRole[item.assessmentRole] += 1;
            }
            if (item.assessmentRole !== expectedRole) gates.roleMismatches += 1;
            // Practice items follow the node's support decision; measurement items stay reviewed, fresh-context, and unscaffolded.
            if (item.assessmentRole === 'practice') return;
            if (!REVIEWED_STATUSES.has(item.reviewerStatus ?? '')) gates.unreviewedMeasurementServed += 1;
            if (item.assessmentRole === 'transfer' && item.transferDistance === 'same-context') gates.sameContextTransferServed += 1;
            if (item.assessmentRole === 'delayed-probe' && (item.probeStage !== step.probeStage || Boolean(step.originalContextId && item.contextId === step.originalContextId))) {
                gates.probeMismatches += 1;
            }
        });
    });

    return { ...report, packId: pack.packId, gates };
}

function emptyCrossPackGates(): LearningRunCrossPackGateReport {
    return {
        measurementNodesSelected: 0,
        probeNodesSelected: 0,
        transferNodesSelected: 0,
        measurementNodesResolved: 0,
        probeNodesResolved: 0,
        transferNodesResolved: 0,
        measurementItemsServed: 0,
        measurementItemsByRole: { 'delayed-probe': 0, transfer: 0 },
        itemsFromActivePack: 0,
        itemsFromOtherChapters: 0,
        crossChapterNodes: 0,
        multiChapterNodes: 0,
        roleMismatches: 0,
        unreviewedMeasurementServed: 0,
        supportedMeasurementServed: 0,
        probeStageMismatches: 0,
        originalContextServed: 0,
        duplicateItemsWithinNode: 0,
        duplicateContextsWithinNode: 0,
        stepContractMismatches: 0,
        servedSequenceHash: FNV_OFFSET_BASIS
    };
}

/**
 * Same seeded routing loop with every measurement node resolved the way the V3 launch resolves it: through
 * `selectCrossPackItemsForStep`, the active pack first and then the built-in starter library as one pool
 * (`activePack: null` runs the pure library path a learner has with no imported pack at all). Practice nodes
 * are not tallied: they draw from the active pack only, exactly as `simulateLearningRunsWithPack` checks.
 *
 * The routing report is identical to `simulateLearningRuns` for the same plan and seeds, so a pack, or the
 * absence of one, never changes where a run goes: any difference is a gate reading, not a routing change.
 */
export function simulateLearningRunsAcrossPacks(
    plan: PracticePlan,
    activePack: ReviewedUnitPack | null,
    seeds = 500
): LearningRunCrossPackSimulationReport {
    assertSeedCount(seeds);
    const gates = emptyCrossPackGates();
    let sequenceHash = FNV_OFFSET_BASIS;

    const report = simulateLearningRunsInternal(plan, seeds, (run, node) => {
        const step = node.step;
        gates.stepContractMismatches += stepContractMismatchesFor(node, step);
        const role = measurementRoleForStep(step);
        if (!role) return;

        gates.measurementNodesSelected += 1;
        if (role === 'delayed-probe') gates.probeNodesSelected += 1;
        else gates.transferNodesSelected += 1;

        const items = selectCrossPackItemsForStep(step, { activePack });
        sequenceHash = fnv1a(sequenceHash, `${run.seed}:${step.id}:${items.map((item) => item.id).join(',')};`);
        if (items.length === 0) return;

        gates.measurementNodesResolved += 1;
        if (role === 'delayed-probe') gates.probeNodesResolved += 1;
        else gates.transferNodesResolved += 1;
        gates.measurementItemsServed += items.length;

        const chapterIds = new Set<string>();
        items.forEach((item) => {
            if (item.assessmentRole === 'delayed-probe' || item.assessmentRole === 'transfer') {
                gates.measurementItemsByRole[item.assessmentRole] += 1;
            }
            if (item.assessmentRole !== role) gates.roleMismatches += 1;
            if (!REVIEWED_STATUSES.has(item.reviewerStatus ?? '')) gates.unreviewedMeasurementServed += 1;
            if (item.supportLevel !== 0) gates.supportedMeasurementServed += 1;
            if (role === 'delayed-probe' && item.probeStage !== step.probeStage) gates.probeStageMismatches += 1;
            if (step.originalContextId && item.contextId === step.originalContextId) gates.originalContextServed += 1;
            chapterIds.add(item.contentPackId);
            if (activePack && item.contentPackId === activePack.packId) gates.itemsFromActivePack += 1;
            else gates.itemsFromOtherChapters += 1;
        });
        if (new Set(items.map((item) => item.id)).size !== items.length) gates.duplicateItemsWithinNode += 1;
        if (new Set(items.map((item) => item.contextId)).size !== items.length) gates.duplicateContextsWithinNode += 1;
        if (Array.from(chapterIds).some((packId) => !activePack || packId !== activePack.packId)) gates.crossChapterNodes += 1;
        if (chapterIds.size > 1) gates.multiChapterNodes += 1;
    });

    return {
        ...report,
        activePackId: activePack ? activePack.packId : null,
        crossPack: { ...gates, servedSequenceHash: sequenceHash >>> 0 }
    };
}
