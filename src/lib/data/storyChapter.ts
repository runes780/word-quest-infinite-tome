import type { LearningObjectiveId } from './learningObjectives';

/**
 * Storybook Chapter Registry · Pedagogy V2 / P07.
 *
 * The intrinsic, reading-for-pleasure payoff of a curriculum story pack. A chapter is a
 * static, reviewed, completely synthetic definition; the only runtime input is how many
 * answers a learner got right in the session that just finished. Everything here is pure:
 * no Dexie, no React, no network, and nothing feeds back into mastery, FSRS, rewards, or
 * receipts. Unrestored pages are never punitive; the UI only says the fog is still there.
 *
 * Adding a chapter (P11 and later) means appending one `StoryChapterDefinition` to
 * `STORY_CHAPTERS` and, if it needs new art, extending `StorySceneId` with its scene keys.
 */

/**
 * Illustration keys. A closed union on purpose: `StorySceneIllustration` keeps an
 * exhaustive `Record<StorySceneId, …>`, so a new scene without its inline SVG fails the
 * type check instead of rendering an empty frame.
 */
export type StorySceneId =
    | 'clock-gate'
    | 'brass-shelves'
    | 'glowing-owl'
    | 'silver-gear'
    | 'lantern-hall';

export interface StoryChapterPage {
    /** 1-based page number inside the chapter. */
    pageNumber: number;
    title: string;
    titleZh: string;
    /** Warm, upper-primary English, two or three sentences that use the pack's grammar and vocabulary naturally. */
    paragraph: string;
    /** Friendly Simplified Chinese translation for an optional peek. */
    paragraphZh: string;
    sceneId: StorySceneId;
    /** Practised words or phrases that occur verbatim in `paragraph` and get a gentle underline. */
    highlightWords: readonly string[];
    objectiveIds: readonly LearningObjectiveId[];
}

export interface StoryChapterDefinition {
    /** `ReviewedUnitPack.packId` this chapter is the payoff for. */
    packId: string;
    title: string;
    titleZh: string;
    subtitle: string;
    subtitleZh: string;
    pages: readonly StoryChapterPage[];
}

export interface StoryChapterProgress {
    chapter: StoryChapterDefinition;
    /** 0..`totalPages`, derived only from the session's correct-answer count. */
    restoredPageCount: number;
    totalPages: number;
    allRestored: boolean;
    pages: Array<{ page: StoryChapterPage; restored: boolean }>;
    /** The restored English paragraphs in reading order, ready for text-to-speech. Never includes a fogged page. */
    fullRestoredNarrationText: string;
}

/** Matches `GOLDEN_UNIT_PACK_ID` in `goldenUnitPack.ts`; a test pins the two together so the registry stays import-light. */
export const GOLDEN_STORY_PACK_ID = 'golden-lost-clockwork-library';

/**
 * Chapter 1 · "Lost Clockwork Library" (Golden Pack: past tense & story clues).
 *
 * Mia, Leo, and Ava restore the stuck clock. Page 1 plants the present-habit forms and the
 * clock-time preposition the pack's diagnostic items target; pages 2–5 carry the regular
 * and irregular past forms (`visited`, `went`, `saw`, `played`) and the place/time
 * prepositions (`beside the fountain`, `in June`) that the pack practises. Every name and
 * event is invented; nothing resembles a real student or classroom.
 */
