import type { PracticePlan } from './dailyPracticePlan';
import {
    LEARNING_RUN_STAGE_COUNT,
    chooseLearningRunStrategy,
    completeLearningRunEncounter,
    createLearningRun,
    isLearningRunState,
    learningRunProgress,
    selectLearningRunNode,
    selectableLearningRunNodes
} from './learningRunEngine';

const practicePlan: PracticePlan = {
    planId: 'synthetic_daily_plan',
    title: 'Synthetic local plan',
    estimatedMinutes: 11,
    generatedAt: 100,
    rationale: 'synthetic evidence only',
    evidence: [],
    steps: [
        {
            id: 'practice_vocab',
            type: 'practice',
            title: 'Practice context meaning',
            objectiveId: 'vocab_context_meaning',
            skillTag: 'vocab_context:calm',
            estimatedMinutes: 3,
            questionCount: 1,
            supportLevel: 2,
            attemptKind: 'practice',
            rationale: 'synthetic practice',
            evidence: []
        },
        {
            id: 'review_present',
            type: 'review',
            title: 'Review present simple',
            objectiveId: 'present_simple',
            skillTag: 'present_simple:daily_routine',
            estimatedMinutes: 3,
            questionCount: 1,
            supportLevel: 1,
            attemptKind: 'review',
            rationale: 'synthetic due review',
            evidence: []
        },
        {
            id: 'transfer_vocab',
            type: 'transfer',
            title: 'Transfer context meaning',
            objectiveId: 'vocab_context_meaning',
            skillTag: 'vocab_context:calm',
            estimatedMinutes: 3,
            questionCount: 1,
            supportLevel: 0,
            attemptKind: 'transfer',
            assessmentRole: 'transfer',
            rationale: 'synthetic reviewed transfer',
            evidence: []
        }
    ]
};

const result = (overrides: Partial<Parameters<typeof completeLearningRunEncounter>[1]> = {}) => ({
    correct: 1,
    total: 1,
    hintUses: 0,
    supportedAttempts: 0,
    independentAttempts: 1,
    delayedAttempts: 0,
    transferAttempts: 0,
    repairAttempts: 0,
    highConfidenceErrors: 0,
    ...overrides
});

function completeSelected(run: ReturnType<typeof createLearningRun>, now: number, overrides = {}) {
    const selected = selectLearningRunNode(run, selectableLearningRunNodes(run)[0].id, now);
    return completeLearningRunEncounter(selected, result(overrides), now + 1);
}

