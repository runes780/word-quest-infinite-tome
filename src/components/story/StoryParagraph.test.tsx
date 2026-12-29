import { fireEvent, render, screen, within } from '@testing-library/react';
import { StoryParagraph } from './StoryParagraph';
import { speakText } from '@/lib/tts';
import { splitStorySentences } from '@/lib/data/storyReadAlong';
import { STORY_CHAPTERS, type StoryChapterPage } from '@/lib/data/storyChapter';
import { STORY_WORD_GLOSSARY, lookupStoryWordNote, normalizeStoryWordKey } from '@/lib/data/storyWordGlossary';

jest.mock('@/lib/tts', () => ({
    speakText: jest.fn(),
    stopSpeech: jest.fn()
}));

const mockedSpeakText = speakText as jest.Mock;

const sentencesOf = (paragraph: string): string[] => splitStorySentences(paragraph);

/** As in StoryChapterCard.test.tsx: every verbatim, case-insensitive occurrence of a highlight word is underlined. */
function expectedMarkCount(page: { paragraph: string; highlightWords: readonly string[] }): number {
    return page.highlightWords.reduce(
        (sum, word) => sum + page.paragraph.split(new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi')).length - 1,
        0
    );
}

interface RenderOptions {
    page?: StoryChapterPage;
    sentences?: readonly string[];
    highlightWords?: readonly string[];
    activeSentenceIndex?: number | null;
    language?: 'en' | 'zh';
    ttsEnabled?: boolean;
    onHearWord?: () => void;
}

function renderParagraph({ page = STORY_CHAPTERS[0].pages[0], sentences, highlightWords, activeSentenceIndex = null, language = 'en', ttsEnabled, onHearWord }: RenderOptions = {}) {
    return render(
        <StoryParagraph
            sentences={sentences ?? sentencesOf(page.paragraph)}
            highlightWords={highlightWords ?? page.highlightWords}
            activeSentenceIndex={activeSentenceIndex}
            language={language}
            ttsEnabled={ttsEnabled}
            onHearWord={onHearWord}
        />
    );
}

const paragraph = (): HTMLElement => screen.getByTestId('story-paragraph-en');
const triggers = (): HTMLButtonElement[] => screen.getAllByTestId('story-word-trigger');
const note = (): HTMLElement => screen.getByTestId('story-word-note');

/** The one trigger whose visible word is `text` (a page may underline the same word twice, in different casings). */
const triggerShowing = (text: string): HTMLButtonElement[] =>
    triggers().filter((button) => button.textContent === text);

describe('StoryParagraph', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('keeps the restored page as plain prose with exactly one <mark> per highlighted word, with the new props optional', () => {
        const page = STORY_CHAPTERS[0].pages[0];
        renderParagraph();

        expect(paragraph()).toHaveAttribute('lang', 'en');
        expect(paragraph()).toHaveTextContent(page.paragraph);
        const marks = paragraph().querySelectorAll('mark');
        expect(marks).toHaveLength(expectedMarkCount(page));
        // The underlined word is still the <mark> itself, so text queries keep finding it exactly as before.
        expect(within(paragraph()).getByText('walks').tagName).toBe('MARK');
        expect(within(paragraph()).getByText('At nine o’clock').tagName).toBe('MARK');
        expect(within(paragraph()).getByText('every morning').tagName).toBe('MARK');
        const spans = paragraph().querySelectorAll('[data-story-sentence]');
        const sentences = sentencesOf(page.paragraph);
        expect(spans).toHaveLength(sentences.length);
        spans.forEach((span, index) => expect(span).toHaveTextContent(sentences[index]));
        // At rest there is no note, no live region (the summary page keeps exactly one polite status region), and nothing spoken.
        expect(screen.queryByTestId('story-word-note')).not.toBeInTheDocument();
        expect(screen.queryByRole('status')).toBeNull();
        expect(mockedSpeakText).not.toHaveBeenCalled();
    });

    test('wraps every glossary word in a keyboard-operable inline trigger that keeps its <mark> styling', () => {
        renderParagraph();

        const marks = Array.from(paragraph().querySelectorAll('mark'));
        expect(triggers()).toHaveLength(marks.length);
        marks.forEach((mark) => {
            const button = mark.parentElement as HTMLElement;
            expect(button.tagName).toBe('BUTTON');
            expect(button).toHaveAttribute('type', 'button');
            expect(button).toHaveAttribute('data-testid', 'story-word-trigger');
            expect(button).not.toHaveAttribute('tabindex', '-1');
            // The trigger is the word and nothing else: no glyph or hint text inside the sentence.
            expect(button.childNodes).toHaveLength(1);
            expect(button).toHaveTextContent(mark.textContent as string);
            expect(button).toHaveAttribute('title', 'Tap to see the word note');
            // Closed: expanded is false and no aria-controls is emitted (an idref must resolve).
            expect(button).toHaveAttribute('aria-expanded', 'false');
            expect(button).not.toHaveAttribute('aria-controls');
            expect(button).toHaveAttribute('data-word', normalizeStoryWordKey(mark.textContent as string));
            // Inline text flow, AA text colour inherited from the paragraph, a focus-visible ring, and calm motion.
            expect(button.className).toMatch(/\binline\b/);
            expect(button.className).toMatch(/\btext-inherit\b/);
            expect(button.className).toMatch(/focus-visible:ring-2/);
            expect(button.className).toMatch(/focus-visible:ring-primary\b/);
            expect(button.className).toMatch(/motion-reduce:transition-none/);
            expect(button.className).toMatch(/box-decoration-clone/);
            // The <mark> styling is unchanged: amber wash, the same underline in both themes.
            expect(mark.className).toMatch(/\bbg-amber-500\/25\b/);
            expect(mark.className).toMatch(/\bunderline\b/);
            expect(mark.className).toMatch(/decoration-amber-600\/80/);
            expect(mark.className).toMatch(/dark:decoration-amber-300\/80/);
            expect(mark.className).toMatch(/\btext-inherit\b/);
        });
    });

    test('keeps the triggers and their marks inside the sentence a Read-Along is highlighting', () => {
        const page = STORY_CHAPTERS[0].pages[0];
        renderParagraph({ activeSentenceIndex: 0 });

        const active = paragraph().querySelector('[data-active-sentence="true"]') as HTMLElement;
        const firstSentence = sentencesOf(page.paragraph)[0];
        expect(active).toHaveAttribute('data-story-sentence', '0');
        expect(active).toHaveTextContent(firstSentence);
        // Only this sentence's own underlined words sit inside it (the rest belong to later sentences).
        expect(active.querySelectorAll('mark')).toHaveLength(expectedMarkCount({ paragraph: firstSentence, highlightWords: page.highlightWords }));
        expect(active.querySelectorAll('[data-testid="story-word-trigger"]')).toHaveLength(active.querySelectorAll('mark').length);
        fireEvent.click(within(active).getAllByTestId('story-word-trigger')[1]);
        expect(note()).toBeInTheDocument();
        // The note is outside the sentence span: the highlighted sentence still reads exactly as before.
        expect(active).toHaveTextContent(sentencesOf(page.paragraph)[0]);
        expect(paragraph()).toHaveTextContent(page.paragraph);
    });

    test('opens one calm, export-private word note right below the paragraph on tap, where focus stays on the word', () => {
        const page = STORY_CHAPTERS[0].pages[0];
        renderParagraph();
        const walksNote = lookupStoryWordNote('walks')!;

        const trigger = triggerShowing('walks')[0];
        trigger.focus();
        fireEvent.click(trigger);
        expect(trigger).toHaveFocus();
        expect(trigger).toHaveAttribute('aria-expanded', 'true');
        expect(trigger).toHaveAttribute('aria-controls', note().id);
        expect(document.getElementById(trigger.getAttribute('aria-controls') as string)).toBe(note());

        // Directly below the paragraph, as its next sibling, and private like the story itself.
        expect(note().previousElementSibling).toBe(paragraph());
        expect(note().tagName).toBe('SECTION');
        expect(note()).toHaveAttribute('data-export-private', 'true');
        expect(note()).toHaveAttribute('data-word', 'walks');
        expect(note()).toHaveAccessibleName('walks');
        expect(screen.getByTestId('story-word-note-term')).toHaveTextContent('walks');
        expect(screen.getByTestId('story-word-note-term')).toHaveAttribute('lang', 'en');
        expect(note()).toHaveTextContent('verb · 3rd-person -s');
        expect(screen.getByTestId('story-word-note-meaning-en')).toHaveTextContent(walksNote.meaningEn);
        expect(screen.getByTestId('story-word-note-tip-en')).toHaveTextContent(walksNote.grammarTipEn);
        // English-first: the Chinese waits behind the peek, and the page text itself did not change.
        expect(screen.queryByTestId('story-word-note-zh')).not.toBeInTheDocument();
        expect(screen.queryByText(/[\u3400-\u9FFF]/)).not.toBeInTheDocument();
        expect(paragraph()).toHaveTextContent(page.paragraph);
        // The note is not a live region: the trigger's aria-expanded already reports the outcome.
        expect(screen.queryByRole('status')).toBeNull();
        expect(screen.queryByText(/wrong|fail|locked|punish/i)).not.toBeInTheDocument();

        // A second tap on the same word closes it; the trigger goes back to its resting state.
        fireEvent.click(trigger);
        expect(screen.queryByTestId('story-word-note')).not.toBeInTheDocument();
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        expect(trigger).not.toHaveAttribute('aria-controls');

        // The close button is a real, labelled 44px button that closes the note too.
        fireEvent.click(trigger);
        const close = screen.getByTestId('story-word-note-close');
        expect(close.tagName).toBe('BUTTON');
        expect(close).toHaveAttribute('type', 'button');
        expect(close).toHaveAttribute('aria-label', 'Close the word note');
        expect(close).toHaveClass('h-11', 'w-11', 'focus-visible:ring-2', 'focus-visible:ring-primary', 'motion-reduce:transition-none');
        fireEvent.click(close);
        expect(screen.queryByTestId('story-word-note')).not.toBeInTheDocument();
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    test('shows one note at a time: tapping another word swaps the note, and a word underlined twice opens the same note', () => {
        const pageFour = STORY_CHAPTERS[0].pages[3];
        renderParagraph({ page: pageFour });

        // Page 4 underlines "she" and "She": both occurrences are triggers for one note, and both report it open.
        const both = triggerShowing('she').concat(triggerShowing('She'));
        expect(both).toHaveLength(2);
        fireEvent.click(both[0]);
        expect(note()).toHaveAttribute('data-word', 'she');
        expect(screen.getByTestId('story-word-note-term')).toHaveTextContent('she');
        both.forEach((button) => {
            expect(button).toHaveAttribute('aria-expanded', 'true');
            expect(button).toHaveAttribute('aria-controls', note().id);
        });
        fireEvent.click(both[1]);
        expect(screen.queryByTestId('story-word-note')).not.toBeInTheDocument();

        fireEvent.click(triggerShowing('beside the fountain')[0]);
        expect(screen.getAllByTestId('story-word-note')).toHaveLength(1);
        expect(note()).toHaveAttribute('data-word', 'beside the fountain');
        both.forEach((button) => expect(button).toHaveAttribute('aria-expanded', 'false'));

        fireEvent.click(triggerShowing('in June')[0]);
        expect(screen.getAllByTestId('story-word-note')).toHaveLength(1);
        expect(screen.getByTestId('story-word-note-term')).toHaveTextContent('in June');
        expect(triggerShowing('beside the fountain')[0]).toHaveAttribute('aria-expanded', 'false');
    });

    test('closes the note by itself when the page text changes, and survives a re-render with the same text', () => {
        const pageOne = STORY_CHAPTERS[0].pages[0];
        const pageTwo = STORY_CHAPTERS[0].pages[1];
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        const { rerender } = renderParagraph({ page: pageOne });
        fireEvent.click(triggerShowing('walks')[0]);
        expect(note()).toBeInTheDocument();

        // A host that rebuilds the sentences array each render is not a page change.
        rerender(
            <StoryParagraph sentences={[...sentencesOf(pageOne.paragraph)]} highlightWords={[...pageOne.highlightWords]} activeSentenceIndex={null} />
        );
        expect(note()).toHaveAttribute('data-word', 'walks');
        expect(triggerShowing('walks')[0]).toHaveAttribute('aria-expanded', 'true');

        // The next question shows another page: the old note closes with it (previous-props pattern, no effect, no warning).
        rerender(<StoryParagraph sentences={sentencesOf(pageTwo.paragraph)} highlightWords={pageTwo.highlightWords} activeSentenceIndex={null} />);
        expect(screen.queryByTestId('story-word-note')).not.toBeInTheDocument();
        expect(paragraph()).toHaveTextContent(pageTwo.paragraph);
        expect(triggerShowing('walks')).toHaveLength(0);
        expect(triggerShowing('visited')[0]).toHaveAttribute('aria-expanded', 'false');

        // And a page that stops being shown (the stage re-veils its story) takes the note with it.
        fireEvent.click(triggerShowing('visited')[0]);
        expect(note()).toHaveAttribute('data-word', 'visited');
        rerender(<StoryParagraph sentences={[]} highlightWords={pageTwo.highlightWords} activeSentenceIndex={null} />);
        expect(screen.queryByTestId('story-word-note')).not.toBeInTheDocument();
        expect(paragraph().querySelectorAll('mark')).toHaveLength(0);

        expect(errorSpy.mock.calls.filter(([message]) => /useState|useEffect|act\(/.test(String(message)))).toEqual([]);
        errorSpy.mockRestore();
    });

    test('is English-first with a calm 44px Chinese peek under an English UI, reset for every freshly opened word', () => {
        renderParagraph();
        const walksNote = lookupStoryWordNote('walks')!;
        fireEvent.click(triggerShowing('walks')[0]);

        const peek = screen.getByTestId('story-word-note-toggle-zh');
        expect(peek.tagName).toBe('BUTTON');
        expect(peek).toHaveAttribute('type', 'button');
        expect(peek).toHaveClass('min-h-[44px]', 'focus-visible:ring-2', 'focus-visible:ring-primary', 'motion-reduce:transition-none');
        expect(peek).toHaveAttribute('aria-expanded', 'false');
        expect(peek).not.toHaveAttribute('aria-controls');
        expect(peek).toHaveTextContent('Peek at the Chinese');

        fireEvent.click(peek);
        expect(peek).toHaveAttribute('aria-expanded', 'true');
        expect(peek).toHaveTextContent('Hide the Chinese');
        const chinese = screen.getByTestId('story-word-note-zh');
        expect(peek).toHaveAttribute('aria-controls', chinese.id);
        expect(chinese).toHaveAttribute('lang', 'zh-CN');
        expect(screen.getByTestId('story-word-note-meaning-zh')).toHaveTextContent(walksNote.meaningZh);
        expect(screen.getByTestId('story-word-note-tip-zh')).toHaveTextContent(walksNote.grammarTipZh);
        // The English lines stay first and unchanged above the Chinese.
        expect(screen.getByTestId('story-word-note-meaning-en')).toHaveTextContent(walksNote.meaningEn);
        fireEvent.click(peek);
        expect(screen.queryByTestId('story-word-note-zh')).not.toBeInTheDocument();
        expect(peek).toHaveAttribute('aria-expanded', 'false');

        // A peek left open belongs to its word: the next word starts English-first again.
        fireEvent.click(peek);
        expect(screen.getByTestId('story-word-note-zh')).toBeInTheDocument();
        fireEvent.click(triggerShowing('reads')[0]);
        expect(screen.getByTestId('story-word-note-term')).toHaveTextContent('reads');
        expect(screen.queryByTestId('story-word-note-zh')).not.toBeInTheDocument();
        expect(screen.getByTestId('story-word-note-toggle-zh')).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByText(/wrong|fail|locked|punish/i)).not.toBeInTheDocument();
    });

    test('shows a smooth bilingual note under a Chinese UI, with Chinese labels and no peek needed', () => {
        const page = STORY_CHAPTERS[0].pages[0];
        const walksNote = lookupStoryWordNote('walks')!;
        const { rerender } = renderParagraph({ language: 'zh' });
        expect(triggers()[0]).toHaveAttribute('title', '点一下查看单词讲解');

        fireEvent.click(triggerShowing('walks')[0]);
        const chinese = screen.getByTestId('story-word-note-zh');
        expect(chinese).toHaveAttribute('lang', 'zh-CN');
        expect(screen.getByTestId('story-word-note-meaning-zh')).toHaveTextContent(walksNote.meaningZh);
        expect(screen.getByTestId('story-word-note-tip-zh')).toHaveTextContent(walksNote.grammarTipZh);
        expect(note()).toHaveTextContent('意思是');
        expect(note()).toHaveTextContent('小贴士');
        expect(note()).toHaveTextContent('动词 · 第三人称单数');
        // Bilingual: the English meaning and hook are right there above the Chinese.
        expect(screen.getByTestId('story-word-note-meaning-en')).toHaveTextContent(walksNote.meaningEn);
        expect(screen.getByTestId('story-word-note-tip-en')).toHaveTextContent(walksNote.grammarTipEn);
        expect(note()).toHaveAttribute('data-language', 'zh');
        expect(screen.queryByTestId('story-word-note-toggle-zh')).not.toBeInTheDocument();
        expect(screen.getByTestId('story-word-note-close')).toHaveAttribute('aria-label', '关闭单词讲解');

        // The UI language sets the peek's default even while a note is open.
        rerender(<StoryParagraph sentences={sentencesOf(page.paragraph)} highlightWords={page.highlightWords} activeSentenceIndex={null} language="en" />);
        expect(screen.queryByTestId('story-word-note-zh')).not.toBeInTheDocument();
        expect(screen.getByTestId('story-word-note-toggle-zh')).toHaveAttribute('aria-expanded', 'false');
        rerender(<StoryParagraph sentences={sentencesOf(page.paragraph)} highlightWords={page.highlightWords} activeSentenceIndex={null} language="zh" />);
        expect(screen.getByTestId('story-word-note-zh')).toBeInTheDocument();
    });

    test('offers a ≥44px Hear word button only while narration is on, speaks the canonical term in English, and lets a narrating host yield first', () => {
        const page = STORY_CHAPTERS[0].pages[0];
        const onHearWord = jest.fn();
        const { rerender, unmount } = renderParagraph({ onHearWord });
        fireEvent.click(triggerShowing('walks')[0]);
        expect(screen.queryByTestId('story-word-note-hear')).not.toBeInTheDocument();

        rerender(<StoryParagraph sentences={sentencesOf(page.paragraph)} highlightWords={page.highlightWords} activeSentenceIndex={null} ttsEnabled onHearWord={onHearWord} />);
        const hear = screen.getByTestId('story-word-note-hear');
        expect(hear.tagName).toBe('BUTTON');
        expect(hear).toHaveAttribute('type', 'button');
        expect(hear).toHaveClass('min-h-[44px]', 'focus-visible:ring-2', 'focus-visible:ring-primary', 'motion-reduce:transition-none');
        expect(hear).toHaveTextContent('Hear word');
        expect(screen.queryByText(/[\u3400-\u9FFF]/)).not.toBeInTheDocument();

        fireEvent.click(hear);
        expect(mockedSpeakText).toHaveBeenCalledTimes(1);
        expect(mockedSpeakText).toHaveBeenCalledWith('walks', 'en-US');
        expect(onHearWord).toHaveBeenCalledTimes(1);
        // The host yields before the word is spoken, so nothing it was narrating is left stranded.
        expect(onHearWord.mock.invocationCallOrder[0]).toBeLessThan(mockedSpeakText.mock.invocationCallOrder[0]);

        // A word underlined with a capital letter still speaks its dictionary form; a phrase speaks whole.
        unmount();
        const harbor = renderParagraph({ page: STORY_CHAPTERS[1].pages[3], ttsEnabled: true });
        fireEvent.click(triggerShowing('She')[0]);
        fireEvent.click(screen.getByTestId('story-word-note-hear'));
        expect(mockedSpeakText).toHaveBeenLastCalledWith('she', 'en-US');
        harbor.unmount();
        const letters = renderParagraph({ page: STORY_CHAPTERS[5].pages[4], ttsEnabled: true, language: 'zh' });
        fireEvent.click(triggerShowing('By dusk')[0]);
        expect(screen.getByTestId('story-word-note-hear')).toHaveTextContent('听发音');
        fireEvent.click(screen.getByTestId('story-word-note-hear'));
        expect(mockedSpeakText).toHaveBeenLastCalledWith('by dusk', 'en-US');
        letters.unmount();

        // Narration switched off in Settings while the note is open: the button leaves, the note stays.
        const { rerender: rerenderMuted } = renderParagraph({ page: STORY_CHAPTERS[0].pages[0], ttsEnabled: true });
        fireEvent.click(triggerShowing('walks')[0]);
        expect(screen.getByTestId('story-word-note-hear')).toBeInTheDocument();
        rerenderMuted(<StoryParagraph sentences={sentencesOf(STORY_CHAPTERS[0].pages[0].paragraph)} highlightWords={STORY_CHAPTERS[0].pages[0].highlightWords} activeSentenceIndex={null} ttsEnabled={false} />);
        expect(screen.queryByTestId('story-word-note-hear')).not.toBeInTheDocument();
        expect(note()).toHaveAttribute('data-word', 'walks');
    });

    test('gives every highlighted word on all 30 pages of all 6 chapters a trigger that opens its own note', () => {
        let triggerTotal = 0;
        STORY_CHAPTERS.forEach((chapter) => {
            chapter.pages.forEach((page) => {
                const { unmount } = renderParagraph({ page });
                const marks = paragraph().querySelectorAll('mark');
                expect(marks).toHaveLength(expectedMarkCount(page));
                // Every mark is interactive: each one sits directly inside its trigger, none is left plain.
                expect(triggers()).toHaveLength(marks.length);
                expect(paragraph().querySelectorAll('button > mark')).toHaveLength(marks.length);
                triggers().forEach((button) => {
                    fireEvent.click(button);
                    const expected = lookupStoryWordNote(button.textContent as string)!;
                    expect(note()).toHaveAttribute('data-word', button.getAttribute('data-word'));
                    expect(note()).toHaveAttribute('data-word', normalizeStoryWordKey(expected.term));
                    expect(screen.getByTestId('story-word-note-term')).toHaveTextContent(expected.term);
                    expect(screen.getByTestId('story-word-note-meaning-en')).toHaveTextContent(expected.meaningEn);
                    expect(screen.getByTestId('story-word-note-tip-en')).toHaveTextContent(expected.grammarTipEn);
                    expect(button).toHaveAttribute('aria-expanded', 'true');
                    fireEvent.click(screen.getByTestId('story-word-note-close'));
                    expect(screen.queryByTestId('story-word-note')).not.toBeInTheDocument();
                });
                triggerTotal += triggers().length;
                unmount();
            });
        });
        // 141 marks across the 30 pages (some words are underlined twice; Chapter 1 page 2 adds `dust` and `cog`), each one a trigger.
        expect(triggerTotal).toBe(141);
        expect(Object.keys(STORY_WORD_GLOSSARY)).toHaveLength(102);
    });

    test('keeps a highlighted word that has no glossary note as the plain, non-interactive underline', () => {
        renderParagraph({ sentences: ['The wibble lay quietly on the table.'], highlightWords: ['wibble', 'on the table'] });

        const marks = paragraph().querySelectorAll('mark');
        expect(marks).toHaveLength(2);
        const [wibble, onTheTable] = Array.from(marks);
        expect(wibble).toHaveTextContent('wibble');
        expect(wibble.parentElement?.tagName).toBe('SPAN');
        expect(wibble).toHaveClass('underline', 'decoration-amber-600/80');
        expect(onTheTable.parentElement?.tagName).toBe('BUTTON');
        expect(triggers()).toHaveLength(1);
        fireEvent.click(triggers()[0]);
        expect(note()).toHaveAttribute('data-word', 'on the table');
    });

    test('renders plain text when nothing is highlighted', () => {
        renderParagraph({ sentences: ['A quiet page.'], highlightWords: [] });
        expect(paragraph()).toHaveTextContent('A quiet page.');
        expect(paragraph().querySelector('mark')).toBeNull();
        expect(paragraph().querySelector('button')).toBeNull();
    });

    test('keeps AA text contrast and calm motion on the note and its controls in both themes', () => {
        renderParagraph({ ttsEnabled: true });
        fireEvent.click(triggerShowing('walks')[0]);
        expect(screen.getByTestId('story-word-note-term').className).toMatch(/\btext-foreground\b/);
        expect(screen.getByTestId('story-word-note-meaning-en').className).toMatch(/\btext-foreground\b/);
        // Secondary copy uses the AA secondary-foreground token, never muted-foreground.
        expect(screen.getByTestId('story-word-note-tip-en').className).toMatch(/\btext-secondary-foreground\b/);
        // `getAttribute`, not `.className`: an inline SVG icon's className is an object, not a string.
        note().querySelectorAll('*').forEach((element) => expect(element.getAttribute('class') ?? '').not.toMatch(/\btext-muted-foreground\b/));
        // The close button is a fixed 44×44px square; the other two are ≥ 44px tall. All share the ring and calm motion.
        expect(screen.getByTestId('story-word-note-close')).toHaveClass('h-11', 'w-11', 'motion-reduce:transition-none', 'focus-visible:ring-2', 'focus-visible:ring-primary');
        ['story-word-note-hear', 'story-word-note-toggle-zh'].forEach((id) => {
            expect(screen.getByTestId(id)).toHaveClass('min-h-[44px]', 'motion-reduce:transition-none', 'focus-visible:ring-2', 'focus-visible:ring-primary');
        });
    });
});
