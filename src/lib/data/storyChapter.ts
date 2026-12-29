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
    | 'lantern-hall'
    // Chapter 2 · Moonlit Botanical Observatory (P11)
    | 'moonlit-dome'
    | 'moon-blooms'
    | 'star-charts'
    | 'glass-key'
    | 'seed-vault'
    // Chapter 3 · Harbor of Whispering Maps (P11)
    | 'map-table'
    | 'whisper-route'
    | 'brass-compass'
    | 'mist-wharf'
    | 'ferry-dawn'
    // Chapter 4 · Lantern Market of Irregular Verbs (V3 / Q02)
    | 'lantern-arch'
    | 'ink-stall'
    | 'tea-stall'
    | 'ribbon-bridge'
    | 'midnight-glow'
    // Chapter 5 · Cloudbridge Weather Station (Classroom Ecosystem V4 / R05, Bridge Track)
    | 'cloud-bridge'
    | 'wind-vane'
    | 'barometer-wall'
    | 'signal-kite'
    | 'rainbow-ridge'
    // Chapter 6 · Archive of Forgotten Letters (Classroom Ecosystem V4 / R05, Bridge Track)
    | 'brass-mailbox'
    | 'wax-seal'
    | 'timetable-desk'
    | 'ink-postcards'
    | 'harbor-post';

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
/** Matches `MOONLIT_OBSERVATORY_PACK_ID` in `starterUnitPacks.ts` (pinned by a test). */
export const MOONLIT_OBSERVATORY_STORY_PACK_ID = 'starter-moonlit-observatory';
/** Matches `WHISPERING_HARBOR_PACK_ID` in `starterUnitPacks.ts` (pinned by a test). */
export const WHISPERING_HARBOR_STORY_PACK_ID = 'starter-whispering-harbor';
/** Matches `LANTERN_MARKET_PACK_ID` in `starterUnitPacks.ts` (pinned by a test). */
export const LANTERN_MARKET_STORY_PACK_ID = 'starter-lantern-market';
/** Matches `CLOUDBRIDGE_WEATHER_PACK_ID` in `cloudbridgeWeatherPack.ts` (pinned by a test). */
export const CLOUDBRIDGE_WEATHER_STORY_PACK_ID = 'starter-cloudbridge-weather';
/** Matches `FORGOTTEN_LETTERS_PACK_ID` in `forgottenLettersPack.ts` (pinned by a test). */
export const FORGOTTEN_LETTERS_STORY_PACK_ID = 'starter-forgotten-letters';

/**
 * Chapter 1 · "Lost Clockwork Library" (Golden Pack: past tense & story clues).
 *
 * Mia, Leo, and Ava restore the stuck clock. Page 1 plants the present-habit forms and the
 * clock-time preposition the pack's diagnostic items target; page 2 opens the past forms
 * (`visited`, `went`) beside the library vocabulary (`dust`, `cog`) its context items look for; pages
 * 3–5 carry the other regular and irregular past forms (`saw`, `played`) and the place/time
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
            highlightWords: ['Yesterday', 'visited', 'went', 'dust', 'cog'],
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
            paragraph: 'In the morning Ava found a silver gear beside the fountain, and she put it carefully in her pocket. She knew the great clock needed the gear before the town festival in June, when the tower chimes loudest. “This little gear belongs to the tower,” Ava said with a smile.',
            paragraphZh: '早晨，艾娃在喷泉旁边发现了一枚银色的齿轮，她小心地把它放进口袋。她知道，在六月小镇的节日到来之前，大钟需要这枚齿轮，因为每到那时，钟楼都会敲得最响。“这枚小齿轮属于钟楼，”艾娃笑着说。',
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

/**
 * Chapter 2 · "Moonlit Botanical Observatory" (Moonlit Pack: routines, prepositions & clues).
 *
 * Nora and Sam tend the moon-blooms. Page 1 plants the third-person -s routines (`waters`, `opens`,
 * `checks`) and the clock-time preposition the pack's diagnostic items target; page 2 carries the
 * vocabulary (`dew`) and the month preposition; page 3 the day preposition and the regular past
 * (`read`, `found`); page 4 the place preposition (`under the fern`) and a pronoun to resolve; and
 * page 5 the restored payoff (`opened`, `planted`, `was restored`). Every name and event is invented.
 */
