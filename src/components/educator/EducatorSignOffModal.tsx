'use client';

import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, Bug, Check, CheckCircle2, ChevronLeft, ChevronRight, Info, Pencil, RotateCcw, ShieldCheck, X, XOctagon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import type { UnitPackItem } from '@/lib/data/unitPack';
import type { DistractorFeedbackEntry } from '@/lib/data/distractorFeedback';
import {
    hasBilingualCoaching,
    inspectStudioItemForSignOff,
    isBlockingSignOffCheck,
    resolveItemGremlin,
    type ItemQualityCheck
} from '@/lib/data/educatorSignOff';
import { objectiveTitle } from '@/lib/data/learningObjectives';
import { wrongOptionsOf } from '@/lib/data/printableWorksheet';
import { gremlinName } from '@/lib/data/gremlins';

/** One enabled studio item in the queue, keyed the way the studio keys it (so approvals and edits refer to the same entry). */
export interface SignOffQueueEntry {
    key: string;
    item: UnitPackItem;
}

interface EducatorSignOffModalProps {
    /** Exactly the enabled items the export will carry, in studio order. The queue steps through them one at a time. */
    items: readonly SignOffQueueEntry[];
    /** Keys the educator has approved so far (the studio owns this set; the queue only reports intent). */
    approvedKeys: ReadonlySet<string>;
    onApprove: (key: string) => void;
    onRevoke: (key: string) => void;
    /** Closes the queue and opens the inline editor on that exact item. */
    onEdit: (key: string, item: UnitPackItem) => void;
    onClose: () => void;
    /** The control that opened the queue; focus returns to it when the queue closes (falls back to the element focused at open time). */
    returnFocusTo?: RefObject<HTMLElement | null> | null;
    t: (typeof translations)['en'];
    language?: 'en' | 'zh';
}

type SignOffCopy = (typeof translations)['en']['educatorStudio']['signOff'];

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const FOCUSABLE_SELECTOR = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';
const BUTTON_CLASS = 'inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 px-4 py-2 text-sm font-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BUTTON_CLASS = cn(BUTTON_CLASS, 'border-border bg-background text-foreground hover:bg-secondary');
const BADGE_CLASS = 'rounded-full border border-border bg-background/70 px-2 py-0.5';
const SECTION_HEADING_CLASS = 'text-xs font-black uppercase tracking-wide text-slate-600 dark:text-foreground/80';

/** `"{current} of {total}"` → `"2 of 23"`; unknown placeholders are left as written. */
function fill(template: string, values: Record<string, string>): string {
    return Object.entries(values).reduce((text, [key, value]) => text.replace(`{${key}}`, value), template);
}

/** Own-property lookup, so an option text such as `constructor` can never shadow a coaching entry. */
function coachingFor(item: UnitPackItem, option: string): DistractorFeedbackEntry | undefined {
    const map = item.distractorFeedback;
    if (!map || !Object.prototype.hasOwnProperty.call(map, option)) return undefined;
    return map[option];
}

/** The first item still waiting for approval, or `0` when everything is already approved. */
function firstUnapprovedIndex(items: readonly SignOffQueueEntry[], approvedKeys: ReadonlySet<string>): number {
    const found = items.findIndex((entry) => !approvedKeys.has(entry.key));
    return found === -1 ? 0 : found;
}

/**
 * The next item after `from` (wrapping once) that is not approved; `from` itself is never the
 * answer, and `-1` means nothing else is waiting.
 */
function nextUnapprovedIndex(items: readonly SignOffQueueEntry[], approvedKeys: ReadonlySet<string>, from: number): number {
    for (let step = 1; step < items.length; step += 1) {
        const candidate = (from + step) % items.length;
        if (!approvedKeys.has(items[candidate].key)) return candidate;
    }
    return -1;
}

type CheckState = 'pass' | 'advisory' | 'blocking';

