'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Bug, CalendarRange, Printer, TrendingDown, TrendingUp, Waves } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import type { LearningEvent } from '@/db/db';
import { getGremlin, gremlinName } from '@/lib/data/gremlins';
import {
    deriveLongitudinalTrajectory,
    gremlinTimelineStatusCopy,
    trajectoryTrendCopy,
    TRAJECTORY_WEEK_COUNT,
    type GremlinTimelineStatus,
    type IndependenceTrend,
    type LongitudinalTrajectoryDigest,
    type TrajectoryWeekIndex
} from '@/lib/data/longitudinalTrajectory';
import { loadRecentLearningEvents } from './AdultThreeQuestionsCard';
import { FamilyLearningNoteModal } from './FamilyLearningNoteModal';
import type { EducatorCoachingScript } from '@/lib/data/educatorCoachingScripts';

type LongitudinalCopy = (typeof translations)['en']['longitudinal'];

/**
 * Wraps a loader so concurrent callers share one in-flight read. The Adult Three Questions card and
 * this card mount together inside the Guardian Dashboard and would otherwise each read the same
 * recent rows; with the shared loader the dashboard pays exactly one IndexedDB read per open. The
 * promise is forgotten as soon as it settles, so a later mount always reads fresh rows.
 */
export function shareInFlight<T>(load: () => Promise<T>): () => Promise<T> {
    let inFlight: Promise<T> | null = null;
    return () => {
        if (!inFlight) {
            inFlight = load().finally(() => {
                inFlight = null;
            });
        }
        return inFlight;
    };
}

function fill(template: string, values: Record<string, string>): string {
    return Object.entries(values).reduce((text, [key, value]) => text.replace(`{${key}}`, value), template);
}

/** Light-surface WCAG AA tokens only: the Guardian Dashboard is a fixed white/slate surface in both themes. */
const TREND_PILL_CLASS: Record<IndependenceTrend, string> = {
    rising: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    steady: 'border-blue-200 bg-blue-50 text-blue-900',
    'more-support': 'border-amber-200 bg-amber-50 text-amber-900',
    insufficient: 'border-slate-200 bg-slate-100 text-slate-700'
};

const GREMLIN_CHIP_CLASS: Record<GremlinTimelineStatus, string> = {
    quieting: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    active: 'border-amber-200 bg-amber-50 text-amber-900',
    emerging: 'border-blue-200 bg-blue-50 text-blue-900'
};

const TREND_ICON: Record<IndependenceTrend, typeof TrendingUp> = {
    rising: TrendingUp,
    steady: Waves,
    'more-support': TrendingDown,
    insufficient: CalendarRange
};

interface LongitudinalDigestCardProps {
    t: (typeof translations)['en'];
    language?: 'en' | 'zh';
    /** Recent raw learning events; when omitted they are read lazily from local IndexedDB (like Adult Three Questions). */
    events?: readonly LearningEvent[] | null;
    loadEvents?: () => Promise<LearningEvent[]>;
    /** Anonymous seat label for the Family Learning Note; anything outside the fixed seat catalog is dropped before printing. */
    seatLabel?: string | null;
    /** The one 2-minute coaching takeaway printed on the Family Learning Note (the dashboard's top pick). */
    coachingScript?: EducatorCoachingScript | null;
    /** Reference time for the rolling 28-day window; defaults to `Date.now()`. */
    now?: number;
    /** Fired after the Family Learning Note print view is opened. */
    onNoteExported?: () => void;
}

/**
 * Longitudinal 4-Week Digest · Classroom Ecosystem V4 / R07.
 *
 * Shows how learning habits moved over four consecutive weeks, next to the Adult Three Questions
 * card on the Guardian Dashboard: a calm trend pill, a semantic 4-week table (attempts, independent
 * share, 24h / 7d Memory Echoes, repairs) inside a focusable scroll region, Gremlin Timeline chips,
 * and a >= 44px button that opens the printable Family Learning Note. Everything is derived by the
 * pure `deriveLongitudinalTrajectory` from local events: counts only, `—` below the 3-attempt
 * sample floor, and an honest empty state (never fake bars or fabricated percentages).
 */
