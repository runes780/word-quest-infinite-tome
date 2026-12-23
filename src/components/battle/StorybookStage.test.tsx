import { fireEvent, render, screen } from '@testing-library/react';
import { StorybookStage, selectStageStoryPage } from './StorybookStage';
import { translations } from '@/lib/translations';
import { GOLDEN_UNIT_PACK } from '@/lib/data/goldenUnitPack';
import { getStoryChapterForPack } from '@/lib/data/storyChapter';
import type { Monster } from '@/store/gameStore';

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
});
