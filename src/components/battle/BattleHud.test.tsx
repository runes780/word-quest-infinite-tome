import { render, screen } from '@testing-library/react';
import { BattleHud, StoryPageProgressBar, deriveStoryPageStates } from './BattleHud';
import { translations } from '@/lib/translations';

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn()
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };

describe('deriveStoryPageStates', () => {
    test('marks pages before the index as completed, the index as current, and the rest as upcoming', () => {
        expect(deriveStoryPageStates(0, 3)).toEqual(['current', 'upcoming', 'upcoming']);
        expect(deriveStoryPageStates(2, 4)).toEqual(['completed', 'completed', 'current', 'upcoming']);
        expect(deriveStoryPageStates(4, 4)).toEqual(['completed', 'completed', 'completed', 'completed']);
    });

    test('tolerates non-finite or negative inputs', () => {
        expect(deriveStoryPageStates(-1, 2)).toEqual(['current', 'upcoming']);
        expect(deriveStoryPageStates(Number.NaN, 2)).toEqual(['current', 'upcoming']);
        expect(deriveStoryPageStates(1, 0)).toEqual([]);
        expect(deriveStoryPageStates(1, Number.NaN)).toEqual([]);
    });
});

describe('StoryPageProgressBar', () => {
    beforeEach(() => {
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    test('renders one segment per question with an honest progressbar semantics and a restored count', () => {
        render(<StoryPageProgressBar currentIndex={2} totalQuestions={5} t={translations.en} />);

        const bar = screen.getByTestId('story-progress-bar');
        expect(bar).toHaveAttribute('role', 'progressbar');
        expect(bar).toHaveAttribute('aria-valuemin', '0');
        expect(bar).toHaveAttribute('aria-valuemax', '5');
        expect(bar).toHaveAttribute('aria-valuenow', '2');
        expect(bar).toHaveAttribute('aria-label', 'Story pages');
        expect(screen.getByTestId('story-progress-count')).toHaveTextContent('2 of 5 pages restored');
        ['completed', 'completed', 'current', 'upcoming', 'upcoming'].forEach((state, index) => {
            expect(screen.getByTestId(`story-page-${index}`)).toHaveAttribute('data-state', state);
        });
        expect(screen.getByTestId('story-page-0').className).toContain('bg-emerald-500');
        expect(screen.getByTestId('story-page-2').className).toContain('ring-2');
        expect(screen.queryByTestId('story-progress-repair')).not.toBeInTheDocument();
    });

    test('shows completed repair questions as warm amber repair sparks instead of penalties', () => {
        render(
            <StoryPageProgressBar
                currentIndex={4}
                totalQuestions={5}
                pageStates={['completed', 'repair', 'completed', 'current', 'upcoming']}
                t={translations.en}
            />
        );

        const spark = screen.getByTestId('story-page-1');
        expect(spark).toHaveAttribute('data-state', 'repair');
        expect(spark.className).toContain('bg-amber-500');
        expect(spark).toHaveAttribute('title', 'Repair spark');
        expect(screen.getByTestId('story-progress-repair')).toHaveTextContent('1 Repair spark');
        expect(screen.getByTestId('story-progress-count')).toHaveTextContent('3 of 5 pages restored');
    });

    test('ignores a pageStates override whose length does not match the question count', () => {
        render(<StoryPageProgressBar currentIndex={1} totalQuestions={3} pageStates={['repair']} t={translations.en} />);
        expect(screen.getByTestId('story-page-0')).toHaveAttribute('data-state', 'completed');
        expect(screen.queryByTestId('story-progress-repair')).not.toBeInTheDocument();
    });

    test('segments flex to fit narrow screens and never force horizontal overflow', () => {
        render(<StoryPageProgressBar currentIndex={0} totalQuestions={20} t={translations.en} />);
        for (let index = 0; index < 20; index += 1) {
            expect(screen.getByTestId(`story-page-${index}`).className).toContain('flex-1');
        }
        expect(screen.getByTestId('story-progress-bar').className).toContain('flex');
    });

    test('stops the current-page pulse under prefers-reduced-motion', () => {
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        render(<StoryPageProgressBar currentIndex={0} totalQuestions={2} t={translations.en} />);
        expect(screen.getByTestId('story-progress')).toHaveAttribute('data-reduced-motion', 'true');
    });

    test('renders Chinese copy', () => {
        render(<StoryPageProgressBar currentIndex={1} totalQuestions={2} t={translations.zh as unknown as (typeof translations)['en']} />);
        expect(screen.getByTestId('story-progress-count')).toHaveTextContent('已修复 1/2 页');
    });
});

describe('BattleHud responsive layout', () => {
    test('allows the status groups to wrap on narrow screens', () => {
        const { container } = render(
            <BattleHud
                health={3}
                maxHealth={3}
                playerStats={{ level: 1, xp: 20, maxXp: 100, streak: 0, gold: 15 }}
                score={10}
                currentIndex={0}
                totalQuestions={5}
                goldScale={1}
                inventory={[]}
                knowledgeCardsCount={0}
                rootFragments={0}
                fragmentsUntilCraft={5}
                shopLabel="Merchant"
                onOpenShop={jest.fn()}
                t={translations.en}
            />
        );

        const hud = container.firstElementChild;
        expect(hud).toHaveClass('flex-wrap');
        expect(hud).toHaveClass('gap-4');
        expect(screen.getByRole('button', { name: 'Merchant: 15' })).toBeInTheDocument();
    });

    test('mounts the story-page progress bar inside the status panel without displacing it', () => {
        const { container } = render(
            <BattleHud
                health={3}
                maxHealth={3}
                playerStats={{ level: 1, xp: 20, maxXp: 100, streak: 0, gold: 15 }}
                score={10}
                currentIndex={1}
                totalQuestions={4}
                goldScale={1}
                inventory={[]}
                knowledgeCardsCount={0}
                rootFragments={0}
                fragmentsUntilCraft={5}
                shopLabel="Merchant"
                onOpenShop={jest.fn()}
                t={translations.en}
            />
        );

        expect(container.firstElementChild).toHaveClass('flex-wrap');
        expect(screen.getByTestId('story-progress')).toBeInTheDocument();
        expect(screen.getByTestId('story-progress').className).toContain('basis-full');
        expect(screen.getByTestId('story-page-0')).toHaveAttribute('data-state', 'completed');
        expect(screen.getByTestId('story-page-1')).toHaveAttribute('data-state', 'current');
        expect(screen.getByTestId('story-page-3')).toHaveAttribute('data-state', 'upcoming');
    });
});
