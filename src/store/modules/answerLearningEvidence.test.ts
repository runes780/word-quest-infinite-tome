import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LearningEvent } from '@/db/db';
import type { Monster } from '@/store/gameStore';
import { aggregateClassroomReceipts, buildClassroomReceipt } from '@/lib/data/classroomReceipt';
import { goldenUnitPackMonsters } from '@/lib/data/goldenUnitPack';
import type { UnitPackMonster } from '@/lib/data/unitPack';
import { buildAnswerLearningEvidence, buildUserAnswer, effectiveHintUsed, resolveAnswerCauseTag } from './answerLearningEvidence';

const question: Monster = {
    id: 42,
    type: 'vocab',
    question: 'Choose the word supported by the sentence.',
    options: ['orchard', 'ocean', 'office', 'oven'],
    correct_index: 0,
    explanation: 'Trees bearing fruit indicate an orchard.',
    hint: 'Look for fruit trees.',
    skillTag: 'vocab_context',
    difficulty: 'medium',
    questionMode: 'choice',
    correctAnswer: 'orchard',
    learningObjectiveId: 'vocab_context_meaning',
    objectiveConfidence: 0.91,
    sourceContextSpan: 'Rows of fruit trees covered the hillside.',
    attemptKind: 'transfer',
    assessmentRole: 'transfer',
    transferDistance: 'near',
    reviewerStatus: 'system-reviewed',
    supportLevel: 1,
    causeTag: 'context_clue'
};

