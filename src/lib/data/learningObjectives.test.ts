import {
    OBJECTIVE_CATALOG_VERSION,
    canonicalizeLearningObjective,
    formatLearningLabel,
    getLearningObjective,
    mapSkillTagToObjectiveId,
    normalizeCauseTag,
    selectSupportLevelForMastery,
    getLearningObjective as getObjectiveAgain,
    objectiveTitle,
    supportLevelLabel
} from './learningObjectives';

/** Values a malformed model response can put in a `string | null` field once JSON loses its shape. */
const NON_STRING_VALUES: readonly unknown[] = [7, 0, 3.5, Number.NaN, true, false, {}, { tag: 'past_tense' }, ['past_tense'], ['a', 'b'], () => 'past_tense', Symbol('x')];
const asTag = (value: unknown) => value as string;
const call = (fn: () => unknown): unknown => fn();

describe('learning objective catalog', () => {
    test('maps common skill tags into stable adaptive objectives', () => {
        expect(mapSkillTagToObjectiveId({ skillTag: 'present_simple' })).toBe('present_simple');
        expect(mapSkillTagToObjectiveId({ skillTag: 'grammar:present_tense' })).toBe('present_simple');
        expect(mapSkillTagToObjectiveId({ skillTag: 'past_tense' })).toBe('past_tense_basic');
        expect(mapSkillTagToObjectiveId({ skillTag: 'grammar:past_simple' })).toBe('past_tense_basic');
        expect(mapSkillTagToObjectiveId({ skillTag: 'reading:inference' })).toBe('reading_inference');
        expect(mapSkillTagToObjectiveId({ skillTag: 'reading:vocabulary_in_context' })).toBe('vocab_context_meaning');
        expect(mapSkillTagToObjectiveId({ skillTag: 'pronoun_reference' })).toBe('pronoun_reference');
        expect(mapSkillTagToObjectiveId({ skillTag: 'preposition_place_time' })).toBe('preposition_place_time');
    });

    test('does not turn a broad domain into fabricated objective evidence', () => {
        expect(mapSkillTagToObjectiveId({ type: 'vocab' })).toBeUndefined();
        expect(mapSkillTagToObjectiveId({ type: 'grammar' })).toBeUndefined();
        expect(mapSkillTagToObjectiveId({ type: 'reading' })).toBeUndefined();
    });

    test('defines mastery thresholds and recommended modes for each objective', () => {
        const objective = getLearningObjective('reading_inference');
        expect(objective?.masteryThreshold).toEqual(expect.objectContaining({
            score: expect.any(Number),
            attempts: expect.any(Number),
            accuracy: expect.any(Number)
        }));
        expect(objective?.transferThreshold).toEqual(expect.objectContaining({
            score: expect.any(Number),
            transferAttempts: expect.any(Number),
            accuracy: expect.any(Number)
        }));
        expect(objective?.reviewPolicy).toEqual(expect.objectContaining({
            maxDaysWithoutReview: expect.any(Number),
            riskWeight: expect.any(Number)
        }));
        expect(objective?.recommendedModes).toContain('fill-blank');
        expect(objective?.catalogVersion).toBe(OBJECTIVE_CATALOG_VERSION);
        expect(objective?.knowledgeComponentType).toBe('strategy');
        expect(objective?.evidenceRequirements.minimumDelayedProbes).toBeGreaterThanOrEqual(2);
    });

    test('canonicalizes AI objective suggestions with confidence and source span', () => {
        expect(canonicalizeLearningObjective({
            suggestedObjectiveId: 'reading_inference',
            skillTag: 'vocab_context',
            type: 'vocab',
            sourceContextSpan: 'The word means warm.'
        })).toEqual(expect.objectContaining({
            objectiveId: 'reading_inference',
            confidence: expect.any(Number),
            source: 'ai',
            status: 'canonical',
            catalogVersion: OBJECTIVE_CATALOG_VERSION,
            sourceContextSpan: 'The word means warm.'
        }));

        expect(canonicalizeLearningObjective({
            suggestedObjectiveId: 'unknown_objective',
            skillTag: 'grammar:past_simple',
            type: 'grammar',
            question: 'Yesterday, she ___ to school.'
        })).toEqual(expect.objectContaining({
            objectiveId: 'past_tense_basic',
            source: 'inference',
            status: 'inferred',
            confidence: expect.any(Number)
        }));
    });

    test('resolves catalog aliases but quarantines unknown objectives without evidence', () => {
        expect(canonicalizeLearningObjective({
            suggestedObjectiveId: 'grammar_present_simple'
        })).toEqual(expect.objectContaining({
            objectiveId: 'present_simple',
            source: 'catalog',
            status: 'alias'
        }));

        const unknown = canonicalizeLearningObjective({
            suggestedObjectiveId: 'imaginary_skill',
            type: 'grammar'
        });
        expect(unknown).toEqual(expect.objectContaining({
            confidence: 0,
            source: 'unclassified',
            status: 'unclassified',
            rawObjectiveId: 'imaginary_skill'
        }));
        expect(unknown.objectiveId).toBeUndefined();
    });

    test('overrides inconsistent AI pronoun objective for ordinary reading detail questions', () => {
        expect(mapSkillTagToObjectiveId({
            skillTag: 'pronoun_reference',
            type: 'reading',
            question: 'What is the weather like today?'
        })).toBe('reading_detail');

        expect(canonicalizeLearningObjective({
            suggestedObjectiveId: 'pronoun_reference',
            skillTag: 'pronoun_reference',
            type: 'reading',
            question: 'What is the weather like today?',
            sourceContextSpan: 'Today is rainy and cold.'
        })).toEqual(expect.objectContaining({
                objectiveId: 'reading_detail',
                source: 'inference',
                status: 'inferred'
            }));
    });

    test('reduces support as mastery rises', () => {
        expect(selectSupportLevelForMastery()).toBe(3);
        expect(selectSupportLevelForMastery({ score: 44, state: 'learning', attempts: 4, correct: 2 })).toBe(2);
        expect(selectSupportLevelForMastery({ score: 76, state: 'consolidated', attempts: 8, correct: 6 })).toBe(1);
        expect(selectSupportLevelForMastery({ score: 91, state: 'mastered', attempts: 12, correct: 11 })).toBe(0);
    });

    test('localizes objective and support labels by UI language', () => {
        expect(objectiveTitle('vocab_context_meaning', 'en')).toBe('Vocabulary in Context');
        expect(objectiveTitle('vocab_context_meaning', 'zh')).toBe('语境词义');
        expect(objectiveTitle('pronoun_reference', 'zh')).toBe('代词指代');
        expect(supportLevelLabel(2, 'en')).toBe('scaffolded');
        expect(supportLevelLabel(2, 'zh')).toBe('支架练习');
        // Level 0 only means the answer was produced without hints; it must not
        // be labeled as transfer, which requires reviewed transfer evidence.
        expect(supportLevelLabel(0, 'en')).toBe('independent, no hints');
        expect(supportLevelLabel(0, 'zh')).toBe('无提示独立作答');
    });

    test('localizes common skill and cause tags by UI language', async () => {
        const catalog = await import('./learningObjectives');
        const formatLearningLabel = (catalog as Record<string, unknown>).formatLearningLabel;

        expect(typeof formatLearningLabel).toBe('function');
        expect((formatLearningLabel as (value: string, language: 'en' | 'zh') => string)('vocab_meaning', 'zh')).toBe('词义理解');
        expect((formatLearningLabel as (value: string, language: 'en' | 'zh') => string)('reading:inference', 'zh')).toBe('阅读推断');
        expect((formatLearningLabel as (value: string, language: 'en' | 'zh') => string)('vocab_meaning', 'en')).toBe('Vocabulary Meaning');
    });

    test('bounds stem inference to the declared question type so evidence is never filed under another domain', () => {
        // Grammar: "Which verb…" reads like a reading-detail question to the generic catch-all.
        expect(canonicalizeLearningObjective({
            suggestedObjectiveId: 'present_simple',
            skillTag: 'present_simple:daily_routine',
            type: 'grammar',
            question: 'Every afternoon, Leo ___ (walk) to the park. Which verb form completes the routine?'
        }).objectiveId).toBe('present_simple');

        // Reading: a passage in the past tense ("was", "did") is still a reading question.
        expect(canonicalizeLearningObjective({
            suggestedObjectiveId: 'reading_detail',
            skillTag: 'reading_detail:location',
            type: 'reading',
            question: 'Read: "Mia returned the blue book to the library after lunch." Where did Mia return the book?'
        }).objectiveId).toBe('reading_detail');

        // Vocab: "was calm" is a past-tense signal but the task is vocabulary in context.
        expect(canonicalizeLearningObjective({
            suggestedObjectiveId: 'vocab_context_meaning',
            skillTag: 'vocab_context:calm',
            type: 'vocab',
            question: 'Read: "The room was calm, with no loud sounds." What does calm mean here?'
        }).objectiveId).toBe('vocab_context_meaning');

        // Inference: "likely" is an inference signal inside the reading domain.
        expect(mapSkillTagToObjectiveId({
            skillTag: 'reading_inference:weather',
            type: 'reading',
            question: 'Read: "Leo saw dark clouds and carried an umbrella outside." What is likely to happen?'
        })).toBe('reading_inference');

        // Prepositions: months and clock times count as time clues.
        expect(mapSkillTagToObjectiveId({
            skillTag: 'preposition_time:in_month',
            type: 'grammar',
            question: 'The class trip is ___ July. Which preposition goes before a month?'
        })).toBe('preposition_place_time');

        // Legacy: without a declared type the generic catch-all still applies.
        expect(mapSkillTagToObjectiveId({
            skillTag: 'present_simple:daily_routine',
            question: 'Which verb form completes the routine?'
        })).toBe('reading_detail');
    });

    describe('malformed (non-string) fields degrade gracefully instead of throwing', () => {
        test('a non-string skillTag is simply "no tag": mapSkillTagToObjectiveId returns undefined for every non-string value', () => {
            NON_STRING_VALUES.forEach((value) => {
                expect(() => mapSkillTagToObjectiveId({ skillTag: asTag(value) })).not.toThrow();
                expect(mapSkillTagToObjectiveId({ skillTag: asTag(value) })).toBeUndefined();
            });
            // Nullish values keep their documented "absent" meaning.
            expect(mapSkillTagToObjectiveId({ skillTag: null })).toBeUndefined();
            expect(mapSkillTagToObjectiveId({ skillTag: undefined })).toBeUndefined();
            expect(mapSkillTagToObjectiveId({})).toBeUndefined();
            expect(mapSkillTagToObjectiveId(undefined as unknown as { skillTag?: string })).toBeUndefined();
            expect(mapSkillTagToObjectiveId(null as unknown as { skillTag?: string })).toBeUndefined();
        });

        test('a non-string skillTag still lets a well-formed declared type or stem carry the inference', () => {
            NON_STRING_VALUES.forEach((value) => {
                expect(mapSkillTagToObjectiveId({ skillTag: asTag(value), type: 'grammar', question: 'Yesterday, she ___ to school.' })).toBe('past_tense_basic');
                expect(mapSkillTagToObjectiveId({ skillTag: asTag(value), type: 'grammar' })).toBeUndefined();
            });
            expect(canonicalizeLearningObjective({ suggestedObjectiveId: asTag(value_or_number()), skillTag: asTag({ past: true }), type: 'grammar', question: 'Yesterday, she ___ to school.' }))
                .toEqual(expect.objectContaining({ objectiveId: 'past_tense_basic', source: 'inference', status: 'inferred' }));
        });

        test('canonicalizeLearningObjective never throws on non-string suggestedObjectiveId, sourceContextSpan, or question', () => {
            NON_STRING_VALUES.forEach((value) => {
                const unclassified = call(() => canonicalizeLearningObjective({ suggestedObjectiveId: asTag(value) })) as ReturnType<typeof canonicalizeLearningObjective>;
                expect(unclassified).toEqual(expect.objectContaining({ confidence: 0, source: 'unclassified', status: 'unclassified', catalogVersion: OBJECTIVE_CATALOG_VERSION }));
                expect(unclassified.objectiveId).toBeUndefined();
                expect(unclassified.rawObjectiveId).toBeUndefined();
                expect(unclassified.sourceContextSpan).toBeUndefined();

                // A non-string span is dropped, a non-string question cannot bound or drive the inference, and the
                // canonical suggestion still wins.
                const canonical = call(() => canonicalizeLearningObjective({
                    suggestedObjectiveId: 'reading_inference',
                    sourceContextSpan: asTag(value),
                    question: asTag(value),
                    skillTag: asTag(value)
                })) as ReturnType<typeof canonicalizeLearningObjective>;
                expect(canonical).toEqual(expect.objectContaining({ objectiveId: 'reading_inference', source: 'ai', status: 'canonical' }));
                expect(canonical.sourceContextSpan).toBeUndefined();

                const inferred = call(() => canonicalizeLearningObjective({ suggestedObjectiveId: 'imaginary_skill', skillTag: asTag(value), question: asTag(value), type: 'grammar' })) as ReturnType<typeof canonicalizeLearningObjective>;
                expect(inferred).toEqual(expect.objectContaining({ source: 'unclassified', status: 'unclassified', rawObjectiveId: 'imaginary_skill' }));

                // Only the question is broken: the skill tag still drives the inference.
                expect(call(() => canonicalizeLearningObjective({ skillTag: 'grammar:past_simple', question: asTag(value), type: 'grammar' })))
                    .toEqual(expect.objectContaining({ objectiveId: 'past_tense_basic', source: 'inference' }));
            });
            expect(() => canonicalizeLearningObjective(undefined as unknown as Parameters<typeof canonicalizeLearningObjective>[0])).not.toThrow();
            expect(canonicalizeLearningObjective(null as unknown as Parameters<typeof canonicalizeLearningObjective>[0])).toEqual(expect.objectContaining({ status: 'unclassified' }));
        });

        test('a whole sanitized batch survives one malformed record instead of being rejected', () => {
            const batch: unknown[] = [
                { suggestedObjectiveId: 'past_tense_basic', skillTag: 'past_tense:irregular_went', question: 'Yesterday, Mia ___ (go) to the park.' },
                { suggestedObjectiveId: 42, skillTag: 42, question: 42, sourceContextSpan: 42 },
                { skillTag: { objective: 'present_simple' }, type: 'grammar', question: 'Every day, Sam usually ___ (walk) to the shop.' },
                { skillTag: ['reading_inference'], question: null },
                { skillTag: 'vocab_context:calm', type: 'vocab', question: 'Read: "The room was calm." What does calm mean here?' }
            ];
            const results = batch.map((record) => canonicalizeLearningObjective(record as Parameters<typeof canonicalizeLearningObjective>[0]));
            expect(results).toHaveLength(batch.length);
            expect(results.map((entry) => entry.objectiveId)).toEqual(['past_tense_basic', undefined, 'present_simple', undefined, 'vocab_context_meaning']);
            expect(results[1]).toEqual(expect.objectContaining({ confidence: 0, source: 'unclassified', status: 'unclassified', catalogVersion: OBJECTIVE_CATALOG_VERSION }));
            // Nothing about the healthy records changed.
            expect(results[0]).toEqual(expect.objectContaining({ source: 'ai', status: 'canonical', confidence: 0.86 }));
            expect(results[4]).toEqual(expect.objectContaining({ source: 'inference', status: 'inferred' }));
        });

        test('prototype keys such as "constructor" or "toString" are not catalog data', () => {
            ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__', 'isPrototypeOf', 'propertyIsEnumerable'].forEach((key) => {
                expect(getLearningObjective(key)).toBeUndefined();
                expect(getObjectiveAgain(key)).toBeUndefined();
                expect(mapSkillTagToObjectiveId({ skillTag: key })).toBeUndefined();
                const protoResult = canonicalizeLearningObjective({ suggestedObjectiveId: key });
                expect(protoResult.status).toBe('unclassified');
                expect(protoResult.objectiveId).toBeUndefined();
                expect(formatLearningLabel(key, 'zh')).toBe(key.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()));
            });
            expect(getLearningObjective(7 as unknown as string)).toBeUndefined();
            expect(getLearningObjective({} as unknown as string)).toBeUndefined();
            expect(getLearningObjective('')).toBeUndefined();
            // The real catalog is untouched.
            expect(getLearningObjective('past_tense_basic')?.title).toBe('Basic Past Tense');
            expect(formatLearningLabel('reading:inference', 'zh')).toBe('阅读推断');
        });

        test('normalizeCauseTag treats a non-string as absent and a real tag as before', () => {
            NON_STRING_VALUES.forEach((value) => {
                expect(() => normalizeCauseTag(value as string)).not.toThrow();
                expect(normalizeCauseTag(value as string)).toBeUndefined();
            });
            expect(normalizeCauseTag('  ')).toBeUndefined();
            expect(normalizeCauseTag(null)).toBeUndefined();
            expect(normalizeCauseTag('Pronoun Mismatch')).toBe('pronoun_reference');
            expect(normalizeCauseTag('distractor-trap')).toBe('distractor_trap');
            expect(normalizeCauseTag('tense')).toBe('tense_confusion');
        });
    });
});

function value_or_number(): unknown {
    return 7;
}
