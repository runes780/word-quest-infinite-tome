import type { LearningEvent } from '@/db/db';
import {
    CLASSROOM_RECEIPT_FORMAT,
    CLASSROOM_RECEIPT_VERSION,
    PRIVACY_FLOOR,
    aggregateClassroomReceipts,
    buildClassroomReceipt,
    formatLessonFocus,
    parseClassroomReceiptJson,
    sanitizeCauseTag,
    serializeClassroomReceipt,
    validateClassroomReceipt,
    type ClassroomReceipt
} from './classroomReceipt';
import { LEARNING_OBJECTIVES } from './learningObjectives';

const NOW = new Date(2026, 11, 2, 10, 0, 0, 0).getTime(); // 2026-12-02 local
const DAY = 24 * 60 * 60 * 1000;

function answer(overrides: Partial<LearningEvent> & { learningObjectiveId: string; timestamp: number }): LearningEvent {
    return {
        eventType: 'answer',
        result: 'correct',
        evidenceStrength: 'independent',
        supportLevel: 1,
        source: 'battle',
        ...overrides
    };
}

describe('buildClassroomReceipt', () => {
    test('counts the day\'s answer events per objective and evidence strength and ignores other days and no-credit attempts', () => {
        const receipt = buildClassroomReceipt({
            now: NOW,
            events: [
                answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW }),
                answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, causeTag: 'past tense' }),
                answer({ learningObjectiveId: 'reading_detail', timestamp: NOW, evidenceStrength: 'delayed-independent', assessmentRole: 'delayed-probe' }),
                answer({ learningObjectiveId: 'reading_detail', timestamp: NOW, evidenceStrength: 'transfer-independent', assessmentRole: 'transfer' }),
                answer({ learningObjectiveId: 'present_simple', timestamp: NOW, evidenceStrength: 'no-credit' }),
                answer({ learningObjectiveId: 'present_simple', timestamp: NOW - DAY }),
                answer({ learningObjectiveId: 'present_simple', timestamp: NOW, eventType: 'hint' })
            ]
        });

        expect(receipt.format).toBe(CLASSROOM_RECEIPT_FORMAT);
        expect(receipt.version).toBe(CLASSROOM_RECEIPT_VERSION);
        expect(receipt.dateBucket).toBe('2026-12-02');
        expect(receipt.totalAttempts).toBe(4);
        expect(receipt.hintUsedCount).toBe(1);
        expect(receipt.objectives['past_tense_basic']).toEqual({ supported: 1, independent: 1, delayed: 0, transfer: 0, correct: 1, total: 2 });
        expect(receipt.objectives['reading_detail']).toEqual({ supported: 0, independent: 0, delayed: 1, transfer: 1, correct: 2, total: 2 });
        expect(receipt.objectives['present_simple']).toEqual({ supported: 0, independent: 0, delayed: 0, transfer: 0, correct: 0, total: 0 });
        expect(receipt.causeTagCounts).toEqual({ tense_confusion: 1 });
        expect(Object.keys(receipt.objectives)).toEqual(LEARNING_OBJECTIVES.map((objective) => objective.objectiveId));
    });

    test('never leaks names, question text, source material, or keys (mandatory privacy regression)', () => {
        const receipt = buildClassroomReceipt({
            now: NOW,
            packId: 'sk-sentinel-key',
            events: [
                answer({
                    learningObjectiveId: 'past_tense_basic',
                    timestamp: NOW,
                    result: 'wrong',
                    evidenceStrength: 'supported',
                    sourceContextSpan: 'SENTINEL_SOURCE_MATERIAL',
                    skillTag: 'SENTINEL_QUESTION_TEXT',
                    causeTag: 'SENTINEL_STUDENT_NAME',
                    learningRunId: 'SENTINEL_STUDENT_NAME-run'
                }),
                answer({ learningObjectiveId: 'reading_inference', timestamp: NOW })
            ]
        });
        const serialized = JSON.stringify(receipt) + serializeClassroomReceipt(receipt);

        expect(serialized).not.toContain('SENTINEL_STUDENT_NAME');
        expect(serialized).not.toContain('SENTINEL_QUESTION_TEXT');
        expect(serialized).not.toContain('SENTINEL_SOURCE_MATERIAL');
        expect(serialized).not.toContain('sk-sentinel-key');
        expect(receipt.packId).toBeNull();
        // Unsafe cause tags are dropped rather than normalised into something that could carry text.
        expect(receipt.causeTagCounts).toEqual({});
        expect(Object.keys(receipt).sort()).toEqual(['causeTagCounts', 'dateBucket', 'format', 'hintUsedCount', 'objectives', 'packId', 'totalAttempts', 'version']);
    });

    test('never exposes raw Strategy Pouch tool ids or Twin Verification Check flags: local-only P06 telemetry stays off the allowlist', () => {
        const receipt = buildClassroomReceipt({
            now: NOW,
            events: [
                answer({
                    learningObjectiveId: 'past_tense_basic',
                    timestamp: NOW,
                    evidenceStrength: 'supported',
                    hintUsed: true,
                    strategyUsed: 'time-lens',
                    isTwinRepairCheck: true
                }),
                answer({
                    learningObjectiveId: 'present_simple',
                    timestamp: NOW,
                    evidenceStrength: 'supported',
                    hintUsed: true,
                    strategyUsed: 'eliminate-trap'
                }),
                answer({ learningObjectiveId: 'reading_detail', timestamp: NOW, isTwinRepairCheck: true })
            ]
        });
        const serialized = JSON.stringify(receipt) + serializeClassroomReceipt(receipt);

        // The receipt still tells the truth at aggregate level ...
        expect(receipt.totalAttempts).toBe(3);
        expect(receipt.hintUsedCount).toBe(2);
        expect(receipt.objectives['past_tense_basic']).toEqual({ supported: 1, independent: 0, delayed: 0, transfer: 0, correct: 1, total: 1 });
        // ... but no tool id, no twin flag, and no field name ever leaves the device.
        for (const token of ['time-lens', 'subject-link', 'eliminate-trap', 'echo-read', 'strategyUsed', 'isTwinRepairCheck', 'Twin', 'Strategy']) {
            expect(serialized).not.toContain(token);
        }
        expect(Object.keys(receipt).sort()).toEqual(['causeTagCounts', 'dateBucket', 'format', 'hintUsedCount', 'objectives', 'packId', 'totalAttempts', 'version']);
    });

    test('keeps a well-formed pack id and sanitises cause tags to the canonical allowlist', () => {
        const receipt = buildClassroomReceipt({
            now: NOW,
            packId: 'golden-lost-clockwork-library',
            events: [
                answer({ learningObjectiveId: 'pronoun_reference', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'Pronoun Reference!' }),
                answer({ learningObjectiveId: 'vocab_context_meaning', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'x'.repeat(40) }),
                answer({ learningObjectiveId: 'vocab_context_meaning', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'some_free_text_tag' })
            ]
        });
        expect(receipt.packId).toBe('golden-lost-clockwork-library');
        expect(receipt.causeTagCounts).toEqual({ pronoun_reference: 1 });
        expect(sanitizeCauseTag('preposition_under')).toBeUndefined();
        expect(sanitizeCauseTag('preposition')).toBe('preposition');
    });

    test('handles missing inputs and explicit date buckets', () => {
        const empty = buildClassroomReceipt({ events: null, dateBucket: '2026-01-31' });
        expect(empty.dateBucket).toBe('2026-01-31');
        expect(empty.totalAttempts).toBe(0);
        expect(validateClassroomReceipt(empty)).toBeDefined();

        const invalidBucket = buildClassroomReceipt({ events: [], dateBucket: 'not-a-date', now: NOW });
        expect(invalidBucket.dateBucket).toBe('2026-12-02');
    });
});

