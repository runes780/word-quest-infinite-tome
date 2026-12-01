import { fireEvent, render, screen } from '@testing-library/react';
import { StoryCodexModal } from './StoryCodexModal';
import { translations } from '@/lib/translations';
import { deriveStoryCodex } from '@/lib/data/storyCodex';
import type { LearningEvent } from '@/db/db';

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn()
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };

const NOW = new Date(2026, 11, 2, 10, 0, 0, 0).getTime();

function answer(overrides: Partial<LearningEvent> & { learningObjectiveId: string; timestamp: number }): LearningEvent {
    return {
        eventType: 'answer',
        result: 'correct',
        evidenceStrength: 'independent',
        supportLevel: 1,
        source: 'battle',
        ...overrides
    };
}

const richCodex = deriveStoryCodex({
    now: NOW,
    events: [
        answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, evidenceStrength: 'independent', questionHash: 'a' }),
        answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, evidenceStrength: 'supported', assessmentRole: 'immediate-repair', questionHash: 'b' }),
        answer({ learningObjectiveId: 'reading_inference', timestamp: NOW, evidenceStrength: 'transfer-independent', assessmentRole: 'transfer', questionHash: 'c' }),
        answer({ learningObjectiveId: 'vocab_context_meaning', timestamp: NOW - 24 * 60 * 60 * 1000, evidenceStrength: 'supported', result: 'wrong' })
    ]
});

function renderModal(overrides: Partial<Parameters<typeof StoryCodexModal>[0]> = {}) {
    const onClose = jest.fn();
    const utils = render(
        <StoryCodexModal open onClose={onClose} codex={richCodex} t={translations.en} language="en" {...overrides} />
    );
    return { ...utils, onClose };
}

describe('StoryCodexModal', () => {
    beforeEach(() => {
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    test('renders an accessible modal dialog with all galleries and text-based states', () => {
        renderModal();

        const dialog = screen.getByRole('dialog');
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog).toHaveAccessibleName('Story Codex');

        // Seals: tier is always written out, never colour-only.
        expect(screen.getByTestId('codex-seal-past_tense_basic')).toHaveAttribute('data-tier', 'silver');
        expect(screen.getByTestId('codex-seal-past_tense_basic')).toHaveTextContent('Silver · Clue Finder');
        expect(screen.getByTestId('codex-seal-reading_inference')).toHaveTextContent('Gold · Story Keeper');
        expect(screen.getByTestId('codex-seal-present_simple')).toHaveTextContent('Locked');
        expect(screen.getByTestId('codex-seal-present_simple')).toHaveTextContent('Present Simple');

        // Gremlins: caught count or honest "not yet".
        expect(screen.getByTestId('codex-gremlin-clock-thief')).toHaveAttribute('data-caught', 'true');
        expect(screen.getByTestId('codex-gremlin-clock-thief')).toHaveTextContent('1 caught');
        expect(screen.getByTestId('codex-gremlin-signpost')).toHaveTextContent('Not caught yet');

        // Lanterns: Lit / Quiet words for every day, never a red X.
        const lanterns = screen.getAllByTestId(/^codex-lantern-/);
        expect(lanterns).toHaveLength(7);
        expect(lanterns.filter((el) => el.getAttribute('data-active') === 'true')).toHaveLength(2);
        expect(lanterns.every((el) => /Lit|Quiet/.test(el.textContent || ''))).toBe(true);
        expect(screen.getByText(/Nothing is lost, and no streak is reset/)).toBeInTheDocument();
        expect(screen.getByText('Today')).toBeInTheDocument();

        expect(screen.getByTestId('codex-pages')).toHaveTextContent('3 pages restored');
    });

    test('renders nothing when closed', () => {
        renderModal({ open: false });
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    test('closes on Escape, on the Close button, and on a backdrop click, but not when clicking inside', () => {
        const { onClose } = renderModal();

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByTestId('story-codex-modal'));
        expect(onClose).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByTestId('story-codex-backdrop'));
        expect(onClose).toHaveBeenCalledTimes(2);

        const close = screen.getByTestId('story-codex-close');
        expect(close.className).toContain('min-h-[44px]');
        expect(close.className).toContain('min-w-[44px]');
        fireEvent.click(close);
        expect(onClose).toHaveBeenCalledTimes(3);
    });

    test('moves focus to the Close button when opened', () => {
        renderModal();
        expect(screen.getByTestId('story-codex-close')).toHaveFocus();
    });

    test('removes the Escape listener once closed so later escapes do not double-fire', () => {
        const { onClose, rerender } = renderModal();
        rerender(<StoryCodexModal open={false} onClose={onClose} codex={richCodex} t={translations.en} />);
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).not.toHaveBeenCalled();
    });

    test('renders Chinese copy and localized objective / Gremlin names', () => {
        render(
            <StoryCodexModal
                open
                onClose={jest.fn()}
                codex={richCodex}
                t={translations.zh as unknown as (typeof translations)['en']}
                language="zh"
            />
        );
        expect(screen.getByRole('dialog')).toHaveAccessibleName('故事图鉴');
        expect(screen.getByTestId('codex-seal-past_tense_basic')).toHaveTextContent('银印 · 线索猎人');
        expect(screen.getByTestId('codex-seal-past_tense_basic')).toHaveTextContent('基础过去时');
        expect(screen.getByTestId('codex-gremlin-clock-thief')).toHaveTextContent('时光偷词怪');
        expect(screen.getAllByText('安静').length).toBeGreaterThan(0);
        expect(screen.getByText('今天')).toBeInTheDocument();
    });

    test('shows an encouraging empty state instead of zeros when nothing is unlocked', () => {
        renderModal({ codex: deriveStoryCodex({ now: NOW }) });
        expect(screen.getByText(/Finish a practice to earn your first Bronze stamp/)).toBeInTheDocument();
        expect(screen.getAllByText('Not caught yet')).toHaveLength(6);
        expect(screen.getByTestId('codex-pages')).toHaveTextContent('0 pages restored');
    });

    test('exposes reduced-motion state for the entrance animation', () => {
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        renderModal();
        expect(screen.getByTestId('story-codex-modal')).toHaveAttribute('data-reduced-motion', 'true');
    });
});
