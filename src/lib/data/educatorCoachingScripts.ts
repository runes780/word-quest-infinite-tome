import type { LearningEvent } from '@/db/db';
import { LEARNING_OBJECTIVES, getLearningObjective, mapSkillTagToObjectiveId, type LearningObjectiveId } from './learningObjectives';
import { getGremlin, gremlinForCauseTag, gremlinName, type GremlinId } from './gremlins';
import { isQualifyingAnswerEvent } from './storyCodex';

/**
 * Educator Coaching Scripts · 2-Minute Home & Classroom Coaching Ideas.
 *
 * The Guardian Dashboard and the Family Learning Note say honestly *which* skills still need practice.
 * Busy guardians and teachers then face a different question: "…and what do I actually do about it,
 * without lecturing or giving the answer away?" This module answers that with a fixed, bilingual
 * (EN + ZH) coaching script for every canonical learning objective, each one paired with the
 * Misconception Gremlin that owns the objective so the grown-up can name the trick, never the child.
 *
 * What every script carries (all four fields exist in both languages, always):
 *   - a concrete 2-minute activity that needs only paper, pencil, or conversation — never a screen;
 *   - one gentle Socratic question to ask instead of correcting;
 *   - the typical misconception clue to watch for, phrased as a clue ("you might notice…"), never a
 *     label on the learner.
 *
 * Invariants (the same discipline as `longitudinalTrajectory.ts`):
 *  - Pure and deterministic: no React, no Dexie runtime, no DOM, no network, no AI. `LearningEvent`
 *    is a type-only import. The input is never mutated and may arrive in any order.
 *  - Authored, fixed content: a script is static copy reviewed by humans before it ships. Nothing here
 *    is generated, personalised with free text, or persisted.
 *  - Zero PII: no names, no contacts, no school or classroom records, no question text. Example
 *    sentences use roles, animals and "I" only. The selector reads objective ids, counts and tags —
 *    never a question, an answer, or a timestamp more precise than a 4-week window.
 *  - Support evidence, never a judgement: the selector ranks objectives by transparent counts so a
 *    grown-up can pick one helpful idea. It feeds no mastery, FSRS, reward, review schedule, receipt
 *    or provider, and an objective with no signals is simply left alone.
 *
 * Why these activities (design evidence, kept out of the parent-facing copy on purpose):
 *   - Naming who does the action before choosing the verb form (present_simple) is a prompt-for-
 *     agreement recast: the learner retrieves the subject → `-s` rule instead of being told the form.
 *   - Sorting regular vs irregular past forms into two columns (past_tense_basic) is a classification
 *     task that makes the "add -ed / shape-shift" contrast explicit instead of implicit.
 *   - Guessing a mystery or invented word from a full sentence (vocab_context_meaning) is the classic
 *     context-clue exercise: a nonsense word forces the surrounding words to do the work.
 *   - Putting the name back into the sentence in place of a pronoun (pronoun_reference) is the
 *     substitution check readers use to resolve a referent; it turns a guess into a testable one.
 *   - Sorting in / on / at by the kind of time first (preposition_place_time) builds the discriminative
 *     cue (clock time → day → longer) before the answer, which is what the Signpost Gremlin targets.
 *   - Putting a finger on the proving sentence before answering (reading_detail) is text-based
 *     question answering with citation: locating the answer replaces answering from memory.
 *   - A detective guess that must name two clues from the text (reading_inference) separates an
 *     informed inference from a guess and shows that several answers can be supported.
 */

export type CoachingLanguage = 'en' | 'zh';

export interface EducatorCoachingScript {
    readonly objectiveId: LearningObjectiveId;
    /** The Misconception Gremlin that owns the objective (reading_detail and reading_inference share Fog-Clue). */
    readonly gremlinId: GremlinId;
    /** Short name of the activity for the card header. */
    readonly activityTitleEn: string;
    readonly activityTitleZh: string;
    /** What is needed: always paper-and-pencil or conversation only. */
    readonly materialsEn: string;
    readonly materialsZh: string;
    /** The concrete 2-minute, screen-free mini-activity. */
    readonly twoMinuteActivityEn: string;
    readonly twoMinuteActivityZh: string;
    /** Two to four short steps, in order. */
    readonly stepsEn: readonly string[];
    readonly stepsZh: readonly string[];
    /** One gentle Socratic question to ask instead of correcting. */
    readonly sayThisInsteadEn: string;
    readonly sayThisInsteadZh: string;
    /** The typical misconception clue to notice. A clue, never a label. */
    readonly watchForEn: string;
    readonly watchForZh: string;
}

