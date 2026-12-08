import {
    FORBIDDEN_PACK_KEYS,
    MAX_PACK_ITEMS,
    MAX_UNIT_PACK_JSON_CHARS,
    MIN_PACK_ITEMS,
    UNIT_PACK_FORMAT,
    UNIT_PACK_VERSION,
    UnitPackValidationError,
    buildReviewedUnitPack,
    hasUnitPackProvenance,
    isUnitPackSession,
    parseUnitPackJson,
    serializeUnitPack,
    selectSessionItems,
    stableItemId,
    unitPackToMonsters,
    validateUnitPack,
    type BuildReviewedUnitPackInput
} from './unitPack';
import { getControlledPracticePool, questionStemLeaksAnswer } from './controlledContentPack';
import { GOLDEN_UNIT_PACK } from './goldenUnitPack';
import { canonicalizeObjectiveForQuestion, isObjectiveAlignedTask, validateLearningTaskContract } from './learningTaskContract';
import { applyLearningMetadataForSource } from '@/store/modules/questionFlow';
import type { Monster } from '@/store/gameStore';

function item(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        id: 'visit-past-practice',
        type: 'grammar',
        question: 'Yesterday, Mia ___ (visit) the library. Choose the correct past-tense verb.',
        options: ['visited', 'visits', 'visit', 'visiting'],
        correctIndex: 0,
        correctAnswer: 'visited',
        explanation: 'Yesterday signals the past, so visited is correct.',
        hint: 'Look for the time word.',
        skillTag: 'past_tense:regular_ed',
        difficulty: 'medium',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Mia visited the library.',
        itemFamilyId: 'family_past_regular_visited',
        contextId: 'family_past_regular_visited_context_1',
        ...overrides
    };
}

const ITEM_FIXTURES: Record<string, Record<string, unknown>> = {
    'visit-past-practice': item(),
    'read-rain-inference': item({
        id: 'read-rain-inference',
        type: 'reading',
        question: 'Read: "Dark clouds filled the sky, so Mia took an umbrella." What can you infer?',
        options: ['It may rain.', 'It is lunchtime.', 'The bag is empty.', 'The room is warm.'],
        correctIndex: 0,
        correctAnswer: 'It may rain.',
        explanation: 'Dark clouds and an umbrella are clues that it may rain.',
        skillTag: 'reading_inference:weather',
        learningObjectiveId: 'reading_inference',
        sourceContextSpan: 'Dark clouds filled the sky, so Mia took an umbrella.',
        itemFamilyId: 'family_inference_weather_umbrella',
        contextId: 'family_inference_weather_umbrella_context_1'
    }),
    'walks-present-practice': item({
        id: 'walks-present-practice',
        question: 'Every morning, Mia ___ (walk) to the library. Choose the correct verb form.',
        options: ['walks', 'walk', 'walked', 'walking'],
        correctIndex: 0,
        correctAnswer: 'walks',
        explanation: 'Mia is one person, so the routine verb is walks.',
        skillTag: 'present_simple:daily_routine',
        learningObjectiveId: 'present_simple',
        sourceContextSpan: 'Mia walks to the library every morning.',
        itemFamilyId: 'family_present_routine_third_person',
        contextId: 'family_present_routine_third_person_context_1'
    }),
    'visit-past-probe': item({
        id: 'visit-past-probe',
        question: 'Last Saturday, Leo ___ (visit) the museum. Which verb shows the past event?',
        correctAnswer: 'visited',
        options: ['visited', 'visits', 'visit', 'visiting'],
        explanation: 'Last Saturday signals the past, so visited is correct.',
        assessmentRole: 'delayed-probe',
        reviewerStatus: 'system-reviewed',
        probeStage: 'day-1',
        sourceContextSpan: 'Last Saturday, Leo visited the museum.',
        contextId: 'family_past_regular_visited_context_2'
    }),
    'read-park-transfer': item({
        id: 'read-park-transfer',
        type: 'reading',
        question: 'Read: "Ava heard thunder and put an umbrella in her bag." What can you infer?',
        options: ['It may rain.', 'It is sunny.', 'The bag is heavy.', 'Ava is sleepy.'],
        correctIndex: 0,
        correctAnswer: 'It may rain.',
        explanation: 'Thunder and an umbrella support the inference that it may rain.',
        learningObjectiveId: 'reading_inference',
        assessmentRole: 'transfer',
        reviewerStatus: 'educator-approved',
        transferDistance: 'near',
        sourceContextSpan: 'Ava heard thunder and put an umbrella in her bag.',
        itemFamilyId: 'family_inference_thunder_umbrella',
        contextId: 'family_inference_thunder_umbrella_context_1'
    })
};