export function LongitudinalDigestCard({
    t,
    language = 'en',
    events,
    loadEvents = loadRecentLearningEvents,
    seatLabel = null,
    coachingScript = null,
    now,
    onNoteExported
}: LongitudinalDigestCardProps) {
    const copy: LongitudinalCopy = t.longitudinal;
    const headingId = useId();
    const [loaded, setLoaded] = useState<LearningEvent[]>([]);
    const [loading, setLoading] = useState(!events);
    const [noteOpen, setNoteOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement | null>(null);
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

    const source = events ?? loaded;
    const digest: LongitudinalTrajectoryDigest = useMemo(() => deriveLongitudinalTrajectory(source, now), [source, now]);
    const trend = trajectoryTrendCopy(digest.independenceTrend, language);
    const TrendIcon = TREND_ICON[digest.independenceTrend];
    const hasEvidence = digest.totalQualifyingAttempts > 0;

    const weekContext = (weekIndex: TrajectoryWeekIndex): string => {
        if (weekIndex === TRAJECTORY_WEEK_COUNT) return copy.mostRecent;
        if (weekIndex === 1) return copy.oldest;
        return '';
    };

    return (
        <section
            className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            aria-labelledby={headingId}
            data-testid="longitudinal-digest"
            data-trend={digest.independenceTrend}
        >
            <div className="flex flex-wrap items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700">
                    <CalendarRange className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                    <h2 id={headingId} className="text-lg font-black text-slate-900">{copy.title}</h2>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{copy.subtitle}</p>
                </div>
                <span
                    className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-black', TREND_PILL_CLASS[digest.independenceTrend])}
                    data-testid="longitudinal-trend"
                >
                    <TrendIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    {trend.label}
                </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-700" data-testid="longitudinal-trend-detail">{trend.detail}</p>

            {loading ? (
                <p className="mt-3 text-sm text-slate-600" role="status">{copy.loading}</p>
            ) : !hasEvidence ? (
                <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3" data-testid="longitudinal-empty">
                    <p className="text-sm font-bold text-slate-900">{copy.emptyTitle}</p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{copy.emptyBody}</p>
                </div>
            ) : (
                <>
                    <div
                        role="region"
                        aria-label={copy.tableLabel}
                        tabIndex={0}
                        data-testid="longitudinal-table-scroll"
                        className="mt-4 -mx-1 overflow-x-auto rounded-xl px-1 py-1 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
                    >
                        <table className="w-full min-w-[520px] border-collapse text-sm" data-testid="longitudinal-table">
                            <caption className="sr-only">{copy.tableCaption}</caption>
                            <thead>
                                <tr className="border-b-2 border-slate-800 text-left">
                                    <th scope="col" className="py-1.5 pr-3 font-black text-slate-800">{copy.columns.week}</th>
                                    <th scope="col" className="px-3 py-1.5 text-right font-black text-slate-800">{copy.columns.attempts}</th>
                                    <th scope="col" className="px-3 py-1.5 text-right font-black text-slate-800">{copy.columns.independent}</th>
                                    <th scope="col" className="px-3 py-1.5 text-right font-black text-slate-800">{copy.columns.day1}</th>
                                    <th scope="col" className="px-3 py-1.5 text-right font-black text-slate-800">{copy.columns.day7}</th>
                                    <th scope="col" className="py-1.5 pl-3 text-right font-black text-slate-800">{copy.columns.repairs}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {digest.weeks.map((week) => {
                                    const context = weekContext(week.weekIndex);
                                    return (
                                        <tr key={week.weekIndex} className="border-b border-slate-200 last:border-b-0" data-testid={`longitudinal-week-${week.weekIndex}`}>
                                            <th scope="row" className="py-2 pr-3 text-left font-bold text-slate-900">
                                                {copy.weeks[week.weekIndex]}
                                                <span className="block text-xs font-normal text-slate-600">
                                                    {week.startDateKey} → {week.endDateKey}{context ? ` · ${context}` : ''}
                                                </span>
                                            </th>
                                            <td className="px-3 py-2 text-right tabular-nums text-slate-900">{week.qualifyingAttempts}</td>
                                            <td
                                                className="px-3 py-2 text-right font-bold tabular-nums text-slate-900"
                                                data-testid={`longitudinal-share-${week.weekIndex}`}
                                                data-hidden={week.independentShare === null ? 'true' : 'false'}
                                            >
                                                {week.independentShare === null ? (
                                                    <>
                                                        <span aria-hidden="true">—</span>
                                                        <span className="sr-only">{copy.hiddenShare}</span>
                                                    </>
                                                ) : `${Math.round(week.independentShare * 100)}%`}
                                            </td>
                                            <td className="px-3 py-2 text-right tabular-nums text-slate-900">{week.delayedDay1Correct}/{week.delayedDay1Attempts}</td>
                                            <td className="px-3 py-2 text-right tabular-nums text-slate-900">{week.delayedDay7Correct}/{week.delayedDay7Attempts}</td>
                                            <td className="py-2 pl-3 text-right tabular-nums text-slate-900">{week.repairCompletions}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <div className="mt-4" data-testid="gremlin-timeline">
                        <h3 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-slate-700">
                            <Bug className="h-3.5 w-3.5" aria-hidden="true" />
                            {copy.gremlinsTitle}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">{copy.gremlinsHint}</p>
                        {digest.gremlinTimeline.length > 0 ? (
                            <ul className="mt-2 flex flex-wrap gap-2">
                                {digest.gremlinTimeline.map((entry) => {
                                    const profile = getGremlin(entry.gremlinId);
                                    return (
                                        <li
                                            key={entry.gremlinId}
                                            data-testid={`gremlin-chip-${entry.gremlinId}`}
                                            data-status={entry.status}
                                            className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold', GREMLIN_CHIP_CLASS[entry.status])}
                                        >
                                            <Bug className="h-3.5 w-3.5" style={{ color: profile?.accent.hex }} aria-hidden="true" />
                                            {profile && <span className="font-mono text-[11px]" aria-hidden="true">{profile.glyph}</span>}
                                            <span>{profile ? gremlinName(profile, language) : entry.gremlinId}</span>
                                            <span>· {gremlinTimelineStatusCopy(entry.status, language)}</span>
                                            <span className="tabular-nums">· {fill(copy.gremlinSlips, { earlier: String(entry.earlierSlips), recent: String(entry.recentSlips) })}</span>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : (
                            <p className="mt-1 text-sm text-slate-700" data-testid="gremlin-timeline-empty">{copy.gremlinsEmpty}</p>
                        )}
                    </div>
                </>
            )}

            <div className="mt-4 flex flex-wrap items-start gap-3">
                <button
                    ref={triggerRef}
                    type="button"
                    onClick={() => setNoteOpen(true)}
                    data-export-private="true"
                    data-testid="open-family-learning-note"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-black text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                >
                    <Printer className="h-4 w-4" aria-hidden="true" />
                    {copy.printNote}
                </button>
                <p className="min-w-0 flex-1 text-xs leading-relaxed text-slate-600" data-testid="longitudinal-evidence-note">{copy.evidenceNote}</p>
            </div>

            {noteOpen && (
                <FamilyLearningNoteModal
                    digest={digest}
                    coachingScript={coachingScript}
                    t={t}
                    language={language}
                    seatLabel={seatLabel}
                    onClose={() => setNoteOpen(false)}
                    returnFocusTo={triggerRef}
                    onExported={onNoteExported}
                />
            )}
        </section>
    );
}
