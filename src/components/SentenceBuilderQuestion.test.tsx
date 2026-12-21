import { fireEvent, render, screen, within } from '@testing-library/react';
import { SentenceBuilderQuestion, buildTilePool, joinTiles } from './SentenceBuilderQuestion';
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

    // --- Mechanic-as-scaffold ladder: distractor tiles (P10) -------------------------
    describe('distractor tiles (P10)', () => {
        const trapped: SentenceBuildPayload = { ...payload, distractorTiles: ['visit'] };
        // With traps present, tile ids are final pool positions rather than authored indices, so
        // these tests address pool tiles by their accessible name.
        const poolOf = () => within(screen.getByTestId('sentence-pool'));
        const poolTile = (text: string) => poolOf().getByRole('button', { name: text });
        const tap = (...texts: string[]) => texts.forEach((text) => fireEvent.click(poolTile(text)));

        test('at support level 1 the trap tile joins the pool, indistinguishable from a real tile in the DOM', () => {
            renderComponent({ payload: trapped });

            const trap = poolTile('visit');
            expect(trap).toBeInTheDocument();
            expect(trap).toHaveAttribute('type', 'button');
            expect(trap).not.toBeDisabled();
            // Same id pattern, same markup, same classes: nothing in the DOM singles the trap out.
            expect(trap.getAttribute('data-testid')).toMatch(/^sentence-tile-\d+$/);
            expect(trap.hasAttribute('data-distractor')).toBe(false);
            const real = poolTile('visited');
            expect([...trap.attributes].map((attribute) => attribute.name).sort()).toEqual(
                [...real.attributes].map((attribute) => attribute.name).sort()
            );
            expect(trap.className).toBe(real.className);
            expect(screen.getAllByTestId(/^sentence-tile-/)).toHaveLength(7);
        });

        test('warns about the trap in words and shows a placed counter instead of the use-every-tile hint', () => {
            renderComponent({ payload: trapped });

            expect(screen.getByTestId('sentence-distractor-notice')).toHaveTextContent('Watch out: 1 extra trap word does not belong.');
            expect(screen.getByTestId('sentence-placed-counter')).toHaveTextContent('0 / 6 words placed');
            expect(screen.getByTestId('sentence-progress-hint')).toHaveTextContent('Place every word the sentence needs, then check it.');
            expect(screen.queryByText('Use every tile to check your sentence.')).not.toBeInTheDocument();

            tap('Yesterday', 'Mia', 'visited');
            expect(screen.getByTestId('sentence-placed-counter')).toHaveTextContent('3 / 6 words placed');
        });

        test('leaving the trap out and placing the whole sentence reports correct=true', () => {
            const { onAnswer } = renderComponent({ payload: trapped });

            tap('Yesterday', 'Mia', 'visited', 'the', 'library', '.');
            expect(poolTile('visit')).toBeInTheDocument();
            expect(screen.getByTestId('sentence-placed-counter')).toHaveTextContent('6 / 6 words placed');
            fireEvent.click(screen.getByTestId('sentence-submit'));

            expect(onAnswer).toHaveBeenCalledTimes(1);
            expect(onAnswer).toHaveBeenCalledWith(true, 'Yesterday Mia visited the library.');
        });

        test('placing the trap fills the tray at the sentence length, locks the pool, and submits an honest miss', () => {
            const { onAnswer } = renderComponent({ payload: trapped });

            tap('Yesterday', 'Mia', 'visit', 'visited', 'the', 'library');
            // Six words are placed, so the tray is full even though the trap displaced a real word.
            expect(screen.getByTestId('sentence-placed-counter')).toHaveTextContent('6 / 6 words placed');
            expect(screen.getByTestId('sentence-progress-hint')).toHaveTextContent('Sentence full.');
            expect(poolTile('.')).toBeDisabled();
            expect(poolOf().queryByRole('button', { name: 'visit' })).not.toBeInTheDocument();
            expect(screen.getByTestId('sentence-submit')).not.toBeDisabled();

            fireEvent.click(screen.getByTestId('sentence-submit'));
            expect(onAnswer).toHaveBeenCalledTimes(1);
            expect(onAnswer).toHaveBeenCalledWith(false, 'Yesterday Mia visit visited the library');
        });

        test('removing the trap from the tray re-opens the pool so the sentence can be completed correctly', () => {
            const { onAnswer } = renderComponent({ payload: trapped });

            tap('Yesterday', 'visit', 'Mia', 'visited', 'the', 'library');
            expect(poolTile('.')).toBeDisabled();

            fireEvent.click(screen.getByRole('button', { name: 'Remove visit' }));
            expect(screen.getByTestId('sentence-placed-counter')).toHaveTextContent('5 / 6 words placed');
            expect(poolTile('visit')).toBeInTheDocument();
            fireEvent.click(poolTile('.'));
            expect(screen.getByTestId('sentence-submit')).not.toBeDisabled();
            fireEvent.click(screen.getByTestId('sentence-submit'));

            expect(onAnswer).toHaveBeenCalledWith(true, 'Yesterday Mia visited the library.');
        });

        test('two traps are announced together and render apart from each other, neither one last', () => {
            renderComponent({ payload: { ...payload, distractorTiles: ['visit', 'visits'] } });

            expect(screen.getByTestId('sentence-distractor-notice')).toHaveTextContent('Watch out: 2 extra trap words do not belong.');
            const texts = screen.getAllByTestId(/^sentence-tile-/).map((tile) => tile.textContent);
            expect(texts).toHaveLength(8);
            const visitAt = texts.indexOf('visit');
            const visitsAt = texts.indexOf('visits');
            expect(Math.abs(visitAt - visitsAt)).toBeGreaterThan(1);
            expect(Math.max(visitAt, visitsAt)).toBeLessThan(texts.length - 1);
        });

        test('at support level 2 (repair) the trap is hidden and the prefix lock is active instead', () => {
            renderComponent({ payload: { ...trapped, lockedPrefixCount: 1 }, supportLevel: 2 });

            expect(screen.queryByTestId('sentence-distractor-notice')).not.toBeInTheDocument();
            expect(screen.queryByTestId('sentence-placed-counter')).not.toBeInTheDocument();
            expect(screen.queryByRole('button', { name: 'visit' })).not.toBeInTheDocument();
            expect(screen.getAllByTestId(/^sentence-tile-/)).toHaveLength(5);
            const locked = screen.getByTestId('sentence-tray-4');
            expect(locked).toHaveTextContent('Yesterday');
            expect(locked).toBeDisabled();
            expect(locked).toHaveAttribute('aria-label', 'Locked starter: Yesterday');
            expect(screen.getByText('Use every tile to check your sentence.')).toBeInTheDocument();
        });

        test('resets the tray when the trap set changes underneath the same sentence', () => {
            const { rerender } = renderComponent({ payload: trapped });
            tap('Yesterday', 'visit');
            rerender(
                <SentenceBuilderQuestion
                    payload={{ ...trapped, lockedPrefixCount: 1 }}
                    t={translations.en}
                    supportLevel={2}
                    showResult={false}
                    isCorrect={false}
                    onAnswer={jest.fn()}
                />
            );
            expect(screen.queryByRole('button', { name: 'Remove visit' })).not.toBeInTheDocument();
            expect(screen.getByTestId('sentence-tray-4')).toHaveTextContent('Yesterday');
            expect(screen.getAllByTestId(/^sentence-tile-/)).toHaveLength(5);
        });

        test('a trap that merely looks like a needed word is dropped at render time as a last guard', () => {
            renderComponent({ payload: { ...payload, distractorTiles: ['Library'] } });
            expect(screen.queryByTestId('sentence-distractor-notice')).not.toBeInTheDocument();
            expect(screen.getAllByTestId(/^sentence-tile-/)).toHaveLength(6);
        });

        test('renders the trap notice and counter in Chinese for zh learners', () => {
            render(
                <SentenceBuilderQuestion
                    payload={trapped}
                    t={translations.zh as unknown as (typeof translations)['en']}
                    supportLevel={1}
                    showResult={false}
                    isCorrect={false}
                    onAnswer={jest.fn()}
                />
            );
            expect(screen.getByTestId('sentence-distractor-notice')).toHaveTextContent('注意：有 1 个干扰词块不需要放进去。');
            expect(screen.getByTestId('sentence-placed-counter')).toHaveTextContent('已放置 0 / 6 个词块');
        });
    });
});

