import type { LearningEvent } from '@/db/db';
import { buildClassroomReceipt, CLASSROOM_RECEIPT_FORMAT, CLASSROOM_RECEIPT_VERSION, validateClassroomReceipt, type ClassroomReceipt } from './classroomReceipt';
import { LEARNING_OBJECTIVES } from './learningObjectives';
import {
    COHORT_CSV_COLUMNS,
    COHORT_COLUMNS_MATCH_ROW,
    COHORT_MIN_RECEIPTS,
    RESEARCH_EXPORT_FORMAT,
    RESEARCH_EXPORT_VERSION,
    buildAnonymousCohortExport,
    cohortExportFileName,
    cohortRowsToCsv,
    csvCell,
    type CohortObjectiveRow
} from './researchCohortExport';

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

function receipt(dayOffset: number, events: LearningEvent[], packId: string | null = null): ClassroomReceipt {
    return buildClassroomReceipt({ now: NOW + dayOffset * DAY, packId, events });
}

/** Every fixture learner practised the past tense, so that objective has ≥ 3 contributors. */
const receiptDay0 = receipt(0, [
    answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW }),
    answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, causeTag: 'past tense' }),
    answer({ learningObjectiveId: 'reading_detail', timestamp: NOW })
], 'golden-lost-clockwork-library');
const receiptDay1 = receipt(1, [
    answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + DAY, result: 'wrong', evidenceStrength: 'independent', causeTag: 'past tense' }),
    answer({ learningObjectiveId: 'present_simple', timestamp: NOW + DAY })
], 'golden-lost-clockwork-library');
const receiptDay2 = receipt(2, [
    answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 2 * DAY, evidenceStrength: 'delayed-independent', assessmentRole: 'delayed-probe' }),
    answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 2 * DAY, evidenceStrength: 'transfer-independent', assessmentRole: 'transfer' })
], 'golden-lost-clockwork-library');

const CSV_HEADER = COHORT_CSV_COLUMNS.join(',');

describe('research cohort export contract', () => {
    test('publishes a fixed allowlist of columns that is exactly the row shape', () => {
        expect(RESEARCH_EXPORT_FORMAT).toBe('word-quest-cohort-export');
        expect(RESEARCH_EXPORT_VERSION).toBe(1);
        expect(COHORT_MIN_RECEIPTS).toBe(3);
        expect(COHORT_COLUMNS_MATCH_ROW).toBe(true);
        // No student id, name, e-mail, device id, raw timestamp, question text, or cause tag ever has a column.
        expect(COHORT_CSV_COLUMNS).toEqual([
            'exportFormat', 'exportVersion', 'dataOrigin', 'packId', 'objectiveId',
            'dateBucketStart', 'dateBucketEnd', 'receiptCount',
            'totalAttempts', 'correctCount', 'supportedCount', 'independentCount', 'delayedCount', 'transferCount',
            'cohortReceiptCount', 'cohortHintRate', 'notHighStakesAssessment'
        ]);
        const exported = buildAnonymousCohortExport([receiptDay0, receiptDay1, receiptDay2]);
        expect(Object.keys(exported.rows[0])).toEqual([...COHORT_CSV_COLUMNS]);
    });

    test('leaves the classroom receipt 8-key allowlist untouched (mandatory regression)', () => {
        const raw = buildClassroomReceipt({ now: NOW, events: [answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW })] });
        expect(Object.keys(raw).sort()).toEqual(['causeTagCounts', 'dateBucket', 'format', 'hintUsedCount', 'objectives', 'packId', 'totalAttempts', 'version']);
        expect(raw.format).toBe(CLASSROOM_RECEIPT_FORMAT);
        expect(raw.version).toBe(CLASSROOM_RECEIPT_VERSION);
        // The receipt validator still rejects any ninth key, so a tampered file can never become cohort input.
        expect(validateClassroomReceipt({ ...raw, researchId: 'x' })).toBeUndefined();
    });
});