function pack(overrides: Record<string, unknown> = {}, itemIds: Array<string | Record<string, unknown>> = ['visit-past-practice', 'read-rain-inference', 'walks-present-practice']): Record<string, unknown> {
    return {
        format: UNIT_PACK_FORMAT,
        version: UNIT_PACK_VERSION,
        packId: 'lost-clockwork-library',
        title: 'Lost Clockwork Library: Past Tense & Story Clues',
        titleZh: '失落的发条图书馆：过去时与故事线索',
        gradeBand: 'upper-primary',
        createdAt: '2026-12-02T00:00:00.000Z',
        items: itemIds.map((id) => (typeof id === 'string' ? { ...ITEM_FIXTURES[id] } : { ...id })),
        ...overrides
    };
}

describe('unit pack protocol constants', () => {
    test('publishes the format, version, and limits the docs promise', () => {
        expect(UNIT_PACK_FORMAT).toBe('word-quest-unit-pack');
        expect(UNIT_PACK_VERSION).toBe(1);
        expect(MAX_UNIT_PACK_JSON_CHARS).toBe(2 * 1024 * 1024);
        expect(MIN_PACK_ITEMS).toBe(3);
        expect(MAX_PACK_ITEMS).toBe(60);
        expect(FORBIDDEN_PACK_KEYS).toEqual(expect.arrayContaining(['apiKey', 'studentName', 'email', 'phone', 'schoolId', 'classroomId', 'password', 'token']));
    });
});

