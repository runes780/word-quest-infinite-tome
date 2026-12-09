import {
    detectSpeechLocale,
    isSpeechSynthesisSupported,
    pickVoiceForLocale,
    speakText,
    stopSpeech
} from './tts';

type ErrorHandler = (event: { error: string }) => void;

/** Minimal stand-in for `SpeechSynthesisUtterance`; handlers are invoked by hand like an engine would. */
class FakeUtterance {
    lang = '';
    rate = 1;
    pitch = 1;
    voice: SpeechSynthesisVoice | null = null;
    onstart: (() => void) | null = null;
    onend: (() => void) | null = null;
    onerror: ErrorHandler | null = null;
    constructor(public text: string) {}
}

function makeVoice(name: string, lang: string, localService = false): SpeechSynthesisVoice {
    return { name, lang, localService, default: false, voiceURI: name.toLowerCase() } as SpeechSynthesisVoice;
}

function installSynth(overrides: Partial<Record<string, unknown>> = {}) {
    const synth = {
        speak: jest.fn(),
        cancel: jest.fn(),
        resume: jest.fn(),
        getVoices: jest.fn((): SpeechSynthesisVoice[] => []),
        paused: false,
        speaking: false,
        pending: false,
        ...overrides
    };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance });
    return synth;
}

function uninstallSynth() {
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: undefined });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: undefined });
}

function lastUtterance(synth: ReturnType<typeof installSynth>): FakeUtterance {
    const calls = synth.speak.mock.calls;
    return calls[calls.length - 1][0] as FakeUtterance;
}

describe('detectSpeechLocale', () => {
    test('speaks English listening targets in en-US regardless of surrounding punctuation', () => {
        expect(detectSpeechLocale('The library opens at nine o’clock.')).toBe('en-US');
        expect(detectSpeechLocale('Yesterday, Mia visited the library!')).toBe('en-US');
    });

    test('selects zh-CN only when the spoken text itself contains CJK characters', () => {
        expect(detectSpeechLocale('图书馆九点开门。')).toBe('zh-CN');
        // A single CJK character is enough to choose the Chinese voice, even inside Latin text.
        expect(detectSpeechLocale('Let us go to the 图书馆')).toBe('zh-CN');
    });

    test('falls back to the given locale for empty or whitespace-only text', () => {
        expect(detectSpeechLocale('')).toBe('en-US');
        expect(detectSpeechLocale('   ')).toBe('en-US');
        expect(detectSpeechLocale('', 'zh-CN')).toBe('zh-CN');
    });
});

describe('isSpeechSynthesisSupported', () => {
    afterEach(() => uninstallSynth());

    test('is false without an engine and without the utterance constructor', () => {
        uninstallSynth();
        expect(isSpeechSynthesisSupported()).toBe(false);

        Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak: jest.fn() } });
        expect(isSpeechSynthesisSupported()).toBe(false);

        uninstallSynth();
        Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance });
        expect(isSpeechSynthesisSupported()).toBe(false);
    });

    test('is true only when both the engine and the utterance constructor exist, and is re-read every call', () => {
        installSynth();
        expect(isSpeechSynthesisSupported()).toBe(true);

        // A module-level cache would keep reporting true after the engine disappears (iOS resets it).
        Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: undefined });
        expect(isSpeechSynthesisSupported()).toBe(false);

        Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: null });
        expect(isSpeechSynthesisSupported()).toBe(false);
    });
});

