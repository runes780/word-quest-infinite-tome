'use client';

/**
 * Evidence summary cards for the Mission Report (extracted from `MissionReport.tsx`, Pedagogy & Mastery V3 / Q09).
 * Each card is a pure function of its props and renders nothing when it has no evidence to show, so the
 * shell only passes session summaries in. Markup, copy and ARIA attributes are unchanged.
 *
 * Everything here is support evidence for the learner and their guardian, never a final learner judgment;
 * the copy says so, and no card writes anything back.
 */

import { Brain, Layers, Sparkles, Target } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Language } from '@/store/settingsStore';
import type { CalibrationSummary } from '@/lib/data/metacognitiveCalibration';
import type { ScaffoldFadingSummary } from '@/lib/data/adaptiveScaffolding';
import type { LearningProgressRewardSummary } from '@/lib/data/learningProgressRewards';
import type { SessionLearningClosure } from '@/lib/data/sessionLearningClosure';
import { evidenceStateLabel, type LearningClosure } from './missionReportLogic';
import { ReportMetricTile } from './ReportMetricTile';

/** XP and gold come only from traceable learning evidence; this card shows which evidence paid out. */
export function ProgressRewardsCard({
    summary,
    language
}: {
    summary: LearningProgressRewardSummary;
    language: Language;
}) {
    if (summary.countedRewards <= 0) return null;
    return (
        <div className="mb-8 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-left">
            <div className="flex items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                    <Sparkles className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-black text-foreground">
                            {language === 'zh' ? '学习进步奖励' : 'Learning Progress Rewards'}
                        </p>
                        <span className="rounded-full bg-background/70 px-2 py-1 text-xs font-black text-emerald-700 dark:text-emerald-300">
                            +{summary.totalXp} XP · +{summary.totalGold} Gold
                        </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <ReportMetricTile
                            label={language === 'zh' ? '进步证据' : 'Evidence'}
                            value={summary.countedRewards}
                        />
                        <ReportMetricTile
                            label={language === 'zh' ? '错因修复' : 'Repairs'}
                            value={summary.byKind['repair-success']}
                        />
                        <ReportMetricTile
                            label={language === 'zh' ? '到期提取' : 'Due recall'}
                            value={summary.byKind['delayed-recall']}
                        />
                        <ReportMetricTile
                            label={language === 'zh' ? '迁移成功' : 'Transfer'}
                            value={summary.byKind['transfer-success']}
                        />
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                        {language === 'zh'
                            ? `XP 与金币来自可回溯的学习证据；分数和连击只保留战斗反馈。${summary.protectedAttempts > 0 ? `另有 ${summary.protectedAttempts} 次重复或超限练习已记录但未重复发奖。` : ''}`
                            : `XP and gold come from traceable learning evidence; score and combo remain battle feedback only.${summary.protectedAttempts > 0 ? ` ${summary.protectedAttempts} repeated or capped attempts were recorded without another payout.` : ''}`}
                    </p>
                </div>
            </div>
        </div>
    );
}

/** Supported vs independent attempts this session. Transfer misses guide the next support step; they are not verdicts. */
export function ScaffoldFadingCard({
    summary,
    language
}: {
    summary: ScaffoldFadingSummary;
    language: Language;
}) {
    if (summary.answerCount <= 0) return null;
    return (
        <div className="mb-8 rounded-2xl border border-violet-500/25 bg-violet-500/10 p-5 text-left">
            <div className="flex items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-300">
                    <Layers className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-black text-foreground">
                        {language === 'zh' ? '支架淡出与迁移证据' : 'Support Fading & Transfer Evidence'}
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <ReportMetricTile
                            label={language === 'zh' ? '带支架练习' : 'Supported'}
                            value={summary.supportedAttempts}
                        />
                        <ReportMetricTile
                            label={language === 'zh' ? '独立提取' : 'Independent'}
                            value={summary.independentAttempts}
                        />
                        <ReportMetricTile
                            label={language === 'zh' ? '提示使用' : 'Hints used'}
                            value={summary.hintUsedAnswers}
                        />
                        <ReportMetricTile
                            label={language === 'zh' ? '迁移证据' : 'Transfer'}
                            value={`${summary.transferCorrect}/${summary.transferAttempts}`}
                        />
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                        {language === 'zh'
                            ? `本轮淡出 ${summary.fadedSteps} 次、补救 ${summary.repairSteps} 次。迁移失败只用于安排下一步支持，不作为能力定论。`
                            : `${summary.fadedSteps} fade step(s) and ${summary.repairSteps} repair step(s) this run. Transfer misses only guide the next support step; they are not ability verdicts.`}
                    </p>
                </div>
            </div>
        </div>
    );
}

