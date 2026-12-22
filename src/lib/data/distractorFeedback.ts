/**
 * Diagnostic distractor feedback (Pedagogy V2 / P03): ITS-style coaching keyed by
 * the exact wrong option a learner chose.
 *
 * Generic feedback ("Yesterday signals the past") explains the answer; diagnostic
 * feedback explains why *the chosen distractor* was tempting (`goed` = slapping -ed
 * on a shape-shifting irregular verb, `in` vs `at` before a clock time). The map is
 * authored beside the question, keyed by option text, and surfaced in the repair
 * drawer only when the learner actually picked that option.
 *
 * Design rules (mirrors questionInteractions.ts):
 *  - Pure, dependency-free data layer. No Dexie, no store, no React, no network.
 *  - Rebuilt from an explicit allowlist: unknown keys on the map or inside an entry
 *    never ride along on a question.
 *  - Integrity guard: a key that matches the correct answer, or that matches no
 *    wrong option at all, is dropped with a warning. Wrong-answer coaching can never
 *    be attached to the right answer or to an option the learner cannot choose.
 *  - Text is single-line, control-character free, and bounded; `tipZh` may carry
 *    Chinese, so unlike the mechanic payloads no script restriction applies.
 *  - Nothing here is persisted or exported: the map lives on the in-memory Monster
 *    only (see docs/PRIVACY_AND_AI_SAFETY.md).
 */

export interface DistractorFeedbackEntry {
    /** Optional diagnostic tag (e.g. `tense_confusion`, `preposition`); normalised and bounded. */
    causeTag?: string;
    /** English coaching for this distractor. */
    tip: string;
    /** Optional Simplified Chinese coaching; the UI falls back to `tip` when absent. */
    tipZh?: string;
}

/** Keyed by the canonical (exact) text of a *wrong* option. */
export type DistractorFeedbackMap = Record<string, DistractorFeedbackEntry>;

export interface SanitizedDistractorFeedback {
    /** Absent when nothing usable remains. */
    value?: DistractorFeedbackMap;
    warnings: string[];
}

export interface DistractorCoaching {
    tip: string;
    causeTag?: string;
}

export interface BilingualDistractorCoaching {
    tip: string;
    tipZh?: string;
    causeTag?: string;
}

export const MAX_DISTRACTOR_TIP_CHARS = 240;
export const MAX_DISTRACTOR_CAUSE_TAG_CHARS = 64;

const CONTROL_CHARACTERS_REGEX = /[\u0000-\u001F\u007F]/g;
const WHITESPACE_REGEX = /\s+/g;
/** Option-letter prefix an author or generated mission may leave on a key: `B.`, `(c)`, `[D]:`. */
const OPTION_PREFIX_REGEX = /^\s*[(\[]?[A-Da-d][)\].:-]\s*/;
const MAX_WARNING_LABEL_CHARS = 60;

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Case-insensitive, whitespace-collapsed, prefix-stripped comparison key for option text. */
function normalizeAnswerKey(value: string): string {
    return value
        .replace(CONTROL_CHARACTERS_REGEX, ' ')
        .replace(OPTION_PREFIX_REGEX, '')
        .replace(WHITESPACE_REGEX, ' ')
        .trim()
        .toLowerCase();
}

function cleanSingleLineText(value: string): string {
    return value.replace(CONTROL_CHARACTERS_REGEX, ' ').replace(WHITESPACE_REGEX, ' ').trim();
}

function truncate(text: string, maxChars: number): string {
    return text.length > maxChars ? text.slice(0, maxChars).trimEnd() : text;
}

/** Lowercases, strips control characters, turns spaces into underscores, and bounds the tag. */
function normalizeCauseTag(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    const normalized = cleanSingleLineText(value)
        .toLowerCase()
        .replace(WHITESPACE_REGEX, '_')
        .slice(0, MAX_DISTRACTOR_CAUSE_TAG_CHARS);
    return normalized || undefined;
}

function warningLabel(rawKey: string): string {
    return cleanSingleLineText(rawKey).slice(0, MAX_WARNING_LABEL_CHARS) || '(empty)';
}

/**
 * Rebuilds a clean map keyed by the canonical text of each wrong option.
 *
 * Dropped with a warning (never thrown): keys matching `correctAnswer`, keys that match
 * no option, duplicate keys for one option, entries without a usable `tip`, and
 * anything that is not a plain object. Unknown entry fields (e.g. injected PII) are
 * stripped. When no entry survives, `value` is `undefined`.
 */