describe('small-N suppression', () => {
    test.each([0, 1, 2])('with %i receipts nothing is written: not eligible, empty CSV and JSONL', (count) => {
        const exported = buildAnonymousCohortExport([receiptDay0, receiptDay1, receiptDay2].slice(0, count));
        expect(exported.eligible).toBe(false);
        expect(exported.reason).toBe('below-minimum-cohort');
        expect(exported.minReceipts).toBe(COHORT_MIN_RECEIPTS);
        expect(exported.validReceiptCount).toBe(count);
        expect(exported.droppedReceiptCount).toBe(0);
        expect(exported.rows).toEqual([]);
        expect(exported.csv).toBe('');
        expect(exported.jsonl).toBe('');
    });

    test('with three receipts the cohort table unlocks with one aggregated row per (pack, objective) that has at least three contributors', () => {
        const exported = buildAnonymousCohortExport([receiptDay0, receiptDay1, receiptDay2]);
        expect(exported.eligible).toBe(true);
        expect(exported.reason).toBeNull();
        expect(exported.validReceiptCount).toBe(3);
        expect(exported.dateBucketStart).toBe('2026-12-02');
        expect(exported.dateBucketEnd).toBe('2026-12-04');
        // reading_detail (1 contributor) and present_simple (1 contributor) are withheld, never written.
        expect(exported.withheldRowCount).toBe(2);
        expect(exported.rows).toHaveLength(1);
        expect(exported.rows[0]).toEqual({
            exportFormat: RESEARCH_EXPORT_FORMAT,
            exportVersion: RESEARCH_EXPORT_VERSION,
            dataOrigin: 'real-pilot-anonymous',
            packId: 'golden-lost-clockwork-library',
            objectiveId: 'past_tense_basic',
            dateBucketStart: '2026-12-02',
            dateBucketEnd: '2026-12-04',
            receiptCount: 3,
            totalAttempts: 5,
            correctCount: 3,
            supportedCount: 1,
            independentCount: 2,
            delayedCount: 1,
            transferCount: 1,
            cohortReceiptCount: 3,
            cohortHintRate: 0.1429,
            notHighStakesAssessment: true
        });
    });

    test('a row backed by only two receipts is withheld even when the cohort itself is large', () => {
        const fourth = receipt(3, [answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 3 * DAY })], 'golden-lost-clockwork-library');
        const fifth = receipt(4, [answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 4 * DAY })], 'starter-moonlit-observatory');
        const exported = buildAnonymousCohortExport([receiptDay0, receiptDay1, receiptDay2, fourth, fifth]);

        // The Golden Pack group has four contributors; the Observatory learner is alone, so its row is withheld.
        const golden = exported.rows.filter((row) => row.packId === 'golden-lost-clockwork-library');
        expect(golden).toHaveLength(1);
        expect(golden[0].receiptCount).toBe(4);
        expect(exported.rows.some((row) => row.packId === 'starter-moonlit-observatory')).toBe(false);
        expect(exported.withheldRowCount).toBe(3);
        expect(exported.rows.every((row) => row.receiptCount >= COHORT_MIN_RECEIPTS)).toBe(true);
    });

    test('reports honestly when three receipts never overlap on any objective', () => {
        const a = receipt(0, [answer({ learningObjectiveId: 'reading_detail', timestamp: NOW })]);
        const b = receipt(1, [answer({ learningObjectiveId: 'present_simple', timestamp: NOW + DAY })]);
        const c = receipt(2, [answer({ learningObjectiveId: 'vocab_context_meaning', timestamp: NOW + 2 * DAY })]);
        const exported = buildAnonymousCohortExport([a, b, c]);
        expect(exported.eligible).toBe(false);
        expect(exported.reason).toBe('no-row-meets-minimum');
        expect(exported.validReceiptCount).toBe(3);
        expect(exported.withheldRowCount).toBe(3);
        expect(exported.csv).toBe('');
        expect(exported.jsonl).toBe('');
    });

    test('computes the cohort hint rate over every receipt in the export', () => {
        const a = receipt(0, [answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW })]);
        const b = receipt(1, [answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + DAY })]);
        const c = receipt(2, [answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 2 * DAY, hintUsed: true, evidenceStrength: 'supported' })]);
        // 3 attempts across the cohort, 1 of them hinted: 1/3 = 0.3333, the same floor the heatmap uses.
        expect(buildAnonymousCohortExport([a, b, c]).rows[0].cohortHintRate).toBe(0.3333);
    });

    test('orders rows by pack id (no pack first) and then by the objective catalog, with each row carrying its own day-bucket range', () => {
        const one = (packId: string | null, objectiveId: string, day: number) => receipt(day, [answer({ learningObjectiveId: objectiveId, timestamp: NOW + day * DAY })], packId);
        const exported = buildAnonymousCohortExport([
            one('starter-moonlit-observatory', 'reading_detail', 0), one('golden-lost-clockwork-library', 'past_tense_basic', 0), one(null, 'vocab_context_meaning', 0),
            one('starter-moonlit-observatory', 'reading_detail', 1), one('golden-lost-clockwork-library', 'past_tense_basic', 1), one(null, 'vocab_context_meaning', 1),
            one('starter-moonlit-observatory', 'reading_detail', 2), one('golden-lost-clockwork-library', 'past_tense_basic', 2), one(null, 'vocab_context_meaning', 2)
        ]);
        expect(exported.withheldRowCount).toBe(0);
        expect(exported.rows.map((row) => [row.packId, row.objectiveId])).toEqual([
            [null, 'vocab_context_meaning'],
            ['golden-lost-clockwork-library', 'past_tense_basic'],
            ['starter-moonlit-observatory', 'reading_detail']
        ]);
        exported.rows.forEach((row) => {
            expect(row.receiptCount).toBe(3);
            expect(row.cohortReceiptCount).toBe(9);
            expect(row.dateBucketStart).toBe('2026-12-02');
            expect(row.dateBucketEnd).toBe('2026-12-04');
        });
        // A "no pack" cell is empty in the CSV, never the string "null".
        expect(exported.csv.split('\r\n')[1].split(',')[3]).toBe('');
        expect(exported.jsonl).toContain('"packId":null');
    });
});

