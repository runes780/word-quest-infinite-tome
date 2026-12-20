import type { DistractorFeedbackEntry, DistractorFeedbackMap } from './distractorFeedback';
import { hasBilingualCoaching, inspectStudioItemForSignOff } from './educatorSignOff';
import { questionStemLeaksAnswer } from './controlledContentPack';
import type { GremlinId } from './gremlins';
import type { LearningObjectiveId } from './learningObjectives';
import {
    validateInteractionPayload,
    type EvidenceHighlightPayload,
    type ListenFirstPayload,
    type QuestionInteractionKind,
    type QuestionInteractionPayload,
    type SentenceBuildPayload,
    type SpotFixPayload
} from './questionInteractions';
import { wrongOptionsOf } from './printableWorksheet';
import { splitStorySentences } from './storyReadAlong';
import { UNIT_PACK_FORMAT, UNIT_PACK_VERSION, validateUnitPack, type UnitPackItem } from './unitPack';

/**
 * Passage-to-Pack Draft Assistant · Classroom Ecosystem V4 / R06.
 *
 * A deterministic, 100% local rule engine that turns a short English passage a teacher pastes into
 * candidate pack items across the four authentic mechanics (Spot & Fix, Sentence Builder, Evidence
 * Highlight, Listen First). Zero AI, zero network, zero DOM/IndexedDB, zero new dependencies: the
 * same passage always drafts the same items, so what a teacher reviews is exactly what they get.
 *
 * Pedagogical & validation gates (non-negotiable):
 *  - Every draft is `assessmentRole: 'practice'` with `reviewerStatus: 'educator-edited'`. Nothing is
 *    auto-promoted to a measurement role or an approved status; the educator sign-off queue stays the
 *    one human gate before a pilot.
 *  - Every grammar-form stem withholds its answer: the base form sits in parentheses and only a clue
 *    (a time word, the subject, the place) is offered. Hints avoid the answer too.
 *  - A candidate is only returned when it survives BOTH `validateUnitPack` (normalised through a
 *    validator pack, so the returned item is exactly what an export would carry) AND the blocking
 *    audits of `inspectStudioItemForSignOff`, with its mechanic payload still attached and bilingual
 *    coaching on every wrong option. Anything that leaks an answer or fails schema validation is
 *    dropped before it reaches the studio.
 *  - A privacy detector flags obvious emails and phone numbers so the UI can stop contact details
 *    before they are drafted into lesson content.
 *
 * What the engine can see is deliberately small and reviewable: an allowlist of regular `-ed` verbs,
 * an allowlist of high-frequency irregular verbs (with their authentic `-ed` overgeneralisation traps
 * such as `goed` / `seed` / `maked`), third-person `-s` routine verbs, and the eight place/time
 * prepositions. A passage without these targets drafts nothing — honestly — rather than guessing.
 */

export type PassagePrivacyReason = 'email' | 'phone';

export interface PassagePrivacyWarning {
    hasWarning: boolean;
    reasons: PassagePrivacyReason[];
}

export type DraftMechanic = QuestionInteractionKind;

export const DRAFT_MECHANICS: readonly DraftMechanic[] = ['spot-fix', 'evidence-highlight', 'sentence-build', 'listen-first'];

export interface PassageDraftSummary {
    total: number;
    /** Counts per mechanic; every mechanic is listed, including the ones that drafted nothing. */
    byMechanic: Record<string, number>;
    sentencesAnalyzed: number;
}

export interface PassageDraftResult {
    /** `false` when the passage was blank, too short, not English, or drafted no usable item. Never thrown. */
    ok: boolean;
    /** Validator-normalised, sign-off-ready practice items in deterministic order. */
    items: UnitPackItem[];
    summary: PassageDraftSummary;
    privacyWarning: PassagePrivacyWarning;
    /** English, teacher-facing reason when `ok` is `false`. */
    error?: string;
    /** Simplified Chinese twin of `error`. */
    errorZh?: string;
}

export interface DraftItemsFromPassageInput {
    passage: string;
    /** Optional title for the internal validation pack only; drafts never carry it. */
    packTitle?: string;
    /** Upper bound on returned items. Clamped to 1..`MAX_DRAFT_ITEMS`; defaults to `DEFAULT_DRAFT_ITEM_LIMIT`. */
    maxItems?: number;
}

export interface SampleDraftPassage {
    id: string;
    title: string;
    titleZh: string;
    text: string;
}

export const DEFAULT_DRAFT_ITEM_LIMIT = 8;
export const MAX_DRAFT_ITEMS = 40;
/** The minimum a passage needs before anything can be drafted. */
export const MIN_DRAFT_SENTENCES = 2;
/** Guard against pasting a whole novel: everything is O(sentences × targets) but stems stay bounded. */
export const MAX_DRAFT_PASSAGE_CHARS = 6000;

const EVIDENCE_SEGMENT_MIN = 3;
const EVIDENCE_SEGMENT_MAX = 16;
const MAX_SPOT_FIX_TOKENS = 18;
const MIN_BUILD_WORDS = 5;
const MAX_BUILD_WORDS = 9;
const MAX_SEGMENT_CHARS = 240;
const MAX_OPTION_CHARS = 120;
const MAX_TIP_CHARS = 240;
const OPTION_COUNT = 4;

// --- Synthetic sample passages --------------------------------------------------------------

/**
 * Two warm, completely synthetic, original passages (no real student, school, or textbook names) that
 * exercise every drafter target: irregular and regular past verbs, present routines, place and time
 * prepositions, clear pronouns, and concrete objects, so a teacher can test the drafter in one click.
 */
export const SAMPLE_DRAFT_PASSAGES: readonly SampleDraftPassage[] = [
    {
        id: 'kite-festival',
        title: 'The Kite Festival',
        titleZh: '风筝节',
        text: 'Last Saturday, Maya and her brother Tom went to the kite festival by the river. '
            + 'That morning they bought a red kite from a kind old man. '
            + 'Then Tom flew the kite near a tall oak tree. '
            + 'After lunch, Maya painted a small red flag for it. '
            + 'Later, they saw three geese under the old bridge. '
            + 'Every summer, the festival opens at nine o’clock.'
    },
    {
        id: 'grandpas-garden',
        title: 'Grandpa Lin’s Garden',
        titleZh: '林爷爷的菜园',
        text: 'Every morning, Grandpa Lin walks to the garden behind his house. '
            + 'Every day, he waters the tomatoes and checks the beans. '
            + 'Last week, Grandpa Lin planted a row of carrots. '
            + 'Yesterday, Grandpa Lin found an old silver coin under the rose bush. '
            + 'Then he gave it to his granddaughter Mei. '
            + 'Even now, she keeps it in a small blue box near her bed.'
    }
];

// --- Privacy detector ----------------------------------------------------------------------

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/;
const PHONE_CANDIDATE_PATTERN = /\+?\d[\d\s().-]{5,}\d/g;

/**
 * Flags obvious emails and phone numbers so a teacher is warned before contact details are drafted
 * into lesson content. Pure regex; normal story prose (a year, a clock time, "three geese") stays
 * silent because a phone-like run needs at least seven digits.
 */
export function detectPassagePrivacyWarning(passage: string): PassagePrivacyWarning {
    const reasons: PassagePrivacyReason[] = [];
    if (typeof passage === 'string' && passage) {
        if (EMAIL_PATTERN.test(passage)) reasons.push('email');
        const phoneLike = (passage.match(PHONE_CANDIDATE_PATTERN) ?? []).some((candidate) => {
            const digits = candidate.replace(/\D/g, '');
            return digits.length >= 7 && digits.length <= 15;
        });
        if (phoneLike) reasons.push('phone');
    }
    return { hasWarning: reasons.length > 0, reasons };
}

// --- Error copy (bilingual, like the rest of the educator data layer) ------------------------

const DRAFT_ERRORS = {
    blank: { en: 'Paste an English passage first — at least two complete sentences.', zh: '请先粘贴一段英文短文——至少两个完整的句子。' },
    tooShort: { en: 'Paste at least two complete English sentences (each ending with a full stop, question mark, or exclamation mark).', zh: '请至少粘贴两个完整的英文句子（每个句子以句号、问号或感叹号结尾）。' },
    tooLong: { en: 'That passage is too long to draft from. Paste a shorter excerpt (up to about 6000 characters).', zh: '这段短文太长，无法生成草稿。请粘贴较短的片段（约 6000 字符以内）。' },
    noTargets: {
        en: 'No practice targets found. Add time words (yesterday, last week, every morning) with past or routine verbs, or place words (under, near, in).',
        zh: '没有找到可出题的目标。请加入时间词（yesterday、last week、every morning）与过去时或习惯动词，或地点介词（under、near、in）。'
    }
} as const;

// --- Verb tables ----------------------------------------------------------------------------

interface VerbForms {
    base: string;
    past: string;
    /** The authentic `-ed` overgeneralisation trap (`goed`, `seed`, `maked`); absent for regular verbs. */
    trap?: string;
    s: string;
    ing: string;
}