describe('validateUnitPack', () => {
    test('accepts a well-formed reviewed pack and round-trips it through JSON', () => {
        const built = buildReviewedUnitPack({
            packId: 'lost-clockwork-library',
            title: 'Lost Clockwork Library',
            items: Object.values(ITEM_FIXTURES)
        });

        const parsed = parseUnitPackJson(serializeUnitPack(built));
        expect(parsed.valid).toBe(true);
        expect(parsed.errors).toEqual([]);
        expect(parsed.quarantined).toEqual([]);
        expect(parsed.pack).toEqual(built);
        expect(parsed.pack?.items.map((entry) => entry.id)).toEqual(Object.keys(ITEM_FIXTURES));
    });

    test('normalises measurement items with zero support, probe stage, and transfer distance defaults', () => {
        const { pack: valid } = validateUnitPack(pack({}, ['visit-past-practice', 'visit-past-probe', 'read-park-transfer']));
        expect(valid?.items[0]).toEqual(expect.objectContaining({ assessmentRole: 'practice', supportLevel: 1, attemptKind: 'practice', transferDistance: 'same-context', probeStage: undefined }));
        expect(valid?.items[1]).toEqual(expect.objectContaining({ assessmentRole: 'delayed-probe', supportLevel: 0, attemptKind: 'review', probeStage: 'day-1', reviewerStatus: 'system-reviewed' }));
        expect(valid?.items[2]).toEqual(expect.objectContaining({ assessmentRole: 'transfer', supportLevel: 0, attemptKind: 'transfer', transferDistance: 'near', reviewerStatus: 'educator-approved' }));
    });

    test('rejects non-objects, wrong format/version, missing identity, and non-array items', () => {
        expect(validateUnitPack(null).errors).toEqual(['not-an-object']);
        expect(validateUnitPack([]).errors).toEqual(['not-an-object']);
        expect(validateUnitPack(pack({ format: 'other' })).errors).toContain('unsupported-format');
        expect(validateUnitPack(pack({ version: 2 })).errors).toContain('unsupported-version');
        expect(validateUnitPack(pack({ packId: 'Not A Slug!' })).errors).toContain('invalid-pack-id');
        expect(validateUnitPack(pack({ title: '   ' })).errors).toContain('invalid-title');
        expect(validateUnitPack(pack({ items: 'nope' })).errors).toContain('items-not-an-array');
        expect(validateUnitPack(pack({ reviewerStatus: 'rejected' })).errors).toContain('invalid-pack-reviewer-status');
    });

    test('enforces the item count bounds', () => {
        expect(validateUnitPack(pack({}, ['visit-past-practice', 'read-rain-inference'])).errors).toContain('too-few-items:2');
        const tooMany = Array.from({ length: MAX_PACK_ITEMS + 1 }, (_, index) => item({ id: `item-${index}`, contextId: `ctx-${index}` }));
        expect(validateUnitPack(pack({ items: tooMany })).errors).toContain(`too-many-items:${MAX_PACK_ITEMS + 1}`);
    });

    test('rejects any pack carrying PII or secret keys, at any depth and regardless of key casing', () => {
        expect(validateUnitPack(pack({ apiKey: 'sk-sentinel-key' })).errors[0]).toMatch(/^forbidden-key:apiKey@\$$/);
        expect(validateUnitPack(pack({}, ['visit-past-practice', 'read-rain-inference', 'walks-present-practice'])).valid).toBe(true);

        const nestedPii = pack({ items: [item({ studentName: 'SENTINEL_STUDENT_NAME' }), ITEM_FIXTURES['read-rain-inference'], ITEM_FIXTURES['walks-present-practice']] });
        const nested = validateUnitPack(nestedPii);
        expect(nested.valid).toBe(false);
        expect(nested.errors[0]).toMatch(/^forbidden-key:studentName@\$.items\[0\]$/);

        const snakeCase = validateUnitPack(pack({ items: [ITEM_FIXTURES['visit-past-practice'], ITEM_FIXTURES['read-rain-inference'], item({ api_key: 'x', contextId: 'c3' })] }));
        expect(snakeCase.errors[0]).toMatch(/^forbidden-key:api_key@\$.items\[2\]$/);

        const deepToken = validateUnitPack(pack({ items: [item({ interactionPayload: { kind: 'listen-first', spokenText: 'Hi.', transcriptHint: 'Hi.', hideTextByDefault: true, token: 'leak' } }), ITEM_FIXTURES['read-rain-inference'], ITEM_FIXTURES['walks-present-practice']] }));
        expect(deepToken.errors[0]).toMatch(/^forbidden-key:token@\$.items\[0\]\.interactionPayload$/);
    });

    test('rejects the whole pack when a delayed-probe or transfer item is unreviewed, but accepts reviewed measurement items', () => {
        const unreviewed = validateUnitPack(pack({}, ['visit-past-practice', item({ ...ITEM_FIXTURES['visit-past-probe'], reviewerStatus: 'unreviewed' }), 'walks-present-practice']));
        expect(unreviewed.valid).toBe(false);
        expect(unreviewed.errors).toEqual(['unreviewed-measurement-item:1:visit-past-probe']);

        const inherited = validateUnitPack(pack({}, ['visit-past-practice', item({ ...ITEM_FIXTURES['visit-past-probe'], reviewerStatus: undefined }), 'walks-present-practice']));
        // Inherits the pack-level educator-edited status, which counts as reviewed.
        expect(inherited.valid).toBe(true);

        for (const status of ['system-reviewed', 'educator-approved', 'educator-edited']) {
            const reviewed = validateUnitPack(pack({}, ['visit-past-practice', item({ ...ITEM_FIXTURES['visit-past-probe'], reviewerStatus: status }), 'walks-present-practice']));
            expect(reviewed.valid).toBe(true);
        }
    });

    test('quarantines items with unknown objectives while keeping the rest of the pack usable', () => {
        const result = validateUnitPack(pack({ items: [item(), item({ id: 'mystery-item', learningObjectiveId: 'subjunctive_mood', contextId: 'c2' }), ITEM_FIXTURES['read-rain-inference'], ITEM_FIXTURES['walks-present-practice']] }));

        expect(result.valid).toBe(true);
        expect(result.quarantined).toEqual([{ index: 1, itemId: 'mystery-item', reason: 'unknown-objective' }]);
        expect(result.pack?.items.map((entry) => entry.id)).toEqual(['visit-past-practice', 'read-rain-inference', 'walks-present-practice']);
        expect(JSON.stringify(result.pack)).not.toContain('mystery-item');
    });

    test('becomes invalid when quarantines push the pack below the minimum item count', () => {
        const result = validateUnitPack(pack({ items: [item(), item({ id: 'mystery-item', learningObjectiveId: 'nope', contextId: 'c2' }), item({ id: 'another-mystery', learningObjectiveId: 'nope', contextId: 'c3' })] }));
        expect(result.valid).toBe(false);
        expect(result.errors).toContain('too-few-valid-items:1');
        expect(result.quarantined).toHaveLength(2);
    });

    test('drops a malformed interaction payload gracefully and keeps the item as a standard question', () => {
        const result = validateUnitPack(pack({ items: [
            item({ interactionPayload: { kind: 'spot-fix', tokens: ['Yesterday', 'Mia'], bugIndex: 0, correctFix: 'x', fixOptions: ['x'] } }),
            ITEM_FIXTURES['read-rain-inference'],
            ITEM_FIXTURES['walks-present-practice']
        ] }));

        expect(result.valid).toBe(true);
        expect(result.quarantined).toEqual([]);
        expect(result.pack?.items[0].interactionPayload).toBeUndefined();
        expect(result.warnings).toEqual(['item visit-past-practice: malformed interactionPayload dropped']);
    });

    test('keeps a valid interaction payload and the gremlin tag', () => {
        const result = validateUnitPack(pack({ items: [
            item({
                questionMode: 'typing',
                gremlinId: 'clock-thief',
                interactionPayload: { kind: 'spot-fix', tokens: ['Yesterday', 'Mia', 'visit', 'the', 'library', '.'], bugIndex: 2, correctFix: 'visited', fixOptions: ['visited', 'visits', 'visit'], clueIndex: 0 }
            }),
            ITEM_FIXTURES['read-rain-inference'],
            ITEM_FIXTURES['walks-present-practice']
        ] }));
        expect(result.valid).toBe(true);
        expect(result.pack?.items[0].interactionPayload?.kind).toBe('spot-fix');
        expect(result.pack?.items[0].gremlinId).toBe('clock-thief');
    });

    test('quarantines broken answer keys, leaking grammar stems, duplicate ids, and runtime-only roles', () => {
        const result = validateUnitPack(pack({ items: [
            ITEM_FIXTURES['visit-past-practice'],
            item({ id: 'bad-key', correctAnswer: 'visits', contextId: 'c1' }),
            item({ id: 'leaky', question: 'Read: "Yesterday, Mia visited the library." Complete: Mia ___ the library.', contextId: 'c2' }),
            item({ id: 'visit-past-practice', contextId: 'dup-but-different-context' }),
            item({ id: 'runtime-role', assessmentRole: 'immediate-repair', contextId: 'c4' }),
            ITEM_FIXTURES['read-rain-inference'],
            ITEM_FIXTURES['walks-present-practice']
        ] }));

        expect(result.valid).toBe(true);
        expect(result.quarantined).toEqual([
            { index: 1, itemId: 'bad-key', reason: 'answer-key-mismatch' },
            { index: 2, itemId: 'leaky', reason: 'answer-leaking-stem' },
            { index: 3, itemId: 'visit-past-practice', reason: 'duplicate-item-id' },
            { index: 4, itemId: 'runtime-role', reason: 'invalid-assessment-role' }
        ]);
        expect(result.pack?.items.map((entry) => entry.id)).toEqual(['visit-past-practice', 'read-rain-inference', 'walks-present-practice']);
    });

    test('quarantines malformed items, bad option sets, and rejected reviewer status', () => {
        const result = validateUnitPack(pack({ items: [
            'not an object',
            item({ id: 'bad-options', options: ['visited', 'visited', 'visit', 'visiting'], contextId: 'c1' }),
            item({ id: 'three-options', options: ['visited', 'visits', 'visit'], contextId: 'c2' }),
            item({ id: 'rejected', reviewerStatus: 'rejected', contextId: 'c5' }),
            ITEM_FIXTURES['read-rain-inference'],
            ITEM_FIXTURES['walks-present-practice'],
            ITEM_FIXTURES['visit-past-probe']
        ] }));
        expect(result.valid).toBe(true);
        expect(result.quarantined.map((entry) => entry.reason)).toEqual(['malformed-item', 'invalid-options', 'invalid-options', 'invalid-reviewer-status']);
    });

    test('warns instead of quarantining when two mechanics share one context', () => {
        const shared = pack({ items: [item(), item({ id: 'visit-past-build', questionMode: 'typing', contextId: 'family_past_regular_visited_context_1' }), ITEM_FIXTURES['read-rain-inference']] });
        const result = validateUnitPack(shared);
        expect(result.valid).toBe(true);
        expect(result.quarantined).toEqual([]);
        expect(result.warnings[0]).toMatch(/shares contextId/);
    });

    test('strips unknown top-level and item-level keys from the valid pack', () => {
        const result = validateUnitPack(pack({ extraTopLevel: 'x', items: [item({ extraItemKey: 'y' }), ITEM_FIXTURES['read-rain-inference'], ITEM_FIXTURES['walks-present-practice']] }));
        expect(result.valid).toBe(true);
        expect(result.pack).not.toHaveProperty('extraTopLevel');
        expect(result.pack?.items[0]).not.toHaveProperty('extraItemKey');
    });

    describe('distractorFeedback (diagnostic coaching per wrong option)', () => {
        const coachedItem = item({
            id: 'went-past-practice',
            question: 'Yesterday, Mia ___ (go) up the clock tower stairs. Choose the correct past-tense verb.',
            options: ['went', 'go', 'goes', 'goed'],
            correctIndex: 0,
            correctAnswer: 'went',
            explanation: 'Yesterday signals the past, and go is a shape-shifter: its past form is went.',
            sourceContextSpan: 'Yesterday, Mia went up the clock tower stairs.',
            contextId: 'family_past_irregular_went_context_1',
            distractorFeedback: {
                goed: { causeTag: 'distractor_trap', tip: 'Go never takes -ed; its past form is a whole new word.', tipZh: 'go 从不加 -ed；它的过去式是一个全新的词。' },
                go: { tip: 'Go is the base form; Yesterday asks for the past.' },
                goes: { tip: 'Goes is a present habit form; Yesterday points to a finished trip.' }
            }
        });

        test('round-trips a valid map through buildReviewedUnitPack, parseUnitPackJson, and unitPackToMonsters', () => {
            const built = buildReviewedUnitPack({ packId: 'coached-pack', title: 'Coached', items: [coachedItem, ITEM_FIXTURES['read-rain-inference'], ITEM_FIXTURES['walks-present-practice']] });
            expect(built.items[0].distractorFeedback).toEqual(coachedItem.distractorFeedback);

            const parsed = parseUnitPackJson(serializeUnitPack(built));
            expect(parsed.valid).toBe(true);
            expect(parsed.warnings).toEqual([]);
            expect(parsed.pack?.items[0].distractorFeedback).toEqual(coachedItem.distractorFeedback);

            const [monster] = unitPackToMonsters(built);
            expect(monster.distractorFeedback).toEqual(coachedItem.distractorFeedback);
            expect(Object.keys(monster.distractorFeedback as object).sort()).toEqual(['go', 'goed', 'goes']);
            expect(monster.distractorFeedback).not.toHaveProperty('went');

            // Items without coaching keep the field absent instead of an empty map.
            const uncoached = unitPackToMonsters(built)[1];
            expect(uncoached.distractorFeedback).toBeUndefined();
        });

        test('drops entries on the correct answer or a non-option with a warning and keeps the rest of the item valid', () => {
            const result = validateUnitPack(pack({ items: [
                { ...item(), distractorFeedback: {
                    visited: { tip: 'This is the answer, not a trap.' },
                    going: { tip: 'Not an option here.' },
                    visits: { causeTag: 'tense_confusion', tip: 'Visits is a present habit form; Yesterday points to the past.' },
                    VISITING: { tip: 'Visiting shows an action happening now.' }
                } },
                ITEM_FIXTURES['read-rain-inference'],
                ITEM_FIXTURES['walks-present-practice']
            ] }));

            expect(result.valid).toBe(true);
            expect(result.quarantined).toEqual([]);
            expect(result.warnings).toEqual([
                'item visit-past-practice: distractorFeedback["visited"]: matches the correct answer; dropped',
                'item visit-past-practice: distractorFeedback["going"]: not a wrong option; dropped'
            ]);
            // Keys are canonical option text, whatever casing the author used.
            expect(result.pack?.items[0].distractorFeedback).toEqual({
                visits: { causeTag: 'tense_confusion', tip: 'Visits is a present habit form; Yesterday points to the past.' },
                visiting: { tip: 'Visiting shows an action happening now.' }
            });
        });

        test('strips unknown entry fields and bounds text, never letting extra keys ride along', () => {
            const result = validateUnitPack(pack({ items: [
                { ...item(), distractorFeedback: {
                    visits: { tip: 'Visits is a present habit form.', authorNote: 'internal', tipZh: 'x'.repeat(300), causeTag: 'Tense  Confusion' },
                    visit: 'not an object',
                    visiting: { tip: '   ' }
                } },
                ITEM_FIXTURES['read-rain-inference'],
                ITEM_FIXTURES['walks-present-practice']
            ] }));

            expect(result.valid).toBe(true);
            const serialized = JSON.stringify(result.pack?.items[0].distractorFeedback);
            expect(serialized).not.toContain('internal');
            expect(result.pack?.items[0].distractorFeedback).toEqual({
                visits: { tip: 'Visits is a present habit form.', causeTag: 'tense_confusion', tipZh: 'x'.repeat(240) }
            });
            expect(result.warnings).toEqual([
                'item visit-past-practice: distractorFeedback["visits"]: tipZh truncated to 240 chars',
                'item visit-past-practice: distractorFeedback["visit"]: entry is not an object; dropped',
                'item visit-past-practice: distractorFeedback["visiting"]: missing tip; dropped'
            ]);
        });

        test('a PII-looking key planted inside a coaching entry rejects the whole pack like anywhere else', () => {
            const result = validateUnitPack(pack({ items: [
                { ...item(), distractorFeedback: { visits: { tip: 'Visits is a present habit form.', realName: 'SENTINEL_REAL_NAME' } } },
                ITEM_FIXTURES['read-rain-inference'],
                ITEM_FIXTURES['walks-present-practice']
            ] }));

            expect(result.valid).toBe(false);
            expect(result.errors).toEqual(['forbidden-key:realName@$.items[0].distractorFeedback.visits']);
            expect(result.pack).toBeUndefined();
        });

        test('a completely unusable map degrades to no coaching at all without invalidating the item', () => {
            const result = validateUnitPack(pack({ items: [
                { ...item(), distractorFeedback: { visited: { tip: 'answer' }, nope: { tip: 'bogus' } } },
                ITEM_FIXTURES['read-rain-inference'],
                ITEM_FIXTURES['walks-present-practice']
            ] }));
            expect(result.valid).toBe(true);
            expect(result.pack?.items[0].distractorFeedback).toBeUndefined();
            expect(result.warnings).toHaveLength(2);
        });
    });
});

