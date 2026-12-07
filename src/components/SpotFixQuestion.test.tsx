import { fireEvent, render, screen } from '@testing-library/react';
import { SpotFixQuestion } from './SpotFixQuestion';
import { translations } from '@/lib/translations';
import type { SpotFixPayload } from '@/lib/data/questionInteractions';

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn()
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };

const payload: SpotFixPayload = {
    kind: 'spot-fix',
    tokens: ['Yesterday', 'Mia', 'visit', 'the', 'library', '.'],
    bugIndex: 2,
    correctFix: 'visited',
    fixOptions: ['visited', 'visits', 'visit'],
    clueIndex: 0,
    gremlinId: 'clock-thief'
};

function renderComponent(overrides: Partial<Parameters<typeof SpotFixQuestion>[0]> = {}) {
    const onAnswer = jest.fn();
    const utils = render(
        <SpotFixQuestion
            payload={payload}
            t={translations.en}
            supportLevel={1}
            showResult={false}
            isCorrect={false}
            onAnswer={onAnswer}
            {...overrides}
        />
    );
    return { ...utils, onAnswer };
}

describe('SpotFixQuestion', () => {
    beforeEach(() => {
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    test('step 1 renders every token as a keyboard-operable button and hides the fix options until the bug is caught', () => {
        renderComponent();

        payload.tokens.forEach((token, index) => {
            const chip = screen.getByTestId(`spot-token-${index}`);
            expect(chip.tagName).toBe('BUTTON');
            expect(chip).toHaveAttribute('type', 'button');
            expect(chip).toHaveTextContent(token);
            expect(chip).not.toBeDisabled();
        });
        expect(screen.getByRole('group', { name: "Spot the Gremlin's bug" })).toBeInTheDocument();
        expect(screen.queryByTestId('spot-fix-options')).not.toBeInTheDocument();
        expect(screen.getByTestId('spot-fix')).toHaveAttribute('data-gremlin-id', 'clock-thief');
        expect(screen.getByText('Gremlin: Clock-Thief Gremlin')).toBeInTheDocument();
        // No clue badge without high support.
        expect(screen.queryByTestId('spot-clue-0')).not.toBeInTheDocument();
    });

    test('shows a friendly clue badge on the cue word only at support level 2', () => {
        renderComponent({ supportLevel: 2 });
        expect(screen.getByTestId('spot-clue-0')).toHaveTextContent('Clue!');
        expect(screen.queryByTestId('spot-clue-1')).not.toBeInTheDocument();
    });

    test('hides the clue badge when the payload has no clue index', () => {
        renderComponent({ payload: { ...payload, clueIndex: undefined }, supportLevel: 2 });
        expect(screen.queryByText('Clue!')).not.toBeInTheDocument();
    });

    test('tapping a correct-looking token gives warm feedback without opening the fix step or reporting an answer', () => {
        const { onAnswer } = renderComponent();

        fireEvent.click(screen.getByTestId('spot-token-1'));

        expect(screen.getByTestId('spot-feedback')).toHaveTextContent('That word looks fine! Check the verb or cue word.');
        expect(screen.queryByTestId('spot-fix-options')).not.toBeInTheDocument();
        expect(screen.getByTestId('spot-token-1').className).toContain('line-through');
        expect(onAnswer).not.toHaveBeenCalled();
    });

    test('tapping the buggy token opens the fix step and removes the token chips', () => {
        const { onAnswer } = renderComponent();

        fireEvent.click(screen.getByTestId('spot-token-2'));

        expect(screen.getByTestId('spot-feedback')).toHaveTextContent('Got it! Now fix the bug.');
        expect(screen.getByTestId('spot-fix-options')).toBeInTheDocument();
        expect(screen.queryByTestId('spot-token-0')).not.toBeInTheDocument();
        ['visited', 'visits', 'visit'].forEach((option) => {
            const button = screen.getByTestId(`spot-option-${option}`);
            expect(button.tagName).toBe('BUTTON');
            expect(button).toHaveTextContent(option);
        });
        expect(onAnswer).not.toHaveBeenCalled();
    });

    test('choosing the correct fix reports correct=true with the chosen text', () => {
        const { onAnswer } = renderComponent();
        fireEvent.click(screen.getByTestId('spot-token-2'));
        fireEvent.click(screen.getByTestId('spot-option-visited'));

        expect(onAnswer).toHaveBeenCalledTimes(1);
        expect(onAnswer).toHaveBeenCalledWith(true, 'visited');
    });

    test('choosing a wrong fix reports correct=false with the chosen text and locks the options', () => {
        const { onAnswer } = renderComponent();
        fireEvent.click(screen.getByTestId('spot-token-2'));
        fireEvent.click(screen.getByTestId('spot-option-visits'));
        fireEvent.click(screen.getByTestId('spot-option-visit'));

        expect(onAnswer).toHaveBeenCalledTimes(1);
        expect(onAnswer).toHaveBeenCalledWith(false, 'visits');
        expect(screen.getByTestId('spot-option-visit')).toBeDisabled();
    });

    test('matches the correct fix case-insensitively', () => {
        const { onAnswer } = renderComponent({ payload: { ...payload, fixOptions: ['Visited', 'visits', 'visit'] } });
        fireEvent.click(screen.getByTestId('spot-token-2'));
        fireEvent.click(screen.getByTestId('spot-option-Visited'));

        expect(onAnswer).toHaveBeenCalledWith(true, 'Visited');
    });

    test('the result state shows the corrected sentence with the fix highlighted and the clue underlined', () => {
        renderComponent({ showResult: true, isCorrect: true });

        expect(screen.getByTestId('spot-result')).toBeInTheDocument();
        expect(screen.getByTestId('spot-fixed-token')).toHaveTextContent('visited');
        expect(screen.getByTestId('spot-result-clue-0')).toHaveTextContent('Yesterday');
        expect(screen.getByTestId('spot-result-clue-0').className).toContain('underline');
        expect(screen.queryByText('visit', { exact: true })).not.toBeInTheDocument();
        expect(screen.queryByTestId('spot-your-fix')).not.toBeInTheDocument();
        expect(screen.getByTestId('spot-feedback')).toHaveTextContent('Correct fix');
    });

    test('a wrong result also names the learner fix next to the correct one', () => {
        renderComponent({ showResult: true, isCorrect: false });

        expect(screen.getByTestId('spot-fixed-token')).toHaveTextContent('visited');
    });

    test('a wrong result from a live attempt shows both fixes and disables further answers', () => {
        const { onAnswer } = renderComponent();
        fireEvent.click(screen.getByTestId('spot-token-2'));
        fireEvent.click(screen.getByTestId('spot-option-visits'));

        expect(onAnswer).toHaveBeenCalledTimes(1);
        // The options stay locked after answering even before the store flips to the result state.
        expect(screen.getByTestId('spot-option-visited')).toBeDisabled();
    });

    test('strikes through, disables, and labels fix options crossed out by the Strategy Pouch (case-insensitive), leaving the correct fix selectable', () => {
        // Different casing and padding than the authored `visits`: still the same option.
        const { onAnswer } = renderComponent({ eliminatedOptions: ['  VISITS '] });
        fireEvent.click(screen.getByTestId('spot-token-2'));

        const eliminated = screen.getByTestId('spot-option-visits');
        expect(eliminated).toHaveAttribute('data-eliminated', 'true');
        expect(eliminated).toBeDisabled();
        // The strike-through marks the option text only; the text label beside it stays readable.
        const struckText = eliminated.querySelector('.line-through');
        expect(struckText).not.toBeNull();
        expect(struckText).toHaveTextContent('visits');
        expect(eliminated).toHaveTextContent('Eliminated');
        fireEvent.click(eliminated);
        expect(onAnswer).not.toHaveBeenCalled();

        for (const option of ['visited', 'visit']) {
            const button = screen.getByTestId(`spot-option-${option}`);
            expect(button).not.toHaveAttribute('data-eliminated');
            expect(button).not.toBeDisabled();
            expect(button).not.toHaveTextContent('Eliminated');
        }
        fireEvent.click(screen.getByTestId('spot-option-visited'));
        expect(onAnswer).toHaveBeenCalledWith(true, 'visited');
    });

    test('labels crossed-out fix options in Chinese for zh learners', () => {
        render(
            <SpotFixQuestion
                payload={payload}
                t={translations.zh as unknown as (typeof translations)['en']}
                language="zh"
                supportLevel={1}
                showResult={false}
                isCorrect={false}
                eliminatedOptions={['visits']}
                onAnswer={jest.fn()}
            />
        );
        fireEvent.click(screen.getByTestId('spot-token-2'));
        expect(screen.getByTestId('spot-option-visits')).toHaveTextContent('已排除');
    });

    test('ignores token taps once the result is shown', () => {
        renderComponent({ showResult: true });
        expect(screen.queryByTestId('spot-token-1')).not.toBeInTheDocument();
    });

    test('renders Chinese copy for zh learners', () => {
        render(
            <SpotFixQuestion
                payload={payload}
                t={translations.zh as unknown as (typeof translations)['en']}
                language="zh"
                supportLevel={2}
                showResult={false}
                isCorrect={false}
                onAnswer={jest.fn()}
            />
        );
        expect(screen.getByText('找出捣蛋鬼留下的漏洞')).toBeInTheDocument();
        expect(screen.getByText('捣蛋鬼: 时光偷词怪')).toBeInTheDocument();
        expect(screen.getByTestId('spot-clue-0')).toHaveTextContent('线索！');
        fireEvent.click(screen.getByTestId('spot-token-4'));
        expect(screen.getByTestId('spot-feedback')).toHaveTextContent('这个词没问题哦，再看看动词或线索词！');
    });

    test('exposes reduced-motion state for decorative animations', () => {
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        renderComponent({ showResult: true, isCorrect: true });
        expect(screen.getByTestId('spot-fix')).toHaveAttribute('data-reduced-motion', 'true');
    });

    test('resets to step 1 when the sentence changes', () => {
        const { rerender } = renderComponent();
        fireEvent.click(screen.getByTestId('spot-token-2'));
        expect(screen.getByTestId('spot-fix-options')).toBeInTheDocument();

        rerender(
            <SpotFixQuestion
                payload={{ ...payload, tokens: ['Every', 'day', 'Leo', 'read', 'comics', '.'], bugIndex: 3, correctFix: 'reads', fixOptions: ['reads', 'read'], clueIndex: undefined, gremlinId: 'echo-skip' }}
                t={translations.en}
                supportLevel={1}
                showResult={false}
                isCorrect={false}
                onAnswer={jest.fn()}
            />
        );

        expect(screen.queryByTestId('spot-fix-options')).not.toBeInTheDocument();
        expect(screen.getByTestId('spot-token-3')).toBeInTheDocument();
    });
});
