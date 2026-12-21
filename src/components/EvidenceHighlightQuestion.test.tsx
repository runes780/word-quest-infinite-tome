import { fireEvent, render, screen } from '@testing-library/react';
import { EvidenceHighlightQuestion } from './EvidenceHighlightQuestion';
import { translations } from '@/lib/translations';
import type { EvidenceHighlightPayload } from '@/lib/data/questionInteractions';

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn()
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };

const payload: EvidenceHighlightPayload = {
    kind: 'evidence-highlight',
    passageSegments: ['Dark clouds filled the sky.', 'so Mia took an umbrella.', 'The street stayed dry.'],
    evidenceIndices: [1],
    scaffoldCandidateIndices: [0, 1],
    followUpPrompt: 'What clue told you it might rain?'
};

const Choices = ({ onPick }: { onPick: (index: number) => void }) => (
    <div data-testid="choices">
        {['It may rain.', 'It is lunchtime.', 'The bag is empty.', 'The room is warm.'].map((option, index) => (
            <button key={option} type="button" onClick={() => onPick(index)}>{option}</button>
        ))}
    </div>
);

function renderComponent(overrides: Partial<Parameters<typeof EvidenceHighlightQuestion>[0]> = {}) {
    const onRevealClue = jest.fn();
    const onPick = jest.fn();
    const utils = render(
        <EvidenceHighlightQuestion
            payload={payload}
            t={translations.en}
            supportLevel={1}
            showResult={false}
            showHint={false}
            onRevealClue={onRevealClue}
            {...overrides}
        >
            <Choices onPick={onPick} />
        </EvidenceHighlightQuestion>
    );
    return { ...utils, onRevealClue, onPick };
}