describe('answer learning evidence contract', () => {
    test('keeps the session answer aligned with objective metadata', () => {
        expect(buildUserAnswer({
            question,
            selectedOption: 'orchard',
            result: 'correct',
            selfConfidence: 'high',
            questionHash: 'hash_public_fixture',
            progressReward: {
                kind: 'transfer-success',
                xp: 18,
                gold: 10,
                counted: true
            }
        })).toEqual({
            questionId: 42,
            questionText: question.question,
            userChoice: 'orchard',
            correctChoice: 'orchard',
            isCorrect: true,
            learningObjectiveId: 'vocab_context_meaning',
            itemFamilyId: expect.stringMatching(/^family_/),
            assessmentRole: 'transfer',
            evidenceStrength: 'transfer-independent',
            attemptKind: 'transfer',
            supportLevel: 1,
            causeTag: 'context_clue',
            selfConfidence: 'high',
            questionHash: 'hash_public_fixture',
            progressReward: {
                kind: 'transfer-success',
                xp: 18,
                gold: 10,
                counted: true
            }
        });
    });

    test.each([
        { result: 'correct' as const, isCritical: false, rating: 'good' },
        { result: 'correct' as const, isCritical: true, rating: 'easy' },
        { result: 'wrong' as const, isCritical: false, rating: 'again' }
    ])('aligns $result evidence across events, FSRS, objective, and mastery', ({ result, isCritical, rating }) => {
        const evidence = buildAnswerLearningEvidence({
            question,
            selectedOption: result === 'correct' ? 'orchard' : 'ocean',
            result,
            questionHash: 'hash_public_fixture',
            responseLatencyMs: 1250,
            source: 'battle',
            isCritical,
            selfConfidence: 'high',
            progressReward: result === 'correct'
                ? { kind: 'transfer-success', xp: 18, gold: 10, counted: true }
                : null
        });

        expect(evidence.learningEvent).toEqual(expect.objectContaining({
            eventType: 'answer',
            questionHash: 'hash_public_fixture',
            result,
            source: 'battle',
            skillTag: 'vocab_context',
            learningObjectiveId: 'vocab_context_meaning',
            sourceContextSpan: question.sourceContextSpan,
            attemptKind: 'transfer',
            supportLevel: 1,
            causeTag: 'context_clue',
            latencyMs: 1250,
            selfConfidence: 'high'
        }));
        if (result === 'correct') {
            expect(evidence.learningEvent).toEqual(expect.objectContaining({
                progressRewardKind: 'transfer-success',
                rewardXp: 18,
                rewardGold: 10,
                rewardCounted: true
            }));
        } else {
            expect(evidence.learningEvent.progressRewardKind).toBeUndefined();
        }
        expect(evidence.objectiveMastery).toEqual(expect.objectContaining({
            result,
            skillTag: 'vocab_context',
            objectiveId: 'vocab_context_meaning',
            attemptKind: 'transfer',
            supportLevel: 1,
            latencyMs: 1250
        }));
        expect(evidence.objectiveMastery).not.toHaveProperty('selfConfidence');
        expect(evidence.objectiveMastery).not.toHaveProperty('progressRewardKind');
        expect(evidence.review).toEqual(expect.objectContaining({
            questionHash: 'hash_public_fixture',
            rating,
            questionData: expect.objectContaining({
                skillTag: 'vocab_context',
                learningObjectiveId: 'vocab_context_meaning',
                sourceContextSpan: question.sourceContextSpan,
                questionMode: 'choice',
                correctAnswer: 'orchard'
            })
        }));
        expect(evidence.review.questionData).not.toHaveProperty('selfConfidence');
        expect(evidence.review.questionData).not.toHaveProperty('progressRewardKind');
        expect(evidence.masteryResult).toBe(result);
        expect(Boolean(evidence.mistake)).toBe(result === 'wrong');
    });

    test('captures the selected wrong answer without adding learner identity', () => {
        const evidence = buildAnswerLearningEvidence({
            question,
            selectedOption: 'ocean',
            result: 'wrong',
            questionHash: 'hash_public_fixture',
            responseLatencyMs: 900,
            source: 'srs',
            isCritical: false
        });

        expect(evidence.mistake).toEqual(expect.objectContaining({
            questionId: 42,
            wrongAnswer: 'ocean',
            correctAnswer: 'orchard',
            skillTag: 'vocab_context'
        }));
        expect(JSON.stringify(evidence)).not.toMatch(/student|school|guardian|email/i);
    });

    test('keeps run traceability in local evidence without adding identity', () => {
        const runQuestion: Monster = {
            ...question,
            learningRunId: 'learning_run_public_fixture',
            learningRunNodeId: 'node_public_fixture',
            learningRunEncounterType: 'challenge',
            learningRunStrategyId: 'recall-compass'
        };
        const answer = buildUserAnswer({
            question: runQuestion,
            selectedOption: 'orchard',
            result: 'correct',
            questionHash: 'hash_public_fixture'
        });
        const evidence = buildAnswerLearningEvidence({
            question: runQuestion,
            selectedOption: 'orchard',
            result: 'correct',
            questionHash: 'hash_public_fixture',
            responseLatencyMs: 850,
            source: 'battle',
            isCritical: false
        });

        expect(answer).toEqual(expect.objectContaining({
            learningRunId: 'learning_run_public_fixture',
            learningRunNodeId: 'node_public_fixture',
            learningRunEncounterType: 'challenge',
            learningRunStrategyId: 'recall-compass'
        }));
        expect(evidence.learningEvent).toEqual(expect.objectContaining({
            learningRunId: 'learning_run_public_fixture',
            learningRunNodeId: 'node_public_fixture',
            learningRunEncounterType: 'challenge',
            learningRunStrategyId: 'recall-compass'
        }));
        expect(JSON.stringify(evidence)).not.toMatch(/studentName|guardianEmail|schoolName/i);
    });
});