export const EDUCATOR_COACHING_SCRIPTS: readonly EducatorCoachingScript[] = [
    {
        objectiveId: 'present_simple',
        gremlinId: 'echo-skip',
        activityTitleEn: 'Who Does It? Add the -s',
        activityTitleZh: '谁在做？补上 -s',
        materialsEn: 'Just talking, or one scrap of paper and a pencil',
        materialsZh: '只需聊一聊，或一张草稿纸和一支笔',
        twoMinuteActivityEn: 'Take turns saying one thing a person or pet does every day. Name who does it first; if it is one person or one animal, the verb gets its little -s.',
        twoMinuteActivityZh: '轮流说出某个人或宠物每天做的事。先说清是谁做的：如果是一个人或一只小动物，动词就要带上小小的 -s。',
        stepsEn: [
            'Pick a “who” together: a family member, the cat, a neighbour, or “I”.',
            'Your learner says one daily sentence about that who, for example “My cat sleeps on the sofa.”',
            'The grown-up says one without the -s on purpose (“She walk to school…”). Your learner catches it and says it again. Swap roles.'
        ],
        stepsZh: [
            '一起选一个“谁”：家人、小猫、邻居，或者“我”。',
            '孩子用这个“谁”说一句每天都会做的事，例如 “My cat sleeps on the sofa.”',
            '大人故意说一句少了 -s 的话（“She walk to school…”），请孩子听出来并再说一遍。然后交换角色。'
        ],
        sayThisInsteadEn: 'Who is doing that — one person, or more than one?',
        sayThisInsteadZh: '这是谁在做——一个人，还是不止一个？',
        watchForEn: 'The little -s goes missing when one person or one animal does something (“She walk”, “My cat eat”). While the habit is still growing, this is a very common step.',
        watchForZh: '当一个人或一只小动物做某件事时，小小的 -s 常常会漏掉（“She walk”“My cat eat”）。习惯还在形成时，这是很常见的一步。'
    },
    {
        objectiveId: 'past_tense_basic',
        gremlinId: 'clock-thief',
        activityTitleEn: 'Two-Column Yesterday',
        activityTitleZh: '昨天两栏表',
        materialsEn: 'One scrap of paper split into two columns, and a pencil',
        materialsZh: '一张草稿纸分两栏，一支笔',
        twoMinuteActivityEn: 'Split a paper into two columns: “add -ed” and “shape-shifters”. Tell each other one thing you did yesterday and write each verb in its yesterday-form in the right column.',
        twoMinuteActivityZh: '把纸分成两栏：“加 -ed”和“会变形的词”。互相说一件昨天做的事，再把动词写成“昨天”的样子，放进对应的栏里。',
        stepsEn: [
            'Draw two columns. Title the left one “add -ed” (visit → visited) and the right one “shape-shifters” (go → went).',
            'Take turns: “Yesterday I …” Say the verb, then agree together which column it belongs to.',
            'Read the list aloud once at the end. Shape-shifters never take -ed (not “goed”; the past of see is saw).'
        ],
        stepsZh: [
            '画两栏。左栏写“加 -ed”（visit → visited），右栏写“会变形的词”（go → went）。',
            '轮流说 “Yesterday I …”，说出动词后，一起商量它该进哪一栏。',
            '最后一起把清单读一遍。会变形的词从不加 -ed（不说 “goed”；see 的过去式是 saw）。'
        ],
        sayThisInsteadEn: 'Which word in the sentence tells us this already happened?',
        sayThisInsteadZh: '句子里的哪个词告诉我们这件事已经发生了？',
        watchForEn: 'Two disguises of the Clock-Thief: a past-time word (yesterday, last week, ago) with a verb that never changed (“Yesterday I play…”), or -ed stuck onto a shape-shifter (“goed”, “seed”).',
        watchForZh: '时光偷词怪有两种把戏：一是有表示过去的时间词（yesterday、last week、ago），动词却没变（“Yesterday I play…”）；二是给会变形的词硬加上 -ed（“goed”“seed”）。'
    },
    {
        objectiveId: 'vocab_context_meaning',
        gremlinId: 'word-swap',
        activityTitleEn: 'Guess the Mystery Word',
        activityTitleZh: '猜猜神秘词',
        materialsEn: 'Any short English nearby (a picture book, a cereal box, a sign) or a made-up sentence; no dictionary yet',
        materialsZh: '手边任何简短的英文（绘本、麦片盒、路牌），或自己编一句话；先别翻词典',
        twoMinuteActivityEn: 'Choose one word your learner does not know yet, or invent one (“The room was so blenky that we opened every window”). Read the whole sentence together and guess what fits, using only the words around it.',
        twoMinuteActivityZh: '选一个孩子还不认识的词，或者干脆编一个（“The room was so blenky that we opened every window.”）。一起读完整个句子，只凭前后的词来猜它的意思。',
        stepsEn: [
            'Pick or invent one mystery word inside a full sentence, and read the sentence aloud together.',
            'Ask: “What is happening in the sentence? What would make sense in that gap?” Two or three sensible guesses are welcome.',
            'Ask: “Which words around it gave you the idea?” Name the clues together. Check the real meaning afterwards if you like.'
        ],
        stepsZh: [
            '在完整句子里选一个或编一个“神秘词”，一起把句子读出来。',
            '问：“句子里发生了什么？空格处填什么才说得通？”两三个合理的猜测都欢迎。',
            '问：“是周围的哪些词让你这样猜的？”一起说出线索。想核对真实词义的话，最后再查。'
        ],
        sayThisInsteadEn: 'Read the whole sentence aloud — what is happening around that word?',
        sayThisInsteadZh: '把整句话读出来——这个词周围发生了什么？',
        watchForEn: 'A first-impression pick: the option that looks familiar, or a Chinese meaning that fits the word on its own but not the sentence. A pause to reread the whole sentence usually settles it.',
        watchForZh: '凭第一印象选答案：挑了眼熟的那个，或者选了一个单词讲得通、放进句子却不通的中文意思。停下来把整句再读一遍，通常就能定下来。'
    },
    {
        objectiveId: 'pronoun_reference',
        gremlinId: 'mirror-trick',
        activityTitleEn: 'Who Is “She”? Prove It',
        activityTitleZh: '“她”是谁？说出来证明',
        materialsEn: 'Just talking, or two or three short sentences on scrap paper',
        materialsZh: '只需聊一聊，或在草稿纸上写两三个短句',
        twoMinuteActivityEn: 'Say a two-part sentence with a pronoun in it (“The vet smiled at the puppy because she was finally calm”). Your learner says who or what the pronoun points back to, then proves it by putting the name into the sentence.',
        twoMinuteActivityZh: '说一句由两小句组成、里面带代词的话（“The vet smiled at the puppy because she was finally calm.”）。请孩子说出代词往回指的是谁或什么，再把名称代回句子里证明。',
        stepsEn: [
            'Say or write one sentence where he, she, it or they could point at more than one thing.',
            'Ask: “Who does ‘she’ point back to?” Let your learner choose.',
            'Prove it together: say the sentence again with the name instead of the pronoun. If it still makes sense, the mirror is clear. Swap roles and let your learner trap you.'
        ],
        stepsZh: [
            '说或写一个句子，里面的 he、she、it 或 they 可以指向不止一个对象。',
            '问：“‘she’ 往回指的是谁？”让孩子来选。',
            '一起验证：把代词换回名称，再把句子说一遍。如果仍然通顺，影子就对上了。交换角色，让孩子来“难住”你。'
        ],
        sayThisInsteadEn: 'If you swap “she” for a name, which name still makes sense?',
        sayThisInsteadZh: '如果把 “she” 换成一个名字，换成哪个名字还说得通？',
        watchForEn: 'A quick guess at the nearest name, or the first name in the sentence, without testing the sentence. The Mirror-Trick wins whenever the “put the name back in” step is skipped.',
        watchForZh: '一眼就猜最近的名字，或者句子里最先出现的名字，却没有把名字代回去试一试。少了“代回去验证”这一步，影子指代怪就容易得手。'
    },
    {
        objectiveId: 'preposition_place_time',
        gremlinId: 'signpost',
        activityTitleEn: 'In, On, At: Sort the Signposts',
        activityTitleZh: 'in / on / at：给路牌分类',
        materialsEn: 'Three cups or three paper piles labelled in, on and at, plus small paper slips (or just talking)',
        materialsZh: '三个杯子或三堆纸，分别写上 in、on、at，再准备几张小纸条（也可以只动口）',
        twoMinuteActivityEn: 'Call out a time or a place (“7 o’clock”, “Monday”, “July”, “the table”, “the door”). Your learner sorts it under in, on or at, saying the sorting clue first: clock time, a day, or something longer.',
        twoMinuteActivityZh: '大人说出一个时间或地点（“7 o’clock”“Monday”“July”“the table”“the door”），孩子把它分到 in、on 或 at 下面，并先说出分类线索：是钟点、某一天，还是更长的时间。',
        stepsEn: [
            'Label three spots in, on and at.',
            'Call out times: “at” for clock time (at 7 o’clock, at noon), “on” for a day or date (on Monday, on 3 May), “in” for a month, a year or longer (in July, in 2026, in the morning). Your learner drops the slip and says the whole phrase.',
            'Play again with places: “in” for inside a space (in the box), “on” for a surface (on the table), “at” for a point (at the door, at school). Swap roles, and sometimes slip on purpose so your learner can catch you.'
        ],
        stepsZh: [
            '给三个位置分别标上 in、on、at。',
            '说时间：钟点用 at（at 7 o’clock、at noon），某天或日期用 on（on Monday、on 3 May），月份、年份或更长时间用 in（in July、in 2026、in the morning）。孩子把纸条放进去，并把整个短语说出来。',
            '再玩地点：在空间里用 in（in the box），在表面上用 on（on the table），在某个点用 at（at the door、at school）。交换角色，偶尔故意“失误”，让孩子来抓住你。'
        ],
        sayThisInsteadEn: 'Is that a clock time, a day, or something longer?',
        sayThisInsteadZh: '那是钟点、某一天，还是更长的时间？',
        watchForEn: 'The signposts spin when the kind of time is not sorted first: “in Monday”, “on July”, “at the morning”. Sorting aloud (“it is a day, so on”) usually steadies them.',
        watchForZh: '没先分清时间类型时，路牌就会转反：“in Monday”“on July”“at the morning”。先出声分类（“这是某一天，所以用 on”）通常就能稳住。'
    },
    {
        objectiveId: 'reading_detail',
        gremlinId: 'fog-clue',
        activityTitleEn: 'Proof Hunt: Put Your Finger on It',
        activityTitleZh: '找证据：手指按住它',
        materialsEn: 'Any short English at home (a picture-book page, a snack packet, a bus timetable); three or four sentences is enough',
        materialsZh: '家里任何简短的英文（一页绘本、零食包装、公交时刻表）；三四句话就够',
        twoMinuteActivityEn: 'Read a few sentences together. Ask one simple who / what / where / when question. The rule: before answering, your learner puts a finger on the exact sentence that proves it.',
        twoMinuteActivityZh: '一起读几句话，问一个简单的 who / what / where / when 问题。规则是：回答之前，孩子先用手指按住能证明答案的那个句子。',
        stepsEn: [
            'Choose three or four sentences and read them aloud together, once.',
            'Ask one question whose answer is written down word for word (“Where was the cat?”).',
            'Your learner points to the proving sentence first, then answers. Swap roles: your learner asks, you point.'
        ],
        stepsZh: [
            '选三四句话，一起出声读一遍。',
            '问一个答案原样写在文中的问题（“Where was the cat?”）。',
            '孩子先指出能证明的那个句子，再回答。交换角色：孩子提问，你来指。'
        ],
        sayThisInsteadEn: 'Where does the text say that — can you put your finger on the sentence that proves it?',
        sayThisInsteadZh: '文中哪里是这么写的——你能用手指按住证明它的那个句子吗？',
        watchForEn: 'An answer that sounds sensible but is not written anywhere on the page, or an answer given without looking back. A gentle “show me the sentence” turns the fog into a search.',
        watchForZh: '答案听起来合理，页面上却找不到；或者没有回看就作答。一句温和的“指给我看是哪句”，就能把迷雾变成寻宝。'
    },
    {
        objectiveId: 'reading_inference',
        gremlinId: 'fog-clue',
        activityTitleEn: 'Detective Guess with Two Clues',
        activityTitleZh: '小侦探：一个猜测，两条线索',
        materialsEn: 'Any short English, or one made-up two-sentence mini-story; no paper needed',
        materialsZh: '任何简短的英文，或自己编一个两句话的小故事；不需要纸笔',
        twoMinuteActivityEn: 'Read two or three sentences that hint at something without saying it (“The boots by the door were soaked, and there was a puddle”). Ask: “What happened?” Your learner answers, then names two clues from the text.',
        twoMinuteActivityZh: '读两三句没有明说、只有暗示的话（“The boots by the door were soaked, and there was a puddle.”）。问：“发生了什么？”孩子先回答，再从文中说出两条线索。',
        stepsEn: [
            'Read a short passage that hints at something without saying it outright.',
            'Ask: “What do you think happened?” Welcome every sensible guess — this is detective work, so more than one answer can make sense.',
            'Ask: “What in the story makes you think that?” Name two clues together. If only one can be found, that is a sign to reread, not a reason to stop.'
        ],
        stepsZh: [
            '读一小段没有明说、只有暗示的文字。',
            '问：“你觉得发生了什么？”合理的猜测都欢迎——这是侦探工作，说得通的答案可以不止一个。',
            '问：“故事里是什么让你这样想？”一起说出两条线索。如果只找到一条，那是需要再读一遍的信号，而不是停下的理由。'
        ],
        sayThisInsteadEn: 'What in the story makes you think that?',
        sayThisInsteadZh: '故事里是什么让你这样想？',
        watchForEn: 'An answer that is true in general but not supported by this text, or a quick “I just know”. Asking for two clues from the page separates a guess from reading between the lines.',
        watchForZh: '答案在一般情况下是对的，却不是这段文字支持的；或者脱口而出“我就是知道”。请孩子从文中找两条线索，这能把猜测和“读出言外之意”区分开。'
    }
];

