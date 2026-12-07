import type { Monster } from '@/store/gameStore';
import type { LearningObjectiveId } from './learningObjectives';
import { lookupDistractorFeedback } from './distractorFeedback';

/**
 * In-question linguistic strategy tools (Epic Evolution M2 · Pedagogy V2 / P05).
 *
 * Four tactical tools, in the spirit of a deck-builder's hand, that are really
 * transferable English-learning habits a 9–12 year old can invoke BEFORE
 * answering and still use with a pencil when the app is not there:
 *
 *   time-lens      (Time Lens / 时间放大镜)        – spot the time words that signal tense / time expression
 *   subject-link   (Subject Link / 主语连线器)     – find the subject or pronoun that controls the verb / reference
 *   eliminate-trap (Eliminate One Trap / 排雷透镜) – cross out ONE wrong option and hear why it fails
 *   echo-read      (Echo Read / 语感朗读器)        – hear every option slotted into the sentence
 *
 * Invariants (docs/PEDAGOGY_JOY_V2/BLUEPRINT.md, docs/EPIC_EVOLUTION/MILESTONE_ROADMAP.md M2):
 *  - Pure, dependency-free data layer: no React, Dexie, Zustand, window, or
 *    speechSynthesis. `Monster` is a type-only import; the UI owns TTS playback.
 *  - Evidence honesty: every definition declares `countsAsHint: true`,
 *    `maxEvidenceStrength: 'supported'`, `damageMultiplier: 1`, `xpMultiplier: 1`.
 *    Using a strategy never upgrades evidence and is never a decorative boost.
 *  - Zero answer leakage: `time-lens`, `subject-link`, and `eliminate-trap`
 *    never print the correct answer and never eliminate it. Authored
 *    distractor coaching is written for the post-miss repair drawer and often
 *    names the correct form ("so use visited"), so `eliminate-trap` only reuses
 *    a tip, or the sentences of a tip, that passes the leak guard; otherwise it
 *    falls back to a generic bilingual reason.
 *  - Cognitive-load bound: at most `MAX_STRATEGIES_PER_QUESTION` (3) strategies
 *    are offered per question, in a fixed priority order.
 *  - `echo-read` reads ALL options neutrally (same template, display order, no
 *    flag) so listening can never reveal which one is right. It never reads
 *    `spokenText` (which contains the answer) and never runs on sentence-build,
 *    where reading tiles would leak the target order.
 *  - Nothing here is persisted: results are transient UI payloads.
 */

export type LinguisticStrategyId = 'time-lens' | 'subject-link' | 'eliminate-trap' | 'echo-read';
export type StrategyLanguage = 'en' | 'zh';
export type SubjectNumber = 'singular' | 'plural' | 'i-you';

export const LINGUISTIC_STRATEGY_IDS: readonly LinguisticStrategyId[] = ['time-lens', 'subject-link', 'eliminate-trap', 'echo-read'];

/** Cognitive-load cap: a 9–12 year old never sees more than three tools on one question. */
export const MAX_STRATEGIES_PER_QUESTION = 3;
export const MAX_TIME_CLUES = 4;
export const MAX_PRONOUN_CLUES = 3;
export const MIN_ECHO_READ_CANDIDATES = 2;

/** The slice of a battle question the strategy engine is allowed to read. */
export type StrategyQuestion = Pick<
    Monster,
    'question' | 'options' | 'correct_index' | 'correctAnswer' | 'learningObjectiveId' | 'interactionPayload' | 'distractorFeedback' | 'questionMode'
>;

/** Educator-reviewable definition of one strategy tool. All copy is static pack content. */
export interface LinguisticStrategyDefinition {
    id: LinguisticStrategyId;
    name: string;
    nameZh: string;
    shortDesc: string;
    shortDescZh: string;
    /** The paper-test habit this tool is meant to leave behind. */
    transferableHabit: string;
    transferableHabitZh: string;
    countsAsHint: true;
    maxEvidenceStrength: 'supported';
    damageMultiplier: 1;
    xpMultiplier: 1;
    /** Objectives this objective-specific tool applies to; omitted for cross-objective tools. */
    applicableObjectives?: readonly LearningObjectiveId[];
}