export const MOONLIT_OBSERVATORY_CHAPTER: StoryChapterDefinition = {
    packId: MOONLIT_OBSERVATORY_STORY_PACK_ID,
    title: 'Moonlit Botanical Observatory',
    titleZh: '月光植物天文台',
    subtitle: 'Chapter 2 · The Glass Key under the Fern',
    subtitleZh: '第二章 · 蕨叶下的玻璃钥匙',
    pages: [
        {
            pageNumber: 1,
            title: 'The Glasshouse at Six O’clock',
            titleZh: '六点钟的温室',
            paragraph: 'At six o’clock the moon rises over the little town, and the glasshouse opens its silver doors. Nora waters the moon-blooms every evening, and they open only under the moonlight. Sam checks the star charts every Friday, because the stars tell him when the blooms will glow.',
            paragraphZh: '六点钟，月亮爬上小镇的上空，温室打开了银色的大门。诺拉每天傍晚给月光花浇水，它们只在月光下开放。山姆每周五检查星图，因为星星会告诉他花朵什么时候发光。',
            sceneId: 'moonlit-dome',
            highlightWords: ['At six o’clock', 'opens', 'waters', 'every evening', 'checks', 'every Friday'],
            objectiveIds: ['present_simple', 'preposition_place_time']
        },
        {
            pageNumber: 2,
            title: 'The Moon-Blooms',
            titleZh: '月光花',
            paragraph: 'The moon-blooms opened in June, and their silver petals glittered like small stars. A cold dew covered every leaf at dawn, and Nora smiled at the faint glow. “They only bloom under the moonlight,” she said gently.',
            paragraphZh: '六月，月光花开放了，银色的花瓣像小星星一样闪闪发光。黎明时，清凉的露水覆盖了每一片叶子，诺拉对着微光微笑。“它们只在月光下开放，”她轻声说。',
            sceneId: 'moon-blooms',
            highlightWords: ['opened', 'in June', 'dew', 'under the moonlight', 'she'],
            objectiveIds: ['past_tense_basic', 'preposition_place_time', 'vocab_context_meaning', 'pronoun_reference']
        },
        {
            pageNumber: 3,
            title: 'The Star Charts',
            titleZh: '星图',
            paragraph: 'Sam checks the star charts on Friday evenings, and one Friday the seventh star glowed green. He read the chart twice and found a tiny drawing of a fern in one corner, as if the chart were a map of the glasshouse.',
            paragraphZh: '山姆每周五晚上检查星图，有一个星期五，第七颗星星发出了绿光。他把星图读了两遍，在一个角落发现了一幅小小的蕨叶图，仿佛这张星图就是温室的地图。',
            sceneId: 'star-charts',
            highlightWords: ['checks', 'on Friday', 'read', 'found', 'in one corner'],
            objectiveIds: ['present_simple', 'preposition_place_time', 'past_tense_basic']
        },
        {
            pageNumber: 4,
            title: 'The Glass Key under the Fern',
            titleZh: '蕨叶下的玻璃钥匙',
            paragraph: 'At dawn Nora read the plant labels one by one, and under the fern lay a small glass key. She lifted it into the moonlight, and it gleamed like a tiny star. “The chart was right,” she whispered, smiling.',
            paragraphZh: '黎明时，诺拉逐一读着植物标签，蕨叶下面躺着一把小小的玻璃钥匙。她把它举到月光下，它像一颗小星星一样闪闪发光。“星图是对的，”她微笑着轻声说。',
            sceneId: 'glass-key',
            highlightWords: ['At dawn', 'under the fern', 'She'],
            objectiveIds: ['reading_detail', 'pronoun_reference', 'preposition_place_time']
        },
        {
            pageNumber: 5,
            title: 'The Seed Vault',
            titleZh: '种子库',
            paragraph: 'The glass key opened an old seed vault behind the dome, and inside were seeds from every moon-bloom that had ever grown there. Nora planted them the next morning, while Sam hung the star chart above the door. The Moonlit Botanical Observatory was restored, and the little town slept under a sky full of stars.',
            paragraphZh: '玻璃钥匙打开了穹顶后面一座古老的种子库，里面藏着这里生长过的每一种月光花的种子。第二天早晨，诺拉把种子种下，山姆则把星图挂在门上。月光植物天文台修复好了，小镇在满天星光下安然入睡。',
            sceneId: 'seed-vault',
            highlightWords: ['opened', 'planted', 'behind the dome', 'above the door', 'was restored', 'under a sky full of stars'],
            objectiveIds: ['past_tense_basic', 'preposition_place_time', 'vocab_context_meaning']
        }
    ]
};

