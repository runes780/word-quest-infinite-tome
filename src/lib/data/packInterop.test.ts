import {
    ANKI_CARD_COLUMNS,
    ANKI_DIRECTIVES,
    MAX_INTEROP_CHARS,
    PACK_CSV_COLUMNS,
    PRIVACY_TEXT_FIELDS,
    SYNTHETIC_SAMPLE_CSV,
    SYNTHETIC_SAMPLE_ITEMS,
    SYNTHETIC_SAMPLE_TITLE,
    ankiCardItemId,
    detectPackInteropFormat,
    exportPackToAnkiTsv,
    exportPackToCsv,
    importPackFromAnkiTsv,
    importPackFromCsv,
    importPackFromText,
    neutralizeSpreadsheetFormula,
    packItemAnkiFields,
    packItemCsvCells,
    parseAnkiBack,
    parseAnkiFront,
    parseAnkiTags,
    parseDelimitedText,
    stripHtmlToText,
    syntheticPracticeItem,
    toItemId,
    type PackInteropImportResult
} from './packInterop';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ID, GOLDEN_UNIT_PACK_ITEM_COUNT } from './goldenUnitPack';
import { inspectStudioItemForSignOff } from './educatorSignOff';
import { LEARNING_OBJECTIVES } from './learningObjectives';
import { MAX_PACK_ITEMS, MIN_PACK_ITEMS, validateUnitPack, type UnitPackItem } from './unitPack';

/**
 * Safe CSV & Anki-compatible TSV Curriculum Interop · Open Pedagogy Standards V5 / S02.
 *
 * Every fixture here is synthetic. The tests pin the guardrails the studio relies on: RFC 4180
 * round-trips in both formats, OWASP formula neutralisation on export, the anti-promotion rule,
 * the whole-import privacy refusal, and the canonical validator / sign-off enforcement.
 */

const FORCED = { assessmentRole: 'practice', transferDistance: 'same-context', attemptKind: 'practice', reviewerStatus: 'educator-edited', supportLevel: 1 } as const;

/** Content that survives a round-trip; ids are regenerated for Anki cards (no id column there). */
function contentOf(item: UnitPackItem) {
    return {
        type: item.type,
        question: item.question,
        options: item.options,
        correctAnswer: item.correctAnswer,
        correctIndex: item.correctIndex,
        explanation: item.explanation,
        hint: item.hint,
        difficulty: item.difficulty,
        questionMode: item.questionMode,
        learningObjectiveId: item.learningObjectiveId,
        skillTag: item.skillTag
    };
}

function expectForcedPractice(items: readonly UnitPackItem[]): void {
    expect(items.length).toBeGreaterThan(0);
    items.forEach((item) => {
        expect(item).toEqual(expect.objectContaining(FORCED));
        expect(item.probeStage).toBeUndefined();
    });
}

function expectBilingualPairs(result: PackInteropImportResult): void {
    expect(result.errorsZh).toHaveLength(result.errors.length);
    expect(result.warningsZh).toHaveLength(result.warnings.length);
    result.rejectedRows.forEach((row) => {
        expect(row.message).not.toBe('');
        expect(row.messageZh).not.toBe('');
        expect(row.row).toBeGreaterThan(0);
    });
    result.errors.forEach((error, index) => expect(result.errorsZh[index]).not.toBe(error));
}

/** A minimal, valid 3-row CSV with hand-written ids and easy-to-spot cells. */
const BASE_ROWS = [
    ['q-one', 'vocab', 'vocab_context_meaning', 'What is a lantern?', 'A lamp you can carry', 'A kind of boat', 'A strong wind', 'A stone wall', 'A lamp you can carry', 'It helps you see.', 'A lantern is a small lamp you can carry.', 'easy', 'choice', 'vocab:lantern'],
    ['q-two', 'grammar', 'past_tense_basic', 'Last Friday, Nina ___ (go) to the market. Choose the past-tense verb.', 'went', 'go', 'goes', 'going', 'went', 'Find the past-time word.', 'Last Friday signals the past, and go is irregular.', 'medium', 'choice', 'past_tense:irregular_went'],
    ['q-three', 'reading', 'reading_detail', 'Read: "Tom watered the beans every morning." What did Tom do?', 'He watered the beans', 'He walked the dog', 'He read a book', 'He cleaned the kitchen', 'He watered the beans', '', 'The sentence says Tom watered the beans.', 'easy', 'choice', '']
];