describe('pickVoiceForLocale', () => {
    const remoteUs = makeVoice('Google US English', 'en-US', false);
    const localUs = makeVoice('Microsoft Zira', 'en-us', true);
    const remoteGb = makeVoice('Google UK English Female', 'en-GB', false);
    const localAu = makeVoice('Microsoft Catherine', 'en-AU', true);
    const bareEn = makeVoice('English', 'en', false);
    const french = makeVoice('Google français', 'fr-FR', false);

    test('matches the exact locale case-insensitively and prefers a localService voice when tied', () => {
        expect(pickVoiceForLocale([remoteGb, remoteUs, localUs], 'en-US')).toBe(localUs);
        expect(pickVoiceForLocale([remoteGb, remoteUs], 'en-us')).toBe(remoteUs);
        expect(pickVoiceForLocale([remoteUs, remoteGb], 'EN-gb')).toBe(remoteGb);
    });

    test('falls back to the same language by prefix (en-GB or a bare en) when the locale is absent', () => {
        expect(pickVoiceForLocale([french, remoteGb], 'en-US')).toBe(remoteGb);
        expect(pickVoiceForLocale([french, bareEn], 'en-US')).toBe(bareEn);
        expect(pickVoiceForLocale([remoteGb], 'en')).toBe(remoteGb);
    });

    test('prefers a localService voice among same-language fallbacks', () => {
        expect(pickVoiceForLocale([remoteGb, localAu], 'en-US')).toBe(localAu);
    });

    test('never crosses language boundaries and never matches a bare-language voice by string accident', () => {
        expect(pickVoiceForLocale([french], 'en-US')).toBeUndefined();
        expect(pickVoiceForLocale([makeVoice('Odd', 'enx-US')], 'en-US')).toBeUndefined();
        expect(pickVoiceForLocale([makeVoice('Japanese', 'ja-JP')], 'j')).toBeUndefined();
    });

    test('picks the exact Chinese voice for zh-CN over another Chinese variant', () => {
        const zhTw = makeVoice('Ting-Ting', 'zh-TW', false);
        const zhCn = makeVoice('Meijia', 'zh-CN', false);
        expect(pickVoiceForLocale([remoteUs, zhTw, zhCn], 'zh-CN')).toBe(zhCn);
    });

    test('returns undefined for an empty list, a missing locale, or voices without a usable lang', () => {
        expect(pickVoiceForLocale([], 'en-US')).toBeUndefined();
        expect(pickVoiceForLocale([remoteUs], '')).toBeUndefined();
        expect(pickVoiceForLocale([remoteUs], 'en-US')).toBe(remoteUs);
        expect(pickVoiceForLocale([{ name: 'broken' } as unknown as SpeechSynthesisVoice, makeVoice('NoLang', '  ')], 'en-US')).toBeUndefined();
        expect(pickVoiceForLocale(null, 'en-US')).toBeUndefined();
    });
});

