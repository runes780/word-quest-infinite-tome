'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import { Volume2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buildHighlightPattern } from '@/lib/data/storyReadAlong';
import { lookupStoryWordNote, normalizeStoryWordKey, storyWordPartOfSpeechZh, type StoryWordNote } from '@/lib/data/storyWordGlossary';
import { speakText } from '@/lib/tts';

const PRACTISED_WORD = 'rounded-xs bg-amber-500/25 text-inherit underline decoration-amber-600/80 decoration-2 underline-offset-4 dark:decoration-amber-300/80';
/**
 * The sentence being read: a warm amber wash plus an inset ring, cloned onto every line fragment so a
 * sentence that wraps stays framed. The text colour is the paragraph's own, so its AA contrast holds in
 * both themes, and the `inset-ring` (a box-shadow) never shifts the text when the highlight appears.
 */
const ACTIVE_SENTENCE = 'rounded-xs bg-amber-500/25 box-decoration-clone inset-ring-2 inset-ring-amber-600/70 transition-colors motion-reduce:transition-none dark:bg-amber-400/20 dark:inset-ring-amber-300/70';

/**
 * The inline trigger around a word that has a note. A real `<button>` reset to plain inline text, so the
 * reading flow, the line height and the sentence highlight are untouched and the `<mark>` inside keeps its
 * familiar amber underline; a faint dotted line beneath it is the only "tap me" hint. The text colour is
 * still the paragraph's own (AA in both themes), the padding widens the tap target without moving the
 * baseline, and `box-decoration-clone` keeps a phrase that wraps framed on every line.
 */
const WORD_TRIGGER = 'inline box-decoration-clone cursor-pointer rounded-xs bg-transparent py-1 text-inherit underline decoration-1 decoration-dotted decoration-amber-600/40 underline-offset-[7px] transition-colors hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none dark:decoration-amber-300/40';

const NOTE_ACTION = 'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';
const HEAR_BUTTON = cn(NOTE_ACTION, 'border-primary/35 bg-primary/10 text-primary hover:bg-primary/15');
const PEEK_BUTTON = cn(NOTE_ACTION, 'border-amber-600/40 bg-amber-500/15 text-foreground hover:bg-amber-500/25');
/**
 * Secondary copy. `--muted-foreground` resolves below AA for body text on the light card, so the note uses
 * the secondary-foreground token instead: dark slate in light mode, near-white in dark mode, both AA.
 */
const SECONDARY_TEXT = 'text-secondary-foreground';

/** Chrome copy of the word note. The story text itself is always English; only the chrome is bilingual. */
const WORD_NOTE_COPY = {
    en: {
        hint: 'Tap to see the word note',
        close: 'Close the word note',
        hear: 'Hear word',
        showChinese: 'Peek at the Chinese',
        hideChinese: 'Hide the Chinese'
    },
    zh: {
        hint: '点一下查看单词讲解',
        close: '关闭单词讲解',
        hear: '听发音',
        showChinese: '看一眼中文',
        hideChinese: '收起中文',
        meaningLabel: '意思是',
        tipLabel: '小贴士'
    }
} as const;

/** What the inline triggers need to know while a sentence is rendered. */
interface WordTriggerContext {
    /** The glossary key whose note is open, or `null`. */
    openKey: string | null;
    /** The `id` of the note, referenced by `aria-controls` only while it is mounted (an idref must resolve). */
    noteId: string;
    /** Hover / long-press hint. */
    title: string;
    onToggle: (key: string) => void;
}

/** Wraps every practised word or phrase in the gentle underline; a word with a note becomes a tappable trigger. */
function renderHighlighted(text: string, pattern: RegExp | null, trigger: WordTriggerContext): ReactNode {
    if (!pattern) return text;
    const parts = text.split(pattern);
    return parts.map((part, index) => {
        if (index % 2 === 0) return part;
        const note = lookupStoryWordNote(part);
        // No note (a custom highlight word): the plain, non-interactive underline exactly as before.
        if (!note) {
            return (
                <mark key={`${part}-${index}`} className={PRACTISED_WORD}>
                    {part}
                </mark>
            );
        }
        const key = normalizeStoryWordKey(part);
        const isOpen = trigger.openKey === key;
        return (
            <button
                key={`${part}-${index}`}
                type="button"
                data-testid="story-word-trigger"
                data-word={key}
                aria-expanded={isOpen}
                aria-controls={isOpen ? trigger.noteId : undefined}
                title={trigger.title}
                onClick={() => trigger.onToggle(key)}
                className={WORD_TRIGGER}
            >
                <mark className={PRACTISED_WORD}>{part}</mark>
            </button>
        );
    });
}