export const LINGUISTIC_STRATEGIES: readonly LinguisticStrategyDefinition[] = [
    {
        id: 'time-lens',
        name: 'Time Lens',
        nameZh: '时间放大镜',
        shortDesc: 'Spot the time words in the sentence that signal which tense or time expression it needs.',
        shortDescZh: '找出句子里的时间词，看它们提示哪种时态或时间表达。',
        transferableHabit: 'On a paper test, circle the time words (yesterday, every morning, nine o’clock) before you choose.',
        transferableHabitZh: '纸笔考试时，先圈出时间词（yesterday、every morning、nine o’clock），再作答。',
        countsAsHint: true,
        maxEvidenceStrength: 'supported',
        damageMultiplier: 1,
        xpMultiplier: 1,
        applicableObjectives: ['past_tense_basic', 'present_simple', 'preposition_place_time']
    },
    {
        id: 'subject-link',
        name: 'Subject Link',
        nameZh: '主语连线器',
        shortDesc: 'Find who or what the sentence is about, and the pronoun that points back to it.',
        shortDescZh: '找出句子说的是谁或什么，以及指代它的代词。',
        transferableHabit: 'On a paper test, underline the subject and draw an arrow to the verb or pronoun it controls.',
        transferableHabitZh: '纸笔考试时，给主语画下划线，再画箭头指向它决定的动词或代词。',
        countsAsHint: true,
        maxEvidenceStrength: 'supported',
        damageMultiplier: 1,
        xpMultiplier: 1,
        applicableObjectives: ['present_simple', 'pronoun_reference']
    },
    {
        id: 'eliminate-trap',
        name: 'Eliminate One Trap',
        nameZh: '排雷透镜',
        shortDesc: 'Cross out one wrong option and hear why it cannot fit.',
        shortDescZh: '划掉一个错误选项，听听它为什么不对。',
        transferableHabit: 'On a paper test, cross out one option you can prove wrong and say why; every trap you remove makes the choice easier.',
        transferableHabitZh: '纸笔考试时，划掉一个你能证明是错的选项并说出理由；每排掉一个陷阱，选择就更轻松。',
        countsAsHint: true,
        maxEvidenceStrength: 'supported',
        damageMultiplier: 1,
        xpMultiplier: 1
    },
    {
        id: 'echo-read',
        name: 'Echo Read',
        nameZh: '语感朗读器',
        shortDesc: 'Hear each option slotted into the sentence, then let your ear help you choose.',
        shortDescZh: '听每个选项放进句子后的读法，让耳朵帮你选。',
        transferableHabit: 'On a paper test, read the whole sentence aloud in your head with each option and listen for which one sounds right.',
        transferableHabitZh: '纸笔考试时，在心里把每个选项放进整句读一读，听听哪一个读起来最顺。',
        countsAsHint: true,
        maxEvidenceStrength: 'supported',
        damageMultiplier: 1,
        xpMultiplier: 1
    }
];

const TIME_LENS_OBJECTIVES: ReadonlySet<string> = new Set<LearningObjectiveId>(['past_tense_basic', 'present_simple', 'preposition_place_time']);
const SUBJECT_LINK_OBJECTIVES: ReadonlySet<string> = new Set<LearningObjectiveId>(['present_simple', 'pronoun_reference']);

export function isLinguisticStrategyId(value: unknown): value is LinguisticStrategyId {
    return typeof value === 'string' && (LINGUISTIC_STRATEGY_IDS as readonly string[]).includes(value);
}

export function getLinguisticStrategy(id?: string | null): LinguisticStrategyDefinition | undefined {
    return LINGUISTIC_STRATEGIES.find((definition) => definition.id === id);
}

export function strategyName(definition: LinguisticStrategyDefinition, language: StrategyLanguage): string {
    return language === 'zh' ? definition.nameZh : definition.name;
}

export function strategyShortDesc(definition: LinguisticStrategyDefinition, language: StrategyLanguage): string {
    return language === 'zh' ? definition.shortDescZh : definition.shortDesc;
}

export function strategyHabit(definition: LinguisticStrategyDefinition, language: StrategyLanguage): string {
    return language === 'zh' ? definition.transferableHabitZh : definition.transferableHabit;
}

// --- Result types -------------------------------------------------------------

export interface SubjectOrPronounClue {
    /** The subject phrase or pronoun exactly as it appears in the stem. */
    text: string;
    kind: 'subject' | 'pronoun';
    /** Subjects only: grammatical number inferred from the phrase. */
    number?: SubjectNumber;
}

export interface EchoReadCandidate {
    option: string;
    spokenSentence: string;
}

export interface TimeLensResult {
    strategyId: 'time-lens';
    countsAsHint: true;
    clues: string[];
    message: string;
    habit: string;
}

export interface SubjectLinkResult {
    strategyId: 'subject-link';
    countsAsHint: true;
    clues: string[];
    message: string;
    habit: string;
}

export interface EliminateTrapResult {
    strategyId: 'eliminate-trap';
    countsAsHint: true;
    eliminatedOption: string;
    /** Index inside `interactionPayload.fixOptions` for spot-fix, inside `options` otherwise (see `strategyOptionPool`). */
    eliminatedIndex: number;
    reason: string;
    habit: string;
}

export interface EchoReadResult {
    strategyId: 'echo-read';
    countsAsHint: true;
    candidates: EchoReadCandidate[];
    message: string;
    habit: string;
}

export type LinguisticStrategyResult = TimeLensResult | SubjectLinkResult | EliminateTrapResult | EchoReadResult;

// --- Answer-leak guard --------------------------------------------------------

