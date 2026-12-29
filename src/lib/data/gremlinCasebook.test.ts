import type { MistakeRecord } from '@/db/db';
import type { UnitPackMonster } from './unitPack';
import { GOLDEN_UNIT_PACK } from './goldenUnitPack';
import { WHISPERING_HARBOR_PACK, STARTER_UNIT_PACKS } from './starterUnitPacks';
import { GREMLINS, gremlinName, type GremlinId } from './gremlins';
import { GREMLIN_PRACTICE_ITEM_LIMIT } from './gremlinPractice';
import { lookupDistractorFeedback } from './distractorFeedback';
import {
    buildCasebookReviewContext,
    buildGremlinCounterAttackLaunch,
    buildSafeReviewMonsterFromMistake,
    classifyMistakeGremlin,
    cleanOptions,
    DEFAULT_REVIEW_EXPLANATION,
    findReviewedStarterItems,
    groupMistakesByGremlin,
    isPlaceholderOption,
    type CasebookReviewMonster
} from './gremlinCasebook';

/**
 * Gremlin Casebook data layer · Pedagogy V3 / Q05.
 *
 * Every fixture is synthetic and public-safe. The suite pins deterministic classification of all
 * six Gremlins (reviewed stem match, then the record's own signals, then `general`), grouping
 * order, the "never invent an option" contract of the review monster (zero `Option 1` junk, ever),
 * and a reviewed, zero-AI Counter-Attack session for every Gremlin.
 */

const goldenItem = (id: string) => {
    const item = GOLDEN_UNIT_PACK.items.find((candidate) => candidate.id === id);
    if (!item) throw new Error(`Golden Pack fixture missing: ${id}`);
    return item;
};

function record(overrides: Partial<MistakeRecord> = {}): MistakeRecord {
    return {
        id: 1,
        questionId: 101,
        questionText: 'Synthetic stem that matches no reviewed item.',
        wrongAnswer: 'visit',
        correctAnswer: 'visited',
        explanation: 'Yesterday signals the past.',
        timestamp: 1_000,
        ...overrides
    };
}

const ALL_MONSTER_TEXT = (monster: CasebookReviewMonster | null): string => JSON.stringify(monster);

describe('placeholder options', () => {
    test('recognises the legacy junk in any casing and never mistakes real options for it', () => {
        expect(isPlaceholderOption('Option 1')).toBe(true);
        expect(isPlaceholderOption('option 2')).toBe(true);
        expect(isPlaceholderOption(' Choice 3 ')).toBe(true);
        expect(isPlaceholderOption('Answer-4')).toBe(true);
        expect(isPlaceholderOption('visited')).toBe(false);
        expect(isPlaceholderOption('Option A')).toBe(false);
        expect(isPlaceholderOption('the glass key')).toBe(false);
        expect(isPlaceholderOption(undefined)).toBe(false);
    });

    test('cleanOptions drops blanks, placeholders, non-strings and duplicates while keeping authentic text', () => {
        expect(cleanOptions(['waters', ' Option 1 ', '', 'Water', 'option 2', 42, null, 'watering'])).toEqual(['waters', 'Water', 'watering']);
        expect(cleanOptions(undefined)).toEqual([]);
        expect(cleanOptions([])).toEqual([]);
    });
});

