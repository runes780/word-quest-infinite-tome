import type { LearningObjectiveId } from './learningObjectives';
import { normalizeCauseTag } from './learningObjectives';

/**
 * Misconception Gremlins (see docs/GLM_EXECUTION_PACK/01_GAMIFICATION_AND_JOY_DESIGN.md).
 *
 * Each Gremlin turns one real primary-school English misconception into a
 * playful character the learner can "catch". The point is psychological and
 * pedagogical: a mistake stops meaning "I am bad at English" and becomes
 * "the Clock-Thief tricked me on `Yesterday` — I know the move now".
 *
 * Pure data + lookups. No React, no storage.
 */
export type GremlinId =
    | 'clock-thief'
    | 'echo-skip'
    | 'signpost'
    | 'mirror-trick'
    | 'fog-clue'
    | 'word-swap';

export type UiLanguage = 'en' | 'zh';

export interface GremlinProfile {
    id: GremlinId;
    name: string;
    nameZh: string;
    /** Playful one-line description of the mischief. */
    tagline: string;
    taglineZh: string;
    /** The transferable strategy that beats this Gremlin (growth-mindset, concrete). */
    strategyTip: string;
    strategyTipZh: string;
    /** Learning objectives this Gremlin is responsible for. */
    objectiveIds: LearningObjectiveId[];
    /** Canonical `causeTag` values (see `normalizeCauseTag`) that map here. */
    causeTags: string[];
    /** Short visual motif, e.g. `-ed`, so identification never relies on colour alone. */
    glyph: string;
    /** Colour-blind-safe accent (Okabe-Ito palette) plus a Tailwind text token. */
    accent: { hex: string; token: string };
}

export const GREMLINS: readonly GremlinProfile[] = [
    {
        id: 'clock-thief',
        name: 'Clock-Thief Gremlin',
        nameZh: '时光偷词怪',
        // Anti-overgeneralization guard (P02): the imp works two tricks. It steals the -ed from
        // REGULAR past verbs (visit -> visited), and it disguises IRREGULAR shape-shifters
        // (go -> went, see -> saw) so a learner slaps -ed on them (*goed, *seed). Both copy
        // languages must name the regular rule AND the irregular shift.
        tagline: 'A tiny clock-imp that steals the -ed from regular past verbs and disguises shape-shifting irregular verbs (go -> went, see -> saw).',
        taglineZh: '一只抱着时钟的小捣蛋，既爱偷走规则动词过去式的 -ed，又会把不规则动词变成另一个模样（go → went、see → saw）来迷惑你。',
        strategyTip: 'Hunt for the past-time word (yesterday, last week, ago), then give a regular verb its -ed back (visit -> visited). Irregular verbs shape-shift instead (go -> went, see -> saw), so never just add -ed to them.',
        strategyTipZh: '先找过去时间词（yesterday、last week、ago），规则动词把 -ed 还给它（visit → visited）；不规则动词会变形（go → went、see → saw），千万别直接加 -ed。',
        objectiveIds: ['past_tense_basic'],
        // Taxonomy unification (Red-Team P1-5): every authored `distractor_trap` in the built-in curriculum is the
        // -ed-overgeneralization trap on a shape-shifting irregular verb (*goed, *seed, *finded, *taked ...), which is
        // this Gremlin's second trick by its own tagline. Owning the tag keeps the 27 authored trap counts on the
        // Clock-Thief's row of a classroom heatmap instead of silently dropping them.
        causeTags: ['tense_confusion', 'distractor_trap'],
        glyph: '-ed',
        accent: { hex: '#D55E00', token: 'text-orange-700' }
    },
    {
        id: 'echo-skip',
        name: 'Echo-Skip Gremlin',
        nameZh: '漏音小淘气',
        tagline: 'A bouncy twin-note sprite that skips the -s on routine verbs.',
        taglineZh: '一只蹦蹦跳跳的双音符小精灵，总把日常动词的 -s 跳过去。',
        strategyTip: 'Check who does the action: one person (he / she / it) in a routine needs an -s verb.',
        strategyTipZh: '先看谁在做动作：日常习惯里一个人（he / she / it）做主语，动词要加 -s。',
        objectiveIds: ['present_simple'],
        causeTags: ['spelling_or_form'],
        glyph: '-s',
        accent: { hex: '#56B4E9', token: 'text-sky-600' }
    },
    {
        id: 'signpost',
        name: 'Signpost Gremlin',
        nameZh: '迷路路标怪',
        tagline: 'A playful imp that spins the in / on / at signposts the wrong way round.',
        taglineZh: '一只爱转路牌的小捣蛋，总把 in / on / at 的路牌转反。',
        strategyTip: 'Sort the clue first: clock time -> at, day or date -> on, month or longer -> in.',
        strategyTipZh: '先给线索分类：钟点用 at，具体某天用 on，月份或更长时间用 in。',
        objectiveIds: ['preposition_place_time'],
        causeTags: ['preposition', 'preposition_place_time', 'collocation_mixup'],
        glyph: 'in/on/at',
        accent: { hex: '#E69F00', token: 'text-amber-600' }
    },
    {
        id: 'mirror-trick',
        name: 'Mirror-Trick Gremlin',
        nameZh: '影子指代怪',
        tagline: 'An imp juggling he / she / they / it mirrors so you lose track of who is who.',
        taglineZh: '一只抛接 he / she / they / it 镜子的小捣蛋，让你搞不清谁是谁。',
        strategyTip: 'Look backward for the nearest sensible person or thing, then put it back into the sentence to test it.',
        strategyTipZh: '向前找最近且合理的人或物，再代回句子里检查是否通顺。',
        objectiveIds: ['pronoun_reference'],
        causeTags: ['pronoun_reference'],
        glyph: 'he/she/it',
        accent: { hex: '#CC79A7', token: 'text-fuchsia-600' }
    },
    {
        id: 'fog-clue',
        name: 'Fog-Clue Gremlin',
        nameZh: '迷雾线索怪',
        tagline: 'A cute lantern imp that hides story clues in thick fog until you tap the proof.',
        taglineZh: '一只提灯笼的小捣蛋，把故事线索藏进浓雾，等你点出证据。',
        strategyTip: 'Return to the story and tap the exact sentence that proves your answer before choosing.',
        strategyTipZh: '回到故事，先点出能证明答案的那句话，再做选择。',
        objectiveIds: ['reading_detail', 'reading_inference'],
        causeTags: ['inference_gap', 'reading_detail', 'detail'],
        glyph: '?',
        accent: { hex: '#009E73', token: 'text-emerald-600' }
    },
    {
        id: 'word-swap',
        name: 'Word-Swap Gremlin',
        nameZh: '换词恶作剧怪',
        tagline: 'An imp that swaps words on a glowing page so meanings get muddled.',
        taglineZh: '一只在发光书页上偷换单词的小捣蛋，让词义变得混乱。',
        strategyTip: 'Read the words around the new word; the surrounding clues reveal what it means here.',
        strategyTipZh: '读一读生词前后的词，周围线索会告诉你它在这里的意思。',
        objectiveIds: ['vocab_context_meaning'],
        causeTags: ['vocab_meaning'],
        glyph: 'A↔B',
        accent: { hex: '#0072B2', token: 'text-blue-700' }
    }
];

