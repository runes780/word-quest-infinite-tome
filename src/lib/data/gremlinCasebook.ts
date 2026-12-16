import type { MistakeRecord } from '@/db/db';
import type { Monster } from '@/store/gameStore';
import {
    GREMLINS,
    getGremlin,
    gremlinForCauseTag,
    gremlinForObjective,
    gremlinName,
    type GremlinId,
    type GremlinProfile,
    type UiLanguage
} from './gremlins';
import { sanitizeDistractorFeedback, type DistractorFeedbackMap } from './distractorFeedback';
import { GREMLIN_PRACTICE_ITEM_LIMIT, selectGremlinPracticeItems } from './gremlinPractice';
import { mapSkillTagToObjectiveId, type LearningObjectiveId } from './learningObjectives';
import { STARTER_UNIT_PACKS } from './starterUnitPacks';
import {
    UNIT_PACK_FORMAT,
    UNIT_PACK_VERSION,
    stableItemId,
    unitPackToMonsters,
    type ReviewedUnitPack,
    type UnitPackItem,
    type UnitPackMonster
} from './unitPack';

/**
 * Gremlin Casebook · Pedagogy V3 / Q05.
 *
 * Pure data layer behind the bilingual "Gremlin Casebook" (the V3 `MistakeNotebook`). It files
 * every local mistake under the Misconception Gremlin that tricked the learner, groups the
 * records for the Casebook, rebuilds a *safe* practice monster from a record, and assembles a
 * zero-AI Counter-Attack session for one Gremlin.
 *
 * Invariants:
 *  - Never emit a placeholder option (`Option 1`, `Choice 2`, ...). The pre-V3 notebook padded
 *    missing distractors with such junk, which taught meaningless choices. A record that cannot
 *    yield at least two authentic options becomes a free-recall (`typing`) item instead, or is
 *    reported unpracticable (`null`) when it carries no correct answer at all.
 *  - Reviewed content wins: when a record's question matches a reviewed starter-chapter item,
 *    the learner gets that item's authentic options, explanation, mechanics and distractor
 *    coaching, with its measurement-role metadata stripped. A record that keeps its own
 *    authentic options (every battle record does) still gets that item's coaching for the very
 *    option the learner picked, re-keyed to the options on the card. A Casebook replay is a
 *    review of an item the learner has already met, never fresh evidence.
 *  - Counter-Attack sessions draw only reviewed `practice` items (never delayed probes or
 *    transfer items), deterministically, from the active chapter, then every built-in chapter,
 *    then the reviewed controlled pool. No AI, no storage, no network.
 *  - Nothing here reads or writes Dexie, localStorage, or React.
 *
 * Classification and grouping are presentation aids ("which Gremlin is this?"), never a
 * judgement of the learner: an unclassifiable record simply lands in the `general` group.
 */

export type GremlinDefinition = GremlinProfile;
export type CasebookGremlinKey = GremlinId | 'general';
/** The key for records no Gremlin owns. Narrowly typed so `key !== GENERAL_CASEBOOK_KEY` narrows a `CasebookGremlinKey`. */
export const GENERAL_CASEBOOK_KEY = 'general' as const;

/** A review monster that remembers which Gremlin it belongs to (same shape as a pack monster). */
export interface CasebookReviewMonster extends Monster {
    gremlinId?: GremlinId;
}

// --- Placeholder options -------------------------------------------------------------------

/**
 * Legacy junk the pre-V3 notebook padded missing distractors with (`Option 1`, `option 2`,
 * `Choice 3`, `Answer 4`). Matched case-insensitively; never emitted by this module.
 */
const PLACEHOLDER_OPTION_REGEX = /^(?:option|choice|answer)\s*[-.]?\s*\d{1,2}$/i;

export function isPlaceholderOption(option: unknown): boolean {
    return typeof option === 'string' && PLACEHOLDER_OPTION_REGEX.test(option.trim());
}

// --- Small normalisation helpers -----------------------------------------------------------

const cleanText = (value: unknown): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

/** Case-insensitive, whitespace-collapsed comparison key for question and answer text. */
const textKey = (value: unknown): string => cleanText(value).toLowerCase();

/**
 * Keeps authentic option strings only: drops non-strings, blanks, placeholders and duplicates
 * (case-insensitive), preserving the first spelling of each option.
 */