describe('classifyMistakeGremlin', () => {
    test('files every reviewed starter-chapter stem under the Gremlin that owns it', () => {
        const expectations: Array<[string, GremlinId]> = [
            ['past-visited-spot-fix', 'clock-thief'],
            ['present-walks-spot-fix', 'echo-skip'],
            ['prep-at-spot-fix', 'signpost'],
            ['pronoun-she-evidence', 'mirror-trick'],
            ['detail-owl-evidence', 'fog-clue'],
            ['infer-passage-evidence', 'fog-clue'],
            ['vocab-polished-listen', 'word-swap']
        ];
        expectations.forEach(([itemId, expected]) => {
            const item = goldenItem(itemId);
            const classified = classifyMistakeGremlin(record({
                questionText: item.question,
                correctAnswer: item.correctAnswer,
                wrongAnswer: item.options.find((option) => option !== item.correctAnswer) ?? 'visit',
                type: item.type,
                explanation: '',
                skillTag: undefined
            }));
            expect({ itemId, classified }).toEqual({ itemId, classified: expected });
        });
    });

    test('resolves a reviewed item without an authored gremlinId through its learning objective', () => {
        const probe = goldenItem('past-visited-day-1');
        expect(probe.gremlinId).toBeUndefined();
        expect(classifyMistakeGremlin(record({ questionText: `  ${probe.question}  ` }))).toBe('clock-thief');
    });

    test('matches reviewed stems case- and whitespace-insensitively', () => {
        const item = goldenItem('present-reads-spot-fix');
        const squashed = item.question.replace(/\s+/g, '  ').toUpperCase();
        expect(classifyMistakeGremlin(record({ questionText: squashed }))).toBe('echo-skip');
    });

    test('maps skill tags to the owning Gremlin', () => {
        const expectations: Array<[string, GremlinId]> = [
            ['past_tense:regular_ed', 'clock-thief'],
            ['past_tense', 'clock-thief'],
            ['present_simple:daily_watering', 'echo-skip'],
            ['preposition_time:at', 'signpost'],
            ['preposition_place:under', 'signpost'],
            ['pronoun_reference:he', 'mirror-trick'],
            ['reading_detail:location', 'fog-clue'],
            ['reading_inference:lanterns', 'fog-clue'],
            ['vocab_context:dew', 'word-swap']
        ];
        expectations.forEach(([skillTag, expected]) => {
            expect({ skillTag, classified: classifyMistakeGremlin(record({ skillTag, explanation: '' })) }).toEqual({ skillTag, classified: expected });
        });
    });

    test('honours the mentor cause tag before weaker signals', () => {
        const expectations: Array<[string, GremlinId]> = [
            ['tense_confusion', 'clock-thief'],
            ['preposition', 'signpost'],
            ['preposition_under', 'signpost'],
            ['pronoun_reference', 'mirror-trick'],
            ['inference_gap', 'fog-clue'],
            ['vocab_meaning', 'word-swap'],
            ['spelling_or_form', 'echo-skip']
        ];
        expectations.forEach(([mentorCauseTag, expected]) => {
            expect({ mentorCauseTag, classified: classifyMistakeGremlin(record({ mentorCauseTag, explanation: '' })) }).toEqual({ mentorCauseTag, classified: expected });
        });
        // `distractor_trap` is the -ed-on-a-shape-shifter trap, so it is filed under the Clock-Thief that owns it (P1-5).
        expect(classifyMistakeGremlin(record({ mentorCauseTag: 'distractor_trap', explanation: '' }))).toBe('clock-thief');
        // A tag no Gremlin owns invents no villain; the record falls through to its other signals.
        expect(classifyMistakeGremlin(record({ mentorCauseTag: 'some_random_tag', explanation: '' }))).toBe('general');
    });

    test('reads the explanation / mentor analysis keywords when no structured signal exists', () => {
        const expectations: Array<[string, GremlinId]> = [
            ['Nora is one person in a daily routine, so the verb needs an -s: waters.', 'echo-skip'],
            ['Use at before a clock time such as six o’clock, and opens for one thing in a routine.', 'signpost'],
            ['He points back to Sam, the person who polished the key and tucked it away.', 'mirror-trick'],
            ['A dark path plus two lanterns with checked oil are clues that Nora expects to walk back in the dark.', 'fog-clue'],
            ['The leaves were covered and the paths were wet, so dew means tiny drops of water.', 'word-swap'],
            ['Find is a shape-shifter and never takes -ed; its past form is found.', 'clock-thief']
        ];
        expectations.forEach(([explanation, expected]) => {
            expect({ explanation, classified: classifyMistakeGremlin(record({ explanation })) }).toEqual({ explanation, classified: expected });
        });
        expect(classifyMistakeGremlin(record({ explanation: '', mentorAnalysis: 'The learner did not use context clues to work out the meaning of the word.' }))).toBe('word-swap');
    });

    test('infers the objective from the stem text, bounded by the declared type', () => {
        expect(classifyMistakeGremlin(record({ explanation: '', type: 'grammar', questionText: 'Last week, Ana ___ (plant) a fern. Choose the past-tense verb.' }))).toBe('clock-thief');
        expect(classifyMistakeGremlin(record({ explanation: '', type: 'reading', questionText: 'Read the passage. What can you infer about the lantern?' }))).toBe('fog-clue');
    });

    test('a declared vocab type settles the only vocabulary Gremlin; reading follows the app\'s own detail inference; grammar alone stays general', () => {
        expect(classifyMistakeGremlin(record({ explanation: '', type: 'vocab' }))).toBe('word-swap');
        // The store canonicalises any declared reading stem as reading-for-detail; the Casebook mirrors it.
        expect(classifyMistakeGremlin(record({ explanation: '', type: 'reading' }))).toBe('fog-clue');
        expect(classifyMistakeGremlin(record({ explanation: '', type: 'grammar' }))).toBe('general');
    });

    test("falls back to 'general' only when truly unclassifiable", () => {
        // Ordinary prose ("went wrong") must not be mistaken for an irregular past form.
        expect(classifyMistakeGremlin(record({ explanation: 'Something went wrong.', skillTag: undefined }))).toBe('general');
        expect(classifyMistakeGremlin(record({ explanation: '', skillTag: 'grammar_core', type: 'grammar' }))).toBe('general');
        expect(classifyMistakeGremlin(record({ explanation: '' }))).toBe('general');
        expect(classifyMistakeGremlin(record({ explanation: 'The story never says the glasshouse is closed.' }))).toBe('fog-clue');
    });

    test('is deterministic and covers every Gremlin through the reviewed catalogue', () => {
        const sample = record({ questionText: goldenItem('prep-in-month-evidence').question });
        const first = classifyMistakeGremlin(sample);
        for (let round = 0; round < 5; round += 1) expect(classifyMistakeGremlin(sample)).toBe(first);

        const owners = new Set<GremlinId>();
        STARTER_UNIT_PACKS.forEach((meta) => meta.pack.items.forEach((item) => {
            const key = classifyMistakeGremlin(record({ questionText: item.question, correctAnswer: item.correctAnswer, explanation: '' }));
            if (key !== 'general') owners.add(key);
        }));
        expect(owners).toEqual(new Set(GREMLINS.map((gremlin) => gremlin.id)));
    });

    test('findReviewedStarterItems returns every reviewed item sharing a stem', () => {
        const hits = findReviewedStarterItems('Choose the sentence that is built correctly. Start with the time word.');
        expect(hits.map((hit) => hit.item.id).sort()).toEqual(['harbor-past-found-build', 'harbor-past-took-build', 'past-visited-build']);
        expect(findReviewedStarterItems('No such stem exists in any chapter.')).toEqual([]);
        expect(findReviewedStarterItems('')).toEqual([]);
    });
});

