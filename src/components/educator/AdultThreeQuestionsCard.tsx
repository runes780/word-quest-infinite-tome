'use client';

import { useEffect, useRef, useState } from 'react';
import { Bug, Compass, FileUp, History, Lightbulb, Rocket, Search, Wrench } from 'lucide-react';
import type { translations } from '@/lib/translations';
import type { LearningEvent } from '@/db/db';
import { objectiveTitle, type LearningObjectiveId } from '@/lib/data/learningObjectives';
import { getGremlin, gremlinForCauseTag, gremlinForObjective, gremlinName, type GremlinId, type GremlinProfile } from '@/lib/data/gremlins';
import { isQualifyingAnswerEvent, isRepairSuccessEvent } from '@/lib/data/storyCodex';
import { getLinguisticStrategy, strategyName } from '@/lib/data/linguisticStrategies';
import { deriveStrategyIndependence, type StrategyIndependenceSummary } from '@/lib/data/strategyAnalytics';

/**
 * "Adult Three Questions" — a 10-second scannable summary for guardians and
 * teachers. It answers only three things, with counts and qualified objectives
 * (never XP, streaks, or ability labels):
 *   1. What did the learner do independently?
 *   2. Where did clues or repair help (and did strategy tools and twin checks carry over)?
 *   3. What is the one useful next 10-minute step?
 * The derivation is pure so the numbers can be tested without rendering. Everything is
 * counts only, computed on-device from local events, and never leaves through a receipt.
 */

export type NextStepKind = 'start' | 'practice' | 'review' | 'transfer';

export interface NextStepRecommendation {
    kind: NextStepKind;
    objectiveId?: LearningObjectiveId;
    gremlin?: GremlinProfile;
}

export interface MasteryRowLike {
    objectiveId: string;
    independentAttempts?: number;
    transferAttempts?: number;
    delayedProbeAttempts?: number;
    evidenceStatus?: 'insufficient' | 'developing' | 'retained';
}

export interface AdultThreeQuestionsSummary {
    windowAttempts: number;
    independentCorrect: number;
    independentObjectives: LearningObjectiveId[];
    retainedObjectives: LearningObjectiveId[];
    supportedAttempts: number;
    repairCompletions: number;
    /** 0..1 or null when hidden (fewer than 3 attempts). */
    hintRate: number | null;
    topGremlin: { profile: GremlinProfile; count: number } | null;
    /** P12: Strategy Independence and Twin-Repair Transfer counts from the local-only P04/P06 telemetry. */
    strategyAnalytics: StrategyIndependenceSummary;
    nextStep: NextStepRecommendation;
}

const INDEPENDENT_STRENGTHS: ReadonlySet<string> = new Set(['independent', 'delayed-independent', 'transfer-independent']);
const RETENTION_STRENGTHS: ReadonlySet<string> = new Set(['delayed-independent', 'transfer-independent']);
const PRIVACY_FLOOR = 3;

