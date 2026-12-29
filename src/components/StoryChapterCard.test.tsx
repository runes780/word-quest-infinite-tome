import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { StoryChapterCard, storyChapterTranslations } from './StoryChapterCard';
import { StorySceneIllustration, STORY_SCENE_IDS } from '@/components/story/StorySceneArt';
import { speakText, stopSpeech, type SpeakTextOptions, type TtsPlaybackStatus } from '@/lib/tts';
import { translations } from '@/lib/translations';
import { STORY_READ_SPEEDS, splitStorySentences } from '@/lib/data/storyReadAlong';
import {
    CLOUDBRIDGE_WEATHER_CHAPTER,
    FORGOTTEN_LETTERS_CHAPTER,
    GOLDEN_STORY_CHAPTER,
    LANTERN_MARKET_CHAPTER,
    MOONLIT_OBSERVATORY_CHAPTER,
    STORY_CHAPTERS,
    WHISPERING_HARBOR_CHAPTER,
    deriveStoryChapterProgress,
    type StoryChapterProgress
} from '@/lib/data/storyChapter';

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn()
}));

jest.mock('@/lib/tts', () => ({
    speakText: jest.fn(),
    stopSpeech: jest.fn()
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };
const mockedSpeakText = speakText as jest.Mock;
const mockedStopSpeech = stopSpeech as jest.Mock;

const progressFor = (restoredCount: number): StoryChapterProgress =>
    deriveStoryChapterProgress(GOLDEN_STORY_CHAPTER, { restoredCount });

function renderCard({
    progress = progressFor(3),
    language = 'en',
    ttsEnabled
}: { progress?: StoryChapterProgress; language?: 'en' | 'zh'; ttsEnabled?: boolean } = {}) {
    return render(
        <StoryChapterCard
            progress={progress}
            language={language}
            t={storyChapterTranslations(language)}
            ttsEnabled={ttsEnabled}
        />
    );
}

/** Every highlight word on a page, counted case-insensitively, must become exactly one <mark>. */
function countMatches(paragraph: string, word: string): number {
    return paragraph.split(new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi')).length - 1;
}

// --- Read-Along engine simulation (V3 / Q06) ---------------------------------------------

/** Fires the engine status for the Nth `speakText` call, as the browser would for that utterance. */
function emitStatus(callIndex: number, status: TtsPlaybackStatus): void {
    const options = mockedSpeakText.mock.calls[callIndex][2] as SpeakTextOptions | undefined;
    act(() => {
        options?.onStatusChange?.(status);
    });
}

function speakCount(): number {
    return mockedSpeakText.mock.calls.length;
}

function rateOf(callIndex: number): number | undefined {
    return (mockedSpeakText.mock.calls[callIndex][2] as SpeakTextOptions | undefined)?.rate;
}

/** The sentence span the Read-Along is highlighting right now, if any. */
function highlightedSentence(): HTMLElement | null {
    return screen.getByTestId('story-paragraph-en').querySelector<HTMLElement>('[data-active-sentence="true"]');
}

const sentencesOf = (paragraph: string): string[] => splitStorySentences(paragraph);

/** Elements painted through a gradient reference (`fill="url(#id)"`). jsdom's attribute selectors cannot match `(`, so filter in JS. */
function gradientPainted(svg: Element): Element[] {
    return Array.from(svg.querySelectorAll('[fill]')).filter((element) => element.getAttribute('fill')?.startsWith('url(#'));
}

/** The gradient id a `fill="url(#id)"` points at. */
function referencedGradientId(element: Element): string | undefined {
    return element.getAttribute('fill')?.slice('url(#'.length, -1);
}

describe('StoryChapterCard', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    test('is an export-private region that shows the chapter title and an honest progress pill', () => {
        renderCard({ progress: progressFor(3) });

        const card = screen.getByTestId('story-chapter-card');
        expect(card).toHaveAttribute('data-export-private', 'true');
        expect(card).toHaveTextContent('Lost Clockwork Library');
        expect(card).toHaveTextContent('Chapter 1 · The Day the Clock Stopped');
        expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('2/5 pages restored');
        expect(screen.getByRole('heading', { level: 3, name: 'Lost Clockwork Library' })).toBeInTheDocument();
        expect(screen.getByText(/Each correct answer helps light another page/)).toBeInTheDocument();
    });

    test('renders restored pages as readable English with a gentle underline on every highlighted word', () => {
        const progress = progressFor(3);
        renderCard({ progress });

        const pageOne = GOLDEN_STORY_CHAPTER.pages[0];
        expect(screen.getByTestId('story-paragraph-en')).toHaveTextContent(pageOne.paragraph);
        expect(screen.getByTestId('story-paragraph-en')).toHaveAttribute('lang', 'en');
        const marks = screen.getByTestId('story-paragraph-en').querySelectorAll('mark');
        expect(marks).toHaveLength(expectedMarkCount(pageOne));
        expect(marks.length).toBeGreaterThanOrEqual(pageOne.highlightWords.length);
        within(screen.getByTestId('story-paragraph-en')).getByText('walks');
        within(screen.getByTestId('story-paragraph-en')).getByText('At nine o’clock');
        expect(screen.getByTestId('story-page-title')).toHaveTextContent('The Stuck Clock Gate');
        expect(screen.getByTestId('story-scene')).toHaveAttribute('data-scene', 'clock-gate');
        expect(screen.getByTestId('story-scene')).toHaveAttribute('data-restored', 'true');
        expect(screen.queryByTestId('story-scene-fog')).not.toBeInTheDocument();
        // Inline SVG only: no external asset can ever be requested for a story scene.
        screen.getAllByTestId('story-scene').forEach((scene) => {
            scene.querySelectorAll('[src], [href], image').forEach((element) => {
                expect(element).not.toBeInTheDocument();
            });
        });
        // A fogged page's text never appears while it is fogged.
        expect(screen.queryByText(/Last night Leo saw/)).not.toBeInTheDocument();
    });

    test('renders a fogged page with shame-free copy that names the page instead of a penalty', () => {
        renderCard({ progress: progressFor(1) });

        fireEvent.click(screen.getByRole('tab', { name: /Page 2/ }));
        const view = screen.getByTestId('story-chapter-page-view');
        expect(view).toHaveAttribute('data-restored', 'false');
        expect(screen.getByTestId('story-scene')).toHaveAttribute('data-restored', 'false');
        expect(screen.getByTestId('story-scene-fog')).toBeInTheDocument();
        expect(screen.getByTestId('story-page-fogged')).toHaveTextContent('Keep exploring to clear the fog on Page 2');
        expect(screen.getByText('Page 2 is still under fog')).toBeInTheDocument();
        expect(screen.queryByTestId('story-paragraph-en')).not.toBeInTheDocument();
        expect(screen.queryByTestId('story-chapter-toggle-zh')).not.toBeInTheDocument();
        expect(screen.queryByText(/wrong|fail|locked|punish/i)).not.toBeInTheDocument();
    });

    test('keeps every page reachable through a 44px tab strip with roving tabindex and arrow-key navigation', () => {
        renderCard({ progress: progressFor(4) });

        const tablist = screen.getByRole('tablist', { name: 'Story pages' });
        const tabs = within(tablist).getAllByRole('tab');
        expect(tabs).toHaveLength(5);
        tabs.forEach((tab, index) => {
            expect(tab).toHaveAttribute('data-testid', `story-page-tab-${index + 1}`);
            expect(tab).toHaveClass('min-h-[44px]', 'min-w-[44px]');
            expect(tab).toHaveAttribute('data-restored', index < 3 ? 'true' : 'false');
            expect(tab).toHaveAttribute('aria-selected', index === 0 ? 'true' : 'false');
            expect(tab).toHaveAttribute('tabindex', index === 0 ? '0' : '-1');
        });

        fireEvent.click(tabs[2]);
        expect(screen.getByTestId('story-page-tab-3')).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByTestId('story-chapter-page-view')).toHaveAttribute('data-page', '3');
        expect(screen.getByTestId('story-scene')).toHaveAttribute('data-scene', 'glowing-owl');
        expect(screen.getByRole('tabpanel', { name: /Page 3/ })).toBeInTheDocument();

        fireEvent.keyDown(tabs[2], { key: 'ArrowRight' });
        expect(screen.getByTestId('story-page-tab-4')).toHaveAttribute('aria-selected', 'true');
        expect(document.activeElement).toBe(screen.getByTestId('story-page-tab-4'));
        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'End' });
        expect(screen.getByTestId('story-page-tab-5')).toHaveAttribute('aria-selected', 'true');
        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowRight' });
        expect(screen.getByTestId('story-page-tab-1')).toHaveAttribute('aria-selected', 'true');
        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowLeft' });
        expect(screen.getByTestId('story-page-tab-5')).toHaveAttribute('aria-selected', 'true');
        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Home' });
        expect(screen.getByTestId('story-page-tab-1')).toHaveAttribute('aria-selected', 'true');
    });

    test('hides the Chinese translation by default in both languages and toggles it with a 44px button', () => {
        const { rerender } = renderCard({ language: 'en' });
        expect(screen.queryByTestId('story-paragraph-zh')).not.toBeInTheDocument();
        const toggle = screen.getByTestId('story-chapter-toggle-zh');
        expect(toggle).toHaveClass('min-h-[44px]');
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        // An aria-controls idref must resolve, so it is only set once the translation is mounted.
        expect(toggle).not.toHaveAttribute('aria-controls');
        expect(toggle).toHaveTextContent('Peek at the Chinese');

        fireEvent.click(toggle);
        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        expect(toggle).toHaveAttribute('aria-controls', screen.getByTestId('story-paragraph-zh').id);
        expect(toggle).toHaveTextContent('Hide the Chinese');
        expect(screen.getByTestId('story-paragraph-zh')).toHaveTextContent(GOLDEN_STORY_CHAPTER.pages[0].paragraphZh);
        expect(screen.getByTestId('story-paragraph-zh')).toHaveAttribute('lang', 'zh-CN');

        // Switching pages hides the translation again so each page gets an English-first read.
        fireEvent.click(screen.getByTestId('story-page-tab-2'));
        expect(screen.queryByTestId('story-paragraph-zh')).not.toBeInTheDocument();
        expect(screen.getByTestId('story-chapter-toggle-zh')).toHaveAttribute('aria-expanded', 'false');

        fireEvent.click(screen.getByTestId('story-chapter-toggle-zh'));
        expect(screen.getByTestId('story-paragraph-zh')).toBeInTheDocument();
        fireEvent.click(screen.getByTestId('story-chapter-toggle-zh'));
        expect(screen.queryByTestId('story-paragraph-zh')).not.toBeInTheDocument();

        rerender(
            <StoryChapterCard
                progress={progressFor(3)}
                language="zh"
                t={storyChapterTranslations('zh')}
                ttsEnabled
            />
        );
        expect(screen.queryByTestId('story-paragraph-zh')).not.toBeInTheDocument();
        expect(screen.getByTestId('story-chapter-toggle-zh')).toHaveTextContent('看一眼中文');
        fireEvent.click(screen.getByTestId('story-chapter-toggle-zh'));
        expect(screen.getByTestId('story-chapter-toggle-zh')).toHaveTextContent('收起中文');
    });

    test('narrates only the restored pages, toggles to Stop, and cleans up speech on unmount', () => {
        const progress = progressFor(3);
        const { unmount } = renderCard({ progress, ttsEnabled: true });

        const listen = screen.getByTestId('story-chapter-listen');
        expect(listen).toHaveClass('min-h-[44px]');
        expect(listen).toHaveTextContent('Listen to My Restored Story');
        expect(listen).toHaveAttribute('data-speaking', 'false');

        fireEvent.click(listen);
        expect(mockedSpeakText).toHaveBeenCalledTimes(1);
        expect(mockedSpeakText).toHaveBeenCalledWith(progress.fullRestoredNarrationText, 'en-US');
        expect(progress.fullRestoredNarrationText.split('. ').length).toBeGreaterThanOrEqual(5);
        expect(progress.fullRestoredNarrationText).not.toContain('glowing owl');
        expect(listen).toHaveAttribute('data-speaking', 'true');
        expect(listen).toHaveTextContent('Stop Listening');

        fireEvent.click(listen);
        expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
        expect(listen).toHaveTextContent('Listen to My Restored Story');

        fireEvent.click(listen);
        expect(mockedSpeakText).toHaveBeenCalledTimes(2);
        unmount();
        expect(mockedStopSpeech).toHaveBeenCalledTimes(2);
    });

    test('stops narration when the Narration setting is switched off mid-story and does not get stuck on Stop', () => {
        const progress = progressFor(3);
        const { rerender } = renderCard({ progress, ttsEnabled: true });
        fireEvent.click(screen.getByTestId('story-chapter-listen'));
        expect(screen.getByTestId('story-chapter-listen')).toHaveTextContent('Stop Listening');

        rerender(
            <StoryChapterCard progress={progress} language="en" t={storyChapterTranslations('en')} ttsEnabled={false} />
        );
        expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId('story-chapter-listen')).not.toBeInTheDocument();

        rerender(
            <StoryChapterCard progress={progress} language="en" t={storyChapterTranslations('en')} ttsEnabled />
        );
        expect(screen.getByTestId('story-chapter-listen')).toHaveTextContent('Listen to My Restored Story');
        expect(screen.getByTestId('story-chapter-listen')).toHaveAttribute('data-speaking', 'false');
    });

    test('never offers narration when TTS is off or when no page is restored', () => {
        const { rerender } = renderCard({ progress: progressFor(3), ttsEnabled: false });
        expect(screen.queryByTestId('story-chapter-listen')).not.toBeInTheDocument();

        rerender(
            <StoryChapterCard
                progress={progressFor(0)}
                language="en"
                t={storyChapterTranslations('en')}
                ttsEnabled
            />
        );
        expect(screen.queryByTestId('story-chapter-listen')).not.toBeInTheDocument();
        expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('0/5 pages restored');
        expect(screen.getByText(/One correct answer lights the first page/)).toBeInTheDocument();
        screen.getAllByTestId(/^story-page-tab-/).forEach((tab) => expect(tab).toHaveAttribute('data-restored', 'false'));
        expect(screen.queryByTestId('story-paragraph-en')).not.toBeInTheDocument();
        expect(screen.getByTestId('story-chapter-card')).not.toHaveTextContent(GOLDEN_STORY_CHAPTER.pages[0].paragraph);
    });

    test('celebrates a fully restored chapter without changing what the Listen button narrates', () => {
        const progress = progressFor(6);
        renderCard({ progress, ttsEnabled: true });

        expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('5/5 pages restored');
        expect(screen.getByText(/Every page of this chapter is restored/)).toBeInTheDocument();
        fireEvent.click(screen.getByTestId('story-page-tab-5'));
        expect(screen.getByTestId('story-page-title')).toHaveTextContent('The Lantern Hall');
        expect(screen.getByTestId('story-scene')).toHaveAttribute('data-scene', 'lantern-hall');
        fireEvent.click(screen.getByTestId('story-chapter-listen'));
        expect(mockedSpeakText).toHaveBeenCalledWith(
            GOLDEN_STORY_CHAPTER.pages.map((page) => page.paragraph).join(' '),
            'en-US'
        );
    });

    test('renders every scene with a distinct illustration', () => {
        renderCard({ progress: progressFor(6) });
        const scenes = ['clock-gate', 'brass-shelves', 'glowing-owl', 'silver-gear', 'lantern-hall'];
        scenes.forEach((scene, index) => {
            fireEvent.click(screen.getByTestId(`story-page-tab-${index + 1}`));
            const illustration = screen.getByTestId('story-scene');
            expect(illustration).toHaveAttribute('data-scene', scene);
            const svg = illustration.querySelector('svg');
            expect(svg).toHaveAttribute('aria-hidden', 'true');
            expect(svg).toHaveAttribute('viewBox', '0 0 320 180');
            expect(svg?.querySelectorAll('path, rect, circle, ellipse, line').length).toBeGreaterThan(5);
        });
        const html = scenes.map((scene, index) => {
            fireEvent.click(screen.getByTestId(`story-page-tab-${index + 1}`));
            return screen.getByTestId('story-scene').innerHTML;
        });
        expect(new Set(html).size).toBe(scenes.length);
    });

    describe.each([
        ['Chapter 2 · Moonlit Botanical Observatory', MOONLIT_OBSERVATORY_CHAPTER],
        ['Chapter 3 · Harbor of Whispering Maps', WHISPERING_HARBOR_CHAPTER],
        ['Chapter 4 · Lantern Market of Irregular Verbs', LANTERN_MARKET_CHAPTER],
        ['Chapter 5 · Cloudbridge Weather Station', CLOUDBRIDGE_WEATHER_CHAPTER],
        ['Chapter 6 · Archive of Forgotten Letters', FORGOTTEN_LETTERS_CHAPTER]
    ] as const)('%s', (_label, chapter) => {
        const restored = () => deriveStoryChapterProgress(chapter, { restoredCount: 6 });

        test('renders every one of its five inline SVG scenes cleanly, distinctly, and without any external asset', () => {
            renderCard({ progress: restored() });
            expect(screen.getByTestId('story-chapter-card')).toHaveTextContent(chapter.title);
            expect(screen.getByRole('heading', { level: 3, name: chapter.title })).toBeInTheDocument();
            expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('5/5 pages restored');

            const html: string[] = [];
            chapter.pages.forEach((page, index) => {
                fireEvent.click(screen.getByTestId(`story-page-tab-${index + 1}`));
                const illustration = screen.getByTestId('story-scene');
                expect(illustration).toHaveAttribute('data-scene', page.sceneId);
                expect(illustration).toHaveAttribute('data-restored', 'true');
                expect(screen.queryByTestId('story-scene-fog')).not.toBeInTheDocument();
                const svg = illustration.querySelector('svg');
                expect(svg).toHaveAttribute('aria-hidden', 'true');
                expect(svg).toHaveAttribute('viewBox', '0 0 320 180');
                expect(svg?.querySelectorAll('path, rect, circle, ellipse, line').length).toBeGreaterThan(5);
                // Inline SVG only: nothing here can ever request an external image, font, or stylesheet.
                illustration.querySelectorAll('[src], [href], image, script, foreignObject').forEach((element) => {
                    expect(element).not.toBeInTheDocument();
                });
                expect(svg?.querySelector('[fill="url(#"], [data-scene]')).toBeNull();
                // The page itself reads back verbatim with every highlighted word underlined.
                expect(screen.getByTestId('story-page-title')).toHaveTextContent(page.title);
                expect(screen.getByTestId('story-paragraph-en')).toHaveTextContent(page.paragraph);
                expect(screen.getByTestId('story-paragraph-en').querySelectorAll('mark')).toHaveLength(expectedMarkCount(page));
                html.push(illustration.innerHTML);
            });
            // Each page has its own vignette: no two scenes share markup, and none repeats a Chapter 1 scene.
            expect(new Set(html).size).toBe(5);
            const goldenHtml: string[] = [];
            GOLDEN_STORY_CHAPTER.pages.forEach((_page, index) => {
                fireEvent.click(screen.getByTestId(`story-page-tab-${index + 1}`));
                goldenHtml.push(screen.getByTestId('story-scene').innerHTML);
            });
            html.forEach((scene) => expect(goldenHtml).not.toContain(scene));
            // No scene repeats any other chapter's illustration either: six chapters, thirty pages, thirty distinct drawings.
            const otherScenes = STORY_CHAPTERS.filter((entry) => entry !== chapter).flatMap((entry) => entry.pages.map((page) => page.sceneId));
            expect(otherScenes).toHaveLength(25);
            chapter.pages.forEach((page) => expect(otherScenes).not.toContain(page.sceneId));
            expect(STORY_CHAPTERS.flatMap((entry) => entry.pages.map((page) => page.sceneId))).toHaveLength(30);
            expect(new Set(STORY_CHAPTERS.flatMap((entry) => entry.pages.map((page) => page.sceneId))).size).toBe(30);
        });

        test('narrates the restored chapter, keeps the Chinese peek optional, and narrates nothing while fogged', () => {
            const read = renderCard({ progress: restored(), ttsEnabled: true });
            fireEvent.click(screen.getByTestId('story-chapter-listen'));
            expect(mockedSpeakText).toHaveBeenCalledWith(chapter.pages.map((page) => page.paragraph).join(' '), 'en-US');

            expect(screen.queryByTestId('story-paragraph-zh')).not.toBeInTheDocument();
            fireEvent.click(screen.getByTestId('story-chapter-toggle-zh'));
            expect(screen.getByTestId('story-paragraph-zh')).toHaveTextContent(chapter.pages[0].paragraphZh);
            fireEvent.click(screen.getByTestId('story-chapter-toggle-zh'));
            expect(screen.queryByTestId('story-paragraph-zh')).not.toBeInTheDocument();
            read.unmount();

            // Nothing restored: no Listen button, a fogged scene, and no page text until the fog lifts.
            renderCard({ progress: deriveStoryChapterProgress(chapter, { restoredCount: 0 }), ttsEnabled: true });
            expect(screen.queryByTestId('story-chapter-listen')).not.toBeInTheDocument();
            expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('0/5 pages restored');
            fireEvent.click(screen.getByTestId('story-page-tab-5'));
            expect(screen.getByTestId('story-scene')).toHaveAttribute('data-scene', chapter.pages[4].sceneId);
            expect(screen.getByTestId('story-scene')).toHaveAttribute('data-restored', 'false');
            expect(screen.getByTestId('story-scene-fog')).toBeInTheDocument();
            expect(screen.queryByText(chapter.pages[4].paragraph)).not.toBeInTheDocument();
            // Still exactly the one narration from the restored card: a fogged chapter never speaks.
            expect(mockedSpeakText).toHaveBeenCalledTimes(1);
        });

        test('renders its Chinese UI copy while the story stays in English', () => {
            renderCard({ progress: restored(), language: 'zh', ttsEnabled: true });
            expect(screen.getByRole('heading', { level: 3, name: chapter.titleZh })).toBeInTheDocument();
            expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('已修复 5/5 页');
            fireEvent.click(screen.getByTestId('story-page-tab-3'));
            expect(screen.getByTestId('story-page-title')).toHaveTextContent(chapter.pages[2].titleZh);
            expect(screen.getByTestId('story-paragraph-en')).toHaveTextContent(chapter.pages[2].paragraph);
            expect(screen.getByTestId('story-paragraph-en')).toHaveAttribute('lang', 'en');
            expect(screen.getByTestId('story-chapter-listen')).toHaveTextContent('听读我修复的故事');
        });

        test('makes every highlighted word on every one of its pages a tappable word note', () => {
            renderCard({ progress: restored(), ttsEnabled: true });
            chapter.pages.forEach((page, index) => {
                fireEvent.click(screen.getByTestId(`story-page-tab-${index + 1}`));
                const paragraph = screen.getByTestId('story-paragraph-en');
                const marks = paragraph.querySelectorAll('mark');
                expect(marks).toHaveLength(expectedMarkCount(page));
                expect(within(paragraph).getAllByTestId('story-word-trigger')).toHaveLength(marks.length);
                expect(screen.queryByTestId('story-word-note')).not.toBeInTheDocument();

                // Any one word opens a private note for exactly that word; leaving the page closes it again.
                const first = within(paragraph).getAllByTestId('story-word-trigger')[0];
                fireEvent.click(first);
                const wordNote = screen.getByTestId('story-word-note');
                expect(screen.getByTestId('story-chapter-card')).toContainElement(wordNote);
                expect(wordNote).toHaveAttribute('data-export-private', 'true');
                expect(wordNote).toHaveAttribute('data-word', first.getAttribute('data-word'));
                expect(screen.getByTestId('story-word-note-term').textContent?.toLowerCase().replace(/’/g, "'")).toBe(first.textContent?.toLowerCase().replace(/’/g, "'"));
                expect(screen.getByTestId('story-word-note-hear')).toBeInTheDocument();
            });
            fireEvent.click(screen.getByTestId('story-page-tab-1'));
            expect(screen.queryByTestId('story-word-note')).not.toBeInTheDocument();
            expect(mockedSpeakText).not.toHaveBeenCalled();
        });
    });

    test('exposes reduced-motion state and never animates the page view under prefers-reduced-motion', () => {
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        renderCard({ progress: progressFor(2) });

        expect(screen.getByTestId('story-chapter-card')).toHaveAttribute('data-reduced-motion', 'true');
        expect(screen.getByTestId('story-chapter-card')).not.toHaveClass('animate-pulse');
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    test('renders the Chinese UI copy while keeping the story itself in English', () => {
        renderCard({ language: 'zh', ttsEnabled: true });

        expect(screen.getByRole('heading', { level: 3, name: '失落的发条图书馆' })).toBeInTheDocument();
        expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('已修复 2/5 页');
        expect(screen.getByRole('tablist', { name: '故事页码' })).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: /第 1 页/ })).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByTestId('story-chapter-listen')).toHaveTextContent('听读我修复的故事');
        expect(screen.getByTestId('story-page-title')).toHaveTextContent('卡住的时钟大门');
        expect(screen.getByTestId('story-paragraph-en')).toHaveTextContent(GOLDEN_STORY_CHAPTER.pages[0].paragraph);

        fireEvent.click(screen.getByTestId('story-page-tab-5'));
        expect(screen.getByTestId('story-page-fogged')).toHaveTextContent('继续探索就能驱散第 5 页的迷雾');
        expect(screen.getByText('第 5 页还被迷雾笼罩')).toBeInTheDocument();
    });

    test('keeps translations and tts concerns isolated and renders nothing without pages', () => {
        expect(storyChapterTranslations('zh')).toBe(translations.zh);
        expect(storyChapterTranslations('en')).toBe(translations.en);
        const empty = render(
            <StoryChapterCard
                progress={{ ...progressFor(0), pages: [], totalPages: 0 }}
                language="en"
                t={storyChapterTranslations('en')}
            />
        );
        expect(empty.container).toBeEmptyDOMElement();
    });

    // ----------------------------------------------------------------------------------------------
    // Living Tome V6 · Story Word Notes (LingQ-style, 100% offline, zero penalty)
    // ----------------------------------------------------------------------------------------------
    describe('Living Tome V6 · Story Word Notes', () => {
        const pageOne = GOLDEN_STORY_CHAPTER.pages[0];
        const paragraphEl = (): HTMLElement => screen.getByTestId('story-paragraph-en');
        /** The trigger around the first underline showing `text` (a page may underline the same word twice). */
        const triggerShowing = (text: string): HTMLButtonElement =>
            within(paragraphEl()).getAllByText(text)[0].closest('button') as HTMLButtonElement;

        test('opens a calm, export-private word note inside the card, speaks the word only on request, and closes it when the page changes', () => {
            const progress = progressFor(3);
            const progressBefore = JSON.stringify(progress);
            renderCard({ progress, ttsEnabled: true });

            // Every underline is a trigger; nothing is open and nothing is spoken at rest.
            expect(screen.getAllByTestId('story-word-trigger')).toHaveLength(expectedMarkCount(pageOne));
            expect(screen.queryByTestId('story-word-note')).not.toBeInTheDocument();
            expect(screen.queryByRole('status')).toBeNull();
            expect(mockedSpeakText).not.toHaveBeenCalled();

            fireEvent.click(triggerShowing('walks'));
            const card = screen.getByTestId('story-chapter-card');
            const wordNote = screen.getByTestId('story-word-note');
            expect(card).toContainElement(wordNote);
            expect(wordNote).toHaveAttribute('data-export-private', 'true');
            expect(wordNote.previousElementSibling).toBe(paragraphEl());
            expect(wordNote).toHaveAttribute('data-word', 'walks');
            expect(screen.getByTestId('story-word-note-term')).toHaveTextContent('walks');
            expect(screen.getByTestId('story-word-note-meaning-en')).toHaveTextContent('walks = goes on foot');
            expect(triggerShowing('walks')).toHaveAttribute('aria-expanded', 'true');
            // English-first: opening the note never opens the paragraph's Chinese peek either.
            expect(screen.queryByTestId('story-word-note-zh')).not.toBeInTheDocument();
            expect(screen.queryByTestId('story-paragraph-zh')).not.toBeInTheDocument();
            expect(screen.queryByText(/wrong|fail|locked|punish/i)).not.toBeInTheDocument();

            fireEvent.click(screen.getByTestId('story-word-note-hear'));
            expect(mockedSpeakText).toHaveBeenCalledTimes(1);
            expect(mockedSpeakText).toHaveBeenLastCalledWith('walks', 'en-US');

            // Zero penalty, zero writes: the story progress and every counter are exactly as they were.
            expect(JSON.stringify(progress)).toBe(progressBefore);
            expect(card).toHaveAttribute('data-restored-pages', '2');
            expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('2/5 pages restored');
            expect(screen.getByTestId('story-read-aloud-progress')).toHaveTextContent('Read aloud: 0/2 pages');

            // The note belongs to its page: another page starts with every word closed.
            fireEvent.click(screen.getByTestId('story-page-tab-2'));
            expect(screen.queryByTestId('story-word-note')).not.toBeInTheDocument();
            expect(screen.getAllByTestId('story-word-trigger').every((button) => button.getAttribute('aria-expanded') === 'false')).toBe(true);
            fireEvent.click(triggerShowing('visited'));
            expect(screen.getByTestId('story-word-note')).toHaveAttribute('data-word', 'visited');
            fireEvent.click(screen.getByTestId('story-word-note-close'));
            expect(screen.queryByTestId('story-word-note')).not.toBeInTheDocument();
        });

        test('lets Hear word take the one speech engine over from Listen and Read Page Along, which reset their own buttons', () => {
            const progress = progressFor(3);
            renderCard({ progress, ttsEnabled: true });
            const sentences = sentencesOf(pageOne.paragraph);

            // The whole chapter is narrating: hearing a word takes the engine over and Listen goes back to inviting.
            fireEvent.click(screen.getByTestId('story-chapter-listen'));
            expect(screen.getByTestId('story-chapter-listen')).toHaveTextContent('Stop Listening');
            fireEvent.click(triggerShowing('walks'));
            fireEvent.click(screen.getByTestId('story-word-note-hear'));
            expect(mockedSpeakText).toHaveBeenLastCalledWith('walks', 'en-US');
            expect(screen.getByTestId('story-chapter-listen')).toHaveTextContent('Listen to My Restored Story');
            expect(screen.getByTestId('story-chapter-listen')).toHaveAttribute('data-speaking', 'false');
            // Listen had not been stopped by the card itself: only the word was spoken over it.
            expect(mockedStopSpeech).not.toHaveBeenCalled();

            // The page is being read sentence by sentence: hearing a word ends that read-along cleanly instead of
            // stranding it on a sentence that never ends, and a fresh Read Page Along still works afterwards.
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            emitStatus(2, 'speaking');
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '0');
            fireEvent.click(triggerShowing('reads'));
            fireEvent.click(screen.getByTestId('story-word-note-hear'));
            expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
            expect(mockedSpeakText).toHaveBeenLastCalledWith('reads', 'en-US');
            expect(highlightedSentence()).toBeNull();
            const readAlongButton = screen.getByTestId('story-read-along-button');
            expect(readAlongButton).toHaveTextContent('Read Page Along');
            expect(readAlongButton).toHaveAttribute('data-speaking', 'false');
            expect(readAlongButton).toHaveAttribute('data-read-along-status', 'idle');
            expect(readAlongButton).toBeEnabled();
            // A late event for the cut-off sentence can neither skip ahead nor restart anything.
            emitStatus(2, 'idle');
            expect(highlightedSentence()).toBeNull();
            expect(speakCount()).toBe(4);
            expect(screen.queryByTestId('story-audio-note')).not.toBeInTheDocument();

            fireEvent.click(screen.getByTestId('story-read-along-button'));
            expect(mockedSpeakText).toHaveBeenLastCalledWith(sentences[0], 'en-US', expect.anything());
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '0');
        });

        test('shows the bilingual note with Chinese chrome at once, and never offers Hear word while Narration is off', () => {
            const { unmount } = renderCard({ language: 'zh', ttsEnabled: true });
            fireEvent.click(triggerShowing('walks'));
            const wordNote = screen.getByTestId('story-word-note');
            expect(wordNote).toHaveAttribute('data-language', 'zh');
            expect(within(wordNote).getByTestId('story-word-note-meaning-zh')).toHaveTextContent(/[\u3400-\u9FFF]/);
            expect(within(wordNote).getByTestId('story-word-note-tip-zh')).toHaveTextContent(/[\u3400-\u9FFF]/);
            expect(wordNote).toHaveTextContent('动词 · 第三人称单数');
            expect(screen.queryByTestId('story-word-note-toggle-zh')).not.toBeInTheDocument();
            expect(screen.getByTestId('story-word-note-hear')).toHaveTextContent('听发音');
            expect(screen.getByTestId('story-word-note-close')).toHaveAttribute('aria-label', '关闭单词讲解');
            fireEvent.click(screen.getByTestId('story-word-note-hear'));
            // The story stays English even under a Chinese chrome: the word itself is spoken in English.
            expect(mockedSpeakText).toHaveBeenLastCalledWith('walks', 'en-US');
            unmount();

            renderCard({ ttsEnabled: false });
            fireEvent.click(triggerShowing('walks'));
            expect(screen.getByTestId('story-word-note')).toBeInTheDocument();
            expect(screen.queryByTestId('story-word-note-hear')).not.toBeInTheDocument();
            expect(mockedSpeakText).toHaveBeenCalledTimes(1);
        });
    });

    // ----------------------------------------------------------------------------------------------
    // V3 / Q06 · Interactive Read-Along (sentence highlight, 0.75× Slow Story, Read-Aloud self-check)
    // ----------------------------------------------------------------------------------------------
    describe('V3 / Q06 · Read-Along fluency practice', () => {
        const pageOne = GOLDEN_STORY_CHAPTER.pages[0];
        const pageTwo = GOLDEN_STORY_CHAPTER.pages[1];

        test('reads the page sentence by sentence, highlighting the one being read, and finishes cleanly on its own', () => {
            renderCard({ progress: progressFor(3), ttsEnabled: true });
            const sentences = sentencesOf(pageOne.paragraph);
            expect(sentences.length).toBeGreaterThanOrEqual(2);

            // At rest: nothing highlighted, the button invites a read-along, and the page is split into sentence spans.
            expect(highlightedSentence()).toBeNull();
            const readAlongButton = screen.getByTestId('story-read-along-button');
            expect(readAlongButton).toHaveTextContent('Read Page Along');
            expect(readAlongButton).toHaveAttribute('data-speaking', 'false');
            expect(readAlongButton).toHaveAttribute('data-read-along-status', 'idle');
            expect(screen.getByTestId('story-chapter-page-view')).toHaveAttribute('data-read-along', 'false');
            expect(screen.getByTestId('story-chapter-card')).toHaveAttribute('data-read-speed', 'normal');
            const spans = screen.getByTestId('story-paragraph-en').querySelectorAll('[data-story-sentence]');
            expect(spans).toHaveLength(sentences.length);
            spans.forEach((span, index) => expect(span).toHaveTextContent(sentences[index]));

            // Read Page Along speaks exactly the first sentence and lights it up.
            fireEvent.click(readAlongButton);
            expect(mockedSpeakText).toHaveBeenCalledTimes(1);
            expect(mockedSpeakText).toHaveBeenLastCalledWith(
                sentences[0],
                'en-US',
                expect.objectContaining({ rate: STORY_READ_SPEEDS.normal, onStatusChange: expect.any(Function) })
            );
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '0');
            expect(highlightedSentence()).toHaveTextContent(sentences[0]);
            expect(readAlongButton).toHaveTextContent('Stop');
            expect(readAlongButton).toHaveAttribute('data-speaking', 'true');
            expect(screen.getByTestId('story-chapter-page-view')).toHaveAttribute('data-read-along', 'true');

            // The engine starts the first sentence: only the status changes, nothing advances yet.
            emitStatus(0, 'speaking');
            expect(readAlongButton).toHaveAttribute('data-read-along-status', 'speaking');
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '0');
            expect(speakCount()).toBe(1);

            // Each `end` moves the highlight on and queues exactly one more sentence: never the whole page at once.
            emitStatus(0, 'idle');
            expect(speakCount()).toBe(2);
            expect(mockedSpeakText).toHaveBeenLastCalledWith(sentences[1], 'en-US', expect.objectContaining({ rate: 1 }));
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '1');
            expect(screen.getByTestId('story-paragraph-en').querySelector('[data-story-sentence="0"]')).not.toHaveAttribute('data-active-sentence');
            expect(screen.getByTestId('story-paragraph-en').querySelectorAll('[data-active-sentence="true"]')).toHaveLength(1);

            for (let index = 1; index < sentences.length - 1; index += 1) {
                emitStatus(index, 'speaking');
                emitStatus(index, 'idle');
                expect(speakCount()).toBe(index + 2);
                expect(mockedSpeakText).toHaveBeenLastCalledWith(sentences[index + 1], 'en-US', expect.objectContaining({ rate: 1 }));
                expect(highlightedSentence()).toHaveAttribute('data-story-sentence', String(index + 1));
            }

            // The last sentence ends: the page is done, nothing is highlighted, and nothing had to be cancelled.
            emitStatus(sentences.length - 1, 'speaking');
            emitStatus(sentences.length - 1, 'idle');
            expect(highlightedSentence()).toBeNull();
            expect(readAlongButton).toHaveTextContent('Read Page Along');
            expect(readAlongButton).toHaveAttribute('data-speaking', 'false');
            expect(readAlongButton).toHaveAttribute('data-read-along-status', 'idle');
            expect(screen.getByTestId('story-chapter-page-view')).toHaveAttribute('data-read-along', 'false');
            expect(mockedStopSpeech).not.toHaveBeenCalled();
            expect(speakCount()).toBe(sentences.length);
            // A repeated `end` for the last sentence never restarts the page.
            emitStatus(sentences.length - 1, 'idle');
            expect(speakCount()).toBe(sentences.length);
            expect(highlightedSentence()).toBeNull();

            // The highlight never changed what the page says or which words are underlined.
            expect(screen.getByTestId('story-paragraph-en')).toHaveTextContent(pageOne.paragraph);
            expect(screen.getByTestId('story-paragraph-en').querySelectorAll('mark')).toHaveLength(expectedMarkCount(pageOne));
        });

        test('Stop ends the read-along at once and whatever the engine says afterwards is ignored', () => {
            renderCard({ ttsEnabled: true });
            const sentences = sentencesOf(pageOne.paragraph);
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            emitStatus(0, 'idle');
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '1');

            fireEvent.click(screen.getByTestId('story-read-along-button'));
            expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
            expect(highlightedSentence()).toBeNull();
            expect(screen.getByTestId('story-read-along-button')).toHaveTextContent('Read Page Along');
            expect(screen.getByTestId('story-read-along-button')).toHaveAttribute('data-read-along-status', 'idle');

            // A late `end` or `start` for the sentence that was cut off moves nothing and queues nothing.
            emitStatus(1, 'idle');
            emitStatus(1, 'speaking');
            expect(speakCount()).toBe(2);
            expect(highlightedSentence()).toBeNull();

            // Read Page Along again starts again from the first sentence.
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            expect(speakCount()).toBe(3);
            expect(mockedSpeakText).toHaveBeenLastCalledWith(sentences[0], 'en-US', expect.anything());
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '0');
        });

        test('leaving the page ends its read-along (click or arrow key) and the next page starts un-highlighted', () => {
            renderCard({ progress: progressFor(4), ttsEnabled: true });
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            emitStatus(0, 'idle');
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '1');

            fireEvent.click(screen.getByTestId('story-page-tab-2'));
            expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
            const view = screen.getByTestId('story-chapter-page-view');
            expect(view).toHaveAttribute('data-page', '2');
            expect(view).toHaveAttribute('data-read-along', 'false');
            expect(highlightedSentence()).toBeNull();
            expect(screen.getByTestId('story-read-along-button')).toHaveTextContent('Read Page Along');
            // The sentence that was cut off on Page 1 cannot reach into Page 2.
            emitStatus(1, 'idle');
            expect(speakCount()).toBe(2);
            expect(highlightedSentence()).toBeNull();

            // Page 2 reads its own sentences from its own first one.
            const sentencesTwo = sentencesOf(pageTwo.paragraph);
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            expect(mockedSpeakText).toHaveBeenLastCalledWith(sentencesTwo[0], 'en-US', expect.anything());
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '0');
            expect(highlightedSentence()).toHaveTextContent(sentencesTwo[0]);

            // The keyboard route to another page stops it just the same.
            fireEvent.keyDown(screen.getByTestId('story-page-tab-2'), { key: 'ArrowRight' });
            expect(mockedStopSpeech).toHaveBeenCalledTimes(2);
            expect(screen.getByTestId('story-chapter-page-view')).toHaveAttribute('data-page', '3');
            expect(highlightedSentence()).toBeNull();
            emitStatus(2, 'idle');
            expect(speakCount()).toBe(3);
        });

        test('unmounting mid-read-along stops the audio', () => {
            const { unmount } = renderCard({ ttsEnabled: true });
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            emitStatus(0, 'idle');
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '1');
            unmount();
            expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
        });

        test('stops the read-along when Narration is switched off in Settings, and only offers it again once Narration is back', () => {
            const progress = progressFor(3);
            const { rerender } = renderCard({ progress, ttsEnabled: true });
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            emitStatus(0, 'idle');
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '1');

            rerender(<StoryChapterCard progress={progress} language="en" t={storyChapterTranslations('en')} ttsEnabled={false} />);
            expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
            expect(highlightedSentence()).toBeNull();
            expect(screen.getByTestId('story-read-along-button')).toBeDisabled();
            expect(screen.getByTestId('story-read-along-button')).toHaveTextContent('Read Page Along');
            expect(screen.queryByTestId('story-speed-toggle')).not.toBeInTheDocument();
            expect(screen.getByTestId('story-read-aloud-check')).toBeEnabled();
            emitStatus(1, 'idle');
            expect(speakCount()).toBe(2);

            rerender(<StoryChapterCard progress={progress} language="en" t={storyChapterTranslations('en')} ttsEnabled />);
            expect(screen.getByTestId('story-read-along-button')).toBeEnabled();
            expect(screen.getByTestId('story-speed-toggle')).toHaveAttribute('aria-pressed', 'false');
            expect(highlightedSentence()).toBeNull();
        });

        test('with Narration off from the start, Read-Along is inert and nothing is ever spoken', () => {
            renderCard({ ttsEnabled: false });
            const button = screen.getByTestId('story-read-along-button');
            expect(button).toBeDisabled();
            fireEvent.click(button);
            expect(mockedSpeakText).not.toHaveBeenCalled();
            expect(highlightedSentence()).toBeNull();
            expect(screen.queryByTestId('story-speed-toggle')).not.toBeInTheDocument();
            expect(screen.queryByTestId('story-audio-note')).not.toBeInTheDocument();
            // Reading by yourself stays fully available.
            expect(screen.getByTestId('story-read-aloud-check')).toBeEnabled();
            expect(screen.getByTestId('story-paragraph-en')).toHaveTextContent(pageOne.paragraph);
        });

        test('0.75× Slow Story slows every read-along sentence and the whole-chapter narration; 1× restores normal', () => {
            const progress = progressFor(3);
            renderCard({ progress, ttsEnabled: true });
            const sentences = sentencesOf(pageOne.paragraph);
            const speedToggle = () => screen.getByTestId('story-speed-toggle');
            expect(speedToggle()).toHaveClass('min-h-[44px]');
            expect(speedToggle()).toHaveAttribute('aria-pressed', 'false');
            expect(speedToggle()).toHaveTextContent('1× Normal');

            // Flipping the pace while nothing plays only arms it: nothing speaks yet.
            fireEvent.click(speedToggle());
            expect(speedToggle()).toHaveAttribute('aria-pressed', 'true');
            expect(speedToggle()).toHaveTextContent('0.75× Slow Story');
            expect(screen.getByTestId('story-chapter-card')).toHaveAttribute('data-read-speed', 'slow');
            expect(mockedSpeakText).not.toHaveBeenCalled();

            // Every sentence of the read-along goes out at 0.75, not 1.
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            expect(mockedSpeakText).toHaveBeenLastCalledWith(sentences[0], 'en-US', expect.objectContaining({ rate: STORY_READ_SPEEDS.slow }));
            expect(rateOf(0)).toBe(0.75);
            emitStatus(0, 'idle');
            expect(mockedSpeakText).toHaveBeenLastCalledWith(sentences[1], 'en-US', expect.objectContaining({ rate: 0.75 }));

            // Listen honours the same pace, and takes the one speech engine over from the read-along.
            fireEvent.click(screen.getByTestId('story-chapter-listen'));
            expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
            expect(highlightedSentence()).toBeNull();
            expect(mockedSpeakText).toHaveBeenLastCalledWith(progress.fullRestoredNarrationText, 'en-US', expect.objectContaining({ rate: 0.75 }));

            // Back to normal: the next narration is the engine's default rate again.
            fireEvent.click(speedToggle());
            expect(speedToggle()).toHaveAttribute('aria-pressed', 'false');
            expect(speedToggle()).toHaveTextContent('1× Normal');
            expect(screen.getByTestId('story-chapter-card')).toHaveAttribute('data-read-speed', 'normal');
            fireEvent.click(screen.getByTestId('story-chapter-listen'));
            fireEvent.click(screen.getByTestId('story-chapter-listen'));
            expect(mockedSpeakText).toHaveBeenLastCalledWith(progress.fullRestoredNarrationText, 'en-US');

            fireEvent.click(screen.getByTestId('story-read-along-button'));
            expect(mockedSpeakText).toHaveBeenLastCalledWith(sentences[0], 'en-US', expect.objectContaining({ rate: 1 }));
        });

        test('flipping the pace mid-read-along replays the current sentence at the new rate without skipping', () => {
            renderCard({ ttsEnabled: true });
            const sentences = sentencesOf(pageOne.paragraph);
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            emitStatus(0, 'idle');
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '1');
            expect(speakCount()).toBe(2);

            fireEvent.click(screen.getByTestId('story-speed-toggle'));
            expect(speakCount()).toBe(3);
            expect(mockedSpeakText).toHaveBeenLastCalledWith(sentences[1], 'en-US', expect.objectContaining({ rate: 0.75 }));
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '1');
            // The superseded utterance's own late `end` cannot skip ahead to the third sentence.
            emitStatus(1, 'idle');
            expect(speakCount()).toBe(3);
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '1');
            // The replayed sentence ends normally and the rest of the page continues slowly.
            emitStatus(2, 'idle');
            expect(speakCount()).toBe(4);
            expect(mockedSpeakText).toHaveBeenLastCalledWith(sentences[2], 'en-US', expect.objectContaining({ rate: 0.75 }));
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '2');
            expect(screen.getByTestId('story-read-along-button')).toHaveAttribute('data-read-along-status', 'idle');
        });

        test.each([
            ['unsupported', 'Audio is not available on this device'],
            ['error', 'Audio could not play on this device'],
            ['stalled', 'Audio could not play on this device']
        ] as const)('shows the zero-penalty note and keeps the page readable when the engine reports %s', (reason, expectedNote) => {
            renderCard({ ttsEnabled: true });
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            emitStatus(0, reason);

            const note = screen.getByTestId('story-audio-note');
            expect(note).toHaveAttribute('role', 'status');
            expect(note).toHaveAttribute('data-fallback-reason', reason);
            expect(note).toHaveTextContent(expectedNote);
            expect(note).toHaveTextContent('Nothing is lost.');
            expect(screen.queryByText(/wrong|fail|locked|punish/i)).not.toBeInTheDocument();

            // The highlight is gone, the run is over, and the engine cannot revive it.
            expect(highlightedSentence()).toBeNull();
            const button = screen.getByTestId('story-read-along-button');
            expect(button).toHaveTextContent('Read Page Along');
            expect(button).toHaveAttribute('data-speaking', 'false');
            expect(button).toHaveAttribute('data-read-along-status', reason);
            expect(button).toBeDisabled();
            expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
            emitStatus(0, 'speaking');
            emitStatus(0, 'idle');
            expect(speakCount()).toBe(1);
            expect(highlightedSentence()).toBeNull();

            // Zero penalty: the page is still fully readable, underlines intact, and reading by yourself still counts.
            expect(screen.getByTestId('story-paragraph-en')).toHaveTextContent(pageOne.paragraph);
            expect(screen.getByTestId('story-paragraph-en').querySelectorAll('mark')).toHaveLength(expectedMarkCount(pageOne));
            expect(screen.getByTestId('story-chapter-progress')).toHaveTextContent('2/5 pages restored');
            expect(screen.getByTestId('story-chapter-card')).toHaveAttribute('data-restored-pages', '2');
            fireEvent.click(screen.getByTestId('story-read-aloud-check'));
            expect(screen.getByTestId('story-read-aloud-check')).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId('story-read-aloud-progress')).toHaveTextContent('Read aloud: 1/2 pages');
            expect(speakCount()).toBe(1);

            // The note belongs to this page: the next page gets a fresh chance at audio.
            fireEvent.click(screen.getByTestId('story-page-tab-2'));
            expect(screen.queryByTestId('story-audio-note')).not.toBeInTheDocument();
            expect(screen.getByTestId('story-read-along-button')).toBeEnabled();
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            expect(speakCount()).toBe(2);
            expect(mockedSpeakText).toHaveBeenLastCalledWith(sentencesOf(pageTwo.paragraph)[0], 'en-US', expect.anything());
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '0');
        });

        test('reports an engine that is missing altogether the moment Read-Along is pressed, with no highlight left behind', () => {
            // `unsupported` is reported synchronously inside speakText (before the click handler even returns).
            // Once-only, so the stub never leaks into the tests that follow (clearAllMocks keeps implementations).
            mockedSpeakText.mockImplementationOnce((_text: string, _lang: string, options?: SpeakTextOptions) => {
                options?.onStatusChange?.('unsupported');
                return 'unsupported';
            });
            renderCard({ ttsEnabled: true });
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            expect(speakCount()).toBe(1);
            expect(screen.getByTestId('story-audio-note')).toHaveAttribute('data-fallback-reason', 'unsupported');
            expect(screen.getByTestId('story-audio-note')).toHaveTextContent(translations.en.storyChapter.audioUnavailable);
            expect(highlightedSentence()).toBeNull();
            expect(screen.getByTestId('story-read-along-button')).toBeDisabled();
            expect(screen.getByTestId('story-read-along-button')).toHaveAttribute('data-read-along-status', 'unsupported');
        });

        test('the read-along and the whole-chapter narration share one speech engine: whichever starts last takes over', () => {
            const progress = progressFor(3);
            renderCard({ progress, ttsEnabled: true });
            const sentences = sentencesOf(pageOne.paragraph);

            // Narration is playing; Read-Along takes the engine over.
            fireEvent.click(screen.getByTestId('story-chapter-listen'));
            expect(screen.getByTestId('story-chapter-listen')).toHaveTextContent('Stop Listening');
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            expect(speakCount()).toBe(2);
            expect(mockedSpeakText).toHaveBeenLastCalledWith(sentences[0], 'en-US', expect.anything());
            expect(screen.getByTestId('story-chapter-listen')).toHaveTextContent('Listen to My Restored Story');
            expect(screen.getByTestId('story-chapter-listen')).toHaveAttribute('data-speaking', 'false');
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '0');

            // Read-Along is running; Listen takes the engine back and cancels the page audio first.
            fireEvent.click(screen.getByTestId('story-chapter-listen'));
            expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
            expect(speakCount()).toBe(3);
            expect(mockedSpeakText).toHaveBeenLastCalledWith(progress.fullRestoredNarrationText, 'en-US');
            expect(highlightedSentence()).toBeNull();
            expect(screen.getByTestId('story-chapter-listen')).toHaveTextContent('Stop Listening');
        });

        test('"I Read It Aloud" is an optional, local-only self-check that tracks restored pages across page switches', () => {
            const progress = progressFor(3);
            const progressBefore = JSON.stringify(progress);
            renderCard({ progress, ttsEnabled: true });
            const check = () => screen.getByTestId('story-read-aloud-check');
            expect(check()).toHaveClass('min-h-[44px]');
            expect(check()).toHaveAttribute('aria-pressed', 'false');
            expect(check()).toHaveTextContent('I Read It Aloud');
            expect(screen.getByTestId('story-read-aloud-progress')).toHaveTextContent('Read aloud: 0/2 pages');
            // Deliberately not a live region: the toggle's aria-pressed already reports the outcome, and the summary
            // page keeps exactly one polite status region (Lumi's proud bubble). The audio-failure note, which only
            // mounts when needed, is the one announced.
            expect(screen.getByTestId('story-read-aloud-progress')).not.toHaveAttribute('role');
            expect(screen.queryByRole('status')).toBeNull();

            fireEvent.click(check());
            expect(check()).toHaveAttribute('aria-pressed', 'true');
            expect(check()).toHaveTextContent('Read Aloud ✓');
            expect(screen.getByTestId('story-read-aloud-progress')).toHaveTextContent('Read aloud: 1/2 pages');

            // Every page has its own tick: Page 2 starts unchecked, and ticking it counts both.
            fireEvent.click(screen.getByTestId('story-page-tab-2'));
            expect(check()).toHaveAttribute('aria-pressed', 'false');
            fireEvent.click(check());
            expect(screen.getByTestId('story-read-aloud-progress')).toHaveTextContent('Read aloud: 2/2 pages');

            // Coming back to Page 1 the tick is still there; un-ticking is always allowed and never costs anything.
            fireEvent.click(screen.getByTestId('story-page-tab-1'));
            expect(check()).toHaveAttribute('aria-pressed', 'true');
            fireEvent.click(check());
            expect(check()).toHaveAttribute('aria-pressed', 'false');
            expect(check()).toHaveTextContent('I Read It Aloud');
            expect(screen.getByTestId('story-read-aloud-progress')).toHaveTextContent('Read aloud: 1/2 pages');

            // Local only: nothing was spoken, the progress prop was never touched, and the restored count is unchanged.
            expect(mockedSpeakText).not.toHaveBeenCalled();
            expect(mockedStopSpeech).not.toHaveBeenCalled();
            expect(JSON.stringify(progress)).toBe(progressBefore);
            expect(screen.getByTestId('story-chapter-card')).toHaveAttribute('data-restored-pages', '2');
        });

        test('the self-check never disturbs a running read-along, and never appears on a fogged page', () => {
            renderCard({ progress: progressFor(3), ttsEnabled: true });
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            emitStatus(0, 'idle');
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '1');

            // Ticking while the page is being read changes nothing about the audio.
            fireEvent.click(screen.getByTestId('story-read-aloud-check'));
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '1');
            expect(screen.getByTestId('story-read-along-button')).toHaveAttribute('data-speaking', 'true');
            expect(speakCount()).toBe(2);
            expect(mockedStopSpeech).not.toHaveBeenCalled();

            // A fogged page offers no read-along controls at all: no audio, no pace, no self-check, no note.
            fireEvent.click(screen.getByTestId('story-page-tab-4'));
            expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
            ['story-read-aloud-check', 'story-read-aloud-progress', 'story-read-along-button', 'story-speed-toggle', 'story-audio-note'].forEach((id) => {
                expect(screen.queryByTestId(id)).not.toBeInTheDocument();
            });
            expect(screen.getByTestId('story-page-fogged')).toBeInTheDocument();
        });

        test('offers the self-check on no page while the whole chapter is fogged', () => {
            renderCard({ progress: progressFor(0), ttsEnabled: true });
            screen.getAllByTestId(/^story-page-tab-/).forEach((tab) => {
                fireEvent.click(tab);
                expect(screen.queryByTestId('story-read-aloud-check')).not.toBeInTheDocument();
                expect(screen.queryByTestId('story-read-aloud-progress')).not.toBeInTheDocument();
                expect(screen.queryByTestId('story-read-along-button')).not.toBeInTheDocument();
                expect(screen.queryByTestId('story-speed-toggle')).not.toBeInTheDocument();
            });
        });

        test('starts the self-check afresh when the host swaps in a different chapter', () => {
            const { rerender } = renderCard({ progress: progressFor(3), ttsEnabled: true });
            fireEvent.click(screen.getByTestId('story-read-aloud-check'));
            expect(screen.getByTestId('story-read-aloud-progress')).toHaveTextContent('Read aloud: 1/2 pages');

            // The same chapter with more pages restored keeps the tick.
            rerender(<StoryChapterCard progress={progressFor(4)} language="en" t={storyChapterTranslations('en')} ttsEnabled />);
            expect(screen.getByTestId('story-read-aloud-check')).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId('story-read-aloud-progress')).toHaveTextContent('Read aloud: 1/3 pages');

            // A different chapter has not been read aloud by this learner.
            rerender(
                <StoryChapterCard
                    progress={deriveStoryChapterProgress(MOONLIT_OBSERVATORY_CHAPTER, { restoredCount: 6 })}
                    language="en"
                    t={storyChapterTranslations('en')}
                    ttsEnabled
                />
            );
            expect(screen.getByRole('heading', { level: 3, name: MOONLIT_OBSERVATORY_CHAPTER.title })).toBeInTheDocument();
            expect(screen.getByTestId('story-read-aloud-check')).toHaveAttribute('aria-pressed', 'false');
            expect(screen.getByTestId('story-read-aloud-progress')).toHaveTextContent('Read aloud: 0/5 pages');
        });

        test('renders the Chinese copy for every new control while the EN / ZH story tables stay in parity', () => {
            expect(Object.keys(translations.zh.storyChapter).sort()).toEqual(Object.keys(translations.en.storyChapter).sort());
            renderCard({ language: 'zh', ttsEnabled: true });
            expect(screen.getByTestId('story-read-along-button')).toHaveTextContent('逐句跟读本页');
            expect(screen.getByTestId('story-speed-toggle')).toHaveTextContent('1× 正常语速');
            expect(screen.getByTestId('story-speed-toggle')).toHaveAttribute('aria-pressed', 'false');
            expect(screen.getByTestId('story-read-aloud-check')).toHaveTextContent('我大声读过了');
            expect(screen.getByTestId('story-read-aloud-progress')).toHaveTextContent('已大声朗读：0/2 页');
            // The story itself is still read in English.
            expect(screen.getByTestId('story-paragraph-en')).toHaveAttribute('lang', 'en');
            expect(screen.getByTestId('story-paragraph-en')).toHaveTextContent(pageOne.paragraph);

            fireEvent.click(screen.getByTestId('story-read-aloud-check'));
            expect(screen.getByTestId('story-read-aloud-check')).toHaveTextContent('已大声朗读 ✓');
            expect(screen.getByTestId('story-read-aloud-progress')).toHaveTextContent('已大声朗读：1/2 页');
            fireEvent.click(screen.getByTestId('story-speed-toggle'));
            expect(screen.getByTestId('story-speed-toggle')).toHaveTextContent('0.75× 慢速故事');
            expect(screen.getByTestId('story-speed-toggle')).toHaveAttribute('aria-pressed', 'true');

            // Under a Chinese chrome the story is still spoken as English sentences, at the slow pace.
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            expect(mockedSpeakText).toHaveBeenLastCalledWith(sentencesOf(pageOne.paragraph)[0], 'en-US', expect.objectContaining({ rate: 0.75 }));
            expect(screen.getByTestId('story-read-along-button')).toHaveTextContent('停止');
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '0');
            emitStatus(0, 'stalled');
            expect(screen.getByTestId('story-audio-note')).toHaveTextContent(translations.zh.storyChapter.audioFailed);

            fireEvent.click(screen.getByTestId('story-page-tab-2'));
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            emitStatus(1, 'unsupported');
            expect(screen.getByTestId('story-audio-note')).toHaveTextContent(translations.zh.storyChapter.audioUnavailable);
            expect(screen.getByTestId('story-audio-note')).toHaveTextContent('不会有任何损失');
        });

        test('every Read-Along control is a real ≥44px button that honours reduced motion and keeps its text at AA contrast', () => {
            renderCard({ ttsEnabled: true });
            ['story-read-along-button', 'story-speed-toggle', 'story-read-aloud-check', 'story-chapter-toggle-zh'].forEach((id) => {
                const control = screen.getByTestId(id);
                expect(control.tagName).toBe('BUTTON');
                expect(control).toHaveAttribute('type', 'button');
                expect(control).toHaveClass('min-h-[44px]', 'motion-reduce:transition-none', 'focus-visible:ring-2', 'focus-visible:ring-primary');
                expect(control).not.toHaveClass('animate-pulse');
            });

            // The highlight is a background wash plus an inset ring only: the sentence keeps the paragraph's own (AA) text colour.
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            const active = highlightedSentence() as HTMLElement;
            expect(active.className).toMatch(/\bbg-amber-500\/25\b/);
            expect(active.className).toMatch(/\bdark:bg-amber-400\/20\b/);
            expect(active.className).toMatch(/inset-ring/);
            expect(active.className).not.toMatch(/\btext-(?!inherit\b)[a-z]/);
            expect(active.className).toMatch(/motion-reduce:transition-none/);

            // The zero-penalty note uses the amber AA pair in both themes; secondary copy uses the AA token, not muted-foreground.
            emitStatus(0, 'error');
            const noteClass = screen.getByTestId('story-audio-note').className;
            expect(noteClass).toMatch(/\btext-amber-700\b/);
            expect(noteClass).toMatch(/\bdark:text-amber-300\b/);
            const progressClass = screen.getByTestId('story-read-aloud-progress').className;
            expect(progressClass).toMatch(/\btext-secondary-foreground\b/);
            expect(progressClass).not.toMatch(/\btext-muted-foreground\b/);
        });

        test('the sentence highlight works the same under prefers-reduced-motion', () => {
            (useReducedMotion as jest.Mock).mockReturnValue(true);
            renderCard({ ttsEnabled: true });
            expect(screen.getByTestId('story-chapter-card')).toHaveAttribute('data-reduced-motion', 'true');
            fireEvent.click(screen.getByTestId('story-read-along-button'));
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '0');
            expect(highlightedSentence()).toHaveClass('motion-reduce:transition-none');
            emitStatus(0, 'idle');
            expect(highlightedSentence()).toHaveAttribute('data-story-sentence', '1');
            fireEvent.click(screen.getByTestId('story-speed-toggle'));
            expect(rateOf(2)).toBe(0.75);
        });
    });
});

