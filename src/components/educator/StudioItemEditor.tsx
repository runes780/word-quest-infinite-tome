'use client';

import { useId, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Ear, Eye, Lightbulb, Puzzle, RotateCcw, Save, Search, Target, Wrench, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import type { UnitPackItem } from '@/lib/data/unitPack';
import { objectiveTitle } from '@/lib/data/learningObjectives';
import { lookupBilingualDistractorFeedback, lookupDistractorFeedback } from '@/lib/data/distractorFeedback';
import {
    MAX_STUDIO_EXPLANATION_CHARS,
    MAX_STUDIO_HINT_CHARS,
    MAX_STUDIO_STEM_CHARS,
    MAX_STUDIO_TIP_CHARS,
    STUDIO_EDITOR_STATUSES,
    applyStudioItemDraft,
    createStudioItemDraft,
    validateStudioItemDraft,
    wrongOptionsOf,
    type StudioDistractorTip,
    type StudioItemDraft
} from '@/lib/data/printableWorksheet';

interface StudioItemEditorProps {
    /** The item as currently saved (the authored one or a previous edit): supplies the options, answer key, and objective the draft is checked against. */
    item: UnitPackItem;
    onSave: (draft: StudioItemDraft) => void;
    onCancel: () => void;
    t: (typeof translations)['en'];
    language?: 'en' | 'zh';
}

const INPUT_CLASS = 'mt-1 block min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';
const BUTTON_CLASS = 'inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 px-4 py-2 text-sm font-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';
const LABEL_CLASS = 'text-xs font-black uppercase tracking-wide text-slate-600 dark:text-foreground/80';

// ---- Learner Preview (Living Tome V6.5) · light-surface palette only ---------------------------------------
//
// The editor renders inside the Guardian Dashboard's fixed-light island (`data-light-surface="true"` in
// `ParentDashboard`), so everything below uses the slate / amber / blue Tailwind palette on *solid* light
// surfaces and never a `dark:` utility: every text pair clears WCAG AA 4.5:1 (recomputed from the real
// palette in `StudioItemEditor.test.tsx`) and nothing changes under `.dark`. Translucent tints
// (`bg-amber-500/10`) are avoided on purpose: a tint's ratio depends on whatever sits behind it, and this
// card can be nested inside any panel. `min-w-0`, `max-w-full` and `[overflow-wrap:anywhere]` keep a long
// stem, option or coaching tip inside a 375px phone with no horizontal scroll.

const PREVIEW_CARD_CLASS = 'overflow-hidden rounded-2xl border border-slate-200 bg-white';
const PREVIEW_TOGGLE_CLASS = 'inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-xl border-2 border-slate-900 bg-white px-4 py-2 text-left text-sm font-black text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2 motion-reduce:transition-none';
const COACHING_TOGGLE_CLASS = 'inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-xl border-2 border-amber-700 bg-amber-50 px-4 py-2 text-left text-sm font-black text-amber-900 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 focus-visible:ring-offset-2 motion-reduce:transition-none';
const PREVIEW_LABEL_CLASS = 'text-xs font-black uppercase tracking-wide text-slate-700';
const PREVIEW_NOTE_CLASS = 'min-w-0 text-xs font-semibold leading-relaxed text-slate-700 [overflow-wrap:anywhere]';
const PREVIEW_BODY_CLASS = 'min-w-0 text-sm font-semibold leading-relaxed text-slate-900 [overflow-wrap:anywhere]';
const PREVIEW_BADGE_CLASS = 'inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-black tracking-wide';
const PREVIEW_QUOTE_CLASS = 'mt-1 block rounded-xl border border-slate-200 bg-slate-50 px-3 py-2';
const LETTER_CHIP_CLASS = 'grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-slate-200 text-xs font-black text-slate-900';

/** The same glyph the item row shows for each mechanic, so the preview badge reads as the row's badge. */
const MECHANIC_ICON: Record<string, typeof Eye> = {
    'spot-fix': Wrench,
    'evidence-highlight': Search,
    'sentence-build': Puzzle,
    'listen-first': Ear
};

/** The repair-coaching sample the preview shows, built exactly as the learner's coaching card would build it. */
interface LearnerPreviewCoaching {
    option: string;
    /** The option's letter (A, B, …) where the learner's own list shows it. */
    letter: string;
    /** Exactly what the battle panel shows a learner who picked `option` on this UI language. */
    tip: string;
    /** The language `tip` is written in (a Chinese interface without a Chinese tip shows the English one). */
    tipLanguage: 'en' | 'zh';
    /** The other language's saved tip, when there is one. */
    twin: { text: string; language: 'en' | 'zh' } | null;
    /** True when a Chinese-interface learner sees the English tip because no Chinese tip is saved. */
    fallsBackToEnglish: boolean;
}

/**
 * The first wrong option (in authored order) that will carry coaching once the draft is saved, resolved through
 * the very lookups the battle panel uses, so the preview is honest about the sanitizer too: a Chinese-only tip
 * is not saved (`sanitizeDistractorFeedback` drops it) and therefore is not previewed.
 */
function learnerPreviewCoaching(previewItem: UnitPackItem, displayOptions: readonly string[], language: 'en' | 'zh'): LearnerPreviewCoaching | null {
    const map = previewItem.distractorFeedback;
    const option = wrongOptionsOf(previewItem).find((candidate) => lookupBilingualDistractorFeedback(map, candidate)?.tip);
    const bilingual = option ? lookupBilingualDistractorFeedback(map, option) : null;
    if (!option || !bilingual) return null;
    const shown = lookupDistractorFeedback(map, option, language);
    const tip = shown?.tip ?? bilingual.tip;
    // The other language's tip is a twin only when it is really different text (a fallback to English is not its own twin).
    const twinText = language === 'en' ? bilingual.tipZh : bilingual.tip;
    const displayIndex = displayOptions.indexOf(option);
    return {
        option,
        letter: String.fromCharCode(65 + (displayIndex >= 0 ? displayIndex : previewItem.options.indexOf(option))),
        tip,
        tipLanguage: language === 'zh' && bilingual.tipZh ? 'zh' : 'en',
        twin: twinText && twinText !== tip ? { text: twinText, language: language === 'en' ? 'zh' : 'en' } : null,
        fallsBackToEnglish: language === 'zh' && !bilingual.tipZh
    };
}

interface StudioLearnerPreviewProps {
    item: UnitPackItem;
    /** The live (unsaved) draft: the preview follows every keystroke. */
    draft: StudioItemDraft;
    language: 'en' | 'zh';
    t: (typeof translations)['en'];
}

/**
 * "Learner Preview / 学生端预览" · a calm, optional, read-only view of the item exactly as a learner meets it
 * (Living Tome V6.5). It starts collapsed so the editor's layout is unchanged until a teacher asks for it;
 * one ≥ 44px toggle (visible text = accessible name, `aria-expanded`) reveals the stem, the mechanic and
 * objective badges, the options with no answer marked, the hint and the explanation, and a second amber toggle
 * previews the repair coaching for the first wrong option that will carry one. Zero inputs, zero storage,
 * zero network: the card adds no control but its two toggles and saves nothing.
 */
function StudioLearnerPreview({ item, draft, language, t }: StudioLearnerPreviewProps) {
    const copy = t.educatorStudio.editor;
    const id = useId();
    const [open, setOpen] = useState(false);
    const [coachingOpen, setCoachingOpen] = useState(false);
    const previewId = `${id}-preview`;
    const coachingId = `${id}-preview-coaching`;

    // The item exactly as Save would write it: trimmed text and a sanitizer-rebuilt coaching map. Derived only while
    // the preview is open, so a collapsed card costs nothing on a keystroke.
    const previewItem = useMemo(() => (open ? applyStudioItemDraft(item, draft) : item), [open, item, draft]);

    // What the learner's screen really shows, mirroring `BattleQuestionPanel`: Sentence Builder replaces the
    // input with tiles, Spot & Fix with a two-step flow whose choices are `fixOptions`, and every other mechanic
    // keeps the standard input, which is a choice grid only in choice mode (typing and fill-blank show no options).
    const kind = item.interactionPayload?.kind;
    const displayOptions: readonly string[] = item.interactionPayload?.kind === 'spot-fix' ? item.interactionPayload.fixOptions : item.options;
    const isChoiceMode = !item.questionMode || item.questionMode === 'choice';
    const showsOptionList = kind === 'sentence-build' ? false : kind === 'spot-fix' ? true : isChoiceMode;
    const coaching = useMemo(() => (open ? learnerPreviewCoaching(previewItem, displayOptions, language) : null), [open, previewItem, displayOptions, language]);

    // The same mechanic name the item row shows (`passage.mechanics`), or the row's "Standard choice".
    const mechanicLabel = kind ? t.educatorStudio.passage.mechanics[kind] : t.educatorStudio.standardChoice;
    const MechanicIcon = (kind && MECHANIC_ICON[kind]) || Eye;
    const mechanicNote = kind ? copy.previewMechanicNotes[kind] : undefined;
    const freeInputNote = item.interactionPayload?.kind === 'spot-fix' && item.interactionPayload.allowFreeInput ? copy.previewSpotFixFreeNote : undefined;
    const noOptionsNote = item.questionMode === 'fill-blank' ? copy.previewFillBlankNote : copy.previewTypingNote;

    return (
        <div className="mt-4" data-export-private="true">
            <button
                type="button"
                id={`${id}-preview-toggle`}
                aria-expanded={open}
                aria-controls={open ? previewId : undefined}
                data-testid={`studio-preview-toggle-${item.id}`}
                onClick={() => setOpen((previous) => !previous)}
                className={cn(PREVIEW_TOGGLE_CLASS, open && 'bg-slate-100')}
            >
                <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span lang="en">{copy.previewToggleEn}</span> / <span lang="zh">{copy.previewToggleZh}</span>
            </button>

            {open && (
                <section
                    id={previewId}
                    aria-labelledby={`${id}-preview-toggle`}
                    data-testid={`studio-preview-${item.id}`}
                    className={cn(PREVIEW_CARD_CLASS, 'mt-3')}
                >
                    <div className="min-w-0 border-b border-slate-200 bg-slate-50 px-3 py-2.5 sm:px-4">
                        <p className={PREVIEW_NOTE_CLASS}>{copy.previewNote}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                            <span
                                data-testid={`studio-preview-mechanic-${item.id}`}
                                className={cn(PREVIEW_BADGE_CLASS, 'border-blue-700 bg-blue-50 text-blue-900')}
                            >
                                <MechanicIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                {copy.previewMechanic}: {mechanicLabel}
                            </span>
                            <span
                                data-testid={`studio-preview-objective-${item.id}`}
                                className={cn(PREVIEW_BADGE_CLASS, 'border-slate-300 bg-white text-slate-800')}
                            >
                                {copy.previewObjective}: {objectiveTitle(item.learningObjectiveId, language)}
                            </span>
                        </div>
                        {mechanicNote && <p className={cn(PREVIEW_NOTE_CLASS, 'mt-2')}>{mechanicNote}</p>}
                        {freeInputNote && <p className={cn(PREVIEW_NOTE_CLASS, 'mt-1')}>{freeInputNote}</p>}
                    </div>

                    <div className="min-w-0 space-y-3 p-3 sm:p-4">
                        <div className="min-w-0">
                            <p className={PREVIEW_LABEL_CLASS}>{copy.previewStem}</p>
                            <p data-testid={`studio-preview-stem-${item.id}`} className={cn(PREVIEW_BODY_CLASS, 'mt-1 text-base')}>
                                {previewItem.question || copy.previewEmptyStem}
                            </p>
                        </div>

                        <div className="min-w-0">
                            <p className={PREVIEW_LABEL_CLASS}>{copy.previewOptions}</p>
                            {showsOptionList ? (
                                <>
                                    <p className={cn(PREVIEW_NOTE_CLASS, 'mt-0.5')}>{copy.previewOptionsNote}</p>
                                    <ol data-testid={`studio-preview-options-${item.id}`} aria-label={copy.previewOptions} className="mt-1.5 grid gap-2">
                                        {/* A learner never sees which option is keyed correct, so nothing here marks it. */}
                                        {displayOptions.map((option, index) => (
                                            <li key={`${index}-${option}`} className="flex min-w-0 items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                                                <span className={LETTER_CHIP_CLASS}>{String.fromCharCode(65 + index)}</span>
                                                <span className={cn(PREVIEW_BODY_CLASS, 'mt-0.5')}>{option}</span>
                                            </li>
                                        ))}
                                    </ol>
                                </>
                            ) : (
                                <p className={cn(PREVIEW_NOTE_CLASS, 'mt-1')}>{noOptionsNote}</p>
                            )}
                        </div>

                        <div className="min-w-0" data-testid={`studio-preview-hint-${item.id}`} data-state={previewItem.hint ? 'shown' : 'none'}>
                            <p className={cn(PREVIEW_LABEL_CLASS, 'flex items-center gap-1.5')}>
                                <Lightbulb className="h-4 w-4 shrink-0" aria-hidden="true" />
                                {t.battle.hint}
                            </p>
                            {previewItem.hint ? (
                                <>
                                    <p className={cn(PREVIEW_NOTE_CLASS, 'mt-0.5')}>{copy.previewHintNote}</p>
                                    <span className={cn(PREVIEW_BODY_CLASS, PREVIEW_QUOTE_CLASS)}>{previewItem.hint}</span>
                                </>
                            ) : (
                                <p className={cn(PREVIEW_NOTE_CLASS, 'mt-0.5')}>{copy.previewNoHint}</p>
                            )}
                        </div>

                        <div className="min-w-0" data-testid={`studio-preview-explanation-${item.id}`}>
                            <p className={PREVIEW_LABEL_CLASS}>{copy.previewExplanation}</p>
                            <p className={cn(PREVIEW_NOTE_CLASS, 'mt-0.5')}>{copy.previewExplanationNote}</p>
                            <span className={cn(PREVIEW_BODY_CLASS, PREVIEW_QUOTE_CLASS)}>{previewItem.explanation}</span>
                        </div>
                    </div>

                    <div className="min-w-0 border-t border-slate-200 bg-slate-50 p-3 sm:p-4">
                        <button
                            type="button"
                            id={`${id}-preview-coaching-toggle`}
                            aria-expanded={coachingOpen}
                            aria-controls={coachingOpen ? coachingId : undefined}
                            data-testid={`studio-preview-coaching-toggle-${item.id}`}
                            onClick={() => setCoachingOpen((previous) => !previous)}
                            className={COACHING_TOGGLE_CLASS}
                        >
                            <Target className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span lang="en">{copy.coachingToggleEn}</span> / <span lang="zh">{copy.coachingToggleZh}</span>
                        </button>
                        {coachingOpen && (
                            <div
                                id={coachingId}
                                data-testid={`studio-preview-coaching-${item.id}`}
                                data-state={coaching ? 'sample' : 'none'}
                                className="mt-3 rounded-xl border-2 border-amber-700 bg-amber-50 p-3"
                            >
                                {coaching ? (
                                    <>
                                        <p className={cn(PREVIEW_LABEL_CLASS, 'text-amber-900')}>{copy.coachingPrompt}</p>
                                        <p className="mt-1 flex min-w-0 items-start gap-2 text-sm font-black text-amber-900">
                                            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-amber-200 text-xs">{coaching.letter}</span>
                                            <span className={cn(PREVIEW_BODY_CLASS, 'mt-0.5 text-amber-900')}>{coaching.option}</span>
                                        </p>
                                        {/* The learner's own coaching card (BattleQuestionPanel): amber frame, one heading, the tip in the UI language. */}
                                        <div className="mt-2 min-w-0 rounded-xl border-2 border-amber-700 bg-white p-3">
                                            <p className={cn(PREVIEW_LABEL_CLASS, 'flex items-center gap-2 text-amber-900')}>
                                                <Target className="h-4 w-4 shrink-0" aria-hidden="true" />
                                                {t.battle.distractorCoaching.heading}
                                            </p>
                                            <p className={cn(PREVIEW_BODY_CLASS, 'mt-1 font-medium')} lang={coaching.tipLanguage}>{coaching.tip}</p>
                                            {coaching.twin && (
                                                <p className="mt-2 min-w-0">
                                                    <span className={cn(PREVIEW_LABEL_CLASS, 'block')}>
                                                        {coaching.twin.language === 'zh' ? copy.coachingZhLabel : copy.coachingEnLabel}
                                                    </span>
                                                    <span className={cn(PREVIEW_BODY_CLASS, 'mt-0.5 block font-medium')} lang={coaching.twin.language}>{coaching.twin.text}</span>
                                                </p>
                                            )}
                                            {coaching.fallsBackToEnglish && (
                                                <p className={cn(PREVIEW_NOTE_CLASS, 'mt-2')}>{copy.coachingFallbackNote}</p>
                                            )}
                                        </div>
                                    </>
                                ) : (
                                    <p className={cn(PREVIEW_BODY_CLASS, 'text-amber-900')}>{copy.coachingNone}</p>
                                )}
                            </div>
                        )}
                    </div>
                </section>
            )}
        </div>
    );
}

/**
 * Inline item editor for the Pack Studio (Pedagogy V2 / P13). The draft is local until Save, so
 * Cancel or Reset never leaves a half-edit behind, and `validateStudioItemDraft` re-runs on every
 * keystroke: its banner turns into an `alert` while an error (a grammar-form stem that prints its
 * answer, an empty stem or explanation) blocks Save, and stays a polite `status` for warnings
 * and for the all-clear. One bilingual coaching pair is offered per wrong option only; the
 * correct answer never gets an input. Every control is at least 44px tall.
 *
 * A collapsed "Learner Preview / 学生端预览" toggle sits under the coaching fields (`StudioLearnerPreview`):
 * optional, read-only, and following the draft live, so a teacher can check clarity and tone before saving.
 */
export function StudioItemEditor({ item, onSave, onCancel, t, language = 'en' }: StudioItemEditorProps) {
    const copy = t.educatorStudio.editor;
    const id = useId();
    const [draft, setDraft] = useState<StudioItemDraft>(() => createStudioItemDraft(item));
    const validation = useMemo(() => validateStudioItemDraft(item, draft, language), [item, draft, language]);
    const wrongOptions = useMemo(() => wrongOptionsOf(item), [item]);
    const validationId = `${id}-validation`;
    const hasErrors = validation.errors.length > 0;
    const hasWarnings = validation.warnings.length > 0;

    const patch = (changes: Partial<StudioItemDraft>) => setDraft((previous) => ({ ...previous, ...changes }));
    const patchTip = (option: string, changes: Partial<StudioDistractorTip>) => setDraft((previous) => ({
        ...previous,
        distractorTips: {
            ...previous.distractorTips,
            [option]: { ...(previous.distractorTips[option] ?? { tip: '', tipZh: '' }), ...changes }
        }
    }));

    return (
        <div
            id={`studio-editor-${item.id}`}
            role="group"
            aria-labelledby={`${id}-heading`}
            data-testid={`studio-editor-${item.id}`}
            className="mt-2 rounded-2xl border-2 border-primary/40 bg-background p-4 shadow-sm"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 id={`${id}-heading`} className="text-sm font-black text-foreground">{copy.heading}</h4>
                <span className="rounded-full border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-slate-600 dark:text-foreground/80">
                    {objectiveTitle(item.learningObjectiveId, language)}
                </span>
            </div>

            <div className="mt-3 grid gap-3">
                <label htmlFor={`${id}-stem`} className={LABEL_CLASS}>
                    {copy.stem}
                    <textarea
                        id={`${id}-stem`}
                        value={draft.question}
                        maxLength={MAX_STUDIO_STEM_CHARS}
                        rows={3}
                        onChange={(event) => patch({ question: event.target.value })}
                        aria-describedby={validationId}
                        data-testid={`studio-edit-stem-${item.id}`}
                        className={cn(INPUT_CLASS, 'resize-y font-medium leading-relaxed')}
                    />
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                    <label htmlFor={`${id}-hint`} className={LABEL_CLASS}>
                        {copy.hint}
                        <input
                            id={`${id}-hint`}
                            type="text"
                            value={draft.hint}
                            maxLength={MAX_STUDIO_HINT_CHARS}
                            onChange={(event) => patch({ hint: event.target.value })}
                            aria-describedby={validationId}
                            data-testid={`studio-edit-hint-${item.id}`}
                            className={INPUT_CLASS}
                        />
                    </label>
                    <label htmlFor={`${id}-status`} className={LABEL_CLASS}>
                        {copy.status}
                        <select
                            id={`${id}-status`}
                            value={draft.reviewerStatus}
                            onChange={(event) => patch({ reviewerStatus: event.target.value as StudioItemDraft['reviewerStatus'] })}
                            data-testid={`studio-edit-status-${item.id}`}
                            className={cn(INPUT_CLASS, 'cursor-pointer')}
                        >
                            {STUDIO_EDITOR_STATUSES.map((status) => (
                                <option key={status} value={status}>{copy.statusOptions[status]}</option>
                            ))}
                        </select>
                    </label>
                </div>

                <label htmlFor={`${id}-explanation`} className={LABEL_CLASS}>
                    {copy.explanation}
                    <textarea
                        id={`${id}-explanation`}
                        value={draft.explanation}
                        maxLength={MAX_STUDIO_EXPLANATION_CHARS}
                        rows={2}
                        onChange={(event) => patch({ explanation: event.target.value })}
                        data-testid={`studio-edit-explanation-${item.id}`}
                        className={cn(INPUT_CLASS, 'resize-y leading-relaxed')}
                    />
                </label>
            </div>

            <fieldset className="mt-4 rounded-xl border border-border p-3">
                <legend className="px-1 text-xs font-black uppercase tracking-wide text-slate-600 dark:text-foreground/80">{copy.distractors}</legend>
                <ul className="grid gap-3">
                    {wrongOptions.map((option) => {
                        // Indexed by the option's position in the authored list, so a test id stays stable and unambiguous.
                        const optionIndex = item.options.indexOf(option);
                        const coaching = draft.distractorTips[option] ?? { tip: '', tipZh: '' };
                        return (
                            <li key={option} className="rounded-xl border border-border bg-secondary/30 p-3" data-testid={`studio-edit-distractor-${item.id}-${optionIndex}`}>
                                <p className="text-sm font-bold text-foreground">{copy.distractorPrompt.replace('{option}', option)}</p>
                                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                    <label htmlFor={`${id}-tip-${optionIndex}`} className="text-[11px] font-black uppercase tracking-wide text-slate-600 dark:text-foreground/80">
                                        {copy.tip}
                                        <input
                                            id={`${id}-tip-${optionIndex}`}
                                            type="text"
                                            value={coaching.tip}
                                            maxLength={MAX_STUDIO_TIP_CHARS}
                                            onChange={(event) => patchTip(option, { tip: event.target.value })}
                                            data-testid={`studio-edit-tip-${item.id}-${optionIndex}`}
                                            className={INPUT_CLASS}
                                        />
                                    </label>
                                    <label htmlFor={`${id}-tip-zh-${optionIndex}`} className="text-[11px] font-black uppercase tracking-wide text-slate-600 dark:text-foreground/80">
                                        {copy.tipZh}
                                        <input
                                            id={`${id}-tip-zh-${optionIndex}`}
                                            type="text"
                                            value={coaching.tipZh}
                                            maxLength={MAX_STUDIO_TIP_CHARS}
                                            onChange={(event) => patchTip(option, { tipZh: event.target.value })}
                                            data-testid={`studio-edit-tip-zh-${item.id}-${optionIndex}`}
                                            className={INPUT_CLASS}
                                        />
                                    </label>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </fieldset>

            <StudioLearnerPreview item={item} draft={draft} language={language} t={t} />

            <div
                id={validationId}
                role={hasErrors ? 'alert' : 'status'}
                data-testid={`studio-edit-validation-${item.id}`}
                data-state={hasErrors ? 'error' : hasWarnings ? 'warning' : 'valid'}
                className={cn(
                    'mt-4 rounded-xl border p-3 text-sm font-semibold',
                    hasErrors && 'border-red-700/40 bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300',
                    !hasErrors && hasWarnings && 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200',
                    !hasErrors && !hasWarnings && 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                )}
            >
                {hasErrors && (
                    <>
                        <p className="flex items-center gap-1.5 font-black">
                            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                            {copy.errorsTitle}
                        </p>
                        <ul className="mt-1 list-disc pl-5">
                            {validation.errors.map((error) => <li key={error}>{error}</li>)}
                        </ul>
                    </>
                )}
                {hasWarnings && (
                    <>
                        <p className={cn('flex items-center gap-1.5 font-black', hasErrors && 'mt-2')}>
                            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                            {copy.warningsTitle}
                        </p>
                        <ul className="mt-1 list-disc pl-5">
                            {validation.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                        </ul>
                    </>
                )}
                {!hasErrors && !hasWarnings && (
                    <p className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {copy.valid}
                    </p>
                )}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
                <button
                    type="button"
                    onClick={() => { if (validation.valid) onSave(draft); }}
                    disabled={!validation.valid}
                    data-testid={`studio-edit-save-${item.id}`}
                    className={cn(BUTTON_CLASS, 'border-primary bg-primary text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50')}
                >
                    <Save className="h-4 w-4" aria-hidden="true" />
                    {copy.save}
                </button>
                <button
                    type="button"
                    onClick={() => setDraft(createStudioItemDraft(item))}
                    data-testid={`studio-edit-reset-${item.id}`}
                    className={cn(BUTTON_CLASS, 'border-border bg-background text-foreground hover:bg-secondary')}
                >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    {copy.reset}
                </button>
                <button
                    type="button"
                    onClick={onCancel}
                    data-testid={`studio-edit-cancel-${item.id}`}
                    className={cn(BUTTON_CLASS, 'border-border bg-background text-foreground hover:bg-secondary')}
                >
                    <X className="h-4 w-4" aria-hidden="true" />
                    {copy.cancel}
                </button>
            </div>
        </div>
    );
}
