import type { LearningEvent } from '@/db/db';
import { GOLDEN_UNIT_PACK } from './goldenUnitPack';
import { STARTER_UNIT_PACKS } from './starterUnitPacks';
import { deriveTomeLibraryProgress } from './tomeLibraryProgress';

const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);

function makePackAnswerEvent(
    packIndex: number,
    practiceIndex: number,
    overrides: Partial<LearningEvent> = {}
): LearningEvent {
    const practice = STARTER_UNIT_PACKS[packIndex].pack.items.filter((item) => item.assessmentRole === 'practice');
    const item = practice[practiceIndex];
    return {
        eventType: 'answer',
        source: 'battle',
        timestamp: NOW - 1000 * (practiceIndex + 1),
        result: 'correct',
        skillTag: item.skillTag,
        learningObjectiveId: item.learningObjectiveId,
        evidenceStrength: 'independent',
        assessmentRole: 'practice',
        itemFamilyId: item.itemFamilyId,
        contextId: item.contextId,
        ...overrides
    };
}

describe('tomeLibraryProgress · Living Tome V6.4', () => {
    it('starts completely calm and unopened on a brand-new desk (0 / 30 pages lit)', () => {
        const progress = deriveTomeLibraryProgress({ events: [], myPages: {} });

        expect(progress.totalChapters).toBe(6);
        expect(progress.totalStoryPages).toBe(30);
        expect(progress.totalLitPages).toBe(0);
        expect(progress.chaptersStarted).toBe(0);
        expect(progress.chaptersFullyLit).toBe(0);
        expect(progress.authoredMyPagesCount).toBe(0);
        expect(progress.chapters.every((chapter) => chapter.status === 'unopened' && !chapter.started)).toBe(true);
    });

    it('attributes events by contextId without bleeding across chapters that share an itemFamilyId', () => {
        const events = [
            makePackAnswerEvent(0, 0),
            makePackAnswerEvent(0, 1)
        ];
        const progress = deriveTomeLibraryProgress({ events });
        const ch1 = progress.byPackId[GOLDEN_UNIT_PACK.packId];
        const ch3 = progress.byPackId[STARTER_UNIT_PACKS[2].pack.packId];

        expect(ch1.started).toBe(true);
        expect(ch1.litPages).toBe(2);
        expect(ch1.status).toBe('in-progress');
        expect(ch3.started).toBe(false);
        expect(ch3.litPages).toBe(0);
        expect(progress.chaptersStarted).toBe(1);
    });

    it('marks a chapter as fully lit at 5/5 pages, detects gentle revisit needs, and counts Page 6 entries', () => {
        const ch1Practice = STARTER_UNIT_PACKS[0].pack.items.filter((item) => item.assessmentRole === 'practice');
        const distinctFamilies = Array.from(new Set(ch1Practice.map((item) => item.itemFamilyId)));
        const events = distinctFamilies.slice(0, 5).map((familyId, idx) => {
            const item = ch1Practice.find((candidate) => candidate.itemFamilyId === familyId)!;
            return {
                eventType: 'answer' as const,
                source: 'battle' as const,
                timestamp: NOW + idx * 1000,
                result: 'correct' as const,
                skillTag: item.skillTag,
                learningObjectiveId: item.learningObjectiveId,
                evidenceStrength: idx === 4 ? ('supported' as const) : ('independent' as const),
                assessmentRole: 'practice' as const,
                itemFamilyId: item.itemFamilyId,
                contextId: item.contextId
            };
        });

        const progress = deriveTomeLibraryProgress({
            events,
            myPages: {
                [GOLDEN_UNIT_PACK.packId]: {
                    packId: GOLDEN_UNIT_PACK.packId,
                    text: 'Yesterday Mia smiled beside the fountain.',
                    updatedAt: NOW
                }
            }
        });

        const ch1 = progress.byPackId[GOLDEN_UNIT_PACK.packId];
        expect(ch1.litPages).toBe(5);
        expect(ch1.status).toBe('lit');
        expect(ch1.hasMyPage).toBe(true);
        expect(ch1.needsGentleRevisit).toBe(true);
        expect(progress.chaptersFullyLit).toBe(1);
        expect(progress.authoredMyPagesCount).toBe(1);
        expect(progress.totalLitPages).toBe(5);
    });
});