describe('speakText', () => {
    afterEach(() => {
        stopSpeech();
        jest.useRealTimers();
        uninstallSynth();
    });

    test('reports unsupported without touching an engine that is missing, and without speaking empty text', () => {
        uninstallSynth();
        const onStatusChange = jest.fn();
        expect(speakText('Hello', 'en-US', { onStatusChange })).toBe('unsupported');
        expect(onStatusChange).toHaveBeenCalledTimes(1);
        expect(onStatusChange).toHaveBeenCalledWith('unsupported');

        const synth = installSynth();
        expect(speakText('   ', 'en-US', { onStatusChange })).toBe('unsupported');
        expect(synth.speak).not.toHaveBeenCalled();
        expect(speakText('Hello', 'en-US')).toBe('speaking');
    });

    test('happy path: cancels first, dispatches with lang/rate/pitch defaults, and tracks start → end', () => {
        const synth = installSynth();
        const onStatusChange = jest.fn();

        expect(speakText('The library opens at nine o’clock.', 'en-US', { onStatusChange })).toBe('speaking');
        expect(onStatusChange).not.toHaveBeenCalled();

        expect(synth.cancel).toHaveBeenCalledTimes(1);
        expect(synth.speak).toHaveBeenCalledTimes(1);
        const utterance = lastUtterance(synth);
        expect(utterance.text).toBe('The library opens at nine o’clock.');
        expect(utterance.lang).toBe('en-US');
        expect(utterance.rate).toBe(1);
        expect(utterance.pitch).toBe(1);
        expect(utterance.voice).toBeNull();

        utterance.onstart?.();
        expect(onStatusChange).toHaveBeenLastCalledWith('speaking');

        utterance.onend?.();
        expect(onStatusChange).toHaveBeenLastCalledWith('idle');
        expect(onStatusChange).toHaveBeenCalledTimes(2);
    });

    test('forwards a slower rate and a custom pitch to the utterance', () => {
        const synth = installSynth();
        speakText('Hello', 'en-US', { rate: 0.65, pitch: 1.2 });
        const utterance = lastUtterance(synth);
        expect(utterance.rate).toBe(0.65);
        expect(utterance.pitch).toBe(1.2);
    });

    test('assigns the best installed voice for the locale when getVoices is available', () => {
        const localUs = makeVoice('Microsoft Zira', 'en-US', true);
        const remoteGb = makeVoice('Google UK English Female', 'en-GB', false);
        const synth = installSynth({ getVoices: jest.fn(() => [remoteGb, localUs]) });
        speakText('Hello', 'en-US');
        expect(lastUtterance(synth).voice).toBe(localUs);

        // No installed voice for the locale: let the engine apply its own default rather than guessing.
        const none = installSynth({ getVoices: jest.fn(() => [remoteGb]) });
        speakText('你好', 'zh-CN');
        expect(lastUtterance(none).voice).toBeNull();
    });

    test('tolerates an engine whose getVoices is missing (older WebKit exposes it late)', () => {
        const synth = installSynth();
        delete (synth as Partial<typeof synth>).getVoices;
        expect(() => speakText('Hello', 'en-US')).not.toThrow();
        expect(synth.speak).toHaveBeenCalledTimes(1);
    });

    test('un-sticks a paused engine with resume() before speaking, and ignores a resume() that throws', () => {
        const paused = installSynth({ paused: true });
        speakText('Hello', 'en-US');
        expect(paused.resume).toHaveBeenCalledTimes(1);
        expect(paused.cancel.mock.invocationCallOrder[0]).toBeLessThan(paused.resume.mock.invocationCallOrder[0]);
        expect(paused.speak).toHaveBeenCalledTimes(1);

        const throwing = installSynth({ paused: true, resume: jest.fn(() => { throw new Error('not supported'); }) });
        expect(speakText('Hello', 'en-US')).toBe('speaking');
        expect(throwing.speak).toHaveBeenCalledTimes(1);

        const running = installSynth({ paused: false });
        speakText('Hello', 'en-US');
        expect(running.resume).not.toHaveBeenCalled();
    });

    test('reports error for a genuine engine failure but ignores interrupted / canceled from a superseding call', () => {
        const synth = installSynth();
        const onStatusChange = jest.fn();
        speakText('Hello', 'en-US', { onStatusChange });
        const utterance = lastUtterance(synth);

        utterance.onerror?.({ error: 'interrupted' });
        utterance.onerror?.({ error: 'canceled' });
        expect(onStatusChange).not.toHaveBeenCalled();

        utterance.onerror?.({ error: 'synthesis-failed' });
        expect(onStatusChange).toHaveBeenCalledTimes(1);
        expect(onStatusChange).toHaveBeenCalledWith('error');
    });

    test('returns error when the engine throws from speak(), and no watchdog is left armed', () => {
        jest.useFakeTimers();
        installSynth({ speak: jest.fn(() => { throw new Error('boom'); }) });
        const onStatusChange = jest.fn();
        expect(speakText('Hello', 'en-US', { onStatusChange })).toBe('error');
        expect(onStatusChange).toHaveBeenCalledWith('error');
        jest.advanceTimersByTime(10_000);
        expect(onStatusChange).toHaveBeenCalledTimes(1);
    });

    test('fires stalled from the watchdog when the engine never raises any event', () => {
        jest.useFakeTimers();
        const synth = installSynth();
        const onStatusChange = jest.fn();
        speakText('Hello', 'en-US', { onStatusChange });

        jest.advanceTimersByTime(2499);
        expect(onStatusChange).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        expect(onStatusChange).toHaveBeenCalledTimes(1);
        expect(onStatusChange).toHaveBeenCalledWith('stalled');

        // The watchdog is one-shot: it never reports the same stall twice.
        jest.advanceTimersByTime(10_000);
        expect(onStatusChange).toHaveBeenCalledTimes(1);
        expect(synth.cancel).toHaveBeenCalledTimes(1);
    });

    test('honours stallTimeoutMs (custom and disabled) and only arms the watchdog when a listener is given', () => {
        jest.useFakeTimers();
        installSynth();
        const custom = jest.fn();
        speakText('Hello', 'en-US', { stallTimeoutMs: 500, onStatusChange: custom });
        jest.advanceTimersByTime(499);
        expect(custom).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        expect(custom).toHaveBeenCalledWith('stalled');

        const disabled = jest.fn();
        speakText('Hello', 'en-US', { stallTimeoutMs: 0, onStatusChange: disabled });
        jest.advanceTimersByTime(10_000);
        expect(disabled).not.toHaveBeenCalled();

        // Without a listener there is nobody to tell: no timer is armed at all.
        expect(jest.getTimerCount()).toBe(0);
        speakText('Hello', 'en-US');
        expect(jest.getTimerCount()).toBe(0);
    });

    test('does not report stalled when the engine is audibly speaking even though onstart never fired', () => {
        jest.useFakeTimers();
        installSynth({ speaking: true });
        const onStatusChange = jest.fn();
        speakText('Hello', 'en-US', { onStatusChange });
        jest.advanceTimersByTime(10_000);
        expect(onStatusChange).not.toHaveBeenCalled();
    });

    test('a superseding speakText() retires the old utterance: its late events are ignored and its watchdog is cleared', () => {
        jest.useFakeTimers();
        const synth = installSynth();
        const onStatusChange = jest.fn();
        speakText('First', 'en-US', { stallTimeoutMs: 500, onStatusChange });
        const first = lastUtterance(synth);
        speakText('Second', 'en-US', { onStatusChange });
        const second = lastUtterance(synth);
        expect(synth.cancel).toHaveBeenCalledTimes(2);

        first.onstart?.();
        first.onend?.();
        first.onerror?.({ error: 'network' });
        expect(onStatusChange).not.toHaveBeenCalled();
        // The first utterance owned a 500 ms watchdog; if it had survived the second call it would
        // report `stalled` now (the second utterance's own watchdog is not due until 2500 ms).
        jest.advanceTimersByTime(500);
        expect(onStatusChange).not.toHaveBeenCalled();

        second.onstart?.();
        jest.advanceTimersByTime(10_000);
        expect(onStatusChange).toHaveBeenCalledTimes(1);
        expect(onStatusChange).toHaveBeenCalledWith('speaking');
    });

    test('stopSpeech() disarms the watchdog, cancels the engine, and silences the retired utterance', () => {
        jest.useFakeTimers();
        const synth = installSynth();
        const onStatusChange = jest.fn();
        speakText('Hello', 'en-US', { onStatusChange });
        expect(jest.getTimerCount()).toBe(1);
        const utterance = lastUtterance(synth);

        stopSpeech();
        expect(synth.cancel).toHaveBeenCalledTimes(2);
        expect(jest.getTimerCount()).toBe(0);
        jest.advanceTimersByTime(10_000);
        utterance.onstart?.();
        utterance.onend?.();
        utterance.onerror?.({ error: 'interrupted' });
        utterance.onerror?.({ error: 'synthesis-failed' });
        expect(onStatusChange).not.toHaveBeenCalled();
    });

    test('stopSpeech() is safe without an engine', () => {
        uninstallSynth();
        expect(() => stopSpeech()).not.toThrow();
    });
});
