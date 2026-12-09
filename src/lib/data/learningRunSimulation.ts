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
import { selectUnitPackItemsForStep } from './learningRunAdapter';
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
        if (node.encounterType === 'transfer') {
            gates.transferNodesSelected += 1;
            if (step.type !== 'transfer' || step.assessmentRole !== 'transfer') gates.stepContractMismatches += 1;
        } else {
            if (step.type === 'transfer' || step.assessmentRole === 'transfer') gates.stepContractMismatches += 1;
            if (node.encounterType !== 'review' && step.assessmentRole === 'delayed-probe') gates.stepContractMismatches += 1;
        }
        if (node.encounterType === 'review' && step.type !== 'review') gates.stepContractMismatches += 1;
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
