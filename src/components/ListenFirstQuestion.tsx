'use client';

import { useId, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Ear, Eye, Snail } from 'lucide-react';
import type { translations } from '@/lib/translations';
import { speakText } from '@/lib/tts';
import type { ListenFirstPayload } from '@/lib/data/questionInteractions';

interface ListenFirstQuestionProps {
    payload: ListenFirstPayload;
    t: (typeof translations)['en'];
    /** `'en' | 'zh'` UI language, mapped to a TTS locale. */
    language: string;
    /** Parent hint visibility; the text-clue request is only forwarded when the hint is not already shown. */
    showHint: boolean;
    showResult: boolean;
    /** Ask the parent to mark this attempt as supported (hint used). */
    onRequestTextClue: () => void;
    /** The standard answer input (choices, typing, or fill-blank) rendered underneath. */
    children: ReactNode;
}

const SLOW_RATE = 0.65;

function ttsLocale(language: string): string {
    return language === 'zh' ? 'zh-CN' : 'en-US';
}

function speechSynthesisAvailable(): boolean {
    if (typeof window === 'undefined') return false;
    return typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined';
}

/** Mirrors `speakText` from `@/lib/tts` at a slower rate; silent when speech synthesis is unavailable. */
function speakSlowly(text: string, lang: string): boolean {
    if (!speechSynthesisAvailable() || !text) return false;
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = SLOW_RATE;
    utterance.pitch = 1;
    synth.speak(utterance);
    return true;
}

/**
 * Listen-First Retrieval: the learner hears the target before seeing it.
 * The transcript is withheld when `hideTextByDefault` is true; asking for the
 * "Text Clue" reveals it AND is reported as a hint so the evidence engine
 * honestly classifies the attempt as supported. Answering happens through the
 * standard input passed as `children`.
 */
export function ListenFirstQuestion({
    payload,
    t,
    language,
    showHint,
    showResult,
    onRequestTextClue,
    children
}: ListenFirstQuestionProps) {
    const copy = t.battle.interactions.listenFirst;
    const reduceMotion = useReducedMotion();
    const clueId = useId();
    const payloadKey = `${payload.spokenText}\u0001${payload.transcriptHint}`;
    const locale = ttsLocale(language);

    const [revealed, setRevealed] = useState(false);

    // Reset when the host reuses this instance for another item (previous-props pattern, no effect).
    const [seenPayloadKey, setSeenPayloadKey] = useState(payloadKey);
    if (seenPayloadKey !== payloadKey) {
        setSeenPayloadKey(payloadKey);
        setRevealed(false);
    }

    const audioAvailable = speechSynthesisAvailable();
    const showText = revealed || !payload.hideTextByDefault || showResult;

    const handleListen = () => {
        speakText(payload.spokenText, locale);
    };

    const handlePlaySlower = () => {
        if (!speakSlowly(payload.spokenText, locale)) speakText(payload.spokenText, locale);
    };

    const handleShowText = () => {
        if (revealed) return;
        setRevealed(true);
        if (!showHint) onRequestTextClue();
    };

    return (
        <div className="space-y-4" data-testid="listen-first" data-reduced-motion={reduceMotion ? 'true' : 'false'} data-audio-available={audioAvailable ? 'true' : 'false'}>
            <div className="rounded-2xl border-2 border-violet-500/20 bg-violet-500/5 p-4">
                <p className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-violet-700 dark:text-violet-300">
                    <Ear className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {copy.title}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{copy.instruction}</p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        data-testid="listen-play"
                        onClick={handleListen}
                        disabled={showResult}
                        className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-violet-600 px-6 py-2 text-base font-black uppercase tracking-wide text-white shadow transition-colors hover:bg-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-60 dark:bg-violet-500 dark:hover:bg-violet-400"
                    >
                        <Ear className="h-5 w-5" aria-hidden="true" />
                        {copy.listen}
                    </button>
                    <button
                        type="button"
                        data-testid="listen-play-slower"
                        onClick={handlePlaySlower}
                        disabled={showResult}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-violet-500/50 bg-background/60 px-4 py-2 text-sm font-bold text-violet-700 transition-colors hover:bg-violet-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-60 dark:text-violet-300"
                    >
                        <Snail className="h-4 w-4" aria-hidden="true" />
                        {copy.playSlower}
                    </button>
                    {!showText && (
                        <button
                            type="button"
                            data-testid="listen-show-text"
                            onClick={handleShowText}
                            // Only reference the transcript once it is mounted: an aria-controls idref must
                            // resolve (WCAG 4.1.2). The transcript appears after this tap, so the button
                            // never carries a dangling reference (Pedagogy V2 / P09 full-page axe gate).
                            aria-controls={showText ? clueId : undefined}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-amber-500/60 bg-amber-500/10 px-4 py-2 text-sm font-black text-amber-700 transition-colors hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 dark:text-amber-300"
                        >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                            {copy.showText}
                        </button>
                    )}
                </div>

                {!audioAvailable && !showResult && (
                    <p role="status" data-testid="listen-audio-unavailable" className="mt-3 text-sm font-medium leading-relaxed text-amber-700 dark:text-amber-300">
                        {copy.audioUnavailable}
                    </p>
                )}

                {showText && (
                    <motion.div
                        id={clueId}
                        initial={reduceMotion ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="mt-3 rounded-xl border border-violet-500/30 bg-background/70 px-4 py-3"
                        data-testid="listen-transcript"
                    >
                        <p className="text-xs font-black uppercase tracking-wide text-muted-foreground">{copy.textClueLabel}</p>
                        <p className="mt-1 text-lg font-semibold leading-relaxed text-foreground">{payload.transcriptHint}</p>
                    </motion.div>
                )}
            </div>

            <div data-testid="listen-answer-input" className="space-y-3">
                {children}
            </div>
        </div>
    );
}