/**
 * Chapter 3 · "Harbor of Whispering Maps" (Harbor Pack: pronouns, inference & irregular past).
 *
 * Kai and Lin decode the whispering harbor maps. Page 1 plants the routine (`checks`) and the
 * clock-time preposition; page 2 resolves `They` / `she` and infers a route; page 3 carries the
 * irregular past (`found`, `took`, `gave`) with the place prepositions; page 4 infers the hurry before
 * the mist; and page 5 is the restored payoff (`crossed`, `guided`, `was restored`). Every name and
 * event is invented; nothing resembles a real student, sailor, or classroom.
 */
export const WHISPERING_HARBOR_CHAPTER: StoryChapterDefinition = {
    packId: WHISPERING_HARBOR_STORY_PACK_ID,
    title: 'Harbor of Whispering Maps',
    titleZh: '低语海港地图集',
    subtitle: 'Chapter 3 · The Brass Compass before the Mist',
    subtitleZh: '第三章 · 雾前寻回的黄铜指南针',
    pages: [
        {
            pageNumber: 1,
            title: 'The Map Table',
            titleZh: '地图桌',
            paragraph: 'Every morning Lin checks the tide table, and Kai studies the harbor maps at seven o’clock. The maps whisper when the wind blows, and only careful readers hear them. On Monday the oldest map hummed the loudest, so they spread it on the table.',
            paragraphZh: '每天早晨，琳查看潮汐表，凯在七点钟研究海港地图。刮风的时候，地图会低语，只有细心的读者才听得见。星期一，最旧的那张地图哼得最响，于是他们把它摊在桌上。',
            sceneId: 'map-table',
            highlightWords: ['Every morning', 'checks', 'at seven o’clock', 'On Monday', 'on the table'],
            objectiveIds: ['present_simple', 'preposition_place_time']
        },
        {
            pageNumber: 2,
            title: 'The Whispering Route',
            titleZh: '低语的路线',
            paragraph: 'Kai and Lin studied the whispering map. They traced the route with their fingers until a red line glowed between the dock and the lighthouse. “It points to the dock,” said Lin, and Kai saw that she was right.',
            paragraphZh: '凯和琳研究着低语地图。他们用手指描着路线，直到一条红线在码头和灯塔之间亮起。“它指向码头，”琳说，凯发现她说得对。',
            sceneId: 'whisper-route',
            highlightWords: ['They', 'between the dock and the lighthouse', 'she'],
            objectiveIds: ['pronoun_reference', 'reading_inference']
        },
        {
            pageNumber: 3,
            title: 'The Brass Compass',
            titleZh: '黄铜指南针',
            paragraph: 'Yesterday Kai found the brass compass inside an old tin under the dock, and its needle pointed toward the lighthouse. He took it to Lin, and she held it up to the lamp. The old sailor gave them one warning: the ferry leaves before the mist rolls in.',
            paragraphZh: '昨天，凯在码头下的一只旧铁盒里找到了黄铜指南针，指针指向灯塔。他把它拿给琳，琳把它举到灯前。老水手给了他们一句叮嘱：渡船在雾涌进来之前起航。',
            sceneId: 'brass-compass',
            highlightWords: ['Yesterday', 'found', 'under the dock', 'took', 'gave', 'before the mist'],
            objectiveIds: ['past_tense_basic', 'preposition_place_time']
        },
        {
            pageNumber: 4,
            title: 'Mist over the Wharf',
            titleZh: '码头上的雾',
            paragraph: 'Grey mist rolled in from the sea, and the ferry horn sounded twice. Kai and Lin ran for the gangplank with the compass in their hands, because they knew the clues pointed across the water. They wanted to catch the ferry before the mist covered the harbor.',
            paragraphZh: '灰色的雾从海上涌来，渡船的汽笛响了两声。凯和琳手里握着指南针，朝跳板跑去，因为他们知道线索指向海的另一边。他们想赶在雾笼罩海港之前登上渡船。',
            sceneId: 'mist-wharf',
            highlightWords: ['Grey mist', 'ran', 'across the water', 'before the mist'],
            objectiveIds: ['reading_inference', 'past_tense_basic']
        },
        {
            pageNumber: 5,
            title: 'The Far Shore',
            titleZh: '遥远的对岸',
            paragraph: 'The ferry crossed the harbor just in time, and the mist stayed behind them like a grey curtain. On the far shore, the lighthouse lamp guided them home, and the brass compass grew warm in Kai’s pocket. The Harbor of Whispering Maps was restored, and the maps whispered their thanks.',
            paragraphZh: '渡船及时穿过了海港，雾像一道灰色的幕帘留在了他们身后。在遥远的对岸，灯塔的灯光指引他们回家，黄铜指南针在凯的口袋里渐渐温暖起来。低语海港地图集修复好了，地图们低声道谢。',
            sceneId: 'ferry-dawn',
            highlightWords: ['crossed', 'On the far shore', 'guided', 'in Kai’s pocket', 'was restored'],
            objectiveIds: ['past_tense_basic', 'preposition_place_time', 'vocab_context_meaning']
        }
    ]
};