describe('parseUnitPackJson', () => {
    test('rejects oversized payloads before parsing', () => {
        const huge = 'x'.repeat(MAX_UNIT_PACK_JSON_CHARS + 1);
        const result = parseUnitPackJson(huge);
        expect(result.valid).toBe(false);
        expect(result.errors).toEqual([`too-large:${MAX_UNIT_PACK_JSON_CHARS + 1}`]);
    });

    test('rejects invalid JSON and non-strings with a precise error', () => {
        expect(parseUnitPackJson('{ not json').errors).toEqual(['invalid-json']);
        expect(parseUnitPackJson('null').errors).toEqual(['not-an-object']);
        expect(parseUnitPackJson(42 as unknown as string).errors).toEqual(['not-a-string']);
    });

    test('accepts a pack exactly at the size limit boundary structure', () => {
        const json = serializeUnitPack(buildReviewedUnitPack({ packId: 'size-limit-pack', title: 'T', items: [item(), ITEM_FIXTURES['read-rain-inference'], ITEM_FIXTURES['walks-present-practice']] }));
        expect(json.length).toBeLessThan(MAX_UNIT_PACK_JSON_CHARS);
        expect(parseUnitPackJson(json).valid).toBe(true);
    });
});

describe('buildReviewedUnitPack', () => {
    test('stamps format, version, reviewer status, and timestamp', () => {
        const built = buildReviewedUnitPack({
            packId: 'teacher-pack',
            title: 'My Pack',
            reviewerStatus: 'educator-approved',
            createdAt: '2026-12-02T00:00:00.000Z',
            items: [item(), ITEM_FIXTURES['read-rain-inference'], ITEM_FIXTURES['walks-present-practice']]
        });
        expect(built).toEqual(expect.objectContaining({
            format: UNIT_PACK_FORMAT,
            version: UNIT_PACK_VERSION,
            packId: 'teacher-pack',
            reviewerStatus: 'educator-approved',
            createdAt: '2026-12-02T00:00:00.000Z'
        }));
    });

    test('throws a UnitPackValidationError carrying the full result when invalid', () => {
        let caught: unknown;
        try {
            buildReviewedUnitPack({ packId: 'bad', title: 'Bad', items: [item()] });
        } catch (error) {
            caught = error;
        }
        expect(caught).toBeInstanceOf(UnitPackValidationError);
        const validation = (caught as UnitPackValidationError).result;
        expect(validation.valid).toBe(false);
        expect(validation.errors).toEqual(['too-few-items:1']);
    });
});