describe('groupMistakesByGremlin', () => {
    test('groups by Gremlin, newest group first, largest group on a tie, general always last', () => {
        const groups = groupMistakesByGremlin([
            record({ id: 1, questionText: goldenItem('past-visited-spot-fix').question, timestamp: 100 }),
            record({ id: 2, questionText: goldenItem('present-walks-spot-fix').question, timestamp: 300 }),
            record({ id: 3, questionText: goldenItem('past-played-spot-fix').question, timestamp: 50 }),
            record({ id: 4, explanation: 'Something went wrong.', timestamp: 999 }),
            record({ id: 5, questionText: goldenItem('prep-at-spot-fix').question, timestamp: 300 })
        ]);

        expect(groups.map((group) => group.key)).toEqual(['echo-skip', 'signpost', 'clock-thief', 'general']);
        // echo-skip (t=300, 1 record) vs signpost (t=300, 1 record): registry order breaks the tie.
        expect(groups[0].gremlin?.id).toBe('echo-skip');
        expect(groups[0].records.map((entry) => entry.id)).toEqual([2]);
        expect(groups[0].latestTimestamp).toBe(300);
        expect(groups[2].records.map((entry) => entry.id)).toEqual([1, 3]);
        expect(groups[2].latestTimestamp).toBe(100);
        expect(groups[3]).toMatchObject({ key: 'general', gremlin: null, latestTimestamp: 999 });
    });

    test('prefers the larger group when the latest timestamps tie', () => {
        const groups = groupMistakesByGremlin([
            record({ id: 1, questionText: goldenItem('past-visited-spot-fix').question, timestamp: 10 }),
            record({ id: 2, questionText: goldenItem('past-played-spot-fix').question, timestamp: 5 }),
            record({ id: 3, questionText: goldenItem('vocab-polished-listen').question, timestamp: 10 })
        ]);
        expect(groups.map((group) => group.key)).toEqual(['clock-thief', 'word-swap']);
    });

    test('sorts records inside a group newest first and keeps input order on equal timestamps', () => {
        const groups = groupMistakesByGremlin([
            record({ id: 1, skillTag: 'past_tense:x', timestamp: 1 }),
            record({ id: 2, skillTag: 'past_tense:y', timestamp: 9 }),
            record({ id: 3, skillTag: 'past_tense:z', timestamp: 9 })
        ]);
        expect(groups).toHaveLength(1);
        expect(groups[0].records.map((entry) => entry.id)).toEqual([2, 3, 1]);
    });

    test('returns nothing for no records and preserves the generic record type', () => {
        expect(groupMistakesByGremlin([])).toEqual([]);
        interface Tagged extends MistakeRecord { note: string }
        const tagged: Tagged[] = [{ ...record({ skillTag: 'vocab_context:dew' }), note: 'kept' }];
        const [group] = groupMistakesByGremlin(tagged);
        expect(group.key).toBe('word-swap');
        expect(group.records[0].note).toBe('kept');
    });
});

