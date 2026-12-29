import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { BattleInterface } from './BattleInterface';
import { useGameStore } from '@/store/gameStore';
import { GOLDEN_UNIT_PACK, goldenUnitPackMonsters } from '@/lib/data/goldenUnitPack';
import { setActiveUnitPack } from '@/lib/data/learningRunAdapter';
import { speakText } from '@/lib/tts';
import type { SpotFixPayload } from '@/lib/data/questionInteractions';

let mockLanguage: 'en' | 'zh' = 'en';
let mockTtsEnabled = false;

jest.mock('@/store/settingsStore', () => ({
    useSettingsStore: () => ({
        apiKey: '',
        model: 'meta-llama/llama-3-8b-instruct:free',
        language: mockLanguage,
        soundEnabled: false,
        ttsEnabled: mockTtsEnabled
    })
}));

jest.mock('@/components/battle/useEndlessWave', () => ({
    useEndlessWave: () => ({ isGeneratingMore: false })
}));

jest.mock('@/lib/audio', () => ({
    playSound: {
        attackSlash: jest.fn(),
        attackFire: jest.fn(),
        attackZap: jest.fn(),
        coin: jest.fn(),
        crit: jest.fn(),
        hit: jest.fn(),
        success: jest.fn(),
        error: jest.fn()
    }
}));

// The real `detectSpeechLocale` stays in place so the narration-locale assertions below exercise the
// same text-based detection the browser build uses; only the engine calls are stubbed.
jest.mock('@/lib/tts', () => ({
    ...jest.requireActual<typeof import('@/lib/tts')>('@/lib/tts'),
    speakText: jest.fn(),
    stopSpeech: jest.fn()
}));

jest.mock('@/components/InputSection', () => ({
    getCurrentBlessingEffect: jest.fn(() => null)
}));

jest.mock('@/store/modules/sessionRecovery', () => ({
    clearSavedGameStateSnapshot: jest.fn(),
    loadSavedGameStateSnapshot: jest.fn(() => null),
    saveGameStateSnapshot: jest.fn()
}));

jest.mock('@/lib/data/mistakes', () => ({
    logMistake: jest.fn()
}));

jest.mock('@/components/AchievementSystem', () => ({
    AchievementToast: () => null,
    loadPlayerStats: jest.fn(() => ({
        totalCorrect: 0,
        totalWrong: 0,
        totalQuestions: 0,
        maxStreak: 0,
        currentStreak: 0,
        totalCriticals: 0,
        totalGoldEarned: 0,
        totalXpEarned: 0,
        bossesDefeated: 0,
        perfectRuns: 0,
        relicsOwned: 0,
        potionsUsed: 0,
        daysPlayed: 0,
        consecutiveDays: 0,
        vocabMastered: 0,
        grammarMastered: 0,
        fastAnswers: 0,
        hintsUsed: 0,
        revengeCleared: 0,
        levelsCompleted: 0
    })),
    savePlayerStats: jest.fn(),
    checkAchievements: jest.fn(() => [])
}));

jest.mock('@/db/db', () => ({
    updatePlayerProfile: jest.fn(async () => ({ dailyStreak: 1 })),
    reviewCard: jest.fn(async () => undefined),
    hashQuestion: jest.fn((text: string) => `hash_${text}`),
    logLearningEvent: jest.fn(async () => undefined),
    updateSkillMastery: jest.fn(async () => ({
        skillTag: 'vocab_core',
        score: 28,
        state: 'new',
        attempts: 1,
        correct: 1,
        lastReviewedAt: Date.now(),
        updatedAt: Date.now()
    })),
    updateObjectiveMastery: jest.fn(async () => undefined),
    upsertStudyActionExecution: jest.fn(async () => undefined),
    seedSkillMasteryFromLearningEvents: jest.fn(async () => 0),
    getSkillMasteryMap: jest.fn(async () => ({})),
    getSkillReviewRiskMap: jest.fn(async () => ({})),
    getRecentMistakeIntensity: jest.fn(async () => ({})),
    logSessionRecoveryEvent: jest.fn(async () => undefined)
}));

