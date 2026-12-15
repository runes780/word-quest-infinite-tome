import { act, renderHook } from '@testing-library/react';
import { speakText, stopSpeech, type SpeakTextOptions, type TtsPlaybackStatus } from '@/lib/tts';
import { speakStorySentences, useStoryReadAlong, type StoryReadAlongHandlers } from './useStoryReadAlong';

jest.mock('@/lib/tts', () => ({
    speakText: jest.fn(),
    stopSpeech: jest.fn()
}));

const mockedSpeakText = speakText as jest.Mock;
const mockedStopSpeech = stopSpeech as jest.Mock;

const SENTENCES = ['The clock is stuck.', 'Mia climbs the stairs!', 'Who left the gear?'];

function emit(callIndex: number, status: TtsPlaybackStatus): void {
    const options = mockedSpeakText.mock.calls[callIndex][2] as SpeakTextOptions;
    act(() => {
        options.onStatusChange?.(status);
    });
}

function speakCount(): number {
    return mockedSpeakText.mock.calls.length;
}

function makeHandlers(): StoryReadAlongHandlers & Record<string, jest.Mock> {
    return {
        onSentence: jest.fn(),
        onStatus: jest.fn(),
        onFallback: jest.fn(),
        onFinish: jest.fn()
    };
}

beforeEach(() => {
    jest.clearAllMocks();
    mockedSpeakText.mockReturnValue('speaking');
});

describe('speakStorySentences', () => {
    test('speaks one sentence at a time at the given rate and only advances when each one has ended', () => {
        const handlers = makeHandlers();
        speakStorySentences(SENTENCES, 0, 0.75, () => true, handlers);

        expect(mockedSpeakText).toHaveBeenCalledTimes(1);
        expect(mockedSpeakText).toHaveBeenLastCalledWith('The clock is stuck.', 'en-US', expect.objectContaining({ rate: 0.75 }));
        expect(handlers.onSentence).toHaveBeenCalledTimes(1);
        expect(handlers.onSentence).toHaveBeenCalledWith(0);
        expect(handlers.onFinish).not.toHaveBeenCalled();

        emit(0, 'speaking');
        expect(handlers.onStatus).toHaveBeenCalledWith('speaking');
        expect(speakCount()).toBe(1);

        emit(0, 'idle');
        expect(speakCount()).toBe(2);
        expect(mockedSpeakText).toHaveBeenLastCalledWith('Mia climbs the stairs!', 'en-US', expect.objectContaining({ rate: 0.75 }));
        expect(handlers.onSentence).toHaveBeenLastCalledWith(1);

        emit(1, 'idle');
        expect(speakCount()).toBe(3);
        expect(mockedSpeakText).toHaveBeenLastCalledWith('Who left the gear?', 'en-US', expect.objectContaining({ rate: 0.75 }));

        emit(2, 'idle');
        expect(handlers.onFinish).toHaveBeenCalledTimes(1);
        expect(handlers.onFallback).not.toHaveBeenCalled();

        // A repeated `end` for the last sentence never wraps around to the first.
        emit(2, 'idle');
        expect(speakCount()).toBe(3);
        expect(handlers.onFinish).toHaveBeenCalledTimes(1);
    });

    test('a duplicated end for the same sentence does not skip the next one', () => {
        speakStorySentences(SENTENCES, 0, 1, () => true, makeHandlers());
        emit(0, 'idle');
        emit(0, 'idle');
        emit(0, 'idle');
        expect(speakCount()).toBe(2);
        expect(mockedSpeakText).toHaveBeenLastCalledWith('Mia climbs the stairs!', 'en-US', expect.anything());
    });

    test('ignores every engine event once the token says the run is over', () => {
        let current = true;
        const handlers = makeHandlers();
        speakStorySentences(SENTENCES, 0, 1, () => current, handlers);
        current = false;

        emit(0, 'speaking');
        emit(0, 'idle');
        emit(0, 'error');
        expect(speakCount()).toBe(1);
        expect(handlers.onStatus).not.toHaveBeenCalled();
        expect(handlers.onFallback).not.toHaveBeenCalled();
        expect(handlers.onFinish).not.toHaveBeenCalled();
    });

    test.each(['unsupported', 'error', 'stalled'] as const)('ends the run through onFallback on %s and ignores whatever the engine says next', (reason) => {
        const handlers = makeHandlers();
        speakStorySentences(SENTENCES, 0, 1, () => true, handlers);

        emit(0, reason);
        expect(handlers.onFallback).toHaveBeenCalledTimes(1);
        expect(handlers.onFallback).toHaveBeenCalledWith(reason);
        expect(handlers.onStatus).toHaveBeenCalledWith(reason);

        // A belated start after a stall, or an end after a failure, must not revive the sentence.
        emit(0, 'speaking');
        emit(0, 'idle');
        expect(speakCount()).toBe(1);
        expect(handlers.onFinish).not.toHaveBeenCalled();
    });

    test('speaks nothing for an index outside the page', () => {
        const handlers = makeHandlers();
        speakStorySentences(SENTENCES, 3, 1, () => true, handlers);
        speakStorySentences(SENTENCES, -1, 1, () => true, handlers);
        speakStorySentences([], 0, 1, () => true, handlers);
        expect(mockedSpeakText).not.toHaveBeenCalled();
        expect(handlers.onSentence).not.toHaveBeenCalled();
    });
});

