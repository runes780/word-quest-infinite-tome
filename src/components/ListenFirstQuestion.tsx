'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Ear, Eye, Snail } from 'lucide-react';
import type { translations } from '@/lib/translations';
import { detectSpeechLocale, isSpeechSynthesisSupported, speakText, stopSpeech, type TtsPlaybackStatus } from '@/lib/tts';
import type { ListenFirstPayload } from '@/lib/data/questionInteractions';
import { digitKeyToIndex } from '@/lib/keyboardShortcuts';
import { useMechanicKeyboardShortcuts } from '@/components/useMechanicKeyboardShortcuts';

interface ListenFirstQuestionProps {
    payload: ListenFirstPayload;
    t: (typeof translations)['en'];
    /**
     * `'en' | 'zh'` UI language. Only used as the locale fallback when the spoken text carries no
     * detectable script: the TTS voice follows the *spoken text*, never the UI chrome, so an English
     * target is always spoken in English for a Chinese-language learner.
     */
    language: string;
    /** Parent hint visibility; the text-clue request is only forwarded when the hint is not already shown. */
    showHint: boolean;
    showResult: boolean;
    /** Ask the parent to mark this attempt as supported (hint used). Never called for a device audio failure. */
    onRequestTextClue: () => void;
    /**
     * Number of answer options when the standard input underneath is a choice grid whose buttons each
     * carry `data-answer-option` and `data-answer-index`. Then `1`..`9` press the matching option (R08).
     * Omit for a typing or fill-blank input, where the learner's keys belong to their answer.
     */
    choiceCount?: number;
    /** The standard answer input (choices, typing, or fill-blank) rendered underneath. */
    children: ReactNode;
}

const SLOW_RATE = 0.65;

/** Playback outcomes that mean the learner could not hear the target through no fault of their own. */
type AudioFallbackReason = Extract<TtsPlaybackStatus, 'unsupported' | 'error' | 'stalled'>;

function isAudioFallbackReason(status: TtsPlaybackStatus): status is AudioFallbackReason {
    return status === 'unsupported' || status === 'error' || status === 'stalled';
}

/**
 * Listen-First Retrieval: the learner hears the target before seeing it.
 * The transcript is withheld when `hideTextByDefault` is true. Asking for the
 * "Text Clue" reveals it AND is reported as a hint so the evidence engine
 * honestly classifies the attempt as supported. Answering happens through the
 * standard input passed as `children`.
 *
 * Zero-penalty fallback: when the device cannot play the sentence at all (no
 * speech engine, an engine error, or an engine that never starts), the transcript
 * is shown automatically and is NEVER reported as a hint. A hardware or browser
 * failure must not downgrade a learner's evidence to `supported`.
 *
 * Keyboard (R08): `R` replays the sentence, `S` plays it slower, and with a choice grid underneath
 * `1`..`9` press the matching answer option. The keys press the real buttons, so a hidden or
 * eliminated option stays unselectable for keyboard learners exactly as it is for a tap.
 */