describe('CSV and JSONL', () => {
    const exported = buildAnonymousCohortExport([receiptDay0, receiptDay1, receiptDay2]);

    test('writes an RFC 4180 CSV with the exact allowlisted header and one line per row', () => {
        const lines = exported.csv.split('\r\n');
        expect(lines[0]).toBe(CSV_HEADER);
        expect(lines[1]).toBe('word-quest-cohort-export,1,real-pilot-anonymous,golden-lost-clockwork-library,past_tense_basic,2026-12-02,2026-12-04,3,5,3,1,2,1,1,3,0.1429,true');
        expect(lines[lines.length - 1]).toBe('');
        expect(lines).toHaveLength(3);
        lines[1].split(',').forEach((cellValue, index) => {
            expect(cellValue.startsWith('=') || /^[+\-@]/.test(cellValue) || /^[\t\r]/.test(cellValue)).toBe(false);
            expect(COHORT_CSV_COLUMNS[index]).toBeDefined();
        });
    });

    test('writes one self-describing JSON object per line, each carrying dataOrigin and the not-high-stakes flag', () => {
        const lines = exported.jsonl.split('\n');
        expect(lines[lines.length - 1]).toBe('');
        const parsed = lines.filter(Boolean).map((line) => JSON.parse(line) as CohortObjectiveRow);
        expect(parsed).toEqual(exported.rows);
        parsed.forEach((row) => {
            expect(row.dataOrigin).toBe('real-pilot-anonymous');
            expect(row.notHighStakesAssessment).toBe(true);
            expect(Object.keys(row)).toEqual([...COHORT_CSV_COLUMNS]);
        });
    });

    test('stamps synthetic-simulation provenance on every row when asked, never by default', () => {
        const synthetic = buildAnonymousCohortExport([receiptDay0, receiptDay1, receiptDay2], { dataOrigin: 'synthetic-simulation' });
        expect(synthetic.rows.every((row) => row.dataOrigin === 'synthetic-simulation')).toBe(true);
        expect(synthetic.csv.split('\r\n')[1].split(',')[2]).toBe('synthetic-simulation');
        synthetic.jsonl.split('\n').filter(Boolean).forEach((line) => expect(JSON.parse(line).dataOrigin).toBe('synthetic-simulation'));
        expect(exported.rows.every((row) => row.dataOrigin === 'real-pilot-anonymous')).toBe(true);
    });

    test('is byte-identical for the same receipts regardless of input order, and never mutates the input', () => {
        const forward = buildAnonymousCohortExport([receiptDay0, receiptDay1, receiptDay2]);
        const backward = buildAnonymousCohortExport([receiptDay2, receiptDay0, receiptDay1]);
        expect(backward).toEqual(forward);
        expect(backward.csv).toBe(forward.csv);
        expect(backward.jsonl).toBe(forward.jsonl);
        expect(receiptDay0.objectives['past_tense_basic']).toEqual({ supported: 1, independent: 1, delayed: 0, transfer: 0, correct: 1, total: 2 });
        expect(Object.keys(receiptDay0).sort()).toEqual(['causeTagCounts', 'dateBucket', 'format', 'hintUsedCount', 'objectives', 'packId', 'totalAttempts', 'version']);
    });
});

