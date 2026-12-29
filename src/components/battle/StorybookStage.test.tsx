import { fireEvent, render, screen, within } from '@testing-library/react';
import {
    STORYBOOK_STAGE_UNVEILED_STORY_ID,
    selectStageStoryBeat,
    selectStageStoryBeatSentences,
    selectStageStoryPage,
    splitStorySentencesZh,
    StorybookStage
} from './StorybookStage';
import { translations } from '@/lib/translations';
import { speakText } from '@/lib/tts';
import { GOLDEN_UNIT_PACK } from '@/lib/data/goldenUnitPack';
import { CLOUDBRIDGE_WEATHER_CHAPTER, getStoryChapterForPack, STORY_CHAPTERS, type StoryChapterPage } from '@/lib/data/storyChapter';
import { buildHighlightPattern, splitStorySentences } from '@/lib/data/storyReadAlong';
import { lookupStoryWordNote } from '@/lib/data/storyWordGlossary';
import type { Monster } from '@/store/gameStore';

jest.mock('@/lib/tts', () => ({
    speakText: jest.fn(),
    stopSpeech: jest.fn()
}));

const mockedSpeakText = speakText as jest.Mock;

const packQuestion: Monster & { contentPackId?: string } = {
    id: 101,
    type: 'grammar',
    question: 'Yesterday, Mia ___ (visit) the clock tower.',
    options: ['visited', 'visits', 'visit', 'visiting'],
    correct_index: 0,
    explanation: 'Yesterday marks past time.',
    skillTag: 'past_tense:regular',
    difficulty: 'medium',
    questionMode: 'choice',
    correctAnswer: 'visited',
    learningObjectiveId: 'past_tense_basic',
    contentPackId: GOLDEN_UNIT_PACK.packId
};

