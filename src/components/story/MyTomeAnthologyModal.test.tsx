import { fireEvent, render, screen, within } from '@testing-library/react';
import { MyTomeAnthologyModal, TomeAnthologyTrigger } from './MyTomeAnthologyModal';
import { TOME_ANTHOLOGY_COPY, tomeAnthologyCopy, tomeAnthologySummary } from './tomeAnthologyCopy';
import { buildTomeAnthology } from '@/lib/data/tomeAnthology';
import { deriveTomeLibraryProgress } from '@/lib/data/tomeLibraryProgress';
import { GOLDEN_STORY_CHAPTER, MOONLIT_OBSERVATORY_CHAPTER, STORY_CHAPTERS } from '@/lib/data/storyChapter';
import { STARTER_UNIT_PACKS } from '@/lib/data/starterUnitPacks';
import type { MyStoryPageEntry } from '@/lib/data/tomeMyPages';
import type { LearningEvent } from '@/db/db';
import { openNodePrintView } from '@/lib/exportReport';

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn()
}));

jest.mock('@/lib/exportReport', () => ({
    ...jest.requireActual('@/lib/exportReport'),
    openNodePrintView: jest.fn()
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };
const printViewMock = openNodePrintView as jest.Mock;

/** The guard the chapter reader and the anthology copy share: no penalty vocabulary anywhere, substrings included. */
const SHAME_FREE = /wrong|fail|locked|punish/i;
const CONTROL_SELECTOR = 'button, input, textarea, select, a[href]';

const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);

/** `count` independent correct answers on the first `count` distinct practice families of chapter index `packIndex`. */
function solvedFamilies(packIndex: number, count: number): LearningEvent[] {
    const practice = STARTER_UNIT_PACKS[packIndex].pack.items.filter((item) => item.assessmentRole === 'practice');
    const seen = new Set<string>();
    const picked = practice.filter((item) => (seen.has(item.itemFamilyId) ? false : Boolean(seen.add(item.itemFamilyId)))).slice(0, count);
    return picked.map((item, index) => ({
        eventType: 'answer' as const,
        source: 'battle' as const,
        timestamp: NOW - (count - index) * 60_000,
        result: 'correct' as const,
        skillTag: item.skillTag,
        learningObjectiveId: item.learningObjectiveId,
        itemFamilyId: item.itemFamilyId,
        contextId: item.contextId,
        assessmentRole: 'practice' as const,
        evidenceStrength: 'independent' as const,
        hintUsed: false,
        supportLevel: 1 as const
    }));
}

const GOLDEN = GOLDEN_STORY_CHAPTER.packId;
const MOONLIT = MOONLIT_OBSERVATORY_CHAPTER.packId;
const PAGE6_TEXT = 'Yesterday the owl flew to the garden and found a golden key.';

/** Chapter 1 with two lit pages and the learner's own Page 6; Chapter 2 with one lit page. */
function sampleAnthology() {
    const myPages: Record<string, MyStoryPageEntry> = { [GOLDEN]: { packId: GOLDEN, text: PAGE6_TEXT, updatedAt: NOW } };
    return buildTomeAnthology({
        libraryProgress: deriveTomeLibraryProgress({ events: [...solvedFamilies(0, 2), ...solvedFamilies(1, 1)], myPages }),
        myPages
    });
}

function renderModal({
    anthology = sampleAnthology(),
    language = 'en',
    open = true,
    returnFocusTo,
    onClose = jest.fn()
}: {
    anthology?: ReturnType<typeof buildTomeAnthology> | null;
    language?: 'en' | 'zh';
    open?: boolean;
    returnFocusTo?: HTMLElement | null;
    onClose?: jest.Mock;
} = {}) {
    const utils = render(
        <>
            <button type="button" data-testid="trigger">Open the anthology</button>
            <MyTomeAnthologyModal open={open} anthology={anthology} language={language} onClose={onClose} returnFocusTo={returnFocusTo} />
        </>
    );
    return { ...utils, onClose };
}

/** Every `<button>` that contains another `<button>`: must always be none (invalid HTML and a double target). */
function nestedButtons(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll('button')).filter((button) => button.querySelector('button'));
}