function csvWith(rows: readonly (readonly string[])[], header: readonly string[] = PACK_CSV_COLUMNS): string {
    const cell = (value: string): string => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
    return `${[header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

const BASE_CSV = csvWith(BASE_ROWS);

/** A deep copy of the base rows, so a test that mutates one cell never leaks into the next test. */
function rowsCopy(): string[][] {
    return BASE_ROWS.map((row) => [...row]);
}

/** One Anki card line with every field RFC-quoted, so multi-line Front/Back fields stay single fields. */
function tsvCard(front: string, back: string, tags: string): string {
    const field = (value: string): string => (/['"\r\n\t]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
    return [front, back, tags].map(field).join('\t');
}

describe('packInterop constants', () => {
    test('publishes the canonical column allowlist in order, the privacy fields, the Anki directives, and the size cap', () => {
        expect(PACK_CSV_COLUMNS).toEqual(['id', 'type', 'learningObjectiveId', 'question', 'optionA', 'optionB', 'optionC', 'optionD', 'correctAnswer', 'hint', 'explanation', 'difficulty', 'questionMode', 'skillTag']);
        expect(PRIVACY_TEXT_FIELDS).toEqual(['question', 'optionA', 'optionB', 'optionC', 'optionD', 'correctAnswer', 'hint', 'explanation', 'skillTag']);
        expect(ANKI_DIRECTIVES).toEqual(['#separator:tab', '#html:false', '#columns:Front\tBack\tTags']);
        expect(ANKI_CARD_COLUMNS).toEqual(['Front', 'Back', 'Tags']);
        expect(MAX_INTEROP_CHARS).toBe(1_000_000);
    });
});

describe('RFC 4180 parser', () => {
    test('handles quoted fields, commas and newlines inside quotes, doubled quotes, CRLF and LF, and a missing final newline', () => {
        const parsed = parseDelimitedText('a,b,c\r\n"x, y","line1\nline2","say ""hi"""\nlast,row', ',');
        expect(parsed).toEqual([
            ['a', 'b', 'c'],
            ['x, y', 'line1\nline2', 'say "hi"'],
            ['last', 'row']
        ]);
        // CRLF inside a quoted field is normalised to LF, matching the app's own text convention.
        expect(parseDelimitedText('"a\r\nb",c', ',')).toEqual([['a\nb', 'c']]);
        // A tab-delimited body with the same rules.
        expect(parseDelimitedText('"a\tb"\tc\n"d"\n', '\t')).toEqual([['a\tb', 'c'], ['d']]);
    });
});

describe('OWASP formula neutralisation', () => {
    test('prefixes every formula-leading cell with a quote on export, in CSV and TSV alike', () => {
        expect(neutralizeSpreadsheetFormula('=SUM(A1:A9)')).toBe("'=SUM(A1:A9)");
        expect(neutralizeSpreadsheetFormula('+cmd')).toBe("'+cmd");
        expect(neutralizeSpreadsheetFormula('-1')).toBe("'-1");
        expect(neutralizeSpreadsheetFormula('@foo')).toBe("'@foo");
        expect(neutralizeSpreadsheetFormula('  =1+1')).toBe("'  =1+1");
        expect(neutralizeSpreadsheetFormula('\t=1')).toBe("'\t=1");
        expect(neutralizeSpreadsheetFormula('\r=1')).toBe("'\r=1");
        expect(neutralizeSpreadsheetFormula('ordinary text')).toBe('ordinary text');
        expect(neutralizeSpreadsheetFormula('')).toBe('');
    });

    test('every cell of a hostile item is neutralised in the CSV, and the import restores the original text', () => {
        const hostile = syntheticPracticeItem({
            id: 'hostile-cells',
            type: 'vocab',
            learningObjectiveId: 'vocab_context_meaning',
            question: '=HYPERLINK("http://example.invalid")',
            options: ['+cmd', '-1', '@foo', 'safe'],
            correctAnswer: 'safe',
            explanation: '=SUM(A1:A2)',
            hint: '+think about light',
            skillTag: '-tag',
            difficulty: 'easy',
            questionMode: 'choice'
        });
        const { csv } = exportPackToCsv({ packId: 'hostile-pack', title: 'Hostile', items: [hostile, ...SYNTHETIC_SAMPLE_ITEMS.slice(0, 3)] });
        const line = csv.split('\r\n')[1];
        expect(line.startsWith('hostile-cells,vocab,vocab_context_meaning,"\'=HYPERLINK(""http://example.invalid"")",\'+cmd,\'-1,\'@foo,safe,safe,\'+think about light,\'=SUM(A1:A2),easy,choice,\'-tag')).toBe(true);
        expect(csv.split('\r\n')[1]).toBe(line);
        const restored = importPackFromCsv(csv);
        expect(restored.ok).toBe(true);
        expect(restored.items[0]).toEqual(expect.objectContaining({ id: 'hostile-cells', question: '=HYPERLINK("http://example.invalid")', options: ['+cmd', '-1', '@foo', 'safe'], explanation: '=SUM(A1:A2)', hint: '+think about light', skillTag: '-tag' }));
    });

    test('neutralises the Anki Front field the same way and round-trips it', () => {
        const hostile = syntheticPracticeItem({
            id: 'hostile-front',
            type: 'vocab',
            learningObjectiveId: 'vocab_context_meaning',
            question: '=cmd|calc',
            options: ['a lamp', 'a boat', 'a wind', 'a wall'],
            correctAnswer: 'a lamp',
            explanation: 'Plain explanation.',
            skillTag: 'vocab:lamp',
            difficulty: 'easy',
            questionMode: 'choice'
        });
        const { tsv } = exportPackToAnkiTsv({ packId: 'hostile-pack', title: 'Hostile', items: [hostile, ...SYNTHETIC_SAMPLE_ITEMS.slice(0, 3)] });
        const firstCard = tsv.split('\r\n')[3];
        expect(firstCard.startsWith('"\'=cmd|calc\nA) a lamp')).toBe(true);
        const restored = importPackFromAnkiTsv(tsv);
        expect(restored.ok).toBe(true);
        expect(restored.items[0].question).toBe('=cmd|calc');
    });
});

describe('exportPackToCsv', () => {
    test('emits the canonical header, one RFC 4180 row per item, CRLF line endings, and a clean filename', () => {
        const pack = { packId: 'My Pack', title: 'My Pack', items: [...SYNTHETIC_SAMPLE_ITEMS] };
        const exported = exportPackToCsv(pack);
        expect(exported.rowCount).toBe(4);
        expect(exported.fileName).toBe('my-pack.csv');
        expect(exported.csv.startsWith(`${PACK_CSV_COLUMNS.join(',')}\r\n`)).toBe(true);
        expect(exported.csv.endsWith('\r\n')).toBe(true);
        expect(exported.csv.split('\r\n').filter(Boolean)).toHaveLength(5);
        // Quotes inside a stem are doubled; a comma inside an explanation forces quoting.
        expect(exported.csv).toContain('"Read the sentence: ""A tall lantern lit the harbour path."" What is a lantern?"');
        expect(exported.csv).toContain('"A bridge crosses from one side to the other, high above the water, so it is over the river."');
        // An absent hint is an empty cell, never the string "undefined".
        expect(exported.csv).toContain('sample-grammar-bridge,grammar,preposition_place_time,The old bridge is ___ the river. Choose the correct preposition.,over,under,in,at,over,,');
        expect(exported.csv).not.toMatch(/undefined|null/);
    });

    test('packItemCsvCells follows the column order exactly', () => {
        const [item] = SYNTHETIC_SAMPLE_ITEMS;
        expect(packItemCsvCells(item)).toEqual([
            'sample-vocab-lantern', 'vocab', 'vocab_context_meaning', item.question, ...item.options, item.correctAnswer, item.hint, item.explanation, 'easy', 'choice', 'vocab:lantern'
        ]);
    });
});

describe('CSV round-trip', () => {
    test('restores every content field of a pack exported from the studio, including commas, quotes and embedded newlines', () => {
        const tricky = syntheticPracticeItem({
            id: 'tricky-roundtrip',
            type: 'reading',
            learningObjectiveId: 'reading_inference',
            question: 'Read the note:\n"Mia — back at six."\nWhere is Mia in the morning?',
            options: ['At school, I think', 'At home', 'At the park', 'On a bus'],
            correctAnswer: 'At school, I think',
            explanation: 'The note says "back at six", so Mia is somewhere else until six.\nSchool is the best guess.',
            hint: 'Read the quoted words carefully.',
            skillTag: 'reading_inference:notes',
            difficulty: 'hard',
            questionMode: 'choice'
        });
        const items = [...SYNTHETIC_SAMPLE_ITEMS.slice(0, 3), tricky];
        const { csv } = exportPackToCsv({ packId: 'round-trip', title: 'Round Trip', items });
        const result = importPackFromCsv(csv);
        expect(result.ok).toBe(true);
        expect(result.detectedFormat).toBe('csv');
        expect(result.errors).toEqual([]);
        expect(result.rejectedRows).toEqual([]);
        expect(result.privacyWarning).toBeNull();
        expect(result.items.map(contentOf)).toEqual(items.map(contentOf));
        expect(result.items.map((item) => item.id)).toEqual(items.map((item) => item.id));
        expect(result.items.map((item) => [item.itemFamilyId, item.contextId, item.sourceContextSpan])).toEqual(items.map((item) => [item.itemFamilyId, item.contextId, item.sourceContextSpan]));
        expectForcedPractice(result.items);
    });

    test('accepts a UTF-8 BOM, LF-only line endings, blank trailing lines, and a case-insensitive trimmed header with aliases', () => {
        const header = [' ID ', 'Type', 'Learning Objective', 'Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct Answer', 'Hint', 'Explanation', 'Difficulty', 'Question Mode', 'Skill Tag'];
        const rows = BASE_ROWS.map((row) => row.map((cell) => cell.replace(/"/g, '')));
        const quote = (value: string): string => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
        const lenient = `\uFEFF${[header, ...rows].map((row) => row.map(quote).join(',')).join('\n')}\n\n\n`;
        const result = importPackFromCsv(lenient);
        expect(result.ok).toBe(true);
        expect(result.items).toHaveLength(3);
        expect(result.items.map((item) => item.id)).toEqual(['q-one', 'q-two', 'q-three']);
        expect(result.items[1].learningObjectiveId).toBe('past_tense_basic');
        expect(result.warnings).toEqual([expect.stringContaining('advisory notes')]);
    });

    test('treats hint and skillTag as optional columns but requires every other column', () => {
        const header = PACK_CSV_COLUMNS.filter((column) => column !== 'hint' && column !== 'skillTag');
        const rows = BASE_ROWS.map((row) => row.filter((_cell, index) => index !== 9 && index !== 13));
        const result = importPackFromCsv(csvWith(rows, header));
        expect(result.ok).toBe(true);
        expect(result.items.every((item) => item.hint === undefined)).toBe(true);
        expect(result.items.every((item) => item.skillTag === `${item.learningObjectiveId}:pack`)).toBe(true);

        const missingTwo = importPackFromCsv(csvWith(BASE_ROWS, header.filter((column) => column !== 'optionC' && column !== 'difficulty')));
        expect(missingTwo.ok).toBe(false);
        expect(missingTwo.items).toEqual([]);
        expect(missingTwo.errors[0]).toBe('The header is missing these columns: optionC, difficulty.');
        expectBilingualPairs(missingTwo);
    });

    test('refuses a header it cannot recognise at all', () => {
        const result = importPackFromCsv('name,email,score\nAda,ada@example.invalid,9\n');
        expect(result.ok).toBe(false);
        expect(result.errors[0]).toMatch(/Could not recognise a header/);
    });

    test('normalises hand-written ids into valid slugs and says so', () => {
        const rows = [
            [...BASE_ROWS[0].slice(0, 1).map(() => 'Q1'), ...BASE_ROWS[0].slice(1)],
            [...BASE_ROWS[1].slice(0, 1).map(() => 'Item Two'), ...BASE_ROWS[1].slice(1)],
            [...BASE_ROWS[2].slice(0, 1).map(() => '1'), ...BASE_ROWS[2].slice(1)]
        ];
        const result = importPackFromCsv(csvWith(rows));
        expect(result.ok).toBe(true);
        expect(result.items.map((item) => item.id)).toEqual(['q1', 'item-two', 'item-1']);
        // Three id notes in row order, then the standing advisory note about coaching.
        expect(result.warnings.slice(0, 3)).toEqual([
            'Row 2: id "Q1" was normalised to "q1".',
            'Row 3: id "Item Two" was normalised to "item-two".',
            'Row 4: id "1" was normalised to "item-1".'
        ]);
        expect(result.warnings).toHaveLength(4);
        expect(result.warningsZh[0]).toBe('第 2 行：id“Q1”已规范为“q1”。');
        expect(toItemId('', 'row-9')).toEqual({ id: 'row-9', changed: true });
        expect(toItemId('valid-id', 'row-9')).toEqual({ id: 'valid-id', changed: false });
    });

    test('resolves a catalog alias for the objective column and canonicalises it with a warning', () => {
        const rows = BASE_ROWS.map((row, index) => (index === 1 ? [...row.slice(0, 2), 'past_tense', ...row.slice(3)] : [...row]));
        const result = importPackFromCsv(csvWith(rows));
        expect(result.ok).toBe(true);
        expect(result.items[1].learningObjectiveId).toBe('past_tense_basic');
        expect(result.warnings[0]).toBe('Row 3: objective "past_tense" is a catalog alias and was canonicalised to "past_tense_basic".');
    });
});

describe('exportPackToAnkiTsv', () => {
    const pack = { packId: 'anki-sample', title: 'Anki Sample', items: [...SYNTHETIC_SAMPLE_ITEMS] };

    test('writes the Anki 2.1.54+ directives, then one RFC-quoted card per item with no header row and no HTML', () => {
        const exported = exportPackToAnkiTsv(pack);
        expect(exported.cardCount).toBe(4);
        expect(exported.fileName).toBe('anki-sample.tsv');
        const lines = exported.tsv.split('\r\n');
        expect(lines.slice(0, 3)).toEqual(['#separator:tab', '#html:false', '#columns:Front\tBack\tTags']);
        expect(lines[3]).toBe('"Read the sentence: ""A tall lantern lit the harbour path."" What is a lantern?\nA) A lamp you can carry\nB) A kind of boat\nC) A strong wind\nD) A stone wall\nHint: It helps you see in the dark."\t"Answer: A lamp you can carry\nExplanation: A lantern is a small lamp you can carry. In the sentence it lights the harbour path."\tword-quest objective::vocab_context_meaning type::vocab difficulty::easy');
        // The item without a hint has no Hint line.
        expect(lines[6].startsWith('"The old bridge is ___ the river. Choose the correct preposition.\nA) over\nB) under\nC) in\nD) at"\t')).toBe(true);
        expect(lines[6]).not.toContain('Hint:');
        expect(lines[6]).toContain('word-quest objective::preposition_place_time type::grammar difficulty::medium');
        expect(exported.tsv.endsWith('\r\n')).toBe(true);
        expect(exported.tsv).not.toMatch(/<[a-z]/i);
        expect(exported.tsv).not.toContain('undefined');
        // No header row: Anki treats the #columns directive as the header, so a data line follows at once.
        expect(exported.tsv.split('\r\n').filter(Boolean)).toHaveLength(7);
        expect(exported.tsv.split('\r\n')).toHaveLength(8);
    });

    test('packItemAnkiFields lays out Front, Back and Tags exactly', () => {
        const [item] = SYNTHETIC_SAMPLE_ITEMS;
        expect(packItemAnkiFields(item)).toEqual([
            'Read the sentence: "A tall lantern lit the harbour path." What is a lantern?\nA) A lamp you can carry\nB) A kind of boat\nC) A strong wind\nD) A stone wall\nHint: It helps you see in the dark.',
            'Answer: A lamp you can carry\nExplanation: A lantern is a small lamp you can carry. In the sentence it lights the harbour path.',
            'word-quest objective::vocab_context_meaning type::vocab difficulty::easy'
        ]);
    });
});

describe('Anki TSV round-trip', () => {
    test('re-imports a Word-Quest deck through importPackFromAnkiTsv with every content field intact and practice forced', () => {
        const tricky = syntheticPracticeItem({
            id: 'tricky-anki',
            type: 'reading',
            learningObjectiveId: 'reading_inference',
            question: 'Read the note:\n"Mia — back at six."\nWhere is Mia in the morning?',
            options: ['At school, I think', 'At home', 'At the park', 'On a bus'],
            correctAnswer: 'At school, I think',
            explanation: 'The note says "back at six", so Mia is somewhere else until six.\nSchool is the best guess.',
            hint: 'Read the quoted words carefully.',
            skillTag: 'reading_inference:notes',
            difficulty: 'hard',
            questionMode: 'choice'
        });
        const items = [...SYNTHETIC_SAMPLE_ITEMS.slice(0, 3), tricky];
        const { tsv } = exportPackToAnkiTsv({ packId: 'anki-round-trip', title: 'Anki Round Trip', items });
        const result = importPackFromAnkiTsv(tsv);
        expect(result.ok).toBe(true);
        expect(result.detectedFormat).toBe('anki-tsv');
        expect(result.rejectedRows).toEqual([]);
        // Cards carry no id, skill tag or question mode, so those are regenerated; everything else round-trips exactly.
        expect(result.items.map((item) => ({ ...contentOf(item), skillTag: undefined }))).toEqual(items.map((item) => ({ ...contentOf(item), skillTag: undefined })));
        expect(result.items[0].id).toBe(ankiCardItemId(items[0].question, 1));
        expect(result.items[3].id).toBe(ankiCardItemId(items[3].question, 1));
        expect(result.items[0].id).toMatch(/^anki-read-the-sentence-a-tall-lantern-lit-the-[a-z0-9]{6}$/);
        expect(result.items[3].id).toMatch(/^anki-read-the-note-mia-back-at-six-where-is-mi-[a-z0-9]{6}$/);
        // Short stems keep a plain slug; long ones stay distinct; a stem without Latin letters or digits falls back to the row.
        expect(ankiCardItemId('Where is the cat?', 7)).toBe('anki-where-is-the-cat');
        expect(ankiCardItemId('小猫在哪里？', 7)).toBe('anki-card-7');
        expect(ankiCardItemId(items[0].question, 1)).not.toBe(ankiCardItemId(`${items[0].question} And then?`, 1));
        expect(result.items.every((item) => item.skillTag === `${item.learningObjectiveId}:pack`)).toBe(true);
        expectForcedPractice(result.items);
        expect(result.blockingSignOffCount).toBe(0);
    });

    test('auto-detects the deck through importPackFromText(raw, "auto") and a CSV likewise', () => {
        const { tsv } = exportPackToAnkiTsv({ packId: 'auto-detect', title: 'Auto', items: [...SYNTHETIC_SAMPLE_ITEMS] });
        const anki = importPackFromText(tsv, 'auto');
        expect(anki.ok).toBe(true);
        expect(anki.detectedFormat).toBe('anki-tsv');
        expect(anki.items).toHaveLength(4);
        const csv = importPackFromText(SYNTHETIC_SAMPLE_CSV, 'auto');
        expect(csv.ok).toBe(true);
        expect(csv.detectedFormat).toBe('csv');
        expect(csv.items.map(contentOf)).toEqual(SYNTHETIC_SAMPLE_ITEMS.map(contentOf));
        // An explicit format is honoured.
        expect(importPackFromText(SYNTHETIC_SAMPLE_CSV, 'csv').ok).toBe(true);
        expect(importPackFromText(tsv, 'anki-tsv').ok).toBe(true);
        // An explicit wrong format fails honestly rather than mis-reading.
        const wrong = importPackFromText(tsv, 'csv');
        expect(wrong.ok).toBe(false);
        expect(wrong.errors[0]).toMatch(/Could not recognise a header/);
    });

    test('detectPackInteropFormat: an opening directive or a tab in the first line means Anki TSV, otherwise CSV', () => {
        expect(detectPackInteropFormat('#separator:tab\n#html:false\n')).toBe('anki-tsv');
        expect(detectPackInteropFormat('\uFEFF#separator:tab\n')).toBe('anki-tsv');
        expect(detectPackInteropFormat('id\ttype\tquestion\n')).toBe('anki-tsv');
        expect(detectPackInteropFormat('id,type,question\n')).toBe('csv');
        expect(detectPackInteropFormat('')).toBe('csv');
    });

    test('parses Front, Back and Tags helpers, including multi-line parts', () => {
        expect(parseAnkiFront('Stem line one\nstem line two\nA) first\ncontinued\nB) second\nC) third\nD) fourth\nHint: be careful\nand check twice')).toEqual({
            stem: 'Stem line one\nstem line two',
            options: ['first\ncontinued', 'second', 'third', 'fourth'],
            hint: 'be careful\nand check twice'
        });
        expect(parseAnkiFront('No options here')).toEqual({ error: 'anki-missing-options' });
        expect(parseAnkiFront('S\nA) x\nC) missing B')).toEqual({ error: 'anki-missing-options' });
        expect(parseAnkiBack('Answer: went\nExplanation: because\nof yesterday')).toEqual({ answer: 'went', explanation: 'because\nof yesterday' });
        expect(parseAnkiBack('went\nExplanation: x')).toEqual({ error: 'anki-missing-answer' });
        expect(parseAnkiBack('Answer: went')).toEqual({ error: 'anki-missing-explanation' });
        expect(parseAnkiTags('word-quest objective::past_tense_basic type::grammar other difficulty::hard Objective::reading_detail')).toEqual({ objective: 'reading_detail', type: 'grammar', difficulty: 'hard' });
        expect(parseAnkiTags('')).toEqual({});
    });

    test('strips HTML only when a deck declares #html:true, with a warning; #separator:comma is refused', () => {
        const cards = [
            'Pick the past form.<br>A) went<br>B) go<br>C) goes<br>D) going\t<b>Answer:</b> went<br>Explanation: yesterday\tword-quest objective::past_tense_basic type::grammar',
            'Which word means a light you carry?<br>A) lamp<br>B) boat<br>C) wind<br>D) wall\tAnswer: lamp<br>Explanation: it lights.\tword-quest objective::vocab_context_meaning type::vocab',
            'Where is the cat sitting? Choose the preposition.<br>A) under<br>B) over<br>C) in<br>D) at\tAnswer: under<br>Explanation: place.\tword-quest objective::preposition_place_time type::grammar'
        ];
        const htmlDeck = `#separator:tab\n#html:true\n${cards.join('\n')}\n`;
        const result = importPackFromAnkiTsv(htmlDeck);
        expect(result.ok).toBe(true);
        expect(result.items.map((item) => item.question)).toEqual(['Pick the past form.', 'Which word means a light you carry?', 'Where is the cat sitting? Choose the preposition.']);
        expect(result.items[0].correctAnswer).toBe('went');
        expect(result.warnings[0]).toBe('The deck declared #html:true, so HTML tags were stripped from every card before import.');
        expect(stripHtmlToText('<p>Tom &amp; Mia &lt;3&nbsp;&quot;beans&quot;</p>')).toBe('Tom & Mia <3 "beans"\n');

        const refused = importPackFromAnkiTsv('#separator:comma\n#html:false\nid,type\n');
        expect(refused.ok).toBe(false);
        expect(refused.errors[0]).toMatch(/Unsupported "#separator:comma"/);
    });

    test('rejects foreign cards that are not Word-Quest cards, names the row, and explains a deck left too short', () => {
        const deck = [
            ...ANKI_DIRECTIVES,
            'Bonjour\tHello\tfrench greeting',
            'Perro\tDog\tspanish',
            'Gato\tCat\tspanish'
        ].join('\r\n');
        const result = importPackFromAnkiTsv(deck);
        expect(result.ok).toBe(false);
        expect(result.items).toEqual([]);
        expect(result.rejectedRows.map((row) => [row.row, row.reason])).toEqual([[4, 'anki-missing-options'], [5, 'anki-missing-options'], [6, 'anki-missing-options']]);
        expect(result.errors[0]).toBe('3 cards could not be read as Word-Quest cards (see the rejected rows), leaving only 0 readable items; a pack needs at least 3.');
        expectBilingualPairs(result);

        // Two readable cards plus one foreign card: still too short, and the foreign row is named. Multi-line fields are RFC-quoted, as Anki writes them.
        const short = importPackFromAnkiTsv([
            ...ANKI_DIRECTIVES,
            tsvCard('Which word means a light you carry?\nA) lamp\nB) boat\nC) wind\nD) wall', 'Answer: lamp\nExplanation: it lights.', 'word-quest objective::vocab_context_meaning type::vocab'),
            tsvCard('Where is the cat sitting? Choose the preposition.\nA) under\nB) over\nC) in\nD) at', 'Answer: under\nExplanation: place.', 'word-quest objective::preposition_place_time type::grammar'),
            'Perro\tDog\tspanish'
        ].join('\n'));
        expect(short.ok).toBe(false);
        expect(short.rejectedRows).toEqual([expect.objectContaining({ row: 6, reason: 'anki-missing-options' })]);
        expect(short.errors[0]).toMatch(/1 card could not be read/);
    });

    test('imports a headerless three-column deck, warns about extra columns, and falls back to the objective domain for the type', () => {
        const deck = [
            `${tsvCard('Which word means a light you carry?\nA) lamp\nB) boat\nC) wind\nD) wall', 'Answer: lamp\nExplanation: it lights.', 'word-quest objective::vocab_context_meaning')}\textra`,
            `${tsvCard('Pick the past form.\nA) went\nB) go\nC) goes\nD) going', 'Answer: went\nExplanation: yesterday.', 'word-quest objective::past_tense_basic')}\textra`,
            `${tsvCard('Where is the cat sitting? Choose the preposition.\nA) under\nB) over\nC) in\nD) at', 'Answer: under\nExplanation: place.', 'word-quest objective::preposition_place_time')}\textra`
        ].join('\n');
        const result = importPackFromAnkiTsv(deck);
        expect(result.ok).toBe(true);
        expect(result.detectedFormat).toBe('anki-tsv');
        expect(result.items.map((item) => item.type)).toEqual(['vocab', 'grammar', 'grammar']);
        expect(result.items.every((item) => item.difficulty === 'medium' && item.questionMode === 'choice')).toBe(true);
        expect(result.items.map((item) => item.question)).toEqual(['Which word means a light you carry?', 'Pick the past form.', 'Where is the cat sitting? Choose the preposition.']);
        expect(result.warnings).toEqual(['Row 1: 1 extra column after Tags was ignored.', 'Row 2: 1 extra column after Tags was ignored.', 'Row 3: 1 extra column after Tags was ignored.', expect.stringContaining('advisory notes')]);
    });
});