export function cleanOptions(raw: readonly unknown[] | undefined): string[] {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const options: string[] = [];
    raw.forEach((option) => {
        const text = cleanText(option);
        const key = textKey(text);
        if (!text || isPlaceholderOption(text) || seen.has(key)) return;
        seen.add(key);
        options.push(text);
    });
    return options;
}

/**
 * The index of `correctAnswer` inside `options`, honouring `preferredIndex` only when it really
 * points at that answer (a corrupted legacy key never wins). `-1` when the answer is absent.
 */
function resolveCorrectIndex(options: readonly string[], correctAnswer: unknown, preferredIndex?: number): number {
    const answerKey = textKey(correctAnswer);
    if (!answerKey) return -1;
    if (typeof preferredIndex === 'number' && Number.isInteger(preferredIndex) && preferredIndex >= 0 && preferredIndex < options.length
        && textKey(options[preferredIndex]) === answerKey) {
        return preferredIndex;
    }
    return options.findIndex((option) => textKey(option) === answerKey);
}

const normalizeQuestionType = (type: MistakeRecord['type']): Monster['type'] => (
    type === 'grammar' || type === 'reading' || type === 'vocab' ? type : 'vocab'
);

// --- Reviewed starter-chapter index --------------------------------------------------------

interface ReviewedStarterEntry {
    pack: ReviewedUnitPack;
    item: UnitPackItem;
    monster: UnitPackMonster;
}

/** Every item of the four built-in chapters, with its battle-ready monster, in catalogue order. */
const REVIEWED_STARTER_ENTRIES: readonly ReviewedStarterEntry[] = STARTER_UNIT_PACKS.flatMap((meta) => {
    const monsters = unitPackToMonsters(meta.pack);
    return meta.pack.items.map((item, index) => ({ pack: meta.pack, item, monster: monsters[index] }));
});

const REVIEWED_BY_QUESTION: ReadonlyMap<string, ReviewedStarterEntry[]> = REVIEWED_STARTER_ENTRIES.reduce((index, entry) => {
    const key = textKey(entry.item.question);
    const list = index.get(key);
    if (list) list.push(entry);
    else index.set(key, [entry]);
    return index;
}, new Map<string, ReviewedStarterEntry[]>());

/** Every reviewed starter-chapter item whose stem equals `questionText` (case- and whitespace-insensitive). */
export function findReviewedStarterItems(questionText?: string | null): readonly ReviewedStarterEntry[] {
    const key = textKey(questionText);
    return key ? REVIEWED_BY_QUESTION.get(key) ?? [] : [];
}

/**
 * The reviewed starter-chapter item for a stem: among items sharing it, the one whose options
 * contain `correctAnswer` wins; otherwise the first in catalogue order.
 */
function findReviewedStarterEntryForRecord(questionText: string | undefined | null, correctAnswer: unknown): ReviewedStarterEntry | undefined {
    const hits = findReviewedStarterItems(questionText);
    if (hits.length === 0) return undefined;
    const answerKey = textKey(correctAnswer);
    return hits.find((hit) => hit.item.options.some((option) => textKey(option) === answerKey)) ?? hits[0];
}

/**
 * The reviewed starter-chapter coaching for a stem, re-keyed to the `options` a record actually
 * keeps: an entry survives only for a wrong option that is really on the card, so a Trap cue never
 * describes an answer the learner was never shown and never the correct answer. `undefined` when
 * the stem matches no reviewed item or no coaching survives.
 */
function reviewedCoachingForOptions(question: string, options: readonly string[], correctAnswer: string): DistractorFeedbackMap | undefined {
    const reviewed = findReviewedStarterEntryForRecord(question, correctAnswer);
    const coaching = reviewed?.monster.distractorFeedback;
    if (!coaching) return undefined;
    return sanitizeDistractorFeedback(coaching, options, correctAnswer).value;
}

/** The Gremlin that owns a reviewed item: its authored `gremlinId`, else the owner of its objective. */
function gremlinIdForPackItem(item: UnitPackItem): GremlinId | undefined {
    return getGremlin(item.gremlinId)?.id ?? gremlinForObjective(item.learningObjectiveId)?.id;
}

// --- Classification ------------------------------------------------------------------------

