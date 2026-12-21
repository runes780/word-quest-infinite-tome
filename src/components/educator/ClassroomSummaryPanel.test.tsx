import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ClassroomSummaryPanel, buildLocalClassroomReceipt } from './ClassroomSummaryPanel';
import { translations } from '@/lib/translations';
import {
    buildClassroomReceipt,
    serializeClassroomReceipt,
    type ClassroomReceipt
} from '@/lib/data/classroomReceipt';
import { COHORT_CSV_COLUMNS } from '@/lib/data/researchCohortExport';
import {
    SANDBOX_RECEIPTS_STORAGE_KEY,
    SANDBOX_SEAT_ID,
    SANDBOX_STATE_STORAGE_KEY,
    SYNTHETIC_DEMO_STAMP_EN,
    buildSandboxDataset,
    clearActiveSandboxState
} from '@/lib/data/evaluatorSandbox';
import { DEFAULT_SEAT_ID, setActiveSeatId } from '@/lib/offline/seatProfiles';
import { db } from '@/db/db';

jest.mock('@/db/db', () => ({
    SEAT_CHANGED_EVENT: 'wordquest:seat-changed',
    db: {
        learningEvents: { toArray: jest.fn(async () => [] as unknown[]) }
    }
}));

jest.mock('@/lib/data/learningRunAdapter', () => ({
    getActiveUnitPack: jest.fn(() => null)
}));

const NOW = new Date(2026, 11, 2, 10, 0, 0, 0).getTime();

function event(overrides: Record<string, unknown>): Record<string, unknown> {
    return {
        eventType: 'answer',
        result: 'correct',
        evidenceStrength: 'independent',
        supportLevel: 1,
        source: 'battle',
        timestamp: NOW,
        ...overrides
    };
}

const receiptA: ClassroomReceipt = buildClassroomReceipt({
    now: NOW,
    events: [
        event({ learningObjectiveId: 'past_tense_basic' }),
        event({ learningObjectiveId: 'past_tense_basic', result: 'wrong', evidenceStrength: 'supported', causeTag: 'past tense' }),
        event({ learningObjectiveId: 'past_tense_basic', result: 'wrong', evidenceStrength: 'independent', causeTag: 'past tense' }),
        event({ learningObjectiveId: 'reading_detail' })
    ] as never
});
const receiptB: ClassroomReceipt = buildClassroomReceipt({
    now: NOW,
    events: [
        event({ learningObjectiveId: 'past_tense_basic', result: 'wrong', evidenceStrength: 'supported', hintUsed: true, causeTag: 'past tense' }),
        event({ learningObjectiveId: 'present_simple', result: 'wrong', evidenceStrength: 'independent', causeTag: 'plural form' }),
        event({ learningObjectiveId: 'reading_detail', result: 'wrong', evidenceStrength: 'independent', causeTag: 'detail' })
    ] as never
});
/** Third learner: also practised the past tense, so `past_tense_basic` is the one objective three receipts share. */
const receiptC: ClassroomReceipt = buildClassroomReceipt({
    now: NOW,
    events: [
        event({ learningObjectiveId: 'past_tense_basic' }),
        event({ learningObjectiveId: 'past_tense_basic', result: 'wrong', evidenceStrength: 'supported', causeTag: 'past tense' })
    ] as never
});

async function uploadFiles(files: File[]) {
    const input = screen.getByTestId('classroom-file-input');
    fireEvent.change(input, { target: { files } });
    await screen.findByTestId('classroom-loaded');
}