describe('structured tab-delimited TSV', () => {
    test('imports a table headed by PACK_CSV_COLUMNS through importPackFromAnkiTsv and auto-detection', () => {
        const header = PACK_CSV_COLUMNS.join('\t');
        const rows = BASE_ROWS.map((row) => row.join('\t'));
        const tsv = `${header}\n${rows.join('\n')}\n`;
        const result = importPackFromAnkiTsv(tsv);
        expect(result.ok).toBe(true);
        expect(result.detectedFormat).toBe('anki-tsv');
        expect(result.items.map((item) => item.id)).toEqual(['q-one', 'q-two', 'q-three']);
        expect(result.items[0].skillTag).toBe('vocab:lantern');
        expect(result.items[1].hint).toBe('Find the past-time word.');
        expectForcedPractice(result.items);

        const auto = importPackFromText(tsv, 'auto');
        expect(auto.ok).toBe(true);
        expect(auto.detectedFormat).toBe('anki-tsv');
        expect(auto.items.map((item) => item.id)).toEqual(['q-one', 'q-two', 'q-three']);
    });

    test('a #columns directive with the Word Quest columns also works, and the row numbers count directives and header', () => {
        const header = PACK_CSV_COLUMNS.join('\t');
        const rows = BASE_ROWS.map((row) => row.join('\t'));
        const bad = [...rows];
        bad[1] = rows[1].replace('\twent\tFind', '\tnot-an-option\tFind');
        const tsv = `#separator:tab\n#html:false\n#columns:${header}\n${bad.join('\n')}\n`;
        const result = importPackFromAnkiTsv(tsv);
        expect(result.ok).toBe(false);
        expect(result.rejectedRows).toEqual([expect.objectContaining({ row: 5, itemId: 'q-two', reason: 'answer-key-mismatch' })]);
        expect(result.errors[0]).toBe(`Only 2 items survived validation (the minimum is ${MIN_PACK_ITEMS}); fix the rejected rows and import again.`);
    });
});

