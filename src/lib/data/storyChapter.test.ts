import { GOLDEN_UNIT_PACK_ID } from './goldenUnitPack';
import { isKnownObjectiveId } from './learningObjectives';
import {
    GOLDEN_STORY_CHAPTER,
    STORY_CHAPTERS,
    deriveStoryChapterProgress,
    getStoryChapterForPack,
    type StoryChapterDefinition,
    type StorySceneId
} from './storyChapter';

const ALL_SCENES: readonly StorySceneId[] = ['clock-gate', 'brass-shelves', 'glowing-owl', 'silver-gear', 'lantern-hall'];

function splitSentences(paragraph: string): string[] {
    return paragraph.split(/(?<=[.!?])\s+/).map((sentence) => sentence.trim()).filter(Boolean);
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countOccurrences(haystack: string, needle: string): number {
    return haystack.split(new RegExp(escapeRegExp(needle), 'g')).length - 1;
}

function expectValidChapter(chapter: StoryChapterDefinition) {
    expect(chapter.packId).toBeTruthy();
    expect(chapter.title).toBeTruthy();
    expect(chapter.titleZh).toMatch(/[\u3400-\u9FFF]/);
    expect(chapter.subtitle).toBeTruthy();
    expect(chapter.subtitleZh).toMatch(/[\u3400-\u9FFF]/);
    expect(chapter.pages.length).toBeGreaterThan(0);

    chapter.pages.forEach((page, index) => {
        expect(page.pageNumber).toBe(index + 1);
        expect(page.title).toBeTruthy();
        expect(page.titleZh).toMatch(/[\u3400-\u9FFF]/);
        expect(page.paragraphZh).toMatch(/[\u3400-\u9FFF]/);
        expect(ALL_SCENES).toContain(page.sceneId);
        expect(page.objectiveIds.length).toBeGreaterThan(0);
        page.objectiveIds.forEach((objectiveId) => {
            expect(isKnownObjectiveId(objectiveId)).toBe(true);
        });
        page.highlightWords.forEach((word) => {
            expect(word).toBeTruthy();
            // Every highlighted phrase must be a verbatim (case-sensitive) part of the paragraph,
            // otherwise the reader would underline nothing for a promised key word.
            expect(page.paragraph).toContain(word);
        });
    });
}

describe('storyChapter registry', () => {
    test('pins the Golden chapter to the Golden pack id', () => {
        expect(GOLDEN_STORY_CHAPTER.packId).toBe(GOLDEN_UNIT_PACK_ID);
        expect(STORY_CHAPTERS).toContain(GOLDEN_STORY_CHAPTER);
    });

    test('every registered chapter is internally consistent', () => {
        expect(STORY_CHAPTERS.length).toBeGreaterThanOrEqual(1);
        STORY_CHAPTERS.forEach(expectValidChapter);
        const packIds = STORY_CHAPTERS.map((chapter) => chapter.packId);
        expect(new Set(packIds).size).toBe(packIds.length);
    });

    test('authors five distinct, two-to-three-sentence Golden pages with unique scenes and no duplicated copy', () => {
        expect(GOLDEN_STORY_CHAPTER.pages).toHaveLength(5);
        expect(GOLDEN_STORY_CHAPTER.pages.map((page) => page.sceneId)).toEqual(ALL_SCENES);
        expect(new Set(GOLDEN_STORY_CHAPTER.pages.map((page) => page.sceneId)).size).toBe(5);
        expect(new Set(GOLDEN_STORY_CHAPTER.pages.map((page) => page.title)).size).toBe(5);
        expect(new Set(GOLDEN_STORY_CHAPTER.pages.map((page) => page.paragraph)).size).toBe(5);

        GOLDEN_STORY_CHAPTER.pages.forEach((page) => {
            const sentences = splitSentences(page.paragraph);
            expect(sentences.length).toBeGreaterThanOrEqual(2);
            expect(sentences.length).toBeLessThanOrEqual(3);
            // Upper-primary readability: short sentences, no item leaks the answer-key style of the pack.
            sentences.forEach((sentence) => {
                expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(30);
            });
            expect(page.highlightWords.length).toBeGreaterThanOrEqual(2);
            // Page 1 plants the present-habit forms; every later page carries the pack's past-tense core.
            if (page.pageNumber > 1) {
                expect(page.objectiveIds).toContain('past_tense_basic');
            } else {
                expect(page.objectiveIds).toContain('present_simple');
            }
        });
    });

    test('weaves the pack grammar and vocabulary into the chapter instead of listing it', () => {
        const [gate, shelves, owl, gear, lantern] = GOLDEN_STORY_CHAPTER.pages;

        expect(gate.highlightWords).toEqual(expect.arrayContaining(['walks', 'reads', 'At nine o’clock']));
        expect(gate.objectiveIds).toContain('present_simple');
        expect(gate.objectiveIds).toContain('preposition_place_time');

        expect(shelves.paragraph).toMatch(/Yesterday Mia visited/);
        expect(shelves.highlightWords).toEqual(expect.arrayContaining(['Yesterday', 'visited', 'went']));

        expect(owl.paragraph).toMatch(/Last night Leo saw/);
        expect(owl.highlightWords).toEqual(expect.arrayContaining(['Last night', 'saw', 'played']));

        expect(gear.paragraph).toMatch(/beside the fountain/);
        expect(gear.paragraph).toMatch(/in June/);
        expect(gear.highlightWords).toEqual(expect.arrayContaining(['beside the fountain', 'in June', 'she']));
        expect(countOccurrences(gear.paragraph, 'she')).toBeGreaterThanOrEqual(1);

        expect(lantern.highlightWords).toEqual(expect.arrayContaining(['umbrella', 'grey sky', 'restored']));
        expect(lantern.paragraph).toMatch(/Infinite Tome was safe/);
    });

    test('finds a chapter by pack id and returns undefined for unknown or missing packs', () => {
        expect(getStoryChapterForPack(GOLDEN_UNIT_PACK_ID)).toBe(GOLDEN_STORY_CHAPTER);
        expect(getStoryChapterForPack('some-other-pack')).toBeUndefined();
        expect(getStoryChapterForPack('')).toBeUndefined();
        expect(getStoryChapterForPack(null)).toBeUndefined();
        expect(getStoryChapterForPack(undefined)).toBeUndefined();
    });
});

describe('deriveStoryChapterProgress', () => {
    const chapter = GOLDEN_STORY_CHAPTER;
    const restoredPages = (count: number) => deriveStoryChapterProgress(chapter, { restoredCount: count });

    test('restores nothing without a correct answer', () => {
        const progress = restoredPages(0);
        expect(progress.restoredPageCount).toBe(0);
        expect(progress.totalPages).toBe(5);
        expect(progress.allRestored).toBe(false);
        expect(progress.pages.every((entry) => !entry.restored)).toBe(true);
        expect(progress.fullRestoredNarrationText).toBe('');
        expect(restoredPages(-3).restoredPageCount).toBe(0);
        expect(restoredPages(Number.NaN).restoredPageCount).toBe(0);
    });

    test('maps 1 → 1 page, 3 → 2 pages, and 6+ → all five pages', () => {
        expect(restoredPages(1).restoredPageCount).toBe(1);
        expect(restoredPages(2).restoredPageCount).toBe(2);
        expect(restoredPages(3).restoredPageCount).toBe(2);
        expect(restoredPages(4).restoredPageCount).toBe(3);
        expect(restoredPages(5).restoredPageCount).toBe(4);
        expect(restoredPages(6).restoredPageCount).toBe(5);
        expect(restoredPages(7).restoredPageCount).toBe(5);
        expect(restoredPages(10).restoredPageCount).toBe(5);
        expect(restoredPages(6).allRestored).toBe(true);
        expect(restoredPages(Number.POSITIVE_INFINITY).restoredPageCount).toBe(5);
    });

    test('is deterministic and monotonic: more correct answers never restore fewer pages', () => {
        const counts = Array.from({ length: 25 }, (_, index) => index);
        const pages = counts.map((count) => restoredPages(count).restoredPageCount);
        pages.forEach((pageCount, index) => {
            if (index === 0) return;
            expect(pageCount).toBeGreaterThanOrEqual(pages[index - 1]);
            expect(pageCount).toBeGreaterThanOrEqual(0);
            expect(pageCount).toBeLessThanOrEqual(5);
        });
        counts.forEach((count) => {
            expect(restoredPages(count)).toEqual(restoredPages(count));
        });
    });

    test('restores pages in reading order and only narrates restored pages', () => {
        const progress = restoredPages(3);
        expect(progress.pages.map((entry) => entry.restored)).toEqual([true, true, false, false, false]);
        expect(progress.fullRestoredNarrationText).toBe(`${chapter.pages[0].paragraph} ${chapter.pages[1].paragraph}`);
        // A fogged page's text must never leak into the narration.
        expect(progress.fullRestoredNarrationText).not.toContain(chapter.pages[2].paragraph);
        expect(progress.fullRestoredNarrationText).not.toContain('glowing owl');

        const all = restoredPages(6);
        expect(all.fullRestoredNarrationText).toBe(chapter.pages.map((page) => page.paragraph).join(' '));
        expect(all.pages.every((entry) => entry.restored)).toBe(true);
        expect(all.chapter).toBe(chapter);
    });

    test('handles a chapter with a single page and fractional counts', () => {
        const single: StoryChapterDefinition = {
            packId: 'single-page-test',
            title: 'Single',
            titleZh: '单页',
            subtitle: 'Test',
            subtitleZh: '测试',
            pages: [chapter.pages[0]]
        };
        expect(deriveStoryChapterProgress(single, { restoredCount: 1 }).restoredPageCount).toBe(1);
        expect(deriveStoryChapterProgress(single, { restoredCount: 0 }).restoredPageCount).toBe(0);
        expect(deriveStoryChapterProgress(single, { restoredCount: 9 }).allRestored).toBe(true);
        // Fractional counts floor: 2.9 correct answers cannot exist, but must not round up for free.
        expect(restoredPages(2.9).restoredPageCount).toBe(2);
    });
});