/** Free-text signals over a record's explanation / mentor analysis, checked in this fixed order. */
const FREE_TEXT_SIGNALS: ReadonlyArray<readonly [GremlinId, RegExp]> = [
    // Tense phrases only: bare irregular forms (went, saw, came...) are ordinary English words that
    // appear in prose about anything ("something went wrong") and would file a record wrongly.
    ['clock-thief', /\b(?:past[ -]tense|past form|past-time|past verb|irregular|regular verb|yesterday|last (?:week|night|year|month|sunday|tuesday)|shape-shift)\b|(?:^|\s)-ed\b/],
    ['signpost', /\b(?:preposition|clock time|months? take|days? take|before a (?:clock|day|month)|o.?clock|in ?\/ ?on ?\/ ?at)\b/],
    ['echo-skip', /\b(?:third[- ]person|simple present|present simple|(?:daily|weekly) routine|every (?:day|morning|evening|week|friday|monday|sunday)|-s verb|needs? an? -s|add(?:s)? an? -s|skip(?:s|ped)? the -s)\b/],
    ['mirror-trick', /\b(?:pronoun|refer(?:s|red|ring)? to|points? back to|replaces? the name|who does (?:he|she|they|it))\b/],
    // Unambiguous vocabulary-strategy words come before Fog-Clue so "context clues" stays a Word-Swap signal.
    ['word-swap', /\b(?:vocabulary|context clues?|synonym|antonym|definition)\b/],
    ['fog-clue', /\b(?:infer|inference|clues?|evidence|directly states|sentence that proves|the (?:first|second|story) (?:sentence|says|states)|passage|the story (?:says|never))\b/],
    // Weaker "meaning" wording is consulted last, after every story-clue signal has had its chance.
    ['word-swap', /\b(?:mean(?:s|ing)? here|what does \w+ mean|in context|meaning|means)\b/]
];

function classifyFromFreeText(text: string): GremlinId | undefined {
    const haystack = text.toLowerCase();
    const hit = FREE_TEXT_SIGNALS.find(([, pattern]) => pattern.test(haystack));
    return hit ? hit[0] : undefined;
}

/**
 * Structured signals carried by the record itself, most reliable first: the mentor's canonical
 * cause tag, the skill tag, the stem text (bounded by the declared type, so a declared `reading`
 * type lands on Fog-Clue through the app's own reading-for-detail inference), keywords in the
 * mentor analysis / explanation, and finally a declared `vocab` type (Word-Swap owns the only
 * vocabulary objective, so the domain alone settles it).
 */
function classifyFromRecordSignals(record: MistakeRecord): GremlinId | undefined {
    return gremlinForCauseTag(record.mentorCauseTag)?.id
        ?? gremlinForObjective(mapSkillTagToObjectiveId({ skillTag: record.skillTag }))?.id
        ?? gremlinForObjective(mapSkillTagToObjectiveId({ type: record.type, question: record.questionText }))?.id
        ?? classifyFromFreeText([record.mentorAnalysis, record.explanation].filter(Boolean).join(' '))
        ?? (record.type === 'vocab' ? 'word-swap' : undefined);
}

function classifyFromReviewedPack(record: MistakeRecord): GremlinId | undefined {
    const hits = findReviewedStarterItems(record.questionText);
    if (hits.length === 0) return undefined;
    const owners = new Set<GremlinId>();
    hits.forEach((hit) => {
        const owner = gremlinIdForPackItem(hit.item);
        if (owner) owners.add(owner);
    });
    // One stem owned by two Gremlins is ambiguous: fall through to the record's own signals.
    return owners.size === 1 ? Array.from(owners)[0] : undefined;
}

/**
 * Files a mistake under one of the six Misconception Gremlins, deterministically:
 *  1. an exact stem match against the reviewed starter chapters (the item's `gremlinId`, else
 *     the owner of its `learningObjectiveId`);
 *  2. the record's own signals (see `classifyFromRecordSignals`);
 *  3. `'general'` only when nothing above applies.
 */
export function classifyMistakeGremlin(record: MistakeRecord): CasebookGremlinKey {
    return classifyFromReviewedPack(record)
        ?? classifyFromRecordSignals(record)
        ?? GENERAL_CASEBOOK_KEY;
}

// --- Grouping ------------------------------------------------------------------------------

export interface GremlinMistakeGroup<T extends MistakeRecord = MistakeRecord> {
    key: CasebookGremlinKey;
    /** `null` for the `general` group. */
    gremlin: GremlinDefinition | null;
    /** Newest first; equal timestamps keep the input order. */
    records: T[];
    latestTimestamp: number;
}

const GREMLIN_REGISTRY_RANK: ReadonlyMap<string, number> = new Map(GREMLINS.map((gremlin, index) => [gremlin.id, index]));