describe('practice-only task contracts in answer evidence', () => {
    const localVocabFormQuestion: Monster = {
        id: 7,
        type: 'vocab',
        question: 'Read: "Mia was ___ about her gift." What is the word?',
        options: ['excited', 'quiet', 'small', 'late'],
        correct_index: 0,
        explanation: 'The word is excited.',
        skillTag: 'vocab:vocab_context_meaning',
        difficulty: 'easy',
        questionMode: 'typing',
        correctAnswer: 'excited',
        learningObjectiveId: 'vocab_context_meaning',
        sourceContextSpan: 'Mia was excited about her gift.',
        supportLevel: 1,
        attemptKind: 'practice',
        itemFamilyId: 'ltf_lt-excited-abc123',
        learningTask: {
            schemaVersion: 1,
            targetFacet: 'vocab-form',
            cognitiveAction: 'retrieve-form',
            contextRelation: 'same-source',
            measurementEligibility: 'practice-only',
            encounterRole: 'skirmish'
        }
    };

    test('records the answer event, FSRS review, and mistake but skips objective mastery', () => {
        const correct = buildAnswerLearningEvidence({
            question: localVocabFormQuestion,
            selectedOption: 'excited',
            result: 'correct',
            questionHash: 'hash_vocab_form',
            responseLatencyMs: 1200,
            source: 'battle',
            isCritical: false
        });
        const wrong = buildAnswerLearningEvidence({
            question: localVocabFormQuestion,
            selectedOption: 'excite',
            result: 'wrong',
            questionHash: 'hash_vocab_form',
            responseLatencyMs: 1200,
            source: 'battle',
            isCritical: false
        });

        for (const evidence of [correct, wrong]) {
            expect(evidence.learningEvent).toEqual(expect.objectContaining({
                eventType: 'answer',
                result: evidence === correct ? 'correct' : 'wrong',
                learningObjectiveId: 'vocab_context_meaning',
                learningTask: localVocabFormQuestion.learningTask
            }));
            expect(evidence.review.questionHash).toBe('hash_vocab_form');
            expect(evidence.review.questionData.learningTask).toEqual(localVocabFormQuestion.learningTask);
            expect(evidence.objectiveMastery).toBeUndefined();
        }
        // Without the contract this typing item at support 1 would have been
        // independent; practice-only caps it at supported.
        expect(correct.learningEvent.evidenceStrength).toBe('supported');
        expect(wrong.mistake).toEqual(expect.objectContaining({
            wrongAnswer: 'excite',
            correctAnswer: 'excited'
        }));
    });

    test('a legacy question without a contract still reaches the mastery updater', () => {
        const legacy = buildAnswerLearningEvidence({
            question: { ...localVocabFormQuestion, learningTask: undefined },
            selectedOption: 'excited',
            result: 'correct',
            questionHash: 'hash_vocab_form_legacy',
            responseLatencyMs: 1200,
            source: 'battle',
            isCritical: false
        });

        expect(legacy.objectiveMastery).toEqual(expect.objectContaining({
            objectiveId: 'vocab_context_meaning',
            result: 'correct'
        }));
        expect(legacy.learningEvent.evidenceStrength).toBe('independent');
    });

    test('an aligned past-tense form item still creates objective evidence', () => {
        const pastTenseQuestion: Monster = {
            ...localVocabFormQuestion,
            id: 8,
            type: 'grammar',
            question: 'Read: "Yesterday Mia ___ to the park." What is the word?',
            options: ['went', 'saw', 'took', 'made'],
            correctAnswer: 'went',
            correct_index: 0,
            skillTag: 'grammar:past_tense_basic',
            learningObjectiveId: 'past_tense_basic',
            sourceContextSpan: 'Yesterday Mia went to the park.',
            itemFamilyId: 'ltf_lt-went-def456',
            learningTask: {
                schemaVersion: 1,
                targetFacet: 'grammar-form',
                cognitiveAction: 'retrieve-form',
                contextRelation: 'same-source',
                measurementEligibility: 'objective-evidence',
                encounterRole: 'skirmish'
            }
        };

        const evidence = buildAnswerLearningEvidence({
            question: pastTenseQuestion,
            selectedOption: 'went',
            result: 'correct',
            questionHash: 'hash_past_form',
            responseLatencyMs: 1200,
            source: 'battle',
            isCritical: false
        });

        expect(evidence.objectiveMastery).toEqual(expect.objectContaining({
            objectiveId: 'past_tense_basic',
            evidenceStrength: 'independent'
        }));
    });

    test('a prior answer for the same target caps later same-source items to supported', () => {
        const firstAnswer = buildUserAnswer({
            question: localVocabFormQuestion,
            selectedOption: 'excited',
            result: 'correct',
            questionHash: 'hash_recognition',
            progressReward: { kind: 'supported-practice', xp: 8, gold: 4, counted: true }
        });

        const repeated = buildAnswerLearningEvidence({
            question: { ...localVocabFormQuestion, id: 9, questionMode: 'typing' },
            selectedOption: 'excited',
            result: 'correct',
            questionHash: 'hash_typed_repeat',
            responseLatencyMs: 900,
            source: 'battle',
            isCritical: false,
            priorAnswers: [firstAnswer]
        });

        expect(repeated.learningEvent.evidenceStrength).toBe('supported');
        expect(repeated.objectiveMastery).toBeUndefined();
    });

    test('same-objective legacy questions are not capped by unrelated prior answers', () => {
        const priorAnswer = buildUserAnswer({
            question,
            selectedOption: 'orchard',
            result: 'correct',
            questionHash: 'hash_public_fixture'
        });

        const evidence = buildAnswerLearningEvidence({
            question,
            selectedOption: 'orchard',
            result: 'correct',
            questionHash: 'hash_public_fixture_2',
            responseLatencyMs: 1200,
            source: 'battle',
            isCritical: false,
            priorAnswers: [priorAnswer]
        });

        expect(evidence.learningEvent.evidenceStrength).toBe('transfer-independent');
    });
});