// --------------------------------------------------------------------------------------------------
// V3 / Q06 · StorySceneArt.tsx extraction: every one of the 30 scenes (20 Foundations + 10 Bridge), drawn inline
// --------------------------------------------------------------------------------------------------
describe('StorySceneIllustration (StorySceneArt.tsx)', () => {
    beforeEach(() => {
        (useReducedMotion as jest.Mock).mockReturnValue(false);
    });

    const chapterSceneIds = STORY_CHAPTERS.flatMap((chapter) => chapter.pages.map((page) => page.sceneId));

    test('draws exactly the 30 scenes the six chapters use, each under its own key', () => {
        expect(STORY_SCENE_IDS).toHaveLength(30);
        expect(new Set(STORY_SCENE_IDS).size).toBe(30);
        // The ten Bridge Track scenes (V4 / R05) are all present, in chapter order.
        expect(STORY_SCENE_IDS.slice(20)).toEqual([
            'cloud-bridge', 'wind-vane', 'barometer-wall', 'signal-kite', 'rainbow-ridge',
            'brass-mailbox', 'wax-seal', 'timetable-desk', 'ink-postcards', 'harbor-post'
        ]);
        expect([...STORY_SCENE_IDS].sort()).toEqual([...chapterSceneIds].sort());
    });

    test.each([...STORY_SCENE_IDS])('renders %s restored as a clean, self-contained inline SVG', (sceneId) => {
        const { container } = render(<StorySceneIllustration sceneId={sceneId} restored />);
        const illustration = screen.getByTestId('story-scene');
        expect(illustration).toHaveAttribute('data-scene', sceneId);
        expect(illustration).toHaveAttribute('data-restored', 'true');
        expect(illustration).toHaveAttribute('aria-hidden', 'true');
        expect(illustration).toHaveClass('story-scene', 'border-amber-500/50');
        expect(screen.queryByTestId('story-scene-fog')).not.toBeInTheDocument();
        const svg = illustration.querySelector('svg') as SVGSVGElement;
        expect(svg).toHaveAttribute('aria-hidden', 'true');
        expect(svg).toHaveAttribute('focusable', 'false');
        expect(svg).toHaveAttribute('viewBox', '0 0 320 180');
        expect(svg.querySelectorAll('path, rect, circle, ellipse, line').length).toBeGreaterThan(5);
        // Inline only: nothing here can ever request an external image, font, stylesheet, or script.
        container.querySelectorAll('[src], [href], image, script, foreignObject, link, style').forEach((element) => {
            expect(element).not.toBeInTheDocument();
        });
        // Every colour comes from the --sc-* palette classes in globals.css, never a hard-coded hex or inline style.
        svg.querySelectorAll('*').forEach((element) => {
            expect(element.getAttribute('fill') ?? '').not.toMatch(/^#[0-9a-f]{3,8}$/i);
            expect(element.getAttribute('stroke') ?? '').not.toMatch(/^#[0-9a-f]{3,8}$/i);
            expect(element.getAttribute('style')).toBeNull();
        });
        // The glow gradient paints through an id that really exists in this document.
        const glowRects = gradientPainted(svg);
        expect(glowRects).toHaveLength(1);
        const gradientId = referencedGradientId(glowRects[0]);
        expect(gradientId).toMatch(/^story-scene-glow-/);
        expect(document.getElementById(gradientId as string)?.tagName.toLowerCase()).toBe('radialgradient');
    });

    test.each([...STORY_SCENE_IDS])('renders %s fogged as the same drawing under a fog overlay, with no glow', (sceneId) => {
        render(<StorySceneIllustration sceneId={sceneId} restored={false} />);
        const illustration = screen.getByTestId('story-scene');
        expect(illustration).toHaveAttribute('data-scene', sceneId);
        expect(illustration).toHaveAttribute('data-restored', 'false');
        expect(illustration).toHaveClass('border-border');
        expect(illustration).not.toHaveClass('border-amber-500/50');
        const fog = screen.getByTestId('story-scene-fog');
        expect(fog).toHaveClass('story-scene-fog');
        expect(fog.querySelectorAll('rect, ellipse').length).toBeGreaterThanOrEqual(3);
        // No glow gradient while fogged; the scene's own shapes are all still drawn underneath.
        const svg = illustration.querySelector('svg') as SVGSVGElement;
        expect(gradientPainted(svg)).toHaveLength(0);
        expect(svg.querySelector('radialGradient')).toBeInTheDocument();
        expect(svg.querySelectorAll('path, rect, circle, ellipse, line').length).toBeGreaterThan(5);
    });

    test('gives all 30 scenes their own drawing: no two pages share markup', () => {
        const drawings = [...STORY_SCENE_IDS].map((sceneId) => {
            const { unmount } = render(<StorySceneIllustration sceneId={sceneId} restored />);
            // The gradient id is per instance; everything else is the drawing itself.
            const markup = screen.getByTestId('story-scene').innerHTML.replace(/story-scene-glow-[\w-]+/g, 'story-scene-glow');
            unmount();
            return markup;
        });
        expect(new Set(drawings).size).toBe(30);
    });

    test('gives two illustrations on one page different, both resolvable, gradient ids', () => {
        render(
            <>
                <StorySceneIllustration sceneId="clock-gate" restored />
                <StorySceneIllustration sceneId="brass-shelves" restored />
            </>
        );
        const gradientIds = screen.getAllByTestId('story-scene').map((scene) =>
            referencedGradientId(gradientPainted(scene.querySelector('svg') as SVGSVGElement)[0])
        );
        expect(gradientIds).toHaveLength(2);
        expect(new Set(gradientIds).size).toBe(2);
        gradientIds.forEach((id) => expect(document.getElementById(id as string)).toBeInTheDocument());
    });
});

/** Guards the mark-count expectation: every verbatim occurrence of every highlight word is underlined. */
function expectedMarkCount(page: { paragraph: string; highlightWords: readonly string[] }): number {
    return page.highlightWords.reduce((sum, word) => sum + countMatches(page.paragraph, word), 0);
}