/** High-frequency irregular verbs: each carries its real overgeneralisation trap and all four forms. */
const IRREGULAR_VERBS: readonly VerbForms[] = [
    { base: 'go', past: 'went', trap: 'goed', s: 'goes', ing: 'going' },
    { base: 'see', past: 'saw', trap: 'seed', s: 'sees', ing: 'seeing' },
    { base: 'make', past: 'made', trap: 'maked', s: 'makes', ing: 'making' },
    { base: 'write', past: 'wrote', trap: 'writed', s: 'writes', ing: 'writing' },
    { base: 'buy', past: 'bought', trap: 'buyed', s: 'buys', ing: 'buying' },
    { base: 'come', past: 'came', trap: 'comed', s: 'comes', ing: 'coming' },
    { base: 'take', past: 'took', trap: 'taked', s: 'takes', ing: 'taking' },
    { base: 'give', past: 'gave', trap: 'gived', s: 'gives', ing: 'giving' },
    { base: 'find', past: 'found', trap: 'finded', s: 'finds', ing: 'finding' },
    { base: 'fly', past: 'flew', trap: 'flied', s: 'flies', ing: 'flying' },
    { base: 'know', past: 'knew', trap: 'knowed', s: 'knows', ing: 'knowing' },
    { base: 'keep', past: 'kept', trap: 'keeped', s: 'keeps', ing: 'keeping' },
    { base: 'tell', past: 'told', trap: 'telled', s: 'tells', ing: 'telling' },
    { base: 'send', past: 'sent', trap: 'sended', s: 'sends', ing: 'sending' },
    { base: 'bring', past: 'brought', trap: 'bringed', s: 'brings', ing: 'bringing' },
    { base: 'say', past: 'said', trap: 'sayed', s: 'says', ing: 'saying' },
    { base: 'get', past: 'got', trap: 'getted', s: 'gets', ing: 'getting' },
    { base: 'eat', past: 'ate', trap: 'eated', s: 'eats', ing: 'eating' },
    { base: 'run', past: 'ran', trap: 'runned', s: 'runs', ing: 'running' },
    { base: 'sit', past: 'sat', trap: 'satted', s: 'sits', ing: 'sitting' },
    { base: 'think', past: 'thought', trap: 'thinked', s: 'thinks', ing: 'thinking' },
    { base: 'drink', past: 'drank', trap: 'drinked', s: 'drinks', ing: 'drinking' },
    { base: 'hold', past: 'held', trap: 'holded', s: 'holds', ing: 'holding' },
    { base: 'sleep', past: 'slept', trap: 'sleeped', s: 'sleeps', ing: 'sleeping' },
    { base: 'feel', past: 'felt', trap: 'feeled', s: 'feels', ing: 'feeling' },
    { base: 'meet', past: 'met', trap: 'meeted', s: 'meets', ing: 'meeting' },
    { base: 'win', past: 'won', trap: 'winned', s: 'wins', ing: 'winning' },
    { base: 'sell', past: 'sold', trap: 'selled', s: 'sells', ing: 'selling' },
    { base: 'stand', past: 'stood', trap: 'standed', s: 'stands', ing: 'standing' },
    { base: 'hear', past: 'heard', trap: 'heared', s: 'hears', ing: 'hearing' },
    { base: 'catch', past: 'caught', trap: 'catched', s: 'catches', ing: 'catching' },
    { base: 'teach', past: 'taught', trap: 'teached', s: 'teaches', ing: 'teaching' },
    { base: 'ride', past: 'rode', trap: 'rided', s: 'rides', ing: 'riding' },
    { base: 'drive', past: 'drove', trap: 'drived', s: 'drives', ing: 'driving' },
    { base: 'speak', past: 'spoke', trap: 'speaked', s: 'speaks', ing: 'speaking' },
    { base: 'grow', past: 'grew', trap: 'growed', s: 'grows', ing: 'growing' },
    { base: 'draw', past: 'drew', trap: 'drawed', s: 'draws', ing: 'drawing' },
    { base: 'wear', past: 'wore', trap: 'weared', s: 'wears', ing: 'wearing' },
    { base: 'swim', past: 'swam', trap: 'swimmed', s: 'swims', ing: 'swimming' },
    { base: 'leave', past: 'left', trap: 'leaved', s: 'leaves', ing: 'leaving' }
];

/** `have` and `do` shape-shift in the present too; their past forms are common enough that they are only drafted from the `-s` side. */
const EXTRA_PRESENT_VERBS: readonly VerbForms[] = [
    { base: 'have', past: 'had', s: 'has', ing: 'having' },
    { base: 'do', past: 'did', s: 'does', ing: 'doing' }
];

/** Regular verbs whose past is a plain `-ed` (spelling handled by `regularForms`). No irregular verb may appear here. */
const REGULAR_BASES: readonly string[] = [
    'visit', 'walk', 'play', 'open', 'check', 'paint', 'carry', 'watch', 'clean', 'pack', 'help', 'climb', 'bake', 'sort',
    'plant', 'water', 'stay', 'enjoy', 'study', 'try', 'shout', 'jump', 'pick', 'turn', 'call', 'ask', 'answer', 'cook',
    'listen', 'wash', 'close', 'start', 'finish', 'look', 'want', 'need', 'show', 'pull', 'move', 'love', 'live', 'smile',
    'laugh', 'fix', 'mix', 'brush', 'crash', 'kick', 'thank', 'count', 'point', 'knock', 'save', 'share', 'taste', 'fold',
    'glue', 'dry', 'cry', 'copy', 'worry', 'hurry', 'marry', 'stop', 'drop', 'plan', 'pin', 'shop', 'skip', 'slip', 'step',
    'jog', 'rub', 'scan', 'clip', 'hug', 'pat', 'tap', 'hum', 'sip', 'peel', 'pour', 'roll', 'stack', 'stamp', 'trace',
    'twist', 'wish', 'work', 'yawn', 'yell', 'zoom', 'gather', 'polish', 'collect', 'deliver', 'design', 'explore',
    'imagine', 'inspect', 'invent', 'invite', 'notice', 'offer', 'order', 'protect', 'provide', 'repair', 'rescue',
    'return', 'review', 'select', 'remember', 'remind', 'remove', 'arrive', 'agree', 'argue', 'act', 'cheer', 'chew',
    'comb', 'cover', 'dance', 'dream', 'dress', 'dust', 'empty', 'escape', 'fetch', 'fill', 'fish', 'flood', 'glow',
    'greet', 'grill', 'guard', 'guess', 'hammer', 'handle', 'howl', 'hunt', 'identify', 'impress', 'join', 'joke',
    'judge', 'land', 'last', 'launch', 'lick', 'lift', 'like', 'list', 'load', 'lock', 'long', 'manage', 'mark',
    'match', 'melt', 'mend', 'milk', 'mount', 'name', 'note', 'obey', 'paddle', 'park', 'part', 'pause', 'phone',
    'pray', 'press', 'print', 'pump', 'push', 'race', 'reach', 'relax', 'remain', 'reply', 'rest', 'rinse', 'sail',
    'salt', 'scream', 'seal', 'search', 'shave', 'shelter', 'shift', 'ski', 'slow', 'smash', 'smell', 'sniff', 'snow',
    'sound', 'spark', 'spray', 'stretch', 'suffer', 'supply', 'surf', 'swallow', 'thaw', 'tick', 'tidy', 'toast',
    'tow', 'trade', 'train', 'travel', 'treat', 'trust', 'tumble', 'unfasten', 'unhook', 'unlock', 'use', 'vanish',
    'wail', 'warn', 'waste', 'wave', 'weigh', 'whisper', 'whistle', 'wink'
];
/** Verbs that double their final consonant before -ed / -ing (stop → stopped, stopping). */
const DOUBLING_BASES: ReadonlySet<string> = new Set([
    'stop', 'drop', 'plan', 'pin', 'shop', 'skip', 'slip', 'step', 'jog', 'rub', 'scan', 'clip', 'hug', 'pat', 'tap',
    'hum', 'sip', 'stir', 'tug', 'slam', 'slap', 'spot', 'beg', 'clap', 'grab', 'nod', 'plug', 'scrub', 'drag'
]);
/** Accepted alternative past spellings, so "travelled" and "traveled" both draft. */
const PAST_SPELLING_VARIANTS: Readonly<Record<string, readonly string[]>> = {
    travel: ['travelled', 'traveled']
};

function regularForms(base: string): VerbForms {
    const consonantY = /[bcdfghjklmnpqrstvwz]y$/.test(base);
    const doubled = DOUBLING_BASES.has(base) ? base + base.slice(-1) : base;
    const past = base.endsWith('e') ? `${base}d` : consonantY ? `${base.slice(0, -1)}ied` : `${doubled}ed`;
    const s = /[sxz]$/.test(base) || /(ch|sh|o)$/.test(base) ? `${base}es` : consonantY ? `${base.slice(0, -1)}ies` : `${base}s`;
    const ing = base.endsWith('ie') ? `${base.slice(0, -2)}ying` : base.endsWith('e') && !/(ee|ye|oe)$/.test(base) ? `${base.slice(0, -1)}ing` : `${doubled}ing`;
    return { base, past, s, ing };
}

const REGULAR_VERBS: readonly VerbForms[] = REGULAR_BASES.map(regularForms);
const PRESENT_VERBS: readonly VerbForms[] = [...IRREGULAR_VERBS, ...EXTRA_PRESENT_VERBS, ...REGULAR_VERBS];

function indexBy(entries: readonly VerbForms[], key: (verb: VerbForms) => string): ReadonlyMap<string, VerbForms> {
    const map = new Map<string, VerbForms>();
    entries.forEach((entry) => map.set(key(entry), entry));
    return map;
}
const IRREGULAR_BY_PAST: ReadonlyMap<string, VerbForms> = indexBy(IRREGULAR_VERBS, (verb) => verb.past);
const REGULAR_BY_PAST: ReadonlyMap<string, VerbForms> = (() => {
    const map = new Map<string, VerbForms>();
    REGULAR_VERBS.forEach((verb) => {
        map.set(verb.past, verb);
        (PAST_SPELLING_VARIANTS[verb.base] ?? []).forEach((spelling) => map.set(spelling, verb));
    });
    return map;
})();
const VERB_BY_S_FORM: ReadonlyMap<string, VerbForms> = indexBy(PRESENT_VERBS, (verb) => verb.s);

function isVerbForm(lower: string): boolean {
    return VERB_BY_S_FORM.has(lower) || IRREGULAR_BY_PAST.has(lower) || REGULAR_BY_PAST.has(lower);
}

// --- Prepositions ------------------------------------------------------------------------------