export const GOLDEN_STORY_CHAPTER: StoryChapterDefinition = {
    packId: GOLDEN_STORY_PACK_ID,
    title: 'Lost Clockwork Library',
    titleZh: '失落的发条图书馆',
    subtitle: 'Chapter 1 · The Day the Clock Stopped',
    subtitleZh: '第一章 · 大钟停下的那一天',
    pages: [
        {
            pageNumber: 1,
            title: 'The Stuck Clock Gate',
            titleZh: '卡住的时钟大门',
            paragraph: 'At nine o’clock the sun climbs over the little town, and Mia walks to the library as she does every morning. On the stone steps, Ava reads a map, because she reads a new map every Monday. Behind them, the tall clock gate is stuck, and its big hands do not move.',
            paragraphZh: '九点钟，太阳爬上小镇的上空，米娅像每天早晨一样走路去图书馆。石阶上，艾娃正在看一张地图，因为她每周一都会读一张新地图。她们身后的高高的时钟大门卡住了，大大的指针一动也不动。',
            sceneId: 'clock-gate',
            highlightWords: ['At nine o’clock', 'walks', 'every morning', 'reads', 'every Monday'],
            objectiveIds: ['present_simple', 'preposition_place_time']
        },
        {
            pageNumber: 2,
            title: 'The Brass Shelves',
            titleZh: '黄铜书架',
            paragraph: 'Yesterday Mia visited the clockwork library and went up the clock tower stairs. Brass shelves lined the walls, and hundreds of little gears sat quiet under soft grey dust. She touched one shelf, and a tiny cog gave a sleepy click.',
            paragraphZh: '昨天，米娅参观了发条图书馆，走上了钟楼的楼梯。黄铜书架沿着墙壁排开，成百上千的小齿轮安静地躺在柔软的灰色尘埃下。她轻轻碰了碰一个书架，一枚小齿轮发出了困倦的咔嗒声。',
            sceneId: 'brass-shelves',
            highlightWords: ['Yesterday', 'visited', 'went'],
            objectiveIds: ['past_tense_basic', 'vocab_context_meaning']
        },
        {
            pageNumber: 3,
            title: 'The Glowing Owl',
            titleZh: '发光的猫头鹰',
            paragraph: 'Last night Leo saw a glowing owl near the brass shelves, and its golden eyes blinked like little lanterns. He played chess with Ava at a small round table while the owl watched every move. When Leo laughed, the owl spread its wings and flew up to the great clock.',
            paragraphZh: '昨晚，利奥在黄铜书架附近看见了一只发光的猫头鹰，它金色的眼睛像小灯笼一样眨呀眨。他和艾娃在一张小圆桌旁下棋，猫头鹰看着每一步棋。利奥笑起来的时候，猫头鹰展开翅膀，飞到了大钟上。',
            sceneId: 'glowing-owl',
            highlightWords: ['Last night', 'saw', 'near the brass shelves', 'played'],
            objectiveIds: ['past_tense_basic', 'preposition_place_time', 'reading_detail']
        },
        {
            pageNumber: 4,
            title: 'The Silver Gear',
            titleZh: '银色齿轮',
            paragraph: 'In the morning Ava found a silver gear beside the fountain, and she put it carefully in her pocket. She knew the great clock needed it, because the clock chimes loudest in June, when Mia has her birthday. “This little gear belongs to the tower,” Ava said with a smile.',
            paragraphZh: '早晨，艾娃在喷泉旁边发现了一枚银色的齿轮，她小心地把它放进口袋。她知道大钟需要它，因为大钟在六月敲得最响，那正是米娅过生日的时候。“这枚小齿轮属于钟楼，”艾娃笑着说。',
            sceneId: 'silver-gear',
            highlightWords: ['beside the fountain', 'she', 'in June'],
            objectiveIds: ['past_tense_basic', 'pronoun_reference', 'preposition_place_time']
        },
        {
            pageNumber: 5,
            title: 'The Lantern Hall',
            titleZh: '灯笼大厅',
            paragraph: 'Even though a grey sky crept over the town and Ava packed an umbrella, the clockwork lanterns glowed bright again. The great clock chimed nine o’clock, and every page in the library whispered its story. The Lost Clockwork Library was restored, and the Infinite Tome was safe.',
            paragraphZh: '尽管灰蒙蒙的天空悄悄笼罩了小镇，艾娃也带上了雨伞，发条灯笼却再次亮了起来。大钟敲响九点，图书馆里的每一页都轻声讲述着自己的故事。失落的发条图书馆修复好了，无限之书安然无恙。',
            sceneId: 'lantern-hall',
            highlightWords: ['grey sky', 'umbrella', 'restored'],
            objectiveIds: ['past_tense_basic', 'reading_inference', 'vocab_context_meaning']
        }
    ]
};

export const STORY_CHAPTERS: readonly StoryChapterDefinition[] = [GOLDEN_STORY_CHAPTER];

export function getStoryChapterForPack(packId?: string | null): StoryChapterDefinition | undefined {
    if (!packId) return undefined;
    return STORY_CHAPTERS.find((chapter) => chapter.packId === packId);
}

/** One more correct answer than there are pages lights the whole chapter (a 6–10 item session reaches every page). */
function restoredPageCountFor(totalPages: number, restoredCount: number): number {
    if (Number.isNaN(restoredCount) || restoredCount <= 0) return 0;
    if (totalPages <= 0) return 0;
    if (restoredCount >= totalPages + 1) return totalPages;
    return Math.min(totalPages, Math.max(1, Math.ceil(restoredCount / 1.5)));
}

/**
 * Honest, deterministic, monotonic page restoration from a correct-answer count.
 *
 * For a five-page chapter: 0 → 0 pages, 1 → 1, 2 → 2, 3 → 2, 4 → 3, 5 → 4, 6 or more → all 5.
 * A wrong answer never removes a page, and nothing is ever rounded up for free: zero correct
 * answers means every page stays fogged.
 */
export function deriveStoryChapterProgress(
    chapter: StoryChapterDefinition,
    input: { restoredCount: number }
): StoryChapterProgress {
    const totalPages = chapter.pages.length;
    const count = Number.isFinite(input.restoredCount) ? Math.floor(input.restoredCount) : input.restoredCount;
    const restoredPageCount = restoredPageCountFor(totalPages, count);
    const pages = chapter.pages.map((page, index) => ({ page, restored: index < restoredPageCount }));
    return {
        chapter,
        restoredPageCount,
        totalPages,
        allRestored: totalPages > 0 && restoredPageCount >= totalPages,
        pages,
        fullRestoredNarrationText: chapter.pages
            .slice(0, restoredPageCount)
            .map((page) => page.paragraph)
            .join(' ')
    };
}