describe('unitPackToMonsters', () => {
    test('produces deterministic, positive numeric ids and complete evidence metadata', () => {
        const built = buildReviewedUnitPack({ packId: 'lost-clockwork-library', title: 'P', createdAt: '2026-12-02T00:00:00.000Z', items: Object.values(ITEM_FIXTURES) });
        const monsters = unitPackToMonsters(built);

        expect(monsters).toHaveLength(5);
        monsters.forEach((monster) => {
            expect(Number.isInteger(monster.id)).toBe(true);
            expect(monster.id).toBeGreaterThan(0);
            expect(monster.id).toBe(stableItemId('lost-clockwork-library', (monster as { packItemId: string }).packItemId));
            expect(monster.options[monster.correct_index]).toBe(monster.correctAnswer);
            expect(monster.objectiveClassificationStatus).toBe('canonical');
            expect(monster.reviewerStatus).toBeTruthy();
            expect(monster.sourceContextSpan).toBeTruthy();
            expect((monster as { contentPackId: string }).contentPackId).toBe('lost-clockwork-library');
        });
        expect(new Set(monsters.map((monster) => monster.id)).size).toBe(monsters.length);
        expect(monsters.find((monster) => (monster as { packItemId: string }).packItemId === 'visit-past-probe')).toEqual(expect.objectContaining({
            assessmentRole: 'delayed-probe',
            supportLevel: 0,
            probeStage: 'day-1'
        }));
    });

    test('stableItemId is deterministic and avoids zero', () => {
        expect(stableItemId('p', 'a')).toBe(stableItemId('p', 'a'));
        expect(stableItemId('p', 'a')).not.toBe(stableItemId('p', 'b'));
        expect(stableItemId('', '')).toBeGreaterThan(0);
    });

    test('locks each reviewed objective with an aligned task contract so generic mechanic stems are never re-inferred', () => {
        const packItems = pack({ items: [
            item({ id: 'generic-spot-fix', questionMode: 'typing', question: 'One word is wrong. Tap the word that needs fixing, then choose the right word.', contextId: 'c1', interactionPayload: { kind: 'spot-fix', tokens: ['Yesterday', 'Mia', 'visit', 'the', 'library', '.'], bugIndex: 2, correctFix: 'visited', fixOptions: ['visited', 'visits', 'visit', 'visiting'], clueIndex: 0 } }),
            item({ id: 'generic-build', questionMode: 'typing', question: 'Put the word tiles in order to rebuild the sentence.', contextId: 'c2', learningObjectiveId: 'present_simple', correctAnswer: 'walks', options: ['walks', 'walk', 'walked', 'walking'], interactionPayload: { kind: 'sentence-build', tiles: ['walks', 'Mia', 'Every', 'morning', '.'], correctOrder: ['Every', 'morning', 'Mia', 'walks', '.'] } }),
            ITEM_FIXTURES['read-rain-inference']
        ] });
        const built = buildReviewedUnitPack({ ...packItems, reviewerStatus: 'system-reviewed' } as BuildReviewedUnitPackInput);

        unitPackToMonsters(built).forEach((monster) => {
            expect(monster.learningTask).toEqual(expect.objectContaining({ schemaVersion: 1, measurementEligibility: 'objective-evidence' }));
            expect(validateLearningTaskContract(monster)).toEqual({ accepted: true, reasons: [] });
            expect(isObjectiveAlignedTask(monster)).toBe(true);
            // Without the contract the store would infer `vocab_context_meaning` from the word "word".
            expect(canonicalizeObjectiveForQuestion({ suggestedObjectiveId: monster.learningObjectiveId, skillTag: monster.skillTag, type: monster.type, question: monster.question, sourceContextSpan: monster.sourceContextSpan, learningTask: monster.learningTask }).objectiveId).toBe(monster.learningObjectiveId);
            expect(applyLearningMetadataForSource(monster, 'battle').learningObjectiveId).toBe(monster.learningObjectiveId);
        });

        const spotFix = unitPackToMonsters(built).find((monster) => (monster as { packItemId: string }).packItemId === 'generic-spot-fix')!;
        expect(spotFix.learningTask).toEqual(expect.objectContaining({ targetFacet: 'grammar-form', cognitiveAction: 'transform-form', contextRelation: 'same-source', encounterRole: 'skirmish' }));
        const build = unitPackToMonsters(built).find((monster) => (monster as { packItemId: string }).packItemId === 'generic-build')!;
        expect(build.learningTask).toEqual(expect.objectContaining({ targetFacet: 'grammar-form', cognitiveAction: 'transform-form' }));
        const inference = unitPackToMonsters(built).find((monster) => (monster as { packItemId: string }).packItemId === 'read-rain-inference')!;
        expect(inference.learningTask).toEqual(expect.objectContaining({ targetFacet: 'reading-inference', cognitiveAction: 'infer' }));
    });

    test('gives measurement items changed-context relations and matching encounter roles', () => {
        const monsters = unitPackToMonsters(buildReviewedUnitPack({ packId: 'roles-pack', title: 'Roles', items: [ITEM_FIXTURES['visit-past-probe'], ITEM_FIXTURES['read-park-transfer'], ITEM_FIXTURES['walks-present-practice']] }));
        const byId = new Map(monsters.map((monster) => [(monster as { packItemId: string }).packItemId, monster]));
        expect(byId.get('visit-past-probe')?.learningTask).toEqual(expect.objectContaining({ contextRelation: 'varied-source', encounterRole: 'scout' }));
        expect(byId.get('read-park-transfer')?.learningTask).toEqual(expect.objectContaining({ contextRelation: 'novel-source', encounterRole: 'boss' }));
        expect(byId.get('walks-present-practice')?.learningTask).toEqual(expect.objectContaining({ contextRelation: 'same-source', encounterRole: 'skirmish' }));
        monsters.forEach((monster) => expect(validateLearningTaskContract(monster).accepted).toBe(true));
    });

    describe('selectSessionItems', () => {
        const session = selectSessionItems(GOLDEN_UNIT_PACK.items.filter((item) => item.assessmentRole === 'practice'), 10);

        test('takes at most one item per content family so a target is never re-exposed in one sitting', () => {
            expect(session).toHaveLength(10);
            expect(new Set(session.map((item) => item.itemFamilyId)).size).toBe(10);
            expect(session.every((item) => item.assessmentRole === 'practice')).toBe(true);
        });

        test('spreads the four mechanics before repeating one, then stays deterministic', () => {
            const kinds = session.map((item) => item.interactionPayload?.kind);
            expect(new Set(kinds.slice(0, 4)).size).toBe(4);
            const counts = kinds.reduce((acc: Record<string, number>, kind) => {
                acc[kind ?? 'standard'] = (acc[kind ?? 'standard'] ?? 0) + 1;
                return acc;
            }, {});
            // 12 practice families for 10 slots: the two irregular-past Spot & Fix families (go -> went,
            // see -> saw) now take seats, so the showcase session carries 4 spot-fix + 3 evidence items
            // (the reading-inference evidence family is the one that drops out of a 10-item session).
            expect(counts).toEqual({ 'evidence-highlight': 3, 'spot-fix': 4, 'sentence-build': 2, 'listen-first': 1 });
            expect(session.map((item) => item.id)).toEqual(expect.arrayContaining(['past-went-spot-fix', 'past-saw-spot-fix']));
            expect(session.map((item) => item.id)).not.toContain('past-went-transfer');
            expect(selectSessionItems(GOLDEN_UNIT_PACK.items.filter((item) => item.assessmentRole === 'practice'), 10).map((item) => item.id))
                .toEqual(session.map((item) => item.id));
            // With room for every family (12) the reading-inference evidence item returns as well.
            const full = selectSessionItems(GOLDEN_UNIT_PACK.items.filter((item) => item.assessmentRole === 'practice'), 12);
            expect(full).toHaveLength(12);
            expect(full.map((item) => item.id)).toEqual(expect.arrayContaining(['infer-passage-evidence', 'past-went-spot-fix', 'past-saw-spot-fix']));
        });

        test('respects the limit and tolerates empty input', () => {
            expect(selectSessionItems(GOLDEN_UNIT_PACK.items, 0)).toEqual([]);
            expect(selectSessionItems([], 10)).toEqual([]);
            expect(selectSessionItems(GOLDEN_UNIT_PACK.items, 3)).toHaveLength(3);
        });
    });
});

