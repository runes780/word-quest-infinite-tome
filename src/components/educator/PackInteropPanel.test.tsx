import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PackInteropPanel, titleFromFileName } from './PackInteropPanel';
import { translations } from '@/lib/translations';
import {
    PACK_CSV_COLUMNS,
    SYNTHETIC_SAMPLE_CSV,
    SYNTHETIC_SAMPLE_ITEMS,
    SYNTHETIC_SAMPLE_TITLE,
    SYNTHETIC_SAMPLE_TITLE_ZH,
    exportPackToAnkiTsv,
    exportPackToCsv,
    importPackFromText,
    type PackInteropImportResult
} from '@/lib/data/packInterop';
import { GOLDEN_UNIT_PACK } from '@/lib/data/goldenUnitPack';
import { MIN_PACK_ITEMS } from '@/lib/data/unitPack';

const zh = translations.zh as unknown as (typeof translations)['en'];
type PanelProps = Parameters<typeof PackInteropPanel>[0];

/** Mirrors the studio: the owner keeps the import text and the last verdict and hands both back to the stateless panel. */
function Harness({ onImportReady, onImportTextChange, ...props }: Omit<PanelProps, 'importText' | 'onImportTextChange' | 'result' | 'onImportReady'> & { onImportReady: PanelProps['onImportReady'] }) {
    const [importText, setImportText] = useState('');
    const [result, setResult] = useState<PackInteropImportResult | null>(null);
    return (
        <PackInteropPanel
            {...props}
            importText={importText}
            onImportTextChange={(text) => { setImportText(text); onImportTextChange?.(text); }}
            result={result}
            onImportReady={(...args) => { setResult(args[0]); onImportReady(...args); }}
        />
    );
}

function renderPanel(props: Partial<PanelProps> = {}) {
    const onImportReady = jest.fn();
    const onImportTextChange = jest.fn();
    const utils = render(
        <Harness
            t={translations.en}
            exportItems={[...SYNTHETIC_SAMPLE_ITEMS]}
            title="Synthetic CSV Sample Pack"
            packId="synthetic-csv-sample-pack"
            onImportReady={onImportReady}
            onImportTextChange={onImportTextChange}
            importActive
            currentCount={0}
            {...props}
        />
    );
    return { ...utils, onImportReady, onImportTextChange };
}

const panel = () => screen.getByTestId('pack-interop-panel');
const exportStrip = () => screen.getByTestId('interop-export-strip');
const exportCsv = () => screen.getByTestId('interop-export-csv');
const exportAnki = () => screen.getByTestId('interop-export-anki');
const fileInput = () => screen.getByTestId('interop-import-file') as HTMLInputElement;
const textarea = () => screen.getByTestId('interop-import-input') as HTMLTextAreaElement;
const loadSample = () => screen.getByTestId('interop-load-sample');
const submit = () => screen.getByTestId('interop-import-submit');
const errorBox = () => screen.queryByTestId('interop-import-error');
const statusBox = () => screen.queryByTestId('interop-import-status');
const manual = () => screen.queryByTestId('interop-manual-export') as HTMLTextAreaElement | null;

/** jsdom has no layout, so the ≥ 44px promise is read from the Tailwind `min-h-[Npx]` utility the control carries. */
function minTargetPx(element: HTMLElement): number {
    const match = element.className.match(/min-h-\[(\d+)px\]/);
    return match ? Number(match[1]) : 0;
}

/** A `<textarea>`'s `value` normalises CRLF to LF (HTML spec), so compare exports through LF. */
function lf(text: string): string {
    return text.replace(/\r\n/g, '\n');
}

