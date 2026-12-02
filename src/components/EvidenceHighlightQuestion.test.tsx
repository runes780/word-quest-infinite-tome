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
});
