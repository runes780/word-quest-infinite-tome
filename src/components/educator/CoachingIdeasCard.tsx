'use client';

import { useId, useState } from 'react';
import { Bug, ChevronDown, MessagesSquare } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
    COACHING_CARD_COPY,
    coachingScriptView,
    fillCoachingTemplate,
    type CoachingLanguage,
    type CoachingObjectiveSignal,
    type CoachingPickReason,
    type CoachingScriptView,
    type EducatorCoachingScript
} from '@/lib/data/educatorCoachingScripts';

/**
 * "2-Minute Home & Classroom Coaching Ideas" · a calm, collapsible card on the Guardian Dashboard overview.
 *
 * The Adult Three Questions card and the 4-Week Digest say which skills still need practice. This card
 * answers the next question a busy guardian or teacher has: "What do I actually say or do about it,
 * without lecturing or giving the answer away?" It shows the one or two scripts chosen by
 * `selectPriorityCoachingScripts` — a screen-free 2-minute activity, one gentle question to ask instead of
 * correcting, and the misconception clue to watch for — each with its Misconception Gremlin, so the
 * grown-up names the trick and never the child.
 *
 * Calm by default: the card starts collapsed with a one-line summary of the skills it picked, and one
 * 44px button opens the ideas (`aria-expanded` / `aria-controls`). It is pure presentation: no storage,
 * no AI, no input of any kind, and no name anywhere. A pick without a signal is labelled a calm starter
 * so nothing is ever presented as evidence-based when it is not. It lives inside the fixed-light island
 * of the dashboard, so it uses the slate palette only (never a `dark:` utility) and every text pair
 * clears WCAG AA (pinned against the real Tailwind palette in `CoachingIdeasCard.test.tsx`).
 */

/** Light-surface WCAG AA tokens only, as the sibling cards do. */
const PICK_TAG_CLASS = {
    evidence: 'border-blue-200 bg-blue-50 text-blue-900',
    starter: 'border-slate-300 bg-white text-slate-700'
} as const;

const SECTION_LABEL_CLASS = 'text-xs font-black uppercase tracking-wide text-slate-700';
const TOGGLE_CLASS = 'inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-slate-900 bg-white px-4 py-2 text-sm font-black text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2';

/** One plain, count-only phrase per reason ("2 slips in the last 4 weeks (1 this week)"). */
export function coachingReasonPhrases(
    signal: CoachingObjectiveSignal,
    language: CoachingLanguage = 'en'
): string[] {
    const { reasons } = COACHING_CARD_COPY[language === 'zh' ? 'zh' : 'en'];
    return signal.reasons.map((reason: CoachingPickReason) => {
        switch (reason) {
            case 'open-mistakes':
                return fillCoachingTemplate(reasons.openMistakes, { count: signal.openMistakes });
            case 'needs-practice':
                return reasons.needsPractice;
            case 'low-accuracy':
                return fillCoachingTemplate(reasons.lowAccuracy, { correct: signal.accuracyCorrect, attempts: signal.accuracyAttempts });
            case 'low-independent-accuracy':
                return fillCoachingTemplate(reasons.lowIndependentAccuracy, { correct: signal.independentCorrect, attempts: signal.independentAttempts });
            case 'recent-slips':
                return fillCoachingTemplate(reasons.recentSlips, { count: signal.recentSlips, week: signal.recentSlipsThisWeek });
            default:
                return '';
        }
    }).filter(Boolean);
}

interface CoachingIdeasCardProps {
    language?: CoachingLanguage;
    /** The one or two scripts to show, most helpful first (`selectPriorityCoachingScripts`). */
    scripts: readonly EducatorCoachingScript[];
    /** The transparent signals behind the picks (`rankCoachingObjectives`); a pick without one is a calm starter. */
    signals?: readonly CoachingObjectiveSignal[];
    /** Collapsed by default, so the overview stays calm and one click opens the ideas. */
    defaultExpanded?: boolean;
}

