import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { FSRSCard } from '@/db/db';
import type { Monster } from '@/store/gameStore';
import { GOLDEN_UNIT_PACK } from '@/lib/data/goldenUnitPack';
import { getGremlin, gremlinName, gremlinStrategyTip } from '@/lib/data/gremlins';
import { findReviewedStarterItems } from '@/lib/data/gremlinCasebook';
import { MistakeNotebook } from './MistakeNotebook';

/**
 * Gremlin Casebook · Pedagogy V3 / Q05 (`MistakeNotebook`).
 *
 * Every fixture is synthetic and public-safe. The suite pins the Gremlin grouping with bilingual
 * strategy tips, the filter pills, the one-tap zero-AI Counter-Attack, the never-silent "Practice
 * This Item" routing (inject mid-battle, start a calm review from the desk, save for later inside
 * an expedition encounter), the inline delete confirmation, the accessibility contract
 * (`role="dialog"`, `aria-modal`, `aria-labelledby`, Escape order, focus return, Tab cycling,
 * focusable scroll region, >= 44px controls, WCAG AA badges, reduced motion), EN/ZH parity, the
 * empty state, graceful degradation, and zero network use.
 */

let mockLanguage: 'en' | 'zh' = 'en';
let mockGameState: {
    questions: Monster[];
    isGameOver: boolean;
    isVictory: boolean;
    activeLearningRun: { selectedNodeId: string | null } | null;
} = { questions: [], isGameOver: false, isVictory: false, activeLearningRun: null };
const mockStartGame = jest.fn();
const mockInjectQuestion = jest.fn();
const mockAddToRevengeQueue = jest.fn();
let mockActivePack = null;

jest.mock('@/store/settingsStore', () => ({
    useSettingsStore: () => ({ language: mockLanguage })
}));

jest.mock('@/store/gameStore', () => {
    const snapshot = () => ({
        ...mockGameState,
        startGame: mockStartGame,
        injectQuestion: mockInjectQuestion,
        addToRevengeQueue: mockAddToRevengeQueue
    });
    const hook = (selector?: (state: ReturnType<typeof snapshot>) => unknown) => (selector ? selector(snapshot()) : snapshot());
    hook.getState = () => snapshot();
    return { useGameStore: hook };
});

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn(),
    // jsdom has no animation timeline: render the exiting child synchronously so close is observable.
    AnimatePresence: ({ children }: { children?: unknown }) => (typeof children === 'object' || Array.isArray(children)) ? children : null
}));

jest.mock('@/db/db', () => ({
    getCardByQuestionText: jest.fn(),
    getMemoryStatus: jest.fn()
}));

jest.mock('@/lib/data/mistakes', () => ({
    getMistakes: jest.fn(),
    deleteMistake: jest.fn()
}));