describe('anti-promotion guarantee', () => {
    test('claims of delayed-probe, transfer, educator-approved, support 0, probe stage or transfer distance never survive a CSV import', () => {
        const header = [...PACK_CSV_COLUMNS, 'assessmentRole', 'reviewerStatus', 'transferDistance', 'probeStage', 'supportLevel', 'attemptKind'];
        const rows = BASE_ROWS.map((row, index) => [
            ...row,
            index === 0 ? 'delayed-probe' : 'transfer',
            index === 1 ? 'system-reviewed' : 'educator-approved',
            'far',
            'day-7',
            '0',
            index === 0 ? 'review' : 'transfer'
        ]);
        const result = importPackFromCsv(csvWith(rows, header));
        expect(result.ok).toBe(true);
        expect(result.items).toHaveLength(3);
        expectForcedPractice(result.items);
        // Every imported item would FAIL the measurement-context audit if it kept its claim: support level 1 proves the demotion.
        result.items.forEach((item) => {
            expect(inspectStudioItemForSignOff(item).checks.find((check) => check.id === 'measurement-context')?.detail).toBe('Practice item: no measurement context is required for approval.');
        });
        expect(result.warnings).toEqual([
            'Row 2 declares assessmentRole "delayed-probe" in the file. Imported items always start as practice · educator-edited with support level 1; sign each one off in the studio to promote it.',
            'Rows 3, 4 declare assessmentRole "transfer" in the file. Imported items always start as practice · educator-edited with support level 1; sign each one off in the studio to promote it.',
            'Rows 2, 4 declare reviewerStatus "educator-approved" in the file. Imported items always start as practice · educator-edited with support level 1; sign each one off in the studio to promote it.',
            'Row 3 declares reviewerStatus "system-reviewed" in the file. Imported items always start as practice · educator-edited with support level 1; sign each one off in the studio to promote it.',
            'Rows 2, 3, 4 declare transferDistance "far" in the file. Imported items always start as practice · educator-edited with support level 1; sign each one off in the studio to promote it.',
            'Rows 2, 3, 4 declare probeStage "day-7" in the file. Imported items always start as practice · educator-edited with support level 1; sign each one off in the studio to promote it.',
            'Rows 2, 3, 4 declare supportLevel "0" in the file. Imported items always start as practice · educator-edited with support level 1; sign each one off in the studio to promote it.',
            'Row 2 declares attemptKind "review" in the file. Imported items always start as practice · educator-edited with support level 1; sign each one off in the studio to promote it.',
            'Rows 3, 4 declare attemptKind "transfer" in the file. Imported items always start as practice · educator-edited with support level 1; sign each one off in the studio to promote it.',
            expect.stringContaining('advisory notes')
        ]);
        expect(result.warningsZh[0]).toBe('第 2 行在文件中声明了 assessmentRole“delayed-probe”。导入的题目一律以 practice · educator-edited、支架等级 1 开始；如需提升，请在工作室中逐题签字确认。');
    });

    test('an imported pack is stable: re-exporting and re-importing it yields identical content, and no measurement role ever appears', () => {
        const first = importPackFromCsv(SYNTHETIC_SAMPLE_CSV);
        expect(first.ok).toBe(true);
        const again = importPackFromText(exportPackToCsv({ packId: 'again', title: 'Again', items: first.items }).csv);
        expect(again.ok).toBe(true);
        expect(again.items).toEqual(first.items);
        const revalidated = validateUnitPack({ format: 'word-quest-unit-pack', version: 1, packId: 're-check', title: 'Re-check', reviewerStatus: 'system-reviewed', items: again.items });
        expect(revalidated.valid).toBe(true);
        expect(revalidated.errors).toEqual([]);
        expect(revalidated.pack?.items.every((item) => item.assessmentRole === 'practice' && item.reviewerStatus === 'educator-edited')).toBe(true);
    });
});