const typingQuestion = {
    id: 101,
    type: 'vocab' as const,
    question: 'Type the word for apple.',
    options: ['apple', 'banana', 'orange', 'pear'],
    correct_index: 0,
    explanation: 'apple is correct',
    skillTag: 'vocab_core',
    difficulty: 'medium' as const,
    questionMode: 'typing' as const,
    correctAnswer: 'apple',
    supportLevel: 0 as const,
    attemptKind: 'transfer' as const
};

describe('BattleInterface productive recall combat feedback', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.spyOn(Math, 'random').mockReturnValue(0.1);
        localStorage.clear();
        useGameStore.getState().resetGame();
        useGameStore.getState().startGame([typingQuestion], 'Typing Mission', 'battle');
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    test('shows damage feedback after a correct typing answer', async () => {
        render(<BattleInterface />);

        fireEvent.change(screen.getByPlaceholderText('Type your answer here...'), {
            target: { value: 'apple' }
        });
        fireEvent.click(screen.getByRole('button', { name: /submit answer/i }));

        await act(async () => {
            jest.advanceTimersByTime(1500);
        });

        expect(screen.getByText('-1')).toBeInTheDocument();
    });

    test('lights a repair spark on the story-page progress bar for completed repair questions', () => {
        useGameStore.getState().resetGame();
        useGameStore.getState().startGame([typingQuestion, { ...typingQuestion, id: 2 }, { ...typingQuestion, id: 3 }], 'Repair Mission', 'battle');
        act(() => {
            useGameStore.setState({
                currentIndex: 2,
                questions: [
                    { ...typingQuestion, isImmediateRepair: true },
                    { ...typingQuestion, id: 2 },
                    { ...typingQuestion, id: 3 }
                ]
            });
        });

        render(<BattleInterface />);

        expect(screen.getByTestId('story-page-0')).toHaveAttribute('data-state', 'repair');
        expect(screen.getByTestId('story-page-1')).toHaveAttribute('data-state', 'completed');
        expect(screen.getByTestId('story-page-2')).toHaveAttribute('data-state', 'current');
        expect(screen.getByTestId('story-progress-repair')).toHaveTextContent('1 Repair spark');
        expect(screen.getByTestId('story-progress-count')).toHaveTextContent('2 of 3 pages restored');
    });
});