describe('validateClassroomReceipt', () => {
    const base = (): ClassroomReceipt => buildClassroomReceipt({
        now: NOW,
        events: [answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW })]
    });

    test('accepts a well-formed receipt and round-trips it through JSON', () => {
        const receipt = base();
        expect(validateClassroomReceipt(JSON.parse(serializeClassroomReceipt(receipt)))).toEqual(receipt);
        expect(parseClassroomReceiptJson(serializeClassroomReceipt(receipt)).receipt).toEqual(receipt);
    });

    test('rejects any key outside the allowlist, at any level', () => {
        expect(validateClassroomReceipt({ ...base(), studentName: 'x' })).toBeUndefined();
        expect(validateClassroomReceipt({ ...base(), objectives: { ...base().objectives, past_tense_basic: { ...base().objectives['past_tense_basic'], notes: 'x' } } })).toBeUndefined();
        expect(parseClassroomReceiptJson(JSON.stringify({ ...base(), apiKey: 'k' })).error).toBe('invalid-receipt');
    });

    test('rejects wrong format/version, bad dates, negative or fractional counts, and inconsistent totals', () => {
        expect(validateClassroomReceipt({ ...base(), format: 'other' })).toBeUndefined();
        expect(validateClassroomReceipt({ ...base(), version: 2 })).toBeUndefined();
        expect(validateClassroomReceipt({ ...base(), dateBucket: '2026/12/02' })).toBeUndefined();
        expect(validateClassroomReceipt({ ...base(), totalAttempts: -1 })).toBeUndefined();
        expect(validateClassroomReceipt({ ...base(), hintUsedCount: 1.5 })).toBeUndefined();
        expect(validateClassroomReceipt({ ...base(), totalAttempts: 99 })).toBeUndefined();
        expect(validateClassroomReceipt({ ...base(), packId: 42 })).toBeUndefined();
        expect(validateClassroomReceipt({ ...base(), objectives: { nope: { supported: 0, independent: 0, delayed: 0, transfer: 0, correct: 0, total: 0 } } })).toBeUndefined();
    });

    test('rejects bucket sums that do not add up or correct > total', () => {
        const inconsistent = base();
        inconsistent.objectives['past_tense_basic'] = { supported: 1, independent: 0, delayed: 0, transfer: 0, correct: 0, total: 2 };
        expect(validateClassroomReceipt(inconsistent)).toBeUndefined();
        const overflow = base();
        overflow.objectives['past_tense_basic'] = { supported: 0, independent: 1, delayed: 0, transfer: 0, correct: 2, total: 1 };
        expect(validateClassroomReceipt(overflow)).toBeUndefined();
    });

    test('rejects cause tags outside the allowlist and zero counts', () => {
        expect(validateClassroomReceipt({ ...base(), causeTagCounts: { 'Bad Tag!': 1 } })).toBeUndefined();
        expect(validateClassroomReceipt({ ...base(), causeTagCounts: { some_random_tag: 1 } })).toBeUndefined();
        expect(validateClassroomReceipt({ ...base(), causeTagCounts: { tense_confusion: 0 } })).toBeUndefined();
        expect(validateClassroomReceipt({ ...base(), causeTagCounts: { tense_confusion: 2 } })).toBeDefined();
    });

    test('parse reports size, JSON, and schema problems precisely', () => {
        expect(parseClassroomReceiptJson('x'.repeat(64 * 1024 + 1)).error).toBe('too-large');
        expect(parseClassroomReceiptJson('{ nope').error).toBe('invalid-json');
        expect(parseClassroomReceiptJson('{"format":"x"}').error).toBe('invalid-receipt');
        expect(parseClassroomReceiptJson(7 as unknown as string).error).toBe('invalid-json');
    });
});

