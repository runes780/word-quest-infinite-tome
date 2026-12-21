import { detectPassagePrivacyWarning, type PassagePrivacyReason } from './passagePackDrafter';
import { inspectStudioItemForSignOff, type ItemQualityCheckId } from './educatorSignOff';
import { canonicalizeLearningObjective, getLearningObjective, type LearningObjectiveId } from './learningObjectives';
import {
    FORBIDDEN_PACK_KEYS,
    MAX_PACK_ITEMS,
    MIN_PACK_ITEMS,
    UNIT_PACK_FORMAT,
    UNIT_PACK_VERSION,
    validateUnitPack,
    type ReviewedUnitPack,
    type UnitPackDifficulty,
    type UnitPackItem,
    type UnitPackQuestionMode
} from './unitPack';

/**
 * Safe CSV & Anki-compatible TSV Curriculum Interop · Open Pedagogy Standards V5 / S02.
 *
 * The pure, deterministic engine behind the Educator Pack Studio's "Import CSV / Anki" source and its
 * `Export CSV (.csv)` / `Export Anki Deck (.tsv)` buttons. It lets a teacher move any studio selection
 * out to a spreadsheet or an Anki deck, and bring an external CSV or Anki TSV back in for inline
 * editing, step-by-step sign-off, worksheet printing, `#wqpack=` sharing and `.wqpack.json` download.
 * Zero dependencies, zero AI, zero Dexie, zero DOM — the same text always yields the same items.
 *
 * Guardrails (non-negotiable):
 *  - **Never auto-promote.** Every imported row becomes `assessmentRole: 'practice'`,
 *    `transferDistance: 'same-context'`, `attemptKind: 'practice'`, `reviewerStatus: 'educator-edited'`
 *    and `supportLevel: 1`, whatever the file claims. A column that claims `delayed-probe`, `transfer`,
 *    `educator-approved`, `system-reviewed`, a probe stage, a transfer distance, support level 0 or a
 *    review/transfer attempt kind is ignored with an honest bilingual warning. Imported content never
 *    earns a Gold Seal or skips Educator Sign-Off.
 *  - **Zero-PII privacy block.** `detectPassagePrivacyWarning` runs on every text cell of every row
 *    (`question`, the four options, `correctAnswer`, `hint`, `explanation`, `skillTag`). One e-mail
 *    address or phone number anywhere refuses the *whole* import: `ok === false`, `items: []`, and a
 *    bilingual `privacyWarning` that names the row, the column and the exact match.
 *  - **Canonical validation.** Candidate items are normalised through `validateUnitPack` (unknown
 *    objectives, duplicate ids, answer-key mismatches, answer-leaking grammar stems, length bounds)
 *    and audited through `inspectStudioItemForSignOff`, exactly like a `.wqpack.json` pack. A row with
 *    a *blocking* audit (a stem or hint that prints its answer) is rejected and named; advisories
 *    (no bilingual coaching yet) are counted, never a veto.
 *  - **OWASP formula neutralisation on export.** Any cell that starts with `=`, `+`, `-`, `@` (after
 *    optional spaces) or with a tab / CR gets a `'` prefix (the `researchCohortExport.ts` convention),
 *    so Excel and Sheets cannot execute it. Import reverses exactly that prefix, so a Word-Quest
 *    export round-trips byte-for-byte through both formats.
 *  - **Bounded input.** At most `MAX_INTEROP_CHARS` characters, `MIN_PACK_ITEMS`..`MAX_PACK_ITEMS`
 *    rows, and only the `PACK_CSV_COLUMNS` allowlist is ever read (a column named like a contact
 *    detail or a secret — `email`, `phone`, `apiKey`, `studentName`… — refuses the file).
 *  - **Zero student data.** Exports carry curriculum items only; the sample is 100% synthetic.
 *
 * Formats:
 *  - **CSV** — RFC 4180 (quoted fields, `""` escapes, embedded newlines, CRLF or LF, optional UTF-8
 *    BOM, blank trailing lines) with a case-insensitive, trimmed header. `hint` and `skillTag` are
 *    optional columns; every other column of `PACK_CSV_COLUMNS` is required. Unknown columns are
 *    ignored unless they claim a promotion (warned) or a forbidden key (refused).
 *  - **Anki TSV** — Anki 2.1.54+ native directives (`#separator:tab`, `#html:false`,
 *    `#columns:Front\tBack\tTags`). Export writes one card per item: `Front` = stem + `A) … D)` +
 *    optional `Hint:`, `Back` = `Answer:` + `Explanation:`, `Tags` = `word-quest objective::<id>
 *    type::<type> difficulty::<difficulty>`, each field RFC-quoted so multi-line plain text
 *    round-trips exactly and no HTML is ever emitted. Import accepts both that 3-column card layout
 *    and a structured tab-separated table headed by `PACK_CSV_COLUMNS`.
 */

// --- Column allowlist & bounds ----------------------------------------------------------------

/** The canonical, ordered column allowlist of a Word-Quest CSV (and of a structured Anki TSV). */
export const PACK_CSV_COLUMNS = [
    'id',
    'type',
    'learningObjectiveId',
    'question',
    'optionA',
    'optionB',
    'optionC',
    'optionD',
    'correctAnswer',
    'hint',
    'explanation',
    'difficulty',
    'questionMode',
    'skillTag'
] as const;
export type PackCsvColumn = (typeof PACK_CSV_COLUMNS)[number];

/** Columns every file must carry; `hint` and `skillTag` may be absent (they are optional on an item). */
const REQUIRED_CSV_COLUMNS: readonly PackCsvColumn[] = [
    'id', 'type', 'learningObjectiveId', 'question', 'optionA', 'optionB', 'optionC', 'optionD', 'correctAnswer', 'explanation', 'difficulty', 'questionMode'
];

/** The text cells of a row that the privacy block scans, in reporting order. */
export const PRIVACY_TEXT_FIELDS = ['question', 'optionA', 'optionB', 'optionC', 'optionD', 'correctAnswer', 'hint', 'explanation', 'skillTag'] as const;
export type PackInteropPrivacyField = (typeof PRIVACY_TEXT_FIELDS)[number];

/** Extra columns that may claim a measurement role, an approved status, or independent support. Read only to warn; never obeyed. */
const PROMOTION_COLUMNS = ['assessmentRole', 'reviewerStatus', 'transferDistance', 'probeStage', 'supportLevel', 'attemptKind'] as const;
type PromotionColumn = (typeof PROMOTION_COLUMNS)[number];
const PROMOTION_VALUES: Readonly<Record<PromotionColumn, ReadonlySet<string>>> = {
    assessmentRole: new Set(['delayed-probe', 'transfer']),
    reviewerStatus: new Set(['system-reviewed', 'educator-approved']),
    transferDistance: new Set(['near', 'far']),
    probeStage: new Set(['day-1', 'day-7']),
    supportLevel: new Set(['0']),
    attemptKind: new Set(['review', 'transfer'])
};

/** Upper bound on the raw text (characters) the importer will ever look at. */
export const MAX_INTEROP_CHARS = 1_000_000;
const MAX_INTEROP_CHARS_LABEL = '1,000,000';

/** The Anki 2.1.54+ native directives every Word-Quest deck starts with. */
export const ANKI_DIRECTIVES = ['#separator:tab', '#html:false', '#columns:Front\tBack\tTags'] as const;
/** The three columns of a Word-Quest Anki card, in order. */
export const ANKI_CARD_COLUMNS = ['Front', 'Back', 'Tags'] as const;

export type PackInteropFormat = 'csv' | 'anki-tsv';
export type PackInteropDetectFormat = 'auto' | PackInteropFormat;