/**
 * Chapter 4 · "Lantern Market of Irregular Verbs" (Lantern Pack: shape-shifting past, routines & clues).
 *
 * Kai and Hana light the twilight Lantern Market. Page 1 plants the routine (`lights`, `comes`), the
 * clock-time preposition, and the place preposition the pack practises (`between the two old gates`);
 * page 2 carries two shape-shifters (`made`, `wrote`) with the place preposition; page 3 the other two
 * (`bought`) beside the vocabulary (`dim`), a pronoun to resolve (`she`), and the inference the pack
 * coaches; page 4 `came` with `They` and the inference a folded lantern invites; and page 5 is the
 * restored payoff (`rang`, `floated`, `waved`, `was restored`). Every name and event is invented;
 * nothing resembles a real student, stallholder, or classroom.
 */
export const LANTERN_MARKET_CHAPTER: StoryChapterDefinition = {
    packId: LANTERN_MARKET_STORY_PACK_ID,
    title: 'Lantern Market of Irregular Verbs',
    titleZh: '不规则动词灯笼集市',
    subtitle: 'Chapter 4 · The Four Hundred Lanterns',
    subtitleZh: '第四章 · 四百盏灯笼',
    pages: [
        {
            pageNumber: 1,
            title: 'The Lantern Arch',
            titleZh: '灯笼拱门',
            paragraph: 'At six o’clock the sky turns violet, and Hana lights the first lantern on the stone arch. The Lantern Market opens between the two old gates, and every stall glows like a small moon. Kai comes to help every evening, because he loves the warm smell of the tea stall.',
            paragraphZh: '六点钟，天空变成紫色，哈娜点亮石拱门上的第一盏灯笼。灯笼集市在两座古老的大门之间开市，每个摊位都像一轮小月亮般发着光。凯每天傍晚都来帮忙，因为他喜欢茶摊温暖的香气。',
            sceneId: 'lantern-arch',
            highlightWords: ['At six o’clock', 'lights', 'between the two old gates', 'comes', 'every evening'],
            objectiveIds: ['present_simple', 'preposition_place_time']
        },
        {
            pageNumber: 2,
            title: 'The Ink Stall',
            titleZh: '墨水摊',
            paragraph: 'Yesterday Kai made a paper lantern at Old Bo’s ink stall, and he painted a green fish on it. Last night Hana wrote a wish on a red ribbon and hung it beside the lantern. Old Bo smiled and said every wish on the bridge comes true at midnight.',
            paragraphZh: '昨天，凯在老伯的墨水摊做了一盏纸灯笼，还在上面画了一条绿色的鱼。昨晚，哈娜在一条红丝带上写下了心愿，把它挂在了灯笼旁边。老伯笑着说，桥上的每个心愿都会在午夜实现。',
            sceneId: 'ink-stall',
            highlightWords: ['Yesterday', 'made', 'Last night', 'wrote', 'beside the lantern'],
            objectiveIds: ['past_tense_basic', 'preposition_place_time']
        },
        {
            pageNumber: 3,
            title: 'The Tea Stall',
            titleZh: '茶摊',
            paragraph: 'Last Sunday Kai bought a bag of tea lights at Aunt Mei’s tea stall, and she tied the bag with string. The lanterns near the far gate were dim, so Hana lit her little lamp to read the signs. Kai counted his coins, put two back in his pocket, and chose the smallest bun.',
            paragraphZh: '上周日，凯在梅阿姨的茶摊买了一袋茶灯，她用绳子把袋子系好。远门附近的灯笼很暗，于是哈娜点亮她的小灯来看招牌。凯数了数硬币，把两枚放回口袋，选了最小的面包。',
            sceneId: 'tea-stall',
            highlightWords: ['Last Sunday', 'bought', 'she', 'near the far gate', 'dim', 'the smallest bun'],
            objectiveIds: ['past_tense_basic', 'pronoun_reference', 'vocab_context_meaning', 'reading_inference']
        },
        {
            pageNumber: 4,
            title: 'The Ribbon Bridge',
            titleZh: '丝带桥',
            paragraph: 'That evening the lantern makers came to the bridge with armfuls of red ribbon. They wove the ribbons between the two gates, and the bridge glowed like a long red river. Hana folded her paper lantern carefully and put it under her coat, because the wind was rising.',
            paragraphZh: '那天傍晚，做灯笼的师傅们抱着大捆红丝带来到桥上。他们把丝带编织在两座大门之间，桥像一条长长的红河般闪着光。哈娜小心地折好纸灯笼，放进外套下面，因为风渐渐大了起来。',
            sceneId: 'ribbon-bridge',
            highlightWords: ['came', 'They', 'between the two gates', 'under her coat'],
            objectiveIds: ['past_tense_basic', 'pronoun_reference', 'preposition_place_time', 'reading_inference']
        },
        {
            pageNumber: 5,
            title: 'The Midnight Glow',
            titleZh: '午夜的光',
            paragraph: 'At midnight the four hundred lanterns blazed together, and the market was bright as day. Aunt Mei’s bell rang, Hana’s wish floated up with the ribbons, and Kai waved his green fish lantern. The Lantern Market of Irregular Verbs was restored, and the little town slept under a warm red glow.',
            paragraphZh: '午夜时分，四百盏灯笼一齐亮起，集市亮得如同白昼。梅阿姨的铃铛响了，哈娜的心愿随丝带飘向空中，凯挥舞着他的绿鱼灯笼。不规则动词灯笼集市修复好了，小镇在温暖的红光中安然入睡。',
            sceneId: 'midnight-glow',
            highlightWords: ['At midnight', 'bright as day', 'was restored', 'under a warm red glow'],
            objectiveIds: ['past_tense_basic', 'preposition_place_time', 'vocab_context_meaning']
        }
    ]
};

