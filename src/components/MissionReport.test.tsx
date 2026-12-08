import { render, screen, within } from '@testing-library/react';
import { MissionReport } from './MissionReport';
import { useGameStore, type Monster } from '@/store/gameStore';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ID, goldenUnitPackMonsters } from '@/lib/data/goldenUnitPack';
import { setActiveUnitPack } from '@/lib/data/learningRunAdapter';

let mockTtsEnabled = false;

jest.mock('@/store/settingsStore', () => ({
    useSettingsStore: () => ({
        language: 'en',
        apiKey: '',
        apiProvider: 'openrouter',
        model: 'meta-llama/llama-3-8b-instruct:free',
        soundEnabled: false,
        ttsEnabled: mockTtsEnabled,
        setSettingsOpen: jest.fn()
    })
}));

jest.mock('@/lib/ai/openrouter', () => ({
    OpenRouterClient: jest.fn().mockImplementation(() => ({ generate: jest.fn(async () => '{}') }))
}));

jest.mock('@/components/InputSection', () => ({
    getCurrentBlessingEffect: jest.fn(() => null)
}));

jest.mock('@/lib/data/mistakes', () => ({
    logMistake: jest.fn()
}));

jest.mock('@/components/AchievementSystem', () => ({
    loadPlayerStats: jest.fn(() => ({ totalCorrect: 0, totalWrong: 0, totalQuestions: 0, maxStreak: 0, currentStreak: 0 })),
    savePlayerStats: jest.fn(),
    checkAchievements: jest.fn(() => [])
}));

jest.mock('@/lib/data/history', () => ({
    logMissionHistory: jest.fn(async () => undefined)
}));

