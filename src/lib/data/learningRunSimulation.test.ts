import type { PracticePlan } from './dailyPracticePlan';
import { simulateLearningRuns } from './learningRunSimulation';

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