export function ListenFirstQuestion({
    payload,
    t,
    language,
    showHint,
    showResult,
    onRequestTextClue,
    choiceCount,
    children
}: ListenFirstQuestionProps) {
    const copy = t.battle.interactions.listenFirst;
    const reduceMotion = useReducedMotion();
    const clueId = useId();
    const payloadKey = `${payload.spokenText}\u0001${payload.transcriptHint}`;
    const locale = detectSpeechLocale(payload.spokenText, language === 'zh' ? 'zh-CN' : 'en-US');
    const audioAvailable = isSpeechSynthesisSupported();

    const [revealed, setRevealed] = useState(false);
    const [playbackStatus, setPlaybackStatus] = useState<TtsPlaybackStatus>('idle');
    // First failure for the current item. Latched on purpose: a belated `onstart` must never hide
    // text again or bring back the clue button while the learner is already reading.
    const [fallbackReason, setFallbackReason] = useState<AudioFallbackReason | null>(null);
    // The item this instance last committed with; used to detect a host-driven item change after commit.
    const committedPayloadKey = useRef(payloadKey);
    const answerInputRef = useRef<HTMLDivElement | null>(null);

    // Reset when the host reuses this instance for another item (previous-props pattern, no effect).
    const [seenPayloadKey, setSeenPayloadKey] = useState(payloadKey);
    if (seenPayloadKey !== payloadKey) {
        setSeenPayloadKey(payloadKey);
        setRevealed(false);
        setPlaybackStatus('idle');
        setFallbackReason(null);
    }

    useEffect(() => () => stopSpeech(), []);

    // Audio still playing after an item change belongs to the previous sentence: stop it after commit.
    useEffect(() => {
        if (committedPayloadKey.current === payloadKey) return;
        committedPayloadKey.current = payloadKey;
        stopSpeech();
    }, [payloadKey]);

    // Zero-penalty fallback: `playbackStatus` is a failure (`unsupported` | `error` | `stalled`) the
    // moment it is latched into `fallbackReason`, and it stays one for the rest of this item.
    const audioFailed = !audioAvailable || fallbackReason !== null;
    const fallback: AudioFallbackReason | null = !audioAvailable ? 'unsupported' : fallbackReason;
    const showText = revealed || !payload.hideTextByDefault || showResult || audioFailed;
    const isSpeaking = playbackStatus === 'speaking';

    const handlePlaybackStatusChange = (status: TtsPlaybackStatus) => {
        setPlaybackStatus(status);
        if (isAudioFallbackReason(status)) setFallbackReason(status);
    };

    const handleListen = () => {
        speakText(payload.spokenText, locale, { rate: 1, onStatusChange: handlePlaybackStatusChange });
    };

    const handlePlaySlower = () => {
        speakText(payload.spokenText, locale, { rate: SLOW_RATE, onStatusChange: handlePlaybackStatusChange });
    };

    const handleShowText = () => {
        if (revealed) return;
        setRevealed(true);
        if (!showHint) onRequestTextClue();
    };

    // The keyboard can only reach the first nine options, like the number row itself.
    const keyCount = choiceCount === undefined ? null : Math.min(choiceCount, 9);

    useMechanicKeyboardShortcuts(!showResult, (event) => {
        const key = event.key.toLowerCase();
        if (key === 'r') {
            event.preventDefault();
            handleListen();
            return;
        }
        if (key === 's') {
            event.preventDefault();
            handlePlaySlower();
            return;
        }
        if (keyCount === null) return;
        const optionIndex = digitKeyToIndex(event.key, keyCount, event);
        if (optionIndex === null) return;
        event.preventDefault();
        answerInputRef.current
            ?.querySelector<HTMLButtonElement>(`button[data-answer-option][data-answer-index="${optionIndex}"]`)
            ?.click();
    });

    return (
        <div
            className="space-y-4"
            data-testid="listen-first"
            data-reduced-motion={reduceMotion ? 'true' : 'false'}
            data-audio-available={audioAvailable ? 'true' : 'false'}
            data-playback-status={playbackStatus}
        >
            <div className="rounded-2xl border-2 border-violet-500/20 bg-violet-500/5 p-4">
                <p className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-violet-700 dark:text-violet-300">
                    <Ear className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {copy.title}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{copy.instruction}</p>
                {!showResult && (
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground" data-testid="listen-keyboard-hint">
                        {(keyCount === null ? copy.keyboardAudioHint : copy.keyboardHint).replace('{total}', String(keyCount ?? ''))}
                    </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        data-testid="listen-play"
                        data-playing={isSpeaking ? 'true' : 'false'}
                        onClick={handleListen}
                        disabled={showResult}
                        className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-violet-600 px-6 py-2 text-base font-black uppercase tracking-wide text-white shadow transition-colors hover:bg-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-60 dark:bg-violet-500 dark:hover:bg-violet-400"
                    >
                        <Ear className="h-5 w-5" aria-hidden="true" />
                        {copy.listen}
                        {isSpeaking && (
                            <span
                                data-testid="listen-playing"
                                className="inline-flex items-center gap-1.5 text-xs font-bold normal-case tracking-normal opacity-90"
                            >
                                <span aria-hidden="true" className="flex items-end gap-0.5">
                                    <span className={`h-1.5 w-0.5 rounded-full bg-current${reduceMotion ? '' : ' animate-pulse'}`} />
                                    <span className={`h-2.5 w-0.5 rounded-full bg-current${reduceMotion ? '' : ' animate-pulse [animation-delay:150ms]'}`} />
                                    <span className={`h-1.5 w-0.5 rounded-full bg-current${reduceMotion ? '' : ' animate-pulse [animation-delay:300ms]'}`} />
                                </span>
                                {copy.playing}
                            </span>
                        )}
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

                {audioFailed && !showResult && fallback && (
                    <p
                        role="status"
                        data-testid="listen-audio-unavailable"
                        data-fallback-reason={fallback}
                        className="mt-3 text-sm font-medium leading-relaxed text-amber-700 dark:text-amber-300"
                    >
                        {fallback === 'unsupported' ? copy.audioUnavailable : copy.audioFailed}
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
                        <p className="mt-1 text-lg font-semibold leading-relaxed text-foreground" data-reading-comfort="text">{payload.transcriptHint}</p>
                    </motion.div>
                )}
            </div>

            <div data-testid="listen-answer-input" className="space-y-3" ref={answerInputRef}>
                {children}
            </div>
        </div>
    );
}