// --- Keyboard shortcuts (Classroom Ecosystem V4 / R08) -------------------------------------
// The pool starts in the authored order: library(1) Mia(2) visited(3) the(4) Yesterday(5) .(6), and every
// key addresses the tiles that are still in the pool at that moment, exactly like the buttons on screen.
describe('SentenceBuilderQuestion keyboard shortcuts (R08)', () => {
    const press = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(window, { key, ...init });

    beforeEach(() => {
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    test('shows a subtle hint with the real tile count', () => {
        renderComponent();
        expect(screen.getByTestId('sentence-keyboard-hint')).toHaveTextContent('Keys 1–6 place a tile · Backspace undoes · Enter checks');
    });

    test('number keys place the matching pool tile in order, and Enter checks the sentence once it is complete', () => {
        const { onAnswer } = renderComponent();

        ['5', '2', '2', '2', '1', '1'].forEach(press);

        expect(screen.getByTestId('sentence-submit')).not.toBeDisabled();
        press('Enter');

        expect(onAnswer).toHaveBeenCalledTimes(1);
        expect(onAnswer).toHaveBeenCalledWith(true, 'Yesterday Mia visited the library.');
    });

    test('a wrong key order still submits an honest miss, joined the same way a pointer build would be', () => {
        const { onAnswer } = renderComponent();

        // Always key 1: the first tile still in the pool, six times, gives the authored (wrong) order.
        ['1', '1', '1', '1', '1', '1', 'Enter'].forEach(press);

        expect(onAnswer).toHaveBeenCalledTimes(1);
        expect(onAnswer).toHaveBeenCalledWith(false, 'library Mia visited the Yesterday.');
    });

    test('Backspace removes the last free tile like the Undo button and does nothing once the tray is empty', () => {
        const { onAnswer } = renderComponent();

        ['1', '1', '1'].forEach(press);
        expect(screen.getByTestId('sentence-tray-2')).toHaveTextContent('visited');

        press('Backspace');
        expect(screen.queryByTestId('sentence-tray-2')).not.toBeInTheDocument();
        expect(tile('visited')).toBeInTheDocument();

        press('Backspace');
        press('Backspace');
        press('Backspace');
        expect(screen.getByRole('group', { name: 'Your sentence' })).toHaveTextContent('Tap a word tile below to start.');
        expect(screen.getByTestId('sentence-undo')).toBeDisabled();

        press('Enter');
        expect(onAnswer).not.toHaveBeenCalled();
    });

    test('Backspace never removes a locked starter tile at support level 2', () => {
        renderComponent({ supportLevel: 2 });

        press('Backspace');

        expect(screen.getByTestId('sentence-tray-4')).toHaveTextContent('Yesterday');
        expect(screen.getByTestId('sentence-undo')).toBeDisabled();
    });

    test('Enter keeps its native meaning on the Undo button and on the tiles: only the Check button or a free focus submits', () => {
        const { onAnswer } = renderComponent();
        ['5', '2', '2', '2', '1', '1'].forEach(press);

        fireEvent.click(screen.getByTestId('sentence-undo'));
        expect(screen.getByTestId('sentence-submit')).toBeDisabled();
        press('1');
        expect(screen.getByTestId('sentence-submit')).not.toBeDisabled();

        // Undo focused: Enter belongs to Undo (the browser activates the focused control), not to the shortcut.
        const undo = screen.getByTestId('sentence-undo');
        undo.focus();
        fireEvent.keyDown(undo, { key: 'Enter' });
        expect(onAnswer).not.toHaveBeenCalled();

        // The enabled Check button itself confirms through the shortcut exactly once.
        const submit = screen.getByTestId('sentence-submit');
        submit.focus();
        fireEvent.keyDown(submit, { key: 'Enter' });
        expect(onAnswer).toHaveBeenCalledTimes(1);
        expect(onAnswer).toHaveBeenCalledWith(true, 'Yesterday Mia visited the library.');
    });

    test('keys address the displayed pool, so a trap tile is placed by its on-screen position like any other word', () => {
        const trapped: SentenceBuildPayload = { ...payload, distractorTiles: ['visit'] };
        renderComponent({ payload: trapped });

        const texts = screen.getAllByTestId(/^sentence-tile-/).map((button) => button.textContent);
        press(String(texts.indexOf('visit') + 1));

        expect(screen.getByRole('button', { name: 'Remove visit' })).toBeInTheDocument();
        expect(screen.getByTestId('sentence-placed-counter')).toHaveTextContent('1 / 6 words placed');
    });

    test('keys and Backspace are inert once the sentence is checked (board locked) and the hint disappears', () => {
        const { onAnswer } = renderComponent();
        ['5', '2', '2', '2', '1', '1', 'Enter'].forEach(press);
        expect(onAnswer).toHaveBeenCalledTimes(1);

        expect(screen.queryByTestId('sentence-keyboard-hint')).not.toBeInTheDocument();
        press('Backspace');
        press('1');
        fireEvent.keyDown(window, { key: 'Enter' });
        expect(onAnswer).toHaveBeenCalledTimes(1);
    });

    test('shortcuts are inert in the result state (disabled)', () => {
        const { onAnswer } = renderComponent({ showResult: true });

        expect(screen.queryByTestId('sentence-keyboard-hint')).not.toBeInTheDocument();
        press('1');
        press('Backspace');
        press('Enter');

        expect(onAnswer).not.toHaveBeenCalled();
        expect(screen.getAllByTestId(/^sentence-tile-/)).toHaveLength(6);
    });

    test('shortcuts never hijack typing in an input', () => {
        const onAnswer = jest.fn();
        render(
            <div>
                <input aria-label="Notes" data-testid="notes" />
                <SentenceBuilderQuestion payload={payload} t={translations.en} supportLevel={1} showResult={false} isCorrect={false} onAnswer={onAnswer} />
            </div>
        );
        const input = screen.getByTestId('notes');
        input.focus();

        fireEvent.keyDown(input, { key: '1' });
        fireEvent.keyDown(input, { key: 'Backspace' });
        fireEvent.keyDown(input, { key: 'Enter' });

        expect(screen.getAllByTestId(/^sentence-tile-/)).toHaveLength(6);
        expect(onAnswer).not.toHaveBeenCalled();
        expect(input).toHaveFocus();
    });

    test('modified keys, key auto-repeat, and keys past the pool size are ignored', () => {
        renderComponent();

        press('1', { ctrlKey: true });
        press('1', { metaKey: true });
        press('1', { repeat: true });
        press('7');
        press('r');

        expect(screen.getByRole('group', { name: 'Your sentence' })).toHaveTextContent('Tap a word tile below to start.');
    });

    test('the hint names the whole pool, traps included, and renders in Chinese for zh learners', () => {
        renderComponent({ payload: { ...payload, distractorTiles: ['visit'] } });
        expect(screen.getByTestId('sentence-keyboard-hint')).toHaveTextContent('Keys 1–7 place a tile · Backspace undoes · Enter checks');

        render(
            <SentenceBuilderQuestion payload={payload} t={translations.zh as unknown as (typeof translations)['en']} supportLevel={1} showResult={false} isCorrect={false} onAnswer={jest.fn()} />
        );
        expect(screen.getAllByTestId('sentence-keyboard-hint')[1]).toHaveTextContent('按 1–6 放入词块 · 退格键撤回 · 回车检查');
    });
});

describe('buildTilePool', () => {
    const tiles = ['library', 'Mia', 'visited', 'the', 'Yesterday', '.'];

    test('with no traps it is exactly the authored order with authored ids', () => {
        expect(buildTilePool(tiles, [])).toEqual(tiles.map((text, id) => ({ id, text, isDistractor: false })));
    });

    test('keeps every authored tile in order, flags exactly the traps, and is stable across calls', () => {
        const pool = buildTilePool(tiles, ['visit', 'visits']);
        expect(pool.filter((tile) => !tile.isDistractor).map((tile) => tile.text)).toEqual(tiles);
        expect(pool.filter((tile) => tile.isDistractor).map((tile) => tile.text)).toEqual(['visit', 'visits']);
        expect(pool.map((tile) => tile.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
        expect(buildTilePool(tiles, ['visit', 'visits'])).toEqual(pool);
    });

    test('a trap is not simply appended, two traps are never adjacent, and ids still say nothing about which tile is the trap', () => {
        const traps = ['visit', 'visits', 'goed', 'walk', 'in', 'on', 'seed', 'readed', 'go', 'see', 'under', 'at'];
        const lastCount = traps.filter((trap) => {
            const pool = buildTilePool(tiles, [trap]);
            return pool[pool.length - 1].isDistractor;
        }).length;
        // Some texts may legitimately hash to the final slot, but never all of them.
        expect(lastCount).toBeLessThan(traps.length);
        expect(lastCount).toBeGreaterThan(0);

        traps.forEach((first) => {
            traps.forEach((second) => {
                if (first === second) return;
                const pool = buildTilePool(tiles, [first, second]);
                const positions = pool.map((tile, index) => (tile.isDistractor ? index : -1)).filter((index) => index >= 0);
                expect(positions).toHaveLength(2);
                expect(Math.abs(positions[0] - positions[1])).toBeGreaterThan(1);
                // Ids are final positions for every tile alike, traps included.
                pool.forEach((tile, index) => expect(tile.id).toBe(index));
            });
        });
    });
});

describe('joinTiles', () => {
    test('omits the space before leading punctuation', () => {
        expect(joinTiles(['Yesterday', 'Mia', 'visited', 'the', 'library', '.'])).toBe('Yesterday Mia visited the library.');
        expect(joinTiles(['Hello', ',', 'world', '!'])).toBe('Hello, world!');
        expect(joinTiles([])).toBe('');
    });
});