describe('BattleInterface Storybook Pack Restoration HUD (Pedagogy V2 / P08)', () => {
    const goldenPractice = () => goldenUnitPackMonsters().filter((monster) => monster.assessmentRole === 'practice').slice(0, 3);

    beforeEach(() => {
        mockLanguage = 'en';
        localStorage.clear();
        setActiveUnitPack(GOLDEN_UNIT_PACK);
        useGameStore.getState().resetGame();
    });

    afterEach(() => {
        setActiveUnitPack(null);
        mockLanguage = 'en';
    });

    test('a unit pack session gets the storybook HUD with the live progress bar and none of the RPG chrome', () => {
        useGameStore.getState().startGame(goldenPractice(), `Unit Pack: ${GOLDEN_UNIT_PACK.title}`, 'battle', null, { includeRevengeQueue: false });

        render(<BattleInterface />);

        const hud = screen.getByTestId('storybook-pack-hud');
        expect(hud).toHaveAccessibleName('Storybook restoration');
        expect(within(hud).getByTestId('storybook-pack-chapter')).toHaveTextContent(GOLDEN_UNIT_PACK.title);
        expect(within(hud).getByTestId('storybook-pack-counter')).toHaveTextContent('Page 1 / 3');
        expect(within(hud).getByTestId('story-progress')).toBeInTheDocument();
        expect(within(hud).getByTestId('story-progress-count')).toHaveTextContent('0 of 3 pages restored');
        expect(within(hud).getByTestId('storybook-pack-reassurance')).toHaveTextContent('A miss opens a repair round — no health or gold lost.');
        expect(within(hud).queryByTestId('story-progress-repair')).not.toBeInTheDocument();

        // No hearts, level, score, merchant, inventory, or root fragments — and the calm
        // illuminated StorybookStage replaces the legacy RPG BattleScene.
        expect(screen.getByTestId('storybook-stage')).toBeInTheDocument();
        expect(screen.queryByTestId('hero-combatant')).not.toBeInTheDocument();
        expect(screen.queryByTestId('monster-combatant')).not.toBeInTheDocument();
        expect(screen.queryByText(/^SCORE/)).not.toBeInTheDocument();
        expect(screen.queryByText(/LEVEL 1/)).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Merchant:/ })).not.toBeInTheDocument();
        expect(screen.queryByText('Inventory Empty')).not.toBeInTheDocument();
        expect(screen.queryByText(/Root Fragments/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Knowledge Cards/)).not.toBeInTheDocument();

        // The question itself is unchanged, so every existing answer flow keeps working.
        expect(screen.getByTestId('battle-question-stem')).toBeInTheDocument();
    });

    test('a miss opens a repair page that lights an amber spark once it is restored, and never costs health', () => {
        useGameStore.getState().startGame(goldenPractice(), `Unit Pack: ${GOLDEN_UNIT_PACK.title}`, 'battle', null, { includeRevengeQueue: false });
        render(<BattleInterface />);

        // Spot & Fix answers through the typing path with a wrong free-text fix.
        act(() => {
            useGameStore.getState().answerQuestion(-1, { userResponse: 'visits' });
        });
        act(() => {
            useGameStore.getState().nextQuestion();
        });

        // The repair round is a page too, so the chapter grew by one restorable page.
        let hud = screen.getByTestId('storybook-pack-hud');
        expect(within(hud).getByTestId('storybook-pack-counter')).toHaveTextContent('Page 2 / 4');
        expect(within(hud).getByTestId('story-page-0')).toHaveAttribute('data-state', 'completed');
        expect(within(hud).getByTestId('story-page-1')).toHaveAttribute('data-state', 'current');
        expect(within(hud).queryByTestId('story-progress-repair')).not.toBeInTheDocument();
        expect(useGameStore.getState().health).toBe(3);
        expect(useGameStore.getState().isGameOver).toBe(false);

        // Repair the page correctly and move on: the repaired page lights its amber repair spark.
        act(() => {
            const repair = useGameStore.getState().questions[useGameStore.getState().currentIndex];
            expect(repair.isImmediateRepair).toBe(true);
            useGameStore.getState().answerQuestion(repair.correct_index);
        });
        act(() => {
            useGameStore.getState().nextQuestion();
        });

        hud = screen.getByTestId('storybook-pack-hud');
        expect(within(hud).getByTestId('story-page-0')).toHaveAttribute('data-state', 'completed');
        expect(within(hud).getByTestId('story-page-1')).toHaveAttribute('data-state', 'repair');
        expect(within(hud).getByTestId('story-page-2')).toHaveAttribute('data-state', 'current');
        expect(within(hud).getByTestId('story-progress-repair')).toHaveTextContent('1 Repair spark');
        // The successful repair also scheduled a Twin Verification Check (P04) two pages later, so the
        // chapter now holds five restorable pages; the open page is still the third one.
        expect(within(hud).getByTestId('story-progress-count')).toHaveTextContent('2 of 5 pages restored');
        expect(within(hud).getByTestId('storybook-pack-counter')).toHaveTextContent('Page 3 / 5');
        expect(useGameStore.getState().questions.some((question) => question.isTwinRepairCheck)).toBe(true);
        expect(useGameStore.getState().health).toBe(3);
    });

    test('shows the bilingual reassurance and page counter in Chinese', () => {
        mockLanguage = 'zh';
        useGameStore.getState().startGame(goldenPractice(), `Unit Pack: ${GOLDEN_UNIT_PACK.title}`, 'battle', null, { includeRevengeQueue: false });

        render(<BattleInterface />);

        const hud = screen.getByTestId('storybook-pack-hud');
        expect(hud).toHaveAccessibleName('故事书修复');
        expect(within(hud).getByTestId('storybook-pack-chapter')).toHaveTextContent(GOLDEN_UNIT_PACK.titleZh!);
        expect(within(hud).getByTestId('storybook-pack-counter')).toHaveTextContent('第 1 / 3 页');
        expect(within(hud).getByTestId('storybook-pack-reassurance')).toHaveTextContent('答错会开启修复轮，不扣生命或金币。');
    });

    test('a pack whose title is only in the session context still gets a chapter label', () => {
        setActiveUnitPack(null);
        const imported = goldenPractice().map((monster) => ({ ...monster, contentPackId: 'e2e-storybook-pack' }));
        useGameStore.getState().startGame(imported, 'Unit Pack: E2E Storybook Pack', 'battle', null, { includeRevengeQueue: false });

        render(<BattleInterface />);

        expect(screen.getByTestId('storybook-pack-chapter')).toHaveTextContent('E2E Storybook Pack');
        expect(screen.getByTestId('storybook-pack-chapter')).not.toHaveTextContent('Unit Pack:');
    });

    test('a standard mission keeps the legacy BattleHud, merchant, and inventory bar', () => {
        setActiveUnitPack(null);
        useGameStore.getState().startGame([typingQuestion, { ...typingQuestion, id: 2 }], 'Typing Mission', 'battle', null, { includeRevengeQueue: false });

        render(<BattleInterface />);

        expect(screen.queryByTestId('storybook-pack-hud')).not.toBeInTheDocument();
        expect(screen.queryByTestId('storybook-stage')).not.toBeInTheDocument();
        expect(screen.getByTestId('hero-combatant')).toBeInTheDocument();
        expect(screen.getByTestId('story-progress')).toBeInTheDocument();
        expect(screen.getByText(/^SCORE/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Merchant:/ })).toBeInTheDocument();
        expect(screen.getByText('Inventory Empty')).toBeInTheDocument();
    });

    test('a standard mission stays on the legacy HUD even when an active pack exists', () => {
        useGameStore.getState().startGame([typingQuestion, { ...typingQuestion, id: 2 }], 'SRS Review', 'srs', null, { includeRevengeQueue: false });

        render(<BattleInterface />);

        expect(screen.queryByTestId('storybook-pack-hud')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Merchant:/ })).toBeInTheDocument();
    });
});

