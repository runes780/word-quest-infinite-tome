import { STORY_CHAPTERS } from './storyChapter';
import { STARTER_UNIT_PACKS } from './starterUnitPacks';
import { deriveTomeLibraryProgress, type TomeLibraryProgress } from './tomeLibraryProgress';
import { buildTomeAnthology, tomeChapterHasContent } from './tomeAnthology';
import { MAX_MY_PAGE_CHARS, type MyStoryPageEntry } from './tomeMyPages';
import type { LearningEvent } from '@/db/db';

const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);
/** The same guard the anthology copy keeps: no penalty vocabulary anywhere, substrings included. */
const SHAME_FREE = /wrong|fail|locked|punish/i;

/** `count` independent correct answers on the first `count` distinct practice families of chapter index `packIndex`. */
function solvedFamilies(packIndex: number, count: number): LearningEvent[] {
    const practice = STARTER_UNIT_PACKS[packIndex].pack.items.filter((item) => item.assessmentRole === 'practice');
    const seen = new Set<string>();
    const picked = practice.filter((item) => (seen.has(item.itemFamilyId) ? false : Boolean(seen.add(item.itemFamilyId)))).slice(0, count);
    expect(picked).toHaveLength(count);
    return picked.map((item, index) => ({
        eventType: 'answer' as const,
        source: 'battle' as const,
        timestamp: NOW - (count - index) * 60_000,
        result: 'correct' as const,
        skillTag: item.skillTag,
        learningObjectiveId: item.learningObjectiveId,
        itemFamilyId: item.itemFamilyId,
        contextId: item.contextId,
        assessmentRole: 'practice' as const,
        evidenceStrength: 'independent' as const,
        hintUsed: false,
        supportLevel: 1 as const
    }));
}

const page6 = (packId: string, text: string): MyStoryPageEntry => ({ packId, text, updatedAt: NOW });

function build(events: LearningEvent[] = [], myPages: Record<string, MyStoryPageEntry> = {}) {
    const libraryProgress = deriveTomeLibraryProgress({ events, myPages });
    return { libraryProgress, anthology: buildTomeAnthology({ libraryProgress, myPages }) };
}

/** Deep-freezes a plain structure, so any write the builder makes to its input throws. */
function deepFreeze<T>(value: T): T {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
        Object.freeze(value);
        Object.values(value as Record<string, unknown>).forEach(deepFreeze);
    }
    return value;
}