const ITEM_ID_REGEX = /^[a-z0-9][a-z0-9-]{1,63}$/;
const ITEM_ID_MAX = 64;
const ANKI_ID_SLUG_MAX = 48;
const DIFFICULTIES: ReadonlySet<string> = new Set<string>(['easy', 'medium', 'hard']);
const QUESTION_MODES: ReadonlySet<string> = new Set<string>(['choice', 'typing', 'fill-blank']);
const ITEM_TYPES: ReadonlySet<string> = new Set<string>(['vocab', 'grammar', 'reading']);
const FORBIDDEN_COLUMN_KEYS: ReadonlySet<string> = new Set(FORBIDDEN_PACK_KEYS.map((key) => key.toLowerCase().replace(/[^a-z0-9]/g, '')));
/** Friendly header aliases a spreadsheet author might reasonably use (normalised form → canonical column). */
const HEADER_ALIASES: Readonly<Record<string, PackCsvColumn>> = {
    learningobjective: 'learningObjectiveId',
    objectiveid: 'learningObjectiveId',
    objective: 'learningObjectiveId'
};
/** Normalised header text → canonical column, for every column the importer can read (data, promotion and card columns). */
const CANONICAL_COLUMN_BY_HEADER: Readonly<Record<string, string>> = Object.fromEntries([
    ...(PACK_CSV_COLUMNS as readonly string[]).map((column) => [column.toLowerCase(), column]),
    ...(PROMOTION_COLUMNS as readonly string[]).map((column) => [column.toLowerCase(), column]),
    ...ANKI_CARD_COLUMNS.map((column) => [column.toLowerCase(), column]),
    ...Object.entries(HEADER_ALIASES)
]);
const KNOWN_HEADER_COLUMNS: ReadonlySet<string> = new Set<string>(Object.values(CANONICAL_COLUMN_BY_HEADER));
const EPOCH_ISO = '1970-01-01T00:00:00.000Z';
const DEFAULT_PACK_TITLE = 'Imported Curriculum Pack';

// --- Result types -------------------------------------------------------------------------------

export interface PackInteropPrivacyWarning {
    /** 1-based logical row in the file (header and directive lines included), as a spreadsheet shows it. */
    row: number;
    /** Canonical field name, e.g. `question` or `optionB`. */
    field: PackInteropPrivacyField;
    /** The exact text the detector matched, so the teacher can find and remove it. */
    match: string;
    reasons: PassagePrivacyReason[];
    message: string;
    messageZh: string;
}

export interface PackInteropRejectedRow {
    /** 1-based logical row in the file, as a spreadsheet shows it. */
    row: number;
    itemId?: string;
    /** Stable code: a loader quarantine reason, an Anki parse reason, or a blocking sign-off check id. */
    reason: string;
    message: string;
    messageZh: string;
    /** Set when the row was rejected by a blocking sign-off audit. */
    checkId?: ItemQualityCheckId;
}

/**
 * Bilingual import verdict. `errors[i]` pairs with `errorsZh[i]` (same for warnings), so a UI can
 * render either language without a lookup table. `ok === true` carries only the items that survived
 * every gate; `ok === false` always carries `items: []`.
 */
export interface PackInteropImportResult {
    ok: boolean;
    /** What was parsed; `null` only when the caller passed something that is not a string. */
    detectedFormat: PackInteropFormat | null;
    /** Validator-normalised, sign-off-audited practice items (`educator-edited`, support level 1). */
    items: UnitPackItem[];
    errors: string[];
    errorsZh: string[];
    warnings: string[];
    warningsZh: string[];
    /** Rows that did not make it, each with a bilingual reason. Present on success too (partial import). */
    rejectedRows: PackInteropRejectedRow[];
    /** Set iff the import was refused for an e-mail or phone number. */
    privacyWarning: PackInteropPrivacyWarning | null;
    /** Rows rejected by a *blocking* sign-off audit (stem leak, hint leak, measurement context). */
    blockingSignOffCount: number;
    /** Surviving items with at least one *advisory* sign-off finding (typically no bilingual coaching yet). */
    advisorySignOffCount: number;
}

export interface PackInteropImportOptions {
    /** Title of the internal validation pack only; never carried by the items. Defaults to `'Imported Curriculum Pack'`. */
    packTitle?: string;
}

export interface PackCsvExport {
    /** RFC 4180 CSV: header + one row per item, CRLF line endings, trailing CRLF. */
    csv: string;
    rowCount: number;
    fileName: string;
}

export interface PackAnkiExport {
    /** Anki 2.1.54+ TSV: three directive lines + one tab-separated card per item, CRLF line endings. */
    tsv: string;
    cardCount: number;
    fileName: string;
}

type ExportPack = Pick<ReviewedUnitPack, 'packId' | 'title' | 'items'>;

// --- Bilingual copy helpers ---------------------------------------------------------------------

interface Bilingual {
    en: string;
    zh: string;
}

interface WarningSink {
    en: string[];
    zh: string[];
}

function emptyWarnings(): WarningSink {
    return { en: [], zh: [] };
}

function pushWarning(sink: WarningSink, en: string, zh: string): void {
    sink.en.push(en);
    sink.zh.push(zh);
}

const PRIVACY_REASON_LABEL: Record<PassagePrivacyReason, Bilingual> = {
    email: { en: 'an email address', zh: '电子邮件地址' },
    phone: { en: 'a phone number', zh: '电话号码' }
};

function privacyReasonText(reasons: readonly PassagePrivacyReason[], language: 'en' | 'zh'): string {
    return reasons.map((reason) => PRIVACY_REASON_LABEL[reason][language]).join(language === 'zh' ? '和' : ' and ');
}

function plural(count: number, singular: string, pluralForm: string): string {
    return count === 1 ? singular : pluralForm;
}

const LOADER_ERROR_COPY: Readonly<Record<string, (count: number) => Bilingual>> = {
    'too-few-items': (count) => ({ en: `Only ${count} item row${plural(count, '', 's')}: a pack needs at least ${MIN_PACK_ITEMS} items.`, zh: `只有 ${count} 行题目：课时包至少需要 ${MIN_PACK_ITEMS} 行。` }),
    'too-many-items': (count) => ({ en: `${count} item rows: a pack has at most ${MAX_PACK_ITEMS} items.`, zh: `共 ${count} 行题目：课时包最多 ${MAX_PACK_ITEMS} 行。` }),
    'too-few-valid-items': (count) => ({ en: `Only ${count} item${plural(count, '', 's')} survived validation (the minimum is ${MIN_PACK_ITEMS}); fix the rejected rows and import again.`, zh: `只有 ${count} 道题通过校验（至少 ${MIN_PACK_ITEMS} 行）；请修正被拒绝的行后重新导入。` })
};

/** Teacher-facing copy for a `validateUnitPack` error code, with its Chinese twin. */
export function describeLoaderError(code: string): Bilingual {
    const separator = code.lastIndexOf(':');
    if (separator > 0) {
        const factory = LOADER_ERROR_COPY[code.slice(0, separator)];
        const count = Number(code.slice(separator + 1));
        if (factory && Number.isFinite(count)) return factory(count);
    }
    switch (code) {
        case 'invalid-title':
            return { en: 'The pack title is empty or longer than 120 characters.', zh: '课时包标题为空或超过 120 个字符。' };
        case 'forbidden-key':
            return { en: 'The file carries a key that packs never hold (contact details or a secret).', zh: '文件包含课时包绝不携带的键（联系方式或密钥）。' };
        default:
            return { en: code, zh: code };
    }
}

