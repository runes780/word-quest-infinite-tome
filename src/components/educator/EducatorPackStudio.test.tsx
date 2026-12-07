import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { EducatorPackStudio, cachedQuestionToPackItem, slugifyPackId } from './EducatorPackStudio';
import { translations } from '@/lib/translations';
import { GOLDEN_UNIT_PACK_ITEM_COUNT } from '@/lib/data/goldenUnitPack';
import { parseUnitPackJson } from '@/lib/data/unitPack';
import type { CachedQuestion, ContentReviewRecord } from '@/db/db';

const mockGetContentReviewQueue = jest.fn();

jest.mock('@/lib/data/contentReview', () => ({
    ...jest.requireActual('@/lib/data/contentReview'),
    getContentReviewQueue: (...args: unknown[]) => mockGetContentReviewQueue(...args)
}));

function approvedQuestion(overrides: Partial<CachedQuestion> = {}): { question: CachedQuestion; review: ContentReviewRecord } {
    const question: CachedQuestion = {
        id: 501,
        question: 'Yesterday, Leo ___ (play) chess with Ava. Choose the correct past-tense verb.',
        options: ['played', 'play', 'plays', 'playing'],
        correct_index: 0,
        type: 'grammar',
        explanation: 'Yesterday signals the past, so played is correct.',
        hint: 'Find the past-time word first.',
        skillTag: 'past_tense:regular_played',
        learningObjectiveId: 'past_tense_basic',
        difficulty: 'medium',
        questionMode: 'choice',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Leo played chess with Ava.',
        itemFamilyId: 'family_past_regular_played',
        contextId: 'review_context_1',
        ...overrides
    } as CachedQuestion;
    const review: ContentReviewRecord = {
        contentKey: `key-${question.id}`,
        questionText: question.question,
        sourceType: 'ai',
        status: 'educator-approved',
        objectiveId: question.learningObjectiveId,
        createdAt: 1,
        updatedAt: 2
    };
    return { question, review };
}

function buildJsonFromTextarea(): string {
    return (screen.getByTestId('studio-manual-json') as HTMLTextAreaElement).value;
}

describe('EducatorPackStudio helpers', () => {
    test('slugifies titles into valid pack ids with a safe fallback', () => {
        expect(slugifyPackId('Lost Clockwork Library: Past Tense!')).toBe('lost-clockwork-library-past-tense');
        expect(slugifyPackId('   ')).toBe('teacher-pack');
        expect(slugifyPackId('北京')).toBe('teacher-pack');
        expect(slugifyPackId('a')).toBe('teacher-pack');
    });

    test('maps approved cached questions to pack items and never upgrades unreviewed measurement roles', () => {
        const approved = cachedQuestionToPackItem({ ...approvedQuestion().question, assessmentRole: 'transfer', transferDistance: 'near' }, 'educator-approved');
        expect(approved).toEqual(expect.objectContaining({ id: 'review-501', assessmentRole: 'transfer', transferDistance: 'near', reviewerStatus: 'educator-approved', correctAnswer: 'played' }));

        const unreviewed = cachedQuestionToPackItem({ ...approvedQuestion().question, assessmentRole: 'delayed-probe', probeStage: 'day-1' }, 'unreviewed');
        expect(unreviewed).toEqual(expect.objectContaining({ assessmentRole: 'practice', probeStage: undefined }));

        expect(cachedQuestionToPackItem({ ...approvedQuestion().question, type: 'unknown' as CachedQuestion['type'] }, 'educator-approved')).toBeUndefined();
        expect(cachedQuestionToPackItem({ ...approvedQuestion().question, options: [] }, 'educator-approved')).toBeUndefined();
    });
});

