'use client';

/**
 * Skill Breakdown and Wrong Answers review for the Mission Report (extracted from `MissionReport.tsx`,
 * Pedagogy & Mastery V3 / Q09). Pure functions of their props: the shell computes the rows and owns the
 * revenge-queue hand-off, these only render it. Markup, copy, keys and button states are unchanged.
 */

import { PlusCircle, Target } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Monster } from '@/store/gameStore';
import { formatLearningLabel } from '@/lib/data/learningObjectives';
import type { ReportCopy, ReportStrings, SkillEntry, WrongAnswerDetail } from './missionReportLogic';

/** Accuracy per skill, weakest first (the shell sorts). The bar never collapses below 5% so a row stays visible. */
export function SkillAccuracyBreakdown({ entries, language, t }: ReportCopy & { entries: ReadonlyArray<SkillEntry> }) {
    if (entries.length === 0) return null;
    return (
        <div className="mb-8 bg-secondary/40 rounded-2xl p-6 border border-border/50">
            <div className="flex items-center gap-2 mb-4">
                <Target className="w-5 h-5 text-primary" />
                <h3 className="font-bold text-primary text-sm tracking-wide uppercase">{t.report.skillAccuracy}</h3>
            </div>
            <div className="space-y-3">
                {entries.map((entry) => (
                    <div key={entry.key}>
                        <div className="flex justify-between text-xs text-muted-foreground mb-1">
                            <span>{formatLearningLabel(entry.key, language)}</span>
                            <span>{Math.round(entry.accuracy * 100)}% · {entry.attempts} {t.report.attempts}</span>
                        </div>
                        <div className="h-2 bg-background/20 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-primary"
                                style={{ width: `${Math.max(5, entry.accuracy * 100)}%` }}
                            />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

export function WrongAnswersReviewList({
    details,
    queuedIds,
    onQueue,
    t
}: {
    details: ReadonlyArray<WrongAnswerDetail>;
    /** Question ids already added to the revenge queue from this report; their buttons read "Queued". */
    queuedIds: ReadonlySet<number>;
    onQueue: (questionId: number, question: Monster) => void;
    t: ReportStrings;
}) {
    return (
        <div className="mt-6 bg-secondary/30 border border-border/60 rounded-2xl p-6">
            <div className="flex items-center gap-2 mb-4">
                <PlusCircle className="w-5 h-5 text-primary" />
                <h3 className="font-semibold text-primary uppercase tracking-wide text-sm">{t.report.revengeQueue}</h3>
            </div>
            {details.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t.report.noMistakes}</p>
            ) : (
                <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                    {details.map(({ answer, question }, index) => (
                        <div key={`${answer.questionId}-${index}`} className="p-3 rounded-xl border border-border bg-background/40">
                            <p className="text-sm font-semibold mb-1">{question.question}</p>
                            <p className="text-xs text-muted-foreground mb-3">{t.report.correct}: {question.options[question.correct_index]}</p>
                            <button
                                onClick={() => onQueue(answer.questionId, question)}
                                disabled={queuedIds.has(answer.questionId)}
                                className={cn(
                                    'text-xs px-3 py-1.5 rounded-lg font-semibold flex items-center gap-2',
                                    queuedIds.has(answer.questionId)
                                        ? 'bg-secondary text-muted-foreground cursor-not-allowed'
                                        : 'bg-primary text-primary-foreground hover:bg-primary/90'
                                )}
                            >
                                {queuedIds.has(answer.questionId) ? t.report.queued : t.report.queueForNext}
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