const GREMLIN_BY_ID: Record<GremlinId, GremlinProfile> = GREMLINS.reduce((acc, gremlin) => {
    acc[gremlin.id] = gremlin;
    return acc;
}, {} as Record<GremlinId, GremlinProfile>);

const GREMLIN_IDS: readonly string[] = GREMLINS.map((gremlin) => gremlin.id);

export function isGremlinId(value: unknown): value is GremlinId {
    return typeof value === 'string' && GREMLIN_IDS.includes(value);
}

export function getGremlin(id?: string | null): GremlinProfile | undefined {
    if (!id || !isGremlinId(id)) return undefined;
    return GREMLIN_BY_ID[id];
}

/** The Gremlin responsible for an objective (reading_detail and reading_inference share Fog-Clue). */
export function gremlinForObjective(objectiveId?: string | null): GremlinProfile | undefined {
    if (!objectiveId) return undefined;
    return GREMLINS.find((gremlin) => gremlin.objectiveIds.includes(objectiveId as LearningObjectiveId));
}

/**
 * The Gremlin behind a recorded `causeTag`. Unknown tags return `undefined` so callers never invent a
 * villain. Every canonical tag the built-in curriculum authors resolves to exactly one Gremlin:
 * `distractor_trap` (the -ed-on-a-shape-shifter trap) is owned by the Clock-Thief, and preposition
 * tags pass through the normaliser verbatim (`preposition_place_time`, `preposition_under`, ...) to
 * the Signpost.
 */
export function gremlinForCauseTag(causeTag?: string | null): GremlinProfile | undefined {
    const normalized = normalizeCauseTag(causeTag);
    if (!normalized) return undefined;
    const owner = GREMLINS.find((gremlin) => gremlin.causeTags.includes(normalized));
    if (owner) return owner;
    // Preposition tags pass through the normaliser verbatim (preposition_under, preposition_time, ...).
    return normalized.startsWith('preposition') ? GREMLIN_BY_ID['signpost'] : undefined;
}

export function gremlinName(gremlin: GremlinProfile, language: UiLanguage = 'en'): string {
    return language === 'zh' ? gremlin.nameZh : gremlin.name;
}

export function gremlinTagline(gremlin: GremlinProfile, language: UiLanguage = 'en'): string {
    return language === 'zh' ? gremlin.taglineZh : gremlin.tagline;
}

export function gremlinStrategyTip(gremlin: GremlinProfile, language: UiLanguage = 'en'): string {
    return language === 'zh' ? gremlin.strategyTipZh : gremlin.strategyTip;
}

/** Counts catches per Gremlin id, preserving registry order and ignoring unknown ids. */
export function countGremlinCatches(gremlinIds: ReadonlyArray<string | null | undefined>): Record<GremlinId, number> {
    const counts = Object.fromEntries(GREMLINS.map((gremlin) => [gremlin.id, 0])) as Record<GremlinId, number>;
    gremlinIds.forEach((id) => {
        if (isGremlinId(id)) counts[id] += 1;
    });
    return counts;
}
