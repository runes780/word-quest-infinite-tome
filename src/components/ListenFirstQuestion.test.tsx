import { act, fireEvent, render, screen } from '@testing-library/react';
import { ListenFirstQuestion } from './ListenFirstQuestion';
import { translations } from '@/lib/translations';
import { speakText, stopSpeech, type SpeakTextOptions, type TtsPlaybackStatus } from '@/lib/tts';
import type { ListenFirstPayload } from '@/lib/data/questionInteractions';

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn()
}));

// Only the engine-touching functions are mocked. The pure locale/capability helpers stay real so the
// tests exercise the actual "voice follows the spoken text, not the UI language" rule.
jest.mock('@/lib/tts', () => ({
    ...jest.requireActual<typeof import('@/lib/tts')>('@/lib/tts'),
    speakText: jest.fn(),
    stopSpeech: jest.fn()
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };
const mockedSpeakText = speakText as jest.Mock;
const mockedStopSpeech = stopSpeech as jest.Mock;

const payload: ListenFirstPayload = {
    kind: 'listen-first',
    spokenText: 'The class starts at nine o’clock.',
    transcriptHint: 'The class starts ___ nine o’clock.',
    hideTextByDefault: true
};

// Mirrors the BattleQuestionPanel choice grid: every option button carries its index (R08), which is
// what lets the keyboard shortcuts press the *real* button (and so respect its disabled state).
const Choices = ({ onPick, disabledIndex }: { onPick: (index: number) => void; disabledIndex?: number }) => (
    <div data-testid="choices">
        {['at', 'on', 'in', 'under'].map((option, index) => (
            <button
                key={option}
                type="button"
                data-answer-option="true"
                data-answer-index={index}
                disabled={index === disabledIndex}
                onClick={() => onPick(index)}
            >
                {option}
            </button>
        ))}
    </div>
);

function installSpeechSynthesis() {
    const speak = jest.fn();
    const cancel = jest.fn();
    class FakeUtterance {
        lang = '';
        rate = 1;
        pitch = 1;
        constructor(public text: string) {}
    }
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak, cancel } });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance });
    return { speak, cancel };
}

function renderComponent(
    overrides: Partial<Parameters<typeof ListenFirstQuestion>[0]> = {},
    choices: { disabledIndex?: number } = {}
) {
    const onRequestTextClue = jest.fn();
    const onPick = jest.fn();
    const utils = render(
        <ListenFirstQuestion
            payload={payload}
            t={translations.en}
            language="en"
            showHint={false}
            showResult={false}
            onRequestTextClue={onRequestTextClue}
            {...overrides}
        >
            <Choices onPick={onPick} {...choices} />
        </ListenFirstQuestion>
    );
    return { ...utils, onRequestTextClue, onPick };
}

/** The `onStatusChange` the component handed to the most recent `speakText` call (or an earlier one by index). */
function statusCallback(index = mockedSpeakText.mock.calls.length - 1): (status: TtsPlaybackStatus) => void {
    const options = mockedSpeakText.mock.calls[index]?.[2] as SpeakTextOptions | undefined;
    if (typeof options?.onStatusChange !== 'function') throw new Error('speakText was called without onStatusChange');
    return options.onStatusChange;
}

function emitStatus(status: TtsPlaybackStatus) {
    act(() => statusCallback()(status));
}