describe('zero-PII privacy block', () => {
    test('an e-mail address in any text cell refuses the whole import: ok false, zero items, a privacyWarning naming row, column and match', () => {
        PRIVACY_TEXT_FIELDS.forEach((field) => {
            const columnIndex = PACK_CSV_COLUMNS.indexOf(field);
            const rows = rowsCopy();
            rows[1][columnIndex] = `${rows[1][columnIndex]} Contact ada.lovelace@example.invalid`;
            const result = importPackFromCsv(csvWith(rows));
            expect([result.ok, field]).toEqual([false, field]);
            expect(result.items).toEqual([]);
            expect(result.privacyWarning).toEqual(expect.objectContaining({ row: 3, field, match: 'ada.lovelace@example.invalid', reasons: ['email'] }));
            expect(result.privacyWarning?.message).toBe(`Row 3, column "${field}" contains an email address: "ada.lovelace@example.invalid". The whole import was refused and nothing was loaded — remove the contact detail and import again.`);
            expect(result.privacyWarning?.messageZh).toContain('第 3 行的“' + field + '”列包含电子邮件地址：ada.lovelace@example.invalid');
            expect(result.errors).toEqual([result.privacyWarning?.message]);
            expect(result.errorsZh).toEqual([result.privacyWarning?.messageZh]);
            expect(result.rejectedRows).toEqual([]);
        });
    });

    test('a phone number in an option refuses the import and names the matched digits', () => {
        const rows = rowsCopy();
        rows[2][5] = 'Call +1 555 0100 123 now';
        const result = importPackFromCsv(csvWith(rows));
        expect(result.ok).toBe(false);
        expect(result.items).toEqual([]);
        expect(result.privacyWarning).toEqual(expect.objectContaining({ row: 4, field: 'optionB', match: '+1 555 0100 123', reasons: ['phone'] }));
        expect(result.errors[0]).toContain('contains a phone number: "+1 555 0100 123"');
        expect(result.errorsZh[0]).toContain('包含电话号码：+1 555 0100 123');
    });

    test('normal lesson text with a year, a clock time or a short number stays silent', () => {
        const rows = rowsCopy();
        rows[0][3] = 'Read: "At 9 o’clock in 2024, Tom saw 3 geese." What time was it?';
        rows[0][4] = '9 o’clock';
        rows[0][8] = '9 o’clock';
        const result = importPackFromCsv(csvWith(rows));
        expect(result.ok).toBe(true);
        expect(result.privacyWarning).toBeNull();
    });

    test('the Anki card path runs the same privacy block on the stem, options, answer, explanation and hint', () => {
        const deck = [
            ...ANKI_DIRECTIVES,
            tsvCard('Email me at teacher@example.invalid for the stem\nA) lamp\nB) boat\nC) wind\nD) wall', 'Answer: lamp\nExplanation: it lights.', 'word-quest objective::vocab_context_meaning type::vocab'),
            tsvCard('Which word means a light you carry?\nA) lamp\nB) boat\nC) wind\nD) wall', 'Answer: lamp\nExplanation: call 555-010-1234.', 'word-quest objective::vocab_context_meaning type::vocab'),
            tsvCard('Where is the cat sitting? Choose the preposition.\nA) under\nB) over\nC) in\nD) at', 'Answer: under\nExplanation: place.', 'word-quest objective::preposition_place_time type::grammar')
        ].join('\n');
        const result = importPackFromAnkiTsv(deck);
        expect(result.ok).toBe(false);
        expect(result.items).toEqual([]);
        expect(result.privacyWarning).toEqual(expect.objectContaining({ row: 4, field: 'question', match: 'teacher@example.invalid', reasons: ['email'] }));

        // A phone number in the explanation of the second card is caught once the first card is clean.
        const phone = importPackFromAnkiTsv([
            ...ANKI_DIRECTIVES,
            tsvCard('Which word means a light you carry?\nA) lamp\nB) boat\nC) wind\nD) wall', 'Answer: lamp\nExplanation: it lights.', 'word-quest objective::vocab_context_meaning type::vocab'),
            tsvCard('Pick the past form.\nA) went\nB) go\nC) goes\nD) going', 'Answer: went\nExplanation: call 555-010-1234.', 'word-quest objective::past_tense_basic type::grammar'),
            tsvCard('Where is the cat sitting? Choose the preposition.\nA) under\nB) over\nC) in\nD) at', 'Answer: under\nExplanation: place.', 'word-quest objective::preposition_place_time type::grammar')
        ].join('\n'));
        expect(phone.ok).toBe(false);
        expect(phone.privacyWarning).toEqual(expect.objectContaining({ row: 5, field: 'explanation', match: '555-010-1234', reasons: ['phone'] }));
    });
});

