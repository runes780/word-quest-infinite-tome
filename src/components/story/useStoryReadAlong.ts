'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { speakText, stopSpeech, type TtsPlaybackStatus } from '@/lib/tts';
import { STORY_READ_SPEEDS, type StoryReadSpeed } from '@/lib/data/storyReadAlong';

/** Outcomes that mean the learner could not hear the page through no fault of their own (as in Listen-First). */
export type StoryAudioFallbackReason = Extract<TtsPlaybackStatus, 'unsupported' | 'error' | 'stalled'>;

export function isAudioFallbackReason(status: TtsPlaybackStatus): status is StoryAudioFallbackReason {
    return status === 'unsupported' || status === 'error' || status === 'stalled';
}

export interface StoryReadAlongHandlers {
    /** The sentence about to be spoken; the highlight follows it. */
    onSentence(index: number): void;
    onStatus(status: TtsPlaybackStatus): void;
    /** The engine could not play. The caller shows its calm note and the run ends. */
    onFallback(reason: StoryAudioFallbackReason): void;
    /** The last sentence finished on its own. */
    onFinish(): void;
}

/**
 * Speaks `sentences[index]` and, once the engine reports that utterance has ended, moves on to the next
 * sentence until the page is done. Only one sentence is ever queued, so Stop is instant.
 *
 * `isCurrent` is the cancellation token. Once the caller has stopped or superseded the run, every event the
 * engine still fires for it (a late `idle`, a late `error`) is dropped, so a stale callback can never start
 * the next sentence of a page the learner has already left. A failure status ends the run through
 * `onFallback` instead of leaving the learner in silence with a highlight that never moves.
 */
export function speakStorySentences(
    sentences: readonly string[],
    index: number,
    rate: number,
    isCurrent: () => boolean,
    handlers: StoryReadAlongHandlers
): void {
    if (!isCurrent() || index < 0 || index >= sentences.length) return;
    handlers.onSentence(index);
    // Set once this utterance has ended (finished or failed). A late `onstart` after a stall, or a late
    // `end` after a failure, must not revive it even before the caller has invalidated the run.
    let ended = false;
    speakText(sentences[index], 'en-US', {
        rate,
        onStatusChange: (status) => {
            if (ended || !isCurrent()) return;
            handlers.onStatus(status);
            if (status !== 'idle' && !isAudioFallbackReason(status)) return;
            ended = true;
            if (status === 'idle') {
                if (index + 1 < sentences.length) speakStorySentences(sentences, index + 1, rate, isCurrent, handlers);
                else handlers.onFinish();
                return;
            }
            handlers.onFallback(status);
        }
    });
}

export interface StoryReadAlong {
    /** The sentence being read, or `null` when no read-along is running. */
    activeSentenceIndex: number | null;
    /** The engine's last report for the current sentence (`idle` between sentences). */
    status: TtsPlaybackStatus;
    /** Latched once the engine failed on this page, until the learner moves to another page. */
    fallback: StoryAudioFallbackReason | null;
    speed: StoryReadSpeed;
    /** True while a page is being read sentence by sentence; the button shows Stop. */
    isActive: boolean;
    /** False while narration is off in Settings or the engine failed on this page. */
    canStart: boolean;
    /** Starts reading `sentences` from the first one. A no-op when it cannot start or is already running. */
    start(sentences: readonly string[]): void;
    /** Stops a running read-along. A no-op, with no stray audio cancel, when none is running. */
    stop(): void;
    /** Flips Normal / Slow Story. A running read-along replays the current sentence at the new pace. */
    toggleSpeed(sentences: readonly string[]): void;
}

/**
 * Sentence-by-sentence Read-Along lifecycle for one restored story page (Pedagogy V3 / Q06).
 *
 * Every utterance, stop, and finish bumps one monotonic token, and an engine callback is honoured only
 * while its token is the latest. So a callback that arrives after Stop, a page change, a failure, or a
 * replay at a new speed is ignored instead of advancing. The hook owns only the read-along's audio:
 * effects cancel and stop it (refs and `stopSpeech()` only, never state, which the React compiler lint
 * forbids in an effect), and the state they guard is reset during render with the previous-value
 * pattern. Nothing is scored or stored: a read-along is a reading aid.
 */
