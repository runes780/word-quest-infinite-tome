import {
    MAX_MY_PAGE_CHARS,
    clearMyStoryPage,
    collectChapterWordSparks,
    countWovenWordSparks,
    listAllMyStoryPages,
    loadMyStoryPage,
    saveMyStoryPage
} from './tomeMyPages';
import { GOLDEN_STORY_CHAPTER, deriveStoryChapterProgress } from './storyChapter';
import { clearLearnerStorageForSeat, DEFAULT_SEAT_ID } from '@/lib/offline/seatProfiles';

describe('tomeMyPages (Living Tome V6.3 co-authorship)', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    test('collects unique Word Sparks from restored chapter pages only', () => {
        const empty = deriveStoryChapterProgress(GOLDEN_STORY_CHAPTER, { restoredCount: 0 });
        expect(collectChapterWordSparks(empty)).toEqual([]);

        const partial = deriveStoryChapterProgress(GOLDEN_STORY_CHAPTER, { restoredCount: 2 });
        const sparks = collectChapterWordSparks(partial, 5);
        expect(sparks).toHaveLength(5);
        expect(sparks).toContain('walks');
        expect(sparks).toContain('every morning');
    });

    test('saves, loads, bounds length, isolates seats, and clears on seat reset', () => {
        const saved = saveMyStoryPage(
            GOLDEN_STORY_CHAPTER.packId,
            '  Yesterday Mia visited the hidden garden and saw a silver owl.  ',
            'seat-fox',
            1700000000000
        );
        expect(saved).toEqual({
            ok: true,
            entry: {
                packId: GOLDEN_STORY_CHAPTER.packId,
                text: 'Yesterday Mia visited the hidden garden and saw a silver owl.',
                updatedAt: 1700000000000
            }
        });

        // Strict seat isolation: Default Desk never sees Owl/Fox seat's personal story page.
        expect(loadMyStoryPage(GOLDEN_STORY_CHAPTER.packId, DEFAULT_SEAT_ID)).toBeNull();
        expect(loadMyStoryPage(GOLDEN_STORY_CHAPTER.packId, 'seat-fox')?.text).toContain('silver owl');

        // Clearing the seat wipes its co-authored pages too.
        clearLearnerStorageForSeat('seat-fox');
        expect(loadMyStoryPage(GOLDEN_STORY_CHAPTER.packId, 'seat-fox')).toBeNull();

        // Bounds overly long text cleanly.
        const longSaved = saveMyStoryPage(GOLDEN_STORY_CHAPTER.packId, 'a'.repeat(500), DEFAULT_SEAT_ID);
        expect(longSaved.ok && longSaved.entry.text.length).toBe(MAX_MY_PAGE_CHARS);

        clearMyStoryPage(GOLDEN_STORY_CHAPTER.packId, DEFAULT_SEAT_ID);
        expect(loadMyStoryPage(GOLDEN_STORY_CHAPTER.packId, DEFAULT_SEAT_ID)).toBeNull();
    });

    test('refuses empty text and personal contact details (email / phone)', () => {
        expect(saveMyStoryPage(GOLDEN_STORY_CHAPTER.packId, '   ')).toEqual({ ok: false, reason: 'empty' });
        expect(saveMyStoryPage(GOLDEN_STORY_CHAPTER.packId, 'Email me at kid@example.com')).toEqual({ ok: false, reason: 'pii' });
        expect(saveMyStoryPage(GOLDEN_STORY_CHAPTER.packId, 'Call 555-123-4567 tonight')).toEqual({ ok: false, reason: 'pii' });
    });

    test('lists all seat-scoped personal pages and counts woven Word Sparks honestly', () => {
        saveMyStoryPage(GOLDEN_STORY_CHAPTER.packId, 'Every morning Mia walks beside the clock gate.', 'seat-owl', 1700000000001);
        const allOwl = listAllMyStoryPages('seat-owl');
        const allDefault = listAllMyStoryPages(DEFAULT_SEAT_ID);

        expect(Object.keys(allOwl)).toEqual([GOLDEN_STORY_CHAPTER.packId]);
        expect(Object.keys(allDefault)).toEqual([]);

        expect(
            countWovenWordSparks('Every morning Mia walks beside the clock gate.', ['walks', 'every morning', 'visited'])
        ).toBe(2);
        // Word boundary: "walk" inside "sidewalk" does not falsely match "walks".
        expect(countWovenWordSparks('Mia saw a wide sidewalk.', ['walks'])).toBe(0);
    });
});