describe('validator & sign-off enforcement', () => {
    test('a grammar stem that prints its answer is rejected and named, and the pack is refused when too little remains', () => {
        const rows = rowsCopy();
        rows[1][3] = 'Last Friday, Nina went to the market. Choose the past-tense verb.';
        const result = importPackFromCsv(csvWith(rows));
        expect(result.ok).toBe(false);
        expect(result.items).toEqual([]);
        expect(result.rejectedRows).toEqual([expect.objectContaining({ row: 3, itemId: 'q-two', reason: 'answer-leaking-stem' })]);
        expect(result.rejectedRows[0].messageZh).toBe('语法题干直接印出了答案；请改为在括号中给出动词原形或提供线索。');
        expect(result.errors[0]).toBe(`Only 2 items survived validation (the minimum is ${MIN_PACK_ITEMS}); fix the rejected rows and import again.`);
        expectBilingualPairs(result);
    });

    test('a hint that prints the answer is a blocking sign-off audit: that row is rejected, counted, and the rest import', () => {
        const rows = [...rowsCopy(), BASE_ROWS[0].map((cell, index) => (index === 0 ? 'q-four' : index === 3 ? 'Second lantern question: what lights the path?' : cell))];
        rows[1][9] = 'The answer is went.';
        const result = importPackFromCsv(csvWith(rows));
        expect(result.ok).toBe(true);
        expect(result.items.map((item) => item.id)).toEqual(['q-one', 'q-three', 'q-four']);
        expect(result.blockingSignOffCount).toBe(1);
        expect(result.advisorySignOffCount).toBe(3);
        expect(result.rejectedRows).toEqual([expect.objectContaining({ row: 3, itemId: 'q-two', reason: 'no-hint-leak', checkId: 'no-hint-leak' })]);
        expect(result.rejectedRows[0].message).toBe('The hint prints the answer "went". Point to the clue instead.');
        expect(result.rejectedRows[0].messageZh).toBe('提示印出了答案“went”。请改为指向线索。');
        expect(result.warnings).toContain('1 row was rejected (1 by a blocking quality check); the other rows were imported.');
        expect(result.warnings).toContain(`3 imported items carry advisory notes in the sign-off queue (no bilingual distractor coaching yet). Advisories never block approval; add coaching tips in the studio if you can.`);
        // Every item that made it is ready to approve on its blocking checks.
        result.items.forEach((item) => expect(inspectStudioItemForSignOff(item).readyToApprove).toBe(true));
    });

    test('an answer key that names no option is rejected with the row and item id', () => {
        const rows = rowsCopy();
        rows[0][8] = 'a lighthouse';
        const result = importPackFromCsv(csvWith([...rows, BASE_ROWS[1].map((cell, index) => (index === 0 ? 'q-four' : cell))]));
        expect(result.ok).toBe(true);
        expect(result.items.map((item) => item.id)).toEqual(['q-two', 'q-three', 'q-four']);
        expect(result.rejectedRows).toEqual([expect.objectContaining({ row: 2, itemId: 'q-one', reason: 'answer-key-mismatch', message: '"correctAnswer" must match one of the four options exactly.' })]);
    });

    test('an unknown objective, a bad enum, a duplicate id and four non-distinct options are each quarantined by the canonical validator', () => {
        const rows = rowsCopy();
        rows[0][2] = 'future_perfect';
        rows[2][0] = 'q-two';
        rows.push(
            BASE_ROWS[2].map((cell, index) => (index === 0 ? 'q-four' : index === 1 ? 'listening' : cell)),
            BASE_ROWS[0].map((cell, index) => (index === 0 ? 'q-five' : index === 4 || index === 5 ? 'same' : cell))
        );
        const result = importPackFromCsv(csvWith(rows));
        expect(result.ok).toBe(false);
        expect(result.items).toEqual([]);
        expect(result.rejectedRows.map((row) => [row.row, row.itemId, row.reason])).toEqual([
            [2, 'q-one', 'unknown-objective'],
            [4, 'q-two', 'duplicate-item-id'],
            [5, 'q-four', 'invalid-item-enums'],
            [6, 'q-five', 'invalid-options']
        ]);
        expect(result.errors).toEqual([`Only 1 item survived validation (the minimum is ${MIN_PACK_ITEMS}); fix the rejected rows and import again.`]);
    });

    test('refuses fewer than 3 rows and more than 60 rows with honest counts', () => {
        const tooFew = importPackFromCsv(csvWith(BASE_ROWS.slice(0, 2)));
        expect(tooFew.ok).toBe(false);
        expect(tooFew.items).toEqual([]);
        expect(tooFew.errors).toEqual([`Only 2 item rows: a pack needs at least ${MIN_PACK_ITEMS} items.`]);
        expect(tooFew.errorsZh).toEqual(['只有 2 行题目：课时包至少需要 3 行。']);

        const many = Array.from({ length: MAX_PACK_ITEMS + 1 }, (_, index) => BASE_ROWS[index % 3].map((cell, cellIndex) => (cellIndex === 0 ? `q-${index + 1}` : cell)));
        const tooMany = importPackFromCsv(csvWith(many));
        expect(tooMany.ok).toBe(false);
        expect(tooMany.errors).toEqual([`${MAX_PACK_ITEMS + 1} item rows: a pack has at most ${MAX_PACK_ITEMS} items.`]);

        const exactlyMax = importPackFromCsv(csvWith(many.slice(0, MAX_PACK_ITEMS)));
        expect(exactlyMax.ok).toBe(true);
        expect(exactlyMax.items).toHaveLength(MAX_PACK_ITEMS);
    });

    test('refuses an empty input, a header-only file, and a payload over the size cap', () => {
        expect(importPackFromCsv('   \n ').errors[0]).toBe('Paste CSV or Anki TSV text, or choose a file, before importing.');
        expect(importPackFromCsv(`${PACK_CSV_COLUMNS.join(',')}\r\n\r\n`).errors[0]).toBe('The file has a header but no item rows.');
        const oversized = `${BASE_CSV}${'x'.repeat(MAX_INTEROP_CHARS)}`;
        expect(importPackFromCsv(oversized).errors[0]).toBe(`That file is too large (${oversized.length} characters; the limit is 1,000,000).`);
        expect(importPackFromAnkiTsv(oversized).errors[0]).toBe(`That file is too large (${oversized.length} characters; the limit is 1,000,000).`);
        expect(importPackFromText(oversized).ok).toBe(false);
        expect(importPackFromCsv(undefined as unknown as string).ok).toBe(false);
    });

    test('refuses a column named like contact details or a secret before reading any row', () => {
        const header = [...PACK_CSV_COLUMNS, 'studentName'];
        const rows = BASE_ROWS.map((row) => [...row, 'A Name']);
        const result = importPackFromCsv(csvWith(rows, header));
        expect(result.ok).toBe(false);
        expect(result.items).toEqual([]);
        expect(result.errors[0]).toBe('Column "studentName" looks like contact details or a secret; remove it before importing.');
        const two = importPackFromCsv(csvWith(BASE_ROWS.map((row) => [...row, 'x', 'y']), [...PACK_CSV_COLUMNS, 'apiKey', 'guardian_phone']));
        expect(two.errors[0]).toBe('Columns "apiKey", "guardian_phone" look like contact details or a secret; remove them before importing.');
    });
});