export function useStoryReadAlong(pageKey: number | null, ttsEnabled: boolean): StoryReadAlong {
    const [activeSentenceIndex, setActiveSentenceIndex] = useState<number | null>(null);
    const [status, setStatus] = useState<TtsPlaybackStatus>('idle');
    const [fallback, setFallback] = useState<StoryAudioFallbackReason | null>(null);
    const [speed, setSpeed] = useState<StoryReadSpeed>('normal');
    /** The token of the utterance (or stop) that owns engine events right now. */
    const tokenRef = useRef(0);
    const activeRef = useRef(false);

    // Every page starts un-read and gets a fresh chance at audio (previous-value pattern, no effect).
    const [seenPageKey, setSeenPageKey] = useState(pageKey);
    if (seenPageKey !== pageKey) {
        setSeenPageKey(pageKey);
        setActiveSentenceIndex(null);
        setStatus('idle');
        setFallback(null);
    }

    // Narration switched off in Settings: the state must not claim the page is still being read.
    const [seenTtsEnabled, setSeenTtsEnabled] = useState(ttsEnabled);
    if (seenTtsEnabled !== ttsEnabled) {
        setSeenTtsEnabled(ttsEnabled);
        if (!ttsEnabled) {
            setActiveSentenceIndex(null);
            setStatus('idle');
        }
    }

    /** Stops the audio of a running read-along and disowns every pending engine event. Effect-safe: no state. */
    const release = useCallback(() => {
        if (!activeRef.current) return;
        tokenRef.current += 1;
        activeRef.current = false;
        stopSpeech();
    }, []);
    /** Ends a run that finished by itself, so any late engine event for it is ignored. Nothing is left to stop. */
    const finish = useCallback(() => {
        tokenRef.current += 1;
        activeRef.current = false;
    }, []);

    // Unmount (mission reset, leaving the summary), Narration switched off, and a page change the host
    // drove (the tab handlers stop synchronously before the new page renders) all end the read-along.
    useEffect(() => () => release(), [release]);
    useEffect(() => {
        if (!ttsEnabled) release();
    }, [ttsEnabled, release]);
    useEffect(() => {
        release();
    }, [pageKey, release]);

    const speakAt = (token: number, sentences: readonly string[], index: number, rate: number) => {
        speakStorySentences(sentences, index, rate, () => token === tokenRef.current, {
            onSentence: setActiveSentenceIndex,
            onStatus: setStatus,
            onFallback: (reason) => {
                // Zero-penalty: the engine failed, not the learner. The page stays fully readable.
                release();
                setFallback(reason);
                setActiveSentenceIndex(null);
            },
            onFinish: () => {
                finish();
                setActiveSentenceIndex(null);
                setStatus('idle');
            }
        });
    };

    const canStart = ttsEnabled && fallback === null;
    const isActive = activeSentenceIndex !== null;

    return {
        activeSentenceIndex,
        status,
        fallback,
        speed,
        isActive,
        canStart,
        start: (sentences) => {
            if (isActive || !canStart) return;
            tokenRef.current += 1;
            activeRef.current = true;
            speakAt(tokenRef.current, sentences, 0, STORY_READ_SPEEDS[speed]);
        },
        stop: () => {
            release();
            setActiveSentenceIndex(null);
            setStatus('idle');
        },
        toggleSpeed: (sentences) => {
            const next: StoryReadSpeed = speed === 'slow' ? 'normal' : 'slow';
            setSpeed(next);
            if (activeSentenceIndex !== null && activeRef.current) {
                // A fresh token, so the superseded utterance's own late `end` cannot skip a sentence.
                tokenRef.current += 1;
                speakAt(tokenRef.current, sentences, activeSentenceIndex, STORY_READ_SPEEDS[next]);
            }
        }
    };
}
