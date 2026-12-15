/**
 * Story Read-Along helpers · Pedagogy V3 / Q06.
 *
 * Pure text helpers behind the Storybook Chapter Reader's fluency practice: splitting a restored
 * page into sentences for the highlighted read-along, the read speeds on offer, and the underline
 * pattern for practised words. Nothing here is React, TTS, Dexie, or network, and nothing feeds
 * mastery, FSRS, rewards, or receipts: a read-along is a reading aid, never an assessment.
 */

/** Narration rates. `normal` is the engine default; `slow` is the calm "Slow Story" pace. */
export const STORY_READ_SPEEDS = { normal: 1, slow: 0.75 } as const;
export type StoryReadSpeed = keyof typeof STORY_READ_SPEEDS;

/**
 * Titles and Latin abbreviations whose period never ends a sentence ("Old Mr. Bo smiled.").
 * Deliberately small: an abbreviation that is missing only risks one over-long highlight, which is
 * the safe direction for a read-along, while a false split cuts a sentence in half.
 */
const ABBREVIATIONS: ReadonlySet<string> = new Set([
    'mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'mt', 'ft', 'capt', 'lt', 'sgt', 'col', 'gen',
    'vs', 'etc', 'e.g', 'i.e', 'a.m', 'p.m', 'approx', 'ave', 'rd', 'blvd', 'inc', 'ltd'
]);

/** A run of terminal punctuation plus any closing quotes or brackets that belong to it (`."`, `?”`, `!”`). */
const SENTENCE_TERMINATOR = /[.!?]+["'”’)\]]*/g;

/**
 * Splits a restored story paragraph into its sentences for sentence-by-sentence read-along.
 *
 * A sentence ends at `.`, `!`, or `?` (including an ellipsis) plus any closing quote or bracket,
 * but only when what follows is the end of the text or whitespace plus a new sentence. So:
 * - a period inside a number (`3.5`) or a word never ends a sentence;
 * - `“Where?” she asked.` stays whole, because the reporting clause continues in lowercase;
 * - `He said "Run!" Then he left.` splits cleanly after the closing quote;
 * - `Old Mr. Bo` and `e.g. the` are never cut at their period.
 *
 * Known, harmless limit: `“Where are you?” Ava asked.` (a quoted question followed by a capitalised
 * name) splits after the quote. For a read-along that only means one shorter highlight.
 *
 * Every returned sentence is trimmed and non-empty, and the sentences, joined with a single space,
 * reproduce the paragraph without dropping a word.
 */
export function splitStorySentences(paragraph: string): string[] {
    const text = paragraph.trim();
    if (!text) return [];

    const sentences: string[] = [];
    let start = 0;
    for (const match of text.matchAll(SENTENCE_TERMINATOR)) {
        const end = (match.index ?? 0) + match[0].length;
        // A period glued to the next character is a decimal point or an abbreviation inside a word.
        if (end < text.length && !/\s/.test(text[end])) continue;
        const wordBefore = text.slice(0, match.index).match(/[\w.]+$/)?.[0].toLowerCase() ?? '';
        if (ABBREVIATIONS.has(wordBefore)) continue;
        // Lowercase text after the punctuation continues the same sentence ("e.g. the", "…?” she asked.").
        const after = text.slice(end).trimStart();
        if (after && /^[a-z]/.test(after)) continue;
        sentences.push(text.slice(start, end).trim());
        start = end;
    }
    const tail = text.slice(start).trim();
    if (tail) sentences.push(tail);
    return sentences;
}

export function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Longest phrases first so "beside the fountain" wins over "the"; word boundaries keep "she" out of
 * "shelves". Returns `null` when there is nothing to underline, so the caller can render plain text.
 */
export function buildHighlightPattern(highlightWords: readonly string[]): RegExp | null {
    const alternatives = [...highlightWords]
        .map((word) => word.trim())
        .filter(Boolean)
        .sort((a, b) => b.length - a.length)
        .map((word) => {
            const escaped = escapeRegExp(word);
            const start = /^[\w]/.test(word) ? '\\b' : '';
            const end = /[\w]$/.test(word) ? '\\b' : '';
            return `${start}${escaped}${end}`;
        });
    if (!alternatives.length) return null;
    return new RegExp(`(${alternatives.join('|')})`, 'gi');
}