describe('EducatorPackStudio', () => {
    beforeEach(() => {
        mockGetContentReviewQueue.mockResolvedValue([]);
        (global.URL as { createObjectURL?: unknown }).createObjectURL = undefined;
    });

    test('lists every Golden Pack item with its interaction kind and Gremlin, plus a visible privacy reminder', async () => {
        render(<EducatorPackStudio t={translations.en} />);

        const items = await screen.findByTestId('studio-items');
        expect(within(items).getAllByRole('checkbox')).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
        expect(GOLDEN_UNIT_PACK_ITEM_COUNT).toBe(23);
        expect(screen.getByText(`Items · ${GOLDEN_UNIT_PACK_ITEM_COUNT} of ${GOLDEN_UNIT_PACK_ITEM_COUNT} items selected`)).toBeInTheDocument();
        // 5 original + 2 irregular-past (go -> went, see -> saw) Spot & Fix items.
        expect(screen.getAllByText('Spot & Fix').length).toBe(7);
        expect(screen.getAllByText('Evidence Highlight').length).toBe(4);
        expect(screen.getAllByText('Sentence Builder').length).toBe(3);
        expect(screen.getAllByText('Listen First').length).toBe(3);
        expect(screen.getAllByTestId(/^studio-gremlin-/).length).toBe(GOLDEN_UNIT_PACK_ITEM_COUNT);
        expect(screen.getByTestId('studio-gremlin-past-visited-spot-fix')).toHaveTextContent('Gremlin: Clock-Thief Gremlin');
        expect(screen.getByTestId('studio-gremlin-past-went-spot-fix')).toHaveTextContent('Gremlin: Clock-Thief Gremlin');
        expect(screen.getByTestId('studio-gremlin-past-saw-spot-fix')).toHaveTextContent('Gremlin: Clock-Thief Gremlin');
        expect(screen.getByTestId('studio-privacy')).toHaveAttribute('data-export-private', 'true');
        expect(screen.getByTestId('studio-privacy')).toHaveTextContent(/Never add student names, school IDs, or contact details/);
        expect(screen.getByTestId('studio-download')).toHaveAttribute('data-export-private', 'true');
    });

    test('builds a valid pack without the toggled-off item and falls back to copyable JSON when downloads are unavailable', async () => {
        render(<EducatorPackStudio t={translations.en} />);
        await screen.findByTestId('studio-items');

        const toggled = screen.getByTestId('studio-item-past-visited-spot-fix');
        const toggledOffCount = GOLDEN_UNIT_PACK_ITEM_COUNT - 1;
        fireEvent.click(within(toggled).getByRole('checkbox'));
        expect(toggled).toHaveAttribute('data-enabled', 'false');
        expect(screen.getByText(`Items · ${toggledOffCount} of ${GOLDEN_UNIT_PACK_ITEM_COUNT} items selected`)).toBeInTheDocument();

        fireEvent.click(screen.getByTestId('studio-download'));

        const ready = await screen.findByTestId('studio-build-ready');
        expect(ready).toHaveTextContent(`Pack ready: ${toggledOffCount} items`);
        const json = buildJsonFromTextarea();
        const parsed = parseUnitPackJson(json);
        expect(parsed.valid).toBe(true);
        expect(parsed.pack?.items).toHaveLength(toggledOffCount);
        expect(parsed.pack?.items.some((item) => item.id === 'past-visited-spot-fix')).toBe(false);
        expect(parsed.pack?.packId).toBe('lost-clockwork-library-past-tense-story-clues');
        expect(json).not.toMatch(/studentName|apiKey|schoolId/);
    });

    test('edits to the title and grade band flow into the downloaded pack', async () => {
        render(<EducatorPackStudio t={translations.en} />);
        await screen.findByTestId('studio-items');

        fireEvent.change(screen.getByTestId('studio-title'), { target: { value: 'Grade 5 Past Tense Booster' } });
        fireEvent.change(screen.getByTestId('studio-title-zh'), { target: { value: '五年级过去时强化' } });
        fireEvent.change(screen.getByTestId('studio-grade-band'), { target: { value: 'grade-5' } });
        fireEvent.click(screen.getByTestId('studio-download'));

        await screen.findByTestId('studio-build-ready');
        const parsed = parseUnitPackJson(buildJsonFromTextarea());
        expect(parsed.pack).toEqual(expect.objectContaining({
            packId: 'grade-5-past-tense-booster',
            title: 'Grade 5 Past Tense Booster',
            titleZh: '五年级过去时强化',
            gradeBand: 'grade-5',
            reviewerStatus: 'educator-edited'
        }));
    });

    test('refuses to build below the minimum item count with a clear error and no crash', async () => {
        render(<EducatorPackStudio t={translations.en} />);
        await screen.findByTestId('studio-items');

        fireEvent.click(screen.getByText('Clear all'));
        expect(screen.getByTestId('studio-download')).toBeDisabled();

        const checkboxes = screen.getAllByRole('checkbox');
        fireEvent.click(checkboxes[0]);
        fireEvent.click(checkboxes[1]);
        fireEvent.click(screen.getByTestId('studio-download'));

        expect(await screen.findByTestId('studio-build-errors')).toHaveTextContent('too-few-items:2');
        expect(screen.queryByTestId('studio-build-ready')).not.toBeInTheDocument();
    });

    test('uses a real download when the browser supports object URLs', async () => {
        const createObjectURL = jest.fn(() => 'blob:pack');
        const revokeObjectURL = jest.fn();
        Object.defineProperty(global.URL, 'createObjectURL', { configurable: true, value: createObjectURL });
        Object.defineProperty(global.URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
        const clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

        const onLaunchSession = jest.fn();
        render(<EducatorPackStudio t={translations.en} onLaunchSession={onLaunchSession} />);
        await screen.findByTestId('studio-items');
        fireEvent.click(screen.getByTestId('studio-download'));

        await screen.findByTestId('studio-build-ready');
        expect(createObjectURL).toHaveBeenCalledTimes(1);
        expect(clickSpy).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId('studio-manual-json')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /Play the Golden Storybook Pack/i }));
        expect(onLaunchSession).toHaveBeenCalledWith(expect.objectContaining({ packId: 'lost-clockwork-library-past-tense-story-clues', items: expect.any(Array) }));

        clickSpy.mockRestore();
    });

    test('shows locally approved questions with their measurement roles kept only when approved', async () => {
        mockGetContentReviewQueue.mockResolvedValue([
            approvedQuestion(),
            approvedQuestion({ id: 502, assessmentRole: 'delayed-probe', probeStage: 'day-1', contextId: 'review_context_2' }),
            { ...approvedQuestion({ id: 503, contextId: 'review_context_3' }), review: { ...approvedQuestion().review, status: 'unreviewed' } }
        ]);
        render(<EducatorPackStudio t={translations.en} />);
        await screen.findByTestId('studio-items');

        fireEvent.click(screen.getByRole('button', { name: 'My approved questions' }));

        await waitFor(() => expect(screen.getByText('Items · 2 of 2 items selected')).toBeInTheDocument());
        expect(screen.getByTestId('studio-item-review-501')).toHaveTextContent('practice · educator-approved');
        expect(screen.getByTestId('studio-item-review-502')).toHaveTextContent('delayed-probe · educator-approved');
        expect(screen.queryByTestId('studio-item-review-503')).not.toBeInTheDocument();
        expect(screen.getByTestId('studio-item-review-501')).toHaveTextContent('Standard choice');
        expect(mockGetContentReviewQueue).toHaveBeenCalled();
    });

    test('explains an empty approved queue instead of offering an empty download', async () => {
        render(<EducatorPackStudio t={translations.en} />);
        await screen.findByTestId('studio-items');
        fireEvent.click(screen.getByRole('button', { name: 'My approved questions' }));

        expect(await screen.findByText(/No approved questions yet/)).toBeInTheDocument();
        expect(screen.getByTestId('studio-download')).toBeDisabled();
    });

    test('renders Chinese copy and Gremlin names', async () => {
        render(<EducatorPackStudio t={translations.zh as unknown as (typeof translations)['en']} language="zh" />);
        await screen.findByTestId('studio-items');
        expect(screen.getByRole('heading', { name: '造包工坊' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '黄金故事包' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByTestId('studio-gremlin-past-visited-spot-fix')).toHaveTextContent('捣蛋鬼: 时光偷词怪');
        expect(screen.getAllByText('排雷修复').length).toBe(7);
    });
});
