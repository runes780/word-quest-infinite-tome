/**
 * Pure report logic for the Mission Report (extracted from `MissionReport.tsx`, Pedagogy & Mastery V3 / Q09).
 *
 * Every function here is a plain function of its inputs: no React, no DOM, no IndexedDB and no store
 * reads, so the report's numbers and bilingual copy are unit-tested without rendering anything.
 * `../MissionReport.tsx` keeps the store subscriptions, the history/profile effect and the AI request
 * boundary; the cards under `./` only render what these helpers compute.
 *
 * Behaviour and copy are preserved exactly; only the module boundaries moved.
 */
import type { translations } from '@/lib/translations';
import type { Language } from '@/store/settingsStore';
import type { Monster, UserAnswer } from '@/store/gameStore';
import type { MissionSummaryInput } from '@/lib/data/history';
import type { LearningRunState, LearningRunSummary } from '@/lib/data/learningRunEngine';
import type { StoryChapterProgress } from '@/lib/data/storyChapter';
import { formatLearningLabel, objectiveTitle } from '@/lib/data/learningObjectives';
import { deriveStoryChapterProgress, getStoryChapterForPack } from '@/lib/data/storyChapter';

/** The whole bilingual translation table; `ReportStrings` is the active language's half. */
export type ReportTranslations = typeof translations;
export type ReportStrings = ReportTranslations[keyof ReportTranslations];

/** Copy a report card needs when it has inline bilingual strings: the active UI language and its translation table. */
export interface ReportCopy {
    language: Language;
    t: ReportStrings;
}

// ---------------------------------------------------------------------------
// Session evidence shared by the shell and the cards
// ---------------------------------------------------------------------------

export interface SkillStatsSnapshot {
    correct: number;
    total: number;
}

/** One row of the Skill Accuracy breakdown. */
export interface SkillEntry {
    key: string;
    accuracy: number;
    attempts: number;
}

/** Skill rows sorted weakest first (ties keep insertion order), as the breakdown has always listed them. */
export function deriveSkillEntries(skillStats: Record<string, SkillStatsSnapshot>): SkillEntry[] {
    return Object.entries(skillStats)
        .map(([key, stats]) => ({
            key,
            accuracy: stats.total ? stats.correct / stats.total : 0,
            attempts: stats.total
        }))
        .sort((a, b) => a.accuracy - b.accuracy);
}

/** A wrong answer paired with the question it belongs to. */
export interface WrongAnswerDetail {
    answer: UserAnswer;
    question: Monster;
}

/** Pairs every wrong answer with its original question; an answer whose question is gone is skipped. */
export function deriveWrongDetails(
    questions: ReadonlyArray<Monster>,
    answers: ReadonlyArray<UserAnswer>
): WrongAnswerDetail[] {
    const byId = new Map(questions.map((question) => [question.id, question]));
    const details: WrongAnswerDetail[] = [];
    for (const answer of answers) {
        if (answer.isCorrect) continue;
        const question = byId.get(answer.questionId);
        if (question) details.push({ answer, question });
    }
    return details;
}

/** Pack provenance rides on pack monsters at runtime but is not part of the base `Monster` type. */
type PackProvenance = Monster & { packId?: unknown; contentPackId?: unknown };

/**
 * The pack a finished session belonged to: a pack item that was actually answered, else the pack the
 * learner activated. Pure: the shell passes the active pack id in instead of this reading session storage.
 */
export function activeStoryPackId(
    questions: ReadonlyArray<PackProvenance>,
    activePackId?: string | null
): string | undefined {
    for (const question of questions) {
        if (typeof question.packId === 'string' && question.packId) return question.packId;
        if (typeof question.contentPackId === 'string' && question.contentPackId) return question.contentPackId;
    }
    return activePackId ?? undefined;
}

/**
 * Restored Storybook (P07) payoff for a finished session. Purely cosmetic: pages come only from the honest
 * correct-answer count (zero correct = zero pages), and nothing here writes back.
 */
export function deriveStoryProgress({
    questions,
    answers,
    activePackId
}: {
    questions: ReadonlyArray<PackProvenance>;
    answers: ReadonlyArray<Pick<UserAnswer, 'isCorrect'>>;
    activePackId?: string | null;
}): StoryChapterProgress | null {
    if (answers.length === 0) return null;
    const chapter = getStoryChapterForPack(activeStoryPackId(questions, activePackId));
    if (!chapter) return null;
    const restoredCount = answers.filter((answer) => answer.isCorrect).length;
    return deriveStoryChapterProgress(chapter, { restoredCount });
}

