import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ClassroomSummaryPanel, buildLocalClassroomReceipt } from './ClassroomSummaryPanel';
import { translations } from '@/lib/translations';
import {
    buildClassroomReceipt,
    serializeClassroomReceipt,
    type ClassroomReceipt
} from '@/lib/data/classroomReceipt';
import { db } from '@/db/db';

jest.mock('@/db/db', () => ({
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
