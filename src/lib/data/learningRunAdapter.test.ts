import { loadLearningRunNodeLaunch } from './learningRunAdapter';
import {
    createLearningRun,
    selectLearningRunNode,
    selectableLearningRunNodes
} from './learningRunEngine';
import type { PracticePlan } from './dailyPracticePlan';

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