/** Short label for an objective's evidence state in the Learning Evidence Snapshot. Unknown states read as practice. */
export function evidenceStateLabel(state: string, language: Language): string {
    if (language === 'zh') {
        return {
            secured: '已稳定',
            'transfer-ready': '可迁移',
            'needs-repair': '需修复',
            practice: '练习中'
        }[state] || '练习中';
    }
    return {
        secured: 'Stable',
        'transfer-ready': 'Transfer ready',
        'needs-repair': 'Needs repair',
        practice: 'Practicing'
    }[state] || 'Practicing';
}

// ---------------------------------------------------------------------------
// Session closure tiles (strongest observation / bottleneck / next practice)
// ---------------------------------------------------------------------------

/** The slice of a `UserAnswer` the closure reads. Structural, so the helper stays store-agnostic. */
export interface ClosureAnswer {
    isCorrect: boolean;
    learningObjectiveId?: string;
    evidenceStrength?: UserAnswer['evidenceStrength'];
    causeTag?: string;
}

export interface LearningClosure {
    mastered: string;
    masteredDetail: string;
    bottleneck: string;
    bottleneckDetail: string;
    nextAction: string;
    nextActionDetail: string;
}

interface ObjectiveClosureRow {
    total: number;
    correct: number;
    transfer: number;
}

function objectiveAccuracy(row: ObjectiveClosureRow): number {
    return row.total > 0 ? row.correct / row.total : 0;
}

/**
 * Three plain-language closure tiles from this session's answers. Every tile describes evidence from
 * this encounter only; none of them is a mastery claim (see the copy: "this is not a mastery claim").
 */