export function deriveAdultThreeQuestions(
    events: readonly LearningEvent[] | null | undefined,
    masteryRows?: readonly MasteryRowLike[] | null
): AdultThreeQuestionsSummary {
    const list = Array.isArray(events) ? events : [];
    const answers = list.filter((event) => isQualifyingAnswerEvent(event));

    const independentObjectives = new Set<LearningObjectiveId>();
    const retainedObjectives = new Set<LearningObjectiveId>();
    let independentCorrect = 0;
    let supportedAttempts = 0;
    let repairCompletions = 0;
    let hintUsed = 0;
    const slipsByGremlin = new Map<GremlinId, number>();
    const wrongByObjective = new Map<LearningObjectiveId, number>();

    answers.forEach((event) => {
        const strength = event.evidenceStrength as string;
        const objectiveId = event.learningObjectiveId as LearningObjectiveId | undefined;
        if (strength === 'supported') supportedAttempts += 1;
        if (event.hintUsed) hintUsed += 1;
        if (isRepairSuccessEvent(event)) repairCompletions += 1;
        if (event.result === 'correct' && INDEPENDENT_STRENGTHS.has(strength)) {
            independentCorrect += 1;
            if (objectiveId) independentObjectives.add(objectiveId);
            if (RETENTION_STRENGTHS.has(strength) && objectiveId) retainedObjectives.add(objectiveId);
        }
        if (event.result === 'wrong') {
            if (objectiveId) wrongByObjective.set(objectiveId, (wrongByObjective.get(objectiveId) ?? 0) + 1);
            const gremlin = gremlinForCauseTag(event.causeTag) ?? (objectiveId ? gremlinForObjective(objectiveId) : undefined);
            if (gremlin) slipsByGremlin.set(gremlin.id, (slipsByGremlin.get(gremlin.id) ?? 0) + 1);
        }
    });

    (Array.isArray(masteryRows) ? masteryRows : []).forEach((row) => {
        if (row?.evidenceStatus === 'retained' && row.objectiveId) retainedObjectives.add(row.objectiveId as LearningObjectiveId);
    });

    const topSlip = Array.from(slipsByGremlin.entries()).sort((a, b) => b[1] - a[1])[0];
    const topProfile = topSlip ? getGremlin(topSlip[0]) : undefined;
    const topGremlin: AdultThreeQuestionsSummary['topGremlin'] = topSlip && topProfile
        ? { profile: topProfile, count: topSlip[1] }
        : null;

    // One useful next step, chosen by evidence (never by score):
    // nothing yet -> start; a weak objective with slips -> practice it; no retention
    // evidence yet -> schedule a Memory Echo; otherwise -> fresh-context transfer.
    let nextStep: NextStepRecommendation;
    if (answers.length === 0) {
        nextStep = { kind: 'start' };
    } else {
        const weakest = Array.from(wrongByObjective.entries()).sort((a, b) => b[1] - a[1])[0];
        if (weakest && !independentObjectives.has(weakest[0])) {
            const gremlin = gremlinForObjective(weakest[0]) ?? topGremlin?.profile;
            nextStep = { kind: 'practice', objectiveId: weakest[0], ...(gremlin ? { gremlin } : {}) };
        } else if (retainedObjectives.size === 0) {
            nextStep = { kind: 'review', objectiveId: independentObjectives.values().next().value };
        } else {
            nextStep = { kind: 'transfer', objectiveId: retainedObjectives.values().next().value };
        }
    }

    return {
        windowAttempts: answers.length,
        independentCorrect,
        independentObjectives: Array.from(independentObjectives),
        retainedObjectives: Array.from(retainedObjectives),
        supportedAttempts,
        repairCompletions,
        hintRate: answers.length >= PRIVACY_FLOOR ? hintUsed / answers.length : null,
        topGremlin,
        strategyAnalytics: deriveStrategyIndependence(list),
        nextStep
    };
}

/** Default loader: recent local learning events, best effort, never leaves the device. */
export async function loadRecentLearningEvents(): Promise<LearningEvent[]> {
    try {
        const { db } = await import('@/db/db');
        if (!db?.learningEvents?.orderBy) return [];
        return await db.learningEvents.orderBy('timestamp').reverse().limit(500).toArray();
    } catch (error) {
        console.error(error);
        return [];
    }
}

interface AdultThreeQuestionsCardProps {
    t: (typeof translations)['en'];
    language?: 'en' | 'zh';
    /** Recent raw learning events; when omitted they are read lazily from local IndexedDB. */
    events?: readonly LearningEvent[] | null;
    loadEvents?: () => Promise<LearningEvent[]>;
    masteryRows?: readonly MasteryRowLike[] | null;
    onLaunchStep?: (step: NextStepRecommendation) => void;
    onExportReceipt?: () => void;
}

