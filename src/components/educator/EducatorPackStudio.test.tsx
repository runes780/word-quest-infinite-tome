import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { EducatorPackStudio, cachedQuestionToPackItem, slugifyPackId } from './EducatorPackStudio';
import { translations } from '@/lib/translations';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ID, GOLDEN_UNIT_PACK_ITEM_COUNT } from '@/lib/data/goldenUnitPack';
import {
    CLOUDBRIDGE_WEATHER_PACK,
    CLOUDBRIDGE_WEATHER_PACK_ID,
    FORGOTTEN_LETTERS_PACK,
    FORGOTTEN_LETTERS_PACK_ID,
    LANTERN_MARKET_PACK,
    LANTERN_MARKET_PACK_ID,
    MOONLIT_OBSERVATORY_PACK,
    MOONLIT_OBSERVATORY_PACK_ID,
    STARTER_UNIT_PACKS,
    WHISPERING_HARBOR_PACK,
    WHISPERING_HARBOR_PACK_ID
} from '@/lib/data/starterUnitPacks';
import { parseUnitPackJson } from '@/lib/data/unitPack';
import { decodePackShareHash } from '@/lib/data/packShareBundle';
import { SAMPLE_DRAFT_PASSAGES, draftItemsFromPassage } from '@/lib/data/passagePackDrafter';
import { PACK_CSV_COLUMNS, SYNTHETIC_SAMPLE_CSV, SYNTHETIC_SAMPLE_ITEMS, ankiCardItemId, exportPackToAnkiTsv, exportPackToCsv } from '@/lib/data/packInterop';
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
        // A deselected item is still text an educator reads (Classroom Ecosystem V4 / R10): the row used to carry
        // `opacity-70`, which dropped its 11px status chips to 2.9–3.4:1 (the browser spec's whole-panel axe scan
        // after "Clear all"). The neutral tint and the empty checkbox carry the state; nothing dims the text.
        expect(toggled).not.toHaveClass(/\bopacity-/);
        expect(toggled).toHaveClass('bg-secondary/30');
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

    describe('built-in chapter pills (P11, Q02)', () => {
        /** Each later chapter with the per-mechanic item counts its own list must show. */
        const LATER_CHAPTERS = [
            { pack: MOONLIT_OBSERVATORY_PACK, spotFix: 4, evidence: 4, build: 3, listen: 3 },
            { pack: WHISPERING_HARBOR_PACK, spotFix: 4, evidence: 4, build: 3, listen: 3 },
            { pack: LANTERN_MARKET_PACK, spotFix: 4, evidence: 3, build: 2, listen: 3 },
            // Bridge Track (V4 / R05): every mechanic at least three times.
            { pack: CLOUDBRIDGE_WEATHER_PACK, spotFix: 5, evidence: 3, build: 3, listen: 3 },
            { pack: FORGOTTEN_LETTERS_PACK, spotFix: 4, evidence: 4, build: 3, listen: 3 }
        ] as const;
        const pillFor = (packId: string) => screen.getByTestId(`studio-starter-${packId}`);
        const kindCounts = (items: typeof GOLDEN_UNIT_PACK.items) => ({
            spotFix: items.filter((item) => item.interactionPayload?.kind === 'spot-fix').length,
            evidence: items.filter((item) => item.interactionPayload?.kind === 'evidence-highlight').length,
            build: items.filter((item) => item.interactionPayload?.kind === 'sentence-build').length,
            listen: items.filter((item) => item.interactionPayload?.kind === 'listen-first').length
        });

        test('offers a 44px pill for each of the six built-in chapters, with Chapter 1 pressed by default and the Golden Pack listed untouched', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            const group = screen.getByRole('group', { name: 'Built-in storybook chapters' });
            expect(group).toHaveAttribute('data-testid', 'studio-starter-chapters');
            const pills = within(group).getAllByRole('button');
            expect(pills).toHaveLength(6);
            expect(pills.map((pill) => pill.getAttribute('data-testid'))).toEqual([
                'studio-starter-golden-lost-clockwork-library',
                `studio-starter-${MOONLIT_OBSERVATORY_PACK_ID}`,
                `studio-starter-${WHISPERING_HARBOR_PACK_ID}`,
                `studio-starter-${LANTERN_MARKET_PACK_ID}`,
                `studio-starter-${CLOUDBRIDGE_WEATHER_PACK_ID}`,
                `studio-starter-${FORGOTTEN_LETTERS_PACK_ID}`
            ]);
            expect(pillFor(CLOUDBRIDGE_WEATHER_PACK_ID)).toHaveTextContent('Chapter 5');
            expect(pillFor(CLOUDBRIDGE_WEATHER_PACK_ID)).toHaveTextContent('Cloudbridge Weather Station');
            expect(pillFor(FORGOTTEN_LETTERS_PACK_ID)).toHaveTextContent('Chapter 6');
            expect(pillFor(FORGOTTEN_LETTERS_PACK_ID)).toHaveTextContent('20 items');
            expect(pillFor(LANTERN_MARKET_PACK_ID)).toHaveTextContent('Chapter 4');
            expect(pillFor(LANTERN_MARKET_PACK_ID)).toHaveTextContent('Lantern Market of Irregular Verbs');
            expect(pillFor(LANTERN_MARKET_PACK_ID)).toHaveTextContent('25 items');
            STARTER_UNIT_PACKS.forEach((meta) => {
                const pill = pillFor(meta.pack.packId);
                expect(pills).toContain(pill);
                expect(pill).toHaveClass('min-h-[44px]');
                expect(pill).toHaveTextContent(meta.badge);
                expect(pill).toHaveTextContent(meta.shortTitle);
                expect(pill).toHaveTextContent(`${meta.pack.items.length} items`);
                expect(pill).toHaveAttribute('aria-pressed', meta.chapterNumber === 1 ? 'true' : 'false');
            });
            // Chapter 1 is the studio's original behaviour, unchanged.
            expect(screen.getByTestId('studio-title')).toHaveValue(GOLDEN_UNIT_PACK.title);
            expect(screen.getByTestId('studio-title-zh')).toHaveValue(GOLDEN_UNIT_PACK.titleZh);
            expect(screen.getByTestId('studio-grade-band')).toHaveValue('upper-primary');
            expect(within(screen.getByTestId('studio-items')).getAllByRole('checkbox')).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
            expect(screen.getByRole('button', { name: 'Golden Storybook Pack' })).toHaveAttribute('aria-pressed', 'true');
        });

        test.each(LATER_CHAPTERS)('switching to $pack.title updates the title, Chinese title, grade band, and item list cleanly and exports a valid .wqpack.json', async ({ pack, spotFix, evidence, build, listen }) => {
            const itemCount = pack.items.length;
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            // Leave some state behind on Chapter 1 so the switch has something to clean up.
            fireEvent.click(within(screen.getByTestId('studio-item-past-visited-spot-fix')).getByRole('checkbox'));
            fireEvent.change(screen.getByTestId('studio-title'), { target: { value: 'My edited title' } });
            fireEvent.click(screen.getByTestId('studio-download'));
            await screen.findByTestId('studio-build-ready');

            fireEvent.click(pillFor(pack.packId));

            // The pill selection follows the click and is exclusive.
            expect(pillFor(pack.packId)).toHaveAttribute('aria-pressed', 'true');
            expect(pillFor(GOLDEN_UNIT_PACK_ID)).toHaveAttribute('aria-pressed', 'false');
            LATER_CHAPTERS.forEach((other) => {
                if (other.pack.packId !== pack.packId) expect(pillFor(other.pack.packId)).toHaveAttribute('aria-pressed', 'false');
            });

            // The metadata resets to the selected chapter's own values, not the edits made on Chapter 1 (Bridge chapters carry the `bridge` band).
            expect(screen.getByTestId('studio-title')).toHaveValue(pack.title);
            expect(screen.getByTestId('studio-title-zh')).toHaveValue(pack.titleZh);
            expect(screen.getByTestId('studio-grade-band')).toHaveValue(pack.gradeBand);

            // The item list is the chapter's own items, every one enabled again, and the previous build is gone.
            const items = screen.getByTestId('studio-items');
            const checkboxes = within(items).getAllByRole('checkbox');
            expect(checkboxes).toHaveLength(itemCount);
            checkboxes.forEach((checkbox) => expect(checkbox).toBeChecked());
            pack.items.forEach((item) => expect(screen.getByTestId(`studio-item-${item.id}`)).toHaveAttribute('data-enabled', 'true'));
            expect(screen.queryByTestId('studio-item-past-visited-spot-fix')).not.toBeInTheDocument();
            expect(screen.getByText(`Items · ${itemCount} of ${itemCount} items selected`)).toBeInTheDocument();
            expect(screen.queryByTestId('studio-build-ready')).not.toBeInTheDocument();
            expect(screen.queryByTestId('studio-manual-json')).not.toBeInTheDocument();

            // All four mechanics are visible on the chapter, with Gremlins attached.
            const counts = kindCounts(pack.items);
            expect(counts).toEqual({ spotFix, evidence, build, listen });
            expect(within(items).getAllByText('Spot & Fix').length).toBe(spotFix);
            expect(within(items).getAllByText('Evidence Highlight').length).toBe(evidence);
            expect(within(items).getAllByText('Sentence Builder').length).toBe(build);
            expect(within(items).getAllByText('Listen First').length).toBe(listen);
            expect(within(items).getAllByTestId(/^studio-gremlin-/).length).toBeGreaterThan(0);

            // Download: a valid pack for this chapter, with its own title and a slug derived from it.
            fireEvent.click(screen.getByTestId('studio-download'));
            expect(await screen.findByTestId('studio-build-ready')).toHaveTextContent(`Pack ready: ${itemCount} items`);
            const json = buildJsonFromTextarea();
            const parsed = parseUnitPackJson(json);
            expect(parsed.valid).toBe(true);
            expect(parsed.quarantined).toEqual([]);
            expect(parsed.pack).toEqual(expect.objectContaining({
                packId: slugifyPackId(pack.title),
                title: pack.title,
                titleZh: pack.titleZh,
                gradeBand: pack.gradeBand,
                reviewerStatus: 'educator-edited'
            }));
            expect(parsed.pack?.items.map((item) => item.id)).toEqual(pack.items.map((item) => item.id));
            // Measurement items keep their reviewed status so a re-import still schedules them.
            expect(parsed.pack?.items.filter((item) => item.assessmentRole !== 'practice').every((item) => item.reviewerStatus === 'system-reviewed')).toBe(true);
            expect(json).not.toMatch(/studentName|apiKey|schoolId|SENTINEL/);
        });

        test('round-trips back to Chapter 1 and keeps each chapter\'s edits independent', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            fireEvent.click(pillFor(MOONLIT_OBSERVATORY_PACK_ID));
            expect(screen.getByTestId('studio-title')).toHaveValue(MOONLIT_OBSERVATORY_PACK.title);
            fireEvent.click(within(screen.getByTestId('studio-item-observatory-waters-spot-fix')).getByRole('checkbox'));
            expect(screen.getByText('Items · 17 of 18 items selected')).toBeInTheDocument();

            fireEvent.click(pillFor(WHISPERING_HARBOR_PACK_ID));
            expect(screen.getByTestId('studio-title')).toHaveValue(WHISPERING_HARBOR_PACK.title);
            expect(screen.getByText('Items · 18 of 18 items selected')).toBeInTheDocument();
            expect(screen.getByTestId('studio-item-harbor-past-found-spot-fix')).toBeInTheDocument();
            expect(screen.queryByTestId('studio-item-observatory-waters-spot-fix')).not.toBeInTheDocument();

            fireEvent.click(pillFor(GOLDEN_UNIT_PACK_ID));
            expect(screen.getByTestId('studio-title')).toHaveValue(GOLDEN_UNIT_PACK.title);
            expect(screen.getByText(`Items · ${GOLDEN_UNIT_PACK_ITEM_COUNT} of ${GOLDEN_UNIT_PACK_ITEM_COUNT} items selected`)).toBeInTheDocument();
            expect(screen.getByTestId('studio-item-past-visited-spot-fix')).toHaveAttribute('data-enabled', 'true');
        });

        test('launches the selected chapter through onLaunchSession with its own label instead of the Golden label', async () => {
            Object.defineProperty(global.URL, 'createObjectURL', { configurable: true, value: jest.fn(() => 'blob:pack') });
            Object.defineProperty(global.URL, 'revokeObjectURL', { configurable: true, value: jest.fn() });
            jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
            const onLaunchSession = jest.fn();
            render(<EducatorPackStudio t={translations.en} onLaunchSession={onLaunchSession} />);
            await screen.findByTestId('studio-items');

            fireEvent.click(pillFor(WHISPERING_HARBOR_PACK_ID));
            fireEvent.click(screen.getByTestId('studio-download'));
            await screen.findByTestId('studio-build-ready');

            fireEvent.click(screen.getByRole('button', { name: 'Play this storybook pack' }));
            expect(onLaunchSession).toHaveBeenCalledWith(expect.objectContaining({
                packId: slugifyPackId(WHISPERING_HARBOR_PACK.title),
                title: WHISPERING_HARBOR_PACK.title,
                items: expect.any(Array)
            }));
            expect(screen.queryByRole('button', { name: /Play the Golden Storybook Pack/i })).not.toBeInTheDocument();
            jest.restoreAllMocks();
        });

        test('names the pills in Chinese with the chapter badges the shelf uses', async () => {
            render(<EducatorPackStudio t={translations.zh as unknown as (typeof translations)['en']} language="zh" />);
            await screen.findByTestId('studio-items');
            expect(screen.getByRole('group', { name: '内置故事章节' })).toBeInTheDocument();
            const pill = pillFor(MOONLIT_OBSERVATORY_PACK_ID);
            expect(pill).toHaveTextContent('第 2 章');
            expect(pill).toHaveTextContent('月光植物天文台');
            expect(pill).toHaveTextContent('18 题');
            fireEvent.click(pillFor(WHISPERING_HARBOR_PACK_ID));
            expect(screen.getByTestId('studio-title-zh')).toHaveValue(WHISPERING_HARBOR_PACK.titleZh);
        });
    });

    describe('Measurement Readiness Matrix (V3 / Q07)', () => {
        const cell = (objectiveId: string, slot: string) => screen.getByTestId(`coverage-cell-${objectiveId}-${slot}`);
        const DAY7_PROBE_ID = GOLDEN_UNIT_PACK.items.find((item) => item.assessmentRole === 'delayed-probe' && item.probeStage === 'day-7')!.id;

        test('audits the live selection: a checkbox toggle moves the count at once, in both scopes', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            // Chapter 1 untouched: 13 of the 28 slots, exactly what the library audit reports for the Golden Pack.
            const matrix = screen.getByTestId('coverage-matrix');
            expect(matrix).toHaveAttribute('data-export-private', 'true');
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('13 / 28 slots covered');
            expect(screen.getByTestId('coverage-badge')).toHaveTextContent('15 slots still open');
            expect(screen.getByTestId('coverage-library-hint')).toHaveTextContent('With the built-in 6 chapters: 28 / 28 slots covered.');
            expect(cell('past_tense_basic', 'practice')).toHaveTextContent('6');
            expect(cell('present_simple', 'day-7')).toHaveTextContent(/^0$/);

            // Toggling one past-tense practice item off drops its cell at once; the slot stays filled by its five
            // siblings, so the slot summary holds — the matrix counts covered slots, not items.
            const toggled = screen.getByTestId('studio-item-past-visited-spot-fix');
            fireEvent.click(within(toggled).getByRole('checkbox'));
            expect(cell('past_tense_basic', 'practice')).toHaveTextContent('5');
            expect(cell('past_tense_basic', 'practice')).toHaveAttribute('data-filled', 'true');
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('13 / 28 slots covered');
            expect(screen.getByTestId('coverage-badge')).toHaveTextContent('15 slots still open');
            expect(screen.getByTestId('coverage-library-hint')).toHaveTextContent('With the built-in 6 chapters: 28 / 28 slots covered.');
            fireEvent.click(within(toggled).getByRole('checkbox'));
            expect(cell('past_tense_basic', 'practice')).toHaveTextContent('6');
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('13 / 28 slots covered');

            // The chapter's only 7-day past-tense echo is the one slot no other chapter supplies: without it the
            // library itself drops to 27 / 28, and the matrix says so in both scopes instead of hiding the gap.
            fireEvent.click(within(screen.getByTestId(`studio-item-${DAY7_PROBE_ID}`)).getByRole('checkbox'));
            expect(cell('past_tense_basic', 'day-7')).toHaveTextContent(/^0$/);
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('12 / 28 slots covered');
            expect(screen.getByTestId('coverage-library-hint')).toHaveTextContent('With the built-in 6 chapters: 27 / 28 slots covered.');
            fireEvent.click(screen.getByTestId('coverage-scope-library'));
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('27 / 28 slots covered');
            expect(screen.getByTestId('coverage-badge')).toHaveAttribute('data-state', 'partial');
            expect(screen.getByTestId('coverage-badge')).toHaveTextContent(/^1 slot still open$/);
            expect(cell('past_tense_basic', 'day-7')).toHaveTextContent(/^0$/);

            // Clear all: the pack is empty, the library is still missing that one slot, and the badge stays calm.
            fireEvent.click(screen.getByTestId('coverage-scope-pack'));
            fireEvent.click(screen.getByText('Clear all'));
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('0 / 28 slots covered');
            expect(screen.getByTestId('coverage-badge')).toHaveAttribute('data-state', 'empty');
            expect(screen.getByTestId('coverage-badge')).toHaveTextContent('No slots covered yet');
            screen.getAllByRole('cell').forEach((element) => expect(element).toHaveTextContent(/^0$/));
            fireEvent.click(screen.getByText('Select all'));
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('13 / 28 slots covered');
        });

        test('shows the full 6-chapter library at 28 / 28 with the edited chapter marked and the others one tap away', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            fireEvent.click(screen.getByTestId('coverage-scope-library'));
            expect(screen.getByTestId('coverage-scope-library')).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('28 / 28 slots covered');
            const badge = screen.getByTestId('coverage-badge');
            expect(badge).toHaveAttribute('data-state', 'complete');
            expect(badge).toHaveTextContent('All 7 Gold Seals Ready Offline');
            expect(badge).toHaveClass('text-emerald-700');
            screen.getAllByRole('cell').forEach((element) => expect(element).toHaveAttribute('data-filled', 'true'));
            // Past-tense practice grew from 18 to 28 with the two Bridge chapters (six shape-shifters between them); vocab transfer is still Chapter 4's alone.
            expect(cell('past_tense_basic', 'practice')).toHaveTextContent('28');
            expect(cell('vocab_context_meaning', 'transfer')).toHaveTextContent('1');

            const rows = screen.getAllByTestId(/^coverage-chapter-/);
            expect(rows).toHaveLength(6);
            STARTER_UNIT_PACKS.forEach((meta, index) => {
                expect(rows[index]).toHaveTextContent(meta.badge);
                expect(rows[index]).toHaveTextContent(meta.shortTitle);
            });
            expect(rows[0]).toHaveAttribute('data-active', 'true');
            expect(rows[0]).toHaveTextContent('Editing');
            expect(within(rows[0]).queryByRole('button')).not.toBeInTheDocument();
            [1, 2, 3, 4, 5].forEach((index) => expect(within(rows[index]).getByRole('button')).toHaveClass('min-h-[44px]'));
            // Switching back is instant and keeps the chapter's own view.
            fireEvent.click(screen.getByTestId('coverage-scope-pack'));
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('13 / 28 slots covered');
        });

        test('a saved editor edit keeps the item counted, and the matrix never changes a studio control', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            // The matrix adds no checkbox of its own: the item list is still the only set of checkboxes.
            const matrix = screen.getByTestId('coverage-matrix');
            expect(within(matrix).queryByRole('checkbox')).not.toBeInTheDocument();
            expect(screen.getAllByRole('checkbox')).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);

            // Promoting an item to educator-approved through the editor: still a reviewed practice item, still counted.
            fireEvent.click(screen.getByTestId('studio-edit-past-visited-spot-fix'));
            fireEvent.change(screen.getByTestId('studio-edit-status-past-visited-spot-fix'), { target: { value: 'educator-approved' } });
            fireEvent.click(screen.getByTestId('studio-edit-save-past-visited-spot-fix'));
            expect(screen.getByTestId('studio-edited-past-visited-spot-fix')).toHaveTextContent('Edited');
            expect(cell('past_tense_basic', 'practice')).toHaveTextContent('6');
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('13 / 28 slots covered');

            // Collapsing and re-expanding is a 44px toggle that never touches the item list.
            const toggle = screen.getByTestId('coverage-toggle');
            expect(toggle).toHaveClass('min-h-[44px]');
            fireEvent.click(toggle);
            expect(screen.queryByRole('table')).not.toBeInTheDocument();
            expect(screen.getAllByRole('checkbox')).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
            expect(screen.getByTestId('studio-item-past-visited-spot-fix')).toHaveAttribute('data-edited', 'true');
            fireEvent.click(toggle);
            expect(cell('past_tense_basic', 'practice')).toHaveTextContent('6');
        });

        test('clicking a chapter in the breakdown switches the studio to that chapter cleanly and keeps the library view', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            // Leave state behind on Chapter 1 so the switch has something to clean up.
            fireEvent.click(within(screen.getByTestId('studio-item-past-visited-spot-fix')).getByRole('checkbox'));
            fireEvent.click(screen.getByTestId('coverage-scope-library'));

            fireEvent.click(screen.getByTestId(`coverage-inspect-${MOONLIT_OBSERVATORY_PACK_ID}`));

            // The studio follows: Chapter 2 pressed, its metadata, its 18 items all enabled, the stale build and toggles gone.
            expect(screen.getByTestId(`studio-starter-${MOONLIT_OBSERVATORY_PACK_ID}`)).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId(`studio-starter-${GOLDEN_UNIT_PACK_ID}`)).toHaveAttribute('aria-pressed', 'false');
            expect(screen.getByTestId('studio-title')).toHaveValue(MOONLIT_OBSERVATORY_PACK.title);
            expect(within(screen.getByTestId('studio-items')).getAllByRole('checkbox')).toHaveLength(MOONLIT_OBSERVATORY_PACK.items.length);
            expect(screen.getByText(`Items · ${MOONLIT_OBSERVATORY_PACK.items.length} of ${MOONLIT_OBSERVATORY_PACK.items.length} items selected`)).toBeInTheDocument();
            expect(screen.queryByTestId('studio-item-past-visited-spot-fix')).not.toBeInTheDocument();

            // The matrix stays on the library scope and now marks Chapter 2 as the one being edited.
            expect(screen.getByTestId('coverage-scope-library')).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('28 / 28 slots covered');
            expect(screen.getByTestId(`coverage-chapter-${MOONLIT_OBSERVATORY_PACK_ID}`)).toHaveAttribute('data-active', 'true');
            expect(screen.getByTestId(`coverage-chapter-${MOONLIT_OBSERVATORY_PACK_ID}`)).toHaveTextContent('Editing');
            expect(screen.queryByTestId(`coverage-inspect-${MOONLIT_OBSERVATORY_PACK_ID}`)).not.toBeInTheDocument();
            expect(screen.getByTestId(`coverage-inspect-${GOLDEN_UNIT_PACK_ID}`)).toHaveTextContent('Inspect Chapter 1');

            // This Pack now audits Chapter 2 (11 / 28), and its live selection feeds the library: toggle off its
            // only 7-day preposition echo and the library drops to 27 / 28 — the one slot only Chapter 2 supplies.
            fireEvent.click(screen.getByTestId('coverage-scope-pack'));
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('11 / 28 slots covered');
            fireEvent.click(within(screen.getByTestId('studio-item-observatory-prep-in-day-7')).getByRole('checkbox'));
            expect(cell('preposition_place_time', 'day-7')).toHaveTextContent(/^0$/);
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('10 / 28 slots covered');
            fireEvent.click(screen.getByTestId('coverage-scope-library'));
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('27 / 28 slots covered');
            expect(screen.getByTestId(`coverage-chapter-${MOONLIT_OBSERVATORY_PACK_ID}`)).toHaveTextContent('17 items · 7/7 objectives · 10/28 slots');
        });

        test('audits the approved-questions list as a custom pack layered beside the six chapters, and Inspect returns to the library', async () => {
            mockGetContentReviewQueue.mockResolvedValue([
                approvedQuestion(),
                approvedQuestion({ id: 502, assessmentRole: 'delayed-probe', probeStage: 'day-1', contextId: 'review_context_2' })
            ]);
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            fireEvent.click(screen.getByRole('button', { name: 'My approved questions' }));
            await waitFor(() => expect(screen.getByText('Items · 2 of 2 items selected')).toBeInTheDocument());

            // This Pack: two past-tense items fill two slots.
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('2 / 28 slots covered');
            expect(cell('past_tense_basic', 'practice')).toHaveTextContent('1');
            expect(cell('past_tense_basic', 'day-1')).toHaveTextContent('1');
            expect(screen.getByTestId('coverage-badge')).toHaveTextContent('26 slots still open');
            expect(screen.getByTestId('coverage-library-hint')).toHaveTextContent('With the built-in 6 chapters: 28 / 28 slots covered.');

            // The library scope lists the custom pack first (under its export slug), then the six untouched chapters.
            fireEvent.click(screen.getByTestId('coverage-scope-library'));
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('28 / 28 slots covered');
            const rows = screen.getAllByTestId(/^coverage-chapter-/);
            expect(rows).toHaveLength(7);
            expect(rows[0]).toHaveAttribute('data-testid', `coverage-chapter-${slugifyPackId(GOLDEN_UNIT_PACK.title)}`);
            expect(rows[0]).toHaveAttribute('data-active', 'true');
            expect(rows[0]).toHaveTextContent('This pack');
            expect(rows[0]).toHaveTextContent('2 items · 1/7 objectives · 2/28 slots');
            STARTER_UNIT_PACKS.forEach((meta) => expect(screen.getByTestId(`coverage-inspect-${meta.pack.packId}`)).toBeInTheDocument());

            // Inspect brings the studio back to the built-in chapters with Chapter 3 open, the approved list closed.
            fireEvent.click(screen.getByTestId(`coverage-inspect-${WHISPERING_HARBOR_PACK_ID}`));
            expect(screen.getByRole('button', { name: 'Golden Storybook Pack' })).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByRole('button', { name: 'My approved questions' })).toHaveAttribute('aria-pressed', 'false');
            expect(screen.getByTestId('studio-title')).toHaveValue(WHISPERING_HARBOR_PACK.title);
            expect(within(screen.getByTestId('studio-items')).getAllByRole('checkbox')).toHaveLength(WHISPERING_HARBOR_PACK.items.length);
            expect(screen.queryByTestId('studio-item-review-501')).not.toBeInTheDocument();
            expect(screen.getByTestId('coverage-scope-library')).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId(`coverage-chapter-${WHISPERING_HARBOR_PACK_ID}`)).toHaveAttribute('data-active', 'true');
            expect(screen.getAllByTestId(/^coverage-chapter-/)).toHaveLength(6);
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('28 / 28 slots covered');
        });

        test('renders the matrix in Chinese inside a zh studio', async () => {
            render(<EducatorPackStudio t={translations.zh as unknown as (typeof translations)['en']} language="zh" />);
            await screen.findByTestId('studio-items');
            expect(screen.getByRole('heading', { name: '测量就绪矩阵' })).toBeInTheDocument();
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('已覆盖 13 / 28 个测量位');
            expect(screen.getByTestId('coverage-badge')).toHaveTextContent('还有 15 个测量位空缺');
            expect(cell('past_tense_basic', 'practice')).toHaveTextContent('6');
            fireEvent.click(within(screen.getByTestId('studio-item-past-visited-spot-fix')).getByRole('checkbox'));
            expect(cell('past_tense_basic', 'practice')).toHaveTextContent('5');
            fireEvent.click(screen.getByTestId('coverage-scope-library'));
            expect(screen.getByTestId('coverage-count')).toHaveTextContent('已覆盖 28 / 28 个测量位');
            expect(screen.getByTestId('coverage-badge')).toHaveTextContent('7 枚黄金印章均可离线获得');
            expect(screen.getByTestId(`coverage-chapter-${GOLDEN_UNIT_PACK_ID}`)).toHaveTextContent('第 1 章');
            expect(screen.getByTestId(`coverage-inspect-${MOONLIT_OBSERVATORY_PACK_ID}`)).toHaveTextContent('查看第 2 章');
        });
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

    describe('live item editor & printable worksheet (P13)', () => {
        const ITEM_ID = 'past-visited-spot-fix';
        const original = GOLDEN_UNIT_PACK.items.find((item) => item.id === ITEM_ID)!;
        const editor = () => screen.getByTestId(`studio-editor-${ITEM_ID}`);
        const validation = () => screen.getByTestId(`studio-edit-validation-${ITEM_ID}`);
        const saveButton = () => screen.getByTestId(`studio-edit-save-${ITEM_ID}`);
        const buildPack = async () => {
            fireEvent.click(screen.getByTestId('studio-download'));
            await screen.findByTestId('studio-build-ready');
            return parseUnitPackJson(buildJsonFromTextarea());
        };

        test('opens the editor beside the checkbox without toggling the item, and blocks a grammar stem that prints its answer live', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            const row = screen.getByTestId(`studio-item-${ITEM_ID}`);
            const checkbox = within(row).getByRole('checkbox');
            const editButton = screen.getByTestId(`studio-edit-${ITEM_ID}`);
            // The Edit control is a 44px sibling of the checkbox label, never part of it.
            expect(editButton).toHaveClass('min-h-[44px]');
            expect(editButton.closest('label')).toBeNull();
            expect(editButton).toHaveAttribute('aria-expanded', 'false');
            expect(screen.queryByTestId(`studio-editor-${ITEM_ID}`)).not.toBeInTheDocument();

            fireEvent.click(editButton);
            expect(editButton).toHaveAttribute('aria-expanded', 'true');
            expect(editButton).toHaveAttribute('aria-controls', `studio-editor-${ITEM_ID}`);
            expect(editor()).toBeInTheDocument();
            expect(checkbox).toBeChecked();
            expect(row).toHaveAttribute('data-enabled', 'true');
            expect(screen.getByText(`Items · ${GOLDEN_UNIT_PACK_ITEM_COUNT} of ${GOLDEN_UNIT_PACK_ITEM_COUNT} items selected`)).toBeInTheDocument();
            expect(screen.getByTestId(`studio-edit-stem-${ITEM_ID}`)).toHaveValue(original.question);
            expect(screen.getByTestId(`studio-edit-status-${ITEM_ID}`)).toHaveValue('system-reviewed');
            expect(validation()).toHaveAttribute('role', 'status');
            expect(validation()).toHaveTextContent('Looks good');
            expect(saveButton()).toBeEnabled();

            // Typing a stem that prints the answer turns the banner into an alert and disables Save.
            fireEvent.change(screen.getByTestId(`studio-edit-stem-${ITEM_ID}`), {
                target: { value: 'Yesterday, Mia visited (visit) the clockwork library. Choose the correct past-tense verb.' }
            });
            expect(validation()).toHaveAttribute('role', 'alert');
            expect(validation()).toHaveTextContent('prints the answer ("visited")');
            expect(saveButton()).toBeDisabled();

            // An empty explanation blocks just the same.
            fireEvent.change(screen.getByTestId(`studio-edit-stem-${ITEM_ID}`), { target: { value: original.question } });
            fireEvent.change(screen.getByTestId(`studio-edit-explanation-${ITEM_ID}`), { target: { value: '  ' } });
            expect(validation()).toHaveAttribute('role', 'alert');
            expect(validation()).toHaveTextContent('Enter an explanation');
            expect(saveButton()).toBeDisabled();

            // A hint that gives the answer away is a warning, not a block.
            fireEvent.change(screen.getByTestId(`studio-edit-explanation-${ITEM_ID}`), { target: { value: original.explanation } });
            fireEvent.change(screen.getByTestId(`studio-edit-hint-${ITEM_ID}`), { target: { value: 'The answer is visited.' } });
            expect(validation()).toHaveAttribute('role', 'status');
            expect(validation()).toHaveTextContent('hint gives away the answer ("visited")');
            expect(saveButton()).toBeEnabled();

            // Nothing was saved yet: the row still shows the authored stem and no badge.
            expect(screen.queryByTestId(`studio-edited-${ITEM_ID}`)).not.toBeInTheDocument();
            expect(row).toHaveTextContent('Yesterday, Mia ___ (visit) the clockwork library.');
        });

        test('offers one bilingual coaching pair per wrong option and none for the answer', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            fireEvent.click(screen.getByTestId(`studio-edit-${ITEM_ID}`));

            expect(within(editor()).getAllByText(/^If a student picks/).map((element) => element.textContent)).toEqual([
                'If a student picks “visits”:',
                'If a student picks “visit”:',
                'If a student picks “visiting”:'
            ]);
            [1, 2, 3].forEach((optionIndex) => {
                expect(screen.getByTestId(`studio-edit-tip-${ITEM_ID}-${optionIndex}`)).toHaveValue(original.distractorFeedback?.[original.options[optionIndex]].tip);
                expect(screen.getByTestId(`studio-edit-tip-zh-${ITEM_ID}-${optionIndex}`)).toHaveValue(original.distractorFeedback?.[original.options[optionIndex]].tipZh);
            });
            expect(screen.queryByTestId(`studio-edit-tip-${ITEM_ID}-0`)).not.toBeInTheDocument();
            expect(within(editor()).queryByText(/“visited”/)).not.toBeInTheDocument();
            within(editor()).getAllByRole('button').forEach((button) => expect(button).toHaveClass('min-h-[44px]'));
            within(editor()).getAllByRole('textbox').forEach((field) => expect(field).toHaveClass('min-h-[44px]'));
            expect(within(editor()).getByRole('combobox')).toHaveClass('min-h-[44px]');
        });

        test('saves an edited distractor tip and a promoted reviewer status into the export, the playtest pack, and the worksheet', async () => {
            const onLaunchSession = jest.fn();
            render(<EducatorPackStudio t={translations.en} onLaunchSession={onLaunchSession} />);
            await screen.findByTestId('studio-items');

            fireEvent.click(screen.getByTestId(`studio-edit-${ITEM_ID}`));
            fireEvent.change(screen.getByTestId(`studio-edit-stem-${ITEM_ID}`), { target: { value: 'Yesterday, Mia ___ (visit) the old library. Choose the correct past-tense verb.' } });
            fireEvent.change(screen.getByTestId(`studio-edit-tip-${ITEM_ID}-1`), { target: { value: 'Visits is the present habit form. Yesterday points to the past.' } });
            fireEvent.change(screen.getByTestId(`studio-edit-tip-zh-${ITEM_ID}-1`), { target: { value: 'visits 是习惯现在时。' } });
            fireEvent.change(screen.getByTestId(`studio-edit-tip-${ITEM_ID}-3`), { target: { value: '   ' } });
            fireEvent.change(screen.getByTestId(`studio-edit-status-${ITEM_ID}`), { target: { value: 'educator-approved' } });
            fireEvent.click(saveButton());

            // The editor closes, focus returns to the Edit button, the row reflects the edit, and exactly one Edited badge appears.
            expect(screen.queryByTestId(`studio-editor-${ITEM_ID}`)).not.toBeInTheDocument();
            expect(screen.getByTestId(`studio-edit-${ITEM_ID}`)).toHaveFocus();
            expect(screen.getByTestId(`studio-edited-${ITEM_ID}`)).toHaveTextContent('Edited');
            expect(screen.getAllByTestId(/^studio-edited-/)).toHaveLength(1);
            expect(screen.getByTestId(`studio-item-${ITEM_ID}`)).toHaveTextContent('practice · educator-approved');
            expect(screen.getByTestId(`studio-item-${ITEM_ID}`)).toHaveTextContent('Yesterday, Mia ___ (visit) the old library.');

            // Export: the coaching map is rebuilt cleanly (blank tip stripped, cause tag kept) and the pack stays valid.
            const parsed = await buildPack();
            expect(parsed.valid).toBe(true);
            expect(parsed.quarantined).toEqual([]);
            const exported = parsed.pack?.items.find((item) => item.id === ITEM_ID);
            expect(exported).toEqual(expect.objectContaining({
                question: 'Yesterday, Mia ___ (visit) the old library. Choose the correct past-tense verb.',
                reviewerStatus: 'educator-approved',
                distractorFeedback: {
                    visits: { causeTag: 'tense_confusion', tip: 'Visits is the present habit form. Yesterday points to the past.', tipZh: 'visits 是习惯现在时。' },
                    visit: original.distractorFeedback?.visit
                }
            }));
            expect(parsed.pack?.items.filter((item) => item.id !== ITEM_ID).every((item) => item.reviewerStatus === 'system-reviewed')).toBe(true);

            // Playtest launches the very same edited item (a real download path, as in the app).
            Object.defineProperty(global.URL, 'createObjectURL', { configurable: true, value: jest.fn(() => 'blob:pack') });
            Object.defineProperty(global.URL, 'revokeObjectURL', { configurable: true, value: jest.fn() });
            jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
            fireEvent.click(screen.getByTestId('studio-download'));
            await waitFor(() => expect(screen.getByRole('button', { name: /Play the Golden Storybook Pack/i })).toBeInTheDocument());
            fireEvent.click(screen.getByRole('button', { name: /Play the Golden Storybook Pack/i }));
            expect(onLaunchSession).toHaveBeenCalledWith(expect.objectContaining({
                items: expect.arrayContaining([expect.objectContaining({ id: ITEM_ID, reviewerStatus: 'educator-approved', question: 'Yesterday, Mia ___ (visit) the old library. Choose the correct past-tense verb.' })])
            }));

            // Re-opening the editor starts from the saved edit, so a later tweak keeps the coached tip.
            fireEvent.click(screen.getByTestId(`studio-edit-${ITEM_ID}`));
            expect(screen.getByTestId(`studio-edit-tip-${ITEM_ID}-1`)).toHaveValue('Visits is the present habit form. Yesterday points to the past.');
            expect(screen.getByTestId(`studio-edit-status-${ITEM_ID}`)).toHaveValue('educator-approved');
            fireEvent.click(screen.getByTestId(`studio-edit-cancel-${ITEM_ID}`));

            // Worksheet: the printed stem is the edited one, and a toggled-off item leaves the sheet.
            fireEvent.click(within(screen.getByTestId('studio-item-past-played-spot-fix')).getByRole('checkbox'));
            fireEvent.click(screen.getByTestId('studio-print-worksheet'));
            const sheetItem = screen.getByTestId(`worksheet-item-${ITEM_ID}`);
            expect(sheetItem).toHaveTextContent('Yesterday, Mia ___ (visit) the old library.');
            // The Spot & Fix sentence comes from the untouched mechanic payload, so only the stem changed on paper.
            expect(sheetItem).toHaveTextContent('Yesterday Mia visit the clockwork library.');
            expect(screen.queryByTestId('worksheet-item-past-played-spot-fix')).not.toBeInTheDocument();
            expect(screen.getByTestId('worksheet-sheet')).not.toHaveTextContent('Yesterday signals the past, so played is the past form of play.');
            jest.restoreAllMocks();
        });

        test('Reset restores the saved text, Cancel discards, and the Edit button toggles the editor', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            fireEvent.click(screen.getByTestId(`studio-edit-${ITEM_ID}`));
            const stem = screen.getByTestId(`studio-edit-stem-${ITEM_ID}`);
            fireEvent.change(stem, { target: { value: 'A changed stem.' } });
            fireEvent.click(screen.getByTestId(`studio-edit-reset-${ITEM_ID}`));
            expect(stem).toHaveValue(original.question);

            fireEvent.change(stem, { target: { value: 'An unsaved stem.' } });
            fireEvent.click(screen.getByTestId(`studio-edit-cancel-${ITEM_ID}`));
            expect(screen.queryByTestId(`studio-editor-${ITEM_ID}`)).not.toBeInTheDocument();
            expect(screen.getByTestId(`studio-edit-${ITEM_ID}`)).toHaveFocus();
            expect(screen.getByTestId(`studio-edit-${ITEM_ID}`)).toHaveAttribute('aria-expanded', 'false');
            expect(screen.getByTestId(`studio-edit-${ITEM_ID}`)).not.toHaveAttribute('aria-controls');
            expect(screen.getByTestId(`studio-item-${ITEM_ID}`)).toHaveTextContent('Yesterday, Mia ___ (visit) the clockwork library.');
            expect(screen.queryByTestId(`studio-edited-${ITEM_ID}`)).not.toBeInTheDocument();

            // Only one editor is open at a time, and the same button closes it.
            fireEvent.click(screen.getByTestId(`studio-edit-${ITEM_ID}`));
            fireEvent.click(screen.getByTestId('studio-edit-past-played-spot-fix'));
            expect(screen.queryByTestId(`studio-editor-${ITEM_ID}`)).not.toBeInTheDocument();
            expect(screen.getByTestId('studio-editor-past-played-spot-fix')).toBeInTheDocument();
            fireEvent.click(screen.getByTestId('studio-edit-past-played-spot-fix'));
            expect(screen.queryByTestId('studio-editor-past-played-spot-fix')).not.toBeInTheDocument();
            expect(screen.getAllByRole('checkbox')).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
        });

        test('switching chapters clears saved edits and closes the editor', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            fireEvent.click(screen.getByTestId(`studio-edit-${ITEM_ID}`));
            fireEvent.change(screen.getByTestId(`studio-edit-status-${ITEM_ID}`), { target: { value: 'educator-approved' } });
            fireEvent.click(saveButton());
            expect(screen.getByTestId(`studio-edited-${ITEM_ID}`)).toBeInTheDocument();

            fireEvent.click(screen.getByTestId(`studio-edit-${ITEM_ID}`));
            fireEvent.click(screen.getByTestId('studio-starter-starter-moonlit-observatory'));
            expect(screen.queryByTestId('studio-editor-past-visited-spot-fix')).not.toBeInTheDocument();
            fireEvent.click(screen.getByTestId('studio-starter-golden-lost-clockwork-library'));
            expect(screen.queryByTestId(`studio-edited-${ITEM_ID}`)).not.toBeInTheDocument();
            expect(screen.getByTestId(`studio-item-${ITEM_ID}`)).toHaveTextContent('practice · system-reviewed');
            expect(screen.getByTestId(`studio-item-${ITEM_ID}`)).toHaveAttribute('data-edited', 'false');
        });

        test('opens the printable worksheet with the answer key hidden, reveals it on request, prints on demand, and closes on Escape', async () => {
            const printSpy = jest.spyOn(window, 'print').mockImplementation(() => undefined);
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            const printButton = screen.getByTestId('studio-print-worksheet');
            expect(printButton).toHaveAttribute('data-export-private', 'true');
            expect(printButton).toHaveClass('min-h-[48px]');
            fireEvent.click(printButton);

            const modal = screen.getByTestId('worksheet-modal');
            expect(modal).toHaveAttribute('role', 'dialog');
            expect(modal).toHaveAttribute('aria-modal', 'true');
            expect(modal).toHaveAttribute('data-export-private', 'true');
            expect(screen.getByRole('dialog', { name: 'Printable Classroom Worksheet' })).toBe(modal);
            expect(screen.getByTestId('worksheet-close')).toHaveFocus();
            expect(screen.getByTestId('worksheet-close').className).toContain('min-h-[44px]');
            expect(document.body.classList.contains('worksheet-print-open')).toBe(true);
            // On a phone the sheet is taller than the dialog and holds no control of its own, so the preview
            // is a labelled, focusable scroll region a keyboard learner can reach and scroll (P18 axe gate:
            // `scrollable-region-focusable`).
            const preview = screen.getByTestId('worksheet-scroll-region');
            expect(preview).toHaveAttribute('role', 'region');
            expect(preview).toHaveAccessibleName(`Worksheet preview (scrolls): ${GOLDEN_UNIT_PACK.title}`);
            expect(preview).toHaveAttribute('tabindex', '0');
            expect(within(preview).queryByRole('button')).toBeNull();

            // The student sheet: blank Name/Date lines, every enabled item, and no answer-key content.
            const sheet = screen.getByTestId('worksheet-sheet');
            expect(screen.getByTestId('worksheet-title')).toHaveTextContent(GOLDEN_UNIT_PACK.title);
            expect(screen.getByTestId('worksheet-name-date')).toHaveTextContent(/Name: _{8,}/);
            expect(screen.getByTestId('worksheet-name-date')).toHaveTextContent(/Date: _{8,}/);
            expect(within(screen.getByTestId('worksheet-name-date')).getByText(/Name: _{8,}/)).not.toBe(within(screen.getByTestId('worksheet-name-date')).getByText(/Date: _{8,}/));
            GOLDEN_UNIT_PACK.items.forEach((item) => expect(screen.getByTestId(`worksheet-item-${item.id}`)).toHaveTextContent(`${GOLDEN_UNIT_PACK.items.indexOf(item) + 1}.`));
            expect(screen.getByTestId(`worksheet-item-${ITEM_ID}`)).toHaveTextContent('Yesterday Mia visit the clockwork library.');
            expect(screen.getByTestId('worksheet-item-past-visited-build')).toHaveTextContent('Yesterday');
            expect(screen.queryByTestId('worksheet-answer-key')).not.toBeInTheDocument();
            expect(screen.queryByTestId('worksheet-story-pages')).not.toBeInTheDocument();
            expect(sheet).not.toHaveTextContent('do not hand this page out');
            expect(sheet).not.toHaveTextContent(original.explanation);
            expect(sheet).not.toHaveTextContent(original.distractorFeedback?.visits.tip as string);

            // The key toggle is a 44px control and is off until the teacher asks.
            const keyToggle = screen.getByTestId('worksheet-toggle-key');
            expect(keyToggle).not.toBeChecked();
            expect(keyToggle.className).toContain('worksheet-toggle');
            fireEvent.click(keyToggle);
            expect(keyToggle).toBeChecked();
            const key = screen.getByTestId('worksheet-answer-key');
            expect(key).toHaveClass('print:break-before-page');
            expect(key).toHaveTextContent('Teacher Answer Key');
            expect(within(key).getAllByTestId(/^worksheet-answer-/)).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
            expect(screen.getByTestId(`worksheet-answer-${ITEM_ID}`)).toHaveTextContent('Answer: visited');
            expect(screen.getByTestId(`worksheet-answer-${ITEM_ID}`)).toHaveTextContent('Clock-Thief Gremlin');
            expect(screen.getByTestId(`worksheet-answer-${ITEM_ID}`)).toHaveTextContent(original.distractorFeedback?.visits.tip as string);
            expect(keyToggle).toHaveAccessibleDescription('prints on its own page; do not hand it out');

            // Story pages are optional and off by default.
            fireEvent.click(screen.getByTestId('worksheet-toggle-story'));
            expect(screen.getAllByTestId(/^worksheet-story-page-/)).toHaveLength(5);
            expect(screen.getByTestId('worksheet-story-page-1')).toHaveTextContent('At nine o’clock the sun climbs over the little town');

            // Print and Escape.
            const printInModal = screen.getByTestId('worksheet-print-btn');
            expect(printInModal.className).toContain('min-h-[44px]');
            fireEvent.click(printInModal);
            expect(printSpy).toHaveBeenCalledTimes(1);
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(screen.queryByTestId('worksheet-modal')).not.toBeInTheDocument();
            expect(document.body.classList.contains('worksheet-print-open')).toBe(false);
            expect(screen.getByTestId('studio-print-worksheet')).toHaveFocus();

            // Re-opening starts safe again: the key is hidden even though it was shown last time.
            fireEvent.click(screen.getByTestId('studio-print-worksheet'));
            expect(screen.getByTestId('worksheet-toggle-key')).not.toBeChecked();
            expect(screen.queryByTestId('worksheet-answer-key')).not.toBeInTheDocument();
            fireEvent.click(screen.getByTestId('worksheet-close'));
            expect(screen.queryByTestId('worksheet-modal')).not.toBeInTheDocument();
            printSpy.mockRestore();
        });

        test('renders the editor and the worksheet in Chinese for a zh studio', async () => {
            render(<EducatorPackStudio t={translations.zh as unknown as (typeof translations)['en']} language="zh" />);
            await screen.findByTestId('studio-items');
            fireEvent.click(screen.getByTestId(`studio-edit-${ITEM_ID}`));
            expect(screen.getByText('编辑题目')).toBeInTheDocument();
            expect(screen.getByRole('button', { name: '保存编辑' })).toBeInTheDocument();
            fireEvent.change(screen.getByTestId(`studio-edit-stem-${ITEM_ID}`), { target: { value: 'Yesterday, Mia visited (visit) the clockwork library.' } });
            expect(validation()).toHaveAttribute('role', 'alert');
            expect(validation()).toHaveTextContent('题干直接印出了答案（"visited"）');
            fireEvent.change(screen.getByTestId(`studio-edit-stem-${ITEM_ID}`), { target: { value: original.question } });
            fireEvent.click(screen.getByRole('button', { name: '保存编辑' }));
            expect(screen.getByTestId(`studio-edited-${ITEM_ID}`)).toHaveTextContent('已编辑');

            fireEvent.click(screen.getByTestId('studio-print-worksheet'));
            expect(screen.getByRole('dialog', { name: '可打印课堂练习单' })).toBeInTheDocument();
            expect(screen.getByTestId('worksheet-scroll-region')).toHaveAccessibleName(`练习单预览（可滚动）：${GOLDEN_UNIT_PACK.titleZh}`);
            expect(screen.getByTestId('worksheet-name-date')).toHaveTextContent(/姓名[:：] _{8,}/);
            expect(screen.getByTestId('worksheet-name-date')).toHaveTextContent(/日期[:：] _{8,}/);
            fireEvent.click(screen.getByTestId('worksheet-toggle-key'));
            expect(screen.getByTestId('worksheet-answer-key')).toHaveTextContent('教师答案页');
            expect(screen.getByTestId(`worksheet-answer-${ITEM_ID}`)).toHaveTextContent('时光偷词怪');
            expect(screen.getByTestId(`worksheet-answer-${ITEM_ID}`)).toHaveTextContent(original.distractorFeedback?.visits.tipZh as string);
        });
    });

    describe('Zero-Server Share Link & QR (V4 / R02)', () => {
        const ORIGIN = window.location.origin;
        const ITEM_ID = 'past-visited-spot-fix';
        const panel = () => screen.getByTestId('pack-share-panel');
        const linkInput = () => screen.getByTestId('share-link-input') as HTMLInputElement;
        const writeText = jest.fn(async () => undefined);

        beforeEach(() => {
            writeText.mockClear();
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
        });

        test('shares the untouched chapter as a built-in reference with a crisp offline QR, a 44px Copy button, and zero network', async () => {
            const fetchSpy = jest.fn();
            const originalFetch = (globalThis as { fetch?: unknown }).fetch;
            (globalThis as { fetch?: unknown }).fetch = fetchSpy;
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            expect(panel()).toHaveAttribute('data-export-private', 'true');
            expect(panel()).toHaveAttribute('data-encoding', 'builtin');
            expect(panel()).toHaveAttribute('data-qr-eligible', 'true');
            expect(linkInput()).toHaveValue(`${ORIGIN}/demo#wqpack=b:${GOLDEN_UNIT_PACK_ID}`);
            expect(linkInput()).toHaveClass('min-h-[44px]');

            const qr = screen.getByTestId('pack-share-qr');
            expect(qr).toHaveAttribute('role', 'img');
            expect(qr).toHaveAccessibleName('QR code that opens the shared pack "Lost Clockwork Library: Past Tense & Story Clues"');
            expect(qr.querySelector('path')).toHaveAttribute('fill', '#000000');
            expect(qr.querySelector('rect')).toHaveAttribute('fill', '#ffffff');
            expect(qr).toHaveAttribute('data-version', '4');
            expect(screen.getByTestId('pack-share-toggle')).toHaveClass('min-h-[44px]');
            expect(screen.getByTestId('copy-share-link')).toHaveClass('min-h-[44px]');
            expect(screen.getByTestId('pack-share-privacy')).toHaveTextContent(/never send it to a server/i);
            expect(screen.getByTestId('pack-share-kind')).toHaveTextContent('23 items');

            fireEvent.click(screen.getByTestId('copy-share-link'));
            await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${ORIGIN}/demo#wqpack=b:${GOLDEN_UNIT_PACK_ID}`));
            expect(screen.getByTestId('share-copy-status')).toHaveTextContent('Link copied.');
            // The share card touches no network and starts no session.
            expect(fetchSpy).not.toHaveBeenCalled();
            (globalThis as { fetch?: unknown }).fetch = originalFetch;
        });

        test('follows the live selection: a toggled-off item turns the link into a subset reference and the QR follows', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            fireEvent.click(within(screen.getByTestId('studio-item-past-visited-spot-fix')).getByRole('checkbox'));
            const ids = GOLDEN_UNIT_PACK.items.filter((item) => item.id !== 'past-visited-spot-fix').map((item) => item.id);
            expect(linkInput()).toHaveValue(`${ORIGIN}/demo#wqpack=b:${GOLDEN_UNIT_PACK_ID}:${ids.join(',')}`);
            expect(panel()).toHaveAttribute('data-encoding', 'builtin');
            expect(screen.getByTestId('pack-share-qr')).toBeInTheDocument();
            const decoded = decodePackShareHash(linkInput().value);
            expect(decoded.valid).toBe(true);
            if (decoded.valid) expect(decoded.pack.items).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT - 1);

            // Unticking restores the full-chapter reference; switching the chapter follows the pill.
            fireEvent.click(within(screen.getByTestId('studio-item-past-visited-spot-fix')).getByRole('checkbox'));
            expect(linkInput()).toHaveValue(`${ORIGIN}/demo#wqpack=b:${GOLDEN_UNIT_PACK_ID}`);
            fireEvent.click(screen.getByTestId(`studio-starter-${WHISPERING_HARBOR_PACK_ID}`));
            expect(linkInput()).toHaveValue(`${ORIGIN}/demo#wqpack=b:${WHISPERING_HARBOR_PACK_ID}`);
            expect(screen.getByTestId('pack-share-kind')).toHaveTextContent('18 items');
        });

        test('a title edit or a saved item edit switches to the custom compressed bundle and the panel honestly drops the QR', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            fireEvent.change(screen.getByTestId('studio-title'), { target: { value: 'Grade 5 Past Tense Booster' } });
            expect(panel()).toHaveAttribute('data-encoding', 'custom');
            expect(panel()).toHaveAttribute('data-qr-eligible', 'false');
            expect(linkInput().value.startsWith(`${ORIGIN}/demo#wqpack=z:`)).toBe(true);
            expect(linkInput().value.length).toBeGreaterThan(1200);
            expect(screen.queryByTestId('pack-share-qr')).not.toBeInTheDocument();
            expect(screen.getByTestId('pack-share-qr-omitted')).toHaveTextContent(`the link is ${linkInput().value.length} characters, more than the 1200 a classroom camera scans reliably`);
            expect(screen.getByTestId('copy-share-link')).toBeInTheDocument();
            // The link carries the same pack the download builds: slug id, edited status, every item.
            const decoded = decodePackShareHash(linkInput().value);
            expect(decoded.valid).toBe(true);
            if (decoded.valid) {
                expect(decoded.source).toBe('custom');
                expect(decoded.pack).toEqual(expect.objectContaining({ packId: 'grade-5-past-tense-booster', title: 'Grade 5 Past Tense Booster', reviewerStatus: 'educator-edited' }));
                expect(decoded.pack.items).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
            }

            // Back to the chapter's own title: the reference returns.
            fireEvent.change(screen.getByTestId('studio-title'), { target: { value: GOLDEN_UNIT_PACK.title } });
            expect(linkInput()).toHaveValue(`${ORIGIN}/demo#wqpack=b:${GOLDEN_UNIT_PACK_ID}`);
            expect(screen.getByTestId('pack-share-qr')).toBeInTheDocument();

            // A saved item edit (status promoted) is a different pack too, even with the title untouched.
            fireEvent.click(screen.getByTestId(`studio-edit-${ITEM_ID}`));
            fireEvent.change(screen.getByTestId(`studio-edit-status-${ITEM_ID}`), { target: { value: 'educator-approved' } });
            fireEvent.click(screen.getByTestId(`studio-edit-save-${ITEM_ID}`));
            expect(panel()).toHaveAttribute('data-encoding', 'custom');
            expect(screen.queryByTestId('pack-share-qr')).not.toBeInTheDocument();
            const edited = decodePackShareHash(linkInput().value);
            expect(edited.valid).toBe(true);
            if (edited.valid) {
                expect(edited.pack.items.find((item) => item.id === ITEM_ID)?.reviewerStatus).toBe('educator-approved');
                expect(edited.pack.items.filter((item) => item.id !== ITEM_ID).every((item) => item.reviewerStatus === 'system-reviewed')).toBe(true);
            }
        });

        test('below three items the panel explains instead of offering a link', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            fireEvent.click(screen.getByText('Clear all'));
            expect(screen.getByTestId('pack-share-unavailable')).toHaveTextContent('Select at least 3 items to share this pack.');
            expect(screen.queryByTestId('copy-share-link')).not.toBeInTheDocument();
            expect(screen.queryByTestId('pack-share-qr')).not.toBeInTheDocument();

            fireEvent.click(within(screen.getByTestId('studio-items')).getAllByRole('checkbox')[0]);
            fireEvent.click(within(screen.getByTestId('studio-items')).getAllByRole('checkbox')[1]);
            expect(screen.getByTestId('pack-share-unavailable')).toHaveTextContent('Select at least 3 items to share this pack.');
            fireEvent.click(screen.getByText('Select all'));
            expect(linkInput()).toHaveValue(`${ORIGIN}/demo#wqpack=b:${GOLDEN_UNIT_PACK_ID}`);
        });

        test('the printed worksheet carries a scannable QR stamp only while the share link is camera-sized', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            fireEvent.click(screen.getByTestId('studio-print-worksheet'));
            const stamp = screen.getByTestId('worksheet-qr-stamp');
            expect(screen.getByTestId('worksheet-sheet')).toContainElement(stamp);
            const qr = screen.getByTestId('worksheet-qr');
            expect(qr).toHaveAttribute('role', 'img');
            expect(qr).toHaveAccessibleName('QR code: scan to play this chapter');
            expect(stamp).toHaveTextContent('Scan to play this chapter');
            expect(stamp).toHaveTextContent('Opens the same web address this sheet was printed from.');
            // The paper sheet holds no interactive control: the stamp is an image, not a button or link.
            expect(within(screen.getByTestId('worksheet-scroll-region')).queryByRole('button')).toBeNull();
            expect(within(screen.getByTestId('worksheet-scroll-region')).queryByRole('link')).toBeNull();
            fireEvent.click(screen.getByTestId('worksheet-close'));

            // A dense subset (thirteen items) is still scannable on screen, so the panel keeps its (larger) QR
            // code, but its symbol is too fine to print at the 24 mm stamp size: the sheet omits the stamp.
            const checkboxes = within(screen.getByTestId('studio-items')).getAllByRole('checkbox');
            checkboxes.slice(0, 10).forEach((checkbox) => fireEvent.click(checkbox));
            expect(screen.getByTestId('pack-share-qr')).toBeInTheDocument();
            expect(screen.getByTestId('pack-share-qr')).toHaveAttribute('data-version', expect.stringMatching(/^1[1-9]$/));
            fireEvent.click(screen.getByTestId('studio-print-worksheet'));
            expect(screen.getByTestId('worksheet-sheet')).toBeInTheDocument();
            expect(screen.queryByTestId('worksheet-qr-stamp')).not.toBeInTheDocument();
            fireEvent.click(screen.getByTestId('worksheet-close'));
            fireEvent.click(screen.getByText('Select all'));

            fireEvent.change(screen.getByTestId('studio-title'), { target: { value: 'A dense custom pack title' } });
            fireEvent.click(screen.getByTestId('studio-print-worksheet'));
            expect(screen.queryByTestId('worksheet-qr-stamp')).not.toBeInTheDocument();
            expect(screen.getByTestId('worksheet-title')).toHaveTextContent('A dense custom pack title');
        });

        test('renders the share card in Chinese', async () => {
            render(<EducatorPackStudio t={translations.zh as unknown as (typeof translations)['en']} language="zh" />);
            await screen.findByTestId('studio-items');
            expect(screen.getByRole('heading', { level: 3, name: '零服务器分享链接与二维码' })).toBeInTheDocument();
            expect(linkInput()).toHaveValue(`${ORIGIN}/demo#wqpack=b:${GOLDEN_UNIT_PACK_ID}`);
            expect(screen.getByTestId('copy-share-link')).toHaveTextContent('复制分享链接');
            expect(screen.getByTestId('pack-share-qr')).toHaveAccessibleName('打开分享课时包「失落的发条图书馆：过去时与故事线索」的二维码');
            expect(screen.getByTestId('pack-share-kind')).toHaveTextContent('23 题');
            expect(screen.getByTestId('pack-share-privacy')).toHaveTextContent('绝不会发送给任何服务器');
        });
    });

    describe('Educator Sign-Off queue (V4 / R03)', () => {
        const ITEM_IDS = GOLDEN_UNIT_PACK.items.map((item) => item.id);
        const queueButton = () => screen.getByTestId('open-signoff-queue');
        const statusPill = () => screen.getByTestId('studio-signoff-status');
        const pillFor = (itemId: string) => screen.getByTestId(`studio-signoff-pill-${itemId}`);
        const approve = () => fireEvent.click(screen.getByTestId('signoff-approve-item'));
        const approveAll = () => GOLDEN_UNIT_PACK.items.forEach(() => approve());
        const buildPack = async () => {
            fireEvent.click(screen.getByTestId('studio-download'));
            await screen.findByTestId('studio-build-ready');
            return parseUnitPackJson(buildJsonFromTextarea());
        };

        test('offers a calm 44px sign-off button with a live progress badge, an honest status pill, and a Needs Review pill on every row', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            // Nothing is approved yet, and the studio says so in as many words: no auto-stamping anywhere.
            expect(screen.getByTestId('studio-signoff')).toHaveAttribute('data-export-private', 'true');
            expect(queueButton()).toHaveClass('min-h-[44px]');
            expect(queueButton()).toHaveAttribute('aria-haspopup', 'dialog');
            expect(queueButton()).toHaveTextContent('Sign-Off: 0 / 23 approved');
            expect(statusPill()).toHaveAttribute('data-state', 'pending');
            expect(statusPill()).toHaveTextContent('23 of 23 items still need your review · exports stay below educator-approved');
            ITEM_IDS.forEach((itemId) => {
                expect(pillFor(itemId)).toHaveAttribute('data-state', 'pending');
                expect(pillFor(itemId)).toHaveTextContent('Needs Review');
            });
            expect(screen.getAllByTestId(/^studio-signoff-pill-/)).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
            expect(screen.queryByRole('button', { name: /approve all/i })).not.toBeInTheDocument();

            // The new pills never collide with the selectors the existing flows and specs rely on.
            expect(screen.getAllByTestId(/^studio-item-/)).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
            expect(screen.getAllByTestId(/^studio-gremlin-/)).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);

            // Without a selection there is nothing to sign off: the button is disabled and the pill says why.
            fireEvent.click(screen.getByText('Clear all'));
            expect(queueButton()).toBeDisabled();
            expect(statusPill()).toHaveAttribute('data-state', 'empty');
            expect(statusPill()).toHaveTextContent('Select at least one item to start the sign-off queue');
            fireEvent.click(screen.getByText('Select all'));
            expect(queueButton()).toBeEnabled();
            expect(statusPill()).toHaveAttribute('data-state', 'pending');
        });

        test('opens the queue as a modal dialog over the studio and approves items one at a time, updating the live badge behind it', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            fireEvent.click(queueButton());
            const dialog = screen.getByRole('dialog', { name: 'Educator Sign-Off Queue' });
            expect(dialog).toHaveAttribute('aria-modal', 'true');
            expect(screen.getByTestId('signoff-close')).toHaveFocus();
            expect(screen.getByTestId('signoff-position')).toHaveTextContent('Item 1 of 23');
            expect(screen.getByTestId('signoff-item')).toHaveAttribute('data-item-id', ITEM_IDS[0]);
            expect(screen.getByTestId('signoff-stem')).toHaveTextContent(GOLDEN_UNIT_PACK.items[0].question);
            // The queue steps through exactly the enabled items, so a toggled-off item is never asked about.
            expect(within(dialog).getAllByRole('listitem').length).toBeGreaterThan(0);

            approve();
            expect(screen.getByTestId('signoff-position')).toHaveTextContent('Item 2 of 23');
            expect(screen.getByTestId('signoff-item')).toHaveAttribute('data-item-id', ITEM_IDS[1]);
            expect(queueButton()).toHaveTextContent('Sign-Off: 1 / 23 approved');
            expect(pillFor(ITEM_IDS[0])).toHaveAttribute('data-state', 'approved');
            expect(pillFor(ITEM_IDS[0])).toHaveTextContent('Approved');
            // WCAG AA (Classroom Ecosystem V4 / R10, found by the browser spec's whole-panel axe scan): the approved
            // pill sits on emerald-500/10 over the row tint, where `text-emerald-700` fell to 4.37:1. The 800 shade
            // clears 6:1 on every row tint of the studio.
            expect(pillFor(ITEM_IDS[0])).toHaveClass('text-emerald-800');
            expect(pillFor(ITEM_IDS[0])).not.toHaveClass('text-emerald-700');
            expect(pillFor(ITEM_IDS[1])).toHaveAttribute('data-state', 'pending');
            expect(statusPill()).toHaveAttribute('data-state', 'partial');
            expect(statusPill()).toHaveTextContent('22 of 23 items still need your review · exports stay below educator-approved');
            // Any approval is an edit to what an export carries, so a stale build is dropped.
            expect(screen.queryByTestId('studio-build-ready')).not.toBeInTheDocument();

            // Escape closes and hands focus back to the button that opened the queue; reopening resumes at the first item still waiting.
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(screen.queryByTestId('signoff-modal')).not.toBeInTheDocument();
            expect(queueButton()).toHaveFocus();
            fireEvent.click(queueButton());
            expect(screen.getByTestId('signoff-position')).toHaveTextContent('Item 2 of 23');
            fireEvent.click(screen.getByTestId('signoff-close'));
            expect(screen.queryByTestId('signoff-modal')).not.toBeInTheDocument();
            expect(queueButton()).toHaveFocus();
        });

        test('a partial approval keeps the export honest: an educator-edited pack with only the approved items stamped, in the download and the share link alike', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            fireEvent.click(queueButton());
            approve();
            approve();
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(queueButton()).toHaveTextContent('Sign-Off: 2 / 23 approved');

            // Download: the two approved items carry the stamp, the other 21 keep their reviewed status, and the pack is NOT educator-approved.
            const parsed = await buildPack();
            expect(parsed.valid).toBe(true);
            expect(parsed.pack?.reviewerStatus).toBe('educator-edited');
            expect(parsed.pack?.items).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
            const statusById = new Map(parsed.pack?.items.map((item) => [item.id, item.reviewerStatus]));
            ITEM_IDS.forEach((itemId, index) => expect(statusById.get(itemId)).toBe(index < 2 ? 'educator-approved' : 'system-reviewed'));
            expect(buildJsonFromTextarea()).not.toMatch(/teacherName|emailAddress|schoolName|apiKey/);

            // Share link: the pack is no longer the built-in chapter, so the panel drops the reference for an honest custom bundle.
            expect(screen.getByTestId('pack-share-panel')).toHaveAttribute('data-encoding', 'custom');
            const decoded = decodePackShareHash((screen.getByTestId('share-link-input') as HTMLInputElement).value);
            expect(decoded.valid).toBe(true);
            if (decoded.valid) {
                expect(decoded.source).toBe('custom');
                expect(decoded.pack.reviewerStatus).toBe('educator-edited');
                expect(decoded.pack.items.filter((item) => item.reviewerStatus === 'educator-approved').map((item) => item.id)).toEqual(ITEM_IDS.slice(0, 2));
                expect(decoded.pack.items.slice(2).every((item) => item.reviewerStatus === 'system-reviewed')).toBe(true);
            }
        });

        test('approving every enabled item stamps the export educator-approved — the download, the playtest pack, and the share link alike', async () => {
            const onLaunchSession = jest.fn();
            render(<EducatorPackStudio t={translations.en} onLaunchSession={onLaunchSession} />);
            await screen.findByTestId('studio-items');

            fireEvent.click(queueButton());
            approveAll();
            // The last approval stays on its item and the queue announces the finished state.
            expect(screen.getByTestId('signoff-position')).toHaveTextContent('Item 23 of 23');
            expect(screen.getByTestId('signoff-all-approved')).toHaveTextContent('Every selected item is approved');
            expect(screen.queryByTestId('signoff-approve-item')).not.toBeInTheDocument();
            expect(screen.getByTestId('signoff-revoke-item')).toBeInTheDocument();
            expect(queueButton()).toHaveTextContent('All 23 educator-approved ✓');
            expect(statusPill()).toHaveAttribute('data-state', 'complete');
            expect(statusPill()).toHaveTextContent('All 23 educator-approved ✓ · exports are stamped educator-approved');
            ITEM_IDS.forEach((itemId) => expect(pillFor(itemId)).toHaveTextContent('Approved'));
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(screen.queryByTestId('signoff-modal')).not.toBeInTheDocument();

            // Download: every item and the pack itself are educator-approved, and the pack still validates.
            const parsed = await buildPack();
            expect(parsed.valid).toBe(true);
            expect(parsed.quarantined).toEqual([]);
            expect(parsed.pack?.reviewerStatus).toBe('educator-approved');
            expect(parsed.pack?.items.every((item) => item.reviewerStatus === 'educator-approved')).toBe(true);
            expect(buildJsonFromTextarea()).not.toMatch(/teacherName|emailAddress|schoolName|apiKey/);

            // Playtest launches the very pack that was signed off.
            fireEvent.click(screen.getByRole('button', { name: /Play the Golden Storybook Pack/i }));
            expect(onLaunchSession).toHaveBeenCalledWith(expect.objectContaining({
                reviewerStatus: 'educator-approved',
                items: expect.arrayContaining(ITEM_IDS.map((id) => expect.objectContaining({ id, reviewerStatus: 'educator-approved' })))
            }));

            // Share link: a signed-off chapter is not the built-in one any more, so it travels as its own bundle that carries the upgrade.
            expect(screen.getByTestId('pack-share-panel')).toHaveAttribute('data-encoding', 'custom');
            const decoded = decodePackShareHash((screen.getByTestId('share-link-input') as HTMLInputElement).value);
            expect(decoded.valid).toBe(true);
            if (decoded.valid) {
                expect(decoded.pack.packId).toBe('lost-clockwork-library-past-tense-story-clues');
                expect(decoded.pack.reviewerStatus).toBe('educator-approved');
                expect(decoded.pack.items).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
                expect(decoded.pack.items.every((item) => item.reviewerStatus === 'educator-approved')).toBe(true);
            }

            // Revoking one item drops the pack back below educator-approved at once.
            fireEvent.click(queueButton());
            fireEvent.click(screen.getByTestId('signoff-revoke-item'));
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(queueButton()).toHaveTextContent('Sign-Off: 22 / 23 approved');
            expect(statusPill()).toHaveAttribute('data-state', 'partial');
            const revoked = await buildPack();
            expect(revoked.pack?.reviewerStatus).toBe('educator-edited');
            expect(revoked.pack?.items.filter((item) => item.reviewerStatus === 'educator-approved')).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT - 1);
        });

        test('editing an already-approved item clears its approval until it is approved again', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            const ITEM_ID = ITEM_IDS[0];

            fireEvent.click(queueButton());
            approve();
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(pillFor(ITEM_ID)).toHaveTextContent('Approved');
            expect(queueButton()).toHaveTextContent('Sign-Off: 1 / 23 approved');

            // A saved edit (here: a reworded hint) withdraws the approval: the new text has not been read yet.
            fireEvent.click(screen.getByTestId(`studio-edit-${ITEM_ID}`));
            fireEvent.change(screen.getByTestId(`studio-edit-hint-${ITEM_ID}`), { target: { value: 'Find the word that tells you when it happened.' } });
            fireEvent.click(screen.getByTestId(`studio-edit-save-${ITEM_ID}`));
            expect(screen.getByTestId(`studio-edited-${ITEM_ID}`)).toHaveTextContent('Edited');
            expect(pillFor(ITEM_ID)).toHaveAttribute('data-state', 'pending');
            expect(pillFor(ITEM_ID)).toHaveTextContent('Needs Review');
            expect(queueButton()).toHaveTextContent('Sign-Off: 0 / 23 approved');
            expect(statusPill()).toHaveAttribute('data-state', 'pending');

            // The export agrees: that item is back to its authored status, and the pack is not educator-approved.
            const parsed = await buildPack();
            expect(parsed.pack?.reviewerStatus).toBe('educator-edited');
            expect(parsed.pack?.items.find((item) => item.id === ITEM_ID)?.reviewerStatus).toBe('system-reviewed');
            expect(parsed.pack?.items.some((item) => item.reviewerStatus === 'educator-approved')).toBe(false);

            // Re-approving the edited text restores the stamp on it alone.
            fireEvent.click(queueButton());
            expect(screen.getByTestId('signoff-item')).toHaveAttribute('data-item-id', ITEM_ID);
            expect(screen.getByTestId('signoff-hint')).toHaveTextContent('Find the word that tells you when it happened.');
            approve();
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(pillFor(ITEM_ID)).toHaveTextContent('Approved');
            expect(queueButton()).toHaveTextContent('Sign-Off: 1 / 23 approved');
        });

        test('the queue\'s Edit This Item hands off to the inline editor on that exact item, with focus on its Edit button, and a saved edit withdraws that approval', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            const ITEM_ID = ITEM_IDS[1];

            fireEvent.click(queueButton());
            approve();
            // Item 2 is current now; approve it too, then hand it to the editor straight from the queue.
            approve();
            fireEvent.click(screen.getByTestId('signoff-previous'));
            expect(screen.getByTestId('signoff-item')).toHaveAttribute('data-item-id', ITEM_ID);
            expect(screen.getByTestId('signoff-approval-state')).toHaveAttribute('data-state', 'approved');
            fireEvent.click(screen.getByTestId('signoff-edit-item'));

            // The queue is gone, the editor is open on exactly that item, and focus landed on its Edit button.
            expect(screen.queryByTestId('signoff-modal')).not.toBeInTheDocument();
            expect(screen.getByTestId(`studio-editor-${ITEM_ID}`)).toBeInTheDocument();
            expect(screen.getByTestId(`studio-edit-stem-${ITEM_ID}`)).toHaveValue(GOLDEN_UNIT_PACK.items[1].question);
            expect(screen.getByTestId(`studio-edit-${ITEM_ID}`)).toHaveFocus();
            expect(screen.getByTestId(`studio-edit-${ITEM_ID}`)).toHaveAttribute('aria-expanded', 'true');
            expect(screen.queryByTestId(`studio-editor-${ITEM_IDS[0]}`)).not.toBeInTheDocument();
            // Nothing changed yet: the approval stands until the edit is actually saved.
            expect(pillFor(ITEM_ID)).toHaveTextContent('Approved');
            expect(queueButton()).toHaveTextContent('Sign-Off: 2 / 23 approved');

            fireEvent.change(screen.getByTestId(`studio-edit-explanation-${ITEM_ID}`), { target: { value: 'A clearer explanation written during sign-off.' } });
            fireEvent.click(screen.getByTestId(`studio-edit-save-${ITEM_ID}`));
            expect(pillFor(ITEM_ID)).toHaveTextContent('Needs Review');
            expect(queueButton()).toHaveTextContent('Sign-Off: 1 / 23 approved');
        });

        test('a hint the editor lets through with a warning blocks approval in the queue, and the studio never counts that item', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            const ITEM_ID = ITEM_IDS[0];
            const answer = GOLDEN_UNIT_PACK.items[0].correctAnswer;

            fireEvent.click(screen.getByTestId(`studio-edit-${ITEM_ID}`));
            fireEvent.change(screen.getByTestId(`studio-edit-hint-${ITEM_ID}`), { target: { value: `The answer is ${answer}.` } });
            fireEvent.click(screen.getByTestId(`studio-edit-save-${ITEM_ID}`));
            expect(screen.getByTestId(`studio-edited-${ITEM_ID}`)).toHaveTextContent('Edited');

            fireEvent.click(queueButton());
            expect(screen.getByTestId('signoff-item')).toHaveAttribute('data-item-id', ITEM_ID);
            expect(screen.getByTestId('signoff-check-no-hint-leak')).toHaveAttribute('data-state', 'blocking');
            expect(screen.getByTestId('signoff-check-no-hint-leak')).toHaveTextContent('Blocks approval');
            expect(screen.getByTestId('signoff-approve-item')).toBeDisabled();
            expect(screen.getByTestId('signoff-blocked')).toHaveAttribute('role', 'alert');
            fireEvent.click(screen.getByTestId('signoff-approve-item'));
            expect(queueButton()).toHaveTextContent('Sign-Off: 0 / 23 approved');
            fireEvent.keyDown(window, { key: 'Escape' });

            const parsed = await buildPack();
            expect(parsed.pack?.reviewerStatus).toBe('educator-edited');
            expect(parsed.pack?.items.find((item) => item.id === ITEM_ID)?.reviewerStatus).toBe('system-reviewed');
        });

        test('switching chapters or sources clears the approvals with the rest of the chapter state', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            fireEvent.click(queueButton());
            approve();
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(queueButton()).toHaveTextContent('Sign-Off: 1 / 23 approved');

            fireEvent.click(screen.getByTestId('studio-starter-starter-moonlit-observatory'));
            expect(queueButton()).toHaveTextContent('Sign-Off: 0 / 18 approved');
            expect(statusPill()).toHaveAttribute('data-state', 'pending');
            fireEvent.click(screen.getByTestId('studio-starter-golden-lost-clockwork-library'));
            expect(queueButton()).toHaveTextContent('Sign-Off: 0 / 23 approved');
            expect(pillFor(ITEM_IDS[0])).toHaveTextContent('Needs Review');

            // The queue is modal, but a chapter switch from the coverage inspector still closes it cleanly.
            fireEvent.click(queueButton());
            approve();
            fireEvent.keyDown(window, { key: 'Escape' });
            fireEvent.click(screen.getByTestId('studio-edit-past-visited-spot-fix'));
            fireEvent.click(screen.getByTestId('coverage-scope-library'));
            fireEvent.click(screen.getByTestId(`coverage-inspect-${WHISPERING_HARBOR_PACK_ID}`));
            fireEvent.click(screen.getByTestId(`studio-edit-harbor-past-found-spot-fix`));
            fireEvent.click(queueButton());
            approve();
            fireEvent.keyDown(window, { key: 'Escape' });
            fireEvent.click(screen.getByRole('button', { name: 'My approved questions' }));
            expect(queueButton()).toBeDisabled();
            expect(statusPill()).toHaveAttribute('data-state', 'empty');
        });

        test('renders the sign-off in Chinese inside a zh studio', async () => {
            render(<EducatorPackStudio t={translations.zh as unknown as (typeof translations)['en']} language="zh" />);
            await screen.findByTestId('studio-items');
            expect(queueButton()).toHaveTextContent('签字确认：0 / 23 已通过');
            expect(statusPill()).toHaveTextContent('23 题中还有 23 题待你审核 · 导出文件不会标记为 educator-approved');
            expect(pillFor(ITEM_IDS[0])).toHaveTextContent('待审核');
            expect(screen.getByRole('heading', { level: 3, name: '教师签字确认' })).toBeInTheDocument();

            fireEvent.click(queueButton());
            expect(screen.getByRole('dialog', { name: '教师签字确认队列' })).toBeInTheDocument();
            expect(screen.getByTestId('signoff-position')).toHaveTextContent('第 1 / 23 题');
            fireEvent.click(screen.getByTestId('signoff-approve-item'));
            expect(screen.getByTestId('signoff-position')).toHaveTextContent('第 2 / 23 题');
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(queueButton()).toHaveTextContent('签字确认：1 / 23 已通过');
            expect(pillFor(ITEM_IDS[0])).toHaveTextContent('已通过');
        });
    });

    /**
     * Passage-to-Pack draft source (V4 / R06): the zero-AI drafter is the studio's third source. Its items must flow through the
     * exact list, editor, sign-off queue, share panel, worksheet, playtest, and export every other source uses, with nothing
     * auto-approved, and a new draft or a source switch must be a clean slate for the per-item state.
     */
    describe('Passage-to-Pack draft source (V4 / R06)', () => {
        const SAMPLE = SAMPLE_DRAFT_PASSAGES[0];
        const DRAFT = draftItemsFromPassage({ passage: SAMPLE.text });
        const IDS = DRAFT.items.map((item) => item.id);
        const FIRST = IDS[0];
        const itemList = () => screen.getByTestId('studio-items');
        const queueButton = () => screen.getByTestId('open-signoff-queue');
        const statusPill = () => screen.getByTestId('studio-signoff-status');
        const buildPack = async () => {
            fireEvent.click(screen.getByTestId('studio-download'));
            await screen.findByTestId('studio-build-ready');
            return parseUnitPackJson(buildJsonFromTextarea());
        };
        const generateFrom = async (index: number) => {
            fireEvent.click(screen.getByTestId(`passage-sample-${index}`));
            fireEvent.click(screen.getByTestId('generate-passage-draft'));
            await waitFor(() => expect(within(itemList()).getAllByRole('checkbox')).toHaveLength(8));
        };
        /** jsdom ships no `fetch`; a spy that rejects records any network attempt and makes it fail loudly. */
        const installFetchSpy = () => {
            const fetchSpy = jest.fn(() => Promise.reject(new Error('the drafter must never touch the network')));
            (global as { fetch?: unknown }).fetch = fetchSpy;
            return fetchSpy;
        };

        beforeEach(() => {
            (global as { fetch?: unknown }).fetch = undefined;
        });

        test('offers a 44px “Draft from Passage” source beside the other two, and an honest empty list until a draft is generated', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            // Three sources, one kind of 44px toggle, the original two ids intact, and the new ids clear of the per-item selectors.
            ['golden', 'reviews', 'passage'].forEach((value) => expect(screen.getByTestId(`studio-source-${value}`)).toHaveClass('min-h-[44px]'));
            expect(screen.getByTestId('studio-source-golden')).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId('studio-source-passage')).toHaveTextContent('Draft from Passage');
            expect(screen.getByTestId('studio-source-passage')).toHaveAttribute('aria-pressed', 'false');
            expect(screen.queryByTestId('passage-draft-panel')).not.toBeInTheDocument();
            expect(screen.getAllByTestId(/^studio-item-/)).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);
            expect(screen.getAllByTestId(/^studio-signoff-pill-/)).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);

            fireEvent.click(screen.getByTestId('studio-source-passage'));
            expect(screen.getByTestId('studio-source-passage')).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId('studio-source-golden')).toHaveAttribute('aria-pressed', 'false');
            expect(screen.getByTestId('studio-source-reviews')).toHaveAttribute('aria-pressed', 'false');
            // Chapter pills belong to the library source only.
            expect(screen.queryByTestId('studio-starter-chapters')).not.toBeInTheDocument();

            // The panel sits above the (empty) item list, and nothing downstream pretends there is a pack yet.
            const panel = screen.getByTestId('passage-draft-panel');
            expect(panel.compareDocumentPosition(itemList()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
            expect(screen.getByTestId('studio-passage-empty')).toHaveTextContent(/Paste an English passage above/);
            expect(within(itemList()).queryAllByRole('checkbox')).toHaveLength(0);
            expect(screen.getByText('Items · 0 of 0 items selected')).toBeInTheDocument();
            expect(screen.getByTestId('studio-download')).toBeDisabled();
            expect(screen.getByTestId('studio-print-worksheet')).toBeDisabled();
            expect(queueButton()).toBeDisabled();
            expect(statusPill()).toHaveAttribute('data-state', 'empty');
            expect(screen.getByTestId('pack-share-panel')).toHaveAttribute('data-encoding', 'none');
            expect(screen.queryByRole('button', { name: 'Play this pack' })).not.toBeInTheDocument();
        });

        test('generates local drafts from sample 1 with zero AI calls, and the drafted items land in the ordinary list for toggling and editing', async () => {
            const fetchSpy = installFetchSpy();
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            fireEvent.click(screen.getByTestId('studio-source-passage'));
            expect(screen.getByTestId('passage-draft-panel')).toHaveAttribute('data-export-private', 'true');

            await generateFrom(0);
            expect(fetchSpy).not.toHaveBeenCalled();
            expect(screen.getByTestId('passage-draft-status')).toHaveTextContent('Generated 8 practice drafts across 4 mechanics — review, edit, or sign off below.');
            expect(screen.queryByTestId('studio-passage-empty')).not.toBeInTheDocument();
            // The sample's bilingual title names the pack.
            expect(screen.getByTestId('studio-title')).toHaveValue('The Kite Festival');
            expect(screen.getByTestId('studio-title-zh')).toHaveValue('风筝节');

            // Eight honest drafts in the exact list: practice, educator-edited, nothing auto-approved, every mechanic present.
            expect(screen.getByText('Items · 8 of 8 items selected')).toBeInTheDocument();
            const row = screen.getByTestId(`studio-item-${FIRST}`);
            expect(row).toHaveAttribute('data-enabled', 'true');
            expect(row).toHaveAttribute('data-edited', 'false');
            expect(row).toHaveTextContent('practice · educator-edited');
            expect(screen.getByTestId(`studio-signoff-pill-${FIRST}`)).toHaveAttribute('data-state', 'pending');
            expect(within(itemList()).getAllByText('Spot & Fix')).toHaveLength(3);
            expect(within(itemList()).getAllByText('Evidence Highlight')).toHaveLength(2);
            expect(within(itemList()).getAllByText('Sentence Builder')).toHaveLength(2);
            expect(within(itemList()).getAllByText('Listen First')).toHaveLength(1);
            expect(screen.getAllByTestId(/^studio-gremlin-/)).toHaveLength(8);
            expect(screen.getAllByTestId(/^studio-signoff-pill-/)).toHaveLength(8);
            expect(queueButton()).toHaveTextContent('Sign-Off: 0 / 8 approved');
            expect(screen.getByTestId('studio-download')).toBeEnabled();
            expect(screen.getByTestId('passage-draft-current-count')).toHaveTextContent('8 drafts in the list below');

            // Toggling works exactly as for any source.
            fireEvent.click(within(row).getByRole('checkbox'));
            expect(row).toHaveAttribute('data-enabled', 'false');
            expect(screen.getByText('Items · 7 of 8 items selected')).toBeInTheDocument();
            fireEvent.click(within(row).getByRole('checkbox'));
            expect(screen.getByText('Items · 8 of 8 items selected')).toBeInTheDocument();

            // The drafted item opens in the same StudioItemEditor, with its live leak guard and status promotion.
            fireEvent.click(screen.getByTestId(`studio-edit-${FIRST}`));
            expect(screen.getByTestId(`studio-editor-${FIRST}`)).toBeInTheDocument();
            expect(screen.getByTestId(`studio-edit-stem-${FIRST}`)).toHaveValue(DRAFT.items[0].question);
            expect(screen.getByTestId(`studio-edit-status-${FIRST}`)).toHaveValue('educator-edited');
            expect(screen.getByTestId(`studio-edit-validation-${FIRST}`)).toHaveAttribute('role', 'status');
            expect(screen.getByTestId(`studio-edit-save-${FIRST}`)).toBeEnabled();
            fireEvent.change(screen.getByTestId(`studio-edit-stem-${FIRST}`), { target: { value: 'Last Saturday, Maya and her brother Tom went (go) to the kite festival by the river. Choose the correct past-tense verb.' } });
            expect(screen.getByTestId(`studio-edit-validation-${FIRST}`)).toHaveAttribute('role', 'alert');
            expect(screen.getByTestId(`studio-edit-validation-${FIRST}`)).toHaveTextContent('prints the answer ("went")');
            expect(screen.getByTestId(`studio-edit-save-${FIRST}`)).toBeDisabled();
            fireEvent.change(screen.getByTestId(`studio-edit-stem-${FIRST}`), { target: { value: 'Last Saturday, Maya and her brother Tom ___ (go) to the kite festival by the river. Pick the correct past-tense verb.' } });
            fireEvent.change(screen.getByTestId(`studio-edit-status-${FIRST}`), { target: { value: 'educator-approved' } });
            fireEvent.click(screen.getByTestId(`studio-edit-save-${FIRST}`));
            expect(screen.queryByTestId(`studio-editor-${FIRST}`)).not.toBeInTheDocument();
            expect(screen.getByTestId(`studio-edit-${FIRST}`)).toHaveFocus();
            expect(screen.getByTestId(`studio-edited-${FIRST}`)).toHaveTextContent('Edited');
            expect(screen.getAllByTestId(/^studio-edited-/)).toHaveLength(1);
            expect(screen.getByTestId(`studio-item-${FIRST}`)).toHaveTextContent('practice · educator-approved');
            expect(screen.getByTestId(`studio-item-${FIRST}`)).toHaveTextContent('Pick the correct past-tense verb.');
            expect(fetchSpy).not.toHaveBeenCalled();
        });

        test('a drafted pack goes through the same sign-off queue to an educator-approved .wqpack.json, share link, worksheet, and local playtest', async () => {
            const onLaunchSession = jest.fn();
            render(<EducatorPackStudio t={translations.en} onLaunchSession={onLaunchSession} />);
            await screen.findByTestId('studio-items');
            fireEvent.click(screen.getByTestId('studio-source-passage'));
            await generateFrom(0);

            // Nothing is auto-approved: the queue walks all eight drafts in list order, one explicit approval each.
            fireEvent.click(queueButton());
            const dialog = screen.getByRole('dialog', { name: 'Educator Sign-Off Queue' });
            expect(screen.getByTestId('signoff-position')).toHaveTextContent('Item 1 of 8');
            expect(screen.getByTestId('signoff-item')).toHaveAttribute('data-item-id', FIRST);
            expect(screen.getByTestId('signoff-stem')).toHaveTextContent(DRAFT.items[0].question);
            IDS.forEach(() => fireEvent.click(within(dialog).getByTestId('signoff-approve-item')));
            expect(screen.getByTestId('signoff-all-approved')).toHaveTextContent('Every selected item is approved');
            expect(screen.queryByTestId('signoff-approve-item')).not.toBeInTheDocument();
            expect(queueButton()).toHaveTextContent('All 8 educator-approved ✓');
            expect(statusPill()).toHaveAttribute('data-state', 'complete');
            IDS.forEach((id) => expect(screen.getByTestId(`studio-signoff-pill-${id}`)).toHaveTextContent('Approved'));
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(screen.queryByTestId('signoff-modal')).not.toBeInTheDocument();
            expect(queueButton()).toHaveFocus();

            // Export: a valid educator-approved pack of eight practice items under the sample's title, with no contact details or keys.
            const parsed = await buildPack();
            expect(parsed.valid).toBe(true);
            expect(parsed.quarantined).toEqual([]);
            expect(parsed.pack).toEqual(expect.objectContaining({ packId: 'the-kite-festival', title: 'The Kite Festival', titleZh: '风筝节', reviewerStatus: 'educator-approved' }));
            expect(parsed.pack?.items.map((item) => item.id)).toEqual(IDS);
            expect(parsed.pack?.items.every((item) => item.reviewerStatus === 'educator-approved' && item.assessmentRole === 'practice')).toBe(true);
            expect(parsed.pack?.items.every((item) => item.interactionPayload?.kind)).toBe(true);
            expect(buildJsonFromTextarea()).not.toMatch(/apiKey|studentName|emailAddress|schoolName|teacherName/);
            expect(screen.getByTestId('studio-build-ready')).toHaveTextContent('Pack ready: 8 items');

            // Share link: a draft is never a built-in chapter, so it travels as its own bundle and carries the approval.
            expect(screen.getByTestId('pack-share-panel')).toHaveAttribute('data-encoding', 'custom');
            const decoded = decodePackShareHash((screen.getByTestId('share-link-input') as HTMLInputElement).value);
            expect(decoded.valid).toBe(true);
            if (decoded.valid) {
                expect(decoded.source).toBe('custom');
                expect(decoded.pack.packId).toBe('the-kite-festival');
                expect(decoded.pack.reviewerStatus).toBe('educator-approved');
                expect(decoded.pack.items).toHaveLength(8);
                expect(decoded.pack.items.every((item) => item.reviewerStatus === 'educator-approved')).toBe(true);
            }

            // Worksheet: the drafted Spot & Fix prints its bug in place, like every other Spot & Fix on paper.
            fireEvent.click(screen.getByTestId('studio-print-worksheet'));
            expect(screen.getByRole('dialog', { name: 'Printable Classroom Worksheet' })).toBeInTheDocument();
            const sheetItem = screen.getByTestId(`worksheet-item-${FIRST}`);
            // Like every Spot & Fix on paper: the stem keeps its blank and the sentence keeps its bug; the answer is only an option to circle.
            expect(sheetItem).toHaveTextContent('___ (go)');
            expect(sheetItem).toHaveTextContent('Last Saturday Maya and her brother Tom goed to the kite festival by the river.');
            expect(sheetItem).toHaveTextContent('One word in the box is wrong. Circle it, then choose the best fix.');
            fireEvent.click(screen.getByTestId('worksheet-close'));
            expect(screen.queryByTestId('worksheet-modal')).not.toBeInTheDocument();

            // Playtest launches the very pack that was signed off, under its own label.
            fireEvent.click(screen.getByRole('button', { name: 'Play this pack' }));
            expect(onLaunchSession).toHaveBeenCalledTimes(1);
            expect(onLaunchSession).toHaveBeenCalledWith(expect.objectContaining({
                packId: 'the-kite-festival',
                reviewerStatus: 'educator-approved',
                items: expect.arrayContaining(IDS.map((id) => expect.objectContaining({ id, reviewerStatus: 'educator-approved' })))
            }));
        });

        test('generating a new draft or switching sources is a clean slate for toggles, edits, approvals, and the build, while the draft itself stays with its source', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            fireEvent.click(screen.getByTestId('studio-source-passage'));
            await generateFrom(0);

            // Leave state behind on the first draft: a toggle (so 7 remain enabled), a saved edit, two approvals, and a build.
            fireEvent.click(within(screen.getByTestId(`studio-item-${IDS[1]}`)).getByRole('checkbox'));
            fireEvent.click(screen.getByTestId(`studio-edit-${FIRST}`));
            fireEvent.change(screen.getByTestId(`studio-edit-hint-${FIRST}`), { target: { value: 'Find the word that tells you when it happened.' } });
            fireEvent.click(screen.getByTestId(`studio-edit-save-${FIRST}`));
            expect(screen.getByTestId(`studio-edited-${FIRST}`)).toBeInTheDocument();
            fireEvent.click(queueButton());
            fireEvent.click(screen.getByTestId('signoff-approve-item'));
            fireEvent.click(screen.getByTestId('signoff-approve-item'));
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(queueButton()).toHaveTextContent('Sign-Off: 2 / 7 approved');
            fireEvent.click(screen.getByTestId('studio-download'));
            await screen.findByTestId('studio-build-ready');

            // A new draft from the other sample: every per-item state and the stale build go, and the fresh items are all enabled and unedited.
            await generateFrom(1);
            expect(screen.getByText('Items · 8 of 8 items selected')).toBeInTheDocument();
            expect(screen.queryByTestId(/^studio-edited-/)).not.toBeInTheDocument();
            expect(queueButton()).toHaveTextContent('Sign-Off: 0 / 8 approved');
            expect(statusPill()).toHaveAttribute('data-state', 'pending');
            expect(screen.queryByTestId('studio-build-ready')).not.toBeInTheDocument();
            expect(screen.getByTestId('studio-title')).toHaveValue('Grandpa Lin’s Garden');
            expect(screen.getByTestId('studio-title-zh')).toHaveValue('林爷爷的菜园');
            expect(screen.queryByTestId(`studio-item-${FIRST}`)).not.toBeInTheDocument();
            expect(screen.getByTestId('studio-item-passage-s4-past-found-spot-fix')).toHaveAttribute('data-enabled', 'true');

            // Switching to the library clears the approvals like every source switch; the draft is still here on return.
            fireEvent.click(queueButton());
            fireEvent.click(screen.getByTestId('signoff-approve-item'));
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(queueButton()).toHaveTextContent('Sign-Off: 1 / 8 approved');
            fireEvent.click(screen.getByTestId('studio-source-golden'));
            expect(screen.getByText(`Items · ${GOLDEN_UNIT_PACK_ITEM_COUNT} of ${GOLDEN_UNIT_PACK_ITEM_COUNT} items selected`)).toBeInTheDocument();
            expect(queueButton()).toHaveTextContent(`Sign-Off: 0 / ${GOLDEN_UNIT_PACK_ITEM_COUNT} approved`);
            expect(screen.queryByTestId('passage-draft-panel')).not.toBeInTheDocument();
            expect(screen.queryByTestId(/^studio-item-passage-/)).not.toBeInTheDocument();
            fireEvent.click(screen.getByTestId('studio-source-passage'));
            expect(screen.getByText('Items · 8 of 8 items selected')).toBeInTheDocument();
            expect(queueButton()).toHaveTextContent('Sign-Off: 0 / 8 approved');
            expect(screen.getByTestId('passage-draft-input')).toHaveValue(SAMPLE_DRAFT_PASSAGES[1].text);
            expect(screen.getByTestId('passage-draft-status')).toBeInTheDocument();
        });

        test('a failed draft empties the list with the engine’s reason and never enables an export or a sign-off', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            fireEvent.click(screen.getByTestId('studio-source-passage'));
            await generateFrom(0);
            expect(screen.getByTestId('studio-download')).toBeEnabled();

            // Blank passage: the panel explains, the list empties, and nothing downstream offers an empty pack.
            fireEvent.change(screen.getByTestId('passage-draft-input'), { target: { value: '   ' } });
            fireEvent.click(screen.getByTestId('generate-passage-draft'));
            expect(screen.getByTestId('passage-draft-error')).toHaveAttribute('role', 'alert');
            expect(screen.getByTestId('passage-draft-error')).toHaveTextContent('Paste an English passage first');
            expect(await screen.findByTestId('studio-passage-empty')).toBeInTheDocument();
            expect(within(itemList()).queryAllByRole('checkbox')).toHaveLength(0);
            expect(screen.getByTestId('studio-download')).toBeDisabled();
            expect(queueButton()).toBeDisabled();
            expect(statusPill()).toHaveAttribute('data-state', 'empty');
            // The title an earlier sample set is the teacher's to keep or change; a failed draft never rewrites it.
            expect(screen.getByTestId('studio-title')).toHaveValue('The Kite Festival');
        });

        test('renders the passage source in Chinese inside a zh studio', async () => {
            render(<EducatorPackStudio t={translations.zh as unknown as (typeof translations)['en']} language="zh" />);
            await screen.findByTestId('studio-items');
            expect(screen.getByTestId('studio-source-passage')).toHaveTextContent('段落草稿生成');
            fireEvent.click(screen.getByTestId('studio-source-passage'));
            expect(screen.getByRole('heading', { level: 3, name: '段落转课时包草稿助手' })).toBeInTheDocument();
            expect(screen.getByTestId('studio-passage-empty')).toHaveTextContent('还没有草稿');

            await generateFrom(1);
            expect(screen.getByTestId('passage-draft-status')).toHaveTextContent('已生成 8 道练习草稿，覆盖 4 种题型——请在下方审核、编辑或签字确认。');
            expect(within(itemList()).getAllByText('排雷修复')).toHaveLength(3);
            expect(within(itemList()).getAllByText('寻证高亮')).toHaveLength(2);
            expect(screen.getByTestId('studio-title-zh')).toHaveValue('林爷爷的菜园');
            expect(queueButton()).toHaveTextContent('签字确认：0 / 8 已通过');
            expect(screen.getByTestId('studio-signoff-pill-passage-s4-past-found-spot-fix')).toHaveTextContent('待审核');
            expect(screen.getByTestId('passage-draft-current-count')).toHaveTextContent('下方列表中有 8 道草稿');
        });
    });

    describe('Import CSV / Anki interop (V5 / S02)', () => {
        const IDS = SYNTHETIC_SAMPLE_ITEMS.map((item) => item.id);
        const FIRST = IDS[0];
        const itemList = () => screen.getByTestId('studio-items');
        const queueButton = () => screen.getByTestId('open-signoff-queue');
        const statusPill = () => screen.getByTestId('studio-signoff-status');
        const importInput = () => screen.getByTestId('interop-import-input') as HTMLTextAreaElement;
        const lf = (text: string): string => text.replace(/\r\n/g, '\n');
        const buildPack = async () => {
            fireEvent.click(screen.getByTestId('studio-download'));
            await screen.findByTestId('studio-build-ready');
            return parseUnitPackJson(buildJsonFromTextarea());
        };
        const openImportSource = async () => {
            fireEvent.click(screen.getByTestId('studio-source-imported'));
            expect(screen.getByTestId('interop-import-card')).toBeInTheDocument();
        };
        const importSample = async () => {
            fireEvent.click(screen.getByTestId('interop-load-sample'));
            fireEvent.click(screen.getByTestId('interop-import-submit'));
            await waitFor(() => expect(within(itemList()).getAllByRole('checkbox')).toHaveLength(4));
        };
        /** jsdom ships no `fetch`; a spy that rejects records any network attempt and makes it fail loudly. */
        const installFetchSpy = () => {
            const fetchSpy = jest.fn(() => Promise.reject(new Error('the interop must never touch the network')));
            (global as { fetch?: unknown }).fetch = fetchSpy;
            return fetchSpy;
        };
        /** A CSV with the canonical header and the given rows, each cell RFC-quoted. */
        const csvWith = (rows: readonly (readonly string[])[], header: readonly string[] = PACK_CSV_COLUMNS): string => {
            const cell = (value: string): string => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
            return `${[header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
        };
        const sampleRows = SYNTHETIC_SAMPLE_ITEMS.map((item) => [item.id, item.type, item.learningObjectiveId, item.question, ...item.options, item.correctAnswer, item.hint ?? '', item.explanation, item.difficulty, item.questionMode, item.skillTag ?? '']);

        beforeEach(() => {
            (global as { fetch?: unknown }).fetch = undefined;
        });

        test('offers a 44px “Import CSV / Anki” source beside the other three, an always-on export strip, and an honest empty list until an import', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');

            // Four sources, one kind of 44px toggle, the original three ids intact.
            ['golden', 'reviews', 'passage', 'imported'].forEach((value) => expect(screen.getByTestId(`studio-source-${value}`)).toHaveClass('min-h-[44px]'));
            expect(screen.getByTestId('studio-source-imported')).toHaveTextContent('Import CSV / Anki');
            expect(screen.getByTestId('studio-source-imported')).toHaveAttribute('aria-pressed', 'false');

            // The export strip is on every source and marked export-private; the import card belongs to the imported source only.
            const panel = screen.getByTestId('pack-interop-panel');
            expect(panel).toHaveAttribute('data-export-private', 'true');
            expect(panel.compareDocumentPosition(itemList()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
            expect(screen.queryByTestId('interop-import-card')).not.toBeInTheDocument();
            expect(screen.getByTestId('interop-export-csv')).toBeEnabled();
            expect(screen.getByTestId('interop-export-anki')).toBeEnabled();
            expect(screen.getByTestId('interop-export-csv')).toHaveClass('min-h-[44px]');
            expect(screen.getByTestId('interop-export-anki')).toHaveClass('min-h-[44px]');
            expect(screen.queryByTestId('interop-export-too-few')).not.toBeInTheDocument();
            expect(screen.getByTestId('interop-export-privacy')).toHaveTextContent(/never student records, names, or contact details/);
            expect(screen.getAllByTestId(/^studio-item-/)).toHaveLength(GOLDEN_UNIT_PACK_ITEM_COUNT);

            await openImportSource();
            expect(screen.getByTestId('studio-source-imported')).toHaveAttribute('aria-pressed', 'true');
            expect(screen.getByTestId('studio-source-golden')).toHaveAttribute('aria-pressed', 'false');
            expect(screen.queryByTestId('studio-starter-chapters')).not.toBeInTheDocument();
            expect(screen.queryByTestId('passage-draft-panel')).not.toBeInTheDocument();
            expect(screen.getByRole('heading', { level: 3, name: 'Import CSV / Anki TSV' })).toBeInTheDocument();
            expect(screen.getByTestId('studio-import-empty')).toHaveTextContent(/Paste CSV or Anki TSV text above/);
            expect(within(itemList()).queryAllByRole('checkbox')).toHaveLength(0);
            expect(screen.getByText('Items · 0 of 0 items selected')).toBeInTheDocument();
            expect(screen.getByTestId('studio-download')).toBeDisabled();
            expect(screen.getByTestId('studio-print-worksheet')).toBeDisabled();
            expect(queueButton()).toBeDisabled();
            expect(statusPill()).toHaveAttribute('data-state', 'empty');
            expect(screen.getByTestId('pack-share-panel')).toHaveAttribute('data-encoding', 'none');
            expect(screen.getByTestId('interop-import-submit')).toBeDisabled();
            expect(screen.queryByTestId('interop-import-error')).not.toBeInTheDocument();
            expect(screen.queryByTestId('interop-import-status')).not.toBeInTheDocument();
        });

        test('imports the synthetic sample CSV with zero AI or network calls, and every row lands as practice · educator-edited with nothing approved', async () => {
            const fetchSpy = installFetchSpy();
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            await openImportSource();

            fireEvent.click(screen.getByTestId('interop-load-sample'));
            expect(lf(importInput().value)).toBe(lf(SYNTHETIC_SAMPLE_CSV));
            expect(screen.getByTestId('interop-load-sample')).toHaveAttribute('aria-pressed', 'true');
            fireEvent.click(screen.getByTestId('interop-import-submit'));
            await waitFor(() => expect(within(itemList()).getAllByRole('checkbox')).toHaveLength(4));
            expect(fetchSpy).not.toHaveBeenCalled();
            expect(screen.getByTestId('interop-import-status')).toHaveAttribute('role', 'status');
            expect(screen.getByTestId('interop-import-status')).toHaveAttribute('data-format', 'csv');
            expect(screen.getByTestId('interop-import-status')).toHaveTextContent('Imported 4 items from CSV.');
            expect(screen.queryByTestId('studio-import-empty')).not.toBeInTheDocument();
            // The sample's bilingual title names the pack.
            expect(screen.getByTestId('studio-title')).toHaveValue('Synthetic CSV Sample Pack');
            expect(screen.getByTestId('studio-title-zh')).toHaveValue('合成 CSV 示例包');

            // Four honest rows in the exact list: practice, educator-edited, nothing auto-approved.
            expect(screen.getByText('Items · 4 of 4 items selected')).toBeInTheDocument();
            const row = screen.getByTestId(`studio-item-${FIRST}`);
            expect(row).toHaveAttribute('data-enabled', 'true');
            expect(row).toHaveAttribute('data-edited', 'false');
            expect(row).toHaveTextContent('practice · educator-edited');
            expect(screen.getByTestId(`studio-signoff-pill-${FIRST}`)).toHaveAttribute('data-state', 'pending');
            expect(screen.getAllByTestId(/^studio-signoff-pill-/)).toHaveLength(4);
            expect(screen.getAllByTestId(/^studio-gremlin-/)).toHaveLength(4);
            expect(screen.getAllByTestId(/^studio-item-/)).toHaveLength(4);
            expect(within(itemList()).getAllByText('Standard choice')).toHaveLength(4);
            expect(queueButton()).toHaveTextContent('Sign-Off: 0 / 4 approved');
            expect(statusPill()).toHaveAttribute('data-state', 'pending');
            expect(screen.getByTestId('studio-download')).toBeEnabled();
            expect(screen.getByTestId('studio-print-worksheet')).toBeEnabled();
            expect(screen.getByTestId('interop-import-current-count')).toHaveTextContent('4 imported items in the list below');
            expect(screen.getByTestId('interop-export-csv')).toBeEnabled();
            expect(screen.queryByTestId('interop-import-error')).not.toBeInTheDocument();

            // The inline editor opens on an imported item like any other, with its live leak guard.
            fireEvent.click(screen.getByTestId(`studio-edit-${FIRST}`));
            expect(screen.getByTestId(`studio-edit-stem-${FIRST}`)).toHaveValue(SYNTHETIC_SAMPLE_ITEMS[0].question);
            expect(screen.getByTestId(`studio-edit-status-${FIRST}`)).toHaveValue('educator-edited');
            fireEvent.click(screen.getByTestId(`studio-edit-cancel-${FIRST}`));
            expect(fetchSpy).not.toHaveBeenCalled();
        });

        test('imports a pasted Anki TSV deck by auto-detection, regenerating ids but keeping every stem, key and objective', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            await openImportSource();
            const { tsv } = exportPackToAnkiTsv({ packId: 'any', title: 'Any', items: [...SYNTHETIC_SAMPLE_ITEMS] });
            fireEvent.change(importInput(), { target: { value: tsv } });
            fireEvent.click(screen.getByTestId('interop-import-submit'));
            await waitFor(() => expect(within(itemList()).getAllByRole('checkbox')).toHaveLength(4));
            expect(screen.getByTestId('interop-import-status')).toHaveAttribute('data-format', 'anki-tsv');
            expect(screen.getByTestId('interop-import-status')).toHaveTextContent('Imported 4 items from Anki TSV.');
            const imported = within(itemList()).getAllByTestId(/^studio-item-anki-/);
            expect(imported).toHaveLength(4);
            expect(imported.every((row) => row.textContent?.includes('practice · educator-edited'))).toBe(true);
            expect(screen.getByTestId(`studio-item-${ankiCardItemId(SYNTHETIC_SAMPLE_ITEMS[0].question, 1)}`)).toBeInTheDocument();
            // A pasted import on the untouched Golden title gets a plain "Imported Pack", never the chapter's name.
            expect(screen.getByTestId('studio-title')).toHaveValue('Imported Pack');
            expect(screen.getByTestId('studio-title-zh')).toHaveValue('');
        });

        test('a refused import keeps the previous imported list and shows a live privacy alert naming the exact contact detail; a short file explains itself too', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            await openImportSource();
            await importSample();
            expect(screen.getByTestId('studio-download')).toBeEnabled();

            const rows = sampleRows.map((row) => [...row]);
            rows[2][5] = 'He walked the dog (ask Ms. Reed at reed@example.invalid)';
            fireEvent.change(importInput(), { target: { value: csvWith(rows) } });
            fireEvent.click(screen.getByTestId('interop-import-submit'));
            expect(screen.getByTestId('interop-import-error')).toHaveAttribute('role', 'alert');
            expect(screen.getByTestId('interop-privacy-warning')).toHaveAttribute('data-match', 'reed@example.invalid');
            expect(screen.getByTestId('interop-privacy-warning')).toHaveAttribute('data-field', 'optionB');
            expect(screen.getByTestId('interop-privacy-message')).toHaveTextContent('Row 4, column "optionB" contains an email address: "reed@example.invalid". The whole import was refused and nothing was loaded');
            expect(screen.queryByTestId('interop-import-status')).not.toBeInTheDocument();
            expect(screen.queryByTestId(`studio-item-${IDS[2]}`)).not.toHaveTextContent('reed@example.invalid');
            expect(within(itemList()).queryAllByRole('checkbox')).toHaveLength(4);
            expect(screen.getByText('Items · 4 of 4 items selected')).toBeInTheDocument();

            fireEvent.change(importInput(), { target: { value: csvWith(sampleRows.slice(0, 2)) } });
            fireEvent.click(screen.getByTestId('interop-import-submit'));
            expect(screen.getByTestId('interop-import-error')).toHaveTextContent('Import refused');
            expect(screen.getByTestId('interop-import-errors')).toHaveTextContent('Only 2 item rows: a pack needs at least 3 items.');
            expect(screen.queryByTestId('interop-privacy-warning')).not.toBeInTheDocument();
            expect(within(itemList()).queryAllByRole('checkbox')).toHaveLength(4);
            expect(screen.getByTestId('studio-download')).toBeEnabled();
        });

        test('re-importing is a clean slate for toggles, edits, approvals, and the build, while the imported items and the text stay with their source', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            await openImportSource();
            await importSample();

            // Leave state behind: a toggle, a saved edit, two approvals, and a build.
            fireEvent.click(within(screen.getByTestId(`studio-item-${IDS[1]}`)).getByRole('checkbox'));
            fireEvent.click(screen.getByTestId(`studio-edit-${FIRST}`));
            fireEvent.change(screen.getByTestId(`studio-edit-hint-${FIRST}`), { target: { value: 'Think about what you carry to see at night.' } });
            fireEvent.click(screen.getByTestId(`studio-edit-save-${FIRST}`));
            expect(screen.getByTestId(`studio-edited-${FIRST}`)).toBeInTheDocument();
            fireEvent.click(queueButton());
            fireEvent.click(screen.getByTestId('signoff-approve-item'));
            fireEvent.click(screen.getByTestId('signoff-approve-item'));
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(queueButton()).toHaveTextContent('Sign-Off: 2 / 3 approved');
            fireEvent.click(screen.getByTestId('studio-download'));
            await screen.findByTestId('studio-build-ready');

            // A fresh import from the same sample: every per-item state and the stale build go.
            await importSample();
            expect(screen.getByText('Items · 4 of 4 items selected')).toBeInTheDocument();
            expect(screen.queryByTestId(/^studio-edited-/)).not.toBeInTheDocument();
            expect(queueButton()).toHaveTextContent('Sign-Off: 0 / 4 approved');
            expect(statusPill()).toHaveAttribute('data-state', 'pending');
            expect(screen.queryByTestId('studio-build-ready')).not.toBeInTheDocument();
            expect(screen.getAllByTestId(/^studio-signoff-pill-/).every((pill) => pill.getAttribute('data-state') === 'pending')).toBe(true);

            // Switching to the library clears the approvals like every source switch; the import is still here on return.
            fireEvent.click(queueButton());
            fireEvent.click(screen.getByTestId('signoff-approve-item'));
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(queueButton()).toHaveTextContent('Sign-Off: 1 / 4 approved');
            fireEvent.click(screen.getByTestId('studio-source-golden'));
            expect(screen.getByText(`Items · ${GOLDEN_UNIT_PACK_ITEM_COUNT} of ${GOLDEN_UNIT_PACK_ITEM_COUNT} items selected`)).toBeInTheDocument();
            expect(queueButton()).toHaveTextContent(`Sign-Off: 0 / ${GOLDEN_UNIT_PACK_ITEM_COUNT} approved`);
            expect(screen.queryByTestId('interop-import-card')).not.toBeInTheDocument();
            expect(screen.getByTestId('pack-interop-panel')).toBeInTheDocument();
            expect(screen.queryByTestId(/^studio-item-sample-/)).not.toBeInTheDocument();
            fireEvent.click(screen.getByTestId('studio-source-imported'));
            expect(screen.getByText('Items · 4 of 4 items selected')).toBeInTheDocument();
            expect(queueButton()).toHaveTextContent('Sign-Off: 0 / 4 approved');
            expect(lf(importInput().value)).toBe(lf(SYNTHETIC_SAMPLE_CSV));
            expect(screen.getByTestId('interop-import-status')).toBeInTheDocument();
        });

        test('an imported pack goes through the same sign-off queue to an educator-approved .wqpack.json, share link, worksheet, CSV and Anki export', async () => {
            const onLaunchSession = jest.fn();
            render(<EducatorPackStudio t={translations.en} onLaunchSession={onLaunchSession} />);
            await screen.findByTestId('studio-items');
            await openImportSource();
            await importSample();

            // Nothing is auto-approved: the queue walks all four items in list order, one explicit approval each.
            fireEvent.click(queueButton());
            const dialog = screen.getByRole('dialog', { name: 'Educator Sign-Off Queue' });
            expect(screen.getByTestId('signoff-position')).toHaveTextContent('Item 1 of 4');
            expect(screen.getByTestId('signoff-stem')).toHaveTextContent(SYNTHETIC_SAMPLE_ITEMS[0].question);
            IDS.forEach(() => fireEvent.click(within(dialog).getByTestId('signoff-approve-item')));
            expect(screen.getByTestId('signoff-all-approved')).toHaveTextContent('Every selected item is approved');
            fireEvent.keyDown(window, { key: 'Escape' });
            expect(queueButton()).toHaveTextContent('All 4 educator-approved ✓');
            expect(statusPill()).toHaveAttribute('data-state', 'complete');

            // Export: a valid educator-approved pack of four practice items under the sample's title, with no contact details or keys.
            const parsed = await buildPack();
            expect(parsed.valid).toBe(true);
            expect(parsed.pack).toEqual(expect.objectContaining({ packId: 'synthetic-csv-sample-pack', title: 'Synthetic CSV Sample Pack', titleZh: '合成 CSV 示例包', reviewerStatus: 'educator-approved' }));
            expect(parsed.pack?.items.map((item) => item.id)).toEqual(IDS);
            expect(parsed.pack?.items.every((item) => item.reviewerStatus === 'educator-approved' && item.assessmentRole === 'practice' && item.supportLevel === 1)).toBe(true);
            expect(buildJsonFromTextarea()).not.toMatch(/apiKey|studentName|emailAddress|schoolName|teacherName/);

            // Share link: an import is never a built-in chapter, so it travels as its own bundle carrying the approval.
            expect(screen.getByTestId('pack-share-panel')).toHaveAttribute('data-encoding', 'custom');
            const decoded = decodePackShareHash((screen.getByTestId('share-link-input') as HTMLInputElement).value);
            expect(decoded.valid).toBe(true);
            if (decoded.valid) {
                expect(decoded.source).toBe('custom');
                expect(decoded.pack.packId).toBe('synthetic-csv-sample-pack');
                expect(decoded.pack.reviewerStatus).toBe('educator-approved');
                expect(decoded.pack.items).toHaveLength(4);
            }

            // Worksheet: the imported items print like any other.
            fireEvent.click(screen.getByTestId('studio-print-worksheet'));
            expect(screen.getByRole('dialog', { name: 'Printable Classroom Worksheet' })).toBeInTheDocument();
            expect(screen.getByTestId(`worksheet-item-${FIRST}`)).toHaveTextContent('What is a lantern?');
            fireEvent.click(screen.getByTestId('worksheet-close'));

            // CSV and Anki exports carry exactly the signed-off selection (jsdom: manual-copy fallback).
            fireEvent.click(screen.getByTestId('interop-export-csv'));
            expect(lf((screen.getByTestId('interop-manual-export') as HTMLTextAreaElement).value)).toBe(lf(exportPackToCsv({ packId: 'synthetic-csv-sample-pack', title: 'Synthetic CSV Sample Pack', items: parsed.pack?.items ?? [] }).csv));
            fireEvent.click(screen.getByTestId('interop-export-anki'));
            expect((screen.getByTestId('interop-manual-export') as HTMLTextAreaElement).value).toContain('word-quest objective::vocab_context_meaning type::vocab difficulty::easy');

            // Playtest launches the very pack that was signed off.
            fireEvent.click(screen.getByRole('button', { name: 'Play this pack' }));
            expect(onLaunchSession).toHaveBeenCalledWith(expect.objectContaining({
                packId: 'synthetic-csv-sample-pack',
                reviewerStatus: 'educator-approved',
                items: expect.arrayContaining(IDS.map((id) => expect.objectContaining({ id, reviewerStatus: 'educator-approved', assessmentRole: 'practice' })))
            }));
        });

        test('reads a chosen file, names the pack after it, and refuses a column that looks like contact details before reading a row', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            await openImportSource();
            const fileRows = sampleRows.map((row) => [...row]);
            fileRows[0][3] = 'What is a small lantern?';
            const csv = csvWith(fileRows);
            const file = new File([csv], 'grade-4-verbs.csv', { type: 'text/csv' });
            fireEvent.change(screen.getByTestId('interop-import-file'), { target: { files: [file] } });
            await waitFor(() => expect(lf(importInput().value)).toBe(lf(csv)));
            expect(screen.getByTestId('interop-file-status')).toHaveTextContent('Loaded grade-4-verbs.csv');
            fireEvent.click(screen.getByTestId('interop-import-submit'));
            await waitFor(() => expect(within(itemList()).getAllByRole('checkbox')).toHaveLength(4));
            expect(screen.getByTestId('studio-title')).toHaveValue('Grade 4 Verbs');

            fireEvent.change(importInput(), { target: { value: csvWith(sampleRows.map((row) => [...row, 'A Name']), [...PACK_CSV_COLUMNS, 'studentName']) } });
            fireEvent.click(screen.getByTestId('interop-import-submit'));
            expect(screen.getByTestId('interop-import-errors')).toHaveTextContent('Column "studentName" looks like contact details or a secret; remove it before importing.');
            expect(within(itemList()).queryAllByRole('checkbox')).toHaveLength(4);
        });

        test('exports the untouched Golden Pack selection to CSV and Anki TSV with zero student data, and disables the strip below three items', async () => {
            render(<EducatorPackStudio t={translations.en} />);
            await screen.findByTestId('studio-items');
            fireEvent.click(screen.getByTestId('interop-export-csv'));
            const csv = (screen.getByTestId('interop-manual-export') as HTMLTextAreaElement).value;
            expect(lf(csv)).toBe(lf(exportPackToCsv(GOLDEN_UNIT_PACK).csv));
            expect(csv).not.toMatch(/apiKey|studentName|schoolId|@|delayed-probe|educator-approved/);
            fireEvent.click(screen.getByTestId('interop-export-anki'));
            const tsv = (screen.getByTestId('interop-manual-export') as HTMLTextAreaElement).value;
            expect(lf(tsv)).toBe(lf(exportPackToAnkiTsv(GOLDEN_UNIT_PACK).tsv));
            expect(tsv.split('\n').slice(0, 3)).toEqual(['#separator:tab', '#html:false', '#columns:Front\tBack\tTags']);

            fireEvent.click(screen.getByText('Clear all'));
            expect(screen.getByTestId('interop-export-csv')).toBeDisabled();
            expect(screen.getByTestId('interop-export-anki')).toBeDisabled();
            expect(screen.getByTestId('interop-export-too-few')).toHaveTextContent('Select at least 3 items to export');
            expect(screen.queryByTestId('interop-manual-export')).not.toBeInTheDocument();
        });

        test('renders the interop source in Chinese inside a zh studio', async () => {
            render(<EducatorPackStudio t={translations.zh as unknown as (typeof translations)['en']} language="zh" />);
            await screen.findByTestId('studio-items');
            expect(screen.getByTestId('studio-source-imported')).toHaveTextContent('导入 CSV / Anki');
            expect(screen.getByTestId('interop-export-csv')).toHaveTextContent('导出 CSV（.csv）');
            await openImportSource();
            expect(screen.getByRole('heading', { level: 3, name: '导入 CSV / Anki TSV' })).toBeInTheDocument();
            expect(screen.getByTestId('studio-import-empty')).toHaveTextContent('还没有导入的题目');

            await importSample();
            expect(screen.getByTestId('interop-import-status')).toHaveTextContent('已从 CSV 导入 4 道题。');
            expect(screen.getByTestId('studio-title-zh')).toHaveValue('合成 CSV 示例包');
            expect(queueButton()).toHaveTextContent('签字确认：0 / 4 已通过');
            expect(screen.getByTestId(`studio-signoff-pill-${FIRST}`)).toHaveTextContent('待审核');
            expect(screen.getByTestId('interop-import-current-count')).toHaveTextContent('下方列表中有 4 道导入题目');
            expect(screen.getByTestId('interop-export-privacy')).toHaveTextContent('绝不包含学生记录、姓名或联系方式');
        });
    });
});
