import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SRSDashboard } from './SRSDashboard';
import type { FSRSCard, GlobalPlayerProfile, LearningEvent } from '@/db/db';
import type { MemoryEchoLaunch } from '@/lib/data/retentionProbeResolver';
import { getActiveUnitPack, setActiveUnitPack } from '@/lib/data/learningRunAdapter';

/**
 * Review Dashboard · Pedagogy V3 / Q03 (unified Memory Echo & Spaced Review Hub).
 *
 * Every fixture below is synthetic and public-safe. The suite pins the two calm sections (Memory
 * Echo with 24h / 7d stage chips, skills, Gremlin badges and one-tap launch; FSRS spaced review
 * with readiness stats and a one-tap start), the honest empty states, the accessibility contract
 * (aria-labelledby, Escape, >= 44px Close, focus in / focus back, Tab cycling, focusable scroll
 * region, reduced motion), graceful degradation when a local read fails, and zero network use.
 */

let mockLanguage: 'en' | 'zh' = 'en';

jest.mock('@/store/settingsStore', () => ({
    useSettingsStore: () => ({ language: mockLanguage })
}));

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn()
}));

jest.mock('@/db/db', () => ({
    getSRSStats: jest.fn(),
    getDueCardsWithPriority: jest.fn(),
    getPlayerProfile: jest.fn(),
    db: {
        learningEvents: { toArray: jest.fn() }
    }
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };
const dbMocks = jest.requireMock('@/db/db') as {
    getSRSStats: jest.Mock;
    getDueCardsWithPriority: jest.Mock;
    getPlayerProfile: jest.Mock;
    db: { learningEvents: { toArray: jest.Mock } };
};

const DAY_MS = 24 * 60 * 60 * 1000;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// --- Fixtures -------------------------------------------------------------------

function dueCard(index: number, overrides: Partial<FSRSCard> = {}): FSRSCard {
    return {
        id: index + 1,
        questionHash: `synthetic-hash-${index}`,
        question: `Synthetic due question ${index}: Yesterday, Ava ___ (visit) the garden.`,
        options: ['visited', 'visits', 'visit', 'visiting'],
        correct_index: 0,
        type: 'grammar',
        explanation: 'Two days ago signals the past, so visited is correct.',
        hint: 'Find the past-time word first.',
        skillTag: 'past_tense:regular_ed',
        learningObjectiveId: 'past_tense_basic',
        due: Date.now() - 1000,
        stability: 1,
        difficulty: 0.3,
        elapsed_days: 2,
        scheduled_days: 1,
        reps: 1,
        lapses: 0,
        state: 2,
        last_review: Date.now() - 2 * DAY_MS,
        ...overrides
    };
}

const DUE_CARDS: FSRSCard[] = [
    dueCard(0),
    dueCard(1, { state: 1, learningObjectiveId: 'vocab_context_meaning', skillTag: 'vocab_context:dim' })
];

/** A reviewed, independent, correct practice answer from eight days ago: the only kind of event that schedules a probe. */
function independentAnswer(overrides: Partial<LearningEvent> = {}): LearningEvent {
    return {
        eventType: 'answer',
        source: 'battle',
        timestamp: Date.now() - 8 * DAY_MS,
        result: 'correct',
        learningObjectiveId: 'present_simple',
        itemFamilyId: 'family_present_routine_waters',
        equivalenceGroup: 'equiv_present_routine_waters_s',
        contextId: 'observatory_present_waters_context_1',
        assessmentRole: 'practice',
        reviewerStatus: 'system-reviewed',
        evidenceStrength: 'independent',
        supportLevel: 1,
        ...overrides
    };
}

const PROFILE: GlobalPlayerProfile = {
    totalXp: 120,
    globalLevel: 2,
    totalGold: 10,
    dailyStreak: 3,
    lastActiveDate: '2026-12-16',
    dailyXpGoal: 50,
    dailyXpEarned: 10,
    wordsLearned: 4,
    lessonsCompleted: 2,
    totalStudyMinutes: 30,
    perfectLessons: 1,
    vocabMastery: 10,
    grammarMastery: 20,
    readingMastery: 5,
    ownedRelics: [],
    createdAt: Date.now() - 9 * DAY_MS,
    updatedAt: Date.now()
};

const STATS = { total: 12, due: 2, new: 1, learning: 3, review: 8 };

function renderDashboard(overrides: Partial<Parameters<typeof SRSDashboard>[0]> = {}) {
    const onClose = jest.fn();
    const onStartReview = jest.fn();
    const onStartMemoryEcho = jest.fn();
    const utils = render(
        <SRSDashboard isOpen onClose={onClose} onStartReview={onStartReview} onStartMemoryEcho={onStartMemoryEcho} {...overrides} />
    );
    return { ...utils, onClose, onStartReview, onStartMemoryEcho };
}

describe('SRSDashboard (V3 Memory Echo & Spaced Review Hub)', () => {
    const fetchSpy = jest.fn();

    test('renders above every fixed control: the backdrop is portalled into <body>, outside the desk container', async () => {
        // The Learner Desk lives inside PlayableApp's `relative z-10` container, where a dialog's own
        // z-index is capped below the fixed settings gear (z-50 in the root stacking context). Found by
        // the V3 browser spec: on a phone the gear sat on top of the header's Close button (axe
        // WCAG 2.2 `target-size`). Like the Printable Worksheet, the dialog now portals into <body>.
        const desk = document.createElement('div');
        document.body.appendChild(desk);
        render(<SRSDashboard isOpen onClose={jest.fn()} onStartReview={jest.fn()} onStartMemoryEcho={jest.fn()} />, { container: desk });
        const backdrop = await screen.findByTestId('srs-dashboard-backdrop');
        expect(backdrop.parentElement).toBe(document.body);
        expect(desk.contains(backdrop)).toBe(false);
        expect(backdrop).toHaveClass('z-[80]');
        expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
        desk.remove();
    });
    const originalFetch = (globalThis as { fetch?: unknown }).fetch;

    beforeEach(() => {
        jest.clearAllMocks();
        mockLanguage = 'en';
        (useReducedMotion as jest.Mock).mockReturnValue(false);
        setActiveUnitPack(null);
        // Reset (not just clear) so no `mockResolvedValueOnce` left by an earlier test can leak.
        dbMocks.getSRSStats.mockReset().mockResolvedValue({ ...STATS });
        dbMocks.getPlayerProfile.mockReset().mockResolvedValue({ ...PROFILE });
        dbMocks.getDueCardsWithPriority.mockReset().mockResolvedValue([...DUE_CARDS]);
        dbMocks.db.learningEvents.toArray.mockReset().mockResolvedValue([]);
        // jsdom ships no `fetch`: install a spy so any network call fails the test loudly.
        fetchSpy.mockReset();
        (globalThis as { fetch?: unknown }).fetch = fetchSpy;
    });

    afterEach(() => {
        (globalThis as { fetch?: unknown }).fetch = originalFetch;
        setActiveUnitPack(null);
    });

    test('is a labelled modal dialog with two clearly separated sections', async () => {
        const { onClose } = renderDashboard();

        const dialog = await screen.findByRole('dialog');
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog).toHaveAccessibleName('Review Dashboard');
        expect(dialog).toHaveTextContent('FSRS Spaced Repetition');
        expect(onClose).not.toHaveBeenCalled();

        await screen.findByTestId('srs-spaced-review');
        const echo = screen.getByRole('region', { name: 'Memory Echo' });
        const review = screen.getByRole('region', { name: 'Spaced Review Cards' });
        expect(echo).toHaveAttribute('data-testid', 'srs-memory-echo');
        expect(review).toHaveAttribute('data-testid', 'srs-spaced-review');
        // Memory Echo comes first: it is the short, high-value sitting.
        const body = screen.getByTestId('srs-dashboard-body');
        const sections = body.querySelectorAll('section');
        expect(sections[0]).toBe(echo);
        expect(sections[1]).toBe(review);
        expect(dbMocks.getDueCardsWithPriority).toHaveBeenCalledWith(5);
        expect(dbMocks.db.learningEvents.toArray).toHaveBeenCalledTimes(1);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    test('renders the Memory Echo section when 24h and 7d probes are due and launches it in one tap with zero AI calls', async () => {
        dbMocks.db.learningEvents.toArray.mockResolvedValueOnce([independentAnswer()]);
        const { onClose, onStartReview, onStartMemoryEcho } = renderDashboard();

        const launch = await screen.findByTestId('srs-launch-memory-echo');
        const section = screen.getByTestId('srs-memory-echo');
        expect(section).toHaveAttribute('data-due', 'true');
        expect(screen.getByTestId('srs-echo-stage-day-1')).toHaveTextContent('24h');
        expect(screen.getByTestId('srs-echo-stage-day-7')).toHaveTextContent('7d');
        expect(screen.getByTestId('srs-echo-count')).toHaveTextContent('2 ready');
        expect(screen.getByTestId('srs-echo-skills')).toHaveTextContent('Present Simple');
        expect(screen.getByTestId('srs-echo-gremlin-echo-skip')).toHaveTextContent('Echo-Skip Gremlin');
        expect(screen.getByTestId('srs-echo-gremlin-echo-skip')).toHaveTextContent('-s');
        expect(section).toHaveTextContent(/Gold Seal/);
        expect(section).toHaveTextContent(/no penalty/i);
        expect(section).not.toHaveTextContent(/streak|fail|lose/i);
        expect(screen.queryByTestId('srs-memory-echo-empty')).not.toBeInTheDocument();
        expect(screen.queryByTestId('srs-echo-waiting')).not.toBeInTheDocument();
        expect(launch).toBeEnabled();
        expect(launch).toHaveClass('min-h-[44px]');
        expect(launch).toHaveTextContent('Start Memory Echo (2)');

        fireEvent.click(launch);

        expect(onStartMemoryEcho).toHaveBeenCalledTimes(1);
        const handed = onStartMemoryEcho.mock.calls[0][0] as MemoryEchoLaunch;
        expect(handed.source).toBe('srs');
        expect(handed.objectiveIds).toEqual(['present_simple']);
        expect(handed.stages).toEqual(['day-1', 'day-7']);
        expect(handed.monsters).toHaveLength(2);
        handed.monsters.forEach((monster) => {
            expect(monster).toEqual(expect.objectContaining({
                assessmentRole: 'delayed-probe',
                supportLevel: 0,
                attemptKind: 'review',
                reviewerStatus: 'system-reviewed',
                learningObjectiveId: 'present_simple'
            }));
            expect(['day-1', 'day-7']).toContain(monster.probeStage);
            // The sentence the skill was learned in is never the probe.
            expect(monster.contextId).not.toBe('observatory_present_waters_context_1');
        });
        expect(handed.context).toContain('Memory Echo: 2 retention checks ready');
        expect(handed.context).not.toMatch(/studentName|guardianEmail|schoolName/);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onStartReview).not.toHaveBeenCalled();
        expect(fetchSpy).not.toHaveBeenCalled();
        // Reading the hub never re-points the active pack.
        expect(getActiveUnitPack()).toBeNull();
    });

    test('renders due FSRS cards with Gremlin badges and calm readiness stats, and starts the review in one tap', async () => {
        const { onClose, onStartReview, onStartMemoryEcho } = renderDashboard();

        const start = await screen.findByTestId('srs-start-review');
        const section = screen.getByTestId('srs-spaced-review');

        // Readiness numbers, not XP-grind bars: no level bar, no confetti, no "missed it" framing.
        expect(screen.getByTestId('srs-stat-due')).toHaveTextContent('2');
        expect(screen.getByTestId('srs-stat-learning')).toHaveTextContent('3');
        expect(screen.getByTestId('srs-stat-review')).toHaveTextContent('8');
        expect(screen.getByTestId('srs-stat-total')).toHaveTextContent('12');
        expect(screen.getByTestId('srs-due-count')).toHaveTextContent('2 due');
        expect(screen.getByTestId('srs-rhythm')).toHaveTextContent('3 active days');
        expect(screen.getByTestId('srs-rhythm')).toHaveTextContent('Today: 10 / 50 XP');
        expect(screen.getByTestId('srs-rhythm')).toHaveTextContent(/optional/i);
        expect(section).not.toHaveTextContent('Level Progress');
        expect(section).not.toHaveTextContent('Lv.');
        expect(section).not.toHaveTextContent('🎉');

        const first = screen.getByTestId('srs-due-card-0');
        expect(within(first).getByTestId('srs-due-gremlin-0')).toHaveTextContent('Clock-Thief Gremlin');
        expect(first).toHaveTextContent('Review');
        expect(first).toHaveTextContent('Basic Past Tense');
        expect(first).toHaveTextContent('Synthetic due question 0');
        const second = screen.getByTestId('srs-due-card-1');
        expect(within(second).getByTestId('srs-due-gremlin-1')).toHaveTextContent('Word-Swap Gremlin');
        expect(second).toHaveTextContent('Learning');
        expect(second).toHaveTextContent('Vocabulary in Context');

        expect(start).toBeEnabled();
        expect(start).toHaveClass('min-h-[44px]');
        expect(start).toHaveTextContent('Start Spaced Review (2)');
        expect(screen.queryByTestId('srs-review-empty')).not.toBeInTheDocument();

        fireEvent.click(start);

        expect(onStartReview).toHaveBeenCalledWith(DUE_CARDS);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onStartMemoryEcho).not.toHaveBeenCalled();
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    test('renders calm empty states when neither echoes nor FSRS cards are due', async () => {
        dbMocks.getSRSStats.mockReset().mockResolvedValue({ total: 0, due: 0, new: 0, learning: 0, review: 0 });
        dbMocks.getDueCardsWithPriority.mockReset().mockResolvedValue([]);
        const { onClose, onStartReview, onStartMemoryEcho } = renderDashboard();

        const echoSection = await screen.findByTestId('srs-memory-echo');
        expect(echoSection).toHaveAttribute('data-due', 'false');
        expect(screen.getByTestId('srs-memory-echo-empty')).toHaveTextContent(
            'Nothing is due. 24-hour and 7-day Memory Echoes appear here automatically after independent practice.'
        );
        expect(echoSection).not.toHaveTextContent(/streak|overdue|missed|fail/i);
        expect(screen.getByTestId('srs-review-empty')).toHaveTextContent('No cards are due right now');
        expect(screen.queryByTestId('srs-launch-memory-echo')).not.toBeInTheDocument();
        expect(screen.queryByTestId('srs-start-review')).not.toBeInTheDocument();
        expect(screen.queryByTestId('srs-due-card-0')).not.toBeInTheDocument();
        expect(screen.queryByTestId('srs-echo-count')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Start/ })).not.toBeInTheDocument();
        // Readiness numbers still read calmly at zero.
        expect(screen.getByTestId('srs-stat-due')).toHaveTextContent('0');
        expect(onStartReview).not.toHaveBeenCalled();
        expect(onStartMemoryEcho).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    test('says so, calmly, when more probes are due than reviewed pages can carry', async () => {
        // Two present-simple families learned eight days ago: each family has its own day-7 page, but both
        // day-1 echoes can only be carried by the same single reviewed probe, so one of the four waits.
        dbMocks.db.learningEvents.toArray.mockResolvedValueOnce([
            independentAnswer(),
            independentAnswer({
                itemFamilyId: 'family_present_routine_opens',
                equivalenceGroup: 'equiv_present_routine_opens_s',
                contextId: 'observatory_present_opens_context_1'
            })
        ]);
        renderDashboard();

        await screen.findByTestId('srs-launch-memory-echo');
        expect(screen.getByTestId('srs-echo-count')).toHaveTextContent('3 ready');
        expect(screen.getByTestId('srs-echo-waiting')).toHaveTextContent(
            '1 more check is due, waiting for reviewed story pages that can carry them.'
        );
    });

    test('Escape closes; Close is a 44x44 high-contrast control; focus moves in on open and back to the trigger on close', async () => {
        const onClose = jest.fn();
        const closed = (
            <>
                <button type="button">Open review dashboard</button>
                <SRSDashboard isOpen={false} onClose={onClose} onStartReview={jest.fn()} />
            </>
        );
        const opened = (
            <>
                <button type="button">Open review dashboard</button>
                <SRSDashboard isOpen onClose={onClose} onStartReview={jest.fn()} />
            </>
        );
        const view = render(closed);
        const trigger = screen.getByRole('button', { name: 'Open review dashboard' });
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

        trigger.focus();
        expect(trigger).toHaveFocus();
        view.rerender(opened);

        const close = await screen.findByTestId('srs-close');
        expect(close).toHaveAccessibleName('Close review dashboard');
        // jsdom has no layout engine: the 44px target is a class contract here and a measured box in Playwright.
        expect(close).toHaveClass('min-h-[44px]');
        expect(close).toHaveClass('min-w-[44px]');
        expect(close).toHaveClass('focus-visible:ring-2');
        expect(close).toHaveClass('text-foreground');
        expect(close.className).not.toMatch(/text-white\/\d+/);
        expect(close).toHaveFocus();
        expect(screen.getByRole('dialog')).toHaveAccessibleName('Review Dashboard');

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);

        view.rerender(closed);
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(trigger).toHaveFocus();
    });

    test('the Close button and the backdrop both close the hub; the dialog panel itself does not', async () => {
        const { onClose } = renderDashboard();
        await screen.findByTestId('srs-spaced-review');

        fireEvent.click(screen.getByRole('dialog'));
        expect(onClose).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId('srs-dashboard-backdrop'));
        expect(onClose).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByTestId('srs-close'));
        expect(onClose).toHaveBeenCalledTimes(2);
    });

    test('keeps Tab inside the dialog: it wraps from the last control to Close and back', async () => {
        renderDashboard();
        await screen.findByTestId('srs-start-review');

        const dialog = screen.getByRole('dialog');
        const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
        expect(focusable.length).toBeGreaterThanOrEqual(3);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        expect(first).toBe(screen.getByTestId('srs-close'));

        last.focus();
        expect(last).toHaveFocus();
        fireEvent.keyDown(last, { key: 'Tab' });
        expect(first).toHaveFocus();

        fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
        expect(last).toHaveFocus();
    });

    test('the scrollable body is a labelled, focusable region (axe scrollable-region-focusable)', async () => {
        renderDashboard();
        await screen.findByTestId('srs-spaced-review');

        const body = screen.getByRole('region', { name: 'Review dashboard content' });
        expect(body).toHaveAttribute('tabindex', '0');
        expect(body).toHaveClass('overflow-y-auto');
        expect(body).toHaveClass('focus-visible:ring-2');
        expect(body).toHaveAttribute('data-testid', 'srs-dashboard-body');
        // Zero horizontal overflow at 375px: every child of a flex or grid container can shrink (`min-w-0`),
        // is bounded (`max-w-full` / `w-full`), or is deliberately fixed and short (`shrink-0`); nothing
        // relies on `whitespace-nowrap`, and a truncating line sits inside a shrinkable parent.
        const classOf = (element: Element) => element.getAttribute('class') ?? '';
        const shrinkable = (className: string) => /\b(min-w-0|max-w-full|w-full|shrink-0)\b/.test(className);
        body.querySelectorAll('*').forEach((element) => {
            const className = classOf(element);
            expect(/\bwhitespace-nowrap\b/.test(className)).toBe(false);
            if (/\btruncate\b/.test(className)) {
                expect(shrinkable(classOf(element.parentElement ?? element))).toBe(true);
                return;
            }
            const parentClass = classOf(element.parentElement ?? element);
            if (/(^|\s)(flex|inline-flex|grid|inline-grid)(\s|$)/.test(parentClass)) {
                expect(shrinkable(className)).toBe(true);
            }
        });
    });

    test('announces loading and honours reduced motion', async () => {
        dbMocks.getSRSStats.mockReset().mockImplementation(() => new Promise(() => undefined));

        (useReducedMotion as jest.Mock).mockReturnValue(true);
        const still = renderDashboard();
        const status = await screen.findByRole('status');
        expect(status).toHaveTextContent('Reading local cards…');
        expect(status.querySelector('svg')).not.toHaveClass('animate-spin');
        expect(screen.getByRole('dialog')).toHaveAttribute('data-reduced-motion', 'true');
        still.unmount();

        (useReducedMotion as jest.Mock).mockReturnValue(false);
        renderDashboard();
        const moving = await screen.findByRole('status');
        expect(moving.querySelector('svg')).toHaveClass('animate-spin');
        expect(screen.getByRole('dialog')).toHaveAttribute('data-reduced-motion', 'false');
    });

    test('a failing local read degrades to an honest empty state instead of crashing', async () => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        dbMocks.getDueCardsWithPriority.mockReset().mockRejectedValue(new Error('IndexedDB closed'));
        dbMocks.db.learningEvents.toArray.mockReset().mockRejectedValue(new Error('IndexedDB closed'));
        const { onStartReview } = renderDashboard();

        expect(await screen.findByTestId('srs-review-empty')).toBeInTheDocument();
        expect(screen.getByTestId('srs-memory-echo-empty')).toBeInTheDocument();
        // The sources that did load still show.
        expect(screen.getByTestId('srs-stat-due')).toHaveTextContent('2');
        expect(screen.getByTestId('srs-rhythm')).toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Start/ })).not.toBeInTheDocument();
        expect(onStartReview).not.toHaveBeenCalled();
        expect(consoleError).toHaveBeenCalledTimes(2);
        consoleError.mockRestore();
    });

    test('works without a Memory Echo launcher: due echoes are described honestly and spaced review still starts', async () => {
        dbMocks.db.learningEvents.toArray.mockResolvedValueOnce([independentAnswer()]);
        const { onStartReview, onClose } = renderDashboard({ onStartMemoryEcho: undefined });

        expect(await screen.findByTestId('srs-echo-stage-day-1')).toBeInTheDocument();
        expect(screen.getByTestId('srs-memory-echo')).toHaveTextContent('Start this Memory Echo from the Learner Desk.');
        expect(screen.queryByTestId('srs-launch-memory-echo')).not.toBeInTheDocument();

        fireEvent.click(screen.getByTestId('srs-start-review'));
        expect(onStartReview).toHaveBeenCalledWith(DUE_CARDS);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    test('renders nothing while closed', () => {
        renderDashboard({ isOpen: false });
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(dbMocks.getSRSStats).not.toHaveBeenCalled();
    });

    test('renders cleanly in Chinese', async () => {
        mockLanguage = 'zh';
        dbMocks.db.learningEvents.toArray.mockResolvedValueOnce([independentAnswer()]);
        renderDashboard();

        await screen.findByTestId('srs-launch-memory-echo');
        const dialog = screen.getByRole('dialog');
        expect(dialog).toHaveAccessibleName('复习看板');
        expect(dialog).toHaveTextContent('FSRS 智能间隔重复');
        expect(screen.getByTestId('srs-close')).toHaveAccessibleName('关闭复习看板');
        expect(screen.getByRole('region', { name: '复习看板内容' })).toBeInTheDocument();
        expect(screen.getByTestId('srs-memory-echo')).toHaveTextContent('记忆回声');
        expect(screen.getByTestId('srs-echo-stage-day-1')).toHaveTextContent('24小时');
        expect(screen.getByTestId('srs-echo-stage-day-7')).toHaveTextContent('7天');
        expect(screen.getByTestId('srs-echo-count')).toHaveTextContent('2 项就绪');
        expect(screen.getByTestId('srs-echo-skills')).toHaveTextContent('一般现在时');
        expect(screen.getByTestId('srs-echo-gremlin-echo-skip')).toHaveTextContent('漏音小淘气');
        expect(screen.getByTestId('srs-memory-echo')).toHaveTextContent('黄金印章');
        expect(screen.getByTestId('srs-launch-memory-echo')).toHaveTextContent('开始记忆回声（2 题）');
        expect(screen.getByTestId('srs-spaced-review')).toHaveTextContent('间隔复习卡片');
        expect(screen.getByTestId('srs-stat-due')).toHaveTextContent('现在到期');
        expect(screen.getByTestId('srs-due-gremlin-0')).toHaveTextContent('时光偷词怪');
        expect(screen.getByTestId('srs-start-review')).toHaveTextContent('开始间隔复习（2 张）');
        // Bilingual content is tagged for assistive technology, and no English leaks as the primary ink.
        expect(within(dialog).getByRole('heading', { level: 2 })).toHaveAttribute('lang', 'zh-CN');
        expect(dialog).not.toHaveTextContent('Start Spaced Review');
        expect(dialog).not.toHaveTextContent('Memory Echo');
    });
});