const SCRIPT_BY_OBJECTIVE: ReadonlyMap<LearningObjectiveId, EducatorCoachingScript> = new Map(
    EDUCATOR_COACHING_SCRIPTS.map((script) => [script.objectiveId, script] as const)
);

/**
 * Calm, foundational order used when the evidence is still sparse (and to fill a second slot):
 * the two conversation-only starters first, then the other objectives without a prerequisite, then
 * the two that build on them. A permutation of the catalog, pinned by test.
 */
export const COACHING_FALLBACK_ORDER: readonly LearningObjectiveId[] = [
    'present_simple',
    'past_tense_basic',
    'vocab_context_meaning',
    'preposition_place_time',
    'reading_detail',
    'pronoun_reference',
    'reading_inference'
];

export function getCoachingScript(objectiveId?: string | null): EducatorCoachingScript | undefined {
    if (!objectiveId || typeof objectiveId !== 'string') return undefined;
    return SCRIPT_BY_OBJECTIVE.get(objectiveId as LearningObjectiveId);
}

/** Localised, ready-to-render view of one script. Names come from the canonical catalogs, never from stored text. */
export interface CoachingScriptView {
    objectiveId: LearningObjectiveId;
    objectiveTitle: string;
    gremlinName: string;
    /** Short visual motif (`-ed`, `in/on/at`, …) so the Gremlin is never identified by colour alone. */
    glyph: string;
    /** Colour-blind-safe accent of the Gremlin, for decorative icons only (never for text: some are below 3:1 on white). */
    accentHex: string;
    activityTitle: string;
    materials: string;
    twoMinuteActivity: string;
    steps: readonly string[];
    sayThisInstead: string;
    watchFor: string;
}

