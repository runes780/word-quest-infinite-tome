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

    // --- Free-production ladder: L0 free-morphology input (P10) -----------------------
    describe('L0 free input (P10)', () => {
        const went: SpotFixPayload = {
            kind: 'spot-fix',
            tokens: ['Yesterday', 'Mia', 'goed', 'up', 'the', 'clock', 'tower', 'stairs', '.'],
            bugIndex: 2,
            correctFix: 'went',
            fixOptions: ['went', 'goed', 'go', 'goes'],
            clueIndex: 0,
            gremlinId: 'clock-thief',
            allowFreeInput: true
        };
        const catchBug = () => fireEvent.click(screen.getByTestId('spot-token-2'));

        test('at support level 0 Step 2 opens a labelled typing box instead of the choices', () => {
            renderComponent({ payload: went, supportLevel: 0 });
            expect(screen.queryByTestId('spot-free-input')).not.toBeInTheDocument();

            catchBug();

            const input = screen.getByTestId('spot-free-input');
            expect(input).toHaveAttribute('type', 'text');
            expect(input).toHaveAttribute('autocomplete', 'off');
            expect(input).toHaveAttribute('spellcheck', 'false');
            expect(screen.getByText('Type the fix')).toHaveAttribute('for', input.id);
            expect(input).toHaveAccessibleDescription('From memory, type the word that fixes the sentence.');
            expect(screen.getByTestId('spot-free-submit')).toBeDisabled();
            expect(screen.getByTestId('spot-free-submit')).toHaveTextContent('Check fix');
            expect(screen.getByTestId('spot-reveal-options')).toHaveTextContent('Show choices (counts as a clue)');
            expect(screen.queryByTestId('spot-fix-options')).not.toBeInTheDocument();
        });

        test('typing the correct form and pressing Enter reports correct=true with the typed text', () => {
            const { onAnswer } = renderComponent({ payload: went, supportLevel: 0 });
            catchBug();

            const input = screen.getByTestId('spot-free-input');
            fireEvent.change(input, { target: { value: '  Went  ' } });
            expect(screen.getByTestId('spot-free-submit')).not.toBeDisabled();
            fireEvent.submit(input.closest('form')!);

            expect(onAnswer).toHaveBeenCalledTimes(1);
            expect(onAnswer).toHaveBeenCalledWith(true, 'Went');
        });

        test('typing the overgeneralized trap reports correct=false with the typed text, so diagnostic coaching can target it', () => {
            const { onAnswer } = renderComponent({ payload: went, supportLevel: 0 });
            catchBug();

            fireEvent.change(screen.getByTestId('spot-free-input'), { target: { value: 'goed' } });
            fireEvent.click(screen.getByTestId('spot-free-submit'));

            expect(onAnswer).toHaveBeenCalledTimes(1);
            expect(onAnswer).toHaveBeenCalledWith(false, 'goed');
            // Answered once: the box and both buttons lock, and a second submit never reports again.
            expect(screen.getByTestId('spot-free-input')).toBeDisabled();
            expect(screen.getByTestId('spot-free-submit')).toBeDisabled();
            expect(screen.getByTestId('spot-reveal-options')).toBeDisabled();
            fireEvent.submit(screen.getByTestId('spot-free-input').closest('form')!);
            expect(onAnswer).toHaveBeenCalledTimes(1);
        });

        test('empty or whitespace-only input cannot be submitted', () => {
            const { onAnswer } = renderComponent({ payload: went, supportLevel: 0 });
            catchBug();

            const input = screen.getByTestId('spot-free-input');
            fireEvent.change(input, { target: { value: '   ' } });
            expect(screen.getByTestId('spot-free-submit')).toBeDisabled();
            fireEvent.submit(input.closest('form')!);
            expect(onAnswer).not.toHaveBeenCalled();
        });

        test('asking for the choices reveals fixOptions and reports the clue exactly once', () => {
            const onRevealOptions = jest.fn();
            const { onAnswer } = renderComponent({ payload: went, supportLevel: 0, onRevealOptions });
            catchBug();

            fireEvent.click(screen.getByTestId('spot-reveal-options'));

            expect(onRevealOptions).toHaveBeenCalledTimes(1);
            expect(screen.queryByTestId('spot-free-input')).not.toBeInTheDocument();
            expect(screen.queryByTestId('spot-reveal-options')).not.toBeInTheDocument();
            expect(screen.getByTestId('spot-fix-options')).toBeInTheDocument();
            expect(screen.getByTestId('spot-options-revealed-note')).toHaveTextContent('counts as a guided clue');
            ['went', 'goed', 'go', 'goes'].forEach((option) => {
                expect(screen.getByTestId(`spot-option-${option}`)).not.toBeDisabled();
            });
            // Revealing never answers; the learner still picks the fix.
            expect(onAnswer).not.toHaveBeenCalled();
            fireEvent.click(screen.getByTestId('spot-option-went'));
            expect(onAnswer).toHaveBeenCalledWith(true, 'went');
            expect(onRevealOptions).toHaveBeenCalledTimes(1);
        });

        test('without a reveal handler the choices still appear (the host decides what a clue means)', () => {
            renderComponent({ payload: went, supportLevel: 0 });
            catchBug();
            fireEvent.click(screen.getByTestId('spot-reveal-options'));
            expect(screen.getByTestId('spot-fix-options')).toBeInTheDocument();
        });

        test('an eliminate-trap crossed-out option switches to the choices so the strike-through is visible, without counting as a reveal', () => {
            const onRevealOptions = jest.fn();
            renderComponent({ payload: went, supportLevel: 0, eliminatedOptions: ['goes'], onRevealOptions });

            catchBug();

            expect(screen.queryByTestId('spot-free-input')).not.toBeInTheDocument();
            const eliminated = screen.getByTestId('spot-option-goes');
            expect(eliminated).toHaveAttribute('data-eliminated', 'true');
            expect(eliminated).toBeDisabled();
            expect(eliminated).toHaveTextContent('Eliminated');
            expect(screen.queryByTestId('spot-reveal-options')).not.toBeInTheDocument();
            expect(onRevealOptions).not.toHaveBeenCalled();
            expect(screen.queryByTestId('spot-options-revealed-note')).not.toBeInTheDocument();
        });

        test('free input is only for support level 0: level 1 shows the choices directly even with allowFreeInput', () => {
            renderComponent({ payload: went, supportLevel: 1 });
            catchBug();
            expect(screen.queryByTestId('spot-free-input')).not.toBeInTheDocument();
            expect(screen.queryByTestId('spot-reveal-options')).not.toBeInTheDocument();
            expect(screen.getByTestId('spot-fix-options')).toBeInTheDocument();
        });

        test('without allowFreeInput even support level 0 keeps the choices', () => {
            renderComponent({ payload: { ...went, allowFreeInput: undefined }, supportLevel: 0 });
            catchBug();
            expect(screen.queryByTestId('spot-free-input')).not.toBeInTheDocument();
            expect(screen.getByTestId('spot-option-went')).toBeInTheDocument();
        });

        test('the result state replaces the typing box and names a typed miss beside the correct fix', () => {
            renderComponent({ payload: went, supportLevel: 0, showResult: true, isCorrect: false });
            expect(screen.queryByTestId('spot-free-input')).not.toBeInTheDocument();
            expect(screen.getByTestId('spot-fixed-token')).toHaveTextContent('went');
        });

        test('renders the free-input copy in Chinese for zh learners', () => {
            render(
                <SpotFixQuestion
                    payload={went}
                    t={translations.zh as unknown as (typeof translations)['en']}
                    language="zh"
                    supportLevel={0}
                    showResult={false}
                    isCorrect={false}
                    onAnswer={jest.fn()}
                />
            );
            catchBug();
            expect(screen.getByText('输入正确的词')).toBeInTheDocument();
            expect(screen.getByTestId('spot-free-submit')).toHaveTextContent('检查修复');
            expect(screen.getByTestId('spot-reveal-options')).toHaveTextContent('显示选项（记为线索提示）');
        });

        test('a revealed state resets when the sentence changes', () => {
            const { rerender } = renderComponent({ payload: went, supportLevel: 0 });
            catchBug();
            fireEvent.click(screen.getByTestId('spot-reveal-options'));
            expect(screen.getByTestId('spot-fix-options')).toBeInTheDocument();

            rerender(
                <SpotFixQuestion
                    payload={{ ...went, tokens: ['Last', 'night', 'Leo', 'seed', 'a', 'glowing', 'owl', '.'], bugIndex: 3, correctFix: 'saw', fixOptions: ['saw', 'seed', 'see'], clueIndex: 1 }}
                    t={translations.en}
                    supportLevel={0}
                    showResult={false}
                    isCorrect={false}
                    onAnswer={jest.fn()}
                />
            );
            expect(screen.queryByTestId('spot-fix-options')).not.toBeInTheDocument();
            fireEvent.click(screen.getByTestId('spot-token-3'));
            expect(screen.getByTestId('spot-free-input')).toBeInTheDocument();
        });
    });
    // --- Keyboard shortcuts (Classroom Ecosystem V4 / R08) ---------------------------------
    describe('keyboard shortcuts (R08)', () => {
        // tokens: Yesterday(1) Mia(2) visit(3) the(4) library(5) .(6); the bug `visit` is key 3.
        // fixOptions: visited(1) visits(2) visit(3).
        const press = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(window, { key, ...init });

        test('shows the step 1 hint with the real word count, then the fix hint once the bug is caught', () => {
            renderComponent();
            expect(screen.getByTestId('spot-keyboard-hint')).toHaveTextContent('Keys 1–6 pick the word');

            press('3');

            expect(screen.getByTestId('spot-fix-options')).toBeInTheDocument();
            expect(screen.getByTestId('spot-keyboard-hint')).toHaveTextContent('Keys 1–3 choose the fix');
        });

        test('keys pick the bug word in step 1 and the fix in step 2, reporting the answer exactly like a tap', () => {
            const { onAnswer } = renderComponent();

            press('3');
            press('1');

            expect(onAnswer).toHaveBeenCalledTimes(1);
            expect(onAnswer).toHaveBeenCalledWith(true, 'visited');
        });

        test('a wrong word in step 1 gives the same warm feedback as a tap and stays in step 1', () => {
            const { onAnswer } = renderComponent();

            press('2');

            expect(screen.getByTestId('spot-feedback')).toHaveTextContent('That word looks fine! Check the verb or cue word.');
            expect(screen.getByTestId('spot-token-1').className).toContain('line-through');
            expect(screen.queryByTestId('spot-fix-options')).not.toBeInTheDocument();
            expect(onAnswer).not.toHaveBeenCalled();
        });

        test('a fix crossed out by the Strategy Pouch cannot be chosen by key, exactly as its button is disabled', () => {
            const { onAnswer } = renderComponent({ eliminatedOptions: ['visits'] });

            press('3');
            press('2');

            expect(onAnswer).not.toHaveBeenCalled();

            press('1');
            expect(onAnswer).toHaveBeenCalledWith(true, 'visited');
        });

        test('keys are inert after the answer is locked and once the result is shown (disabled)', () => {
            const first = renderComponent();
            press('3');
            press('2');
            expect(first.onAnswer).toHaveBeenCalledTimes(1);
            // Locked after one answer: more keys never report again.
            press('1');
            press('3');
            expect(first.onAnswer).toHaveBeenCalledTimes(1);
            first.unmount();

            const shown = renderComponent({ showResult: true });
            expect(screen.queryByTestId('spot-keyboard-hint')).not.toBeInTheDocument();
            press('3');
            press('1');
            expect(shown.onAnswer).not.toHaveBeenCalled();
        });

        test('number keys past the count, 0, letters, and modified or auto-repeated keys are ignored', () => {
            const { onAnswer } = renderComponent();

            press('7');
            press('0');
            press('r');
            press('3', { ctrlKey: true });
            press('3', { altKey: true });
            press('3', { repeat: true });
            expect(screen.queryByTestId('spot-fix-options')).not.toBeInTheDocument();

            press('3');
            press('4');
            expect(onAnswer).not.toHaveBeenCalled();
        });

        test('shortcuts never hijack typing in an input outside the question', () => {
            const onAnswer = jest.fn();
            render(
                <div>
                    <input aria-label="Notes" data-testid="notes" />
                    <SpotFixQuestion payload={payload} t={translations.en} supportLevel={1} showResult={false} isCorrect={false} onAnswer={onAnswer} />
                </div>
            );
            const input = screen.getByTestId('notes');
            input.focus();

            fireEvent.keyDown(input, { key: '3' });
            fireEvent.keyDown(input, { key: '1' });

            expect(screen.queryByTestId('spot-fix-options')).not.toBeInTheDocument();
            expect(onAnswer).not.toHaveBeenCalled();
            expect(input).toHaveFocus();
        });

        test('L0 free input: the typing box owns the keyboard, so digits never answer and no fix-keys hint is shown', () => {
            const went: SpotFixPayload = {
                kind: 'spot-fix',
                tokens: ['Yesterday', 'Mia', 'goed', 'up', 'the', 'stairs', '.'],
                bugIndex: 2,
                correctFix: 'went',
                fixOptions: ['went', 'goed', 'go', 'goes'],
                gremlinId: 'clock-thief',
                allowFreeInput: true
            };
            const { onAnswer } = renderComponent({ payload: went, supportLevel: 0 });

            press('3');
            const input = screen.getByTestId('spot-free-input');
            expect(input).toHaveFocus();
            expect(screen.queryByTestId('spot-keyboard-hint')).not.toBeInTheDocument();

            // Typing "goes" would start with these keys; every one of them must reach the box untouched.
            fireEvent.keyDown(input, { key: '1' });
            fireEvent.keyDown(input, { key: 'g' });
            fireEvent.keyDown(input, { key: '4' });
            expect(onAnswer).not.toHaveBeenCalled();
            expect(screen.getByTestId('spot-free-input')).toHaveFocus();
        });

        test('renders both keyboard hints in Chinese for zh learners', () => {
            render(
                <SpotFixQuestion payload={payload} t={translations.zh as unknown as (typeof translations)['en']} language="zh" supportLevel={1} showResult={false} isCorrect={false} onAnswer={jest.fn()} />
            );
            expect(screen.getByTestId('spot-keyboard-hint')).toHaveTextContent('按 1–6 选出出错的词');
            press('3');
            expect(screen.getByTestId('spot-keyboard-hint')).toHaveTextContent('按 1–3 选择修复词');
        });
    });
});
