import type { MasteryState } from '@/db/db';
import type { Monster, MonsterDifficulty } from '@/store/gameStore';
import type { Language } from '@/store/settingsStore';
import { getStarterPackMeta, type StarterPackMeta } from '@/lib/data/starterUnitPacks';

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

/** Pack provenance as it rides on pack monsters at runtime (not part of the base `Monster` type). */
type PackProvenance = { packId?: string; contentPackId?: string };

/**
 * The built-in chapters the session's own items were born from, in first-seen order, each once.
 *
 * A Memory Echo sitting (Pedagogy V3 / Q03), a Daily Warm-Up, and a Casebook Counter-Attack all
 * draw reviewed chapter items without registering an active pack, so the items' provenance is the
 * only honest record of which chapter's pages the sitting restores. Never trusts a pack id the
 * built-in registry does not know: an imported `.wqpack.json` keeps its context-line label below.
 */
export function starterChaptersInSession(questions: ReadonlyArray<Monster>): StarterPackMeta[] {
    const chapters: StarterPackMeta[] = [];
    const seen = new Set<string>();
    for (const question of questions) {
        const provenance = question as Monster & PackProvenance;
        const meta = getStarterPackMeta(provenance.contentPackId) ?? getStarterPackMeta(provenance.packId);
        if (!meta || seen.has(meta.pack.packId)) continue;
        seen.add(meta.pack.packId);
        chapters.push(meta);
    }
    return chapters;
}

/**
 * The chapter label for the Storybook Pack Restoration HUD. The active pack's bilingual
 * title wins when its items are actually in the session. Otherwise, when every chapter the items
 * come from is a built-in one, that chapter is named from the items' own provenance: one chapter
 * by its full bilingual title, several by their short titles joined with ` + `. Only when neither
 * applies is the first line of the session context used without its `Unit Pack:` prefix. Never
 * returns an empty string.
 */
/**
 * True when the current question belongs to a Bridge Track (lower-secondary CEFR A2 -> B1)
 * built-in chapter. Used to offer English-first diagnostic coaching with an optional Chinese peek.
 */
export function isBridgeTrackQuestion(
    question: Monster | undefined,
    activePackId?: string | null
): boolean {
    if (!question) return false;
    const provenance = question as Monster & PackProvenance;
    const meta = getStarterPackMeta(provenance.contentPackId)
        ?? getStarterPackMeta(provenance.packId)
        ?? getStarterPackMeta(activePackId);
    return meta?.track === 'bridge';
}

export function storybookPackChapterTitle({
    context,
    questions,
    activePack,
    language,
    fallbackTitle
}: StorybookPackChapterTitleInput): string {
    const packIdsInSession = new Set<string>();
    for (const question of questions) {
        const provenance = question as Monster & PackProvenance;
        if (provenance.packId) packIdsInSession.add(provenance.packId);
        if (provenance.contentPackId) packIdsInSession.add(provenance.contentPackId);
    }
    if (activePack && packIdsInSession.has(activePack.packId)) {
        return language === 'zh' && activePack.titleZh?.trim() ? activePack.titleZh.trim() : activePack.title.trim();
    }
    const chapters = starterChaptersInSession(questions);
    // Only a sitting drawn purely from built-in chapters is named from provenance: a session that
    // mixes in an unknown pack keeps its context-line label rather than a partial chapter name.
    const onlyBuiltInChapters = chapters.length > 0 && Array.from(packIdsInSession)
        .every((packId) => chapters.some((meta) => meta.pack.packId === packId));
    if (onlyBuiltInChapters) {
        if (chapters.length === 1) {
            const [chapter] = chapters;
            return language === 'zh' && chapter.pack.titleZh?.trim() ? chapter.pack.titleZh.trim() : chapter.pack.title.trim();
        }
        return chapters
            .map((chapter) => (language === 'zh' ? chapter.shortTitleZh : chapter.shortTitle).trim())
            .join(' + ');
    }
    const firstLine = (context ?? '').split('\n')[0].trim().replace(/^Unit Pack:\s*/i, '');
    return firstLine || fallbackTitle;
}
