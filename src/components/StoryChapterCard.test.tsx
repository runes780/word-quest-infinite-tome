import { fireEvent, render, screen, within } from '@testing-library/react';
import { StoryChapterCard, storyChapterTranslations } from './StoryChapterCard';
import { speakText, stopSpeech } from '@/lib/tts';
import { translations } from '@/lib/translations';
import {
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
        ['Chapter 4 · Lantern Market of Irregular Verbs', LANTERN_MARKET_CHAPTER]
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
            // No scene repeats any other chapter's illustration either: four chapters, twenty pages, twenty distinct drawings.
            const otherScenes = STORY_CHAPTERS.filter((entry) => entry !== chapter).flatMap((entry) => entry.pages.map((page) => page.sceneId));
            expect(otherScenes).toHaveLength(15);
            chapter.pages.forEach((page) => expect(otherScenes).not.toContain(page.sceneId));
            expect(STORY_CHAPTERS.flatMap((entry) => entry.pages.map((page) => page.sceneId))).toHaveLength(20);
            expect(new Set(STORY_CHAPTERS.flatMap((entry) => entry.pages.map((page) => page.sceneId))).size).toBe(20);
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
});

/** Guards the mark-count expectation: every verbatim occurrence of every highlight word is underlined. */
function expectedMarkCount(page: { paragraph: string; highlightWords: readonly string[] }): number {
    return page.highlightWords.reduce((sum, word) => sum + countMatches(page.paragraph, word), 0);
}