jest.mock('@/lib/data/learningRunAdapter', () => ({
    getActiveUnitPack: () => mockActivePack
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };
const dbMocks = jest.requireMock('@/db/db') as {
    getCardByQuestionText: jest.Mock;
    getMemoryStatus: jest.Mock;
};
const mistakeMocks = jest.requireMock('@/lib/data/mistakes') as {
    getMistakes: jest.Mock;
    deleteMistake: jest.Mock;
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// --- Fixtures -------------------------------------------------------------------

const clockThiefItem = GOLDEN_UNIT_PACK.items.find((item) => item.id === 'past-visited-spot-fix')!;
const clockThief = getGremlin('clock-thief')!;
const echoSkip = getGremlin('echo-skip')!;

/** A reviewed Golden Pack stem with no options stored: replays through the reviewed item (trap cue included). */
const CLOCK_THIEF_RECORD = {
    id: 11,
    questionId: 501,
    questionText: clockThiefItem.question,
    wrongAnswer: 'visit',
    correctAnswer: 'visited',
    explanation: clockThiefItem.explanation,
    type: 'grammar' as const,
    skillTag: 'past_tense:regular_visited',
    timestamp: 3_000
};

/** A legacy record padded with junk options: the authentic pair survives, the junk never does. */
const ECHO_SKIP_RECORD = {
    id: 12,
    questionId: 502,
    questionText: 'Every evening, Nora ___ (water) the moon-blooms. Choose the correct verb form.',
    wrongAnswer: 'water',
    correctAnswer: 'waters',
    explanation: 'Nora is one person in a daily routine, so the verb needs an -s.',
    options: ['waters', 'water', 'Option 1', 'Option 2'],
    correctIndex: 0,
    type: 'grammar' as const,
    skillTag: 'present_simple:daily_watering',
    timestamp: 2_000
};

/** No Gremlin owns this one: it lands in the general group, last. */
const GENERAL_RECORD = {
    id: 13,
    questionId: 503,
    questionText: 'Synthetic stem that matches no reviewed item.',
    wrongAnswer: 'y',
    correctAnswer: 'x',
    explanation: 'Something went wrong.',
    timestamp: 2_500
};

const MEMORY_STATUS = {
    retrievability: 0.92,
    stability: 3.2,
    status: 'strong' as const,
    daysUntilDue: 2,
    statusEmoji: '💪',
    statusText: { en: 'Strong', zh: '记忆牢固' }
};

const trackedCard = { questionHash: 'synthetic-hash', question: CLOCK_THIEF_RECORD.questionText } as unknown as FSRSCard;

const battleQuestion: Monster = {
    id: 900,
    type: 'vocab',
    question: 'Synthetic in-progress battle question.',
    options: ['a', 'b', 'c', 'd'],
    correct_index: 0,
    explanation: 'Synthetic.',
    skillTag: 'vocab_core',
    difficulty: 'easy',
    questionMode: 'choice',
    correctAnswer: 'a'
};

// --- Helpers -------------------------------------------------------------------

function renderCasebook() {
    return render(<MistakeNotebook />);
}

async function openCasebook() {
    renderCasebook();
    fireEvent.click(screen.getByTestId('casebook-trigger'));
    const dialog = await screen.findByRole('dialog');
    await screen.findByTestId('casebook-group-clock-thief');
    return dialog;
}

const classOf = (element: Element) => element.getAttribute('class') ?? '';

describe('MistakeNotebook (V3 Gremlin Casebook)', () => {
    const fetchSpy = jest.fn();
    const originalFetch = (globalThis as { fetch?: unknown }).fetch;

    beforeEach(() => {
        jest.clearAllMocks();
        mockLanguage = 'en';
        mockGameState = { questions: [], isGameOver: false, isVictory: false, activeLearningRun: null };
        mockActivePack = null;
        (useReducedMotion as jest.Mock).mockReturnValue(false);
        mistakeMocks.getMistakes.mockReset().mockResolvedValue([CLOCK_THIEF_RECORD, GENERAL_RECORD, ECHO_SKIP_RECORD]);
        mistakeMocks.deleteMistake.mockReset().mockResolvedValue(undefined);
        dbMocks.getCardByQuestionText.mockReset().mockImplementation(async (questionText: string) => (
            questionText === CLOCK_THIEF_RECORD.questionText ? trackedCard : null
        ));
        dbMocks.getMemoryStatus.mockReset().mockReturnValue({ ...MEMORY_STATUS });
        fetchSpy.mockReset();
        (globalThis as { fetch?: unknown }).fetch = fetchSpy;
    });

    afterEach(() => {
        (globalThis as { fetch?: unknown }).fetch = originalFetch;
    });

    test('the floating trigger is a 44px, high-contrast, labelled control', () => {
        renderCasebook();
        const trigger = screen.getByRole('button', { name: 'Open Gremlin Casebook' });
        expect(trigger).toHaveAttribute('data-testid', 'casebook-trigger');
        expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        // jsdom has no layout engine: the 44px target is a class contract here and a measured box in Playwright.
        expect(trigger).toHaveClass('min-h-[44px]');
        expect(trigger).toHaveClass('min-w-[44px]');
        expect(trigger).toHaveClass('bg-card');
        expect(trigger).toHaveClass('text-foreground');
        expect(trigger).toHaveClass('border-2');
        expect(trigger).toHaveClass('shadow-lg');
        expect(trigger).toHaveClass('focus-visible:ring-2');
        // The pre-V3 low-contrast pairing (primary ink on a translucent secondary) is gone.
        expect(trigger.className).not.toMatch(/\btext-primary-foreground\b/);
        expect(trigger.className).not.toMatch(/\bbg-secondary\/70\b/);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    test('opens from the trigger as a labelled modal dialog, groups mistakes by Gremlin, and shows bilingual strategy tips', async () => {
        const dialog = await openCasebook();

        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog).toHaveAccessibleName('Gremlin Casebook');
        expect(dialog).toHaveAttribute('lang', 'en');
        expect(screen.getByTestId('casebook-total')).toHaveTextContent('3 cases');

        // Gremlin groups newest first; the general group is last.
        const groups = Array.from(screen.getByTestId('casebook-body').querySelectorAll('section')).map((section) => section.getAttribute('data-testid'));
        expect(groups).toEqual(['casebook-group-clock-thief', 'casebook-group-echo-skip', 'casebook-group-general']);

        const clockThiefGroup = screen.getByTestId('casebook-group-clock-thief');
        expect(clockThiefGroup).toHaveTextContent(gremlinName(clockThief, 'en'));
        expect(clockThiefGroup).toHaveTextContent('-ed');
        expect(within(clockThiefGroup).getByRole('heading', { level: 3 })).toHaveTextContent('Clock-Thief Gremlin');

        // Bilingual strategy tip: the UI language first, the other language right below it.
        const strategy = screen.getByTestId('casebook-strategy-clock-thief');
        expect(strategy).toHaveTextContent(gremlinStrategyTip(clockThief, 'en'));
        expect(strategy).toHaveTextContent(gremlinStrategyTip(clockThief, 'zh'));
        expect(strategy).toHaveTextContent('Strategy tip');
        expect(screen.getByTestId('casebook-strategy-echo-skip')).toHaveTextContent(gremlinStrategyTip(echoSkip, 'en'));
        expect(screen.getByTestId('casebook-strategy-general')).toHaveTextContent('do not match a Gremlin yet');
        expect(screen.queryByTestId('casebook-counter-attack-general')).not.toBeInTheDocument();

        // The reviewed item coaches the very option the learner picked, on both routes a record can take:
        // CLOCK_THIEF_RECORD stores no options (rebuilt from the reviewed item), while ECHO_SKIP_RECORD is the
        // production battle shape (its own options + key) and now receives the reviewed coaching alongside them.
        const echoSkipItem = findReviewedStarterItems(ECHO_SKIP_RECORD.questionText)[0].item;
        const cues = screen.getAllByTestId('casebook-trap-cue');
        expect(cues).toHaveLength(2);
        expect(within(screen.getByTestId('casebook-group-clock-thief')).getByTestId('casebook-trap-cue')).toHaveTextContent(clockThiefItem.distractorFeedback!.visit.tip);
        expect(within(screen.getByTestId('casebook-group-echo-skip')).getByTestId('casebook-trap-cue')).toHaveTextContent(echoSkipItem.distractorFeedback!.water.tip);
        // A general record's stem matches no reviewed item: the plain explanation, and no invented cue.
        expect(within(screen.getByTestId('casebook-group-general')).queryByTestId('casebook-trap-cue')).not.toBeInTheDocument();
        const explanations = screen.getAllByTestId('casebook-explanation');
        expect(explanations.map((node) => node.textContent)).toEqual(expect.arrayContaining([expect.stringContaining(GENERAL_RECORD.explanation)]));

        // Calm memory status where the card is tracked, an honest "not tracked" elsewhere.
        expect(screen.getAllByTestId('casebook-memory')).toHaveLength(1);
        expect(screen.getByTestId('casebook-memory')).toHaveTextContent('Strong');
        expect(screen.getByTestId('casebook-memory')).toHaveTextContent('92%');
        expect(screen.getAllByText('Not tracked')).toHaveLength(2);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    test('badges keep WCAG AA contrast in light and dark mode (never the pale red / green tints)', async () => {
        await openCasebook();
        const correct = screen.getAllByTestId('casebook-badge-correct')[0];
        const wrong = screen.getAllByTestId('casebook-badge-wrong')[0];
        expect(correct).toHaveTextContent('✓');
        expect(correct).toHaveTextContent('visited');
        expect(correct).toHaveClass('text-emerald-800');
        expect(correct).toHaveClass('dark:text-emerald-300');
        expect(wrong).toHaveTextContent('✗');
        // The first card belongs to the newest group (Clock-Thief), whose learner pick was `visit`.
        expect(wrong).toHaveTextContent('visit');
        expect(wrong).toHaveClass('text-amber-900');
        expect(wrong).toHaveClass('dark:text-amber-300');
        [correct, wrong].forEach((badge) => {
            expect(badge.className).not.toMatch(/text-red-500|text-green-600|text-green-400/);
        });
    });

    test('a Gremlin glyph is never painted in its raw accent: the hue tints the chip and the glyph stays in the foreground colour (WCAG AA text)', async () => {
        await openCasebook();
        const glyphs = () => Array.from(screen.getByTestId('casebook-dialog').querySelectorAll<HTMLElement>('[aria-hidden="true"]'))
            .filter((node) => node.textContent === clockThief.glyph || node.textContent === echoSkip.glyph);
        // One filter chip and one heading glyph per Gremlin on screen.
        expect(glyphs()).toHaveLength(4);
        for (const glyph of glyphs()) {
            const gremlin = glyph.textContent === clockThief.glyph ? clockThief : echoSkip;
            // The raw Okabe-Ito accent (#D55E00 on white = 3.86:1) is a graphics colour: never the text colour.
            expect(glyph.style.color).toBe('');
            expect(glyph.className).not.toMatch(/text-(?:orange|sky|amber|fuchsia|emerald|blue)-\d{3}/);
            expect(glyph).toHaveClass('text-foreground');
            // It rides on the chip instead, as a see-through tint, so the Gremlin keeps its colour identity.
            const [r, g, b] = [1, 3, 5].map((offset) => parseInt(gremlin.accent.hex.slice(offset, offset + 2), 16));
            expect(glyph.style.backgroundColor).toBe(`rgba(${r}, ${g}, ${b}, 0.16)`);
        }
    });

    test('every control inside the dialog is at least 44px tall', async () => {
        const dialog = await openCasebook();
        const buttons = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button'));
        expect(buttons.length).toBeGreaterThanOrEqual(8);
        buttons.forEach((button) => expect(`${button.textContent ?? ''} :: ${button.className}`).toMatch(/\bmin-h-\[44px\]/));
    });

    test('filter pills filter groups accurately', async () => {
        await openCasebook();
        expect(screen.getByTestId('casebook-filter-all')).toHaveTextContent('All');
        expect(screen.getByTestId('casebook-filter-all')).toHaveTextContent('3');
        expect(screen.getByTestId('casebook-filter-clock-thief')).toHaveTextContent('Clock-Thief Gremlin');
        expect(screen.getByTestId('casebook-filter-clock-thief')).toHaveTextContent('1');
        expect(screen.getByTestId('casebook-filter-echo-skip')).toHaveTextContent('Echo-Skip Gremlin');
        expect(screen.getByTestId('casebook-filter-general')).toHaveTextContent('Other cases');
        expect(screen.getByTestId('casebook-filter-all')).toHaveAttribute('aria-pressed', 'true');

        fireEvent.click(screen.getByTestId('casebook-filter-echo-skip'));
        expect(screen.getByTestId('casebook-group-echo-skip')).toBeInTheDocument();
        expect(screen.queryByTestId('casebook-group-clock-thief')).not.toBeInTheDocument();
        expect(screen.queryByTestId('casebook-group-general')).not.toBeInTheDocument();
        expect(screen.getByTestId('casebook-filter-echo-skip')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByTestId('casebook-filter-all')).toHaveAttribute('aria-pressed', 'false');

        fireEvent.click(screen.getByTestId('casebook-filter-general'));
        expect(screen.getByTestId('casebook-group-general')).toBeInTheDocument();
        expect(screen.queryByTestId('casebook-group-echo-skip')).not.toBeInTheDocument();

        fireEvent.click(screen.getByTestId('casebook-filter-all'));
        expect(screen.getByTestId('casebook-group-clock-thief')).toBeInTheDocument();
        expect(screen.getByTestId('casebook-group-echo-skip')).toBeInTheDocument();
        expect(screen.getByTestId('casebook-group-general')).toBeInTheDocument();
    });

    test('Counter-Attack Practice launches reviewed zero-AI Gremlin items with startGame and closes the Casebook', async () => {
        await openCasebook();
        const button = screen.getByTestId('casebook-counter-attack-clock-thief');
        expect(button).toBeEnabled();
        expect(button).toHaveClass('min-h-[44px]');
        expect(button).toHaveTextContent('Counter-Attack Practice');
        expect(screen.getByTestId('casebook-counter-attack-echo-skip')).toBeInTheDocument();

        fireEvent.click(button);

        expect(mockStartGame).toHaveBeenCalledTimes(1);
        const [monsters, context, source] = mockStartGame.mock.calls[0] as [Monster[], string, string];
        expect(source).toBe('srs');
        expect(context).toBe('Casebook Counter-Attack: Clock-Thief Gremlin');
        expect(monsters.length).toBeGreaterThanOrEqual(1);
        expect(monsters.length).toBeLessThanOrEqual(3);
        monsters.forEach((monster) => {
            expect(monster.assessmentRole).toBe('practice');
            expect(monster.learningObjectiveId).toBe('past_tense_basic');
            expect(monster.reviewerStatus).toBe('system-reviewed');
            expect(JSON.stringify(monster.options)).not.toMatch(/Option \d/);
        });
        expect(mockInjectQuestion).not.toHaveBeenCalled();
        expect(fetchSpy).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    test('the Counter-Attack reads the active chapter first and localises its banner in Chinese', async () => {
        mockActivePack = GOLDEN_UNIT_PACK;
        mockLanguage = 'zh';
        await openCasebook();
        expect(screen.getByRole('dialog')).toHaveAccessibleName('捣蛋鬼档案');
        fireEvent.click(screen.getByTestId('casebook-counter-attack-clock-thief'));
        const [monsters, context] = mockStartGame.mock.calls[0] as [Array<Monster & { contentPackId?: string }>, string];
        expect(context).toBe('档案反击：时光偷词怪');
        expect(monsters[0].contentPackId).toBe(GOLDEN_UNIT_PACK.packId);
    });

    test('Counter-Attack is offered between battles only: mid-battle it is disabled with an honest note', async () => {
        mockGameState = { questions: [battleQuestion], isGameOver: false, isVictory: false, activeLearningRun: null };
        await openCasebook();
        expect(screen.getByTestId('casebook-encounter-note')).toHaveTextContent('Finish this one first');
        expect(screen.getByTestId('casebook-counter-attack-clock-thief')).toBeDisabled();
        expect(screen.getByTestId('casebook-counter-attack-echo-skip')).toBeDisabled();
        fireEvent.click(screen.getByTestId('casebook-counter-attack-clock-thief'));
        expect(mockStartGame).not.toHaveBeenCalled();
    });

    test('Practice This Item from the idle desk starts a focused calm review with a safe monster (never "Option 1")', async () => {
        await openCasebook();

        fireEvent.click(screen.getByTestId('casebook-practice-11'));
        expect(mockStartGame).toHaveBeenCalledTimes(1);
        const [monsters, context, source] = mockStartGame.mock.calls[0] as [Monster[], string, string];
        expect(source).toBe('srs');
        expect(monsters).toHaveLength(1);
        expect(context).toBe('Casebook Review: Clock-Thief Gremlin');
        expect(monsters[0].options).toEqual(clockThiefItem.options);
        expect(monsters[0].options[monsters[0].correct_index]).toBe('visited');
        expect(monsters[0].distractorFeedback).toEqual(clockThiefItem.distractorFeedback);
        expect(mockInjectQuestion).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    test('Practice This Item strips junk padding and repairs a legacy key before launching', async () => {
        await openCasebook();
        fireEvent.click(screen.getByTestId('casebook-practice-12'));
        const [monsters] = mockStartGame.mock.calls[0] as [Monster[], string, string];
        expect(monsters[0].options).toEqual(['waters', 'water']);
        expect(monsters[0].correct_index).toBe(0);
        expect(monsters[0].correctAnswer).toBe('waters');
        expect(JSON.stringify(monsters[0])).not.toMatch(/Option \d/);

        mistakeMocks.getMistakes.mockResolvedValue([{ ...ECHO_SKIP_RECORD, options: ['waters', 'water', 'Option 1', 'Option 2'], correctIndex: 3 }]);
        fireEvent.click(screen.getByTestId('casebook-trigger'));
        await screen.findByTestId('casebook-practice-12');
        fireEvent.click(screen.getByTestId('casebook-practice-12'));
        const [repaired] = mockStartGame.mock.calls[1] as [Monster[], string, string];
        expect(repaired[0].correct_index).toBe(0);
        expect(repaired[0].correctAnswer).toBe('waters');
    });

    test('Practice This Item during a battle injects the safe monster right after the current question', async () => {
        mockGameState = { questions: [battleQuestion], isGameOver: false, isVictory: false, activeLearningRun: null };
        await openCasebook();
        const practice = screen.getByTestId('casebook-practice-12');
        expect(practice).toBeEnabled();

        fireEvent.click(practice);
        expect(mockInjectQuestion).toHaveBeenCalledTimes(1);
        const [monster] = mockInjectQuestion.mock.calls[0] as [Monster];
        expect(monster.options).toEqual(['waters', 'water']);
        expect(monster.correctAnswer).toBe('waters');
        expect(JSON.stringify(monster)).not.toMatch(/Option \d/);
        expect(mockStartGame).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    test('Practice This Item from the mission report (game over) starts a fresh review instead of injecting into nothing', async () => {
        mockGameState = { questions: [battleQuestion], isGameOver: true, isVictory: false, activeLearningRun: null };
        await openCasebook();
        fireEvent.click(screen.getByTestId('casebook-practice-11'));
        expect(mockStartGame).toHaveBeenCalledTimes(1);
        expect(mockInjectQuestion).not.toHaveBeenCalled();
    });

    test('inside an Evidence Expedition encounter a replay is saved for the next session, never injected into the node', async () => {
        mockGameState = { questions: [battleQuestion], isGameOver: false, isVictory: false, activeLearningRun: { selectedNodeId: 'node-1' } };
        await openCasebook();

        fireEvent.click(screen.getByTestId('casebook-practice-12'));
        expect(mockAddToRevengeQueue).toHaveBeenCalledTimes(1);
        expect((mockAddToRevengeQueue.mock.calls[0] as [Monster])[0].options).toEqual(['waters', 'water']);
        expect(mockInjectQuestion).not.toHaveBeenCalled();
        expect(mockStartGame).not.toHaveBeenCalled();
        // The Casebook stays open and says what happened.
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByTestId('casebook-queued-12')).toHaveTextContent('Saved for your next session');
        expect(screen.getByTestId('casebook-announcement')).toHaveTextContent('Saved for your next session');
    });

    test('a record with nothing to replay disables Practice with an honest reason instead of doing nothing silently', async () => {
        mistakeMocks.getMistakes.mockResolvedValue([{ ...GENERAL_RECORD, correctAnswer: '', explanation: '' }]);
        renderCasebook();
        fireEvent.click(screen.getByTestId('casebook-trigger'));
        const practice = await screen.findByTestId('casebook-practice-13');
        expect(practice).toBeDisabled();
        expect(screen.getByTestId('casebook-practice-unavailable')).toHaveTextContent('This record cannot be replayed');
        fireEvent.click(practice);
        expect(mockStartGame).not.toHaveBeenCalled();
        expect(mockInjectQuestion).not.toHaveBeenCalled();
    });

    test('delete asks for confirmation inline: Cancel keeps the record, Delete removes it', async () => {
        await openCasebook();
        expect(screen.queryByTestId('casebook-confirm-11')).not.toBeInTheDocument();

        fireEvent.click(screen.getByTestId('casebook-remove-11'));
        const confirm = screen.getByTestId('casebook-confirm-11');
        expect(confirm).toHaveTextContent('Delete this case?');
        expect(within(confirm).getByTestId('casebook-cancel-11')).toHaveClass('min-h-[44px]');
        expect(within(confirm).getByTestId('casebook-delete-11')).toHaveClass('min-h-[44px]');
        expect(within(confirm).getByTestId('casebook-delete-11')).toHaveTextContent('Delete');
        // The safe choice receives focus.
        expect(within(confirm).getByTestId('casebook-cancel-11')).toHaveFocus();

        fireEvent.click(within(confirm).getByTestId('casebook-cancel-11'));
        expect(screen.queryByTestId('casebook-confirm-11')).not.toBeInTheDocument();
        expect(screen.getByTestId('casebook-card-11')).toBeInTheDocument();
        expect(mistakeMocks.deleteMistake).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId('casebook-remove-11'));
        fireEvent.click(screen.getByTestId('casebook-delete-11'));
        await waitFor(() => expect(screen.queryByTestId('casebook-card-11')).not.toBeInTheDocument());
        expect(mistakeMocks.deleteMistake).toHaveBeenCalledWith(11);
        expect(screen.getByTestId('casebook-total')).toHaveTextContent('2 cases');
        expect(screen.getByTestId('casebook-announcement')).toHaveTextContent('Case deleted');
        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    test('Escape cancels the delete confirmation first and closes the Casebook only on the second press; focus returns to the trigger', async () => {
        await openCasebook();
        const trigger = screen.getByTestId('casebook-trigger');
        expect(screen.getByRole('dialog')).toHaveFocus();

        fireEvent.click(screen.getByTestId('casebook-remove-12'));
        expect(screen.getByTestId('casebook-confirm-12')).toBeInTheDocument();
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(screen.queryByTestId('casebook-confirm-12')).not.toBeInTheDocument();
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        fireEvent.keyDown(window, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(trigger).toHaveFocus();
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    test('the Close button and the backdrop both close the Casebook; the dialog panel itself does not', async () => {
        const dialog = await openCasebook();
        const close = screen.getByTestId('casebook-close');
        expect(close).toHaveAccessibleName('Close Gremlin Casebook');
        expect(close).toHaveClass('min-h-[44px]');
        expect(close).toHaveClass('min-w-[44px]');
        expect(close).toHaveClass('focus-visible:ring-2');

        fireEvent.click(dialog);
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        fireEvent.click(screen.getByTestId('casebook-backdrop'));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(screen.getByTestId('casebook-trigger')).toHaveFocus();

        fireEvent.click(screen.getByTestId('casebook-trigger'));
        await screen.findByRole('dialog');
        fireEvent.click(screen.getByTestId('casebook-close'));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    test('keeps Tab inside the dialog: it wraps from the last control back to Close and vice versa', async () => {
        const dialog = await openCasebook();
        const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
        expect(focusable.length).toBeGreaterThanOrEqual(8);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        expect(first).toBe(screen.getByTestId('casebook-close'));

        last.focus();
        expect(last).toHaveFocus();
        fireEvent.keyDown(last, { key: 'Tab' });
        expect(first).toHaveFocus();

        fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
        expect(last).toHaveFocus();
    });

    test('the scrollable body is a labelled, focusable region with zero horizontal overflow at 375px', async () => {
        const dialog = await openCasebook();
        const body = screen.getByRole('region', { name: 'Gremlin Casebook content' });
        expect(body).toHaveAttribute('tabindex', '0');
        expect(body).toHaveClass('overflow-y-auto');
        expect(body).toHaveClass('focus-visible:ring-2');
        expect(body).toHaveAttribute('data-testid', 'casebook-body');
        expect(dialog).toHaveClass('max-h-[calc(100dvh-2rem)]');
        expect(dialog).toHaveClass('min-w-0');
        // Every child of a flex or grid container can shrink (`min-w-0`), is bounded (`max-w-full` /
        // `w-full`), or is deliberately fixed and short (`shrink-0`); nothing relies on `whitespace-nowrap`,
        // and long text wraps anywhere.
        dialog.querySelectorAll('*').forEach((element) => {
            const className = classOf(element);
            expect(/\bwhitespace-nowrap\b/.test(className)).toBe(false);
            expect(/\btruncate\b/.test(className)).toBe(false);
            const parentClass = classOf(element.parentElement ?? element);
            if (/(^|\s)(flex|inline-flex|grid|inline-grid)(\s|$)/.test(parentClass)) {
                expect(`<${element.tagName.toLowerCase()}> ${className}`).toMatch(/\b(min-w-0|max-w-full|w-full|shrink-0)\b/);
            }
        });
        screen.getAllByTestId('casebook-question').forEach((question) => expect(question).toHaveClass('[overflow-wrap:anywhere]'));
    });

    test('announces loading, honours reduced motion, and degrades to an honest notice when the local read fails', async () => {
        mistakeMocks.getMistakes.mockReset().mockImplementation(() => new Promise(() => undefined));

        (useReducedMotion as jest.Mock).mockReturnValue(true);
        const still = renderCasebook();
        fireEvent.click(screen.getByTestId('casebook-trigger'));
        const status = await screen.findByRole('status');
        expect(status).toHaveTextContent('Reading your casebook…');
        expect(status.querySelector('svg')).not.toHaveClass('animate-spin');
        expect(screen.getByRole('dialog')).toHaveAttribute('data-reduced-motion', 'true');
        still.unmount();

        (useReducedMotion as jest.Mock).mockReturnValue(false);
        renderCasebook();
        fireEvent.click(screen.getByTestId('casebook-trigger'));
        const moving = await screen.findByRole('status');
        expect(moving.querySelector('svg')).toHaveClass('animate-spin');
        expect(screen.getByRole('dialog')).toHaveAttribute('data-reduced-motion', 'false');

        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        mistakeMocks.getMistakes.mockReset().mockRejectedValue(new Error('IndexedDB closed'));
        const broken = renderCasebook();
        fireEvent.click(screen.getAllByTestId('casebook-trigger')[1]);
        const alert = await screen.findByRole('alert');
        expect(alert).toHaveAttribute('data-testid', 'casebook-error');
        expect(screen.queryByTestId('casebook-filters')).not.toBeInTheDocument();
        broken.unmount();
        consoleError.mockRestore();
    });

    test('renders the whole Casebook in Chinese with EN/ZH parity', async () => {
        mockLanguage = 'zh';
        renderCasebook();
        expect(screen.getByRole('button', { name: '打开捣蛋鬼档案' })).toBeInTheDocument();
        fireEvent.click(screen.getByTestId('casebook-trigger'));
        const dialog = await screen.findByRole('dialog');
        expect(dialog).toHaveAttribute('lang', 'zh-CN');
        expect(dialog).toHaveAccessibleName('捣蛋鬼档案');
        await screen.findByTestId('casebook-group-clock-thief');
        expect(screen.getByText('每道错题都是捣蛋鬼的把戏。学会破解招数，再反击它——没有计时，随时可以再来一次。')).toBeInTheDocument();
        expect(screen.getByTestId('casebook-total')).toHaveTextContent('3 条案例');
        expect(screen.getByTestId('casebook-filter-all')).toHaveTextContent('全部');
        expect(screen.getByTestId('casebook-filter-clock-thief')).toHaveTextContent('时光偷词怪');
        expect(within(screen.getByTestId('casebook-group-clock-thief')).getByRole('heading', { level: 3 })).toHaveTextContent('时光偷词怪');
        expect(screen.getByTestId('casebook-strategy-clock-thief')).toHaveTextContent(gremlinStrategyTip(clockThief, 'zh'));
        expect(screen.getByTestId('casebook-strategy-clock-thief')).toHaveTextContent(gremlinStrategyTip(clockThief, 'en'));
        expect(screen.getByTestId('casebook-strategy-clock-thief')).toHaveTextContent('破解招数');
        expect(screen.getByTestId('casebook-counter-attack-clock-thief')).toHaveTextContent('反击练习');
        expect(screen.getByTestId('casebook-practice-11')).toHaveTextContent('练这一题');
        expect(screen.getByTestId('casebook-remove-11')).toHaveTextContent('移除');
        expect(screen.getByTestId('casebook-close')).toHaveAccessibleName('关闭捣蛋鬼档案');
        expect(screen.getByRole('region', { name: '捣蛋鬼档案内容' })).toBeInTheDocument();
        expect(screen.getAllByTestId('casebook-badge-correct')[0]).toHaveTextContent('正确答案');
        expect(screen.getAllByTestId('casebook-badge-wrong')[0]).toHaveTextContent('你的选择');
        expect(screen.getByTestId('casebook-memory')).toHaveTextContent('记忆牢固');
        expect(screen.getByTestId('casebook-strategy-general')).toHaveTextContent('对不上哪只捣蛋鬼');

        fireEvent.click(screen.getByTestId('casebook-remove-11'));
        expect(screen.getByTestId('casebook-confirm-11')).toHaveTextContent('删除这条案例吗？');
        expect(screen.getByTestId('casebook-cancel-11')).toHaveTextContent('取消');
        expect(screen.getByTestId('casebook-delete-11')).toHaveTextContent('删除');
        fireEvent.click(screen.getByTestId('casebook-cancel-11'));
        fireEvent.click(screen.getByTestId('casebook-practice-11'));
        const [, context] = mockStartGame.mock.calls[0] as [Monster[], string];
        expect(context).toBe('档案复习：时光偷词怪');
    });

    test('shows an honest empty state with no pills, groups, or counter-attacks', async () => {
        mistakeMocks.getMistakes.mockResolvedValue([]);
        renderCasebook();
        fireEvent.click(screen.getByTestId('casebook-trigger'));
        const empty = await screen.findByTestId('casebook-empty');
        expect(empty).toHaveTextContent('No cases yet.');
        expect(screen.getByTestId('casebook-total')).toHaveTextContent('0 cases');
        expect(screen.queryByTestId('casebook-filters')).not.toBeInTheDocument();
        expect(screen.queryByTestId('casebook-group-clock-thief')).not.toBeInTheDocument();
        expect(screen.queryByTestId('casebook-counter-attack-clock-thief')).not.toBeInTheDocument();
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});
