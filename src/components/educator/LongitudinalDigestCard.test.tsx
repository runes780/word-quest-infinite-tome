import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { openNodePrintView } from '@/lib/exportReport';
import { translations } from '@/lib/translations';
import type { LearningEvent } from '@/db/db';
import { LongitudinalDigestCard, shareInFlight } from './LongitudinalDigestCard';

jest.mock('@/lib/exportReport', () => ({
    openNodePrintView: jest.fn()
}));

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn()
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };

const NOW = Date.UTC(2026, 2, 29, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => NOW - days * DAY;

function answer(overrides: Partial<LearningEvent> & { timestamp: number }): LearningEvent {
    return {
        eventType: 'answer',
        result: 'correct',
        evidenceStrength: 'independent',
        supportLevel: 1,
        learningObjectiveId: 'past_tense_basic',
        source: 'battle',
        ...overrides
    } as LearningEvent;
}

/**
 * Four weeks of synthetic practice (no person, no question text):
 *   week 1: 1 independent + 2 hinted slips (Clock-Thief) + 1 completed repair
 *   week 2: 2 attempts (below the 3-attempt floor, so the share is hidden)
 *   week 3: 2 independent + 1 hinted slip + a 24-hour Memory Echo answered correctly
 *   week 4: 3 independent + 1 hinted slip (Echo-Skip) + a fresh-context New Story answered correctly
 */
const EVENTS: LearningEvent[] = [
    answer({ timestamp: daysAgo(24) }),
    answer({ timestamp: daysAgo(24) + 1, result: 'wrong', evidenceStrength: 'supported', supportLevel: 3, hintUsed: true, causeTag: 'past tense' }),
    answer({ timestamp: daysAgo(24) + 2, result: 'wrong', evidenceStrength: 'supported', supportLevel: 3, hintUsed: true, causeTag: 'past tense' }),
    answer({ timestamp: daysAgo(24) + 3, evidenceStrength: 'supported', supportLevel: 3, assessmentRole: 'immediate-repair' }),
    answer({ timestamp: daysAgo(17) }),
    answer({ timestamp: daysAgo(17) + 1, learningObjectiveId: 'present_simple' }),
    answer({ timestamp: daysAgo(10) }),
    answer({ timestamp: daysAgo(10) + 1, learningObjectiveId: 'reading_detail' }),
    answer({ timestamp: daysAgo(10) + 2, result: 'wrong', evidenceStrength: 'supported', supportLevel: 3, hintUsed: true, causeTag: 'past tense' }),
    answer({ timestamp: daysAgo(10) + 3, evidenceStrength: 'delayed-independent', assessmentRole: 'delayed-probe', probeStage: 'day-1', learningObjectiveId: 'reading_detail' }),
    answer({ timestamp: daysAgo(2), learningObjectiveId: 'present_simple' }),
    answer({ timestamp: daysAgo(2) + 1, learningObjectiveId: 'present_simple' }),
    answer({ timestamp: daysAgo(2) + 2, learningObjectiveId: 'present_simple' }),
    answer({ timestamp: daysAgo(2) + 3, result: 'wrong', evidenceStrength: 'supported', supportLevel: 3, hintUsed: true, causeTag: 'plural form', learningObjectiveId: 'present_simple' }),
    answer({ timestamp: daysAgo(2) + 4, evidenceStrength: 'transfer-independent', assessmentRole: 'transfer', transferDistance: 'near', learningObjectiveId: 'reading_detail' })
];

const renderCard = (props: Partial<ComponentProps<typeof LongitudinalDigestCard>> = {}) => {
    const onNoteExported = jest.fn();
    const utils = render(<LongitudinalDigestCard t={translations.en} events={EVENTS} now={NOW} seatLabel="Owl Seat" onNoteExported={onNoteExported} {...props} />);
    return { ...utils, onNoteExported };
};

const openNote = () => fireEvent.click(screen.getByTestId('open-family-learning-note'));
const dialog = () => screen.getByRole('dialog');
const paper = () => screen.getByTestId('family-learning-note-paper');

describe('shareInFlight', () => {
    test('lets concurrent callers share one read, then reads again once it has settled', async () => {
        const load = jest.fn(async () => ['row']);
        const shared = shareInFlight(load);
        const first = shared();
        const second = shared();
        expect(load).toHaveBeenCalledTimes(1);
        await expect(first).resolves.toEqual(['row']);
        await expect(second).resolves.toEqual(['row']);
        await shared();
        expect(load).toHaveBeenCalledTimes(2);
    });

    test('forgets a failed read so the next caller retries instead of inheriting the rejection', async () => {
        let attempts = 0;
        const load = jest.fn(async () => {
            attempts += 1;
            if (attempts === 1) throw new Error('db down');
            return ['row'];
        });
        const shared = shareInFlight(load);
        await expect(shared()).rejects.toThrow('db down');
        await expect(shared()).resolves.toEqual(['row']);
    });
});

describe('LongitudinalDigestCard', () => {
    beforeEach(() => {
        (useReducedMotion as jest.Mock).mockReturnValue(false);
        jest.mocked(openNodePrintView).mockClear();
    });

    test('renders the calm trend pill and its plain-language detail', () => {
        renderCard();
        expect(screen.getByRole('heading', { name: '4-Week Learning Rhythm' })).toBeInTheDocument();
        expect(screen.getByTestId('longitudinal-digest')).toHaveAttribute('data-trend', 'rising');
        expect(screen.getByTestId('longitudinal-trend')).toHaveTextContent('Independence Rising');
        expect(screen.getByTestId('longitudinal-trend').className).toContain('text-emerald-900');
        expect(screen.getByTestId('longitudinal-trend-detail')).toHaveTextContent('More answers were given without clues or tools than at the start of the window.');
    });

    test('renders a semantic four-week table with — below the sample floor, inside a labelled focusable scroll region', () => {
        renderCard();
        const region = screen.getByRole('region', { name: 'Four-week rhythm table (scrolls)' });
        expect(region).toHaveAttribute('tabindex', '0');
        const table = within(region).getByRole('table', { name: 'Four-week learning rhythm: attempts, independent share, Memory Echoes and repairs per week' });
        expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
            'Week', 'Attempts', 'Independent share', '24h echo', '7d echo', 'Repairs'
        ]);
        expect(within(table).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
            'Week 12026-03-01 → 2026-03-08 · oldest',
            'Week 22026-03-08 → 2026-03-15',
            'Week 32026-03-15 → 2026-03-22',
            'Week 42026-03-22 → 2026-03-29 · most recent'
        ]);
        const rows = within(table).getAllByRole('row').slice(1);
        expect(rows.map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent))).toEqual([
            ['4', '25%', '0/0', '0/0', '1'],
            ['2', '—hidden (fewer than 3 attempts)', '0/0', '0/0', '0'],
            ['4', '75%', '1/1', '0/0', '0'],
            ['5', '80%', '0/0', '0/0', '0']
        ]);
        // Week 2 is below the floor: an explicit em dash for sighted readers, the reason for screen readers, never a percentage.
        expect(screen.getByTestId('longitudinal-share-2')).toHaveAttribute('data-hidden', 'true');
        expect(screen.getByTestId('longitudinal-share-2')).toHaveTextContent('—');
        expect(screen.getByTestId('longitudinal-share-2')).not.toHaveTextContent('%');
        expect(screen.getByTestId('longitudinal-share-4')).toHaveTextContent('80%');
        within(table).getAllByRole('cell').forEach((cell) => expect(cell.className).toContain('tabular-nums'));
    });

    test('shows the Gremlin timeline as AA-safe chips with status text, never colour alone', () => {
        renderCard();
        const timeline = screen.getByTestId('gremlin-timeline');
        expect(within(timeline).getByRole('heading', { name: 'Gremlin Timeline' })).toBeInTheDocument();
        expect(within(timeline).getByText(/Fewer slips can also simply mean fewer attempts/)).toBeInTheDocument();
        const clockThief = screen.getByTestId('gremlin-chip-clock-thief');
        expect(clockThief).toHaveAttribute('data-status', 'quieting');
        expect(clockThief).toHaveTextContent('Clock-Thief Gremlin');
        expect(clockThief).toHaveTextContent('Quieting down');
        expect(clockThief).toHaveTextContent('2 → 1 slips');
        expect(clockThief.className).toContain('text-emerald-900');
        const echoSkip = screen.getByTestId('gremlin-chip-echo-skip');
        expect(echoSkip).toHaveAttribute('data-status', 'emerging');
        expect(echoSkip).toHaveTextContent('Echo-Skip Gremlin');
        expect(echoSkip).toHaveTextContent('New');
        expect(echoSkip.className).toContain('text-blue-900');
        expect(screen.queryByTestId('gremlin-timeline-empty')).not.toBeInTheDocument();
    });

    test('offers a >= 44px print button marked private and keeps raw field names and XP off the card', () => {
        renderCard();
        const button = screen.getByTestId('open-family-learning-note');
        expect(button).toHaveTextContent('Preview & Print Family Learning Note');
        expect(button.className).toContain('min-h-[44px]');
        expect(button).toHaveAttribute('data-export-private', 'true');
        expect(screen.getByTestId('longitudinal-evidence-note')).toHaveTextContent('not a final judgement of the learner');
        const text = screen.getByTestId('longitudinal-digest').textContent ?? '';
        for (const token of ['evidenceStrength', 'probeStage', 'learningObjectiveId', 'qualifyingAttempts']) {
            expect(text).not.toContain(token);
        }
        expect(text).not.toMatch(/\d+\s*XP|streak\s*[:：]?\s*\d|mastered|grade|percentile/i);
        expect(screen.queryByTestId('family-note-modal')).not.toBeInTheDocument();
    });

    test('shows the honest empty state with no table and no fabricated percentages', () => {
        renderCard({ events: [] });
        expect(screen.getByTestId('longitudinal-digest')).toHaveAttribute('data-trend', 'insufficient');
        expect(screen.getByTestId('longitudinal-trend')).toHaveTextContent('Building Baseline');
        expect(screen.getByTestId('longitudinal-empty')).toHaveTextContent('No practice in the last 4 weeks yet');
        expect(screen.getByTestId('longitudinal-empty')).toHaveTextContent('No bars or percentages are shown until there is real evidence');
        expect(screen.queryByRole('table')).not.toBeInTheDocument();
        expect(screen.queryByTestId('gremlin-timeline')).not.toBeInTheDocument();
        const text = screen.getByTestId('longitudinal-digest').textContent ?? '';
        expect(text).not.toContain('%');
        expect(screen.getByTestId('open-family-learning-note')).toBeInTheDocument();
    });

    test('reads local evidence lazily through the provided loader and uses AA loading contrast', async () => {
        const loadEvents = jest.fn(async () => EVENTS);
        render(<LongitudinalDigestCard t={translations.en} loadEvents={loadEvents} now={NOW} />);
        const status = screen.getByRole('status');
        expect(status).toHaveTextContent('Reading local evidence');
        expect(status).toHaveClass('text-slate-600');
        expect(status).not.toHaveClass('text-slate-500');
        await waitFor(() => expect(screen.getByTestId('longitudinal-table')).toBeInTheDocument());
        expect(loadEvents).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    test('falls back to the empty state when the loader rejects', async () => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        render(<LongitudinalDigestCard t={translations.en} loadEvents={jest.fn(async () => { throw new Error('db down'); })} now={NOW} />);
        await waitFor(() => expect(screen.getByTestId('longitudinal-empty')).toBeInTheDocument());
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
        consoleError.mockRestore();
    });

    test('opens the Family Learning Note as a labelled modal, moves focus in, and prints only the paper', () => {
        const { onNoteExported } = renderCard();
        const trigger = screen.getByTestId('open-family-learning-note');
        fireEvent.click(trigger);

        expect(screen.getByRole('dialog', { name: 'Family Learning Note' })).toBe(dialog());
        expect(dialog()).toHaveAttribute('aria-modal', 'true');
        expect(dialog()).toHaveAttribute('data-reduce-motion', 'false');
        expect(screen.getByTestId('family-note-close')).toHaveFocus();
        expect(screen.getByTestId('family-note-close').className).toContain('min-h-[44px]');
        const region = screen.getByTestId('family-note-scroll-region');
        expect(region).toHaveAttribute('role', 'region');
        expect(region).toHaveAttribute('tabindex', '0');
        expect(region).toHaveAccessibleName('Family Learning Note preview (scrolls)');
        within(dialog()).getAllByRole('button').forEach((button) => expect(button.className).toContain('min-h-[44px]'));

        // The paper itself: no input of any kind, the honest disclaimer, the anonymous seat, and the evidence boundary.
        expect(paper().querySelectorAll('input, textarea, select, [data-export-private="true"]')).toHaveLength(0);
        expect(within(paper()).getByTestId('family-note-title')).toHaveTextContent('Family Learning Note');
        expect(within(paper()).getByTestId('family-note-meta')).toHaveTextContent('Seat: Owl Seat');
        expect(within(paper()).getByTestId('family-note-disclaimer')).toHaveTextContent('Support summary from local practice on this device — not a test score or formal assessment.');
        expect(within(paper()).getByTestId('family-note-suggestion')).toHaveAttribute('data-suggestion', 'try-bridge');
        expect(within(paper()).getByTestId('family-note-suggestion')).toHaveTextContent('Memory Echo on Reading for Details to see the skill travel');
        expect(within(paper()).getByTestId('family-note-retention')).toHaveTextContent('New Story (fresh context)');
        expect(paper().textContent).toContain('Never includes');

        // Printing hands the paper node alone to the print view, under an anonymous window title.
        fireEvent.click(screen.getByTestId('family-note-print'));
        expect(openNodePrintView).toHaveBeenCalledTimes(1);
        const [node, title] = jest.mocked(openNodePrintView).mock.calls[0] as unknown as [HTMLElement, string];
        expect(node).toHaveAttribute('data-testid', 'family-learning-note-paper');
        expect(node).not.toHaveAttribute('data-export-private');
        expect(title).toBe('Word Quest Family Learning Note · Owl Seat · 4 weeks to 2026-03-29');
        expect(onNoteExported).toHaveBeenCalledTimes(1);

        // Interactive controls outside the paper are marked private, so an export of the dialog could never carry them.
        expect(screen.getByTestId('family-note-print')).toHaveAttribute('data-export-private', 'true');
        expect(screen.getByTestId('family-note-close-footer')).toHaveAttribute('data-export-private', 'true');
        expect(screen.getByTestId('family-note-privacy')).toHaveTextContent('Privacy: the note carries week-level counts only');
    });

    test('drops a seat label that is not an anonymous catalog label before it reaches the paper', () => {
        renderCard({ seatLabel: 'Alice Smith' });
        openNote();
        expect(paper().textContent).not.toContain('Alice');
        expect(within(paper()).getByTestId('family-note-meta')).toHaveTextContent('Seat: Anonymous seat');
        fireEvent.click(screen.getByTestId('family-note-print'));
        expect((jest.mocked(openNodePrintView).mock.calls[0] as unknown as [HTMLElement, string])[1]).toBe('Word Quest Family Learning Note · Anonymous seat · 4 weeks to 2026-03-29');
    });

    test('closes on Escape, returns focus to the trigger, traps Tab inside the dialog, and closes from the backdrop', () => {
        renderCard();
        const trigger = screen.getByTestId('open-family-learning-note');
        fireEvent.click(trigger);
        expect(screen.getByTestId('family-note-close')).toHaveFocus();

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(screen.queryByTestId('family-note-modal')).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();

        fireEvent.click(trigger);
        const focusable = Array.from(dialog().querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex]:not([tabindex="-1"])'));
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        expect(first).toBe(screen.getByTestId('family-note-close'));
        expect(last).toBe(screen.getByTestId('family-note-close-footer'));
        last.focus();
        fireEvent.keyDown(window, { key: 'Tab' });
        expect(first).toHaveFocus();
        fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
        expect(last).toHaveFocus();

        fireEvent.click(screen.getByTestId('family-note-backdrop'));
        expect(screen.queryByTestId('family-note-modal')).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
    });

    test('closes from the footer Close button and still returns focus to the trigger', () => {
        renderCard();
        const trigger = screen.getByTestId('open-family-learning-note');
        fireEvent.click(trigger);
        const footerClose = screen.getByTestId('family-note-close-footer');
        expect(footerClose).toHaveTextContent('Close');
        expect(footerClose.className).toContain('min-h-[44px]');
        fireEvent.click(footerClose);
        expect(screen.queryByTestId('family-note-modal')).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
    });

    test('switches the entrance animation off under prefers-reduced-motion', () => {
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        renderCard();
        openNote();
        expect(dialog()).toHaveAttribute('data-reduce-motion', 'true');
    });

    test('renders the card and the note fully in Chinese', () => {
        render(
            <LongitudinalDigestCard
                t={translations.zh as unknown as (typeof translations)['en']}
                language="zh"
                events={EVENTS}
                now={NOW}
                seatLabel="猫头鹰席位"
            />
        );
        expect(screen.getByRole('heading', { name: '四周学习节奏' })).toBeInTheDocument();
        expect(screen.getByTestId('longitudinal-trend')).toHaveTextContent('独立性上升');
        expect(screen.getByTestId('longitudinal-trend-detail')).toHaveTextContent('更多作答不依赖线索或工具');
        const table = screen.getByRole('table');
        expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['周次', '作答', '独立比例', '24 小时回声', '7 天回声', '修复']);
        expect(within(table).getAllByRole('rowheader')[0]).toHaveTextContent('第 1 周');
        expect(within(table).getAllByRole('rowheader')[3]).toHaveTextContent('最近');
        expect(screen.getByTestId('longitudinal-share-2')).toHaveTextContent('已隐藏（作答少于 3 次）');
        expect(screen.getByTestId('gremlin-chip-clock-thief')).toHaveTextContent('时光偷词怪');
        expect(screen.getByTestId('gremlin-chip-clock-thief')).toHaveTextContent('正在安静');
        expect(screen.getByTestId('gremlin-chip-clock-thief')).toHaveTextContent('失误 2 → 1');
        expect(screen.getByTestId('open-family-learning-note')).toHaveTextContent('预览并打印家庭学习单');

        openNote();
        expect(screen.getByRole('dialog', { name: '家庭学习单' })).toBeInTheDocument();
        expect(paper()).toHaveAttribute('lang', 'zh-CN');
        expect(within(paper()).getByTestId('family-note-title')).toHaveTextContent('家庭学习单');
        expect(within(paper()).getByTestId('family-note-meta')).toHaveTextContent('席位：猫头鹰席位');
        expect(within(paper()).getByTestId('family-note-disclaimer')).toHaveTextContent('本机本地练习的辅助摘要——不是测验分数，也不是正式评估。');
        expect(within(paper()).getByTestId('family-note-suggestion')).toHaveAttribute('data-suggestion', 'try-bridge');
        expect(screen.getByRole('button', { name: '打印一页学习单' })).toBe(screen.getByTestId('family-note-print'));
        // Two Close controls (header ✕ and footer button) share one accessible name and one action; both are 44px.
        screen.getAllByRole('button', { name: '关闭' }).forEach((button) => expect(button.className).toContain('min-h-[44px]'));
        expect(screen.getAllByRole('button', { name: '关闭' })).toHaveLength(2);
        fireEvent.click(screen.getByTestId('family-note-print'));
        expect((jest.mocked(openNodePrintView).mock.calls[0] as unknown as [HTMLElement, string])[1]).toBe('Word Quest 家庭学习单 · 猫头鹰席位 · 2026-03-29');
    });

    test('prints an honest start-calm note when there is no evidence yet', () => {
        renderCard({ events: [] });
        openNote();
        expect(within(paper()).getByTestId('family-note-suggestion')).toHaveAttribute('data-suggestion', 'start-calm');
        expect(within(paper()).getByTestId('family-note-suggestion')).toHaveTextContent('Do one local 10-minute quest together this week');
        expect(within(paper()).getByTestId('family-note-gremlins-empty')).toHaveTextContent('No slips recorded in these four weeks');
        expect(within(paper()).getAllByTestId(/^family-note-week-/).map((row) => within(row).getAllByRole('cell')[1].textContent)).toEqual(['—', '—', '—', '—']);
        expect(paper().textContent).not.toMatch(/\d%/);
    });
});