export function buildLearningClosure(answers: ReadonlyArray<ClosureAnswer>, language: Language): LearningClosure {
    const byObjective = new Map<string, ObjectiveClosureRow>();
    const causeCounts = new Map<string, number>();

    answers.forEach((answer) => {
        const objectiveId = answer.learningObjectiveId || 'core';
        const row = byObjective.get(objectiveId) || { total: 0, correct: 0, transfer: 0 };
        row.total += 1;
        row.correct += answer.isCorrect ? 1 : 0;
        // Only reviewed transfer-independent answers count as transfer evidence;
        // a no-hint answer or an unreviewed transfer attempt does not.
        row.transfer += answer.isCorrect && answer.evidenceStrength === 'transfer-independent' ? 1 : 0;
        byObjective.set(objectiveId, row);

        if (!answer.isCorrect && answer.causeTag) {
            causeCounts.set(answer.causeTag, (causeCounts.get(answer.causeTag) || 0) + 1);
        }
    });

    const strongest = Array.from(byObjective.entries())
        .map(([objectiveId, row]) => ({ objectiveId, accuracy: objectiveAccuracy(row), row }))
        .filter((entry) => entry.row.total >= 1)
        .sort((a, b) => b.accuracy - a.accuracy)[0];

    const bottleneck = Array.from(causeCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    const weakest = Array.from(byObjective.entries())
        .map(([objectiveId, row]) => ({ objectiveId, accuracy: objectiveAccuracy(row), row }))
        .sort((a, b) => a.accuracy - b.accuracy)[0];

    const masteredLabel = strongest
        ? objectiveTitle(strongest.objectiveId, language)
        : (language === 'zh' ? '还在收集证据' : 'Collecting evidence');
    const masteredDetail = strongest
        ? (language === 'zh'
            ? `本轮正确率 ${Math.round(strongest.accuracy * 100)}%${strongest.row.transfer > 0 ? ` · 迁移证据 ${strongest.row.transfer}` : ''}；这不是掌握结论。`
            : `${Math.round(strongest.accuracy * 100)}% in this encounter${strongest.row.transfer > 0 ? ` · transfer evidence ${strongest.row.transfer}` : ''}; this is not a mastery claim.`)
        : (language === 'zh' ? '本轮还没有可解释的作答证据。' : 'No interpretable answer evidence yet.');

    const bottleneckLabel = bottleneck
        ? formatLearningLabel(bottleneck[0], language)
        : (weakest ? objectiveTitle(weakest.objectiveId, language) : (language === 'zh' ? '暂无明显瓶颈' : 'No clear bottleneck'));
    const bottleneckDetail = bottleneck
        ? (language === 'zh'
            ? `本轮 ${bottleneck[1]} 次错因信号`
            : `${bottleneck[1]} mistake signal${bottleneck[1] === 1 ? '' : 's'} in this run`)
        : (weakest
            ? (language === 'zh'
                ? `${objectiveTitle(weakest.objectiveId, language)} 正确率 ${Math.round(weakest.accuracy * 100)}%`
                : `${Math.round(weakest.accuracy * 100)}% accuracy on ${objectiveTitle(weakest.objectiveId, language)}`)
            : (language === 'zh' ? '本局没有错因信号。' : 'No mistake cause signal in this run.'));

    const nextObjective = weakest?.objectiveId || strongest?.objectiveId || 'vocab_context_meaning';
    const nextAction = objectiveTitle(nextObjective, language);
    const nextActionDetail = language === 'zh'
        ? '下次先从合适支架开始，再由证据规则决定是否淡出支持或进入迁移。'
        : 'Start with appropriate support; evidence rules decide whether support can fade or transfer is eligible.';

    return {
        mastered: masteredLabel,
        masteredDetail,
        bottleneck: bottleneckLabel,
        bottleneckDetail,
        nextAction,
        nextActionDetail
    };
}

// ---------------------------------------------------------------------------
// Tactical debrief (AI result shape + the offline fallback)
// ---------------------------------------------------------------------------

/** The debrief shape both the AI response and the local fallback produce. */
export interface MissionDebrief {
    mvp_skill: string;
    weakness: string;
    advice: string;
    mistake_analysis?: string;
}

/**
 * Zero-AI fallback shown when the provider fails (error, rate limit, timeout, malformed JSON): the same
 * four fields from this session's skill rows only. Explicitly labelled as a local estimate.
 */
export function buildLocalDebrief(
    skills: ReadonlyArray<SkillEntry>,
    language: Language,
    score: number,
    totalQuestions: number
): MissionDebrief {
    const sorted = [...skills].filter((entry) => entry.attempts > 0).sort((a, b) => b.accuracy - a.accuracy);
    const best = sorted[0];
    const weakest = sorted[sorted.length - 1];
    const overallPercent = totalQuestions > 0 ? Math.round((score / (totalQuestions * 10)) * 100) : 0;

    const formatSkill = (entry?: SkillEntry) => {
        if (!entry) return language === 'zh' ? '暂无数据' : 'N/A';
        const label = formatLearningLabel(entry.key, language);
        const percent = Math.round(entry.accuracy * 100);
        return language === 'zh'
            ? `${label} · 正确率 ${percent}%`
            : `${label} · ${percent}% accuracy`;
    };

    const advice = language === 'zh'
        ? `巩固 ${best ? formatLearningLabel(best.key, language) : '基础技能'}，并针对 ${weakest ? formatLearningLabel(weakest.key, language) : '薄弱点'} 做 2-3 题复习。`
        : `Solidify ${best ? formatLearningLabel(best.key, language) : 'core skills'} and revisit ${weakest ? formatLearningLabel(weakest.key, language) : 'weaker spots'} with a few focused reps.`;

    return {
        mvp_skill: formatSkill(best),
        weakness: formatSkill(weakest),
        advice,
        mistake_analysis: language === 'zh'
            ? `本地估算总正确率约 ${overallPercent}% 。网络恢复后可再次请求 AI 分析。`
            : `Local estimate puts total accuracy near ${overallPercent}%. When the connection stabilizes, rerun the AI analysis for deeper insight.`
    };
}

// ---------------------------------------------------------------------------
// Persistence payloads built from a finished session (written by the shell, computed here)
// ---------------------------------------------------------------------------

export interface MissionHistoryEntry extends MissionSummaryInput {
    totalCorrect: number;
}

/** What `logMissionHistory` receives for a finished session, plus the correct count the profile update needs. */
export function buildMissionHistoryEntry({
    score,
    totalQuestions,
    context,
    skillStats,
    answers
}: {
    score: number;
    totalQuestions: number;
    context?: string | null;
    skillStats: Record<string, SkillStatsSnapshot>;
    answers: ReadonlyArray<Pick<UserAnswer, 'isCorrect'>>;
}): MissionHistoryEntry {
    const totalCorrect = answers.filter((answer) => answer.isCorrect).length;
    return {
        score,
        totalQuestions,
        // First line of the session context, capped at 60 characters; standard missions have a fixed title.
        levelTitle: context?.trim() ? context.trim().split('\n')[0].slice(0, 60) : 'Custom Mission',
        skillStats,
        totalCorrect,
        accuracy: totalQuestions ? totalCorrect / totalQuestions : 0
    };
}

/** Estimated study time credited for a finished standard mission (never below one minute). */
export function missionStudyMinutes(totalQuestions: number): number {
    return Math.max(1, Math.round(totalQuestions * 0.4));
}

/**
 * Per-domain mastery deltas for the player profile. Skills with fewer than two attempts are skipped;
 * a domain's average accuracy maps to +2 (>= 85%), +1 (>= 70%), -1 (<= 40%) or 0. Keys outside
 * `vocab*` / `grammar*` have always been counted as reading, which is kept as-is.
 */
export function calculateMasteryDeltas(skillStats: Record<string, SkillStatsSnapshot>): {
    vocab: number;
    grammar: number;
    reading: number;
} {
    const entries = Object.entries(skillStats).filter(([, value]) => value.total >= 2);
    const byType = {
        vocab: [] as number[],
        grammar: [] as number[],
        reading: [] as number[]
    };

    entries.forEach(([key, value]) => {
        const accuracy = value.correct / value.total;
        if (key.startsWith('vocab')) byType.vocab.push(accuracy);
        else if (key.startsWith('grammar')) byType.grammar.push(accuracy);
        else byType.reading.push(accuracy);
    });

    const toDelta = (accList: number[]) => {
        if (accList.length === 0) return 0;
        const avg = accList.reduce((sum, value) => sum + value, 0) / accList.length;
        if (avg >= 0.85) return 2;
        if (avg >= 0.7) return 1;
        if (avg <= 0.4) return -1;
        return 0;
    };

    return {
        vocab: toDelta(byType.vocab),
        grammar: toDelta(byType.grammar),
        reading: toDelta(byType.reading)
    };
}

// ---------------------------------------------------------------------------
// Evidence Expedition encounter report
// ---------------------------------------------------------------------------

/** Honest counts behind the four encounter metrics. Repairs are immediate-repair answers, whatever their correctness. */
export interface EncounterAnswerCounts {
    total: number;
    correct: number;
    supported: number;
    independent: number;
    repairs: number;
}

export function summarizeEncounterAnswers(answers: ReadonlyArray<UserAnswer>): EncounterAnswerCounts {
    const count = (predicate: (answer: UserAnswer) => boolean) => answers.filter(predicate).length;
    return {
        total: answers.length,
        correct: count((answer) => answer.isCorrect),
        supported: count((answer) => answer.evidenceStrength === 'supported'),
        independent: count((answer) => answer.evidenceStrength === 'independent'),
        repairs: count((answer) => answer.isImmediateRepair || answer.assessmentRole === 'immediate-repair')
    };
}

export interface LearningRunReportInput {
    phase: LearningRunState['phase'];
    summary: Pick<LearningRunSummary, 'boundary'> | null;
    completedNodeIds: ReadonlyArray<unknown>;
    stages: ReadonlyArray<unknown>;
}

export interface LearningRunReportModel {
    /** The run finished all three stages and has a summary to show. */
    complete: boolean;
    /** Evidence is saved and the encounter no longer blocks navigation. */
    canContinue: boolean;
    /** What the single CTA does once evidence is saved. */
    actionLabel: string;
    /** Heading of the report. */
    title: string;
    /** The honest boundary sentence under the heading. */
    description: string;
    /** Route progress text announced via `aria-live` once evidence is saved. */
    routeStatus: string;
}

/** All copy and gating rules of the encounter report, derived from the run phase and whether evidence is saved. */
export function buildLearningRunReportModel({
    run,
    isZh,
    evidenceSaved
}: {
    run: LearningRunReportInput;
    isZh: boolean;
    evidenceSaved: boolean;
}): LearningRunReportModel {
    const complete = run.phase === 'complete' && Boolean(run.summary);
    const actionLabel = complete
        ? (isZh ? '保存证据并结束远征' : 'Save evidence and finish expedition')
        : run.phase === 'strategy'
            ? (isZh ? '选择下一步策略' : 'Choose next strategy')
            : (isZh ? '返回远征地图' : 'Return to expedition map');
    const title = complete
        ? (isZh ? '本次远征完成' : 'Expedition complete')
        : (isZh ? '遭遇完成' : 'Encounter complete');
    const description = complete && run.summary
        ? (isZh
            ? '游戏进度已完成；掌握仍需要跨时间、符合条件的独立、延迟与迁移证据。'
            : run.summary.boundary)
        : (isZh
            ? '本轮作答已在本机记录，用于调整路线；它不会单独证明掌握。'
            : 'This encounter is recorded locally to adapt the route. It does not prove mastery by itself.');
    const routeStatus = !evidenceSaved
        ? (isZh ? '正在保存本地证据…' : 'Saving local evidence…')
        : complete
            ? (isZh ? '三段路线已完成。' : 'All three route stages are complete.')
            : `${run.completedNodeIds.length}/${run.stages.length} ${isZh ? '个遭遇已完成' : 'encounters complete'}`;

    return {
        complete,
        // An encounter in progress keeps the learner on the report until the store moves the run on.
        canContinue: evidenceSaved && run.phase !== 'encounter',
        actionLabel,
        title,
        description,
        routeStatus
    };
}
