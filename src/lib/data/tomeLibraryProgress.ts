import type { LearningEvent } from '@/db/db';
import { STARTER_UNIT_PACKS, type StarterPackMeta } from './starterUnitPacks';
import { getStoryChapterForPack, litPagesForCorrectCount } from './storyChapter';
import type { MyStoryPageEntry } from './tomeMyPages';

/**
 * Whole-Book Living Tome Library Progress · V6.4.
 *
 * Pure, read-only summary across all six built-in storybook chapters derived strictly from
 * local `learningEvents` and local seat-isolated Page 6 entries. Turns six individual unit
 * packs into one cohesive 30-page illustrated book without altering mastery, FSRS, or receipts.
 */

export type ChapterTomeStatus = 'unopened' | 'in-progress' | 'lit';

export interface ChapterTomeProgress {
    packId: string;
    chapterNumber: number;
    meta: StarterPackMeta;
    /** Number of story pages illuminated in this chapter (0..totalPages). */
    litPages: number;
    /** Total illustrated story pages in this chapter (5 for all built-in chapters). */
    totalPages: number;
    /** Distinct practice families in this chapter the learner has answered (right or wrong). */
    touchedFamilies: number;
    /** Total distinct practice families authored in this chapter. */
    totalPracticeFamilies: number;
    /** True once the learner has touched at least one item in this chapter. */
    started: boolean;
    /** True when the learner has written their own personal Page 6 for this chapter. */
    hasMyPage: boolean;
    /** True when the chapter has an unresolved miss or supported-only family waiting for calm revisit. */
    needsGentleRevisit: boolean;
    /** Timestamp of the most recent local event in this chapter, or null if unopened. */
    lastVisitedAt: number | null;
    status: ChapterTomeStatus;
}

export interface TomeLibraryProgress {
    chapters: ChapterTomeProgress[];
    byPackId: Record<string, ChapterTomeProgress>;
    totalLitPages: number;
    totalStoryPages: number;
    chaptersStarted: number;
    chaptersFullyLit: number;
    totalChapters: number;
    authoredMyPagesCount: number;
}

const INDEPENDENT_STRENGTHS: ReadonlySet<string> = new Set([
    'independent',
    'delayed-independent',
    'transfer-independent'
]);

/**
 * Derives per-chapter and whole-book storybook illumination from local `learningEvents`
 * and optional local Page 6 entries (`myPages`).
 */
export function deriveTomeLibraryProgress(input: {
    events?: readonly LearningEvent[] | null;
    myPages?: Readonly<Record<string, MyStoryPageEntry>> | null;
} = {}): TomeLibraryProgress {
    const events = Array.isArray(input.events) ? input.events : [];
    const myPages = input.myPages ?? {};

    // Index answer events once so chapter matching stays O(events + items).
    const answerEvents = events
        .filter((event) => event.eventType === 'answer')
        .sort((a, b) => a.timestamp - b.timestamp);

    const chapters: ChapterTomeProgress[] = STARTER_UNIT_PACKS.map((meta) => {
        const practiceItems = meta.pack.items.filter((item) => item.assessmentRole === 'practice');
        const chapterContexts = new Set(practiceItems.map((item) => item.contextId));
        const chapterFamilies = new Set(practiceItems.map((item) => item.itemFamilyId));
        const totalPracticeFamilies = chapterFamilies.size;
        const storyChapter = getStoryChapterForPack(meta.pack.packId);
        const totalPages = storyChapter?.pages.length ?? 5;

        // Match events belonging to this chapter: prefer exact `contextId`, fall back to
        // `itemFamilyId` only for legacy/synthetic events without a `contextId`.
        const ownEvents = answerEvents.filter((event) => {
            if (event.contextId) return chapterContexts.has(event.contextId);
            return Boolean(event.itemFamilyId && chapterFamilies.has(event.itemFamilyId));
        });

        const touchedFamilies = new Set<string>();
        const solvedFamilies = new Set<string>();
        const latestByFamily = new Map<string, LearningEvent>();
        let lastVisitedAt: number | null = null;

        for (const event of ownEvents) {
            const familyKey = event.itemFamilyId ?? event.contextId;
            if (familyKey) {
                touchedFamilies.add(familyKey);
                latestByFamily.set(familyKey, event);
                if (event.result === 'correct') {
                    solvedFamilies.add(familyKey);
                }
            }
            if (lastVisitedAt === null || event.timestamp > lastVisitedAt) {
                lastVisitedAt = event.timestamp;
            }
        }

        const hasMyPage = Boolean(myPages[meta.pack.packId]?.text?.trim());
        // One curve for every surface: the desk feeds the chapter's distinct solved practice families into the
        // same `litPagesForCorrectCount` mapping the session report uses, so five solved families read `4/5`
        // on the cover exactly as five correct answers read `4/5 pages restored` in the mission report
        // (and a sixth is what lights the last page on both).
        const litPages = litPagesForCorrectCount(totalPages, solvedFamilies.size);
        const started = touchedFamilies.size > 0 || hasMyPage;

        let needsGentleRevisit = false;
        for (const latest of latestByFamily.values()) {
            const isIndependent = Boolean(
                latest.result === 'correct' &&
                !latest.hintUsed &&
                latest.assessmentRole !== 'immediate-repair' &&
                typeof latest.evidenceStrength === 'string' &&
                INDEPENDENT_STRENGTHS.has(latest.evidenceStrength)
            );
            if (latest.result === 'wrong' || !isIndependent) {
                needsGentleRevisit = true;
                break;
            }
        }

        const status: ChapterTomeStatus = !started
            ? 'unopened'
            : litPages >= totalPages
                ? 'lit'
                : 'in-progress';

        return {
            packId: meta.pack.packId,
            chapterNumber: meta.chapterNumber,
            meta,
            litPages,
            totalPages,
            touchedFamilies: touchedFamilies.size,
            totalPracticeFamilies,
            started,
            hasMyPage,
            needsGentleRevisit,
            lastVisitedAt,
            status
        };
    });

    const byPackId: Record<string, ChapterTomeProgress> = {};
    for (const chapter of chapters) {
        byPackId[chapter.packId] = chapter;
    }

    return {
        chapters,
        byPackId,
        totalLitPages: chapters.reduce((sum, ch) => sum + ch.litPages, 0),
        totalStoryPages: chapters.reduce((sum, ch) => sum + ch.totalPages, 0),
        chaptersStarted: chapters.filter((ch) => ch.started).length,
        chaptersFullyLit: chapters.filter((ch) => ch.status === 'lit').length,
        totalChapters: chapters.length,
        authoredMyPagesCount: chapters.filter((ch) => ch.hasMyPage).length
    };
}