export function CoachingIdeasCard({ language = 'en', scripts, signals = [], defaultExpanded = false }: CoachingIdeasCardProps) {
    const copy = COACHING_CARD_COPY[language === 'zh' ? 'zh' : 'en'];
    const [expanded, setExpanded] = useState(defaultExpanded);
    const headingId = useId();
    const panelId = useId();
    const views = scripts.map((script) => coachingScriptView(script, language));
    const signalById = new Map(signals.map((signal) => [signal.objectiveId, signal]));
    const picked = views.filter((view) => signalById.has(view.objectiveId));
    // The summary names what the evidence picked; a calm starter only appears once the card is open.
    const summaryList = (picked.length > 0 ? picked : views).map((view) => view.objectiveTitle).join(language === 'zh' ? '、' : ' · ');
    const summary = fillCoachingTemplate(picked.length > 0 ? copy.summaryEvidence : copy.summaryFallback, { list: summaryList });

    return (
        <section
            className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            aria-labelledby={headingId}
            data-testid="coaching-ideas"
            data-expanded={expanded ? 'true' : 'false'}
            data-picked-count={picked.length}
        >
            <div className="flex flex-wrap items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700">
                    <MessagesSquare className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                    <h2 id={headingId} className="text-lg font-black text-slate-900">{copy.title}</h2>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{copy.subtitle}</p>
                </div>
                <button
                    type="button"
                    onClick={() => setExpanded((open) => !open)}
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    data-testid="coaching-ideas-toggle"
                    className={TOGGLE_CLASS}
                >
                    <span>{expanded ? copy.hide : copy.show}</span>
                    <ChevronDown className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')} aria-hidden="true" />
                </button>
            </div>
            <p className="mt-2 text-sm font-medium leading-relaxed text-slate-800" data-testid="coaching-ideas-summary">{summary}</p>

            <div
                id={panelId}
                role="region"
                aria-label={copy.panelLabel}
                hidden={!expanded}
                data-testid="coaching-ideas-panel"
                className="mt-4 space-y-4"
            >
                {views.length === 0 && (
                    <p className="text-sm leading-relaxed text-slate-600" data-testid="coaching-ideas-empty">
                        {fillCoachingTemplate(copy.summaryFallback, { list: '—' })}
                    </p>
                )}
                {views.map((view) => (
                    <CoachingScriptArticle
                        key={view.objectiveId}
                        view={view}
                        signal={signalById.get(view.objectiveId)}
                        headingId={`${headingId}-${view.objectiveId}`}
                        copy={copy}
                        language={language}
                    />
                ))}
                <p className="text-xs leading-relaxed text-slate-600" data-testid="coaching-ideas-evidence-note">{copy.evidenceNote}</p>
            </div>
        </section>
    );
}

interface CoachingScriptArticleProps {
    view: CoachingScriptView;
    signal?: CoachingObjectiveSignal;
    headingId: string;
    copy: (typeof COACHING_CARD_COPY)['en'];
    language: CoachingLanguage;
}

function CoachingScriptArticle({ view, signal, headingId, copy, language }: CoachingScriptArticleProps) {
    const phrases = signal ? coachingReasonPhrases(signal, language) : [];
    return (
        <article
            className="rounded-2xl border border-slate-200 bg-slate-50 p-3"
            aria-labelledby={headingId}
            data-testid={`coaching-script-${view.objectiveId}`}
            data-signal={signal ? 'evidence' : 'starter'}
        >
            <header className="flex flex-wrap items-center gap-2">
                <Bug className="h-4 w-4 shrink-0" style={{ color: view.accentHex }} aria-hidden="true" />
                <h3 id={headingId} className="text-base font-black text-slate-900">
                    {view.objectiveTitle}
                    <span className="font-medium text-slate-600"> · {view.gremlinName}</span>
                </h3>
                <span
                    className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-700"
                    data-testid={`coaching-glyph-${view.objectiveId}`}
                >
                    {view.glyph}
                </span>
                <span
                    className={cn('rounded-full border px-2.5 py-0.5 text-xs font-bold', signal ? PICK_TAG_CLASS.evidence : PICK_TAG_CLASS.starter)}
                    data-testid={`coaching-pick-tag-${view.objectiveId}`}
                    data-pick={signal ? 'evidence' : 'starter'}
                >
                    {signal ? copy.pickedTag : copy.starterTag}
                </span>
            </header>
            {signal && phrases.length > 0 && (
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700" data-testid={`coaching-reasons-${view.objectiveId}`}>
                    {fillCoachingTemplate(copy.pickedBecause, { list: phrases.join(language === 'zh' ? '；' : ' · ') })}
                </p>
            )}

            <h4 className={cn('mt-3', SECTION_LABEL_CLASS)}>
                {view.activityTitle}
                <span className="font-medium normal-case tracking-normal text-slate-600"> · {copy.durationLabel}</span>
            </h4>
            <p className="mt-1 text-sm leading-relaxed text-slate-800">{view.twoMinuteActivity}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                <span className="font-bold text-slate-700">{copy.materialsLabel}</span> {view.materials}
            </p>

            <h4 className={cn('mt-3', SECTION_LABEL_CLASS)}>{copy.stepsLabel}</h4>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-slate-800">
                {view.steps.map((step, index) => (
                    <li key={`${view.objectiveId}-step-${index}`}>{step}</li>
                ))}
            </ol>

            <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3" data-testid={`coaching-ask-${view.objectiveId}`}>
                <h4 className="text-xs font-black uppercase tracking-wide text-blue-900">{copy.askLabel}</h4>
                <blockquote className="mt-1 text-sm font-medium leading-relaxed text-blue-950">“{view.sayThisInstead}”</blockquote>
            </div>

            <h4 className={cn('mt-3', SECTION_LABEL_CLASS)}>{copy.watchLabel}</h4>
            <p className="mt-1 text-sm leading-relaxed text-slate-800" data-testid={`coaching-watch-for-${view.objectiveId}`}>{view.watchFor}</p>
        </article>
    );
}