/** Clean prose: one inline span per sentence, the one being read carrying the highlight, single spaces between. */
function renderStoryParagraph(sentences: readonly string[], pattern: RegExp | null, activeSentenceIndex: number | null, trigger: WordTriggerContext): ReactNode {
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
                    {renderHighlighted(sentence, pattern, trigger)}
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
    /** UI language of the word note chrome. `zh` shows a bilingual note; `en` (default) is English-first with a Chinese peek. */
    language?: 'en' | 'zh';
    /** Honours the Narration (TTS) setting: adds a "Hear word" button to the note. Defaults to `false`. */
    ttsEnabled?: boolean;
    /**
     * Called just before a word is spoken, so a host that is narrating can yield the single speech engine
     * (and reset its own buttons). `speakText` supersedes whatever was playing either way.
     */
    onHearWord?: () => void;
}

/**
 * The restored English page of a story chapter, as prose. Each sentence is a plain inline span (no
 * chrome, so reading flow is untouched) that lights up while Read-Along reads it; the practised-word
 * underlines sit inside the sentence spans, so they survive the highlight.
 *
 * Living Tome V6 word notes (LingQ-style, 100% offline): a highlighted word that has a glossary note is a
 * real inline `<button>` around its unchanged `<mark>`. Tapping it opens one calm Story Word Note right
 * below the paragraph: the term, its tag, a warm English meaning with a reusable grammar hook, and the
 * Chinese meaning on demand (shown at once under a Chinese UI), plus an optional "Hear word" that
 * respects the Narration setting. The note is a reading aid: nothing is scored, stored, or sent anywhere,
 * it is marked `data-export-private`, and it closes by itself when the page's text changes.
 *
 * Accessibility: the triggers are keyboard-operable `<button type="button">` elements with `aria-expanded`
 * (and an `aria-controls` that only exists while the note is mounted), a `focus-visible` ring, and the
 * paragraph's own AA text colour in both themes; the note's close, Hear word and peek controls are ≥ 44px.
 * The trigger keeps focus when the note opens, and its `aria-expanded` tells assistive technology the
 * outcome, so the note itself is not a live region (the summary page keeps exactly one polite region).
 */