describe('privacy regression: hostile input never reaches the export', () => {
    test('drops tampered receipts with extra keys instead of trusting them', () => {
        const hostile = { ...receiptDay1, studentName: 'SENTINEL_STUDENT_NAME', email: 'SENTINEL_EMAIL@example.com', deviceId: 'SENTINEL_DEVICE_ID', rawTimestamp: '2026-12-03T10:00:00.000Z', questionText: 'SENTINEL_QUESTION_TEXT' } as unknown as ClassroomReceipt;
        const exported = buildAnonymousCohortExport([receiptDay0, hostile, receiptDay2]);
        // Still three receipts? No: the hostile one is dropped, so the cohort falls to two and stays locked.
        expect(exported.validReceiptCount).toBe(2);
        expect(exported.droppedReceiptCount).toBe(1);
        expect(exported.eligible).toBe(false);
        expect(exported.reason).toBe('below-minimum-cohort');
        expect(exported.csv).toBe('');
    });

    test('never writes names, e-mails, device ids, raw timestamps, question text, source material, answers, or cause tags', () => {
        const leaking = buildClassroomReceipt({
            now: NOW,
            packId: 'golden-lost-clockwork-library',
            events: [
                answer({
                    learningObjectiveId: 'past_tense_basic',
                    timestamp: NOW,
                    result: 'wrong',
                    evidenceStrength: 'supported',
                    sourceContextSpan: 'SENTINEL_SOURCE_MATERIAL',
                    skillTag: 'SENTINEL_QUESTION_TEXT',
                    causeTag: 'SENTINEL_STUDENT_NAME',
                    learningRunId: 'SENTINEL_DEVICE_ID-run'
                }),
                answer({ learningObjectiveId: 'reading_detail', timestamp: NOW })
            ]
        });
        const credentialPack = buildClassroomReceipt({
            now: NOW + 3 * DAY,
            packId: 'sk-sentinel-key',
            events: [answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 3 * DAY })]
        });
        const exported = buildAnonymousCohortExport([leaking, receiptDay1, receiptDay2, credentialPack]);
        const everything = exported.csv + exported.jsonl + JSON.stringify(exported);
        expect(exported.validReceiptCount).toBe(4);
        expect(exported.eligible).toBe(true);
        // The credential-like pack was sanitised to "no pack" on build, so that learner sits alone and is withheld.
        expect(credentialPack.packId).toBeNull();
        expect(exported.rows.map((row) => row.receiptCount)).toEqual([3]);
        for (const token of ['SENTINEL_STUDENT_NAME', 'SENTINEL_QUESTION_TEXT', 'SENTINEL_SOURCE_MATERIAL', 'SENTINEL_DEVICE_ID', 'sk-sentinel-key', 'SENTINEL']) {
            expect(everything).not.toContain(token);
        }
        // No cause tags (they are per-receipt Gremlin tallies, not objective counts) and no pack id from a credential-like slug.
        expect(everything).not.toContain('tense_confusion');
        expect(exported.rows.every((row) => row.packId === null || row.packId === 'golden-lost-clockwork-library')).toBe(true);
        // Only YYYY-MM-DD day buckets: no ISO time, no timezone, no clock time anywhere.
        expect(everything).not.toMatch(/T\d{2}:\d{2}/);
        expect(everything).not.toMatch(/\d{2}:\d{2}:\d{2}/);
        expect(everything).not.toContain('.000Z');
    });

    test('objective ids come from the canonical catalog only, in catalog order', () => {
        const exported = buildAnonymousCohortExport([receiptDay0, receiptDay1, receiptDay2]);
        const catalog = LEARNING_OBJECTIVES.map((objective) => objective.objectiveId);
        expect(exported.rows.every((row) => catalog.includes(row.objectiveId))).toBe(true);
        const order = exported.rows.map((row) => catalog.indexOf(row.objectiveId));
        expect([...order].sort((a, b) => a - b)).toEqual(order);
    });
});