describe('ClassroomSummaryPanel', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        (global.URL as { createObjectURL?: unknown }).createObjectURL = undefined;
    });

    test('starts with an empty state and keeps the export control locked until the privacy confirmation is ticked', () => {
        render(<ClassroomSummaryPanel t={translations.en} onBuildLocalReceipt={jest.fn()} />);

        expect(screen.getByTestId('classroom-empty')).toHaveTextContent(/No receipts yet/);
        expect(screen.getByTestId('classroom-export-button')).toBeDisabled();
        expect(screen.getByTestId('classroom-export-button')).toHaveAttribute('data-export-private', 'true');
        expect(screen.getByText(/Privacy: receipts contain counts only/)).toBeInTheDocument();

        fireEvent.click(screen.getByTestId('classroom-confirm'));
        expect(screen.getByTestId('classroom-export-button')).not.toBeDisabled();
    });

    test('aggregates two uploaded receipts into a heatmap with kid-friendly column labels, hidden cells, top Gremlins, and a lesson focus', async () => {
        render(<ClassroomSummaryPanel t={translations.en} onBuildLocalReceipt={jest.fn()} />);

        await uploadFiles([
            new File([serializeClassroomReceipt(receiptA)], 'a.json', { type: 'application/json' }),
            new File([serializeClassroomReceipt(receiptB)], 'b.json', { type: 'application/json' })
        ]);

        expect(screen.getByTestId('classroom-loaded')).toHaveTextContent('2 valid receipts loaded');
        expect(screen.getByRole('table')).toBeInTheDocument();
        ['Objective', 'Clue Warm-Up', 'Solo Challenge', 'Memory Echo', 'New Story Quest', 'Accuracy'].forEach((header) => {
            expect(screen.getByRole('columnheader', { name: header })).toBeInTheDocument();
        });
        expect(screen.getByTestId('classroom-accuracy-past_tense_basic')).toHaveTextContent('25%');
        expect(screen.getByTestId('classroom-accuracy-reading_detail')).toHaveTextContent('Not enough evidence');
        expect(within(screen.getByTestId('classroom-row-reading_detail')).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['0', '2', '0', '0', expect.stringContaining('Not enough evidence')]);
        expect(screen.getByTestId('classroom-accuracy-present_simple')).toHaveTextContent('Not enough evidence');
        expect(screen.getByTestId('classroom-accuracy-vocab_context_meaning')).toHaveTextContent('Not enough evidence');
        expect(screen.getByTestId('classroom-gremlin-clock-thief')).toHaveTextContent('Clock-Thief Gremlin · 3');
        expect(screen.getByTestId('classroom-gremlin-fog-clue')).toHaveTextContent('Fog-Clue Gremlin · 1');
        expect(screen.queryByTestId('classroom-gremlin-word-swap')).not.toBeInTheDocument();
        expect(screen.getByTestId('classroom-focus')).toHaveTextContent('Next 5 minutes: revisit Basic Past Tense (class accuracy 25% across 4 attempts).');
        expect(screen.getByTestId('classroom-receipts-count')).toHaveTextContent('2 receipts · 7 attempts · 1 day');
        expect(screen.getByTestId('classroom-hint-rate')).toHaveTextContent('Hint use: 14%');
        expect(screen.getByTestId('classroom-print')).toBeInTheDocument();
    });

    test('skips invalid or leaking files with a reason and keeps the valid ones', async () => {
        render(<ClassroomSummaryPanel t={translations.en} onBuildLocalReceipt={jest.fn()} />);

        const leaking = JSON.parse(serializeClassroomReceipt(receiptA)) as Record<string, unknown>;
        leaking.studentName = 'SENTINEL_STUDENT_NAME';
        await uploadFiles([
            new File(['{ nope'], 'broken.json', { type: 'application/json' }),
            new File([JSON.stringify(leaking)], 'leaky.json', { type: 'application/json' }),
            new File([serializeClassroomReceipt(receiptB)], 'ok.json', { type: 'application/json' })
        ]);

        const problems = screen.getAllByTestId('classroom-invalid-file');
        expect(problems.map((node) => node.textContent)).toEqual([
            'broken.json: skipped (invalid-json)',
            'leaky.json: skipped (invalid-receipt)'
        ]);
        expect(screen.getByTestId('classroom-loaded')).toHaveTextContent('1 valid receipt loaded');
        expect(screen.queryByText(/SENTINEL_STUDENT_NAME/)).not.toBeInTheDocument();
        expect(document.body.textContent).not.toContain('SENTINEL_STUDENT_NAME');
    });

    test('accepts receipts dropped onto the zone', async () => {
        render(<ClassroomSummaryPanel t={translations.en} onBuildLocalReceipt={jest.fn()} />);
        const dropzone = screen.getByTestId('classroom-dropzone');

        fireEvent.drop(dropzone, { dataTransfer: { files: [new File([serializeClassroomReceipt(receiptA)], 'a.json', { type: 'application/json' })] } });

        expect(await screen.findByTestId('classroom-loaded')).toHaveTextContent('1 valid receipt loaded');
    });

    test('exports this device\'s receipt only after confirmation and falls back to copyable JSON without object URLs', async () => {
        const onBuildLocalReceipt = jest.fn(async () => receiptA);
        render(<ClassroomSummaryPanel t={translations.en} onBuildLocalReceipt={onBuildLocalReceipt} />);

        fireEvent.click(screen.getByTestId('classroom-export-button'));
        expect(onBuildLocalReceipt).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId('classroom-confirm'));
        fireEvent.click(screen.getByTestId('classroom-export-button'));

        await waitFor(() => expect(onBuildLocalReceipt).toHaveBeenCalledTimes(1));
        const manual = await screen.findByTestId('classroom-manual-json') as HTMLTextAreaElement;
        expect(manual.value).toContain('"word-quest-classroom-receipt"');
        expect(manual.value).not.toContain('SENTINEL');
        expect(screen.queryByTestId('classroom-export-message')).not.toBeInTheDocument();
    });

    test('downloads the receipt when object URLs are available and reports nothing to export for an empty day', async () => {
        const createObjectURL = jest.fn(() => 'blob:receipt');
        Object.defineProperty(global.URL, 'createObjectURL', { configurable: true, value: createObjectURL });
        Object.defineProperty(global.URL, 'revokeObjectURL', { configurable: true, value: jest.fn() });
        const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

        const onBuildLocalReceipt = jest.fn().mockResolvedValueOnce(receiptA).mockResolvedValueOnce(buildClassroomReceipt({ events: [], now: NOW }));
        render(<ClassroomSummaryPanel t={translations.en} onBuildLocalReceipt={onBuildLocalReceipt} />);

        fireEvent.click(screen.getByTestId('classroom-confirm'));
        fireEvent.click(screen.getByTestId('classroom-export-button'));
        expect(await screen.findByTestId('classroom-export-message')).toHaveTextContent('Receipt exported for 2026-12-02.');
        expect(createObjectURL).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByTestId('classroom-export-button'));
        await waitFor(() => expect(screen.getByTestId('classroom-export-message')).toHaveTextContent('Nothing to export yet'));
        clickSpy.mockRestore();
    });

    test('buildLocalClassroomReceipt reads local events and the active pack id', async () => {
        (db.learningEvents.toArray as jest.Mock).mockResolvedValueOnce([
            event({ learningObjectiveId: 'past_tense_basic', sourceContextSpan: 'SENTINEL_SOURCE_MATERIAL' })
        ]);
        // Inject the clock so the test does not depend on the runner's date or timezone (CI runs in UTC).
        const receipt = await buildLocalClassroomReceipt({ now: NOW });
        expect(receipt.dateBucket).toBe('2026-12-02');
        expect(receipt.totalAttempts).toBe(1);
        expect(receipt.objectives['past_tense_basic'].independent).toBe(1);
        expect(JSON.stringify(receipt)).not.toContain('SENTINEL');
        expect(receipt.packId).toBeNull();
    });

    test('renders Chinese copy with localized objective and Gremlin names', async () => {
        render(
            <ClassroomSummaryPanel
                t={translations.zh as unknown as (typeof translations)['en']}
                language="zh"
                onBuildLocalReceipt={jest.fn()}
            />
        );
        await uploadFiles([new File([serializeClassroomReceipt(receiptA)], 'a.json', { type: 'application/json' })]);

        expect(screen.getByRole('heading', { name: '班级热力图' })).toBeInTheDocument();
        expect(within(screen.getByRole('table')).getByRole('columnheader', { name: '线索热身' })).toBeInTheDocument();
        expect(screen.getByRole('rowheader', { name: '基础过去时' })).toBeInTheDocument();
        expect(screen.getByTestId('classroom-gremlin-clock-thief')).toHaveTextContent('时光偷词怪 · 2');
        expect(screen.getByTestId('classroom-focus')).toContainHTML('复习「基础过去时」');
        expect(screen.getByTestId('classroom-print')).toHaveTextContent('打印教学简报');
    });
});