jest.mock('@/db/db', () => ({
    updatePlayerProfile: jest.fn(async () => ({ dailyStreak: 1 })),
    reviewCard: jest.fn(async () => undefined),
    hashQuestion: jest.fn((text: string) => `hash_${text}`),
    logLearningEvent: jest.fn(async () => undefined),
    updateSkillMastery: jest.fn(async () => ({
        skillTag: 'past_tense_basic',
        score: 35,
        state: 'learning',
        attempts: 2,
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

const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
};

const baseQuestion = {
    id: 1,
    type: 'grammar' as const,
    question: 'Yesterday, Mia ___ the clockwork library.',
    options: ['visited', 'visits', 'visit'],
    correct_index: 0,
    explanation: 'Yesterday signals the past.',
    skillTag: 'past_tense_basic',
    difficulty: 'medium' as const,
    questionMode: 'choice' as const,
    correctAnswer: 'visited',
    learningObjectiveId: 'past_tense_basic'
};

function syntheticPackQuestions(count: number): Monster[] {
    return Array.from({ length: count }, (_, index) => ({
        ...baseQuestion,
        id: index + 1,
        contentPackId: GOLDEN_UNIT_PACK_ID,
        packItemId: `synthetic-${index + 1}`,
        contentPackVersion: 1
    } as unknown as Monster));
}

/**
 * Drives a real store session to its end: the first `correctCount` original items are answered correctly,
 * every later item (including inserted repair items) is missed until the run finishes. A miss inserts an
 * immediate-repair item, so the loop follows the store instead of a fixed script.
 */
async function playSession(questions: Monster[], correctCount: number) {
    useGameStore.getState().resetGame();
    useGameStore.getState().startGame(questions, 'Golden Storybook Session', 'battle');
    const answeredOriginal = new Set<number>();
    for (let guard = 0; guard < 40; guard += 1) {
        const state = useGameStore.getState();
        if (state.isVictory || state.isGameOver) break;
        const current = state.questions[state.currentIndex];
        const isOriginal = questions.some((question) => question.id === current.id);
        const answerCorrectly = isOriginal && !answeredOriginal.has(current.id) && answeredOriginal.size < correctCount;
        if (isOriginal) answeredOriginal.add(current.id);
        useGameStore.getState().answerQuestion(answerCorrectly ? current.correct_index : (current.correct_index + 1) % current.options.length);
        await flush();
        // Like the battle screen: once the run is over the report renders directly, with no further advance.
        if (useGameStore.getState().isGameOver || useGameStore.getState().isVictory) break;
        useGameStore.getState().nextQuestion();
    }
    const final = useGameStore.getState();
    expect(final.isVictory || final.isGameOver).toBe(true);
    return final;
}

describe('MissionReport · restored storybook chapter (P07)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockTtsEnabled = false;
        setActiveUnitPack(null);
        useGameStore.getState().resetGame();
    });

    afterAll(() => {
        setActiveUnitPack(null);
    });

    test('mounts the Golden chapter for a won pack session and restores every page from six correct answers', async () => {
        mockTtsEnabled = true;
        await playSession(syntheticPackQuestions(6), 6);
        expect(useGameStore.getState().userAnswers.filter((answer) => answer.isCorrect)).toHaveLength(6);

        render(<MissionReport />);

        const card = screen.getByTestId('story-chapter-card');
        expect(card).toHaveAttribute('data-export-private', 'true');
        expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('5/5 pages restored');
        expect(within(card).getByRole('heading', { level: 3, name: 'Lost Clockwork Library' })).toBeInTheDocument();
        expect(screen.getByTestId('story-chapter-listen')).toHaveTextContent('Listen to My Restored Story');
        // Existing report content still renders alongside the story.
        expect(screen.getByText('MISSION ACCOMPLISHED')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /initialize new mission/i })).toBeInTheDocument();
    });

    test('restores pages from correct answers only, even on a lost run, and never hides the story as a penalty', async () => {
        // Since Pedagogy V2 / P08 a free-play pack session is zero-penalty and cannot be lost, so the
        // lost run is a standard mission that merely has the Golden pack active: the chapter still
        // shows, with pages lit by correct answers only.
        setActiveUnitPack(GOLDEN_UNIT_PACK);
        const mission = syntheticPackQuestions(6).map((question) => ({
            ...question,
            contentPackId: undefined,
            packItemId: undefined
        } as unknown as Monster));
        await playSession(mission, 4);
        const { userAnswers, isGameOver } = useGameStore.getState();
        expect(userAnswers.filter((answer) => answer.isCorrect)).toHaveLength(4);
        expect(isGameOver).toBe(true);

        render(<MissionReport />);

        expect(screen.getByText('MISSION FAILED')).toBeInTheDocument();
        expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('3/5 pages restored');
        expect(screen.getByTestId('story-page-tab-3')).toHaveAttribute('data-restored', 'true');
        expect(screen.getByTestId('story-page-tab-4')).toHaveAttribute('data-restored', 'false');
        expect(screen.getByText(/Each correct answer helps light another page/)).toBeInTheDocument();
        expect(screen.queryByTestId('story-chapter-listen')).not.toBeInTheDocument();
    });

    test('a pack session can no longer be lost (P08 zero penalty): misses only open repairs and the run ends in victory', async () => {
        const final = await playSession(syntheticPackQuestions(6), 4);

        expect(final.isGameOver).toBe(false);
        expect(final.isVictory).toBe(true);
        expect(final.health).toBe(3);
        expect(final.userAnswers.filter((answer) => !answer.isCorrect).length).toBeGreaterThanOrEqual(2);
        expect(final.questions.some((question) => question.isImmediateRepair)).toBe(true);

        render(<MissionReport />);

        expect(screen.getByText('MISSION ACCOMPLISHED')).toBeInTheDocument();
        expect(screen.queryByText('MISSION FAILED')).not.toBeInTheDocument();
        expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('3/5 pages restored');
    });

    test('keeps every page fogged when a pack session has zero correct answers', async () => {
        await playSession(syntheticPackQuestions(2), 0);
        expect(useGameStore.getState().userAnswers.every((answer) => !answer.isCorrect)).toBe(true);

        render(<MissionReport />);

        expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('0/5 pages restored');
        expect(screen.getByTestId('story-page-fogged')).toHaveTextContent('Keep exploring to clear the fog on Page 1');
        expect(screen.queryByTestId('story-paragraph-en')).not.toBeInTheDocument();
        expect(screen.queryByTestId('story-chapter-listen')).not.toBeInTheDocument();
    });

    test('shows the chapter when the Golden pack is merely active, and hides it without any chapter-backed pack', async () => {
        setActiveUnitPack(GOLDEN_UNIT_PACK);
        await playSession(syntheticPackQuestions(2).map((question) => ({ ...question, contentPackId: undefined })), 2);

        const { unmount } = render(<MissionReport />);
        expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('2/5 pages restored');
        expect(screen.queryByTestId('story-chapter-listen')).not.toBeInTheDocument();
        unmount();

        setActiveUnitPack(null);
        await playSession(syntheticPackQuestions(2).map((question) => ({ ...question, contentPackId: undefined })), 2);
        render(<MissionReport />);
        expect(screen.queryByTestId('story-chapter-card')).not.toBeInTheDocument();
        expect(screen.getByText('MISSION ACCOMPLISHED')).toBeInTheDocument();
    });

    test('recognises real Golden pack monsters without touching any report evidence', async () => {
        const monsters = goldenUnitPackMonsters();
        expect(monsters.every((monster) => monster.contentPackId === GOLDEN_UNIT_PACK_ID)).toBe(true);
        // Answer the first three choice items correctly.
        const choiceMonsters = monsters.filter((monster) => monster.questionMode === 'choice').slice(0, 3);
        await playSession(choiceMonsters, 3);

        render(<MissionReport />);

        expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('2/5 pages restored');
        expect(screen.getByText('Learning Progress Rewards')).toBeInTheDocument();
    });
});