export function coachingScriptView(script: EducatorCoachingScript, language: CoachingLanguage = 'en'): CoachingScriptView {
    const zh = language === 'zh';
    const gremlin = getGremlin(script.gremlinId);
    const objective = getLearningObjective(script.objectiveId);
    return {
        objectiveId: script.objectiveId,
        objectiveTitle: objective ? (zh ? objective.titleZh : objective.title) : script.objectiveId,
        gremlinName: gremlin ? gremlinName(gremlin, language) : script.gremlinId,
        glyph: gremlin?.glyph ?? '',
        accentHex: gremlin?.accent.hex ?? '#475569',
        activityTitle: zh ? script.activityTitleZh : script.activityTitleEn,
        materials: zh ? script.materialsZh : script.materialsEn,
        twoMinuteActivity: zh ? script.twoMinuteActivityZh : script.twoMinuteActivityEn,
        steps: zh ? script.stepsZh : script.stepsEn,
        sayThisInstead: zh ? script.sayThisInsteadZh : script.sayThisInsteadEn,
        watchFor: zh ? script.watchForZh : script.watchForEn
    };
}

/* ---------------------------------------------------------------------------------------------- */
/* Copy for the dashboard card and the Family Learning Note                                         */
/* ---------------------------------------------------------------------------------------------- */

