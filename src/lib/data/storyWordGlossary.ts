/**
 * Story Word Glossary · Living Tome V6 (LingQ-style living-story word notes).
 *
 * The offline, hand-reviewed bilingual notes behind the tappable highlighted words of the six built-in
 * story chapters (`storyChapter.ts`). Grounded in Krashen's comprehensible input (i+1): the English page
 * stays the text, and one calm tap on an underlined word gives a warm, child-friendly English meaning
 * with an on-demand Chinese peek and a reusable grammar hook (Nation's four strands: the same word is
 * met in reading, heard in speech, noticed in grammar, and reused later).
 *
 * Pure by construction: no imports, no React, no TTS, no storage, no network, no AI. Every field is static
 * reviewed copy, so an educator or guardian can read and review the whole glossary in this one file.
 * Nothing here is scored, stored, or sent anywhere: a word note is a reading aid, never an assessment,
 * and every line is shame-free (it tells the learner what to do, never what a mistake costs).
 *
 * Coverage is pinned by `storyWordGlossary.test.ts`: every `highlightWords` entry on every page of every
 * chapter in `STORY_CHAPTERS` must resolve to an entry here, and no entry may go stale. Adding a chapter
 * with new highlighted words means adding their notes here in the same change.
 */

/** Concise, reviewable tags. The display form is the tag itself (English UI) or its Chinese label. */
export type StoryWordPartOfSpeech =
    | 'verb · past'
    | 'verb · 3rd-person -s'
    | 'pronoun'
    | 'preposition · time'
    | 'preposition · place'
    | 'time phrase'
    | 'clue phrase'
    | 'noun'
    | 'adjective'
    /** A descriptive word group learnt as one chunk (a sky full of stars, the smallest bun). */
    | 'vocabulary';

export interface StoryWordNote {
    /** Canonical English display form: the dictionary form (lower case except names and days). */
    term: string;
    partOfSpeech: StoryWordPartOfSpeech;
    /** Warm, child-friendly, one line. */
    meaningEn: string;
    /** Natural, child-friendly Simplified Chinese. */
    meaningZh: string;
    /** A reusable pattern or memory hook (irregular pair, preposition rule, word order…). */
    grammarTipEn: string;
    grammarTipZh: string;
}

/** Typographic apostrophes (and look-alikes) that all mean the same thing to a young reader. */
const APOSTROPHE_LIKE = /[\u2018\u2019\u201A\u201B]/g;

/**
 * The lookup key of a highlighted word or phrase: Unicode-normalised, apostrophe-normalised (`’` and `'`
 * are one key), lower-cased, single-spaced, trimmed, and stripped of surrounding punctuation. The same
 * function builds the glossary keys and reads them, so the registry and the lookup can never drift.
 */
export function normalizeStoryWordKey(word: string): string {
    return word
        .normalize('NFKC')
        .replace(APOSTROPHE_LIKE, "'")
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .replace(/^[^\w]+|[^\w]+$/g, '')
        .trim();
}

/** Chinese label of a tag for the Chinese UI. Exhaustive on purpose: a new tag must be translated here. */
const PART_OF_SPEECH_ZH: Readonly<Record<StoryWordPartOfSpeech, string>> = {
    'verb · past': '动词 · 过去式',
    'verb · 3rd-person -s': '动词 · 第三人称单数',
    pronoun: '代词',
    'preposition · time': '介词 · 时间',
    'preposition · place': '介词 · 地点',
    'time phrase': '时间短语',
    'clue phrase': '线索短语',
    noun: '名词',
    adjective: '形容词',
    vocabulary: '词语'
};

export function storyWordPartOfSpeechZh(partOfSpeech: StoryWordPartOfSpeech): string {
    return PART_OF_SPEECH_ZH[partOfSpeech];
}

/**
 * The glossary, keyed by `normalizeStoryWordKey(term)`, in first-appearance order across the six chapters.
 * Keys use the plain ASCII apostrophe; the displayed `term` keeps the story's typographic `’`.
 */