const QUARANTINE_COPY: Readonly<Record<string, Bilingual>> = {
    'malformed-item': { en: 'The row is empty or malformed.', zh: '该行为空或格式错误。' },
    'invalid-item-id': { en: '"id" must be 2–64 lowercase letters, digits or hyphens.', zh: '"id" 必须是 2–64 个小写字母、数字或连字符。' },
    'unknown-objective': { en: '"learningObjectiveId" must be one of the seven canonical objectives.', zh: '"learningObjectiveId" 必须是七个标准目标之一。' },
    'invalid-item-enums': { en: '"type", "questionMode" and "difficulty" must use their allowed values (vocab/grammar/reading; choice/typing/fill-blank; easy/medium/hard).', zh: '"type"、"questionMode"、"difficulty" 必须使用允许的取值（vocab/grammar/reading；choice/typing/fill-blank；easy/medium/hard）。' },
    'invalid-question': { en: '"question" must be 1–500 characters.', zh: '"question" 必须为 1–500 个字符。' },
    'invalid-correct-answer': { en: '"correctAnswer" must be 1–120 characters.', zh: '"correctAnswer" 必须为 1–120 个字符。' },
    'invalid-explanation': { en: '"explanation" must be 1–400 characters.', zh: '"explanation" 必须为 1–400 个字符。' },
    'invalid-source-context': { en: 'The question text could not serve as the item context (1–600 characters needed).', zh: '题干无法作为题目语境（需要 1–600 个字符）。' },
    'invalid-hint': { en: '"hint" must be 1–200 characters when present.', zh: '"hint" 若提供则必须为 1–200 个字符。' },
    'invalid-options': { en: 'optionA–optionD must be exactly four distinct, non-empty answers of at most 120 characters each.', zh: 'optionA–optionD 必须恰好是四个互不相同、非空且不超过 120 字符的选项。' },
    'answer-key-mismatch': { en: '"correctAnswer" must match one of the four options exactly.', zh: '"correctAnswer" 必须与四个选项之一完全一致。' },
    'invalid-assessment-role': { en: 'The assessment role is invalid.', zh: '测评角色无效。' },
    'invalid-reviewer-status': { en: 'The reviewer status is invalid.', zh: '审核状态无效。' },
    'answer-leaking-stem': { en: 'The grammar stem prints its own answer; give the base form in parentheses or a clue instead.', zh: '语法题干直接印出了答案；请改为在括号中给出动词原形或提供线索。' },
    'duplicate-item-id': { en: 'Two rows share this id; ids must be unique inside a pack.', zh: '两行使用了相同的 id；课时包内的 id 必须唯一。' }
};

const ANKI_REJECT_COPY: Readonly<Record<string, Bilingual>> = {
    'anki-malformed-card': { en: 'The card needs Front, Back and Tags columns.', zh: '卡片需要 Front、Back、Tags 三列。' },
    'anki-missing-options': { en: 'Front has no "A) … D)" option lines, so this is not a Word-Quest card.', zh: 'Front 中没有“A) … D)”选项行，这不是 Word-Quest 卡片。' },
    'anki-missing-answer': { en: 'Back has no "Answer:" line.', zh: 'Back 中没有“Answer:”行。' },
    'anki-missing-explanation': { en: 'Back has no "Explanation:" line.', zh: 'Back 中没有“Explanation:”行。' },
    'anki-missing-objective': { en: 'Tags has no "objective::<id>" tag, so the learning objective is unknown.', zh: 'Tags 中没有“objective::<id>”标签，无法确定学习目标。' }
};

function rejectCopy(reason: string): Bilingual {
    return QUARANTINE_COPY[reason] ?? ANKI_REJECT_COPY[reason] ?? { en: reason, zh: reason };
}

function rejectedRow(row: number, reason: string, itemId?: string, checkId?: ItemQualityCheckId): PackInteropRejectedRow {
    const copy = rejectCopy(reason);
    return { row, ...(itemId ? { itemId } : {}), reason, message: copy.en, messageZh: copy.zh, ...(checkId ? { checkId } : {}) };
}

function rowList(rows: readonly number[]): string {
    return rows.join(', ');
}

// --- Spreadsheet safety (OWASP) -------------------------------------------------------------------

const FORMULA_LEAD = /^\s*[=+\-@]/;
const CONTROL_LEAD = /^[\t\r\n]/;
/** A cell our exporter prefixed; reversed on import so a Word-Quest export round-trips exactly. */
const NEUTRALIZED_LEAD = /^'\s*[=+\-@]|^'[\t\r\n]/;

/**
 * Prefixes a cell that starts with `=`, `+`, `-`, `@` (after optional spaces) or with a tab / CR
 * with a single quote, so a spreadsheet opening the file treats it as text (OWASP guidance, and the
 * `researchCohortExport.ts` convention). Everything else is returned unchanged.
 */
export function neutralizeSpreadsheetFormula(cell: string): string {
    if (CONTROL_LEAD.test(cell) || FORMULA_LEAD.test(cell)) return `'${cell}`;
    return cell;
}

/** Reverses `neutralizeSpreadsheetFormula` exactly: a leading `'` followed by a formula or control lead is removed; any other cell is returned as written. */
function restoreNeutralizedCell(cell: string): string {
    return NEUTRALIZED_LEAD.test(cell) ? cell.slice(1) : cell;
}

const QUOTE_TRIGGERS: Record<',' | '\t', RegExp> = { ',': /[",\r\n]/, '\t': /["\r\n\t]/ };

/** One RFC 4180 field for the given delimiter: neutralised, then quoted only when needed, with `"` doubled. */
function encodeField(cell: string, delimiter: ',' | '\t'): string {
    const text = neutralizeSpreadsheetFormula(cell);
    return QUOTE_TRIGGERS[delimiter].test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** A filesystem-safe stem from a pack id (validated ids are slugs already; this is defence in depth). */
function fileStem(packId: string): string {
    const stem = packId.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, ITEM_ID_MAX);
    return stem.length >= 2 ? stem : 'word-quest-pack';
}

// --- Export --------------------------------------------------------------------------------------

/** The fourteen CSV cells of one item, in `PACK_CSV_COLUMNS` order (raw text, before quoting). */
export function packItemCsvCells(item: UnitPackItem): string[] {
    return [
        item.id,
        item.type,
        item.learningObjectiveId,
        item.question,
        item.options[0] ?? '',
        item.options[1] ?? '',
        item.options[2] ?? '',
        item.options[3] ?? '',
        item.correctAnswer,
        item.hint ?? '',
        item.explanation,
        item.difficulty,
        item.questionMode,
        item.skillTag ?? ''
    ];
}

/** The three Anki card fields of one item — `Front`, `Back`, `Tags` — as unquoted plain text. */
export function packItemAnkiFields(item: UnitPackItem): [front: string, back: string, tags: string] {
    const options = item.options;
    const front = [
        item.question,
        `A) ${options[0] ?? ''}`,
        `B) ${options[1] ?? ''}`,
        `C) ${options[2] ?? ''}`,
        `D) ${options[3] ?? ''}`,
        ...(item.hint ? [`Hint: ${item.hint}`] : [])
    ].join('\n');
    const back = [`Answer: ${item.correctAnswer}`, `Explanation: ${item.explanation}`].join('\n');
    const tags = ['word-quest', `objective::${item.learningObjectiveId}`, `type::${item.type}`, `difficulty::${item.difficulty}`].join(' ');
    return [front, back, tags];
}

/**
 * RFC 4180 CSV of a pack: the `PACK_CSV_COLUMNS` header and one row per item, every cell
 * formula-neutralised, CRLF line endings, a trailing CRLF, and no BOM. Curriculum items only.
 */
export function exportPackToCsv(pack: ExportPack): PackCsvExport {
    const lines = [PACK_CSV_COLUMNS.join(',')];
    pack.items.forEach((item) => {
        lines.push(packItemCsvCells(item).map((cell) => encodeField(cell, ',')).join(','));
    });
    return { csv: `${lines.join('\r\n')}\r\n`, rowCount: pack.items.length, fileName: `${fileStem(pack.packId)}.csv` };
}

/**
 * Anki 2.1.54+ compatible TSV of a pack: the three native directives and one card per item. Every
 * field is RFC-quoted (so a multi-line `Front`/`Back` stays one field) and `#html:false` makes Anki
 * treat it as plain text — no HTML is ever written. Curriculum items only.
 */
export function exportPackToAnkiTsv(pack: ExportPack): PackAnkiExport {
    const lines: string[] = [...ANKI_DIRECTIVES];
    pack.items.forEach((item) => {
        lines.push(packItemAnkiFields(item).map((field) => encodeField(field, '\t')).join('\t'));
    });
    return { tsv: `${lines.join('\r\n')}\r\n`, cardCount: pack.items.length, fileName: `${fileStem(pack.packId)}.tsv` };
}

// --- RFC 4180 parsing ----------------------------------------------------------------------------