describe('buildSafeReviewMonsterFromMistake', () => {
    const revenge = {
        question: 'Last week, Sam ___ (plant) a silver fern. Choose the past-tense verb.',
        options: ['planted', 'plant', 'plants'],
        correct_index: 0,
        type: 'grammar' as const,
        explanation: 'Last week signals the past, so planted is the past form of plant.'
    };

    test('uses a valid revenge question as-is, normalising its key and preserving skill metadata', () => {
        const monster = buildSafeReviewMonsterFromMistake(record({ skillTag: 'past_tense:regular_planted', revengeQuestion: revenge }), 'ignored fallback');
        expect(monster).not.toBeNull();
        expect(monster!.question).toBe(revenge.question);
        expect(monster!.options).toEqual(['planted', 'plant', 'plants']);
        expect(monster!.correct_index).toBe(0);
        expect(monster!.correctAnswer).toBe('planted');
        expect(monster!.explanation).toBe(revenge.explanation);
        expect(monster!.skillTag).toBe('past_tense:regular_planted');
        expect(monster!.learningObjectiveId).toBe('past_tense_basic');
        expect(monster!.gremlinId).toBe('clock-thief');
        expect(monster!.questionMode).toBe('choice');
        expect(monster!.type).toBe('grammar');
    });

    test('repairs a revenge key that is out of range or points at a placeholder, and skips a revenge question nothing can key', () => {
        const outOfRange = buildSafeReviewMonsterFromMistake(record({ correctAnswer: 'planted', revengeQuestion: { ...revenge, correct_index: 7 } }), '');
        expect(outOfRange!.question).toBe(revenge.question);
        expect(outOfRange!.correct_index).toBe(0);
        expect(outOfRange!.correctAnswer).toBe('planted');

        const placeholderKey = buildSafeReviewMonsterFromMistake(record({
            correctAnswer: 'planted',
            revengeQuestion: { ...revenge, options: ['Option 1', 'planted', 'Option 2', 'plant'], correct_index: 0 }
        }), '');
        expect(placeholderKey!.options).toEqual(['planted', 'plant']);
        expect(placeholderKey!.correct_index).toBe(0);
        expect(placeholderKey!.correctAnswer).toBe('planted');

        // Neither the authored key nor the record's answer (visited) names a revenge option: the
        // revenge question is unusable and the record replays as free recall instead.
        const unkeyable = buildSafeReviewMonsterFromMistake(record({ correctAnswer: 'visited', revengeQuestion: { ...revenge, correct_index: 7 } }), '');
        expect(unkeyable!.question).not.toBe(revenge.question);
        expect(unkeyable!.questionMode).toBe('typing');
        expect(unkeyable!.options).toEqual(['visited']);
    });

    test('falls past a revenge question that is nothing but placeholders', () => {
        const monster = buildSafeReviewMonsterFromMistake(record({
            options: ['Option 1', 'Option 2', 'Option 3', 'Option 4'],
            revengeQuestion: { question: 'Synthetic revenge stem', options: ['Option 1', 'Option 2'], correct_index: 0 }
        }), '');
        expect(ALL_MONSTER_TEXT(monster)).not.toMatch(/Option \d/);
        expect(monster!.questionMode).toBe('typing');
        expect(monster!.options).toEqual(['visited']);
    });

    test('uses the record options when two authentic ones contain the answer, ignoring junk padding and a wrong legacy key', () => {
        const monster = buildSafeReviewMonsterFromMistake(record({
            options: ['waters', 'water', 'Option 1', 'Option 2'],
            correctAnswer: 'waters',
            correctIndex: 1,
            type: 'grammar',
            skillTag: 'present_simple:daily_watering'
        }), 'Nora is one person, so waters fits.');
        expect(monster!.options).toEqual(['waters', 'water']);
        expect(monster!.correct_index).toBe(0);
        expect(monster!.correctAnswer).toBe('waters');
        expect(monster!.explanation).toBe('Nora is one person, so waters fits.');
        expect(monster!.gremlinId).toBe('echo-skip');
        expect(monster!.questionMode).toBe('choice');
        // Nothing is invented for a stem no reviewed item shares.
        expect(monster!.distractorFeedback).toBeUndefined();
    });

    test('a battle record that keeps its own options still gets the reviewed item\'s coaching for the very option the learner picked', () => {
        // The production shape (answerLearningEvidence.ts): a reviewed stem with the item's own options and key.
        const item = goldenItem('past-went-spot-fix');
        const monster = buildSafeReviewMonsterFromMistake(record({
            questionText: item.question,
            wrongAnswer: 'goed',
            correctAnswer: item.correctAnswer,
            options: [...item.options],
            correctIndex: 0,
            type: 'grammar',
            skillTag: item.skillTag
        }), 'The record\'s own explanation wins for the practice card.');

        expect(monster!.options).toEqual(item.options);
        expect(monster!.correct_index).toBe(0);
        expect(monster!.explanation).toBe('The record\'s own explanation wins for the practice card.');
        expect(monster!.questionMode).toBe('choice');
        expect(monster!.gremlinId).toBe('clock-thief');
        // The authored Trap cue for `goed`, exactly as the reviewed item wrote it.
        expect(lookupDistractorFeedback(monster!.distractorFeedback, 'goed', 'en')?.tip).toBe(item.distractorFeedback!.goed.tip);
        expect(lookupDistractorFeedback(monster!.distractorFeedback, 'Goed', 'en')?.causeTag).toBe('distractor_trap');
        expect(lookupDistractorFeedback(monster!.distractorFeedback, 'goed', 'zh')?.tip).toBe(item.distractorFeedback!.goed.tipZh);
        // Never for the correct answer, and nothing for an option the learner was not shown.
        expect(lookupDistractorFeedback(monster!.distractorFeedback, 'went', 'en')).toBeNull();
        expect(lookupDistractorFeedback(monster!.distractorFeedback, 'seed', 'en')).toBeNull();
    });

    test('re-keys the reviewed coaching to the options the record actually kept, and invents none for an unknown stem', () => {
        const item = goldenItem('past-went-spot-fix');
        // Only `went` and `goed` survived on this card: the coaching for `go` / `goes` must not ride along.
        const narrowed = buildSafeReviewMonsterFromMistake(record({
            questionText: item.question,
            wrongAnswer: 'goed',
            correctAnswer: 'went',
            options: ['goed', 'Option 1', 'WENT'],
            type: 'grammar'
        }), 'fallback');
        expect(narrowed!.options).toEqual(['goed', 'WENT']);
        expect(Object.keys(narrowed!.distractorFeedback ?? {})).toEqual(['goed']);
        expect(lookupDistractorFeedback(narrowed!.distractorFeedback, 'goed', 'en')?.tip).toBe(item.distractorFeedback!.goed.tip);

        // A stem that is not a reviewed item's, with real options: still no coaching, nothing made up.
        const unknown = buildSafeReviewMonsterFromMistake(record({
            options: ['visited', 'visit'],
            correctIndex: 0,
            type: 'grammar'
        }), 'fallback');
        expect(unknown!.options).toEqual(['visited', 'visit']);
        expect(lookupDistractorFeedback(unknown!.distractorFeedback, 'visit', 'en')).toBeNull();
    });

    test('borrows the reviewed starter-chapter item when the record has no usable options', () => {
        const item = goldenItem('past-visited-spot-fix');
        const monster = buildSafeReviewMonsterFromMistake(record({
            questionText: item.question,
            correctAnswer: item.correctAnswer,
            wrongAnswer: 'visit',
            options: undefined,
            type: 'grammar'
        }), 'fallback that the reviewed explanation replaces');

        expect(monster!.options).toEqual(item.options);
        expect(monster!.correctAnswer).toBe(item.correctAnswer);
        expect(monster!.options[monster!.correct_index]).toBe(item.correctAnswer);
        expect(monster!.explanation).toBe(item.explanation);
        expect(monster!.gremlinId).toBe('clock-thief');
        expect(monster!.learningObjectiveId).toBe('past_tense_basic');
        expect(monster!.skillTag).toBe(item.skillTag);
        expect(monster!.distractorFeedback).toEqual(item.distractorFeedback);
        expect(monster!.interactionPayload).toEqual(item.interactionPayload);
        expect(monster!.hint).toBe(item.hint);
        expect((monster as UnitPackMonster).packItemId).toBe('past-visited-spot-fix');
    });

    test('a matched measurement item replays as a review: measurement-only metadata is stripped', () => {
        const probe = goldenItem('past-visited-day-1');
        const monster = buildSafeReviewMonsterFromMistake(record({ questionText: probe.question, correctAnswer: probe.correctAnswer }), '');
        expect(probe.assessmentRole).toBe('delayed-probe');
        expect(monster!.options).toEqual(probe.options);
        expect(monster!.assessmentRole).toBeUndefined();
        expect(monster!.probeStage).toBeUndefined();
        expect(monster!.transferDistance).toBeUndefined();
        expect(monster!.attemptKind).toBeUndefined();
        expect(monster!.reviewerStatus).toBe('system-reviewed');
    });

    test('prefers the reviewed item whose options contain the record answer when a stem is shared', () => {
        const visits = GOLDEN_UNIT_PACK.items.find((item) => item.id === 'past-visited-build')!;
        const monster = buildSafeReviewMonsterFromMistake(record({ questionText: visits.question, correctAnswer: visits.correctAnswer }), '');
        expect(monster!.options).toEqual(visits.options);
    });

    test("switches cleanly to free recall (typing) when only the correct answer is real", () => {
        // An empty caller fallback still honours the explanation carried by the record itself.
        const monster = buildSafeReviewMonsterFromMistake(record({ options: [], skillTag: 'past_tense:regular_planted' }), '');
        expect(monster!.questionMode).toBe('typing');
        expect(monster!.options).toEqual(['visited']);
        expect(monster!.correct_index).toBe(0);
        expect(monster!.correctAnswer).toBe('visited');
        expect(monster!.explanation).toBe('Yesterday signals the past.');

        const missing = buildSafeReviewMonsterFromMistake(record({ options: undefined, explanation: '' }), '   ');
        expect(missing!.questionMode).toBe('typing');
        expect(missing!.explanation).toBe(DEFAULT_REVIEW_EXPLANATION);
        expect(missing!.skillTag).toBe('vocab_review');
    });

    test('never trusts options that do not contain the recorded answer', () => {
        const monster = buildSafeReviewMonsterFromMistake(record({ options: ['a', 'b', 'c', 'd'], correctAnswer: 'e', correctIndex: 2 }), '');
        expect(monster!.questionMode).toBe('typing');
        expect(monster!.options).toEqual(['e']);
    });

    test('reports a record with no correct answer and nothing to recover it from as unpracticable', () => {
        expect(buildSafeReviewMonsterFromMistake(record({ correctAnswer: '', options: [], explanation: '' }), '')).toBeNull();
    });

    test('treats a legacy placeholder recorded as the correct answer as no answer at all: never a free recall of the junk', () => {
        // A pre-V3 fallback question could carry `Option 1` as its very answer. Replaying that as a typing target would
        // ask the learner to type the junk, so such a record is unpracticable unless a reviewed stem can carry it.
        for (const junk of ['Option 1', 'option 2', 'Choice 3', 'Answer-4', ' Option 10 ']) {
            expect(buildSafeReviewMonsterFromMistake(record({ correctAnswer: junk, options: ['Option 1', 'Option 2', 'Option 3', 'Option 4'] }), '')).toBeNull();
            expect(buildSafeReviewMonsterFromMistake(record({ correctAnswer: junk, options: [junk] }), '')).toBeNull();
            // The reviewed stem still wins: the authored item is served exactly, with its authentic options, key, and mode.
            const authored = goldenItem('past-visited-spot-fix');
            const borrowed = buildSafeReviewMonsterFromMistake(record({ questionText: authored.question, correctAnswer: junk, options: ['Option 1', 'Option 2'] }), '');
            expect(borrowed).toEqual(expect.objectContaining({ questionMode: authored.questionMode, options: authored.options, correctAnswer: authored.correctAnswer }));
            expect(ALL_MONSTER_TEXT(borrowed)).not.toMatch(/Option \d/i);
        }
    });

    test('gives the same record the same monster id, and different records different ids', () => {
        const sample = record({ skillTag: 'past_tense:regular_planted' });
        expect(buildSafeReviewMonsterFromMistake(sample, '')!.id).toBe(buildSafeReviewMonsterFromMistake(sample, '')!.id);
        expect(buildSafeReviewMonsterFromMistake(sample, '')!.id).not.toBe(buildSafeReviewMonsterFromMistake(record({ ...sample, correctAnswer: 'planted' }), '')!.id);
    });

    test('emits zero "Option N" placeholders across a battery of corrupted legacy records', () => {
        const corrupted: MistakeRecord[] = [
            record({ options: undefined }),
            record({ options: [] }),
            record({ options: ['Option 1', 'Option 2', 'Option 3', 'Option 4'] }),
            record({ options: ['Option 1'], correctIndex: 0 }),
            record({ options: ['visited', 'Option 1', 'Option 2', 'Option 3'], correctIndex: 0 }),
            record({ options: ['Option 1', 'visited', 'visit', 'Option 2'], correctIndex: 1 }),
            record({ options: ['Option 1', 'Option 2', 'visited'], correctIndex: 2 }),
            record({ options: ['', '  ', 'Option 1', 'Option 2'], correctIndex: 0 }),
            record({ options: ['a', 'b'], correctAnswer: 'zzz' }),
            record({ options: ['a', 'b', 'c', 'd'], correctAnswer: '', correctIndex: 3 }),
            record({ revengeQuestion: { question: 'Revenge', options: ['Option 1', 'Option 2'], correct_index: 0 } }),
            record({ revengeQuestion: { question: 'Revenge', options: [], correct_index: 0 } }),
            record({ revengeQuestion: { question: '', options: ['x', 'y'], correct_index: 1 } }),
            record({ questionText: goldenItem('past-visited-spot-fix').question, options: ['Option 1', 'Option 2', 'Option 3', 'Option 4'] }),
            record({ questionText: goldenItem('vocab-polished-listen').question, correctAnswer: 'rubbed until clean', options: ['Option 1', 'Option 2', 'Option 3', 'Option 4'] }),
            record({ type: 'reading', skillTag: undefined, explanation: '', options: ['Option 1', 'Option 2'] })
        ];
        corrupted.forEach((sample) => {
            const monster = buildSafeReviewMonsterFromMistake(sample, '');
            expect(ALL_MONSTER_TEXT(monster)).not.toMatch(/Option \d/i);
            if (monster) {
                expect(monster.options.length).toBeGreaterThanOrEqual(1);
                expect(monster.options.every((option) => option.trim().length > 0)).toBe(true);
                expect(new Set(monster.options.map((option) => option.toLowerCase())).size).toBe(monster.options.length);
                expect(monster.options[monster.correct_index]).toBe(monster.correctAnswer);
                expect(monster.correct_index).toBeGreaterThanOrEqual(0);
                expect(monster.correct_index).toBeLessThan(monster.options.length);
                if (monster.questionMode === 'choice') expect(monster.options.length).toBeGreaterThanOrEqual(2);
            }
        });
    });
});