describe('synthetic sample CSV', () => {
    test('is a real Word-Quest CSV that imports cleanly: 4 items, 4 objectives across vocab/grammar/reading, all forced to practice · educator-edited, zero blocking findings', () => {
        const result = importPackFromCsv(SYNTHETIC_SAMPLE_CSV);
        expect(result.ok).toBe(true);
        expect(result.errors).toEqual([]);
        expect(result.rejectedRows).toEqual([]);
        expect(result.warnings).toEqual([expect.stringContaining('4 imported items carry advisory notes')]);
        expect(result.items).toHaveLength(4);
        expect(result.items.map(contentOf)).toEqual(SYNTHETIC_SAMPLE_ITEMS.map(contentOf));
        expect(new Set(result.items.map((item) => item.type))).toEqual(new Set(['vocab', 'grammar', 'reading']));
        expect(new Set(result.items.map((item) => item.learningObjectiveId)).size).toBeGreaterThanOrEqual(3);
        expect(result.items.every((item) => LEARNING_OBJECTIVES.some((objective) => objective.objectiveId === item.learningObjectiveId))).toBe(true);
        expectForcedPractice(result.items);
        expect(result.blockingSignOffCount).toBe(0);
        expect(result.advisorySignOffCount).toBe(4);
        result.items.forEach((item) => expect(inspectStudioItemForSignOff(item).readyToApprove).toBe(true));
        expect(SYNTHETIC_SAMPLE_TITLE).toBe('Synthetic CSV Sample Pack');
        expect(SYNTHETIC_SAMPLE_CSV).not.toMatch(/@|\b\d{3}[- ]?\d{4}\b/);
    });

    test('syntheticPracticeItem shapes an item exactly as validateUnitPack would', () => {
        const [sample] = SYNTHETIC_SAMPLE_ITEMS;
        const validated = validateUnitPack({ format: 'word-quest-unit-pack', version: 1, packId: 'shape-check', title: 'Shape', items: SYNTHETIC_SAMPLE_ITEMS.map((item) => ({ ...item })) });
        expect(validated.valid).toBe(true);
        expect(validated.pack?.items[0]).toEqual(sample);
    });
});

