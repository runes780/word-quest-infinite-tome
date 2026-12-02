import { fireEvent, render, screen } from '@testing-library/react';
import { SentenceBuilderQuestion, joinTiles } from './SentenceBuilderQuestion';
import { translations } from '@/lib/translations';
import type { SentenceBuildPayload } from '@/lib/data/questionInteractions';

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn()
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };

const payload: SentenceBuildPayload = {
    kind: 'sentence-build',
    tiles: ['library', 'Mia', 'visited', 'the', 'Yesterday', '.'],
    correctOrder: ['Yesterday', 'Mia', 'visited', 'the', 'library', '.']
};

function renderComponent(overrides: Partial<Parameters<typeof SentenceBuilderQuestion>[0]> = {}) {
    const onAnswer = jest.fn();
    const utils = render(
        <SentenceBuilderQuestion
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

const tile = (text: string) => screen.getByTestId(`sentence-tile-${payload.tiles.indexOf(text)}`);
const place = (...texts: string[]) => texts.forEach((text) => fireEvent.click(tile(text)));

describe('SentenceBuilderQuestion', () => {
    beforeEach(() => {
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    test('renders every tile as a keyboard-operable button with an empty tray and a disabled submit', () => {
        renderComponent();

        payload.tiles.forEach((text) => {
            const button = tile(text);
            expect(button.tagName).toBe('BUTTON');
            expect(button).toHaveAttribute('type', 'button');
            expect(button).toHaveTextContent(text);
            expect(button).not.toBeDisabled();
        });
        expect(screen.getByRole('group', { name: 'Your sentence' })).toHaveTextContent('Tap a word tile below to start.');
        expect(screen.getByTestId('sentence-submit')).toBeDisabled();
        expect(screen.getByTestId('sentence-undo')).toBeDisabled();
    });

    test('tapping tiles appends them to the tray, drains the pool, and enables submit only when every tile is placed', () => {
        renderComponent();

        place('Yesterday', 'Mia');
        expect(screen.getByTestId('sentence-tray-4')).toHaveTextContent('Yesterday');
        expect(screen.getByTestId('sentence-tray-1')).toHaveTextContent('Mia');
        expect(screen.queryByTestId('sentence-tile-4')).not.toBeInTheDocument();
        expect(screen.getByTestId('sentence-submit')).toBeDisabled();
        expect(screen.getByTestId('sentence-undo')).not.toBeDisabled();

        place('visited', 'the', 'library', '.');
        expect(screen.queryByTestId('sentence-pool')?.children.length).toBe(0);
        expect(screen.getByTestId('sentence-submit')).not.toBeDisabled();
    });

    test('clicking a placed tile removes it and Undo removes the last free tile', () => {
        renderComponent();

        place('Yesterday', 'Mia', 'visited');
        fireEvent.click(screen.getByTestId('sentence-tray-1'));
        expect(screen.queryByTestId('sentence-tray-1')).not.toBeInTheDocument();
        expect(tile('Mia')).toBeInTheDocument();

        fireEvent.click(screen.getByTestId('sentence-undo'));
        expect(screen.queryByTestId('sentence-tray-2')).not.toBeInTheDocument();
        expect(screen.getByTestId('sentence-tray-4')).toBeInTheDocument();
    });

    test('submitting the correct order reports correct=true with a joined sentence', () => {
        const { onAnswer } = renderComponent();

        place('Yesterday', 'Mia', 'visited', 'the', 'library', '.');
        fireEvent.click(screen.getByTestId('sentence-submit'));

        expect(onAnswer).toHaveBeenCalledTimes(1);
        expect(onAnswer).toHaveBeenCalledWith(true, 'Yesterday Mia visited the library.');
    });

    test('submitting a wrong order reports correct=false with the assembled text and locks the board', () => {
        const { onAnswer } = renderComponent();

        place('Mia', 'Yesterday', 'visited', 'the', 'library', '.');
        fireEvent.click(screen.getByTestId('sentence-submit'));

        expect(onAnswer).toHaveBeenCalledWith(false, 'Mia Yesterday visited the library.');
        expect(screen.queryByTestId('sentence-submit')).not.toBeInTheDocument();
        expect(screen.queryByTestId('sentence-undo')).not.toBeInTheDocument();
        fireEvent.click(screen.getByTestId('sentence-tray-0'));
        expect(screen.getByTestId('sentence-tray-0')).toBeInTheDocument();
    });

    test('matches the target with case and punctuation normalisation', () => {
        const { onAnswer } = renderComponent({
            payload: {
                kind: 'sentence-build',
                tiles: ['oclock', 'nine', 'at', 'starts', 'class', 'The', '.'],
                correctOrder: ['The', 'class', 'starts', 'at', 'nine', 'oclock', '.']
            }
        });
        ['The', 'class', 'starts', 'at', 'nine', 'oclock', '.'].forEach((text) => {
            fireEvent.click(screen.getByRole('button', { name: text }));
        });
        fireEvent.click(screen.getByTestId('sentence-submit'));
        expect(onAnswer).toHaveBeenCalledWith(true, 'The class starts at nine oclock.');
    });

    test('at support level 2 the first target tile is pre-locked in the tray and cannot be removed', () => {
        renderComponent({ supportLevel: 2 });

        const locked = screen.getByTestId('sentence-tray-4');
        expect(locked).toHaveTextContent('Yesterday');
        expect(locked).toBeDisabled();
        expect(locked).toHaveAttribute('aria-label', 'Locked starter: Yesterday');
        expect(screen.queryByTestId('sentence-tile-4')).not.toBeInTheDocument();
        expect(screen.getByTestId('sentence-undo')).toBeDisabled();

        fireEvent.click(locked);
        fireEvent.click(screen.getByTestId('sentence-undo'));
        expect(screen.getByTestId('sentence-tray-4')).toBeInTheDocument();
    });

    test('honours lockedPrefixCount when provided at support level 2', () => {
        renderComponent({ supportLevel: 2, payload: { ...payload, lockedPrefixCount: 2 } });
        expect(screen.getByTestId('sentence-tray-4')).toHaveTextContent('Yesterday');
        expect(screen.getByTestId('sentence-tray-1')).toHaveTextContent('Mia');
        expect(screen.queryByTestId('sentence-tile-1')).not.toBeInTheDocument();
        expect(tile('library')).toBeInTheDocument();
    });

    test('no tiles are locked below support level 2 even when lockedPrefixCount is set', () => {
        renderComponent({ supportLevel: 1, payload: { ...payload, lockedPrefixCount: 2 } });
        expect(screen.queryByTestId('sentence-tray-4')).not.toBeInTheDocument();
        expect(tile('Yesterday')).toBeInTheDocument();
    });

    test('handles duplicate tiles by placing each instance exactly once', () => {
        const { onAnswer } = renderComponent({
            payload: {
                kind: 'sentence-build',
                tiles: ['the', 'dog', 'chased', 'the', 'cat', '.'],
                correctOrder: ['The', 'dog', 'chased', 'the', 'cat', '.']
            }
        });
        [0, 1, 2, 3, 4, 5].forEach((id) => fireEvent.click(screen.getByTestId(`sentence-tile-${id}`)));
        fireEvent.click(screen.getByTestId('sentence-submit'));
        expect(onAnswer).toHaveBeenCalledWith(true, 'the dog chased the cat.');
    });

    test('the result state shows the target sentence and, when wrong, the learner sentence', () => {
        const { rerender } = renderComponent();
        place('Mia', 'Yesterday', 'visited', 'the', 'library', '.');
        fireEvent.click(screen.getByTestId('sentence-submit'));

        rerender(
            <SentenceBuilderQuestion
                payload={payload}
                t={translations.en}
                supportLevel={1}
                showResult
                isCorrect={false}
                onAnswer={jest.fn()}
            />
        );
        expect(screen.getByTestId('sentence-target')).toHaveTextContent('Yesterday Mia visited the library.');
        expect(screen.getByTestId('sentence-your-sentence')).toHaveTextContent('Mia Yesterday visited the library.');
    });

    test('renders Chinese copy for zh learners', () => {
        render(
            <SentenceBuilderQuestion
                payload={payload}
                t={translations.zh as unknown as (typeof translations)['en']}
                supportLevel={2}
                showResult={false}
                isCorrect={false}
                onAnswer={jest.fn()}
            />
        );
        expect(screen.getByText('组句')).toBeInTheDocument();
        expect(screen.getByTestId('sentence-tray-4')).toHaveAttribute('aria-label', '已锁定的开头: Yesterday');
        expect(screen.getByTestId('sentence-submit')).toHaveTextContent('检查句子');
    });

    test('exposes reduced-motion state for decorative animations', () => {
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        renderComponent();
        expect(screen.getByTestId('sentence-build')).toHaveAttribute('data-reduced-motion', 'true');
    });

    test('resets the tray when the sentence changes', () => {
        const { rerender } = renderComponent();
        place('Yesterday', 'Mia');
        rerender(
            <SentenceBuilderQuestion
                payload={{ kind: 'sentence-build', tiles: ['park', 'Leo', 'walks', 'the', 'to', '.'], correctOrder: ['Leo', 'walks', 'to', 'the', 'park', '.'] }}
                t={translations.en}
                supportLevel={1}
                showResult={false}
                isCorrect={false}
                onAnswer={jest.fn()}
            />
        );
        expect(screen.getByRole('group', { name: 'Your sentence' })).toHaveTextContent('Tap a word tile below to start.');
        expect(screen.getAllByTestId(/^sentence-tile-/)).toHaveLength(6);
    });
});

describe('joinTiles', () => {
    test('omits the space before leading punctuation', () => {
        expect(joinTiles(['Yesterday', 'Mia', 'visited', 'the', 'library', '.'])).toBe('Yesterday Mia visited the library.');
        expect(joinTiles(['Hello', ',', 'world', '!'])).toBe('Hello, world!');
        expect(joinTiles([])).toBe('');
    });
});