describe('Strategy Pouch and Twin Verification Check telemetry (P06)', () => {
    // A reviewed near-transfer item that would otherwise earn the strongest evidence.
    const transferQuestion: Monster = {
        ...question,
        supportLevel: 0
    };

    test('a strategy is a guided clue: it forces hintUsed and supported evidence on the event, the user answer, and objective mastery', () => {
        const evidence = buildAnswerLearningEvidence({
            question: transferQuestion,
            selectedOption: 'orchard',
            result: 'correct',
            questionHash: 'hash_public_fixture',
            responseLatencyMs: 1500,
            source: 'battle',
            isCritical: false,
            strategyUsed: 'time-lens'
        });

        expect(evidence.learningEvent).toEqual(expect.objectContaining({
            strategyUsed: 'time-lens',
            hintUsed: true,
            evidenceStrength: 'supported'
        }));
        expect(evidence.objectiveMastery).toEqual(expect.objectContaining({ hintUsed: true }));
        expect(buildUserAnswer({
            question: transferQuestion,
            selectedOption: 'orchard',
            result: 'correct',
            questionHash: 'hash_public_fixture',
            strategyUsed: 'time-lens'
        })).toEqual(expect.objectContaining({ evidenceStrength: 'supported', hintUsed: true }));
    });

    test('strategyUsed stays off the review card and the mistake record; it lives only on the local learning event', () => {
        const evidence = buildAnswerLearningEvidence({
            question,
            selectedOption: 'ocean',
            result: 'wrong',
            questionHash: 'hash_public_fixture',
            responseLatencyMs: 1500,
            source: 'battle',
            isCritical: false,
            strategyUsed: 'eliminate-trap'
        });

        expect(evidence.learningEvent).toHaveProperty('strategyUsed', 'eliminate-trap');
        expect(evidence.review.questionData).not.toHaveProperty('strategyUsed');
        expect(evidence.objectiveMastery).not.toHaveProperty('strategyUsed');
        expect(evidence.mistake).not.toHaveProperty('strategyUsed');
    });

    test('without a strategy, nothing strategy-related is attached', () => {
        const evidence = buildAnswerLearningEvidence({
            question,
            selectedOption: 'orchard',
            result: 'correct',
            questionHash: 'hash_public_fixture',
            responseLatencyMs: 1500,
            source: 'battle',
            isCritical: false
        });

        expect(evidence.learningEvent).not.toHaveProperty('strategyUsed');
        expect(evidence.learningEvent).not.toHaveProperty('isTwinRepairCheck');
        expect(evidence.learningEvent.evidenceStrength).toBe('transfer-independent');
    });

    test('isTwinRepairCheck is persisted only for a Twin Verification Check, and only on the learning event', () => {
        const twinQuestion: Monster = { ...question, isTwinRepairCheck: true, assessmentRole: 'practice', attemptKind: 'practice', supportLevel: 1 };
        const evidence = buildAnswerLearningEvidence({
            question: twinQuestion,
            selectedOption: 'orchard',
            result: 'correct',
            questionHash: 'hash_public_fixture',
            responseLatencyMs: 1500,
            source: 'battle',
            isCritical: false,
            strategyUsed: 'subject-link'
        });

        expect(evidence.learningEvent).toEqual(expect.objectContaining({
            isTwinRepairCheck: true,
            strategyUsed: 'subject-link',
            hintUsed: true,
            evidenceStrength: 'supported'
        }));
        expect(evidence.review.questionData).not.toHaveProperty('isTwinRepairCheck');
        expect(evidence.objectiveMastery).not.toHaveProperty('isTwinRepairCheck');
    });

    test('effectiveHintUsed treats either signal as a hint and neither as none', () => {
        expect(effectiveHintUsed(undefined, undefined)).toBe(false);
        expect(effectiveHintUsed(false, undefined)).toBe(false);
        expect(effectiveHintUsed(true, undefined)).toBe(true);
        expect(effectiveHintUsed(false, 'echo-read')).toBe(true);
        expect(effectiveHintUsed(undefined, 'echo-read')).toBe(true);
    });
});