describe('tomeAnthology · My Living Tome Anthology (whole-book model)', () => {
    test('a brand-new desk is one honest, empty book: six chapters, 0 of 30 pages, nothing spoiled', () => {
        const { libraryProgress, anthology } = build();

        expect(anthology.chapters).toHaveLength(6);
        expect(anthology.chapters.map((chapter) => chapter.chapterNumber)).toEqual([1, 2, 3, 4, 5, 6]);
        expect(anthology.chapters.every((chapter) => chapter.pages.length === 0 && chapter.myPage === null && chapter.litPages === 0)).toBe(true);
        expect(anthology.chaptersWithContent).toEqual([]);
        expect(anthology.chaptersWithContentCount).toBe(0);
        expect(anthology.totalLitPages).toBe(0);
        expect(anthology.totalStoryPages).toBe(30);
        expect(anthology.authoredPagesCount).toBe(0);
        expect(anthology.hasContent).toBe(false);
        expect(libraryProgress.totalLitPages).toBe(0);

        // Spoiler guard: not one authored story sentence is present before it has been lit.
        const serialized = JSON.stringify(anthology);
        STORY_CHAPTERS.forEach((chapter) => {
            chapter.pages.forEach((page) => {
                expect(serialized).not.toContain(page.paragraph.slice(0, 24));
                expect(serialized).not.toContain(page.paragraphZh.slice(0, 8));
            });
        });
    });

    test('holds exactly the lit pages 1..litPages of each chapter, in reading order, and never a page still under mist', () => {
        // Chapter 1: two lit pages. Chapter 4: all five (six distinct solved families).
        const { anthology } = build([...solvedFamilies(0, 2), ...solvedFamilies(3, 6)]);

        const ch1 = anthology.chapters[0];
        expect(ch1.packId).toBe(STORY_CHAPTERS[0].packId);
        expect(ch1.litPages).toBe(2);
        expect(ch1.pages.map((page) => page.pageNumber)).toEqual([1, 2]);
        expect(ch1.pages[0]).toEqual({
            pageNumber: 1,
            bookPageNumber: 1,
            title: STORY_CHAPTERS[0].pages[0].title,
            titleZh: STORY_CHAPTERS[0].pages[0].titleZh,
            paragraph: STORY_CHAPTERS[0].pages[0].paragraph,
            sceneId: STORY_CHAPTERS[0].pages[0].sceneId,
            highlightWords: STORY_CHAPTERS[0].pages[0].highlightWords
        });
        expect(ch1.bookStartPage).toBe(1);
        expect(ch1.totalPages).toBe(5);
        expect(ch1.title).toBe('Lost Clockwork Library');
        expect(ch1.badge).toBe('Chapter 1');

        const ch4 = anthology.chapters[3];
        expect(ch4.litPages).toBe(5);
        expect(ch4.pages.map((page) => page.pageNumber)).toEqual([1, 2, 3, 4, 5]);
        // Chapter 4 is the fourth chapter, so its pages are book pages 16..20.
        expect(ch4.bookStartPage).toBe(16);
        expect(ch4.pages.map((page) => page.bookPageNumber)).toEqual([16, 17, 18, 19, 20]);

        // Untouched chapters keep their slot in the book with nothing to read.
        expect(anthology.chapters[1].pages).toEqual([]);
        expect(anthology.chaptersWithContent.map((chapter) => chapter.chapterNumber)).toEqual([1, 4]);
        expect(anthology.chaptersWithContentCount).toBe(2);
        expect(anthology.totalLitPages).toBe(7);
        expect(anthology.hasContent).toBe(true);

        // Spoiler guard: page 3 of Chapter 1 (not lit) is nowhere in the model; page 3 of Chapter 4 is.
        const serialized = JSON.stringify(anthology);
        expect(serialized).not.toContain(STORY_CHAPTERS[0].pages[2].paragraph);
        expect(serialized).not.toContain(STORY_CHAPTERS[0].pages[2].paragraphZh);
        expect(serialized).not.toContain(STORY_CHAPTERS[0].pages[2].title);
        expect(serialized).toContain(STORY_CHAPTERS[3].pages[2].paragraph);
    });

    test('adds the learner\'s own Page 6 after its chapter, counts it honestly, and treats it as content on its own', () => {
        const harbor = STORY_CHAPTERS[2].packId;
        const { anthology } = build(solvedFamilies(0, 2), {
            [harbor]: page6(harbor, 'Yesterday Kai found a brass compass under the dock.')
        });

        expect(anthology.chapters[0].myPage).toBeNull();
        expect(anthology.chapters[2].myPage).toEqual({ pageNumber: 6, text: 'Yesterday Kai found a brass compass under the dock.' });
        expect(anthology.chapters[2].litPages).toBe(0);
        expect(anthology.authoredPagesCount).toBe(1);
        // Chapter 3 has nothing lit yet, but the learner's own page is content in its own right.
        expect(anthology.chaptersWithContent.map((chapter) => chapter.chapterNumber)).toEqual([1, 3]);
        expect(anthology.chaptersWithContentCount).toBe(2);
        expect(anthology.totalLitPages).toBe(2);
        expect(tomeChapterHasContent(anthology.chapters[2])).toBe(true);
        expect(tomeChapterHasContent(anthology.chapters[1])).toBe(false);
    });

    test('reports honest totals that agree with the whole-book desk state across a mixed library', () => {
        const events = [...solvedFamilies(0, 6), ...solvedFamilies(1, 1), ...solvedFamilies(5, 3)];
        const myPages = {
            [STORY_CHAPTERS[0].packId]: page6(STORY_CHAPTERS[0].packId, 'Mia smiled beside the fountain.'),
            [STORY_CHAPTERS[5].packId]: page6(STORY_CHAPTERS[5].packId, 'Taro carried the letters in armfuls.'),
            [STORY_CHAPTERS[3].packId]: page6(STORY_CHAPTERS[3].packId, 'Hana lit the first lantern.')
        };
        const { libraryProgress, anthology } = build(events, myPages);

        // Five lit (six solved families) + one lit (one solved) + two lit (three solved families light two pages
        // on the shared curve): eight pages, exactly what the desk's whole-book state reports.
        expect(anthology.chapters.map((chapter) => chapter.litPages)).toEqual([5, 1, 0, 0, 0, 2]);
        expect(anthology.totalLitPages).toBe(8);
        expect(anthology.chapters.reduce((sum, chapter) => sum + chapter.pages.length, 0)).toBe(anthology.totalLitPages);
        expect(anthology.totalLitPages).toBe(libraryProgress.totalLitPages);
        expect(anthology.totalStoryPages).toBe(libraryProgress.totalStoryPages);
        expect(anthology.authoredPagesCount).toBe(3);
        expect(anthology.authoredPagesCount).toBe(libraryProgress.authoredMyPagesCount);
        // Lit: Chapters 1, 2, 6. Page 6: Chapters 1, 4, 6. Together that is four chapters with something to read (3 and 5 have neither).
        expect(anthology.chaptersWithContentCount).toBe(4);
        // Book page numbering stays contiguous over all 30 pages: chapter N starts at (N - 1) * 5 + 1.
        anthology.chapters.forEach((chapter, index) => {
            expect(chapter.bookStartPage).toBe(index * 5 + 1);
            chapter.pages.forEach((page) => expect(page.bookPageNumber).toBe(chapter.bookStartPage + page.pageNumber - 1));
        });
    });

    test('never carries a whole lit library\'s worth of penalty vocabulary or judgement labels', () => {
        const allEvents = STARTER_UNIT_PACKS.flatMap((_meta, packIndex) => solvedFamilies(packIndex, 6));
        const myPages = Object.fromEntries(STORY_CHAPTERS.map((chapter) => [chapter.packId, page6(chapter.packId, 'Every morning the little town wakes under a warm sky.')]));
        const { anthology } = build(allEvents, myPages);

        expect(anthology.totalLitPages).toBe(30);
        expect(anthology.chaptersWithContent).toHaveLength(6);
        expect(anthology.authoredPagesCount).toBe(6);

        const serialized = JSON.stringify(anthology);
        expect(serialized).not.toMatch(SHAME_FREE);
        // No judgement field and no identity field exists anywhere in the model.
        const keys = new Set<string>();
        const collectKeys = (value: unknown) => {
            if (!value || typeof value !== 'object') return;
            Object.entries(value).forEach(([key, child]) => {
                keys.add(key);
                collectKeys(child);
            });
        };
        collectKeys(anthology);
        expect(Array.from(keys).filter((key) => /score|grade|percent|percentile|rank|ability|mastery|level|xp|streak|name|email|phone|school|guardian|seat/i.test(key))).toEqual([]);
        expect(serialized).not.toMatch(/percentile|ability label|\bmastery\b|\bXP\b/i);
    });

    test('re-vets every Page 6 like the studio does: contact details are dropped, length is bounded, junk is ignored', () => {
        const golden = STORY_CHAPTERS[0].packId;
        const moonlit = STORY_CHAPTERS[1].packId;
        const harbor = STORY_CHAPTERS[2].packId;
        const lantern = STORY_CHAPTERS[3].packId;
        const { anthology } = build(solvedFamilies(0, 1), {
            [golden]: page6(golden, 'Write to kid@example.com and I will send the key.'),
            [moonlit]: page6(moonlit, `  ${'owl '.repeat(120).trim()}  `),
            [harbor]: page6(harbor, '   \n\t '),
            [lantern]: page6(lantern, 'The\u0000 lamp\u000B glows.\r\nIt glows.')
        });

        // An e-mail address never reaches the anthology; the chapter keeps only its lit page.
        expect(anthology.chapters[0].myPage).toBeNull();
        expect(anthology.chapters[0].pages).toHaveLength(1);
        // Over-long writing is bounded to the studio's own limit, trimmed, and single-spaced.
        expect(anthology.chapters[1].myPage?.text.length).toBeLessThanOrEqual(MAX_MY_PAGE_CHARS);
        expect(anthology.chapters[1].myPage?.text.length).toBeGreaterThan(MAX_MY_PAGE_CHARS - 10);
        expect(anthology.chapters[1].myPage?.text.startsWith('owl owl')).toBe(true);
        // Whitespace-only is nothing; control characters are replaced and line endings normalised.
        expect(anthology.chapters[2].myPage).toBeNull();
        expect(anthology.chapters[3].myPage?.text).toBe('The lamp glows.\nIt glows.');
        expect(anthology.authoredPagesCount).toBe(2);
        expect(JSON.stringify(anthology)).not.toContain('example.com');
    });

    test('ignores Page 6 entries that belong to no built-in chapter and tolerates a missing or malformed map', () => {
        const { anthology } = build([], { 'some-imported-custom-pack': page6('some-imported-custom-pack', 'A custom ending.') });
        expect(anthology.hasContent).toBe(false);
        expect(anthology.authoredPagesCount).toBe(0);
        expect(JSON.stringify(anthology)).not.toContain('custom ending');

        const libraryProgress = deriveTomeLibraryProgress({ events: [] });
        expect(buildTomeAnthology({ libraryProgress, myPages: null }).hasContent).toBe(false);
        expect(buildTomeAnthology({ libraryProgress, myPages: undefined }).chapters).toHaveLength(6);
    });

    test('clamps an out-of-range page count instead of inventing pages', () => {
        const libraryProgress = deriveTomeLibraryProgress({ events: [] });
        const tampered: TomeLibraryProgress = {
            ...libraryProgress,
            chapters: libraryProgress.chapters.map((chapter, index) => (index === 0 ? { ...chapter, litPages: 99 } : index === 1 ? { ...chapter, litPages: Number.NaN } : index === 2 ? { ...chapter, litPages: -3 } : chapter))
        };
        const anthology = buildTomeAnthology({ libraryProgress: tampered });
        expect(anthology.chapters[0].pages).toHaveLength(5);
        expect(anthology.chapters[0].litPages).toBe(5);
        expect(anthology.chapters[1].litPages).toBe(0);
        expect(anthology.chapters[1].pages).toEqual([]);
        expect(anthology.chapters[2].litPages).toBe(0);
    });

    test('is pure and read-only: frozen inputs survive untouched and two builds agree', () => {
        const events = [...solvedFamilies(0, 2), ...solvedFamilies(4, 1)];
        const myPages = { [STORY_CHAPTERS[4].packId]: page6(STORY_CHAPTERS[4].packId, 'Rowan opened the shutters.') };
        const libraryProgress = deepFreeze(deriveTomeLibraryProgress({ events, myPages }));
        deepFreeze(myPages);

        const first = buildTomeAnthology({ libraryProgress, myPages });
        const second = buildTomeAnthology({ libraryProgress, myPages });

        expect(first).toEqual(second);
        expect(first).not.toBe(second);
        expect(first.chapters[0].pages).not.toBe(libraryProgress.chapters[0].meta.pack.items);
        expect(myPages[STORY_CHAPTERS[4].packId].text).toBe('Rowan opened the shutters.');
    });
});