/**
 * Guided Educator Sign-Off Queue · Classroom Ecosystem V4 / R03.
 *
 * Steps through the enabled items one at a time so an educator can read each one, see its live
 * automatic audits (`inspectStudioItemForSignOff`), and approve it with an explicit click. There is
 * deliberately no "approve all" shortcut: the pack-level `educator-approved` stamp is earned only
 * when every item has been read and approved, and the studio clears an item's approval the moment
 * that item is edited again.
 *
 * Accessibility (V3/V4): a labelled `role="dialog"` with `aria-modal`, Escape to close, a Tab trap
 * that keeps focus inside, focus returned to the trigger on close, a focusable scroll region
 * (`role="region"` + `tabIndex={0}`), 44px controls, pass / advisory / blocking states carried by
 * an icon *and* text (never colour alone), WCAG AA contrast, no horizontal overflow at 375px, and
 * `useReducedMotion` to switch the entrance animation off. Every string is bilingual (EN/ZH).
 * Approvals are anonymous workflow stamps: nothing personal is read, shown, or stored.
 */
export function EducatorSignOffModal({ items, approvedKeys, onApprove, onRevoke, onEdit, onClose, returnFocusTo = null, t, language = 'en' }: EducatorSignOffModalProps) {
    const copy: SignOffCopy = t.educatorStudio.signOff;
    const isZh = language === 'zh';
    // Chinese badges read with a full-width colon; English ones with ": ".
    const colon = isZh ? '：' : ': ';
    const reduceMotion = useReducedMotion();
    const titleId = useId();
    const subtitleId = useId();
    const checksHeadingId = useId();
    const stemHeadingId = useId();
    const optionsHeadingId = useId();
    const coachingHeadingId = useId();
    const blockedId = useId();
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const closeRef = useRef<HTMLButtonElement | null>(null);
    const scrollRef = useRef<HTMLDivElement | null>(null);
    const returnFocusRef = useRef<HTMLElement | null>(null);
    // Opens on the first item still waiting, so a half-finished chapter resumes where it stopped.
    const [index, setIndex] = useState(() => firstUnapprovedIndex(items, approvedKeys));

    const total = items.length;
    const safeIndex = total > 0 ? Math.max(0, Math.min(index, total - 1)) : -1;
    const current = safeIndex >= 0 ? items[safeIndex] : undefined;
    const approved = current ? approvedKeys.has(current.key) : false;
    const allApproved = total > 0 && items.every((entry) => approvedKeys.has(entry.key));
    // Recomputed on every render so an edit handed back from the studio is re-audited at once.
    const inspection = current ? inspectStudioItemForSignOff(current.item) : null;
    const hasNextUnapproved = current ? nextUnapprovedIndex(items, approvedKeys, safeIndex) >= 0 : false;
    const gremlin = current ? resolveItemGremlin(current.item).gremlin : undefined;
    const roleLabel = current ? copy.roleLabels[current.item.assessmentRole as keyof SignOffCopy['roleLabels']] : undefined;
    const roleDetail = current && current.item.assessmentRole === 'delayed-probe'
        ? copy.stageLabels[current.item.probeStage as keyof SignOffCopy['stageLabels']]
        : current && current.item.assessmentRole === 'transfer'
            ? copy.distanceLabels[current.item.transferDistance as keyof SignOffCopy['distanceLabels']]
            : undefined;

    // Focus lands on Close when the queue opens and returns to the control that opened it when the queue closes.
    // The explicit `returnFocusTo` ref wins: a browser that does not focus a button on click (Safari, jsdom)
    // would otherwise leave `document.activeElement` on <body> at open time with nothing to return to.
    const returnFocusTargetRef = useRef<HTMLElement | null>(null);
    useEffect(() => {
        returnFocusTargetRef.current = returnFocusTo?.current ?? null;
    });
    useEffect(() => {
        returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        closeRef.current?.focus();
        return () => {
            const target = returnFocusTargetRef.current ?? returnFocusRef.current;
            if (target && document.contains(target)) target.focus();
        };
    }, []);

    // Escape closes; Tab and Shift+Tab cycle inside the dialog and never escape to the page behind it.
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

    // A new item always starts at the top of the review, whatever was scrolled before.
    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
    }, [safeIndex]);

    if (typeof document === 'undefined') return null;

    /** Approves the current item and moves on to the next one still waiting; the last approval stays put so the educator sees the finished state. */
    const handleApprove = () => {
        if (!current || approved || !inspection?.readyToApprove) return;
        onApprove(current.key);
        const future = new Set(approvedKeys);
        future.add(current.key);
        const next = nextUnapprovedIndex(items, future, safeIndex);
        if (next >= 0) setIndex(next);
    };

    const goToNextUnapproved = () => {
        const next = nextUnapprovedIndex(items, approvedKeys, safeIndex);
        if (next >= 0) setIndex(next);
    };

    const stateOf = (check: ItemQualityCheck): CheckState => (check.passed ? 'pass' : isBlockingSignOffCheck(check.id) ? 'blocking' : 'advisory');
    const stateLabel = (state: CheckState) => (state === 'pass' ? copy.statePass : state === 'blocking' ? copy.stateBlocking : copy.stateAdvisory);
    const wrongOptions = current ? wrongOptionsOf(current.item) : [];

    return createPortal(
        <div
            className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/70 backdrop-blur-sm sm:items-center sm:p-4"
            onClick={onClose}
            data-testid="signoff-backdrop"
        >
            <motion.div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={subtitleId}
                data-testid="signoff-modal"
                data-export-private="true"
                data-reduce-motion={reduceMotion ? 'true' : 'false'}
                data-approved={approved ? 'true' : 'false'}
                data-ready={inspection ? (inspection.readyToApprove ? 'true' : 'false') : 'false'}
                initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.2 }}
                onClick={(event) => event.stopPropagation()}
                className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-border bg-background text-foreground shadow-2xl sm:rounded-3xl"
            >
                <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
                    <div className="min-w-0">
                        <h2 id={titleId} className="text-lg font-black leading-tight text-foreground">{copy.dialogTitle}</h2>
                        <p id={subtitleId} className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-foreground/80">{copy.dialogSubtitle}</p>
                    </div>
                    <button
                        ref={closeRef}
                        type="button"
                        onClick={onClose}
                        aria-label={copy.close}
                        data-testid="signoff-close"
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-border bg-background text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                {current && inspection ? (
                    <>
                        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-secondary/40 px-4 py-2">
                            <button
                                type="button"
                                onClick={() => setIndex(Math.max(0, safeIndex - 1))}
                                disabled={safeIndex === 0}
                                aria-label={copy.previous}
                                data-testid="signoff-previous"
                                className={cn(SECONDARY_BUTTON_CLASS, 'px-3')}
                            >
                                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                                {copy.previous}
                            </button>
                            <span data-testid="signoff-position" className="rounded-full border border-border bg-background px-3 py-1 text-xs font-black uppercase tracking-wide tabular-nums text-foreground">
                                {fill(copy.position, { current: String(safeIndex + 1), total: String(total) })}
                            </span>
                            <button
                                type="button"
                                onClick={() => setIndex(Math.min(total - 1, safeIndex + 1))}
                                disabled={safeIndex === total - 1}
                                aria-label={copy.next}
                                data-testid="signoff-next"
                                className={cn(SECONDARY_BUTTON_CLASS, 'px-3')}
                            >
                                {copy.next}
                                <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                onClick={goToNextUnapproved}
                                disabled={!hasNextUnapproved}
                                data-testid="signoff-next-unapproved"
                                className={cn(SECONDARY_BUTTON_CLASS, 'px-3')}
                            >
                                <ChevronRight className="h-4 w-4" aria-hidden="true" />
                                {copy.nextUnapproved}
                            </button>
                            <span data-testid="signoff-queue-progress" className="ml-auto rounded-full border border-border bg-background px-3 py-1 text-xs font-bold tabular-nums text-foreground">
                                {fill(copy.openProgress, { approved: String(items.filter((entry) => approvedKeys.has(entry.key)).length), total: String(total) })}
                            </span>
                        </div>

                        <div
                            ref={scrollRef}
                            role="region"
                            aria-label={copy.scrollLabel}
                            tabIndex={0}
                            data-testid="signoff-scroll-region"
                            className="flex-1 overflow-y-auto px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                        >
                            {allApproved && (
                                <div
                                    role="status"
                                    data-testid="signoff-all-approved"
                                    className="mb-3 flex items-start gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm font-semibold leading-relaxed text-emerald-700 dark:text-emerald-300"
                                >
                                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                    <span>
                                        <span className="block font-black">{copy.allApprovedTitle}</span>
                                        {fill(copy.allApprovedBody, { total: String(total) })}
                                    </span>
                                </div>
                            )}

                            <article className="space-y-4" data-testid="signoff-item" data-item-id={current.item.id}>
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black uppercase tracking-wide">
                                    <span className={BADGE_CLASS}>{copy.objective}{colon}{objectiveTitle(current.item.learningObjectiveId, language)}</span>
                                    {roleLabel && (
                                        <span className={cn(BADGE_CLASS, 'break-words')} data-testid="signoff-role">
                                            {copy.role}{colon}{roleLabel}{roleDetail ? ` · ${roleDetail}` : ''}
                                        </span>
                                    )}
                                    {gremlin && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-current/20 px-2 py-0.5 text-foreground" data-testid="signoff-gremlin">
                                            <Bug className="h-3 w-3" style={{ color: gremlin.accent.hex }} aria-hidden="true" />
                                            {copy.gremlin}{colon}{gremlinName(gremlin, language)}
                                        </span>
                                    )}
                                    <span
                                        data-testid="signoff-approval-state"
                                        data-state={approved ? 'approved' : 'pending'}
                                        className={cn(
                                            'rounded-full border px-2 py-0.5',
                                            approved ? 'border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                                        )}
                                    >
                                        {approved ? <Check className="mr-1 inline h-3 w-3 align-[-2px]" aria-hidden="true" /> : null}
                                        {copy.approvalState}{colon}{approved ? copy.approved : copy.needsReview}
                                    </span>
                                </div>

                                <section aria-labelledby={stemHeadingId}>
                                    <h3 id={stemHeadingId} className={SECTION_HEADING_CLASS}>{copy.stem}</h3>
                                    <p data-testid="signoff-stem" className="mt-1 break-words text-base font-semibold leading-relaxed text-foreground">{current.item.question}</p>
                                </section>

                                <section aria-labelledby={optionsHeadingId}>
                                    <h3 id={optionsHeadingId} className={SECTION_HEADING_CLASS}>{copy.options}</h3>
                                    <ol className="mt-1 grid gap-1.5" data-testid="signoff-options">
                                        {current.item.options.map((option, optionIndex) => {
                                            const correct = optionIndex === current.item.correctIndex;
                                            return (
                                                <li
                                                    key={`${option}-${optionIndex}`}
                                                    data-testid={`signoff-option-${optionIndex}`}
                                                    data-answer={correct ? 'true' : 'false'}
                                                    className={cn(
                                                        'flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border px-3 py-2 text-sm leading-relaxed text-foreground',
                                                        correct ? 'border-2 border-primary bg-primary/5 font-bold' : 'border-border bg-background/60'
                                                    )}
                                                >
                                                    <span className="shrink-0 font-black tabular-nums">{OPTION_LETTERS[optionIndex]}.</span>
                                                    <span className="min-w-0 flex-1 break-words">{option}</span>
                                                    {correct && (
                                                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-primary-foreground">
                                                            <Check className="h-3 w-3" aria-hidden="true" />
                                                            {copy.answerKey}
                                                        </span>
                                                    )}
                                                </li>
                                            );
                                        })}
                                    </ol>
                                </section>

                                <dl className="grid gap-3 sm:grid-cols-2">
                                    <div className="rounded-xl border border-border bg-background/60 p-3">
                                        <dt className={SECTION_HEADING_CLASS}>{copy.hint}</dt>
                                        <dd data-testid="signoff-hint" className={cn('mt-1 break-words text-sm leading-relaxed', current.item.hint ? 'text-foreground' : 'italic text-slate-600 dark:text-foreground/80')}>
                                            {current.item.hint ?? copy.noHint}
                                        </dd>
                                    </div>
                                    <div className="rounded-xl border border-border bg-background/60 p-3">
                                        <dt className={SECTION_HEADING_CLASS}>{copy.explanation}</dt>
                                        <dd data-testid="signoff-explanation" className="mt-1 break-words text-sm leading-relaxed text-foreground">{current.item.explanation}</dd>
                                    </div>
                                </dl>

                                <section aria-labelledby={coachingHeadingId}>
                                    <h3 id={coachingHeadingId} className={SECTION_HEADING_CLASS}>{copy.coaching}</h3>
                                    <ul className="mt-1 grid gap-2" data-testid="signoff-coaching">
                                        {wrongOptions.map((option) => {
                                            const entry = coachingFor(current.item, option);
                                            const state = hasBilingualCoaching(entry) ? 'bilingual' : entry?.tip ? 'partial' : 'missing';
                                            return (
                                                <li key={option} data-testid={`signoff-coaching-${current.item.options.indexOf(option)}`} data-state={state} className="rounded-xl border border-border bg-secondary/30 p-3">
                                                    <p className="break-words text-sm font-bold text-foreground">{fill(copy.coachingPrompt, { option })}</p>
                                                    {entry?.tip && <p lang="en" className="mt-1 break-words text-sm leading-relaxed text-foreground">{entry.tip}</p>}
                                                    {entry?.tipZh && <p lang="zh-CN" className="mt-1 break-words text-sm leading-relaxed text-foreground">{entry.tipZh}</p>}
                                                    {!entry?.tip && <p className="mt-1 text-sm italic text-slate-600 dark:text-foreground/80">{copy.coachingMissing}</p>}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </section>

                                <section aria-labelledby={checksHeadingId}>
                                    <h3 id={checksHeadingId} className={SECTION_HEADING_CLASS}>{copy.checksTitle}</h3>
                                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-foreground/80">{copy.checksHint}</p>
                                    <ul className="mt-2 grid gap-2" data-testid="signoff-checks">
                                        {inspection.checks.map((check) => {
                                            const state = stateOf(check);
                                            const Icon = state === 'pass' ? CheckCircle2 : state === 'blocking' ? XOctagon : Info;
                                            return (
                                                <li
                                                    key={check.id}
                                                    data-testid={`signoff-check-${check.id}`}
                                                    data-state={state}
                                                    className={cn(
                                                        'flex items-start gap-2 rounded-xl border p-3 text-sm leading-relaxed',
                                                        state === 'pass' && 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
                                                        state === 'advisory' && 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200',
                                                        state === 'blocking' && 'border-red-700/40 bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300'
                                                    )}
                                                >
                                                    <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                                    <div className="min-w-0 flex-1 break-words">
                                                        <p className="font-black">
                                                            <span className="mr-1.5 inline-block rounded-full border border-current/40 px-2 py-0.5 text-[11px] uppercase tracking-wide">{stateLabel(state)}</span>
                                                            {copy.checkLabels[check.id]}
                                                        </p>
                                                        <p className="mt-1" lang={isZh ? 'zh-CN' : 'en'}>{isZh ? check.detailZh : check.detail}</p>
                                                    </div>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </section>
                            </article>
                        </div>

                        <div className="border-t border-border px-4 py-3">
                            <p className="sr-only" role="status" data-testid="signoff-announcement">
                                {fill(copy.liveAnnouncement, { current: String(safeIndex + 1), total: String(total), state: approved ? copy.approved : copy.needsReview })}
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {approved ? (
                                    <button
                                        type="button"
                                        onClick={() => onRevoke(current.key)}
                                        data-testid="signoff-revoke-item"
                                        className={cn(SECONDARY_BUTTON_CLASS)}
                                    >
                                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                                        {copy.revoke}
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={handleApprove}
                                        disabled={!inspection.readyToApprove}
                                        aria-describedby={inspection.readyToApprove ? undefined : blockedId}
                                        data-testid="signoff-approve-item"
                                        className={cn(BUTTON_CLASS, 'border-primary bg-primary text-primary-foreground hover:bg-primary/90')}
                                    >
                                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                        {copy.approve}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => onEdit(current.key, current.item)}
                                    data-testid="signoff-edit-item"
                                    className={SECONDARY_BUTTON_CLASS}
                                >
                                    <Pencil className="h-4 w-4" aria-hidden="true" />
                                    {copy.edit}
                                </button>
                            </div>
                            {!approved && !inspection.readyToApprove && (
                                <p
                                    id={blockedId}
                                    role="alert"
                                    data-testid="signoff-blocked"
                                    className="mt-2 flex items-start gap-1.5 text-sm font-semibold leading-relaxed text-red-700 dark:text-red-300"
                                >
                                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                    {copy.blockedExplain}
                                </p>
                            )}
                            <p className="mt-3 flex items-start gap-1.5 text-xs font-semibold leading-relaxed text-slate-600 dark:text-foreground/80" data-testid="signoff-privacy">
                                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>{copy.privacyNote}</span>
                            </p>
                        </div>
                    </>
                ) : (
                    <div className="px-4 py-6 text-center" data-testid="signoff-empty">
                        <p className="text-sm font-black text-foreground">{copy.emptyTitle}</p>
                        <p className="mt-1 text-sm text-slate-600 dark:text-foreground/80">{copy.emptyBody}</p>
                    </div>
                )}
            </motion.div>
        </div>,
        document.body
    );
}
