import type { LearningEvent } from '@/db/db';
import { STARTER_UNIT_PACKS, type StarterPackMeta } from './starterUnitPacks';
import { getStoryChapterForPack, type StorySceneId } from './storyChapter';
import type { MemoryEchoLaunch } from './retentionProbeResolver';
import type { MyStoryPageEntry } from './tomeMyPages';
import { deriveTomeLibraryProgress, type TomeLibraryProgress } from './tomeLibraryProgress';

/**
 * Living Tome Continuity Engine · V6.1 + V6.4.
 *
 * Pure derivation over local learning events, due Memory Echoes, and local Page 6 entries
 * that gives the learner ONE calm, Duolingo-clear primary next step narrated by Lumi —
 * without jargon, without streak guilt, and without touching mastery or AI boundaries.
 */

export type TomeContinuationKind = 'memory-echo' | 'story-chapter';

export interface TomeContinuationSuggestion {
    kind: TomeContinuationKind;
    chapter: StarterPackMeta;
    sceneId: StorySceneId;
    /** Number of distinct chapters the learner has already visited on this seat. */
    chaptersStartedCount: number;
    /** Total built-in chapters on the ladder (6). */
    totalChapters: number;
    /** Whole-book illumination snapshot (0..30 story pages + 0..6 personal Page 6 endings). */
    libraryProgress: TomeLibraryProgress;
    /** Warm, jargon-free Lumi greeting in both languages. */
    lumiLine: {
        en: string;
        zh: string;
    };
    /** Calm primary action label in both languages. */
    ctaLabel: {
        en: string;
        zh: string;
    };
    /** Present when `kind === 'memory-echo'` so the desk can launch the exact zero-AI echo sitting. */
    memoryEcho?: MemoryEchoLaunch;
}

function coverSceneFor(meta: StarterPackMeta): StorySceneId {
    const chapter = getStoryChapterForPack(meta.pack.packId);
    return chapter?.pages[0]?.sceneId ?? 'clock-gate';
}

/**
 * Picks the single calm next story step for this seat:
 *  1. If a 24h / 7d Memory Echo is due, invite the learner back to lift the returning mist.
 *  2. On a fresh desk, welcome the learner into Chapter 1 cleanly.
 *  3. Otherwise, pick the earliest chapter on the 6-chapter ladder that still has unvisited
 *     story families (< 3 touched).
 *  4. Once all 6 chapters have been explored, gently invite an adaptive revisit of the chapter
 *     that still has unresolved mist (`needsGentleRevisit`), or the chapter visited longest ago.
 */