describe('useStoryReadAlong', () => {
    test('reads the page sentence by sentence and reports the sentence being read', () => {
        const { result } = renderHook(() => useStoryReadAlong(1, true));
        expect(result.current).toMatchObject({ isActive: false, canStart: true, activeSentenceIndex: null, status: 'idle', fallback: null, speed: 'normal' });

        act(() => result.current.start(SENTENCES));
        expect(result.current.isActive).toBe(true);
        expect(result.current.activeSentenceIndex).toBe(0);
        expect(mockedSpeakText).toHaveBeenLastCalledWith(SENTENCES[0], 'en-US', expect.objectContaining({ rate: 1 }));

        emit(0, 'speaking');
        expect(result.current.status).toBe('speaking');
        emit(0, 'idle');
        expect(result.current.activeSentenceIndex).toBe(1);
        emit(1, 'idle');
        emit(2, 'idle');
        expect(result.current.isActive).toBe(false);
        expect(result.current.activeSentenceIndex).toBeNull();
        expect(result.current.status).toBe('idle');
        expect(speakCount()).toBe(3);
        // The page finished by itself: there was nothing left to cancel.
        expect(mockedStopSpeech).not.toHaveBeenCalled();
    });

    test('stop ends the run so a late engine event cannot advance, and a new start begins at the first sentence', () => {
        const { result } = renderHook(() => useStoryReadAlong(1, true));
        act(() => result.current.start(SENTENCES));
        emit(0, 'idle');
        expect(result.current.activeSentenceIndex).toBe(1);

        act(() => result.current.stop());
        expect(result.current.isActive).toBe(false);
        expect(mockedStopSpeech).toHaveBeenCalledTimes(1);

        emit(1, 'idle');
        emit(1, 'speaking');
        expect(speakCount()).toBe(2);

        act(() => result.current.start(SENTENCES));
        expect(speakCount()).toBe(3);
        expect(mockedSpeakText).toHaveBeenLastCalledWith(SENTENCES[0], 'en-US', expect.anything());
        expect(result.current.activeSentenceIndex).toBe(0);
    });

    test('stop is a no-op, with no stray audio cancel, when nothing is running', () => {
        const { result } = renderHook(() => useStoryReadAlong(1, true));
        act(() => result.current.stop());
        act(() => result.current.stop());
        expect(mockedStopSpeech).not.toHaveBeenCalled();
        expect(mockedSpeakText).not.toHaveBeenCalled();
    });

    test('a failed engine latches the calm fallback until the learner moves to another page', () => {
        const { result, rerender } = renderHook(({ page }: { page: number }) => useStoryReadAlong(page, true), {
            initialProps: { page: 1 }
        });
        act(() => result.current.start(SENTENCES));
        emit(0, 'stalled');

        expect(result.current.fallback).toBe('stalled');
        expect(result.current.canStart).toBe(false);
        expect(result.current.isActive).toBe(false);
        expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
        act(() => result.current.start(SENTENCES));
        expect(speakCount()).toBe(1);

        rerender({ page: 2 });
        expect(result.current.fallback).toBeNull();
        expect(result.current.canStart).toBe(true);
        act(() => result.current.start(SENTENCES));
        expect(speakCount()).toBe(2);
    });

    test('changing the page stops the audio of the page just left', () => {
        const { result, rerender } = renderHook(({ page }: { page: number }) => useStoryReadAlong(page, true), {
            initialProps: { page: 1 }
        });
        act(() => result.current.start(SENTENCES));
        emit(0, 'idle');
        expect(result.current.activeSentenceIndex).toBe(1);

        rerender({ page: 2 });
        expect(result.current.isActive).toBe(false);
        expect(result.current.activeSentenceIndex).toBeNull();
        expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
        emit(1, 'idle');
        expect(speakCount()).toBe(2);
    });

    test('turning Narration off stops the read-along, and forbids a new one until it is back on', () => {
        const { result, rerender } = renderHook(({ enabled }: { enabled: boolean }) => useStoryReadAlong(1, enabled), {
            initialProps: { enabled: true }
        });
        act(() => result.current.start(SENTENCES));
        emit(0, 'idle');

        rerender({ enabled: false });
        expect(result.current.isActive).toBe(false);
        expect(result.current.canStart).toBe(false);
        expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
        act(() => result.current.start(SENTENCES));
        expect(speakCount()).toBe(2);

        rerender({ enabled: true });
        expect(result.current.canStart).toBe(true);
    });

    test('never starts while Narration is off', () => {
        const { result } = renderHook(() => useStoryReadAlong(1, false));
        act(() => result.current.start(SENTENCES));
        expect(result.current.canStart).toBe(false);
        expect(mockedSpeakText).not.toHaveBeenCalled();
    });

    test('unmounting mid-read-along stops the audio', () => {
        const { result, unmount } = renderHook(() => useStoryReadAlong(1, true));
        act(() => result.current.start(SENTENCES));
        unmount();
        expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
    });

    test('Slow Story flips to 0.75× and replays the current sentence under a fresh token', () => {
        const { result } = renderHook(() => useStoryReadAlong(1, true));
        act(() => result.current.start(SENTENCES));
        emit(0, 'idle');
        expect(result.current.activeSentenceIndex).toBe(1);

        act(() => result.current.toggleSpeed(SENTENCES));
        expect(result.current.speed).toBe('slow');
        expect(speakCount()).toBe(3);
        expect(mockedSpeakText).toHaveBeenLastCalledWith(SENTENCES[1], 'en-US', expect.objectContaining({ rate: 0.75 }));
        expect(result.current.activeSentenceIndex).toBe(1);

        // The superseded utterance's own late `end` must not skip ahead to the third sentence.
        emit(1, 'idle');
        expect(speakCount()).toBe(3);
        expect(result.current.activeSentenceIndex).toBe(1);

        emit(2, 'idle');
        expect(speakCount()).toBe(4);
        expect(mockedSpeakText).toHaveBeenLastCalledWith(SENTENCES[2], 'en-US', expect.objectContaining({ rate: 0.75 }));

        act(() => result.current.toggleSpeed(SENTENCES));
        expect(result.current.speed).toBe('normal');
        expect(mockedSpeakText).toHaveBeenLastCalledWith(SENTENCES[2], 'en-US', expect.objectContaining({ rate: 1 }));
    });

    test('flipping the speed while idle only changes the pace of the next read-along', () => {
        const { result } = renderHook(() => useStoryReadAlong(1, true));
        act(() => result.current.toggleSpeed(SENTENCES));
        expect(mockedSpeakText).not.toHaveBeenCalled();
        act(() => result.current.start(SENTENCES));
        expect(mockedSpeakText).toHaveBeenLastCalledWith(SENTENCES[0], 'en-US', expect.objectContaining({ rate: 0.75 }));
    });
});
