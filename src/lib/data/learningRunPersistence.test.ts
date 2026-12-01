import type { PracticePlan } from './dailyPracticePlan';
import { createLearningRun } from './learningRunEngine';
import {
    LEARNING_RUN_SNAPSHOT_FORMAT,
    LEARNING_RUN_SNAPSHOT_TTL_MS,
    LEARNING_RUN_STORAGE_KEY,
    clearLearningRunSnapshot,
    loadLearningRunSnapshot,
    saveLearningRunSnapshot
} from './learningRunPersistence';

const plan: PracticePlan = {
    planId: 'safe_local_plan',
    title: 'Safe local plan',
    estimatedMinutes: 3,
    generatedAt: 1,
    rationale: 'Synthetic evidence',
    evidence: [],
    steps: [{
        id: 'practice_vocab',
        type: 'practice',
        title: 'Practice vocabulary',
        objectiveId: 'vocab_context_meaning',
        estimatedMinutes: 3,
        questionCount: 1,
        supportLevel: 2,
        attemptKind: 'practice',
        rationale: 'Synthetic objective',
        evidence: []
    }]
};

describe('learning run local persistence', () => {
    beforeEach(() => localStorage.clear());

    test('round-trips a versioned identity-free run snapshot', () => {
        const run = createLearningRun(plan, { seed: 11, now: 1000 });
        saveLearningRunSnapshot(run, 2000);

        expect(loadLearningRunSnapshot(2500)).toEqual({
            ...run,
            updatedAt: 2000
        });
        const raw = localStorage.getItem(LEARNING_RUN_STORAGE_KEY) || '';
        expect(raw).toContain(LEARNING_RUN_SNAPSHOT_FORMAT);
        expect(raw).not.toMatch(/student|guardian|school|email|apiKey|questionText/i);
    });

    test('minimizes free-form plan labels before persistence', () => {
        const privateLookingPlan: PracticePlan = {
            ...plan,
            planId: 'Alice Example private plan',
            title: 'Alice Example classroom title',
            rationale: 'Teacher note for Alice Example',
            evidence: [{ label: 'Learner', value: 'Alice Example', source: 'task' }],
            steps: [{
                ...plan.steps[0],
                title: 'Alice Example custom task',
                skillTag: 'Alice Example private skill',
                itemFamilyId: 'Alice Example family',
                rationale: 'Alice Example needs help',
                evidence: [{ label: 'Private note', value: 'Alice Example', source: 'task' }],
                ...({ learnerName: 'Alice Example' } as Record<string, string>)
            }]
        };
        saveLearningRunSnapshot(createLearningRun(privateLookingPlan, {
            seed: 'privacy',
            now: 1000
        }), 2000);

        const raw = localStorage.getItem(LEARNING_RUN_STORAGE_KEY) || '';
        expect(raw).not.toContain('Alice Example');
        expect(raw).not.toContain('private skill');
        expect(raw).toContain('vocab_context_meaning');
    });

    test('rejects expired, malformed, and future-version snapshots without throwing', () => {
        const run = createLearningRun(plan, { seed: 11, now: 1000 });
        saveLearningRunSnapshot(run, 2000);
        expect(loadLearningRunSnapshot(2000 + LEARNING_RUN_SNAPSHOT_TTL_MS + 1)).toBeNull();
        expect(localStorage.getItem(LEARNING_RUN_STORAGE_KEY)).toBeNull();

        localStorage.setItem(LEARNING_RUN_STORAGE_KEY, '{broken');
        expect(loadLearningRunSnapshot(3000)).toBeNull();

        localStorage.setItem(LEARNING_RUN_STORAGE_KEY, JSON.stringify({
            format: LEARNING_RUN_SNAPSHOT_FORMAT,
            version: 999,
            savedAt: 3000,
            state: run
        }));
        expect(loadLearningRunSnapshot(3001)).toBeNull();
    });

    test('rejects a structurally valid-looking impossible transition', () => {
        const run = createLearningRun(plan, { seed: 11, now: 1000 });
        localStorage.setItem(LEARNING_RUN_STORAGE_KEY, JSON.stringify({
            format: LEARNING_RUN_SNAPSHOT_FORMAT,
            version: run.version,
            savedAt: 2000,
            state: {
                ...run,
                phase: 'encounter',
                selectedNodeId: run.stages[0].nodes[0].id
            }
        }));

        expect(loadLearningRunSnapshot(2001)).toBeNull();
        expect(localStorage.getItem(LEARNING_RUN_STORAGE_KEY)).toBeNull();
    });

    test('rejects a route that skips directly to a locked stage', () => {
        const run = createLearningRun(plan, { seed: 11, now: 1000 });
        localStorage.setItem(LEARNING_RUN_STORAGE_KEY, JSON.stringify({
            format: LEARNING_RUN_SNAPSHOT_FORMAT,
            version: run.version,
            savedAt: 2000,
            state: {
                ...run,
                currentStage: 2,
                updatedAt: 2000
            }
        }));

        expect(loadLearningRunSnapshot(2001)).toBeNull();
        expect(localStorage.getItem(LEARNING_RUN_STORAGE_KEY)).toBeNull();
    });

    test('clears explicitly and ignores abandoned runs', () => {
        const run = createLearningRun(plan, { seed: 11, now: 1000 });
        saveLearningRunSnapshot({ ...run, phase: 'abandoned' }, 2000);
        expect(loadLearningRunSnapshot(2001)).toBeNull();

        saveLearningRunSnapshot(run, 2000);
        clearLearningRunSnapshot();
        expect(loadLearningRunSnapshot(2001)).toBeNull();
    });
});