export function buildTomeContinuation(input: {
    events: readonly LearningEvent[];
    memoryEcho: MemoryEchoLaunch | null;
    myPages?: Readonly<Record<string, MyStoryPageEntry>> | null;
}): TomeContinuationSuggestion {
    const libraryProgress = deriveTomeLibraryProgress({
        events: input.events,
        myPages: input.myPages
    });
    const totalChapters = libraryProgress.totalChapters;
    const chaptersStartedCount = libraryProgress.chaptersStarted;

    if (input.memoryEcho && Array.isArray(input.memoryEcho.monsters) && input.memoryEcho.monsters.length > 0) {
        const echoCount = input.memoryEcho.monsters.length;
        const firstChapter = STARTER_UNIT_PACKS.find((meta) =>
            input.memoryEcho?.monsters.some((monster) => {
                const prov = monster as { contentPackId?: string; packId?: string };
                return prov.contentPackId === meta.pack.packId || prov.packId === meta.pack.packId;
            })
        ) ?? STARTER_UNIT_PACKS[0];

        return {
            kind: 'memory-echo',
            chapter: firstChapter,
            sceneId: coverSceneFor(firstChapter),
            chaptersStartedCount,
            totalChapters,
            libraryProgress,
            memoryEcho: input.memoryEcho,
            lumiLine: {
                en: `A gentle mist drifted back over ${echoCount} ${echoCount === 1 ? 'page' : 'pages'} in ${firstChapter.shortTitle}. Ready to make ${echoCount === 1 ? 'it' : 'them'} glow again?`,
                zh: `《${firstChapter.shortTitleZh}》里有 ${echoCount} 页又泛起了薄雾。要不要轻点几下，让它们重新亮起来？`
            },
            ctaLabel: {
                en: `Lift Mist (${echoCount} ${echoCount === 1 ? 'Page' : 'Pages'})`,
                zh: `驱散薄雾（${echoCount} 页）`
            }
        };
    }

    // Fresh learner desk: welcome into Chapter 1 cleanly.
    if (chaptersStartedCount === 0) {
        const first = STARTER_UNIT_PACKS[0];
        return {
            kind: 'story-chapter',
            chapter: first,
            sceneId: coverSceneFor(first),
            chaptersStartedCount: 0,
            totalChapters,
            libraryProgress,
            lumiLine: {
                en: `Welcome to the Infinite Tome. Open Chapter 1 — ${first.shortTitle} — and help Mia lift the mist page by page.`,
                zh: `欢迎翻开无限典籍。从第一章《${first.shortTitleZh}》开始，和米娅一起一页页驱散迷雾吧。`
            },
            ctaLabel: {
                en: `Open ${first.badge}`,
                zh: `翻开${first.badgeZh}`
            }
        };
    }

    // Returning learner: continue the earliest chapter that still has fresh story families to explore.
    const nextUnfinished = libraryProgress.chapters.find(
        (entry) => entry.touchedFamilies < Math.min(3, entry.totalPracticeFamilies)
    );

    if (nextUnfinished) {
        const target = nextUnfinished.meta;
        const isInProgress = nextUnfinished.touchedFamilies > 0;
        return {
            kind: 'story-chapter',
            chapter: target,
            sceneId: coverSceneFor(target),
            chaptersStartedCount,
            totalChapters,
            libraryProgress,
            lumiLine: {
                en: isInProgress
                    ? `Welcome back! More pages in ${target.shortTitle} are waiting for your lantern light.`
                    : `You explored ${chaptersStartedCount} of ${totalChapters} chapters. Ready to open ${target.badge} · ${target.shortTitle}?`,
                zh: isInProgress
                    ? `欢迎回来！《${target.shortTitleZh}》里还有几页正等着你点亮灯笼。`
                    : `你已经探索了 ${chaptersStartedCount}/${totalChapters} 章。准备好翻开${target.badgeZh}《${target.shortTitleZh}》了吗？`
            },
            ctaLabel: {
                en: isInProgress ? `Continue ${target.badge}` : `Open ${target.badge}`,
                zh: isInProgress ? `继续${target.badgeZh}` : `翻开${target.badgeZh}`
            }
        };
    }

    // All 6 chapters explored: gently invite an adaptive revisit (unresolved mist first, else oldest visit).
    const revisitCandidate =
        libraryProgress.chapters.find((entry) => entry.needsGentleRevisit) ??
        [...libraryProgress.chapters].sort(
            (a, b) => (a.lastVisitedAt ?? 0) - (b.lastVisitedAt ?? 0)
        )[0];
    const target = revisitCandidate.meta;

    return {
        kind: 'story-chapter',
        chapter: target,
        sceneId: coverSceneFor(target),
        chaptersStartedCount,
        totalChapters,
        libraryProgress,
        lumiLine: {
            en: revisitCandidate.needsGentleRevisit
                ? `All ${totalChapters} chapters are glowing! Want a calm revisit to ${target.shortTitle} to polish its trickier pages?`
                : `All ${totalChapters} chapters are open in your tome! Revisit ${target.shortTitle} anytime for a fresh adaptive reading.`,
            zh: revisitCandidate.needsGentleRevisit
                ? `全部 ${totalChapters} 章都已点亮！要不要轻松重访《${target.shortTitleZh}》，把还有点薄雾的书页擦亮？`
                : `全部 ${totalChapters} 章都已经在你的典籍里展开啦！随时可以重访《${target.shortTitleZh}》，体验自适应重读。`
        },
        ctaLabel: {
            en: `Revisit ${target.badge}`,
            zh: `重访${target.badgeZh}`
        }
    };
}