const TARGET_PREPOSITIONS: ReadonlySet<string> = new Set(['in', 'on', 'at', 'under', 'beside', 'between', 'behind', 'near']);
const PREPOSITION_POOL: readonly string[] = ['in', 'on', 'at', 'under', 'beside', 'between', 'behind', 'near'];
const MONTHS: ReadonlySet<string> = new Set(['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']);
const WEEKDAYS: ReadonlySet<string> = new Set(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']);
const PERIOD_WORDS: ReadonlySet<string> = new Set(['morning', 'afternoon', 'evening', 'night', 'summer', 'spring', 'autumn', 'winter', 'fall']);
const CLOCK_WORDS: ReadonlySet<string> = new Set([
    'noon', 'midnight', 'dawn', 'dusk', 'sunrise', 'sunset', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight',
    'nine', 'ten', 'eleven', 'twelve', 'am', 'pm', 'a.m', 'p.m'
]);

type TimeKind = 'clock' | 'day' | 'period';
const TIME_RULE: Record<TimeKind, { preposition: string; bug: string; label: string; labelZh: string; noun: string }> = {
    clock: { preposition: 'at', bug: 'in', label: 'clock time', labelZh: '钟点', noun: 'a clock time' },
    day: { preposition: 'on', bug: 'in', label: 'day', labelZh: '具体某天', noun: 'a day' },
    period: { preposition: 'in', bug: 'on', label: 'longer period', labelZh: '较长时间段', noun: 'a longer period' }
};

const PREPOSITION_GLOSS: Readonly<Record<string, { short: string; long: string; longZh: string }>> = {
    in: { short: 'in means inside something', long: 'In means inside something or a longer period (in the box, in June).', longZh: 'in 表示在……里面或较长的时间段（in the box、in June）。' },
    on: { short: 'on means on top of or touching a surface', long: 'On means on top of or touching a surface, or a single day (on the desk, on Monday).', longZh: 'on 表示在……上面或具体的某一天（on the desk、on Monday）。' },
    at: { short: 'at means by a point', long: 'At means by a point or an exact time (at the door, at nine o’clock).', longZh: 'at 表示在某个点旁或具体钟点（at the door、at nine o’clock）。' },
    under: { short: 'under means below something', long: 'Under means below something (under the bed).', longZh: 'under 表示在……下面（under the bed）。' },
    behind: { short: 'behind means at the back of something', long: 'Behind means at the back of something (behind the door).', longZh: 'behind 表示在……后面（behind the door）。' },
    beside: { short: 'beside means next to something', long: 'Beside means next to something (beside the window).', longZh: 'beside 表示在……旁边（beside the window）。' },
    between: { short: 'between needs two things on either side', long: 'Between needs two things on either side (between the two chairs).', longZh: 'between 需要两侧各有一样东西（between the two chairs）。' },
    near: { short: 'near means close to something', long: 'Near means close to something (near the gate).', longZh: 'near 表示离……很近（near the gate）。' }
};

// --- Small lexicons for structure ---------------------------------------------------------------

const DETERMINERS: ReadonlySet<string> = new Set(['the', 'a', 'an', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those', 'some', 'many', 'several', 'another', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']);
const PRONOUN_SUBJECTS: ReadonlySet<string> = new Set(['i', 'you', 'he', 'she', 'it', 'we', 'they']);
const PLURAL_PRONOUNS: ReadonlySet<string> = new Set(['i', 'you', 'we', 'they']);
const OBJECT_PRONOUNS: ReadonlySet<string> = new Set(['it', 'him', 'them', 'me', 'us', 'you']);
const CONJUNCTIONS: ReadonlySet<string> = new Set(['and', 'or', 'but', 'so', 'because', 'when', 'while', 'if', 'than', 'as']);
const STOP_PREPOSITIONS: ReadonlySet<string> = new Set(['in', 'on', 'at', 'under', 'beside', 'between', 'behind', 'near', 'by', 'with', 'for', 'from', 'to', 'into', 'onto', 'over', 'about', 'of', 'off', 'out', 'up', 'down', 'after', 'before', 'during', 'without', 'around', 'through', 'toward', 'towards']);
const AUXILIARIES: ReadonlySet<string> = new Set(['is', 'are', 'was', 'were', 'am', 'be', 'been', 'being', 'has', 'have', 'had', 'do', 'does', 'did', 'will', 'would', 'can', 'could', 'shall', 'should', 'may', 'might', 'must']);
const ADVERBS_BEFORE_VERB: ReadonlySet<string> = new Set(['quickly', 'slowly', 'carefully', 'quietly', 'happily', 'proudly', 'gently', 'suddenly', 'finally', 'soon', 'again', 'also', 'still', 'almost', 'hardly', 'eagerly', 'loudly', 'softly', 'always', 'often', 'never', 'usually', 'sometimes']);
const SUBJECT_SCAN_STOPS: ReadonlySet<string> = new Set(['not', 'n’t', 'very', 'too', 'then', 'there', 'here', 'already', 'yet', 'just']);
const PAST_CUE_WORDS: ReadonlySet<string> = new Set(['yesterday', 'then', 'later', 'after', 'when', 'once', 'finally', 'afterwards', 'afterward']);
const PRESENT_CUE_WORDS: ReadonlySet<string> = new Set(['each', 'usually', 'often', 'always', 'sometimes', 'never', 'daily', 'weekly', 'monthly', 'yearly', 'normally', 'regularly']);
const THAT_TIME_WORDS: ReadonlySet<string> = new Set(['morning', 'afternoon', 'evening', 'night', 'day', 'week', 'month', 'year', 'weekend', 'time']);
const AFTER_TIME_WORDS: ReadonlySet<string> = new Set(['lunch', 'breakfast', 'dinner', 'school', 'class', 'that']);

const SYNTHETIC_OBJECTS: readonly string[] = ['a brass key', 'an old map', 'a silver spoon', 'a wooden box', 'a paper boat', 'a glass marble', 'a green umbrella', 'a red ribbon', 'a small lantern', 'a blue notebook'];
const SYNTHETIC_PLACES: readonly string[] = ['under a chair', 'by a window', 'on a bookshelf', 'behind the door', 'near the gate', 'beside the river', 'in the kitchen', 'at the bus stop'];

const IRREGULAR_PAST_HINT = 'Look for the past-time word first. This verb does not take -ed.';
const REGULAR_PAST_HINT = 'Look for the past-time word first.';
const PRESENT_HINT = 'Check the subject: with one person or thing, the verb ends in -s.';
const BUILD_INSTRUCTION = 'Choose the sentence that is built correctly.';
const PLACEHOLDER_OPTION = /^(?:[A-D]|option\s*[A-D]?|choice\s*[A-D]?|\d+)$/i;

// --- Text helpers ------------------------------------------------------------------------------

const TOKEN_PATTERN = /[A-Za-z0-9]+(?:[’'\-][A-Za-z0-9]+)*|[.,!?;:]/g;
const CJK_PATTERN = /[\u3400-\u9FFF\u3040-\u30FF]/;

interface Token {
    text: string;
    lower: string;
    start: number;
    end: number;
    punctuation: boolean;
}

interface Cue {
    /** Index in the sentence's word list (punctuation excluded). */
    wordIndex: number;
    phrase: string;
}

interface DraftSentence {
    index: number;
    text: string;
    tokens: Token[];
    words: Token[];
    pastCue: Cue | null;
    presentCue: Cue | null;
}

function capitalize(value: string): string {
    return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/** Deterministic 32-bit FNV-1a hash; drives every "shuffle" so a passage always drafts the same items. */
function hashString(value: string): number {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) {
        hash ^= value.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function truncateTip(text: string, maxChars: number): string {
    return text.length > maxChars ? `${text.slice(0, maxChars - 1).trimEnd()}…` : text;
}

/** Words (keeping internal apostrophes/hyphens) plus punctuation tokens, so structure scans can stop at a comma. */
function tokenize(sentenceText: string): Token[] {
    const tokens: Token[] = [];
    for (const match of sentenceText.matchAll(TOKEN_PATTERN)) {
        const text = match[0];
        const punctuation = !/[A-Za-z0-9]/.test(text.charAt(0));
        // A run of punctuation ("...") collapses into its first mark so tiles and Spot & Fix tokens stay tidy.
        if (punctuation && tokens.length > 0 && tokens[tokens.length - 1].punctuation) continue;
        tokens.push({ text, lower: text.toLowerCase(), start: match.index ?? 0, end: (match.index ?? 0) + text.length, punctuation });
    }
    return tokens;
}

function findPastCue(words: readonly Token[]): Cue | null {
    for (let index = 0; index < words.length; index += 1) {
        const word = words[index].lower;
        const next = words[index + 1];
        if (word === 'last' && next && !AUXILIARIES.has(next.lower) && !isVerbForm(next.lower)) return { wordIndex: index, phrase: `${words[index].text} ${next.text}` };
        if (word === 'that' && next && THAT_TIME_WORDS.has(next.lower)) return { wordIndex: index, phrase: `${words[index].text} ${next.text}` };
        if (word === 'after' && next && AFTER_TIME_WORDS.has(next.lower)) return { wordIndex: index, phrase: `${words[index].text} ${next.text}` };
        if (/^\d{4}$/.test(word) && Number(word) >= 1000 && Number(word) <= 2099) return { wordIndex: index, phrase: words[index].text };
        if (word === 'ago') {
            const before = words[index - 1]?.text;
            const beforeThat = words[index - 2]?.text;
            return { wordIndex: index, phrase: [beforeThat, before, words[index].text].filter(Boolean).join(' ') };
        }
        if (PAST_CUE_WORDS.has(word)) return { wordIndex: index, phrase: words[index].text };
    }
    return null;
}

function findPresentCue(words: readonly Token[]): Cue | null {
    for (let index = 0; index < words.length; index += 1) {
        const word = words[index].lower;
        const next = words[index + 1];
        if (word === 'every' && next && !AUXILIARIES.has(next.lower) && !isVerbForm(next.lower)) return { wordIndex: index, phrase: `${words[index].text} ${next.text}` };
        if (word === 'now' && words[index - 1]?.lower === 'even') return { wordIndex: index, phrase: `Even ${words[index].text}` };
        if (word.length > 5 && word.endsWith('s') && WEEKDAYS.has(word.slice(0, -1))) return { wordIndex: index, phrase: words[index].text };
        if (word === 'every' || word === 'now' || PRESENT_CUE_WORDS.has(word)) return { wordIndex: index, phrase: words[index].text };
    }
    return null;
}

/** The subject before a verb: a name, a pronoun, or a determiner + noun. `null` for compound or unclear subjects. */
function subjectBefore(sentence: DraftSentence, verbWordIndex: number): Token[] | null {
    const tokens = sentence.tokens;
    let position = tokens.indexOf(sentence.words[verbWordIndex]) - 1;
    while (position >= 0 && !tokens[position].punctuation && ADVERBS_BEFORE_VERB.has(tokens[position].lower)) position -= 1;
    if (position < 0 || tokens[position].punctuation) return null;
    const parts: Token[] = [];
    while (position >= 0) {
        const token = tokens[position];
        if (token.punctuation || token.lower === 'and' || token.lower === 'or' || CONJUNCTIONS.has(token.lower) || STOP_PREPOSITIONS.has(token.lower) || SUBJECT_SCAN_STOPS.has(token.lower) || AUXILIARIES.has(token.lower)) break;
        parts.unshift(token);
        if (DETERMINERS.has(token.lower) || PRONOUN_SUBJECTS.has(token.lower)) break;
        position -= 1;
    }
    if (parts.length === 0) return null;
    // A subject that runs into `and` / `or` on its left is compound: unclear for a question, so not a target.
    const before = tokens[tokens.indexOf(parts[0]) - 1];
    if (before && !before.punctuation && (before.lower === 'and' || before.lower === 'or')) return null;
    if (parts.length > 1 && PRONOUN_SUBJECTS.has(parts[0].lower)) return null;
    return parts;
}

/** Subject as it reads mid-sentence ("Maya", "he", "the festival"); a leading name keeps its capital. */
function subjectText(parts: readonly Token[]): string {
    const first = parts[0];
    const leading = PRONOUN_SUBJECTS.has(first.lower) || first.lower === 'the' || first.lower === 'a' || first.lower === 'an' ? first.lower : first.text;
    return [leading, ...parts.slice(1).map((token) => token.text)].join(' ');
}

function isNamedSubject(parts: readonly Token[]): boolean {
    return !PRONOUN_SUBJECTS.has(parts[parts.length - 1].lower);
}

function isSingularSubject(parts: readonly Token[]): boolean {
    return !PLURAL_PRONOUNS.has(parts[parts.length - 1].lower);
}

/** End index (inclusive) of the noun phrase that starts at `startIndex`, or -1 when it is not a determiner-led noun phrase. */
function nounPhraseEnd(words: readonly Token[], startIndex: number): number {
    const first = words[startIndex];
    if (!first || !DETERMINERS.has(first.lower)) return -1;
    let end = startIndex;
    let usedOf = false;
    while (end + 1 < words.length && end - startIndex < 4) {
        const candidate = words[end + 1];
        if (CONJUNCTIONS.has(candidate.lower) || AUXILIARIES.has(candidate.lower) || isVerbForm(candidate.lower)) break;
        if (STOP_PREPOSITIONS.has(candidate.lower)) {
            const after = words[end + 2];
            if (candidate.lower === 'of' && !usedOf && after && !STOP_PREPOSITIONS.has(after.lower) && !CONJUNCTIONS.has(after.lower) && !isVerbForm(after.lower)) {
                usedOf = true;
                end += 2;
                continue;
            }
            break;
        }
        end += 1;
    }
    return end === startIndex ? -1 : end;
}

function isPluralNoun(word: string): boolean {
    return word.length > 3 && word.endsWith('s') && !word.endsWith('ss') && !WEEKDAYS.has(word) && !VERB_BY_S_FORM.has(word);
}

// --- Preposition targets ------------------------------------------------------------------------

interface PrepositionTarget {
    wordIndex: number;
    preposition: string;
    /** Time targets carry a clue word (the content of the time phrase); place targets do not. */
    timeKind: TimeKind | null;
    clueWordIndex: number | null;
    /** "at nine o’clock", "in the morning", "near a tall oak tree" — the passage's own words. */
    phrase: string;
    pluralNoun: boolean;
}

function prepositionTargetAt(sentence: DraftSentence, index: number): PrepositionTarget | null {
    const words = sentence.words;
    const preposition = words[index];
    const next = words[index + 1];
    if (!preposition || !TARGET_PREPOSITIONS.has(preposition.lower) || !next) return null;
    // Particles and pronoun objects ("came in", "looked at it") are neither place nor time.
    if (OBJECT_PRONOUNS.has(next.lower) || PRONOUN_SUBJECTS.has(next.lower) || AUXILIARIES.has(next.lower) || isVerbForm(next.lower)) return null;
    const contentIndex = next.lower === 'the' ? index + 2 : index + 1;
    const content = words[contentIndex];
    if (!content) return null;
    const afterContent = words[contentIndex + 1]?.lower ?? '';

    let timeKind: TimeKind | null = null;
    let phraseEnd = contentIndex;
    if (/^\d/.test(content.lower) || CLOCK_WORDS.has(content.lower) || afterContent === 'o’clock' || afterContent === 'oclock') {
        timeKind = 'clock';
        if (afterContent === 'o’clock' || afterContent === 'oclock') phraseEnd = contentIndex + 1;
    } else if (WEEKDAYS.has(content.lower.replace(/s$/, ''))) {
        timeKind = 'day';
    } else if (MONTHS.has(content.lower) || PERIOD_WORDS.has(content.lower) || /^\d{4}$/.test(content.lower)) {
        timeKind = 'period';
    }
    if (timeKind !== null) {
        // "in Monday" is a passage slip, not a target: only the natural preposition of that time expression drafts an item.
        if (preposition.lower !== TIME_RULE[timeKind].preposition) return null;
        const phrase = words.slice(index, phraseEnd + 1).map((word) => word.text).join(' ');
        return { wordIndex: index, preposition: preposition.lower, timeKind, clueWordIndex: contentIndex, phrase, pluralNoun: false };
    }

    const end = nounPhraseEnd(words, index + 1);
    if (end < 0) return null;
    const phrase = words.slice(index, end + 1).map((word) => word.text).join(' ');
    return { wordIndex: index, preposition: preposition.lower, timeKind: null, clueWordIndex: null, phrase, pluralNoun: isPluralNoun(words[end].lower) };
}

function prepositionBug(target: PrepositionTarget): string {
    if (target.timeKind !== null) return TIME_RULE[target.timeKind].bug;
    if (target.preposition === 'between') return 'in';
    // "between the table" is clearly wrong with a singular noun; a plural noun reads fine with between, so the Signpost spins a different signpost.
    return target.pluralNoun ? (target.preposition === 'at' ? 'in' : 'at') : 'between';
}

function prepositionOptions(correct: string, bug: string): string[] {
    const options = [correct, bug];
    PREPOSITION_POOL.forEach((candidate) => {
        if (options.length < OPTION_COUNT && !options.includes(candidate)) options.push(candidate);
    });
    return options;
}

// --- Verb targets --------------------------------------------------------------------------------

type VerbKind = 'irregular-past' | 'regular-past' | 'present-simple';

interface VerbTarget {
    wordIndex: number;
    kind: VerbKind;
    verb: VerbForms;
    /** The form as it appears in the passage (the answer). */
    answer: string;
    /** The Gremlin's replacement in the Spot & Fix sentence. */
    bug: string;
    cue: Cue;
    /** `null` for a compound or unclear subject; present-simple and evidence targets require one. */
    subject: Token[] | null;
}

function verbTargetsIn(sentence: DraftSentence): VerbTarget[] {
    const targets: VerbTarget[] = [];
    sentence.words.forEach((word, index) => {
        // A sentence-initial verb is an imperative, and a capitalised form mid-sentence is a name.
        if (index === 0 || word.text !== word.lower) return;
        const irregular = IRREGULAR_BY_PAST.get(word.lower);
        const regular = irregular ? undefined : REGULAR_BY_PAST.get(word.lower);
        const present = irregular || regular ? undefined : VERB_BY_S_FORM.get(word.lower);
        if (!irregular && !regular && !present) return;
        // A determiner, preposition, or auxiliary right before marks a participle ("the painted box", "was painted").
        const previous = sentence.words[index - 1];
        if (previous && (DETERMINERS.has(previous.lower) || STOP_PREPOSITIONS.has(previous.lower) || AUXILIARIES.has(previous.lower))) return;
        const subject = subjectBefore(sentence, index);
        if (irregular || regular) {
            if (!sentence.pastCue) return;
            const verb = (irregular ?? regular) as VerbForms;
            targets.push({ wordIndex: index, kind: irregular ? 'irregular-past' : 'regular-past', verb, answer: word.lower, bug: irregular ? verb.trap ?? verb.base : verb.base, cue: sentence.pastCue, subject });
            return;
        }
        const verb = present as VerbForms;
        if (!sentence.presentCue || sentence.pastCue || !subject || !isSingularSubject(subject)) return;
        targets.push({ wordIndex: index, kind: 'present-simple', verb, answer: word.lower, bug: verb.base, cue: sentence.presentCue, subject });
    });
    return targets;
}

// --- Item assembly -------------------------------------------------------------------------------

interface DraftItemInput {
    id: string;
    type: UnitPackItem['type'];
    question: string;
    options: string[];
    correctIndex: number;
    correctAnswer: string;
    explanation: string;
    hint: string;
    skillTag: string;
    difficulty: UnitPackItem['difficulty'];
    questionMode: UnitPackItem['questionMode'];
    learningObjectiveId: LearningObjectiveId;
    assessmentRole: 'practice';
    reviewerStatus: UnitPackItem['reviewerStatus'];
    supportLevel: 1;
    sourceContextSpan: string;
    itemFamilyId: string;
    contextId: string;
    equivalenceGroup?: string;
    gremlinId: GremlinId;
    interactionPayload: QuestionInteractionPayload;
    distractorFeedback: DistractorFeedbackMap;
}

interface Coaching {
    text: string;
    entry: DistractorFeedbackEntry;
}

/** Every drafted item starts as an educator-edited practice item: reviewed enough to inspect, edit, test-play, and export, never pre-approved. */
type ItemBase = Omit<DraftItemInput, 'options' | 'correctIndex' | 'correctAnswer' | 'distractorFeedback' | 'reviewerStatus'> & { reviewerStatus: 'educator-edited' };

/** Places the answer at a deterministic position and keys the coaching by each wrong option's exact text. */
function assembleItem(base: ItemBase, answer: string, distractors: readonly Coaching[]): DraftItemInput {
    const options: string[] = [];
    const answerIndex = hashString(`${base.id}:${answer}`) % OPTION_COUNT;
    let next = 0;
    for (let index = 0; index < OPTION_COUNT; index += 1) {
        if (index === answerIndex) {
            options.push(answer);
        } else {
            options.push(distractors[next].text);
            next += 1;
        }
    }
    const distractorFeedback: DistractorFeedbackMap = {};
    distractors.forEach((distractor) => { distractorFeedback[distractor.text] = distractor.entry; });
    return { ...base, options, correctIndex: answerIndex, correctAnswer: answer, distractorFeedback };
}

function feedback(causeTag: string, tip: string, tipZh: string): DistractorFeedbackEntry {
    return { causeTag, tip: truncateTip(tip, MAX_TIP_CHARS), tipZh: truncateTip(tipZh, MAX_TIP_CHARS) };
}

/** Replaces one word occurrence with `replacement`, keeping the passage's own punctuation and spacing. */
function cloze(sentence: DraftSentence, word: Token, replacement: string): string {
    return `${sentence.text.slice(0, word.start)}${replacement}${sentence.text.slice(word.end)}`;
}

/** The sentence as Spot & Fix tokens with the bug in place: words plus the closing mark, commas dropped. */
function spotFixTokens(sentence: DraftSentence, bugWordIndex: number, bug: string): string[] | null {
    const tokens = sentence.words.map((word, index) => (index === bugWordIndex ? (index === 0 ? capitalize(bug) : bug) : word.text));
    const endMark = sentence.tokens[sentence.tokens.length - 1];
    if (endMark?.punctuation && ['.', '!', '?'].includes(endMark.text)) tokens.push(endMark.text);
    return tokens.length <= MAX_SPOT_FIX_TOKENS ? tokens : null;
}

// --- Verb items -----------------------------------------------------------------------------------

function verbOptions(target: VerbTarget): string[] {
    const { verb } = target;
    if (target.kind === 'irregular-past') return [verb.past, verb.trap ?? verb.base, verb.base, verb.s];
    if (target.kind === 'regular-past') return [verb.past, verb.base, verb.s, verb.ing];
    return [verb.s, verb.base, verb.past, verb.ing];
}

function verbCoaching(target: VerbTarget): Coaching[] {
    const { verb, cue } = target;
    const subject = target.subject ? subjectText(target.subject) : 'the subject';
    if (target.kind === 'irregular-past') {
        const trap = verb.trap ?? verb.base;
        return [
            { text: trap, entry: feedback('distractor_trap', `${capitalize(trap)} looks logical — you used the -ed rule! But ${verb.base} is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: ${verb.base}, ${verb.past}.`, `${trap} 看起来很合理——你用上了 -ed 规则！但 ${verb.base} 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：${verb.base}, ${verb.past}。`) },
            { text: verb.base, entry: feedback('tense_confusion', `${capitalize(verb.base)} is the base form. ${capitalize(cue.phrase)} is a past-time clue, so the verb must change — and ${verb.base} changes shape instead of adding -ed.`, `${verb.base} 是动词原形。${cue.phrase} 是过去时间线索，动词必须变化——${verb.base} 是变形，而不是加 -ed。`) },
            { text: verb.s, entry: feedback('tense_confusion', `${capitalize(verb.s)} is the present-simple form for a habit (${verb.s} every day). ${capitalize(cue.phrase)} points to a finished action, so the past form is needed.`, `${verb.s} 是表示日常习惯的一般现在时形式（${verb.s} every day）。${cue.phrase} 指向已经结束的动作，所以要用过去式。`) }
        ];
    }
    if (target.kind === 'regular-past') {
        return [
            { text: verb.base, entry: feedback('tense_confusion', `${capitalize(verb.base)} is the base form, used after to or with I/you/we/they. ${capitalize(cue.phrase)} is a past-time clue, so the verb needs its -ed back: ${verb.past}.`, `${verb.base} 是动词原形，用在 to 之后或 I/you/we/they 后面。${cue.phrase} 是过去时间线索，所以动词要把 -ed 加回去：${verb.past}。`) },
            { text: verb.s, entry: feedback('tense_confusion', `${capitalize(verb.s)} is the present habit form. ${capitalize(cue.phrase)} is a past-time clue, so the verb needs its -ed back: ${verb.past}.`, `${verb.s} 是表示日常习惯的现在时形式。${cue.phrase} 是过去时间线索，所以动词要把 -ed 加回去：${verb.past}。`) },
            { text: verb.ing, entry: feedback('tense_confusion', `${capitalize(verb.ing)} shows an action happening now (is ${verb.ing}). ${capitalize(cue.phrase)} means it already finished, so use ${verb.past}.`, `${verb.ing} 表示正在进行的动作（is ${verb.ing}）。${cue.phrase} 说明动作已经完成，所以用 ${verb.past}。`) }
        ];
    }
    return [
        { text: verb.base, entry: feedback('spelling_or_form', `${capitalize(verb.base)} is the base form, used with I/you/we/they. ${capitalize(subject)} is one person or thing, so the routine verb needs an -s: ${verb.s}.`, `${verb.base} 是动词原形，和 I/you/we/they 搭配。${subject} 是一个人或物，习惯性动词要加 -s：${verb.s}。`) },
        { text: verb.past, entry: feedback('tense_confusion', `${capitalize(verb.past)} is the past form. ${capitalize(cue.phrase)} describes a habit that repeats again and again, so it lives in the present: ${verb.s}.`, `${verb.past} 是过去式。${cue.phrase} 描述一次又一次重复的习惯，所以用现在时：${verb.s}。`) },
        { text: verb.ing, entry: feedback('spelling_or_form', `${capitalize(verb.ing)} needs a helper verb: is ${verb.ing}. The sentence has no is or was, so the simple present form ${verb.s} fits.`, `${verb.ing} 需要帮手：is ${verb.ing}。句子里没有 is 或 was，所以一般现在时 ${verb.s} 最合适。`) }
    ];
}

function verbExplanation(target: VerbTarget): string {
    const { verb, cue } = target;
    if (target.kind === 'irregular-past') return `${capitalize(cue.phrase)} signals the past, and ${verb.base} is a shape-shifting verb: its past form is ${verb.past}, never ${verb.trap ?? verb.base}.`;
    if (target.kind === 'regular-past') return `${capitalize(cue.phrase)} signals the past, so the past form of ${verb.base} is ${verb.past}.`;
    const subject = target.subject ? subjectText(target.subject) : 'The subject';
    return `${capitalize(subject)} is one person or thing in a routine, so the verb needs an -s: ${verb.s}.`;
}

function verbMeta(target: VerbTarget): { objectiveId: LearningObjectiveId; gremlinId: GremlinId; skillTag: string; family: string; equivalenceGroup: string; hint: string } {
    const { verb } = target;
    if (target.kind === 'irregular-past') {
        return { objectiveId: 'past_tense_basic', gremlinId: 'clock-thief', skillTag: `past_tense:irregular_${verb.past}`, family: `family_past_irregular_${verb.base}`, equivalenceGroup: `equiv_past_irregular_${verb.base}_${verb.past}`, hint: IRREGULAR_PAST_HINT };
    }
    if (target.kind === 'regular-past') {
        return { objectiveId: 'past_tense_basic', gremlinId: 'clock-thief', skillTag: `past_tense:regular_${verb.past}`, family: `family_past_regular_${verb.past}`, equivalenceGroup: `equiv_past_regular_${verb.past}_ed`, hint: REGULAR_PAST_HINT };
    }
    return { objectiveId: 'present_simple', gremlinId: 'echo-skip', skillTag: `present_simple:daily_${verb.base}`, family: `family_present_routine_${verb.base}`, equivalenceGroup: `equiv_present_routine_${verb.base}_s`, hint: PRESENT_HINT };
}

function verbStem(clozeText: string, kind: VerbKind, mechanic: 'spot-fix' | 'listen-first'): string {
    if (mechanic === 'listen-first') return `${clozeText} Which verb completes the sentence?`;
    return kind === 'present-simple' ? `${clozeText} Choose the correct verb form.` : `${clozeText} Choose the correct past-tense verb.`;
}

function verbSlug(target: VerbTarget): string {
    return target.kind === 'present-simple' ? `present-${target.verb.s}` : `past-${target.verb.past}`;
}

function verbItemBase(sentence: DraftSentence, target: VerbTarget, mechanic: 'spot-fix' | 'listen-first', payload: QuestionInteractionPayload): ItemBase {
    const meta = verbMeta(target);
    return {
        id: `passage-s${sentence.index + 1}-${verbSlug(target)}-${mechanic}`,
        type: 'grammar',
        question: verbStem(cloze(sentence, sentence.words[target.wordIndex], `___ (${target.verb.base})`), target.kind, mechanic),
        explanation: verbExplanation(target),
        hint: meta.hint,
        skillTag: meta.skillTag,
        difficulty: target.kind === 'regular-past' ? 'easy' : 'medium',
        questionMode: mechanic === 'spot-fix' ? 'typing' : 'choice',
        learningObjectiveId: meta.objectiveId,
        assessmentRole: 'practice',
        reviewerStatus: 'educator-edited',
        supportLevel: 1,
        sourceContextSpan: sentence.text,
        itemFamilyId: meta.family,
        contextId: `${meta.family}_s${sentence.index + 1}_${mechanic}`,
        equivalenceGroup: meta.equivalenceGroup,
        gremlinId: meta.gremlinId,
        interactionPayload: payload
    };
}

function makeVerbSpotFix(sentence: DraftSentence, target: VerbTarget): DraftItemInput | null {
    const tokens = spotFixTokens(sentence, target.wordIndex, target.bug);
    if (!tokens) return null;
    const options = verbOptions(target);
    if (new Set(options).size !== OPTION_COUNT) return null;
    const meta = verbMeta(target);
    const payload: SpotFixPayload = {
        kind: 'spot-fix',
        tokens,
        bugIndex: target.wordIndex,
        correctFix: target.answer,
        fixOptions: options,
        clueIndex: target.cue.wordIndex,
        gremlinId: meta.gremlinId,
        // The P10 free-production ladder: past-tense items may ask for the typed fix at support level 0.
        ...(target.kind === 'present-simple' ? {} : { allowFreeInput: true })
    };
    return assembleItem(verbItemBase(sentence, target, 'spot-fix', payload), target.answer, verbCoaching(target));
}

function makeVerbListen(sentence: DraftSentence, target: VerbTarget): DraftItemInput | null {
    const payload: ListenFirstPayload = { kind: 'listen-first', spokenText: sentence.text, transcriptHint: cloze(sentence, sentence.words[target.wordIndex], `___ (${target.verb.base})`), hideTextByDefault: true };
    return assembleItem(verbItemBase(sentence, target, 'listen-first', payload), target.answer, verbCoaching(target));
}

// --- Preposition items ------------------------------------------------------------------------------

function prepositionCoaching(target: PrepositionTarget, options: readonly string[]): Coaching[] {
    const gloss = (preposition: string) => PREPOSITION_GLOSS[preposition] ?? PREPOSITION_GLOSS.in;
    const content = capitalize(target.phrase.replace(/^[A-Za-z]+\s+(the\s+)?/, ''));
    return options.filter((option) => option !== target.preposition).map((option) => {
        if (target.timeKind === null) {
            const long = gloss(option);
            return { text: option, entry: feedback('preposition', `${long.long} The passage says “${target.phrase}”, so ${target.preposition} fits here.`, `${long.longZh}原文说的是“${target.phrase}”，所以这里用 ${target.preposition}。`) };
        }
        const rule = TIME_RULE[target.timeKind];
        if (option === rule.bug) {
            if (target.timeKind === 'clock') return { text: option, entry: feedback('preposition', `In is for longer periods such as in June or in the morning. ${content} is an exact clock time, and clock times take ${rule.preposition}.`, `in 用于较长的时间段，如 in June 或 in the morning。${content.toLowerCase()} 是具体的钟点，钟点用 ${rule.preposition}。`) };
            if (target.timeKind === 'day') return { text: option, entry: feedback('preposition', `In is for months and longer periods: in June, in summer. A single day takes ${rule.preposition}.`, `in 用于月份和更长的时间段：in June、in summer。具体某一天用 ${rule.preposition}。`) };
            return { text: option, entry: feedback('preposition', `On is for single days and dates: on Monday, on June 5th. ${content} is a longer period, and longer periods take ${rule.preposition}.`, `on 用于具体的某一天或日期：on Monday、on June 5th。${content.toLowerCase()} 是更长的时间段，较长的时间段用 ${rule.preposition}。`) };
        }
        const long = gloss(option);
        return { text: option, entry: feedback('preposition', `${long.long} This sentence is about time, and ${rule.label}s take ${rule.preposition}.`, `${long.longZh}这句话说的是时间，${rule.labelZh}用 ${rule.preposition}。`) };
    });
}

function prepositionMeta(target: PrepositionTarget): { skillTag: string; family: string; hint: string } {
    const kind = target.timeKind ?? 'place';
    return {
        skillTag: `preposition_${kind}:${target.preposition}`,
        family: `family_preposition_${kind}_${target.preposition}`,
        hint: target.timeKind === 'clock' ? 'Think about clock times.' : target.timeKind === 'day' ? 'Think about days and dates.' : target.timeKind === 'period' ? 'Think about months and longer periods.' : 'Think about where things are.'
    };
}

function prepositionStem(clozeText: string, target: PrepositionTarget, mechanic: 'spot-fix' | 'listen-first'): string {
    if (mechanic === 'listen-first') return `${clozeText} Which preposition completes the sentence?`;
    return target.timeKind === null ? `${clozeText} Choose the preposition for the place.` : `${clozeText} Choose the preposition for the ${TIME_RULE[target.timeKind].label}.`;
}

function prepositionExplanation(target: PrepositionTarget): string {
    if (target.timeKind === null) return `The passage says “${target.phrase}”: ${PREPOSITION_GLOSS[target.preposition]?.short ?? ''}.`;
    const content = target.phrase.replace(/^[A-Za-z]+\s+(the\s+)?/, '');
    return `Use ${target.preposition} before ${TIME_RULE[target.timeKind].noun} such as ${content}.`;
}

function makePrepositionSpotFix(sentence: DraftSentence, target: PrepositionTarget): DraftItemInput | null {
    const bug = prepositionBug(target);
    const tokens = spotFixTokens(sentence, target.wordIndex, bug);
    if (!tokens) return null;
    const options = prepositionOptions(target.preposition, bug);
    const meta = prepositionMeta(target);
    const payload: SpotFixPayload = {
        kind: 'spot-fix',
        tokens,
        bugIndex: target.wordIndex,
        correctFix: target.preposition,
        fixOptions: options,
        // Only a time cue gets a "Clue!" badge; a place preposition has no time cue to point at.
        ...(target.clueWordIndex !== null ? { clueIndex: target.clueWordIndex } : {}),
        gremlinId: 'signpost'
    };
    const kind = target.timeKind ?? 'place';
    return assembleItem({
        id: `passage-s${sentence.index + 1}-prep-${target.preposition}-${kind}-spot-fix`,
        type: 'grammar',
        question: prepositionStem(cloze(sentence, sentence.words[target.wordIndex], '___'), target, 'spot-fix'),
        explanation: prepositionExplanation(target),
        hint: meta.hint,
        skillTag: meta.skillTag,
        difficulty: 'medium',
        questionMode: 'typing',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        reviewerStatus: 'educator-edited',
        supportLevel: 1,
        sourceContextSpan: sentence.text,
        itemFamilyId: meta.family,
        contextId: `${meta.family}_s${sentence.index + 1}_spot-fix`,
        gremlinId: 'signpost',
        interactionPayload: payload
    }, target.preposition, prepositionCoaching(target, options));
}

function makePrepositionListen(sentence: DraftSentence, target: PrepositionTarget): DraftItemInput {
    const options = prepositionOptions(target.preposition, prepositionBug(target));
    const meta = prepositionMeta(target);
    const payload: ListenFirstPayload = { kind: 'listen-first', spokenText: sentence.text, transcriptHint: cloze(sentence, sentence.words[target.wordIndex], '___'), hideTextByDefault: true };
    const kind = target.timeKind ?? 'place';
    return assembleItem({
        id: `passage-s${sentence.index + 1}-prep-${target.preposition}-${kind}-listen`,
        type: 'grammar',
        question: prepositionStem(cloze(sentence, sentence.words[target.wordIndex], '___'), target, 'listen-first'),
        explanation: prepositionExplanation(target),
        hint: meta.hint,
        skillTag: meta.skillTag,
        difficulty: 'medium',
        questionMode: 'choice',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        reviewerStatus: 'educator-edited',
        supportLevel: 1,
        sourceContextSpan: sentence.text,
        itemFamilyId: meta.family,
        contextId: `${meta.family}_s${sentence.index + 1}_listen`,
        gremlinId: 'signpost',
        interactionPayload: payload
    }, target.preposition, prepositionCoaching(target, options));
}

// --- Sentence Builder --------------------------------------------------------------------------------

function buildTiles(sentence: DraftSentence): string[] | null {
    const words = sentence.words.map((word) => word.text);
    if (words.length < MIN_BUILD_WORDS || words.length > MAX_BUILD_WORDS) return null;
    const endMark = sentence.tokens[sentence.tokens.length - 1];
    return endMark?.punctuation && ['.', '!', '?'].includes(endMark.text) ? [...words, endMark.text] : words;
}

/** Deterministic non-identical permutation of the tiles, so the word bank is never the target sentence in order. */
function permute(tiles: readonly string[], seed: string): string[] {
    const keyed = tiles.map((tile, index) => ({ tile, key: hashString(`${seed}|${index}|${tile}`), index }));
    keyed.sort((left, right) => left.key - right.key || left.index - right.index);
    const permuted = keyed.map((entry) => entry.tile);
    return permuted.join('\u0001') === tiles.join('\u0001') ? [...permuted.slice(1), permuted[0]] : permuted;
}

function buildOptions(words: readonly string[], endMark: string): { correct: string; swappedFirst: string; swappedSecond: string; reversed: string } | null {
    const join = (order: readonly string[]) => `${order.join(' ')}${endMark}`;
    const first = [...words];
    [first[0], first[1]] = [first[1], first[0]];
    const second = [...words];
    [second[1], second[2]] = [second[2], second[1]];
    const options = { correct: join(words), swappedFirst: join(first), swappedSecond: join(second), reversed: join([...words].reverse()) };
    const all = Object.values(options);
    if (all.some((option) => option.length > MAX_OPTION_CHARS)) return null;
    if (new Set(all.map((option) => option.toLowerCase())).size !== OPTION_COUNT) return null;
    return options;
}

function makeSentenceBuilder(sentence: DraftSentence): DraftItemInput | null {
    const tiles = buildTiles(sentence);
    if (!tiles) return null;
    const endMark = ['.', '!', '?'].includes(tiles[tiles.length - 1]) ? tiles[tiles.length - 1] : '';
    const wordOnly = endMark ? tiles.slice(0, -1) : tiles;
    const options = buildOptions(wordOnly, endMark);
    if (!options) return null;
    const lowers = sentence.words.map((word) => word.lower);
    const hasPast = lowers.some((lower) => IRREGULAR_BY_PAST.has(lower) || REGULAR_BY_PAST.has(lower));
    const hasPresent = lowers.some((lower) => VERB_BY_S_FORM.has(lower));
    const hasPreposition = sentence.words.some((_, index) => prepositionTargetAt(sentence, index) !== null);
    const objectiveId: LearningObjectiveId = hasPast ? 'past_tense_basic' : hasPresent ? 'present_simple' : 'preposition_place_time';
    const gremlinId: GremlinId = hasPast ? 'clock-thief' : hasPresent ? 'echo-skip' : 'signpost';
    if (!hasPast && !hasPresent && !hasPreposition) return null;
    const startsWithTime = sentence.pastCue?.wordIndex === 0 || sentence.presentCue?.wordIndex === 0
        || (lowers.length > 0 && (MONTHS.has(lowers[0]) || WEEKDAYS.has(lowers[0]) || CLOCK_WORDS.has(lowers[0]) || /^\d{4}$/.test(lowers[0])));
    const advice = startsWithTime ? 'English usually puts the time word first, then the who, then the verb.' : 'English puts the subject first, then the verb.';
    const adviceZh = startsWithTime ? '英语通常把时间词放在最前面，然后是人物，再是动词。' : '英语先说主语，再说动词。';
    const payload: SentenceBuildPayload = { kind: 'sentence-build', tiles: permute(tiles, sentence.text), correctOrder: tiles };
    const first = wordOnly[0];
    const second = wordOnly[1];
    const third = wordOnly[2];
    const coaching: Coaching[] = [
        { text: options.swappedFirst, entry: feedback('word_order', `${capitalize(second)} before ${first}: the passage begins with “${first}”. ${advice}`, `把“${second}”放在“${first}”前面了：原文以“${first}”开头。${adviceZh}`) },
        { text: options.swappedSecond, entry: feedback('word_order', `This order puts “${third}” before “${second}”. Keep the passage order: ${first} ${second} ${third}.`, `这个顺序把“${third}”放到了“${second}”前面。请保持原文顺序：${first} ${second} ${third}。`) },
        { text: options.reversed, entry: feedback('word_order', 'This sentence reads backwards. Build it from the passage word by word, left to right.', '这句话读起来是反的。请按照原文从左到右一个词一个词地组句。') }
    ];
    return assembleItem({
        id: `passage-s${sentence.index + 1}-build`,
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} ${startsWithTime ? 'Start with the time word.' : 'Start with the subject.'}`,
        explanation: `The passage sentence is built in this order: “${options.correct}” ${advice}`,
        hint: startsWithTime ? 'Begin with the time word, then the subject.' : 'Begin with the subject, then the verb.',
        skillTag: `${objectiveId}:sentence_build`,
        difficulty: 'medium',
        questionMode: 'typing',
        learningObjectiveId: objectiveId,
        assessmentRole: 'practice',
        reviewerStatus: 'educator-edited',
        supportLevel: 1,
        sourceContextSpan: sentence.text,
        itemFamilyId: `family_sentence_build_s${sentence.index + 1}`,
        contextId: `family_sentence_build_s${sentence.index + 1}_context`,
        gremlinId,
        interactionPayload: payload
    }, options.correct, coaching);
}

// --- Evidence Highlight --------------------------------------------------------------------------------

type EvidenceKind = 'object' | 'place';

interface EvidenceCandidate {
    sentenceIndex: number;
    kind: EvidenceKind;
    /** 0 for a named subject, 1 for a pronoun; object questions rank before place questions. */
    rank: number;
    question: string;
    answer: string;
    subject: string;
    verbPast: string;
    object: string | null;
}

function isUsableAnswer(text: string): boolean {
    const words = text.split(' ');
    return text.length <= MAX_OPTION_CHARS && !PLACEHOLDER_OPTION.test(text) && (words.length > 1 || text.length >= 4);
}

function evidenceCandidatesIn(sentence: DraftSentence): EvidenceCandidate[] {
    const candidates: EvidenceCandidate[] = [];
    verbTargetsIn(sentence).forEach((target) => {
        if (target.kind === 'present-simple' || !target.subject) return;
        const subject = subjectText(target.subject);
        const objectEnd = nounPhraseEnd(sentence.words, target.wordIndex + 1);
        const object = objectEnd < 0 ? null : sentence.words.slice(target.wordIndex + 1, objectEnd + 1).map((word) => word.text).join(' ');
        const named = isNamedSubject(target.subject) ? 0 : 1;
        // A bare "the kite" is a weak answer, so a sentence that also has a place phrase prefers "Where …?".
        const weakObject = Boolean(object && object.toLowerCase().startsWith('the '));
        if (object && isUsableAnswer(object)) {
            candidates.push({ sentenceIndex: sentence.index, kind: 'object', rank: named + (weakObject ? 1 : 0), question: `What did ${subject} ${target.verb.base}?`, answer: object, subject, verbPast: target.answer, object });
        }
        const placeTarget = placeTargetAfter(sentence, target.wordIndex);
        if (placeTarget && isUsableAnswer(placeTarget.phrase)) {
            candidates.push({ sentenceIndex: sentence.index, kind: 'place', rank: named + (weakObject ? 0 : 1), question: `Where did ${subject} ${target.verb.base}${object ? ` ${object}` : ''}?`, answer: placeTarget.phrase, subject, verbPast: target.answer, object });
        }
    });
    return candidates;
}

function placeTargetAfter(sentence: DraftSentence, verbWordIndex: number): PrepositionTarget | null {
    for (let index = verbWordIndex + 1; index < sentence.words.length; index += 1) {
        const target = prepositionTargetAt(sentence, index);
        if (target && target.timeKind === null) return target;
    }
    return null;
}

/** Every object noun phrase and place phrase in the passage, by sentence, so evidence items can borrow real distractors. */
interface PassageDetails {
    objects: Array<{ sentenceIndex: number; text: string }>;
    places: Array<{ sentenceIndex: number; text: string }>;
}

function collectPassageDetails(sentences: readonly DraftSentence[]): PassageDetails {
    const objects: Array<{ sentenceIndex: number; text: string }> = [];
    const places: Array<{ sentenceIndex: number; text: string }> = [];
    sentences.forEach((sentence) => {
        verbTargetsIn(sentence).forEach((target) => {
            const objectEnd = nounPhraseEnd(sentence.words, target.wordIndex + 1);
            if (objectEnd >= 0) {
                const text = sentence.words.slice(target.wordIndex + 1, objectEnd + 1).map((word) => word.text).join(' ');
                if (isUsableAnswer(text)) objects.push({ sentenceIndex: sentence.index, text });
            }
        });
        sentence.words.forEach((word, index) => {
            const target = prepositionTargetAt(sentence, index);
            if (target && target.timeKind === null && isUsableAnswer(target.phrase)) places.push({ sentenceIndex: sentence.index, text: target.phrase });
        });
    });
    return { objects, places };
}

function windowAround<T>(entries: readonly T[], center: number, size: number): T[] {
    if (entries.length <= size) return [...entries];
    const start = Math.min(Math.max(center - Math.floor(size / 2), 0), entries.length - size);
    return entries.slice(start, start + size);
}

function makeEvidence(candidate: EvidenceCandidate, sentences: readonly DraftSentence[], details: PassageDetails, passageLower: string): DraftItemInput | null {
    const segmentSentences = sentences.filter((sentence) => sentence.text.length <= MAX_SEGMENT_CHARS);
    const evidencePosition = segmentSentences.findIndex((sentence) => sentence.index === candidate.sentenceIndex);
    if (evidencePosition < 0 || segmentSentences.length < EVIDENCE_SEGMENT_MIN) return null;
    // The passage lives in the mechanic payload (and on the printed worksheet), never in the stem: a stem that quoted the
    // proof sentence would hand over the answer, and every drafted item must stay leak-free in the strictest sense.
    const window = windowAround(segmentSentences, evidencePosition, EVIDENCE_SEGMENT_MAX);
    const stem = `Read the passage, then answer: ${candidate.question}`;
    const evidenceIndex = window.findIndex((sentence) => sentence.index === candidate.sentenceIndex);
    const scaffold = [...new Set([evidenceIndex, evidenceIndex + 1, evidenceIndex - 1])].filter((index) => index >= 0 && index < window.length).slice(0, 3);
    const payload: EvidenceHighlightPayload = {
        kind: 'evidence-highlight',
        passageSegments: window.map((sentence) => sentence.text),
        evidenceIndices: [evidenceIndex],
        scaffoldCandidateIndices: scaffold,
        followUpPrompt: 'Which sentence proves your answer?'
    };

    // Distractors: first real details from other sentences (wrong because the proof sentence says otherwise), then invented ones.
    const answerKey = candidate.answer.toLowerCase();
    const pool = (candidate.kind === 'object' ? details.objects : details.places)
        .filter((entry) => entry.sentenceIndex !== candidate.sentenceIndex && entry.text.toLowerCase() !== answerKey)
        .map((entry) => ({ text: entry.text, fromPassage: true }));
    const synthetic = (candidate.kind === 'object' ? SYNTHETIC_OBJECTS : SYNTHETIC_PLACES)
        .filter((text) => !passageLower.includes(text.toLowerCase()) && text.toLowerCase() !== answerKey)
        .map((text) => ({ text, fromPassage: false }));
    const distractors: Array<{ text: string; fromPassage: boolean }> = [];
    const seen = new Set<string>([answerKey]);
    [...pool, ...synthetic].forEach((entry) => {
        if (distractors.length < OPTION_COUNT - 1 && !seen.has(entry.text.toLowerCase())) {
            seen.add(entry.text.toLowerCase());
            distractors.push(entry);
        }
    });
    if (distractors.length < OPTION_COUNT - 1) return null;
    const coaching = distractors.map((distractor) => {
        if (distractor.fromPassage) {
            const where = candidate.kind === 'place' ? `where ${candidate.subject} ${candidate.verbPast}` : `what ${candidate.subject} ${candidate.verbPast}`;
            const whereZh = candidate.kind === 'place' ? '的地点' : '的内容';
            return { text: distractor.text, entry: feedback('reading_detail', `“${distractor.text}” is in the passage, but not ${where}. Look at the sentence that tells you ${where}.`, `“${distractor.text}”出现在原文里，但不是“${where}”${whereZh}。请看写出“${where}”的那句话。`) };
        }
        return { text: distractor.text, entry: feedback('reading_detail', `“${distractor.text}” is not in the passage at all. Reread the sentence about ${candidate.subject} and tap the proof before choosing.`, `“${distractor.text}”根本不在原文里。请重读关于 ${candidate.subject} 的那句话，先点出证据再作答。`) };
    });
    const sentence = sentences.find((entry) => entry.index === candidate.sentenceIndex);
    return assembleItem({
        id: `passage-s${candidate.sentenceIndex + 1}-detail-${candidate.kind}-evidence`,
        type: 'reading',
        question: stem,
        explanation: `The sentence “${sentence?.text ?? ''}” directly states the answer.`,
        hint: 'Tap the sentence that proves it before choosing.',
        skillTag: `reading_detail:${candidate.kind}`,
        difficulty: 'easy',
        questionMode: 'choice',
        learningObjectiveId: 'reading_detail',
        assessmentRole: 'practice',
        reviewerStatus: 'educator-edited',
        supportLevel: 1,
        sourceContextSpan: sentence?.text ?? '',
        itemFamilyId: `family_reading_detail_${candidate.kind}_s${candidate.sentenceIndex + 1}`,
        contextId: `family_reading_detail_${candidate.kind}_s${candidate.sentenceIndex + 1}_context`,
        gremlinId: 'fog-clue',
        interactionPayload: payload
    }, candidate.answer, coaching);
}

// --- Validation gate ------------------------------------------------------------------------------------

/**
 * Two tiny, known-valid items pad every candidate into a pack of three (the validator's minimum), so
 * each draft is checked exactly as an export would carry it. They are never returned.
 */
const VALIDATION_FILLERS: readonly DraftItemInput[] = [
    {
        id: 'draft-check-filler-verb',
        type: 'grammar',
        question: 'Every morning, Sam ___ (walk) to the shop. Choose the correct verb form.',
        options: ['walks', 'walk', 'walked', 'walking'],
        correctIndex: 0,
        correctAnswer: 'walks',
        explanation: 'Sam is one person in a routine, so the verb needs an -s.',
        hint: 'Check the subject: with one person or thing, the verb ends in -s.',
        skillTag: 'present_simple:daily_routine',
        difficulty: 'easy',
        questionMode: 'choice',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        reviewerStatus: 'system-reviewed',
        supportLevel: 1,
        sourceContextSpan: 'Every morning, Sam walks to the shop.',
        itemFamilyId: 'family_draft_check_walk',
        contextId: 'draft_check_walk_context',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'listen-first', spokenText: 'Every morning, Sam walks to the shop.', transcriptHint: 'Every morning, Sam ___ (walk) to the shop.', hideTextByDefault: true },
        distractorFeedback: {}
    },
    {
        id: 'draft-check-filler-detail',
        type: 'reading',
        question: 'Read: "Sam walks to the shop. The shop sells maps." What does the shop sell?',
        options: ['maps', 'kites', 'bread', 'lamps'],
        correctIndex: 0,
        correctAnswer: 'maps',
        explanation: 'The second sentence directly states the shop sells maps.',
        hint: 'Look for the sentence about the shop.',
        skillTag: 'reading_detail:object',
        difficulty: 'easy',
        questionMode: 'choice',
        learningObjectiveId: 'reading_detail',
        assessmentRole: 'practice',
        reviewerStatus: 'system-reviewed',
        supportLevel: 1,
        sourceContextSpan: 'The shop sells maps.',
        itemFamilyId: 'family_draft_check_detail',
        contextId: 'draft_check_detail_context',
        gremlinId: 'fog-clue',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Sam walks to the shop.', 'The shop sells maps.', 'The maps cost two coins.'], evidenceIndices: [1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {}
    }
];

/**
 * Returns the validator-normalised item when the candidate is schema-valid, keeps its mechanic payload,
 * has no stem or hint leak, is `readyToApprove`, and coaches every wrong option bilingually. Otherwise `null`.
 */
function validateCandidate(raw: DraftItemInput, packTitle: string): UnitPackItem | null {
    const expectedKind = raw.interactionPayload.kind;
    if (!validateInteractionPayload(raw.interactionPayload)) return null;
    const result = validateUnitPack({
        format: UNIT_PACK_FORMAT,
        version: UNIT_PACK_VERSION,
        packId: 'passage-draft-check',
        title: packTitle,
        reviewerStatus: 'educator-edited',
        items: [raw as unknown, ...VALIDATION_FILLERS] as unknown[]
    });
    if (!result.valid || !result.pack) return null;
    if (result.quarantined.some((entry) => entry.itemId === raw.id)) return null;
    const item = result.pack.items.find((entry) => entry.id === raw.id);
    if (!item || item.interactionPayload?.kind !== expectedKind) return null;
    // Stricter than the pack validator (which only polices grammar-form stems): no drafted stem may print its answer, ever.
    if (questionStemLeaksAnswer(item.question, item.correctAnswer)) return null;
    if (!inspectStudioItemForSignOff(item).readyToApprove) return null;
    const coaching = item.distractorFeedback ?? {};
    const wrongOptions = wrongOptionsOf(item);
    if (wrongOptions.length !== OPTION_COUNT - 1) return null;
    if (!wrongOptions.every((option) => hasBilingualCoaching(Object.prototype.hasOwnProperty.call(coaching, option) ? coaching[option] : undefined))) return null;
    return item;
}

// --- Candidate pools & selection ----------------------------------------------------------------------

interface Candidate {
    sentenceIndex: number;
    subKind: string;
    /** Lower ranks are picked first within a mechanic (used by Evidence Highlight). */
    rank: number;
    item: DraftItemInput;
}

type SpotFixSubKind = VerbKind | 'preposition';
const SPOT_FIX_SUB_KINDS: readonly SpotFixSubKind[] = ['irregular-past', 'preposition', 'regular-past', 'present-simple'];

/** Interleaves the sub-kinds so a short selection still meets the Clock-Thief, the Signpost, and the Echo-Skip. */
function diversifySpotFix(candidates: readonly Candidate[]): Candidate[] {
    const byKind = new Map<string, Candidate[]>();
    candidates.forEach((candidate) => byKind.set(candidate.subKind, [...(byKind.get(candidate.subKind) ?? []), candidate]));
    const ordered: Candidate[] = [];
    let round = 0;
    while (ordered.length < candidates.length) {
        SPOT_FIX_SUB_KINDS.forEach((kind) => {
            const entry = byKind.get(kind)?.[round];
            if (entry) ordered.push(entry);
        });
        round += 1;
        if (round > candidates.length) break;
    }
    return ordered;
}

function candidatePools(sentences: readonly DraftSentence[], passageLower: string): Record<DraftMechanic, Candidate[]> {
    const spotFix: Candidate[] = [];
    const listen: Candidate[] = [];
    const build: Candidate[] = [];
    const evidence: Candidate[] = [];
    const details = collectPassageDetails(sentences);
    const seenIds = new Set<string>();
    const push = (pool: Candidate[], sentence: DraftSentence, subKind: string, item: DraftItemInput | null, rank = 0) => {
        if (!item || seenIds.has(item.id)) return;
        seenIds.add(item.id);
        pool.push({ sentenceIndex: sentence.index, subKind, rank, item });
    };
    const takenPrepositions = new Set<string>();
    sentences.forEach((sentence) => {
        takenPrepositions.clear();
        verbTargetsIn(sentence).forEach((target) => {
            push(spotFix, sentence, target.kind, makeVerbSpotFix(sentence, target));
            push(listen, sentence, target.kind, makeVerbListen(sentence, target));
        });
        sentence.words.forEach((word, index) => {
            const target = prepositionTargetAt(sentence, index);
            if (!target) return;
            const key = `${target.preposition}:${target.timeKind ?? 'place'}`;
            if (takenPrepositions.has(key)) return;
            takenPrepositions.add(key);
            push(spotFix, sentence, 'preposition', makePrepositionSpotFix(sentence, target));
            push(listen, sentence, 'preposition', makePrepositionListen(sentence, target));
        });
        push(build, sentence, 'build', makeSentenceBuilder(sentence));
        evidenceCandidatesIn(sentence).forEach((candidate) => push(evidence, sentence, candidate.kind, makeEvidence(candidate, sentences, details, passageLower), candidate.rank));
    });
    // Named subjects and concrete objects first, so a short draft still asks about the passage's clearest facts.
    evidence.sort((left, right) => left.rank - right.rank || left.sentenceIndex - right.sentenceIndex || left.subKind.localeCompare(right.subKind));
    return { 'spot-fix': diversifySpotFix(spotFix), 'evidence-highlight': evidence, 'sentence-build': build, 'listen-first': listen };
}

/** Round-robin over the mechanics (Spot & Fix weighted like the built-in chapters) until `limit` is reached. */
const SELECTION_PATTERN: readonly DraftMechanic[] = ['spot-fix', 'evidence-highlight', 'sentence-build', 'listen-first', 'spot-fix', 'evidence-highlight', 'spot-fix', 'sentence-build'];

function selectItems(pools: Record<DraftMechanic, Candidate[]>, limit: number, packTitle: string): UnitPackItem[] {
    const items: UnitPackItem[] = [];
    const usedSentences = new Set<number>();
    let patternIndex = 0;
    while (items.length < limit) {
        const mechanic = SELECTION_PATTERN[patternIndex % SELECTION_PATTERN.length];
        patternIndex += 1;
        const pool = pools[mechanic];
        if (pool.length === 0) {
            if (DRAFT_MECHANICS.every((kind) => pools[kind].length === 0)) break;
            continue;
        }
        // Prefer a sentence no selected item has used yet, so a short draft still spans the passage.
        const fresh = pool.findIndex((candidate) => !usedSentences.has(candidate.sentenceIndex));
        const [candidate] = pool.splice(fresh < 0 ? 0 : fresh, 1);
        const item = validateCandidate(candidate.item, packTitle);
        if (item) {
            items.push(item);
            usedSentences.add(candidate.sentenceIndex);
        }
    }
    return items;
}

// --- Sentence analysis -----------------------------------------------------------------------------------

function analyzeSentences(passage: string): DraftSentence[] {
    return splitStorySentences(passage)
        .map((text, index) => {
            const tokens = tokenize(text);
            const words = tokens.filter((token) => !token.punctuation);
            const sentence: DraftSentence = { index, text, tokens, words, pastCue: null, presentCue: null };
            sentence.pastCue = findPastCue(words);
            sentence.presentCue = findPresentCue(words);
            return sentence;
        })
        .filter((entry) => entry.words.length >= 2 && !CJK_PATTERN.test(entry.text));
}

// --- Public API -----------------------------------------------------------------------------------------

/**
 * Drafts up to `maxItems` practice items from a passage, 100% locally and deterministically.
 * Never throws: a blank, too-short, non-English, or target-free passage returns `ok: false` with a
 * bilingual reason and no items.
 */
export function draftItemsFromPassage(input: DraftItemsFromPassageInput): PassageDraftResult {
    const passage = typeof input?.passage === 'string' ? input.passage : '';
    const privacyWarning = detectPassagePrivacyWarning(passage);
    const emptyByMechanic = Object.fromEntries(DRAFT_MECHANICS.map((mechanic) => [mechanic, 0])) as Record<string, number>;
    const fail = (reason: { readonly en: string; readonly zh: string }, sentencesAnalyzed: number): PassageDraftResult => ({
        ok: false,
        items: [],
        summary: { total: 0, byMechanic: { ...emptyByMechanic }, sentencesAnalyzed },
        privacyWarning,
        error: reason.en,
        errorZh: reason.zh
    });

    if (!passage.trim()) return fail(DRAFT_ERRORS.blank, 0);
    if (passage.length > MAX_DRAFT_PASSAGE_CHARS) return fail(DRAFT_ERRORS.tooLong, 0);
    const sentences = analyzeSentences(passage);
    if (sentences.length < MIN_DRAFT_SENTENCES) return fail(DRAFT_ERRORS.tooShort, sentences.length);

    const requested = Number(input.maxItems);
    const limit = Math.min(MAX_DRAFT_ITEMS, Math.max(1, Number.isFinite(requested) ? Math.floor(requested) : DEFAULT_DRAFT_ITEM_LIMIT));
    const packTitle = (typeof input.packTitle === 'string' && input.packTitle.trim()) || 'Passage draft check';
    const items = selectItems(candidatePools(sentences, passage.toLowerCase()), limit, packTitle);
    if (items.length === 0) return fail(DRAFT_ERRORS.noTargets, sentences.length);

    const byMechanic = { ...emptyByMechanic };
    items.forEach((item) => { byMechanic[item.interactionPayload?.kind ?? 'standard'] = (byMechanic[item.interactionPayload?.kind ?? 'standard'] ?? 0) + 1; });
    return { ok: true, items, summary: { total: items.length, byMechanic, sentencesAnalyzed: sentences.length }, privacyWarning };
}