describe('MyTomeAnthologyModal · My Living Tome Anthology', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    test('renders nothing while closed, and an open dialog with no model falls back to the calm empty state', () => {
        const { container, rerender } = render(
            <MyTomeAnthologyModal open={false} anthology={sampleAnthology()} language="en" onClose={jest.fn()} />
        );
        expect(container).toBeEmptyDOMElement();
        expect(document.querySelector('[data-testid="tome-anthology-modal"]')).toBeNull();
        rerender(<MyTomeAnthologyModal open anthology={null} language="en" onClose={jest.fn()} />);
        // Never a stuck-open backdrop: with nothing to show there is still a named, closable dialog with no book to print.
        expect(screen.getByRole('dialog', { name: 'My Living Tome Anthology' })).toHaveAttribute('data-has-content', 'false');
        expect(screen.getByTestId('tome-anthology-empty')).toBeInTheDocument();
        expect(screen.getByTestId('tome-anthology-close')).toBeInTheDocument();
        expect(screen.queryByTestId('tome-anthology-book')).toBeNull();
        expect(screen.queryByTestId('print-tome-anthology')).not.toBeInTheDocument();
        rerender(<MyTomeAnthologyModal open anthology={buildTomeAnthology({ libraryProgress: deriveTomeLibraryProgress({ events: [] }) })} language="en" onClose={jest.fn()} />);
        expect(screen.getByTestId('tome-anthology-empty')).toBeInTheDocument();
    });

    test('is an accessible modal dialog named for the anthology, described, and marked export-private', () => {
        renderModal();
        const dialog = screen.getByRole('dialog', { name: 'My Living Tome Anthology' });
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog).toHaveAttribute('data-testid', 'tome-anthology-modal');
        expect(dialog).toHaveAttribute('data-export-private', 'true');
        expect(dialog).toHaveAttribute('data-has-content', 'true');
        expect(dialog).toHaveAttribute('data-lit-pages', '3');
        expect(dialog).toHaveAttribute('data-authored-pages', '1');
        expect(dialog).toHaveAttribute('tabindex', '-1');
        expect(dialog).toHaveAccessibleDescription(TOME_ANTHOLOGY_COPY.en.subtitle);
        expect(screen.getByText(TOME_ANTHOLOGY_COPY.en.subtitle)).toHaveAttribute('id', dialog.getAttribute('aria-describedby') ?? '');
        // The dialog can scroll on a phone without overflowing it sideways: a class contract here, a measured box in Playwright.
        expect(dialog).toHaveClass('min-w-0', 'w-full', 'overflow-y-auto', 'max-h-[92dvh]');
        expect(printViewMock).not.toHaveBeenCalled();
    });

    test('lays out the whole restored book chapter by chapter: scenes, paragraphs, and the learner\'s own Page 6 with its feather', () => {
        renderModal();
        const book = screen.getByTestId('tome-anthology-book');
        expect(book).toHaveClass('min-w-0', 'max-w-full');
        expect(screen.getByTestId('tome-anthology-summary')).toHaveTextContent('3 of 30 pages lit · 1 page of your own');

        // Only chapters that hold something are laid out, in book order, each with an honest progress pill.
        const chapters = within(book).getAllByTestId(/^tome-anthology-chapter-(?!progress)/);
        expect(chapters.map((chapter) => chapter.getAttribute('data-testid'))).toEqual([`tome-anthology-chapter-${GOLDEN}`, `tome-anthology-chapter-${MOONLIT}`]);
        expect(screen.getByTestId(`tome-anthology-chapter-progress-${GOLDEN}`)).toHaveTextContent('2 of 5 pages lit');
        expect(screen.getByTestId(`tome-anthology-chapter-progress-${MOONLIT}`)).toHaveTextContent('1 of 5 pages lit');
        expect(screen.getByRole('heading', { level: 3, name: 'Lost Clockwork Library' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 3, name: 'Moonlit Botanical Observatory' })).toBeInTheDocument();

        // Every lit page shows its lit illustration and its English paragraph with the practised words underlined.
        [1, 2].forEach((pageNumber) => {
            expect(screen.getByTestId(`tome-anthology-scene-${GOLDEN}-${pageNumber}`)).toHaveAttribute('data-restored', 'true');
            expect(screen.getByTestId(`tome-anthology-scene-${GOLDEN}-${pageNumber}`).querySelector('[data-testid="story-scene-fog"]')).toBeNull();
            expect(screen.getByTestId(`tome-anthology-pageheading-${GOLDEN}-${pageNumber}`)).toHaveTextContent(GOLDEN_STORY_CHAPTER.pages[pageNumber - 1].title);
            const paragraph = screen.getByTestId(`tome-anthology-paragraph-${GOLDEN}-${pageNumber}`);
            expect(paragraph).toHaveAttribute('lang', 'en');
            expect(paragraph).toHaveTextContent(GOLDEN_STORY_CHAPTER.pages[pageNumber - 1].paragraph);
            expect(paragraph).toHaveClass('[overflow-wrap:anywhere]');
        });
        expect(screen.getAllByText('walks').some((node) => node.tagName === 'MARK')).toBe(true);
        expect(screen.getByTestId(`tome-anthology-page-${MOONLIT}-1`)).toHaveAttribute('data-book-page', '6');
        expect(screen.getByTestId(`tome-anthology-page-${GOLDEN}-2`)).toHaveAttribute('data-book-page', '2');

        // Page 6 follows its chapter as a quote block marked with a feather.
        const myPage = screen.getByTestId(`tome-anthology-mypage-${GOLDEN}`);
        expect(myPage.tagName).toBe('BLOCKQUOTE');
        expect(myPage).toHaveAttribute('lang', 'en');
        expect(myPage).toHaveTextContent('My Page 6');
        expect(myPage).toHaveTextContent(PAGE6_TEXT);
        expect(myPage.querySelector('svg.lucide-feather')).not.toBeNull();
        expect(screen.queryByTestId(`tome-anthology-mypage-${MOONLIT}`)).toBeNull();

        // Spoiler guard: nothing still under mist is rendered.
        expect(document.body.textContent ?? '').not.toContain(GOLDEN_STORY_CHAPTER.pages[2].paragraph);
        expect(document.body.textContent ?? '').not.toContain(MOONLIT_OBSERVATORY_CHAPTER.pages[1].paragraph);
        expect(screen.queryByTestId('tome-anthology-page-3')).toBeNull();
        expect(screen.queryByTestId('tome-anthology-empty')).toBeNull();
    });

    test('the contents list and the mist note are honest and forward-looking, in text only', () => {
        renderModal();
        const contents = screen.getByTestId('tome-anthology-contents');
        expect(within(contents).getAllByTestId(/^tome-anthology-contents-/)).toHaveLength(2);
        expect(screen.getByTestId(`tome-anthology-contents-${GOLDEN}`)).toHaveTextContent('Chapter 1 · Lost Clockwork Library — 2 of 5 pages lit · your Page 6');
        expect(screen.getByTestId(`tome-anthology-contents-${MOONLIT}`)).toHaveTextContent('Chapter 2 · Moonlit Botanical Observatory — 1 of 5 pages lit');
        expect(contents.querySelectorAll('button, a')).toHaveLength(0);
        expect(screen.getByText(TOME_ANTHOLOGY_COPY.en.mistNote)).toBeInTheDocument();
    });

    test('the book itself holds no control of any kind, and no button is ever nested in another', () => {
        const { container } = renderModal();
        expect(screen.getByTestId('tome-anthology-book').querySelectorAll(CONTROL_SELECTOR)).toHaveLength(0);
        // The only controls in the whole dialog are Close and Print.
        expect(Array.from(screen.getByRole('dialog').querySelectorAll('button')).map((button) => button.getAttribute('data-testid')))
            .toEqual(['tome-anthology-close', 'print-tome-anthology']);
        expect(nestedButtons(document.body)).toEqual([]);
        expect(container).toBeInTheDocument();
    });

    test('Close and Print are real >= 44px buttons named for assistive technology', () => {
        renderModal();
        const close = screen.getByTestId('tome-anthology-close');
        expect(close.tagName).toBe('BUTTON');
        expect(close).toHaveAttribute('type', 'button');
        expect(close).toHaveClass('min-h-[44px]', 'min-w-[44px]');
        expect(close).toHaveAccessibleName('Close the anthology');

        const print = screen.getByTestId('print-tome-anthology');
        expect(print.tagName).toBe('BUTTON');
        expect(print).toHaveAttribute('type', 'button');
        expect(print).toHaveClass('min-h-[44px]');
        expect(print).toBeEnabled();
        expect(print).toHaveAccessibleName('Print My Storybook Keepsake');
        expect(print).toHaveTextContent('Print My Storybook Keepsake');
    });

    test('states the local-only privacy notice on screen, exactly, in both languages', () => {
        const { unmount } = renderModal();
        expect(screen.getByTestId('tome-anthology-privacy')).toHaveTextContent('Personal local storybook keepsake — no student name, no scores, never uploaded');
        unmount();
        renderModal({ language: 'zh' });
        expect(screen.getByTestId('tome-anthology-privacy')).toHaveTextContent('个人本地绘本纪念册——没有学生姓名、没有分数、绝不上传');
    });

    test('keeps the whole dialog shame-free in English and Chinese, with the bilingual labels the spec names', () => {
        const { unmount } = renderModal({ language: 'en' });
        expect(document.body.textContent ?? '').not.toMatch(SHAME_FREE);
        unmount();
        renderModal({ language: 'zh' });
        expect(screen.getByRole('dialog', { name: '我的典籍选集' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '合上选集' })).toBeInTheDocument();
        expect(screen.getByTestId('print-tome-anthology')).toHaveTextContent('打印我的绘本纪念册');
        expect(screen.getByTestId('tome-anthology-summary')).toHaveTextContent('已点亮 3/30 页 · 1 页续写');
        expect(screen.getByTestId(`tome-anthology-chapter-progress-${GOLDEN}`)).toHaveTextContent('已点亮 2/5 页');
        expect(screen.getByRole('heading', { level: 3, name: '目录' })).toBeInTheDocument();
        expect(screen.getByTestId('tome-anthology-contents')).toHaveTextContent('第 1 章 · 失落的发条图书馆 — 已点亮 2/5 页 · 你的第 6 页');
        expect(screen.getByTestId(`tome-anthology-mypage-${GOLDEN}`)).toHaveTextContent('我的第 6 页');
        // The story itself stays English under a Chinese chrome; only titles are bilingual.
        expect(screen.getByTestId(`tome-anthology-paragraph-${GOLDEN}-1`)).toHaveTextContent(GOLDEN_STORY_CHAPTER.pages[0].paragraph);
        expect(screen.getByTestId(`tome-anthology-pageheading-${GOLDEN}-1`)).toHaveTextContent(GOLDEN_STORY_CHAPTER.pages[0].titleZh);
        expect(document.body.textContent ?? '').not.toMatch(SHAME_FREE);
    });

    test('the copy module keeps EN and ZH in exact key parity and both free of penalty vocabulary', () => {
        expect(Object.keys(TOME_ANTHOLOGY_COPY.zh).sort()).toEqual(Object.keys(TOME_ANTHOLOGY_COPY.en).sort());
        expect(Object.values(TOME_ANTHOLOGY_COPY.en).join(' ')).not.toMatch(SHAME_FREE);
        expect(Object.values(TOME_ANTHOLOGY_COPY.zh).join(' ')).not.toMatch(SHAME_FREE);
        expect(TOME_ANTHOLOGY_COPY.en.print).toBe('Print My Storybook Keepsake');
        expect(TOME_ANTHOLOGY_COPY.zh.print).toBe('打印我的绘本纪念册');
        expect(TOME_ANTHOLOGY_COPY.en.privacyNotice).toBe('Personal local storybook keepsake — no student name, no scores, never uploaded');
        expect(tomeAnthologyCopy('zh').title).toBe('我的典籍选集');
        expect(tomeAnthologySummary({ totalLitPages: 4, totalStoryPages: 30, authoredPagesCount: 0 }, tomeAnthologyCopy('en'))).toBe('4 of 30 pages lit');
        expect(tomeAnthologySummary({ totalLitPages: 4, totalStoryPages: 30, authoredPagesCount: 2 }, tomeAnthologyCopy('en'))).toBe('4 of 30 pages lit · 2 pages of your own');
        expect(tomeAnthologySummary({ totalLitPages: 0, totalStoryPages: 30, authoredPagesCount: 1 }, tomeAnthologyCopy('zh'))).toBe('已点亮 0/30 页 · 1 页续写');
    });

    test('moves focus into the dialog on open, traps Tab inside, and returns focus to the trigger on close', () => {
        const onClose = jest.fn();
        const ui = (open: boolean) => (
            <>
                <button type="button" data-testid="trigger">Open the anthology</button>
                <MyTomeAnthologyModal open={open} anthology={sampleAnthology()} language="en" onClose={onClose} />
            </>
        );
        const { rerender } = render(ui(false));
        const trigger = screen.getByTestId('trigger');
        trigger.focus();
        expect(document.activeElement).toBe(trigger);

        rerender(ui(true));
        const dialog = screen.getByRole('dialog', { name: 'My Living Tome Anthology' });
        expect(document.activeElement).toBe(dialog);

        const first = screen.getByTestId('tome-anthology-close');
        const last = screen.getByTestId('print-tome-anthology');
        last.focus();
        fireEvent.keyDown(last, { key: 'Tab' });
        expect(document.activeElement).toBe(first);
        fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
        expect(document.activeElement).toBe(last);
        fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
        expect(document.activeElement).toBe(last);

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(trigger);
        rerender(ui(false));
        expect(screen.queryByTestId('tome-anthology-modal')).toBeNull();
        expect(printViewMock).not.toHaveBeenCalled();
    });

    test('Escape and the backdrop close it, and a click inside does not', () => {
        const { onClose } = renderModal();
        fireEvent.click(screen.getByRole('dialog', { name: 'My Living Tome Anthology' }));
        fireEvent.click(screen.getByTestId('tome-anthology-book'));
        expect(onClose).not.toHaveBeenCalled();
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByTestId('tome-anthology-backdrop'));
        expect(onClose).toHaveBeenCalledTimes(2);
        fireEvent.click(screen.getByTestId('tome-anthology-close'));
        expect(onClose).toHaveBeenCalledTimes(3);
    });

    test('returns focus to the trigger the host names, even when something else held focus when the anthology opened', () => {
        const onClose = jest.fn();
        const ui = (open: boolean, trigger: HTMLElement | null) => (
            <>
                <button type="button" data-testid="trigger">Open the anthology</button>
                <button type="button" data-testid="other">Somewhere else</button>
                <MyTomeAnthologyModal open={open} anthology={sampleAnthology()} language="en" onClose={onClose} returnFocusTo={trigger} />
            </>
        );
        const { rerender } = render(ui(false, null));
        const trigger = screen.getByTestId('trigger');
        screen.getByTestId('other').focus();
        rerender(ui(true, trigger));
        expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'My Living Tome Anthology' }));
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(trigger);
    });

    test('exposes reduced-motion state', () => {
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        renderModal();
        expect(screen.getByTestId('tome-anthology-modal')).toHaveAttribute('data-reduced-motion', 'true');
    });

    test('re-renders from the live model: more lit pages appear, and a model emptied behind the dialog shows the calm empty state', () => {
        const anthology = sampleAnthology();
        const { rerender } = render(
            <MyTomeAnthologyModal open anthology={anthology} language="en" onClose={jest.fn()} />
        );
        expect(screen.getAllByTestId(/^tome-anthology-page-/)).toHaveLength(3);

        const myPages: Record<string, MyStoryPageEntry> = { [GOLDEN]: { packId: GOLDEN, text: PAGE6_TEXT, updatedAt: NOW } };
        const grown = buildTomeAnthology({
            libraryProgress: deriveTomeLibraryProgress({ events: [...solvedFamilies(0, 6), ...solvedFamilies(1, 1), ...solvedFamilies(5, 2)], myPages }),
            myPages
        });
        rerender(<MyTomeAnthologyModal open anthology={grown} language="en" onClose={jest.fn()} />);
        expect(screen.getAllByTestId(/^tome-anthology-page-/)).toHaveLength(8);
        expect(screen.getByTestId('tome-anthology-summary')).toHaveTextContent('8 of 30 pages lit · 1 page of your own');
        expect(screen.getByTestId(`tome-anthology-page-${GOLDEN}-5`)).toBeInTheDocument();

        rerender(<MyTomeAnthologyModal open anthology={buildTomeAnthology({ libraryProgress: deriveTomeLibraryProgress({ events: [] }) })} language="en" onClose={jest.fn()} />);
        expect(screen.getByTestId('tome-anthology-modal')).toHaveAttribute('data-has-content', 'false');
        expect(screen.getByTestId('tome-anthology-empty')).toHaveTextContent('Your anthology is waiting for its first page');
        expect(screen.queryByTestId('print-tome-anthology')).not.toBeInTheDocument();
        expect(screen.getByTestId('tome-anthology-close')).toBeInTheDocument();
        expect(screen.getByTestId('tome-anthology-privacy')).toBeInTheDocument();
    });

    // ----------------------------------------------------------------------------------------------
    // Print My Storybook Keepsake
    // ----------------------------------------------------------------------------------------------
    describe('Print My Storybook Keepsake', () => {
        afterEach(() => {
            // The integration tests swap in the real print view and spy on `window.open` / `setTimeout`;
            // every other test expects the plain recording mock.
            printViewMock.mockReset();
            jest.restoreAllMocks();
        });
        test('hands one dedicated clean print container to openNodePrintView: the book plus the privacy notice, and nothing else', () => {
            renderModal();
            // Nothing printable is mounted while the learner is only reading.
            expect(document.querySelector('[data-testid="tome-anthology-print-sheet"]')).toBeNull();

            fireEvent.click(screen.getByTestId('print-tome-anthology'));

            expect(printViewMock).toHaveBeenCalledTimes(1);
            const [sheet, title] = printViewMock.mock.calls[0] as unknown as [HTMLElement, string];
            expect(title).toBe('My Living Tome Anthology · Storybook Keepsake');
            expect(sheet).toBeInstanceOf(HTMLElement);
            expect(sheet).toHaveAttribute('data-testid', 'tome-anthology-print-sheet');
            expect(sheet.tagName).toBe('ARTICLE');
            expect(sheet).toHaveAttribute('lang', 'en');
            expect(sheet).toHaveAttribute('data-lit-pages', '3');

            // The explicit local-only notice is printed, and the paper is named as the keepsake.
            expect(sheet.querySelector('[data-testid="tome-anthology-print-privacy"]')).toHaveTextContent('Personal local storybook keepsake — no student name, no scores, never uploaded');
            expect(sheet.querySelector('h1')).toHaveTextContent('My Living Tome Anthology');
            expect(sheet.querySelector('[data-testid="tome-anthology-print-summary"]')).toHaveTextContent('3 of 30 pages lit · 1 page of your own');

            // The whole restored book is on the paper: every lit illustration, title, and paragraph, and the Page 6 quote.
            [1, 2].forEach((pageNumber) => {
                expect(sheet.querySelector(`[data-testid="tome-anthology-print-scene-${GOLDEN}-${pageNumber}"]`)).toHaveAttribute('data-restored', 'true');
                expect(sheet.querySelector(`[data-testid="tome-anthology-print-page-${GOLDEN}-${pageNumber}"]`)).toHaveTextContent(GOLDEN_STORY_CHAPTER.pages[pageNumber - 1].paragraph);
                expect(sheet.querySelector(`[data-testid="tome-anthology-print-pageheading-${GOLDEN}-${pageNumber}"]`)).toHaveTextContent(GOLDEN_STORY_CHAPTER.pages[pageNumber - 1].title);
            });
            expect(sheet.querySelector(`[data-testid="tome-anthology-print-page-${MOONLIT}-1"]`)).toHaveTextContent(MOONLIT_OBSERVATORY_CHAPTER.pages[0].paragraph);
            expect(sheet.querySelectorAll('[data-testid^="tome-anthology-print-page-"]')).toHaveLength(3);
            expect(sheet.querySelector(`[data-testid="tome-anthology-print-mypage-${GOLDEN}"]`)).toHaveTextContent(PAGE6_TEXT);
            expect(sheet.querySelector(`[data-testid="tome-anthology-print-mypage-${GOLDEN}"] svg.lucide-feather`)).not.toBeNull();

            // Zero dialog chrome, zero name fields, zero private nodes, zero spoilers, zero penalty vocabulary.
            expect(sheet.querySelectorAll(CONTROL_SELECTOR)).toHaveLength(0);
            expect(sheet.querySelector('[data-export-private]')).toBeNull();
            expect(sheet.querySelector('[data-testid="tome-anthology-close"]')).toBeNull();
            expect(sheet.querySelector('[data-testid="print-tome-anthology"]')).toBeNull();
            expect(sheet.querySelector('[data-testid="tome-anthology-modal"]')).toBeNull();
            expect(sheet.textContent ?? '').not.toContain(GOLDEN_STORY_CHAPTER.pages[2].paragraph);
            expect(sheet.textContent ?? '').not.toContain(MOONLIT_OBSERVATORY_CHAPTER.pages[1].paragraph);
            expect(sheet.textContent ?? '').not.toMatch(SHAME_FREE);
            expect(sheet.textContent ?? '').not.toMatch(/percentile|ability label|\bmastery\b|\bXP\b/i);
            expect(sheet.className).not.toMatch(/\bhidden\b/);
            // Paper is paper: a fixed light sheet, whatever the device theme.
            expect(sheet).toHaveClass('bg-white', 'text-slate-900', 'print:shadow-none');

            // The sheet existed only for that print call: it is gone again, and the dialog is untouched.
            expect(document.querySelector('[data-testid="tome-anthology-print-sheet"]')).toBeNull();
            expect(screen.getByRole('dialog', { name: 'My Living Tome Anthology' })).toBeInTheDocument();
            expect(screen.getAllByTestId(/^tome-anthology-page-/)).toHaveLength(3);
        });

        test('prints under the Chinese title and notice too, and only on request', () => {
            renderModal({ language: 'zh' });
            expect(printViewMock).not.toHaveBeenCalled();
            fireEvent.click(screen.getByTestId('print-tome-anthology'));
            const [sheet, title] = printViewMock.mock.calls[0] as unknown as [HTMLElement, string];
            expect(title).toBe('我的典籍选集 · 绘本纪念册');
            expect(sheet).toHaveAttribute('lang', 'zh-CN');
            expect(sheet.querySelector('[data-testid="tome-anthology-print-privacy"]')).toHaveTextContent('个人本地绘本纪念册——没有学生姓名、没有分数、绝不上传');
            expect(sheet.textContent ?? '').not.toMatch(SHAME_FREE);
            expect(sheet.querySelectorAll(CONTROL_SELECTOR)).toHaveLength(0);
        });

        test('the real print view receives the sanitized keepsake HTML, escaped title, and never a private node', () => {
            const actual = jest.requireActual('@/lib/exportReport') as typeof import('@/lib/exportReport');
            printViewMock.mockImplementationOnce(actual.openNodePrintView);
            const written: string[] = [];
            const printWindow = {
                document: { write: (value: string) => written.push(value), close: jest.fn() },
                focus: jest.fn(),
                print: jest.fn()
            } as unknown as Window;
            jest.spyOn(window, 'open').mockReturnValue(printWindow);

            renderModal();
            // The print view calls `print()` from a 300 ms timeout; run it at once for this assertion only.
            jest.spyOn(global, 'setTimeout').mockImplementation(((callback: TimerHandler) => {
                if (typeof callback === 'function') callback();
                return 1;
            }) as typeof setTimeout);
            fireEvent.click(screen.getByTestId('print-tome-anthology'));

            const html = written.join('');
            expect(html).toContain('<title>My Living Tome Anthology · Storybook Keepsake</title>');
            expect(html).toContain('Personal local storybook keepsake — no student name, no scores, never uploaded');
            // The paragraph is on the paper between its underlined practised words.
            expect(html).toContain('Behind them, the tall clock gate is stuck, and its big hands do not move.');
            expect(html).toContain('<mark class="rounded-xs bg-amber-500/25 text-inherit underline');
            expect(html).toContain(PAGE6_TEXT);
            expect(html).not.toContain(GOLDEN_STORY_CHAPTER.pages[2].paragraph);
            expect(html).not.toContain('data-export-private');
            expect(html).not.toContain('tome-anthology-close');
            expect(html).not.toContain('<button');
            expect(html).toContain('data-testid="tome-anthology-print-scene-');
            expect(html).toContain('<svg');
            expect(printWindow.print).toHaveBeenCalledTimes(1);
            expect(document.querySelector('[data-testid="tome-anthology-print-sheet"]')).toBeNull();
            expect(screen.getByRole('dialog', { name: 'My Living Tome Anthology' })).toBeInTheDocument();
        });

        test('a blocked popup never takes the dialog down: nothing is printed twice and the reader stays open', () => {
            const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
            const actual = jest.requireActual('@/lib/exportReport') as typeof import('@/lib/exportReport');
            printViewMock.mockImplementation(actual.openNodePrintView);
            jest.spyOn(window, 'open').mockReturnValue(null);

            const { onClose } = renderModal();
            fireEvent.click(screen.getByTestId('print-tome-anthology'));

            expect(printViewMock).toHaveBeenCalledTimes(1);
            expect(consoleError).toHaveBeenCalledTimes(1);
            expect(onClose).not.toHaveBeenCalled();
            expect(screen.getByRole('dialog', { name: 'My Living Tome Anthology' })).toBeInTheDocument();
            expect(document.querySelector('[data-testid="tome-anthology-print-sheet"]')).toBeNull();
        });

        test('offers no print button while there is nothing to print', () => {
            renderModal({ anthology: buildTomeAnthology({ libraryProgress: deriveTomeLibraryProgress({ events: [] }) }) });
            expect(screen.queryByTestId('print-tome-anthology')).not.toBeInTheDocument();
            expect(printViewMock).not.toHaveBeenCalled();
        });
    });
});