describe('BattleInterface narration locale follows the spoken text (P16 follow-up)', () => {
    // A pack-style item: English stem and English explanation, shown on the Chinese UI.
    const choiceQuestion = {
        ...typingQuestion,
        id: 201,
        question: 'Yesterday, Mia ___ (visit) the library. Choose the correct past-tense verb.',
        options: ['visited', 'visits', 'visit', 'visiting'],
        explanation: 'Yesterday signals the past, so the verb needs its -ed back.',
        questionMode: 'choice' as const
    };
    const speak = speakText as jest.Mock;

    beforeEach(() => {
        mockLanguage = 'zh';
        mockTtsEnabled = true;
        localStorage.clear();
        setActiveUnitPack(null);
        useGameStore.getState().resetGame();
        speak.mockClear();
    });

    afterEach(() => {
        mockLanguage = 'en';
        mockTtsEnabled = false;
    });

    test('reads an English question and an English explanation in en-US while the UI language is zh', async () => {
        await act(async () => {
            useGameStore.getState().startGame([choiceQuestion], 'Past Tense Mission', 'battle', null, { includeRevengeQueue: false });
        });

        render(<BattleInterface />);

        fireEvent.click(screen.getByRole('button', { name: '朗读题目' }));
        expect(speak).toHaveBeenCalledTimes(1);
        expect(speak).toHaveBeenLastCalledWith(choiceQuestion.question, 'en-US');

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'visited' }));
        });
        fireEvent.click(screen.getByRole('button', { name: '朗读解析' }));
        expect(speak).toHaveBeenLastCalledWith(choiceQuestion.explanation, 'en-US');
    });

    test('still reads a Chinese explanation with the Chinese voice', async () => {
        const chinese = { ...choiceQuestion, id: 202, explanation: 'Yesterday 提示过去时，所以动词要把 -ed 加回去。' };
        await act(async () => {
            useGameStore.getState().startGame([chinese], 'Past Tense Mission', 'battle', null, { includeRevengeQueue: false });
        });

        render(<BattleInterface />);

        fireEvent.click(screen.getByRole('button', { name: '朗读题目' }));
        expect(speak).toHaveBeenLastCalledWith(chinese.question, 'en-US');

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'visited' }));
        });
        fireEvent.click(screen.getByRole('button', { name: '朗读解析' }));
        expect(speak).toHaveBeenLastCalledWith(chinese.explanation, 'zh-CN');
    });
});