describe('buildGremlinCounterAttackLaunch', () => {
    const packItemId = (monster: { packItemId?: string }) => monster.packItemId;

    test('returns a reviewed, zero-AI practice session for every one of the six Gremlins', () => {
        expect(GREMLINS.map((gremlin) => gremlin.id)).toEqual(['clock-thief', 'echo-skip', 'signpost', 'mirror-trick', 'fog-clue', 'word-swap']);
        for (const gremlin of GREMLINS) {
            const launch = buildGremlinCounterAttackLaunch(gremlin.id);
            expect(launch.gremlin).toBe(gremlin);
            expect(launch.monsters.length).toBeGreaterThan(0);
            expect(launch.monsters.length).toBeLessThanOrEqual(GREMLIN_PRACTICE_ITEM_LIMIT);
            expect(launch.context).toBe(`Casebook Counter-Attack: ${gremlin.name}`);
            launch.monsters.forEach((monster) => {
                expect(monster.assessmentRole).toBe('practice');
                expect(gremlin.objectiveIds).toContain(monster.learningObjectiveId);
                expect(monster.probeStage).toBeUndefined();
                expect(monster.transferDistance).toBe('same-context');
                expect(monster.reviewerStatus).toBe('system-reviewed');
                expect(monster.options).toHaveLength(4);
                expect(monster.options[monster.correct_index]).toBe(monster.correctAnswer);
                expect(JSON.stringify(monster)).not.toMatch(/Option \d/);
            });
            const stems = launch.monsters.map((monster) => monster.question.trim().toLowerCase());
            const contexts = launch.monsters.map((monster) => monster.contextId);
            expect(new Set(stems).size).toBe(stems.length);
            expect(new Set(contexts).size).toBe(contexts.length);
        }
    });

    test('scans every built-in chapter, not just the Golden Pack, before any controlled top-up', () => {
        // The Golden Pack holds one mirror-trick and one word-swap practice item each; the other chapters
        // supply the rest, so these sessions are entirely storybook items.
        for (const id of ['mirror-trick', 'word-swap'] as GremlinId[]) {
            const launch = buildGremlinCounterAttackLaunch(id);
            expect(launch.monsters).toHaveLength(GREMLIN_PRACTICE_ITEM_LIMIT);
            expect(launch.fallbackCount).toBe(0);
            expect(launch.packIds.length).toBeGreaterThanOrEqual(2);
            expect(launch.packIds[0]).toBe(GOLDEN_UNIT_PACK.packId);
            launch.monsters.forEach((monster) => expect(packItemId(monster as UnitPackMonster)).toBeDefined());
        }
        const clockThief = buildGremlinCounterAttackLaunch('clock-thief');
        // The Golden Pack alone fills the Clock-Thief session, exactly like the P08 playbook.
        expect(clockThief.packIds).toEqual([GOLDEN_UNIT_PACK.packId]);
        expect(clockThief.monsters.map((monster) => packItemId(monster as UnitPackMonster))).toEqual(['past-visited-spot-fix', 'past-played-spot-fix', 'past-went-spot-fix']);
    });

    test('puts the active chapter first and never repeats it', () => {
        const launch = buildGremlinCounterAttackLaunch('clock-thief', { activePack: WHISPERING_HARBOR_PACK });
        expect(launch.packIds[0]).toBe(WHISPERING_HARBOR_PACK.packId);
        expect(launch.packIds.filter((packId) => packId === WHISPERING_HARBOR_PACK.packId)).toHaveLength(1);
        launch.monsters.slice(0, 3).forEach((monster) => {
            expect((monster as UnitPackMonster).contentPackId).toBe(WHISPERING_HARBOR_PACK.packId);
        });
        // Same Gremlin, same inputs: the same session.
        expect(buildGremlinCounterAttackLaunch('clock-thief', { activePack: WHISPERING_HARBOR_PACK })).toEqual(launch);
    });

    test('honours the limit and returns nothing for a zero limit', () => {
        expect(buildGremlinCounterAttackLaunch('fog-clue', { limit: 1 }).monsters).toHaveLength(1);
        expect(buildGremlinCounterAttackLaunch('fog-clue', { limit: 0 })).toMatchObject({ monsters: [], packIds: [], fallbackCount: 0 });
        expect(buildGremlinCounterAttackLaunch('fog-clue', { limit: 2.7 }).monsters).toHaveLength(2);
    });

    test('localises the privacy-safe banner and never carries learner data', () => {
        const launch = buildGremlinCounterAttackLaunch('signpost', { language: 'zh' });
        expect(launch.context).toBe(`档案反击：${gremlinName(launch.gremlin, 'zh')}`);
        expect(buildGremlinCounterAttackLaunch('signpost', { language: 'en' }).context).toBe('Casebook Counter-Attack: Signpost Gremlin');
        expect(launch.context).not.toMatch(/Option|wrongAnswer|student/i);
    });

    test('refuses an unknown Gremlin id instead of inventing a session', () => {
        expect(() => buildGremlinCounterAttackLaunch('map-drifter' as GremlinId)).toThrow(/unknown Gremlin id/);
    });

    test('buildCasebookReviewContext is a static, localised label', () => {
        const gremlin = GREMLINS[0];
        expect(buildCasebookReviewContext(gremlin, 'en')).toBe('Casebook Review: Clock-Thief Gremlin');
        expect(buildCasebookReviewContext(gremlin, 'zh')).toBe('档案复习：时光偷词怪');
        expect(buildCasebookReviewContext(null, 'en')).toBe('Casebook Review');
        expect(buildCasebookReviewContext(null, 'zh')).toBe('档案复习');
    });
});
