import { fireEvent, render, screen } from '@testing-library/react';
import { ContinueTomeCard } from './ContinueTomeCard';
import { buildTomeContinuation } from '@/lib/data/tomeContinuity';
import { STARTER_UNIT_PACKS } from '@/lib/data/starterUnitPacks';
import type { LearningEvent } from '@/db/db';

const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);

/** `count` independent correct answers on the first `count` distinct practice families of Chapter 1, an hour ago. */
function chapterOneSolved(count: number): LearningEvent[] {
    const practice = STARTER_UNIT_PACKS[0].pack.items.filter((item) => item.assessmentRole === 'practice');
    const seen = new Set<string>();
    return practice
        .filter((item) => (seen.has(item.itemFamilyId) ? false : Boolean(seen.add(item.itemFamilyId))))
        .slice(0, count)
        .map((item, index) => ({
            eventType: 'answer' as const,
            source: 'battle' as const,
            timestamp: NOW - 60 * 60 * 1000 - index * 1000,
            result: 'correct' as const,
            skillTag: item.skillTag,
            learningObjectiveId: item.learningObjectiveId,
            itemFamilyId: item.itemFamilyId,
            contextId: item.contextId,
            assessmentRole: 'practice' as const,
            evidenceStrength: 'independent' as const,
            hintUsed: false
        }));
}

const renderCard = (events: LearningEvent[], language: 'en' | 'zh' = 'en', myPages?: Parameters<typeof buildTomeContinuation>[0]['myPages']) => {
    const suggestion = buildTomeContinuation({ events, memoryEcho: null, myPages });
    const onLaunchChapter = jest.fn();
    const onLaunchMemoryEcho = jest.fn();
    const onReadChapter = jest.fn();
    render(
        <ContinueTomeCard
            suggestion={suggestion}
            language={language}
            onLaunchChapter={onLaunchChapter}
            onLaunchMemoryEcho={onLaunchMemoryEcho}
            onReadChapter={onReadChapter}
        />
    );
    return { suggestion, onLaunchChapter, onLaunchMemoryEcho, onReadChapter };
};

describe('ContinueTomeCard · Read My Tome button (Living Tome V6 closure)', () => {
    test('a fresh desk has no Read button: the single primary CTA is the only action, and the cover still sits in mist', () => {
        const { onReadChapter } = renderCard([]);
        expect(screen.getByTestId('continue-tome-book-progress')).toHaveTextContent('0/30 pages lit');
        expect(screen.queryByTestId('read-tome-cta')).toBeNull();
        expect(screen.getByTestId('continue-tome-cover')).toHaveAttribute('data-restored', 'false');
        fireEvent.click(screen.getByTestId('continue-tome-cta'));
        expect(onReadChapter).not.toHaveBeenCalled();
    });

    test('the cover warms up (restored) as soon as the suggested chapter has been visited', () => {
        renderCard(chapterOneSolved(1));
        expect(screen.getByTestId('continue-tome-cover')).toHaveAttribute('data-restored', 'true');
    });

    test('a lit suggested chapter gains a calm secondary Read button beside the intact primary CTA; the two never nest', () => {
        const { suggestion, onLaunchChapter, onReadChapter } = renderCard(chapterOneSolved(2));

        const cta = screen.getByTestId('continue-tome-cta');
        const read = screen.getByTestId('read-tome-cta');
        expect(suggestion.chapter.pack.packId).toBe(STARTER_UNIT_PACKS[0].pack.packId);
        expect(screen.getByTestId('continue-tome-book-progress')).toHaveTextContent('2/30 pages lit');
        expect(read).toHaveTextContent('Read My Tome');
        expect(read).toHaveAccessibleName('Read My Tome · Lost Clockwork Library');
        expect(read.tagName).toBe('BUTTON');
        expect(read).toHaveAttribute('type', 'button');
        expect(read).toHaveClass('min-h-[44px]');
        expect(cta.tagName).toBe('BUTTON');
        expect(cta.querySelector('button')).toBeNull();
        expect(read.querySelector('button')).toBeNull();
        expect(read.parentElement).toBe(cta.parentElement);
        // The outline button is visibly the quieter of the two: no filled background on it.
        const classesOf = (element: HTMLElement) => element.className.split(/\s+/);
        expect(classesOf(cta)).toContain('bg-primary');
        expect(classesOf(read)).not.toContain('bg-primary');
        expect(classesOf(read)).toContain('border-2');

        fireEvent.click(read);
        expect(onReadChapter).toHaveBeenCalledTimes(1);
        expect(onReadChapter.mock.calls[0][0].packId).toBe(STARTER_UNIT_PACKS[0].pack.packId);
        expect(onReadChapter.mock.calls[0][1]).toBe(read);
        expect(onLaunchChapter).not.toHaveBeenCalled();

        fireEvent.click(cta);
        expect(onLaunchChapter).toHaveBeenCalledWith(STARTER_UNIT_PACKS[0].pack);
        expect(onReadChapter).toHaveBeenCalledTimes(1);
    });

    test('a written Page 6 alone is enough to read the suggested chapter, and the personal-page badge counts it', () => {
        const packId = STARTER_UNIT_PACKS[0].pack.packId;
        const { onReadChapter } = renderCard([], 'en', { [packId]: { packId, text: 'Mia smiled beside the clock gate.', updatedAt: NOW } });
        expect(screen.getByTestId('continue-tome-my-pages')).toHaveTextContent('1 personal page');
        expect(screen.getByTestId('read-tome-cta')).toBeInTheDocument();
        fireEvent.click(screen.getByTestId('read-tome-cta'));
        expect(onReadChapter).toHaveBeenCalledTimes(1);
    });

    test('without a reader to open, nothing changes for a lit chapter', () => {
        const suggestion = buildTomeContinuation({ events: chapterOneSolved(2), memoryEcho: null });
        render(
            <ContinueTomeCard suggestion={suggestion} language="en" onLaunchChapter={jest.fn()} onLaunchMemoryEcho={jest.fn()} />
        );
        expect(screen.getByTestId('continue-tome-cta')).toBeInTheDocument();
        expect(screen.queryByTestId('read-tome-cta')).toBeNull();
    });

    test('names the Read button in Chinese', () => {
        renderCard(chapterOneSolved(1), 'zh');
        const read = screen.getByTestId('read-tome-cta');
        expect(read).toHaveTextContent('翻阅书页');
        expect(read).toHaveAccessibleName('翻阅书页 · 失落的发条图书馆');
        expect(read).not.toHaveTextContent(/wrong|fail|locked|punish/i);
    });
});