describe('ListenFirstQuestion', () => {
    beforeEach(() => {
        (useReducedMotion as jest.Mock).mockReturnValue(false);
        mockedSpeakText.mockReset();
        mockedStopSpeech.mockReset();
        Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: undefined });
        Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: undefined });
    });

    test('hides the transcript by default and offers big Listen / Play Slower / Show Text Clue buttons', () => {
        installSpeechSynthesis();
        renderComponent();

        expect(screen.queryByTestId('listen-transcript')).not.toBeInTheDocument();
        const listen = screen.getByTestId('listen-play');
        expect(listen.tagName).toBe('BUTTON');
        expect(listen.className).toContain('min-h-[48px]');
        expect(screen.getByTestId('listen-play-slower').className).toContain('min-h-[44px]');
        expect(screen.getByTestId('listen-show-text').className).toContain('min-h-[44px]');
        expect(screen.queryByTestId('listen-audio-unavailable')).not.toBeInTheDocument();
        expect(screen.queryByTestId('listen-playing')).not.toBeInTheDocument();
        expect(screen.getByTestId('listen-first')).toHaveAttribute('data-audio-available', 'true');
        expect(screen.getByTestId('listen-first')).toHaveAttribute('data-playback-status', 'idle');
        expect(screen.getByTestId('choices')).toBeInTheDocument();
    });

    test('Listen speaks the English target in en-US even when the UI language is Chinese', () => {
        installSpeechSynthesis();
        renderComponent({ language: 'zh' });

        fireEvent.click(screen.getByTestId('listen-play'));

        expect(mockedSpeakText).toHaveBeenCalledTimes(1);
        expect(mockedSpeakText).toHaveBeenCalledWith(
            'The class starts at nine o’clock.',
            'en-US',
            expect.objectContaining({ rate: 1, onStatusChange: expect.any(Function) })
        );
    });

    test('speaks CJK target text in zh-CN (the voice follows the spoken text, not the UI)', () => {
        installSpeechSynthesis();
        renderComponent({ language: 'zh', payload: { ...payload, spokenText: '图书馆九点开门。', transcriptHint: '图书馆___九点开门。' } });

        fireEvent.click(screen.getByTestId('listen-play'));

        expect(mockedSpeakText).toHaveBeenCalledWith('图书馆九点开门。', 'zh-CN', expect.objectContaining({ rate: 1 }));
    });

    test('Play Slower routes through tts.speakText at rate 0.65 instead of building its own utterance', () => {
        const { speak } = installSpeechSynthesis();
        renderComponent({ language: 'en' });

        fireEvent.click(screen.getByTestId('listen-play-slower'));

        expect(mockedSpeakText).toHaveBeenCalledTimes(1);
        expect(mockedSpeakText).toHaveBeenCalledWith(
            'The class starts at nine o’clock.',
            'en-US',
            expect.objectContaining({ rate: 0.65, onStatusChange: expect.any(Function) })
        );
        expect(speak).not.toHaveBeenCalled();
    });

    test('Show Text Clue (audio available) reveals the transcript and forwards the hint request exactly once', () => {
        installSpeechSynthesis();
        const { onRequestTextClue } = renderComponent();

        const showText = screen.getByTestId('listen-show-text');
        fireEvent.click(showText);
        fireEvent.click(showText);

        expect(onRequestTextClue).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('listen-transcript')).toHaveTextContent('The class starts ___ nine o’clock.');
        expect(screen.queryByTestId('listen-show-text')).not.toBeInTheDocument();
        // An honest, voluntary clue: no fallback notice is shown for it.
        expect(screen.queryByTestId('listen-audio-unavailable')).not.toBeInTheDocument();
    });

    test('a voluntary Show Text Clue is never double-reported when the engine later fails', () => {
        installSpeechSynthesis();
        const { onRequestTextClue } = renderComponent();

        fireEvent.click(screen.getByTestId('listen-play'));
        emitStatus('speaking');
        fireEvent.click(screen.getByTestId('listen-show-text'));
        expect(onRequestTextClue).toHaveBeenCalledTimes(1);

        // The engine dies after the learner already asked for the text: still exactly one honest hint.
        emitStatus('error');
        expect(onRequestTextClue).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('listen-transcript')).toBeInTheDocument();
    });

    test('never points aria-controls at the transcript before it exists (WCAG 4.1.2: an idref must resolve)', () => {
        installSpeechSynthesis();
        renderComponent();

        // While the text is hidden the transcript is unmounted, so the Show Text button must not
        // reference it: a dangling aria-controls is a critical axe violation on the whole page.
        expect(screen.queryByTestId('listen-transcript')).not.toBeInTheDocument();
        expect(screen.getByTestId('listen-show-text')).not.toHaveAttribute('aria-controls');

        fireEvent.click(screen.getByTestId('listen-show-text'));

        // Once revealed, the transcript's id resolves, and the one-shot button is gone.
        const transcript = screen.getByTestId('listen-transcript');
        expect(transcript.id).not.toBe('');
        expect(document.getElementById(transcript.id)).toBe(transcript);
        expect(screen.queryByTestId('listen-show-text')).not.toBeInTheDocument();
    });

    test('does not forward a hint request when the hint is already visible', () => {
        installSpeechSynthesis();
        const { onRequestTextClue } = renderComponent({ showHint: true });

        fireEvent.click(screen.getByTestId('listen-show-text'));

        expect(onRequestTextClue).not.toHaveBeenCalled();
        expect(screen.getByTestId('listen-transcript')).toBeInTheDocument();
    });

    test('shows the transcript immediately when hideTextByDefault is false', () => {
        installSpeechSynthesis();
        const { onRequestTextClue } = renderComponent({ payload: { ...payload, hideTextByDefault: false } });

        expect(screen.getByTestId('listen-transcript')).toBeInTheDocument();
        expect(screen.queryByTestId('listen-show-text')).not.toBeInTheDocument();
        expect(onRequestTextClue).not.toHaveBeenCalled();
    });

    describe('zero-penalty fallback when the device could not play the sentence', () => {
        test('no speech synthesis: the transcript and a calm notice appear automatically and no hint is ever recorded', () => {
            const { onRequestTextClue } = renderComponent();

            const root = screen.getByTestId('listen-first');
            expect(root).toHaveAttribute('data-audio-available', 'false');
            expect(screen.getByTestId('listen-transcript')).toHaveTextContent('The class starts ___ nine o’clock.');
            const notice = screen.getByTestId('listen-audio-unavailable');
            expect(notice).toHaveAttribute('data-fallback-reason', 'unsupported');
            expect(notice).toHaveTextContent('Audio is not available on this device');
            expect(notice).toHaveTextContent('does not count as a clue');
            expect(notice).toHaveAttribute('role', 'status');
            expect(screen.getByRole('status')).toBe(notice);
            expect(screen.queryByTestId('listen-show-text')).not.toBeInTheDocument();

            // Buttons still exist and never throw, and tapping them still never records a hint.
            fireEvent.click(screen.getByTestId('listen-play'));
            fireEvent.click(screen.getByTestId('listen-play-slower'));
            expect(mockedSpeakText).toHaveBeenCalledTimes(2);
            expect(onRequestTextClue).not.toHaveBeenCalled();
            expect(screen.getByTestId('listen-transcript')).toBeInTheDocument();
        });

        test('engine error after Listen: transcript + notice appear, data-playback-status is error, no hint', () => {
            installSpeechSynthesis();
            const { onRequestTextClue } = renderComponent();

            fireEvent.click(screen.getByTestId('listen-play'));
            emitStatus('speaking');
            expect(screen.queryByTestId('listen-transcript')).not.toBeInTheDocument();
            emitStatus('error');

            expect(screen.getByTestId('listen-transcript')).toHaveTextContent('The class starts ___ nine o’clock.');
            expect(screen.getByTestId('listen-audio-unavailable')).toHaveAttribute('data-fallback-reason', 'error');
            expect(screen.getByTestId('listen-audio-unavailable')).toHaveTextContent('Audio could not play on this device');
            expect(screen.getByTestId('listen-first')).toHaveAttribute('data-playback-status', 'error');
            expect(screen.queryByTestId('listen-show-text')).not.toBeInTheDocument();
            expect(onRequestTextClue).not.toHaveBeenCalled();
        });

        test('stall watchdog timeout after Play Slower: transcript + notice appear, data-playback-status is stalled, no hint', () => {
            installSpeechSynthesis();
            const { onRequestTextClue } = renderComponent();

            fireEvent.click(screen.getByTestId('listen-play-slower'));
            emitStatus('stalled');

            expect(screen.getByTestId('listen-transcript')).toBeInTheDocument();
            expect(screen.getByTestId('listen-audio-unavailable')).toHaveAttribute('data-fallback-reason', 'stalled');
            expect(screen.getByTestId('listen-first')).toHaveAttribute('data-playback-status', 'stalled');
            expect(onRequestTextClue).not.toHaveBeenCalled();
        });

        test('once the fallback is shown, a belated onstart never hides the text or brings the clue button back', () => {
            installSpeechSynthesis();
            const { onRequestTextClue } = renderComponent();

            fireEvent.click(screen.getByTestId('listen-play'));
            emitStatus('stalled');
            emitStatus('speaking');

            expect(screen.getByTestId('listen-transcript')).toBeInTheDocument();
            expect(screen.getByTestId('listen-audio-unavailable')).toBeInTheDocument();
            expect(screen.queryByTestId('listen-show-text')).not.toBeInTheDocument();
            expect(screen.getByTestId('listen-first')).toHaveAttribute('data-playback-status', 'speaking');
            expect(onRequestTextClue).not.toHaveBeenCalled();
        });

        test('a device failure after a voluntary clue keeps the clue honest (still exactly one request)', () => {
            installSpeechSynthesis();
            const { onRequestTextClue } = renderComponent();

            // The learner reads the clue first (one honest hint), then taps Listen and the engine dies.
            fireEvent.click(screen.getByTestId('listen-show-text'));
            expect(onRequestTextClue).toHaveBeenCalledTimes(1);
            fireEvent.click(screen.getByTestId('listen-play'));
            emitStatus('error');

            expect(onRequestTextClue).toHaveBeenCalledTimes(1);
            expect(screen.getByTestId('listen-audio-unavailable')).toHaveAttribute('data-fallback-reason', 'error');
            expect(screen.getByTestId('listen-transcript')).toBeInTheDocument();
        });

        test('the fallback notice is not rendered in the result state even when audio is unsupported', () => {
            renderComponent({ showResult: true });

            expect(screen.getByTestId('listen-transcript')).toBeInTheDocument();
            expect(screen.queryByTestId('listen-audio-unavailable')).not.toBeInTheDocument();
            expect(screen.getByTestId('listen-play')).toBeDisabled();
        });
    });

    test('keeps the standard answer input underneath and routes answers through it', () => {
        installSpeechSynthesis();
        const { onPick } = renderComponent();

        fireEvent.click(screen.getByText('at'));

        expect(onPick).toHaveBeenCalledWith(0);
    });

    test('the result state shows the transcript and disables audio controls', () => {
        installSpeechSynthesis();
        renderComponent({ showResult: true });

        expect(screen.getByTestId('listen-transcript')).toBeInTheDocument();
        expect(screen.getByTestId('listen-play')).toBeDisabled();
        expect(screen.getByTestId('listen-play-slower')).toBeDisabled();
        expect(screen.queryByTestId('listen-audio-unavailable')).not.toBeInTheDocument();
    });

    test('renders Chinese copy for zh learners', () => {
        installSpeechSynthesis();
        render(
            <ListenFirstQuestion
                payload={payload}
                t={translations.zh as unknown as (typeof translations)['en']}
                language="zh"
                showHint={false}
                showResult={false}
                onRequestTextClue={jest.fn()}
            >
                <div />
            </ListenFirstQuestion>
        );
        expect(screen.getByText('先听一听')).toBeInTheDocument();
        expect(screen.getByTestId('listen-play')).toHaveTextContent('播放');
        expect(screen.getByTestId('listen-show-text')).toHaveTextContent('显示文字线索');
    });

    test('renders the Chinese fallback notice and Playing indicator for zh learners', () => {
        installSpeechSynthesis();
        const { rerender } = render(
            <ListenFirstQuestion
                payload={payload}
                t={translations.zh as unknown as (typeof translations)['en']}
                language="zh"
                showHint={false}
                showResult={false}
                onRequestTextClue={jest.fn()}
            >
                <div />
            </ListenFirstQuestion>
        );

        fireEvent.click(screen.getByTestId('listen-play'));
        act(() => statusCallback()('speaking'));
        expect(screen.getByTestId('listen-playing')).toHaveTextContent('正在播放…');

        act(() => statusCallback()('error'));
        expect(screen.getByTestId('listen-audio-unavailable')).toHaveTextContent('不会计为使用线索');

        // The "no engine at all" copy is the other calm notice.
        Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: undefined });
        rerender(
            <ListenFirstQuestion
                payload={{ ...payload, spokenText: 'Leo walks to the park.' }}
                t={translations.zh as unknown as (typeof translations)['en']}
                language="zh"
                showHint={false}
                showResult={false}
                onRequestTextClue={jest.fn()}
            >
                <div />
            </ListenFirstQuestion>
        );
        expect(screen.getByTestId('listen-audio-unavailable')).toHaveTextContent('此设备暂不支持朗读');
    });

    test('shows a subtle Playing… indicator on the Listen button only while speaking', () => {
        installSpeechSynthesis();
        renderComponent();

        expect(screen.getByTestId('listen-play')).toHaveAttribute('data-playing', 'false');
        fireEvent.click(screen.getByTestId('listen-play'));
        expect(screen.queryByTestId('listen-playing')).not.toBeInTheDocument();

        emitStatus('speaking');
        expect(screen.getByTestId('listen-first')).toHaveAttribute('data-playback-status', 'speaking');
        expect(screen.getByTestId('listen-play')).toHaveAttribute('data-playing', 'true');
        expect(screen.getByTestId('listen-playing')).toHaveTextContent('Playing…');
        // Still the same big touch target: the indicator lives inside the 48px button.
        expect(screen.getByTestId('listen-play').className).toContain('min-h-[48px]');

        emitStatus('idle');
        expect(screen.queryByTestId('listen-playing')).not.toBeInTheDocument();
        expect(screen.getByTestId('listen-first')).toHaveAttribute('data-playback-status', 'idle');
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    test('exposes reduced-motion state for decorative animations', () => {
        installSpeechSynthesis();
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        renderComponent();
        expect(screen.getByTestId('listen-first')).toHaveAttribute('data-reduced-motion', 'true');

        fireEvent.click(screen.getByTestId('listen-play'));
        emitStatus('speaking');
        // Calm by design: no pulsing bars when the learner prefers reduced motion.
        expect(screen.getByTestId('listen-playing').querySelector('.animate-pulse')).toBeNull();
    });

    test('hides the transcript again, resets the playback status and stops the previous audio when the spoken item changes', () => {
        installSpeechSynthesis();
        const { rerender } = renderComponent();
        fireEvent.click(screen.getByTestId('listen-play'));
        emitStatus('stalled');
        expect(screen.getByTestId('listen-transcript')).toBeInTheDocument();
        expect(screen.getByTestId('listen-audio-unavailable')).toBeInTheDocument();

        rerender(
            <ListenFirstQuestion
                payload={{ kind: 'listen-first', spokenText: 'Leo walks to the park.', transcriptHint: 'Leo ___ to the park.', hideTextByDefault: true }}
                t={translations.en}
                language="en"
                showHint={false}
                showResult={false}
                onRequestTextClue={jest.fn()}
            >
                <div />
            </ListenFirstQuestion>
        );
        expect(screen.queryByTestId('listen-transcript')).not.toBeInTheDocument();
        expect(screen.queryByTestId('listen-audio-unavailable')).not.toBeInTheDocument();
        expect(screen.getByTestId('listen-first')).toHaveAttribute('data-playback-status', 'idle');
        expect(screen.getByTestId('listen-show-text')).toBeInTheDocument();
        expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
    });

    test('stops any playback on unmount', () => {
        installSpeechSynthesis();
        const { unmount } = renderComponent();
        expect(mockedStopSpeech).not.toHaveBeenCalled();

        unmount();

        expect(mockedStopSpeech).toHaveBeenCalledTimes(1);
    });
    // --- Keyboard shortcuts (Classroom Ecosystem V4 / R08) ---------------------------------
    describe('keyboard shortcuts (R08)', () => {
        const press = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(window, { key, ...init });
        const rates = () => mockedSpeakText.mock.calls.map((call) => (call[2] as SpeakTextOptions).rate);

        beforeEach(() => {
            installSpeechSynthesis();
        });

        test('shows a subtle hint that names the audio keys and the real number of choices', () => {
            renderComponent({ choiceCount: 4 });
            expect(screen.getByTestId('listen-keyboard-hint')).toHaveTextContent('R replays · S plays slower · Keys 1–4 answer');
        });

        test('R replays the sentence at normal speed and S plays it slower, in either case, with no text clue spent', () => {
            const { onRequestTextClue } = renderComponent({ choiceCount: 4 });

            press('r');
            press('S');

            expect(rates()).toEqual([1, 0.65]);
            expect(mockedSpeakText).toHaveBeenLastCalledWith(
                'The class starts at nine o’clock.',
                'en-US',
                expect.objectContaining({ rate: 0.65, onStatusChange: expect.any(Function) })
            );
            expect(onRequestTextClue).not.toHaveBeenCalled();
        });

        test('number keys press the matching real answer option', () => {
            const { onPick } = renderComponent({ choiceCount: 4 });

            press('2');
            press('4');

            expect(onPick.mock.calls).toEqual([[1], [3]]);
        });

        test('a number key for a disabled or hidden option does nothing, exactly like a tap on it', () => {
            const { onPick } = renderComponent({ choiceCount: 4 }, { disabledIndex: 0 });

            press('1');
            press('2');

            expect(onPick.mock.calls).toEqual([[1]]);
        });

        test('without a choice grid underneath, digits never answer and the hint names only the audio keys', () => {
            const { onPick } = renderComponent();

            expect(screen.getByTestId('listen-keyboard-hint')).toHaveTextContent('R replays · S plays slower');
            press('1');
            expect(onPick).not.toHaveBeenCalled();

            press('r');
            expect(rates()).toEqual([1]);
        });

        test('keys past the choice count, 0, and other letters are ignored', () => {
            const { onPick } = renderComponent({ choiceCount: 4 });

            press('5');
            press('0');
            press('t');

            expect(onPick).not.toHaveBeenCalled();
            expect(mockedSpeakText).not.toHaveBeenCalled();
        });

        test('modified keys keep their system meaning (Ctrl+R is a reload, never a replay) and auto-repeat never spams audio', () => {
            const event = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true });
            window.dispatchEvent(event);
            press('r', { repeat: true });

            expect(mockedSpeakText).not.toHaveBeenCalled();
            expect(event.defaultPrevented).toBe(false);
        });

        test('shortcuts never hijack typing in an input', () => {
            const onPick = jest.fn();
            render(
                <div>
                    <input aria-label="Notes" data-testid="notes" />
                    <ListenFirstQuestion payload={payload} t={translations.en} language="en" showHint={false} showResult={false} onRequestTextClue={jest.fn()} choiceCount={4}>
                        <Choices onPick={onPick} />
                    </ListenFirstQuestion>
                </div>
            );
            const input = screen.getByTestId('notes');
            input.focus();

            fireEvent.keyDown(input, { key: 'r' });
            fireEvent.keyDown(input, { key: 's' });
            fireEvent.keyDown(input, { key: '2' });

            expect(mockedSpeakText).not.toHaveBeenCalled();
            expect(onPick).not.toHaveBeenCalled();
            expect(input).toHaveFocus();
        });

        test('shortcuts are inert in the result state (disabled): no audio, no answer, no hint line', () => {
            const { onPick } = renderComponent({ showResult: true, choiceCount: 4 });

            expect(screen.queryByTestId('listen-keyboard-hint')).not.toBeInTheDocument();
            press('r');
            press('s');
            press('2');

            expect(mockedSpeakText).not.toHaveBeenCalled();
            expect(onPick).not.toHaveBeenCalled();
        });

        test('renders the keyboard hint in Chinese for zh learners', () => {
            render(
                <ListenFirstQuestion payload={payload} t={translations.zh as unknown as (typeof translations)['en']} language="zh" showHint={false} showResult={false} onRequestTextClue={jest.fn()} choiceCount={4}>
                    <Choices onPick={jest.fn()} />
                </ListenFirstQuestion>
            );
            expect(screen.getByTestId('listen-keyboard-hint')).toHaveTextContent('R 重播 · S 慢速 · 按 1–4 作答');

            render(
                <ListenFirstQuestion payload={payload} t={translations.zh as unknown as (typeof translations)['en']} language="zh" showHint={false} showResult={false} onRequestTextClue={jest.fn()}>
                    <input aria-label="Type the word" />
                </ListenFirstQuestion>
            );
            expect(screen.getAllByTestId('listen-keyboard-hint')[1]).toHaveTextContent('R 重播 · S 慢速');
        });
    });
});
