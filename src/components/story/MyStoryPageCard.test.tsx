import { fireEvent, render, screen } from '@testing-library/react';
import { MyStoryPageCard } from './MyStoryPageCard';
import { GOLDEN_STORY_CHAPTER, deriveStoryChapterProgress } from '@/lib/data/storyChapter';

describe('MyStoryPageCard (Living Tome V6.3)', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    test('stays hidden when zero pages are restored', () => {
        const empty = deriveStoryChapterProgress(GOLDEN_STORY_CHAPTER, { restoredCount: 0 });
        render(<MyStoryPageCard progress={empty} language="en" />);
        expect(screen.queryByTestId('my-story-page-card')).not.toBeInTheDocument();
    });

    test('inserts Word Sparks, blocks personal contact info, and inscribes a private local Page 6', () => {
        const progress = deriveStoryChapterProgress(GOLDEN_STORY_CHAPTER, { restoredCount: 2 });
        render(<MyStoryPageCard progress={progress} language="en" />);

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

        // Saves a real English story sentence locally.
        fireEvent.change(textarea, { target: { value: 'Mia walks into the glowing lantern hall with a smile.' } });
        fireEvent.click(screen.getByTestId('my-page-save'));
        expect(screen.getByTestId('my-page-inscribed')).toHaveTextContent('Mia walks into the glowing lantern hall with a smile.');

        // Clear removes the inscribed page cleanly.
        fireEvent.click(screen.getByTestId('my-page-clear'));
        expect(screen.queryByTestId('my-page-inscribed')).not.toBeInTheDocument();
        expect(screen.getByTestId('my-page-toggle')).toBeInTheDocument();
    });
});
