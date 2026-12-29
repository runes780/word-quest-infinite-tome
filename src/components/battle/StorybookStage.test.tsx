import { fireEvent, render, screen, within } from '@testing-library/react';
import { StorybookStage, selectStageStoryPage } from './StorybookStage';
import { translations } from '@/lib/translations';
import { speakText } from '@/lib/tts';
import { GOLDEN_UNIT_PACK } from '@/lib/data/goldenUnitPack';
import { getStoryChapterForPack } from '@/lib/data/storyChapter';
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
});