/** Case-insensitive whole-word (Roman-letter) match of `target` inside `text`. */
function matchesWholeWord(text: string, target: string): boolean {
    const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^A-Za-z])${escaped}(?![A-Za-z])`, 'i').test(text);
}

/**
 * Does `text` print `answer`? One- and zero-character answers (e.g. `a`) are
 * not checked: they cannot be meaningfully "leaked" as a word and would flag
 * ordinary copy.
 */
export function textLeaksAnswer(text: string, answer: string | null | undefined): boolean {
    const target = (answer ?? '').trim();
    return target.length >= 2 && matchesWholeWord(text, target);
}

function containsWholeWord(text: string, word: string): boolean {
    const target = (word ?? '').trim();
    return target.length > 0 && matchesWholeWord(text, target);
}

/** Sentence-sized segments with their original trailing whitespace kept, so redaction can re-join cleanly. */
const SENTENCE_SEGMENT_REGEX = /[^.!?。！？]+[.!?。！？]+["”’')\]]*\s*|[^.!?。！？]+["”’')\]]*\s*/g;

function splitSentenceSegments(text: string): string[] {
    return text.match(SENTENCE_SEGMENT_REGEX) ?? [];
}

/**
 * Makes authored distractor coaching safe to show BEFORE an answer exists:
 * returns the tip unchanged when it never prints `answer`; otherwise returns
 * only the sentences that do not print `answer`; `null` when every sentence
 * does and nothing coherent is left to reuse.
 */
export function redactTipForAnswer(tip: string, answer: string | null | undefined): string | null {
    const cleaned = (tip ?? '').trim();
    if (!cleaned) return null;
    if (!textLeaksAnswer(cleaned, answer)) return cleaned;
    const kept = splitSentenceSegments(cleaned).filter((segment) => !textLeaksAnswer(segment, answer));
    const joined = kept.join('').trim();
    return joined || null;
}

// --- Shared text helpers ------------------------------------------------------

/** The blank itself; surrounding whitespace belongs to the sentence and is preserved when an option is slotted in. */
const BLANK_CORE_REGEX = /_{3,}/;
const BLANK_REGEX = /\(?\s*_{3,}\s*\)?/;
const BLANK_GLOBAL_REGEX = /\(?\s*_{3,}\s*\)?/g;
/** A blank plus the base-form parenthetical that may follow it: `___ (visit)`. */
const BLANK_WITH_PARENTHETICAL_REGEX = /\(?\s*_{3,}\s*\)?\s*\([^()]*\)/;
const OPTION_PREFIX_REGEX = /^\s*[(\[]?[A-Da-d][)\].:-]\s*/;
const CONTROL_CHARACTERS_REGEX = /[\u0000-\u001F\u007F]/g;

function normalizeWhitespace(text: string): string {
    return text.replace(CONTROL_CHARACTERS_REGEX, ' ').replace(/\s+/g, ' ').trim();
}

/** Same key as the distractor-feedback map: case-insensitive, whitespace-collapsed, option-letter prefix stripped. */
function normalizeOptionKey(value: string | undefined | null): string {
    if (typeof value !== 'string') return '';
    return value.replace(CONTROL_CHARACTERS_REGEX, ' ').replace(OPTION_PREFIX_REGEX, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function normalizeCueKey(text: string): string {
    return text.toLowerCase().replace(/[^a-z0-9'’]+/g, ' ').trim().replace(/\s+/g, ' ');
}

function stringOptions(values: readonly unknown[]): string[] {
    if (!Array.isArray(values)) return [];
    return values.filter((value): value is string => typeof value === 'string').map((value) => value.trim());
}

function appendUnique(existing: string[], additions: readonly string[], seen: Set<string>): string[] {
    const result = [...existing];
    for (const addition of additions) {
        const key = normalizeCueKey(addition);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        result.push(addition);
    }
    return result;
}

interface SpotFixView {
    tokens: string[];
    bugIndex: number;
    correctFix: string;
    fixOptions: string[];
    clueIndex?: number;
}

/** Reads a spot-fix payload defensively; anything malformed means "no spot-fix". */
function readSpotFix(question: Pick<StrategyQuestion, 'interactionPayload'>): SpotFixView | undefined {
    const payload = question.interactionPayload;
    if (!payload || payload.kind !== 'spot-fix') return undefined;
    // Indices must stay aligned with the payload, so a non-string token or option
    // invalidates the payload instead of being filtered out.
    if (!Array.isArray(payload.tokens) || !payload.tokens.every((token) => typeof token === 'string')) return undefined;
    if (!Array.isArray(payload.fixOptions) || !payload.fixOptions.every((option) => typeof option === 'string')) return undefined;
    const tokens = payload.tokens.map((token) => token.trim());
    const fixOptions = payload.fixOptions.map((option) => option.trim());
    if (tokens.length === 0 || fixOptions.length === 0) return undefined;
    if (typeof payload.correctFix !== 'string' || !Number.isInteger(payload.bugIndex)) return undefined;
    const bugIndex = payload.bugIndex as number;
    if (bugIndex < 0 || bugIndex >= tokens.length) return undefined;
    const clueIndex = Number.isInteger(payload.clueIndex) ? (payload.clueIndex as number) : undefined;
    return {
        tokens,
        bugIndex,
        correctFix: payload.correctFix.trim(),
        fixOptions,
        clueIndex: clueIndex !== undefined && clueIndex >= 0 && clueIndex < tokens.length && clueIndex !== bugIndex ? clueIndex : undefined
    };
}

// --- time-lens: time-cue extraction -------------------------------------------

const NUMBER_WORDS = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve';
const WEEKDAY_STEM = '(?:mon|tues|wednes|thurs|fri|satur|sun)day';
const WEEKDAY_WORDS = 'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday';
/** `May` is both a month and a modal verb, so only the capitalised form counts. */
const MONTH_WORDS = 'January|February|March|April|June|July|August|September|October|November|December';
const SEASON_WORDS = 'spring|summer|autumn|winter';
const PERIOD_WORDS = 'night|morning|afternoon|evening|day|week|weekend|month|year';

interface TimeCuePattern {
    regex: RegExp;
    /** When set, only this capture group is reported as the clue (drops a leading preposition that could itself be the answer). */
    captureGroup?: number;
}

/**
 * Ordered from most to least specific. Later patterns never override a span an
 * earlier pattern already claimed (`Last Sunday` is one clue, not `Last Sunday` + `Sunday`).
 * Prepositions are deliberately excluded from captured clues because they are
 * often the tested answer (`at` / `in` / `on`).
 */
const TIME_CUE_PATTERNS: readonly TimeCuePattern[] = [
    { regex: new RegExp(`\\b(?:yesterday|tomorrow|today)(?:\\s+(?:${PERIOD_WORDS}))?\\b`, 'gi') },
    { regex: new RegExp(`\\b(?:last|next|this)\\s+(?:${PERIOD_WORDS}|${WEEKDAY_STEM})\\b`, 'gi') },
    { regex: new RegExp(`\\b(?:a|an|${NUMBER_WORDS}|\\d+)\\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)\\s+ago\\b`, 'gi') },
    { regex: new RegExp(`\\bevery\\s+(?:${PERIOD_WORDS}|${WEEKDAY_STEM})s?\\b`, 'gi') },
    { regex: /\b(?:tonight|nowadays|these days|usually|always|often|sometimes|seldom|rarely)\b/gi },
    { regex: new RegExp(`\\b(?:${NUMBER_WORDS}|\\d{1,2})?\\s*o['’]clock\\b`, 'gi') },
    { regex: /\b\d{1,2}:\d{2}\b/g },
    { regex: new RegExp(`\\b(?:at|by|before|after|until|from)\\s+(${NUMBER_WORDS}|\\d{1,2})\\b(?!\\s*o['’]clock)`, 'gi'), captureGroup: 1 },
    { regex: /\bMay\b/g },
    { regex: new RegExp(`\\b(?:${MONTH_WORDS})\\b`, 'gi') },
    { regex: new RegExp(`\\b(?:${WEEKDAY_WORDS})\\b`, 'gi') },
    { regex: new RegExp(`\\b(?:${SEASON_WORDS})\\b`, 'gi') },
    { regex: /\b(?:in|on)\s+the\s+(morning|afternoon|evening)\b/gi, captureGroup: 1 }
];

