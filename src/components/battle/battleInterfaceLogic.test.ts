import {
    formatBattleResultExplanation,
    formatMasteryStateLabel,
    resolveVoiceAnswerIndex,
    shouldAutoOpenMentor,
    starterChaptersInSession,
    storybookPackChapterTitle
} from './battleInterfaceLogic';
import { goldenUnitPackMonsters } from '@/lib/data/goldenUnitPack';
import { MOONLIT_OBSERVATORY_PACK, WHISPERING_HARBOR_PACK, WHISPERING_HARBOR_PACK_ID } from '@/lib/data/starterUnitPacks';
import { LANTERN_MARKET_PACK } from '@/lib/data/lanternMarketPack';
import { buildMemoryEchoLaunch } from '@/lib/data/retentionProbeResolver';
import { unitPackToMonsters } from '@/lib/data/unitPack';
import type { LearningEvent } from '@/db/db';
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

    // Pedagogy V3 / Q03: a Memory Echo sitting (like a Daily Warm-Up or a Casebook Counter-Attack) draws
    // reviewed chapter items without registering an active pack. Found by the V3 browser spec: the HUD
    // printed the sitting's banner ("Memory Echo: 2 retention checks ready") as the chapter name.
    describe('a sitting with no active pack is named from its items\' own provenance', () => {
        const NOW = Date.UTC(2026, 11, 16, 8, 0, 0);
        const baseline = (overrides: Partial<LearningEvent> = {}): LearningEvent => ({
            eventType: 'answer',
            source: 'battle',
            timestamp: NOW - 30 * 24 * 60 * 60 * 1000,
            result: 'correct',
            learningObjectiveId: 'past_tense_basic',
            itemFamilyId: 'family_past_regular_visited',
            equivalenceGroup: 'equiv_past_regular_ed',
            contextId: 'golden_past_visited_context_1',
            assessmentRole: 'practice',
            reviewerStatus: 'system-reviewed',
            evidenceStrength: 'independent',
            supportLevel: 1,
            ...overrides
        });

        test('names the one built-in chapter the Memory Echo items come from, bilingually, instead of the banner context', () => {
            const launch = buildMemoryEchoLaunch([baseline()], { now: NOW, activePack: null });
            expect(launch.monsters).toHaveLength(2);
            const input = {
                context: launch.context,
                questions: launch.monsters as Monster[],
                activePack: null,
                fallbackTitle
            };
            expect(launch.context.split('\n')[0]).toBe('Memory Echo: 2 retention checks ready');
            expect(storybookPackChapterTitle({ ...input, language: 'en' })).toBe('Lost Clockwork Library: Past Tense & Story Clues');
            expect(storybookPackChapterTitle({ ...input, language: 'zh' })).toBe('失落的发条图书馆：过去时与故事线索');
        });

        test('a sitting that spans built-in chapters names them by their short titles, each once, in first-seen order', () => {
            const [golden] = goldenUnitPackMonsters();
            const observatory = unitPackToMonsters(MOONLIT_OBSERVATORY_PACK)[0];
            const harbor = unitPackToMonsters(WHISPERING_HARBOR_PACK)[0];
            const lantern = unitPackToMonsters(LANTERN_MARKET_PACK)[0];
            const questions = [observatory, golden, harbor, { ...golden }, lantern] as Monster[];
            expect(starterChaptersInSession(questions).map((meta) => meta.pack.packId)).toEqual([
                'starter-moonlit-observatory',
                'golden-lost-clockwork-library',
                WHISPERING_HARBOR_PACK_ID,
                'starter-lantern-market'
            ]);
            expect(storybookPackChapterTitle({
                context: 'Casebook Counter-Attack: Clock-Thief Gremlin',
                questions,
                activePack: null,
                language: 'en',
                fallbackTitle
            })).toBe('Moonlit Botanical Observatory + Lost Clockwork Library + Harbor of Whispering Maps + Lantern Market of Irregular Verbs');
            expect(storybookPackChapterTitle({
                context: 'Casebook Counter-Attack: Clock-Thief Gremlin',
                questions,
                activePack: null,
                language: 'zh',
                fallbackTitle
            })).toBe('月光植物天文台 + 失落的发条图书馆 + 低语海港地图集 + 不规则动词灯笼集市');
        });

        test('a session that mixes a built-in chapter with an unknown pack keeps its context-line label', () => {
            const [golden] = goldenUnitPackMonsters();
            expect(storybookPackChapterTitle({
                context: 'Unit Pack: My Custom Pack',
                questions: [golden, { ...golden, contentPackId: 'custom-pack', packItemId: 'custom-item' } as Monster],
                activePack: null,
                language: 'en',
                fallbackTitle
            })).toBe('My Custom Pack');
        });

        test('the active pack still wins, and a sitting with no pack items at all still reads the context', () => {
            const [golden] = goldenUnitPackMonsters();
            expect(storybookPackChapterTitle({
                context: 'Memory Echo: 1 retention check ready',
                questions: [golden] as Monster[],
                activePack: { packId: 'golden-lost-clockwork-library', title: 'Teacher Edited Copy' },
                language: 'en',
                fallbackTitle
            })).toBe('Teacher Edited Copy');
            expect(starterChaptersInSession([])).toEqual([]);
            expect(storybookPackChapterTitle({ context: 'SRS Review', questions: [], activePack: null, language: 'en', fallbackTitle })).toBe('SRS Review');
        });
    });
});