describe('built-in Golden Pack interop', () => {
    test('exports cleanly to CSV and Anki TSV with zero student data, secret keys, or HTML', () => {
        const csv = exportPackToCsv(GOLDEN_UNIT_PACK);
        const tsv = exportPackToAnkiTsv(GOLDEN_UNIT_PACK);
        expect(csv.rowCount).toBe(GOLDEN_UNIT_PACK_ITEM_COUNT);
        expect(csv.fileName).toBe(`${GOLDEN_UNIT_PACK_ID}.csv`);
        expect(tsv.cardCount).toBe(GOLDEN_UNIT_PACK_ITEM_COUNT);
        expect(tsv.fileName).toBe(`${GOLDEN_UNIT_PACK_ID}.tsv`);
        for (const text of [csv.csv, tsv.tsv]) {
            expect(text).not.toMatch(/apiKey|studentName|schoolId|classroomId|guardianPhone|parentPhone|email\b/i);
            expect(text).not.toMatch(/@|<script|<img|onerror=/i);
            expect(text).not.toMatch(/\b\d{3}[-. ]?\d{3}[-. ]?\d{4}\b/);
        }
        expect(tsv.tsv.startsWith('#separator:tab\r\n#html:false\r\n#columns:Front\tBack\tTags\r\n')).toBe(true);
        // The CSV carries exactly the fourteen allowlisted columns, so measurement roles and approvals never travel.
        expect(csv.csv.split('\r\n')[0]).toBe(PACK_CSV_COLUMNS.join(','));
        expect(csv.csv).not.toContain('delayed-probe');
        expect(csv.csv).not.toContain('educator-approved');
        expect(tsv.tsv).not.toContain('delayed-probe');
    });

    test('round-trips the Golden Pack through CSV with every content field intact, every measurement claim demoted to practice', () => {
        const result = importPackFromCsv(exportPackToCsv(GOLDEN_UNIT_PACK).csv);
        expect(result.ok).toBe(true);
        expect(result.items).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
        expect(result.items.map(contentOf)).toEqual(GOLDEN_UNIT_PACK.items.map(contentOf));
        expectForcedPractice(result.items);
        expect(result.items.every((item) => item.supportLevel === 1)).toBe(true);
        expect(GOLDEN_UNIT_PACK.items.some((item) => item.assessmentRole !== 'practice')).toBe(true);
        expect(result.privacyWarning).toBeNull();
    });

    test('round-trips the Golden Pack through Anki TSV: stems, options, keys, explanations and objectives survive; ids and skill tags are regenerated', () => {
        const result = importPackFromAnkiTsv(exportPackToAnkiTsv(GOLDEN_UNIT_PACK).tsv);
        expect(result.ok).toBe(true);
        expect(result.items).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
        expect(result.rejectedRows).toEqual([]);
        expect(result.items.map((item) => [item.type, item.question, item.options, item.correctAnswer, item.explanation, item.hint, item.learningObjectiveId, item.difficulty])).toEqual(
            GOLDEN_UNIT_PACK.items.map((item) => [item.type, item.question, item.options, item.correctAnswer, item.explanation, item.hint, item.learningObjectiveId, item.difficulty])
        );
        expect(result.items.every((item) => item.id.startsWith('anki-') && item.questionMode === 'choice')).toBe(true);
        expectForcedPractice(result.items);
    });
});