/**
 * Chapter 5 · "Cloudbridge Weather Station" (Cloudbridge Pack: shape-shifting past, routines & storm clues).
 *
 * Rowan and Mei keep the hilltop station running with Old Wren. Page 1 plants the routine (`records`,
 * `checks`), the clock-time preposition, and the place preposition the pack practises (`beside the old
 * signal tower`); page 2 carries three shape-shifters (`flew`, `knew`, `kept`) with `above`; page 3 the
 * fourth (`told`) beside the vocabulary (`gust`), a stated detail (three brass dials), and the storm
 * inference the pack coaches; page 4 resolves `She` across a clause and `They`, with the walking-boots
 * logic of the inference; and page 5 is the restored payoff (`passed`, `flew`, `was restored`). Every
 * name and event is invented; nothing resembles a real student, station keeper, or classroom.
 */
export const CLOUDBRIDGE_WEATHER_CHAPTER: StoryChapterDefinition = {
    packId: CLOUDBRIDGE_WEATHER_STORY_PACK_ID,
    title: 'Cloudbridge Weather Station',
    titleZh: '云桥气象站',
    subtitle: 'Chapter 5 · The Storm Glass and the Signal Kites',
    subtitleZh: '第五章 · 风暴镜与信号风筝',
    pages: [
        {
            pageNumber: 1,
            title: 'The Cloud Bridge',
            titleZh: '云桥',
            paragraph: 'At seven o’clock the mist lifts off the hill, and Rowan opens the shutters of the Cloudbridge Weather Station. Mei records the barometer reading in the logbook every morning, and Old Wren checks the storm glass before breakfast. The station stands beside the old signal tower, high above the little town.',
            paragraphZh: '七点钟，雾从山上升起，罗文打开云桥气象站的百叶窗。每天早晨，梅把气压计读数记进记录本，老温在早餐前查看风暴镜。气象站立在旧信号塔旁边，高高地俯瞰着小镇。',
            sceneId: 'cloud-bridge',
            highlightWords: ['At seven o’clock', 'records', 'every morning', 'checks', 'beside the old signal tower'],
            objectiveIds: ['present_simple', 'preposition_place_time']
        },
        {
            pageNumber: 2,
            title: 'The Wind Vane',
            titleZh: '风向标',
            paragraph: 'Yesterday a gust flew the wind vane round to the east, and Rowan knew the weather would turn before night. Last night Mei kept the logbook open by the lamp and wrote down every change. The vane hummed above the roof like a sleepy bee.',
            paragraphZh: '昨天，一阵狂风把风向标吹得转向东边，罗文知道天黑前天气会变。昨晚，梅让记录本在灯下摊开着，记下每一次变化。风向标在屋顶上方嗡嗡作响，像一只困倦的蜜蜂。',
            sceneId: 'wind-vane',
            highlightWords: ['Yesterday', 'flew', 'knew', 'Last night', 'kept', 'above the roof'],
            objectiveIds: ['past_tense_basic', 'preposition_place_time']
        },
        {
            pageNumber: 3,
            title: 'The Barometer Wall',
            titleZh: '气压计墙',
            paragraph: 'The barometer wall held three brass dials, and the left one had a cracked face. A sudden gust snapped the kite string, so Mei tied down the remaining kites and latched the shutters. Old Wren told the climbers to wait until the wind dropped.',
            paragraphZh: '气压计墙上有三个黄铜表盘，左边那个的表面裂了。一阵狂风绷断了风筝线，于是梅把剩下的风筝系牢，关好了百叶窗。老温告诉登山者们等风小了再走。',
            sceneId: 'barometer-wall',
            highlightWords: ['three brass dials', 'gust', 'tied down', 'told'],
            objectiveIds: ['past_tense_basic', 'reading_detail', 'reading_inference', 'vocab_context_meaning']
        },
        {
            pageNumber: 4,
            title: 'The Signal Kite',
            titleZh: '信号风筝',
            paragraph: 'Rowan copied the readings into the ledger while Mei studied the storm glass. She tapped its cloudy surface and reached for her coat, because the glass never lied. They carried the signal kites down to the chest and latched it.',
            paragraphZh: '罗文把读数抄进账本，梅则在观察风暴镜。她轻敲它浑浊的表面，伸手去拿外套，因为风暴镜从不说谎。他们把信号风筝搬下来放进箱子里，再把箱子扣好。',
            sceneId: 'signal-kite',
            highlightWords: ['She', 'its cloudy surface', 'They'],
            objectiveIds: ['pronoun_reference', 'reading_inference']
        },
        {
            pageNumber: 5,
            title: 'Rainbow over the Ridge',
            titleZh: '山脊上的彩虹',
            paragraph: 'The storm passed in the night, and a rainbow arched over the ridge at dawn. Mei flew the last signal kite into the clear air, and Old Wren wrote “calm” in the ledger. The Cloudbridge Weather Station was restored, and its kites danced above the little town.',
            paragraphZh: '暴风雨在夜里过去了，黎明时一道彩虹跨过山脊。梅把最后一只信号风筝放飞到晴朗的天空，老温在记录本上写下“风平浪静”。云桥气象站修复好了，它的风筝在小镇上空起舞。',
            sceneId: 'rainbow-ridge',
            highlightWords: ['in the night', 'a rainbow arched over the ridge', 'flew', 'was restored'],
            objectiveIds: ['past_tense_basic', 'preposition_place_time', 'vocab_context_meaning']
        }
    ]
};

