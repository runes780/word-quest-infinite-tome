import { fireEvent, render, screen } from '@testing-library/react';
import { MyStoryPageCard } from './MyStoryPageCard';
import { GOLDEN_STORY_CHAPTER, deriveStoryChapterProgress } from '@/lib/data/storyChapter';
import { speakText } from '@/lib/tts';

jest.mock('@/lib/tts', () => ({
    speakText: jest.fn()
}));

const speakTextMock = speakText as jest.MockedFunction<typeof speakText>;

describe('MyStoryPageCard (Living Tome V6.3 + V6.4)', () => {
    beforeEach(() => {
        localStorage.clear();
        speakTextMock.mockReset();
    });

    test('stays hidden when zero pages are restored', () => {
        const empty = deriveStoryChapterProgress(GOLDEN_STORY_CHAPTER, { restoredCount: 0 });
        render(<MyStoryPageCard progress={empty} language="en" />);
        expect(screen.queryByTestId('my-story-page-card')).not.toBeInTheDocument();
    });

    test('inserts Word Sparks, blocks personal contact info, inscribes Page 6, reflects woven sparks, and reads aloud when ttsEnabled', () => {
        const progress = deriveStoryChapterProgress(GOLDEN_STORY_CHAPTER, { restoredCount: 2 });
        render(<MyStoryPageCard progress={progress} language="en" ttsEnabled />);

        const card = screen.getByTestId('my-story-page-card');
        expect(card).toHaveAttribute('data-export-private', 'true');
        fireEvent.click(screen.getByTestId('my-page-toggle'));

        // Tap a Word Spark to seed the ending.
        fireEvent.click(screen.getByTestId('my-page-spark-walks'));
        const textarea = screen.getByTestId('my-page-textarea') as HTMLTextAreaElement;
        expect(textarea.value).toBe('walks');

        // Refuses e-mail addresses with a calm alert.
        fireEvent.change(textarea, { target: { value: 'Mia writes to kid@example.com' } });
        fireEvent.click(screen.getByTestId('my-page-save'));
        expect(screen.getByTestId('my-page-error')).toHaveTextContent(/e-mail addresses/i);
        expect(screen.queryByTestId('my-page-inscribed')).not.toBeInTheDocument();

        // Saves a real English story sentence locally, celebrates woven Word Sparks, and supports self-voice Read-Aloud.
        fireEvent.change(textarea, { target: { value: 'Every morning Mia walks into the glowing lantern hall.' } });
        fireEvent.click(screen.getByTestId('my-page-save'));
        expect(screen.getByTestId('my-page-inscribed')).toHaveTextContent('Every morning Mia walks into the glowing lantern hall.');
        expect(screen.getByTestId('my-page-sparks-woven')).toHaveTextContent(/2 chapter Word Sparks woven in/i);

        fireEvent.click(screen.getByTestId('my-page-listen'));
        expect(speakTextMock).toHaveBeenCalledWith('Every morning Mia walks into the glowing lantern hall.', 'en-US');

        // Clear removes the inscribed page cleanly.
        fireEvent.click(screen.getByTestId('my-page-clear'));
        expect(screen.queryByTestId('my-page-inscribed')).not.toBeInTheDocument();
        expect(screen.getByTestId('my-page-toggle')).toBeInTheDocument();
    });

    test('hides self-voice Read-Aloud when ttsEnabled is false', () => {
        const progress = deriveStoryChapterProgress(GOLDEN_STORY_CHAPTER, { restoredCount: 2 });
        render(<MyStoryPageCard progress={progress} language="en" ttsEnabled={false} />);
        fireEvent.click(screen.getByTestId('my-page-toggle'));
        fireEvent.change(screen.getByTestId('my-page-textarea'), {
            target: { value: 'Mia walks softly across the brass bridge.' }
        });
        fireEvent.click(screen.getByTestId('my-page-save'));
        expect(screen.queryByTestId('my-page-listen')).not.toBeInTheDocument();
    });
});

describe('MyStoryPageCard · desk refresh notification (Living Tome V6 closure)', () => {
    beforeEach(() => {
        localStorage.clear();
        speakTextMock.mockReset();
    });

    test('announces a saved or cleared Page 6 to the desk (refresh event + optional host callback) and stays silent on a refused save', () => {
        const refreshListener = jest.fn();
        window.addEventListener('wordquest:learning-evidence-updated', refreshListener);
        const onMyPageChanged = jest.fn();
        try {
            const progress = deriveStoryChapterProgress(GOLDEN_STORY_CHAPTER, { restoredCount: 1 });
            render(<MyStoryPageCard progress={progress} language="en" onMyPageChanged={onMyPageChanged} />);
            fireEvent.click(screen.getByTestId('my-page-toggle'));

            // Refused (empty): nothing to announce.
            fireEvent.click(screen.getByTestId('my-page-save'));
            expect(refreshListener).not.toHaveBeenCalled();
            expect(onMyPageChanged).not.toHaveBeenCalled();

            fireEvent.change(screen.getByTestId('my-page-textarea'), { target: { value: 'Ava visited the lantern hall at nine o’clock.' } });
            fireEvent.click(screen.getByTestId('my-page-save'));
            expect(refreshListener).toHaveBeenCalledTimes(1);
            expect(onMyPageChanged).toHaveBeenCalledTimes(1);

            // Editing without saving announces nothing.
            fireEvent.click(screen.getByTestId('my-page-edit'));
            fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
            expect(refreshListener).toHaveBeenCalledTimes(1);

            fireEvent.click(screen.getByTestId('my-page-clear'));
            expect(refreshListener).toHaveBeenCalledTimes(2);
            expect(onMyPageChanged).toHaveBeenCalledTimes(2);
            // Nothing was ever spoken, scored, or sent anywhere.
            expect(speakTextMock).not.toHaveBeenCalled();
        } finally {
            window.removeEventListener('wordquest:learning-evidence-updated', refreshListener);
        }
    });
});