export interface CoachingReasonCopy {
    /** `{count}` is the number of open notebook rows. */
    openMistakes: string;
    needsPractice: string;
    /** `{correct}` / `{attempts}` are all-answer counts. */
    lowAccuracy: string;
    /** `{correct}` / `{attempts}` are no-hint answer counts from the last 4 weeks. */
    lowIndependentAccuracy: string;
    /** `{count}` / `{week}` are slips in the last 4 weeks and in the last 7 days. */
    recentSlips: string;
}

export interface CoachingCardCopy {
    title: string;
    subtitle: string;
    panelLabel: string;
    show: string;
    hide: string;
    /** `{list}` is the skill list shown while collapsed. */
    summaryEvidence: string;
    /** The calm line used when no objective had any signal; `{list}` is the skill list. */
    summaryFallback: string;
    pickedTag: string;
    starterTag: string;
    /** `{list}` joins the reason phrases of one pick. */
    pickedBecause: string;
    /** Ends with its own colon, so Chinese can use a full-width one. */
    materialsLabel: string;
    stepsLabel: string;
    /** Appended to the activity title, e.g. "about 2 minutes". */
    durationLabel: string;
    askLabel: string;
    watchLabel: string;
    evidenceNote: string;
    reasons: CoachingReasonCopy;
}

export const COACHING_CARD_COPY: Readonly<Record<CoachingLanguage, CoachingCardCopy>> = {
    en: {
        title: '2-Minute Home & Classroom Coaching Ideas',
        subtitle: 'Short, screen-free things to say and do together, chosen from what came up in recent practice. One clue at a time — never a label.',
        panelLabel: '2-minute coaching ideas',
        show: 'Show the 2-minute ideas',
        hide: 'Hide the 2-minute ideas',
        summaryEvidence: 'Chosen from recent practice: {list}.',
        summaryFallback: 'Not much practice recorded yet — these conversation starters work for anyone: {list}.',
        pickedTag: 'Chosen from practice',
        starterTag: 'Calm starter',
        pickedBecause: 'Why this one: {list}.',
        materialsLabel: 'You need:',
        stepsLabel: 'How it goes',
        durationLabel: 'about 2 minutes',
        askLabel: 'Instead of correcting, ask',
        watchLabel: 'You might notice',
        evidenceNote: 'These ideas come from built-in local guides: no AI, and nothing about the learner leaves this device. One clue is not a conclusion; if the same clue keeps showing up for a few weeks, a quick chat with the teacher can help.',
        reasons: {
            openMistakes: '{count} notebook page(s) still to revisit',
            needsPractice: 'still being practised',
            lowAccuracy: '{correct} of {attempts} answers correct so far',
            lowIndependentAccuracy: '{correct} of {attempts} no-hint answers correct in the last 4 weeks',
            recentSlips: '{count} slip(s) in the last 4 weeks ({week} this week)'
        }
    },
    zh: {
        title: '2 分钟家庭与课堂引导建议',
        subtitle: '离开屏幕也能一起做的简短小活动，根据近期练习中出现的线索挑选。一次只看一条线索——这不是给孩子贴标签。',
        panelLabel: '2 分钟引导建议',
        show: '展开 2 分钟建议',
        hide: '收起 2 分钟建议',
        summaryEvidence: '根据近期练习挑选：{list}。',
        summaryFallback: '练习记录还不算多——这几条聊天入门建议对谁都适用：{list}。',
        pickedTag: '来自近期练习',
        starterTag: '从容入门',
        pickedBecause: '为什么选它：{list}。',
        materialsLabel: '需要准备：',
        stepsLabel: '怎么做',
        durationLabel: '约 2 分钟',
        askLabel: '先别急着纠正，试着问',
        watchLabel: '你可能会注意到',
        evidenceNote: '这些建议来自内置的本地指南：不经过 AI，孩子的任何信息都只留在这台设备上。一条线索不是定论；如果同一线索持续出现几周，和老师聊一聊会很有帮助。',
        reasons: {
            openMistakes: '笔记本里还有 {count} 页待复习',
            needsPractice: '仍在练习中',
            lowAccuracy: '目前答对 {correct} 题，共 {attempts} 题',
            lowIndependentAccuracy: '最近 4 周不看提示的作答中，答对 {correct} 题，共 {attempts} 题',
            recentSlips: '最近 4 周有 {count} 次失误（本周 {week} 次）'
        }
    }
};

/** Copy for the one-tip takeaway on the printable Family Learning Note. Labels end with their own colon. */
export interface CoachingNoteCopy {
    title: string;
    askLabel: string;
    watchLabel: string;
}

export const COACHING_NOTE_COPY: Readonly<Record<CoachingLanguage, CoachingNoteCopy>> = {
    en: {
        title: 'One 2-minute coaching idea',
        askLabel: 'Instead of correcting, ask:',
        watchLabel: 'You might notice:'
    },
    zh: {
        title: '一个 2 分钟引导小建议',
        askLabel: '先别急着纠正，试着问：',
        watchLabel: '你可能会注意到：'
    }
};

