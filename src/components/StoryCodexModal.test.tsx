import { fireEvent, render, screen } from '@testing-library/react';
import { StoryCodexModal } from './StoryCodexModal';
import { translations } from '@/lib/translations';
import { deriveStoryCodex } from '@/lib/data/storyCodex';
import { GREMLINS, gremlinStrategyTip, gremlinTagline } from '@/lib/data/gremlins';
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
        answer({ learningObjectiveId: 'reading_inference', timestamp: NOW, evidenceStrength: 'transfer-independent', assessmentRole: 'transfer', supportLevel: 0, questionHash: 'c' }),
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

function renderZhModal(overrides: Partial<Parameters<typeof StoryCodexModal>[0]> = {}) {
    return render(
        <StoryCodexModal
            open
            onClose={jest.fn()}
            codex={richCodex}
            t={translations.zh as unknown as (typeof translations)['en']}
            language="zh"
            {...overrides}
        />
    );
}

function gremlinById(id: (typeof GREMLINS)[number]['id']) {
    return GREMLINS.find((gremlin) => gremlin.id === id)!;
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

describe('StoryCodexModal Anti-Gremlin Playbook', () => {
    beforeEach(() => {
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    test('every Gremlin card is a native >= 44px disclosure button, collapsed by default, controlling a hidden playbook', () => {
        renderModal();

        const toggles = screen.getAllByTestId(/^codex-gremlin-toggle-/);
        expect(toggles).toHaveLength(GREMLINS.length);
        toggles.forEach((toggle) => {
            expect(toggle.tagName).toBe('BUTTON');
            expect(toggle).toHaveAttribute('type', 'button');
            expect(toggle).toHaveAttribute('aria-expanded', 'false');
            expect(toggle.className).toContain('min-h-[44px]');
            expect(toggle.className).toContain('focus-visible:ring-2');
            const playbook = document.getElementById(toggle.getAttribute('aria-controls')!);
            expect(playbook).not.toBeNull();
            expect(playbook).toHaveAttribute('hidden');
        });

        // The section invites the learner in, and existing card test ids are untouched.
        expect(screen.getByText(translations.en.codex.playbookHint)).toBeInTheDocument();
        expect(screen.getByTestId('codex-gremlin-clock-thief')).toHaveAttribute('data-caught', 'true');
        expect(screen.getByTestId('codex-gremlin-clock-thief')).toHaveAttribute('data-expanded', 'false');
    });

    test('clicking a Gremlin opens its playbook with the tagline and counter-move, without closing the modal', () => {
        const { onClose } = renderModal();
        const clockThief = gremlinById('clock-thief');
        const toggle = screen.getByTestId('codex-gremlin-toggle-clock-thief');
        const playbook = screen.getByTestId('codex-gremlin-playbook-clock-thief');
        expect(playbook).toHaveAttribute('hidden');

        fireEvent.click(toggle);

        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByTestId('codex-gremlin-clock-thief')).toHaveAttribute('data-expanded', 'true');
        expect(playbook).not.toHaveAttribute('hidden');
        expect(playbook).toHaveTextContent(translations.en.codex.trickLabel);
        expect(playbook).toHaveTextContent(gremlinTagline(clockThief, 'en'));
        expect(playbook).toHaveTextContent(translations.en.codex.counterMoveLabel);
        expect(playbook).toHaveTextContent(gremlinStrategyTip(clockThief, 'en'));
        expect(onClose).not.toHaveBeenCalled();
    });

    test('only one playbook is open at a time, and clicking an open card collapses it again', () => {
        renderModal();
        const signpost = gremlinById('signpost');

        fireEvent.click(screen.getByTestId('codex-gremlin-toggle-clock-thief'));
        fireEvent.click(screen.getByTestId('codex-gremlin-toggle-signpost'));

        const signpostPlaybook = screen.getByTestId('codex-gremlin-playbook-signpost');
        expect(screen.getByTestId('codex-gremlin-toggle-signpost')).toHaveAttribute('aria-expanded', 'true');
        expect(signpostPlaybook).not.toHaveAttribute('hidden');
        expect(signpostPlaybook).toHaveTextContent(gremlinTagline(signpost, 'en'));
        expect(signpostPlaybook).toHaveTextContent(gremlinStrategyTip(signpost, 'en'));
        expect(screen.getByTestId('codex-gremlin-toggle-clock-thief')).toHaveAttribute('aria-expanded', 'false');
        expect(screen.getByTestId('codex-gremlin-playbook-clock-thief')).toHaveAttribute('hidden');

        fireEvent.click(screen.getByTestId('codex-gremlin-toggle-signpost'));
        expect(screen.getByTestId('codex-gremlin-toggle-signpost')).toHaveAttribute('aria-expanded', 'false');
        expect(signpostPlaybook).toHaveAttribute('hidden');
    });

    test('renders the playbook in Chinese with the 它怎么捣乱 / 反杀口诀 labels and the updated Silver hint', () => {
        renderZhModal();
        const clockThief = gremlinById('clock-thief');

        fireEvent.click(screen.getByTestId('codex-gremlin-toggle-clock-thief'));

        const playbook = screen.getByTestId('codex-gremlin-playbook-clock-thief');
        expect(playbook).not.toHaveAttribute('hidden');
        expect(playbook).toHaveTextContent('它怎么捣乱');
        expect(playbook).toHaveTextContent(gremlinTagline(clockThief, 'zh'));
        expect(playbook).toHaveTextContent('反杀口诀');
        expect(playbook).toHaveTextContent(gremlinStrategyTip(clockThief, 'zh'));
        expect(screen.getByText(translations.zh.codex.playbookHint)).toBeInTheDocument();

        // The tier hints explain both honest routes to Silver (bronze card = vocab_context_meaning in richCodex).
        expect(screen.getByTestId('codex-seal-vocab_context_meaning')).toHaveAttribute('data-tier', 'bronze');
        expect(screen.getByTestId('codex-seal-vocab_context_meaning')).toHaveTextContent('独立答对 2 道不同的题');
        expect(screen.getByTestId('codex-seal-vocab_context_meaning')).toHaveTextContent('独立回忆并修好一处捣蛋鬼漏洞');
        expect(screen.getByTestId('codex-seal-past_tense_basic')).toHaveTextContent('独立回忆 + 一次修复');
    });

    test('explains both routes to Silver in the English tier hints', () => {
        renderModal();
        const bronze = screen.getByTestId('codex-seal-vocab_context_meaning');
        expect(bronze).toHaveAttribute('data-tier', 'bronze');
        expect(bronze).toHaveTextContent('Answer 2 different questions all on your own');
        expect(bronze).toHaveTextContent('fix a Gremlin bug');
        expect(screen.getByTestId('codex-seal-past_tense_basic')).toHaveTextContent('Two different solo answers, or a solo recall plus a Gremlin repair');
    });

    test('a Gold seal keeps WCAG AA ink under its opacity-90 hint line (axe color-contrast regression)', () => {
        // reading_inference holds transfer-independent evidence in richCodex, so it renders Gold.
        renderModal();
        const gold = screen.getByTestId('codex-seal-reading_inference');
        expect(gold).toHaveAttribute('data-tier', 'gold');
        // `text-yellow-700` blended into the yellow-100 surface by the hint's opacity-90 measured about
        // 4.0:1 in a real browser (serious axe violation, Pedagogy V3 browser spec); yellow-800 sits at
        // about 5.2:1, and the dark theme keeps its light ink.
        expect(gold).toHaveClass('text-yellow-800');
        expect(gold).toHaveClass('dark:text-yellow-200');
        expect(gold).toHaveClass('bg-yellow-100/80');
        for (const seal of screen.getAllByTestId(/^codex-seal-/)) {
            expect(seal.className).not.toMatch(/text-yellow-700/);
        }
    });

    test('shows no practice button when onPracticeGremlin is omitted (backwards compatible)', () => {
        renderModal();
        expect(screen.queryAllByTestId(/^codex-gremlin-practice-/)).toHaveLength(0);
        expect(screen.queryByText(translations.en.codex.practiceGremlin)).not.toBeInTheDocument();
        // Expanding a card does not conjure a practice entry point either.
        fireEvent.click(screen.getByTestId('codex-gremlin-toggle-fog-clue'));
        expect(screen.queryAllByTestId(/^codex-gremlin-practice-/)).toHaveLength(0);
    });

    test('the practice button is a >= 44px target that passes the Gremlin id and its objective ids, and never closes the modal', () => {
        const onPracticeGremlin = jest.fn();
        const { onClose } = renderModal({ onPracticeGremlin });

        const practiceButtons = screen.getAllByTestId(/^codex-gremlin-practice-/);
        expect(practiceButtons).toHaveLength(GREMLINS.length);
        const practice = screen.getByTestId('codex-gremlin-practice-fog-clue');
        expect(practice.tagName).toBe('BUTTON');
        expect(practice).toHaveTextContent(translations.en.codex.practiceGremlin);
        expect(practice.className).toContain('min-h-[44px]');

        fireEvent.click(practice);

        expect(onPracticeGremlin).toHaveBeenCalledTimes(1);
        expect(onPracticeGremlin).toHaveBeenCalledWith('fog-clue', ['reading_detail', 'reading_inference']);
        // The callback receives a copy, never a live reference into the static Gremlin registry.
        expect(onPracticeGremlin.mock.calls[0][1]).not.toBe(gremlinById('fog-clue').objectiveIds);
        expect(onClose).not.toHaveBeenCalled();

        // An uncaught Gremlin (not in richCodex) still offers practice with its own objectives.
        fireEvent.click(screen.getByTestId('codex-gremlin-practice-clock-thief'));
        expect(onPracticeGremlin).toHaveBeenLastCalledWith('clock-thief', ['past_tense_basic']);
    });

    test('keeps the playbook reveal reduced-motion safe', () => {
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        renderModal();
        const toggle = screen.getByTestId('codex-gremlin-toggle-clock-thief');

        fireEvent.click(toggle);

        // The reveal is instant: the playbook opens on the very click with no animation dependency.
        expect(screen.getByTestId('codex-gremlin-playbook-clock-thief')).not.toHaveAttribute('hidden');
        // The chevron flips without a transition when the learner prefers reduced motion.
        const chevron = toggle.querySelectorAll('svg')[toggle.querySelectorAll('svg').length - 1];
        expect(chevron).toHaveClass('rotate-180');
        expect(chevron).not.toHaveClass('duration-200');
    });

    test('animates only the chevron, never the content, when motion is allowed', () => {
        renderModal();
        const toggle = screen.getByTestId('codex-gremlin-toggle-clock-thief');
        const chevron = toggle.querySelectorAll('svg')[toggle.querySelectorAll('svg').length - 1];
        expect(chevron).toHaveClass('transition-transform');
        expect(chevron).not.toHaveClass('rotate-180');

        fireEvent.click(toggle);
        expect(chevron).toHaveClass('rotate-180');
    });
});