export function StoryParagraph({
    sentences,
    highlightWords,
    activeSentenceIndex,
    language = 'en',
    ttsEnabled = false,
    onHearWord
}: StoryParagraphProps) {
    const isZh = language === 'zh';
    const copy = WORD_NOTE_COPY[language];
    const baseId = useId();
    const noteId = `${baseId}-story-word-note`;
    const titleId = `${noteId}-title`;
    const chineseId = `${noteId}-zh`;
    const pattern = useMemo(() => buildHighlightPattern(highlightWords), [highlightWords]);

    // A word note belongs to the page it was opened on. The paragraph's text is that page's identity
    // (compared as text, so a host that builds a fresh array each render is not mistaken for a new page):
    // when it changes, the note closes (previous-value pattern, no effect, no state set in an effect).
    const sentencesKey = sentences.join(' ');
    const [seenSentencesKey, setSeenSentencesKey] = useState(sentencesKey);
    const [openKey, setOpenKey] = useState<string | null>(null);
    const [showChinese, setShowChinese] = useState(isZh);
    if (seenSentencesKey !== sentencesKey) {
        setSeenSentencesKey(sentencesKey);
        setOpenKey(null);
        setShowChinese(isZh);
    }
    // The UI language sets the default of the Chinese peek: bilingual under a Chinese chrome, English-first otherwise.
    const [seenLanguage, setSeenLanguage] = useState(language);
    if (seenLanguage !== language) {
        setSeenLanguage(language);
        setShowChinese(isZh);
    }

    const openNote: StoryWordNote | null = openKey === null ? null : lookupStoryWordNote(openKey) ?? null;

    const toggleNote = (key: string) => {
        setOpenKey((current) => (current === key ? null : key));
        // Every freshly opened note starts the same way: English-first, or bilingual under a Chinese UI.
        setShowChinese(isZh);
    };

    const handleHear = () => {
        if (!openNote) return;
        // One speech engine: a narrating host yields first and resets its own buttons, then the word speaks.
        onHearWord?.();
        speakText(openNote.term, 'en-US');
    };

    return (
        <>
            <p
                data-testid="story-paragraph-en"
                lang="en"
                className="mt-2 text-[17px] leading-7 text-foreground [overflow-wrap:anywhere]"
            >
                {renderStoryParagraph(sentences, pattern, activeSentenceIndex, { openKey, noteId, title: copy.hint, onToggle: toggleNote })}
            </p>
            {openNote && (
                <section
                    id={noteId}
                    data-testid="story-word-note"
                    data-export-private="true"
                    data-word={normalizeStoryWordKey(openNote.term)}
                    data-language={language}
                    aria-labelledby={titleId}
                    className="mt-3 rounded-2xl border border-amber-500/35 bg-background/85 p-3.5 shadow-card"
                >
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <p
                                id={titleId}
                                lang="en"
                                data-testid="story-word-note-term"
                                className="font-display text-lg font-black leading-tight text-foreground [overflow-wrap:anywhere]"
                            >
                                {openNote.term}
                            </p>
                            <p className={cn('mt-0.5 text-xs font-bold uppercase tracking-wide', SECONDARY_TEXT)}>
                                {isZh ? storyWordPartOfSpeechZh(openNote.partOfSpeech) : openNote.partOfSpeech}
                            </p>
                        </div>
                        <button
                            type="button"
                            data-testid="story-word-note-close"
                            aria-label={copy.close}
                            onClick={() => setOpenKey(null)}
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-background/70 text-foreground transition-colors hover:border-primary/40 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
                        >
                            <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                    </div>

                    {/* English first: the meaning, then the reusable pattern or memory hook. */}
                    <div lang="en">
                        <p data-testid="story-word-note-meaning-en" className="mt-2 text-[15px] font-semibold leading-6 text-foreground [overflow-wrap:anywhere]">
                            {openNote.meaningEn}
                        </p>
                        <p data-testid="story-word-note-tip-en" className={cn('mt-1 text-sm leading-6 [overflow-wrap:anywhere]', SECONDARY_TEXT)}>
                            {openNote.grammarTipEn}
                        </p>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {ttsEnabled && (
                            <button type="button" data-testid="story-word-note-hear" onClick={handleHear} className={HEAR_BUTTON}>
                                <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span lang={language}>{copy.hear}</span>
                            </button>
                        )}
                        {!isZh && (
                            <button
                                type="button"
                                data-testid="story-word-note-toggle-zh"
                                aria-expanded={showChinese}
                                // Only reference the translation once it is mounted; an aria-controls idref must resolve.
                                aria-controls={showChinese ? chineseId : undefined}
                                onClick={() => setShowChinese((visible) => !visible)}
                                className={PEEK_BUTTON}
                            >
                                <span>{showChinese ? copy.hideChinese : copy.showChinese}</span>
                            </button>
                        )}
                    </div>

                    {showChinese && (
                        <div id={chineseId} lang="zh-CN" data-testid="story-word-note-zh" className="mt-2.5 border-t border-border pt-2.5">
                            {isZh && <p className="text-[11px] font-black uppercase tracking-wide text-primary">{WORD_NOTE_COPY.zh.meaningLabel}</p>}
                            <p data-testid="story-word-note-meaning-zh" className={cn('text-[15px] leading-6 text-foreground [overflow-wrap:anywhere]', isZh && 'mt-0.5')}>
                                {openNote.meaningZh}
                            </p>
                            {isZh && <p className="mt-1 text-[11px] font-black uppercase tracking-wide text-primary">{WORD_NOTE_COPY.zh.tipLabel}</p>}
                            <p data-testid="story-word-note-tip-zh" className={cn('text-sm leading-6 [overflow-wrap:anywhere]', SECONDARY_TEXT, isZh && 'mt-0.5')}>
                                {openNote.grammarTipZh}
                            </p>
                        </div>
                    )}
                </section>
            )}
        </>
    );
}
