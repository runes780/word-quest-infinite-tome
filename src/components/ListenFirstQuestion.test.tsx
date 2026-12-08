import { fireEvent, render, screen } from '@testing-library/react';
import { ListenFirstQuestion } from './ListenFirstQuestion';
import { translations } from '@/lib/translations';
import { speakText } from '@/lib/tts';
import type { ListenFirstPayload } from '@/lib/data/questionInteractions';

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn()
}));

jest.mock('@/lib/tts', () => ({
    speakText: jest.fn(),
    stopSpeech: jest.fn()
}));

const { useReducedMotion } = jest.requireMock('framer-motion') as { useReducedMotion: jest.Mock<boolean> };
const mockedSpeakText = speakText as jest.Mock;

const payload: ListenFirstPayload = {
    kind: 'listen-first',
    spokenText: 'The class starts at nine o’clock.',
    transcriptHint: 'The class starts ___ nine o’clock.',
    hideTextByDefault: true
};

const Choices = ({ onPick }: { onPick: (index: number) => void }) => (
    <div data-testid="choices">
        {['at', 'on', 'in', 'under'].map((option, index) => (
            <button key={option} type="button" onClick={() => onPick(index)}>{option}</button>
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

function renderComponent(overrides: Partial<Parameters<typeof ListenFirstQuestion>[0]> = {}) {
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
            <Choices onPick={onPick} />
        </ListenFirstQuestion>
    );
    return { ...utils, onRequestTextClue, onPick };
}

describe('ListenFirstQuestion', () => {
    beforeEach(() => {
        (useReducedMotion as jest.Mock).mockReturnValue(false);
        mockedSpeakText.mockReset();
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
        expect(screen.getByTestId('choices')).toBeInTheDocument();
    });

    test('Listen speaks the target text through tts.speakText in the UI language locale', () => {
        installSpeechSynthesis();
        renderComponent({ language: 'zh' });

        fireEvent.click(screen.getByTestId('listen-play'));

        expect(mockedSpeakText).toHaveBeenCalledTimes(1);
        expect(mockedSpeakText).toHaveBeenCalledWith('The class starts at nine o’clock.', 'zh-CN');
    });

    test('Play Slower uses a slower speech rate through the Web Speech API', () => {
        const { speak, cancel } = installSpeechSynthesis();
        renderComponent({ language: 'en' });

        fireEvent.click(screen.getByTestId('listen-play-slower'));

        expect(speak).toHaveBeenCalledTimes(1);
        expect(cancel).toHaveBeenCalled();
        const utterance = speak.mock.calls[0][0] as { text: string; lang: string; rate: number };
        expect(utterance.text).toBe('The class starts at nine o’clock.');
        expect(utterance.lang).toBe('en-US');
        expect(utterance.rate).toBeLessThan(1);
        expect(mockedSpeakText).not.toHaveBeenCalled();
    });

    test('Show Text Clue reveals the transcript and forwards the hint request exactly once', () => {
        installSpeechSynthesis();
        const { onRequestTextClue } = renderComponent();

        const showText = screen.getByTestId('listen-show-text');
        fireEvent.click(showText);
        fireEvent.click(showText);

        expect(onRequestTextClue).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('listen-transcript')).toHaveTextContent('The class starts ___ nine o’clock.');
        expect(screen.queryByTestId('listen-show-text')).not.toBeInTheDocument();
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

    test('falls back gracefully when speech synthesis is unavailable', () => {
        renderComponent();

        expect(screen.getByTestId('listen-first')).toHaveAttribute('data-audio-available', 'false');
        expect(screen.getByTestId('listen-audio-unavailable')).toHaveTextContent('Audio is not available on this device');
        expect(screen.getByRole('status')).toHaveAttribute('role', 'status');

        // Buttons still exist and never throw; the explicit text clue remains the honest path.
        fireEvent.click(screen.getByTestId('listen-play'));
        fireEvent.click(screen.getByTestId('listen-play-slower'));
        expect(mockedSpeakText).toHaveBeenCalledTimes(2);
        fireEvent.click(screen.getByTestId('listen-show-text'));
        expect(screen.getByTestId('listen-transcript')).toBeInTheDocument();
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

    test('exposes reduced-motion state for decorative animations', () => {
        installSpeechSynthesis();
        (useReducedMotion as jest.Mock).mockReturnValue(true);
        renderComponent();
        expect(screen.getByTestId('listen-first')).toHaveAttribute('data-reduced-motion', 'true');
    });

    test('hides the transcript again when the spoken item changes', () => {
        installSpeechSynthesis();
        const { rerender } = renderComponent();
        fireEvent.click(screen.getByTestId('listen-show-text'));
        expect(screen.getByTestId('listen-transcript')).toBeInTheDocument();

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
    });
});
