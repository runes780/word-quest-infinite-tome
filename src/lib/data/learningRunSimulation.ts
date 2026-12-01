import type { PracticePlan } from './dailyPracticePlan';
import {
    chooseLearningRunStrategy,
    completeLearningRunEncounter,
    createLearningRun,
    learningRunProgress,
    selectLearningRunNode,
    selectableLearningRunNodes,
    type LearningRunEncounterType
} from './learningRunEngine';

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

export function simulateLearningRuns(
    plan: PracticePlan,
    seeds = 500
): LearningRunSimulationReport {
    if (!Number.isInteger(seeds) || seeds < 1 || seeds > 10_000) {
        throw new Error('Simulation seed count must be an integer between 1 and 10,000.');
    }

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
