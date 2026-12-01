/** @jest-environment node */

import 'fake-indexeddb/auto';
import {
    db,
    logLearningEvent,
    updateObjectiveMastery
} from './db';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('objective mastery evidence deduplication', () => {
    beforeEach(async () => {
        await db.open();
        await db.learningEvents.clear();
        await db.objectiveMastery.clear();
    });

    afterAll(() => {
        db.close();
    });

    test('keeps duplicate run evidence observable without counting it twice within the window', async () => {
        const first = await updateObjectiveMastery({
            objectiveId: 'vocab_context_meaning',
            skillTag: 'vocab_context',
            result: 'correct',
            mode: 'typing',
            attemptKind: 'practice',
            supportLevel: 1,
            evidenceStrength: 'independent',
            questionHash: 'same_controlled_item',
            dedupeWithinMs: DAY_MS,
            now: 1_000
        });
        expect(first?.attempts).toBe(1);

        await logLearningEvent({
            eventType: 'answer',
            questionHash: 'same_controlled_item',
            skillTag: 'vocab_context',
            learningObjectiveId: 'vocab_context_meaning',
            evidenceStrength: 'independent',
            result: 'correct',
            mode: 'typing',
            attemptKind: 'practice',
            supportLevel: 1,
            learningRunId: 'learning_run_test_1',
            learningRunNodeId: 'run_test_s0_n0_challenge',
            learningRunEncounterType: 'challenge',
            source: 'battle',
            timestamp: 1_000
        });

        const duplicate = await updateObjectiveMastery({
            objectiveId: 'vocab_context_meaning',
            skillTag: 'vocab_context',
            result: 'correct',
            mode: 'typing',
            attemptKind: 'practice',
            supportLevel: 1,
            evidenceStrength: 'independent',
            questionHash: 'same_controlled_item',
            dedupeWithinMs: DAY_MS,
            now: 2_000
        });
        await logLearningEvent({
            eventType: 'answer',
            questionHash: 'same_controlled_item',
            skillTag: 'vocab_context',
            learningObjectiveId: 'vocab_context_meaning',
            evidenceStrength: 'independent',
            result: 'correct',
            mode: 'typing',
            attemptKind: 'practice',
            supportLevel: 1,
            learningRunId: 'learning_run_test_1',
            learningRunNodeId: 'run_test_s1_n0_challenge',
            learningRunEncounterType: 'challenge',
            source: 'battle',
            timestamp: 2_000
        });

        expect(duplicate?.attempts).toBe(1);
        await expect(db.learningEvents.where('questionHash').equals('same_controlled_item').count())
            .resolves.toBe(2);
    });

    test('allows the same item to contribute again after the bounded window', async () => {
        await updateObjectiveMastery({
            objectiveId: 'vocab_context_meaning',
            result: 'correct',
            mode: 'typing',
            supportLevel: 1,
            evidenceStrength: 'independent',
            questionHash: 'spaced_item',
            dedupeWithinMs: DAY_MS,
            now: 1_000
        });
        await logLearningEvent({
            eventType: 'answer',
            questionHash: 'spaced_item',
            learningObjectiveId: 'vocab_context_meaning',
            evidenceStrength: 'independent',
            result: 'correct',
            source: 'battle',
            timestamp: 1_000
        });

        const spaced = await updateObjectiveMastery({
            objectiveId: 'vocab_context_meaning',
            result: 'correct',
            mode: 'typing',
            supportLevel: 1,
            evidenceStrength: 'independent',
            questionHash: 'spaced_item',
            dedupeWithinMs: DAY_MS,
            now: DAY_MS + 1_001
        });

        expect(spaced?.attempts).toBe(2);
    });
});