/** A CSV with the canonical header and the given rows, each cell RFC-quoted. */
function csvWith(rows: readonly (readonly string[])[], header: readonly string[] = PACK_CSV_COLUMNS): string {
    const cell = (value: string): string => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
    return `${[header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

const ROW = ['q-one', 'vocab', 'vocab_context_meaning', 'What is a lantern?', 'A lamp you can carry', 'A kind of boat', 'A strong wind', 'A stone wall', 'A lamp you can carry', 'It helps you see.', 'A lantern is a small lamp you can carry.', 'easy', 'choice', 'vocab:lantern'];
const ROWS = [
    ROW,
    ['q-two', 'grammar', 'past_tense_basic', 'Last Friday, Nina ___ (go) to the market. Choose the past-tense verb.', 'went', 'go', 'goes', 'going', 'went', 'Find the past-time word.', 'Last Friday signals the past.', 'medium', 'choice', 'past_tense:irregular_went'],
    ['q-three', 'reading', 'reading_detail', 'Read: "Tom watered the beans." What did Tom do?', 'He watered the beans', 'He walked the dog', 'He read a book', 'He cleaned the kitchen', 'He watered the beans', '', 'The sentence says so.', 'easy', 'choice', '']
];

describe('PackInteropPanel copy parity', () => {
    test('the EN and ZH interop copy share exactly the same key tree and placeholders', () => {
        const keyTree = (value: unknown, prefix = ''): string[] => {
            if (value === null || typeof value !== 'object') return [prefix];
            return Object.keys(value as Record<string, unknown>).sort().flatMap((key) => keyTree((value as Record<string, unknown>)[key], `${prefix}.${key}`));
        };
        expect(keyTree(translations.zh.educatorStudio.interop)).toEqual(keyTree(translations.en.educatorStudio.interop));
        expect(translations.zh.educatorStudio.sourceImported).toBe('导入 CSV / Anki');
        expect(translations.en.educatorStudio.sourceImported).toBe('Import CSV / Anki');
        expect(translations.zh.educatorStudio.emptyImported).toBeTruthy();
        expect(translations.zh.educatorStudio.importedDefaultTitle).toBe('导入的课时包');
        expect(translations.en.educatorStudio.importedDefaultTitle).toBe('Imported Pack');
        // Every ZH template keeps every placeholder its EN twin has, so a filled string can never leak a raw `{key}`.
        const templates = (value: unknown, prefix = ''): Array<[string, string]> => {
            if (typeof value === 'string') return [[prefix, value]];
            if (value === null || typeof value !== 'object') return [];
            return Object.values(value as Record<string, unknown>).flatMap((entry, index) => templates(entry, `${prefix}.${Object.keys(value as Record<string, unknown>)[index]}`));
        };
        templates(translations.en.educatorStudio.interop).forEach(([path, en]) => {
            const zhValue = path.split('.').slice(1).reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], translations.zh.educatorStudio.interop);
            (en.match(/\{[a-z]+\}/g) ?? []).forEach((placeholder) => expect([path, zhValue]).toEqual([path, expect.stringContaining(placeholder)]));
        });
    });
});

describe('PackInteropPanel export strip', () => {
    test('renders the card with a 44px CSV and Anki button, the privacy caption, and honest disabling below three items', () => {
        renderPanel({ exportItems: SYNTHETIC_SAMPLE_ITEMS.slice(0, 2) });
        expect(screen.getByRole('heading', { level: 3, name: 'Import CSV / Anki TSV' })).toBeInTheDocument();
        expect(screen.getByText('Local · Zero AI')).toBeInTheDocument();
        expect(panel()).toHaveAttribute('data-export-private', 'true');
        expect(exportStrip()).toHaveAttribute('role', 'group');
        expect(exportCsv()).toHaveTextContent('Export CSV (.csv)');
        expect(exportAnki()).toHaveTextContent('Export Anki Deck (.tsv)');
        [exportCsv(), exportAnki()].forEach((button) => {
            expect(minTargetPx(button)).toBeGreaterThanOrEqual(44);
            expect(button).toBeDisabled();
            expect(button).toHaveAccessibleName(button.textContent ?? '');
        });
        expect(screen.getByTestId('interop-export-privacy')).toHaveTextContent(/CSV and Anki exports carry the selected curriculum items only — never student records, names, or contact details/);
        expect(screen.getByTestId('interop-export-too-few')).toHaveTextContent('Select at least 3 items to export a spreadsheet or Anki deck.');
        expect(manual()).not.toBeInTheDocument();
        expect(screen.queryByTestId('interop-export-status')).not.toBeInTheDocument();
        expect(MIN_PACK_ITEMS).toBe(3);
    });

    test('falls back to a copyable textarea when the browser cannot download, naming the file and carrying the real CSV', () => {
        (global.URL as { createObjectURL?: unknown }).createObjectURL = undefined;
        const { rerender, onImportReady, onImportTextChange } = renderPanel();
        expect(exportCsv()).toBeEnabled();
        fireEvent.click(exportCsv());
        const fallback = manual();
        expect(fallback).not.toBeNull();
        expect(fallback).toHaveAttribute('data-export-private', 'true');
        expect(lf(fallback!.value)).toBe(lf(exportPackToCsv({ packId: 'synthetic-csv-sample-pack', title: 'Synthetic CSV Sample Pack', items: [...SYNTHETIC_SAMPLE_ITEMS] }).csv));
        expect(fallback!.value.split('\n')[0]).toBe(PACK_CSV_COLUMNS.join(','));
        expect(screen.getByTestId('interop-export-manual')).toHaveTextContent('Your browser could not start the download. Copy the text below and save it as synthetic-csv-sample-pack.csv.');
        expect(screen.queryByTestId('interop-export-status')).not.toBeInTheDocument();

        fireEvent.click(exportAnki());
        expect(manual()!.value.split('\n').slice(0, 3)).toEqual(['#separator:tab', '#html:false', '#columns:Front\tBack\tTags']);
        expect(screen.getByTestId('interop-export-manual')).toHaveTextContent('save it as synthetic-csv-sample-pack.tsv');
        // The fallback belongs to the export that produced it: once the selection changes it no longer describes anything true.
        rerender(
            <Harness
                t={translations.en}
                exportItems={SYNTHETIC_SAMPLE_ITEMS.slice(0, 3)}
                title="Synthetic CSV Sample Pack"
                packId="synthetic-csv-sample-pack"
                onImportReady={onImportReady}
                onImportTextChange={onImportTextChange}
                importActive
                currentCount={0}
            />
        );
        expect(manual()).not.toBeInTheDocument();
    });

    test('streams a real download when the browser supports object URLs, with a polite status and no manual copy', () => {
        const createObjectURL = jest.fn(() => 'blob:pack');
        const revokeObjectURL = jest.fn();
        Object.defineProperty(global.URL, 'createObjectURL', { configurable: true, value: createObjectURL });
        Object.defineProperty(global.URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
        const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
        const anchorSpy = jest.spyOn(document, 'createElement');

        renderPanel();
        fireEvent.click(exportCsv());
        expect(createObjectURL).toHaveBeenCalledTimes(1);
        const blob = createObjectURL.mock.calls[0][0] as Blob;
        expect(blob.type).toBe('text/csv;charset=utf-8');
        expect(clickSpy).toHaveBeenCalledTimes(1);
        const anchor = anchorSpy.mock.results.filter((result) => result.value instanceof HTMLAnchorElement).map((result) => result.value as HTMLAnchorElement)[0];
        expect(anchor.download).toBe('synthetic-csv-sample-pack.csv');
        expect(anchor.rel).toBe('noopener');
        expect(screen.getByTestId('interop-export-status')).toHaveAttribute('role', 'status');
        expect(screen.getByTestId('interop-export-status')).toHaveTextContent('Downloaded synthetic-csv-sample-pack.csv with 4 items.');
        expect(manual()).not.toBeInTheDocument();

        fireEvent.click(exportAnki());
        expect((createObjectURL.mock.calls[1][0] as Blob).type).toBe('text/tab-separated-values;charset=utf-8');
        expect(screen.getByTestId('interop-export-status')).toHaveTextContent('Downloaded synthetic-csv-sample-pack.tsv with 4 items.');
        clickSpy.mockRestore();
        anchorSpy.mockRestore();
    });
});

describe('PackInteropPanel import card', () => {
    test('is shown only for the imported source, with a labelled file input, a labelled textarea described by the reminder, and 44px controls', () => {
        renderPanel({ importActive: false });
        expect(screen.queryByTestId('interop-import-card')).not.toBeInTheDocument();
        expect(screen.queryByTestId('interop-import-file')).not.toBeInTheDocument();

        renderPanel({ importActive: true, currentCount: 4 });
        const card = screen.getByTestId('interop-import-card');
        expect(card).toHaveAttribute('role', 'group');
        expect(screen.getByRole('heading', { level: 4, name: 'Import into the studio' })).toBeInTheDocument();
        expect(fileInput()).toHaveAttribute('type', 'file');
        expect(fileInput()).toHaveAttribute('accept', '.csv,.tsv,.txt');
        expect(fileInput()).toHaveAttribute('data-export-private', 'true');
        expect(minTargetPx(fileInput())).toBeGreaterThanOrEqual(44);
        // The visible label text is the accessible name (WCAG 2.5.3).
        expect(screen.getByText('Choose a .csv, .tsv or .txt file')).toHaveAttribute('for', fileInput().id);
        expect(fileInput()).toHaveAccessibleName('Choose a .csv, .tsv or .txt file');

        expect(screen.getByText('CSV or Anki TSV text')).toHaveAttribute('for', textarea().id);
        expect(textarea()).toHaveAccessibleDescription('Paste lesson content only — never student names, emails, or phone numbers. An email address or phone number in any row refuses the whole import.');
        expect(textarea()).toHaveAttribute('maxlength', '1000000');
        expect(textarea()).toHaveAttribute('data-export-private', 'true');
        expect(minTargetPx(textarea())).toBeGreaterThanOrEqual(44);
        expect(screen.getByTestId('interop-import-privacy')).toHaveTextContent(/never student names, emails, or phone numbers/);

        expect(loadSample()).toHaveTextContent('Load Synthetic Sample CSV');
        expect(loadSample()).toHaveAttribute('aria-pressed', 'false');
        expect(submit()).toHaveTextContent('Import into Studio as Practice Draft');
        expect(submit()).toBeDisabled();
        [loadSample(), submit()].forEach((button) => expect(minTargetPx(button)).toBeGreaterThanOrEqual(44));
        expect(screen.getByTestId('interop-import-current-count')).toHaveTextContent('4 imported items in the list below');

        expect(errorBox()).not.toBeInTheDocument();
        expect(statusBox()).not.toBeInTheDocument();
        expect(screen.queryByTestId('interop-file-status')).not.toBeInTheDocument();
    });

    test('loads the synthetic sample with one click, enables Import, and hands the validator-normalised items to the studio with the bilingual title', () => {
        const { onImportReady, onImportTextChange } = renderPanel({ currentCount: 0 });
        fireEvent.click(loadSample());
        expect(onImportTextChange).toHaveBeenCalledWith(SYNTHETIC_SAMPLE_CSV);
        expect(lf(textarea().value)).toBe(lf(SYNTHETIC_SAMPLE_CSV));
        expect(loadSample()).toHaveAttribute('aria-pressed', 'true');
        expect(submit()).toBeEnabled();
        expect(onImportReady).not.toHaveBeenCalled();

        fireEvent.click(submit());
        expect(onImportReady).toHaveBeenCalledTimes(1);
        const [result, title, titleZh] = onImportReady.mock.calls[0];
        expect(result).toEqual(importPackFromText(SYNTHETIC_SAMPLE_CSV, 'auto'));
        expect(result.ok).toBe(true);
        expect(result.detectedFormat).toBe('csv');
        expect(result.items).toHaveLength(4);
        expect(result.items.every((item) => item.assessmentRole === 'practice' && item.reviewerStatus === 'educator-edited' && item.supportLevel === 1)).toBe(true);
        expect(title).toBe(SYNTHETIC_SAMPLE_TITLE);
        expect(titleZh).toBe(SYNTHETIC_SAMPLE_TITLE_ZH);

        expect(statusBox()).toHaveAttribute('role', 'status');
        expect(statusBox()).toHaveAttribute('data-state', 'ready');
        expect(statusBox()).toHaveAttribute('data-items', '4');
        expect(statusBox()).toHaveAttribute('data-format', 'csv');
        expect(statusBox()).toHaveAttribute('data-rejected', '0');
        expect(statusBox()).toHaveTextContent('Imported 4 items from CSV. They are now practice · educator-edited in the list below: review, edit, and sign each one off before sharing.');
        expect(within(statusBox()).getByTestId('interop-import-warnings')).toHaveTextContent('4 imported items carry advisory notes');
        expect(errorBox()).not.toBeInTheDocument();
        expect(screen.queryByTestId('interop-rejected-rows')).not.toBeInTheDocument();
    });

    test('reads a chosen file into the textarea, names it in a status line, and suggests its name as the pack title on import', async () => {
        const { onImportReady } = renderPanel();
        const csv = csvWith(ROWS);
        const file = new File([csv], 'my-pack_3.csv', { type: 'text/csv' });
        fireEvent.change(fileInput(), { target: { files: [file] } });
        await waitFor(() => expect(lf(textarea().value)).toBe(lf(csv)));
        expect(await screen.findByTestId('interop-file-status')).toHaveAttribute('role', 'status');
        expect(screen.getByTestId('interop-file-status')).toHaveTextContent(`Loaded my-pack_3.csv (${csv.length} characters). Press Import into Studio as Practice Draft.`);
        expect(loadSample()).toHaveAttribute('aria-pressed', 'false');

        fireEvent.click(submit());
        expect(onImportReady).toHaveBeenCalledTimes(1);
        const [result, title] = onImportReady.mock.calls[0];
        expect(result.ok).toBe(true);
        expect(result.items.map((item) => item.id)).toEqual(['q-one', 'q-two', 'q-three']);
        expect(title).toBe('My Pack 3');

        expect(titleFromFileName('lesson-3-animal-words.tsv')).toBe('Lesson 3 Animal Words');
        expect(titleFromFileName('第三课.csv')).toBe('第三课');
        expect(titleFromFileName('.csv')).toBe('Imported Pack');
        expect(titleFromFileName(`${'a'.repeat(200)}.csv`)).toHaveLength(120);
    });

    test('a file that cannot be read explains itself instead of pretending', async () => {
        const file = new File(['abc'], 'broken.csv', { type: 'text/csv' });
        Object.defineProperty(file, 'text', { value: () => Promise.reject(new Error('locked')), configurable: true });
        renderPanel();
        fireEvent.change(fileInput(), { target: { files: [file] } });
        expect(await screen.findByTestId('interop-file-error')).toHaveAttribute('role', 'alert');
        expect(screen.getByTestId('interop-file-error')).toHaveTextContent('That file could not be read. Paste its text instead.');
        expect(textarea().value).toBe('');
        expect(submit()).toBeDisabled();
    });

    test('a privacy hit renders a live alert naming the exact e-mail address, the row and the column, and refuses with zero items', () => {
        const { onImportReady } = renderPanel();
        const rows = ROWS.map((row) => [...row]);
        rows[1][10] = 'Ask teacher.lee@example.invalid for help.';
        fireEvent.change(textarea(), { target: { value: csvWith(rows) } });
        fireEvent.click(submit());

        const [result] = onImportReady.mock.calls[0];
        expect(result.ok).toBe(false);
        expect(result.items).toEqual([]);
        expect(result.privacyWarning).toEqual(expect.objectContaining({ row: 3, field: 'explanation', match: 'teacher.lee@example.invalid', reasons: ['email'] }));

        expect(errorBox()).toHaveAttribute('role', 'alert');
        expect(errorBox()).toHaveAttribute('data-state', 'error');
        expect(statusBox()).not.toBeInTheDocument();
        const warning = screen.getByTestId('interop-privacy-warning');
        expect(warning).toHaveAttribute('data-reasons', 'email');
        expect(warning).toHaveAttribute('data-row', '3');
        expect(warning).toHaveAttribute('data-field', 'explanation');
        expect(warning).toHaveAttribute('data-match', 'teacher.lee@example.invalid');
        expect(warning).toHaveTextContent('Contact detail found — import refused');
        expect(screen.getByTestId('interop-privacy-message')).toHaveTextContent('Row 3, column "explanation" contains an email address: "teacher.lee@example.invalid". The whole import was refused and nothing was loaded — remove the contact detail and import again.');
        expect(screen.queryByTestId('interop-import-errors')).not.toBeInTheDocument();
        expect(errorBox()).not.toHaveTextContent('Import refused');
    });

    test('a validation failure renders the bilingual engine errors as an alert; a partial import renders the status plus the rejected rows', () => {
        const { onImportReady } = renderPanel();
        fireEvent.change(textarea(), { target: { value: csvWith(ROWS.slice(0, 2)) } });
        fireEvent.click(submit());
        expect(onImportReady.mock.calls[0][0].ok).toBe(false);
        expect(errorBox()).toHaveTextContent('Import refused');
        expect(screen.getByTestId('interop-import-errors')).toHaveTextContent('Only 2 item rows: a pack needs at least 3 items.');
        expect(statusBox()).not.toBeInTheDocument();

        // Four rows where one hint prints its answer: three import, the fourth is listed with its blocking check.
        const rows = [...ROWS, ROW.map((cell, index) => (index === 0 ? 'q-four' : index === 3 ? 'Second lantern question: what lights the path?' : cell))];
        rows[1][9] = 'The answer is went.';
        fireEvent.change(textarea(), { target: { value: csvWith(rows) } });
        fireEvent.click(submit());
        expect(onImportReady.mock.calls[1][0]).toEqual(expect.objectContaining({ ok: true, blockingSignOffCount: 1 }));
        expect(errorBox()).not.toBeInTheDocument();
        expect(statusBox()).toHaveAttribute('data-items', '3');
        expect(statusBox()).toHaveAttribute('data-rejected', '1');
        expect(statusBox()).toHaveTextContent('Imported 3 items from CSV.');
        expect(statusBox()).toHaveTextContent('1 row(s) were rejected and are listed below.');
        const rejected = screen.getByTestId('interop-rejected-rows');
        expect(rejected).toHaveTextContent('Rows that need a fix before they can be imported');
        expect(screen.getByTestId('interop-rejected-row-3')).toHaveTextContent('Row 3 · q-two: The hint prints the answer "went". Point to the clue instead.');
    });

    test('the textarea is bounded, and the sample button can be pressed again after an edit', () => {
        renderPanel();
        fireEvent.click(loadSample());
        expect(loadSample()).toHaveAttribute('aria-pressed', 'true');
        fireEvent.change(textarea(), { target: { value: `${SYNTHETIC_SAMPLE_CSV}\r\n` } });
        expect(loadSample()).toHaveAttribute('aria-pressed', 'false');
        fireEvent.click(loadSample());
        expect(lf(textarea().value)).toBe(lf(SYNTHETIC_SAMPLE_CSV));
        expect(loadSample()).toHaveAttribute('aria-pressed', 'true');
        expect(textarea()).toHaveAttribute('maxlength', '1000000');
    });
});

describe('PackInteropPanel in Chinese', () => {
    test('renders the card, the privacy alert and the success status in Chinese, using the engine\'s Chinese messages', async () => {
        const onImportReady = jest.fn();
        const utils = render(
            <Harness t={zh} language="zh" exportItems={[...SYNTHETIC_SAMPLE_ITEMS]} title="合成 CSV 示例包" packId="synthetic-csv-sample-pack" onImportReady={onImportReady} importActive currentCount={0} />
        );
        expect(screen.getByRole('heading', { level: 3, name: '导入 CSV / Anki TSV' })).toBeInTheDocument();
        expect(screen.getByText('本机处理 · 零 AI')).toBeInTheDocument();
        expect(exportCsv()).toHaveTextContent('导出 CSV（.csv）');
        expect(exportAnki()).toHaveTextContent('导出 Anki 牌组（.tsv）');
        expect(screen.getByTestId('interop-export-privacy')).toHaveTextContent('CSV 与 Anki 导出只包含所选课时题目——绝不包含学生记录、姓名或联系方式。');
        expect(screen.getByText('选择 .csv、.tsv 或 .txt 文件')).toHaveAttribute('for', fileInput().id);
        expect(loadSample()).toHaveTextContent('载入合成示例 CSV');
        expect(submit()).toHaveTextContent('导入工作室作为练习草稿');
        expect(screen.getByTestId('interop-import-privacy')).toHaveTextContent('任意一行出现电子邮箱或电话号码，整个导入都会被拒绝。');

        fireEvent.click(loadSample());
        fireEvent.click(submit());
        expect(onImportReady.mock.calls[0][1]).toBe(SYNTHETIC_SAMPLE_TITLE);
        expect(onImportReady.mock.calls[0][2]).toBe(SYNTHETIC_SAMPLE_TITLE_ZH);
        expect(statusBox()).toHaveTextContent('已从 CSV 导入 4 道题。它们现在以 practice · educator-edited 出现在下方列表中：分享前请逐题审核、编辑并签字确认。');
        expect(within(statusBox()).getByTestId('interop-import-warnings')).toHaveTextContent('4 道导入题目在签字确认队列中带有提示');

        const rows = ROWS.map((row) => [...row]);
        rows[2][4] = 'Call 555-010-1234 for a hint';
        fireEvent.change(textarea(), { target: { value: csvWith(rows) } });
        fireEvent.click(submit());
        expect(screen.getByTestId('interop-privacy-warning')).toHaveTextContent('发现联系方式——导入已拒绝');
        expect(screen.getByTestId('interop-privacy-message')).toHaveTextContent('第 4 行的“optionA”列包含电话号码：555-010-1234。整个导入已被拒绝，未载入任何题目——请删除联系方式后重新导入。');
        expect(statusBox()).not.toBeInTheDocument();
        utils.unmount();
    });
});

describe('PackInteropPanel with a large built-in pack', () => {
    test('exports the Golden Pack through both buttons without any student data in the fallback text', () => {
        (global.URL as { createObjectURL?: unknown }).createObjectURL = undefined;
        renderPanel({ exportItems: GOLDEN_UNIT_PACK.items, title: GOLDEN_UNIT_PACK.title, packId: GOLDEN_UNIT_PACK.packId });
        fireEvent.click(exportCsv());
        expect(lf(manual()!.value)).toBe(lf(exportPackToCsv(GOLDEN_UNIT_PACK).csv));
        expect(manual()!.value).not.toMatch(/apiKey|studentName|schoolId|@/);
        fireEvent.click(exportAnki());
        expect(lf(manual()!.value)).toBe(lf(exportPackToAnkiTsv(GOLDEN_UNIT_PACK).tsv));
        // One card per item: each card carries exactly one Tags field.
        expect(manual()!.value.match(/\tword-quest objective::/g)).toHaveLength(GOLDEN_UNIT_PACK.items.length);
        expect(manual()!.value.split('\n').slice(0, 3)).toEqual(['#separator:tab', '#html:false', '#columns:Front\tBack\tTags']);
    });
});
