'use client';

import { useId, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw, Save, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import type { UnitPackItem } from '@/lib/data/unitPack';
import { objectiveTitle } from '@/lib/data/learningObjectives';
import {
    MAX_STUDIO_EXPLANATION_CHARS,
    MAX_STUDIO_HINT_CHARS,
    MAX_STUDIO_STEM_CHARS,
    MAX_STUDIO_TIP_CHARS,
    STUDIO_EDITOR_STATUSES,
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

/**
 * Inline item editor for the Pack Studio (Pedagogy V2 / P13). The draft is local until Save, so
 * Cancel or Reset never leaves a half-edit behind, and `validateStudioItemDraft` re-runs on every
 * keystroke: its banner turns into an `alert` while an error (a grammar-form stem that prints its
 * answer, an empty stem or explanation) blocks Save, and stays a polite `status` for warnings
 * and for the all-clear. One bilingual coaching pair is offered per wrong option only; the
 * correct answer never gets an input. Every control is at least 44px tall.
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
