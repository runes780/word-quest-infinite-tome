'use client';

/**
 * "What happens next" for the Mission Report (extracted from `MissionReport.tsx`, Pedagogy & Mastery V3 / Q09):
 * the Today's Learning Path banner and the Evidence Expedition encounter report. Both are pure functions of
 * their props: the shell owns the hand-offs (loading the next plan step, returning to the expedition map,
 * finishing the run) and these only render state and forward the click. Markup, copy, the `aria-labelledby`
 * heading, the `aria-live` route status and the `min-h-12` (48px) CTA are unchanged.
 *
 * The encounter report keeps the honest evidence boundary: an encounter is recorded locally to adapt the
 * route and never proves mastery by itself.
 */

import { motion } from 'framer-motion';
import { Flag, PlayCircle, Route, ShieldCheck } from 'lucide-react';
import type { UserAnswer } from '@/store/gameStore';
import type { LearningRunState } from '@/lib/data/learningRunEngine';
import type { PracticePlanRun } from '@/lib/data/practicePlanRunner';
import {
    currentPracticePlanStep,
    isPracticePlanComplete,
    practicePlanProgressText
} from '@/lib/data/practicePlanRunner';
import {
    practicePlanStepRationale,
    practicePlanStepTitle
} from '@/lib/data/learningObjectives';
import type { Language } from '@/store/settingsStore';
import { buildLearningRunReportModel, summarizeEncounterAnswers } from './missionReportLogic';
import { ReportMetricTile } from './ReportMetricTile';

/** Today's practice plan: what is done, what the next step is and why, and the one-tap continuation. */
export function PracticePlanBanner({
    run,
    language,
    isContinuing,
    continuePlanError,
    onContinue
}: {
    run: PracticePlanRun | null;
    language: Language;
    isContinuing: boolean;
    continuePlanError: string | null;
    /** Loads and starts the next step in the shell; the banner only forwards the click. */
    onContinue: () => void;
}) {
    if (!run) return null;
    const nextPlanStep = currentPracticePlanStep(run);
    const planComplete = isPracticePlanComplete(run);
    return (
        <div className="mt-6 rounded-2xl border border-primary/25 bg-primary/10 p-5 text-left">
            <div className="mb-3 flex items-center gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
                    <Route className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                    <p className="text-sm font-black text-foreground">
                        {language === 'zh' ? '今日学习路径' : 'Today\'s Learning Path'}
                    </p>
                    <p className="text-xs font-semibold text-muted-foreground">
                        {practicePlanProgressText(run)} {language === 'zh' ? '已完成' : 'complete'}
                    </p>
                </div>
            </div>
            {planComplete ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-500">
                    {language === 'zh'
                        ? '今天的路径已经完成。下一次系统会根据这次表现重新安排复习和迁移题。'
                        : 'Today\'s path is complete. The next plan will use this evidence to rebalance review and transfer.'}
                </div>
            ) : nextPlanStep ? (
                <div className="space-y-3">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                            {language === 'zh' ? '下一步' : 'Next Step'}
                        </p>
                        <p className="mt-1 text-sm font-black text-foreground">
                            {practicePlanStepTitle(nextPlanStep.type, nextPlanStep.objectiveId, language)}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {practicePlanStepRationale(nextPlanStep.type, language)}
                        </p>
                    </div>
                    {continuePlanError && (
                        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
                            {continuePlanError}
                        </p>
                    )}
                    <button
                        type="button"
                        onClick={onContinue}
                        disabled={isContinuing}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-black text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
                    >
                        {isContinuing ? (
                            <span className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
                        ) : (
                            <PlayCircle className="h-4 w-4" />
                        )}
                        {language === 'zh' ? '继续路径' : 'Continue Path'}
                    </button>
                </div>
            ) : null}
        </div>
    );
}

export function LearningRunEncounterReport({
    run,
    answers,
    evidenceSaved,
    isZh,
    onContinue,
    onFinish
}: {
    run: LearningRunState;
    answers: UserAnswer[];
    /** True once the shell's one-shot history effect has saved this encounter locally. */
    evidenceSaved: boolean;
    isZh: boolean;
    onContinue: () => void;
    onFinish: () => void;
}) {
    const counts = summarizeEncounterAnswers(answers);
    const model = buildLearningRunReportModel({ run, isZh, evidenceSaved });
    return (
        <motion.div
            initial={{ scale: 0.98, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="mx-auto w-full max-w-2xl p-4 md:p-6"
        >
            <section
                aria-labelledby="learning-run-report-title"
                className="rounded-3xl border-2 border-primary/25 bg-card p-5 shadow-2xl md:p-8"
            >
                <div className="flex items-start gap-4">
                    <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary">
                        {model.complete ? <Flag className="h-6 w-6" /> : <ShieldCheck className="h-6 w-6" />}
                    </div>
                    <div className="min-w-0">
                        <p className="text-xs font-black uppercase tracking-[0.16em] text-primary">
                            {isZh ? '证据远征' : 'Evidence Expedition'}
                        </p>
                        <h2 id="learning-run-report-title" className="mt-1 text-3xl font-black tracking-tight text-foreground">
                            {model.title}
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{model.description}</p>
                    </div>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {model.complete && run.summary ? (
                        <>
                            <ReportMetricTile label={isZh ? '支架练习' : 'Supported'} value={run.summary.supportedAttempts} />
                            <ReportMetricTile label={isZh ? '独立提取' : 'Independent'} value={run.summary.independentAttempts} />
                            <ReportMetricTile label={isZh ? '延迟保持' : 'Delayed'} value={run.summary.delayedAttempts} />
                            <ReportMetricTile label={isZh ? '迁移应用' : 'Transfer'} value={run.summary.transferAttempts} />
                        </>
                    ) : (
                        <>
                            <ReportMetricTile label={isZh ? '本轮正确' : 'Correct'} value={`${counts.correct}/${counts.total}`} />
                            <ReportMetricTile label={isZh ? '支架证据' : 'Supported'} value={counts.supported} />
                            <ReportMetricTile label={isZh ? '独立证据' : 'Independent'} value={counts.independent} />
                            <ReportMetricTile label={isZh ? '修复作答' : 'Repairs'} value={counts.repairs} />
                        </>
                    )}
                </div>

                <div className="mt-5 rounded-2xl border border-border/70 bg-secondary/35 px-4 py-3">
                    <p className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                        {isZh ? '路线状态' : 'Route status'}
                    </p>
                    <p className="mt-1 text-sm font-bold text-foreground" aria-live="polite">
                        {model.routeStatus}
                    </p>
                </div>

                <button
                    type="button"
                    onClick={model.complete ? onFinish : onContinue}
                    disabled={!model.canContinue}
                    className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-black text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {model.complete ? <Flag className="h-5 w-5" /> : <Route className="h-5 w-5" />}
                    {evidenceSaved ? model.actionLabel : (isZh ? '正在保存…' : 'Saving…')}
                </button>
            </section>
        </motion.div>
    );
}