describe('learning run engine', () => {
    test('generates the same route for the same seed and useful variation for another seed', () => {
        const first = createLearningRun(practicePlan, { seed: '2026-07-27', now: 1000 });
        const second = createLearningRun(practicePlan, { seed: '2026-07-27', now: 1000 });
        const other = createLearningRun(practicePlan, { seed: '2026-07-28', now: 1000 });

        expect(first).toEqual(second);
        expect(first.stages.map((stage) => stage.nodes.map((node) => node.encounterType)))
            .not.toEqual(other.stages.map((stage) => stage.nodes.map((node) => node.encounterType)));
        expect(new Set(first.stages.flatMap((stage) => stage.nodes.map((node) => node.id))).size).toBe(6);
        expect(selectableLearningRunNodes(first)).toHaveLength(2);
    });

    test('requires a real route selection and rejects invalid transitions', () => {
        const run = createLearningRun(practicePlan, { seed: 42, now: 1000 });
        expect(selectLearningRunNode(run, 'missing', 1001)).toBe(run);
        expect(completeLearningRunEncounter(run, result(), 1002)).toBe(run);

        const selected = selectLearningRunNode(run, selectableLearningRunNodes(run)[0].id, 1001);
        expect(selected.phase).toBe('encounter');
        expect(selectableLearningRunNodes(selected)).toEqual([]);
        expect(selected.stages[0].nodes.filter((node) => node.state === 'selected')).toHaveLength(1);
        expect(selected.stages[0].nodes.filter((node) => node.state === 'skipped')).toHaveLength(1);
    });

    test('turns an error into a visible repair route without changing evidence labels', () => {
        const run = createLearningRun(practicePlan, { seed: 7, now: 1000 });
        const afterFirst = completeSelected(run, 1100, {
            correct: 0,
            supportedAttempts: 1,
            independentAttempts: 0,
            highConfidenceErrors: 1
        });

        expect(afterFirst.phase).toBe('strategy');
        expect(afterFirst.stages[1].nodes.some((node) =>
            node.encounterType === 'repair' &&
            node.step.supportLevel === 3 &&
            node.evidenceBoundary.includes('never independent mastery')
        )).toBe(true);
    });

    test('makes the selected route strategy change later node definitions', () => {
        const base = completeSelected(
            createLearningRun(practicePlan, { seed: 19, now: 1000 }),
            1100
        );
        const reflection = chooseLearningRunStrategy(
            { ...base, strategyOfferIds: ['reflection-kit', 'recall-compass'] },
            'reflection-kit',
            1200
        );
        const recall = chooseLearningRunStrategy(
            { ...base, strategyOfferIds: ['reflection-kit', 'recall-compass'] },
            'recall-compass',
            1200
        );

        expect(reflection.phase).toBe('route');
        expect(recall.phase).toBe('route');
        expect(reflection.stages[1].nodes.map((node) => node.encounterType))
            .not.toEqual(recall.stages[1].nodes.map((node) => node.encounterType));
        expect(reflection.stages[1].nodes.some((node) => node.encounterType === 'repair')).toBe(true);
        expect(recall.stages[1].nodes.some((node) => node.encounterType === 'challenge')).toBe(true);
    });

    test('never lets a strategy erase the repair route opened by an error', () => {
        const afterError = completeSelected(
            createLearningRun(practicePlan, { seed: 31, now: 1000 }),
            1100,
            {
                correct: 0,
                supportedAttempts: 1,
                independentAttempts: 0
            }
        );
        const afterSpacingChoice = chooseLearningRunStrategy(
            { ...afterError, strategyOfferIds: ['spacing-map', 'recall-compass'] },
            'spacing-map',
            1200
        );

        expect(afterSpacingChoice.stages[1].nodes.some((node) =>
            node.encounterType === 'repair' &&
            node.evidenceBoundary.includes('never independent mastery')
        )).toBe(true);
    });

    test('moves a due review to the final checkpoint when spacing map is chosen', () => {
        const afterFirst = completeSelected(
            createLearningRun(practicePlan, { seed: 12, now: 1000 }),
            1100
        );
        expect(afterFirst.stages[1].nodes.some((node) => node.encounterType === 'review')).toBe(true);

        const spaced = chooseLearningRunStrategy(
            { ...afterFirst, strategyOfferIds: ['spacing-map', 'recall-compass'] },
            'spacing-map',
            1200
        );

        expect(spaced.stages[1].nodes.some((node) => node.encounterType === 'review')).toBe(false);
        expect(spaced.stages[2].nodes.some((node) => node.encounterType === 'review')).toBe(true);
    });

    test('rejects malformed aggregate counts without changing state', () => {
        const selected = selectLearningRunNode(
            createLearningRun(practicePlan, { seed: 41, now: 1000 }),
            createLearningRun(practicePlan, { seed: 41, now: 1000 }).stages[0].nodes[0].id,
            1050
        );
        const invalid = completeLearningRunEncounter(selected, {
            correct: 1,
            total: 1,
            hintUses: -1,
            supportedAttempts: 0,
            independentAttempts: 1,
            delayedAttempts: 0,
            transferAttempts: 0,
            repairAttempts: 0,
            highConfidenceErrors: 0
        }, 1100);

        expect(invalid).toBe(selected);
    });

    test('never creates a transfer node when the input plan has no eligible transfer step', () => {
        const withoutTransfer: PracticePlan = {
            ...practicePlan,
            steps: practicePlan.steps.filter((step) => step.type !== 'transfer')
        };
        for (let seed = 0; seed < 100; seed += 1) {
            const run = createLearningRun(withoutTransfer, { seed, now: 1000 });
            expect(run.stages.flatMap((stage) => stage.nodes)
                .some((node) => node.encounterType === 'transfer')).toBe(false);
        }
    });

    test('completes exactly three encounters and keeps evidence classes separate in the summary', () => {
        let run = createLearningRun(practicePlan, { seed: 23, now: 1000 });
        run = completeSelected(run, 1100, { supportedAttempts: 1, independentAttempts: 0 });
        run = chooseLearningRunStrategy(run, run.strategyOfferIds[0], 1200);
        run = completeSelected(run, 1300, { delayedAttempts: 1 });
        run = completeSelected(run, 1400, { transferAttempts: 1 });

        expect(run.phase).toBe('complete');
        expect(run.completedNodeIds).toHaveLength(LEARNING_RUN_STAGE_COUNT);
        expect(run.summary).toEqual(expect.objectContaining({
            encountersCompleted: 3,
            total: 3,
            supportedAttempts: 1,
            independentAttempts: 2,
            delayedAttempts: 1,
            transferAttempts: 1,
            nextStep: 'return-later'
        }));
        expect(run.summary?.boundary).toContain('Mastery still requires');
        expect(learningRunProgress(run)).toEqual(expect.objectContaining({
            completed: 3,
            total: 3
        }));
        expect(isLearningRunState(JSON.parse(JSON.stringify(run)))).toBe(true);
    });

    test('survives a 250-seed deterministic simulation without dead ends or unbounded runs', () => {
        for (let seed = 0; seed < 250; seed += 1) {
            let run = createLearningRun(practicePlan, { seed, now: 1000 });
            let transitionCount = 0;
            while (run.phase !== 'complete' && transitionCount < 10) {
                if (run.phase === 'strategy') {
                    expect(run.strategyOfferIds).toHaveLength(2);
                    run = chooseLearningRunStrategy(run, run.strategyOfferIds[0], 1100 + transitionCount);
                } else if (run.phase === 'route') {
                    const choices = selectableLearningRunNodes(run);
                    expect(choices).toHaveLength(2);
                    run = selectLearningRunNode(run, choices[seed % 2].id, 1100 + transitionCount);
                } else if (run.phase === 'encounter') {
                    run = completeLearningRunEncounter(run, result({
                        correct: seed % 3 === 0 ? 0 : 1,
                        supportedAttempts: seed % 3 === 0 ? 1 : 0,
                        independentAttempts: seed % 3 === 0 ? 0 : 1
                    }), 1100 + transitionCount);
                }
                transitionCount += 1;
                expect(isLearningRunState(JSON.parse(JSON.stringify(run)))).toBe(true);
            }

            expect(run.phase).toBe('complete');
            expect(run.completedNodeIds).toHaveLength(3);
            expect(transitionCount).toBeLessThanOrEqual(7);
            expect(learningRunProgress(run).estimatedMinutes).toBeLessThanOrEqual(15);
        }
    });
});