export function AdultThreeQuestionsCard({
    t,
    language = 'en',
    events,
    loadEvents = loadRecentLearningEvents,
    masteryRows,
    onLaunchStep,
    onExportReceipt
}: AdultThreeQuestionsCardProps) {
    const copy = t.adultCard;
    const [loaded, setLoaded] = useState<LearningEvent[]>([]);
    const [loading, setLoading] = useState(!events);
    // Keep the loader out of the effect dependencies so an inline arrow never causes a refetch loop.
    const loadEventsRef = useRef(loadEvents);
    useEffect(() => {
        loadEventsRef.current = loadEvents;
    }, [loadEvents]);
    const usesProvidedEvents = Boolean(events);

    useEffect(() => {
        if (usesProvidedEvents) return;
        let cancelled = false;
        loadEventsRef.current()
            .then((next) => {
                if (!cancelled) setLoaded(next);
            })
            .catch((error) => {
                console.error(error);
                if (!cancelled) setLoaded([]);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [usesProvidedEvents]);

    const summary = deriveAdultThreeQuestions(events ?? loaded ?? [], masteryRows);
    const { strategyAnalytics } = summary;
    const topStrategy = strategyAnalytics.strategyUsedCount > 0 && strategyAnalytics.topStrategy
        ? getLinguisticStrategy(strategyAnalytics.topStrategy.id)
        : undefined;
    const objectiveLabel = (objectiveId: LearningObjectiveId) => objectiveTitle(objectiveId, language);
    const list = (objectiveIds: LearningObjectiveId[]) => (objectiveIds.length > 0
        ? objectiveIds.map(objectiveLabel).join(', ')
        : '—');

    const q3Text = (() => {
        const step = summary.nextStep;
        if (step.kind === 'start') return copy.q3Start;
        if (step.kind === 'review') return copy.q3Review;
        if (step.kind === 'transfer') return copy.q3Transfer;
        return copy.q3Practice
            .replace('{objective}', step.objectiveId ? objectiveLabel(step.objectiveId) : '')
            .replace('{gremlin}', step.gremlin ? gremlinName(step.gremlin, language) : (language === 'zh' ? '捣蛋鬼' : 'Gremlin'));
    })();

    return (
        <section className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-labelledby="adult-three-questions-heading" data-testid="adult-three-questions">
            <div className="flex items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
                    <Compass className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                    <h2 id="adult-three-questions-heading" className="text-lg font-black text-slate-900">{copy.title}</h2>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{copy.subtitle}</p>
                </div>
            </div>

            {loading ? (
                <p className="mt-3 text-sm text-slate-600" role="status">{copy.loading}</p>
            ) : (
                <div className="mt-4 grid gap-3 lg:grid-cols-3">
                    <article className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3" data-testid="adult-q1">
                        <h3 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-emerald-800">
                            <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
                            {copy.q1Title}
                        </h3>
                        {summary.independentCorrect > 0 ? (
                            <>
                                <p className="mt-2 text-sm font-medium leading-relaxed text-slate-800">
                                    {copy.q1Body
                                        .replace('{independent}', String(summary.independentCorrect))
                                        .replace('{objectives}', String(summary.independentObjectives.length))
                                        .replace('{list}', list(summary.independentObjectives))}
                                </p>
                                {summary.retainedObjectives.length > 0 && (
                                    <p className="mt-1 text-xs font-semibold text-emerald-800" data-testid="adult-q1-retained">
                                        {copy.q1Retained.replace('{list}', list(summary.retainedObjectives))}
                                    </p>
                                )}
                            </>
                        ) : (
                            <p className="mt-2 text-sm leading-relaxed text-slate-600">{copy.q1Empty}</p>
                        )}
                    </article>

                    <article className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3" data-testid="adult-q2">
                        <h3 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-amber-800">
                            <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                            {copy.q2Title}
                        </h3>
                        {summary.windowAttempts > 0 ? (
                            <>
                                <p className="mt-2 text-sm font-medium leading-relaxed text-slate-800">
                                    {copy.q2Body
                                        .replace('{supported}', String(summary.supportedAttempts))
                                        .replace('{repairs}', String(summary.repairCompletions))
                                        .replace('{rate}', summary.hintRate === null ? copy.q2Hidden : `${Math.round(summary.hintRate * 100)}%`)}
                                </p>
                                {summary.topGremlin && (
                                    <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-slate-700" data-testid="adult-q2-gremlin">
                                        <Bug className="h-3.5 w-3.5" style={{ color: summary.topGremlin.profile.accent.hex }} aria-hidden="true" />
                                        {copy.q2Gremlin
                                            .replace('{gremlin}', gremlinName(summary.topGremlin.profile, language))
                                            .replace('{count}', String(summary.topGremlin.count))}
                                    </p>
                                )}
                                {/* P12: strategy tools used, later independence on the same objective, and delayed twin re-checks. Counts only. */}
                                {topStrategy && (
                                    <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-slate-800" data-testid="adult-q2-strategies">
                                        <Wrench className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                                        {copy.q2Strategies
                                            .replace('{strategy}', strategyName(topStrategy, language))
                                            .replace('{count}', String(strategyAnalytics.strategyUsedCount))}
                                    </p>
                                )}
                                {strategyAnalytics.independentAfterStrategyCount > 0 && (
                                    <p className="mt-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold leading-relaxed text-emerald-900" data-testid="adult-q2-independence">
                                        {copy.q2Independence
                                            .replace('{count}', String(strategyAnalytics.independentAfterStrategyCount))
                                            .replace('{objectives}', String(strategyAnalytics.independentAfterStrategyObjectives.length))
                                            .replace('{list}', list(strategyAnalytics.independentAfterStrategyObjectives))}
                                    </p>
                                )}
                                {strategyAnalytics.twinChecksAttempted > 0 && (
                                    <p className="mt-1 flex items-start gap-1 text-xs font-semibold text-slate-800" data-testid="adult-q2-twin-checks">
                                        <History className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                                        <span>
                                            {copy.q2TwinChecks
                                                .replace('{correct}', String(strategyAnalytics.twinChecksCorrect))
                                                .replace('{attempted}', String(strategyAnalytics.twinChecksAttempted))}
                                            {language === 'zh' ? '' : ' '}
                                            {strategyAnalytics.twinTransferRate === null
                                                ? copy.q2TwinLowSample
                                                : copy.q2TwinRate.replace('{rate}', `${Math.round(strategyAnalytics.twinTransferRate * 100)}%`)}
                                        </span>
                                    </p>
                                )}
                            </>
                        ) : (
                            <p className="mt-2 text-sm leading-relaxed text-slate-600">{copy.q2Empty}</p>
                        )}
                    </article>

                    <article className="rounded-2xl border border-blue-200 bg-blue-50/60 p-3" data-testid="adult-q3">
                        <h3 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-blue-800">
                            <Search className="h-3.5 w-3.5" aria-hidden="true" />
                            {copy.q3Title}
                        </h3>
                        <p className="mt-2 text-sm font-medium leading-relaxed text-slate-800" data-testid="adult-q3-step">{q3Text}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                            {onLaunchStep && summary.nextStep.kind !== 'start' && (
                                <button
                                    type="button"
                                    onClick={() => onLaunchStep(summary.nextStep)}
                                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-black text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                                    data-testid="adult-launch"
                                >
                                    {copy.launch}
                                </button>
                            )}
                            {onExportReceipt && (
                                <button
                                    type="button"
                                    onClick={onExportReceipt}
                                    data-export-private="true"
                                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                                    data-testid="adult-export-receipt"
                                >
                                    <FileUp className="h-4 w-4" aria-hidden="true" />
                                    {copy.exportReceipt}
                                </button>
                            )}
                        </div>
                    </article>
                </div>
            )}
            <p className="mt-3 text-xs leading-relaxed text-slate-600">{copy.evidenceNote}</p>
        </section>
    );
}
