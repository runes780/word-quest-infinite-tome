'use client';

/**
 * "Today's Learning Path" panel (extracted from `InputSection.tsx`, Pedagogy V2 / P14): a purely
 * presentational view of the local daily practice plan. The plan itself is computed elsewhere;
 * this module only renders it and forwards the learner's route choices.
 *
 * Quiet presentation (True Montessori Kid Focus Desk): with `quiet`, the panel folds down to the two
 * things the calm desk promises and its cold-start contracts pin — the "Today's Learning Path" name and
 * one >= 44px "Start Evidence Expedition" button (still the same `onStart`, still disabled only while
 * the plan loads) — and shows none of the researcher's view: no step list, no support-level chips, no
 * objective or minute counters, no Refresh / SRS Review / Daily Challenge buttons, no evidence copy.
 * An honest error still shows, because a local read that did not work must never be hidden from a learner.
 */

import { useId } from 'react';
import { Brain, Clock, PlayCircle, RefreshCw, Route, Target, Trophy } from 'lucide-react';
import type { PracticePlan } from '@/lib/data/dailyPracticePlan';
import {
    objectiveTitle,
    practicePlanStepRationale,
    practicePlanStepTitle,
    supportLevelLabel
} from '@/lib/data/learningObjectives';

export function PracticePlanPanel({
    plan,
    isLoading,
    error,
    language,
    onStart,
    onRefresh,
    onOpenSrs,
    onOpenDaily,
    quiet = false
}: {
    plan: PracticePlan | null;
    isLoading: boolean;
    error: string;
    language: 'en' | 'zh';
    onStart: () => void;
    onRefresh: () => void;
    onOpenSrs: () => void;
    onOpenDaily: () => void;
    /** Calm Kid Focus Desk presentation: the expedition invitation only, with none of the researcher's view. */
    quiet?: boolean;
}) {
    const primary = plan?.steps[0];
    const isZh = language === 'zh';
    const headingId = useId();
    const heading = isZh ? '今日学习路径' : 'Today\'s Learning Path';
    const startLabel = isZh ? '开始证据远征' : 'Start Evidence Expedition';

    if (quiet) {
        return (
            <section
                aria-labelledby={headingId}
                data-testid="practice-plan-quiet"
                data-quiet="true"
                className="mb-5 min-w-0 max-w-full"
            >
                <h2
                    id={headingId}
                    lang={isZh ? 'zh-CN' : 'en'}
                    className="text-xs font-black uppercase tracking-[0.14em] text-primary"
                >
                    {heading}
                </h2>
                <button
                    type="button"
                    onClick={onStart}
                    disabled={isLoading}
                    data-testid="start-evidence-expedition"
                    className="mt-2 inline-flex min-h-[44px] min-w-0 max-w-full items-center gap-2 rounded-xl border-2 border-border bg-background/70 px-4 py-2.5 text-sm font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-60"
                >
                    <PlayCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span lang={isZh ? 'zh-CN' : 'en'} className="min-w-0 break-words">{startLabel}</span>
                </button>
                {error && (
                    <p
                        role="alert"
                        lang={isZh ? 'zh-CN' : 'en'}
                        className="mt-2 min-w-0 break-words text-xs font-semibold leading-relaxed text-amber-800 dark:text-amber-200"
                    >
                        {error}
                    </p>
                )}
            </section>
        );
    }

    return (
        <section
            className="mb-5 rounded-3xl border border-primary/20 bg-card/75 p-5 shadow-soft backdrop-blur-sm"
        >
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex gap-3">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary">
                        <Route className="h-6 w-6" />
                    </div>
                    <div>
                        <h2 className="text-xl font-black text-foreground">
                            {heading}
                        </h2>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs font-semibold text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5" />
                                {plan ? `${plan.estimatedMinutes} min` : '-- min'}
                            </span>
                            {primary && (
                                <span className="inline-flex items-center gap-1">
                                    <Target className="h-3.5 w-3.5" />
                                    {objectiveTitle(primary.objectiveId, language)}
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={onRefresh}
                        disabled={isLoading || !plan || plan.steps.length === 0}
                        className="grid h-11 w-11 place-items-center rounded-xl border border-border text-muted-foreground hover:bg-secondary disabled:opacity-50"
                        aria-label={isZh ? '刷新今日计划' : 'Refresh practice plan'}
                    >
                        <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                        type="button"
                        onClick={onStart}
                        disabled={isLoading}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                    >
                        <PlayCircle className="h-4 w-4" />
                        {startLabel}
                    </button>
                </div>
            </div>

            {error && (
                <div role="alert" aria-live="assertive" className="mb-3 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
                    {error}
                </div>
            )}

            <div className="space-y-2" aria-live="polite" aria-busy={isLoading}>
                {(plan?.steps || []).slice(0, 3).map((step, index) => (
                    <div key={step.id} className="flex items-start gap-3 rounded-2xl border border-border/60 bg-background/40 p-3">
                        <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-black text-primary">
                            {index + 1}
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-sm font-bold text-foreground">
                                    {step.assessmentRole === 'delayed-probe'
                                        ? (isZh ? `延迟回忆：${objectiveTitle(step.objectiveId, language)}` : `Retention check: ${objectiveTitle(step.objectiveId, language)}`)
                                        : practicePlanStepTitle(step.type, step.objectiveId, language)}
                                </p>
                                <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                                    {step.assessmentRole === 'delayed-probe'
                                        ? (step.probeStage === 'day-7' ? (isZh ? '7天保持' : '7-day retention') : (isZh ? '24小时保持' : '24-hour retention'))
                                        : step.type === 'transfer'
                                            ? (isZh ? '新语境迁移' : 'new-context transfer')
                                            : supportLevelLabel(step.supportLevel, language)}
                                </span>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                {step.assessmentRole === 'delayed-probe'
                                    ? (isZh ? '先独立作答，提交后才显示反馈；答错会进入支架修复，并在至少一天后重测。' : 'Answer independently before feedback. A miss routes to supported repair and a retry at least one day later.')
                                    : practicePlanStepRationale(step.type, language)}
                            </p>
                            {step.evidence[0] && (
                                <p className="mt-2 text-[11px] font-semibold text-primary/80">
                                    {step.evidence[0].label}: {step.evidence[0].value}
                                </p>
                            )}
                        </div>
                    </div>
                ))}
                {!plan && (
                    <div className="rounded-2xl border border-border/60 bg-background/40 p-3 text-sm text-muted-foreground">
                        {isLoading
                            ? (isZh ? '正在读取本地学习证据...' : 'Reading local learning evidence...')
                            : (isZh ? '暂无今日计划。' : 'No practice plan loaded.')}
                    </div>
                )}
            </div>

            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                {isZh
                    ? '路径依据本机学习记录生成；你也可以改选复习卡片或每日挑战。'
                    : 'This expedition uses evidence stored on this device. Route choices change support and encounter type, not the meaning of mastery.'}
            </p>

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <button
                    type="button"
                    onClick={onOpenSrs}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-primary/35 bg-primary/10 px-3 py-2 text-sm font-bold text-primary hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                    <Brain className="h-4 w-4" aria-hidden="true" />
                    {isZh ? '复习卡片' : 'SRS Review'}
                </button>
                <button
                    type="button"
                    onClick={onOpenDaily}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm font-bold text-amber-800 hover:bg-amber-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 dark:text-amber-300"
                >
                    <Trophy className="h-4 w-4" aria-hidden="true" />
                    {isZh ? '每日挑战' : 'Daily Challenge'}
                </button>
            </div>
        </section>
    );
}
