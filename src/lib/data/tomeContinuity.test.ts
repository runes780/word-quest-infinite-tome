import { buildTomeContinuation } from './tomeContinuity';
import { STARTER_UNIT_PACKS } from './starterUnitPacks';
import type { LearningEvent } from '@/db/db';
import type { MemoryEchoLaunch } from './retentionProbeResolver';

function answerEvent(itemFamilyId: string, contextId?: string): LearningEvent {
    return {
        timestamp: Date.UTC(2026, 11, 20),
        eventType: 'answer',
        source: 'battle',
        result: 'correct',
        skillTag: 'past_tense:regular',
        learningObjectiveId: 'past_tense_basic',
        itemFamilyId,
        ...(contextId ? { contextId } : {})
    };
}

describe('buildTomeContinuation (Living Tome V6.1)', () => {
    test('welcomes a fresh learner cleanly into Chapter 1 with zero jargon', () => {
        const suggestion = buildTomeContinuation({ events: [], memoryEcho: null });

        expect(suggestion.kind).toBe('story-chapter');
        expect(suggestion.chapter.chapterNumber).toBe(1);
        expect(suggestion.sceneId).toBe('clock-gate');
        expect(suggestion.chaptersStartedCount).toBe(0);
        expect(suggestion.totalChapters).toBe(6);
        expect(suggestion.ctaLabel.en).toBe('Open Chapter 1');
        expect(suggestion.ctaLabel.zh).toBe('翻开第 1 章');
    });

    test('advances to Chapter 2 once Chapter 1 has at least 3 distinct practice families touched', () => {
        const ch1Items = STARTER_UNIT_PACKS[0].pack.items
            .filter((item) => item.assessmentRole === 'practice')
            .slice(0, 3);

        const suggestion = buildTomeContinuation({
            events: ch1Items.map((item) => answerEvent(item.itemFamilyId, item.contextId)),
            memoryEcho: null
        });

        expect(suggestion.kind).toBe('story-chapter');
        expect(suggestion.chapter.chapterNumber).toBe(2);
        expect(suggestion.sceneId).toBe('moonlit-dome');
        expect(suggestion.chaptersStartedCount).toBe(1);
    });

    test('prioritizes due Memory Echoes as a calm mist-lifting invitation', () => {
        const mockLaunch: MemoryEchoLaunch = {
            monsters: [{
                id: 1,
                type: 'grammar',
                question: 'Yesterday, Leo ___ (visit) the museum.',
                options: ['visited', 'visits', 'visit', 'visiting'],
                correct_index: 0,
                explanation: 'Past tense.',
                skillTag: 'past_tense:regular',
                difficulty: 'medium',
                questionMode: 'choice',
                correctAnswer: 'visited',
                contentPackId: STARTER_UNIT_PACKS[0].pack.packId
            } as MemoryEchoLaunch['monsters'][number]],
            context: 'Memory Echo · 24h',
            dueCount: 1,
            unresolvedCount: 0,
            stages: ['day-1'],
            objectiveIds: ['past_tense_basic']
        };

        const suggestion = buildTomeContinuation({ events: [], memoryEcho: mockLaunch });
        expect(suggestion.kind).toBe('memory-echo');
        expect(suggestion.ctaLabel.en).toBe('Lift Mist (1 Page)');
        expect(suggestion.ctaLabel.zh).toBe('驱散薄雾（1 页）');
        expect(suggestion.lumiLine.en).toContain('gentle mist');
    });

    test('once all 6 chapters are explored, invites a calm adaptive revisit of the chapter with unresolved mist or oldest visit', () => {
        const events: LearningEvent[] = [];
        STARTER_UNIT_PACKS.forEach((meta, chapterIdx) => {
            const practice = meta.pack.items.filter((item) => item.assessmentRole === 'practice');
            const distinctFamilies = Array.from(new Set(practice.map((item) => item.itemFamilyId))).slice(0, 3);
            distinctFamilies.forEach((familyId, idx) => {
                const item = practice.find((candidate) => candidate.itemFamilyId === familyId)!;
                events.push({
                    timestamp: Date.UTC(2026, 11, 10 + chapterIdx, idx),
                    eventType: 'answer',
                    source: 'battle',
                    // Chapter 3 has an unresolved wrong answer; others are clean independent successes.
                    result: chapterIdx === 2 && idx === 0 ? 'wrong' : 'correct',
                    evidenceStrength: chapterIdx === 2 && idx === 0 ? 'supported' : 'independent',
                    skillTag: item.skillTag,
                    learningObjectiveId: item.learningObjectiveId,
                    itemFamilyId: item.itemFamilyId,
                    contextId: item.contextId
                });
            });
        });

        const suggestion = buildTomeContinuation({ events, memoryEcho: null });
        expect(suggestion.kind).toBe('story-chapter');
        expect(suggestion.chaptersStartedCount).toBe(6);
        expect(suggestion.chapter.chapterNumber).toBe(3);
        expect(suggestion.ctaLabel.en).toBe('Revisit Chapter 3');
        expect(suggestion.ctaLabel.zh).toBe('重访第 3 章');
        expect(suggestion.libraryProgress.totalStoryPages).toBe(30);
    });
});
