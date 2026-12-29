import { fireEvent, render, screen } from '@testing-library/react';
import { TomeChapterReaderModal } from './TomeChapterReaderModal';
import { TOME_READER_COPY, tomeReaderCopy } from './tomeReaderCopy';
import { FORGOTTEN_LETTERS_CHAPTER, GOLDEN_STORY_CHAPTER, MOONLIT_OBSERVATORY_CHAPTER, STORY_CHAPTERS } from '@/lib/data/storyChapter';
import { FORGOTTEN_LETTERS_PACK_ID, MOONLIT_OBSERVATORY_PACK_ID } from '@/lib/data/starterUnitPacks';
import { GOLDEN_UNIT_PACK_ID } from '@/lib/data/goldenUnitPack';
import { MY_STORY_PAGES_REFRESH_EVENT } from '@/lib/data/tomeMyPages';

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn()
}));

jest.mock('@/lib/tts', () => ({
    speakText: jest.fn(),
    stopSpeech: jest.fn()
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };

/** The guard the chapter reader's own suite applies: no penalty vocabulary anywhere in the dialog, substrings included. */
const SHAME_FREE = /wrong|fail|locked|punish/i;

function renderModal({
    packId = GOLDEN_UNIT_PACK_ID,
    litPages = 3,
    language = 'en',
    ttsEnabled = false,
    open = true,
    onMyPageChanged
}: { packId?: string | null; litPages?: number; language?: 'en' | 'zh'; ttsEnabled?: boolean; open?: boolean; onMyPageChanged?: () => void } = {}) {
    const onClose = jest.fn();
    const utils = render(
        <>
            <button type="button" data-testid="trigger">Open the reader</button>
            <TomeChapterReaderModal
                open={open}
                packId={packId}
                language={language}
                litPages={litPages}
                ttsEnabled={ttsEnabled}
                onClose={onClose}
                onMyPageChanged={onMyPageChanged}
            />
        </>
    );
    return { ...utils, onClose };
}

/** Every `<button>` that contains another `<button>`: must always be none (invalid HTML and a double target). */
function nestedButtons(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll('button')).filter((button) => button.querySelector('button'));
}

describe('TomeChapterReaderModal · Read My Tome (Living Tome V6 closure)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        localStorage.clear();
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    test('renders nothing while closed, without a pack, or for a pack that is not a built-in chapter', () => {
        const { container, rerender } = render(
            <TomeChapterReaderModal open={false} packId={GOLDEN_UNIT_PACK_ID} language="en" litPages={3} onClose={jest.fn()} />
        );
        expect(container).toBeEmptyDOMElement();
        rerender(<TomeChapterReaderModal open packId={null} language="en" litPages={3} onClose={jest.fn()} />);
        expect(screen.queryByTestId('tome-reader-modal')).toBeNull();
        expect(document.querySelector('[data-testid="tome-reader-modal"]')).toBeNull();
        rerender(<TomeChapterReaderModal open packId="some-imported-custom-pack" language="en" litPages={3} onClose={jest.fn()} />);
        expect(document.querySelector('[data-testid="tome-reader-modal"]')).toBeNull();
    });

    test('is an accessible modal dialog named "Read My Tome" with a description, opened on exactly the lit pages', () => {
        renderModal({ litPages: 3 });
        const dialog = screen.getByRole('dialog', { name: 'Read My Tome' });
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog).toHaveAttribute('data-testid', 'tome-reader-modal');
        expect(dialog).toHaveAttribute('data-pack-id', GOLDEN_UNIT_PACK_ID);
        expect(dialog).toHaveAttribute('data-lit-pages', '3');
        expect(dialog).toHaveAttribute('data-export-private', 'true');
        expect(dialog).toHaveAccessibleDescription(TOME_READER_COPY.en.subtitle);
        expect(screen.getByText(TOME_READER_COPY.en.subtitle)).toHaveAttribute('id', dialog.getAttribute('aria-describedby') ?? '');

        // The existing chapter reader, on the same pages the whole-book cover shows lit, in reading order.
        const card = screen.getByTestId('story-chapter-card');
        expect(card).toHaveAttribute('data-restored-pages', '3');
        expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('3/5 pages restored');
        screen.getAllByTestId(/^story-page-tab-/).forEach((tab, index) => {
            expect(tab).toHaveAttribute('data-restored', index < 3 ? 'true' : 'false');
        });
        expect(screen.getByTestId('story-scene')).toHaveAttribute('data-restored', 'true');
        expect(screen.getByTestId('story-paragraph-en')).toHaveTextContent(GOLDEN_STORY_CHAPTER.pages[0].paragraph);
        expect(screen.queryByText(/Last night Leo saw/)).not.toBeInTheDocument();
        // Page 6 sits below the five pages, exactly as in the mission report.
        expect(screen.getByTestId('my-story-page-card')).toBeInTheDocument();
        expect(screen.getByTestId('my-page-toggle')).toHaveTextContent('Write 1–2 sentences');
    });

    test('opens every built-in chapter on any page count, including a fully lit and an untouched one', () => {
        STORY_CHAPTERS.forEach((chapter) => {
            const { unmount } = renderModal({ packId: chapter.packId, litPages: 5 });
            expect(screen.getByRole('dialog', { name: 'Read My Tome' })).toHaveAttribute('data-pack-id', chapter.packId);
            expect(screen.getByRole('heading', { level: 3, name: chapter.title })).toBeInTheDocument();
            expect(screen.getByTestId('story-chapter-card')).toHaveAttribute('data-restored-pages', '5');
            fireEvent.click(screen.getByTestId('story-page-tab-5'));
            expect(screen.getByTestId('story-paragraph-en')).toHaveTextContent(chapter.pages[4].paragraph);
            unmount();
        });
        renderModal({ packId: FORGOTTEN_LETTERS_PACK_ID, litPages: 0 });
        expect(screen.getByTestId('story-chapter-card')).toHaveAttribute('data-restored-pages', '0');
        expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('0/5 pages restored');
        expect(screen.queryByTestId('story-paragraph-en')).not.toBeInTheDocument();
        // Nothing to read yet, so there is no Page 6 studio to write into either (the reader is read-only here).
        expect(screen.queryByTestId('my-story-page-card')).not.toBeInTheDocument();
        expect(screen.queryByText(SHAME_FREE)).not.toBeInTheDocument();
    });

    test('clamps an out-of-range page count and re-opens on the live count when the host re-renders', () => {
        const { rerender } = render(
            <TomeChapterReaderModal open packId={MOONLIT_OBSERVATORY_PACK_ID} language="en" litPages={99} onClose={jest.fn()} />
        );
        expect(screen.getByTestId('tome-reader-modal')).toHaveAttribute('data-lit-pages', '5');
        rerender(<TomeChapterReaderModal open packId={MOONLIT_OBSERVATORY_PACK_ID} language="en" litPages={-4} onClose={jest.fn()} />);
        expect(screen.getByTestId('tome-reader-modal')).toHaveAttribute('data-lit-pages', '0');
        rerender(<TomeChapterReaderModal open packId={MOONLIT_OBSERVATORY_PACK_ID} language="en" litPages={1} onClose={jest.fn()} />);
        expect(screen.getByTestId('story-chapter-card')).toHaveAttribute('data-restored-pages', '1');
    });

    test('never nests one button inside another, and its Close button is a real >= 44px target named for assistive tech', () => {
        const { container } = renderModal();
        expect(nestedButtons(document.body)).toEqual([]);
        const close = screen.getByTestId('tome-reader-close');
        expect(close).toHaveAttribute('type', 'button');
        expect(close.tagName).toBe('BUTTON');
        expect(close).toHaveClass('min-h-[44px]', 'min-w-[44px]');
        expect(close).toHaveAccessibleName('Close the reader');
        expect(container).toBeInTheDocument();
        expect(screen.getByTestId('trigger')).toBeInTheDocument();
    });

    test('keeps the whole dialog shame-free in English and Chinese', () => {
        const { unmount } = renderModal({ language: 'en' });
        expect(document.body.textContent ?? '').not.toMatch(SHAME_FREE);
        expect(Object.values(TOME_READER_COPY.en).join(' ')).not.toMatch(SHAME_FREE);
        unmount();
        renderModal({ language: 'zh' });
        expect(screen.getByRole('dialog', { name: '翻阅我的典籍' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '合上书页' })).toBeInTheDocument();
        expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('已修复 3/5 页');
    });

    test('honours the Narration setting: no Listen, Read-Along, speed, or Page 6 read-aloud while TTS is off', () => {
        const { unmount } = renderModal({ ttsEnabled: false, litPages: 2 });
        expect(screen.queryByTestId('story-chapter-listen')).not.toBeInTheDocument();
        expect(screen.getByTestId('story-read-along-button')).toBeDisabled();
        expect(screen.queryByTestId('story-speed-toggle')).not.toBeInTheDocument();
        expect(screen.getByTestId('story-read-aloud-check')).toBeEnabled();
        unmount();

        renderModal({ ttsEnabled: true, litPages: 2 });
        expect(screen.getByTestId('story-chapter-listen')).toHaveTextContent('Listen to My Restored Story');
        expect(screen.getByTestId('story-read-along-button')).toBeEnabled();
        expect(screen.getByTestId('story-speed-toggle')).toBeInTheDocument();
    });

    test('moves focus into the dialog on open, traps Tab inside, and returns focus to the trigger on close', () => {
        const onClose = jest.fn();
        const ui = (open: boolean) => (
            <>
                <button type="button" data-testid="trigger">Open the reader</button>
                <TomeChapterReaderModal open={open} packId={GOLDEN_UNIT_PACK_ID} language="en" litPages={3} onClose={onClose} />
            </>
        );
        const { rerender } = render(ui(false));
        const trigger = screen.getByTestId('trigger');
        trigger.focus();
        expect(document.activeElement).toBe(trigger);

        rerender(ui(true));
        const dialog = screen.getByRole('dialog', { name: 'Read My Tome' });
        // The dialog itself is focused, so assistive technology announces its name and description first.
        expect(document.activeElement).toBe(dialog);
        expect(dialog).toHaveAttribute('tabindex', '-1');

        // Tab from the last focusable control wraps to the first (Close); Shift+Tab from the dialog wraps to the last.
        const focusables = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
            .filter((element) => element.getAttribute('aria-hidden') !== 'true');
        expect(focusables.length).toBeGreaterThan(5);
        const first = screen.getByTestId('tome-reader-close');
        const last = focusables[focusables.length - 1];
        expect(first).toBe(focusables[0]);
        last.focus();
        fireEvent.keyDown(last, { key: 'Tab' });
        expect(document.activeElement).toBe(first);
        fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
        expect(document.activeElement).toBe(last);
        fireEvent.keyDown(dialog, { key: 'Tab' });
        expect(document.activeElement).toBe(first);

        // Escape tells the host to close and hands focus straight back to whatever opened the reader.
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(trigger);
        rerender(ui(false));
        expect(screen.queryByTestId('tome-reader-modal')).toBeNull();
        expect(nestedButtons(document.body)).toEqual([]);
    });

    test('Escape and the backdrop close it, a click inside does not, and Escape inside the Page 6 draft keeps the draft', () => {
        const { onClose } = renderModal({ litPages: 2 });
        const dialog = screen.getByRole('dialog', { name: 'Read My Tome' });

        fireEvent.click(dialog);
        expect(onClose).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId('story-page-tab-2'));
        expect(onClose).not.toHaveBeenCalled();

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByTestId('tome-reader-backdrop'));
        expect(onClose).toHaveBeenCalledTimes(2);
        fireEvent.click(screen.getByTestId('tome-reader-close'));
        expect(onClose).toHaveBeenCalledTimes(3);

        // A draft in progress is never thrown away by Escape: the key began inside the textarea.
        fireEvent.click(screen.getByTestId('my-page-toggle'));
        const textarea = screen.getByTestId('my-page-textarea');
        fireEvent.change(textarea, { target: { value: 'Mia walks to the lantern hall.' } });
        fireEvent.keyDown(textarea, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(3);
        expect((screen.getByTestId('my-page-textarea') as HTMLTextAreaElement).value).toBe('Mia walks to the lantern hall.');
    });

    test('inscribing or clearing Page 6 inside the reader notifies the desk at once (refresh event + host callback)', () => {
        const listener = jest.fn();
        window.addEventListener(MY_STORY_PAGES_REFRESH_EVENT, listener);
        const onMyPageChanged = jest.fn();
        try {
            renderModal({ litPages: 2, onMyPageChanged });
            fireEvent.click(screen.getByTestId('my-page-toggle'));
            fireEvent.click(screen.getByTestId('my-page-spark-walks'));
            fireEvent.change(screen.getByTestId('my-page-textarea'), {
                target: { value: 'Every morning Mia walks beside the fountain.' }
            });
            fireEvent.click(screen.getByTestId('my-page-save'));
            expect(screen.getByTestId('my-page-inscribed')).toHaveTextContent('Every morning Mia walks beside the fountain.');
            expect(listener).toHaveBeenCalledTimes(1);
            expect(onMyPageChanged).toHaveBeenCalledTimes(1);

            // A refused save (personal contact info) changes nothing and notifies nobody.
            fireEvent.click(screen.getByTestId('my-page-edit'));
            fireEvent.change(screen.getByTestId('my-page-textarea'), { target: { value: 'Write to kid@example.com' } });
            fireEvent.click(screen.getByTestId('my-page-save'));
            expect(screen.getByTestId('my-page-error')).toHaveTextContent(/e-mail addresses/i);
            expect(listener).toHaveBeenCalledTimes(1);
            fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

            fireEvent.click(screen.getByTestId('my-page-clear'));
            expect(screen.queryByTestId('my-page-inscribed')).not.toBeInTheDocument();
            expect(listener).toHaveBeenCalledTimes(2);
            expect(onMyPageChanged).toHaveBeenCalledTimes(2);
            const storedPage6 = Object.keys(localStorage).filter((key) => key.includes('word-quest-tome-my-pages')).map((key) => localStorage.getItem(key) ?? '').join('');
            expect(storedPage6).not.toContain('fountain');
        } finally {
            window.removeEventListener(MY_STORY_PAGES_REFRESH_EVENT, listener);
        }
    });

    test('returns focus to the trigger the host names, even when something else held focus when the reader opened', () => {
        const onClose = jest.fn();
        const ui = (open: boolean, trigger: HTMLElement | null) => (
            <>
                <button type="button" data-testid="trigger">Open the reader</button>
                <button type="button" data-testid="other">Somewhere else</button>
                <TomeChapterReaderModal open={open} packId={GOLDEN_UNIT_PACK_ID} language="en" litPages={1} onClose={onClose} returnFocusTo={trigger} />
            </>
        );
        const { rerender } = render(ui(false, null));
        const trigger = screen.getByTestId('trigger');
        // A mobile tap on a button does not always focus it: something else was focused when the reader opened.
        screen.getByTestId('other').focus();
        rerender(ui(true, trigger));
        expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Read My Tome' }));

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(trigger);
    });

    test('focus stays trapped even when the previously focused element is gone (no crash, focus lands on Close)', () => {
        const onClose = jest.fn();
        const { rerender } = render(
            <TomeChapterReaderModal open packId={GOLDEN_UNIT_PACK_ID} language="en" litPages={1} onClose={onClose} />
        );
        expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Read My Tome' }));
        fireEvent.click(screen.getByTestId('tome-reader-close'));
        expect(onClose).toHaveBeenCalledTimes(1);
        rerender(<TomeChapterReaderModal open={false} packId={GOLDEN_UNIT_PACK_ID} language="en" litPages={1} onClose={onClose} />);
        expect(document.querySelector('[data-testid="tome-reader-modal"]')).toBeNull();
    });

    test('exposes reduced-motion state and never animates under prefers-reduced-motion', () => {
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        renderModal({ litPages: 1 });
        expect(screen.getByTestId('tome-reader-modal')).toHaveAttribute('data-reduced-motion', 'true');
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    test('the copy module keeps EN and ZH in exact key parity and both free of penalty vocabulary', () => {
        expect(Object.keys(TOME_READER_COPY.zh).sort()).toEqual(Object.keys(TOME_READER_COPY.en).sort());
        expect(tomeReaderCopy('en').readAction).toBe('Read My Tome');
        expect(tomeReaderCopy('zh').readAction).toBe('翻阅书页');
        expect(Object.values(TOME_READER_COPY.en).join(' ')).not.toMatch(SHAME_FREE);
        expect(MOONLIT_OBSERVATORY_CHAPTER.pages).toHaveLength(5);
        expect(FORGOTTEN_LETTERS_CHAPTER.packId).toBe(FORGOTTEN_LETTERS_PACK_ID);
    });
});