describe('TomeAnthologyTrigger · the calm desk button', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('renders nothing until there is a lit page or a Page 6 to show', () => {
        const empty = buildTomeAnthology({ libraryProgress: deriveTomeLibraryProgress({ events: [] }) });
        const { container } = render(<TomeAnthologyTrigger anthology={empty} language="en" onOpen={jest.fn()} />);
        expect(container).toBeEmptyDOMElement();
    });

    test('is a >= 44px button whose visible text is its accessible name, and it only hands itself back to the host', () => {
        const onOpen = jest.fn();
        render(<TomeAnthologyTrigger anthology={sampleAnthology()} language="en" onOpen={onOpen} />);
        const trigger = screen.getByTestId('open-tome-anthology');
        expect(trigger.tagName).toBe('BUTTON');
        expect(trigger).toHaveAttribute('type', 'button');
        expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
        expect(trigger).toHaveClass('min-h-[44px]', 'min-w-0', 'max-w-full');
        expect(trigger).not.toHaveAttribute('aria-label');
        expect(trigger).toHaveAccessibleName('My Living Tome Anthology 3 of 30 pages lit · 1 page of your own');
        expect(trigger).toHaveTextContent('My Living Tome Anthology');
        expect(screen.getByTestId('open-tome-anthology-summary')).toHaveTextContent('3 of 30 pages lit · 1 page of your own');
        expect(trigger.getAttribute('data-lit-pages')).toBe('3');
        expect(trigger.getAttribute('data-authored-pages')).toBe('1');
        expect(trigger.querySelector('button')).toBeNull();
        expect(nestedButtons(document.body)).toEqual([]);

        fireEvent.click(trigger);
        expect(onOpen).toHaveBeenCalledTimes(1);
        expect(onOpen.mock.calls[0][0]).toBe(trigger);
        expect(STORY_CHAPTERS).toHaveLength(6);
    });

    test('appears for a Page 6 alone and names the anthology in Chinese', () => {
        const myPages: Record<string, MyStoryPageEntry> = { [GOLDEN]: { packId: GOLDEN, text: PAGE6_TEXT, updatedAt: NOW } };
        const anthology = buildTomeAnthology({ libraryProgress: deriveTomeLibraryProgress({ events: [], myPages }), myPages });
        render(<TomeAnthologyTrigger anthology={anthology} language="zh" onOpen={jest.fn()} />);
        const trigger = screen.getByTestId('open-tome-anthology');
        expect(trigger).toHaveTextContent('我的典籍选集');
        expect(trigger).toHaveAccessibleName('我的典籍选集 已点亮 0/30 页 · 1 页续写');
        expect(trigger.querySelector('[lang="zh-CN"]')).toHaveTextContent('我的典籍选集');
    });
});