describe('CSV formula-injection neutralisation (defence in depth)', () => {
    test('prefixes formula leads with a single quote and still quotes RFC 4180 specials', () => {
        expect(csvCell('=CMD|\' /C calc\'!A0')).toBe('\'=CMD|\' /C calc\'!A0');
        expect(csvCell('+1+1')).toBe('\'+1+1');
        expect(csvCell('-2+3')).toBe('\'-2+3');
        expect(csvCell('@SUM(A1)')).toBe('\'@SUM(A1)');
        expect(csvCell('\t=1')).toBe('\'\t=1');
        // A carriage return is a formula lead *and* an RFC 4180 special, so the cell is prefixed and quoted.
        expect(csvCell('\r=1')).toBe(`"'\r=1"`);
        expect(csvCell('  =1')).toBe('\'  =1');
        expect(csvCell('plain-slug')).toBe('plain-slug');
        expect(csvCell('2026-12-02')).toBe('2026-12-02');
        expect(csvCell(42)).toBe('42');
        expect(csvCell(true)).toBe('true');
        expect(csvCell(null)).toBe('');
        expect(csvCell(undefined)).toBe('');
        expect(csvCell('a,b')).toBe('"a,b"');
        expect(csvCell('say "hi"')).toBe('"say ""hi"""');
        expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
    });

    test('an exported CSV line can never begin a cell with a formula character', () => {
        const hostileRow: CohortObjectiveRow = {
            ...buildAnonymousCohortExport([receiptDay0, receiptDay1, receiptDay2]).rows[0],
            packId: '=HYPERLINK("http://evil.example")',
            objectiveId: '+present_simple' as CohortObjectiveRow['objectiveId'],
            dataOrigin: '@real-pilot-anonymous' as CohortObjectiveRow['dataOrigin']
        };
        const line = cohortRowsToCsv([hostileRow]).split('\r\n')[1];
        expect(line).toContain(`'=HYPERLINK(""http://evil.example"")`);
        expect(line).toContain("'+present_simple");
        expect(line).toContain("'@real-pilot-anonymous");
        // The single quote sits inside the quotes where quoting was needed, and never changes the column count.
        expect(line.match(/,/g)?.length).toBe(COHORT_CSV_COLUMNS.length - 1);
    });

    test('a receipt whose pack id looks like a formula is sanitised to no pack before it reaches a row', () => {
        const hostile = buildClassroomReceipt({ now: NOW, packId: '=1+1', events: [answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW })] });
        expect(hostile.packId).toBeNull();
        const exported = buildAnonymousCohortExport([hostile, receiptDay0, receiptDay1, receiptDay2]);
        // The hostile receipt joins the "no pack" group alone and is withheld; the Golden Pack row is still exportable.
        expect(exported.eligible).toBe(true);
        expect(exported.rows.map((row) => row.packId)).toEqual(['golden-lost-clockwork-library']);
        expect(exported.csv).not.toContain('=1+1');
        expect(exported.jsonl).not.toContain('=1+1');
    });
});

describe('cohortExportFileName', () => {
    test('derives a generic date-based file name without learner identity', () => {
        const single = buildAnonymousCohortExport([receiptDay0, receiptDay1, receiptDay2]);
        expect(cohortExportFileName(single, 'csv')).toBe('cohort-export-2026-12-02_2026-12-04.csv');
        expect(cohortExportFileName(single, 'jsonl')).toBe('cohort-export-2026-12-02_2026-12-04.jsonl');
        const oneDay = buildAnonymousCohortExport([receiptDay0, receiptDay0, receiptDay0]);
        expect(cohortExportFileName(oneDay, 'csv')).toBe('cohort-export-2026-12-02.csv');
        expect(cohortExportFileName({ dateBucketStart: null, dateBucketEnd: null }, 'csv')).toBe('cohort-export-no-date.csv');
    });
});