/**
 * Chapter 6 · "Archive of Forgotten Letters" (Forgotten Letters Pack: shape-shifting past, pronouns & postmark clues).
 *
 * Taro and Clara sort what the sea and the trains left behind, under the eye of Old Marlow. Page 1 plants
 * the routines (`sorts`, `wipes`), the clock-time preposition, and the place preposition the pack practises
 * (`behind the heavy oak door`); page 2 carries `sent` and resolves `It` to the wax seal; page 3 `brought`
 * beside the vocabulary (`smudged`) and a stated detail (the closed line); page 4 resolves `They` across a
 * clause and infers the walk home from the empty station; and page 5 is the restored payoff (`sent`,
 * `brought`, `was restored`). Every name and event is invented; nothing resembles a real student,
 * archivist, or classroom.
 */
export const FORGOTTEN_LETTERS_CHAPTER: StoryChapterDefinition = {
    packId: FORGOTTEN_LETTERS_STORY_PACK_ID,
    title: 'Archive of Forgotten Letters',
    titleZh: '遗忘信件档案馆',
    subtitle: 'Chapter 6 · The Wax Seal and the Last Train',
    subtitleZh: '第六章 · 蜡封与末班车',
    pages: [
        {
            pageNumber: 1,
            title: 'The Brass Mailbox',
            titleZh: '黄铜邮箱',
            paragraph: 'At eight o’clock the ferry horn sounds across the bay, and Taro unlocks the brass mailbox outside the Archive of Forgotten Letters. Every morning he sorts the letters by their wax stamps, and Clara wipes the sorting desk before the lamp is lit. The letter rack stands behind the heavy oak door, out of the sea wind.',
            paragraphZh: '八点钟，渡船的汽笛声穿过海湾，塔罗打开遗忘信件档案馆门外黄铜邮箱的锁。每天早晨，他按蜡封把信件分类，克拉拉在点灯前把分拣桌擦干净。信架立在厚重的橡木门后，避开海风。',
            sceneId: 'brass-mailbox',
            highlightWords: ['At eight o’clock', 'sorts', 'Every morning', 'wipes', 'behind the heavy oak door'],
            objectiveIds: ['present_simple', 'preposition_place_time']
        },
        {
            pageNumber: 2,
            title: 'The Wax Seal',
            titleZh: '蜡封',
            paragraph: 'Yesterday the harbor office sent a sealed envelope with a cracked wax seal. It still held the shape of a sailing ship, so Clara prised it off with her tweezers. She brushed the crumbs into a small dish and smiled.',
            paragraphZh: '昨天，海港办事处寄来一个封着口的信封，上面的蜡封裂了。蜡封上仍然留着帆船的形状，于是克拉拉用镊子把它取了下来。她把碎屑扫进一个小碟子里，笑了。',
            sceneId: 'wax-seal',
            highlightWords: ['Yesterday', 'sent', 'It', 'She'],
            objectiveIds: ['past_tense_basic', 'pronoun_reference']
        },
        {
            pageNumber: 3,
            title: 'The Timetable Desk',
            titleZh: '时刻表桌',
            paragraph: 'Last week Taro brought a box of ink postcards from the attic, and the address on the first one had smudged in the damp. He held it close to the lamp and read the town at last. The morning train left at 8:10, and a red flag on the platform meant the line was closed.',
            paragraphZh: '上周，塔罗从阁楼搬来一盒墨水明信片，第一张上的地址被潮气弄得模糊不清。他把它凑到灯前，终于读出了小镇的名字。早晨的火车 8:10 开出，站台上一面红旗表示线路关闭了。',
            sceneId: 'timetable-desk',
            highlightWords: ['Last week', 'brought', 'smudged', 'close to the lamp', 'the line was closed'],
            objectiveIds: ['past_tense_basic', 'vocab_context_meaning', 'reading_detail']
        },
        {
            pageNumber: 4,
            title: 'The Ink Postcards',
            titleZh: '墨水明信片',
            paragraph: 'Taro and Clara opened the brass mailbox at dawn and found it full again. They carried the sealed letters to the sorting desk in armfuls. The last train had gone and the taxi rank stood empty, so Taro picked up his walking boots.',
            paragraphZh: '黎明时分，塔罗和克拉拉打开黄铜邮箱，发现它又满了。他们抱着大捆密封的信件走向分拣桌。末班车已经开走，出租车站空空荡荡，于是塔罗拿起了他的步行靴。',
            sceneId: 'ink-postcards',
            highlightWords: ['They', 'in armfuls', 'stood empty', 'walking boots'],
            objectiveIds: ['pronoun_reference', 'reading_inference', 'past_tense_basic']
        },
        {
            pageNumber: 5,
            title: 'Harbor Post at Dusk',
            titleZh: '黄昏的海港邮局',
            paragraph: 'By dusk every letter had found its tray, and Old Marlow sent a reply postcard to the island. Clara brought the brass mailbox key back to its hook, and the archive lamp burned low. The Archive of Forgotten Letters was restored, and the harbor lights blinked behind the oak door.',
            paragraphZh: '黄昏时分，每一封信都找到了自己的托盘，老马洛给岛上寄出了一张回执明信片。克拉拉把黄铜邮箱的钥匙挂回钩子上，档案馆的灯光渐渐暗了下来。遗忘信件档案馆修复好了，海港的灯光在橡木门后闪烁。',
            sceneId: 'harbor-post',
            highlightWords: ['By dusk', 'sent', 'brought', 'was restored', 'behind the oak door'],
            objectiveIds: ['past_tense_basic', 'preposition_place_time', 'vocab_context_meaning']
        }
    ]
};