export const STORY_WORD_GLOSSARY: Readonly<Record<string, StoryWordNote>> = {
    // ---------------------------------------------------------------------------------------------
    // Chapter 1 · Lost Clockwork Library (Golden Pack: present habits, past tense, place & time)
    // ---------------------------------------------------------------------------------------------
    'at nine o\'clock': {
        term: 'at nine o’clock',
        partOfSpeech: 'preposition · time',
        meaningEn: 'at nine o’clock = when the clock shows 9:00.',
        meaningZh: 'at nine o’clock = 在九点钟。',
        grammarTipEn: 'Use at with clock times: at nine o’clock, at seven, at half past six.',
        grammarTipZh: '钟点前用 at：at nine o’clock（在九点）、at seven（在七点）。'
    },
    walks: {
        term: 'walks',
        partOfSpeech: 'verb · 3rd-person -s',
        meaningEn: 'walks = goes on foot, step by step. Mia walks to the library.',
        meaningZh: 'walks 是 walk（走；步行）的第三人称单数形式：迈开步子走。',
        grammarTipEn: 'With he / she / it or one name, the present verb takes -s: Mia walks, the sun climbs.',
        grammarTipZh: '一般现在时中，主语是 he / she / it 或单个人名时，动词加 -s：Mia walks。'
    },
    'every morning': {
        term: 'every morning',
        partOfSpeech: 'time phrase',
        meaningEn: 'every morning = each morning, once a day in the morning.',
        meaningZh: 'every morning = 每天早晨。',
        grammarTipEn: 'every + time word tells how often: every morning, every Monday, every week.',
        grammarTipZh: 'every + 时间词表示频率：every morning（每天早晨）。'
    },
    reads: {
        term: 'reads',
        partOfSpeech: 'verb · 3rd-person -s',
        meaningEn: 'reads = looks at words or a map and understands them (read + s). Ava reads a map.',
        meaningZh: 'reads 是 read（读；看懂）的第三人称单数形式：阅读；看（地图）。',
        grammarTipEn: 'read → reads with he / she / it: Ava reads. With I / you / we / they there is no -s: I read.',
        grammarTipZh: '主语是 he / she / it 时 read 加 -s；主语是 I / you / we / they 时不加。'
    },
    'every monday': {
        term: 'every Monday',
        partOfSpeech: 'time phrase',
        meaningEn: 'every Monday = on each Monday, once a week.',
        meaningZh: 'every Monday = 每周一。',
        grammarTipEn: 'every + day of the week describes a habit and pairs with the present tense: she reads a new map every Monday.',
        grammarTipZh: 'every + 星期几表示每周都做的习惯，常与一般现在时连用。'
    },
    yesterday: {
        term: 'yesterday',
        partOfSpeech: 'clue phrase',
        meaningEn: 'yesterday = the day before today.',
        meaningZh: 'yesterday = 昨天。',
        grammarTipEn: 'Yesterday is a past-time clue: the verbs near it take the past form (Yesterday Mia visited … and went …).',
        grammarTipZh: 'yesterday（昨天）是过去时间的标志词，附近的动词要用过去式。'
    },
    visited: {
        term: 'visited',
        partOfSpeech: 'verb · past',
        meaningEn: 'visited = went to see a place or a person (visit + ed).',
        meaningZh: 'visited 是 visit（参观；拜访）的过去式。',
        grammarTipEn: 'Regular verbs add -ed for the past: visit → visited, play → played. Look for Yesterday or Last week nearby.',
        grammarTipZh: '规则动词的过去式加 -ed：visit → visited。常与 yesterday、last week 连用。'
    },
    went: {
        term: 'went',
        partOfSpeech: 'verb · past',
        meaningEn: 'went = did go; moved or travelled somewhere. go → went.',
        meaningZh: 'went 是 go（去；走）的不规则过去式。',
        grammarTipEn: 'go → went is an irregular pair: no -ed, so remember it as one piece.',
        grammarTipZh: 'go → went 是不规则变化，不加 -ed，要整体记住。'
    },
    dust: {
        term: 'dust',
        partOfSpeech: 'noun',
        meaningEn: 'dust = the fine, dry powder that slowly settles on things nobody touches for a while.',
        meaningZh: 'dust = 灰尘；尘埃（落在久未触碰的东西上的细粉）。',
        grammarTipEn: 'dust is uncountable: soft grey dust, a layer of dust. dusty = covered in dust, like a dusty shelf.',
        grammarTipZh: 'dust 是不可数名词（不加 a）：soft grey dust（柔软的灰色灰尘）。dusty 表示“落满灰尘的”。'
    },
    cog: {
        term: 'cog',
        partOfSpeech: 'noun',
        meaningEn: 'a cog = a small wheel with teeth that fits into another wheel so they turn together; a gear.',
        meaningZh: 'cog = 齿轮（有齿的小轮子，和别的轮子咬合着一起转动）。',
        grammarTipEn: 'cog and gear name the same toothed wheel. Clockwork is full of cogs, and a cog gives a click when it turns.',
        grammarTipZh: 'cog 和 gear 都指“齿轮”。钟表里有许多小齿轮，转动时会发出咔嗒声。'
    },
    'last night': {
        term: 'last night',
        partOfSpeech: 'clue phrase',
        meaningEn: 'last night = the night before today.',
        meaningZh: 'last night = 昨晚。',
        grammarTipEn: 'Like Yesterday, Last night is a past-time clue: Last night Leo saw …',
        grammarTipZh: 'last night（昨晚）和 yesterday 一样，是过去时间的标志词，动词用过去式。'
    },
    saw: {
        term: 'saw',
        partOfSpeech: 'verb · past',
        meaningEn: 'saw = did see; noticed with your eyes. see → saw.',
        meaningZh: 'saw 是 see（看见）的不规则过去式。',
        grammarTipEn: 'see → saw, irregular (no -ed): Last night Leo saw a glowing owl.',
        grammarTipZh: 'see → saw，不规则变化，不加 -ed。'
    },
    'near the brass shelves': {
        term: 'near the brass shelves',
        partOfSpeech: 'preposition · place',
        meaningEn: 'near the brass shelves = not far from the shiny golden-metal shelves.',
        meaningZh: 'near（在……附近）：near the brass shelves = 在黄铜书架附近。',
        grammarTipEn: 'near + place tells where: near the door, near the fountain, near me.',
        grammarTipZh: 'near + 地点，表示“在某处附近”：near the door（在门附近）。'
    },
    played: {
        term: 'played',
        partOfSpeech: 'verb · past',
        meaningEn: 'played = did play; took part in a game or sport. play → played.',
        meaningZh: 'played 是 play（玩；下棋；打球）的过去式。',
        grammarTipEn: 'play ends in -y after a vowel, so just add -ed: play → played.',
        grammarTipZh: 'play 以“元音 + y”结尾，直接加 -ed：play → played。'
    },
    'beside the fountain': {
        term: 'beside the fountain',
        partOfSpeech: 'preposition · place',
        meaningEn: 'beside the fountain = right next to the fountain (a fountain pushes water up into the air).',
        meaningZh: 'beside（在……旁边）：beside the fountain = 在喷泉旁边。',
        grammarTipEn: 'beside + place: beside the fountain, beside the lantern, beside me.',
        grammarTipZh: 'beside + 地点，表示“紧挨着；在旁边”。'
    },
    she: {
        term: 'she',
        partOfSpeech: 'pronoun',
        // One note serves every page the word appears on, so it teaches the look-back strategy rather than
        // naming a referent that is only right on one page (Ava, Nora, Lin, Aunt Mei, Mei or Clara).
        meaningEn: 'she = a girl or a woman who was already mentioned. Look back for her name.',
        meaningZh: 'she（她）：指前文提到过的女孩或女士。往前找一找她的名字。',
        grammarTipEn: 'When you meet she, look back a sentence for the girl’s name. At the start of a sentence it is written She.',
        grammarTipZh: '遇到 she，往前一句找女孩的名字。在句首时写成大写的 She。'
    },
    'in june': {
        term: 'in June',
        partOfSpeech: 'preposition · time',
        meaningEn: 'in June = sometime in that month (the sixth month).',
        meaningZh: 'in June = 在六月。',
        grammarTipEn: 'Use in with months and years: in June, in 2024, in the morning.',
        grammarTipZh: '月份、年份前用 in：in June（在六月）、in 2024（在 2024 年）。'
    },
    'grey sky': {
        term: 'grey sky',
        partOfSpeech: 'vocabulary',
        meaningEn: 'grey sky = a cloudy, grey-coloured sky, often just before rain.',
        meaningZh: 'grey sky = 灰蒙蒙的天空（常常快下雨了）。',
        grammarTipEn: 'Colour word + noun makes a describing phrase: grey sky, red ribbon, silver gear. grey (UK) = gray (US).',
        grammarTipZh: '颜色词 + 名词组成描述短语：grey sky（灰色的天空）。grey 是英式拼写，美式写作 gray。'
    },
    umbrella: {
        term: 'umbrella',
        partOfSpeech: 'noun',
        meaningEn: 'an umbrella = something you hold over your head to keep off the rain.',
        meaningZh: 'umbrella = 雨伞。',
        grammarTipEn: 'Use an before words that start with a vowel sound: an umbrella, an owl, an old map.',
        grammarTipZh: '以元音开头的词前用 an：an umbrella、an owl。'
    },
    restored: {
        term: 'restored',
        partOfSpeech: 'verb · past',
        meaningEn: 'restored = made bright and whole again; brought back to how it was (restore + ed).',
        meaningZh: 'restored 是 restore（修复；恢复）的过去式：修好了，恢复原样。',
        grammarTipEn: 'restore → restored (regular -ed). Restoring a story page lights its illustration again.',
        grammarTipZh: 'restore → restored（规则变化，加 -ed）。修复一页故事，它的插画就会重新亮起来。'
    },

    // ---------------------------------------------------------------------------------------------
    // Chapter 2 · Moonlit Botanical Observatory (routines, prepositions, irregular past)
    // ---------------------------------------------------------------------------------------------
    'at six o\'clock': {
        term: 'at six o’clock',
        partOfSpeech: 'preposition · time',
        meaningEn: 'at six o’clock = when the clock shows 6:00.',
        meaningZh: 'at six o’clock = 在六点钟。',
        grammarTipEn: 'at + clock time: at six o’clock, at nine, at half past six.',
        grammarTipZh: '钟点前用 at：at six o’clock（在六点）。'
    },
    opens: {
        term: 'opens',
        partOfSpeech: 'verb · 3rd-person -s',
        meaningEn: 'opens = lets people in, or moves a door so a gap appears (open + s). The glasshouse opens its doors.',
        meaningZh: 'opens 是 open（打开；开放）的第三人称单数形式。',
        grammarTipEn: 'One thing does it (the glasshouse) → opens. Many things (the doors) → open, with no -s.',
        grammarTipZh: '主语是单数（the glasshouse）时加 -s；主语是复数（the doors）时不加。'
    },
    waters: {
        term: 'waters',
        partOfSpeech: 'verb · 3rd-person -s',
        meaningEn: 'waters = pours water on plants (water + s). Nora waters the moon-blooms.',
        meaningZh: 'waters 是 water（浇水）的第三人称单数形式：给植物浇水。',
        grammarTipEn: 'water can be a noun (the drink) or a verb (to water the plants). Nora is one person, so the verb takes -s.',
        grammarTipZh: '有的名词可作动词：water（水）→ to water（浇水）。Nora 是一个人，所以加 -s。'
    },
    'every evening': {
        term: 'every evening',
        partOfSpeech: 'time phrase',
        meaningEn: 'every evening = each evening, once a day in the evening.',
        meaningZh: 'every evening = 每天傍晚。',
        grammarTipEn: 'every + time word pairs with the present tense: Nora waters … every evening.',
        grammarTipZh: 'every + 时间词表示频率，常与一般现在时连用。'
    },
    checks: {
        term: 'checks',
        partOfSpeech: 'verb · 3rd-person -s',
        meaningEn: 'checks = looks carefully to see if something is ready or in good order (check + s). Sam checks the star charts.',
        meaningZh: 'checks 是 check（检查；查看）的第三人称单数形式。',
        grammarTipEn: 'check → checks after he / she / it or a name: Sam checks, Lin checks.',
        grammarTipZh: '主语是 he / she / it 或人名时，check 加 -s。'
    },
    'every friday': {
        term: 'every Friday',
        partOfSpeech: 'time phrase',
        meaningEn: 'every Friday = on each Friday, once a week.',
        meaningZh: 'every Friday = 每周五。',
        grammarTipEn: 'every + day of the week shows a weekly habit.',
        grammarTipZh: 'every + 星期几，表示每周一次的习惯。'
    },
    opened: {
        term: 'opened',
        partOfSpeech: 'verb · past',
        meaningEn: 'opened = came open, started to bloom, or made something open (open + ed). The moon-blooms opened = their petals unfolded.',
        meaningZh: 'opened 是 open（打开；开放）的过去式：花朵开放了；把……打开。',
        grammarTipEn: 'open → opened (add -ed) for the past: The moon-blooms opened in June. The key opened the vault.',
        grammarTipZh: 'open → opened，过去式加 -ed。'
    },
    dew: {
        term: 'dew',
        partOfSpeech: 'noun',
        meaningEn: 'dew = the tiny drops of water that form on leaves and grass in the cool night air.',
        meaningZh: 'dew = 露水（清晨草叶上的小水珠）。',
        grammarTipEn: 'dew rhymes with new and few. You see it early in the morning, before the sun dries it.',
        grammarTipZh: 'dew 与 new 押韵；清晨太阳晒干之前，常能在草叶上看到它。'
    },
    'under the moonlight': {
        term: 'under the moonlight',
        partOfSpeech: 'preposition · place',
        meaningEn: 'under the moonlight = below the moon’s light, in the place the moon shines on.',
        meaningZh: 'under（在……之下）：under the moonlight = 在月光下。',
        grammarTipEn: 'under + place: under the moonlight, under the fern, under her coat.',
        grammarTipZh: 'under + 地点，表示“在……下面；在……之下”。'
    },
    'on friday': {
        term: 'on Friday',
        partOfSpeech: 'preposition · time',
        meaningEn: 'on Friday = on that day (the fifth day of the week).',
        meaningZh: 'on Friday = 在星期五。',
        grammarTipEn: 'Use on with days and dates: on Friday, on Monday, on 5 July.',
        grammarTipZh: '星期几和具体日期前用 on：on Friday、on Monday。'
    },
    read: {
        term: 'read',
        partOfSpeech: 'verb · past',
        meaningEn: 'read here is the past tense, said like the colour red: He read the chart = he looked at it and understood it.',
        meaningZh: 'read 在这里是过去式（读音同 red）：He read the chart = 他读了星图。',
        grammarTipEn: 'read → read: the spelling stays the same and only the sound changes. Use the time words to know which tense it is.',
        grammarTipZh: 'read 的过去式还是 read：拼写不变，读音变了。看句子里的时间词来判断时态。'
    },
    found: {
        term: 'found',
        partOfSpeech: 'verb · past',
        meaningEn: 'found = did find; discovered something you were looking for or did not expect to see. find → found.',
        meaningZh: 'found 是 find（找到；发现）的不规则过去式。',
        grammarTipEn: 'find → found, an irregular pair (no -ed): He found a tiny drawing.',
        grammarTipZh: 'find → found，不规则变化，不加 -ed。'
    },
    'in one corner': {
        term: 'in one corner',
        partOfSpeech: 'preposition · place',
        meaningEn: 'in one corner = inside one of the four corners (where two edges meet).',
        meaningZh: 'in one corner = 在一个角落里。',
        grammarTipEn: 'in + a place inside something: in one corner, in her pocket, in the box.',
        grammarTipZh: 'in + 内部的地方：in one corner（在一个角落里）。'
    },
    'at dawn': {
        term: 'at dawn',
        partOfSpeech: 'preposition · time',
        meaningEn: 'at dawn = early in the morning, when the sun first rises.',
        meaningZh: 'at dawn = 在黎明时分。',
        grammarTipEn: 'at also goes with special points of the day: at dawn, at noon, at midnight, at night.',
        grammarTipZh: 'at 也用于一天中的特殊时刻：at dawn（黎明）、at noon（正午）、at midnight（午夜）。'
    },
    'under the fern': {
        term: 'under the fern',
        partOfSpeech: 'preposition · place',
        meaningEn: 'under the fern = below the fern’s feathery leaves (a fern is a soft green plant).',
        meaningZh: 'under the fern = 在蕨叶下面（fern = 蕨类植物）。',
        grammarTipEn: 'under + noun: under the fern, under the dock, under the coat.',
        grammarTipZh: 'under + 名词，表示“在……下面”。'
    },
    planted: {
        term: 'planted',
        partOfSpeech: 'verb · past',
        meaningEn: 'planted = put seeds or young plants into the soil so they grow (plant + ed).',
        meaningZh: 'planted 是 plant（种植）的过去式：把种子种下。',
        grammarTipEn: 'plant → planted (add -ed): Nora planted them the next morning.',
        grammarTipZh: 'plant → planted，规则变化加 -ed。'
    },
    'behind the dome': {
        term: 'behind the dome',
        partOfSpeech: 'preposition · place',
        meaningEn: 'behind the dome = at the back of the round glass building.',
        meaningZh: 'behind（在……后面）：behind the dome = 在穹顶建筑后面。',
        grammarTipEn: 'behind + place: behind the dome, behind the door, behind me.',
        grammarTipZh: 'behind + 地点，表示“在……后面”。'
    },
    'above the door': {
        term: 'above the door',
        partOfSpeech: 'preposition · place',
        meaningEn: 'above the door = over the top of the door, higher than it.',
        meaningZh: 'above（在……上方）：above the door = 在门的上方。',
        grammarTipEn: 'above = higher than something, not touching it: above the door, above the roof.',
        grammarTipZh: 'above 表示“在……上方、高于”（不接触）。'
    },
    'was restored': {
        term: 'was restored',
        partOfSpeech: 'verb · past',
        meaningEn: 'was restored = became bright and whole again; someone repaired it (restore in the past, with was).',
        meaningZh: 'was restored = 被修复好了（was + restore 的过去分词）。',
        grammarTipEn: 'was / were + restored describes the thing that got fixed: The Observatory was restored.',
        grammarTipZh: 'was / were + 过去分词，表示“被……”：was restored = 被修复好了。'
    },
    'under a sky full of stars': {
        term: 'under a sky full of stars',
        partOfSpeech: 'preposition · place',
        meaningEn: 'under a sky full of stars = beneath a sky with many, many stars.',
        meaningZh: 'under a sky full of stars = 在满天星空下。',
        grammarTipEn: 'full of = filled with: a sky full of stars, a bag full of coins.',
        grammarTipZh: 'full of 表示“满是……的”：a sky full of stars（满是星星的天空）。'
    },

    // ---------------------------------------------------------------------------------------------
    // Chapter 3 · Harbor of Whispering Maps (pronouns, inference, irregular past)
    // ---------------------------------------------------------------------------------------------
    'at seven o\'clock': {
        term: 'at seven o’clock',
        partOfSpeech: 'preposition · time',
        meaningEn: 'at seven o’clock = when the clock shows 7:00.',
        meaningZh: 'at seven o’clock = 在七点钟。',
        grammarTipEn: 'at + clock time: at seven o’clock, at eight, at nine thirty.',
        grammarTipZh: '钟点前用 at：at seven o’clock（在七点）。'
    },
    'on monday': {
        term: 'on Monday',
        partOfSpeech: 'preposition · time',
        meaningEn: 'on Monday = on that day (the first day of the school week).',
        meaningZh: 'on Monday = 在星期一。',
        grammarTipEn: 'on + day (on Monday, on Friday); in + month (in June).',
        grammarTipZh: '星期前用 on（on Monday），月份前用 in（in June）。'
    },
    'on the table': {
        term: 'on the table',
        partOfSpeech: 'preposition · place',
        meaningEn: 'on the table = on top of the table’s flat surface.',
        meaningZh: 'on the table = 在桌子上面。',
        grammarTipEn: 'on = touching the top surface: on the table, on the steps, on the map.',
        grammarTipZh: 'on 表示“在……表面上”：on the table。'
    },
    they: {
        term: 'they',
        partOfSpeech: 'pronoun',
        meaningEn: 'they = more than one person or thing that was already mentioned. Look back for their names.',
        meaningZh: 'they（他们；她们；它们）：指前文提到过的多个人或物。往前找一找他们的名字。',
        grammarTipEn: 'When you meet they, look back a sentence for the names it stands for. At the start of a sentence it is written They.',
        grammarTipZh: '遇到 they，往前一句找它代替的名字。在句首时写成大写的 They。'
    },
    'between the dock and the lighthouse': {
        term: 'between the dock and the lighthouse',
        partOfSpeech: 'preposition · place',
        meaningEn: 'between the dock and the lighthouse = in the space that separates the dock and the lighthouse.',
        meaningZh: 'between … and …（在……和……之间）：between the dock and the lighthouse = 在码头和灯塔之间。',
        grammarTipEn: 'Pattern: between + A + and + B. between the two gates, between you and me.',
        grammarTipZh: '句型：between A and B（在 A 和 B 之间）。'
    },
    'under the dock': {
        term: 'under the dock',
        partOfSpeech: 'preposition · place',
        meaningEn: 'under the dock = below the wooden platform where boats stop.',
        meaningZh: 'under the dock = 在码头下面（dock = 码头）。',
        grammarTipEn: 'under + place. A dock is a wooden platform by the water where boats stop.',
        grammarTipZh: 'under + 地点：under the dock。dock 意为“码头”。'
    },
    took: {
        term: 'took',
        partOfSpeech: 'verb · past',
        meaningEn: 'took = did take; carried something away or to someone. take → took.',
        meaningZh: 'took 是 take（拿走；带走）的不规则过去式。',
        grammarTipEn: 'take → took, irregular (no -ed): He took it to Lin.',
        grammarTipZh: 'take → took，不规则变化，不加 -ed。'
    },
    gave: {
        term: 'gave',
        partOfSpeech: 'verb · past',
        meaningEn: 'gave = did give; handed something to someone. give → gave.',
        meaningZh: 'gave 是 give（给）的不规则过去式。',
        grammarTipEn: 'give → gave. Pattern: give someone something — The sailor gave them one warning.',
        grammarTipZh: 'give → gave。句型：give 某人 某物（gave them one warning）。'
    },
    'before the mist': {
        term: 'before the mist',
        partOfSpeech: 'preposition · time',
        meaningEn: 'before the mist = earlier than the time the mist comes in.',
        meaningZh: 'before（在……之前）：before the mist = 在雾来之前。',
        grammarTipEn: 'before + noun shows order in time: before breakfast, before the mist, before night.',
        grammarTipZh: 'before + 名词，表示“在……之前”。'
    },
    'grey mist': {
        term: 'grey mist',
        partOfSpeech: 'vocabulary',
        meaningEn: 'grey mist = a thin grey fog made of tiny water drops in the air; it makes it hard to see far.',
        meaningZh: 'grey mist = 灰色的薄雾（mist = 薄雾）。',
        grammarTipEn: 'mist is thin fog: you can still see a little through it. grey (UK) = gray (US).',
        grammarTipZh: 'mist 是薄雾，比 fog（浓雾）淡一些。grey 是英式拼写，美式写作 gray。'
    },
    ran: {
        term: 'ran',
        partOfSpeech: 'verb · past',
        meaningEn: 'ran = did run; moved fast on foot. run → ran.',
        meaningZh: 'ran 是 run（跑）的不规则过去式。',
        grammarTipEn: 'run → ran: the vowel changes, no -ed. Kai and Lin ran for the gangplank.',
        grammarTipZh: 'run → ran：元音变化，不加 -ed，要整体记住。'
    },
    'across the water': {
        term: 'across the water',
        partOfSpeech: 'preposition · place',
        meaningEn: 'across the water = from one side of the water to the other side.',
        meaningZh: 'across（穿过；到对面）：across the water = 到水的对岸。',
        grammarTipEn: 'across = from one side to the other: across the water, across the street.',
        grammarTipZh: 'across 表示“从一边到另一边”：across the water。'
    },
    crossed: {
        term: 'crossed',
        partOfSpeech: 'verb · past',
        meaningEn: 'crossed = went from one side to the other (cross + ed). The ferry crossed the harbor.',
        meaningZh: 'crossed 是 cross（穿过；渡过）的过去式。',
        grammarTipEn: 'cross ends in -ss, so just add -ed: cross → crossed.',
        grammarTipZh: 'cross 以 ss 结尾，直接加 -ed：cross → crossed。'
    },
    'on the far shore': {
        term: 'on the far shore',
        partOfSpeech: 'preposition · place',
        meaningEn: 'on the far shore = on the land across the water, on the far side (a shore is land beside the sea).',
        meaningZh: 'on the far shore = 在遥远的对岸（shore = 岸边）。',
        grammarTipEn: 'far = not near. Pattern: on the far + place. shore = land beside the sea.',
        grammarTipZh: 'far 表示“远的”；shore 意为“岸”。on the far shore = 在对岸。'
    },
    guided: {
        term: 'guided',
        partOfSpeech: 'verb · past',
        meaningEn: 'guided = showed the way (guide + ed). The lighthouse lamp guided them home.',
        meaningZh: 'guided 是 guide（指引；带领）的过去式。',
        grammarTipEn: 'guide ends in -e, so the past adds only -d: guide → guided.',
        grammarTipZh: 'guide 以 e 结尾，过去式只加 -d：guide → guided。'
    },
    'in kai\'s pocket': {
        term: 'in Kai’s pocket',
        partOfSpeech: 'preposition · place',
        meaningEn: 'in Kai’s pocket = inside the small bag sewn into Kai’s clothes.',
        meaningZh: 'in Kai’s pocket = 在 Kai 的口袋里。',
        grammarTipEn: 'in = inside. A name + ’s shows whose: Kai’s pocket, Ava’s map.',
        grammarTipZh: 'in 表示“在……里面”。人名 + ’s 表示“某人的”：Kai’s pocket（Kai 的口袋）。'
    },

    // ---------------------------------------------------------------------------------------------
    // Chapter 4 · Lantern Market of Irregular Verbs (shape-shifting past, routines, clues)
    // ---------------------------------------------------------------------------------------------
    lights: {
        term: 'lights',
        partOfSpeech: 'verb · 3rd-person -s',
        meaningEn: 'lights = makes something start to shine or burn (light + s). Hana lights the first lantern.',
        meaningZh: 'lights 是 light（点亮）的第三人称单数形式：把灯点亮。',
        grammarTipEn: 'light → lights for one person: Hana lights. Its past is lit: Yesterday Hana lit the lamp.',
        grammarTipZh: '主语是单个人时，light 加 -s；它的过去式是 lit。'
    },
    'between the two old gates': {
        term: 'between the two old gates',
        partOfSpeech: 'preposition · place',
        meaningEn: 'between the two old gates = in the space that separates the two old gates.',
        meaningZh: 'between the two old gates = 在两座古老的大门之间。',
        grammarTipEn: 'between + the two + plural noun: between the two gates.',
        grammarTipZh: '句型：between the two + 复数名词（在两者之间）。'
    },
    comes: {
        term: 'comes',
        partOfSpeech: 'verb · 3rd-person -s',
        meaningEn: 'comes = arrives; moves toward here (come + s). Kai comes to help.',
        meaningZh: 'comes 是 come（来）的第三人称单数形式。',
        grammarTipEn: 'come → comes for he / she / it. Its past is came: Yesterday Kai came.',
        grammarTipZh: 'come → comes（第三人称单数）；过去式是 came。'
    },
    made: {
        term: 'made',
        partOfSpeech: 'verb · past',
        meaningEn: 'made = did make; built or created something. make → made.',
        meaningZh: 'made 是 make（制作；做）的不规则过去式。',
        grammarTipEn: 'make → made: the spelling changes and there is no -ed. Kai made a paper lantern.',
        grammarTipZh: 'make → made：拼写变化，不加 -ed。'
    },
    wrote: {
        term: 'wrote',
        partOfSpeech: 'verb · past',
        meaningEn: 'wrote = did write; put words on paper or a ribbon. write → wrote.',
        meaningZh: 'wrote 是 write（写）的不规则过去式。',
        grammarTipEn: 'write → wrote, irregular: Hana wrote a wish on a red ribbon.',
        grammarTipZh: 'write → wrote，不规则变化，不加 -ed。'
    },
    'beside the lantern': {
        term: 'beside the lantern',
        partOfSpeech: 'preposition · place',
        meaningEn: 'beside the lantern = next to the lantern.',
        meaningZh: 'beside the lantern = 在灯笼旁边。',
        grammarTipEn: 'beside = next to: beside the lantern, beside the fountain.',
        grammarTipZh: 'beside 意为“在……旁边”。'
    },
    'last sunday': {
        term: 'last Sunday',
        partOfSpeech: 'clue phrase',
        meaningEn: 'last Sunday = the Sunday before today, the most recent one.',
        meaningZh: 'last Sunday = 上周日。',
        grammarTipEn: 'last + time (last Sunday, last night, last week) is a past-time clue: Last Sunday Kai bought …',
        grammarTipZh: 'last + 时间（last Sunday 上周日、last week 上周）是过去时间的标志词，动词用过去式。'
    },
    bought: {
        term: 'bought',
        partOfSpeech: 'verb · past',
        meaningEn: 'bought = did buy; paid money for something. buy → bought.',
        meaningZh: 'bought 是 buy（买）的不规则过去式。',
        grammarTipEn: 'buy → bought, irregular (no -ed): Kai bought a bag of tea lights.',
        grammarTipZh: 'buy → bought，不规则变化，不加 -ed。'
    },
    'near the far gate': {
        term: 'near the far gate',
        partOfSpeech: 'preposition · place',
        meaningEn: 'near the far gate = not far from the gate on the far side.',
        meaningZh: 'near the far gate = 在远处那扇门的附近。',
        grammarTipEn: 'near + place. far = the one across the market, not close by.',
        grammarTipZh: 'near + 地点；far 表示“远的”。'
    },
    dim: {
        term: 'dim',
        partOfSpeech: 'adjective',
        meaningEn: 'dim = not bright; giving only a little light.',
        meaningZh: 'dim = 昏暗的；光线微弱的。',
        grammarTipEn: 'dim is the opposite of bright: The lanterns were dim, so Hana lit her lamp.',
        grammarTipZh: 'dim（昏暗的）与 bright（明亮的）意思相反。'
    },
    'the smallest bun': {
        term: 'the smallest bun',
        partOfSpeech: 'vocabulary',
        meaningEn: 'the smallest bun = the tiniest of all the buns (a bun is a small round bread).',
        meaningZh: 'the smallest bun = 最小的那个面包（bun = 小圆面包）。',
        grammarTipEn: 'small → smaller → the smallest. Use the + -est when comparing three or more things.',
        grammarTipZh: 'small → smaller → smallest；三者或以上比较时用 the + -est（最……的）。'
    },
    came: {
        term: 'came',
        partOfSpeech: 'verb · past',
        meaningEn: 'came = did come; arrived or moved toward here. come → came.',
        meaningZh: 'came 是 come（来）的不规则过去式。',
        grammarTipEn: 'come → came, irregular: That evening the lantern makers came.',
        grammarTipZh: 'come → came，不规则变化。'
    },
    'between the two gates': {
        term: 'between the two gates',
        partOfSpeech: 'preposition · place',
        meaningEn: 'between the two gates = in the space that separates the two gates.',
        meaningZh: 'between the two gates = 在两座大门之间。',
        grammarTipEn: 'between + the two + plural noun: between the two gates.',
        grammarTipZh: '句型：between the two + 复数名词（在两者之间）。'
    },
    'under her coat': {
        term: 'under her coat',
        partOfSpeech: 'preposition · place',
        meaningEn: 'under her coat = beneath the coat, covered by it.',
        meaningZh: 'under her coat = 在她的外套下面（被外套盖住）。',
        grammarTipEn: 'under + noun phrase with a possessive: under her coat, in his pocket.',
        grammarTipZh: 'under + 名词短语：under her coat。her 表示“她的”。'
    },
    'at midnight': {
        term: 'at midnight',
        partOfSpeech: 'preposition · time',
        meaningEn: 'at midnight = at 12 o’clock at night, in the middle of the night.',
        meaningZh: 'at midnight = 在午夜（夜里十二点）。',
        grammarTipEn: 'at + a point of time: at midnight, at dawn, at noon.',
        grammarTipZh: 'at + 时间点：at midnight（午夜）、at noon（正午）。'
    },
    'bright as day': {
        term: 'bright as day',
        partOfSpeech: 'vocabulary',
        meaningEn: 'bright as day = very bright, as bright as daytime (even though it is night).',
        meaningZh: 'bright as day = 亮得如同白昼。',
        grammarTipEn: 'as … as compares two things: bright as day, as quiet as a mouse.',
        grammarTipZh: 'as … as（像……一样）用来比较：bright as day。'
    },
    'under a warm red glow': {
        term: 'under a warm red glow',
        partOfSpeech: 'preposition · place',
        meaningEn: 'under a warm red glow = beneath the soft red light the lanterns give off.',
        meaningZh: 'under a warm red glow = 在温暖的红光之下（glow = 柔和的光）。',
        grammarTipEn: 'Adjectives come in a usual order before a noun: feeling + colour + noun: a warm red glow.',
        grammarTipZh: '形容词在名词前有惯用顺序：感受 + 颜色 + 名词：a warm red glow。'
    },

    // ---------------------------------------------------------------------------------------------
    // Chapter 5 · Cloudbridge Weather Station (Bridge Track: shape-shifting past, pronouns)
    // ---------------------------------------------------------------------------------------------
    records: {
        term: 'records',
        partOfSpeech: 'verb · 3rd-person -s',
        meaningEn: 'records = writes down so it can be kept (record + s). Mei records the reading in the logbook.',
        meaningZh: 'records 是 record（记录）的第三人称单数形式：把读数记下来。',
        grammarTipEn: 'Mei is one person, so the verb takes -s. A logbook is a book for writing down daily readings.',
        grammarTipZh: '主语 Mei 是一个人，动词加 -s。logbook 意为“记录本”。'
    },
    'beside the old signal tower': {
        term: 'beside the old signal tower',
        partOfSpeech: 'preposition · place',
        meaningEn: 'beside the old signal tower = next to the tall tower that sends signals.',
        meaningZh: 'beside the old signal tower = 在旧信号塔旁边。',
        grammarTipEn: 'beside = next to. Adjectives come before the noun in English: the old signal tower.',
        grammarTipZh: 'beside 意为“在……旁边”。英语里形容词放在名词前：the old signal tower。'
    },
    flew: {
        term: 'flew',
        partOfSpeech: 'verb · past',
        meaningEn: 'flew = did fly; moved through the air, or made something move through the air. fly → flew.',
        meaningZh: 'flew 是 fly（飞；放飞）的不规则过去式。',
        grammarTipEn: 'fly → flew, irregular. You can fly a kite: Mei flew the last signal kite.',
        grammarTipZh: 'fly → flew，不规则变化。fly a kite = 放风筝。'
    },
    knew: {
        term: 'knew',
        partOfSpeech: 'verb · past',
        meaningEn: 'knew = did know; had it in your mind as a fact. know → knew.',
        meaningZh: 'knew 是 know（知道）的不规则过去式。',
        grammarTipEn: 'know → knew, irregular: Rowan knew the weather would turn.',
        grammarTipZh: 'know → knew，不规则变化。'
    },
    kept: {
        term: 'kept',
        partOfSpeech: 'verb · past',
        meaningEn: 'kept = did keep; held something or made it stay the same. keep → kept. Mei kept the logbook open.',
        meaningZh: 'kept 是 keep（保持；保存）的不规则过去式。',
        grammarTipEn: 'keep → kept: the vowel changes. Pattern: keep + noun + adjective — kept the logbook open.',
        grammarTipZh: 'keep → kept：元音变化。句型：keep + 名词 + 形容词（保持某物某种状态）：kept the logbook open。'
    },
    'above the roof': {
        term: 'above the roof',
        partOfSpeech: 'preposition · place',
        meaningEn: 'above the roof = higher than the roof, over it.',
        meaningZh: 'above the roof = 在屋顶上方。',
        grammarTipEn: 'above = higher than, not touching: above the roof, above the door.',
        grammarTipZh: 'above 表示“在……上方”（不接触）。'
    },
    'three brass dials': {
        term: 'three brass dials',
        partOfSpeech: 'vocabulary',
        meaningEn: 'three brass dials = three round, shiny measuring faces (a dial shows a number with a needle; brass is a golden metal).',
        meaningZh: 'three brass dials = 三个黄铜表盘（dial = 表盘，brass = 黄铜）。',
        grammarTipEn: 'Order: number + material + noun: three brass dials, two paper lanterns.',
        grammarTipZh: '顺序：数词 + 材料 + 名词：three brass dials。'
    },
    gust: {
        term: 'gust',
        partOfSpeech: 'noun',
        meaningEn: 'a gust = a sudden, strong push of wind.',
        meaningZh: 'gust = 一阵狂风；阵风。',
        grammarTipEn: 'a gust of wind. It is countable: a gust, two gusts. It rhymes with must.',
        grammarTipZh: 'a gust (of wind) = 一阵（狂）风，是可数名词。'
    },
    'tied down': {
        term: 'tied down',
        partOfSpeech: 'verb · past',
        meaningEn: 'tied down = fastened with rope or string so it stays put (tie down, in the past).',
        meaningZh: 'tied down 是 tie down（系牢；固定）的过去式。',
        grammarTipEn: 'tie ends in -e, so the past adds only -d: tie → tied. Mei tied down the kites.',
        grammarTipZh: 'tie 以 e 结尾，过去式只加 -d：tie → tied。'
    },
    told: {
        term: 'told',
        partOfSpeech: 'verb · past',
        meaningEn: 'told = did tell; said something to someone. tell → told.',
        meaningZh: 'told 是 tell（告诉）的不规则过去式。',
        grammarTipEn: 'tell → told. Pattern: tell someone to do something — Old Wren told the climbers to wait.',
        grammarTipZh: 'tell → told。句型：tell 某人 to do（叫某人做某事）。'
    },
    'its cloudy surface': {
        term: 'its cloudy surface',
        partOfSpeech: 'pronoun',
        meaningEn: 'its = of the thing already mentioned (here, the storm glass). its cloudy surface = the glass’s own cloudy, not-clear surface.',
        meaningZh: 'its（它的）：指前文提到的事物（这里是风暴镜）。its cloudy surface = 它那浑浊的表面。',
        grammarTipEn: 'its (no apostrophe) = of it. it’s = it is. Look back for the thing its refers to.',
        grammarTipZh: 'its（它的）指事物，不带撇号；it’s = it is。往前找 its 指的东西。'
    },
    'in the night': {
        term: 'in the night',
        partOfSpeech: 'preposition · time',
        meaningEn: 'in the night = during the night, while it was dark.',
        meaningZh: 'in the night = 在夜里。',
        grammarTipEn: 'in the night = during one particular night; at night = at any night time, in general.',
        grammarTipZh: 'in the night 表示“在（某个）夜里”；at night 泛指“在夜间”。'
    },
    'a rainbow arched over the ridge': {
        term: 'a rainbow arched over the ridge',
        partOfSpeech: 'verb · past',
        meaningEn: 'arched = formed an arch, a curved shape (arch + ed). A rainbow arched over the ridge = a curved rainbow appeared above the hilltop.',
        meaningZh: 'arched 是 arch（拱起；成拱形）的过去式：a rainbow arched over the ridge = 一道彩虹跨过山脊。',
        grammarTipEn: 'arch ends in -ch, so the past just adds -ed: arch → arched. over = above.',
        grammarTipZh: 'arch 以 ch 结尾，过去式直接加 -ed：arch → arched。over 表示“在……上方”。'
    },

    // ---------------------------------------------------------------------------------------------
    // Chapter 6 · Archive of Forgotten Letters (Bridge Track: shape-shifting past, postmark clues)
    // ---------------------------------------------------------------------------------------------
    'at eight o\'clock': {
        term: 'at eight o’clock',
        partOfSpeech: 'preposition · time',
        meaningEn: 'at eight o’clock = when the clock shows 8:00.',
        meaningZh: 'at eight o’clock = 在八点钟。',
        grammarTipEn: 'at + clock time: at eight o’clock, at eight thirty (8:30).',
        grammarTipZh: '钟点前用 at：at eight o’clock（在八点）。'
    },
    sorts: {
        term: 'sorts',
        partOfSpeech: 'verb · 3rd-person -s',
        meaningEn: 'sorts = puts things into groups by kind (sort + s). Taro sorts the letters by their wax stamps.',
        meaningZh: 'sorts 是 sort（分类；整理）的第三人称单数形式。',
        grammarTipEn: 'Pattern: sort + things + by + what. Taro is one person, so the verb takes -s.',
        grammarTipZh: '句型：sort + 物 + by + 依据（按……分类）。主语是单个人，动词加 -s。'
    },
    wipes: {
        term: 'wipes',
        partOfSpeech: 'verb · 3rd-person -s',
        meaningEn: 'wipes = cleans by rubbing with a cloth (wipe + s). Clara wipes the sorting desk.',
        meaningZh: 'wipes 是 wipe（擦；擦拭）的第三人称单数形式。',
        grammarTipEn: 'wipe ends in -e, so add only -s: wipe → wipes. Its past is wiped.',
        grammarTipZh: 'wipe 以 e 结尾，只加 -s：wipes；过去式是 wiped。'
    },
    'behind the heavy oak door': {
        term: 'behind the heavy oak door',
        partOfSpeech: 'preposition · place',
        meaningEn: 'behind the heavy oak door = at the back of the big, heavy door made of oak wood.',
        meaningZh: 'behind the heavy oak door = 在厚重的橡木门后面。',
        grammarTipEn: 'behind + noun phrase: behind the heavy oak door. oak = a strong wood.',
        grammarTipZh: 'behind + 名词短语：behind the heavy oak door。oak 意为“橡木”。'
    },
    sent: {
        term: 'sent',
        partOfSpeech: 'verb · past',
        meaningEn: 'sent = did send; made something go to somebody. send → sent.',
        meaningZh: 'sent 是 send（寄；发送）的不规则过去式。',
        grammarTipEn: 'send → sent, irregular. Pattern: send something to someone — sent a postcard to the island.',
        grammarTipZh: 'send → sent，不规则变化。句型：send 某物 to 某人。'
    },
    it: {
        term: 'it',
        partOfSpeech: 'pronoun',
        meaningEn: 'it = one thing (not a person) that was already mentioned. Look back for its name.',
        meaningZh: 'it（它）：指前文提到过的那件事物。往前找一找它的名字。',
        grammarTipEn: 'When you meet it, look back for the thing’s name. At the start of a sentence it is written It.',
        grammarTipZh: '遇到 it，往前找它指的东西。在句首时写成大写的 It。'
    },
    'last week': {
        term: 'last week',
        partOfSpeech: 'clue phrase',
        meaningEn: 'last week = the seven days before this week.',
        meaningZh: 'last week = 上周。',
        grammarTipEn: 'last + time word is a past-time clue: last week, last night, last Sunday.',
        grammarTipZh: 'last + 时间词（last week 上周）是过去时间的标志词，动词用过去式。'
    },
    brought: {
        term: 'brought',
        partOfSpeech: 'verb · past',
        meaningEn: 'brought = did bring; carried something here with you. bring → brought.',
        meaningZh: 'brought 是 bring（带来）的不规则过去式。',
        grammarTipEn: 'bring → brought, irregular. bring = come with something; take = go with something.',
        grammarTipZh: 'bring → brought，不规则变化。bring 是“带来”，take 是“带走”。'
    },
    smudged: {
        term: 'smudged',
        partOfSpeech: 'verb · past',
        meaningEn: 'smudged = became blurry and dirty, its marks spread out (smudge + ed). The address had smudged in the damp.',
        meaningZh: 'smudged 是 smudge（弄脏；使模糊）的过去式：地址被潮气弄得模糊不清。',
        grammarTipEn: 'smudge ends in -e, so the past adds only -d: smudge → smudged.',
        grammarTipZh: 'smudge 以 e 结尾，过去式只加 -d：smudge → smudged。'
    },
    'close to the lamp': {
        term: 'close to the lamp',
        partOfSpeech: 'preposition · place',
        meaningEn: 'close to the lamp = very near the lamp.',
        meaningZh: 'close to（离……很近）：close to the lamp = 凑近灯。',
        grammarTipEn: 'close to + place: close to the lamp, close to the door. It means the same as near.',
        grammarTipZh: 'close to + 地点，表示“离……很近”，与 near 意思相近。'
    },
    'the line was closed': {
        term: 'the line was closed',
        partOfSpeech: 'clue phrase',
        meaningEn: 'the line was closed = the railway line was not open, so no trains could run on it.',
        meaningZh: 'the line was closed = 铁路线关闭了（was closed 表示“被关闭”的状态）。',
        grammarTipEn: 'was / were + closed describes a state in the past. The red flag is the clue that tells you this.',
        grammarTipZh: 'was / were + closed 表示过去的状态“关闭的”。红旗就是提示这一点的线索。'
    },
    'in armfuls': {
        term: 'in armfuls',
        partOfSpeech: 'vocabulary',
        meaningEn: 'in armfuls = in big amounts carried with both arms; as much as arms can hold.',
        meaningZh: 'in armfuls = 一大抱一大抱地（抱着很多东西）。',
        grammarTipEn: 'armful = what arms can hold (arm + -ful): a bag of coins, an armful of letters.',
        grammarTipZh: 'arm + -ful（充满）= armful（一抱之量）。in armfuls 表示“成抱地”。'
    },
    'stood empty': {
        term: 'stood empty',
        partOfSpeech: 'vocabulary',
        meaningEn: 'stood empty = was there with nobody in it; was empty (stand → stood, used like was).',
        meaningZh: 'stood empty = 空空地立在那里（stand 的过去式 stood，这里相当于 was）。',
        grammarTipEn: 'stand → stood, irregular. stand + adjective describes a state: stood empty.',
        grammarTipZh: 'stand → stood，不规则变化。stand + 形容词描述状态。'
    },
    'walking boots': {
        term: 'walking boots',
        partOfSpeech: 'vocabulary',
        meaningEn: 'walking boots = strong shoes for long walks outdoors.',
        meaningZh: 'walking boots = 远足靴；徒步鞋。',
        grammarTipEn: 'A verb + -ing before a noun says what something is for: walking boots (for walking), sorting desk (for sorting).',
        grammarTipZh: '动词 + -ing 放在名词前说明用途：walking boots（用来走远路的靴子）。'
    },
    'by dusk': {
        term: 'by dusk',
        partOfSpeech: 'preposition · time',
        meaningEn: 'by dusk = no later than the time the sun sets and it gets dark.',
        meaningZh: 'by dusk = 到黄昏时分（之前）。',
        grammarTipEn: 'by + time = not later than that time: by dusk, by six o’clock, by Friday. dusk = just after sunset.',
        grammarTipZh: 'by + 时间表示“不迟于；到……为止”。dusk 意为“黄昏”。'
    },
    'behind the oak door': {
        term: 'behind the oak door',
        partOfSpeech: 'preposition · place',
        meaningEn: 'behind the oak door = at the back of the door made of oak wood.',
        meaningZh: 'behind the oak door = 在橡木门后面。',
        grammarTipEn: 'behind + place: behind the oak door, behind the heavy oak door.',
        grammarTipZh: 'behind + 地点：behind the oak door。'
    }
};

/**
 * The note for a highlighted word or phrase, or `undefined` when the glossary has none (the caller then
 * keeps the plain, non-interactive underline). Case-insensitive and apostrophe-normalised, so `She`,
 * `she`, `at nine o'clock` and `at nine o’clock` all find their entry.
 */
export function lookupStoryWordNote(word: string): StoryWordNote | undefined {
    const key = normalizeStoryWordKey(word);
    if (!key || !Object.prototype.hasOwnProperty.call(STORY_WORD_GLOSSARY, key)) return undefined;
    return STORY_WORD_GLOSSARY[key];
}