describe('grammar stem leakage guard reuses the T01 detector', () => {
    test('flags a stem that prints the inflected answer and passes a base-form stem', () => {
        expect(questionStemLeaksAnswer('Read: "Yesterday, Mia visited the library." Complete: Mia ___ the library.', 'visited')).toBe(true);
        expect(questionStemLeaksAnswer('Yesterday, Mia ___ (visit) the library.', 'visited')).toBe(false);
    });
});

describe('unit pack session classification (Pedagogy V2 / P08)', () => {
    const packMonsters = unitPackToMonsters(GOLDEN_UNIT_PACK);

    test('hasUnitPackProvenance is true only for questions born from a Reviewed Unit Pack', () => {
        expect(hasUnitPackProvenance(packMonsters[0])).toBe(true);
        expect(hasUnitPackProvenance({ ...packMonsters[0], packItemId: undefined } as Monster)).toBe(false);
        // An explicit packId (teacher pack launch path) counts as provenance too.
        expect(hasUnitPackProvenance({ ...packMonsters[0], packItemId: undefined, packId: 'teacher-pack' } as Monster)).toBe(true);
        expect(hasUnitPackProvenance(applyLearningMetadataForSource({ ...packMonsters[0], packItemId: undefined } as Monster, 'battle'))).toBe(false);
    });

    test('classifies a free-play pack session and keeps it a pack session after repairs are queued', () => {
        const session = packMonsters.slice(0, 3);
        expect(isUnitPackSession(session, false)).toBe(true);
        // Immediate repairs are rebuilt without pack fields; the authored items keep the session classified.
        const repair = applyLearningMetadataForSource({ ...session[0], packItemId: undefined, id: 1_000_001, isImmediateRepair: true } as Monster, 'battle');
        expect(isUnitPackSession([session[0], repair, ...session.slice(1)], false)).toBe(true);
    });

    test('never classifies an Evidence Expedition node, even when its items come from a pack', () => {
        expect(isUnitPackSession(packMonsters, true)).toBe(false);
    });

    test('a standard mission stays standard when a Twin Verification Check from an active pack is scheduled mid-session', () => {
        const standard = [
            applyLearningMetadataForSource({ ...packMonsters[0], packItemId: undefined, contentPackId: undefined, contentPackVersion: undefined } as Monster, 'battle'),
            applyLearningMetadataForSource({ ...packMonsters[1], packItemId: undefined, contentPackId: undefined, contentPackVersion: undefined } as Monster, 'battle')
        ];
        expect(isUnitPackSession(standard, false)).toBe(false);

        const twin = { ...packMonsters[2], id: 2_000_001, isTwinRepairCheck: true, isImmediateRepair: false };
        expect(hasUnitPackProvenance(twin)).toBe(true);
        expect(isUnitPackSession([...standard, twin], false)).toBe(false);
    });

    test('controlled practice content alone is not a pack session', () => {
        expect(isUnitPackSession(getControlledPracticePool(), false)).toBe(false);
    });
});