function findTimeCues(text: string): string[] {
    const accepted: Array<{ start: number; end: number; text: string }> = [];
    for (const { regex, captureGroup } of TIME_CUE_PATTERNS) {
        for (const match of text.matchAll(regex)) {
            const whole = match[0];
            const reported = captureGroup ? match[captureGroup] : whole;
            if (!whole || !reported) continue;
            const offset = captureGroup ? whole.indexOf(reported) : 0;
            const start = (match.index ?? 0) + Math.max(0, offset);
            const end = start + reported.length;
            if (accepted.some((other) => start < other.end && end > other.start)) continue;
            accepted.push({ start, end, text: reported });
        }
    }
    accepted.sort((a, b) => a.start - b.start);
    return accepted.map((cue) => cue.text);
}

type TimeClueSource = Pick<StrategyQuestion, 'question' | 'interactionPayload' | 'correctAnswer'>;

/**
 * Time-signal clues from the stem and (for spot-fix) the token sentence, with
 * the authored `clueIndex` token first. Deterministic; never contains the
 * correct answer; at most `MAX_TIME_CLUES`.
 */
export function extractTimeClues(question: TimeClueSource): string[] {
    const stem = typeof question.question === 'string' ? question.question : '';
    const spotFix = readSpotFix(question);
    const seen = new Set<string>();
    let clues: string[] = [];
    for (const text of [stem, spotFix ? spotFix.tokens.join(' ') : '']) {
        if (text) clues = appendUnique(clues, findTimeCues(text), seen);
    }
    if (spotFix?.clueIndex !== undefined) {
        const authored = spotFix.tokens[spotFix.clueIndex];
        if (authored && !clues.some((clue) => containsWholeWord(clue, authored))) clues = [authored, ...clues];
    }
    return clues
        .filter((clue) => normalizeWhitespace(clue).length > 0)
        .filter((clue) => !textLeaksAnswer(clue, question.correctAnswer))
        .slice(0, MAX_TIME_CLUES);
}

// --- subject-link: subject / pronoun clues -------------------------------------

const TIME_WORDS = new Set<string>(
    [
        'yesterday', 'tomorrow', 'today', 'tonight', 'now', 'nowadays', 'last', 'next', 'this', 'every', 'ago',
        'usually', 'always', 'often', 'sometimes', 'seldom', 'rarely', 'time', "o'clock", 'o’clock',
        ...PERIOD_WORDS.split('|'),
        'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
        'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
        'spring', 'summer', 'autumn', 'winter',
        ...NUMBER_WORDS.split('|')
    ].map((word) => word.toLowerCase())
);