function ClosureTile({ title, value, detail }: { title: string; value: string; detail: string }) {
    return (
        <div className="rounded-2xl border border-border/60 bg-background/40 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{title}</p>
            <p className="mt-2 text-sm font-black text-foreground">{value}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{detail}</p>
        </div>
    );
}

/** Strongest observation, current bottleneck and next practice, each scoped to this encounter only. */
export function SessionClosureTiles({ closure, language }: { closure: LearningClosure; language: Language }) {
    return (
        <div className="mb-8 grid gap-3 text-left md:grid-cols-3">
            <ClosureTile
                title={language === 'zh' ? '本轮最佳观察' : 'Strongest Observation'}
                value={closure.mastered}
                detail={closure.masteredDetail}
            />
            <ClosureTile
                title={language === 'zh' ? '当前瓶颈' : 'Current Bottleneck'}
                value={closure.bottleneck}
                detail={closure.bottleneckDetail}
            />
            <ClosureTile
                title={language === 'zh' ? '下一次练习' : 'Next Practice'}
                value={closure.nextAction}
                detail={closure.nextActionDetail}
            />
        </div>
    );
}

/** Per-objective evidence rows (state, detail and the next action) for the learner's own review. */
export function LearningEvidenceSnapshotCard({
    closure,
    language
}: {
    closure: SessionLearningClosure;
    language: Language;
}) {
    if (closure.objectiveEvidence.length === 0) return null;
    return (
        <div className="mb-8 rounded-2xl border border-primary/20 bg-primary/10 p-5 text-left">
            <div className="mb-4 flex items-center gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
                    <Target className="h-5 w-5" />
                </div>
                <div>
                    <p className="text-sm font-black text-foreground">
                        {language === 'zh' ? '本轮证据快照' : 'Learning Evidence Snapshot'}
                    </p>
                    <p className="text-xs font-semibold text-muted-foreground">
                        {closure.headline}
                    </p>
                </div>
            </div>
            <div className="space-y-3">
                {closure.objectiveEvidence.map((row) => (
                    <div key={row.objectiveId} className="rounded-xl border border-border/60 bg-background/50 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <p className="text-sm font-black text-foreground">{row.title}</p>
                                <p className="mt-1 text-xs text-muted-foreground">{row.detail}</p>
                            </div>
                            <span className={cn(
                                'rounded-full px-3 py-1 text-xs font-black',
                                row.state === 'needs-repair'
                                    ? 'bg-destructive/10 text-destructive'
                                    : row.state === 'transfer-ready'
                                        ? 'bg-emerald-500/10 text-emerald-500'
                                        : 'bg-secondary text-muted-foreground'
                            )}>
                                {evidenceStateLabel(row.state, language)}
                            </span>
                        </div>
                        <p className="mt-3 text-xs font-semibold text-primary">{row.nextAction}</p>
                    </div>
                ))}
            </div>
            <p className="mt-4 text-xs font-semibold text-muted-foreground">
                {closure.followUp}
            </p>
        </div>
    );
}

/** Optional self-ratings. They only help pick review priorities; they never touch mastery or final judgments. */
export function CalibrationSummaryCard({
    summary,
    language
}: {
    summary: CalibrationSummary;
    language: Language;
}) {
    if (summary.ratedAnswers <= 0) return null;
    return (
        <div className="mb-8 rounded-2xl border border-blue-500/25 bg-blue-500/10 p-5 text-left">
            <div className="flex items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-300">
                    <Brain className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-black text-foreground">
                            {language === 'zh' ? '把握度校准摘要' : 'Confidence Calibration Summary'}
                        </p>
                        <span className="rounded-full bg-background/70 px-2 py-1 text-xs font-bold text-blue-700 dark:text-blue-300">
                            {language === 'zh'
                                ? `${summary.ratedAnswers} 次可选自评`
                                : `${summary.ratedAnswers} optional ratings`}
                        </span>
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        <div className="rounded-xl border border-border/60 bg-background/50 p-3">
                            <p className="text-xs font-semibold text-muted-foreground">
                                {language === 'zh' ? '高把握错误' : 'High-confidence errors'}
                            </p>
                            <p className="mt-1 text-xl font-black text-foreground">{summary.highConfidenceErrors}</p>
                        </div>
                        <div className="rounded-xl border border-border/60 bg-background/50 p-3">
                            <p className="text-xs font-semibold text-muted-foreground">
                                {language === 'zh' ? '低把握正确' : 'Low-confidence correct'}
                            </p>
                            <p className="mt-1 text-xl font-black text-foreground">{summary.lowConfidenceCorrect}</p>
                        </div>
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                        {language === 'zh'
                            ? '这些信号只帮助选择复盘重点，不参与掌握度或最终评价。'
                            : 'These signals only help prioritize review; they do not affect mastery or final judgments.'}
                    </p>
                </div>
            </div>
        </div>
    );
}
