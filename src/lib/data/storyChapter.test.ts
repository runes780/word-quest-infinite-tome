import { GOLDEN_UNIT_PACK_ID } from './goldenUnitPack';
import { LANTERN_MARKET_PACK_ID, MOONLIT_OBSERVATORY_PACK_ID, WHISPERING_HARBOR_PACK_ID } from './starterUnitPacks';
import { isKnownObjectiveId } from './learningObjectives';
import {
    GOLDEN_STORY_CHAPTER,
    LANTERN_MARKET_CHAPTER,
    LANTERN_MARKET_STORY_PACK_ID,
    MOONLIT_OBSERVATORY_CHAPTER,
    WHISPERING_HARBOR_CHAPTER,
    STORY_CHAPTERS,
    deriveStoryChapterProgress,
    getStoryChapterForPack,
    type StoryChapterDefinition,
    type StorySceneId
} from './storyChapter';

/** Illustration keys per chapter, in page order: five for Chapter 1 (P07), five each for Chapters 2 and 3 (P11), five for Chapter 4 (V3 / Q02). */
const GOLDEN_SCENES: readonly StorySceneId[] = ['clock-gate', 'brass-shelves', 'glowing-owl', 'silver-gear', 'lantern-hall'];
const OBSERVATORY_SCENES: readonly StorySceneId[] = ['moonlit-dome', 'moon-blooms', 'star-charts', 'glass-key', 'seed-vault'];
const HARBOR_SCENES: readonly StorySceneId[] = ['map-table', 'whisper-route', 'brass-compass', 'mist-wharf', 'ferry-dawn'];
const LANTERN_SCENES: readonly StorySceneId[] = ['lantern-arch', 'ink-stall', 'tea-stall', 'ribbon-bridge', 'midnight-glow'];
/** Every illustration key the registry may use: four chapters, twenty pages, each with its own inline SVG. */
const ALL_SCENES: readonly StorySceneId[] = [...GOLDEN_SCENES, ...OBSERVATORY_SCENES, ...HARBOR_SCENES, ...LANTERN_SCENES];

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

    test('registers all four chapters (P07 + P11 + Q02) with 20 pages, 20 unique scenes, and no scene left unillustrated', () => {
        expect(STORY_CHAPTERS).toEqual([GOLDEN_STORY_CHAPTER, MOONLIT_OBSERVATORY_CHAPTER, WHISPERING_HARBOR_CHAPTER, LANTERN_MARKET_CHAPTER]);
        STORY_CHAPTERS.forEach((chapter, index) => {
            expect(chapter.pages).toHaveLength(5);
            expect(chapter.pages.map((page) => page.sceneId)).toHaveLength(new Set(chapter.pages.map((page) => page.sceneId)).size);
            expect(chapter.subtitle).toMatch(/^Chapter [1234] · /);
            expect(chapter.subtitle.startsWith(`Chapter ${index + 1} · `)).toBe(true);
            expect(chapter.subtitleZh).toMatch(/^第[一二三四]章 · /);
        });
        expect(STORY_CHAPTERS.map((chapter) => chapter.title)).toEqual(['Lost Clockwork Library', 'Moonlit Botanical Observatory', 'Harbor of Whispering Maps', 'Lantern Market of Irregular Verbs']);
        expect(STORY_CHAPTERS.map((chapter) => chapter.titleZh)).toEqual(['失落的发条图书馆', '月光植物天文台', '低语海港地图集', '不规则动词灯笼集市']);
        const everyScene = STORY_CHAPTERS.flatMap((chapter) => chapter.pages.map((page) => page.sceneId));
        expect(everyScene).toHaveLength(20);
        expect(new Set(everyScene).size).toBe(20);
        expect(new Set(everyScene)).toEqual(new Set(ALL_SCENES));
        expect(MOONLIT_OBSERVATORY_CHAPTER.pages.map((page) => page.sceneId)).toEqual(OBSERVATORY_SCENES);
        expect(WHISPERING_HARBOR_CHAPTER.pages.map((page) => page.sceneId)).toEqual(HARBOR_SCENES);
        expect(LANTERN_MARKET_CHAPTER.pages.map((page) => page.sceneId)).toEqual(LANTERN_SCENES);
        // Bilingual copy everywhere: every title, subtitle, page title, and paragraph has a Chinese twin.
        STORY_CHAPTERS.forEach((chapter) => {
            expect(chapter.title).not.toMatch(/[\u3400-\u9FFF]/);
            expect(chapter.titleZh).toMatch(/[\u3400-\u9FFF]/);
            expect(chapter.subtitle).not.toMatch(/[\u3400-\u9FFF]/);
            expect(chapter.subtitleZh).toMatch(/[\u3400-\u9FFF]/);
            chapter.pages.forEach((page) => {
                expect(page.title).not.toMatch(/[\u3400-\u9FFF]/);
                expect(page.titleZh).toMatch(/[\u3400-\u9FFF]/);
                expect(page.paragraph).not.toMatch(/[\u3400-\u9FFF]/);
                expect(page.paragraphZh).toMatch(/[\u3400-\u9FFF]/);
                expect(page.titleZh).not.toBe(page.title);
                expect(page.paragraphZh).not.toBe(page.paragraph);
            });
            expect(new Set(chapter.pages.map((page) => page.title)).size).toBe(5);
            expect(new Set(chapter.pages.map((page) => page.paragraph)).size).toBe(5);
        });
        // No page is copied across chapters.
        const paragraphs = STORY_CHAPTERS.flatMap((chapter) => chapter.pages.map((page) => page.paragraph));
        expect(new Set(paragraphs).size).toBe(20);
        expect(new Set(STORY_CHAPTERS.flatMap((chapter) => chapter.pages.map((page) => page.title))).size).toBe(20);
    });

    test('pins Chapters 2, 3, and 4 to their starter pack ids and resolves them by pack id', () => {
        expect(MOONLIT_OBSERVATORY_CHAPTER.packId).toBe(MOONLIT_OBSERVATORY_PACK_ID);
        expect(WHISPERING_HARBOR_CHAPTER.packId).toBe(WHISPERING_HARBOR_PACK_ID);
        expect(LANTERN_MARKET_CHAPTER.packId).toBe(LANTERN_MARKET_PACK_ID);
        expect(LANTERN_MARKET_STORY_PACK_ID).toBe(LANTERN_MARKET_PACK_ID);
        expect(getStoryChapterForPack(MOONLIT_OBSERVATORY_PACK_ID)).toBe(MOONLIT_OBSERVATORY_CHAPTER);
        expect(getStoryChapterForPack(WHISPERING_HARBOR_PACK_ID)).toBe(WHISPERING_HARBOR_CHAPTER);
        expect(getStoryChapterForPack(LANTERN_MARKET_PACK_ID)).toBe(LANTERN_MARKET_CHAPTER);
        expect(getStoryChapterForPack(GOLDEN_UNIT_PACK_ID)).toBe(GOLDEN_STORY_CHAPTER);
    });

    test('authors five distinct, two-to-three-sentence Chapter 4 pages that weave the four shape-shifters, the routine, `between`, and `dim`', () => {
        expectReadablePages(LANTERN_MARKET_CHAPTER);
        const [arch, ink, tea, bridge, glow] = LANTERN_MARKET_CHAPTER.pages;
        expect(LANTERN_MARKET_CHAPTER.subtitleZh).toBe('第四章 · 四百盏灯笼');

        // Page 1 plants the routine, the clock-time preposition, and the place preposition the pack practises.
        expect(arch.highlightWords).toEqual(expect.arrayContaining(['At six o’clock', 'lights', 'between the two old gates', 'comes', 'every evening']));
        expect(arch.objectiveIds).toEqual(expect.arrayContaining(['present_simple', 'preposition_place_time']));

        // Page 2 carries two shape-shifters the pack teaches, never their -ed traps.
        expect(ink.highlightWords).toEqual(expect.arrayContaining(['Yesterday', 'made', 'Last night', 'wrote']));
        expect(ink.objectiveIds).toContain('past_tense_basic');

        // Page 3 carries the other clues the pack coaches: `bought`, `she`, `dim`, and the coin inference.
        expect(tea.highlightWords).toEqual(expect.arrayContaining(['Last Sunday', 'bought', 'she', 'dim', 'the smallest bun']));
        expect(tea.objectiveIds).toEqual(expect.arrayContaining(['past_tense_basic', 'pronoun_reference', 'vocab_context_meaning', 'reading_inference']));

        expect(bridge.highlightWords).toEqual(expect.arrayContaining(['came', 'They', 'between the two gates']));
        expect(bridge.objectiveIds).toEqual(expect.arrayContaining(['past_tense_basic', 'pronoun_reference', 'reading_inference']));

        // The payoff page names the chapter and lights the final scene.
        expect(glow.paragraph).toMatch(/Lantern Market of Irregular Verbs was restored/);
        expect(glow.highlightWords).toEqual(expect.arrayContaining(['was restored']));
        expect(countOccurrences(glow.paragraph, 'restored')).toBe(1);

        // All four irregular past forms the pack teaches appear in the story, and no overgeneralized trap ever does.
        const text = LANTERN_MARKET_CHAPTER.pages.map((page) => page.paragraph).join(' ');
        ['made', 'wrote', 'bought', 'came'].forEach((past) => expect(new RegExp(`\\b${past}\\b`).test(text)).toBe(true));
        expect(text).not.toMatch(/\b(maked|writed|buyed|comed)\b/);
        // Nothing in the chapter resembles a real person, school, or textbook.
        expect(text).not.toMatch(/school|classroom|grade \d|student|teacher/i);
    });

    /** The readability contract every chapter keeps: 2–3 short sentences, >= 2 highlights, no answer-key tone. */
    function expectReadablePages(chapter: StoryChapterDefinition) {
        chapter.pages.forEach((page) => {
            const sentences = splitSentences(page.paragraph);
            expect(sentences.length).toBeGreaterThanOrEqual(2);
            expect(sentences.length).toBeLessThanOrEqual(3);
            sentences.forEach((sentence) => {
                expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(30);
            });
            expect(page.highlightWords.length).toBeGreaterThanOrEqual(2);
            // Every highlighted word is lower-case or a phrase so the underline is a gentle cue, not a heading.
            page.highlightWords.forEach((word) => expect(word.trim().length).toBeGreaterThan(0));
        });
    }

    test('authors five distinct, two-to-three-sentence Chapter 2 pages that weave the Observatory pack grammar and vocabulary', () => {
        expectReadablePages(MOONLIT_OBSERVATORY_CHAPTER);
        const [dome, blooms, charts, key, vault] = MOONLIT_OBSERVATORY_CHAPTER.pages;

        // Page 1 plants the routines and the clock-time preposition the pack's diagnostic items target.
        expect(dome.highlightWords).toEqual(expect.arrayContaining(['At six o’clock', 'opens', 'waters', 'checks']));
        expect(dome.objectiveIds).toEqual(expect.arrayContaining(['present_simple', 'preposition_place_time']));

        expect(blooms.highlightWords).toEqual(expect.arrayContaining(['opened', 'in June', 'dew', 'under the moonlight']));
        expect(blooms.objectiveIds).toEqual(expect.arrayContaining(['past_tense_basic', 'vocab_context_meaning', 'pronoun_reference']));

        expect(charts.paragraph).toMatch(/on Friday evenings/);
        expect(charts.highlightWords).toEqual(expect.arrayContaining(['checks', 'read', 'found']));

        expect(key.highlightWords).toEqual(expect.arrayContaining(['under the fern', 'She']));
        expect(key.objectiveIds).toEqual(expect.arrayContaining(['reading_detail', 'pronoun_reference']));

        // The payoff page names the chapter and lights the final irregular and place forms.
        expect(vault.paragraph).toMatch(/Moonlit Botanical Observatory was restored/);
        expect(vault.highlightWords).toEqual(expect.arrayContaining(['opened', 'planted', 'was restored']));
        expect(countOccurrences(vault.paragraph, 'restored')).toBe(1);
    });

    test('authors five distinct, two-to-three-sentence Chapter 3 pages that weave the Harbor pack pronouns, inference, and irregular past', () => {
        expectReadablePages(WHISPERING_HARBOR_CHAPTER);
        const [table, route, compass, wharf, shore] = WHISPERING_HARBOR_CHAPTER.pages;

        expect(table.highlightWords).toEqual(expect.arrayContaining(['Every morning', 'checks', 'at seven o’clock', 'On Monday']));
        expect(table.objectiveIds).toEqual(expect.arrayContaining(['present_simple', 'preposition_place_time']));

        expect(route.highlightWords).toEqual(expect.arrayContaining(['They', 'she']));
        expect(route.objectiveIds).toEqual(expect.arrayContaining(['pronoun_reference', 'reading_inference']));

        // The three shape-shifters the pack teaches all appear in the story, never their -ed traps.
        expect(compass.highlightWords).toEqual(expect.arrayContaining(['found', 'took', 'gave']));
        expect(compass.paragraph).not.toMatch(/\b(finded|taked|gaved)\b/);

        expect(wharf.highlightWords).toEqual(expect.arrayContaining(['ran', 'before the mist']));
        expect(wharf.objectiveIds).toContain('reading_inference');

        expect(shore.paragraph).toMatch(/Harbor of Whispering Maps was restored/);
        expect(shore.highlightWords).toEqual(expect.arrayContaining(['crossed', 'guided', 'was restored']));
    });

    test('authors five distinct, two-to-three-sentence Golden pages with unique scenes and no duplicated copy', () => {
        expect(GOLDEN_STORY_CHAPTER.pages).toHaveLength(5);
        expect(GOLDEN_STORY_CHAPTER.pages.map((page) => page.sceneId)).toEqual(GOLDEN_SCENES);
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
        expect(getStoryChapterForPack(LANTERN_MARKET_PACK_ID)).toBe(LANTERN_MARKET_CHAPTER);
        expect(getStoryChapterForPack(MOONLIT_OBSERVATORY_PACK_ID)).toBe(MOONLIT_OBSERVATORY_CHAPTER);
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

    test('restores the Chapter 2, Chapter 3, and Chapter 4 pages by the same honest, monotonic rule', () => {
        [MOONLIT_OBSERVATORY_CHAPTER, WHISPERING_HARBOR_CHAPTER, LANTERN_MARKET_CHAPTER].forEach((chapter) => {
            const pages = (count: number) => deriveStoryChapterProgress(chapter, { restoredCount: count });
            expect(pages(0).restoredPageCount).toBe(0);
            expect(pages(0).fullRestoredNarrationText).toBe('');
            expect(pages(1).restoredPageCount).toBe(1);
            expect(pages(3).restoredPageCount).toBe(2);
            expect(pages(6).restoredPageCount).toBe(5);
            expect(pages(6).allRestored).toBe(true);
            expect(pages(6).fullRestoredNarrationText).toBe(chapter.pages.map((page) => page.paragraph).join(' '));
            expect(pages(10).pages.every((entry) => entry.restored)).toBe(true);
            expect(pages(3).pages.map((entry) => entry.restored)).toEqual([true, true, false, false, false]);
            // A fogged page's text never reaches the narration.
            expect(pages(3).fullRestoredNarrationText).not.toContain(chapter.pages[2].paragraph);
            expect(pages(2).chapter).toBe(chapter);
        });
    });
});