describe('StorybookStage', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });
    test('maps question progress monotonically across chapter story pages', () => {
        const chapter = getStoryChapterForPack(GOLDEN_UNIT_PACK.packId)!;
        expect(selectStageStoryPage(chapter.pages, 0, 10)?.pageNumber).toBe(1);
        expect(selectStageStoryPage(chapter.pages, 4, 10)?.pageNumber).toBe(3);
        expect(selectStageStoryPage(chapter.pages, 9, 10)?.pageNumber).toBe(5);
        expect(selectStageStoryPage([], 0, 5)).toBeNull();
    });

    test('renders the chapter inline SVG scene fogged before answering and illuminated when solved, never leaking the answer', () => {
        const { rerender } = render(
            <StorybookStage
                currentQuestion={packQuestion}
                packId={GOLDEN_UNIT_PACK.packId}
                chapterTitle={GOLDEN_UNIT_PACK.title}
                currentIndex={0}
                totalQuestions={10}
                showResult={false}
                isCorrect={false}
                language="en"
                t={translations.en}
            />
        );

        const stage = screen.getByTestId('storybook-stage');
        expect(stage).toHaveAttribute('data-illuminated', 'false');
        expect(screen.getByTestId('story-scene')).toHaveAttribute('data-restored', 'false');
        expect(screen.getByTestId('storybook-stage-gremlin')).toHaveTextContent('Clock-Thief Gremlin');
        expect(screen.getByTestId('tome-companion')).toBeInTheDocument();
        expect(screen.queryByTestId('storybook-stage-unveiled-story')).not.toBeInTheDocument();
        expect(stage).not.toHaveTextContent('visited');

        rerender(
            <StorybookStage
                currentQuestion={packQuestion}
                packId={GOLDEN_UNIT_PACK.packId}
                chapterTitle={GOLDEN_UNIT_PACK.title}
                currentIndex={0}
                totalQuestions={10}
                showResult
                isCorrect
                language="en"
                t={translations.en}
            />
        );

        expect(screen.getByTestId('storybook-stage')).toHaveAttribute('data-illuminated', 'true');
        expect(screen.getByTestId('story-scene')).toHaveAttribute('data-restored', 'true');
        // After answering, Lumi yields to the feedback drawer so no duplicate companion mounts.
        expect(screen.queryByTestId('tome-companion')).not.toBeInTheDocument();
        expect(screen.getByTestId('storybook-stage-status')).toHaveTextContent(/Page illuminated/i);
        // Living Tome V6.2: solving a page unveils its English story paragraph immediately, with an optional Chinese peek.
        const story = screen.getByTestId('storybook-stage-unveiled-story');
        expect(story).toHaveAttribute('data-export-private', 'true');
        expect(story).toHaveTextContent(/Mia walks to the library/i);
        expect(screen.queryByTestId('storybook-stage-story-zh')).not.toBeInTheDocument();
        fireEvent.click(screen.getByTestId('storybook-stage-zh-peek'));
        expect(screen.getByTestId('storybook-stage-story-zh')).toHaveTextContent(/米娅/);
    });

    test('falls back cleanly to the offline tome folio vignette for custom packs without built-in scenes', () => {
        render(
            <StorybookStage
                currentQuestion={{ ...packQuestion, contentPackId: 'custom-teacher-pack' }}
                packId="custom-teacher-pack"
                chapterTitle="Custom Classroom Pack"
                currentIndex={0}
                totalQuestions={4}
                showResult={false}
                isCorrect={false}
                language="zh"
                t={translations.zh as unknown as (typeof translations)['en']}
            />
        );

        expect(screen.getByTestId('storybook-stage-folio')).toHaveAttribute('data-restored', 'false');
        expect(screen.queryByTestId('story-scene')).not.toBeInTheDocument();
        expect(screen.getByTestId('storybook-stage')).toHaveTextContent('Custom Classroom Pack');
    });

    // ----------------------------------------------------------------------------------------------
    // Living Tome V6 · LingQ-style offline word notes inside the unveiled story page
    // ----------------------------------------------------------------------------------------------
    describe('Living Tome V6 · Story Word Notes', () => {
        const stageProps = (overrides: Partial<React.ComponentProps<typeof StorybookStage>> = {}) => ({
            currentQuestion: packQuestion,
            packId: GOLDEN_UNIT_PACK.packId,
            chapterTitle: GOLDEN_UNIT_PACK.title,
            currentIndex: 0,
            totalQuestions: 10,
            showResult: true,
            isCorrect: true,
            language: 'en' as const,
            t: translations.en,
            ...overrides
        });
        const story = (): HTMLElement => screen.getByTestId('storybook-stage-unveiled-story');
        /** The trigger around the first underline showing `text` (a page may underline the same word twice). */
        const triggerShowing = (text: string): HTMLButtonElement =>
            within(story()).getAllByText(text)[0].closest('button') as HTMLButtonElement;

        test('makes every underlined word a tappable note with Hear word when narration is on, and closes it on the next page', () => {
            const { rerender } = render(<StorybookStage {...stageProps({ ttsEnabled: true })} />);

            const marks = story().querySelectorAll('mark');
            expect(marks.length).toBeGreaterThan(0);
            expect(story().querySelectorAll('[data-testid="story-word-trigger"]')).toHaveLength(marks.length);
            expect(screen.queryByTestId('story-word-note')).not.toBeInTheDocument();
            expect(screen.queryByTestId('storybook-stage-story-zh')).not.toBeInTheDocument();

            fireEvent.click(triggerShowing('walks'));
            const wordNote = screen.getByTestId('story-word-note');
            expect(story()).toContainElement(wordNote);
            expect(wordNote).toHaveAttribute('data-export-private', 'true');
            expect(wordNote).toHaveAttribute('data-word', 'walks');
            expect(wordNote).toHaveTextContent('verb · 3rd-person -s');
            expect(wordNote).not.toHaveTextContent(/[\u3400-\u9FFF]/);
            expect(mockedSpeakText).not.toHaveBeenCalled();

            fireEvent.click(screen.getByTestId('story-word-note-hear'));
            expect(screen.getByTestId('story-word-note-hear')).toHaveClass('min-h-[44px]');
            expect(mockedSpeakText).toHaveBeenCalledTimes(1);
            expect(mockedSpeakText).toHaveBeenLastCalledWith('walks', 'en-US');

            // The stage never scores or stores anything: the note only reads.
            expect(screen.getByTestId('storybook-stage')).toHaveAttribute('data-illuminated', 'true');
            expect(screen.queryByText(/wrong|fail|locked|punish/i)).not.toBeInTheDocument();

            // The next question unveils another page: the note belonged to the old one and is gone.
            rerender(<StorybookStage {...stageProps({ ttsEnabled: true, currentIndex: 4 })} />);
            expect(story()).toHaveTextContent('Last night Leo saw a glowing owl');
            expect(screen.queryByTestId('story-word-note')).not.toBeInTheDocument();
            expect(triggerShowing('saw')).toHaveAttribute('aria-expanded', 'false');
        });

        test('offers the note without Hear word while narration is off, with Chinese chrome under a Chinese UI', () => {
            const { unmount } = render(<StorybookStage {...stageProps({ language: 'zh', t: translations.zh as unknown as (typeof translations)['en'] })} />);

            fireEvent.click(triggerShowing('walks'));
            const wordNote = screen.getByTestId('story-word-note');
            expect(wordNote).toHaveAttribute('data-language', 'zh');
            // Bilingual at once under a Chinese UI, and no speech control without Narration.
            expect(within(wordNote).getByTestId('story-word-note-meaning-zh')).toHaveTextContent(/[\u3400-\u9FFF]/);
            expect(screen.queryByTestId('story-word-note-hear')).not.toBeInTheDocument();
            expect(screen.queryByTestId('storybook-stage-listen')).not.toBeInTheDocument();
            expect(screen.queryByTestId('story-word-note-toggle-zh')).not.toBeInTheDocument();
            expect(screen.getByTestId('story-word-note-close')).toHaveAttribute('aria-label', '关闭单词讲解');
            expect(mockedSpeakText).not.toHaveBeenCalled();
            unmount();

            // Narration on: the note offers 听发音 and speaks the word in English.
            render(<StorybookStage {...stageProps({ language: 'zh', ttsEnabled: true, t: translations.zh as unknown as (typeof translations)['en'] })} />);
            fireEvent.click(triggerShowing('walks'));
            fireEvent.click(screen.getByTestId('story-word-note-hear'));
            expect(screen.getByTestId('story-word-note-hear')).toHaveTextContent('听发音');
            expect(mockedSpeakText).toHaveBeenLastCalledWith('walks', 'en-US');
        });
    });

    // ----------------------------------------------------------------------------------------------
    // Living Tome V6.2 · Incremental beat-by-beat story unveiling
    // ----------------------------------------------------------------------------------------------
    describe('selectStageStoryBeat · incremental beat-by-beat story (Living Tome V6.2)', () => {
        const chapter = getStoryChapterForPack(GOLDEN_UNIT_PACK.packId)!;
        const pages = chapter.pages;

        test('keeps selectStageStoryPage backward-compatible: both helpers always agree on the page', () => {
            for (let total = 1; total <= 16; total += 1) {
                for (let index = 0; index < total; index += 1) {
                    const beat = selectStageStoryBeat(pages, index, total);
                    expect(beat.page).toBe(selectStageStoryPage(pages, index, total));
                    expect(beat.page).toBe(pages[Math.min(pages.length - 1, Math.floor((index * pages.length) / total))]);
                    expect(beat.beatIndex).toBeGreaterThanOrEqual(1);
                    expect(beat.beatIndex).toBeLessThanOrEqual(beat.beatCount);
                }
            }
        });

        test('a 10-question session over 5 pages turns each page into two consecutive beats instead of repeating a full page', () => {
            expect(selectStageStoryBeat(pages, 0, 10)).toEqual({ page: pages[0], beatIndex: 1, beatCount: 2 });
            expect(selectStageStoryBeat(pages, 1, 10)).toEqual({ page: pages[0], beatIndex: 2, beatCount: 2 });
            expect(selectStageStoryBeat(pages, 2, 10)).toEqual({ page: pages[1], beatIndex: 1, beatCount: 2 });
            expect(selectStageStoryBeat(pages, 3, 10)).toEqual({ page: pages[1], beatIndex: 2, beatCount: 2 });
            expect(selectStageStoryBeat(pages, 8, 10)).toEqual({ page: pages[4], beatIndex: 1, beatCount: 2 });
            expect(selectStageStoryBeat(pages, 9, 10)).toEqual({ page: pages[4], beatIndex: 2, beatCount: 2 });
        });

        test('beatCount is 1 as soon as the session is no longer than the chapter, so short sessions unveil whole pages', () => {
            expect(selectStageStoryBeat(pages, 0, 5)).toEqual({ page: pages[0], beatIndex: 1, beatCount: 1 });
            expect(selectStageStoryBeat(pages, 4, 5)).toEqual({ page: pages[4], beatIndex: 1, beatCount: 1 });
            // Three questions over five pages skip pages; every visited page is one complete beat.
            expect(selectStageStoryBeat(pages, 1, 3)).toEqual({ page: pages[1], beatIndex: 1, beatCount: 1 });
            expect(selectStageStoryBeat(pages, 2, 3)).toEqual({ page: pages[3], beatIndex: 1, beatCount: 1 });
            expect(selectStageStoryBeat(pages, 0, 1)).toEqual({ page: pages[0], beatIndex: 1, beatCount: 1 });
        });

        test('an uneven session numbers every page\'s beats 1..n with no gap and no overlap', () => {
            // Twelve questions over five pages spread 3, 2, 3, 2, 2.
            const beats = Array.from({ length: 12 }, (_, index) => selectStageStoryBeat(pages, index, 12));
            const byPage = new Map<StoryChapterPage, number[]>();
            beats.forEach((beat) => byPage.set(beat.page!, [...(byPage.get(beat.page!) ?? []), beat.beatIndex]));
            expect([...byPage.keys()]).toEqual([...pages]);
            expect([...byPage.values()].map((list) => list.length)).toEqual([3, 2, 3, 2, 2]);
            byPage.forEach((list) => expect(list).toEqual(list.map((_, position) => position + 1)));
            beats.forEach((beat) => expect(beat.beatCount).toBe(byPage.get(beat.page!)!.length));
        });

        test('clamps degenerate progress exactly like selectStageStoryPage, and an empty chapter yields one empty beat', () => {
            expect(selectStageStoryBeat(pages, -4, 10)).toEqual({ page: pages[0], beatIndex: 1, beatCount: 2 });
            expect(selectStageStoryBeat(pages, 99, 10)).toEqual({ page: pages[4], beatIndex: 2, beatCount: 2 });
            expect(selectStageStoryBeat(pages, 0, 0)).toEqual({ page: pages[0], beatIndex: 1, beatCount: 1 });
            expect(selectStageStoryBeat(pages, 2.7, 10.9)).toEqual(selectStageStoryBeat(pages, 2, 10));
            expect(selectStageStoryBeat([], 0, 10)).toEqual({ page: null, beatIndex: 1, beatCount: 1 });
        });
    });

    describe('selectStageStoryBeatSentences · progressive slice with a tappable word note on every Beat 1', () => {
        const sentencesOf = (page: StoryChapterPage) => splitStorySentences(page.paragraph);
        /** Practised words in `text` that carry an offline glossary note, i.e. render as a `story-word-trigger`. */
        const notedWords = (page: StoryChapterPage, text: string): string[] => {
            const pattern = buildHighlightPattern(page.highlightWords);
            return pattern ? (text.match(pattern) ?? []).filter((word) => lookupStoryWordNote(word)) : [];
        };

        test('a 3-sentence page with 2 beats unveils 2 sentences and then the whole page', () => {
            const page = getStoryChapterForPack(GOLDEN_UNIT_PACK.packId)!.pages[0];
            const sentences = sentencesOf(page);
            expect(sentences).toHaveLength(3);
            expect(selectStageStoryBeatSentences(sentences, page.highlightWords, 1, 2)).toEqual(sentences.slice(0, 2));
            expect(selectStageStoryBeatSentences(sentences, page.highlightWords, 2, 2)).toEqual(sentences);
        });

        test('Beat 1 is extended forward to the first sentence carrying a practised word (Chapter 5 Page 4 over 3 beats)', () => {
            const page = CLOUDBRIDGE_WEATHER_CHAPTER.pages[3];
            const sentences = sentencesOf(page);
            expect(sentences).toHaveLength(3);
            // Sentence 1 has no highlight word at all, so the plain Beat-1 slice (ceil(3/3) = 1) would be bare prose.
            expect(notedWords(page, sentences[0])).toEqual([]);
            const beatOne = selectStageStoryBeatSentences(sentences, page.highlightWords, 1, 3);
            expect(beatOne).toEqual(sentences.slice(0, 2));
            expect(notedWords(page, beatOne.join(' '))).toEqual(['She', 'its cloudy surface']);
            // Beat 2 reaches a sentence with a practised word on its own, so it is not extended further.
            expect(selectStageStoryBeatSentences(sentences, page.highlightWords, 2, 3)).toEqual(sentences.slice(0, 2));
            expect(selectStageStoryBeatSentences(sentences, page.highlightWords, 3, 3)).toEqual(sentences);
        });

        test('every Beat 1 of every built-in chapter page carries at least one word with an offline note', () => {
            const bareBeats: string[] = [];
            STORY_CHAPTERS.forEach((chapter) => chapter.pages.forEach((page) => {
                const sentences = sentencesOf(page);
                [2, 3, 4].forEach((beatCount) => {
                    const slice = selectStageStoryBeatSentences(sentences, page.highlightWords, 1, beatCount);
                    if (notedWords(page, slice.join(' ')).length === 0) {
                        bareBeats.push(`${chapter.title} · page ${page.pageNumber} over ${beatCount} beats`);
                    }
                });
            }));
            expect(bareBeats).toEqual([]);
        });

        test('a page without practised words keeps the plain slice, and the last beat is always the whole page', () => {
            const sentences = ['One.', 'Two.', 'Three.', 'Four.'];
            expect(selectStageStoryBeatSentences(sentences, [], 1, 2)).toEqual(['One.', 'Two.']);
            expect(selectStageStoryBeatSentences(['Nothing here.', 'Nor there.'], ['lantern'], 1, 2)).toEqual(['Nothing here.']);
            // Declared words that never occur in the page never force the slice open.
            expect(selectStageStoryBeatSentences(['Nothing here.', 'Nor there.', 'Still nothing.'], ['lantern'], 1, 3)).toEqual(['Nothing here.']);
            // Extending never reaches past the page: a word that only exists in the last sentence unveils it all.
            expect(selectStageStoryBeatSentences(sentences, ['Four'], 1, 2)).toEqual(sentences);
            expect(selectStageStoryBeatSentences(sentences, ['One'], 2, 2)).toEqual(sentences);
            expect(selectStageStoryBeatSentences(sentences, ['One'], 1, 1)).toEqual(sentences);
            // Four sentences over three beats: ceil(4/3) = 2, ceil(8/3) = 3, then 4.
            expect(selectStageStoryBeatSentences(sentences, ['One'], 1, 3)).toEqual(sentences.slice(0, 2));
            expect(selectStageStoryBeatSentences(sentences, ['One'], 2, 3)).toEqual(sentences.slice(0, 3));
            expect(selectStageStoryBeatSentences(sentences, ['One'], 3, 3)).toEqual(sentences);
            expect(selectStageStoryBeatSentences([], ['One'], 1, 2)).toEqual([]);
        });

        test('every built-in page translation splits into exactly as many Chinese sentences as the English page', () => {
            const mismatched: string[] = [];
            STORY_CHAPTERS.forEach((chapter) => chapter.pages.forEach((page) => {
                const english = splitStorySentences(page.paragraph).length;
                const chinese = splitStorySentencesZh(page.paragraphZh);
                if (chinese.length !== english) {
                    mismatched.push(`${chapter.title} · page ${page.pageNumber}: ${english} English vs ${chinese.length} Chinese sentences`);
                }
                if (chinese.join('') !== page.paragraphZh.trim()) {
                    mismatched.push(`${chapter.title} · page ${page.pageNumber}: Chinese split dropped text`);
                }
            }));
            expect(mismatched).toEqual([]);
            expect(splitStorySentencesZh('')).toEqual([]);
            expect(splitStorySentencesZh('风起了。渡船开了！雾散了？')).toEqual(['风起了。', '渡船开了！', '雾散了？']);
        });
    });

    describe('Living Tome V6.2 · beat-by-beat unveiling on the stage', () => {
        const stageProps = (overrides: Partial<React.ComponentProps<typeof StorybookStage>> = {}) => ({
            currentQuestion: packQuestion,
            packId: GOLDEN_UNIT_PACK.packId,
            chapterTitle: GOLDEN_UNIT_PACK.title,
            currentIndex: 0,
            totalQuestions: 10,
            showResult: true,
            isCorrect: true,
            language: 'en' as const,
            t: translations.en,
            ...overrides
        });
        const story = (): HTMLElement => screen.getByTestId('storybook-stage-unveiled-story');
        const sentenceSpans = () => story().querySelectorAll('[data-story-sentence]');
        const storyTriggers = () => story().querySelectorAll('[data-testid="story-word-trigger"]');
        const storyZh = (): HTMLElement => screen.getByTestId('storybook-stage-story-zh');
        const cue = (): HTMLElement | null => screen.queryByTestId('storybook-stage-beat-cue');

        test('Q1 and Q2 of a 10-question session unveil Page 1 progressively instead of repeating the full page', () => {
            const { rerender } = render(<StorybookStage {...stageProps()} />);

            // Beat 1: the leading two sentences of Page 1, anchored for the phone jump, with a word note to tap.
            expect(story()).toHaveAttribute('id', STORYBOOK_STAGE_UNVEILED_STORY_ID);
            expect(story()).toHaveAttribute('data-beat', '1/2');
            expect(sentenceSpans()).toHaveLength(2);
            expect(story()).toHaveTextContent('Mia walks to the library');
            expect(story()).not.toHaveTextContent('Behind them, the tall clock gate');
            expect(storyTriggers().length).toBeGreaterThan(0);
            expect(cue()).toHaveTextContent('Part 1 of 2');
            expect(cue()).not.toHaveTextContent(/[\u3400-\u9FFF]/);
            expect(cue()).toHaveAttribute('data-beat-index', '1');
            expect(cue()).toHaveAttribute('data-beat-count', '2');
            expect(screen.getByTestId('storybook-stage')).toHaveAttribute('data-illuminated', 'true');
            expect(screen.getByTestId('storybook-stage-status')).toHaveTextContent(/Page illuminated/i);
            // The Chinese peek mirrors the unveiled slice: it never tells the rest of the page early.
            fireEvent.click(screen.getByTestId('storybook-stage-zh-peek'));
            expect(storyZh()).toHaveTextContent('米娅');
            expect(storyZh()).not.toHaveTextContent('时钟大门');

            // Beat 2 (the next question): the complete page, no continuation cue, and the peek reset per question.
            rerender(<StorybookStage {...stageProps({ currentIndex: 1, currentQuestion: { ...packQuestion, id: 102 } })} />);
            expect(story()).toHaveAttribute('data-beat', 'complete');
            expect(sentenceSpans()).toHaveLength(3);
            expect(story()).toHaveTextContent('Behind them, the tall clock gate');
            expect(cue()).not.toBeInTheDocument();
            expect(screen.queryByTestId('storybook-stage-story-zh')).not.toBeInTheDocument();
            fireEvent.click(screen.getByTestId('storybook-stage-zh-peek'));
            expect(storyZh()).toHaveTextContent('时钟大门');

            // Both beats named Page 1; the third question moves to Page 2 as a fresh Beat 1.
            expect(screen.getByTestId('storybook-stage-scene-title')).toHaveTextContent('The Stuck Clock Gate');
            rerender(<StorybookStage {...stageProps({ currentIndex: 2, currentQuestion: { ...packQuestion, id: 103 } })} />);
            expect(screen.getByTestId('storybook-stage-scene-title')).toHaveTextContent('The Brass Shelves');
            expect(story()).toHaveAttribute('data-beat', '1/2');
            expect(cue()).toHaveTextContent('Part 1 of 2');
            expect(story()).toHaveTextContent('Yesterday Mia visited the clockwork library');
        });

        test('never renders the story or the cue before a correct answer, on any beat (zero pre-answer leakage)', () => {
            const { rerender } = render(<StorybookStage {...stageProps({ showResult: false })} />);
            expect(screen.queryByTestId('storybook-stage-unveiled-story')).not.toBeInTheDocument();
            expect(cue()).not.toBeInTheDocument();
            expect(screen.getByTestId('storybook-stage')).not.toHaveTextContent('Mia walks');

            rerender(<StorybookStage {...stageProps({ showResult: false, currentIndex: 1, currentQuestion: { ...packQuestion, id: 102 } })} />);
            expect(screen.queryByTestId('storybook-stage-unveiled-story')).not.toBeInTheDocument();
            expect(cue()).not.toBeInTheDocument();

            rerender(<StorybookStage {...stageProps({ isCorrect: false, currentIndex: 1 })} />);
            expect(screen.queryByTestId('storybook-stage-unveiled-story')).not.toBeInTheDocument();
            expect(cue()).not.toBeInTheDocument();
            expect(screen.getByTestId('storybook-stage')).toHaveAttribute('data-illuminated', 'false');
            expect(screen.getByTestId('storybook-stage-status')).toHaveTextContent(/Trap spotted/i);
        });

        test('"Listen to page" on a partial beat reads only the unveiled sentences', () => {
            render(<StorybookStage {...stageProps({ ttsEnabled: true })} />);
            fireEvent.click(screen.getByTestId('storybook-stage-listen'));
            expect(mockedSpeakText).toHaveBeenCalledTimes(1);
            const page = getStoryChapterForPack(GOLDEN_UNIT_PACK.packId)!.pages[0];
            expect(mockedSpeakText).toHaveBeenLastCalledWith(splitStorySentences(page.paragraph).slice(0, 2).join(' '), 'en-US');
        });

        test('a short session (no more questions than pages) unveils whole pages with no continuation cue', () => {
            render(<StorybookStage {...stageProps({ totalQuestions: 5, currentIndex: 4 })} />);
            expect(story()).toHaveAttribute('data-beat', 'complete');
            expect(sentenceSpans()).toHaveLength(3);
            expect(cue()).not.toBeInTheDocument();
            expect(story()).toHaveTextContent('The Lost Clockwork Library was restored');
            fireEvent.click(screen.getByTestId('storybook-stage-zh-peek'));
            expect(storyZh()).toHaveTextContent('无限之书');
        });

        test('Chinese chrome shows the bilingual beat cue and the matching slice of the translation', () => {
            render(<StorybookStage {...stageProps({ language: 'zh', t: translations.zh as unknown as (typeof translations)['en'] })} />);
            expect(cue()).toHaveTextContent('第 1/2 段 · 再解一题展开本页其余故事');
            expect(sentenceSpans()).toHaveLength(2);
            fireEvent.click(screen.getByTestId('storybook-stage-zh-peek'));
            expect(storyZh()).toHaveTextContent('米娅');
            expect(storyZh()).not.toHaveTextContent('时钟大门');
        });

        test('a custom pack without a built-in chapter has no page to slice: no story and no cue, folio still lights up', () => {
            render(<StorybookStage {...stageProps({ currentQuestion: { ...packQuestion, contentPackId: 'custom-teacher-pack' }, packId: 'custom-teacher-pack' })} />);
            expect(screen.getByTestId('storybook-stage-folio')).toHaveAttribute('data-restored', 'true');
            expect(screen.queryByTestId('storybook-stage-unveiled-story')).not.toBeInTheDocument();
            expect(cue()).not.toBeInTheDocument();
        });
    });
});
