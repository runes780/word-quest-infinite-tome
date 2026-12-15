'use client';

/**
 * Tactical Debrief panel for the Mission Report (extracted from `MissionReport.tsx`, Pedagogy & Mastery V3 / Q09).
 * Both halves are pure functions of their props: the request half (generate button, no-key / offline notice)
 * and the result half (AI or local fallback debrief). The AI request itself stays in the shell, so this
 * module never touches the provider, the API key or the store. Markup, copy and state handling are unchanged.
 *
 * Whatever is shown here stays reviewable by an educator or guardian: it is labelled as an AI analysis or,
 * after a provider failure, as a local estimate the learner can re-run later.
 */

import { motion } from 'framer-motion';
import { FileText, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { MissionDebrief, ReportStrings } from './missionReportLogic';

/** Where the shown debrief came from: the AI provider, or the local fallback after a provider failure. */
export type MissionDebriefSource = 'ai' | 'local';

export function MissionDebriefAnalysis({
    analysis,
    analysisSource,
    analysisError,
    t
}: {
    analysis: MissionDebrief;
    analysisSource: MissionDebriefSource | null;
    analysisError: string | null;
    t: ReportStrings;
}) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-primary/10 border border-primary/20 rounded-xl p-6 mb-8 text-left"
        >
            <h3 className="flex items-center gap-2 font-bold text-primary mb-4">
                <FileText className="w-5 h-5" /> {t.report.missionDebrief}
            </h3>
            <div className="space-y-3 text-sm">
                <div className="flex gap-2">
                    <span className="font-bold text-green-500 shrink-0">{t.report.mvpSkill}</span>
                    <span>{analysis.mvp_skill}</span>
                </div>
                <div className="flex gap-2">
                    <span className="font-bold text-destructive shrink-0">{t.report.weakness}</span>
                    <span>{analysis.weakness}</span>
                </div>
                <div className="flex gap-2">
                    <span className="italic">&ldquo;{analysis.advice}&rdquo;</span>
                </div>
                {analysis.mistake_analysis && (
                    <div className="mt-4 pt-4 border-t border-primary/20">
                        <div className="font-bold text-primary mb-1">{t.report.tacticalAnalysis}</div>
                        <p className="text-muted-foreground">{analysis.mistake_analysis}</p>
                    </div>
                )}
                {/* The offline notice only makes sense next to the local fallback it explains. */}
                {analysisSource === 'local' && analysisError && (
                    <p className="text-xs text-yellow-400 mt-4">{analysisError}</p>
                )}
            </div>
        </motion.div>
    );
}

export function MissionDebriefRequest({
    isLoading,
    hasApiKey,
    analysisError,
    onAnalyze,
    onConfigureKey,
    t
}: {
    isLoading: boolean;
    hasApiKey: boolean;
    analysisError: string | null;
    /** Runs the AI analysis in the shell; without a key the shell only surfaces the no-key message. */
    onAnalyze: () => void;
    /** Opens Settings so the learner (or guardian) can add an API key themselves. */
    onConfigureKey: () => void;
    t: ReportStrings;
}) {
    return (
        <>
            <button
                onClick={onAnalyze}
                disabled={isLoading || !hasApiKey}
                className="w-full mb-4 py-3 bg-secondary/50 hover:bg-secondary text-secondary-foreground rounded-xl font-medium flex items-center justify-center gap-2 transition-colors"
            >
                {isLoading ? (
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                ) : (
                    <Sparkles className="w-4 h-4" />
                )}
                {t.report.generateAnalysis}
            </button>
            {(analysisError || !hasApiKey) && (
                <div className="mb-6 flex items-center justify-between gap-3 text-left">
                    <p className={cn('text-xs', !hasApiKey ? 'text-destructive' : 'text-yellow-400')}>
                        {analysisError || t.mentor.noKey}
                    </p>
                    {!hasApiKey && (
                        <button
                            type="button"
                            onClick={onConfigureKey}
                            className="text-xs px-3 py-1 rounded-md border border-primary/50 text-primary hover:bg-primary/10 transition-colors shrink-0"
                        >
                            {t.input.configureKey}
                        </button>
                    )}
                </div>
            )}
        </>
    );
}