/**
 * Groups records by their Gremlin. Gremlin groups come first, ordered by the most recent mistake
 * (then the largest group, then registry order); the `general` group, when non-empty, is last.
 */
export function groupMistakesByGremlin<T extends MistakeRecord>(records: readonly T[]): GremlinMistakeGroup<T>[] {
    const buckets = new Map<CasebookGremlinKey, T[]>();
    records.forEach((record) => {
        const key = classifyMistakeGremlin(record);
        const bucket = buckets.get(key);
        if (bucket) bucket.push(record);
        else buckets.set(key, [record]);
    });

    const groups: GremlinMistakeGroup<T>[] = Array.from(buckets.entries()).map(([key, bucket]) => {
        const sorted = [...bucket].sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
        return {
            key,
            gremlin: getGremlin(key) ?? null,
            records: sorted,
            latestTimestamp: sorted[0]?.timestamp ?? 0
        };
    });

    return groups.sort((a, b) => {
        if (a.key === GENERAL_CASEBOOK_KEY) return b.key === GENERAL_CASEBOOK_KEY ? 0 : 1;
        if (b.key === GENERAL_CASEBOOK_KEY) return -1;
        if (b.latestTimestamp !== a.latestTimestamp) return b.latestTimestamp - a.latestTimestamp;
        if (b.records.length !== a.records.length) return b.records.length - a.records.length;
        return (GREMLIN_REGISTRY_RANK.get(a.key) ?? 0) - (GREMLIN_REGISTRY_RANK.get(b.key) ?? 0);
    });
}

// --- Safe review monster -------------------------------------------------------------------

/** Calm, neutral explanation for a record that carries none of its own. */
export const DEFAULT_REVIEW_EXPLANATION = 'Read the question again slowly, look for the clue, and try once more.';

/** Deterministic id so the same record always replays as the same monster. */
const reviewMonsterId = (question: string, correctAnswer: string): number => (
    stableItemId('gremlin-casebook', `${textKey(question)}::${textKey(correctAnswer)}`)
);

interface ReviewMonsterFields {
    type: Monster['type'];
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    questionMode: 'choice' | 'typing';
}

function buildRecordMonster(record: MistakeRecord, fields: ReviewMonsterFields): CasebookReviewMonster {
    const correctAnswer = fields.options[fields.correctIndex];
    const skillTag = cleanText(record.skillTag) || `${fields.type}_review`;
    const objectiveId: LearningObjectiveId | undefined = mapSkillTagToObjectiveId({
        skillTag,
        type: fields.type,
        question: fields.question
    });
    const classified = classifyMistakeGremlin(record);
    const monster: CasebookReviewMonster = {
        id: reviewMonsterId(fields.question, correctAnswer),
        type: fields.type,
        question: fields.question,
        options: [...fields.options],
        correct_index: fields.correctIndex,
        explanation: fields.explanation,
        skillTag,
        difficulty: 'medium',
        questionMode: fields.questionMode,
        correctAnswer
    };
    if (objectiveId) monster.learningObjectiveId = objectiveId;
    if (classified !== GENERAL_CASEBOOK_KEY) monster.gremlinId = classified;
    return monster;
}

/** Measurement-only metadata is stripped: a Casebook replay is review, never a fresh probe. */
const MEASUREMENT_FIELDS = ['assessmentRole', 'probeStage', 'transferDistance', 'attemptKind', 'evidenceStrength'] as const;

function reviewMonsterFromPackEntry(entry: ReviewedStarterEntry): CasebookReviewMonster {
    const monster: CasebookReviewMonster = { ...entry.monster };
    MEASUREMENT_FIELDS.forEach((field) => {
        delete monster[field];
    });
    return monster;
}

/**
 * Rebuilds a record into a safe, practisable monster without ever inventing an option.
 *
 * Resolution order:
 *  1. `record.revengeQuestion` when it holds at least two authentic, distinct options and a
 *     resolvable correct answer (its own key, else the record's answer).
 *  2. `record.options` when at least two authentic, distinct options contain the record's
 *     correct answer (a legacy `correctIndex` is honoured only when it really points there),
 *     plus the reviewed item's coaching for the learner's option when the stem matches one.
 *  3. The reviewed starter-chapter item with the same stem: authentic options, explanation,
 *     hint, mechanics and distractor coaching.
 *  4. Free recall (`questionMode: 'typing'`) of the record's correct answer, with that answer as
 *     its only option.
 *
 * Returns `null` only for a record with no correct answer and nothing to recover it from.
 */