// --- Research & Pilot Cohort Export (Classroom Ecosystem V4 / R09) -------------------------

describe('ClassroomSummaryPanel · Research & Pilot Cohort Export', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        (global.URL as { createObjectURL?: unknown }).createObjectURL = undefined;
    });

    const fileFor = (receipt: ClassroomReceipt, name: string) => new File([serializeClassroomReceipt(receipt)], name, { type: 'application/json' });
    const region = () => screen.getByTestId('cohort-research-export');
    const status = () => within(region()).getByTestId('cohort-research-export-status');

    test('keeps the cohort export locked below three receipts with an honest small-N note and never writes anything', async () => {
        render(<ClassroomSummaryPanel t={translations.en} onBuildLocalReceipt={jest.fn()} />);

        expect(region()).toHaveAttribute('data-export-private', 'true');
        expect(within(region()).getByRole('heading', { level: 3 })).toHaveTextContent('Research & Pilot Cohort Export (CSV / JSONL)');
        expect(within(region()).getByTestId('export-cohort-csv')).toBeDisabled();
        expect(within(region()).getByTestId('export-cohort-jsonl')).toBeDisabled();
        expect(status()).toHaveTextContent('Locked: at least 3 anonymous receipts are needed before a cohort table can be exported (0 loaded). Fewer than that could identify a small group, so nothing is written.');

        await uploadFiles([fileFor(receiptA, 'a.json')]);
        await waitFor(() => expect(status()).toHaveTextContent('(1 loaded)'));
        expect(within(region()).getByTestId('export-cohort-csv')).toBeDisabled();

        await uploadFiles([fileFor(receiptB, 'b.json')]);
        await waitFor(() => expect(status()).toHaveTextContent('(2 loaded)'));
        const csvButton = within(region()).getByTestId('export-cohort-csv');
        expect(csvButton).toBeDisabled();
        expect(within(region()).getByTestId('export-cohort-jsonl')).toBeDisabled();
        fireEvent.click(csvButton);
        expect(screen.queryByTestId('cohort-export-manual')).not.toBeInTheDocument();
        expect(screen.queryByTestId('cohort-export-message')).not.toBeInTheDocument();
        // The learner-receipt privacy note the existing query relies on stays unique.
        expect(screen.getAllByText(/Privacy: receipts contain counts only/)).toHaveLength(1);
        // The rest of the panel is untouched by the new section.
        expect(screen.getByTestId('classroom-export-button')).toBeDisabled();
        expect(screen.getByTestId('classroom-accuracy-past_tense_basic')).toHaveTextContent('25%');
    });

    test('enables two 44px CSV / JSONL buttons at three receipts with the aggregate-only reminder, and falls back to copyable text without object URLs', async () => {
        render(<ClassroomSummaryPanel t={translations.en} onBuildLocalReceipt={jest.fn()} />);
        await uploadFiles([fileFor(receiptA, 'a.json'), fileFor(receiptB, 'b.json'), fileFor(receiptC, 'c.json')]);

        await waitFor(() => expect(status()).toHaveTextContent('3 anonymous receipts loaded. Every exported row counts at least 3 receipts; rows with fewer are withheld automatically (2 so far).'));
        const csvButton = within(region()).getByTestId('export-cohort-csv');
        const jsonlButton = within(region()).getByTestId('export-cohort-jsonl');
        expect(csvButton).not.toBeDisabled();
        expect(jsonlButton).not.toBeDisabled();
        [csvButton, jsonlButton].forEach((button) => {
            expect(button).toHaveClass('min-h-[44px]');
            expect(button).toHaveAttribute('data-export-private', 'true');
        });
        expect(within(region()).getByTestId('cohort-research-export-reminder')).toHaveTextContent('Aggregated objective counts only · no names or individual rows · not a high-stakes grade');
        expect(within(region()).getByText(/one row per unit pack and objective/)).toBeInTheDocument();

        fireEvent.click(csvButton);
        const manual = await screen.findByTestId('cohort-export-manual') as HTMLTextAreaElement;
        // A <textarea> normalises line endings to LF in the copyable fallback; the download itself keeps CRLF.
        const [header, row] = manual.value.split(/\r?\n/);
        expect(header).toBe(COHORT_CSV_COLUMNS.join(','));
        expect(row).toBe('word-quest-cohort-export,1,real-pilot-anonymous,,past_tense_basic,2026-12-02,2026-12-02,3,6,2,3,3,0,0,3,0.1111,true');
        expect(within(region()).getByText('Copy the cohort export (cohort-export-2026-12-02.csv)')).toBeInTheDocument();
        for (const token of ['SENTINEL', 'studentName', 'email', 'deviceId', 'Clock-Thief', 'tense_confusion']) {
            expect(manual.value).not.toContain(token);
        }

        fireEvent.click(jsonlButton);
        await waitFor(() => expect((screen.getByTestId('cohort-export-manual') as HTMLTextAreaElement).value).toContain('"exportFormat":"word-quest-cohort-export"'));
        const jsonl = (screen.getByTestId('cohort-export-manual') as HTMLTextAreaElement).value;
        expect(jsonl.split('\n').filter(Boolean)).toHaveLength(1);
        expect(jsonl).toContain('"dataOrigin":"real-pilot-anonymous"');
        expect(jsonl).toContain('"notHighStakesAssessment":true');
        expect(within(region()).getByText('Copy the cohort export (cohort-export-2026-12-02.jsonl)')).toBeInTheDocument();
    });

    test('downloads the cohort CSV and JSONL when object URLs are available and reports exactly what was written', async () => {
        const createObjectURL = jest.fn(() => 'blob:cohort');
        Object.defineProperty(global.URL, 'createObjectURL', { configurable: true, value: createObjectURL });
        Object.defineProperty(global.URL, 'revokeObjectURL', { configurable: true, value: jest.fn() });
        const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

        render(<ClassroomSummaryPanel t={translations.en} onBuildLocalReceipt={jest.fn()} />);
        await uploadFiles([fileFor(receiptA, 'a.json'), fileFor(receiptB, 'b.json'), fileFor(receiptC, 'c.json')]);

        fireEvent.click(within(region()).getByTestId('export-cohort-csv'));
        await waitFor(() => expect(screen.getByTestId('cohort-export-message')).toHaveTextContent('Cohort export downloaded: 1 rows (2 withheld). cohort-export-2026-12-02.csv'));
        fireEvent.click(within(region()).getByTestId('export-cohort-jsonl'));
        await waitFor(() => expect(screen.getByTestId('cohort-export-message')).toHaveTextContent('Cohort export downloaded: 1 rows (2 withheld). cohort-export-2026-12-02.jsonl'));
        expect(createObjectURL).toHaveBeenCalledTimes(2);
        expect(screen.queryByTestId('cohort-export-manual')).not.toBeInTheDocument();
        // The learner-receipt export is a separate control with its own confirmation and its own counter.
        expect(screen.getByTestId('classroom-export-button')).toBeDisabled();
        clickSpy.mockRestore();
    });

    test('says so plainly when three receipts never overlap into an anonymous row', async () => {
        const disjoint = ['reading_detail', 'present_simple', 'vocab_context_meaning'].map((objectiveId) => buildClassroomReceipt({
            now: NOW,
            events: [event({ learningObjectiveId: objectiveId })]
        }));
        render(<ClassroomSummaryPanel t={translations.en} onBuildLocalReceipt={jest.fn()} />);
        await uploadFiles(disjoint.map((receipt, index) => fileFor(receipt, `d${index}.json`)));

        await waitFor(() => expect(status()).toHaveTextContent('(3 so far)'));
        fireEvent.click(within(region()).getByTestId('export-cohort-csv'));
        const alert = await screen.findByTestId('cohort-export-message');
        expect(alert).toHaveAttribute('role', 'alert');
        expect(alert).toHaveTextContent('No row reached 3 contributing receipts, so nothing was exported: the receipts loaded do not overlap enough to form an anonymous cohort row.');
        expect(screen.queryByTestId('cohort-export-manual')).not.toBeInTheDocument();
    });

    test('renders the Chinese cohort export copy at parity, locked and unlocked', async () => {
        render(
            <ClassroomSummaryPanel
                t={translations.zh as unknown as (typeof translations)['en']}
                language="zh"
                onBuildLocalReceipt={jest.fn()}
            />
        );
        expect(within(region()).getByRole('heading', { level: 3 })).toHaveTextContent('研究与试点队列导出（CSV / JSONL）');
        expect(status()).toHaveTextContent('已锁定：至少需要 3 份匿名回执才能导出队列表（当前已载入 0 份）。少于这个数可能识别出某个小组，因此不会写出任何内容。');
        expect(within(region()).getByTestId('export-cohort-csv')).toBeDisabled();

        await uploadFiles([fileFor(receiptA, 'a.json'), fileFor(receiptB, 'b.json'), fileFor(receiptC, 'c.json')]);
        await waitFor(() => expect(status()).toHaveTextContent('已载入 3 份匿名回执。每条导出行至少汇总 3 份回执；不足的行会自动保留不导出（目前 2 行）。'));
        expect(within(region()).getByTestId('export-cohort-csv')).toHaveTextContent('下载队列 CSV');
        expect(within(region()).getByTestId('export-cohort-jsonl')).toHaveTextContent('下载队列 JSONL');
        expect(within(region()).getByTestId('export-cohort-jsonl')).not.toBeDisabled();
        expect(within(region()).getByTestId('cohort-research-export-reminder')).toHaveTextContent('仅汇总目标计数 · 无姓名、无个人行 · 不是高利害成绩');
    });

    test('auto-loads Evaluator Sandbox 12 synthetic receipts with SYNTHETIC DEMO DATA stamp and dataOrigin=synthetic-simulation', async () => {
        const dataset = buildSandboxDataset('classroom-12-cohort', NOW);
        setActiveSeatId(SANDBOX_SEAT_ID);
        window.localStorage.setItem(SANDBOX_STATE_STORAGE_KEY, JSON.stringify({
            active: true,
            synthetic: true,
            personaId: 'classroom-12-cohort',
            seatId: SANDBOX_SEAT_ID,
            activatedAt: NOW
        }));
        window.localStorage.setItem(SANDBOX_RECEIPTS_STORAGE_KEY, JSON.stringify(dataset.classroomReceipts));

        let rendered: ReturnType<typeof render> | null = null;
        try {
            rendered = render(<ClassroomSummaryPanel t={translations.en} onBuildLocalReceipt={jest.fn()} />);

            const banner = screen.getByTestId('classroom-synthetic-banner');
            expect(banner).toHaveTextContent(SYNTHETIC_DEMO_STAMP_EN);
            expect(screen.getByTestId('classroom-loaded')).toHaveTextContent('12');

            const csvButton = within(region()).getByTestId('export-cohort-csv');
            expect(csvButton).not.toBeDisabled();
            fireEvent.click(csvButton);

            const manual = await screen.findByTestId('cohort-export-manual') as HTMLTextAreaElement;
            expect(manual.value).toContain(',synthetic-simulation,');
            expect(manual.value).not.toContain(',real-pilot-anonymous,');

            fireEvent.click(screen.getByTestId('classroom-clear-synthetic'));
            expect(screen.queryByTestId('classroom-synthetic-banner')).not.toBeInTheDocument();
            expect(screen.getByTestId('classroom-empty')).toBeInTheDocument();
        } finally {
            rendered?.unmount();
            clearActiveSandboxState();
            setActiveSeatId(DEFAULT_SEAT_ID);
        }
    });
});