function stripBom(text: string): string {
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function normalizeLineEndings(value: string): string {
    return value.includes('\r') ? value.replace(/\r\n?/g, '\n') : value;
}

/**
 * Full RFC 4180 parser for either delimiter: quoted fields, commas/tabs and newlines inside quotes,
 * `""` escapes, CRLF / LF record ends, and a final record without a newline. Inside quoted fields
 * CRLF and lone CR are normalised to LF (the app's own text convention), so a spreadsheet-edited
 * file and a Word-Quest export read the same.
 */
export function parseDelimitedText(text: string, delimiter: ',' | '\t'): string[][] {
    const records: string[][] = [];
    let record: string[] = [];
    let field = '';
    let quoted = false;
    const pushField = (): void => {
        record.push(normalizeLineEndings(field));
        field = '';
    };
    const pushRecord = (): void => {
        if (field.endsWith('\r')) field = field.slice(0, -1);
        pushField();
        records.push(record);
        record = [];
    };

    for (let index = 0; index < text.length; index += 1) {
        const char = text[index];
        if (quoted) {
            if (char === '"') {
                if (text[index + 1] === '"') {
                    field += '"';
                    index += 1;
                } else {
                    quoted = false;
                }
            } else {
                field += char;
            }
            continue;
        }
        if (char === '"' && field === '') {
            quoted = true;
            continue;
        }
        if (char === delimiter) {
            pushField();
            continue;
        }
        if (char === '\n') {
            pushRecord();
            continue;
        }
        field += char;
    }
    if (field !== '' || record.length > 0) pushRecord();
    return records;
}

function isBlankRecord(record: readonly string[]): boolean {
    return record.every((cell) => cell.trim() === '');
}

function normalizeHeader(cell: string): string {
    return cell.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Lower-cased, punctuation-free header text → the canonical column it names (or the normalised text itself when unknown). */
function mapHeaderColumn(normalized: string): string {
    return CANONICAL_COLUMN_BY_HEADER[normalized] ?? normalized;
}

function isWordQuestHeader(normalizedColumns: readonly string[]): boolean {
    return REQUIRED_CSV_COLUMNS.every((column) => normalizedColumns.includes(column));
}

/** True when the canonical column names open with Front, Back, Tags (any further columns are ignored). */
function isAnkiCardHeader(canonicalColumns: readonly string[]): boolean {
    const [front, back, tags] = ANKI_CARD_COLUMNS;
    return canonicalColumns.length >= 3 && canonicalColumns[0] === front && canonicalColumns[1] === back && canonicalColumns[2] === tags;
}

// --- Candidate rows -------------------------------------------------------------------------------

interface CandidateRow {
    /** Text cells the privacy block scans. */
    privacy: Record<PackInteropPrivacyField, string>;
    /** Exactly what `validateUnitPack` receives; already forced to practice / educator-edited / support 1. */
    raw: Record<string, unknown>;
}

interface Intermediate {
    candidates: CandidateRow[];
    /** 1-based file row of each candidate, in order. */
    rows: number[];
    warnings: WarningSink;
    /** Per promotion column: `value` → the rows that claimed it. Iterated in `PROMOTION_COLUMNS` order. */
    promotionClaims: Map<PromotionColumn, Map<string, number[]>>;
}

function failure(format: PackInteropFormat | null, errors: readonly Bilingual[], warnings: WarningSink = emptyWarnings()): PackInteropImportResult {
    return {
        ok: false,
        detectedFormat: format,
        items: [],
        errors: errors.map((entry) => entry.en),
        errorsZh: errors.map((entry) => entry.zh),
        warnings: [...warnings.en],
        warningsZh: [...warnings.zh],
        rejectedRows: [],
        privacyWarning: null,
        blockingSignOffCount: 0,
        advisorySignOffCount: 0
    };
}

function sizeError(length: number): Bilingual {
    return {
        en: `That file is too large (${length} characters; the limit is ${MAX_INTEROP_CHARS_LABEL}).`,
        zh: `文件过大（${length} 个字符，上限 ${MAX_INTEROP_CHARS_LABEL}）。`
    };
}

const EMPTY_INPUT: Bilingual = { en: 'Paste CSV or Anki TSV text, or choose a file, before importing.', zh: '请先粘贴 CSV 或 Anki TSV 文本，或选择文件，再导入。' };

/** Lowercases, trims and slugifies an authored id into the validator's `^[a-z0-9][a-z0-9-]{1,63}$`; `fallback` when nothing usable remains. */
export function toItemId(authored: string, fallback: string): { id: string; changed: boolean } {
    const trimmed = authored.trim();
    let slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, ITEM_ID_MAX).replace(/-+$/g, '');
    if (slug.length === 1) slug = `item-${slug}`;
    if (!ITEM_ID_REGEX.test(slug)) slug = fallback;
    return { id: slug, changed: slug !== trimmed };
}

function enumOr(value: string, allowed: ReadonlySet<string>): string {
    const normalized = value.trim().toLowerCase();
    return allowed.has(normalized) ? normalized : value.trim();
}

/** Resolves an authored objective id (canonical or a catalog alias) to its canonical id; an unknown value is passed through for the validator to reject. */
function resolveObjective(value: string, row: number, warnings: WarningSink): string {
    const trimmed = value.trim();
    if (!trimmed) return '';
    const resolved = canonicalizeLearningObjective({ suggestedObjectiveId: trimmed });
    if ((resolved.status === 'canonical' || resolved.status === 'alias') && resolved.objectiveId) {
        if (resolved.objectiveId !== trimmed) {
            pushWarning(warnings, `Row ${row}: objective "${trimmed}" is a catalog alias and was canonicalised to "${resolved.objectiveId}".`, `第 ${row} 行：目标“${trimmed}”是目录别名，已规范为“${resolved.objectiveId}”。`);
        }
        return resolved.objectiveId;
    }
    return trimmed;
}

interface CandidateInput {
    id: string;
    idFallback: string;
    /** 1-based file row, for messages. */
    row: number;
    type: string;
    objective: string;
    question: string;
    options: string[];
    correctAnswer: string;
    hint: string;
    explanation: string;
    difficulty: string;
    questionMode: string;
    skillTag: string;
}

/** One parsed row as a validator-ready item: trimmed, enum-normalised, and forced to supported, educator-edited practice. */
function buildCandidate(input: CandidateInput, warnings: WarningSink): CandidateRow {
    const { id: itemId, changed } = toItemId(input.id, input.idFallback);
    if (changed) {
        pushWarning(warnings, `Row ${input.row}: id "${input.id.trim() || '(empty)'}" was normalised to "${itemId}".`, `第 ${input.row} 行：id“${input.id.trim() || '（空）'}”已规范为“${itemId}”。`);
    }
    const options = input.options.map((option) => option.trim());
    const correctAnswer = input.correctAnswer.trim();
    const hint = input.hint.trim();
    const skillTag = input.skillTag.trim();
    const question = input.question.trim();
    const explanation = input.explanation.trim();
    const raw: Record<string, unknown> = {
        id: itemId,
        type: enumOr(input.type, ITEM_TYPES),
        question,
        options,
        correctIndex: options.findIndex((option) => option.toLowerCase() === correctAnswer.toLowerCase()),
        correctAnswer,
        explanation,
        difficulty: enumOr(input.difficulty, DIFFICULTIES),
        questionMode: enumOr(input.questionMode, QUESTION_MODES),
        learningObjectiveId: resolveObjective(input.objective, input.row, warnings),
        // Anti-promotion (non-negotiable): every imported row is supported practice an educator must still vouch for.
        assessmentRole: 'practice',
        transferDistance: 'same-context',
        reviewerStatus: 'educator-edited',
        supportLevel: 1,
        attemptKind: 'practice',
        // No passage travels with a spreadsheet row; the stem is the one context the item certainly has.
        sourceContextSpan: question
    };
    if (hint) raw.hint = hint;
    if (skillTag) raw.skillTag = skillTag;
    return {
        raw,
        privacy: {
            question,
            optionA: options[0] ?? '',
            optionB: options[1] ?? '',
            optionC: options[2] ?? '',
            optionD: options[3] ?? '',
            correctAnswer,
            hint,
            explanation,
            skillTag
        }
    };
}

// Locate the exact text the shared detector flagged. The *gate* is always `detectPassagePrivacyWarning`;
// these mirrors of its patterns only name the match, and an empty `match` never changes a verdict.
const EMAIL_LIKE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
const PHONE_LIKE = /\+?\d[\d\s().-]{5,}\d/g;

function locatePrivacyMatch(text: string, reasons: readonly PassagePrivacyReason[]): string {
    if (reasons.includes('email')) {
        const email = text.match(EMAIL_LIKE);
        if (email) return email[0];
    }
    if (reasons.includes('phone')) {
        const phone = (text.match(PHONE_LIKE) ?? []).find((candidate) => {
            const digits = candidate.replace(/\D/g, '');
            return digits.length >= 7 && digits.length <= 15;
        });
        if (phone) return phone.trim();
    }
    return '';
}

function privacyRefusal(row: number, field: PackInteropPrivacyField, text: string, reasons: readonly PassagePrivacyReason[], format: PackInteropFormat, warnings: WarningSink): PackInteropImportResult {
    const match = locatePrivacyMatch(text, reasons);
    const shown = match ? `: "${match}"` : '';
    const message = `Row ${row}, column "${field}" contains ${privacyReasonText(reasons, 'en')}${shown}. The whole import was refused and nothing was loaded — remove the contact detail and import again.`;
    const messageZh = `第 ${row} 行的“${field}”列包含${privacyReasonText(reasons, 'zh')}${match ? `：${match}` : ''}。整个导入已被拒绝，未载入任何题目——请删除联系方式后重新导入。`;
    return {
        ...failure(format, [{ en: message, zh: messageZh }], warnings),
        privacyWarning: { row, field, match, reasons: [...reasons], message, messageZh }
    };
}

/** Runs the shared privacy detector over every text cell of every row; the first hit refuses the whole import. */
function scanPrivacy(intermediate: Intermediate, format: PackInteropFormat): PackInteropImportResult | null {
    for (let index = 0; index < intermediate.candidates.length; index += 1) {
        const candidate = intermediate.candidates[index];
        const row = intermediate.rows[index];
        for (const field of PRIVACY_TEXT_FIELDS) {
            const value = candidate.privacy[field];
            if (!value) continue;
            const detection = detectPassagePrivacyWarning(value);
            if (detection.hasWarning) return privacyRefusal(row, field, value, detection.reasons, format, intermediate.warnings);
        }
    }
    return null;
}

function emptyIntermediate(): Intermediate {
    return { candidates: [], rows: [], warnings: emptyWarnings(), promotionClaims: new Map() };
}

/** Rows are counted from 1; `rows[index]` is the 1-based file row of candidate `index`. */
function recordPromotionClaim(intermediate: Intermediate, column: PromotionColumn, value: string, row: number): void {
    if (!PROMOTION_VALUES[column].has(value)) return;
    const claims = intermediate.promotionClaims.get(column) ?? new Map<string, number[]>();
    claims.set(value, [...(claims.get(value) ?? []), row]);
    intermediate.promotionClaims.set(column, claims);
}

function flushPromotionWarnings(intermediate: Intermediate): void {
    PROMOTION_COLUMNS.forEach((column) => {
        intermediate.promotionClaims.get(column)?.forEach((rows, value) => {
            const subject = `Row${plural(rows.length, '', 's')} ${rowList(rows)}`;
            pushWarning(
                intermediate.warnings,
                `${subject} declare${plural(rows.length, 's', '')} ${column} "${value}" in the file. Imported items always start as practice · educator-edited with support level 1; sign each one off in the studio to promote it.`,
                `第 ${rowList(rows)} 行在文件中声明了 ${column}“${value}”。导入的题目一律以 practice · educator-edited、支架等级 1 开始；如需提升，请在工作室中逐题签字确认。`
            );
        });
    });
}

/**
 * The shared gate after parsing: privacy block → `validateUnitPack` → blocking `inspectStudioItemForSignOff`
 * audits. `rows[index]` is the 1-based file row of candidate `index`.
 */
function finishImport(intermediate: Intermediate, format: PackInteropFormat, options: PackInteropImportOptions): PackInteropImportResult {
    const privacy = scanPrivacy(intermediate, format);
    if (privacy) return privacy;
    flushPromotionWarnings(intermediate);
    const warnings = intermediate.warnings;

    const validation = validateUnitPack({
        format: UNIT_PACK_FORMAT,
        version: UNIT_PACK_VERSION,
        packId: format === 'csv' ? 'csv-import' : 'anki-tsv-import',
        title: (options.packTitle ?? '').trim() || DEFAULT_PACK_TITLE,
        reviewerStatus: 'educator-edited',
        createdAt: EPOCH_ISO,
        items: intermediate.candidates.map((candidate) => candidate.raw)
    });
    validation.warnings.forEach((warning) => pushWarning(warnings, warning, `验证器提示：${warning}`));

    if (!validation.valid) {
        const rejectedRows = validation.quarantined.map((entry) => rejectedRow(intermediate.rows[entry.index] ?? 0, entry.reason, entry.itemId));
        return { ...failure(format, validation.errors.map(describeLoaderError), warnings), rejectedRows };
    }

    // A valid pack may still carry quarantined rows (as long as three survived); the validator already removed them.
    const rejectedRows: PackInteropRejectedRow[] = validation.quarantined.map((entry) => rejectedRow(intermediate.rows[entry.index] ?? 0, entry.reason, entry.itemId));
    const rowOfId = new Map<string, number>();
    intermediate.candidates.forEach((candidate, index) => {
        const id = String(candidate.raw.id);
        if (!rowOfId.has(id)) rowOfId.set(id, intermediate.rows[index]);
    });

    const items: UnitPackItem[] = [];
    let advisorySignOffCount = 0;
    (validation.pack?.items ?? []).forEach((item) => {
        const inspection = inspectStudioItemForSignOff(item);
        const blocking = inspection.blockingIssues[0];
        if (blocking) {
            rejectedRows.push({ row: rowOfId.get(item.id) ?? 0, itemId: item.id, reason: blocking.id, message: blocking.detail, messageZh: blocking.detailZh, checkId: blocking.id });
            return;
        }
        if (inspection.checks.some((check) => !check.passed)) advisorySignOffCount += 1;
        items.push(item);
    });
    rejectedRows.sort((a, b) => a.row - b.row);
    const blockingSignOffCount = rejectedRows.filter((row) => row.checkId !== undefined).length;

    if (items.length < MIN_PACK_ITEMS) {
        return {
            ...failure(format, [
                describeLoaderError(`too-few-valid-items:${items.length}`),
                rejectedRows.length > 0
                    ? { en: 'Every rejected row is listed with the quality check it failed.', zh: '每条被拒绝的行都列出了其未通过的质量检查。' }
                    : { en: 'Nothing was loaded.', zh: '未载入任何题目。' }
            ], warnings),
            rejectedRows,
            blockingSignOffCount
        };
    }

    if (advisorySignOffCount > 0) {
        pushWarning(
            warnings,
            `${advisorySignOffCount} imported item${plural(advisorySignOffCount, '', 's')} carr${plural(advisorySignOffCount, 'ies', 'y')} advisory notes in the sign-off queue (no bilingual distractor coaching yet). Advisories never block approval; add coaching tips in the studio if you can.`,
            `${advisorySignOffCount} 道导入题目在签字确认队列中带有提示（暂无双语干扰项辅导）。提示不会阻止通过；如有条件，可在工作室补充辅导。`
        );
    }
    if (rejectedRows.length > 0) {
        pushWarning(
            warnings,
            `${rejectedRows.length} row${plural(rejectedRows.length, ' was', 's were')} rejected (${blockingSignOffCount} by a blocking quality check); the other rows were imported.`,
            `${rejectedRows.length} 行被拒绝（其中 ${blockingSignOffCount} 行未通过阻塞性质量检查）；其余行已导入。`
        );
    }

    return {
        ok: true,
        detectedFormat: format,
        items,
        errors: [],
        errorsZh: [],
        warnings: warnings.en,
        warningsZh: warnings.zh,
        rejectedRows,
        privacyWarning: null,
        blockingSignOffCount,
        advisorySignOffCount
    };
}

// --- Structured table import (CSV, and tab-separated `PACK_CSV_COLUMNS`) ----------------------------

function importStructuredTable(dataRecords: readonly string[][], header: readonly string[], rowOffset: number, format: PackInteropFormat, options: PackInteropImportOptions): PackInteropImportResult {
    // Column index per canonical or promotion column; the first occurrence of a duplicate header wins.
    const index = new Map<string, number>();
    header.forEach((cell, position) => {
        const column = mapHeaderColumn(normalizeHeader(cell));
        if (!index.has(column)) index.set(column, position);
    });

    const missing = REQUIRED_CSV_COLUMNS.filter((column) => !index.has(column));
    if (missing.length > 0) {
        if (!(PACK_CSV_COLUMNS as readonly string[]).some((column) => index.has(column))) {
            return failure(format, [{
                en: 'Could not recognise a header. The first row must name the Word Quest columns (id, type, learningObjectiveId, question, optionA … optionD, correctAnswer, hint, explanation, difficulty, questionMode, skillTag), or an Anki card layout (Front, Back, Tags).',
                zh: '无法识别表头。第一行必须是 Word Quest 列名（id、type、learningObjectiveId、question、optionA … optionD、correctAnswer、hint、explanation、difficulty、questionMode、skillTag），或 Anki 卡片布局（Front、Back、Tags）。'
            }]);
        }
        return failure(format, [{ en: `The header is missing ${plural(missing.length, 'this column', 'these columns')}: ${missing.join(', ')}.`, zh: `表头缺少${plural(missing.length, '这一列', '这些列')}：${missing.join(', ')}。` }]);
    }

    const forbidden = header.filter((cell) => FORBIDDEN_COLUMN_KEYS.has(normalizeHeader(cell)));
    if (forbidden.length > 0) {
        return failure(format, [{
            en: `Column${plural(forbidden.length, '', 's')} ${forbidden.map((name) => `"${name.trim()}"`).join(', ')} look${plural(forbidden.length, 's', '')} like contact details or a secret; remove ${plural(forbidden.length, 'it', 'them')} before importing.`,
            zh: `列 ${forbidden.map((name) => `“${name.trim()}”`).join('、')} 疑似联系方式或密钥；请删除后再导入。`
        }]);
    }
    if (dataRecords.length === 0) return failure(format, [{ en: 'The file has a header but no item rows.', zh: '文件只有表头，没有题目行。' }]);
    if (dataRecords.length > MAX_PACK_ITEMS) return failure(format, [describeLoaderError(`too-many-items:${dataRecords.length}`)]);

    const intermediate = emptyIntermediate();
    const cell = (cells: readonly string[], column: string): string => restoreNeutralizedCell(cells[index.get(column) ?? -1] ?? '');
    dataRecords.forEach((cells, dataIndex) => {
        const row = rowOffset + dataIndex + 1;
        PROMOTION_COLUMNS.forEach((column) => {
            const value = cells[index.get(column) ?? -1]?.trim();
            if (value) recordPromotionClaim(intermediate, column, value, row);
        });
        intermediate.candidates.push(buildCandidate({
            id: cell(cells, 'id'),
            idFallback: `row-${row}`,
            row,
            type: cell(cells, 'type'),
            objective: cell(cells, 'learningObjectiveId'),
            question: cell(cells, 'question'),
            options: [cell(cells, 'optionA'), cell(cells, 'optionB'), cell(cells, 'optionC'), cell(cells, 'optionD')],
            correctAnswer: cell(cells, 'correctAnswer'),
            hint: cell(cells, 'hint'),
            explanation: cell(cells, 'explanation'),
            difficulty: cell(cells, 'difficulty'),
            questionMode: cell(cells, 'questionMode'),
            skillTag: cell(cells, 'skillTag')
        }, intermediate.warnings));
        intermediate.rows.push(row);
    });
    return finishImport(intermediate, format, options);
}

// --- CSV import ---------------------------------------------------------------------------------

/** Imports an RFC 4180 CSV headed by `PACK_CSV_COLUMNS` (case-insensitive, trimmed, optional UTF-8 BOM). */
export function importPackFromCsv(rawText: string, options: PackInteropImportOptions = {}): PackInteropImportResult {
    const text = typeof rawText === 'string' ? stripBom(rawText) : '';
    if (text.length > MAX_INTEROP_CHARS) return failure('csv', [sizeError(text.length)]);
    if (text.trim() === '') return failure('csv', [EMPTY_INPUT]);
    const records = parseDelimitedText(text, ',').filter((record) => !isBlankRecord(record));
    if (records.length === 0) return failure('csv', [EMPTY_INPUT]);
    const [header, ...dataRecords] = records;
    return importStructuredTable(dataRecords, header, 1, 'csv', options);
}

// --- Anki TSV import -----------------------------------------------------------------------------

interface DirectiveSplit {
    directives: Map<string, string>;
    /** Logical rows before the first data record (directive and blank lines). */
    offset: number;
    body: string;
}

function splitDirectives(text: string): DirectiveSplit {
    const directives = new Map<string, string>();
    const lines = text.split('\n');
    let offset = 0;
    for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed === '') {
            offset += 1;
            continue;
        }
        if (!trimmed.startsWith('#')) break;
        const match = trimmed.match(/^#([^:]+):(.*)$/);
        if (match) directives.set(match[1].trim().toLowerCase(), match[2].trim());
        offset += 1;
    }
    return { directives, offset, body: lines.slice(offset).join('\n') };
}

