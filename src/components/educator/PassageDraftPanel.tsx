'use client';

/**
 * Passage-to-Pack Draft Assistant · Classroom Ecosystem V4 / R06.
 *
 * The Pack Studio's third source: a teacher pastes a short English passage (or loads one of two
 * synthetic samples) and presses **Generate Local Draft (Zero AI)**. The deterministic engine in
 * `passagePackDrafter.ts` turns it into candidate Spot & Fix, Sentence Builder, Evidence Highlight,
 * and Listen First practice items — on this device, with no network, no API key, and no AI. The
 * same passage always drafts the same items, so what the teacher reviews is exactly what they get.
 *
 * The panel is stateless: the studio owns the passage text and the last engine result (so both survive a
 * source switch, and the list below can never silently disagree with the passage above), and the drafted
 * items are lifted into the studio through `onDraftReady`, where they land in the ordinary item list and go
 * through the same edit (`StudioItemEditor`), sign-off (`EducatorSignOffModal`), share, print, playtest,
 * and `.wqpack.json` export flows as any other source. Nothing is auto-approved: every draft is
 * `practice` / `educator-edited` and the educator sign-off queue stays the one human gate.
 *
 * Privacy: a live `role="alert"` warning appears the moment the passage contains an obvious email
 * address or phone number (`detectPassagePrivacyWarning`) and names what to remove. Like the engine,
 * the panel warns rather than blocks — a false positive must never trap a teacher — but the warning
 * stays visible after generation and the status repeats it, because every draft still has to be read
 * and signed off by a human before it reaches a classroom. The passage and the drafts live in studio
 * memory only: nothing is persisted, uploaded, or written into an export beyond the lesson content
 * the teacher signs off, and the card is marked `data-export-private="true"` like the rest of the
 * educator controls.
 *
 * Accessibility: a labelled `<textarea>` described by the privacy reminder, a labelled sample group
 * with `aria-pressed` toggles, a primary ≥ 44px Generate button, `role="alert"` for the privacy
 * warning and for a failed draft, a polite `role="status"` summary after a successful one, every
 * text node carrying its language, and `min-w-0` / `max-w-full` / `break-words` / `flex-wrap` so
 * the card never overflows a 375px viewport.
 *
 * Colour: the educator card the studio lives on is an always-light `bg-slate-50`, and the studio's own
 * secondary text, accent headings, and status banners are light-surface colours placed directly on it.
 * This card follows that exact convention (no themed surface between the card and its text), so every
 * ratio is ≥ 5:1 on the light surface and stays readable under the app's class-based dark theme as well.
 */