describe('aggregateClassroomReceipts', () => {
    const receiptA = buildClassroomReceipt({
        now: NOW,
        events: [
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, result: 'wrong', evidenceStrength: 'supported', causeTag: 'past tense' }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'past tense' }),
            answer({ learningObjectiveId: 'reading_detail', timestamp: NOW }),
            answer({ learningObjectiveId: 'reading_detail', timestamp: NOW })
        ]
    });
    const receiptB = buildClassroomReceipt({
        now: NOW,
        events: [
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, causeTag: 'past tense' }),
            answer({ learningObjectiveId: 'present_simple', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'plural form' }),
            answer({ learningObjectiveId: 'reading_detail', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'detail' }),
            answer({ learningObjectiveId: 'reading_inference', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'inference' })
        ]
    });

    test('merges receipts into class-wide rates and hides percentages below the privacy floor', () => {
        const aggregate = aggregateClassroomReceipts([receiptA, receiptB]);

        expect(aggregate.receiptCount).toBe(2);
        expect(aggregate.totalAttempts).toBe(9);
        expect(aggregate.hintRate).toBeCloseTo(1 / 9);
        expect(aggregate.dateBuckets).toEqual(['2026-12-02']);

        const pastTense = aggregate.objectives.find((entry) => entry.objectiveId === 'past_tense_basic')!;
        expect(pastTense).toEqual(expect.objectContaining({ supported: 2, independent: 2, correct: 1, total: 4 }));
        expect(pastTense.accuracy).toBeCloseTo(0.25);
        const readingDetail = aggregate.objectives.find((entry) => entry.objectiveId === 'reading_detail')!;
        expect(readingDetail.accuracy).toBeCloseTo(2 / 3);
        const presentSimple = aggregate.objectives.find((entry) => entry.objectiveId === 'present_simple')!;
        expect(presentSimple.total).toBe(1);
        expect(presentSimple.accuracy).toBeNull();
        expect(aggregate.hiddenObjectives.map((entry) => entry.objectiveId).sort()).toEqual(['present_simple', 'reading_inference']);
        expect(aggregate.weakestObjectives[0].objectiveId).toBe('past_tense_basic');
        expect(aggregate.weakestObjectives.map((entry) => entry.objectiveId)).toEqual(['past_tense_basic', 'reading_detail']);
    });

    test('ranks the top three Gremlin misconceptions', () => {
        const aggregate = aggregateClassroomReceipts([receiptA, receiptB]);
        expect(aggregate.topGremlins).toEqual([
            { gremlinId: 'clock-thief', count: 3 },
            { gremlinId: 'fog-clue', count: 2 },
            { gremlinId: 'echo-skip', count: 1 }
        ]);
    });

    test('writes a concise bilingual lesson focus grounded in the aggregate', () => {
        const aggregate = aggregateClassroomReceipts([receiptA, receiptB]);
        const en = formatLessonFocus(aggregate, 'en');
        expect(en).toContain('Next 5 minutes: revisit Basic Past Tense (class accuracy 25% across 4 attempts).');
        expect(en).toContain('the Clock-Thief Gremlin (3 slips)');
        expect(en).not.toContain('Hint use is high');

        const zh = formatLessonFocus(aggregate, 'zh');
        expect(zh).toContain('复习「基础过去时」（班级正确率 25%，4 次作答）');
        expect(zh).toContain('时光偷词怪（3 次失误）');
    });

    test('asks for more evidence and flags heavy hint use honestly', () => {
        const thin = aggregateClassroomReceipts([buildClassroomReceipt({
            now: NOW,
            events: [
                answer({ learningObjectiveId: 'present_simple', timestamp: NOW, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, causeTag: 'plural form' }),
                answer({ learningObjectiveId: 'present_simple', timestamp: NOW, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, causeTag: 'plural form' }),
                answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, causeTag: 'past tense' })
            ]
        })]);
        const focus = formatLessonFocus(thin, 'en');
        expect(focus).toContain('at least 3 independent attempts');
        expect(focus).toContain('the Echo-Skip Gremlin (2 slips)');
        expect(focus).toContain('Hint use is high (100%)');
        expect(thin.hintRate).toBe(1);
        expect(thin.weakestObjectives).toEqual([]);
        expect(thin.hiddenObjectives.map((entry) => entry.objectiveId)).toEqual(['present_simple', 'past_tense_basic']);
    });

    test('handles zero receipts without dividing by zero', () => {
        const aggregate = aggregateClassroomReceipts([]);
        expect(aggregate).toEqual(expect.objectContaining({ receiptCount: 0, totalAttempts: 0, hintRate: null, weakestObjectives: [], topGremlins: [], dateBuckets: [] }));
        expect(formatLessonFocus(aggregate, 'en')).toContain('No class receipts yet');
        expect(PRIVACY_FLOOR).toBe(3);
    });

    test('the heatmap never drops an authored trap count: distractor_trap lands on the Clock-Thief and both preposition spellings stay on the Signpost (P1-5)', () => {
        const aggregate = aggregateClassroomReceipts([buildClassroomReceipt({
            now: NOW,
            events: [
                answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'distractor_trap' }),
                answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'distractor_trap' }),
                // A legacy receipt written before the taxonomy was unified.
                answer({ learningObjectiveId: 'preposition_place_time', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'preposition' }),
                answer({ learningObjectiveId: 'preposition_place_time', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'preposition_place_time' })
            ]
        })]);

        expect(aggregate.topGremlins).toEqual([
            { gremlinId: 'clock-thief', count: 2 },
            { gremlinId: 'signpost', count: 2 }
        ]);
        expect(formatLessonFocus(aggregate, 'en')).toContain('the Clock-Thief Gremlin (2 slips)');
        expect(formatLessonFocus(aggregate, 'zh')).toContain('时光偷词怪（2 次失误）');
    });
});
