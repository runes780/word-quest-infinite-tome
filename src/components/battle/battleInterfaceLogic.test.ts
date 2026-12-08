import {
    formatBattleResultExplanation,
    formatMasteryStateLabel,
    resolveVoiceAnswerIndex,
    shouldAutoOpenMentor,
    storybookPackChapterTitle
} from './battleInterfaceLogic';
import { goldenUnitPackMonsters } from '@/lib/data/goldenUnitPack';
import type { Monster } from '@/store/gameStore';

describe('battle interface orchestration rules', () => {
    test('opens mentor support for repeated, risky, hard, new-skill, or low-health mistakes', () => {
        const baseline = {
            nextWrongCount: 1,
            health: 3,
            difficulty: 'medium' as const,
            masteryState: 'learning' as const,
            reviewRisk: 0,
            repeatedMistakes: 0
        };

        expect(shouldAutoOpenMentor(baseline)).toBe(false);
        expect(shouldAutoOpenMentor({ ...baseline, nextWrongCount: 3 })).toBe(true);
        expect(shouldAutoOpenMentor({ ...baseline, health: 1 })).toBe(true);
        expect(shouldAutoOpenMentor({ ...baseline, difficulty: 'hard' })).toBe(true);
        expect(shouldAutoOpenMentor({ ...baseline, masteryState: 'new' })).toBe(true);
        expect(shouldAutoOpenMentor({ ...baseline, reviewRisk: 1.5 })).toBe(true);
        expect(shouldAutoOpenMentor({ ...baseline, repeatedMistakes: 2 })).toBe(true);
    });

    test('keeps immediate-repair messaging explicit in both supported languages', () => {
        const result = { explanation: 'Review the evidence.', repairQueued: true };

        expect(formatBattleResultExplanation(result, 'en')).toContain('same-pattern repair question');
        expect(formatBattleResultExplanation(result, 'zh')).toContain('修复练习');
        expect(formatBattleResultExplanation({ explanation: 'Plain explanation.' }, 'en')).toBe('Plain explanation.');
    });

    test('resolves voice answers without changing the authoritative correctness result', () => {
        const input = {
            options: ['Apple', 'Banana', 'Orange', 'Pear'],
            correctIndex: 0,
            spokenText: 'I said banana'
        };

        expect(resolveVoiceAnswerIndex({ ...input, correct: true })).toBe(0);
        expect(resolveVoiceAnswerIndex({ ...input, correct: false })).toBe(1);
        expect(resolveVoiceAnswerIndex({ ...input, correct: false, spokenText: 'unknown' })).toBe(0);
    });

    test('formats mastery states for learner-facing notifications', () => {
        expect(formatMasteryStateLabel('consolidated', 'en')).toBe('Consolidated');
        expect(formatMasteryStateLabel('mastered', 'zh')).toBe('精通');
    });
});

describe('storybookPackChapterTitle', () => {
    const activePack = {
        packId: 'golden-lost-clockwork-library',
        title: 'Lost Clockwork Library: Past Tense & Story Clues',
        titleZh: '失落的发条图书馆：过去时与故事线索'
    };
    const packQuestion: Monster = goldenUnitPackMonsters()[0];
    const fallbackTitle = 'Storybook Pack';

    test("uses the active pack's bilingual title when its items are in the session", () => {
        expect((packQuestion as { contentPackId?: string }).contentPackId).toBe(activePack.packId);
        const input = {
            context: 'Unit Pack: Lost Clockwork Library: Past Tense & Story Clues',
            questions: [packQuestion] as const,
            activePack,
            fallbackTitle
        };
        expect(storybookPackChapterTitle({ ...input, language: 'en' })).toBe('Lost Clockwork Library: Past Tense & Story Clues');
        expect(storybookPackChapterTitle({ ...input, language: 'zh' })).toBe('失落的发条图书馆：过去时与故事线索');
    });

    test('falls back to the Chinese-less pack title in zh when the pack has no Chinese title', () => {
        expect(storybookPackChapterTitle({
            context: 'Unit Pack: Tiny Pack',
            questions: [{ ...packQuestion, contentPackId: 'tiny-pack' } as Monster],
            activePack: { packId: 'tiny-pack', title: 'Tiny Pack' },
            language: 'zh',
            fallbackTitle
        })).toBe('Tiny Pack');
    });

    test('honours an explicit packId on a question, the way a teacher pack launch path would set it', () => {
        expect(storybookPackChapterTitle({
            context: 'Custom Mission',
            questions: [{ ...packQuestion, contentPackId: undefined, packId: 'tiny-pack' } as Monster & { packId: string }],
            activePack: { packId: 'tiny-pack', title: 'Tiny Pack' },
            language: 'en',
            fallbackTitle
        })).toBe('Tiny Pack');
    });

    test('ignores an active pack whose items are not the ones on screen and reads the context instead', () => {
        expect(storybookPackChapterTitle({
            context: 'Unit Pack: E2E Storybook Pack\nSecond line is ignored',
            questions: [{ ...packQuestion, contentPackId: 'e2e-storybook-pack' } as Monster],
            activePack,
            language: 'en',
            fallbackTitle
        })).toBe('E2E Storybook Pack');
    });

    test('never returns an empty string', () => {
        expect(storybookPackChapterTitle({ context: '', questions: [], activePack: null, language: 'en', fallbackTitle })).toBe(fallbackTitle);
        expect(storybookPackChapterTitle({ context: 'Unit Pack: ', questions: [], activePack: null, language: 'en', fallbackTitle })).toBe(fallbackTitle);
    });
});