export function buildSafeReviewMonsterFromMistake(record: MistakeRecord, fallbackExplanation: string): CasebookReviewMonster | null {
    // The caller's explanation (the record's own in practice) wins, then any explanation still on the
    // record, then a calm neutral line. The AI mentor analysis is never reused as the answer explanation.
    const explanation = cleanText(fallbackExplanation) || cleanText(record.explanation) || DEFAULT_REVIEW_EXPLANATION;
    const type = normalizeQuestionType(record.type);
    const question = cleanText(record.questionText);
    // A legacy placeholder is not an answer: a record whose "correct answer" is `Option 1` junk carries no answer at
    // all, so it is practicable only through a reviewed stem match, never as a free recall of the junk itself.
    const correctAnswer = isPlaceholderOption(cleanText(record.correctAnswer)) ? '' : cleanText(record.correctAnswer);

    // 1. The authored Counter-Attack (revenge) question.
    const revenge = record.revengeQuestion;
    if (revenge && cleanText(revenge.question)) {
        const rawOptions = Array.isArray(revenge.options) ? revenge.options : [];
        const authoredIndex = Number.isInteger(revenge.correct_index) && revenge.correct_index >= 0 && revenge.correct_index < rawOptions.length
            ? revenge.correct_index as number
            : -1;
        const authoredAnswer = authoredIndex >= 0 ? cleanText(rawOptions[authoredIndex]) : '';
        const options = cleanOptions(rawOptions);
        // The authored key is repaired, never trusted blindly: it must point at a surviving authentic
        // option, else the record's own answer settles the key when it is one of the options.
        const byAuthoredKey = resolveCorrectIndex(options, authoredAnswer);
        const correctIndex = byAuthoredKey >= 0 ? byAuthoredKey : resolveCorrectIndex(options, correctAnswer);
        if (options.length >= 2 && correctIndex >= 0) {
            return buildRecordMonster(record, {
                type: revenge.type ?? type,
                question: cleanText(revenge.question),
                options,
                correctIndex,
                explanation: cleanText(revenge.explanation) || explanation,
                questionMode: 'choice'
            });
        }
    }

    // 2. The record's own authentic options.
    const options = cleanOptions(record.options);
    const correctIndex = resolveCorrectIndex(options, correctAnswer, record.correctIndex);
    if (question && options.length >= 2 && correctIndex >= 0) {
        const monster = buildRecordMonster(record, { type, question, options, correctIndex, explanation, questionMode: 'choice' });
        // Pedagogy V3 (Q05, found by the V3 browser spec): the battle always stores a mistake with its
        // own options, so this is the path every real learner record takes. Before this, the authored
        // Trap cue reached the card only for an option-less record, which production never writes.
        monster.distractorFeedback = reviewedCoachingForOptions(question, options, options[correctIndex]);
        return monster;
    }

    // 3. The reviewed starter-chapter item with the same stem.
    if (question) {
        const entry = findReviewedStarterEntryForRecord(question, correctAnswer);
        if (entry) return reviewMonsterFromPackEntry(entry);
    }

    // 4. Free recall of the correct answer.
    if (question && correctAnswer) {
        return buildRecordMonster(record, { type, question, options: [correctAnswer], correctIndex: 0, explanation, questionMode: 'typing' });
    }

    return null;
}

// --- Zero-AI Counter-Attack launch ---------------------------------------------------------

/** An empty, well-formed pack: asks the P08 selector to read only the controlled pool. */
const CONTROLLED_TOP_UP_PACK: ReviewedUnitPack = {
    format: UNIT_PACK_FORMAT,
    version: UNIT_PACK_VERSION,
    packId: 'gremlin-casebook-controlled-top-up',
    title: 'Gremlin Casebook controlled top-up',
    createdAt: new Date(0).toISOString(),
    reviewerStatus: 'system-reviewed',
    items: []
};

export interface GremlinCounterAttackLaunch {
    gremlin: GremlinProfile;
    /** Battle-ready, reviewed `practice` monsters for the Gremlin's objectives. */
    monsters: Monster[];
    /** Privacy-safe session banner: a static Gremlin name, never learner data. */
    context: string;
    /** Pack ids the storybook items came from, in draw order (empty when only the controlled pool supplied items). */
    packIds: string[];
    /** How many items came from the reviewed controlled pool. */
    fallbackCount: number;
}

