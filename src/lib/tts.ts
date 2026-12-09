/**
 * Web Speech API helpers shared by the battle narrator, the Story Codex, and Listen-First.
 *
 * iOS Safari / WebKit quirks this module deliberately handles for real classrooms:
 * - `speechSynthesis` can be missing, reset, or appear late, so every call re-reads `window`
 *   (there is no module-level engine cache to go stale).
 * - The engine often ends up `paused` after an interruption and then silently ignores `speak()`;
 *   an explicit `resume()` un-sticks it.
 * - `speak()` can also fail with no event at all (no `onstart`, no `onerror`). A watchdog reports
 *   `stalled` so the UI can fall back instead of leaving the learner in silence.
 * - `cancel()` fires `onerror` with `interrupted` / `canceled` on the superseded utterance. Those
 *   are expected and are never surfaced as failures.
 */

export type TtsPlaybackStatus = 'idle' | 'speaking' | 'unsupported' | 'error' | 'stalled';

export interface SpeakTextOptions {
    /** Speech rate; `1` is normal speed, `0.65` is the Listen-First "Play slower". */
    rate?: number;
    /** Voice pitch; `1` is the engine default. */
    pitch?: number;
    /**
     * How long to wait for the engine to start before reporting `stalled`. Defaults to 2500 ms;
     * `0` or less disables the watchdog. Only active when `onStatusChange` is provided.
     */
    stallTimeoutMs?: number;
    /** Lifecycle notifications. `unsupported` is reported synchronously; everything else is async. */
    onStatusChange?: (status: TtsPlaybackStatus) => void;
}

const DEFAULT_STALL_TIMEOUT_MS = 2500;

/** Error codes the engine reports for an utterance that a newer `speakText()` / `stopSpeech()` superseded. */
const SUPERSEDED_ERROR_CODES: ReadonlySet<string> = new Set(['interrupted', 'canceled']);

let stallWatchdog: ReturnType<typeof setTimeout> | null = null;
/** The utterance that owns lifecycle events right now; events from anything older are ignored. */
let activeUtterance: SpeechSynthesisUtterance | null = null;

function clearStallWatchdog(): void {
    if (stallWatchdog === null) return;
    clearTimeout(stallWatchdog);
    stallWatchdog = null;
}

/** `cancel()` throws on WebKit while the engine is mid-teardown (tab hidden, app switch); nothing to cancel then. */
function cancelSafely(synth: SpeechSynthesis): void {
    try {
        synth.cancel();
    } catch {
        // The queue is already gone; the next speak() starts clean.
    }
}

function getSynth(): SpeechSynthesis | null {
    if (!isSpeechSynthesisSupported()) return null;
    return window.speechSynthesis;
}

/**
 * Picks the TTS locale from the *spoken text*, never from the UI language: an English listening
 * target must be spoken in English even when the chrome around it is Chinese. Only CJK text selects
 * a Chinese voice; empty text falls back to `fallbackLang`.
 */
export function detectSpeechLocale(text: string, fallbackLang = 'en-US'): string {
    if (!text || !text.trim()) return fallbackLang;
    return /[\u3400-\u9FFF]/.test(text) ? 'zh-CN' : 'en-US';
}

/** Live capability check. Deliberately not cached: iOS can expose the engine lazily or reset it. */
export function isSpeechSynthesisSupported(): boolean {
    if (typeof window === 'undefined') return false;
    const synth = window.speechSynthesis;
    return typeof synth !== 'undefined' && synth !== null && typeof window.SpeechSynthesisUtterance !== 'undefined';
}

/**
 * Chooses the best installed voice for a BCP-47 locale: an exact, case-insensitive locale match
 * first (`en-US`), then any voice of the same language (`en-GB`, bare `en`). Local (`localService`)
 * voices win ties because they need no network round-trip, which matters in offline classrooms.
 * Returns `undefined` when nothing matches so the engine can apply its own default.
 */
export function pickVoiceForLocale(
    voices: readonly SpeechSynthesisVoice[] | null | undefined,
    lang: string
): SpeechSynthesisVoice | undefined {
    if (!voices || voices.length === 0 || !lang) return undefined;
    const target = lang.trim().toLowerCase();
    const candidates = voices.filter(
        (voice): voice is SpeechSynthesisVoice => Boolean(voice) && typeof voice.lang === 'string' && voice.lang.trim() !== ''
    );
    if (candidates.length === 0) return undefined;

    const exact = candidates.filter((voice) => voice.lang.trim().toLowerCase() === target);
    const language = target.split('-')[0];
    const sameLanguage =
        exact.length > 0
            ? exact
            : candidates.filter((voice) => {
                  const voiceLang = voice.lang.trim().toLowerCase();
                  return voiceLang === language || voiceLang.startsWith(`${language}-`);
              });
    return sameLanguage.find((voice) => voice.localService) ?? sameLanguage[0];
}

/**
 * Speaks `text` in `lang`. Fully backwards compatible with `speakText(text, lang)` callers: the
 * optional third argument adds rate/pitch control and lifecycle reporting with a stall watchdog.
 * The return value mirrors the status handed to `onStatusChange`.
 */
export function speakText(text: string, lang: string, options?: SpeakTextOptions): TtsPlaybackStatus {
    const notify = options?.onStatusChange;
    const synth = getSynth();
    if (!text || !text.trim() || !synth) {
        notify?.('unsupported');
        return 'unsupported';
    }

    // Whatever was playing is superseded: drop its watchdog, mark it stale (its `interrupted` error
    // is ignored), clear the queue, and un-stick Safari's paused engine.
    clearStallWatchdog();
    activeUtterance = null;
    cancelSafely(synth);
    if (synth.paused && typeof synth.resume === 'function') {
        try {
            synth.resume();
        } catch {
            // WebKit throws when there is nothing to resume; the queue is empty either way.
        }
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = options?.rate ?? 1;
    utterance.pitch = options?.pitch ?? 1;
    if (typeof synth.getVoices === 'function') {
        const voice = pickVoiceForLocale(synth.getVoices(), lang);
        if (voice) utterance.voice = voice;
    }
    activeUtterance = utterance;

    utterance.onstart = () => {
        if (activeUtterance !== utterance) return;
        clearStallWatchdog();
        notify?.('speaking');
    };

    utterance.onend = () => {
        if (activeUtterance !== utterance) return;
        clearStallWatchdog();
        activeUtterance = null;
        notify?.('idle');
    };

    utterance.onerror = (event) => {
        if (activeUtterance !== utterance) return;
        clearStallWatchdog();
        if (SUPERSEDED_ERROR_CODES.has(event?.error)) return;
        notify?.('error');
    };

    // Some engines never raise any event for a queued utterance. If nothing has started and nothing
    // is audibly playing by the deadline, the learner has been left in silence: report `stalled`.
    const stallMs = options?.stallTimeoutMs ?? DEFAULT_STALL_TIMEOUT_MS;
    if (notify && stallMs > 0) {
        stallWatchdog = setTimeout(() => {
            stallWatchdog = null;
            if (activeUtterance !== utterance) return;
            if (synth.speaking) return;
            notify('stalled');
        }, stallMs);
    }

    try {
        synth.speak(utterance);
    } catch {
        clearStallWatchdog();
        activeUtterance = null;
        notify?.('error');
        return 'error';
    }
    return 'speaking';
}

/** Stops any playback and disarms the stall watchdog. Safe to call when the engine is missing. */
export function stopSpeech(): void {
    clearStallWatchdog();
    activeUtterance = null;
    const synth = getSynth();
    if (!synth) return;
    cancelSafely(synth);
}
