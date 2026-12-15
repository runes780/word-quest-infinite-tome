'use client';

import { useMemo, type ReactNode } from 'react';
import { buildHighlightPattern } from '@/lib/data/storyReadAlong';

const PRACTISED_WORD = 'rounded-xs bg-amber-500/25 text-inherit underline decoration-amber-600/80 decoration-2 underline-offset-4 dark:decoration-amber-300/80';
/**
 * The sentence being read: a warm amber wash plus an inset ring, cloned onto every line fragment so a
 * sentence that wraps stays framed. The text colour is the paragraph's own, so its AA contrast holds in
 * both themes, and the `inset-ring` (a box-shadow) never shifts the text when the highlight appears.
 */
const ACTIVE_SENTENCE = 'rounded-xs bg-amber-500/25 box-decoration-clone inset-ring-2 inset-ring-amber-600/70 transition-colors motion-reduce:transition-none dark:bg-amber-400/20 dark:inset-ring-amber-300/70';

/** Wraps every practised word or phrase in the sentence in the gentle underline; plain text when there is none. */
function renderHighlighted(text: string, pattern: RegExp | null): ReactNode {
    if (!pattern) return text;
    const parts = text.split(pattern);
    return parts.map((part, index) => (index % 2 === 1
        ? (
            <mark key={`${part}-${index}`} className={PRACTISED_WORD}>
                {part}
            </mark>
        )
        : part));
}

/** Clean prose: one inline span per sentence, the one being read carrying the highlight, single spaces between. */
function renderStoryParagraph(sentences: readonly string[], pattern: RegExp | null, activeSentenceIndex: number | null): ReactNode {
    return sentences.flatMap((sentence, index) => {
        const isActive = index === activeSentenceIndex;
        return [
            index > 0 ? ' ' : null,
            (
                <span
                    key={index}
                    data-story-sentence={index}
                    data-active-sentence={isActive ? 'true' : undefined}
                    className={isActive ? ACTIVE_SENTENCE : undefined}
                >
                    {renderHighlighted(sentence, pattern)}
                </span>
            )
        ];
    });
}

export interface StoryParagraphProps {
    /** The page's sentences, in reading order. */
    sentences: readonly string[];
    /** Practised words or phrases that occur verbatim and get the gentle underline. */
    highlightWords: readonly string[];
    /** The sentence a Read-Along is reading right now, or `null` when none. */
    activeSentenceIndex: number | null;
}

/**
 * The restored English page of a story chapter, as prose. Each sentence is a plain inline span (no
 * chrome, so reading flow is untouched) that lights up while Read-Along reads it; the practised-word
 * underlines sit inside the sentence spans, so they survive the highlight.
 */
export function StoryParagraph({ sentences, highlightWords, activeSentenceIndex }: StoryParagraphProps) {
    const pattern = useMemo(() => buildHighlightPattern(highlightWords), [highlightWords]);
    return (
        <p
            data-testid="story-paragraph-en"
            lang="en"
            className="mt-2 text-[17px] leading-7 text-foreground [overflow-wrap:anywhere]"
        >
            {renderStoryParagraph(sentences, pattern, activeSentenceIndex)}
        </p>
    );
}