describe('authored distractor cause tags reach the learning evidence (Red-Team P0-1 · CauseTag plumbing)', () => {
    const FIXED_NOW = Date.parse('2026-12-02T10:00:00.000Z');
    const goldenMonster = (packItemId: string): Monster => {
        const monster = goldenUnitPackMonsters().find((candidate) => (candidate as UnitPackMonster).packItemId === packItemId);
        if (!monster) throw new Error(`Golden Pack fixture missing: ${packItemId}`);
        return monster as Monster;
    };
    const went = goldenMonster('past-went-spot-fix');
    const miss = (monster: Monster, selectedOption: string) => buildAnswerLearningEvidence({
        question: monster,
        selectedOption,
        result: 'wrong',
        questionHash: `hash_${(monster as UnitPackMonster).packItemId ?? monster.id}`,
        responseLatencyMs: 1500,
        source: 'battle',
        isCritical: false
    });

    test('fixture honesty: the Golden Pack trap item carries no question-level tag; its diagnosis lives only in the authored bilingual coaching', () => {
        expect(went.causeTag).toBeUndefined();
        expect(went.options).toContain('goed');
        expect(went.distractorFeedback?.goed?.causeTag).toBe('distractor_trap');
        expect(went.distractorFeedback?.goed?.tipZh).toBeTruthy();
    });

    test('answering a Golden Pack item wrong with `goed` records causeTag `distractor_trap` on the user answer and the learning event, with zero manual tag injection', () => {
        const answer = buildUserAnswer({ question: went, selectedOption: 'goed', result: 'wrong', questionHash: 'hash_went_goed' });
        const evidence = miss(went, 'goed');

        expect(answer).toEqual(expect.objectContaining({
            userChoice: 'goed',
            correctChoice: 'went',
            isCorrect: false,
            causeTag: 'distractor_trap'
        }));
        expect(evidence.learningEvent).toEqual(expect.objectContaining({
            eventType: 'answer',
            result: 'wrong',
            learningObjectiveId: 'past_tense_basic',
            causeTag: 'distractor_trap'
        }));
        // The diagnosis never rides on the FSRS card or the mistake record, and the question is never mutated.
        expect(evidence.review.questionData).not.toHaveProperty('causeTag');
        expect(evidence.mistake).toEqual(expect.objectContaining({ wrongAnswer: 'goed', correctAnswer: 'went' }));
        expect(evidence.mistake).not.toHaveProperty('causeTag');
        expect(went.causeTag).toBeUndefined();
    });

    test('the authored trap tag flows into buildClassroomReceipt causeTagCounts and onto the Clock-Thief heatmap row, leaking no coaching text', () => {
        const evidence = miss(went, 'goed');
        const events: LearningEvent[] = [{ ...evidence.learningEvent, id: 1, timestamp: FIXED_NOW } as LearningEvent];

        const receipt = buildClassroomReceipt({ events, packId: 'golden-lost-clockwork-library', now: FIXED_NOW });
        expect(receipt.totalAttempts).toBe(1);
        expect(receipt.objectives.past_tense_basic).toEqual({ supported: 0, independent: 1, delayed: 0, transfer: 0, correct: 0, total: 1 });
        expect(receipt.causeTagCounts).toEqual({ distractor_trap: 1 });
        expect(aggregateClassroomReceipts([receipt]).topGremlins).toEqual([{ gremlinId: 'clock-thief', count: 1 }]);

        const serialized = JSON.stringify(receipt);
        expect(serialized).not.toMatch(/goed|went|shape-shift|-ed/);
    });

    test('the whole zero-AI storybook path is pure: the evidence module imports no AI provider and calls no mentor', () => {
        const source = readFileSync(join(__dirname, 'answerLearningEvidence.ts'), 'utf8');
        expect(source).not.toMatch(/from\s+'@\/lib\/ai\//);
        expect(source).not.toMatch(/cacheMentorAnalysis|generateMentor|callProvider|fetch\(/);
    });

    test('a correct answer stays clean: no tag is ever invented for `went`', () => {
        const evidence = buildAnswerLearningEvidence({
            question: went,
            selectedOption: 'went',
            result: 'correct',
            questionHash: 'hash_went_went',
            responseLatencyMs: 1500,
            source: 'battle',
            isCritical: false
        });
        expect(evidence.learningEvent.causeTag).toBeUndefined();
        expect(buildUserAnswer({ question: went, selectedOption: 'went', result: 'correct', questionHash: 'hash_went_went' }).causeTag).toBeUndefined();
        expect(resolveAnswerCauseTag(went, 'went', 'correct')).toBeUndefined();
    });

    test('each wrong option reports its own authored diagnosis, matched case-insensitively and whitespace-tolerantly', () => {
        expect(resolveAnswerCauseTag(went, 'goed', 'wrong')).toBe('distractor_trap');
        expect(resolveAnswerCauseTag(went, 'Goed', 'wrong')).toBe('distractor_trap');
        expect(resolveAnswerCauseTag(went, '  goed ', 'wrong')).toBe('distractor_trap');
        expect(resolveAnswerCauseTag(went, 'go', 'wrong')).toBe('tense_confusion');
        expect(resolveAnswerCauseTag(went, 'goes', 'wrong')).toBe('tense_confusion');
        // A different authored item, a different Gremlin: the pronoun trap reads `pronoun_reference`.
        expect(resolveAnswerCauseTag(goldenMonster('pronoun-she-evidence'), 'the brass key', 'wrong')).toBe('pronoun_reference');
    });

    test('an authored question-level causeTag always wins over the coaching map (the mentor contract is unchanged)', () => {
        const tagged: Monster = { ...went, causeTag: 'mentor_assigned_tag' };
        expect(resolveAnswerCauseTag(tagged, 'goed', 'wrong')).toBe('mentor_assigned_tag');
        expect(resolveAnswerCauseTag(tagged, 'goed', 'correct')).toBe('mentor_assigned_tag');
        expect(miss(tagged, 'goed').learningEvent.causeTag).toBe('mentor_assigned_tag');
    });

    test('a miss the coaching map does not cover falls back to the Gremlin owning the objective, and to nothing when no Gremlin does', () => {
        // Free-typed text that is not an option: no authored entry, so the objective\'s Gremlin (Clock-Thief) owns the miss.
        expect(resolveAnswerCauseTag(went, 'goedd', 'wrong')).toBe('tense_confusion');
        // The present-routine item belongs to the Echo-Skip, whose canonical tag is spelling_or_form.
        expect(resolveAnswerCauseTag(goldenMonster('present-reads-spot-fix'), 'not-an-option', 'wrong')).toBe('spelling_or_form');
        const unowned: Monster = { ...went, distractorFeedback: undefined, learningObjectiveId: undefined };
        expect(resolveAnswerCauseTag(unowned, 'goed', 'wrong')).toBeUndefined();
        expect(miss(unowned, 'goed').learningEvent.causeTag).toBeUndefined();
    });
});
