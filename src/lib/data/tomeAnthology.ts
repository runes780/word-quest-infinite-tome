import type { StorySceneId } from './storyChapter';
import { getStoryChapterForPack } from './storyChapter';
import type { ChapterTomeProgress, TomeLibraryProgress } from './tomeLibraryProgress';
import { containsPersonalContact, sanitizeMyPageText, type MyStoryPageEntry } from './tomeMyPages';

/**
 * "My Living Tome Anthology" · whole-book model.
 *
 * Assembles the six built-in chapters into ONE unified book that contains only what the learner has
 * actually restored (pages `1..litPages` of a chapter) or written themselves (their optional Page 6).
 * A page still under mist never enters this model, so no viewer or printout built from it can spoil a
 * story that has not been earned yet.
 *
 * Boundaries: pure and read-only. It reads nothing (no Dexie, no `localStorage`, no clock, no network),
 * writes nothing, and never feeds mastery, FSRS, rewards, or receipts. It carries no student name, no
 * score, grade, percentile, or ability label: only authored story text, the learner's own optional
 * sentence, and honest counts. The Page 6 text is re-bounded and re-checked for personal contact
 * details here, so a tampered store cannot put either into a keepsake.
 */

export interface TomeAnthologyPage {
    /** 1-based page number inside its chapter (1..5). */
    pageNumber: number;
    /** The same page's position in the whole book (1..30). */
    bookPageNumber: number;
    title: string;
    titleZh: string;
    /** The restored English story text. Only lit pages are ever copied here. */
    paragraph: string;
    sceneId: StorySceneId;
    /** Practised words that occur verbatim in `paragraph`; viewers underline them. */
    highlightWords: readonly string[];
}

/** The learner's own optional ending for a chapter, as inscribed on Page 6. */
export interface TomeAnthologyMyPage {
    pageNumber: 6;
    text: string;
}

export interface TomeAnthologyChapter {
    packId: string;
    chapterNumber: number;
    badge: string;
    badgeZh: string;
    title: string;
    titleZh: string;
    subtitle: string;
    subtitleZh: string;
    /** Whole-book page number of this chapter's first page (1, 6, 11, 16, 21, 26). */
    bookStartPage: number;
    totalPages: number;
    litPages: number;
    /** Exactly the restored pages, in reading order. Never a page that is still under mist. */
    pages: readonly TomeAnthologyPage[];
    myPage: TomeAnthologyMyPage | null;
}

export interface TomeAnthology {
    /** Every built-in chapter in book order, each holding only what the learner restored or wrote. */
    chapters: readonly TomeAnthologyChapter[];
    /** The chapters that hold something to read or print (a lit page or a Page 6), in book order. */
    chaptersWithContent: readonly TomeAnthologyChapter[];
    /** Restored story pages that are actually present in this model. */
    totalLitPages: number;
    /** Every illustrated story page in the book (30). */
    totalStoryPages: number;
    /** Chapters with an inscribed Page 6. */
    authoredPagesCount: number;
    chaptersWithContentCount: number;
    /** True when there is anything at all to read or print. */
    hasContent: boolean;
}

/** The one definition of "there is something of the learner's in this chapter" that every count shares. */
export function tomeChapterHasContent(chapter: Pick<TomeAnthologyChapter, 'pages' | 'myPage'>): boolean {
    return chapter.pages.length > 0 || chapter.myPage !== null;
}

/** Re-bounds and re-vets one stored Page 6 entry; anything that is not a clean short sentence is dropped. */
function readMyPage(entry: MyStoryPageEntry | undefined): TomeAnthologyMyPage | null {
    if (!entry || typeof entry.text !== 'string') return null;
    const text = sanitizeMyPageText(entry.text);
    if (!text || containsPersonalContact(text)) return null;
    return { pageNumber: 6, text };
}

function clampInteger(value: unknown, min: number, max: number): number {
    const parsed = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(parsed)) return min;
    return Math.min(max, Math.max(min, Math.floor(parsed)));
}

/**
 * Builds the whole-book anthology from the desk's whole-book illumination state and the seat's Page 6
 * entries. Pages come straight from the reviewed chapter definitions, sliced to `1..litPages`.
 */
export function buildTomeAnthology(input: {
    libraryProgress: TomeLibraryProgress;
    myPages?: Readonly<Record<string, MyStoryPageEntry>> | null;
}): TomeAnthology {
    const progress = input?.libraryProgress;
    const sourceChapters: readonly ChapterTomeProgress[] = Array.isArray(progress?.chapters) ? progress.chapters : [];
    const myPages = input?.myPages && typeof input.myPages === 'object' ? input.myPages : {};

    let bookCursor = 1;
    const chapters: TomeAnthologyChapter[] = sourceChapters.map((chapterProgress) => {
        const definition = getStoryChapterForPack(chapterProgress.packId);
        const totalPages = definition?.pages.length ?? 0;
        const litPages = clampInteger(chapterProgress.litPages, 0, totalPages);
        const bookStartPage = bookCursor;
        bookCursor += totalPages;

        const pages: TomeAnthologyPage[] = (definition?.pages ?? []).slice(0, litPages).map((page) => ({
            pageNumber: page.pageNumber,
            bookPageNumber: bookStartPage + (page.pageNumber - 1),
            title: page.title,
            titleZh: page.titleZh,
            paragraph: page.paragraph,
            sceneId: page.sceneId,
            highlightWords: page.highlightWords
        }));

        const meta = chapterProgress.meta;
        return {
            packId: chapterProgress.packId,
            chapterNumber: chapterProgress.chapterNumber,
            badge: meta?.badge ?? `Chapter ${chapterProgress.chapterNumber}`,
            badgeZh: meta?.badgeZh ?? `第 ${chapterProgress.chapterNumber} 章`,
            title: definition?.title ?? meta?.shortTitle ?? chapterProgress.packId,
            titleZh: definition?.titleZh ?? meta?.shortTitleZh ?? chapterProgress.packId,
            subtitle: definition?.subtitle ?? '',
            subtitleZh: definition?.subtitleZh ?? '',
            bookStartPage,
            totalPages,
            litPages,
            pages,
            myPage: readMyPage(myPages[chapterProgress.packId])
        };
    });

    const chaptersWithContent = chapters.filter(tomeChapterHasContent);
    const totalLitPages = chapters.reduce((sum, chapter) => sum + chapter.pages.length, 0);

    return {
        chapters,
        chaptersWithContent,
        totalLitPages,
        // Counted from the same chapter totals the book page numbering uses, so the two can never disagree.
        totalStoryPages: chapters.reduce((sum, chapter) => sum + chapter.totalPages, 0),
        authoredPagesCount: chapters.filter((chapter) => chapter.myPage !== null).length,
        chaptersWithContentCount: chaptersWithContent.length,
        hasContent: chaptersWithContent.length > 0
    };
}