export function sanitizeDistractorFeedback(
    raw: unknown,
    options: readonly string[],
    correctAnswer: string
): SanitizedDistractorFeedback {
    const warnings: string[] = [];
    if (raw === undefined || raw === null) return { value: undefined, warnings };
    if (!isPlainObject(raw)) {
        warnings.push('distractorFeedback: not an object; ignored');
        return { value: undefined, warnings };
    }

    const correctKey = normalizeAnswerKey(correctAnswer ?? '');
    const wrongOptionByKey = new Map<string, string>();
    options.forEach((option) => {
        const key = normalizeAnswerKey(option ?? '');
        if (!key || key === correctKey || wrongOptionByKey.has(key)) return;
        wrongOptionByKey.set(key, option);
    });

    // Built from entries so an option text such as `__proto__` becomes an own property
    // instead of touching the prototype chain.
    const entries: Array<[string, DistractorFeedbackEntry]> = [];
    const seenOptions = new Set<string>();

    Object.entries(raw).forEach(([rawKey, rawEntry]) => {
        const label = warningLabel(rawKey);
        const key = normalizeAnswerKey(rawKey);
        if (key && key === correctKey) {
            warnings.push(`distractorFeedback["${label}"]: matches the correct answer; dropped`);
            return;
        }
        const canonicalOption = key ? wrongOptionByKey.get(key) : undefined;
        if (!canonicalOption) {
            warnings.push(`distractorFeedback["${label}"]: not a wrong option; dropped`);
            return;
        }
        if (seenOptions.has(canonicalOption)) {
            warnings.push(`distractorFeedback["${label}"]: duplicates feedback for "${canonicalOption}"; dropped`);
            return;
        }
        if (!isPlainObject(rawEntry)) {
            warnings.push(`distractorFeedback["${label}"]: entry is not an object; dropped`);
            return;
        }

        const cleanedTip = typeof rawEntry.tip === 'string' ? cleanSingleLineText(rawEntry.tip) : '';
        if (!cleanedTip) {
            warnings.push(`distractorFeedback["${label}"]: missing tip; dropped`);
            return;
        }
        const tip = truncate(cleanedTip, MAX_DISTRACTOR_TIP_CHARS);
        if (tip !== cleanedTip) warnings.push(`distractorFeedback["${label}"]: tip truncated to ${MAX_DISTRACTOR_TIP_CHARS} chars`);

        const entry: DistractorFeedbackEntry = { tip };

        if (rawEntry.causeTag !== undefined) {
            const causeTag = normalizeCauseTag(rawEntry.causeTag);
            if (causeTag) entry.causeTag = causeTag;
            else warnings.push(`distractorFeedback["${label}"]: causeTag ignored`);
        }

        if (rawEntry.tipZh !== undefined) {
            const cleanedTipZh = typeof rawEntry.tipZh === 'string' ? cleanSingleLineText(rawEntry.tipZh) : '';
            if (cleanedTipZh) {
                const tipZh = truncate(cleanedTipZh, MAX_DISTRACTOR_TIP_CHARS);
                if (tipZh !== cleanedTipZh) warnings.push(`distractorFeedback["${label}"]: tipZh truncated to ${MAX_DISTRACTOR_TIP_CHARS} chars`);
                entry.tipZh = tipZh;
            } else {
                warnings.push(`distractorFeedback["${label}"]: tipZh ignored`);
            }
        }

        entries.push([canonicalOption, entry]);
        seenOptions.add(canonicalOption);
    });

    return entries.length > 0 ? { value: Object.fromEntries(entries) as DistractorFeedbackMap, warnings } : { value: undefined, warnings };
}

/**
 * Case-insensitive, trimmed lookup returning both English and optional Chinese coaching
 * so higher-track Bridge chapters can present English-first feedback with a calm Chinese peek.
 */
export function lookupBilingualDistractorFeedback(
    map: DistractorFeedbackMap | undefined,
    chosenAnswer: string | undefined
): BilingualDistractorCoaching | null {
    if (!map || typeof chosenAnswer !== 'string') return null;
    const key = normalizeAnswerKey(chosenAnswer);
    if (!key) return null;
    const match = Object.entries(map).find(([option]) => normalizeAnswerKey(option) === key);
    if (!match) return null;
    const entry = match[1];
    return {
        tip: entry.tip,
        ...(entry.tipZh ? { tipZh: entry.tipZh } : {}),
        ...(entry.causeTag ? { causeTag: entry.causeTag } : {})
    };
}

/**
 * Case-insensitive, trimmed lookup of the learner's chosen answer in a sanitized map.
 * Returns the localized tip (`tipZh` with fallback to `tip` for Chinese) plus the
 * optional cause tag, or `null` when the map has no coaching for that answer.
 * The map must already be sanitized: a correct answer never has an entry.
 */
export function lookupDistractorFeedback(
    map: DistractorFeedbackMap | undefined,
    chosenAnswer: string | undefined,
    language: 'en' | 'zh'
): DistractorCoaching | null {
    const entry = lookupBilingualDistractorFeedback(map, chosenAnswer);
    if (!entry) return null;
    const tip = language === 'zh' ? (entry.tipZh || entry.tip) : entry.tip;
    return entry.causeTag ? { tip, causeTag: entry.causeTag } : { tip };
}
