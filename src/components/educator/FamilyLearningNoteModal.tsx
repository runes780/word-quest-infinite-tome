'use client';

import { useEffect, useId, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Printer, ShieldCheck, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import { openNodePrintView } from '@/lib/exportReport';
import { buildFamilyLearningNoteModel, type FamilyLearningNoteModel, type LongitudinalTrajectoryDigest } from '@/lib/data/longitudinalTrajectory';
import type { EducatorCoachingScript } from '@/lib/data/educatorCoachingScripts';

interface FamilyLearningNoteModalProps {
    /** The four-week digest the note is built from. Only counts and week-level date keys enter the paper. */
    digest: LongitudinalTrajectoryDigest;
    /** The one 2-minute coaching takeaway printed on the paper (the dashboard's top pick); omitted → the calm starter. */
    coachingScript?: EducatorCoachingScript | null;
    onClose: () => void;
    /** The control that opened the preview; focus returns to it when the preview closes (falls back to the element focused at open time). */
    returnFocusTo?: RefObject<HTMLElement | null> | null;
    /** Fired after the print view is opened, so the dashboard can keep its export audit trail. */
    onExported?: () => void;
    t: (typeof translations)['en'];
    language?: 'en' | 'zh';
    /** Strictly an anonymous seat label from the fixed seat catalog; anything else is dropped before it reaches the paper. */
    seatLabel?: string | null;
}

type NoteChromeCopy = (typeof translations)['en']['longitudinal']['note'];

const FOCUSABLE_SELECTOR = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';
const BUTTON_CLASS = 'inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 px-4 py-2 text-sm font-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2';
const PAPER_SECTION_CLASS = 'mt-4 break-inside-avoid';
const PAPER_HEADING_CLASS = 'text-[11px] font-black uppercase tracking-widest text-slate-600';

/** Trend pills on paper: fixed light surface, slate ink, WCAG AA in both themes (the sheet never uses dark tokens). */
const PAPER_TREND_CLASS: Record<FamilyLearningNoteModel['trend']['kind'], string> = {
    rising: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    steady: 'border-blue-300 bg-blue-50 text-blue-900',
    'more-support': 'border-amber-300 bg-amber-50 text-amber-900',
    insufficient: 'border-slate-300 bg-slate-100 text-slate-800'
};

const PAPER_GREMLIN_CLASS: Record<FamilyLearningNoteModel['gremlins'][number]['status'], string> = {
    quieting: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    active: 'border-amber-300 bg-amber-50 text-amber-900',
    emerging: 'border-blue-300 bg-blue-50 text-blue-900'
};

interface PaperProps {
    model: FamilyLearningNoteModel;
    printRef: RefObject<HTMLElement | null>;
}

/**
 * The printable one-page Family Learning Note. Pure presentation of a `FamilyLearningNoteModel`:
 * there is no input, no name field, and no raw question text anywhere on the sheet. It is a fixed
 * white paper with slate ink, so it reads the same in light and dark themes and in print.
 */
function FamilyLearningNotePaper({ model, printRef }: PaperProps) {
    const { columns } = model;
    return (
        <article
            ref={printRef}
            lang={model.language === 'zh' ? 'zh-CN' : 'en'}
            data-testid="family-learning-note-paper"
            data-language={model.language}
            className="mx-auto w-full max-w-[210mm] bg-white p-6 text-slate-900 shadow sm:p-8 print:max-w-none print:p-0 print:shadow-none"
        >
            <header className="border-b-2 border-slate-900 pb-3">
                <p className={PAPER_HEADING_CLASS}>{model.eyebrow}</p>
                <h3 className="font-display mt-1 text-2xl font-black leading-tight text-slate-900" data-testid="family-note-title">{model.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{model.subtitle}</p>
                <p className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-sm font-semibold text-slate-900" data-testid="family-note-meta">
                    <span>{model.seatLine}</span>
                    <span>{model.windowLabel}</span>
                </p>
            </header>

            <section className={cn(PAPER_SECTION_CLASS, 'border-l-4 border-slate-900 pl-3')} data-testid="family-note-trend">
                <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-black', PAPER_TREND_CLASS[model.trend.kind])} data-trend={model.trend.kind}>
                    {model.trend.label}
                </span>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-800">{model.trend.detail}</p>
            </section>

            <section className={PAPER_SECTION_CLASS} data-testid="family-note-weeks">
                <p className="text-xs leading-relaxed text-slate-600">{model.tableCaption}</p>
                <table className="mt-2 w-full border-collapse text-sm">
                    <caption className="sr-only">{model.tableCaption}</caption>
                    <thead>
                        <tr className="border-b-2 border-slate-900 text-left">
                            <th scope="col" className="py-1.5 pr-2 font-black text-slate-900">{columns.week}</th>
                            <th scope="col" className="px-2 py-1.5 text-right font-black text-slate-900">{columns.attempts}</th>
                            <th scope="col" className="px-2 py-1.5 text-right font-black text-slate-900">{columns.independent}</th>
                            <th scope="col" className="px-2 py-1.5 text-right font-black text-slate-900">{columns.day1}</th>
                            <th scope="col" className="px-2 py-1.5 text-right font-black text-slate-900">{columns.day7}</th>
                            <th scope="col" className="py-1.5 pl-2 text-right font-black text-slate-900">{columns.repairs}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {model.weeks.map((week) => (
                            <tr key={week.weekIndex} className="border-b border-slate-300" data-testid={`family-note-week-${week.weekIndex}`}>
                                <th scope="row" className="py-1.5 pr-2 text-left font-bold text-slate-900">
                                    {week.label}
                                    <span className="block text-xs font-normal text-slate-600">{week.dateRange}</span>
                                </th>
                                <td className="px-2 py-1.5 text-right tabular-nums">{week.attempts}</td>
                                <td className="px-2 py-1.5 text-right font-bold tabular-nums">{week.independentShare}</td>
                                <td className="px-2 py-1.5 text-right tabular-nums">{week.echoes24h}</td>
                                <td className="px-2 py-1.5 text-right tabular-nums">{week.echoes7d}</td>
                                <td className="py-1.5 pl-2 text-right tabular-nums">{week.repairs}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">{model.tableLegend}</p>
            </section>

            <section className={PAPER_SECTION_CLASS} data-testid="family-note-retention">
                <h4 className={PAPER_HEADING_CLASS}>{model.retentionTitle}</h4>
                <dl className="mt-1.5 grid grid-cols-3 gap-2">
                    {model.retention.map((row) => (
                        <div key={row.label} className="rounded-lg border border-slate-400 px-2.5 py-1.5">
                            <dt className="text-[11px] font-bold leading-tight text-slate-600">{row.label}</dt>
                            <dd className="text-xl font-black tabular-nums text-slate-900">{row.value}</dd>
                        </div>
                    ))}
                </dl>
            </section>

            <section className={PAPER_SECTION_CLASS} data-testid="family-note-gremlins">
                <h4 className={PAPER_HEADING_CLASS}>{model.gremlinsTitle}</h4>
                {model.gremlins.length > 0 ? (
                    <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {model.gremlins.map((gremlin) => (
                            <li
                                key={gremlin.gremlinId}
                                className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold', PAPER_GREMLIN_CLASS[gremlin.status])}
                                data-testid={`family-note-gremlin-${gremlin.gremlinId}`}
                                data-status={gremlin.status}
                            >
                                <span aria-hidden="true" className="font-mono text-[11px]">{gremlin.glyph}</span>
                                <span>{gremlin.gremlinName}</span>
                                <span>· {gremlin.statusLabel}</span>
                                <span className="tabular-nums">· {gremlin.earlierSlips} → {gremlin.recentSlips}</span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="mt-1.5 text-sm text-slate-700" data-testid="family-note-gremlins-empty">{model.gremlinsEmpty}</p>
                )}
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{model.gremlinsHint}</p>
            </section>

            <section className={cn(PAPER_SECTION_CLASS, 'rounded-lg border border-slate-400 p-3')} data-testid="family-note-suggestion" data-suggestion={model.suggestion.kind}>
                <h4 className={PAPER_HEADING_CLASS}>{model.suggestionTitle}</h4>
                <p className="mt-1 text-base font-black text-slate-900">{model.suggestion.title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-slate-800">{model.suggestion.body}</p>
            </section>

            {/* The one 2-minute coaching takeaway: fixed authored copy (never generated, never a name), two lines, no control. */}
            <section className={cn(PAPER_SECTION_CLASS, 'rounded-lg border border-slate-400 p-3')} data-testid="family-note-coaching">
                <h4 className={PAPER_HEADING_CLASS}>{model.coaching.title}</h4>
                <p className="mt-1 text-sm font-black leading-relaxed text-slate-900">
                    {model.coaching.objectiveTitle}
                    <span className="font-medium text-slate-600"> · </span>
                    {model.coaching.gremlinName}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-800">
                    <span className="font-bold text-slate-900">{model.coaching.askLabel}</span>
                    “{model.coaching.ask}”
                </p>
                <p className="mt-0.5 text-sm leading-relaxed text-slate-800">
                    <span className="font-bold text-slate-900">{model.coaching.watchLabel}</span>
                    {model.coaching.watchFor}
                </p>
            </section>

            <footer className={PAPER_SECTION_CLASS}>
                <p className="border-2 border-slate-900 p-2.5 text-sm font-bold leading-relaxed text-slate-900" data-testid="family-note-disclaimer">
                    {model.disclaimer}
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                        <h4 className={PAPER_HEADING_CLASS}>{model.basedOnTitle}</h4>
                        <ul className="mt-1 space-y-0.5 text-xs leading-relaxed text-slate-800">
                            {model.basedOn.map((line) => <li key={line}>• {line}</li>)}
                        </ul>
                    </div>
                    <div>
                        <h4 className={PAPER_HEADING_CLASS}>{model.neverTitle}</h4>
                        <ul className="mt-1 space-y-0.5 text-xs leading-relaxed text-slate-800">
                            {model.never.map((line) => <li key={line}>• {line}</li>)}
                        </ul>
                    </div>
                </div>
                <p className="mt-3 border-t border-slate-400 pt-2 text-[11px] leading-relaxed text-slate-600" data-testid="family-note-footer">{model.footer}</p>
            </footer>
        </article>
    );
}

/**
 * Printable 1-Page Family Learning Note · Classroom Ecosystem V4 / R07.
 *
 * An accessible preview of the note (`role="dialog"`, `aria-modal`, labelled by its title and
 * described by its subtitle, Escape to close, a Tab trap, focus moved to Close on open and returned
 * to the trigger on close, `useReducedMotion`, 44px controls) over a fixed-light paper sheet. On a
 * phone the sheet is taller than the dialog, so the preview is a labelled, focusable scroll region
 * (`role="region"` + `tabIndex={0}`), which keeps the full-page axe gate
 * (`scrollable-region-focusable`) green at 375px.
 *
 * Privacy: the paper is built by `buildFamilyLearningNoteModel`, so it has no student-name input,
 * no question text, and an explicit evidence-boundary disclaimer. "Print 1-Page Note" hands the
 * paper node alone to `openNodePrintView`, which strips anything marked `data-export-private`; the
 * dialog chrome (controls, privacy note) carries that attribute too, so it can never reach a
 * printout even if a future change exports the whole dialog.
 */
export function FamilyLearningNoteModal({ digest, coachingScript = null, onClose, returnFocusTo = null, onExported, t, language = 'en', seatLabel = null }: FamilyLearningNoteModalProps) {
    const copy: NoteChromeCopy = t.longitudinal.note;
    const reduceMotion = useReducedMotion();
    const titleId = useId();
    const subtitleId = useId();
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const closeRef = useRef<HTMLButtonElement | null>(null);
    const printRef = useRef<HTMLElement | null>(null);
    const model = buildFamilyLearningNoteModel(digest, { language, seatLabel, coachingScript });

    // Focus lands on Close when the preview opens and returns to the control that opened it when it closes.
    // The explicit `returnFocusTo` ref wins: a browser that does not focus a button on click (Safari, jsdom)
    // would otherwise leave `document.activeElement` on <body> at open time with nothing to return to.
    const returnFocusTargetRef = useRef<HTMLElement | null>(null);
    useEffect(() => {
        returnFocusTargetRef.current = returnFocusTo?.current ?? null;
    });
    useEffect(() => {
        const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        closeRef.current?.focus();
        return () => {
            const target = returnFocusTargetRef.current ?? previouslyFocused;
            if (target && document.contains(target)) target.focus();
        };
    }, []);

    // Escape closes; Tab and Shift+Tab cycle inside the dialog and never escape to the dashboard behind it.
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
                return;
            }
            if (event.key !== 'Tab') return;
            const dialog = dialogRef.current;
            if (!dialog) return;
            const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
            if (focusable.length === 0) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            const active = document.activeElement;
            const outside = !dialog.contains(active);
            if (event.shiftKey && (active === first || outside)) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && (active === last || outside)) {
                event.preventDefault();
                first.focus();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    if (typeof document === 'undefined') return null;

    const handlePrint = () => {
        if (!printRef.current) return;
        openNodePrintView(printRef.current, model.printTitle);
        onExported?.();
    };

    return createPortal(
        <div
            className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/70 backdrop-blur-sm sm:items-center sm:p-4 print:static print:block print:bg-transparent print:p-0 print:backdrop-blur-none"
            onClick={onClose}
            data-testid="family-note-backdrop"
        >
            <motion.div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={subtitleId}
                data-testid="family-note-modal"
                data-reduce-motion={reduceMotion ? 'true' : 'false'}
                initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.2 }}
                onClick={(event) => event.stopPropagation()}
                className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:rounded-3xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:shadow-none"
            >
                <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 print:hidden" data-export-private="true">
                    <div className="min-w-0">
                        <h2 id={titleId} className="text-lg font-black leading-tight text-slate-900">{copy.dialogTitle}</h2>
                        <p id={subtitleId} className="mt-1 text-sm leading-relaxed text-slate-600">{copy.dialogSubtitle}</p>
                    </div>
                    <button
                        ref={closeRef}
                        type="button"
                        onClick={onClose}
                        aria-label={copy.close}
                        data-testid="family-note-close"
                        data-export-private="true"
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 print:hidden" data-export-private="true">
                    <button
                        type="button"
                        onClick={handlePrint}
                        data-testid="family-note-print"
                        data-export-private="true"
                        className={cn(BUTTON_CLASS, 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800')}
                    >
                        <Printer className="h-4 w-4" aria-hidden="true" />
                        {copy.print}
                    </button>
                    <p className="min-w-0 flex-1 text-xs font-semibold leading-relaxed text-slate-600" data-testid="family-note-privacy">
                        <ShieldCheck className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
                        {copy.privacyNote}
                    </p>
                </div>

                <div
                    role="region"
                    aria-label={copy.scrollLabel}
                    tabIndex={0}
                    data-testid="family-note-scroll-region"
                    className="flex-1 overflow-y-auto bg-slate-100 p-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-700 sm:p-5 print:overflow-visible print:bg-transparent print:p-0"
                >
                    <FamilyLearningNotePaper model={model} printRef={printRef} />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-4 py-3 print:hidden" data-export-private="true">
                    <button
                        type="button"
                        onClick={onClose}
                        data-testid="family-note-close-footer"
                        data-export-private="true"
                        className={cn(BUTTON_CLASS, 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100')}
                    >
                        {copy.close}
                    </button>
                </div>
            </motion.div>
        </div>,
        document.body
    );
}