export const STORY_CHAPTERS: readonly StoryChapterDefinition[] = [
    GOLDEN_STORY_CHAPTER,
    MOONLIT_OBSERVATORY_CHAPTER,
    WHISPERING_HARBOR_CHAPTER,
    LANTERN_MARKET_CHAPTER,
    CLOUDBRIDGE_WEATHER_CHAPTER,
    FORGOTTEN_LETTERS_CHAPTER
];

export function getStoryChapterForPack(packId?: string | null): StoryChapterDefinition | undefined {
    if (!packId) return undefined;
    return STORY_CHAPTERS.find((chapter) => chapter.packId === packId);
}

/**
 * The ONE illumination curve every surface shares (Living Tome V6 closure): the session report
 * (`deriveStoryChapterProgress`) and the whole-book desk (`deriveTomeLibraryProgress`) both map a
 * correct-answer count to lit pages through this function, so the same count can never read `4/5`
 * on one surface and `5/5` on another.
 *
 * One more correct answer than there are pages lights the whole chapter (a 6–10 item session reaches
 * every page). For a five-page chapter: 0 → 0 pages, 1 → 1, 2 → 2, 3 → 2, 4 → 3, 5 → 4, 6 or more → 5.
 */
export function litPagesForCorrectCount(totalPages: number, correctCount: number): number {
    if (Number.isNaN(correctCount) || correctCount <= 0) return 0;
    if (totalPages <= 0) return 0;
    if (correctCount >= totalPages + 1) return totalPages;
    return Math.min(totalPages, Math.max(1, Math.ceil(correctCount / 1.5)));
}

function assembleChapterProgress(
    chapter: StoryChapterDefinition,
    totalPages: number,
    restoredPageCount: number
): StoryChapterProgress {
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
    return assembleChapterProgress(chapter, totalPages, litPagesForCorrectCount(totalPages, count));
}

/**
 * The same reader view for a chapter whose page count is already known (Living Tome V6 closure):
 * the desk's Read My Tome dialog opens with exactly the `litPages` the whole-book model shows on its
 * cover, so the cover pill (`3/5 lit`) and the reader (`3/5 pages restored`) can never disagree.
 * Out-of-range input is clamped; a non-finite count reads as fully fogged.
 */
export function deriveStoryChapterProgressForLitPages(
    chapter: StoryChapterDefinition,
    litPages: number
): StoryChapterProgress {
    const totalPages = chapter.pages.length;
    const lit = Number.isFinite(litPages) ? Math.floor(litPages) : 0;
    return assembleChapterProgress(chapter, totalPages, Math.min(totalPages, Math.max(0, lit)));
}