/** Replaces every `{key}` placeholder once; unknown keys are left untouched (never become "undefined"). */
export function fillCoachingTemplate(template: string, values: Readonly<Record<string, string | number>>): string {
    return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

/* ---------------------------------------------------------------------------------------------- */
/* Priority selection                                                                               */
/* ---------------------------------------------------------------------------------------------- */

export type CoachingPickReason = 'open-mistakes' | 'needs-practice' | 'low-accuracy' | 'low-independent-accuracy' | 'recent-slips';

/** The transparent, count-only signals behind one objective's priority. */
export interface CoachingObjectiveSignal {
    readonly objectiveId: LearningObjectiveId;
    /** Sum of the weights below; `0` means "no signal, leave it alone". */
    readonly score: number;
    readonly reasons: readonly CoachingPickReason[];
    /** Open rows of the learner's mistake notebook mapped to this objective. */
    readonly openMistakes: number;
    /** Qualifying slips in the 4-week window, and how many of them in the last 7 days. */
    readonly recentSlips: number;
    readonly recentSlipsThisWeek: number;
    /** All-answer accuracy from the mastery row (or the mission-history skill row); `null` below the sample floor. */
    readonly accuracy: number | null;
    readonly accuracyCorrect: number;
    readonly accuracyAttempts: number;
    /** No-hint accuracy from qualifying events; `null` below the sample floor. */
    readonly independentAccuracy: number | null;
    readonly independentCorrect: number;
    readonly independentAttempts: number;
}

/** Weights of the priority score. Integers on purpose, so a grown-up can check the arithmetic. */
export const COACHING_PRIORITY_WEIGHTS = Object.freeze({
    /** Each open notebook row. */
    openMistake: 3,
    /** Mastery row says the objective is still being practised. */
    needsPractice: 2,
    /** All-answer accuracy under the objective's own bar. */
    lowAccuracy: 2,
    /** No-hint accuracy under the objective's own bar. */
    lowIndependentAccuracy: 2,
    /** Each slip inside the 4-week window. */
    recentSlip: 1,
    /** A slip in the last 7 days, instead of `recentSlip`. */
    recentSlipThisWeek: 2,
    /** Most points slips may contribute, so a long list cannot crowd out every other clue. */
    recentSlipCap: 4
});

/** Attempts needed before an accuracy is read at all (the same noise floor as the 4-week digest). */
export const COACHING_ACCURACY_SAMPLE_FLOOR = 3;
/** Attempts needed before a mission-history skill accuracy is read. */
export const COACHING_HISTORY_SAMPLE_FLOOR = 2;
/** The window the selector looks at, in days. The same four weeks the Longitudinal Digest shows. */
export const COACHING_EVIDENCE_WINDOW_DAYS = 28;
/** Slips inside this many days count as "this week". */
export const COACHING_RECENT_SLIP_DAYS = 7;
/** Default number of scripts a grown-up is offered. */
export const COACHING_DEFAULT_LIMIT = 2;

const DAY_MS = 24 * 60 * 60 * 1000;
const INDEPENDENT_STRENGTHS: ReadonlySet<string> = new Set(['independent', 'delayed-independent', 'transfer-independent']);

/** A mastery row from the dashboard's objective snapshot. Unknown objective ids are ignored. */
export interface CoachingObjectiveRowLike {
    objectiveId?: string | null;
    state?: string | null;
    evidenceStatus?: string | null;
    attempts?: number | null;
    correct?: number | null;
}

/** One open row of the learner's mistake notebook. Only the two tags are read — never the question text. */
export interface CoachingMistakeLike {
    skillTag?: string | null;
    mentorCauseTag?: string | null;
}

/** A per-skill accuracy row of the mission-history summary (`DashboardSummary.skills`). */
export interface CoachingSkillRowLike {
    skill?: string | null;
    accuracy?: number | null;
    correct?: number | null;
    total?: number | null;
}

/** The fields of a learning event the selector reads. Question text, answers and hashes are never touched. */
export interface CoachingEventLike {
    eventType?: string | null;
    learningObjectiveId?: string | null;
    evidenceStrength?: string | null;
    result?: string | null;
    timestamp?: number | null;
}

/**
 * What the selector needs. The field names follow the guardian dashboard view model, so the view model
 * itself (or the pieces of it the dashboard holds in state) can be passed as-is:
 *   - `objectiveMastery.byObjective`: which objectives are still being practised and how they are going;
 *   - `mistakes`: open rows of the learner's mistake notebook;
 *   - `history.skills`: per-skill accuracy of recent missions;
 *   - `learningEvents` (optional): recent qualifying answers, for no-hint accuracy and recent slips.
 * Every part is optional; with none of them the selector calmly offers two foundational starters.
 */
export interface CoachingPrioritySummary {
    history?: { skills?: readonly CoachingSkillRowLike[] | null } | null;
    mistakes?: readonly CoachingMistakeLike[] | null;
    objectiveMastery?: { byObjective?: readonly CoachingObjectiveRowLike[] | null } | null;
    learningEvents?: readonly CoachingEventLike[] | null;
}

/** Catalog position of every canonical objective: the last, stable tie-breaker. */
const CATALOG_INDEX: ReadonlyMap<string, number> = new Map(LEARNING_OBJECTIVES.map((objective, index) => [objective.objectiveId, index]));

interface MutableSignal {
    objectiveId: LearningObjectiveId;
    retained: boolean;
    needsPractice: boolean;
    lowAccuracy: boolean;
    /** A mastery row with enough answers was seen: it, not the mission-history row, speaks for accuracy. */
    accuracyReadFromRow: boolean;
    accuracyCorrect: number;
    accuracyAttempts: number;
    independentCorrect: number;
    independentAttempts: number;
    slipsOlder: number;
    slipsThisWeek: number;
    openMistakes: number;
}

function listOf<T>(value: readonly T[] | null | undefined): readonly T[] {
    return Array.isArray(value) ? value : [];
}

function positiveCount(value: unknown): number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

function canonicalObjectiveId(value: unknown): LearningObjectiveId | undefined {
    return typeof value === 'string' && getLearningObjective(value) ? (value as LearningObjectiveId) : undefined;
}

/** The objective behind one notebook row: its skill tag first, otherwise the single objective its cause-tag Gremlin owns. */
function objectiveForMistake(mistake: CoachingMistakeLike): LearningObjectiveId | undefined {
    const fromSkill = mapSkillTagToObjectiveId({ skillTag: mistake?.skillTag });
    if (fromSkill) return fromSkill;
    const gremlin = gremlinForCauseTag(mistake?.mentorCauseTag);
    if (gremlin && gremlin.objectiveIds.length === 1) return gremlin.objectiveIds[0];
    return undefined;
}

function emptySignal(objectiveId: LearningObjectiveId): MutableSignal {
    return {
        objectiveId,
        retained: false,
        needsPractice: false,
        lowAccuracy: false,
        accuracyReadFromRow: false,
        accuracyCorrect: 0,
        accuracyAttempts: 0,
        independentCorrect: 0,
        independentAttempts: 0,
        slipsOlder: 0,
        slipsThisWeek: 0,
        openMistakes: 0
    };
}

/**
 * Ranks the canonical objectives by transparent, count-only signals, strongest first. Objectives with
 * no signal are left out. Pure and total: `null`, `undefined` and malformed rows simply contribute
 * nothing, and nothing is ever thrown.
 *
 *   open notebook rows ......... +3 each
 *   still being practised ...... +2    (mastery row state `learning`, or `new` with attempts)
 *   accuracy under the bar ..... +2    (at least 2 answers, correct/attempts under the objective's own bar)
 *   no-hint accuracy under bar . +2    (at least 3 no-hint answers in the last 4 weeks)
 *   slips in the last 4 weeks .. +1 each, +2 each in the last 7 days, capped at +4
 *   retained, nothing direct ...  0    (an objective that is going well is left alone)
 *
 * Ties resolve by the lower accuracy first, then the more open notebook rows, then catalog order, so
 * the same evidence always yields the same list.
 */
export function rankCoachingObjectives(
    summary: CoachingPrioritySummary | null | undefined,
    now = Date.now()
): CoachingObjectiveSignal[] {
    const reference = Number.isFinite(now) ? now : Date.now();
    const signals = new Map<LearningObjectiveId, MutableSignal>();
    const signalFor = (objectiveId: LearningObjectiveId): MutableSignal => {
        let signal = signals.get(objectiveId);
        if (!signal) {
            signal = emptySignal(objectiveId);
            signals.set(objectiveId, signal);
        }
        return signal;
    };

    // Mastery rows: what is still being practised, and how the answers are going.
    for (const row of listOf(summary?.objectiveMastery?.byObjective)) {
        const objectiveId = canonicalObjectiveId(row?.objectiveId);
        if (!objectiveId) continue;
        const objective = getLearningObjective(objectiveId);
        if (!objective) continue;
        const signal = signalFor(objectiveId);
        const attempts = positiveCount(row.attempts);
        const correct = positiveCount(row.correct);
        signal.retained = row.evidenceStatus === 'retained' || row.state === 'mastered';
        if (row.state === 'learning' || (row.state === 'new' && attempts > 0)) signal.needsPractice = true;
        signal.accuracyReadFromRow = attempts >= COACHING_HISTORY_SAMPLE_FLOOR;
        if (signal.accuracyReadFromRow && correct / attempts < objective.masteryThreshold.accuracy) {
            signal.lowAccuracy = true;
            signal.accuracyCorrect = correct;
            signal.accuracyAttempts = attempts;
        }
    }

    // Mission-history skill rows: the same accuracy clue for an objective without a readable mastery row.
    for (const skillRow of listOf(summary?.history?.skills)) {
        const objectiveId = mapSkillTagToObjectiveId({ skillTag: skillRow?.skill });
        const objective = objectiveId ? getLearningObjective(objectiveId) : undefined;
        if (!objectiveId || !objective) continue;
        const signal = signalFor(objectiveId);
        const total = positiveCount(skillRow.total);
        const correct = positiveCount(skillRow.correct);
        if (!signal.accuracyReadFromRow && total >= COACHING_HISTORY_SAMPLE_FLOOR && correct / total < objective.masteryThreshold.accuracy) {
            signal.lowAccuracy = true;
            signal.accuracyCorrect = correct;
            signal.accuracyAttempts = total;
        }
    }

    // Qualifying answers in the 4-week window: no-hint accuracy and slips.
    const windowStart = reference - COACHING_EVIDENCE_WINDOW_DAYS * DAY_MS;
    const weekStart = reference - COACHING_RECENT_SLIP_DAYS * DAY_MS;
    for (const event of listOf(summary?.learningEvents)) {
        if (!event || !isQualifyingAnswerEvent(event as LearningEvent)) continue;
        const timestamp = typeof event.timestamp === 'number' && Number.isFinite(event.timestamp) ? event.timestamp : NaN;
        // Outside the window, or dated in the future (clock skew): not evidence.
        if (!(timestamp > windowStart && timestamp <= reference)) continue;
        const objectiveId = canonicalObjectiveId(event.learningObjectiveId);
        if (!objectiveId) continue;
        const signal = signalFor(objectiveId);
        if (event.result === 'wrong') {
            if (timestamp > weekStart) signal.slipsThisWeek += 1;
            else signal.slipsOlder += 1;
        }
        if (typeof event.evidenceStrength === 'string' && INDEPENDENT_STRENGTHS.has(event.evidenceStrength)) {
            signal.independentAttempts += 1;
            if (event.result === 'correct') signal.independentCorrect += 1;
        }
    }

    // Open notebook rows: still waiting to be revisited.
    for (const mistake of listOf(summary?.mistakes)) {
        const objectiveId = objectiveForMistake(mistake);
        if (objectiveId) signalFor(objectiveId).openMistakes += 1;
    }

    const ranked: CoachingObjectiveSignal[] = [];
    signals.forEach((signal) => {
        const objective = getLearningObjective(signal.objectiveId);
        if (!objective) return;
        const recentSlips = signal.slipsThisWeek + signal.slipsOlder;
        const lowIndependentAccuracy = signal.independentAttempts >= COACHING_ACCURACY_SAMPLE_FLOOR
            && signal.independentCorrect / signal.independentAttempts < objective.masteryThreshold.accuracy;
        // An objective that is going well is left alone unless something direct points at it.
        const directClue = signal.openMistakes > 0 || recentSlips > 0 || lowIndependentAccuracy;
        if (signal.retained && !directClue) return;

        const reasons: CoachingPickReason[] = [];
        let score = 0;
        if (signal.openMistakes > 0) {
            reasons.push('open-mistakes');
            score += COACHING_PRIORITY_WEIGHTS.openMistake * signal.openMistakes;
        }
        if (signal.needsPractice) {
            reasons.push('needs-practice');
            score += COACHING_PRIORITY_WEIGHTS.needsPractice;
        }
        if (signal.lowAccuracy) {
            reasons.push('low-accuracy');
            score += COACHING_PRIORITY_WEIGHTS.lowAccuracy;
        }
        if (lowIndependentAccuracy) {
            reasons.push('low-independent-accuracy');
            score += COACHING_PRIORITY_WEIGHTS.lowIndependentAccuracy;
        }
        if (recentSlips > 0) {
            reasons.push('recent-slips');
            score += Math.min(
                COACHING_PRIORITY_WEIGHTS.recentSlipCap,
                COACHING_PRIORITY_WEIGHTS.recentSlipThisWeek * signal.slipsThisWeek + COACHING_PRIORITY_WEIGHTS.recentSlip * signal.slipsOlder
            );
        }
        if (score <= 0) return;

        ranked.push({
            objectiveId: signal.objectiveId,
            score,
            reasons,
            openMistakes: signal.openMistakes,
            recentSlips,
            recentSlipsThisWeek: signal.slipsThisWeek,
            accuracy: signal.accuracyAttempts > 0 ? signal.accuracyCorrect / signal.accuracyAttempts : null,
            accuracyCorrect: signal.accuracyCorrect,
            accuracyAttempts: signal.accuracyAttempts,
            independentAccuracy: signal.independentAttempts >= COACHING_ACCURACY_SAMPLE_FLOOR
                ? signal.independentCorrect / signal.independentAttempts
                : null,
            independentCorrect: signal.independentCorrect,
            independentAttempts: signal.independentAttempts
        });
    });

    ranked.sort((a, b) =>
        b.score - a.score
        // Unknown accuracy sits behind a measured one; a measured low accuracy comes first.
        || (a.accuracy ?? 1) - (b.accuracy ?? 1)
        || b.openMistakes - a.openMistakes
        || b.recentSlips - a.recentSlips
        || (CATALOG_INDEX.get(a.objectiveId) ?? 0) - (CATALOG_INDEX.get(b.objectiveId) ?? 0)
    );
    return ranked;
}

/** An integer between 1 and the catalog size; anything non-finite falls back to the default of 2. */
function normalizeLimit(limit: unknown): number {
    if (typeof limit !== 'number' || !Number.isFinite(limit)) return COACHING_DEFAULT_LIMIT;
    return Math.min(LEARNING_OBJECTIVES.length, Math.max(1, Math.trunc(limit)));
}

/**
 * The one or two scripts most likely to help right now, strongest first.
 *
 * Objectives with a signal come first (see `rankCoachingObjectives`). When fewer than `limit`
 * objectives have one — or when there is no evidence at all — the remaining slots are filled calmly
 * from `COACHING_FALLBACK_ORDER`, so a grown-up always gets something kind to try. Every id appears
 * once; the result never contains an id without a script; and nothing is thrown for `null`,
 * malformed input or a non-finite `limit` (which falls back to the default of 2).
 */
export function selectPriorityCoachingScripts(
    summary: CoachingPrioritySummary | null | undefined,
    limit: number = COACHING_DEFAULT_LIMIT,
    now = Date.now()
): EducatorCoachingScript[] {
    const count = normalizeLimit(limit);
    const picked: LearningObjectiveId[] = [];
    const take = (objectiveId: LearningObjectiveId) => {
        if (picked.length < count && !picked.includes(objectiveId) && SCRIPT_BY_OBJECTIVE.has(objectiveId)) picked.push(objectiveId);
    };
    for (const signal of rankCoachingObjectives(summary, now)) take(signal.objectiveId);
    for (const objectiveId of COACHING_FALLBACK_ORDER) take(objectiveId);
    return picked.map((objectiveId) => SCRIPT_BY_OBJECTIVE.get(objectiveId)).filter((script): script is EducatorCoachingScript => Boolean(script));
}