describe('BattleInterface phone story jump (Living Tome V6.2 · mobile story-jump ergonomics)', () => {
    const chapterPractice = () => goldenUnitPackMonsters().filter((monster) => monster.assessmentRole === 'practice').slice(0, 3);
    const startChapterSession = (questions = chapterPractice()) => {        useGameStore.getState().startGame(questions, `Unit Pack: ${GOLDEN_UNIT_PACK.title}`, 'battle', null, { includeRevengeQueue: false });
    };
    /** Drives the on-screen Spot & Fix item through the real answer flow so the feedback drawer opens. */
    const fixFirstQuestion = async (outcome: 'correct' | 'wrong') => {
        const payload = useGameStore.getState().questions[0].interactionPayload as SpotFixPayload;
        fireEvent.click(screen.getByTestId(`spot-token-${payload.bugIndex}`));
        const fix = outcome === 'correct'
            ? payload.correctFix
            : payload.fixOptions.find((option) => option !== payload.correctFix)!;
        await act(async () => {
            fireEvent.click(screen.getByTestId(`spot-option-${fix}`));
        });
    };

    type Scrollable = { scrollIntoView?: (options?: ScrollIntoViewOptions) => void };
    let scrollIntoView: jest.Mock;
    let originalScrollIntoView: PropertyDescriptor | undefined;

    beforeEach(() => {
        mockLanguage = 'en';
        localStorage.clear();
        setActiveUnitPack(GOLDEN_UNIT_PACK);
        useGameStore.getState().resetGame();
        // jsdom has no scrollIntoView. Both the drawer's own scroll and the story jump land on this one mock.
        scrollIntoView = jest.fn();
        originalScrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
        Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, writable: true, value: scrollIntoView });
    });

    afterEach(() => {
        setActiveUnitPack(null);
        mockLanguage = 'en';
        delete (window as unknown as { matchMedia?: unknown }).matchMedia;
        if (originalScrollIntoView) Object.defineProperty(Element.prototype, 'scrollIntoView', originalScrollIntoView);
        else delete (Element.prototype as Scrollable).scrollIntoView;
    });

    /** The calls made *on the story element* (the drawer also scrolls itself; other status regions exist). */
    const storyJumps = (story: HTMLElement) => scrollIntoView.mock.calls
        .filter((_, index) => (scrollIntoView.mock.contexts as unknown[])[index] === story)
        .map((call) => call[0]);
    /** The feedback drawer, located through its unique Continue button (`BattleInterface` hosts other `status` regions). */
    const feedbackDrawer = (): HTMLElement => screen.getByTestId('feedback-continue').closest('[role="status"]') as HTMLElement;

    test('a correct answer on a chapter page offers a phone-only 44px jump inside the green drawer that scrolls the lit story into view', async () => {
        startChapterSession();
        render(<BattleInterface />);
        // Nothing is unveiled before the answer, so nothing offers a jump.
        expect(screen.queryByTestId('feedback-jump-to-story')).not.toBeInTheDocument();
        expect(screen.queryByTestId('storybook-stage-unveiled-story')).not.toBeInTheDocument();

        await fixFirstQuestion('correct');

        const drawer = feedbackDrawer();
        const jump = screen.getByTestId('feedback-jump-to-story');
        expect(drawer).toContainElement(jump);
        expect(drawer.className).toContain('border-emerald-500/40');
        expect(jump.tagName).toBe('BUTTON');
        expect(jump).toHaveClass('lg:hidden', 'min-h-[44px]');
        expect(jump).toHaveTextContent('Read the lit story page');
        expect(jump).not.toHaveTextContent(/[\u3400-\u9FFF]/);
        // The jump lands on the stable anchor of the freshly unveiled page, which already has a word note to tap.
        const story = screen.getByTestId('storybook-stage-unveiled-story');
        expect(story).toHaveAttribute('id', 'storybook-stage-unveiled-story');
        expect(story).toHaveTextContent('Mia walks to the library');
        expect(story.querySelectorAll('[data-testid="story-word-trigger"]').length).toBeGreaterThan(0);

        fireEvent.click(jump);
        expect(storyJumps(story)).toEqual([{ behavior: 'smooth', block: 'start' }]);
        // The jump adds no live region of its own: it lives inside the existing polite drawer.
        expect(jump.closest('[aria-live="polite"]')).toBe(drawer);
    });

    test('honours prefers-reduced-motion with an instant jump instead of a smooth scroll', async () => {
        Object.defineProperty(window, 'matchMedia', {
            configurable: true,
            writable: true,
            value: jest.fn().mockReturnValue({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() })
        });
        startChapterSession();
        render(<BattleInterface />);
        await fixFirstQuestion('correct');

        const story = screen.getByTestId('storybook-stage-unveiled-story');
        fireEvent.click(screen.getByTestId('feedback-jump-to-story'));
        expect(storyJumps(story)).toEqual([{ behavior: 'auto', block: 'start' }]);
        expect(window.matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    });

    test('a miss opens the amber repair drawer with no story unveiled and no jump to offer', async () => {
        startChapterSession();
        render(<BattleInterface />);

        await fixFirstQuestion('wrong');

        const drawer = feedbackDrawer();
        expect(drawer).toHaveTextContent("Let's repair this page");
        expect(screen.queryByTestId('feedback-jump-to-story')).not.toBeInTheDocument();
        expect(screen.queryByTestId('storybook-stage-unveiled-story')).not.toBeInTheDocument();
        expect(screen.getByTestId('storybook-stage')).toHaveAttribute('data-illuminated', 'false');
    });

    test('a custom pack without a built-in chapter has no story page to jump to, so no dead button appears', async () => {
        setActiveUnitPack(null);
        const imported = chapterPractice().map((monster) => ({ ...monster, contentPackId: 'e2e-storybook-pack' }));
        useGameStore.getState().startGame(imported, 'Unit Pack: E2E Storybook Pack', 'battle', null, { includeRevengeQueue: false });
        render(<BattleInterface />);
        expect(screen.getByTestId('storybook-stage-folio')).toBeInTheDocument();

        await fixFirstQuestion('correct');

        expect(feedbackDrawer()).toHaveTextContent('Correct');
        expect(screen.queryByTestId('storybook-stage-unveiled-story')).not.toBeInTheDocument();
        expect(screen.queryByTestId('feedback-jump-to-story')).not.toBeInTheDocument();
    });

    test('a standard mission keeps the RPG scene and never shows the jump, even after a correct answer', async () => {
        setActiveUnitPack(null);
        const choiceMission = { ...typingQuestion, questionMode: 'choice' as const };
        useGameStore.getState().startGame([choiceMission], 'Typing Mission', 'battle', null, { includeRevengeQueue: false });
        render(<BattleInterface />);

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'apple' }));
        });

        expect(feedbackDrawer()).toHaveTextContent('Correct');
        expect(screen.getByTestId('hero-combatant')).toBeInTheDocument();
        expect(screen.queryByTestId('storybook-stage')).not.toBeInTheDocument();
        expect(screen.queryByTestId('feedback-jump-to-story')).not.toBeInTheDocument();
    });

    test('Chinese chrome names the jump in Chinese, and a 10-question session opens on Beat 1 of Page 1', async () => {
        mockLanguage = 'zh';
        const tenQuestions = goldenUnitPackMonsters().filter((monster) => monster.assessmentRole === 'practice').slice(0, 10);
        startChapterSession(tenQuestions);
        render(<BattleInterface />);
        expect(within(screen.getByTestId('storybook-pack-hud')).getByTestId('storybook-pack-counter')).toHaveTextContent('第 1 / 10 页');

        await fixFirstQuestion('correct');

        const jump = screen.getByTestId('feedback-jump-to-story');
        expect(jump).toHaveTextContent('查看刚点亮的故事页');
        expect(jump).toHaveClass('lg:hidden', 'min-h-[44px]');
        // Q1 of 10 over 5 pages is Beat 1 of 2: a partial page with the bilingual continuation cue.
        const story = screen.getByTestId('storybook-stage-unveiled-story');
        expect(story).toHaveAttribute('data-beat', '1/2');
        expect(story.querySelectorAll('[data-story-sentence]')).toHaveLength(2);
        expect(screen.getByTestId('storybook-stage-beat-cue')).toHaveTextContent('第 1/2 段 · 再解一题展开本页其余故事');
        expect(screen.queryByTestId('distractor-coaching')).not.toBeInTheDocument();
    });
});