describe('EvidenceHighlightQuestion', () => {
    beforeEach(() => {
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    test('renders every passage segment as a keyboard-operable toggle button and hides choices until a clue is found', () => {
        renderComponent();

        payload.passageSegments.forEach((segment, index) => {
            const chip = screen.getByTestId(`evidence-segment-${index}`);
            expect(chip.tagName).toBe('BUTTON');
            expect(chip).toHaveAttribute('type', 'button');
            expect(chip).toHaveAttribute('aria-pressed', 'false');
            expect(chip).toHaveTextContent(segment);
            expect(chip).not.toBeDisabled();
        });
        expect(screen.getByRole('group', { name: 'Find the clue in the story' })).toBeInTheDocument();
        expect(screen.queryByTestId('choices')).not.toBeInTheDocument();
        expect(screen.getByTestId('evidence-reveal')).toBeInTheDocument();
    });

    test('marks scaffold candidates with a dashed badge that carries text, not colour alone', () => {
        renderComponent({ supportLevel: 2 });

        expect(screen.getByTestId('evidence-candidate-0')).toHaveTextContent('Possible clue');
        expect(screen.getByTestId('evidence-candidate-1')).toHaveTextContent('Possible clue');
        expect(screen.queryByTestId('evidence-candidate-2')).not.toBeInTheDocument();
        expect(screen.getByTestId('evidence-segment-0').className).toContain('border-dashed');
    });

    test('does not show scaffold candidates below support level 2', () => {
        renderComponent({ supportLevel: 1 });
        expect(screen.queryByTestId('evidence-candidate-0')).not.toBeInTheDocument();
        expect(screen.queryByTestId('evidence-candidate-1')).not.toBeInTheDocument();
    });

    test('a non-clue tap gives gentle feedback without unlocking choices or calling back', () => {
        const { onRevealClue } = renderComponent();

        fireEvent.click(screen.getByTestId('evidence-segment-2'));

        expect(screen.getByTestId('evidence-feedback')).toHaveTextContent('Try looking for a clue word in the story!');
        expect(screen.getByTestId('evidence-segment-2')).toHaveAttribute('aria-pressed', 'false');
        expect(screen.queryByTestId('choices')).not.toBeInTheDocument();
        expect(onRevealClue).not.toHaveBeenCalled();
    });

    test('finding the proof clue verifies it with a check badge, unlocks the choices, and lets the learner answer through them', () => {
        const { onPick } = renderComponent();

        fireEvent.click(screen.getByTestId('evidence-segment-1'));

        expect(screen.getByTestId('evidence-segment-1')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByTestId('evidence-verified-1')).toHaveTextContent('Clue found');
        expect(screen.getByTestId('evidence-feedback')).toHaveTextContent('Nice catch!');
        expect(screen.queryByTestId('evidence-reveal')).not.toBeInTheDocument();
        expect(screen.getByTestId('choices')).toBeInTheDocument();

        fireEvent.click(screen.getByText('It may rain.'));
        expect(onPick).toHaveBeenCalledWith(0);
    });

    test('asking to see the clue reveals the proof, unlocks the choices, and forwards the hint request exactly once', () => {
        const { onRevealClue } = renderComponent();

        const reveal = screen.getByTestId('evidence-reveal');
        fireEvent.click(reveal);
        fireEvent.click(reveal);

        expect(onRevealClue).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('evidence-segment-1')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByTestId('evidence-feedback')).toHaveTextContent('Here is the proof sentence.');
        expect(screen.getByTestId('choices')).toBeInTheDocument();
    });

    test('does not forward a second hint request when the hint is already visible', () => {
        const { onRevealClue } = renderComponent({ showHint: true });

        fireEvent.click(screen.getByTestId('evidence-reveal'));

        expect(onRevealClue).not.toHaveBeenCalled();
        expect(screen.getByTestId('choices')).toBeInTheDocument();
    });

    test('the result state highlights every proof segment, disables the chips, and keeps the choices visible', () => {
        const multiProof: EvidenceHighlightPayload = {
            ...payload,
            evidenceIndices: [0, 1],
            scaffoldCandidateIndices: undefined
        };
        renderComponent({ payload: multiProof, showResult: true });

        expect(screen.getByTestId('evidence-segment-0')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByTestId('evidence-segment-1')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByTestId('evidence-segment-2')).toHaveAttribute('aria-pressed', 'false');
        expect(screen.getByTestId('evidence-segment-0')).toBeDisabled();
        expect(screen.getByTestId('evidence-feedback')).toHaveTextContent('Proof from the story');
        expect(screen.getByTestId('choices')).toBeInTheDocument();
        expect(screen.queryByTestId('evidence-reveal')).not.toBeInTheDocument();
    });

    test('segments cannot be toggled after the result is shown', () => {
        renderComponent({ showResult: true });
        fireEvent.click(screen.getByTestId('evidence-segment-2'));
        expect(screen.getByTestId('evidence-segment-2')).toHaveAttribute('aria-pressed', 'false');
    });

    test('reports progress when several proof clues exist', () => {
        const multiProof: EvidenceHighlightPayload = { ...payload, evidenceIndices: [0, 1] };
        renderComponent({ payload: multiProof });
        expect(screen.getByTestId('evidence-feedback')).toHaveTextContent('0 of 2 clues found');
        fireEvent.click(screen.getByTestId('evidence-segment-0'));
        expect(screen.getByTestId('evidence-feedback')).toHaveTextContent('1 of 2 clues found');
    });

    test('renders Chinese copy for zh learners', () => {
        render(
            <EvidenceHighlightQuestion
                payload={payload}
                t={translations.zh as unknown as (typeof translations)['en']}
                supportLevel={2}
                showResult={false}
                showHint={false}
                onRevealClue={jest.fn()}
            >
                <div />
            </EvidenceHighlightQuestion>
        );
        expect(screen.getByText('在故事里找到线索')).toBeInTheDocument();
        expect(screen.getByTestId('evidence-candidate-0')).toHaveTextContent('可能是线索');
        fireEvent.click(screen.getByTestId('evidence-segment-2'));
        expect(screen.getByTestId('evidence-feedback')).toHaveTextContent('再看看故事里哪个词给了提示！');
    });

    test('exposes reduced-motion state so decorative badge animation can be switched off', () => {
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        renderComponent();
        expect(screen.getByTestId('evidence-highlight')).toHaveAttribute('data-reduced-motion', 'true');
    });

    test('resets discovery progress when the passage changes', () => {
        const { rerender } = renderComponent();
        fireEvent.click(screen.getByTestId('evidence-segment-1'));
        expect(screen.getByTestId('evidence-segment-1')).toHaveAttribute('aria-pressed', 'true');

        const nextPassage: EvidenceHighlightPayload = {
            ...payload,
            passageSegments: ['Ava heard thunder.', 'She packed an umbrella.', 'The sky stayed bright.'],
            evidenceIndices: [1]
        };
        rerender(
            <EvidenceHighlightQuestion
                payload={nextPassage}
                t={translations.en}
                supportLevel={1}
                showResult={false}
                showHint={false}
                onRevealClue={jest.fn()}
            >
                <div />
            </EvidenceHighlightQuestion>
        );

        expect(screen.getByTestId('evidence-segment-1')).toHaveAttribute('aria-pressed', 'false');
        expect(screen.queryByTestId('choices')).not.toBeInTheDocument();
    });
    // --- Keyboard shortcuts (Classroom Ecosystem V4 / R08) ---------------------------------
    // Number row keys are 1-based: key `index + 1` reaches sentence `index`. In this payload sentence 1
    // (`so Mia took an umbrella.`) is the proof and sentences 0 and 2 are not.
    describe('keyboard shortcuts (R08)', () => {
        const keyFor = (index: number) => String(index + 1);
        const press = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(window, { key, ...init });
        const segment = (index: number) => screen.getByTestId(`evidence-segment-${index}`);

        test('shows a subtle, localized hint that names the real number of sentences', () => {
            renderComponent();
            expect(screen.getByTestId('evidence-keyboard-hint')).toHaveTextContent('Keys 1–3 select a sentence · Enter to confirm');
            expect(screen.getByTestId('evidence-keyboard-hint').className).toContain('text-xs');
        });

        test('a number key selects that sentence (focus ring + marker) without evaluating it, and Enter confirms it like a tap', () => {
            renderComponent();

            press(keyFor(2));

            expect(segment(2)).toHaveAttribute('data-keyboard-selected', 'true');
            expect(segment(2)).toHaveFocus();
            // Selecting is not answering: nothing is verified, no feedback changes, no hint is spent.
            expect(segment(2)).toHaveAttribute('aria-pressed', 'false');
            expect(screen.getByTestId('evidence-feedback')).toHaveTextContent('Tap the sentence that proves the answer.');
            expect(screen.queryByTestId('choices')).not.toBeInTheDocument();

            fireEvent.keyDown(segment(2), { key: 'Enter' });

            expect(segment(2)).not.toHaveAttribute('data-keyboard-selected');
            expect(screen.getByTestId('evidence-feedback')).toHaveTextContent('Try looking for a clue word in the story!');
            expect(screen.queryByTestId('choices')).not.toBeInTheDocument();
        });

        test('selecting the proof sentence and pressing Enter verifies it and unlocks the choices; Enter never spends the hint', () => {
            const { onRevealClue, onPick } = renderComponent();

            press(keyFor(1));
            expect(segment(1)).toHaveFocus();
            fireEvent.keyDown(segment(1), { key: 'Enter' });

            expect(segment(1)).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId('evidence-verified-1')).toHaveTextContent('Clue found');
            expect(screen.getByTestId('choices')).toBeInTheDocument();
            expect(onRevealClue).not.toHaveBeenCalled();

            // The confirmed selection is spent: a second Enter does nothing new.
            fireEvent.keyDown(window, { key: 'Enter' });
            expect(screen.queryByTestId('evidence-reveal')).not.toBeInTheDocument();
            expect(onRevealClue).not.toHaveBeenCalled();

            fireEvent.click(screen.getByText('It may rain.'));
            expect(onPick).toHaveBeenCalledWith(0);
        });

        test('Enter also confirms from a non-interactive focus (nothing focused inside the question)', () => {
            renderComponent();
            press(keyFor(1));
            (document.activeElement as HTMLElement | null)?.blur();
            fireEvent.keyDown(document.body, { key: 'Enter' });
            expect(segment(1)).toHaveAttribute('aria-pressed', 'true');
        });

        test('Enter keeps its native meaning on another control: it never confirms the selection or reveals the clue from the reveal button', () => {
            const { onRevealClue } = renderComponent();

            press(keyFor(1));
            const reveal = screen.getByTestId('evidence-reveal');
            reveal.focus();
            fireEvent.keyDown(reveal, { key: 'Enter' });

            // Still only a selection: the reveal button's own activation is the browser's job, not the shortcut's.
            expect(segment(1)).toHaveAttribute('data-keyboard-selected', 'true');
            expect(segment(1)).toHaveAttribute('aria-pressed', 'false');
            expect(onRevealClue).not.toHaveBeenCalled();
        });

        test('a pointer tap clears the keyboard selection, so two selection models never show at once', () => {
            renderComponent();

            press(keyFor(2));
            expect(segment(2)).toHaveAttribute('data-keyboard-selected', 'true');
            fireEvent.click(segment(0));

            expect(segment(2)).not.toHaveAttribute('data-keyboard-selected');
            expect(screen.getByTestId('evidence-feedback')).toHaveTextContent('Try looking for a clue word in the story!');
        });

        test('a number key past the sentence count, 0, and letters are ignored', () => {
            renderComponent();
            press('4');
            press('0');
            press('r');
            [0, 1, 2].forEach((index) => expect(segment(index)).not.toHaveAttribute('data-keyboard-selected'));
            expect(screen.queryByTestId('choices')).not.toBeInTheDocument();
        });

        test('shortcuts never hijack typing in an input', () => {
            render(
                <div>
                    <input aria-label="Notes" data-testid="notes" />
                    <EvidenceHighlightQuestion payload={payload} t={translations.en} showResult={false} showHint={false} onRevealClue={jest.fn()}>
                        <div />
                    </EvidenceHighlightQuestion>
                </div>
            );
            const input = screen.getByTestId('notes');
            input.focus();

            fireEvent.keyDown(input, { key: keyFor(1) });
            fireEvent.keyDown(input, { key: 'Enter' });

            expect(segment(1)).not.toHaveAttribute('data-keyboard-selected');
            expect(segment(1)).toHaveAttribute('aria-pressed', 'false');
            expect(input).toHaveFocus();
        });

        test('modified keys, key auto-repeat, and IME composition are left alone', () => {
            renderComponent();

            press(keyFor(1), { ctrlKey: true });
            press(keyFor(1), { metaKey: true });
            press(keyFor(1), { altKey: true });
            press(keyFor(1), { repeat: true });
            press(keyFor(1), { isComposing: true });

            [0, 1, 2].forEach((index) => expect(segment(index)).not.toHaveAttribute('data-keyboard-selected'));
        });

        test('shortcuts are suspended while a modal dialog is open on top of the battle', () => {
            renderComponent();
            const modal = document.createElement('div');
            modal.setAttribute('role', 'dialog');
            modal.setAttribute('aria-modal', 'true');
            document.body.appendChild(modal);

            press(keyFor(1));
            expect(segment(1)).not.toHaveAttribute('data-keyboard-selected');

            modal.remove();
            press(keyFor(1));
            expect(segment(1)).toHaveAttribute('data-keyboard-selected', 'true');
        });

        test('shortcuts are inert once the result is shown (disabled) and the hint is gone', () => {
            const { onRevealClue } = renderComponent({ showResult: true });

            expect(screen.queryByTestId('evidence-keyboard-hint')).not.toBeInTheDocument();
            press(keyFor(2));
            fireEvent.keyDown(window, { key: 'Enter' });

            expect(segment(2)).toHaveAttribute('aria-pressed', 'false');
            expect(segment(2)).not.toHaveAttribute('data-keyboard-selected');
            expect(onRevealClue).not.toHaveBeenCalled();
        });

        test('the keyboard selection resets with the passage', () => {
            const { rerender } = renderComponent();
            press(keyFor(2));
            expect(segment(2)).toHaveAttribute('data-keyboard-selected', 'true');

            rerender(
                <EvidenceHighlightQuestion
                    payload={{ ...payload, passageSegments: ['Ava heard thunder.', 'She packed an umbrella.', 'The sky stayed bright.'] }}
                    t={translations.en}
                    supportLevel={1}
                    showResult={false}
                    showHint={false}
                    onRevealClue={jest.fn()}
                >
                    <div />
                </EvidenceHighlightQuestion>
            );
            expect(segment(2)).not.toHaveAttribute('data-keyboard-selected');
        });

        test('renders the keyboard hint in Chinese for zh learners', () => {
            render(
                <EvidenceHighlightQuestion payload={payload} t={translations.zh as unknown as (typeof translations)['en']} showResult={false} showHint={false} onRevealClue={jest.fn()}>
                    <div />
                </EvidenceHighlightQuestion>
            );
            expect(screen.getByTestId('evidence-keyboard-hint')).toHaveTextContent('按 1–3 选择句子 · 回车确认');
        });
    });
});