import { useId, useMemo } from 'react';
import { AlertTriangle, BotOff, CheckCircle2, FlaskConical, ShieldAlert, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import {
    DRAFT_MECHANICS,
    MAX_DRAFT_PASSAGE_CHARS,
    SAMPLE_DRAFT_PASSAGES,
    detectPassagePrivacyWarning,
    draftItemsFromPassage,
    type DraftMechanic,
    type PassageDraftResult,
    type PassagePrivacyReason
} from '@/lib/data/passagePackDrafter';

interface PassageDraftPanelProps {
    t: (typeof translations)['en'];
    language?: 'en' | 'zh';
    /** The passage text, owned by the studio so it survives a source switch; the panel never stores it itself. */
    passage: string;
    onPassageChange: (passage: string) => void;
    /**
     * The studio's last draft result — exactly what `onDraftReady` last handed over — shown as the polite summary
     * after a successful draft or the alert after a failed one; `null` before the first Generate.
     */
    result: PassageDraftResult | null;
    /**
     * Called on every Generate press with the engine's result (never thrown): `ok === true` carries the
     * items, and `ok === false` carries none, so the studio can drop a previous draft that no longer
     * matches the passage. `suggestedTitle` / `suggestedTitleZh` are offered only while the textarea
     * holds a synthetic sample exactly, and only together with a successful draft.
     */
    onDraftReady: (result: PassageDraftResult, suggestedTitle?: string, suggestedTitleZh?: string) => void;
    /** How many drafted items the studio list currently holds; shown as a quiet live count when provided. */
    currentCount?: number;
}

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';
/** The studio's own secondary-text colour, placed directly on the always-light educator card like its subtitle. */
const SECONDARY_TEXT = 'text-slate-600';

/** Replaces every `{placeholder}` and leaves unknown ones as written. */
function fill(template: string, values: Record<string, string>): string {
    return Object.entries(values).reduce((text, [key, value]) => text.replace(`{${key}}`, value), template);
}

/** "an email address and a phone number" / "电子邮件地址和电话号码" — each reason once, in the detector's fixed order. */
function joinReasons(reasons: readonly PassagePrivacyReason[], labels: Record<PassagePrivacyReason, string>, conjunction: string): string {
    return reasons.map((reason) => labels[reason]).join(conjunction);
}

export function PassageDraftPanel({ t, language = 'en', passage, onPassageChange, result, onDraftReady, currentCount }: PassageDraftPanelProps) {
    const copy = t.educatorStudio.passage;
    const isZh = language === 'zh';
    const lang = isZh ? 'zh-CN' : 'en';
    const headingId = useId();
    const textareaId = useId();
    const reminderId = useId();
    const privacyId = useId();

    // Live, on every keystroke: the same detector the engine uses, so the warning and the result can never disagree.
    const privacy = useMemo(() => detectPassagePrivacyWarning(passage), [passage]);
    // A sample is "loaded" exactly while the textarea holds its text verbatim; one edit and the title is no longer suggested.
    const activeSample = useMemo(() => SAMPLE_DRAFT_PASSAGES.find((sample) => sample.text === passage), [passage]);

    const generate = () => {
        const next = draftItemsFromPassage({ passage });
        if (next.ok && activeSample) onDraftReady(next, activeSample.title, activeSample.titleZh);
        else onDraftReady(next);
    };

    const mechanicsDrafted = DRAFT_MECHANICS.filter((mechanic) => (result?.summary.byMechanic[mechanic] ?? 0) > 0);
    const reasonText = joinReasons(privacy.reasons, copy.privacyReason, isZh ? '和' : ' and ');

    return (
        <section
            aria-labelledby={headingId}
            data-export-private="true"
            data-testid="passage-draft-panel"
            className="min-w-0 max-w-full rounded-2xl border-2 border-primary/30 bg-slate-100/40 p-3 sm:p-4"
        >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <h3 id={headingId} className="min-w-0 break-words text-xs font-black uppercase tracking-wide text-primary">
                    {copy.title}
                </h3>
                <span className="inline-flex min-w-0 items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-primary">
                    <BotOff className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span lang={lang} className="min-w-0 break-words">{copy.badge}</span>
                </span>
            </div>
            <p className={cn('mt-1 break-words text-sm leading-relaxed', SECONDARY_TEXT)}>
                <span lang={lang}>{copy.subtitle}</span>
            </p>

            <label htmlFor={textareaId} className={cn('mt-3 block text-xs font-black uppercase tracking-wide', SECONDARY_TEXT)}>
                {copy.inputLabel}
                <textarea
                    id={textareaId}
                    value={passage}
                    onChange={(event) => onPassageChange(event.target.value)}
                    rows={7}
                    maxLength={MAX_DRAFT_PASSAGE_CHARS}
                    spellCheck={false}
                    autoComplete="off"
                    aria-describedby={privacy.hasWarning ? `${reminderId} ${privacyId}` : reminderId}
                    data-testid="passage-draft-input"
                    className={cn('mt-1 block min-h-[44px] w-full min-w-0 max-w-full resize-y rounded-xl border border-border bg-background px-3 py-2 text-sm font-medium leading-relaxed text-foreground', FOCUS_RING)}
                />
            </label>
            <p id={reminderId} className={cn('mt-1 flex min-w-0 items-start gap-1.5 text-xs font-semibold leading-relaxed', SECONDARY_TEXT)} data-testid="passage-privacy-reminder">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span lang={lang} className="min-w-0 break-words">{copy.privacyReminder}</span>
            </p>

            {privacy.hasWarning && (
                <div
                    id={privacyId}
                    role="alert"
                    data-testid="passage-privacy-warning"
                    data-reasons={privacy.reasons.join(' ')}
                    className="mt-3 min-w-0 break-words rounded-xl border border-red-700/40 bg-red-50 p-3 text-sm font-semibold text-red-700"
                >
                    <p className="flex min-w-0 items-start gap-1.5 font-black">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span lang={lang} className="min-w-0 break-words">{copy.privacyWarningTitle}</span>
                    </p>
                    <p lang={lang} className="mt-1 min-w-0 break-words">{fill(copy.privacyWarningBody, { reasons: reasonText })}</p>
                    <ul className="mt-1.5 flex min-w-0 flex-wrap gap-1.5" data-testid="passage-privacy-reasons">
                        {privacy.reasons.map((reason) => (
                            <li
                                key={reason}
                                data-testid={`passage-privacy-reason-${reason}`}
                                className="rounded-full border border-red-700/40 bg-slate-50 px-2 py-0.5 text-[11px] font-black uppercase tracking-wide"
                            >
                                <span lang={lang}>{copy.privacyReason[reason]}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <div role="group" aria-label={copy.samplesLabel} className="mt-3 min-w-0">
                <p className={cn('text-xs font-black uppercase tracking-wide', SECONDARY_TEXT)}>{copy.samplesLabel}</p>
                <div className="mt-1 flex min-w-0 flex-wrap gap-2">
                    {SAMPLE_DRAFT_PASSAGES.map((sample, index) => {
                        const loaded = activeSample?.id === sample.id;
                        return (
                            <button
                                key={sample.id}
                                type="button"
                                onClick={() => onPassageChange(sample.text)}
                                aria-pressed={loaded}
                                data-testid={`passage-sample-${index}`}
                                className={cn(
                                    'inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-xl border-2 px-4 py-2 text-left text-sm font-bold transition-colors',
                                    FOCUS_RING,
                                    loaded ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground hover:bg-secondary'
                                )}
                            >
                                <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
                                <span lang={lang} className="min-w-0 break-words">
                                    {fill(copy.sampleButton, { number: String(index + 1), title: isZh ? sample.titleZh : sample.title })}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="mt-3 flex min-w-0 flex-wrap items-center gap-3">
                <button
                    type="button"
                    onClick={generate}
                    data-testid="generate-passage-draft"
                    className={cn('inline-flex min-h-[48px] max-w-full items-center gap-2 rounded-xl bg-primary px-5 py-2 text-left text-sm font-black uppercase tracking-wide text-primary-foreground shadow hover:bg-primary/90', FOCUS_RING)}
                >
                    <BotOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span lang={lang} className="min-w-0 break-words">{copy.generate}</span>
                </button>
                {typeof currentCount === 'number' && (
                    <span className={cn('min-w-0 break-words text-xs font-semibold tabular-nums', SECONDARY_TEXT)} data-testid="passage-draft-current-count">
                        <span lang={lang}>{fill(copy.currentCount, { count: String(currentCount) })}</span>
                    </span>
                )}
            </div>

            {result?.ok && (
                <div
                    role="status"
                    data-testid="passage-draft-status"
                    data-state="ready"
                    data-items={result.summary.total}
                    data-mechanics={mechanicsDrafted.length}
                    className="mt-3 min-w-0 break-words rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm font-semibold text-emerald-700"
                >
                    <p className="flex min-w-0 items-start gap-1.5 font-black">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span lang={lang} className="min-w-0 break-words">
                            {fill(copy.statusReady, { items: String(result.summary.total), mechanics: String(mechanicsDrafted.length) })}
                        </span>
                    </p>
                    <ul className="mt-1.5 flex min-w-0 flex-wrap gap-1.5" data-testid="passage-draft-mechanics">
                        {mechanicsDrafted.map((mechanic: DraftMechanic) => (
                            <li key={mechanic} className="rounded-full border border-emerald-700/40 bg-slate-50 px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-emerald-800" data-testid={`passage-draft-mechanic-${mechanic}`}>
                                <span lang={lang}>{copy.mechanics[mechanic]}</span>
                                {' · '}
                                <span className="tabular-nums">{result.summary.byMechanic[mechanic]}</span>
                            </li>
                        ))}
                    </ul>
                    {result.privacyWarning.hasWarning && (
                        <p className="mt-1.5 flex min-w-0 items-start gap-1.5 text-amber-800" data-testid="passage-draft-status-privacy">
                            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span lang={lang} className="min-w-0 break-words">{copy.statusPrivacyNote}</span>
                        </p>
                    )}
                </div>
            )}

            {result && !result.ok && (
                <div
                    role="alert"
                    data-testid="passage-draft-error"
                    data-state="error"
                    className="mt-3 min-w-0 break-words rounded-xl border border-red-700/40 bg-red-50 p-3 text-sm font-semibold text-red-700"
                >
                    <p className="flex min-w-0 items-start gap-1.5 font-black">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span lang={lang} className="min-w-0 break-words">{copy.errorTitle}</span>
                    </p>
                    <p lang={lang} className="mt-1 min-w-0 break-words" data-testid="passage-draft-error-message">
                        {(isZh ? result.errorZh : result.error) ?? ''}
                    </p>
                </div>
            )}
        </section>
    );
}