/** Anki's "tab" separator, however it was spelled. */
function isTabSeparator(value: string | undefined): boolean {
    return value === undefined || value === 'tab' || value === '\\t' || value === '\t';
}

const HTML_BR = /<br\s*\/?>/gi;
const HTML_BLOCK_END = /<\/(?:p|div|li|tr|h[1-6])>/gi;
const HTML_TAG = /<[^>]+>/g;
const HTML_ENTITIES: ReadonlyArray<readonly [RegExp, string]> = [[/&nbsp;/g, ' '], [/&lt;/g, '<'], [/&gt;/g, '>'], [/&quot;/g, '"'], [/&#39;|&apos;/g, "'"], [/&amp;/g, '&']];

/** Strips HTML down to plain text when a deck declares `#html:true` (Word-Quest decks are `#html:false`). */
export function stripHtmlToText(html: string): string {
    let text = html.replace(HTML_BR, '\n').replace(HTML_BLOCK_END, '\n').replace(HTML_TAG, '');
    HTML_ENTITIES.forEach(([pattern, replacement]) => {
        text = text.replace(pattern, replacement);
    });
    return text;
}

const OPTION_LINE = /^\s*([A-D])\)\s?/;
const HINT_LINE = /^\s*Hint:\s?/;
const ANSWER_LINE = /^\s*Answer:\s?/;
const EXPLANATION_LINE = /^\s*Explanation:\s?/;

/** Splits a Word-Quest `Front` field into its stem, four options and optional hint; each part may span several lines. */
export function parseAnkiFront(front: string): { stem: string; options: string[]; hint?: string } | { error: 'anki-missing-options' } {
    const lines = front.replace(/\r\n?/g, '\n').split('\n');
    const letters = lines.map((line) => line.match(OPTION_LINE)?.[1] ?? null);
    const first = letters.indexOf('A');
    if (first < 0) return { error: 'anki-missing-options' };
    const stem = lines.slice(0, first).join('\n').trim();
    const options: string[] = [];
    let cursor = first;
    for (const letter of ['A', 'B', 'C', 'D']) {
        if (letters[cursor] !== letter) return { error: 'anki-missing-options' };
        const block = [lines[cursor].replace(OPTION_LINE, '')];
        cursor += 1;
        while (cursor < lines.length && letters[cursor] === null && !HINT_LINE.test(lines[cursor])) {
            block.push(lines[cursor]);
            cursor += 1;
        }
        options.push(block.join('\n').trim());
    }
    let hint: string | undefined;
    if (cursor < lines.length && HINT_LINE.test(lines[cursor])) {
        hint = [lines[cursor].replace(HINT_LINE, ''), ...lines.slice(cursor + 1)].join('\n').trim() || undefined;
    }
    return { stem, options, ...(hint ? { hint } : {}) };
}

/** Splits a Word-Quest `Back` field into `Answer:` and `Explanation:`; each part may span several lines. */
export function parseAnkiBack(back: string): { answer: string; explanation: string } | { error: 'anki-missing-answer' | 'anki-missing-explanation' } {
    const lines = back.replace(/\r\n?/g, '\n').split('\n');
    if (!ANSWER_LINE.test(lines[0])) return { error: 'anki-missing-answer' };
    const explanationAt = lines.findIndex((line, position) => position > 0 && EXPLANATION_LINE.test(line));
    if (explanationAt < 0) return { error: 'anki-missing-explanation' };
    const answer = [lines[0].replace(ANSWER_LINE, ''), ...lines.slice(1, explanationAt)].join('\n').trim();
    const explanation = [lines[explanationAt].replace(EXPLANATION_LINE, ''), ...lines.slice(explanationAt + 1)].join('\n').trim();
    return { answer, explanation };
}

/** Reads `objective::`, `type::` and `difficulty::` from a space-separated tag list; every other tag is ignored. */
export function parseAnkiTags(tags: string): { objective?: string; type?: string; difficulty?: string } {
    const parsed: { objective?: string; type?: string; difficulty?: string } = {};
    tags.split(/\s+/).forEach((tag) => {
        const objective = tag.match(/^objective::(.+)$/i);
        if (objective) parsed.objective = objective[1];
        const type = tag.match(/^type::(.+)$/i);
        if (type) parsed.type = type[1];
        const difficulty = tag.match(/^difficulty::(.+)$/i);
        if (difficulty) parsed.difficulty = difficulty[1];
    });
    return parsed;
}

/** Six base-36 characters of a 32-bit FNV-1a hash: enough to tell two long stems apart without making short ids ugly. */
function stemHash(stem: string): string {
    let hash = 2166136261;
    for (let index = 0; index < stem.length; index += 1) {
        hash ^= stem.charCodeAt(index);
        hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash.toString(36).padStart(6, '0').slice(-6);
}

/**
 * A stable id for a card that carries no id column: `anki-` + a slug of the stem, or `anki-card-<row>`
 * when the stem has no Latin letters or digits. A stem too long for the slug keeps its head plus a
 * six-character hash of the whole stem, so two cards that share a long opening never collide.
 */
export function ankiCardItemId(stem: string, row: number): string {
    const full = stem.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const head = full.length > ANKI_ID_SLUG_MAX ? `${full.slice(0, ANKI_ID_SLUG_MAX - 7).replace(/-+$/, '')}-${stemHash(stem)}` : full;
    const slug = `anki-${head}`;
    return full.length > 0 && ITEM_ID_REGEX.test(slug) ? slug : `anki-card-${row}`;
}

function importAnkiCards(cards: readonly string[][], rowOffset: number, html: boolean, options: PackInteropImportOptions): PackInteropImportResult {
    const intermediate = emptyIntermediate();
    const unreadable: PackInteropRejectedRow[] = [];
    cards.forEach((cells, cardIndex) => {
        const row = rowOffset + cardIndex + 1;
        if (cells.length < ANKI_CARD_COLUMNS.length) {
            unreadable.push(rejectedRow(row, 'anki-malformed-card'));
            return;
        }
        const extra = cells.length - ANKI_CARD_COLUMNS.length;
        if (extra > 0) pushWarning(intermediate.warnings, `Row ${row}: ${extra} extra column${plural(extra, '', 's')} after Tags ${plural(extra, 'was', 'were')} ignored.`, `第 ${row} 行：Tags 之后的 ${extra} 个多余列已忽略。`);
        const [front, back, tags] = cells.map((cell) => restoreNeutralizedCell(cell).trim());
        const frontParsed = parseAnkiFront(html ? stripHtmlToText(front) : front);
        if ('error' in frontParsed) {
            unreadable.push(rejectedRow(row, frontParsed.error));
            return;
        }
        const backParsed = parseAnkiBack(html ? stripHtmlToText(back) : back);
        if ('error' in backParsed) {
            unreadable.push(rejectedRow(row, backParsed.error));
            return;
        }
        const parsedTags = parseAnkiTags(tags);
        if (!parsedTags.objective) {
            unreadable.push(rejectedRow(row, 'anki-missing-objective'));
            return;
        }
        const objective = resolveObjective(parsedTags.objective, row, intermediate.warnings);
        intermediate.candidates.push(buildCandidate({
            id: ankiCardItemId(frontParsed.stem, row),
            idFallback: `anki-card-${row}`,
            row,
            // A Word-Quest card names its type; a foreign card falls back to the objective's own domain.
            type: parsedTags.type ?? getLearningObjective(objective)?.domain ?? '',
            objective,
            question: frontParsed.stem,
            options: frontParsed.options,
            correctAnswer: backParsed.answer,
            hint: frontParsed.hint ?? '',
            explanation: backParsed.explanation,
            difficulty: parsedTags.difficulty ?? 'medium',
            questionMode: 'choice',
            skillTag: ''
        }, intermediate.warnings));
        intermediate.rows.push(row);
    });

    const result = finishImport(intermediate, 'anki-tsv', options);
    if (unreadable.length === 0) return result;
    const rejectedRows = [...result.rejectedRows, ...unreadable].sort((a, b) => a.row - b.row);
    // Cards that could not be read at all shrink the candidate list; explain that instead of a bare "too few rows" count.
    const shortBecauseUnreadable = !result.ok && result.privacyWarning === null && result.rejectedRows.length === 0 && intermediate.candidates.length < MIN_PACK_ITEMS;
    const errors = shortBecauseUnreadable
        ? [{
            en: `${unreadable.length} card${plural(unreadable.length, '', 's')} could not be read as Word-Quest cards (see the rejected rows), leaving only ${intermediate.candidates.length} readable item${plural(intermediate.candidates.length, '', 's')}; a pack needs at least ${MIN_PACK_ITEMS}.`,
            zh: `${unreadable.length} 张卡片无法作为 Word-Quest 卡片读取（见被拒绝的行），仅剩 ${intermediate.candidates.length} 道可读题目；课时包至少需要 ${MIN_PACK_ITEMS} 行。`
        }]
        : result.errors.map((error, position) => ({ en: error, zh: result.errorsZh[position] ?? error }));
    return { ...result, errors: errors.map((entry) => entry.en), errorsZh: errors.map((entry) => entry.zh), rejectedRows };
}

/** Imports an Anki 2.1.54+ tab-separated deck: Word-Quest `Front/Back/Tags` cards or a structured `PACK_CSV_COLUMNS` table. */
export function importPackFromAnkiTsv(rawText: string, options: PackInteropImportOptions = {}): PackInteropImportResult {
    const text = typeof rawText === 'string' ? stripBom(rawText) : '';
    if (text.length > MAX_INTEROP_CHARS) return failure('anki-tsv', [sizeError(text.length)]);
    if (text.trim() === '') return failure('anki-tsv', [EMPTY_INPUT]);

    const { directives, offset, body } = splitDirectives(text);
    const separator = directives.get('separator');
    if (!isTabSeparator(separator)) {
        return failure('anki-tsv', [{ en: `Unsupported "#separator:${separator}" — Word Quest imports tab-separated Anki decks (#separator:tab) only.`, zh: `不支持“#separator:${separator}”——Word Quest 只导入制表符分隔的 Anki 牌组（#separator:tab）。` }]);
    }
    const html = directives.get('html') === 'true';
    const records = parseDelimitedText(body, '\t').filter((record) => !isBlankRecord(record));
    if (records.length === 0) return failure('anki-tsv', [{ en: 'The deck has directives but no cards.', zh: '牌组只有指令行，没有卡片。' }]);

    // Column names: the `#columns:` directive wins; otherwise a recognised header row; otherwise plain Front/Back/Tags cards.
    const declared = directives.get('columns');
    let columns: string[] | null = null;
    let headerPresent = false;
    if (declared) {
        columns = declared.split('\t').map((name) => name.trim());
    } else {
        const normalizedFirst = records[0].map((cell) => mapHeaderColumn(normalizeHeader(cell)));
        headerPresent = records[0].every((cell) => KNOWN_HEADER_COLUMNS.has(mapHeaderColumn(normalizeHeader(cell)))) && (isWordQuestHeader(normalizedFirst) || isAnkiCardHeader(normalizedFirst));
        if (headerPresent) columns = records[0];
    }
    const dataRecords = headerPresent ? records.slice(1) : records;
    const rowOffset = offset + (headerPresent ? 1 : 0);
    if (dataRecords.length > MAX_PACK_ITEMS) return failure('anki-tsv', [describeLoaderError(`too-many-items:${dataRecords.length}`)]);

    const prelude = emptyWarnings();
    if (html) pushWarning(prelude, 'The deck declared #html:true, so HTML tags were stripped from every card before import.', '牌组声明了 #html:true，导入前已从每张卡片中去除 HTML 标签。');
    const withPrelude = (result: PackInteropImportResult): PackInteropImportResult => (
        prelude.en.length === 0 ? result : { ...result, warnings: [...prelude.en, ...result.warnings], warningsZh: [...prelude.zh, ...result.warningsZh] }
    );
    if (columns) {
        const normalizedColumns = columns.map((cell) => mapHeaderColumn(normalizeHeader(cell)));
        if (isWordQuestHeader(normalizedColumns)) return withPrelude(importStructuredTable(dataRecords, columns, rowOffset, 'anki-tsv', options));
        if (isAnkiCardHeader(normalizedColumns)) return withPrelude(importAnkiCards(dataRecords, rowOffset, html, options));
        return failure('anki-tsv', [{
            en: `Unsupported "#columns:${declared ?? ''}" — expected Front, Back, Tags or the Word Quest columns.`,
            zh: `不支持“#columns:${declared ?? ''}”——应为 Front、Back、Tags 或 Word Quest 列名。`
        }]);
    }
    if (records.every((record) => record.length >= ANKI_CARD_COLUMNS.length)) {
        return withPrelude(importAnkiCards(records, offset, html, options));
    }
    return failure('anki-tsv', [{
        en: 'Could not recognise the Anki deck. Expected a "#columns:Front\tBack\tTags" directive (or a Front, Back, Tags header) with one card per line, or a tab-separated table headed by the Word Quest columns.',
        zh: '无法识别该 Anki 牌组。需要“#columns:Front\tBack\tTags”指令（或 Front、Back、Tags 表头）且每行一张卡片，或以 Word Quest 列名开头的制表符分隔表格。'
    }]);
}

// --- Auto-detection --------------------------------------------------------------------------------

/** `anki-tsv` when the text opens with an Anki `#directive` line or its first line is tab-separated; otherwise `csv`. */
export function detectPackInteropFormat(rawText: string): PackInteropFormat {
    const text = typeof rawText === 'string' ? stripBom(rawText) : '';
    const firstLine = text.split('\n', 1)[0] ?? '';
    if (firstLine.trim().startsWith('#')) return 'anki-tsv';
    if (firstLine.includes('\t')) return 'anki-tsv';
    return 'csv';
}

/** Imports either format, auto-detected unless `format` names one. */
export function importPackFromText(rawText: string, format: PackInteropDetectFormat = 'auto', options: PackInteropImportOptions = {}): PackInteropImportResult {
    if (typeof rawText !== 'string') return failure(null, [EMPTY_INPUT]);
    const resolved = format === 'csv' ? 'csv' : format === 'anki-tsv' ? 'anki-tsv' : detectPackInteropFormat(rawText);
    return resolved === 'csv' ? importPackFromCsv(rawText, options) : importPackFromAnkiTsv(rawText, options);
}

// --- Synthetic sample (100% synthetic; no real student, school, or textbook names) --------------------

const FORCED_PRACTICE = {
    assessmentRole: 'practice',
    transferDistance: 'same-context',
    reviewerStatus: 'educator-edited',
    supportLevel: 1,
    attemptKind: 'practice'
} as const;

export interface SyntheticItemInput {
    id: string;
    type: UnitPackItem['type'];
    learningObjectiveId: LearningObjectiveId;
    question: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
    hint?: string;
    skillTag: string;
    difficulty: UnitPackDifficulty;
    questionMode: UnitPackQuestionMode;
}

/** A hand-authored sample item shaped exactly as `validateUnitPack` would normalise it (family, context and support defaults included). */
export function syntheticPracticeItem(input: SyntheticItemInput): UnitPackItem {
    return {
        ...FORCED_PRACTICE,
        id: input.id,
        type: input.type,
        question: input.question,
        options: [...input.options],
        correctIndex: input.options.indexOf(input.correctAnswer),
        correctAnswer: input.correctAnswer,
        explanation: input.explanation,
        ...(input.hint ? { hint: input.hint } : {}),
        skillTag: input.skillTag,
        difficulty: input.difficulty,
        questionMode: input.questionMode,
        learningObjectiveId: input.learningObjectiveId,
        sourceContextSpan: input.question,
        itemFamilyId: `family_${input.id}`,
        contextId: `family_${input.id}_context`
    };
}

export const SYNTHETIC_SAMPLE_PACK_ID = 'synthetic-csv-sample-pack';
export const SYNTHETIC_SAMPLE_TITLE = 'Synthetic CSV Sample Pack';
export const SYNTHETIC_SAMPLE_TITLE_ZH = '合成 CSV 示例包';

/** Four synthetic practice items across vocab, grammar and reading and four canonical objectives; every validator and blocking sign-off check passes. */
export const SYNTHETIC_SAMPLE_ITEMS: readonly UnitPackItem[] = [
    syntheticPracticeItem({
        id: 'sample-vocab-lantern',
        type: 'vocab',
        learningObjectiveId: 'vocab_context_meaning',
        question: 'Read the sentence: "A tall lantern lit the harbour path." What is a lantern?',
        options: ['A lamp you can carry', 'A kind of boat', 'A strong wind', 'A stone wall'],
        correctAnswer: 'A lamp you can carry',
        hint: 'It helps you see in the dark.',
        explanation: 'A lantern is a small lamp you can carry. In the sentence it lights the harbour path.',
        skillTag: 'vocab:lantern',
        difficulty: 'easy',
        questionMode: 'choice'
    }),
    syntheticPracticeItem({
        id: 'sample-grammar-went',
        type: 'grammar',
        learningObjectiveId: 'past_tense_basic',
        question: 'Last Friday, Nina ___ (go) to the market by bus. Choose the correct past-tense verb.',
        options: ['went', 'go', 'goes', 'going'],
        correctAnswer: 'went',
        hint: 'Find the past-time word first. This verb does not take -ed.',
        explanation: 'Last Friday signals the past, and go is irregular: its past form is went.',
        skillTag: 'past_tense:irregular_went',
        difficulty: 'medium',
        questionMode: 'choice'
    }),
    syntheticPracticeItem({
        id: 'sample-reading-beans',
        type: 'reading',
        learningObjectiveId: 'reading_detail',
        question: 'Read the sentence: "Tom watered the beans every morning before school." What did Tom do every morning?',
        options: ['He watered the beans', 'He walked the dog', 'He read a book', 'He cleaned the kitchen'],
        correctAnswer: 'He watered the beans',
        hint: 'Look for the action word right after the name.',
        explanation: 'The sentence says Tom watered the beans, so that is what he did every morning before school.',
        skillTag: 'reading_detail:daily_action',
        difficulty: 'easy',
        questionMode: 'choice'
    }),
    syntheticPracticeItem({
        id: 'sample-grammar-bridge',
        type: 'grammar',
        learningObjectiveId: 'preposition_place_time',
        question: 'The old bridge is ___ the river. Choose the correct preposition.',
        options: ['over', 'under', 'in', 'at'],
        correctAnswer: 'over',
        explanation: 'A bridge crosses from one side to the other, high above the water, so it is over the river.',
        skillTag: 'prepositions:place_over',
        difficulty: 'medium',
        questionMode: 'choice'
    })
];

/** The synthetic sample as a real Word-Quest CSV (header included), produced by `exportPackToCsv` itself. */
export const SYNTHETIC_SAMPLE_CSV: string = exportPackToCsv({ packId: SYNTHETIC_SAMPLE_PACK_ID, title: SYNTHETIC_SAMPLE_TITLE, items: [...SYNTHETIC_SAMPLE_ITEMS] }).csv;