/** Words that end a subject noun phrase when walking backwards from the verb slot. */
const SUBJECT_STOP_WORDS = new Set<string>([
    'when', 'because', 'if', 'although', 'though', 'while', 'that', 'who', 'which', 'where', 'what', 'but', 'so',
    'with', 'to', 'for', 'of', 'at', 'in', 'on', 'by', 'from', 'as', 'into', 'onto', 'near', 'beside', 'under', 'over', 'after', 'before',
    'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being', 'has', 'have', 'had', 'do', 'does', 'did',
    'can', 'could', 'will', 'would', 'should', 'may', 'might', 'must', 'there', 'here', 'then'
]);
const MAX_SUBJECT_WORDS = 4;
const SINGULAR_PRONOUNS = new Set(['he', 'she', 'it']);
const PLURAL_PRONOUNS = new Set(['they', 'we']);
const I_YOU_PRONOUNS = new Set(['i', 'you']);
const IRREGULAR_PLURALS = new Set(['children', 'men', 'women', 'people', 'feet', 'teeth', 'mice', 'geese', 'oxen']);
const DETERMINERS = new Set(['the', 'a', 'an', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those', 'some', 'any', 'each', 'every']);
const PRONOUN_REGEX = /\b(?:he|she|it|they|him|her|them|his|hers|its|their)\b/gi;
const WORD_TOKEN_REGEX = /[A-Za-z]+(?:['’-][A-Za-z]+)*|[^\sA-Za-z]/g;

function tokenizeWords(text: string): string[] {
    return text.match(WORD_TOKEN_REGEX) ?? [];
}

function classifySubjectNumber(phrase: readonly string[]): SubjectNumber {
    const lower = phrase.map((word) => word.toLowerCase());
    if (lower.includes('and') || lower.includes('or')) return 'plural';
    const head = lower[lower.length - 1];
    if (SINGULAR_PRONOUNS.has(head)) return 'singular';
    if (PLURAL_PRONOUNS.has(head)) return 'plural';
    if (I_YOU_PRONOUNS.has(head)) return 'i-you';
    if (IRREGULAR_PLURALS.has(head)) return 'plural';
    const headSurface = phrase[phrase.length - 1];
    // A capitalised head that is not a determiner is a proper name (Mia, Leo, James) -> singular.
    if (/^[A-Z]/.test(headSurface) && !DETERMINERS.has(head)) return 'singular';
    if (/(?:[^s]s|ies)$/.test(head) && !/(?:ss|us|is)$/.test(head)) return 'plural';
    return 'singular';
}

/** The noun phrase directly before the verb slot (the blank, or the buggy token in spot-fix). */
function findSubjectBeforeBlank(question: Pick<StrategyQuestion, 'question' | 'interactionPayload'>): SubjectOrPronounClue | undefined {
    const stem = typeof question.question === 'string' ? question.question : '';
    const blank = BLANK_REGEX.exec(stem);
    let words: string[];
    if (blank) {
        words = tokenizeWords(stem.slice(0, blank.index));
    } else {
        const spotFix = readSpotFix(question);
        if (!spotFix) return undefined;
        words = spotFix.tokens.slice(0, spotFix.bugIndex).flatMap(tokenizeWords);
    }
    const phrase: string[] = [];
    for (let index = words.length - 1; index >= 0 && phrase.length < MAX_SUBJECT_WORDS; index -= 1) {
        const token = words[index];
        if (!/^[A-Za-z]/.test(token)) break;
        const lower = token.toLowerCase();
        if (TIME_WORDS.has(lower) || SUBJECT_STOP_WORDS.has(lower)) break;
        phrase.unshift(token);
    }
    if (phrase.length === 0) return undefined;
    return { text: phrase.join(' '), kind: 'subject', number: classifySubjectNumber(phrase) };
}

function uniquePronouns(text: string): string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const match of text.matchAll(PRONOUN_REGEX)) {
        const key = match[0].toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        result.push(match[0]);
    }
    return result;
}

/**
 * Pronouns worth tracing. The actual question sentence (e.g. "Who does She refer
 * to?") names the pronoun the learner must trace, so its pronouns win; otherwise
 * every pronoun in the passage is offered. The referent itself is NEVER named.
 */
function findPronounClues(stem: string): string[] {
    const segments = splitSentenceSegments(stem).map((segment) => segment.trim()).filter(Boolean);
    const question = segments[segments.length - 1];
    const target = question ? uniquePronouns(question) : [];
    return (target.length > 0 ? target : uniquePronouns(stem)).slice(0, MAX_PRONOUN_CLUES);
}

type SubjectClueSource = Pick<StrategyQuestion, 'question' | 'interactionPayload' | 'learningObjectiveId' | 'correctAnswer'>;

/**
 * Objective-specific clues: the routine subject (with its number) for
 * present-simple items, the pronouns to trace for pronoun-reference items.
 * Never prints the correct answer.
 */
export function extractSubjectOrPronounClues(question: SubjectClueSource): SubjectOrPronounClue[] {
    const objective = question.learningObjectiveId;
    if (objective === 'present_simple') {
        const subject = findSubjectBeforeBlank(question);
        return subject && !textLeaksAnswer(subject.text, question.correctAnswer) ? [subject] : [];
    }
    if (objective === 'pronoun_reference') {
        const stem = typeof question.question === 'string' ? question.question : '';
        return findPronounClues(stem)
            .filter((pronoun) => !textLeaksAnswer(pronoun, question.correctAnswer))
            .map((text) => ({ text, kind: 'pronoun' as const }));
    }
    return [];
}

// --- Option pool shared by eliminate-trap and the UI ---------------------------

export interface StrategyOptionPool {
    /** `fixOptions` for spot-fix questions, `options` for everything else. */
    source: 'options' | 'fixOptions';
    options: readonly string[];
    /** Index of the correct option inside `options` when the question declares one (standard options only). */
    correctIndex?: number;
    /** Normalised keys of every spelling of the correct answer the question carries. */
    correctKeys: readonly string[];
}

/**
 * The selectable options a strategy may act on and which array the UI should
 * index into. `undefined` for sentence-build (reading its tiles would leak the
 * target order) and for questions with no options at all.
 */
export function strategyOptionPool(question: StrategyQuestion): StrategyOptionPool | undefined {
    const spotFix = readSpotFix(question);
    if (spotFix) {
        const correctKeys = [spotFix.correctFix, question.correctAnswer].map(normalizeOptionKey).filter(Boolean);
        return { source: 'fixOptions', options: spotFix.fixOptions, correctKeys: Array.from(new Set(correctKeys)) };
    }
    const payload = question.interactionPayload;
    if (payload && payload.kind === 'sentence-build') return undefined;
    const options = stringOptions(question.options);
    if (options.length === 0) return undefined;
    const declared = question.correct_index;
    const correctIndex = Number.isInteger(declared) && (declared as number) >= 0 && (declared as number) < options.length ? (declared as number) : undefined;
    return { source: 'options', options, correctIndex, correctKeys: [normalizeOptionKey(question.correctAnswer)].filter(Boolean) };
}

/** Belt and braces: the declared index OR any spelling of the correct answer counts as correct. */
export function isCorrectOption(pool: StrategyOptionPool, index: number): boolean {
    if (index < 0 || index >= pool.options.length) return false;
    if (pool.source === 'options' && pool.correctIndex === index) return true;
    const key = normalizeOptionKey(pool.options[index]);
    return key !== '' && pool.correctKeys.includes(key);
}

function wrongOptionIndexes(pool: StrategyOptionPool): number[] {
    return pool.options.map((_, index) => index).filter((index) => !isCorrectOption(pool, index));
}

// --- eliminate-trap -----------------------------------------------------------

const GENERIC_ELIMINATION_REASON: Record<StrategyLanguage, (option: string) => string> = {
    en: (option) => `Check the clue words carefully — "${option}" does not match this sentence's clue.`,
    zh: (option) => `再核对一下句子线索，“${option}”和这里的线索对不上。`
};
/** Used only when quoting the option itself would print the answer (e.g. option `walk slowly`, answer `walk`). */
const GENERIC_ELIMINATION_REASON_UNQUOTED: Record<StrategyLanguage, string> = {
    en: 'This option does not match the sentence’s clue. Cross it out and compare the ones that remain.',
    zh: '这个选项和句子线索对不上。先把它划掉，再比较剩下的选项。'
};

export interface EliminateTrapOptions {
    /** Options the learner already crossed out (any casing); they are skipped and counted as gone. */
    alreadyEliminated?: readonly string[];
}

/**
 * Picks exactly one wrong option to cross out. Prefers the first wrong option
 * (display order) whose authored distractor coaching survives the leak guard;
 * otherwise the first wrong option with a generic reason. Returns `null` when
 * crossing one out would leave fewer than two options, because a single
 * remaining option would simply be the answer.
 */
function eliminateOneTrap(
    question: StrategyQuestion,
    language: StrategyLanguage,
    alreadyEliminated: readonly string[] = []
): { option: string; index: number; reason: string } | null {
    const pool = strategyOptionPool(question);
    if (!pool) return null;
    const eliminatedKeys = new Set(alreadyEliminated.map(normalizeOptionKey).filter(Boolean));
    const remaining = pool.options.filter((option) => !eliminatedKeys.has(normalizeOptionKey(option)));
    if (remaining.length < 3) return null;
    const wrong = wrongOptionIndexes(pool).filter((index) => !eliminatedKeys.has(normalizeOptionKey(pool.options[index])));
    if (wrong.length === 0) return null;

    const genericReason = (option: string): string => {
        const quoted = GENERIC_ELIMINATION_REASON[language](option);
        return textLeaksAnswer(quoted, question.correctAnswer) ? GENERIC_ELIMINATION_REASON_UNQUOTED[language] : quoted;
    };

    for (const index of wrong) {
        const option = pool.options[index];
        const coaching = lookupDistractorFeedback(question.distractorFeedback, option, language);
        if (!coaching) continue;
        const safe = redactTipForAnswer(coaching.tip, question.correctAnswer);
        if (safe !== null && !textLeaksAnswer(safe, question.correctAnswer)) return { option, index, reason: safe };
    }
    const first = wrong[0];
    return { option: pool.options[first], index: first, reason: genericReason(pool.options[first]) };
}

// --- echo-read ----------------------------------------------------------------

const NO_SPACE_BEFORE = new Set(['.', ',', '?', '!', ';', ':', ')', ']', '}', '"', '”', '’', "'", '%', '…', '-', '。', '，', '！', '？', '：', '；']);
const NO_SPACE_AFTER = new Set(['(', '[', '{', '“', '‘', "'", '’', '-']);
const LEADING_LABEL_REGEX = /^(?:(?:read|listen|complete|fill in the blank|choose)\b[^:]{0,40}):\s*/i;

/** Joins tokens with single spaces, attaching punctuation to the word before it and openings to the word after. */
function joinTokensCleanly(tokens: readonly string[]): string {
    let result = '';
    for (const raw of tokens) {
        const token = raw.trim();
        if (!token) continue;
        if (result === '') {
            result = token;
            continue;
        }
        const attach = NO_SPACE_BEFORE.has(token[0]) || NO_SPACE_AFTER.has(result[result.length - 1]);
        result = attach ? result + token : `${result} ${token}`;
    }
    return result;
}

/** The single sentence of the stem that holds the blank, as a `___` template. */
function blankSentenceTemplate(stem: string): string | undefined {
    const blanks = stem.match(BLANK_GLOBAL_REGEX) ?? [];
    if (blanks.length !== 1) return undefined;
    const segment = splitSentenceSegments(stem).find((piece) => BLANK_REGEX.test(piece));
    if (!segment) return undefined;
    // Trim before stripping quotes: a sentence segment keeps its trailing whitespace.
    return normalizeWhitespace(segment.replace(LEADING_LABEL_REGEX, ''))
        .replace(/^["“‘']+|["”’']+$/g, '')
        // Normalise to a space-padded core blank so slotting keeps word spacing intact.
        .replace(BLANK_WITH_PARENTHETICAL_REGEX, ' ___ ')
        .replace(/\s+/g, ' ')
        .trim();
}

function slotOption(template: string, option: string): string {
    return template
        .replace(BLANK_CORE_REGEX, option.trim())
        .replace(/\s+([,.;:!?])/g, '$1')
        .replace(/\s{2,}/g, ' ')
        .trim();
}

/** One spoken sentence per option: spot-fix replaces the buggy token, blank stems fill the blank. */
export function buildEchoReadSentence(question: Pick<StrategyQuestion, 'question' | 'interactionPayload'>, option: string): string {
    const spotFix = readSpotFix(question);
    if (spotFix) {
        return joinTokensCleanly(spotFix.tokens.map((token, index) => (index === spotFix.bugIndex ? option : token)));
    }
    const template = blankSentenceTemplate(typeof question.question === 'string' ? question.question : '');
    return template ? slotOption(template, option) : '';
}

/**
 * Every option slotted into the sentence, in display order, with no flag of
 * any kind. Empty for sentence-build and for stems without exactly one blank.
 */
export function buildEchoReadCandidates(question: StrategyQuestion): EchoReadCandidate[] {
    const spotFix = readSpotFix(question);
    if (spotFix) return spotFix.fixOptions.map((option) => ({ option, spokenSentence: buildEchoReadSentence(question, option) }));
    const template = blankSentenceTemplate(typeof question.question === 'string' ? question.question : '');
    if (!template) return [];
    return (strategyOptionPool(question)?.options ?? []).map((option) => ({ option, spokenSentence: slotOption(template, option) }));
}

// --- Availability -------------------------------------------------------------

function canEliminateTrap(question: StrategyQuestion): boolean {
    const pool = strategyOptionPool(question);
    return Boolean(pool && pool.options.length >= 3 && wrongOptionIndexes(pool).length >= 2);
}

/**
 * Deterministic, cognitive-load-bounded list of strategies for one question:
 * objective-specific tools (`time-lens`, `subject-link`) first, then
 * `eliminate-trap`, then `echo-read`; never more than `MAX_STRATEGIES_PER_QUESTION`.
 */
export function availableStrategiesForQuestion(question: StrategyQuestion): LinguisticStrategyDefinition[] {
    const eligible: LinguisticStrategyId[] = [];
    const objective = question.learningObjectiveId;
    if (objective && TIME_LENS_OBJECTIVES.has(objective) && extractTimeClues(question).length > 0) eligible.push('time-lens');
    if (objective && SUBJECT_LINK_OBJECTIVES.has(objective) && extractSubjectOrPronounClues(question).length > 0) eligible.push('subject-link');
    if (canEliminateTrap(question)) eligible.push('eliminate-trap');
    if (buildEchoReadCandidates(question).length >= MIN_ECHO_READ_CANDIDATES) eligible.push('echo-read');
    return eligible
        .slice(0, MAX_STRATEGIES_PER_QUESTION)
        .map((id) => getLinguisticStrategy(id))
        .filter((definition): definition is LinguisticStrategyDefinition => Boolean(definition));
}

// --- Execution ----------------------------------------------------------------

function quoteList(items: readonly string[], language: StrategyLanguage): string {
    return items.map((item) => `“${item}”`).join(language === 'zh' ? '、' : ', ');
}

function timeLensMessage(clues: readonly string[], language: StrategyLanguage): string {
    const quoted = quoteList(clues, language);
    if (language === 'zh') {
        return `时间线索：${quoted}。时间词告诉你动作什么时候发生。先圈出来，再检查动词形式或时间表达是否和它一致。`;
    }
    return `${clues.length > 1 ? 'Time clues' : 'Time clue'}: ${quoted}. Time words tell you when the action happens. Circle them first, then check that the verb form or time expression agrees with them.`;
}

const SUBJECT_NUMBER_LABEL: Record<SubjectNumber, { label: string; labelZh: string; prompt: string; promptZh: string }> = {
    singular: {
        label: 'one person (singular)',
        labelZh: '一个人（单数）',
        prompt: 'and is it one person or more than one?',
        promptZh: '是一个人还是不止一个人？'
    },
    plural: {
        label: 'more than one (plural)',
        labelZh: '不止一个人（复数）',
        prompt: 'and is it one person or more than one?',
        promptZh: '是一个人还是不止一个人？'
    },
    'i-you': {
        label: 'the speaker or the listener (I or you)',
        labelZh: '说话的人或听话的人（I 或 you）',
        prompt: 'and which form goes with I or you?',
        promptZh: '和 I 或 you 搭配的是哪种形式？'
    }
};

function subjectLinkMessage(clues: readonly SubjectOrPronounClue[], language: StrategyLanguage): string {
    const quoted = quoteList(clues.map((clue) => clue.text), language);
    const first = clues[0];
    if (first && first.kind === 'pronoun') {
        return language === 'zh'
            ? `代词线索：${quoted}。代词代替前文出现的人或物。回到代词前面，找找它代替的是谁或什么。`
            : `${clues.length > 1 ? 'Pronoun clues' : 'Pronoun clue'}: ${quoted}. A pronoun stands in for a person or thing named earlier. Look back before the pronoun and find who or what it replaces.`;
    }
    const copy = SUBJECT_NUMBER_LABEL[first?.number ?? 'singular'];
    return language === 'zh'
        ? `主语线索：${quoted}——${copy.labelZh}。把主语和后面的动词连起来：谁做这个动作？${copy.promptZh}`
        : `Subject clue: ${quoted} — ${copy.label}. Link the subject to the verb that follows: who does the action, ${copy.prompt}`;
}

function echoReadMessage(language: StrategyLanguage): string {
    return language === 'zh'
        ? '把每个选项放进句子读一读，听听读起来怎么样。在心里把每个都读一遍——耳朵会听出别扭的那个。'
        : 'Echo each option in the sentence and listen for how it sounds. Read all of them in your head — your ear will notice the odd ones.';
}

/**
 * Runs one strategy against a question and returns its bilingual, leak-free
 * payload, or `null` when the strategy cannot honestly run here (no clues, not
 * enough options, would leave fewer than two options, unknown id). Every result
 * carries `countsAsHint: true`: the caller records `hintUsed` and keeps
 * evidence `supported`.
 */
export function applyLinguisticStrategy(
    strategyId: LinguisticStrategyId,
    question: StrategyQuestion,
    language: StrategyLanguage,
    options: EliminateTrapOptions = {}
): LinguisticStrategyResult | null {
    if (!isLinguisticStrategyId(strategyId)) return null;
    const lang: StrategyLanguage = language === 'zh' ? 'zh' : 'en';
    const definition = getLinguisticStrategy(strategyId);
    if (!definition) return null;
    const habit = strategyHabit(definition, lang);

    switch (strategyId) {
        case 'time-lens': {
            // Same objective gate as availability: a caller cannot run a tool where it is not offered.
            if (!question.learningObjectiveId || !TIME_LENS_OBJECTIVES.has(question.learningObjectiveId)) return null;
            const clues = extractTimeClues(question);
            if (clues.length === 0) return null;
            return { strategyId, countsAsHint: true, clues, message: timeLensMessage(clues, lang), habit };
        }
        case 'subject-link': {
            if (!question.learningObjectiveId || !SUBJECT_LINK_OBJECTIVES.has(question.learningObjectiveId)) return null;
            const clues = extractSubjectOrPronounClues(question);
            if (clues.length === 0) return null;
            return { strategyId, countsAsHint: true, clues: clues.map((clue) => clue.text), message: subjectLinkMessage(clues, lang), habit };
        }
        case 'eliminate-trap': {
            const elimination = eliminateOneTrap(question, lang, options.alreadyEliminated ?? []);
            if (!elimination) return null;
            return { strategyId, countsAsHint: true, eliminatedOption: elimination.option, eliminatedIndex: elimination.index, reason: elimination.reason, habit };
        }
        case 'echo-read': {
            const candidates = buildEchoReadCandidates(question);
            if (candidates.length < MIN_ECHO_READ_CANDIDATES) return null;
            return { strategyId, countsAsHint: true, candidates, message: echoReadMessage(lang), habit };
        }
        default:
            return null;
    }
}
