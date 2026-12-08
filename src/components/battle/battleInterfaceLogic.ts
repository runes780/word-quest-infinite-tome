import type { MasteryState } from '@/db/db';
import type { Monster, MonsterDifficulty } from '@/store/gameStore';
import type { Language } from '@/store/settingsStore';

export interface MentorTriggerInput {
    nextWrongCount: number;
    health: number;
    difficulty: MonsterDifficulty;
    masteryState?: MasteryState;
    reviewRisk: number;
    repeatedMistakes: number;
}

export interface BattleAnswerResult {
    explanation: string;
    repairQueued?: boolean;
}

export function formatMasteryStateLabel(state: MasteryState, language: Language) {
    if (language === 'zh') {
        return {
            new: '新学',
            learning: '学习中',
            consolidated: '巩固',
            mastered: '精通'
        }[state];
    }

    return {
        new: 'New',
        learning: 'Learning',
        consolidated: 'Consolidated',
        mastered: 'Mastered'
    }[state];
}

export function shouldAutoOpenMentor({
    nextWrongCount,
    health,
    difficulty,
    masteryState,
    reviewRisk,
    repeatedMistakes
}: MentorTriggerInput) {
    const highValueMistake = difficulty === 'hard' ||
        reviewRisk >= 1.5 ||
        repeatedMistakes >= 2 ||
        masteryState === 'new';

    return nextWrongCount >= 3 || health <= 1 || highValueMistake;
}

export function formatBattleResultExplanation(result: BattleAnswerResult, language: Language) {
    if (!result.repairQueued) return result.explanation;

    const repairMessage = language === 'zh'
        ? '下一题已自动加入同一逻辑的修复练习，先补错因再继续。'
        : 'A same-pattern repair question has been added next, so you can fix the mistake before moving on.';

    return `${result.explanation}\n\n${repairMessage}`;
}

export function resolveVoiceAnswerIndex({
    options,
    correctIndex,
    correct,
    spokenText
}: {
    options: string[];
    correctIndex: number;
    correct: boolean;
    spokenText: string;
}) {
    if (correct) return correctIndex;

    const normalizedSpeech = spokenText.trim().toLocaleLowerCase();
    const matchedIndex = options.findIndex((option) => {
        const normalizedOption = option.trim().toLocaleLowerCase();
        return normalizedOption.includes(normalizedSpeech) || normalizedSpeech.includes(normalizedOption);
    });

    return matchedIndex >= 0 ? matchedIndex : 0;
}

export interface StorybookPackChapterTitleInput {
    /** The session context passed to `startGame` (e.g. `Unit Pack: Lost Clockwork Library…`). */
    context: string;
    /**
     * Session questions. Pack provenance (`packId` / `contentPackId`) rides on pack monsters at
     * runtime but is not part of the base `Monster` type, so it is read defensively here.
     */
    questions: ReadonlyArray<Monster>;
    /** The pack currently registered as active, when its items are the ones on screen. */
    activePack: { packId: string; title: string; titleZh?: string } | null;
    language: Language;
    /** Shown when neither the active pack nor the context names a chapter. */
    fallbackTitle: string;
}

/**
 * The chapter label for the Storybook Pack Restoration HUD. The active pack's bilingual
 * title wins when its items are actually in the session; otherwise the first line of the
 * session context is used without its `Unit Pack:` prefix. Never returns an empty string.
 */
export function storybookPackChapterTitle({
    context,
    questions,
    activePack,
    language,
    fallbackTitle
}: StorybookPackChapterTitleInput): string {
    const packIdsInSession = new Set<string>();
    for (const question of questions) {
        const provenance = question as Monster & { packId?: string; contentPackId?: string };
        if (provenance.packId) packIdsInSession.add(provenance.packId);
        if (provenance.contentPackId) packIdsInSession.add(provenance.contentPackId);
    }
    if (activePack && packIdsInSession.has(activePack.packId)) {
        return language === 'zh' && activePack.titleZh?.trim() ? activePack.titleZh.trim() : activePack.title.trim();
    }
    const firstLine = (context ?? '').split('\n')[0].trim().replace(/^Unit Pack:\s*/i, '');
    return firstLine || fallbackTitle;
}