export interface GremlinCounterAttackLaunchOptions {
    /** Defaults to `GREMLIN_PRACTICE_ITEM_LIMIT`. */
    limit?: number;
    /** Searched first (so a learner inside a chapter keeps its story world); `null` skips it. Defaults to no active pack. */
    activePack?: ReviewedUnitPack | null;
    /** Language of the session banner. Defaults to `'en'`. */
    language?: UiLanguage;
}

const stemKey = (item: Monster): string => textKey(item.question);
const contextKey = (item: Monster): string => cleanText(item.contextId);

/** Active chapter first, then every built-in chapter in catalogue order, each pack once. */
function counterAttackPackOrder(activePack?: ReviewedUnitPack | null): ReviewedUnitPack[] {
    const seen = new Set<string>();
    const ordered: ReviewedUnitPack[] = [];
    [activePack ?? null, ...STARTER_UNIT_PACKS.map((meta) => meta.pack)].forEach((pack) => {
        if (!pack || seen.has(pack.packId)) return;
        seen.add(pack.packId);
        ordered.push(pack);
    });
    return ordered;
}

/**
 * Assembles a ready-to-launch, zero-AI Counter-Attack session for one Gremlin.
 *
 * `selectGremlinPracticeItems` reads a single pack plus the controlled pool, so this helper
 * calls it once per source: the active pack (if any), then every built-in starter chapter,
 * then the reviewed controlled pool as the top-up. Each call reuses the P08 selector exactly
 * (practice items only, one item per content family per source, scarcest mechanic first), and
 * the merge never repeats a stem or a context inside the session. Deterministic: same Gremlin,
 * same session.
 */
export function buildGremlinCounterAttackLaunch(
    gremlinId: GremlinId,
    options: GremlinCounterAttackLaunchOptions = {}
): GremlinCounterAttackLaunch {
    const gremlin = getGremlin(gremlinId);
    if (!gremlin) {
        throw new Error(`buildGremlinCounterAttackLaunch: unknown Gremlin id "${String(gremlinId)}"`);
    }
    const limit = Math.max(0, Math.floor(options.limit ?? GREMLIN_PRACTICE_ITEM_LIMIT));
    const language: UiLanguage = options.language === 'zh' ? 'zh' : 'en';
    const monsters: Monster[] = [];
    const packIds: string[] = [];
    const seenStems = new Set<string>();
    const seenContexts = new Set<string>();
    let fallbackCount = 0;

    const admit = (item: Monster, packId: string | null): boolean => {
        if (monsters.length >= limit) return false;
        const stem = stemKey(item);
        const context = contextKey(item);
        if (seenStems.has(stem) || seenContexts.has(context)) return false;
        seenStems.add(stem);
        seenContexts.add(context);
        monsters.push(item);
        if (packId) {
            if (!packIds.includes(packId)) packIds.push(packId);
        } else {
            fallbackCount += 1;
        }
        return true;
    };

    if (limit > 0) {
        for (const pack of counterAttackPackOrder(options.activePack)) {
            if (monsters.length >= limit) break;
            const selection = selectGremlinPracticeItems(gremlin.objectiveIds, {
                pack,
                fallbackPool: [],
                limit: limit - monsters.length
            });
            selection.monsters.forEach((item) => admit(item, pack.packId));
        }
        if (monsters.length < limit) {
            const topUp = selectGremlinPracticeItems(gremlin.objectiveIds, {
                pack: CONTROLLED_TOP_UP_PACK,
                limit: limit - monsters.length
            });
            topUp.monsters.forEach((item) => admit(item, null));
        }
    }

    const prefix = language === 'zh' ? '档案反击：' : 'Casebook Counter-Attack: ';
    return {
        gremlin,
        monsters,
        context: `${prefix}${gremlinName(gremlin, language)}`,
        packIds,
        fallbackCount
    };
}

/** Localised context for a focused one-item Casebook review (static text only; never learner data). */
export function buildCasebookReviewContext(gremlin: GremlinProfile | null, language: UiLanguage = 'en'): string {
    if (!gremlin) return language === 'zh' ? '档案复习' : 'Casebook Review';
    return language === 'zh' ? `档案复习：${gremlinName(gremlin, 'zh')}` : `Casebook Review: ${gremlinName(gremlin, 'en')}`;
}
